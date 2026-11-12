// Games about one city, made from its own checked content, in Gaju's house (10 Nov, Jatin: "a house like
// structure ... as people complete levels or different games, they move to the next room").
//
// The Games panel is a cut-away haveli. Each room holds one game. The first room is open; winning a first
// marigold in a room opens the next one, and Gaju walks there. Every game has three marigolds, each with a
// goal shown before and during play, and each marigold won for the first time is 10 points (points.js, paid
// by the server once). A game only gets a room when the city has enough checked content for it.
import { $, $$, clamp, reduced, sleep } from './lib.js';
import { cardsOf, toldPlaces, shuffle, pick, store, aboutPlace, distractors, sameThing } from './explore-data.js';
import { earn, doneSet, pointsChip, POINTS } from './points.js';
import { puppetHTML, GAJU } from './puppet.js';
import { puppetsFor, KP, HANDS, KP_DEFS, kathputliSVG } from './kathputli.js';

let S;   // { ctx, run, panel, showTab } from explore.js

// goals(d, rounds) gives the three marigold goals: { text, short, ok(result) } where result is what the game reports.
const countGoals = (n, unit) => [Math.round(n / 3), Math.round((2 * n) / 3), n].map((k) => ({ text: `${k} ${unit} right`, short: `${k}`, ok: (r) => r >= k }));
const GAMES = [
  { id: 'picture', icon: '🖼️', img: 'assets/game-picture-this.webp', title: 'Picture this', blurb: 'Look at the photo. Which of the four is it?', max: 8, unit: 'right',
    room: 'Miniature parlour', ok: (d) => d.photos.filter((x) => distractors(x, d.photos, 2).length >= 2).length >= 8, play: playPicture, goals: () => countGoals(8, 'of 8') },
  { id: 'memory', icon: '🃏', title: 'Memory pairs', blurb: 'Turn two cards at a time. Match each photo to its name.', max: null, unit: 'moves',
    room: 'Bengal room', ok: (d) => d.photos.length >= 6, play: playMemory,
    goals: () => [{ text: 'Find all 6 pairs', short: 'all', ok: () => true }, { text: 'In 16 moves or fewer', short: '≤16', ok: (m) => m <= 16 }, { text: 'In 11 moves or fewer', short: '≤11', ok: (m) => m <= 11 }] },
  { id: 'sort', icon: '🧺', title: 'Sort the city', blurb: 'Is it food, a festival or a landmark? Drop it in the right basket.', max: 9, unit: 'right',
    room: 'Kitchen', ok: (d) => d.baskets.length >= 2, play: playSort, goals: () => { const n = sortCount(); return countGoals(n, `of ${n}`); } },
  { id: 'puzzle', icon: '🧩', title: 'Jigsaw puzzle', blurb: 'Put a photo of the city back together, piece by piece.', max: 3, unit: 'levels',
    room: 'Map library', ok: (d) => d.photos.length >= 1, play: playPuzzle,
    goals: () => LEVELS.map((l, k) => ({ text: `Level ${k + 1}: ${l * l} pieces`, short: `${l * l}`, ok: (lv) => lv > k })) },
];

// how many things Sort the city asks: nine, or fewer when the baskets are small
const sortCount = () => { const b = S.run.gameData.baskets, per = Math.ceil(9 / b.length); return Math.min(9, b.reduce((n, x) => n + Math.min(per, x.items.length), 0)); };

export async function renderGames(shared) {
  S = shared;
  const { panel, run } = S;
  panel.innerHTML = '<p class="ex-note">Setting up the games…</p>';
  await run.ready;
  if (S.run.tab !== 'games' || S.panel !== panel) return;
  run.gameData = gameData(run);
  await loadWon();
  if (S.run.tab !== 'games' || S.panel !== panel) return;
  if (run.game) { const g = GAMES.find((x) => x.id === run.game); if (g?.ok(run.gameData) && isOpen(g)) return start(g); }
  drawHub();
}

// Everything the games draw on, gathered once.
function gameData(run) {
  const cards = cardsOf(run);
  const places = toldPlaces(run);
  // photos: facts with a photo and written-up places with a photo, each named by what the photo shows, with its
  // group and kind (explore-data.js) so the wrong answers are always the same kind of thing (12 Nov, Jatin).
  // A photo that shows something else (pic: null), or the same place told twice, is left out.
  const photos = [];
  for (const x of [
    ...cards.filter((c) => c.img && c.deck !== 'history' && c.pic && c.group).map((c) => ({ name: c.pic, img: c.img, group: c.group, kind: c.kind, credit: c.credit })),
    ...places.filter((p) => p.photo).map((p) => ({ ...aboutPlace(p), img: p.photo.src, credit: p.image_license || 'Wikimedia Commons' }))
      .filter((p) => p.pic).map(({ pic, ...p }) => ({ ...p, name: pic })),
  ]) if (!photos.some((y) => sameThing(y.name, x.name))) photos.push(x);
  const baskets = run.c.sections.filter((s) => s.id !== 'facts' && s.items.length >= 2)
    .map((s) => ({ id: s.id, label: s.label, icon: s.icon, items: s.items }));
  return { cards, places, photos, baskets };
}

const bestKey = (g) => `games.${S.run.id}.${g.id}`;

// ---------- marigolds ----------
// S.run.won: { picture: Set(1, 2), ... }, the marigolds already won (from the server, or this device).
async function loadWon() {
  const done = await doneSet(S.run.id);
  S.run.won = Object.fromEntries(GAMES.map((g) => [g.id, new Set([1, 2, 3].filter((n) => done.has(`game_marigold:${g.id}:${n}`)))]));
}
const wonOf = (g) => S.run.won?.[g.id] || new Set();
async function winMarigold(g, n, from) {
  if (wonOf(g).has(n)) return 0;
  wonOf(g).add(n);
  const r = await earn({ city: S.run.id, kind: 'game_marigold', ref: `${g.id}:${n}`, from });
  return r.earned;
}

// The rooms, in order. A room is open when it is the first one or the room before it has a marigold.
const roomsOf = () => GAMES.filter((g) => g.ok(S.run.gameData));
function isOpen(g) {
  const rooms = roomsOf(), i = rooms.indexOf(g);
  return i <= 0 || wonOf(rooms[i - 1]).size > 0;
}

// ---------- the house ----------
// Jatin's brief (10 Nov): a cut-away haveli dollhouse, front-on and symmetrical, on a warm cream-gold glow.
// Two floors of three rooms between carved teak pillars, jaali balconies, jharokha windows, scalloped arches,
// a tiled sloping roof and small brass-ringed doors. Each room is a small lit scene: an Udaipur miniature
// parlour with a pichwai of cows and lotuses, a courtyard with a jhoola and a fountain, a Bengal room with a
// red-oxide floor, green shutters and alpona, a kitchen of brass and clay, a library nook with maps and
// letters, and a rooftop terrace with marigolds and kites. Stamps, wax seals and a passport hide in the
// scenes, and Gaju is the baby elephant. Drawn in SVG with a brush-texture filter (it is not a painting).
//
// Rooms in the drawing's units (1000 × 1000). Four rooms hold games; the courtyard and the terrace wait
// for the next games.
const ROOM_W = 254, ROOM_H = 260, COLS = [96, 373, 650], TOP = 334, LOW = 634;
const SLOT = {
  picture: { x: COLS[0], y: LOW, scene: parlour },
  courtyard: { x: COLS[1], y: LOW, scene: courtyard, soon: 'Courtyard' },
  memory: { x: COLS[2], y: LOW, scene: bengalRoom },
  sort: { x: COLS[0], y: TOP, scene: kitchen },
  terrace: { x: COLS[1], y: TOP, scene: terrace, soon: 'Rooftop terrace' },
  puzzle: { x: COLS[2], y: TOP, scene: library },
};
const SOON = ['courtyard', 'terrace'];
// the drawing's view: the full width, from just above the roof's finials to the ground
const VIEW = { y: 140, h: 830 };
const pc = (v) => `${v / 10}%`;
const pcy = (v) => `${((v - VIEW.y) / VIEW.h) * 100}%`;
const pch = (v) => `${(v / VIEW.h) * 100}%`;

// The Games screen (10 Nov, Jatin): a black stage where four kathputli puppets come down on their strings, one
// after another (woman, man, woman, man), each with its game's name on a label under its feet. Tap a puppet
// or its label to play. 12 Nov (Jatin: "Deploy it again"): the haveli is shown again; the puppets stay in the
// code (set PICKER to 'puppets').
const PICKER = 'house';
function drawHub(opts = {}) { return PICKER === 'house' ? drawHouse(opts) : drawPuppets(); }

