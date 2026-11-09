// The editor page (/admin). Editors write and check content; admins also manage the team.
//
// The team's rules, enforced here so no page or person can skip them:
//   - New and edited content starts as 'needs_check' and is hidden from the website.
//   - Verifying needs a source link, and must be done by someone who has not written any of the words being
//     checked ("four eyes"): `authors` lists everyone who wrote or changed them since the last check.
//     Imported content has no authors, so any editor may verify it.
//   - The verifier must be looking at the latest version: if it changed after they opened it, verify is refused.
//   - Changing the words, source, or city or section of a live item puts it back to 'needs_check'.
//   - The city letter is saved as a draft and goes live only when a different editor verifies it.
//   - Every change is written to content_log with the before and after.
import { timingSafeEqual } from 'node:crypto';
import { json, err, transaction } from './router.js';
import { publicUser } from './session.js';

const ROLES = ['learner', 'editor', 'admin'];
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isUrl = (s) => /^https?:\/\/[^\s]+$/i.test(s);

export default function admin(r, { db, adminSetupCode }) {
  const one = async (sql, params, c = db) => (await c.query(sql, params)).rows[0] || null;
  const log = (c, userId, action, entity, id, before, after) => c.query(
    'INSERT INTO content_log (user_id, action, entity, entity_id, before, after) VALUES ($1, $2, $3, $4, $5, $6)',
    [userId, action, entity, String(id), before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null]);

  // ---------------------------------------------------------------- overview
  r.get('/api/admin/cities', { role: 'editor' }, async () => {
    const rows = (await db.query(`
      SELECT c.id, c.name, c.published,
        (SELECT COUNT(*)::int FROM facts f JOIN sections s ON s.id = f.section_id WHERE s.city_id = c.id AND f.status = 'verified') AS facts_verified,
        (SELECT COUNT(*)::int FROM facts f JOIN sections s ON s.id = f.section_id WHERE s.city_id = c.id AND f.status = 'needs_check') AS facts_to_check,
        (SELECT COUNT(*)::int FROM quiz_questions q WHERE q.city_id = c.id AND q.status = 'verified') AS quiz_verified,
        (SELECT COUNT(*)::int FROM quiz_questions q WHERE q.city_id = c.id AND q.status = 'needs_check') AS quiz_to_check,
        (SELECT COUNT(*)::int FROM timeline_events e WHERE e.city_id = c.id AND e.status = 'verified') AS timeline_verified,
        (SELECT COUNT(*)::int FROM timeline_events e WHERE e.city_id = c.id AND e.status = 'needs_check') AS timeline_to_check,
        (SELECT COUNT(*)::int FROM heritage_places p WHERE p.city_id = c.id AND p.status = 'verified' AND NOT p.hidden) AS places_verified,
        (SELECT COUNT(*)::int FROM heritage_places p WHERE p.city_id = c.id AND p.status = 'needs_check' AND NOT p.hidden) AS places_to_check,
        (c.draft IS NOT NULL)::int AS letter_to_check
      FROM cities c ORDER BY c.sort_order, c.id`)).rows;
    return json(200, { cities: rows });
  });

  // Everything about one city, including unchecked items and who did what.
  r.get('/api/admin/cities/:id', { role: 'editor' }, async ({ params }) => {
    const city = await one('SELECT * FROM cities WHERE id = $1', [params.id]);
    if (!city) return err(404, 'No such city.');
    const people = `LEFT JOIN users cu ON cu.id = x.created_by LEFT JOIN users uu ON uu.id = x.updated_by LEFT JOIN users vu ON vu.id = x.verified_by`;
    const names = 'cu.name AS created_by_name, uu.name AS updated_by_name, vu.name AS verified_by_name';
    const sections = (await db.query('SELECT id, slug, label, icon FROM sections WHERE city_id = $1 ORDER BY sort_order, id', [city.id])).rows;
    const facts = (await db.query(`SELECT x.*, ${names} FROM facts x ${people}
      WHERE x.section_id = ANY($1::int[]) ORDER BY x.sort_order, x.id`, [sections.map((s) => s.id)])).rows;
    const quiz = (await db.query(`SELECT x.*, ${names} FROM quiz_questions x ${people}
      WHERE x.city_id = $1 ORDER BY x.sort_order, x.id`, [city.id])).rows;
    const timeline = (await db.query(`SELECT x.*, ${names} FROM timeline_events x ${people}
      WHERE x.city_id = $1 ORDER BY x.sort_order, x.id`, [city.id])).rows;
    const recipes = (await db.query(`SELECT x.*, ${names} FROM recipes x ${people}
      WHERE x.fact_id = ANY($1::int[])`, [facts.map((f) => f.id)])).rows;
    for (const f of facts) f.recipe = recipes.find((x) => x.fact_id === f.id) || null;
    return json(200, { city, sections: sections.map((s) => ({ ...s, facts: facts.filter((f) => f.section_id === s.id) })), quiz, timeline });
  });

  // The greetings in the top bar belong to the whole site, not to one city.
  r.get('/api/admin/greetings', { role: 'editor' }, async () => {
    const rows = (await db.query(`SELECT x.*, cu.name AS created_by_name, uu.name AS updated_by_name, vu.name AS verified_by_name
      FROM greetings x LEFT JOIN users cu ON cu.id = x.created_by LEFT JOIN users uu ON uu.id = x.updated_by
      LEFT JOIN users vu ON vu.id = x.verified_by ORDER BY x.sort_order, x.id`)).rows;
    return json(200, { greetings: rows });
  });

  // ---------------------------------------------------------------- city profile (letter, quick facts)
  r.put('/api/admin/cities/:id', { role: 'editor' }, async ({ params, body, user }) => {
    const before = await one('SELECT * FROM cities WHERE id = $1', [params.id]);
    if (!before) return err(404, 'No such city.');
    const pairs = (v) => (Array.isArray(v) ? v : []).map((p) => [text(p?.[0], 120), text(p?.[1], 500)]).filter(([a, b]) => a && b).slice(0, 30);
    const next = {
      name: text(body.name, 60) || before.name, native_name: text(body.native, 60), state: text(body.state, 60),
      nickname: text(body.nickname, 80), greeting: text(body.greeting, 60), greeting_note: text(body.greetingNote, 120),
      from_line: text(body.from, 120),
      letter: (Array.isArray(body.letter) ? body.letter : []).map((p) => text(p, 2000)).filter(Boolean).slice(0, 10),
      quick_facts: pairs(body.quickFacts), sources: pairs(body.sources),
      published: user.role === 'admin' && typeof body.published === 'boolean' ? body.published : before.published,
    };
    const bad = next.sources.find(([, u]) => !isUrl(u));
    if (bad) return err(400, `The source "${bad[0]}" needs a link starting with http:// or https://.`);
    // Showing or hiding the city (admins) takes effect at once; the words wait for a second editor.
    const { published, ...words } = next;
    const after = await transaction(db, async (c) => {
      const row = await one(`UPDATE cities SET draft = $2, draft_by = $3, draft_at = now(), published = $4,
        updated_by = $3, updated_at = now() WHERE id = $1 RETURNING *`, [before.id, JSON.stringify(words), user.id, published], c);
      await log(c, user.id, 'update', 'city', before.id, before, row);
      return row;
    });
    return json(200, { city: after });
  });

  // A different editor checks the draft letter against its sources and puts it live.
  r.post('/api/admin/cities/:id/verify', { role: 'editor' }, async ({ params, user }) => {
    const before = await one('SELECT * FROM cities WHERE id = $1', [params.id]);
    if (!before) return err(404, 'No such city.');
    const d = before.draft;
    if (!d) return err(400, 'There is no draft letter to check.');
    if (before.draft_by === user.id) return err(403, 'You wrote this draft, so a different teammate has to check and verify it.');
    if (!d.sources?.length) return err(400, 'Add at least one source for the letter before verifying.');
    const after = await transaction(db, async (c) => {
      const row = await one(`UPDATE cities SET name = $2, native_name = $3, state = $4, nickname = $5, greeting = $6,
        greeting_note = $7, from_line = $8, letter = $9, quick_facts = $10, sources = $11,
        draft = NULL, draft_by = NULL, draft_at = NULL, updated_at = now() WHERE id = $1 RETURNING *`,
      [before.id, d.name, d.native_name, d.state, d.nickname, d.greeting, d.greeting_note, d.from_line,
        JSON.stringify(d.letter), JSON.stringify(d.quick_facts), JSON.stringify(d.sources)], c);
      await log(c, user.id, 'verify', 'city', before.id, before, row);
      return row;
    });
    return json(200, { city: after });
  });

  // ---------------------------------------------------------------- facts and quiz questions
  // Both follow the same life cycle, so one set of routes is built for each.
  const kinds = {
    fact: {
      table: 'facts', path: 'facts',
      read: async (b, c) => {
        const img = { src: text(b.imageSrc, 500), page: text(b.imagePage, 500), credit: text(b.imageCredit, 200), caption: text(b.imageCaption, 160) };
        const out = { title: text(b.title, 120), body: text(b.text, 1500), source_url: text(b.sourceUrl, 500), section_id: Number(b.sectionId),
          image: img.src ? img : null };
        if (!out.title || !out.body) return { error: 'A fact needs a title and some text.' };
        if (img.src && (!/^https:\/\//i.test(img.src) || !img.credit)) return { error: 'A photo needs an https link and a credit (author and licence).' };
        if (!(await one('SELECT 1 FROM sections WHERE id = $1', [out.section_id], c))) return { error: 'Pick a section.' };
        return out;
      },
      columns: ['section_id', 'title', 'body', 'source_url', 'image'],
      wording: ['section_id', 'title', 'body', 'source_url', 'image'],
      photos: {
        max: 1,
        list: (row) => (row.image?.src ? [row.image] : []),
        // a new object, so the old photo's `original` (its Commons page) is not carried over to the new one
        put: (row, i, im) => ({ image: { src: im.src, page: im.page, credit: im.credit, caption: im.caption } }),
      },
    },
    quiz: {
      table: 'quiz_questions', path: 'quiz',
      read: async (b, c) => {
        const options = (Array.isArray(b.options) ? b.options : []).map((o) => text(o, 200)).filter(Boolean);
        const out = { question: text(b.question, 300), options, answer_index: Number(b.answerIndex), source_url: text(b.sourceUrl, 500), city_id: text(b.cityId, 40) };
        if (!out.question) return { error: 'Write the question.' };
        if (options.length < 2 || options.length > 6) return { error: 'Give between 2 and 6 options.' };
        if (!Number.isInteger(out.answer_index) || out.answer_index < 0 || out.answer_index >= options.length) return { error: 'Choose which option is right.' };
        if (!(await one('SELECT 1 FROM cities WHERE id = $1', [out.city_id], c))) return { error: 'Pick a city.' };
        return out;
      },
      columns: ['city_id', 'question', 'options', 'answer_index', 'source_url'],
      wording: ['city_id', 'question', 'options', 'answer_index', 'source_url'],
    },
    timeline: {
      table: 'timeline_events', path: 'timeline',
      read: async (b, c) => {
        const images = (Array.isArray(b.images) ? b.images : []).slice(0, 4)
          .map((im) => ({ src: text(im?.src, 500), caption: text(im?.caption, 160) })).filter((im) => im.src);
        const out = { year_label: text(b.year, 20), title: text(b.title, 120), body: text(b.text, 700), images,
          source_url: text(b.sourceUrl, 500), city_id: text(b.cityId, 40), sort_order: Number(b.order) || 0,
          motif: /^[a-z]{0,20}$/.test(b.motif || '') ? b.motif || '' : '',
          // one paragraph per event: the old memory/argued boxes are gone; memory_source_url is now the optional second source
          memory: '', memory_source_url: text(b.memorySourceUrl, 500), argued: '',
          hidden: b.hidden === true || b.hidden === 'true' };
        if (!out.year_label || !out.title || !out.body) return { error: 'An event needs a year, a title and a short paragraph.' };
        if (out.memory_source_url && !/^https?:\/\//i.test(out.memory_source_url)) return { error: 'The second source must be a link starting with https://' };
        if (images.some((im) => !/^https:\/\/[^\s]+$/i.test(im.src))) return { error: 'Photo links must start with https://' };
        if (!(await one('SELECT 1 FROM cities WHERE id = $1', [out.city_id], c))) return { error: 'Pick a city.' };
        return out;
      },
      // sort_order is set by the editor here (the place on the timeline), and moving or hiding an event is not a rewording.
      columns: ['city_id', 'year_label', 'title', 'body', 'images', 'source_url', 'sort_order', 'motif', 'memory', 'memory_source_url', 'argued', 'hidden'],
      wording: ['city_id', 'year_label', 'title', 'body', 'images', 'source_url', 'memory', 'memory_source_url', 'argued'],
      // Timeline photos carry their credit inside the caption ("What it shows. Photo: author, licence"),
      // which is how the website shows it; the other photos of the event are left exactly as they are.
      photos: {
        max: 4,
        list: (row) => row.images || [],
        put: (row, i, im) => {
          const images = [...(row.images || [])];
          const caption = [im.caption.replace(/[.\s]+$/, ''), `Photo: ${im.credit}`].filter(Boolean).join('. ');
          images[i] = { src: im.src, caption: caption.slice(0, 300) };
          return { images };
        },
      },
    },
    greeting: {
      table: 'greetings', path: 'greetings',
      read: async (b) => {
        const out = { word: text(b.word, 40), native: text(b.native, 60), language: text(b.language, 40), source_url: text(b.sourceUrl, 500) };
        if (!out.word || !out.language) return { error: 'A greeting needs the word and its language.' };
        return out;
      },
      columns: ['word', 'native', 'language', 'source_url'],
      wording: ['word', 'native', 'language', 'source_url'],
    },
    // Traditional recipes for the dishes in a city's Food section (the Explore page's Food option). A recipe has
    // its own check, so writing one never takes the dish off the website. Family recipes may have no web page:
    // then "told_by" (whose recipe, and where) is the source the checker confirms.
    recipe: {
      table: 'recipes', path: 'recipes',
      read: async (b, c) => {
        const lines = (v, n, max) => (Array.isArray(v) ? v : String(v || '').split('\n')).map((x) => text(x, max)).filter(Boolean).slice(0, n);
        const out = { fact_id: Number(b.factId), ingredients: lines(b.ingredients, 40, 200), steps: lines(b.steps, 30, 600),
          told_by: text(b.toldBy, 200), source_url: text(b.sourceUrl, 500) };
        if (!out.ingredients.length || !out.steps.length) return { error: 'A recipe needs its ingredients and its steps.' };
        if (!out.told_by && !out.source_url) return { error: 'Say where the recipe comes from: whose recipe it is, or a link to the book or page.' };
        const dish = await one(`SELECT 1 FROM facts f JOIN sections s ON s.id = f.section_id WHERE f.id = $1 AND s.slug = 'food'`, [out.fact_id], c);
        if (!dish) return { error: 'Pick a dish from a city\'s Food section.' };
        const other = await one('SELECT id FROM recipes WHERE fact_id = $1', [out.fact_id], c);
        if (other && other.id !== Number(b.id)) return { error: 'This dish already has a recipe. Open it and change that one.' };
        return out;
      },
      columns: ['fact_id', 'ingredients', 'steps', 'told_by', 'source_url'],
      wording: ['fact_id', 'ingredients', 'steps', 'told_by', 'source_url'],
      sourced: (row) => !!(row.source_url || row.told_by),
    },
    // Heritage places (from Aksh's workbooks): a point on the map with a short description.
    // Aksh's extra research columns stay in `details`; the editor page changes only these.
    place: {
      table: 'heritage_places', path: 'places',
      read: async (b, c) => {
        const coord = (v, max) => (v === '' || v == null ? null : Number.isFinite(Number(v)) && Math.abs(Number(v)) <= max ? Number(v) : NaN);
        const out = { city_id: text(b.cityId, 40), name: text(b.name, 160), subcategory: text(b.subcategory, 120),
          description: text(b.description, 1500), latitude: coord(b.latitude, 90), longitude: coord(b.longitude, 180),
          source_url: text(b.sourceUrl, 500), hidden: b.hidden === true || b.hidden === 'true' };
        if (!out.name) return { error: 'A place needs a name.' };
        if (Number.isNaN(out.latitude) || Number.isNaN(out.longitude)) return { error: 'Latitude and longitude must be numbers, like 24.5764 and 73.6835.' };
        if (!(await one('SELECT 1 FROM cities WHERE id = $1', [out.city_id], c))) return { error: 'Pick a city.' };
        return out;
      },
      // Hiding or showing a place is not a rewording, so it does not send the place back to be checked.
      columns: ['city_id', 'name', 'subcategory', 'description', 'latitude', 'longitude', 'source_url', 'hidden'],
      wording: ['city_id', 'name', 'subcategory', 'description', 'latitude', 'longitude', 'source_url'],
      // A place has one photo: image_url, its credit in image_license, and the page the credit links to in
      // details.image_original (where the Cloudinary copy keeps it too). An old page link is removed, never
      // left pointing at the old photo.
      photos: {
        max: 1,
        list: (row) => (row.image_url ? [{ src: row.image_url, credit: row.image_license, page: row.details?.image_original || '' }] : []),
        put: (row, i, im) => {
          const { image_original, ...details } = row.details || {};
          return { image_url: im.src, image_license: im.credit, details: im.page ? { ...details, image_original: im.page } : details };
        },
      },
    },
  };
  const JSON_COLUMNS = ['options', 'images', 'image', 'details', 'ingredients', 'steps'];
  const changed = () => err(409, 'This changed after you opened it. Reload the page and check the new version.');

  for (const [entity, k] of Object.entries(kinds)) {
    const val = (row, col) => (JSON_COLUMNS.includes(col) ? JSON.stringify(row[col]) : row[col]);
    const same = (a, b, cols) => cols.every((col) => JSON.stringify(a[col]) === JSON.stringify(b[col]));
    const check = (out) => (out.source_url && !isUrl(out.source_url) ? 'The source must be a link starting with http:// or https://.' : null);

    r.post(`/api/admin/${k.path}`, { role: 'editor' }, async ({ body, user }) => {
      const out = await k.read(body, db);
      if (out.error || check(out)) return err(400, out.error || check(out));
      const row = await transaction(db, async (c) => {
        // New items go to the end, unless the kind lets the editor choose the place (timeline events).
        const own = k.columns.includes('sort_order') && out.sort_order;
        const cols = [...k.columns.filter((col) => col !== 'sort_order' || own), 'created_by', 'updated_by', 'authors', ...(own ? [] : ['sort_order'])];
        const vals = [...cols.filter((col) => k.columns.includes(col)).map((col) => val(out, col)), user.id, user.id, [user.id]];
        const created = await one(`INSERT INTO ${k.table} (${cols.join(', ')})
          VALUES (${vals.map((_, i) => `$${i + 1}`).join(', ')}${own ? '' : `, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM ${k.table})`})
          RETURNING *`, vals, c);
        await log(c, user.id, 'create', entity, created.id, null, created);
        return created;
      });
      return json(201, { [entity]: row });
    });

    r.put(`/api/admin/${k.path}/:id`, { role: 'editor' }, async ({ params, body, user }) => {
      const before = await one(`SELECT * FROM ${k.table} WHERE id = $1`, [Number(params.id)]);
      if (!before) return err(404, 'Not found.');
      const out = await k.read(body, db);
      if (out.error || check(out)) return err(400, out.error || check(out));
      if (same(before, out, k.columns)) return json(200, { [entity]: before });
      const worded = !same(before, out, k.wording);
      const reword = worded && before.status === 'verified';
      // whoever changes the words becomes one of their authors, so they cannot be the one to check them
      const authors = !worded ? before.authors : reword ? [user.id] : [...new Set([...(before.authors || []), user.id])];
      const row = await transaction(db, async (c) => {
        const sets = k.columns.map((col, i) => `${col} = $${i + 2}`).join(', ');
        const n = k.columns.length;
        const updated = await one(`UPDATE ${k.table} SET ${sets}, updated_by = $${n + 2}, authors = $${n + 3}, updated_at = now()
          ${reword ? ", status = 'needs_check', verified_by = NULL, verified_at = NULL" : ''}
          WHERE id = $1 RETURNING *`, [before.id, ...k.columns.map((col) => val(out, col)), user.id, authors], c);
        await log(c, user.id, 'update', entity, before.id, before, updated);
        return updated;
      });
      return json(200, { [entity]: row, backToCheck: reword });
    });

    // body: { updatedAt } — the version the checker had open. Without it, the version on the server is used.
    r.post(`/api/admin/${k.path}/:id/verify`, { role: 'editor' }, async ({ params, user, body }) => {
      const before = await one(`SELECT * FROM ${k.table} WHERE id = $1`, [Number(params.id)]);
      if (!before) return err(404, 'Not found.');
      if (before.status === 'verified') return json(200, { [entity]: before });
      if (!(k.sourced ? k.sourced(before) : before.source_url)) return err(400, 'Add a source link before verifying.');
      if ((before.authors || []).includes(user.id)) {
        return err(403, 'You wrote or changed some of these words, so a different teammate has to check and verify them.');
      }
      const seen = body.updatedAt ? new Date(body.updatedAt) : before.updated_at;
      if (Number.isNaN(seen.getTime()) || Math.abs(seen - before.updated_at) >= 1) return changed();
      const row = await transaction(db, async (c) => {
        // only if nobody changed it in between (compared to the millisecond, like the page's copy)
        const updated = await one(`UPDATE ${k.table} SET status = 'verified', verified_by = $2, verified_at = now(), authors = '{}'
          WHERE id = $1 AND status = 'needs_check' AND date_trunc('milliseconds', updated_at) = date_trunc('milliseconds', $3::timestamptz)
          RETURNING *`, [before.id, user.id, before.updated_at], c);
        if (updated) await log(c, user.id, 'verify', entity, before.id, before, updated);
        return updated;
      });
      return row ? json(200, { [entity]: row }) : changed();
    });

    r.post(`/api/admin/${k.path}/:id/unverify`, { role: 'editor' }, async ({ params, user }) => {
      const before = await one(`SELECT * FROM ${k.table} WHERE id = $1`, [Number(params.id)]);
      if (!before) return err(404, 'Not found.');
      const row = await transaction(db, async (c) => {
        const updated = await one(`UPDATE ${k.table} SET status = 'needs_check', verified_by = NULL, verified_at = NULL
          WHERE id = $1 RETURNING *`, [before.id], c);
        await log(c, user.id, 'unverify', entity, before.id, before, updated);
        return updated;
      });
      return json(200, { [entity]: row });
    });

    // Replace one photo (or add one where there is room), keeping the item's words as they are.
    // body: { src, page, credit, caption, updatedAt }. A new photo and its credit are new content, so a live item
    // goes back to 'needs_check', and the person who swapped the photo cannot be the one to verify it.
    if (k.photos) r.put(`/api/admin/${k.path}/:id/photo/:index`, { role: 'editor' }, async ({ params, body, user }) => {
      const before = await one(`SELECT * FROM ${k.table} WHERE id = $1`, [Number(params.id)]);
      if (!before) return err(404, 'Not found.');
      const index = Number(params.index), have = k.photos.list(before).length;
      if (!Number.isInteger(index) || index < 0 || index > have || index >= k.photos.max) return err(400, 'There is no such photo to replace.');
      if (body.updatedAt) {
        const seen = new Date(body.updatedAt);
        if (Number.isNaN(seen.getTime()) || Math.abs(seen - before.updated_at) >= 1) return changed();
      }
      const im = { src: text(body.src, 500), page: text(body.page, 500), credit: text(body.credit, 200), caption: text(body.caption, 160) };
      if (!/^https:\/\/[^\s]+$/i.test(im.src)) return err(400, 'Upload a photo, or paste a link that starts with https://');
      if (im.page && !isUrl(im.page)) return err(400, "The photo's page must be a link starting with http:// or https://");
      if (!im.credit) return err(400, 'Add the credit for the new photo: who took or made it, and its licence.');
      const set = k.photos.put(before, index, im);
      const cols = Object.keys(set);
      if (same(before, set, cols)) return json(200, { [entity]: before });
      const reword = before.status === 'verified';
      const authors = reword ? [user.id] : [...new Set([...(before.authors || []), user.id])];
      const row = await transaction(db, async (c) => {
        const updated = await one(`UPDATE ${k.table} SET ${cols.map((col, i) => `${col} = $${i + 2}`).join(', ')},
          updated_by = $${cols.length + 2}, authors = $${cols.length + 3}, updated_at = now()
          ${reword ? ", status = 'needs_check', verified_by = NULL, verified_at = NULL" : ''}
          WHERE id = $1 RETURNING *`, [before.id, ...cols.map((col) => val(set, col)), user.id, authors], c);
        await log(c, user.id, 'update', entity, before.id, before, updated);
        return updated;
      });
      return json(200, { [entity]: row, backToCheck: reword });
    });

    r.delete(`/api/admin/${k.path}/:id`, { role: 'editor' }, async ({ params, user }) => {
      const before = await one(`SELECT * FROM ${k.table} WHERE id = $1`, [Number(params.id)]);
      if (!before) return err(404, 'Not found.');
      await transaction(db, async (c) => {
        await c.query(`DELETE FROM ${k.table} WHERE id = $1`, [before.id]);
        await log(c, user.id, 'delete', entity, before.id, before, null);
      });
      return json(200, { ok: true });
    });
  }

  // ---------------------------------------------------------------- the "To check" inbox
  // Everything waiting for a check, across every kind of content, with the last version that was live (from the
  // History log) so the checker can see exactly what changed. Items the asker wrote are marked: they cannot verify those.
  r.get('/api/admin/inbox', { role: 'editor' }, async ({ user }) => {
    const KINDS = [
      ['fact', 'facts', 'facts', "x.title AS label, x.body AS text, s.city_id AS city", 'JOIN sections s ON s.id = x.section_id'],
      ['quiz', 'quiz', 'quiz_questions', "x.question AS label, x.options::text AS text, x.city_id AS city", ''],
      ['timeline', 'timeline', 'timeline_events', "x.year_label || ' · ' || x.title AS label, x.body AS text, x.city_id AS city", ''],
      // Hidden places are kept off the map, so they wait in the Places tab rather than here.
      ['place', 'places', 'heritage_places', "x.name AS label, x.description AS text, x.city_id AS city", '', 'AND NOT x.hidden'],
      ['recipe', 'recipes', 'recipes', "f.title || ': recipe' AS label, 'From: ' || x.told_by || '. You need: ' || (SELECT string_agg(v, '; ') FROM jsonb_array_elements_text(x.ingredients) v) || '. Method: ' || (SELECT string_agg(v, ' / ') FROM jsonb_array_elements_text(x.steps) v) AS text, s.city_id AS city", 'JOIN facts f ON f.id = x.fact_id JOIN sections s ON s.id = f.section_id'],
      ['greeting', 'greetings', 'greetings', "x.word || ' (' || x.language || ')' AS label, x.native AS text, '' AS city", ''],
    ];
    const items = [];
    for (const [entity, path, table, cols, join, also = ''] of KINDS) {
      const rows = (await db.query(`SELECT x.id, x.source_url, x.updated_at, x.authors, ${cols},
          (SELECT l.after FROM content_log l WHERE l.entity = $1 AND l.entity_id = x.id::text AND l.action = 'verify' ORDER BY l.at DESC, l.id DESC LIMIT 1) AS was_live
        FROM ${table} x ${join} WHERE x.status = 'needs_check' ${also} ORDER BY x.updated_at DESC LIMIT 400`, [entity])).rows;
      for (const x of rows) {
        const was = x.was_live;
        const wasText = was && (was.body ?? was.description ?? (was.options ? JSON.stringify(was.options) : null) ?? (was.steps ? JSON.stringify(was.steps) : null) ?? was.native ?? null);
        items.push({ kind: entity, path, id: x.id, city: x.city, label: x.label, text: x.text, source: x.source_url, updatedAt: x.updated_at,
          wasLive: wasText, mine: (x.authors || []).includes(user.id) });
      }
    }
    const letters = (await db.query('SELECT id, name, draft, draft_by, draft_at, letter FROM cities WHERE draft IS NOT NULL')).rows
      .map((c) => ({ kind: 'letter', id: c.id, city: c.id, label: `${c.name}: city letter`, text: (c.draft.letter || []).join('\n\n'),
        wasLive: (c.letter || []).join('\n\n'), source: c.draft.sources?.[0]?.[1] || '', updatedAt: c.draft_at, mine: c.draft_by === user.id }));
    return json(200, { items: [...letters, ...items] });
  });

  // ---------------------------------------------------------------- history
  r.get('/api/admin/log', { role: 'editor' }, async () => {
    const rows = (await db.query(`SELECT l.id, l.action, l.entity, l.entity_id, l.at, u.name AS user_name,
      COALESCE(l.after->>'title', l.before->>'title', l.after->>'question', l.before->>'question', l.after->>'name', l.before->>'name', l.after->>'word', l.before->>'word') AS label
      FROM content_log l LEFT JOIN users u ON u.id = l.user_id ORDER BY l.at DESC, l.id DESC LIMIT 200`)).rows;
    return json(200, { log: rows });
  });

  // ---------------------------------------------------------------- team
  r.get('/api/admin/users', { role: 'admin' }, async () => {
    const rows = (await db.query(`SELECT * FROM users ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END, id LIMIT 500`)).rows;
    return json(200, { users: rows.map(publicUser) });
  });

  r.put('/api/admin/users/:id/role', { role: 'admin' }, async ({ params, body, user }) => {
    const role = String(body.role || '');
    if (!ROLES.includes(role)) return err(400, 'Role must be learner, editor or admin.');
    const target = await one('SELECT * FROM users WHERE id = $1', [Number(params.id)]);
    if (!target) return err(404, 'No such person.');
    if (target.id === user.id && role !== 'admin') {
      const admins = (await one("SELECT COUNT(*)::int AS n FROM users WHERE role = 'admin'", [])).n;
      if (admins <= 1) return err(400, 'You are the only admin. Make someone else admin first.');
    }
    const row = await transaction(db, async (c) => {
      const updated = await one('UPDATE users SET role = $2 WHERE id = $1 RETURNING *', [target.id, role], c);
      await log(c, user.id, 'role', 'user', target.id, { name: target.name, role: target.role }, { name: target.name, role });
      return updated;
    });
    return json(200, { user: publicUser(row) });
  });

  // The very first admin: works only while there is no admin at all, and needs the setup code
  // stored in the ADMIN_SETUP_CODE environment variable on Vercel.
  r.post('/api/admin/claim', { role: 'learner', limit: true }, async ({ body, user }) => {
    const admins = (await one("SELECT COUNT(*)::int AS n FROM users WHERE role = 'admin'", [])).n;
    if (admins > 0) return err(403, 'This site already has an admin. Ask them to give you a role.');
    const given = Buffer.from(String(body.code || '')), wanted = Buffer.from(adminSetupCode || '');
    if (!adminSetupCode || given.length !== wanted.length || !timingSafeEqual(given, wanted)) return err(403, 'That setup code is not right.');
    const row = await transaction(db, async (c) => {
      const updated = await one("UPDATE users SET role = 'admin' WHERE id = $1 RETURNING *", [user.id], c);
      await log(c, user.id, 'role', 'user', user.id, { name: user.name, role: user.role }, { name: user.name, role: 'admin' });
      return updated;
    });
    return json(200, { user: publicUser(row) });
  });
}
