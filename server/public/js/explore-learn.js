// Learn (10 Nov): the Explore option that used to be only Flashcards. It opens on a shelf of ways to learn about
// the city, all made from the same checked content as the letter, the timeline and the map (nothing is written
// here):
//   Flashcards        turn a card, then Got it / Again (explore-cards.js)
//   Quick check       read a fact with its name hidden, pick the right name from three
//   Place walk        the team's written-up heritage places, one stop at a time, each one findable on the map
// Story of the city was taken off the shelf on 11 Nov at Jatin's request (playStory below is unused for now).
// The shelf is a black kathputli stage (11 Nov, Jatin): one string puppet per way to learn comes down on two
// strings, dressed for the city (kathputli.js), with its name and progress on a label under its feet.
// Learning earns points from the same points system as the games (points.js), and shows the total as it grows.
import { $, $$, fit, reduced } from './lib.js';
import { motifSVG } from './motifs.js';
import { renderCards } from './explore-cards.js';
import { earn as earnPoints, pointsChip } from './points.js';
import { cardsOf, toldPlaces, shuffle, store, yearNum, distractors } from './explore-data.js';
import { puppetsFor, KP, HANDS, KP_DEFS, kathputliSVG } from './kathputli.js';

let S;   // { ctx, run, panel, showTab, showPlaceOnMap } from explore.js

const ACTS = [
  { id: 'cards', icon: '🗂️', title: 'Flashcards', blurb: 'Look at the card, guess, then turn it over. Keep the ones you know.', ok: (d) => d.cards.length >= 4 },
  { id: 'check', icon: '🔎', title: 'Quick check', blurb: 'Read a fact with its name hidden. Which one is it?', ok: (d) => d.check.length >= 4 },
  { id: 'walk', icon: '🚶', title: 'Place walk', blurb: 'A walk past the city\'s heritage places, with each one on the map.', ok: (d) => d.places.length >= 3 },
];

// ---------- points (points.js): each card, check, place and the whole story pays once ----------
const earn = (kind, ref, from) => earnPoints({ city: S.run.id, kind, ref, from }).catch(() => { /* points are a bonus */ });

export async function renderLearn(shared) {
  S = shared;
  const { panel, run } = S;
  panel.innerHTML = '<p class="ex-note">Opening the books…</p>';
  await run.ready;
  if (run.tab !== 'learn' || S.panel !== panel) return;
  run.learnData ||= learnData(run);
  const act = ACTS.find((a) => a.id === run.learnAct);
  if (act?.ok(run.learnData)) return open(act);
  drawShelf();
}

// Everything Learn draws on, gathered once.
function learnData(run) {
  const cards = cardsOf(run);
  const events = (run.history || []).slice().sort((a, b) => yearNum(a.year) - yearNum(b.year));
  // a place stop needs words the team wrote; a note to an editor ("verify", "to research") is never shown
  const places = toldPlaces(run).filter((p) => !/verify|to research|unknown/i.test(p.description));
  // Quick check: a fact or event whose text still says something once its own name is hidden
  // and that has two other names of the same kind to stand beside (a person among people, 12 Nov, Jatin)
  const check = cards.map((c) => ({ ...c, hidden: hideName(c.text, c.title) }))
    .filter((c) => c.hidden && c.hidden.length >= 40 && distractors(c, cards, 2, (x) => x.title).length >= 2);
  return { cards, events, places, check };
}

const doneKey = (a) => `learn.${S.run.id}.${a}`;