function drawPuppets() {
  const { esc } = S.ctx;
  S.run.game = null;
  const rooms = roomsOf();
  if (!rooms.length) { S.panel.innerHTML = `<p class="ex-note">${esc(S.run.c.name)}'s games open once a few more facts are checked.</p>`; return; }
  // they come down the first time Games opens on this visit; coming back from a game they are already there
  const drop = !S.run.kpSeen && !reduced();
  S.run.kpSeen = true;
  const strings = HANDS.map(([x, y]) => `<i class="kp-string" style="left:${(x / KP.w) * 100}%;bottom:${100 - (y / KP.h) * 100}%"></i>`).join('');
  S.panel.innerHTML = `
    <div class="kp ${drop ? 'drop' : ''}">
      ${KP_DEFS}
      <h2 class="sr-only">Games about ${esc(S.run.c.name)}</h2>
      <ul class="kp-row">
        ${rooms.map((g, i) => {
          const set = puppetsFor(S.run.id), p = set[i % set.length], open = isOpen(g), won = wonOf(g).size;
          return `<li class="kp-col" style="--i:${i}">
            <button class="kp-btn ${open ? '' : 'locked'}" data-game="${g.id}" aria-label="${esc(g.title)}. ${open ? `${won} of 3 marigolds won.` : 'Locked.'}">
              <span class="kp-fig"><span class="kp-sway">${strings}${kathputliSVG(p)}</span></span>
              <span class="kp-label">${open ? '' : '<span class="kp-lock" aria-hidden="true">🔒</span>'}${esc(g.title)}</span>
            </button>
          </li>`;
        }).join('')}
      </ul>
      <div class="kp-bar" id="kpBar" aria-live="polite">${nextBar()}</div>
    </div>
    <p class="sr-only" id="ptsLive" aria-live="polite"></p>`;
  $$('.kp-btn', S.panel).forEach((b) => b.addEventListener('click', () => {
    S.ctx.sound?.tap();
    const g = GAMES.find((x) => x.id === b.dataset.game), i = rooms.indexOf(g);
    if (isOpen(g)) return start(g);
    // a locked puppet: the bar says what opens this one, and flashes so the eye finds it
    const bar = $('#kpBar');
    bar.innerHTML = nextBar(g);
    bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
  }));
}

// The bar under the puppets (11 Nov, Jatin: "a bar ... where it shows what people want for unlocking next
// level"): the marigolds won so far, and what opens the next locked game, with that game's first goal.
// Given a locked game, it explains that one instead.
function nextBar(target = null) {
  const { esc } = S.ctx, rooms = roomsOf();
  const total = rooms.reduce((n, g) => n + wonOf(g).size, 0);
  const g = target || rooms.find((x) => !isOpen(x));
  const count = `<span class="kp-count" aria-label="${total} of ${rooms.length * 3} marigolds won"><b aria-hidden="true">✿</b> ${total}/${rooms.length * 3}</span>`;
  if (!g) return `${count}<span class="kp-next">All games are open. Win every marigold for <b>${POINTS.game_marigold} points</b> each!</span>`;
  const prev = rooms[rooms.indexOf(g) - 1];
  const t = prev.goals()[0].text, goal = /^\d/.test(t) ? `get ${t}` : t[0].toLowerCase() + t.slice(1);
  const chain = isOpen(prev) ? '' : ` <small>(${esc(prev.title)} opens first.)</small>`;
  return `${count}<span class="kp-next"><span aria-hidden="true">🔒</span> To open <b>${esc(g.title)}</b>: win a marigold in <b>${esc(prev.title)}</b>, ${esc(goal)}.${chain}</span>`;
}

function drawHouse({ walkFrom = null } = {}) {
  const { esc } = S.ctx;
  S.run.game = null;
  const rooms = roomsOf();
  if (!rooms.length) { S.panel.innerHTML = `<p class="ex-note">${esc(S.run.c.name)}'s games open once a few more facts are checked.</p>`; return; }
  // Gaju stands in the room you last chose, or the highest open room
  const open = rooms.filter(isOpen);
  const here = rooms.find((g) => g.id === S.run.houseRoom && isOpen(g)) || open[open.length - 1];
  S.run.houseRoom = here.id;
  const total = rooms.reduce((n, g) => n + wonOf(g).size, 0);
  const box = (id) => { const b = SLOT[id]; return `left:${pc(b.x)};top:${pcy(b.y)};width:${pc(ROOM_W)};height:${pch(ROOM_H)}`; };
  S.panel.innerHTML = `
    <div class="hs">
      <div class="hs-stage"><div class="hs-house" id="hsHouse">
        ${houseSVG(rooms)}
        ${rooms.map((g, i) => {
          const open = isOpen(g), won = wonOf(g);
          return `<button class="hs-room ${open ? 'open' : 'locked'} ${won.size === 3 ? 'full' : ''}" data-game="${g.id}" style="${box(g.id)}"
            aria-label="Room ${i + 1}, ${esc(g.room)}: ${esc(g.title)}. ${open ? `${won.size} of 3 marigolds.` : 'Locked.'}">
            <span class="hs-plaque"><i>${i + 1}</i><span class="hs-nm"> ${esc(g.room)}</span></span>
            <span class="hs-mari" aria-hidden="true">${[1, 2, 3].map((n) => `<b class="${won.has(n) ? 'on' : ''}">✿</b>`).join('')}</span>
            ${open ? '' : `<span class="hs-lock" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2.2"/></svg></span>`}
          </button>`;
        }).join('')}
        ${SOON.map((id) => `<button class="hs-room soon" data-soon="${id}" style="${box(id)}" aria-label="${esc(SLOT[id].soon)}: a new game is coming here.">
          <span class="hs-plaque"><i>✦</i><span class="hs-nm"> ${esc(SLOT[id].soon)}</span></span></button>`).join('')}
        <div class="hs-gaju" id="hsGaju" aria-hidden="true">${puppetHTML(GAJU)}</div>
      </div></div>
      <aside class="hs-side">
        <div class="hs-top">
          <div><h2>Gaju's haveli of games</h2>
          <p class="hs-how">Win a marigold in a room to open the next one. Each new marigold is <b>${POINTS.game_marigold} points</b>.</p></div>
          ${pointsChip('hs-pts')}
        </div>
        <p class="hs-count">${total} of ${rooms.length * 3} marigolds</p>
        <div class="hs-card" id="hsCard" aria-live="polite"></div>
      </aside>
    </div>
    <p class="sr-only" id="ptsLive" aria-live="polite"></p>`;
  placeGaju(walkFrom || here, false);
  if (walkFrom && walkFrom !== here) requestAnimationFrame(() => placeGaju(here, true));
  showRoom(here);
  $$('.hs-room', S.panel).forEach((b) => b.addEventListener('click', () => {
    S.ctx.sound?.tap();
    if (b.dataset.soon) return showSoon(b.dataset.soon);
    const g = GAMES.find((x) => x.id === b.dataset.game);
    if (!isOpen(g)) return showRoom(g);
    if (S.run.houseRoom === g.id) return start(g);   // a second tap on the room you are in starts its game
    const from = GAMES.find((x) => x.id === S.run.houseRoom);
    S.run.houseRoom = g.id;
    placeGaju(g, true, from);
    showRoom(g);
  }));
}

// Gaju stands on the floor of a room, near its left wall, and turns to face where he walks.
function placeGaju(g, walk, from = null) {
  const el = $('#hsGaju');
  if (!el) return;
  const b = SLOT[g.id], w = 104, h = w * (GAJU.h / GAJU.w);
  const x = b.x + 16, y = b.y + ROOM_H - h - 10;
  if (from) el.classList.toggle('right', SLOT[from.id].x < x);
  el.style.width = pc(w);
  el.style.left = pc(x);
  el.style.top = pcy(y);
  if (walk && !reduced()) {
    el.classList.add('walk');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('walk'), 950);
  }
  $$('.hs-room', S.panel).forEach((r) => r.classList.toggle('here', r.dataset.game === g.id));
}

// The card beside the house: the room's game, its three goals, and Play (or what opens it).
function showRoom(g) {
  const { esc } = S.ctx, rooms = roomsOf(), i = rooms.indexOf(g), won = wonOf(g), open = isOpen(g);
  const best = store(bestKey(g));
  $('#hsCard').innerHTML = `
    <p class="hs-kicker">Room ${i + 1} · ${esc(g.room)}</p>
    <h3>${g.img ? `<img src="${g.img}" alt="">` : `<span aria-hidden="true">${g.icon}</span>`} ${esc(g.title)}</h3>
    <p>${esc(g.blurb)}</p>
    <ul class="hs-goals">${g.goals().map((x, k) => `<li class="${won.has(k + 1) ? 'on' : ''}"><b aria-hidden="true">✿</b> ${esc(x.text)}
      <small>${won.has(k + 1) ? 'won' : `+${POINTS.game_marigold}`}</small></li>`).join('')}</ul>
    ${open
      ? `<button class="btn primary hs-play" id="hsPlay">${won.size ? 'Play again' : 'Play'}</button>
         ${best != null && g.id !== 'puzzle' ? `<small class="hs-best">Your best: ${best}${g.max ? ` of ${g.max}` : ''} ${esc(g.unit)}</small>` : ''}`
      : `<p class="hs-locked">Locked. Win a marigold in room ${i}, the ${esc(rooms[i - 1].room)}, to open it.</p>`}`;
  $('#hsPlay')?.addEventListener('click', () => { S.ctx.sound?.tap(); start(g); });
}
function showSoon(id) {
  $('#hsCard').innerHTML = `<p class="hs-kicker">${S.ctx.esc(SLOT[id].soon)}</p><h3><span aria-hidden="true">✦</span> Coming soon</h3>
    <p>Gaju is getting this room ready. A new game about ${S.ctx.esc(S.run.c.name)} will live here.</p>`;
}

