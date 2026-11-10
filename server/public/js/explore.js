// A city's Explore page, at its own address (/kolkata/explore). It opens from the end of the timeline, or
// straight from a shared link.
//
// The page is the city's map, edge to edge (redesigned 9 Nov from Jatin's sketch). Everything else floats over
// it: down the left side, on a blurred strip of the map, a round Back button, a round Search button and a pill
// menu (Map, Learn, Games, Food) where a glass circle slides to the open one, like iOS. Learn, Games and Food
// open as a panel over the map (/kolkata/explore#learn, #games, #food). Learn (10 Nov, explore-learn.js) holds
// the flashcards and the other ways to learn; old #cards links open it. Food is explore-food.js.
//
// The map: the city's outline drawn as a marigold thread that inks itself in, its lakes and river, and the
// team's heritage places as pins (places.js does the pins, the list, a pin's small card and its big card).
// It zooms (wheel, pinch, the + and − buttons) and pans (drag), and Search finds any place by name.
import { $, $$, clamp, reduced } from './lib.js';
import { initPlaces, loadPlaces, placePins, showPlace, closePlace, isBare } from './places.js';
import { fitCity, cityMapSVG, cityTilesHTML, mountTiles, streetMapOn, MAP_CREDIT } from './citymap.js';
import { renderLearn } from './explore-learn.js';
import { renderGames } from './explore-games.js';
import { renderFood } from './explore-food.js';
import { mountSwitch } from './night.js';

let ctx;          // what app.js shares: state, CITIES, esc, sound, onClose
let run = null;   // the open page: { id, c, places, history, tab, view, story: { outline, g, place } }

