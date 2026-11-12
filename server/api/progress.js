// A learner's journey: cities opened, sections read, quiz scores, and points.
//
// Points are awarded here on the server, never by the browser, so nobody can give themselves points.
// Each award is one row in points_ledger. The (user, reason, ref) pair is unique, so each thing pays once:
//   opening a city for the first time      10 points   ref 'udaipur'
//   reading a section for the first time    5 points   ref 'section:<id>'
//   each correct answer on your best quiz   10 points   ref 'udaipur:<n>' for the n-th correct answer
//   (and sealing a letter, 3 in 5 or better, presses the city's stamp into the passport: see passport.js)
// Beating your best score earns only the difference; retaking a quiz you've already aced earns nothing.
//
// Games and learning (POST /api/progress/activity, one route for all of them):
//   each marigold won in a game             10 points   ref '<city>:<game>:<n>', n = 1, 2, 3
//   a flashcard learned ("Got it")           2 points   ref '<city>:f12' (fact) or '<city>:e4' (event)
//   a right answer in a learning check       5 points   same refs as flashcards
//   walking the whole story in order        20 points   ref '<city>:story'
//   visiting a place on the places walk      3 points   ref '<city>:p7'
//   reading a timeline event on the letter   2 points   ref '<city>:e4' (the passport's "events read")
// The server checks the thing is real (a game we have, a checked fact, event or place of that city), so
// made-up refs earn nothing. Each still pays once, so playing again only pays for a marigold not won before.
import { json, err } from './router.js';
import { pressStamp } from './passport.js';

export const POINTS = { cityVisit: 10, sectionRead: 5, quizAnswer: 10 };

// Everything else that earns points. Learn activities are used by the Learn section on the Explore page.
export const ACTIVITY_POINTS = { game_marigold: 10, learn_card: 2, learn_check: 5, learn_story: 20, learn_place: 3, timeline_event: 2 };
export const GAME_IDS = ['picture', 'memory', 'sort', 'puzzle'];