// ---- the drawing ----
// the brief's palette: marigold gold, terracotta, indigo, peacock green, sandalwood brown and cream
const C = { gold: '#f2a81d', marigold: '#f7c744', terra: '#c1543a', terraDk: '#8f3523', indigo: '#2b3f8c', indigoDk: '#1c2a63',
  peacock: '#1f7a6d', sandal: '#c69a6a', sandalDk: '#9b6e45', teak: '#6e4123', teakDk: '#4a2a15', cream: '#f6ead2', ink: '#3b2416', brass: '#d9a42b' };
const ink = `stroke="${C.ink}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;

function houseSVG(rooms) {
  const ids = Object.keys(SLOT);
  const state = (id) => {
    if (SLOT[id].soon) return 'soon';
    const g = rooms.find((x) => x.id === id);
    return !g ? 'none' : isOpen(g) ? 'lit' : 'dark';
  };
  const room = (id) => {
    const b = { ...SLOT[id], w: ROOM_W, h: ROOM_H }, st = state(id), g = rooms.find((x) => x.id === id);
    return `<g class="hs-r ${st}">
      ${b.scene(b)}
      ${st === 'lit' || st === 'soon' ? `<ellipse cx="${b.x + b.w / 2}" cy="${b.y + 70}" rx="${b.w * 0.62}" ry="${b.h * 0.55}" fill="url(#hsGlow)" class="hs-glow"/>` : ''}
      ${id === 'terrace' ? '' : lantern(b.x + b.w / 2, b.y, st === 'lit' || st === 'soon')}
      ${g ? garland(b, wonOf(g).size) : ''}
      ${st === 'dark' || st === 'none' ? `<rect class="hs-shade" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>` : ''}
    </g>`;
  };
  // scallops along a line (the Rajasthani arch trim)
  const scallops = (x0, x1, y, r, fill) => { let d = ''; for (let x = x0; x + 2 * r <= x1 + 0.1; x += 2 * r) d += `M${x} ${y} a${r} ${r} 0 0 0 ${2 * r} 0z`; return `<path d="${d}" fill="${fill}" ${ink}/>`; };
  // a carved teak pillar: base, shaft with rings, bracket capital
  const pillar = (x, y0, y1, w = 22) => `<g>
    <rect x="${x}" y="${y0}" width="${w}" height="${y1 - y0}" fill="${C.teak}" ${ink}/>
    ${[0.25, 0.5, 0.75].map((t) => `<rect x="${x - 3}" y="${y0 + (y1 - y0) * t - 4}" width="${w + 6}" height="8" rx="3" fill="${C.brass}" ${ink}/>`).join('')}
    <path d="M${x - 10} ${y0} h${w + 20} l-8 16 h${-(w + 4)}z" fill="${C.teakDk}" ${ink}/>
    <path d="M${x - 6} ${y1} h${w + 12} v-12 h${-(w + 12)}z" fill="${C.teakDk}" ${ink}/></g>`;
  // a jaali lattice strip
  const jaali = (x, y, w, h) => {
    let d = '';
    for (let k = x + 8; k < x + w; k += 16) d += `M${k} ${y} l8 ${h / 2} l-8 ${h / 2} l-8 ${-h / 2}z`;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.sandal}" ${ink}/><path d="${d}" fill="${C.cream}" opacity=".75" stroke="${C.teakDk}" stroke-width="1.6"/>`;
  };
  // a jharokha: a small overhanging balcony window with a scalloped arch and a little canopy
  const jharokha = (cx, y) => `<g>
    <path d="M${cx - 30} ${y} q30 -26 60 0z" fill="${C.terra}" ${ink}/>
    <rect x="${cx - 34}" y="${y}" width="68" height="8" fill="${C.sandalDk}" ${ink}/>
    <rect x="${cx - 24}" y="${y + 8}" width="48" height="58" fill="${C.indigoDk}" ${ink}/>
    <path d="M${cx - 24} ${y + 30} q8 -16 16 0 q8 -16 16 0 q8 -16 16 0 v36 h-48z" fill="${C.marigold}" opacity=".85" stroke="${C.ink}" stroke-width="2"/>
    <rect x="${cx - 30}" y="${y + 66}" width="60" height="12" fill="${C.sandal}" ${ink}/>
    ${[0, 1, 2].map((k) => `<path d="M${cx - 22 + k * 18} ${y + 78} l7 12 l7 -12" fill="${C.sandalDk}" ${ink}/>`).join('')}</g>`;
  // a small brass-ringed door
  const door = (cx, y) => `<g><path d="M${cx - 22} ${y + 74} v-50 a22 22 0 0 1 44 0 v50z" fill="${C.teak}" ${ink}/>
    <path d="M${cx} ${y + 4} v70" stroke="${C.teakDk}" stroke-width="2"/>
    ${[-8, 8].map((dx) => `<circle cx="${cx + dx}" cy="${y + 44}" r="5" fill="none" stroke="${C.brass}" stroke-width="2.6"/>`).join('')}
    ${[30, 54].map((dy) => `<path d="M${cx - 20} ${y + dy} h40" stroke="${C.brass}" stroke-width="1.6" stroke-dasharray="2 5"/>`).join('')}</g>`;
  // the tiled roof halves (the middle stays open for the terrace)
  const roof = (x0, x1, peakIn) => {
    const top = 178, eave = 316, rows = 6;
    const pts = peakIn ? `${x0} ${eave} ${x0 + 70} ${top} ${x1} ${top} ${x1} ${eave}` : `${x0} ${eave} ${x0} ${top} ${x1 - 70} ${top} ${x1} ${eave}`;
    let tiles = '';
    for (let r = 1; r < rows; r++) {
      const y = top + ((eave - top) * r) / rows, inset = 70 * (1 - r / rows);
      const a = peakIn ? x0 + inset : x0, z = peakIn ? x1 : x1 - inset;
      for (let x = a; x + 18 <= z + 0.1; x += 18) tiles += `M${x} ${y} q9 10 18 0`;
    }
    return `<polygon points="${pts}" fill="${C.terra}" ${ink}/><path d="${tiles}" fill="none" stroke="${C.terraDk}" stroke-width="2.2"/>
      <rect x="${x0 - 6}" y="${top - 10}" width="${x1 - x0 + 12}" height="12" rx="3" fill="${C.terraDk}" ${ink}/>
      ${[x0 + 30, x1 - 30].map((x) => `<path d="M${x} ${top - 10} v-16" stroke="${C.ink}" stroke-width="2"/><circle cx="${x}" cy="${top - 30}" r="7" fill="${C.brass}" ${ink}/>`).join('')}`;
  };
  return `<svg class="hs-svg" viewBox="0 ${VIEW.y} 1000 ${VIEW.h}" aria-hidden="true">
    <defs>
      <radialGradient id="hsGlow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".6"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
      <radialGradient id="hsBack" cx=".5" cy=".55" r=".6"><stop offset="0" stop-color="${C.marigold}" stop-opacity=".55"/><stop offset=".7" stop-color="${C.marigold}" stop-opacity=".18"/><stop offset="1" stop-color="${C.marigold}" stop-opacity="0"/></radialGradient>
      <linearGradient id="hsSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fd0ea"/><stop offset="1" stop-color="#f3e2b8"/></linearGradient>
      <!-- the hand-painted look: edges wobble a little (uneven ink) and the colour gets a brush-and-paper grain -->
      <filter id="hsPaint" x="-3%" y="-3%" width="106%" height="106%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="7" result="wob"/>
        <feDisplacementMap in="SourceGraphic" in2="wob" scale="4.5" xChannelSelector="R" yChannelSelector="G" result="shape"/>
        <feTurbulence type="fractalNoise" baseFrequency="0.22 0.1" numOctaves="2" seed="11" result="brush"/>
        <feColorMatrix in="brush" type="matrix" values="0 0 0 0 0.2  0 0 0 0 0.12  0 0 0 0 0.05  0 0 0 -0.6 0.3" result="streaks"/>
        <feComposite in="streaks" in2="shape" operator="in" result="grain"/>
        <feBlend in="grain" in2="shape" mode="multiply"/>
      </filter>
    </defs>
    <ellipse cx="500" cy="560" rx="500" ry="470" fill="url(#hsBack)" class="hs-back"/>
    <g filter="url(#hsPaint)">
      <ellipse cx="500" cy="958" rx="460" ry="18" fill="#00000026"/>
      <!-- the terrace's sky rises above the roofline, with kites -->
      <g class="hs-r ${state('terrace')}"><rect x="${COLS[1]}" y="150" width="${ROOM_W}" height="${TOP - 150}" fill="url(#hsSky)" class="hs-sky"/>
        ${kite(COLS[1] + 60, 200, C.terra, -10)}${kite(COLS[1] + 190, 176, C.peacock, 12)}${kite(COLS[1] + 140, 250, C.indigo, 4)}</g>
      <g class="hs-shell">
        ${roof(50, COLS[1] - 4, true)}${roof(COLS[2] + 4, 950, false)}
        <!-- the walls and the floors between the rooms -->
        <path d="M70 316 H${COLS[1] - 2} V${TOP} H${COLS[2] + ROOM_W + 2} V316 H930 V900 H70z M${COLS[1] - 2} 316 v18" fill="${C.sandal}" ${ink}/>
        ${scallops(78, COLS[1] - 8, 316, 10, C.cream)}${scallops(COLS[2] + ROOM_W + 6, 924, 316, 10, C.cream)}
        <rect x="${COLS[1] - 6}" y="${TOP - 18}" width="${ROOM_W + 12}" height="18" fill="${C.sandalDk}" ${ink}/>
        ${scallops(COLS[1], COLS[1] + ROOM_W - 2, TOP - 18, 9, C.cream)}
        <rect x="70" y="${TOP + ROOM_H}" width="860" height="${LOW - TOP - ROOM_H}" fill="${C.teakDk}" ${ink}/>
        <rect x="64" y="900" width="872" height="44" rx="4" fill="${C.terraDk}" ${ink}/>
        ${scallops(70, 930, 900, 10, C.sandal)}
        <path d="M430 944 h140 v-10 h-140z M446 934 h108 v-10 h-108z" fill="${C.sandal}" ${ink}/>
        <!-- side bays: jharokhas upstairs, little brass-ringed doors downstairs -->
        ${jharokha(46, TOP + 60)}${jharokha(954, TOP + 60)}${door(46, LOW + 140)}${door(954, LOW + 140)}
        <rect x="18" y="${LOW + 214}" width="56" height="10" fill="${C.sandalDk}" ${ink}/><rect x="926" y="${LOW + 214}" width="56" height="10" fill="${C.sandalDk}" ${ink}/>
      </g>
      ${ids.map(room).join('')}
      <g class="hs-shell">
        <!-- carved teak pillars between the rooms, and jaali balconies along the upper floor -->
        ${[COLS[0] - 22, COLS[1] - 22, COLS[2] - 22, COLS[2] + ROOM_W].map((x) => pillar(x + 2, TOP, TOP + ROOM_H) + pillar(x + 2, LOW, LOW + ROOM_H)).join('')}
        ${jaali(COLS[0], TOP + ROOM_H - 30, ROOM_W, 30)}${jaali(COLS[2], TOP + ROOM_H - 30, ROOM_W, 30)}
        ${[0, 1, 2].map((k) => `<path d="M${COLS[k]} ${LOW} q${ROOM_W / 6} 26 ${ROOM_W / 3} 0 q${ROOM_W / 6} 26 ${ROOM_W / 3} 0 q${ROOM_W / 6} 26 ${ROOM_W / 3} 0" fill="none" stroke="${C.sandal}" stroke-width="7"/>`).join('')}
      </g>
    </g>
  </svg>`;
}

