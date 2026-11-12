// Aksh's heritage places: imported already checked (live), and back under the four-eyes rule once anyone edits one.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

let t, learner, asha, neel;
before(async () => {
  t = await startServer();
  learner = await t.person('Learner');
  asha = await t.person('Asha', 'editor');
  neel = await t.person('Neel', 'editor');
});
after(() => t.stop());

const publicNames = async (city) => (await t.client()(`/api/cities/${city}/places`)).body.places.map((p) => p.name);

test('every place from both workbooks is imported; only sourced places without research notes stay live', async () => {
  const counts = Object.fromEntries((await t.db.query(
    "SELECT city_id, COUNT(*)::int AS n FROM heritage_places GROUP BY city_id")).rows.map((r) => [r.city_id, r.n]));
  assert.deepEqual(counts, { udaipur: 20, kolkata: 305 });
  const live = (await t.db.query("SELECT * FROM heritage_places WHERE status = 'verified'")).rows;
  assert.ok(live.length > 200 && live.every((p) => p.source_url && !/verify|review notes/i.test(p.description)));
  assert.equal((await publicNames('udaipur')).length, 0, 'no Udaipur place has a source yet');
  assert.equal((await publicNames('kolkata')).length, live.filter((p) => !p.hidden).length, 'hidden places stay off the map');
  const log = async (action) => (await t.db.query("SELECT COUNT(*)::int AS n FROM content_log WHERE entity = 'place' AND action = $1", [action])).rows[0].n;
  assert.equal(await log('verify'), 325);
  assert.equal(await log('unverify'), 325 - live.length, 'each place sent back is in History');
  const writers = (await t.db.query("SELECT * FROM heritage_places WHERE code = 'KOL-BLT-0001'")).rows[0];
  assert.equal(writers.name, "Writers' Building");
  assert.equal(writers.source_url, 'https://en.wikipedia.org/wiki/Writers%27_Building');
  assert.equal(writers.details.Architect_Builder, 'Thomas Lyon', 'the other research columns are kept');
});

test('only editors see the editor list', async () => {
  assert.equal((await learner('/api/admin/cities/udaipur/places')).status, 403);
  const r = await asha('/api/admin/cities/udaipur/places');
  assert.equal(r.status, 200);
  assert.equal(r.body.places.length, 20);
});

test('a place needs a source and a second person before it goes live, and goes back to check when edited', async () => {
  const lake = (await asha('/api/admin/cities/udaipur/places')).body.places.find((p) => p.name === 'Lake Pichola');
  assert.equal(lake.status, 'needs_check', 'sent back by the content-fixes migration: it had no source');
  const edit = (over) => asha(`/api/admin/places/${lake.id}`, { cityId: 'udaipur', name: lake.name, subcategory: lake.subcategory,
    description: lake.description, latitude: lake.latitude, longitude: lake.longitude, sourceUrl: '', ...over }, 'PUT');
  assert.equal((await edit({ latitude: 'north' })).status, 400, 'coordinates must be numbers');
  // the seed already cites Wikipedia (20261112150000), so add a different source: that is a change of wording
  assert.equal((await edit({ sourceUrl: 'https://www.britannica.com/place/Lake-Pichola' })).status, 200);
  assert.equal((await asha(`/api/admin/places/${lake.id}/verify`, {})).status, 403, 'four eyes');
  assert.equal((await neel(`/api/admin/places/${lake.id}/verify`, {})).status, 200);
  assert.ok((await publicNames('udaipur')).includes('Lake Pichola'));
  const r = await edit({ sourceUrl: 'https://www.britannica.com/place/Lake-Pichola', description: lake.description + ' Boats cross it.' });
  assert.equal(r.body.backToCheck, true);
  assert.ok(!(await publicNames('udaipur')).includes('Lake Pichola'), 'hidden again until re-checked');
});

test('the public list gives each place a few labelled research columns, never the research notes', async () => {
  const places = (await t.client()('/api/cities/kolkata/places')).body.places;
  assert.ok(places.every((p) => Array.isArray(p.more) && !('details' in p)));
  const writers = places.find((p) => p.name === "Writers' Building");
  if (writers) assert.ok(writers.more.some(([label, v]) => label === 'Architect or builder' && v === 'Thomas Lyon'));
  assert.ok(places.flatMap((p) => p.more).every(([, v]) => !/verif|requires|unknown|not yet/i.test(v)));
});

test("Kolkata keeps only Aksh's hand-picked places on the map; the rest are hidden, not deleted, and can come back", async () => {
  const rows = (await t.db.query("SELECT id, source_type, hidden FROM heritage_places WHERE city_id = 'kolkata'")).rows;
  assert.equal(rows.length, 305, 'nothing is deleted');
  assert.ok(rows.every((p) => p.hidden === (p.source_type !== 'Seed (manual)')));
  assert.equal(rows.filter((p) => !p.hidden).length, 75);
  assert.equal((await t.db.query("SELECT COUNT(*)::int AS n FROM heritage_places WHERE city_id = 'udaipur' AND hidden")).rows[0].n, 0);
  assert.equal((await t.db.query("SELECT COUNT(*)::int AS n FROM content_log WHERE entity = 'place' AND action = 'hide'")).rows[0].n, 230);

  const hid = (await t.db.query("SELECT id, name FROM heritage_places WHERE city_id = 'kolkata' AND hidden ORDER BY id LIMIT 1")).rows[0];
  await t.db.query("UPDATE heritage_places SET status = 'verified', source_url = 'https://example.org' WHERE id = $1", [hid.id]);
  assert.ok(!(await publicNames('kolkata')).includes(hid.name), 'a hidden place stays off the map even when checked');
  const shown = await asha(`/api/admin/places/${hid.id}`, { ...(await placeBody(hid.id)), hidden: false }, 'PUT');
  assert.equal(shown.status, 200);
  assert.equal(shown.body.backToCheck, false, 'showing a place again is not a rewording');
  assert.ok((await publicNames('kolkata')).includes(hid.name));
});

async function placeBody(id) {
  const p = (await t.db.query('SELECT * FROM heritage_places WHERE id = $1', [id])).rows[0];
  return { cityId: p.city_id, name: p.name, subcategory: p.subcategory, description: p.description,
    latitude: p.latitude ?? '', longitude: p.longitude ?? '', sourceUrl: p.source_url };
}
