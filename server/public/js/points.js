// Points, in one place, for the games and the Learn section.
//
// The server decides and keeps the points (server/api/progress.js); this file only asks it and shows the
// answer: a "+10" that floats up from where it was won, and every points chip on the page counting up.
// Someone who has not signed in still earns points by the same rules; they are kept on this device and sent
// to the server when they sign in, where each is checked again and paid once.
import { reduced } from './lib.js';

// The rules, as the "How points work" box shows them. Same values as server/api/progress.js.
export const POINTS = { game_marigold: 10, learn_card: 2, learn_check: 5, learn_story: 20, learn_place: 3, timeline_event: 2 };
export const POINT_RULES = [
  ['🏙️', 'Open a city for the first time', 10],
  ['📜', 'Read an event on a city\'s timeline', 2],
  ['✅', 'Each right answer in Seal the letter, at the end of the timeline (your best round counts)', 10],
  ['✿', 'Each marigold you win in a game (up to 3 per game)', 10],
  ['🃏', 'Each flashcard you learn', 2],
  ['💡', 'Each right answer in a Learn check', 5],
  ['🧵', 'Walk a city\'s whole story in order', 20],
  ['📍', 'Each place on a places walk', 3],
  ['🔖', 'Re-ink a fading stamp in your passport', 15],
];

const GUEST_KEY = 'virasat.points.guest';
let S = null;           // { state, api, toast }
let total = null;       // the points total last heard from the server (or the device, for guests)
const known = new Map(); // city -> Set of "kind:ref" already paid

const guest = {
  read() { try { return JSON.parse(localStorage.getItem(GUEST_KEY) || 'null') || { done: [] }; } catch { return { done: [] }; } },
  write(g) { try { localStorage.setItem(GUEST_KEY, JSON.stringify(g)); } catch { /* private window: points last this visit */ } },
  total() { return this.read().done.reduce((n, d) => n + (POINTS[d.split('|')[1].split(':')[0]] || 0), 0); },
};

export function initPoints(shared) {
  S = shared;
}

const signedIn = () => !!S?.state.user;