const lantern = (x, y, on) => `<path d="M${x} ${y} v22" stroke="${C.ink}" stroke-width="2"/>
  <path d="M${x - 11} ${y + 22} h22 l-4 24 h-14z" fill="${on ? '#ffd27a' : '#7a5a3a'}" ${ink} class="${on ? 'hs-lamp on' : 'hs-lamp'}"/>
  <path d="M${x - 14} ${y + 22} h28 l-4 -6 h-20z" fill="${C.brass}" ${ink}/>`;

// A string of marigolds across the top of a room, one cluster for each marigold won there.
function garland(b, n) {
  if (!n) return '';
  const x0 = b.x + 8, x1 = b.x + b.w - 8, y0 = b.y + 52, sag = 24, count = n * 4;
  let out = `<path d="M${x0} ${y0} Q${(x0 + x1) / 2} ${y0 + sag * 2} ${x1} ${y0}" fill="none" stroke="${C.peacock}" stroke-width="2"/>`;
  for (let k = 0; k <= count; k++) {
    const t = k / count, x = x0 + (x1 - x0) * t, y = y0 + sag * 2 * 2 * t * (1 - t);
    out += `<circle cx="${x}" cy="${y}" r="6.5" fill="${k % 2 ? C.marigold : '#f08a1c'}" stroke="#b5530a" stroke-width="1.4"/>`;
  }
  return out;
}