// line icons for the menu (they take the text colour)
const ICON = {
  map: '<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>',
  learn: '<path d="M12 6.5C10 5 6.8 4.5 3.5 5v13c3.3-.5 6.5 0 8.5 1.5 2-1.5 5.2-2 8.5-1.5V5c-3.3-.5-6.5 0-8.5 1.5z"/><path d="M12 6.5v13"/>',
  cards: '<rect x="3" y="7" width="13" height="14" rx="2.2"/><path d="M8 7V5.2A2.2 2.2 0 0 1 10.2 3h8.6A2.2 2.2 0 0 1 21 5.2v10.6a2.2 2.2 0 0 1-2.2 2.2H16"/>',
  games: '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.3" fill="currentColor"/>',
  food: '<path d="M3 12.5h18a9 9 0 0 1-18 0z"/><path d="M8 9c0-1.6 1.6-1.8 1.6-3.4M12.5 9c0-1.6 1.6-1.8 1.6-3.4"/>',
  back: '<path d="M19 12H5M11 5l-7 7 7 7"/>',
  find: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

// the menu: more options can be added here later; each needs an icon and a panel renderer
const TABS = [['map', 'Map'], ['learn', 'Learn'], ['games', 'Games'], ['food', 'Food']];
const MAX_ZOOM = 8;

export function initExplore(shared) {
  ctx = shared;
  initPlaces({ ctx, cur: () => run, relayout: () => layout() });
  addEventListener('resize', () => { if (run?.tab === 'map') layout(); run?.onResize?.(); });
}

export const exploreIsOpen = () => !!run;
export const exploreCity = () => run?.id || null;

// The round Back button (and Escape) goes back one step: from Learn, Games or Food to the map, and from the
// map to the city's timeline (app.js), never all the way to the street.
export function exploreBack() {
  if (!run) return;
  const more = $('#placeMore');
  if (more && !more.hidden) closePlace(true);       // a place's big card closes first
  else if (run.tab !== 'map') showTab('map', true);
  else ctx.onClose();
}
// The browser's Back/Forward between the map and an option (app.js's popstate).
export function exploreShowTab(tab) {
  if (run) showTab(TABS.some(([t]) => t === tab) || tab === 'cards' ? tab : 'map', false);
}

export function openExplore(id, { fromCity = false } = {}) {
  const { CITIES, esc } = ctx, c = CITIES[id];
  if (!c) return;
  const asked = location.hash === '#cards' ? 'learn' : location.hash.slice(1);
  const tab = TABS.some(([t]) => t === asked) ? asked : 'map';
  run = { id, c, places: [], history: null, tab: null, view: { z: 1, x: 0.5, y: 0.5 }, story: { outline: null, g: { mob: innerWidth < 720 }, place: null } };
  if (location.hash === '#cards') run.learnAct = 'cards';
  const page = $('#explore');
  page.style.setProperty('--accent', c.accent);
  page.innerHTML = `
    <section class="ex-map-wrap" id="exPanel-map" role="tabpanel" aria-labelledby="exTab-map">
      <div class="ex-map" id="exMap">
        <div class="ex-stage" id="exStage">
          <div class="ex-tiles" id="exTiles" aria-hidden="true"></div>
          <svg class="ex-svg" id="exSvg" aria-hidden="true"></svg>
          <div class="places" id="places"></div>
        </div>
      </div>
      <div class="ex-head">
        <h1 class="ex-title" id="exTitle">${esc(c.name)}${c.native ? ` <span class="native">${esc(c.native)}</span>` : ''}</h1>
        <div class="place-legend" id="placeLegend"></div>
      </div>
      <div class="ex-zoom" aria-label="Zoom the map">
        <button type="button" data-zoom="in" aria-label="Zoom in">+</button>
        <button type="button" data-zoom="out" aria-label="Zoom out">−</button>
        <button type="button" data-zoom="reset" aria-label="Show the whole city" title="Whole city">⤢</button>
      </div>
      <p class="ex-note" id="mapNote" aria-live="polite">Loading ${esc(c.name)}'s heritage places…</p>
      <p class="map-credit" id="exCredit">${MAP_CREDIT}${c.outlineSource ? ` · <button type="button" class="ex-src-btn" aria-expanded="false" aria-controls="exSrc">Sources</button>` : ''}</p>
      ${c.outlineSource ? `<p class="ex-src" id="exSrc" hidden>City outline: ${esc(c.outlineSource.replace(/: https?:\/\/\S+$/, ''))}${c.waterSource ? ` · ${esc(c.waterSource)}` : ''}</p>` : ''}
      <aside class="place-list" id="placeList" hidden></aside>
      <aside class="place-card" id="placeCard" aria-live="polite" hidden></aside>
    </section>
    <section class="ex-panel ex-learn-wrap" id="exPanel-learn" role="tabpanel" aria-labelledby="exTab-learn" hidden></section>
    <section class="ex-panel ex-games-wrap" id="exPanel-games" role="tabpanel" aria-labelledby="exTab-games" hidden></section>
    <section class="ex-panel ex-food-wrap" id="exPanel-food" role="tabpanel" aria-labelledby="exTab-food" hidden></section>
    <div class="place-more" id="placeMore" hidden></div>
    <div class="ex-rail-blur" aria-hidden="true"></div>
    <nav class="ex-rail" aria-label="Explore ${esc(c.name)}">
      <button class="ex-round" id="exBack" type="button">${svg('back')}</button>
      <div class="ex-search" role="search">
        <button class="ex-round" id="exFindBtn" type="button" aria-label="Find a place" title="Find a place" aria-expanded="false" aria-controls="exFindBox">${svg('find')}</button>
        <div class="ex-find-box" id="exFindBox" hidden>
          <input id="exFind" type="search" placeholder="Find a place in ${esc(c.name)}…" autocomplete="off" aria-label="Find a place" aria-controls="exFound" aria-expanded="false">
          <ul class="ex-found" id="exFound" role="listbox" hidden></ul>
        </div>
      </div>
      <div class="ex-tabs" role="tablist" aria-orientation="vertical" aria-label="Explore ${esc(c.name)}">
        <span class="ex-glass" aria-hidden="true"></span>
        ${TABS.map(([t, label]) => `<button class="ex-tab" role="tab" id="exTab-${t}" data-tab="${t}" aria-controls="exPanel-${t}" aria-label="${label}">${svg(t)}<span class="ex-tip">${label}</span></button>`).join('')}
      </div>
    </nav>
    <button class="post-night ex-night" id="exNight" type="button"></button>`;
  page.hidden = false;
  page.scrollTop = 0;
  document.body.classList.add('locked');
  $('#exBack').addEventListener('click', exploreBack);
  // the same day/night switch as the top bar and the city page (night.js); it sits in the top-right corner
  mountSwitch($('#exNight'));
  $$('.ex-tab', page).forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab, true)));
  $('.ex-tabs', page).addEventListener('keydown', (e) => {
    const i = TABS.findIndex(([t]) => t === run.tab), d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const next = TABS[(i + d + TABS.length) % TABS.length][0];
    showTab(next, true);
    $(`#exTab-${next}`).focus();
  });
  $('.ex-src-btn', page)?.addEventListener('click', (e) => {
    const src = $('#exSrc'), open = src.hidden;
    src.hidden = !open;
    e.currentTarget.setAttribute('aria-expanded', open);
  });
  setupMapControls();
  const me = run;
  // the places and the full history are fetched once; the flashcards and games wait for them
  run.ready = Promise.all([
    loadPlaces(run).then(() => { if (run === me && !run.places.length) $('#mapNote').textContent = `${c.name}'s places are still being checked. Each one appears here once a second editor has checked its source.`; }),
    ctx.api(`/api/cities/${id}/history`).then((r) => { me.history = r.ok && r.data.events.length ? r.data.events : c.timeline.map((e) => ({ ...e, major: true })); }),
  ]);
  requestAnimationFrame(() => {
    showTab(tab, false);
    page.focus({ preventScroll: true });
  });
}

