// Checks the sitemap built at deploy time: the home page plus each city and its Explore page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sitemap } from '../scripts/build-pages.js';

test('the sitemap lists the home page, each city and its Explore page', () => {
  const xml = sitemap([{ id: 'udaipur' }, { id: 'kolkata' }], 'https://example.org');
  assert.match(xml, /<loc>https:\/\/example\.org\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/example\.org\/udaipur<\/loc>/);
  assert.match(xml, /<loc>https:\/\/example\.org\/kolkata\/explore<\/loc>/);
  assert.equal(xml.match(/<url>/g).length, 5);
});
