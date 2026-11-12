// Traditional recipes on Explore > Food: one per dish in a city's Food section, checked by a second teammate
// before they show, and writing one never takes the dish itself off the website.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

let t, asha, neel, learner, dish, other;
before(async () => {
  t = await startServer();
  asha = await t.person('Asha', 'editor');
  neel = await t.person('Neel', 'editor');
  learner = await t.person('Learner');
  const rows = (await t.db.query(`SELECT f.* FROM facts f JOIN sections s ON s.id = f.section_id
    WHERE s.city_id = 'kolkata' AND s.slug = 'food' ORDER BY f.sort_order, f.id`)).rows;
  [dish] = rows;
  await t.db.query("UPDATE facts SET status = 'verified', authors = '{}' WHERE id = $1", [dish.id]);
  // the dishes come with sourced recipes (20261112150000); start this dish with none, as an editor would
  await t.db.query('DELETE FROM recipes WHERE fact_id = $1', [dish.id]);
  other = (await t.db.query(`SELECT f.* FROM facts f JOIN sections s ON s.id = f.section_id WHERE s.slug <> 'food' LIMIT 1`)).rows[0];
});
after(() => t.stop());

const RECIPE = { ingredients: '1 litre milk\n2 tbsp lemon juice\n\n', steps: 'Boil the milk.\nAdd the lemon juice.', toldBy: "Asha's grandmother, Kolkata", sourceUrl: '' };
const publicDish = async () => {
  const c = (await learner('/api/cities')).body.cities.find((x) => x.id === 'kolkata');
  return c.sections.find((s) => s.id === 'food').items.find((f) => f.id === dish.id);
};

test('an editor adds a recipe; it waits for a check and the dish stays on the website', async () => {
  assert.equal((await learner('/api/admin/recipes', { ...RECIPE, factId: dish.id })).status, 403);
  assert.equal((await asha('/api/admin/recipes', { ...RECIPE, factId: other.id })).status, 400, 'only dishes in a Food section');
  assert.equal((await asha('/api/admin/recipes', { ...RECIPE, toldBy: '', factId: dish.id })).status, 400, 'it must say where it comes from');
  assert.equal((await asha('/api/admin/recipes', { ...RECIPE, steps: '', factId: dish.id })).status, 400, 'it needs steps');
  const r = await asha('/api/admin/recipes', { ...RECIPE, factId: dish.id });
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.recipe.ingredients, ['1 litre milk', '2 tbsp lemon juice'], 'one line each, empty lines dropped');
  assert.equal(r.body.recipe.status, 'needs_check');
  assert.equal((await asha('/api/admin/recipes', { ...RECIPE, factId: dish.id })).status, 400, 'one recipe per dish');
  const shown = await publicDish();
  assert.ok(shown, 'the dish is still on the website');
  assert.equal(shown.recipe, undefined, 'the unchecked recipe is not');
  const inbox = (await neel('/api/admin/inbox')).body.items.find((x) => x.kind === 'recipe');
  assert.match(inbox.label, /: recipe$/);
  assert.match(inbox.text, /grandmother/);
});

test('a family recipe with no link can be verified by someone else, and then shows', async () => {
  const x = (await t.db.query('SELECT * FROM recipes WHERE fact_id = $1', [dish.id])).rows[0];
  assert.equal((await asha(`/api/admin/recipes/${x.id}/verify`, {})).status, 403, 'not by its writer');
  assert.equal((await neel(`/api/admin/recipes/${x.id}/verify`, {})).status, 200);
  const shown = await publicDish();
  assert.deepEqual(shown.recipe, { ingredients: ['1 litre milk', '2 tbsp lemon juice'], steps: ['Boil the milk.', 'Add the lemon juice.'], from: "Asha's grandmother, Kolkata", src: '' });
  const editor = (await asha('/api/admin/cities/kolkata')).body.sections.find((s) => s.slug === 'food').facts.find((f) => f.id === dish.id);
  assert.equal(editor.recipe.id, x.id);
});

test('changing a live recipe sends it back to be checked, the dish stays live', async () => {
  const x = (await t.db.query('SELECT * FROM recipes WHERE fact_id = $1', [dish.id])).rows[0];
  const r = await neel(`/api/admin/recipes/${x.id}`, { ...RECIPE, id: x.id, factId: dish.id, steps: 'Boil the milk.\nCurdle it with lemon juice.' }, 'PUT');
  assert.equal(r.status, 200);
  assert.equal(r.body.backToCheck, true);
  const shown = await publicDish();
  assert.ok(shown);
  assert.equal(shown.recipe, undefined);
});
