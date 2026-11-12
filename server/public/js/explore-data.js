// What the flashcards and games are made of: the city's checked facts (by section), its full checked
// history, and its heritage places. Everything here comes from the database through the public API, so a
// new fact or event an editor checks turns up in the cards and games by itself.
import { fit } from './lib.js';
import { photoOf } from './places.js';

export const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
export const pick = (list, n) => shuffle(list).slice(0, n);

// ---------- what each thing is, so a question never mixes kinds (12 Nov, Jatin) ----------
// A question only offers answers from the same GROUP as the right one (a person among people, a dish among
// dishes, a building among places), and the same KIND first when there are enough (a lake among lakes).
// Groups: place, person, dish, culture (festivals, arts, music), transport, event (timeline). A fact with no
// group (a new "Fun Facts" card nobody has sorted yet) is left out of questions until it is added below.
const DECK_ABOUT = { landmarks: ['place', 'monument'], food: ['dish', 'dish'], festivals: ['culture', 'festival'] };
// By the fact's title (lower case). pic: the name of what the PHOTO shows, when the title is not that name;
// pic: false keeps the photo out of the photo games (it shows something else, or repeats another photo).
const FACT_ABOUT = {
  'lake pichola': { kind: 'water' },
  'fateh sagar lake': { kind: 'water' },
  'lakes that talk to each other': { group: 'lake fact', kind: 'lake fact', pic: false },  // same photo as Fateh Sagar; its text names both lakes
  'saheliyon-ki-bari': { kind: 'garden' },
  'howrah bridge (rabindra setu)': { kind: 'bridge' },
  'dakshineswar kali temple': { kind: 'sacred' },
  'kumartuli': { kind: 'quarter' },
  'college street (boi para)': { kind: 'quarter' },
  'mewar miniature painting': { kind: 'art' },
  'pichwai': { kind: 'art' },
  'kalighat painting': { kind: 'art' },
  'kathputli puppets': { kind: 'art' },
  'dharohar dance show': { kind: 'performance' },
  'rabindra sangeet': { kind: 'music', pic: false },     // the photo is Tagore and Indira Devi on stage, not "music"
  'a first for asia': { group: 'person', kind: 'person', pic: 'Rabindranath Tagore' },
  'an oscar for ray': { group: 'person', kind: 'person', pic: 'Satyajit Ray' },
  'kadambini ganguly': { group: 'person', kind: 'person' },
  'begum rokeya': { group: 'person', kind: 'person' },
  'maharana pratap': { group: 'person', kind: 'person', pic: false },  // the photo is a painting of the battle
  "india's first metro": { group: 'transport', kind: 'transport', pic: 'Kolkata Metro' },
  'trams since 1873': { group: 'transport', kind: 'transport', pic: 'Kolkata tram' },
  'yellow taxis': { group: 'transport', kind: 'transport', pic: 'Yellow Ambassador taxi' },
  'the sun on the walls': { group: 'emblem', kind: 'emblem', pic: false },
  'a bond film was shot here': { group: 'film', kind: 'film', pic: false },
};
function aboutFact(deck, title) {
  const [group = null, kind = null] = DECK_ABOUT[deck] || [];
  const o = FACT_ABOUT[String(title).trim().toLowerCase()] || {};
  return { group: o.group || group, kind: o.kind || kind, pic: o.pic === false ? null : o.pic || title };
}

// A heritage place's group and kind, from its subcategory. pic: false for a photo that shows something else.
const PLACE_PIC_OFF = new Set([
  "nizam's",                       // the photo is a kathi kebab roll, not the restaurant
  'shrinathji temple, nathdwara',  // the photo is a roadside sculpture in Nathdwara, not the temple
]);
export function aboutPlace(p) {
  const sub = p.subcategory || p.category || '';
  const group = /culinary|food/i.test(sub) ? 'eatery' : 'place';
  const kind = /lake|jheel|hydro|wetland|river/i.test(sub) ? 'water' : /sacred|temple|worship/i.test(sub) ? 'sacred'
    : /garden|park|maidan|natural/i.test(sub) ? 'garden' : /craft|guild|market|literary/i.test(sub) ? 'quarter'
    : /bridge|transport|industrial/i.test(sub) ? 'bridge' : 'monument';
  return { group, kind, pic: PLACE_PIC_OFF.has(String(p.name).trim().toLowerCase()) ? null : p.name };
}