const wall = (b, fill, floor) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${fill}" ${ink}/>
  <rect x="${b.x}" y="${b.y + b.h - 34}" width="${b.w}" height="34" fill="${floor}" ${ink}/>`;
const stamp = (x, y, c, r = 0) => `<g transform="rotate(${r} ${x + 11} ${y + 13})"><rect x="${x}" y="${y}" width="22" height="26" fill="#fff8ea" stroke="${C.ink}" stroke-width="1.4" stroke-dasharray="2 2"/>
  <rect x="${x + 4}" y="${y + 4}" width="14" height="14" fill="${c}"/><path d="M${x + 4} ${y + 22} h14" stroke="${C.ink}" stroke-width="1.2"/></g>`;
const seal = (x, y) => `<circle cx="${x}" cy="${y}" r="7" fill="#a61e1e" ${ink}/><circle cx="${x}" cy="${y}" r="3" fill="none" stroke="#e86a5a" stroke-width="1.4"/>`;
const kite = (x, y, c, r) => `<g transform="rotate(${r} ${x} ${y})"><path d="M${x} ${y - 18} l14 18 l-14 18 l-14 -18z" fill="${c}" ${ink}/>
  <path d="M${x} ${y - 18} V${y + 18} M${x - 14} ${y} H${x + 14}" stroke="${C.cream}" stroke-width="1.4"/>
  <path d="M${x} ${y + 18} q-6 14 4 24 q8 10 0 22" fill="none" stroke="${C.ink}" stroke-width="1.4"/></g>`;

// 1. Udaipur miniature-painting parlour: a pichwai of a cow among lotuses, framed miniatures, stamps, a gaddi.
function parlour(b) {
  const px = b.x + 60, py = b.y + 66, pw = 140, ph = 104;
  const lotus = (x, y) => `<path d="M${x} ${y} q-8 -10 0 -18 q8 8 0 18z M${x} ${y} q-14 -4 -14 -14 q12 0 14 14z M${x} ${y} q14 -4 14 -14 q-12 0 -14 14z" fill="#f4a7b9" stroke="#8a2c4a" stroke-width="1.2"/>`;
  return `${wall(b, '#e9c48d', C.sandalDk)}
    <rect x="${px - 6}" y="${py - 6}" width="${pw + 12}" height="${ph + 12}" fill="${C.gold}" ${ink}/>
    <rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="${C.indigoDk}" ${ink}/>
    <path d="M${px} ${py + ph - 22} h${pw} v22 h${-pw}z" fill="#1f5f8a"/>
    ${[18, 46, 96, 124].map((dx, k) => lotus(px + dx, py + ph - 8 - (k % 2) * 6)).join('')}
    <path d="M${px + 44} ${py + 46} q4 -16 26 -16 h26 q12 0 14 10 l10 -2 q6 4 0 10 l-8 0 q-2 8 -10 10 v18 h-6 v-16 h-26 v16 h-6 v-18 q-14 -2 -20 -12z" fill="#f6efe2" ${ink}/>
    <circle cx="${px + 100}" cy="${py + 40}" r="2" fill="${C.ink}"/>
    <path d="M${px + 96} ${py + 30} l-4 -8 M${px + 108} ${py + 30} l4 -8" stroke="${C.ink}" stroke-width="2"/>
    ${[[b.x + 18, b.y + 70, 30, 40, '#c1543a'], [b.x + 214, b.y + 64, 26, 34, '#1f7a6d'], [b.x + 214, b.y + 108, 26, 30, '#2b3f8c']].map(([x, y, w, h, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.gold}" ${ink}/><rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" fill="${c}"/><circle cx="${x + w / 2}" cy="${y + h / 2}" r="${w / 6}" fill="${C.cream}"/>`).join('')}
    ${stamp(b.x + 22, b.y + 124, C.terra, -8)}${stamp(b.x + 48, b.y + 132, C.peacock, 6)}
    <rect x="${b.x + 116}" y="${b.y + b.h - 70}" width="122" height="38" rx="8" fill="${C.terra}" ${ink}/>
    <path d="M${b.x + 122} ${b.y + b.h - 52} h110" stroke="${C.marigold}" stroke-width="3" stroke-dasharray="6 6"/>
    <rect x="${b.x + 112}" y="${b.y + b.h - 84}" width="30" height="20" rx="10" fill="${C.marigold}" ${ink}/><rect x="${b.x + 212}" y="${b.y + b.h - 84}" width="30" height="20" rx="10" fill="${C.marigold}" ${ink}/>`;
}

// 2. Courtyard: a wooden jhoola on chains and a small fountain, peacock-green arches behind.
function courtyard(b) {
  const cx = b.x + b.w / 2;
  return `${wall(b, '#efdcb4', '#d8c3a0')}
    ${[0, 1, 2].map((k) => `<path d="M${b.x + 18 + k * 76} ${b.y + 150} v-60 a34 34 0 0 1 68 0 v60z" fill="${C.peacock}" opacity=".85" ${ink}/>`).join('')}
    <path d="M${b.x} ${b.y + b.h - 34} h${b.w}" stroke="${C.ink}" stroke-width="2"/>
    ${[0, 1, 2, 3, 4, 5].map((k) => `<path d="M${b.x + k * 44} ${b.y + b.h - 34} l22 34" stroke="#b8a07c" stroke-width="1.6"/>`).join('')}
    <path d="M${b.x + 34} ${b.y + 4} V${b.y + 150} M${b.x + 104} ${b.y + 4} V${b.y + 150}" stroke="${C.brass}" stroke-width="3" stroke-dasharray="5 3"/>
    <rect x="${b.x + 24}" y="${b.y + 150}" width="92" height="14" rx="4" fill="${C.teak}" ${ink}/>
    <rect x="${b.x + 28}" y="${b.y + 164}" width="84" height="6" fill="${C.marigold}" ${ink}/>
    <ellipse cx="${cx + 56}" cy="${b.y + b.h - 44}" rx="54" ry="14" fill="${C.sandal}" ${ink}/>
    <ellipse cx="${cx + 56}" cy="${b.y + b.h - 48}" rx="42" ry="8" fill="#7cc6d6"/>
    <rect x="${cx + 50}" y="${b.y + b.h - 92}" width="12" height="44" fill="${C.sandalDk}" ${ink}/>
    <path d="M${cx + 56} ${b.y + b.h - 94} q-22 -18 -36 24 M${cx + 56} ${b.y + b.h - 94} q22 -18 36 24 M${cx + 56} ${b.y + b.h - 94} v-14" fill="none" stroke="#7cc6d6" stroke-width="3"/>
    <path d="M${b.x + 22} ${b.y + b.h - 34} v-26 h22 v26z" fill="${C.terra}" ${ink}/><path d="M${b.x + 33} ${b.y + b.h - 60} q-10 -16 0 -26 q10 10 0 26" fill="${C.peacock}"/>`;
}

// 3. Bengal room: red-oxide floor with alpona, green shutters, and memory cards laid out on a mat.
function bengalRoom(b) {
  const fy = b.y + b.h - 34, cx = b.x + b.w / 2 + 20;
  let petals = '';
  for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; petals += `<ellipse cx="${cx + Math.cos(a) * 30}" cy="${fy + 17 + Math.sin(a) * 8}" rx="9" ry="3.5" fill="none" stroke="#fdf6ea" stroke-width="1.6" transform="rotate(${(a * 180) / Math.PI} ${cx + Math.cos(a) * 30} ${fy + 17 + Math.sin(a) * 8})"/>`; }
  return `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#f4ecdc" ${ink}/>
    <rect x="${b.x}" y="${fy}" width="${b.w}" height="34" fill="#9e3a26" ${ink}/>
    <ellipse cx="${cx}" cy="${fy + 17}" rx="44" ry="12" fill="none" stroke="#fdf6ea" stroke-width="2"/>${petals}
    <circle cx="${cx}" cy="${fy + 17}" r="4" fill="#fdf6ea"/>
    <rect x="${b.x + 150}" y="${b.y + 58}" width="78" height="96" fill="#2f7d4f" ${ink}/>
    <path d="M${b.x + 189} ${b.y + 58} V${b.y + 154}" stroke="${C.ink}" stroke-width="2.4"/>
    ${Array.from({ length: 9 }, (_, k) => `<path d="M${b.x + 154} ${b.y + 66 + k * 10} h31 M${b.x + 193} ${b.y + 66 + k * 10} h31" stroke="#1f5a37" stroke-width="2"/>`).join('')}
    <path d="M${b.x + 144} ${b.y + 54} h90" stroke="${C.sandalDk}" stroke-width="6"/>
    <rect x="${b.x + 60}" y="${fy - 30}" width="120" height="26" rx="4" fill="#e8c46a" ${ink}/>
    ${[0, 1, 2, 3].map((k) => `<rect x="${b.x + 66 + k * 28}" y="${fy - 46}" width="22" height="30" rx="3" fill="${k % 2 ? '#fdf6ea' : C.indigo}" ${ink} transform="rotate(${(k - 1.5) * 6} ${b.x + 77 + k * 28} ${fy - 31})"/>`).join('')}
    <path d="M${b.x + 20} ${b.y + 64} v70" stroke="${C.ink}" stroke-width="2"/><circle cx="${b.x + 20}" cy="${b.y + 60}" r="12" fill="${C.cream}" ${ink}/>`;
}

// 4. Kitchen: brass plates and lotas on a shelf, clay pots on the floor, a clay chulha with a small fire.
function kitchen(b) {
  const fy = b.y + b.h - 34;
  const pot = (x, y, r, c) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.86}" fill="${c}" ${ink}/><rect x="${x - r * 0.45}" y="${y - r - 4}" width="${r * 0.9}" height="8" rx="3" fill="${c}" ${ink}/>`;
  return `${wall(b, '#efc49a', '#b77a4e')}
    <rect x="${b.x + 16}" y="${b.y + 96}" width="${b.w - 32}" height="10" fill="${C.teak}" ${ink}/>
    ${[0, 1, 2, 3].map((k) => `<circle cx="${b.x + 44 + k * 52}" cy="${b.y + 76}" r="19" fill="${C.brass}" ${ink}/><circle cx="${b.x + 44 + k * 52}" cy="${b.y + 76}" r="11" fill="none" stroke="#a87a14" stroke-width="2"/>`).join('')}
    <rect x="${b.x + 16}" y="${b.y + 150}" width="${b.w - 32}" height="10" fill="${C.teak}" ${ink}/>
    ${[0, 1, 2, 3, 4].map((k) => `<path d="M${b.x + 34 + k * 42} ${b.y + 150} q-12 -4 -10 -18 q2 -10 10 -12 v-8 h8 v8 q8 2 10 12 q2 14 -10 18z" fill="${k % 2 ? C.brass : '#c9822e'}" ${ink}/>`).join('')}
    ${pot(b.x + 140, fy - 18, 22, '#a65a32')}${pot(b.x + 186, fy - 16, 18, '#8f4a2a')}${pot(b.x + 162, fy - 50, 15, '#b8693c')}
    <path d="M${b.x + 30} ${fy} v-34 q34 -12 68 0 v34z" fill="#a85e3a" ${ink}/>
    <path d="M${b.x + 52} ${fy - 4} q12 -26 24 0z" fill="#3b2416"/>
    <path d="M${b.x + 56} ${fy - 6} q8 -26 16 0 q-8 -10 -16 0z" fill="#f08a1c"/>
    <ellipse cx="${b.x + 64}" cy="${fy - 40}" rx="26" ry="8" fill="${C.brass}" ${ink}/>`;
}

// 5. Rooftop terrace: open to the sky, marigold garlands, a low parapet and a kite string.
function terrace(b) {
  const fy = b.y + b.h - 34;
  let swags = '';
  for (let s = 0; s < 2; s++) {
    const y0 = b.y + 24 + s * 40, x0 = b.x + 4, x1 = b.x + b.w - 4;
    for (let k = 0; k <= 14; k++) { const t = k / 14; swags += `<circle cx="${x0 + (x1 - x0) * t}" cy="${y0 + 52 * t * (1 - t) * (s ? 1.4 : 1)}" r="6" fill="${k % 2 ? C.marigold : '#f08a1c'}" stroke="#b5530a" stroke-width="1.3"/>`; }
  }
  return `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="url(#hsSky)" class="hs-sky" ${ink}/>
    <circle cx="${b.x + b.w - 50}" cy="${b.y + 120}" r="20" fill="${C.marigold}" class="hs-sun"/>
    ${swags}
    <rect x="${b.x}" y="${fy - 44}" width="${b.w}" height="44" fill="${C.sandal}" ${ink}/>
    ${[0, 1, 2, 3, 4].map((k) => `<path d="M${b.x + 14 + k * 48} ${fy - 6} v-24 a12 12 0 0 1 24 0 v24z" fill="${C.cream}" ${ink}/>`).join('')}
    <rect x="${b.x}" y="${fy}" width="${b.w}" height="34" fill="#d8b68a" ${ink}/>
    <path d="M${b.x + 30} ${fy - 44} L${b.x + 62} ${b.y - 112}" stroke="${C.ink}" stroke-width="1.2"/>
    <ellipse cx="${b.x + 30}" cy="${fy - 48}" rx="12" ry="6" fill="${C.teak}" ${ink}/>`;
}

