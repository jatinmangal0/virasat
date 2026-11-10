// Games about one city, made from its own checked content, in Gaju's house (10 Nov, Jatin: "a house like
// structure ... as people complete levels or different games, they move to the next room").
//
// The Games panel is a cut-away haveli. Each room holds one game. The first room is open; winning a first
// marigold in a room opens the next one, and Gaju walks there. Every game has three marigolds, each with a
// goal shown before and during play, and each marigold won for the first time is 10 points (points.js, paid
// by the server once). A game only gets a room when the city has enough checked content for it.
import { $, $$, clamp, reduced, sleep } from './lib.js';
import { cardsOf, toldPlaces, shuffle, pick, store } from './explore-data.js';
import { earn, doneSet, pointsChip, POINTS } from './points.js';
import { puppetHTML, GAJU } from './puppet.js';

let S;   // { ctx, run, panel, showTab } from explore.js

// goals(d, rounds) gives the three marigold goals: { text, short, ok(result) } where result is what the game reports.
const countGoals = (n, unit) => [Math.round(n / 3), Math.round((2 * n) / 3), n].map((k) => ({ text: `${k} ${unit} right`, short: `${k}`, ok: (r) => r >= k }));
const GAMES = [
  { id: 'picture', icon: '🖼️', img: 'assets/game-picture-this.webp', title: 'Picture this', blurb: 'Look at the photo. Which of the four is it?', max: 8, unit: 'right',
    room: 'Photo gallery', ok: (d) => d.photos.length >= 8, play: playPicture, goals: () => countGoals(8, 'of 8') },
  { id: 'memory', icon: '🃏', title: 'Memory pairs', blurb: 'Turn two cards at a time. Match each photo to its name.', max: null, unit: 'moves',
    room: 'Card room', ok: (d) => d.photos.length >= 6, play: playMemory,
    goals: () => [{ text: 'Find all 6 pairs', short: 'all', ok: () => true }, { text: 'In 16 moves or fewer', short: '≤16', ok: (m) => m <= 16 }, { text: 'In 11 moves or fewer', short: '≤11', ok: (m) => m <= 11 }] },
  { id: 'sort', icon: '🧺', title: 'Sort the city', blurb: 'Is it food, a festival or a landmark? Drop it in the right basket.', max: 9, unit: 'right',
    room: 'Basket store', ok: (d) => d.baskets.length >= 2, play: playSort, goals: () => { const n = sortCount(); return countGoals(n, `of ${n}`); } },
  { id: 'puzzle', icon: '🧩', title: 'Jigsaw puzzle', blurb: 'Put a photo of the city back together, piece by piece.', max: 3, unit: 'levels',
    room: 'Puzzle terrace', ok: (d) => d.photos.length >= 1, play: playPuzzle,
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
  // photos: facts with a photo (by their title) and written-up places with a photo (by their name)
  const seen = new Set();
  const photos = [
    ...cards.filter((x) => x.img && x.deck !== 'history').map((x) => ({ name: x.title, img: x.img, kind: x.deck, credit: x.credit })),
    ...places.filter((p) => p.photo).map((p) => ({ name: p.name, img: p.photo.src, kind: 'place', credit: p.image_license || 'Wikimedia Commons' })),
  ].filter((x) => { const k = x.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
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
// Room boxes in the house drawing's units (1000 × 1000): ground floor, first floor, the chhatri on the roof.
const BOX = [
  { x: 110, y: 690, w: 380, h: 236 },
  { x: 510, y: 690, w: 380, h: 236 },
  { x: 110, y: 432, w: 530, h: 236 },
  { x: 330, y: 214, w: 340, h: 196 },
];
const STAIRS = { x: 660, y: 432, w: 230, h: 236 };
const pc = (v) => `${v / 10}%`;

function drawHub({ walkFrom = null } = {}) {
  const { esc } = S.ctx;
  S.run.game = null;
  const rooms = roomsOf();
  if (!rooms.length) { S.panel.innerHTML = `<p class="ex-note">${esc(S.run.c.name)}'s games open once a few more facts are checked.</p>`; return; }
  // Gaju stands in the room you last chose, or the highest open room
  const open = rooms.filter(isOpen);
  let here = rooms.find((g) => g.id === S.run.houseRoom && isOpen(g)) || open[open.length - 1];
  S.run.houseRoom = here.id;
  const total = rooms.reduce((n, g) => n + wonOf(g).size, 0);
  S.panel.innerHTML = `
    <div class="hs">
      <div class="hs-stage"><div class="hs-house" id="hsHouse">
        ${houseSVG(rooms)}
        ${rooms.map((g, i) => {
          const b = BOX[i], open = isOpen(g), won = wonOf(g);
          return `<button class="hs-room ${open ? 'open' : 'locked'} ${won.size === 3 ? 'full' : ''}" data-game="${g.id}"
            style="left:${pc(b.x)};top:${pc(b.y)};width:${pc(b.w)};height:${pc(b.h)}"
            aria-label="Room ${i + 1}, ${esc(g.room)}: ${esc(g.title)}. ${open ? `${won.size} of 3 marigolds.` : 'Locked.'}">
            <span class="hs-plaque"><i>${i + 1}</i><span class="hs-nm"> ${esc(g.room)}</span></span>
            <span class="hs-mari" aria-hidden="true">${[1, 2, 3].map((n) => `<b class="${won.has(n) ? 'on' : ''}">✿</b>`).join('')}</span>
            ${open ? '' : `<span class="hs-lock" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2.2"/></svg></span>`}
          </button>`;
        }).join('')}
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
    const g = GAMES.find((x) => x.id === b.dataset.game);
    S.ctx.sound?.tap();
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
  const b = BOX[roomsOf().indexOf(g)];
  const w = b.w > 360 ? 128 : 112, h = w * (GAJU.h / GAJU.w);
  const x = b.x + 26, y = b.y + b.h - h - 8;
  if (from) {
    const fb = BOX[roomsOf().indexOf(from)];
    el.classList.toggle('right', fb && fb.x + 26 < x);
  }
  el.style.width = pc(w);
  el.style.left = pc(x);
  el.style.top = pc(y);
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

// The drawing: a cut-away haveli in the street's paper-cut colours. Open rooms are lit; locked ones are dark.
function houseSVG(rooms) {
  const lit = rooms.map(isOpen);
  const props = [photoRoom, cardRoom, basketRoom, puzzleRoom];
  const arches = (x0, x1, y, r = 10) => { let d = ''; for (let x = x0; x + 2 * r <= x1; x += 2 * r + 4) d += `M${x} ${y}a${r} ${r} 0 0 1 ${2 * r} 0z`; return `<path class="hs-trim" d="${d}"/>`; };
  const room = (i) => {
    const b = BOX[i];
    if (!rooms[i]) return `<rect class="hs-empty" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>`;
    return `<g class="hs-r ${lit[i] ? 'lit' : 'dark'}">
      <rect class="hs-wall" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>
      <rect class="hs-floor" x="${b.x}" y="${b.y + b.h - 16}" width="${b.w}" height="16"/>
      ${props[i](b)}
      ${lit[i] ? `<circle class="hs-glow" cx="${b.x + b.w * 0.62}" cy="${b.y + 58}" r="${b.h * 0.62}"/>` : ''}
      ${lantern(b.x + b.w * 0.62, b.y, lit[i])}
      ${garland(b, wonOf(rooms[i]).size)}
      ${lit[i] ? '' : `<rect class="hs-shade" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>`}
    </g>`;
  };
  return `<svg class="hs-svg" viewBox="0 0 1000 1000" aria-hidden="true">
    <defs>
      <radialGradient id="hsGlow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
      <linearGradient id="hsWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7d79e"/><stop offset="1" stop-color="#eab36b"/></linearGradient>
    </defs>
    <ellipse class="hs-ground" cx="500" cy="968" rx="470" ry="22"/>
    <!-- roof: parapet with little arches, corner chhatris and the big chhatri in the middle -->
    <rect class="hs-stone" x="80" y="396" width="840" height="40" rx="4"/>
    ${arches(96, 904, 430, 9)}
    ${[150, 850].map((cx) => `<g class="hs-mini">
      <rect class="hs-stone" x="${cx - 46}" y="318" width="92" height="12" rx="3"/>
      <rect class="hs-pillar" x="${cx - 40}" y="330" width="12" height="66"/><rect class="hs-pillar" x="${cx + 28}" y="330" width="12" height="66"/>
      <path class="hs-dome" d="M${cx - 50} 320 Q${cx - 50} 262 ${cx} 250 Q${cx + 50} 262 ${cx + 50} 320z"/>
      <path class="hs-gold" d="M${cx - 3} 252 v-22 h6 v22z"/><circle class="hs-gold" cx="${cx}" cy="226" r="7"/></g>`).join('')}
    <rect class="hs-stone" x="300" y="180" width="400" height="36" rx="5"/>
    ${arches(312, 690, 214, 10)}
    <path class="hs-dome" d="M300 184 Q304 92 500 66 Q696 92 700 184z"/>
    <path class="hs-dome-line" d="M380 182 Q392 112 500 84 M620 182 Q608 112 500 84 M500 84 V182"/>
    <path class="hs-gold" d="M494 68 v-34 h12 v34z"/><circle class="hs-gold" cx="500" cy="30" r="12"/><path class="hs-gold" d="M500 4 l6 14h-12z"/>
    <!-- walls and floors -->
    <rect class="hs-stone" x="86" y="432" width="828" height="508" rx="6"/>
    <rect class="hs-stone-dark" x="86" y="668" width="828" height="22"/>
    ${arches(96, 904, 690, 9)}
    <rect class="hs-plinth" x="64" y="926" width="872" height="36" rx="5"/>
    <path class="hs-trim" d="M440 962 h120 v-8 h-120z"/>
    ${[0, 1, 2, 3].map(room).join('')}
    <!-- the stairs between the floors -->
    <g class="hs-stairs">
      <rect class="hs-wall-plain" x="${STAIRS.x}" y="${STAIRS.y}" width="${STAIRS.w}" height="${STAIRS.h}"/>
      ${Array.from({ length: 8 }, (_, k) => `<rect class="hs-step" x="${STAIRS.x + 14 + k * 26}" y="${STAIRS.y + STAIRS.h - 26 - k * 26}" width="${STAIRS.w - 14 - k * 26}" height="26"/>`).join('')}
      <path class="hs-rail" d="M${STAIRS.x + 20} ${STAIRS.y + STAIRS.h - 70} L${STAIRS.x + STAIRS.w - 10} ${STAIRS.y + 4}"/>
      <path class="hs-arch-win" d="M${STAIRS.x + 30} ${STAIRS.y + 110} v-46 a26 26 0 0 1 52 0 v46z"/>
    </g>
    <!-- pillars of the big chhatri, in front of its room -->
    <rect class="hs-pillar" x="318" y="214" width="20" height="196"/><rect class="hs-pillar" x="662" y="214" width="20" height="196"/>
    <path class="hs-scallop" d="M338 230 q40 -34 81 0 q40 -34 81 0 q40 -34 81 0 q40 -34 81 0" fill="none"/>
  </svg>`;
}

const lantern = (x, y, on) => `<path class="hs-cord" d="M${x} ${y} v24"/>
  <path class="hs-lamp ${on ? 'on' : ''}" d="M${x - 12} ${y + 24} h24 l-5 26 h-14z"/><path class="hs-lamp-top" d="M${x - 15} ${y + 22} h30 l-4 -6 h-22z"/>`;

// A string of marigolds across the top of a room, one cluster for each marigold won there.
function garland(b, n) {
  if (!n) return '';
  const x0 = b.x + 10, x1 = b.x + b.w - 10, sag = 26, count = n * 5;
  let out = `<path class="hs-string" d="M${x0} ${b.y + 6} Q${(x0 + x1) / 2} ${b.y + 6 + sag * 2} ${x1} ${b.y + 6}"/>`;
  for (let k = 0; k <= count; k++) {
    const t = k / count, x = x0 + (x1 - x0) * t, y = b.y + 6 + sag * 2 * 2 * t * (1 - t);
    out += `<circle class="hs-flower ${k % 2 ? 'b' : ''}" cx="${x}" cy="${y}" r="6"/>`;
  }
  return out;
}

const win = (x, y, w, h) => `<path class="hs-arch-win" d="M${x} ${y + h} v${-(h - w / 2)} a${w / 2} ${w / 2} 0 0 1 ${w} 0 v${h - w / 2}z"/>
  <path class="hs-win-bar" d="M${x + w / 2} ${y + 6} V${y + h} M${x} ${y + h * 0.6} h${w}"/>`;

function photoRoom(b) {
  const frame = (x, y, w, h, hue) => `<rect class="hs-frame" x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>
    <rect x="${x + 5}" y="${y + 5}" width="${w - 10}" height="${h - 10}" fill="${hue}"/>
    <path d="M${x + 5} ${y + h - 5} l${w * 0.3} ${-h * 0.4} l${w * 0.2} ${h * 0.2} l${w * 0.2} ${-h * 0.25} l${w * 0.3 - 10} ${h * 0.45 - 5}z" fill="#00000030"/>`;
  return `${frame(b.x + 150, b.y + 54, 70, 54, '#8fb3e6')}${frame(b.x + 236, b.y + 46, 56, 70, '#f2a46b')}${frame(b.x + 306, b.y + 60, 52, 44, '#9bc7a1')}
    <rect class="hs-seat" x="${b.x + 160}" y="${b.y + b.h - 62}" width="190" height="46" rx="10"/>
    <rect class="hs-bolster" x="${b.x + 160}" y="${b.y + b.h - 78}" width="40" height="24" rx="12"/><rect class="hs-bolster" x="${b.x + 310}" y="${b.y + b.h - 78}" width="40" height="24" rx="12"/>`;
}
function cardRoom(b) {
  const cx = b.x + b.w * 0.62, ty = b.y + b.h - 70;
  return `${win(b.x + b.w - 92, b.y + 40, 54, 92)}
    <rect class="hs-table" x="${cx - 90}" y="${ty}" width="180" height="14" rx="4"/>
    <path class="hs-table" d="M${cx - 76} ${ty + 14} v40 h10 v-40z M${cx + 66} ${ty + 14} v40 h10 v-40z"/>
    ${[-2, -1, 0, 1, 2].map((k) => `<rect class="hs-card ${k % 2 ? 'b' : ''}" x="${cx - 14 + k * 26}" y="${ty - 40}" width="28" height="38" rx="4" transform="rotate(${k * 9} ${cx + k * 26} ${ty})"/>`).join('')}`;
}
function basketRoom(b) {
  const shelf = (y) => `<rect class="hs-table" x="${b.x + 230}" y="${y}" width="220" height="9" rx="3"/>`;
  const jar = (x, y, c) => `<path d="M${x} ${y} h22 v-6 h-4 v-6 h-14 v6 h-4z" fill="${c}" transform="translate(0 0)"/><rect x="${x}" y="${y}" width="22" height="0"/>`;
  const basket = (x, w, c) => `<path class="hs-basket" style="--c:${c}" d="M${x} ${b.y + b.h - 54} h${w} l-10 38 h${-(w - 20)}z"/>
    <path class="hs-weave" d="M${x + 6} ${b.y + b.h - 42} h${w - 12} M${x + 9} ${b.y + b.h - 30} h${w - 18}"/>
    <path class="hs-handle" d="M${x + 8} ${b.y + b.h - 54} q${w / 2 - 8} -40 ${w - 16} 0"/>`;
  return `${win(b.x + 40, b.y + 40, 60, 100)}${shelf(b.y + 74)}${shelf(b.y + 126)}
    ${[0, 1, 2, 3, 4, 5].map((k) => jar(b.x + 242 + k * 34, b.y + 74, ['#c1543a', '#f7c744', '#3c8c5a', '#2b45a6', '#e98a3a', '#7d4fa3'][k])).join('')}
    ${[0, 1, 2, 3, 4].map((k) => jar(b.x + 252 + k * 38, b.y + 126, ['#f7c744', '#7d4fa3', '#c1543a', '#3c8c5a', '#e98a3a'][k])).join('')}
    ${basket(b.x + 150, 90, '#d9a45b')}${basket(b.x + 262, 104, '#c88a47')}${basket(b.x + 386, 86, '#e0b36e')}`;
}
function puzzleRoom(b) {
  const cx = b.x + b.w / 2 + 50, ty = b.y + b.h - 64;
  let grid = '';
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) if (!(r === 1 && c === 2)) grid += `<rect x="${cx - 52 + c * 26}" y="${ty - 66 + r * 20}" width="25" height="19" fill="${['#8fb3e6', '#f2a46b', '#9bc7a1', '#f7c744'][(r + c) % 4]}"/>`;
  return `<rect class="hs-sky" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h - 16}"/>
    <circle class="hs-sun" cx="${b.x + b.w - 80}" cy="${b.y + 66}" r="22"/>
    <rect class="hs-frame" x="${cx - 58}" y="${ty - 72}" width="116" height="72" rx="3" transform="rotate(-6 ${cx} ${ty - 36})"/>
    <g transform="rotate(-6 ${cx} ${ty - 36})">${grid}</g>
    <path class="hs-piece" d="M${b.x + b.w - 120} ${ty + 30} h20 a6 6 0 1 1 8 0 h6 v18 h-34z"/>
    <path class="hs-table" d="M${cx - 30} ${ty} h60 l8 48 h-10 l-6 -36 h-44 l-6 36 h-10z"/>`;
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
      <button class="post-back gm-back" id="gmBack">← The house</button>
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
      ${opened ? `<p class="gm-opened">🔓 The <b>${esc(opened.room)}</b> is now open: ${esc(opened.title)}.</p>` : ''}
      <div class="gm-end-btns">
        ${next ? `<button class="btn primary" id="gmNext">${esc(next.label)}</button>` : ''}
        ${opened ? `<button class="btn ${next ? '' : 'primary'}" id="gmUp">Go to the ${esc(opened.room)}</button>` : ''}
        <button class="btn ${next || opened ? '' : 'primary'}" id="gmAgain">Play again</button>
        <button class="btn" id="gmHub">Back to the house</button>
      </div>
    </div>`;
  if (flowers) sound?.thunk();
  $('#gmScore').textContent = '';
  $('#gmNext')?.addEventListener('click', next?.run);
  $('#gmUp')?.addEventListener('click', () => { S.run.houseRoom = opened.id; drawHub({ walkFrom: g }); });
  $('#gmAgain').addEventListener('click', () => start(g));
  $('#gmHub').addEventListener('click', () => drawHub());
  ($('#gmNext') || $('#gmUp') || $('#gmAgain')).focus({ preventScroll: true });
}

const praise = (share) => (share >= 0.9 ? 'Shabash! You know this city.' : share >= 0.6 ? 'Well played!' : share >= 0.3 ? 'A good start. Try again to beat it.' : 'Every explorer starts somewhere. Have a look at the flashcards, then try again.');

// ---------- 1. Picture this ----------
// A photo of a landmark, a dish, a festival or a place; four names to choose from, the others picked from
// the same kind where possible (so a dish is mixed with other dishes).
async function playPicture({ area, alive, score, reach, finish }) {
  const { esc, sound } = S.ctx, all = S.run.gameData.photos;
  const queue = shuffle(all);
  let right = 0;
  for (let i = 0; i < 8 && queue.length; i++) {
    const item = queue.shift();
    const same = shuffle(all.filter((x) => x !== item && x.kind === item.kind));
    const others = [...same, ...shuffle(all.filter((x) => x !== item && x.kind !== item.kind))].slice(0, 3);
    const opts = shuffle([item, ...others]);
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
