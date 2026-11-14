# Testing

Prepared for Arjun (@Kannan-Arjun) with an AI assistant. My part in Virasat: I tested the site on my phone and laptop.

## How Virasat is tested

Virasat uses automatic tests and hands-on checks on real screens.

### Automatic tests

- At the checked main commit `40d1046`, the project has 16 test files in the `test/` folder.
- They cover sign-in, the editor, classes, the passport, points, photos, city content and other checks.
- `.github/workflows/test.yml` runs `npm ci` and `npm test` with Node.js 22 on every push and pull request. The workflow is named "Tests".
- The team should merge changes only after the Tests check is green.
- The separate [pages test pull request #86](https://github.com/jatinmangal0/virasat/pull/86) adds two tests in `test/pages.test.js`. With that file added to the checked main commit, the assistant ran the full suite on 14 November 2026: **95 passed, 0 failed**. Counts change as tests are added.
- Run only the new checks with `node --test test/pages.test.js`. They read the HTML files and check the 404 page title, the Privacy heading, and links to `/`. They do not test live HTTP responses, visual layout, or privacy contact details.

### Hands-on checks

Use this checklist whenever a page changes. It is a testing checklist, not a claim that every combination has already been checked.

| Screen | What to look at |
| --- | --- |
| Small phone (320 to 360 px wide) | Nothing is cut off; buttons are easy to tap |
| Normal phone | The street, letter, timeline and Explore all fit |
| Laptop and wide screen | The street ends cleanly; the map fills the screen |
| Day mode and night mode | Text is readable in both; the sky and street change |

### What I checked

- I checked Virasat on a phone.
- I also checked Virasat on a laptop.
- Exact device models, cities, pages and individual findings have not yet been recorded here.
- Separately, the AI assistant inspected the 404 and privacy HTML and ran the supplied page tests on my behalf: both passed.
- The assistant also ran the full suite with the new tests: 95 passed, 0 failed. These automated checks are separate from my hands-on testing.

### Problems found and fixed

A documented team finding was the timeline thread drawing over event photos. Merged [pull request #58](https://github.com/jatinmangal0/virasat/pull/58) clips the overlay thread around visible event circles so it remains behind the photos. The PR records checks across Udaipur and Kolkata, phone and desktop widths, and day and night modes. This is a team-reported fix, not a claim that I personally discovered it.

No specific personal bug report or fix was supplied for this document.

_Drafted and checked against the repository by an AI assistant on Arjun's behalf. Arjun confirmed phone and laptop testing; detailed personal observations remain to be recorded._