export function closeExplore() {
  if (!run) return;
  run.onLeave?.();
  run = null;
  const page = $('#explore');
  page.hidden = true;
  page.innerHTML = '';
  if ($('#city').hidden) document.body.classList.remove('locked');
}

// Escape closes what is on top first (a place's big card, the search box), then leaves the page (app.js).
addEventListener('keydown', (e) => {
  if (!run || e.key !== 'Escape') return;
  const more = $('#placeMore'), box = $('#exFindBox');
  if (more && !more.hidden) { e.stopImmediatePropagation(); closePlace(true); }
  else if (box && !box.hidden) { e.stopImmediatePropagation(); closeFind(); $('#exFindBtn').focus(); }
}, true);

// The menu. The map is always underneath; Learn and Games open over it. The address keeps the open
// option (#learn, #games), so a link can open straight on the games.
function showTab(tab, byHand) {
  if (tab === 'cards') { if (run) run.learnAct = 'cards'; tab = 'learn'; }   // the flashcards now live in Learn
  if (!run || run.tab === tab) return;
  run.onLeave?.();
  run.onLeave = run.onResize = null;
  const first = !run.drawn;
  run.tab = tab;
  TABS.forEach(([t], i) => {
    const on = t === tab;
    $(`#exTab-${t}`).classList.toggle('on', on);
    $(`#exTab-${t}`).setAttribute('aria-selected', on);
    $(`#exTab-${t}`).tabIndex = on ? 0 : -1;
    if (t !== 'map') $(`#exPanel-${t}`).hidden = !on;
    if (on) $('.ex-tabs').style.setProperty('--at', i);
  });
  const page = $('#explore');
  page.dataset.tab = tab;
  // under a panel the map is only a backdrop: out of the way of keyboards and screen readers
  $('#exPanel-map').inert = tab !== 'map';
  if (tab !== 'map') closePlace(true);
  if (byHand) {
    // Opening an option from the map adds a step to the browser's history, so the phone's Back returns to the map;
    // moving between options swaps that step. Coming back to the map steps back over it.
    const path = location.pathname + location.search, onTab = !!history.state?.exTab;
    if (tab === 'map') {
      if (onTab) history.back();
      else history.replaceState(history.state, '', path);
    } else if (onTab) history.replaceState(history.state, '', `${path}#${tab}`);
    else history.pushState({ ...history.state, exTab: true }, '', `${path}#${tab}`);
    ctx.sound?.tap();
  }
  const backLabel = tab === 'map' ? `Back to ${run.c.name}'s timeline` : 'Back to the map';
  $('#exBack').setAttribute('aria-label', backLabel);
  $('#exBack').title = backLabel;
  // the map is drawn first whatever opens, so it is there behind the panels
  if (first || tab === 'map') { layout(first); run.drawn = true; }
  if (tab === 'map') return;
  const shared = { ctx, run, panel: $(`#exPanel-${tab}`), showTab: (t) => showTab(t, true), showPlaceOnMap };
  if (tab === 'learn') renderLearn(shared);
  else if (tab === 'food') renderFood(shared);
  else renderGames(shared);
}

