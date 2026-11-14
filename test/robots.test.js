// Checks robots.txt: search engines may read the site, but never the editor page or the API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const robots = readFileSync(new URL('../server/public/robots.txt', import.meta.url), 'utf8');

test('robots.txt keeps search engines out of /admin and /api/', () => {
  assert.match(robots, /^Disallow: \/admin$/m);
  assert.match(robots, /^Disallow: \/api\/$/m);
});

test('robots.txt points to the sitemap', () => {
  assert.match(robots, /^Sitemap: https:\/\/www\.virasatinfo\.in\/sitemap\.xml$/m);
});
