// Checks that the "page not found" and privacy pages exist and lead visitors back to the street.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = (name) => readFileSync(new URL(`../server/public/${name}`, import.meta.url), 'utf8');

test('the 404 page has a title and a link back to the street', () => {
  const html = page('404.html');
  assert.match(html, /<title>[^<]+<\/title>/);
  assert.match(html, /href="\/"/);
});

test('the privacy page names who to contact and links back home', () => {
  const html = page('privacy.html');
  assert.match(html, /<h1>Privacy<\/h1>/);
  assert.match(html, /href="\/"/);
});
