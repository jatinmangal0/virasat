// Points and progress: worked out on the server, and each thing pays only once.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

let t, me, questions;
before(async () => {
  t = await startServer();
  await t.db.query("UPDATE quiz_questions SET status = 'verified' WHERE city_id = 'kolkata'");
  questions = (await t.db.query("SELECT id, answer_index FROM quiz_questions WHERE city_id = 'kolkata' ORDER BY id")).rows;
  me = await t.person('Ravi');
});
after(() => t.stop());

test('progress needs a login', async () => {
  const anon = t.client();
  assert.equal((await anon('/api/progress')).status, 401);
  assert.equal((await anon('/api/progress/visit', { city: 'udaipur' })).status, 401);
});

test('opening a city pays 10 points the first time only', async () => {
  assert.equal((await me('/api/progress/visit', { city: 'paris' })).status, 400);
  let r = await me('/api/progress/visit', { city: 'udaipur' });
  assert.deepEqual(r.body, { earned: 10, points: 10 });
  r = await me('/api/progress/visit', { city: 'udaipur' });
  assert.deepEqual(r.body, { earned: 0, points: 10 });
});

test('reading a section pays 5 points once and is remembered', async () => {
  assert.equal((await me('/api/progress/section', { city: 'udaipur', section: 'nope' })).status, 400);
  assert.equal((await me('/api/progress/section', { city: 'udaipur', section: 'food' })).body.earned, 5);
  assert.equal((await me('/api/progress/section', { city: 'udaipur', section: 'food' })).body.earned, 0);
  const p = (await me('/api/progress')).body;
  assert.deepEqual(p.covered, [{ city: 'udaipur', section: 'food' }]);
  assert.equal(p.points, 15);
});

// A round as the website plays it: each answer is checked, then the round is sent.
async function play(answers) {
  for (const a of answers) await me('/api/quiz/check', a);
  return me('/api/progress/quiz', { city: 'kolkata', answers });
}

test('the server marks the quiz and pays only for improvement', async () => {
  const answers = (right) => questions.map((q, i) => ({ id: q.id, choice: i < right ? q.answer_index : (q.answer_index + 1) % 4 }));
  let r = await play(answers(3));
  assert.equal(r.status, 201);
  assert.deepEqual([r.body.score, r.body.total, r.body.earned], [3, 5, 30]);
  r = await play(answers(2));
  assert.equal(r.body.earned, 0, 'a worse score earns nothing');
  r = await play(answers(5));
  assert.equal(r.body.earned, 20, 'beating your best pays the difference');
  r = await play(answers(5));
  assert.equal(r.body.earned, 0);
  const p = (await me('/api/progress')).body;
  assert.equal(p.points, 65);
  assert.deepEqual(p.quizzes.map((q) => [q.city, q.best, q.total, q.attempts]), [['kolkata', 5, 5, 4]]);
});

test('a quiz with nothing verified cannot be submitted, and faked scores are ignored', async () => {
  assert.equal((await me('/api/progress/quiz', { city: 'udaipur', answers: [] })).status, 400);
  const r = await me('/api/progress/quiz', { city: 'kolkata', answers: [], score: 5, total: 5 });
  assert.equal(r.body.score, 0, 'the server ignores a score the browser makes up');
});

test('looking up the answers first does not buy a perfect round: the first try counts', async () => {
  const wrongFirst = questions.map((q) => ({ id: q.id, choice: (q.answer_index + 1) % 4 }));
  for (const a of wrongFirst) {
    const r = await me('/api/quiz/check', a);
    assert.equal(r.body.answer, questions.find((q) => q.id === a.id).answer_index, 'the page is told the right answer, to teach');
  }
  const perfect = questions.map((q) => ({ id: q.id, choice: q.answer_index }));
  const r = await play(perfect);
  assert.equal(r.body.score, 0, 'marked by the first choice of the round');
  const unchecked = await me('/api/progress/quiz', { city: 'kolkata', answers: perfect });
  assert.equal(unchecked.body.score, 0, 'answers never checked in this round count as wrong');
});


test('games and learning pay once per real thing, and made-up refs earn nothing', async () => {
  const you = await t.person('Meera');
  await t.db.query("UPDATE facts SET status = 'verified'");
  const fact = (await t.db.query("SELECT f.id FROM facts f JOIN sections s ON s.id = f.section_id WHERE s.city_id = 'udaipur' LIMIT 1")).rows[0].id;
  const kolkataFact = (await t.db.query("SELECT f.id FROM facts f JOIN sections s ON s.id = f.section_id WHERE s.city_id = 'kolkata' LIMIT 1")).rows[0].id;
  const act = (kind, ref, city = 'udaipur') => you('/api/progress/activity', { city, kind, ref });
  assert.equal((await t.client()('/api/progress/activity', { city: 'udaipur', kind: 'game_marigold', ref: 'puzzle:1' })).status, 401);
  assert.deepEqual((await act('game_marigold', 'puzzle:1')).body, { earned: 10, points: 10 });
  assert.equal((await act('game_marigold', 'puzzle:1')).body.earned, 0, 'a marigold pays once');
  assert.equal((await act('game_marigold', 'puzzle:1', 'kolkata')).body.earned, 10, 'each city is separate');
  assert.equal((await act('game_marigold', 'puzzle:4')).status, 400);
  assert.equal((await act('game_marigold', 'chess:1')).status, 400);
  assert.equal((await act('free_points', 'x')).status, 400);
  assert.equal((await act('learn_card', `f${fact}`)).body.earned, 2);
  assert.equal((await act('learn_card', `f${kolkataFact}`)).status, 400, 'a fact of another city');
  assert.equal((await act('learn_card', 'f999999')).status, 400);
  assert.equal((await act('learn_place', `f${fact}`)).status, 400);
  assert.equal((await act('learn_check', `f${fact}`)).body.earned, 5);
  assert.equal((await act('learn_story', 'story')).body.earned, 20);
  const d = (await you('/api/progress/activity/udaipur')).body;
  assert.equal(d.points, 47);
  assert.deepEqual(d.done.sort(), ['game_marigold:puzzle:1', `learn_card:f${fact}`, `learn_check:f${fact}`, 'learn_story:story'].sort());
});