function drawShelf() {
  const { esc } = S.ctx, d = S.run.learnData;
  S.run.learnAct = null;
  S.run.onLeave?.();
  S.run.onLeave = S.run.onResize = null;
  const ready = ACTS.filter((a) => a.ok(d));
  if (!ready.length) { S.panel.innerHTML = `<p class="ex-note">${esc(S.run.c.name)}'s lessons open once a few more facts are checked.</p>`; return; }
  // the puppets come down the first time Learn opens on this visit; coming back they are already there
  const drop = !S.run.lnSeen && !reduced();
  S.run.lnSeen = true;
  const set = puppetsFor(S.run.id);
  const strings = HANDS.map(([x, y]) => `<i class="kp-string" style="left:${(x / KP.w) * 100}%;bottom:${100 - (y / KP.h) * 100}%"></i>`).join('');
  S.panel.innerHTML = `
    <div class="kp kp-learn ${drop ? 'drop' : ''}">
      ${KP_DEFS}
      <h2 class="sr-only">Ways to learn about ${esc(S.run.c.name)}</h2>
      <span class="ln-chip kp-chip" id="lnChip"></span>
      <ul class="kp-row">
        ${ready.map((a, i) => `<li class="kp-col" style="--i:${i}">
          <button class="kp-btn" data-act="${a.id}" aria-label="${esc(a.title)}. ${esc(a.blurb)} ${esc(progressLine(a, d))}.">
            <span class="kp-fig"><span class="kp-sway">${strings}${kathputliSVG(set[i % set.length])}</span></span>
            <span class="kp-label"><span>${esc(a.title)}<small>${esc(progressLine(a, d))}</small></span></span>
          </button></li>`).join('')}
      </ul>
    </div>`;
  $$('.kp-btn', S.panel).forEach((b) => b.addEventListener('click', () => { S.ctx.sound?.tap(); open(ACTS.find((a) => a.id === b.dataset.act)); }));
  fillChip();
}

function progressLine(a, d) {
  if (a.id === 'cards') { const n = (store(`cards.${S.run.id}`) || []).length; return n ? `${Math.min(n, d.cards.length)} of ${d.cards.length} cards known` : `${d.cards.length} cards`; }
  if (a.id === 'check') { const b = store(doneKey('check')); return b != null ? `Your best: ${b} first time` : `${Math.min(8, d.check.length)} questions a round`; }
  const seen = (store(doneKey('walk')) || []).length;
  return seen ? `${Math.min(seen, d.places.length)} of ${d.places.length} places visited` : `${d.places.length} places`;
}

function fillChip() {
  const el = $('#lnChip');
  if (el) el.innerHTML = pointsChip();
}

// The frame each way of learning sits in: a bar with the way back to the shelf, and its own area.
function open(a) {
  const { esc } = S.ctx;
  S.run.onLeave?.();
  S.run.onLeave = S.run.onResize = null;
  S.run.learnAct = a.id;
  S.panel.innerHTML = `
    <div class="ln-bar">
      <button class="post-back ln-back" id="lnBack">← Ways to learn</button>
      <h2><span aria-hidden="true">${a.icon}</span> ${esc(a.title)}</h2>
      <span class="ln-chip" id="lnChip"></span>
    </div>
    <div class="ln-area ln-${a.id}" id="lnArea"></div>`;
  $('#lnBack').addEventListener('click', () => { S.ctx.sound?.tap(); drawShelf(); });
  fillChip();
  const area = $('#lnArea'), me = {};
  S.run.learning = me;
  const alive = () => S.run.tab === 'learn' && S.run.learning === me && document.contains(area);
  if (a.id === 'cards') renderCards({ ...S, panel: area, alive, earn, back: drawShelf });
  else ({ story: playStory, check: playCheck, walk: playWalk })[a.id](area, alive);
}

const artOf = (img, motif, icon) => img
  ? `<img src="${S.ctx.esc(img)}" alt="" loading="lazy" draggable="false">`
  : `<div class="fc-motif">${motifSVG(motif) || `<span>${icon || '✦'}</span>`}</div>`;
// a photo that will not load gives way to the drawn emblem
const artFallback = (root, motif, icon) => $('img', root)?.addEventListener('error', (e) => {
  e.target.parentNode.innerHTML = `<div class="fc-motif">${motifSVG(motif) || `<span>${icon || '✦'}</span>`}</div>`;
});

