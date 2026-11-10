// Google ratings on the Food page's shop boards: asked for live, only the place ID is kept, and with no key
// (or when Google fails) the page simply shows no ratings.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { makeGooglePlaces, googlePlacesFromEnv } from '../server/lib/google-places.js';

const calls = [];
const fakeFetch = async (url, opts = {}) => {
  calls.push({ url, body: opts.body ? JSON.parse(opts.body) : null, key: opts.headers['X-Goog-Api-Key'] });
  const ok = (j) => ({ ok: true, status: 200, json: async () => j });
  if (url.endsWith(':searchText')) {
    const q = JSON.parse(opts.body).textQuery;
    if (/^Nowhere/.test(q)) return ok({});
    if (/^Broken/.test(q)) return { ok: false, status: 500, json: async () => ({}) };
    return ok({ places: [{ id: `g-${q.split(',')[0]}`, rating: 4.4, userRatingCount: 12345, googleMapsUri: 'https://maps.google.com/?cid=1' }] });
  }
  return ok({ id: decodeURIComponent(url.split('/').pop()), rating: 4.6, userRatingCount: 200, googleMapsUri: 'https://maps.google.com/?cid=2' });
};

let t, off, shop;
before(async () => {
  t = await startServer({ googlePlaces: makeGooglePlaces({ key: 'k', fetchFn: fakeFetch }) });
  off = await startServer();
  for (const db of [t.db, off.db]) {
    await db.query('UPDATE heritage_places SET hidden = true');
    await db.query(`INSERT INTO heritage_places (city_id, name, category, subcategory, status, latitude, longitude)
      VALUES ('kolkata', 'Sweet Shop', 'Living Culture', 'Culinary & Foodways Ecosystem', 'verified', 22.5, 88.3),
             ('kolkata', 'Nowhere Cafe', 'Living Culture', 'Culinary & Foodways Ecosystem', 'verified', NULL, NULL),
             ('kolkata', 'Broken Diner', 'Living Culture', 'Culinary & Foodways Ecosystem', 'verified', NULL, NULL),
             ('kolkata', 'Old Fort', 'Built Heritage', 'Fort', 'verified', 22.5, 88.3)`);
  }
  shop = (await t.db.query("SELECT id FROM heritage_places WHERE name = 'Sweet Shop'")).rows[0].id;
});
after(() => { t.stop(); off.stop(); });

test('without a key nothing is asked of Google', async () => {
  assert.equal(googlePlacesFromEnv(() => ''), null);
  const r = await (await off.person('L'))('/api/cities/kolkata/ratings');
  assert.deepEqual(r.body, { on: false, ratings: {} });
});

test('food shops get a rating and count; only the place ID is stored', async () => {
  const get = await t.person('L');
  const r = await get('/api/cities/kolkata/ratings');
  assert.equal(r.status, 200);
  assert.equal(r.body.on, true);
  assert.deepEqual(r.body.ratings, { [shop]: { rating: 4.4, count: 12345, url: 'https://maps.google.com/?cid=1' } }, 'no match and failures are left out');
  assert.ok(!calls.some((c) => c.body?.textQuery?.startsWith('Old Fort')), 'not the non-food places');
  const first = calls.find((c) => c.body?.textQuery === 'Sweet Shop, Kolkata');
  assert.ok(first.body.locationBias, 'searched near its map position');
  assert.equal(first.key, 'k');
  const row = (await t.db.query('SELECT * FROM heritage_places WHERE id = $1', [shop])).rows[0];
  assert.equal(row.google_place_id, 'g-Sweet Shop');
  calls.length = 0;
  const again = await get('/api/cities/kolkata/ratings');
  assert.equal(again.body.ratings[shop].rating, 4.6, 'the next visit asks by ID');
  assert.ok(calls.some((c) => c.url.endsWith('/places/g-Sweet%20Shop')));
});