// 6. Library nook: a low desk with rolled maps, a letter with a wax seal, a passport; a map on the wall.
function library(b) {
  const fy = b.y + b.h - 34;
  return `${wall(b, '#e3c79c', C.sandalDk)}
    <rect x="${b.x + 30}" y="${b.y + 60}" width="70" height="110" fill="${C.teak}" ${ink}/>
    ${[0, 1, 2].map((r) => `<rect x="${b.x + 34}" y="${b.y + 94 + r * 26}" width="62" height="5" fill="${C.teakDk}"/>` + [0, 1, 2].map((k) => `<circle cx="${b.x + 46 + k * 18}" cy="${b.y + 86 + r * 26}" r="7" fill="${['#f6efe2', '#e8c46a', '#c9a27a'][(k + r) % 3]}" ${ink}/>`).join('')).join('')}
    <rect x="${b.x + 124}" y="${b.y + 62}" width="104" height="72" fill="#f3e2b8" ${ink}/>
    <path d="M${b.x + 136} ${b.y + 120} q14 -30 30 -20 q14 10 26 -16 q10 -8 24 4" fill="none" stroke="${C.indigo}" stroke-width="2.4"/>
    <path d="M${b.x + 140} ${b.y + 76} h20 M${b.x + 188} ${b.y + 124} h28" stroke="${C.terra}" stroke-width="2" stroke-dasharray="3 3"/>
    <circle cx="${b.x + 172}" cy="${b.y + 96}" r="4" fill="${C.terra}"/>
    <rect x="${b.x + 98}" y="${fy - 40}" width="140" height="12" rx="3" fill="${C.teak}" ${ink}/>
    <path d="M${b.x + 108} ${fy - 28} v28 h10 v-28z M${b.x + 218} ${fy - 28} v28 h10 v-28z" fill="${C.teakDk}" ${ink}/>
    <rect x="${b.x + 106}" y="${fy - 54}" width="58" height="12" rx="6" fill="#f3e2b8" ${ink}/><rect x="${b.x + 112}" y="${fy - 64}" width="50" height="11" rx="5.5" fill="#e8c46a" ${ink}/>
    <rect x="${b.x + 170}" y="${fy - 52}" width="30" height="20" fill="#fdf6ea" ${ink} transform="rotate(-6 ${b.x + 185} ${fy - 42})"/>${seal(b.x + 186, fy - 42)}
    <rect x="${b.x + 206}" y="${fy - 56}" width="22" height="16" rx="2" fill="${C.indigoDk}" ${ink}/><circle cx="${b.x + 217}" cy="${fy - 48}" r="4" fill="none" stroke="${C.brass}" stroke-width="1.6"/>
    ${stamp(b.x + 200, b.y + 146, C.indigo, 8)}`;
}

// ---------- playing ----------
// The frame every game sits in: a bar with the way back, the title, the three marigolds and the points.
function start(g) {
  const { esc } = S.ctx;
  S.run.game = g.id;
  S.run.houseRoom = g.id;
  S.run.onLeave?.();
  S.run.onLeave = S.run.onResize = null;
  const goals = g.goals();
  S.panel.innerHTML = `
    <div class="gm-bar">
      <button class="post-back gm-back" id="gmBack">← ${PICKER === 'house' ? 'The house' : 'All games'}</button>
      <h2><span aria-hidden="true">${g.icon}</span> ${esc(g.title)}</h2>
      <div class="gm-right">
        <ol class="gm-goals" aria-label="Marigolds">${goals.map((x, k) => `<li class="${wonOf(g).has(k + 1) ? 'had' : ''}" title="${esc(x.text)}"><b aria-hidden="true">✿</b><small>${esc(x.short)}</small><span class="sr-only">${esc(x.text)}</span></li>`).join('')}</ol>
        ${pointsChip()}
      </div>
    </div>
    <p class="gm-score" id="gmScore" aria-live="polite"></p>
    <div class="gm-area" id="gmArea"></div>
    <p class="sr-only" id="ptsLive" aria-live="polite"></p>`;
  $('#gmBack').addEventListener('click', () => { S.run.onLeave?.(); S.run.onLeave = S.run.onResize = null; drawHub(); });
  const token = {};
  S.run.playing = token;
  const round = { lit: new Set(), earned: 0, opened: null };
  const wasOpen = roomsOf().map(isOpen);
  // light the marigolds this round has reached; a marigold won for the first time pays at once
  const reach = async (result) => {
    const lis = $$('.gm-goals li', S.panel);
    for (const [k, x] of goals.entries()) {
      if (round.lit.has(k + 1) || !x.ok(result) || !lis[k]) continue;
      round.lit.add(k + 1);
      lis[k].classList.add('on');
      round.earned += await winMarigold(g, k + 1, lis[k]);
      if (round.earned) S.ctx.sound?.ding();
    }
    round.opened = roomsOf().find((r, i) => !wasOpen[i] && isOpen(r)) || null;
  };
  g.play({
    area: $('#gmArea'),
    alive: () => S.run?.playing === token && S.run.tab === 'games' && !!$('#gmArea'),
    score: (text) => { $('#gmScore').textContent = text; },
    reach,
    finish: async (score, opts = {}) => { await reach(opts.result ?? score); finish(g, score, round, opts); },
  });
}

function finish(g, score, round, { lowerIsBetter = false, line = '', next = null } = {}) {
  const { esc, sound } = S.ctx;
  const old = store(bestKey(g));
  const better = old == null || (lowerIsBetter ? score < old : score > old);
  if (better) store(bestKey(g), score);
  const flowers = round.lit.size;
  const opened = round.opened;
  $('#gmArea').innerHTML = `
    <div class="gm-end">
      <div class="gm-flowers" aria-label="${flowers} of 3 marigolds">${[0, 1, 2].map((k) => `<i class="${k < flowers ? 'on' : ''}" style="--d:${k * 0.2}s">✿</i>`).join('')}</div>
      <h3>${g.max ? `${score} of ${g.max}` : score} ${esc(g.unit)}</h3>
      <p>${esc(line)}${g.id === 'puzzle' ? '' : better && old != null ? ' A new best!' : old != null ? ` Your best is ${old}${g.max ? ` of ${g.max}` : ''}.` : ''}</p>
      <p class="gm-earned">${round.earned ? `<b>+${round.earned} points</b> for new marigolds.` : flowers ? 'You had already won these marigolds, so no new points this time.' : 'No marigold this time. Have another go!'}</p>
      ${opened ? (PICKER === 'house' ? `<p class="gm-opened">🔓 The <b>${esc(opened.room)}</b> is now open: ${esc(opened.title)}.</p>` : `<p class="gm-opened">🔓 <b>${esc(opened.title)}</b> is now open.</p>`) : ''}
      <div class="gm-end-btns">
        ${next ? `<button class="btn primary" id="gmNext">${esc(next.label)}</button>` : ''}
        ${opened ? `<button class="btn ${next ? '' : 'primary'}" id="gmUp">${PICKER === 'house' ? `Go to the ${esc(opened.room)}` : `Play ${esc(opened.title)}`}</button>` : ''}
        <button class="btn ${next || opened ? '' : 'primary'}" id="gmAgain">Play again</button>
        <button class="btn" id="gmHub">${PICKER === 'house' ? 'Back to the house' : 'All games'}</button>
      </div>
    </div>`;
  if (flowers) sound?.thunk();
  $('#gmScore').textContent = '';
  $('#gmNext')?.addEventListener('click', next?.run);
  $('#gmUp')?.addEventListener('click', () => { S.run.houseRoom = opened.id; if (PICKER === 'house') drawHub({ walkFrom: g }); else start(opened); });
  $('#gmAgain').addEventListener('click', () => start(g));
  $('#gmHub').addEventListener('click', () => drawHub());
  ($('#gmNext') || $('#gmUp') || $('#gmAgain')).focus({ preventScroll: true });
}

const praise = (share) => (share >= 0.9 ? 'Shabash! You know this city.' : share >= 0.6 ? 'Well played!' : share >= 0.3 ? 'A good start. Try again to beat it.' : 'Every explorer starts somewhere. Have a look at the flashcards, then try again.');