// What the floating buttons cover at each edge of the map, so the whole city is fitted clear of them.
function safeArea() {
  const box = $('#exMap').getBoundingClientRect(), r = (el) => el?.getBoundingClientRect();
  const rail = r($('.ex-rail')), head = r($('.ex-head'));
  return { l: rail ? rail.right - box.left + 8 : 0, t: head ? head.bottom - box.top : 0, r: innerWidth < 720 ? 8 : 70, b: 28 };
}

// Fit the outline (and its water) into the map box at the current zoom, draw it, and put the pins where they belong.
function layout(first = false) {
  const box = $('#exMap');
  if (!run || !box || run.tab !== 'map') return;
  const W = box.clientWidth, H = box.clientHeight;
  run.story.g = { mob: innerWidth < 720, W, H };
  run.safe = safeArea();
  const m = fitCity(run.c, W, H, run.view, run.safe);
  if (!m) { $('#exSvg').innerHTML = ''; run.story.outline = null; return; }
  run.map = m;
  run.story.outline = { project: m.project, toXY: m.toXY };
  const svg = $('#exSvg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  // the street map underneath (when it loads), with the city outline and pins on top
  const street = streetMapOn();
  $('#exMap').classList.toggle('street', street);
  if (street) mountTiles($('#exTiles'), cityTilesHTML(m), () => layout());
  else $('#exTiles').innerHTML = '';
  svg.innerHTML = cityMapSVG(m, ctx.esc, { id: 'ex', street });
  svg.classList.toggle('inking', first);
  $('#exMap').classList.toggle('zoomed', run.view.z > 1.01);
  placePins();
  // pins rise once the edge has inked itself in
  setTimeout(() => $('#places')?.classList.add('on'), first ? 1400 : 0);
}

// ---------- zoom, pan and search on the map ----------
// While a finger or the wheel moves the map, the drawn stage is only slid and scaled with CSS (smooth);
// when the gesture ends, the map is redrawn at its new zoom, so lines stay sharp and pins keep their size.
function setupMapControls() {
  const map = $('#exMap'), stage = $('#exStage');
  let g = null;               // the live gesture: { s, tx, ty } on top of the drawn map
  const ptrs = new Map();     // pointers down: id → [x, y]
  let start = null, dragged = false, wheelTimer = 0;

  const local = (e) => { const r = map.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const show = () => { stage.style.transform = g ? `translate(${g.tx}px, ${g.ty}px) scale(${g.s})` : ''; };
  // zoom by f around the point c (in the box)
  const zoomAt = (f, [cx, cy]) => {
    g ||= { s: 1, tx: 0, ty: 0 };
    const z = run.view.z * g.s * f;
    if (z < 1) f = 1 / (run.view.z * g.s);
    if (z > MAX_ZOOM) f = MAX_ZOOM / (run.view.z * g.s);
    g.s *= f; g.tx = cx - f * (cx - g.tx); g.ty = cy - f * (cy - g.ty);
    show();
  };
  // turn the CSS gesture into the map's own view, and redraw
  const commit = () => {
    if (!g || !run) return;
    const { W, H } = run.map || {}, v = run.view;
    if (!W) { g = null; show(); return; }
    const z = clamp(v.z * g.s, 1, MAX_ZOOM);
    const x = (W / 2 - g.s * W / 2 + g.s * v.x * W * v.z - g.tx) / (W * z);
    const y = (H / 2 - g.s * H / 2 + g.s * v.y * H * v.z - g.ty) / (H * z);
    run.view = z <= 1.01 ? { z: 1, x: 0.5, y: 0.5 } : { z, x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
    g = null;
    stage.style.transition = '';
    show();
    layout();
  };
  run.flyTo = (view) => {
    if (!run.map) return;
    const { W, H } = run.map, v = run.view, s = view.z / v.z;
    g = { s, tx: W / 2 - view.x * W * view.z - s * (W / 2 - v.x * W * v.z), ty: H / 2 - view.y * H * view.z - s * (H / 2 - v.y * H * v.z) };
    if (reduced()) { commit(); return; }
    stage.style.transition = 'transform .45s cubic-bezier(.3,.7,.2,1)';
    show();
    setTimeout(commit, 460);
  };

  map.addEventListener('wheel', (e) => {
    if (!run.map) return;
    e.preventDefault();
    zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), local(e));
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(commit, 160);
  }, { passive: false });

  map.addEventListener('pointerdown', (e) => {
    if (!run.map) return;
    ptrs.set(e.pointerId, local(e));
    dragged = false;
    start = { pts: new Map(ptrs), g: g ? { ...g } : { s: 1, tx: 0, ty: 0 } };
  });
  map.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId) || !start) return;
    ptrs.set(e.pointerId, local(e));
    const ids = [...ptrs.keys()].filter((id) => start.pts.has(id));
    if (!ids.length) return;
    const now = ids.map((id) => ptrs.get(id)), was = ids.map((id) => start.pts.get(id));
    const mid = (l) => [l.reduce((a, p) => a + p[0], 0) / l.length, l.reduce((a, p) => a + p[1], 0) / l.length];
    const [mx, my] = mid(now), [wx, wy] = mid(was);
    const f = ids.length > 1 ? Math.hypot(now[0][0] - now[1][0], now[0][1] - now[1][1]) / Math.max(1, Math.hypot(was[0][0] - was[1][0], was[0][1] - was[1][1])) : 1;
    if (!dragged && Math.hypot(mx - wx, my - wy) < 6 && Math.abs(f - 1) < 0.04) return;
    if (!dragged) { dragged = true; try { map.setPointerCapture(e.pointerId); } catch { /* the pointer may be gone */ } }
    let s = start.g.s * f;
    s = clamp(s, 1 / run.view.z, MAX_ZOOM / run.view.z);
    const k = s / start.g.s;
    g = { s, tx: mx - k * (wx - start.g.tx), ty: my - k * (wy - start.g.ty) };
    show();
  });
  const up = (e) => {
    if (!ptrs.delete(e.pointerId)) return;
    if (ptrs.size) { start = { pts: new Map(ptrs), g: g ? { ...g } : { s: 1, tx: 0, ty: 0 } }; return; }
    start = null;
    if (dragged) commit();
  };
  map.addEventListener('pointerup', up);
  map.addEventListener('pointercancel', up);
  // a drag that ends on a pin is not a tap on the pin
  map.addEventListener('click', (e) => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }, true);

  $$('.ex-zoom button').forEach((b) => b.addEventListener('click', () => {
    if (!run.map) return;
    const { W, H } = run.map;
    if (b.dataset.zoom === 'reset') run.flyTo({ z: 1, x: 0.5, y: 0.5 });
    else { zoomAt(b.dataset.zoom === 'in' ? 1.8 : 1 / 1.8, [W / 2, H / 2]); commit(); }
  }));

  // find a place by name: the list shows as you type; picking one flies the map to it and opens its card
  const find = $('#exFind'), found = $('#exFound');
  let hits = [], at = -1;
  const close = () => { found.hidden = true; find.setAttribute('aria-expanded', 'false'); at = -1; };
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const draw = () => {
    found.innerHTML = hits.length
      ? hits.map((i, k) => { const p = run.places[i]; return `<li role="option" id="exHit${k}" data-i="${i}" aria-selected="${k === at}">${ctx.esc(p.name)}<small>${ctx.esc(p.subcategory || 'Heritage place')}</small></li>`; }).join('')
      : '<li class="none">No place by that name yet.</li>';
    found.hidden = false;
    find.setAttribute('aria-expanded', 'true');
    if (at >= 0) find.setAttribute('aria-activedescendant', `exHit${at}`); else find.removeAttribute('aria-activedescendant');
  };
  find.addEventListener('input', () => {
    const q = norm(find.value.trim());
    if (q.length < 2) { close(); return; }
    hits = run.places.map((p, i) => [i, norm(p.name), norm(p.native_name), norm(p.subcategory)])
      .filter(([, n, nn, sub]) => n.includes(q) || nn.includes(q) || sub.includes(q))
      .sort((a, b) => (b[1].startsWith(q) - a[1].startsWith(q)) || (!!run.places[b[0]].description - !!run.places[a[0]].description))
      .slice(0, 8).map(([i]) => i);
    at = hits.length ? 0 : -1;
    draw();
  });
  find.addEventListener('keydown', (e) => {
    if (found.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = clamp(at + (e.key === 'ArrowDown' ? 1 : -1), 0, hits.length - 1); draw(); }
    else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); goPlace(hits[at]); }
    else if (e.key === 'Escape') { e.stopPropagation(); close(); }
  });
  found.addEventListener('click', (e) => { const li = e.target.closest('li[data-i]'); if (li) goPlace(Number(li.dataset.i)); });
  find.addEventListener('blur', () => setTimeout(close, 150));
  const goPlace = (i) => { close(); find.blur(); closeFind(); flyToPlace(i); };

  // the round Search button opens the box beside it; picking a place, Escape or tapping away closes it
  const btn = $('#exFindBtn');
  btn.addEventListener('click', () => {
    if (!$('#exFindBox').hidden) { closeFind(); return; }
    $('#exFindBox').hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    btn.classList.add('on');
    find.focus();
  });
  find.addEventListener('blur', () => setTimeout(() => {
    if (!find.value.trim() && document.activeElement !== find && document.activeElement !== btn) closeFind();
  }, 160));
}

