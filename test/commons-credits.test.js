import { existsSync } from 'node:fs';
// Photo credits for places whose photo is a Commons file: filled from the Commons API at build time.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { fillCredits, creditFor } from '../scripts/commons-credits.js';

const asked = [];
const fakeFetch = async (url) => {
  asked.push(decodeURIComponent(url));
  const ok = (j) => ({ ok: true, status: 200, json: async () => j });
  if (url.includes('Unknown')) return ok({ query: { pages: { '-1': { missing: '' } } } });
  return ok({ query: { pages: { 1: { imageinfo: [{ extmetadata: { Artist: { value: '<a href="x">Asha Roy</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } } }] } } } });
};

let t;
before(async () => {
  t = await startServer();
  await t.db.query(`INSERT INTO heritage_places (city_id, name, category, status, image_url, image_license) VALUES
    ('kolkata', 'Shop A', 'Food', 'verified', 'https://commons.wikimedia.org/wiki/Special:FilePath/Shop_A.jpg', ''),
    ('kolkata', 'Shop B', 'Food', 'verified', 'https://commons.wikimedia.org/wiki/Special:FilePath/Unknown.jpg', ''),
    ('kolkata', 'Shop C', 'Food', 'verified', 'https://commons.wikimedia.org/wiki/Special:FilePath/Shop_C.jpg', 'Already credited'),
    ('kolkata', 'Shop D', 'Food', 'verified', 'https://example.com/d.jpg', '')`);
});
after(() => t.stop());

test('credits come from Commons in the site\'s usual form', async () => {
  assert.equal(await creditFor('Shop_A.jpg', fakeFetch), 'Asha Roy, CC BY-SA 4.0, via Wikimedia Commons');
  asked.length = 0;
  assert.ok(await fillCredits(t.db, fakeFetch, () => {}) >= 1);
  const shops = (await t.db.query("SELECT name FROM heritage_places WHERE image_url LIKE '%Special:FilePath/%' AND name IN ('Bhim Chandra Nag', 'Indian Coffee House', 'Nizam''s', 'Mitra Cafe')")).rows;
  assert.equal(shops.length, 4, 'the four food shops got their photos');
  const rows = Object.fromEntries((await t.db.query("SELECT name, image_license FROM heritage_places WHERE name LIKE 'Shop _'")).rows.map((r) => [r.name, r.image_license]));
  assert.equal(rows['Shop A'], 'Asha Roy, CC BY-SA 4.0, via Wikimedia Commons');
  assert.equal(rows['Shop B'], '', 'no answer, no credit');
  assert.equal(rows['Shop C'], 'Already credited', 'an existing credit is kept');
  assert.ok(!asked.some((u) => u.includes('example.com')), 'only Commons files are asked about');
});

test('the three Udaipur dishes show the team\'s own photos, which are not sent to Commons for a credit', async () => {
  await fillCredits(t.db, fakeFetch, () => {});
  const rows = (await t.db.query(`SELECT f.title, f.image FROM facts f JOIN sections s ON s.id = f.section_id
    WHERE s.city_id = 'udaipur' AND f.title IN ('Dal Baati Churma', 'Gatte ki Sabzi', 'Ker Sangri')`)).rows;
  assert.equal(rows.length, 3);
  for (const r of rows) {
    assert.match(r.image.src, /^assets\/food\/udaipur\/dishes\/[a-z-]+\.webp$/, `${r.title} has the team's photo`);
    assert.ok(existsSync(new URL('../server/public/' + r.image.src, import.meta.url)), `${r.title}: the file is in the site`);
    assert.equal(r.image.credit, '');
  }
});