// ---------- 1. Picture this ----------
// A photo of a landmark, a dish, a festival, a person or a place; up to four names to choose from, the others
// always the same kind of thing (a dish among dishes, a person among people), never one from another group.
async function playPicture({ area, alive, score, reach, finish }) {
  const { esc, sound } = S.ctx, all = S.run.gameData.photos;
  // only photos that have at least two other things of the same group to stand beside (a person among people)
  const queue = shuffle(all.filter((x) => distractors(x, all, 2).length >= 2));
  let right = 0;
  for (let i = 0; i < 8 && queue.length; i++) {
    const item = queue.shift();
    const opts = shuffle([item, ...distractors(item, all, 3)]);
    score(`Photo ${i + 1} of 8 · ${right} right`);
    area.innerHTML = `
      <figure class="pic-frame"><img id="picImg" src="${esc(item.img)}" alt="A photo from ${esc(S.run.c.name)}. Which one is it?">
        <figcaption>Photo: ${esc(item.credit)}</figcaption></figure>
      <p class="gm-help">Which one is in the photo?</p>
      <div class="q-opts pic-opts">${opts.map((o, k) => `<button class="q-opt" data-k="${k}">${esc(o.name)}</button>`).join('')}</div>
      <p class="gm-help" id="picSay"></p>`;
    // a photo that will not load is swapped for another one, without costing the player a turn
    const loaded = await new Promise((resolve) => {
      const img = $('#picImg');
      if (img.complete && img.naturalWidth) resolve(true);
      img.addEventListener('load', () => resolve(true), { once: true });
      img.addEventListener('error', () => resolve(false), { once: true });
    });
    if (!alive()) return;
    if (!loaded) { i--; continue; }
    const choice = await new Promise((resolve) => $$('.pic-opts .q-opt', area).forEach((b) => b.addEventListener('click', () => resolve(Number(b.dataset.k)))));
    if (!alive()) return;
    const ok = opts[choice] === item;
    if (ok) right++;
    const btns = $$('.pic-opts .q-opt', area);
    btns.forEach((b) => { b.disabled = true; });
    btns[choice].classList.add(ok ? 'right' : 'wrong');
    btns[opts.indexOf(item)].classList.add('right');
    ok ? sound?.ding() : sound?.buzz();
    score(`Photo ${i + 1} of 8 · ${right} right`);
    reach(right);
    $('#picSay').innerHTML = `${ok ? '<b>Shabash!</b>' : `It is <b>${esc(item.name)}</b>.`} <button class="btn primary" id="picNext">${i === 7 || !queue.length ? 'See my score' : 'Next photo'}</button>`;
    $('#picNext').focus({ preventScroll: true });
    await new Promise((resolve) => $('#picNext').addEventListener('click', resolve, { once: true }));
    if (!alive()) return;
  }
  finish(right, { line: praise(right / 8) });
}

// ---------- 2. Memory pairs ----------
// Twelve cards face down: six photos and their six names. Turn two; a photo and its own name stay up.
// Fewer moves is better.
async function playMemory({ area, score, finish }) {
  const { esc, sound } = S.ctx;
  const six = pick(S.run.gameData.photos, 6);
  const deck = shuffle(six.flatMap((p, k) => [{ k, img: p.img, name: p.name }, { k, name: p.name }]));
  let moves = 0, found = 0, open = [], busy = false;
  score('0 moves · 0 of 6 pairs');
  area.innerHTML = `<p class="gm-help">Turn two cards. Find each photo's name.</p>
    <div class="mem-grid">${deck.map((d, i) => `
      <button class="mem-card" data-i="${i}" aria-label="Card ${i + 1}, face down">
        <span class="mem-in"><span class="mem-back" aria-hidden="true">✿</span>
        <span class="mem-face">${d.img ? `<img src="${esc(d.img)}" alt="${esc(d.name)}" loading="eager">` : `<b>${esc(d.name)}</b>`}</span></span></button>`).join('')}</div>`;
  $$('.mem-card img', area).forEach((img) => img.addEventListener('error', () => { img.outerHTML = `<b class="mem-alt">${esc(img.alt)} 📷</b>`; }));
  const cards = $$('.mem-card', area);
  await new Promise((resolve) => cards.forEach((b) => b.addEventListener('click', async () => {
    const i = Number(b.dataset.i);
    if (busy || b.classList.contains('up') || b.classList.contains('done')) return;
    b.classList.add('up');
    b.setAttribute('aria-label', `${deck[i].img ? 'Photo of' : 'Name:'} ${deck[i].name}`);
    sound?.paper();
    open.push(i);
    if (open.length < 2) return;
    moves++;
    const [a, c] = open;
    open = [];
    if (deck[a].k === deck[c].k) {
      found++;
      [a, c].forEach((x) => cards[x].classList.add('done'));
      sound?.ding();
    } else {
      busy = true;
      await sleep(900);
      [a, c].forEach((x) => { cards[x].classList.remove('up'); cards[x].setAttribute('aria-label', `Card ${x + 1}, face down`); });
      busy = false;
    }
    score(`${moves} moves · ${found} of 6 pairs`);
    if (found === 6) { await sleep(700); resolve(); }
  })));
  if (!$('#gmArea')) return;
  finish(moves, { lowerIsBetter: true, line: moves <= 11 ? 'What a memory!' : moves <= 16 ? 'Well played!' : 'All pairs found. Try again in fewer moves.' });
}

// ---------- 3. Sort the city ----------
// One thing at a time, by name only (no photo): tap its basket (Landmarks, Festivals & Arts, Food). Nine things.
async function playSort({ area, alive, score, reach, finish }) {
  const { esc, sound } = S.ctx, baskets = S.run.gameData.baskets;
  const per = Math.ceil(9 / baskets.length);
  const items = shuffle(baskets.flatMap((b) => pick(b.items, per).map((f) => ({ ...f, basket: b.id })))).slice(0, 9);
  let right = 0;
  area.innerHTML = `
    <div class="sort-item" id="sortItem" aria-live="polite"></div>
    <div class="sort-baskets">${baskets.map((b) => `
      <button class="sort-basket" data-b="${b.id}"><span class="sb-icon" aria-hidden="true">${b.icon}</span><b>${esc(b.label)}</b><small class="sb-n">0</small></button>`).join('')}</div>
    <p class="gm-help" id="sortSay">Which basket does it go in?</p>`;
  const counts = {};
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    score(`${i + 1} of ${items.length} · ${right} right`);
    // name only: a photo of the dish or the building would give the basket away (Jatin, 5 Nov)
    $('#sortItem').innerHTML = `<div><h3>${esc(it.title)}</h3></div>`;
    $('#sortItem').animate?.([{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 1, transform: 'none' }], { duration: reduced() ? 0 : 260 });
    const bs = $$('.sort-basket', area);
    bs.forEach((b) => { b.disabled = false; b.classList.remove('right', 'wrong'); });
    const choice = await new Promise((resolve) => bs.forEach((b) => { b.onclick = () => resolve(b.dataset.b); }));
    if (!alive()) return;
    const ok = choice === it.basket;
    if (ok) right++;
    bs.forEach((b) => { b.disabled = true; b.onclick = null; });
    const home = bs.find((b) => b.dataset.b === it.basket);
    home.classList.add('right');
    if (!ok) bs.find((b) => b.dataset.b === choice).classList.add('wrong');
    counts[it.basket] = (counts[it.basket] || 0) + 1;
    $('.sb-n', home).textContent = counts[it.basket];
    ok ? sound?.ding() : sound?.buzz();
    $('#sortSay').innerHTML = `${ok ? '<b>Right!</b>' : `It goes in <b>${esc(baskets.find((b) => b.id === it.basket).label)}</b>.`} ${esc(it.text)}
      <button class="btn primary" id="sortNext">${i === items.length - 1 ? 'See my score' : 'Next'}</button>`;
    score(`${i + 1} of ${items.length} · ${right} right`);
    reach(right);
    $('#sortNext').focus({ preventScroll: true });
    await new Promise((resolve) => $('#sortNext').addEventListener('click', resolve, { once: true }));
    if (!alive()) return;
    $('#sortSay').textContent = 'Which basket does it go in?';
  }
  finish(right, { line: praise(right / items.length) });
}

// ---------- 4. Jigsaw puzzle ----------
// A photo of the city cut into classic jigsaw pieces (tabs and blanks, like a real puzzle). Drag each piece to
// its place on the board; it clicks in when it is close. Three levels: 9, 16 and 25 pieces, and each solved
// level is one marigold. The photo is never cropped: the board takes the photo's own shape.
const LEVELS = [3, 4, 5];
const TAB = 0.24; // how far a tab reaches past its piece, as a share of the piece

// One edge of a piece, in the piece's own units (0..1 across). s = +1 tab out, -1 blank in, 0 flat border.
// The curve reads the same from either end, so a tab always fits its neighbour's blank.
function edge(ax, ay, bx, by, nx, ny, s) {
  if (!s) return `L${bx} ${by}`;
  const P = (u, w) => `${(ax + (bx - ax) * u + nx * w * s).toFixed(3)} ${(ay + (by - ay) * u + ny * w * s).toFixed(3)}`;
  return `L${P(0.37, 0)} C${P(0.43, 0)} ${P(0.42, 0.06)} ${P(0.39, 0.1)} C${P(0.34, 0.18)} ${P(0.42, 0.24)} ${P(0.5, 0.24)} `
    + `C${P(0.58, 0.24)} ${P(0.66, 0.18)} ${P(0.61, 0.1)} C${P(0.58, 0.06)} ${P(0.57, 0)} ${P(0.63, 0)} L${bx} ${by}`;
}
// H[r][c] = +1: the piece above row r has a tab pointing down into it. V[r][c] = +1: the piece left of column c has a tab pointing right.
function piecePath(r, c, n, H, V) {
  const top = r ? -H[r][c] : 0, bottom = r < n - 1 ? H[r + 1][c] : 0;
  const left = c ? -V[r][c] : 0, right = c < n - 1 ? V[r][c + 1] : 0;
  return `M0 0 ${edge(0, 0, 1, 0, 0, -1, top)} ${edge(1, 0, 1, 1, 1, 0, right)} ${edge(1, 1, 0, 1, 0, 1, bottom)} ${edge(0, 1, 0, 0, -1, 0, left)} Z`;
}