// Arrow keys, and a sideways swipe, turn pages (in the story and the walk).
function pager(area, go) {
  const key = (e) => {
    if (e.target.closest('input, textarea, select, .ex-tabs') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  };
  document.addEventListener('keydown', key);
  S.run.onLeave = () => document.removeEventListener('keydown', key);
  let x0 = null, y0 = 0;
  area.addEventListener('dragstart', (e) => e.preventDefault());
  area.addEventListener('pointerdown', (e) => { if (!e.button && !e.target.closest('button, a')) { x0 = e.clientX; y0 = e.clientY; } });
  const end = (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  };
  area.addEventListener('pointerup', end);
  area.addEventListener('pointercancel', () => { x0 = null; });
}

// ---------- Story of the city ----------
function playStory(area, alive) {
  const { esc } = S.ctx, list = S.run.learnData.events, saved = store(doneKey('story')) || {};
  let at = Math.min(saved.at || 0, list.length - 1);
  const draw = (dir = 0) => {
    if (!alive()) return;
    const e = list[at], last = at === list.length - 1, img = e.images?.[0]?.src ? fit(e.images[0].src, 900) : null;
    area.innerHTML = `
      <div class="fc-progress" aria-hidden="true"><i style="width:${Math.round(((at + 1) / list.length) * 100)}%"></i></div>
      <p class="fc-count">Page ${at + 1} of ${list.length}</p>
      <article class="ln-page${dir ? ` turn-${dir > 0 ? 'next' : 'back'}` : ''}" aria-live="polite">
        <div class="fc-art ln-art">${artOf(img, e.motif, '⏳')}</div>
        <div class="ln-words">
          <p class="fc-year">${esc(e.year)}</p>
          <h3>${esc(e.title)}</h3>
          <p class="fc-text">${esc(e.text)}</p>
          <p class="fc-foot">${e.src ? `<a href="${esc(e.src)}" target="_blank" rel="noopener">Source</a>` : ''}
            ${e.images?.[0]?.caption ? `<span>${esc(e.images[0].caption)}</span>` : ''}</p>
        </div>
      </article>
      <div class="ln-nav">
        <button class="btn" id="lnPrev" ${at ? '' : 'disabled'}>← Before</button>
        <button class="btn primary" id="lnNext">${last ? 'The end ✓' : 'Next →'}</button>
      </div>`;
    artFallback(area, e.motif, '⏳');
    $('#lnPrev').addEventListener('click', () => go(-1));
    $('#lnNext').addEventListener('click', () => go(1));
    store(doneKey('story'), { ...store(doneKey('story')), at });
  };
  const go = (d) => {
    if (d > 0 && at === list.length - 1) return finish();
    const next = Math.max(0, Math.min(list.length - 1, at + d));
    if (next === at) return;
    at = next;
    S.ctx.sound?.paper();
    draw(reduced() ? 0 : d);
  };
  const finish = () => {
    store(doneKey('story'), { at: 0, done: true });
    earn('learn_story', 'story', $('#lnNext'));
    S.ctx.sound?.thunk();
    area.innerHTML = `
      <div class="fc-done">
        <div class="fc-done-mark" aria-hidden="true">📜</div>
        <h3>The end, for now!</h3>
        <p>You have read ${esc(S.run.c.name)}'s story from ${esc(list[0].year)} to ${esc(list[list.length - 1].year)}. Every page is on the timeline too.</p>
        <div class="fc-done-btns">
          <button class="btn primary" id="lnCheck">Try a quick check</button>
          <button class="btn" id="lnAgain">Read it again</button>
        </div>
      </div>`;
    $('#lnAgain').addEventListener('click', () => { at = 0; draw(); });
    $('#lnCheck').addEventListener('click', () => open(ACTS.find((a) => a.id === 'check')));
  };
  pager(area, go);
  draw();
}

// ---------- Quick check ----------
// The fact's own name (and the longer words of it) is covered over in its text, so the text is the clue.
function hideName(text, title) {
  if (!text || !title) return '';
  const words = String(title).replace(/[()]/g, ' ').split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}'-]/gu, '').replace(/'s$/, ''))
    .filter((w) => w.length >= 4 && /^\p{Lu}/u.test(w));
  const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let out = String(text).replace(new RegExp(esc(title.trim()), 'gi'), '▢▢▢');
  for (const w of words) out = out.replace(new RegExp(`(?<![\\p{L}])${esc(w)}(?![\\p{L}])`, 'giu'), '▢▢▢');
  return out;
}

