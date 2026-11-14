# Aksh's Virasat GitHub tasks

Your GitHub username: **aksh-droid524**. You do 3 things from your own account, about 1 hour in all. Use a laptop, and sign in at github.com first.

## Task 1: your document (25 min)

1. Copy the text in the box at the end of this task into Notes. Replace every part in [square brackets] with what you really did. Read all of it; you may be asked about it.
2. Go to **github.com/jatinmangal0/virasat** and click the **docs** folder.
3. Click **Add file** > **Create new file**.
4. In the name box type exactly: `PLACES-DATA.md`
5. Paste your text in the big box. Click **Preview** to check, then back to **Edit**.
6. Click the green **Commit changes...** button. Message: `Add PLACES-DATA.md (Aksh)`
7. Pick **Create a new branch for this commit and start a pull request**. Branch name: `aksh-docs`. Never pick "commit directly to main".
8. Click **Propose changes**, then **Create pull request**.
9. Copy the page link (it ends in /pull/ and a number) and send it to Jatin.

Your text to paste:

````markdown
# Places data

Written by Aksh (@aksh-droid524). My part in Virasat: [one honest sentence, for example "I collected and checked the heritage places shown on the Explore map"].

## What it is

The Explore page shows a full-screen map of each city with heritage places on it: buildings, lakes, crafts, food spots and more. Each place has a name, a short description, a category, a photo and a position on the map.

## How the list was made

1. I built two spreadsheets: one for Udaipur and one for Kolkata. [Say how you found the places: books, official sites, maps, visits.]
2. A teammate checked the list before it went on the site.
3. On 27 October the spreadsheets were loaded into the website's database: 20 places for Udaipur and 305 for Kolkata.

## Quality over quantity

Many Kolkata rows had been collected automatically and were not good enough. On 9 November the team decided to show only the hand-picked places. The automatic ones were hidden, not deleted, so any of them can be brought back later from the editor page. On 11 November the map showed 95 hand-picked places (75 Kolkata, 20 Udaipur), and more checked places were added on 12 November.

## How to add or fix a place

On the editor page, open **Places**, find the place and press **Edit**. A changed place goes back to "Needs check" until a different teammate verifies it.

## What I learned

[Write 2 or 3 lines in your own words.]

_Drafted with an AI assistant from the project's records, then checked and edited by Aksh._
````

## Task 2: your code change (20 min)

1. On the repo page, open the folder named in the heading below (for `test/...` click **test**; for `server/public/...` click **server**, then **public**).
2. **Add file** > **Create new file**. Type the file name (just the last part, e.g. `pages.test.js`).
3. Copy the grey code box below and paste it exactly.
4. Click **Commit changes...**. Message: `Code change by Aksh`. Pick **Create a new branch**, name it `aksh-code`, then **Propose changes** > **Create pull request**.
5. In the description write: "Code drafted with an AI assistant; I added it and checked it."
6. Wait 1 to 2 minutes. A green tick next to **Tests** means it works. A red cross: send Jatin a screenshot.
7. Send the link to Jatin. Read the "What it does" line so you can explain it.

### 2. Aksh: `test/robots.test.js` (new)

**What it does:** checks `robots.txt`, the file that tells Google what not to show in search. It makes sure the editor page and the API stay hidden from search, and that the sitemap is listed.

```js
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
```

## Task 3: review a teammate (10 min)

You review: **Akriti**.

1. Open **github.com/jatinmangal0/virasat/pulls** and click their pull request.
2. Click the **Files changed** tab and read it.
3. Click the green **Review changes** button. Write 1 or 2 real sentences about it.
4. Pick **Approve**, then **Submit review**. Never click **Merge**; Jatin merges.

Stuck for 5 minutes? Send Jatin a screenshot.