// Every chip on the page shows the same total, and counts up to a new one.
function setTotal(n) {
  const from = total ?? n;
  total = n;
  document.querySelectorAll('.pts-chip').forEach((chip) => {
    const b = chip.querySelector('b');
    chip.classList.toggle('guest', !signedIn());
    chip.title = signedIn() ? 'Your points. Tap to see how to earn more.' : 'Points on this device. Sign in to keep them.';
    if (reduced() || from === n) { b.textContent = n; return; }
    const t0 = performance.now(), dur = 700;
    const step = (t) => { const k = Math.min(1, (t - t0) / dur); b.textContent = Math.round(from + (n - from) * k); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump');
  });
}

// A live chip with the total. Put it anywhere; it fills itself in.
export function pointsChip(extraClass = '') {
  queueMicrotask(refreshTotal);
  return `<button type="button" class="pts-chip ${extraClass}" data-pts-rules><span aria-hidden="true">✦</span> <b>${total ?? '·'}</b> <span class="pts-word">points</span></button>`;
}

async function refreshTotal() {
  if (syncing) await syncing;
  if (!signedIn()) return setTotal(guest.total());
  if (total != null) return setTotal(total);
  const r = await S.api('/api/progress');
  if (r.ok) setTotal(r.data.points);
}

// What has already paid in this city, as a Set of "kind:ref", e.g. "game_marigold:puzzle:2".
export async function doneSet(city) {
  if (syncing) await syncing;
  if (!signedIn()) return new Set(guest.read().done.filter((d) => d.startsWith(`${city}|`)).map((d) => d.slice(city.length + 1)));
  if (known.has(city)) return known.get(city);
  const r = await S.api(`/api/progress/activity/${encodeURIComponent(city)}`);
  const set = new Set(r.ok ? r.data.done : []);
  if (r.ok) { known.set(city, set); setTotal(r.data.points); }
  return set;
}

// Earn points for something. Resolves to { earned, points, guest }. `from` is an element the "+N" floats up from.
export async function earn({ city, kind, ref, from = null }) {
  const key = `${kind}:${ref}`;
  let earned = 0;
  if (!signedIn()) {
    const g = guest.read(), id = `${city}|${key}`;
    if (!g.done.includes(id) && POINTS[kind]) { g.done.push(id); guest.write(g); earned = POINTS[kind]; }
    setTotal(guest.total());
  } else {
    if ((await doneSet(city)).has(key)) return { earned: 0, points: total, guest: false };
    const r = await S.api('/api/progress/activity', { city, kind, ref });
    if (!r.ok) return { earned: 0, points: total, guest: false };
    known.get(city)?.add(key);
    earned = r.data.earned;
    setTotal(r.data.points);
  }
  if (earned > 0) float(from, earned);
  return { earned, points: total, guest: !signedIn() };
}

// After signing in: send the device's points up. The server checks each one and pays it once.
let syncing = null;
export function syncGuestPoints() {
  syncing = sendGuestPoints().finally(() => { syncing = null; });
  return syncing;
}
async function sendGuestPoints() {
  known.clear();
  total = null;
  const g = guest.read();
  if (!signedIn()) { refreshTotal(); return; }
  let added = 0;
  for (const d of g.done) {
    const [city, rest] = [d.slice(0, d.indexOf('|')), d.slice(d.indexOf('|') + 1)];
    const kind = rest.slice(0, rest.indexOf(':')), ref = rest.slice(rest.indexOf(':') + 1);
    const r = await S.api('/api/progress/activity', { city, kind, ref });
    if (r.ok) added += r.data.earned;
  }
  guest.write({ done: [] });
  if (added > 0) S.toast?.(`${added} points from this device are now in your passport.`);
  refreshTotal();
}

// "+10" rising from the place it was won (or from the points chip).
function float(from, n) {
  const at = (from || document.querySelector('.pts-chip'))?.getBoundingClientRect();
  if (!at) return;
  const el = document.createElement('div');
  el.className = 'pts-float';
  el.textContent = `+${n}`;
  el.setAttribute('aria-hidden', 'true');
  el.style.left = `${at.left + at.width / 2}px`;
  el.style.top = `${at.top + at.height / 2}px`;
  document.body.append(el);
  const live = document.getElementById('ptsLive');
  if (live) live.textContent = `${n} points earned.`;
  el.animate([{ opacity: 0, transform: 'translate(-50%, -30%) scale(.7)' }, { opacity: 1, transform: 'translate(-50%, -90%) scale(1.1)', offset: 0.25 },
    { opacity: 0, transform: 'translate(-50%, -260%) scale(1)' }], { duration: reduced() ? 900 : 1400, easing: 'ease-out' }).finished.then(() => el.remove(), () => el.remove());
}

// The "How points work" box. Opens over whatever is on screen.
export function showRules() {
  document.querySelector('.pts-rules')?.remove();
  const box = document.createElement('div');
  box.className = 'pts-rules';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', 'ptsRulesH');
  box.innerHTML = `<div class="pts-rules-card">
    <h2 id="ptsRulesH">How points work</h2>
    <p class="pts-rules-total">You have <b>${total ?? 0}</b> points${signedIn() ? '.' : ' on this device. Sign in to keep them in your passport.'}</p>
    <ul>${POINT_RULES.map(([i, what, n]) => `<li><span aria-hidden="true">${i}</span><span>${what}</span><b>+${n}</b></li>`).join('')}</ul>
    <p class="pts-rules-note">Each thing pays once. Playing again is always welcome, and pays for any marigold you had not won before.</p>
    <button class="btn primary" type="button" data-close>Got it</button></div>`;
  const close = () => { box.remove(); removeEventListener('keydown', onKey, true); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('[data-close]')) close(); });
  addEventListener('keydown', onKey, true);
  document.body.append(box);
  box.querySelector('[data-close]').focus();
}

// Any points chip opens the rules.
document.addEventListener('click', (e) => { if (e.target.closest('[data-pts-rules]')) showRules(); });

// Another part of the site (the letter's quiz, the passport) earned points: keep the chips in step.
export function noteTotal(n) { if (Number.isFinite(n)) setTotal(n); }