function playCheck(area, alive) {
  const { esc } = S.ctx, all = S.run.learnData.check;
  const round = (list) => {
    const r = { queue: shuffle(list).slice(0, 8), firstTry: 0, missed: new Set() };
    r.total = r.queue.length;
    r.done = 0;
    ask(r);
  };
  // the other two names are always the same kind of thing (a person among people, a dish among dishes), never
  // the same thing under another name (explore-data.js distractors)
  const choicesFor = (q) => shuffle([q.title, ...distractors(q, S.run.learnData.cards, 2, (c) => c.title).map((c) => c.title)]);
  const ask = (r) => {
    if (!alive()) return;
    const q = r.queue[0];
    if (!q) return end(r);
    const opts = choicesFor(q);
    area.innerHTML = `
      <div class="fc-progress" aria-hidden="true"><i style="width:${Math.round((r.done / r.total) * 100)}%"></i></div>
      <p class="fc-count">Question ${r.done + 1} of ${r.total}${r.missed.size ? ` · ${r.missed.size} to try again` : ''}</p>
      <div class="ln-q">
        <p class="fc-kicker"><span aria-hidden="true">${q.icon}</span> ${esc(q.deckLabel)}${q.year ? ` · ${esc(q.year)}` : ''}</p>
        <p class="ln-clue">${esc(q.hidden).replace(/▢▢▢/g, '<span class="ln-blank" role="img" aria-label="hidden name">?</span>')}</p>
        <p class="ln-ask">Which one is it?</p>
        <div class="ln-opts">${opts.map((o, i) => `<button class="ln-opt" data-i="${i}">${esc(o)}</button>`).join('')}</div>
        <p class="ln-said" id="lnSaid" aria-live="polite"></p>
      </div>`;
    $$('.ln-opt', area).forEach((b) => b.addEventListener('click', () => {
      if (area.dataset.locked) return;
      area.dataset.locked = '1';
      const right = opts[Number(b.dataset.i)] === q.title;
      $$('.ln-opt', area).forEach((x) => { x.disabled = true; if (opts[Number(x.dataset.i)] === q.title) x.classList.add('right'); });
      if (!right) b.classList.add('wrong');
      r.queue.shift();
      if (right) {
        r.done++;
        if (!r.missed.has(q.id)) { r.firstTry++; earn('learn_check', q.id, b); }
        S.ctx.sound?.ding();
        $('#lnSaid').innerHTML = `Yes! <b>${esc(q.title)}</b>. ${q.src ? `<a href="${esc(q.src)}" target="_blank" rel="noopener">Source</a>` : ''}`;
      } else {
        r.missed.add(q.id);
        r.queue.splice(Math.min(r.queue.length, 2 + Math.floor(Math.random() * 2)), 0, q);   // it comes back soon
        S.ctx.sound?.tap();
        $('#lnSaid').innerHTML = `Not this time. It is <b>${esc(q.title)}</b>. It will come back in a moment.`;
      }
      const next = document.createElement('button');
      next.className = 'btn primary ln-next';
      next.textContent = r.queue.length ? 'Next question →' : 'See how you did';
      next.addEventListener('click', () => { delete area.dataset.locked; ask(r); });
      $('.ln-q', area).append(next);
      next.focus({ preventScroll: true });
    }));
  };
  const end = (r) => {
    const best = store(doneKey('check'));
    if (best == null || r.firstTry > best) store(doneKey('check'), r.firstTry);
    const missed = all.filter((x) => r.missed.has(x.id));
    S.ctx.sound?.thunk();
    area.innerHTML = `
      <div class="fc-done">
        <div class="fc-done-mark" aria-hidden="true">${r.firstTry === r.total ? '🏅' : '🌼'}</div>
        <h3>${r.firstTry === r.total ? 'All right, first time!' : 'Round done!'}</h3>
        <p>You named <b>${r.firstTry}</b> of ${r.total} straight away${missed.length ? `, and got the other ${missed.length} on a second look` : ''}.</p>
        <div class="fc-done-btns">
          ${missed.length ? '<button class="btn primary" id="lnMissed">Practise the tricky ones</button>' : ''}
          <button class="btn" id="lnAgain">New round</button>
          <button class="btn" id="lnShelf">Another way to learn</button>
        </div>
      </div>`;
    $('#lnMissed')?.addEventListener('click', () => round(missed));
    $('#lnAgain').addEventListener('click', () => round(all));
    $('#lnShelf').addEventListener('click', drawShelf);
  };
  round(all);
}