function closeFind() {
  const box = $('#exFindBox');
  if (!box || box.hidden) return;
  box.hidden = true;
  $('#exFound').hidden = true;
  $('#exFind').value = '';
  $('#exFindBtn').setAttribute('aria-expanded', 'false');
  $('#exFindBtn').classList.remove('on');
}

// From another option (a stop on Learn's place walk, a shop in Food's bazaar): back to the map, then fly to that place.
function showPlaceOnMap(id) {
  showTab('map', true);
  const i = run.places.findIndex((p) => p.id === id);
  if (i >= 0) requestAnimationFrame(() => flyToPlace(i));
}

// Zoom in on one place, light its pin and open its card.
function flyToPlace(i) {
  const p = run.places[i];
  if (!p || !run.map) return;
  const { W, H } = run.map, base = fitCity(run.c, W, H, undefined, run.safe);
  const [x, y] = base.toXY(p.longitude, p.latitude);
  // a hidden kind or an unwritten place would not show its pin, so show it
  $('#places').classList.remove(`hide-${$(`#places .pp[data-i="${i}"]`)?.className.match(/k-(\w+)/)?.[1]}`);
  $$('#placeLegend [data-kind]').forEach((b) => { if (!$('#places').classList.contains(`hide-${b.dataset.kind}`)) b.setAttribute('aria-pressed', 'true'); });
  if (isBare(p)) { $('#places').classList.add('show-bare'); $('#placeLegend [data-bare]')?.setAttribute('aria-pressed', 'true'); }
  run.flyTo({ z: Math.max(run.view.z, 5), x: x / W, y: y / H });
  showPlace(i);
}