export default function progress(r, { db }) {
  const cityExists = async (id) => (await db.query('SELECT 1 FROM cities WHERE id = $1 AND published', [String(id || '')])).rowCount > 0;

  // Returns the points this call added.
  async function award(userId, reason, refs, points) {
    let added = 0;
    for (const ref of refs) {
      const res = await db.query(
        'INSERT INTO points_ledger (user_id, points, reason, ref) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
        [userId, points, reason, ref]);
      added += res.rowCount * points;
    }
    return added;
  }
  const totalPoints = async (userId) =>
    (await db.query('SELECT COALESCE(SUM(points), 0)::int AS n FROM points_ledger WHERE user_id = $1', [userId])).rows[0].n;

  r.post('/api/progress/visit', { role: 'learner' }, async ({ user, body }) => {
    if (!(await cityExists(body.city))) return err(400, 'Unknown city.');
    await db.query(
      `INSERT INTO visits (user_id, city) VALUES ($1, $2)
       ON CONFLICT (user_id, city) DO UPDATE SET count = visits.count + 1,
       last_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`, [user.id, body.city]);
    const earned = await award(user.id, 'city_visit', [body.city], POINTS.cityVisit);
    return json(200, { earned, points: await totalPoints(user.id) });
  });

  r.post('/api/progress/section', { role: 'learner' }, async ({ user, body }) => {
    const s = (await db.query('SELECT id FROM sections WHERE city_id = $1 AND slug = $2', [String(body.city || ''), String(body.section || '')])).rows[0];
    if (!s) return err(400, 'Unknown section.');
    await db.query('INSERT INTO covered_sections (user_id, section_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [user.id, s.id]);
    const earned = await award(user.id, 'section_read', [`section:${s.id}`], POINTS.sectionRead);
    return json(200, { earned, points: await totalPoints(user.id) });
  });

  // body: { city, answers: [{ id, choice }] }. The server marks the answers itself, using the first choice the
  // player checked on each question since their last round for this city (see /api/quiz/check). A question
  // they never checked counts as wrong, so answers looked up elsewhere earn nothing.
  r.post('/api/progress/quiz', { role: 'learner' }, async ({ user, body }) => {
    const city = String(body.city || '');
    if (!(await cityExists(city))) return err(400, 'Unknown city.');
    if (!Array.isArray(body.answers) || body.answers.length > 100) return err(400, 'Bad answers.');
    const questions = (await db.query(
      "SELECT id, answer_index FROM quiz_questions WHERE city_id = $1 AND status = 'verified'", [city])).rows;
    if (!questions.length) return err(400, 'This city has no quiz yet.');
    const sent = new Set(body.answers.map((a) => Number(a?.id)));
    // The website asks up to five of the city's questions at a time, so a round is marked out of the
    // questions actually answered.
    const asked = questions.filter((q) => sent.has(q.id));
    const since = (await db.query('SELECT MAX(at) AS at FROM quiz_results WHERE user_id = $1 AND city = $2', [user.id, city])).rows[0].at;
    const firstTries = new Map((await db.query(`SELECT DISTINCT ON (question_id) question_id, choice FROM quiz_checks
      WHERE user_id = $1 AND question_id = ANY($2::int[]) AND at > COALESCE($3, '-infinity'::timestamptz)
      ORDER BY question_id, at, id`, [user.id, asked.map((q) => q.id), since])).rows.map((x) => [x.question_id, x.choice]));
    const score = asked.filter((q) => firstTries.get(q.id) === q.answer_index).length;
    const total = asked.length || questions.length;
    await db.query('INSERT INTO quiz_results (user_id, city, score, total) VALUES ($1, $2, $3, $4)', [user.id, city, score, total]);
    const refs = Array.from({ length: score }, (_, i) => `${city}:${i + 1}`);
    const earned = await award(user.id, 'quiz_best', refs, POINTS.quizAnswer);
    const stamp = asked.length >= 3 && score / asked.length >= 0.6 ? await pressStamp(db, user.id, city) : false;
    return json(201, { score, total, earned, stamp, points: await totalPoints(user.id) });
  });

  // Is this ref something real that the kind can pay for? Returns the ledger ref, or null.
  async function activityRef(city, kind, ref) {
    ref = String(ref || '');
    if (kind === 'game_marigold') {
      const m = /^([a-z]+):([123])$/.exec(ref);
      return m && GAME_IDS.includes(m[1]) ? `${city}:${ref}` : null;
    }
    if (kind === 'learn_story') return ref === 'story' ? `${city}:story` : null;
    const m = /^([fep])(\d{1,9})$/.exec(ref);
    if (!m) return null;
    const id = Number(m[2]);
    const sql = {
      f: "SELECT 1 FROM facts f JOIN sections s ON s.id = f.section_id WHERE f.id = $1 AND s.city_id = $2 AND f.status = 'verified'",
      e: "SELECT 1 FROM timeline_events WHERE id = $1 AND city_id = $2 AND status = 'verified'",
      p: "SELECT 1 FROM heritage_places WHERE id = $1 AND city_id = $2 AND NOT hidden",
    }[m[1]];
    if (kind === 'learn_place' ? m[1] !== 'p' : m[1] === 'p') return null;
    if (kind === 'timeline_event' && m[1] !== 'e') return null;
    return (await db.query(sql, [id, city])).rowCount ? `${city}:${ref}` : null;
  }

  // body: { city, kind, ref }. Pays ACTIVITY_POINTS[kind] the first time, nothing after.
  r.post('/api/progress/activity', { role: 'learner' }, async ({ user, body }) => {
    const city = String(body.city || ''), kind = String(body.kind || '');
    if (!(await cityExists(city))) return err(400, 'Unknown city.');
    if (!Object.hasOwn(ACTIVITY_POINTS, kind)) return err(400, 'Unknown activity.');
    const ref = await activityRef(city, kind, body.ref);
    if (!ref) return err(400, 'Nothing to earn points for.');
    const earned = await award(user.id, kind, [ref], ACTIVITY_POINTS[kind]);
    return json(200, { earned, points: await totalPoints(user.id) });
  });

  // What has already paid in this city, as "kind:ref" (e.g. "game_marigold:puzzle:2"), so the page can show it.
  r.get('/api/progress/activity/:city', { role: 'learner' }, async ({ user, params }) => {
    const kinds = Object.keys(ACTIVITY_POINTS);
    const rows = (await db.query('SELECT reason, ref FROM points_ledger WHERE user_id = $1 AND reason = ANY($2::text[]) AND ref LIKE $3',
      [user.id, kinds, `${params.city.replace(/[%_\\]/g, '')}:%`])).rows;
    return json(200, { points: await totalPoints(user.id), done: rows.map((x) => `${x.reason}:${x.ref.slice(params.city.length + 1)}`) });
  });

  r.get('/api/progress', { role: 'learner' }, async ({ user }) => {
    const [visits, quizzes, covered, history, events] = await Promise.all([
      db.query('SELECT city, first_at, last_at, count FROM visits WHERE user_id = $1', [user.id]),
      db.query(`SELECT city, MAX(score) AS best, (array_agg(total ORDER BY score DESC))[1] AS total, COUNT(*)::int AS attempts
                FROM quiz_results WHERE user_id = $1 GROUP BY city`, [user.id]),
      db.query(`SELECT s.city_id AS city, s.slug AS section FROM covered_sections c
                JOIN sections s ON s.id = c.section_id WHERE c.user_id = $1`, [user.id]),
      db.query('SELECT points, reason, ref, at FROM points_ledger WHERE user_id = $1 ORDER BY at DESC, id DESC LIMIT 20', [user.id]),
      db.query(`SELECT split_part(ref, ':', 1) AS city, COUNT(*)::int AS n FROM points_ledger
                WHERE user_id = $1 AND reason = 'timeline_event' GROUP BY 1`, [user.id]),
    ]);
    return json(200, {
      visits: visits.rows, quizzes: quizzes.rows, covered: covered.rows, eventsRead: events.rows,
      points: await totalPoints(user.id), history: history.rows,
    });
  });
}