// ---------- Place walk ----------
function playWalk(area, alive) {
  const { esc } = S.ctx, list = S.run.learnData.places;
  const seen = new Set(store(doneKey('walk')) || []);
  let at = Math.max(0, list.findIndex((p) => !seen.has(p.id)));
  let shownAt = 0;
  const draw = (dir = 0) => {
    if (!alive()) return;
    const p = list[at], last = at === list.length - 1;
    shownAt = Date.now();
    area.innerHTML = `
      <div class="fc-progress" aria-hidden="true"><i style="width:${Math.round(((at + 1) / list.length) * 100)}%"></i></div>
      <p class="fc-count">Stop ${at + 1} of ${list.length}${seen.has(p.id) ? ' · visited ✓' : ''}</p>
      <article class="ln-page${dir ? ` turn-${dir > 0 ? 'next' : 'back'}` : ''}" aria-live="polite">
        <div class="fc-art ln-art">${artOf(p.photo?.src, null, '📍')}</div>
        <div class="ln-words">
          <p class="fc-kicker">${esc(p.subcategory || 'Heritage place')}</p>
          <h3>${esc(p.name)}${p.native_name ? ` <span class="ln-native">${esc(p.native_name)}</span>` : ''}</h3>
          <p class="fc-text">${esc(p.description)}</p>
          <p class="fc-foot">${p.source_url ? `<a href="${esc(p.source_url)}" target="_blank" rel="noopener">Source</a>` : ''}
            ${p.photo ? `<span>Photo: ${esc(p.image_license || 'Wikimedia Commons')}</span>` : ''}</p>
        </div>
      </article>
      <div class="ln-nav ln-nav3">
        <button class="btn" id="lnPrev" ${at ? '' : 'disabled'}>← Before</button>
        <button class="btn" id="lnMap">📍 See it on the map</button>
        <button class="btn primary" id="lnNext">${last ? 'End of the walk ✓' : 'Next stop →'}</button>
      </div>`;
    artFallback(area, null, '📍');
    $('#lnPrev').addEventListener('click', () => go(-1));
    $('#lnNext').addEventListener('click', () => go(1));
    $('#lnMap').addEventListener('click', () => { visit(); S.showPlaceOnMap(p.id); });
  };
  // a stop counts as visited once it has been open long enough to read a little of it
  const visit = () => {
    const p = list[at];
    if (seen.has(p.id) || Date.now() - shownAt < 3000) return;
    seen.add(p.id);
    store(doneKey('walk'), [...seen]);
    earn('learn_place', `p${p.id}`, $('#lnNext'));
  };
  const go = (d) => {
    if (d > 0) visit();
    if (d > 0 && at === list.length - 1) return finish();
    const next = Math.max(0, Math.min(list.length - 1, at + d));
    if (next === at) return;
    at = next;
    S.ctx.sound?.paper();
    draw(reduced() ? 0 : d);
  };
  const finish = () => {
    S.ctx.sound?.thunk();
    area.innerHTML = `
      <div class="fc-done">
        <div class="fc-done-mark" aria-hidden="true">🚶</div>
        <h3>End of the walk!</h3>
        <p>You have visited <b>${seen.size}</b> of ${list.length} of ${esc(S.run.c.name)}'s heritage places. They are all pinned on the map.</p>
        <div class="fc-done-btns">
          <button class="btn primary" id="lnMapAll">Open the map</button>
          <button class="btn" id="lnAgain">Walk again</button>
        </div>
      </div>`;
    $('#lnAgain').addEventListener('click', () => { at = 0; draw(); });
    $('#lnMapAll').addEventListener('click', () => S.showTab('map'));
  };
  pager(area, go);
  draw();
}