// The same place told twice ("City Palace" and "City Palace Complex", "College Street (Boi Para)" and
// "College Street Book Market (Boi Para)") must never be two answers to one question.
const core = (name) => String(name).toLowerCase().replace(/\(.*?\)/g, ' ').replace(/\b(the|complex|book market|lake)\b/g, ' ')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function sameThing(a, b) {
  const x = core(a), y = core(b);
  return !!x && !!y && (x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `));
}

// Up to n wrong answers for `item` from `pool`: same kind first, then the same group, never another group,
// never the same thing under another name. `nameOf` reads the answer text.
export function distractors(item, pool, n, nameOf = (x) => x.name) {
  if (!item.group) return [];
  const others = pool.filter((x) => x !== item && x.group === item.group && !sameThing(nameOf(x), nameOf(item)));
  const ordered = [...shuffle(others.filter((x) => x.kind === item.kind)), ...shuffle(others.filter((x) => x.kind !== item.kind))];
  const out = [];
  for (const x of ordered) {
    if (out.length >= n) break;
    if (!out.some((y) => sameThing(nameOf(x), nameOf(y)))) out.push(x);
  }
  return out;
}

// One card per fact and per event: { id, deck, deckLabel, icon, title, text, year?, img?, credit?, src?, motif? }
export function cardsOf(run) {
  const { c } = run;
  const facts = c.sections.flatMap((s) => s.items.map((f) => ({
    id: `f${f.id}`, deck: s.id, deckLabel: s.label, icon: s.icon, title: f.title, text: f.text, src: f.src,
    img: f.image?.src ? fit(f.image.src, 720) : null, credit: f.image?.credit || '', page: f.image?.page || '',
    ...aboutFact(s.id, f.title),
  })));
  const history = (run.history || []).map((e) => ({
    id: `e${e.id}`, deck: 'history', deckLabel: 'History', icon: '⏳', title: e.title, text: e.text, src: e.src, year: e.year,
    img: e.images?.[0]?.src ? fit(e.images[0].src, 720) : null, credit: e.images?.[0]?.caption || '', motif: e.motif, major: e.major,
    group: 'event', kind: 'event',
  }));
  return [...facts, ...history];
}

// The decks, in the order the city's letter uses, with History last.
export function decksOf(run, cards) {
  const decks = run.c.sections.map((s) => ({ id: s.id, label: s.label, icon: s.icon }));
  decks.push({ id: 'history', label: 'History', icon: '⏳' });
  return decks.map((d) => ({ ...d, n: cards.filter((x) => x.deck === d.id).length })).filter((d) => d.n);
}

// Heritage places that the team has written about, with a photo when there is one.
export function toldPlaces(run) {
  return run.places.filter((p) => p.description && Number.isFinite(p.latitude)).map((p) => ({ ...p, photo: photoOf(p.image_url, p.image_original) }));
}

// A year label ("1553", "c. 1536", "1620s") as a number, for putting events in order.
export const yearNum = (label) => parseInt(String(label).replace(/[^\d]/g, ' ').trim(), 10) || 0;

// Small per-visitor memory (learned cards, best scores). The page works the same without it.
export function store(key, value) {
  try {
    if (value === undefined) return JSON.parse(localStorage.getItem(`virasat.${key}`) || 'null');
    localStorage.setItem(`virasat.${key}`, JSON.stringify(value));
  } catch { /* private window or storage off */ }
  return value ?? null;
}