const loadImg = (src) => new Promise((resolve) => {
  const im = new Image();
  im.onload = () => resolve(im.naturalWidth ? im : null);
  im.onerror = () => resolve(null);
  im.src = src;
});

async function playPuzzle({ area, alive, score, finish }) {
  const { esc, sound } = S.ctx;
  const g = GAMES.find((x) => x.id === 'puzzle'), won = wonOf(g);
  // "next level" keeps the photo; otherwise start on the first level not solved yet, with a new photo
  const keep = S.run.puzzleKeep;
  S.run.puzzleKeep = null;
  let level = keep ? keep.level : ([0, 1, 2].find((k) => !won.has(k + 1)) ?? 0);
  let photo = null, aspect = 1;
  area.innerHTML = '<p class="gm-help">Choosing a photo…</p>';
  // a photo that will not load, or is very tall or very wide, is passed over
  for (const p of keep ? [keep.photo] : shuffle(S.run.gameData.photos)) {
    const im = await loadImg(p.img);
    if (!alive()) return;
    const a = im ? im.naturalWidth / im.naturalHeight : 0;
    if (a > 0.6 && a < 1.9) { photo = p; aspect = a; break; }
  }
  if (!photo) { area.innerHTML = '<p class="gm-help">The photos would not load. Check your connection and try again.</p>'; return; }

  const n = LEVELS[level];
  const flip = () => (Math.random() < 0.5 ? 1 : -1);
  const H = Array.from({ length: n }, () => Array.from({ length: n }, flip));
  const V = Array.from({ length: n }, () => Array.from({ length: n }, flip));
  area.innerHTML = `
    <div class="pz-top">
      <div class="pz-levels" role="group" aria-label="Level">${LEVELS.map((l, k) => {
        const can = k === 0 || won.has(k);
        return `<button class="chip pz-level" data-k="${k}" ${can ? '' : 'disabled title="Solve the level before first"'} aria-pressed="${k === level}">${won.has(k + 1) ? '✿ ' : ''}${l * l} pieces</button>`;
      }).join('')}</div>
      <label class="pz-peek"><input type="checkbox" id="pzPeek" ${level === 0 ? 'checked' : ''}> Show the picture</label>
    </div>
    <div class="pz-table" id="pzTable">
      <div class="pz-board" id="pzBoard"><img src="${esc(photo.img)}" alt="" draggable="false"></div>
    </div>
    <p class="pz-credit">${esc(photo.name)} · Photo: ${esc(photo.credit)}</p>`;
  $$('.pz-level', area).forEach((b) => b.addEventListener('click', () => {
    if (Number(b.dataset.k) === level) return;
    sound?.tap();
    S.run.puzzleKeep = { photo, level: Number(b.dataset.k) };
    start(g);
  }));
  const table = $('#pzTable'), board = $('#pzBoard');
  const peek = () => board.classList.toggle('peek', $('#pzPeek').checked);
  $('#pzPeek').addEventListener('change', peek);
  peek();

  // each piece: its row and column, its element, and where its cell's top-left corner is now (px in the table)
  const pieces = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const el = document.createElement('div');
    el.className = 'pz-piece';
    const d = piecePath(r, c, n, H, V), id = `pz${level}-${r}-${c}`;
    el.innerHTML = `<svg viewBox="${-TAB} ${-TAB} ${1 + 2 * TAB} ${1 + 2 * TAB}" preserveAspectRatio="none" aria-hidden="true">
      <clipPath id="${id}" clipPathUnits="userSpaceOnUse"><path d="${d}"/></clipPath>
      <image href="${esc(photo.img)}" x="${-c}" y="${-r}" width="${n}" height="${n}" preserveAspectRatio="none" clip-path="url(#${id})"/>
      <path class="pz-edge" d="${d}" vector-effect="non-scaling-stroke"/><path class="pz-hit" d="${d}"/></svg>`;
    table.append(el);
    el.dataset.rc = `${r},${c}`;
    pieces.push({ r, c, el, x: 0, y: 0, placed: false });
  }
  let cell = { w: 0, h: 0 }, at = { x: 0, y: 0 }, z = 10, placed = 0;
  const put = (p) => { p.el.style.transform = `translate(${p.x - cell.w * TAB}px, ${p.y - cell.h * TAB}px)`; };
  // the board takes as much of the table as it can, beside the loose pieces (or above them on a phone)
  const layout = () => {
    const W = table.clientWidth, Ht = table.clientHeight, wide = W > Ht * 1.15;
    let bw, bh;
    if (wide) { bh = Ht * 0.9; bw = bh * aspect; if (bw > W * 0.5) { bw = W * 0.5; bh = bw / aspect; } }
    else { bw = W * 0.9; bh = bw / aspect; if (bh > Ht * 0.54) { bh = Ht * 0.54; bw = bh * aspect; } }
    at = wide ? { x: Math.max(10, (W * 0.52 - bw) / 2), y: (Ht - bh) / 2 } : { x: (W - bw) / 2, y: Math.max(8, Ht * 0.03) };
    Object.assign(board.style, { left: `${at.x}px`, top: `${at.y}px`, width: `${bw}px`, height: `${bh}px` });
    cell = { w: bw / n, h: bh / n };
    const tray = wide ? { x: at.x + bw + cell.w * 0.45, y: cell.h * 0.3, x1: W - cell.w * 1.3, y1: Ht - cell.h * 1.5 }
      : { x: cell.w * 0.3, y: at.y + bh + cell.h * 0.4, x1: W - cell.w * 1.3, y1: Ht - cell.h * 1.5 };
    table.style.setProperty('--pw', `${cell.w * (1 + 2 * TAB)}px`);
    table.style.setProperty('--ph', `${cell.h * (1 + 2 * TAB)}px`);
    // loose pieces are dealt out over the tray in a loose grid, in random order, so few hide each other
    const loose = shuffle(pieces.filter((p) => !p.placed));
    const tw = Math.max(1, tray.x1 - tray.x), th = Math.max(1, tray.y1 - tray.y);
    const cols = Math.max(1, Math.round(Math.sqrt((loose.length * tw) / th))), rows = Math.ceil(loose.length / cols);
    loose.forEach((p, k) => {
      const cx = cols > 1 ? (k % cols) / (cols - 1) : 0.5, cy = rows > 1 ? Math.floor(k / cols) / (rows - 1) : 0.5;
      p.x = tray.x + cx * tw + (Math.random() - 0.5) * cell.w * 0.2;
      p.y = tray.y + cy * th + (Math.random() - 0.5) * cell.h * 0.2;
    });
    for (const p of pieces) {
      if (p.placed) { p.x = at.x + p.c * cell.w; p.y = at.y + p.r * cell.h; }
      put(p);
    }
  };
  layout();
  S.run.onResize = () => { if (alive() && table.isConnected) layout(); };
  score(`0 of ${n * n} pieces`);

  for (const p of pieces) {
    p.el.addEventListener('pointerdown', (e) => {
      if (p.placed || !e.target.closest('.pz-hit')) return;
      e.preventDefault();
      const sx = e.clientX - p.x, sy = e.clientY - p.y;
      p.el.style.zIndex = ++z;
      p.el.classList.add('drag');
      p.el.setPointerCapture?.(e.pointerId);
      const move = (ev) => { p.x = ev.clientX - sx; p.y = ev.clientY - sy; put(p); };
      const up = async () => {
        p.el.removeEventListener('pointermove', move);
        p.el.removeEventListener('pointerup', up);
        p.el.removeEventListener('pointercancel', up);
        p.el.classList.remove('drag');
        const tx = at.x + p.c * cell.w, ty = at.y + p.r * cell.h;
        if (Math.hypot(p.x - tx, p.y - ty) > Math.min(cell.w, cell.h) * 0.33) {
          // keep a loose piece on the table
          p.x = clamp(p.x, -cell.w * 0.3, table.clientWidth - cell.w * 0.7);
          p.y = clamp(p.y, -cell.h * 0.3, table.clientHeight - cell.h * 0.7);
          put(p);
          return;
        }
        p.x = tx; p.y = ty; p.placed = true; put(p);
        p.el.classList.add('placed');
        p.el.style.zIndex = 1;
        placed++;
        sound?.paper();
        score(`${placed} of ${n * n} pieces`);
        if (placed < n * n) return;
        board.classList.add('done');
        table.classList.add('done');
        S.run.onResize = null;
        await sleep(reduced() ? 200 : 1100);
        if (!alive()) return;
        finish(level + 1, {
          result: level + 1,
          line: `${photo.name}, put together from ${n * n} pieces. ${level < 2 ? 'Ready for more pieces?' : 'Every level done. Shabash!'}`,
          next: level < 2 ? { label: `Next level: ${LEVELS[level + 1] ** 2} pieces`, run: () => { S.run.puzzleKeep = { photo, level: level + 1 }; start(g); } } : null,
        });
      };
      p.el.addEventListener('pointermove', move);
      p.el.addEventListener('pointerup', up);
      p.el.addEventListener('pointercancel', up);
    });
  }
}
