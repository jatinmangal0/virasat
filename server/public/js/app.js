import { buildScene, grain, VB, GATES, EXT } from './scene.js';
import { initCity, openCity, openCityNow, savedCityY, warmCity } from './city.js';
import { filmEscape, stopFilm } from './film.js';
import { initExplore, openExplore, closeExplore, exploreIsOpen, exploreCity, exploreBack, exploreShowTab } from './explore.js';
import { stampHTML } from './stamps.js';
import { initClasses, openJoin } from './classes.js';
import { $, $$, sleep, clamp, esc, reduced, api } from './lib.js';
import { makeSound } from './sound.js';
import { initPoints, syncGuestPoints, noteTotal } from './points.js';
import { initPassport, openJourney, openRecall, checkFading, openFadingRecall } from './passport.js';
// City content comes from the database through the API (/api/cities), loaded in boot().
let CITIES = {};

// two frames so a class change animates; capped because frames never come in a background tab
const nextFrame = () => Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise((r) => setTimeout(r, 60))]);
const firstName = (n) => String(n || '').split(' ')[0] || 'Explorer';

// Sound is on unless the visitor turned it off (remembered on this device). People who ask their device for
// reduced motion start with it off, and can turn it on.
const SOUND_KEY = 'virasat.sound';
const soundSaved = (() => { try { return localStorage.getItem(SOUND_KEY); } catch { return null; } })();
const state = { user: null, config: { googleClientId: null, smsMode: 'demo' }, busy: false, city: null, seq: 0, afterAuth: null, sound: soundSaved ? soundSaved === 'on' : !reduced(), fast: false };

// Cities you have already flown into get the short version of the arrival: same beats, much faster.
const WALK = 150; // Gaju's walking speed, in street units per second
const SEEN_KEY = 'virasat.seen';
const seen = (() => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')); } catch { return new Set(); } })();
function markSeen(id) {
  seen.add(id);
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen])); } catch { /* private mode: fine */ }
}

// Show "+10 points" when the server says something earned points.
function showEarned(r) {
  if (r?.ok) noteTotal(r.data.points);
  if (r?.ok && r.data.stamp && state.city) toast(`${CITIES[state.city].name} stamp pressed into your passport!${r.data.earned > 0 ? ` +${r.data.earned} points` : ''}`);
  else if (r?.ok && r.data.earned > 0) toast(`+${r.data.earned} points · ${r.data.points} in total`);
}

// ---------------- toast ----------------
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

// ---------------- sound (background music only, for now) ----------------
const sound = makeSound(() => state.sound);
// browsers allow sound only after a click, tap or key press, so the first one anywhere starts it
const unlockSound = () => { sound.unlock(); for (const e of ['pointerdown', 'keydown', 'touchend']) removeEventListener(e, unlockSound, true); };
for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, unlockSound, true);
function showSoundBtn() {
  $('#soundBtn').setAttribute('aria-pressed', state.sound);
  $('#soundBtn').setAttribute('aria-label', state.sound ? 'Turn music off' : 'Turn music on');
  $('#soundBtn').title = state.sound ? 'Music on' : 'Music off';
}

// ---------------- ticker, drawer, header ----------------
// Greetings from across India scroll in the top bar. They come from the database (checked by the
// team like facts); until some are verified, the bar shows the site's own lines instead.
// so the browser picks the right shaping and font for each script
const LANG_CODES = { hindi: 'hi', tamil: 'ta', bengali: 'bn', rajasthani: 'raj', kannada: 'kn', punjabi: 'pa', telugu: 'te', gujarati: 'gu', marathi: 'mr', malayalam: 'ml', urdu: 'ur', odia: 'or', assamese: 'as', ladakhi: 'lbj', bhutia: 'sip', khasi: 'kha', mizo: 'lus' };
const langCode = (l = '') => LANG_CODES[l.toLowerCase().split(/[ (]/)[0]] || '';
// The label beside a greeting written in the Latin alphabet: its language, and what it means where we know it.
const LATIN_MEANINGS = { khasi: 'hello', mizo: 'hello' };
const latinLabel = (l = '') => [l, LATIN_MEANINGS[l.toLowerCase().split(/[ (]/)[0]]].filter(Boolean).join(' · ');

async function setupTicker() {
  const star = `<svg viewBox="0 0 32 32"><g fill="#8a4b1c">${Array.from({ length: 8 }, (_, i) => `<path transform="rotate(${i * 45} 16 16)" d="M16 16 L14 4 Q16 1 18 4 Z"/>`).join('')}<circle cx="16" cy="16" r="3.2" fill="#5a2e10"/></g></svg>`;
  const r = await api('/api/greetings');
  const greetings = [...(r.ok ? r.data.greetings : []), ...(state.demo?.greetings || [])];
  const items = greetings.length
    ? greetings.map((g) => (g.native
      ? `<b class="native" lang="${esc(langCode(g.language))}">${esc(g.native)}</b><b class="latin">${esc(g.word)}</b>`
      // Khasi and Mizo are written in the Latin alphabet, so instead of a second script they get a small label
      : `<b class="latin" lang="${esc(langCode(g.language))}">${esc(g.word)}</b><small class="lang">${esc(latinLabel(g.language))}</small>`))
    : ['Walk into two cities with Gaju the elephant', 'Udaipur · City of Lakes', 'Kolkata · On the Hooghly', 'Collect stamps in your Virasat passport', 'Learn · Play · Explore'].map(esc);
  const run = items.map((t) => `<span>${t} ${star}</span>`).join('');
  const track = $('#ticker');
  track.classList.toggle('greetings', greetings.length > 0);
  // the other scripts' fonts load only when greetings in those scripts are live
  if (greetings.some((g) => g.native) && !$('#scriptFonts')) {
    document.head.insertAdjacentHTML('beforeend', '<link id="scriptFonts" rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anek+Tamil:wght@600&family=Anek+Kannada:wght@600&family=Anek+Telugu:wght@600&family=Anek+Malayalam:wght@600&family=Anek+Gujarati:wght@600&family=Anek+Gurmukhi:wght@600&family=Anek+Odia:wght@600&family=Noto+Nastaliq+Urdu:wght@600&family=Noto+Serif+Tibetan:wght@600&display=swap">');
  }
  track.innerHTML = run + run;
  alignGreetings(track);
  // keep the speed the same however many greetings there are
  track.style.animationDuration = `${Math.max(30, track.scrollWidth / 2 / 70)}s`;
}

// Each script draws its letters at a different height above the baseline (Devanagari hangs from a top line,
// Latin sits on the bottom), so a shared baseline still looks crooked. Measure the actual ink of every word
// once its font has loaded and shift the regional word so both words' ink is centred on the same line.
async function alignGreetings(track) {
  const ctx = document.createElement('canvas').getContext('2d');
  const mid = (font, text) => {
    ctx.font = font;
    const m = ctx.measureText(text);
    return (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; // px above the baseline
  };
  // The eye reads a word's middle from the body of its letters, not from vowel marks above or below
  // (the dots and curls of કે, ம், ि pull a whole-word box off centre). So measure the body:
  // Indic scripts by their letter "ka" (each block keeps it at offset 0x15), English by x and H.
  const inkMid = (el) => {
    const font = getComputedStyle(el).font, c = el.textContent.trim().codePointAt(0) || 0;
    if (el.classList.contains('latin')) return (mid(font, 'x') + mid(font, 'H')) / 2;
    if (c >= 0x0900 && c < 0x0d80) return mid(font, String.fromCodePoint((c & ~0x7f) + 0x15));
    return mid(font, el.textContent);
  };
  const words = [...track.querySelectorAll('b.native')];
  // the other scripts' @font-face rules exist only once their stylesheet has arrived
  const sheet = $('#scriptFonts');
  if (sheet && !sheet.sheet) await new Promise((ok) => { sheet.addEventListener('load', ok, { once: true }); sheet.addEventListener('error', ok, { once: true }); setTimeout(ok, 4000); });
  try { await Promise.all(words.map((el) => document.fonts.load(getComputedStyle(el).font, el.textContent))); } catch {}
  await document.fonts.ready;
  // also centre the pair in the bar: find where the shared baseline sits with an empty probe
  const latin0 = track.querySelector('b.latin'), row = latin0?.parentElement;
  if (row) {
    const probe = document.createElement('i');
    probe.style.cssText = 'display:inline-block;width:0;height:0';
    row.insertBefore(probe, latin0);
    const baseY = probe.getBoundingClientRect().top, box = row.getBoundingClientRect();
    probe.remove();
    track.style.setProperty('--word-drop', `${(box.top + box.height / 2 - (baseY - inkMid(latin0))).toFixed(1)}px`);
  }
  for (const el of words) {
    const latin = el.nextElementSibling;
    if (!latin) continue;
    el.style.setProperty('--native-shift', `${(inkMid(el) - inkMid(latin)).toFixed(1)}px`);
  }
}

function setupChrome() {
  setupTicker();
  $('#year').textContent = new Date().getFullYear();

  const drawer = $('#drawer'), scrim = $('#scrim');
  const open = () => { drawer.classList.add('open'); scrim.classList.add('show'); drawer.inert = false; drawer.setAttribute('aria-hidden', 'false'); };
  // inert as soon as it starts closing, so a tap meant for the street never lands on a sliding link
  window.closeDrawer = () => { drawer.classList.remove('open'); scrim.classList.remove('show'); drawer.inert = true; drawer.setAttribute('aria-hidden', 'true'); };
  drawer.inert = true;
  $('#menuBtn').onclick = open;
  $('#drawerClose').onclick = closeDrawer;
  scrim.onclick = closeDrawer;
  $$('[data-close]').forEach((a) => a.addEventListener('click', closeDrawer));

  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); closeDrawer(); goToCity(go.dataset.go); return; }
    const op = e.target.closest('[data-open]');
    if (op) {
      e.preventDefault(); closeDrawer();
      if (op.dataset.open === 'journey') openJourney();
      if (op.dataset.open === 'auth') state.user ? logout() : openAuth();
      if (op.dataset.open === 'class') openJoin();
    }
  });

  $('#accountBtn').onclick = () => (state.user ? openJourney() : openAuth());
  $('#journeyBtn').onclick = openJourney;
  showSoundBtn();
  $('#soundBtn').onclick = () => {
    state.sound = !state.sound;
    try { localStorage.setItem(SOUND_KEY, state.sound ? 'on' : 'off'); } catch { /* private mode: fine */ }
    showSoundBtn();
    sound.unlock();
    sound.update();
  };
  // In a city, PageDown / Space / → move down a screen and PageUp / ← move back: classroom clickers send these.
  document.addEventListener('keydown', (e) => {
    const view = $('#city');
    if (view.hidden || exploreIsOpen() || !$('#kit').hidden || $$('.modal').some((m) => !m.hidden) || e.target.closest('input, textarea, select, button, a, video') || view.classList.contains('film-watching')) return;
    const down = ['PageDown', ' ', 'ArrowRight'].includes(e.key) && !e.shiftKey, up = ['PageUp', 'ArrowLeft'].includes(e.key) || (e.key === ' ' && e.shiftKey);
    if (!down && !up) return;
    e.preventDefault();
    view.scrollBy({ top: (down ? 1 : -1) * innerHeight * 0.85, behavior: reduced() ? 'auto' : 'smooth' });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const m = $$('.modal').find((x) => !x.hidden);
    if (m) closeModal(m);
    else if (exploreIsOpen()) exploreBack();
    else if (!$('#city').hidden && filmEscape()) { /* back from the film to the letter */ }
    else if (!$('#city').hidden) $('#cityBack').click();
    else if (state.busy) cancelWalk();
    else closeDrawer();
  });
}

function renderHeader() {
  const btn = $('#accountBtn'), av = $('#accountAvatar');
  btn.querySelector('.initial')?.remove();
  // signed in, the initial opens the passport, so the separate passport button would only repeat it
  $('#journeyBtn').hidden = !!state.user;
  if (state.user) {
    btn.classList.add('signed-in');
    btn.setAttribute('aria-label', `${state.user.name}: open my passport`);
    if (state.user.avatar) { av.src = state.user.avatar; av.hidden = false; }
    else { av.hidden = true; btn.insertAdjacentHTML('beforeend', `<span class="initial">${esc(state.user.name[0]?.toUpperCase() || 'V')}</span>`); }
    $('#drawerAuth').textContent = 'Log out';
    $('#drawerAdmin').hidden = !['editor', 'admin'].includes(state.user.role);
    $('#drawerAdmin').textContent = state.user.role === 'admin' ? 'Admin page' : 'Editor page';
  } else {
    $('#drawerAdmin').hidden = true;
    btn.classList.remove('signed-in');
    btn.setAttribute('aria-label', 'Log in or sign up');
    av.hidden = true;
    $('#drawerAuth').textContent = 'Log in / Sign up';
  }
}

// ---------------- the 3D street ----------------
const scene = {
  gx: 800, walk: null, cam: 0, rx: 0, ry: 0, rxT: 0, ryT: 0, zoom: 0, zoomT: 0, pox: 50, poy: 50, poxT: 50, poyT: 50,
  view: { W: 1, H: 1, ww: 1, wh: 1 }, running: false, lastDust: 0,
};

function setupStreet() {
  const street = $('#street'), world = $('#world');
  const layers = buildScene(world);
  street.insertAdjacentHTML('beforeend', grain + '<div class="flash"></div>');

  layers.road.insertAdjacentHTML('beforeend', `
    <div class="gaju" id="gaju" role="button" tabindex="0" aria-label="Gaju the elephant. Tap for a fact.">
      <div class="bubble" id="bubble">Namaste! I'm Gaju. Where shall we go?</div>
      <div class="gaju-shadow"></div>
      <div class="gaju-body"><span class="gaju-waddle"><img class="gaju-img" src="assets/gaju.webp" alt="" width="418" height="301"></span></div>
    </div>`);
  scene.layers = layers;
  $$('.gate', world).forEach((g) => g.addEventListener('click', () => goToCity(g.dataset.city)));

  const gaju = $('#gaju');
  // Footsteps follow the walk animation itself: one footfall each time a step cycle starts (every .42s, see the
  // "walk" keyframes in style.css), so they start when he starts, stop when he stops, and stay in step.
  const body = $('.gaju-body', gaju);
  const step = (e) => { if (e.target === body && e.animationName === 'walk' && gaju.classList.contains('walking')) sound.footstep(); };
  body.addEventListener('animationstart', step);
  body.addEventListener('animationiteration', step);
  const tell = () => {
    if (state.busy) return;
    if (openFadingRecall()) return;
    const all = Object.values(CITIES).flatMap((c) => c.sections.find((s) => s.id === 'facts')?.items.map((i) => i.title) || []);
    say(all.length ? `Fun fact: ${all[Math.floor(Math.random() * all.length)]}! Pick a city to learn more.` : 'Pick a city and I will walk you there!', 4200);
    gaju.classList.remove('cheer'); void gaju.offsetWidth; gaju.classList.add('cheer');
    sound.toot();
  };
  gaju.addEventListener('click', tell);
  gaju.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tell(); } });

  // tilt with the mouse or the phone
  const hint = $('#dragHint');
  let hinted = false;
  street.addEventListener('pointermove', (e) => {
    const r = street.getBoundingClientRect();
    const tx = ((e.clientX - r.left) / r.width) * 2 - 1, ty = ((e.clientY - r.top) / r.height) * 2 - 1;
    scene.ryT = tx * 7; scene.rxT = -ty * 3.5;
    if (!hinted) { hinted = true; setTimeout(() => hint.classList.add('gone'), 2500); }
  });
  street.addEventListener('pointerleave', () => { scene.ryT = 0; scene.rxT = 0; });
  window.addEventListener('deviceorientation', (e) => {
    if (e.gamma == null) return;
    scene.ryT = clamp(e.gamma / 4, -8, 8);
    scene.rxT = clamp((e.beta - 45) / -10, -4, 4);
  });
  // iOS asks permission for motion; ask on the first tap anywhere
  document.addEventListener('click', function askMotion() {
    document.removeEventListener('click', askMotion);
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      DeviceOrientationEvent.requestPermission().catch(() => {});
    }
  });

  // focusing a pin can make the browser scroll this clipped box sideways; keep it pinned
  street.addEventListener('scroll', () => { street.scrollLeft = 0; street.scrollTop = 0; });

  const layout = () => {
    const W = street.clientWidth, H = street.clientHeight;
    // On tall phone screens, show about two screen-widths of street and let the camera pan.
    let wh = W < H ? Math.min(H, (W * 2 * VB.h) / VB.w) : H;
    let ww = (wh * VB.w) / VB.h;
    if (ww < W) {
      // A screen wider than the 16:9 frame: filling the width would cut off the top of the scene (the kites
      // and the city stamps over the gates). Fit the height instead, keeping at most the top TOP_CUT of the
      // frame hidden, and let the ends of the street (EXT, drawn past both sides) fill the width. Only a
      // screen wider than even those ends goes back to cutting the top.
      const TOP_CUT = 24;
      wh = (H * VB.h) / (VB.h - TOP_CUT);
      ww = (wh * VB.w) / VB.h;
      const most = (VB.w + 2 * (EXT - 20)) / VB.w;
      if (ww * most < W) { ww = W / most; wh = (ww * VB.h) / VB.w; }
      if (ww > W) { ww = W; wh = (W * VB.h) / VB.w; }
    }
    const stage = $('#stage');
    stage.style.width = ww + 'px';
    stage.style.height = wh + 'px';
    scene.view = { W, H, ww, wh };
  };
  layout();
  window.addEventListener('resize', layout);
  startLoop();
}

// Pins and stamps need the cities from the database, so they arrive after the street is drawn.
// They sit in the road's layer, in front of the overhead wires, crows and bunting, so nothing on the
// street ever covers a city's stamp or name.
function addPins() {
  const pins = [['udaipur', 'u', GATES.udaipur, 168, 'Udaipur'], ['kolkata', 'k', GATES.kolkata + 100, 178, 'Kolkata']];
  scene.layers.road.insertAdjacentHTML('beforeend', pins.filter(([id]) => CITIES[id]).map(([id, cls, x, y, label]) => `
    <button class="pin ${cls}" data-go="${id}" style="left:${(x / VB.w) * 100}%;top:${(y / VB.h) * 100}%" aria-label="Walk to ${label}">
      <span class="pin-face">${stampHTML(CITIES[id])}</span><span class="pin-label">${label}</span>
    </button>`).join(''));
  $$('[data-stamp]').forEach((el) => { if (CITIES[el.dataset.stamp]) el.innerHTML = stampHTML(CITIES[el.dataset.stamp]); });
}

let lastT = 0;
function startLoop() {
  if (scene.running) return;
  scene.running = true;
  lastT = performance.now();
  requestAnimationFrame(frame);
}
function frame(t) {
  if (!scene.running) return;
  const dt = Math.min(0.25, (t - lastT) / 1000); // slow devices still finish the walk on time
  lastT = t;
  const gaju = $('#gaju');
  if (scene.walk) {
    const w = scene.walk, dir = Math.sign(w.to - scene.gx) || 1;
    scene.gx += dir * WALK * (state.fast ? 5 : 1) * dt;
    if ((dir > 0 && scene.gx >= w.to) || (dir < 0 && scene.gx <= w.to)) {
      scene.gx = w.to; scene.walk = null; gaju.classList.remove('walking'); w.done();
    } else if (t - scene.lastDust > 170) {
      scene.lastDust = t;
      const d = document.createElement('span');
      d.className = 'dust';
      d.style.left = `calc(${((scene.gx - dir * 60) / VB.w) * 100}% - 9px)`;
      d.style.bottom = `${((VB.h - 716) / VB.h) * 100}%`;
      gaju.parentElement.appendChild(d);
      setTimeout(() => d.remove(), 800);
    }
  }
  gaju.style.left = (scene.gx / VB.w) * 100 + '%';

  const { W, ww } = scene.view;
  const maxCam = Math.max(0, (ww - W) / 2);
  const camT = clamp(ww / 2 - (scene.gx / VB.w) * ww, -maxCam, maxCam);
  const k = (rate) => Math.min(1, dt * rate);
  scene.cam += (camT - scene.cam) * k(4);
  scene.rx += (scene.rxT - scene.rx) * k(3);
  scene.ry += (scene.ryT - scene.ry) * k(3);
  scene.zoom += (scene.zoomT - scene.zoom) * k(2.4);
  scene.pox += (scene.poxT - scene.pox) * k(2.4);
  scene.poy += (scene.poyT - scene.poy) * k(2.4);
  const stageX = (W - ww) / 2 + scene.cam;
  $('#stage').style.transform = `translateX(${stageX}px)`;
  // On narrow screens a gate can be off the edge; keep its pin on screen, pointing the way.
  for (const pin of $$('.pin')) {
    pin._half ||= pin.offsetWidth / 2 + 10;
    const x = stageX + (parseFloat(pin.style.left) / 100) * ww, half = pin._half;
    const shift = clamp(x, half, W - half) - x;
    pin.style.marginLeft = shift + 'px';
    pin.classList.toggle('edge-l', shift > 1);
    pin.classList.toggle('edge-r', shift < -1);
  }
  $('#world').style.transform = `translateZ(${scene.zoom}px) rotateX(${scene.rx}deg) rotateY(${scene.ry}deg)`;
  $('.rig').style.perspectiveOrigin = `${scene.pox}% ${scene.poy}%`;
  requestAnimationFrame(frame);
}

let bubbleTimer;
function say(text, ms = 0) {
  const b = $('#bubble');
  b.textContent = text;
  b.classList.remove('hide');
  clearTimeout(bubbleTimer);
  if (ms) bubbleTimer = setTimeout(() => b.classList.add('hide'), ms);
}

function walkTo(x) {
  const gaju = $('#gaju');
  if (Math.abs(x - scene.gx) < 4) return Promise.resolve();
  if (reduced()) { scene.gx = x; gaju.style.left = (x / VB.w) * 100 + '%'; return Promise.resolve(); }
  // the drawing faces left, so flip it when walking right
  gaju.style.setProperty('--face', x > scene.gx ? -1 : 1);
  gaju.classList.add('walking');
  return new Promise((resolve) => {
    // Frames pause in background tabs; a timer guarantees the walk still ends on schedule.
    let finished = false;
    const done = () => { if (finished) return; finished = true; clearTimeout(guard); resolve(); };
    const guard = setTimeout(() => {
      if (scene.walk?.done !== done) return;
      scene.gx = x; scene.walk = null; gaju.classList.remove('walking'); gaju.style.left = (x / VB.w) * 100 + '%'; done();
    }, (Math.abs(x - scene.gx) / (WALK * (state.fast ? 5 : 1))) * 1000 + 400);
    scene.walk = { to: x, done };
  });
}

// The arrival is one shot: Gaju walks to the gate, the camera pushes in, and the city opens inside the
// gate's arch. Skip runs the same shot at about five times the speed; every other visit plays at full speed.
const pace = (ms) => sleep(ms * (state.fast ? 0.18 : 1));
function speedUp() {
  state.fast = true;
  $('#skipBtn').hidden = true;
  document.getAnimations().forEach((a) => { if (a.playState === 'running') a.playbackRate = 5; });
}
function sequenceDone() { state.fast = false; $('#skipBtn').hidden = true; }

// Each city has its own address (/udaipur), so it can be shared, bookmarked and left with the back button.
// A city's Explore page has its own address too (/udaipur/explore).
const pathParts = () => location.pathname.replace(/^\/|\/$/g, '').split('/');
const cityInPath = () => { const id = pathParts()[0]; return CITIES[id] ? id : null; };
const exploreInPath = () => (pathParts()[1] === 'explore' ? cityInPath() : null);
const HOME_TITLE = document.title;
function setAddress(city, sub = '', extra = {}) {
  const path = (city ? `/${city}${sub ? `/${sub}` : ''}` : '/') + location.search;
  if (location.pathname + location.search !== path) history.pushState({ city, sub, ...extra }, '', path);
  document.title = city ? `${sub === 'explore' ? 'Explore ' : ''}${CITIES[city].name} · Virasat` : HOME_TITLE;
}

// A refresh (or the browser's Back/Forward into a page) goes straight back to that page: no walk, no dove.
const navType = performance.getEntriesByType?.('navigation')?.[0]?.type || 'navigate';
const returning = navType === 'reload' || navType === 'back_forward';

// The Explore page opens over the city (from the end of its timeline) or over the street (a shared link).
function goExplore(city) {
  if (!CITIES[city]) return;
  // fromCity marks that the page below this one in the browser's history is the city's letter
  setAddress(city, 'explore', { fromCity: !$('#city').hidden });
  openExplore(city, { fromCity: !$('#city').hidden });
}
// Explore's round Back on the map (Escape too) goes back one step: to the city's timeline, never the street.
function leaveExplore() {
  const city = exploreCity();
  // the city's letter is the page before this one: step back to it, so the browser's history stays a straight line
  if (history.state?.fromCity && cityInPath() === city) { history.back(); return; }
  closeExplore();
  if (!city) { setAddress(null); return; }
  history.replaceState({ city }, '', `/${city}${location.search}`);
  document.title = `${CITIES[city].name} · Virasat`;
  if ($('#city').hidden) showCityNow(city, 'end');
}

// Open a city's letter straight away, at the place the visitor left it (or at `fallback`).
function showCityNow(city, fallback = null) {
  if (!CITIES[city]) return;
  const my = ++state.seq;
  state.busy = false;
  scene.running = false; // the street is hidden behind the city; let it rest
  openCityNow(city, my, { at: savedCityY(city) ?? fallback });
}

async function goToCity(city, { quick = false } = {}) {
  if (!CITIES[city] || state.busy) return;
  state.busy = true;
  const my = ++state.seq;
  const c = CITIES[city];
  warmCity(city); // load the city's pictures and the dove while Gaju walks to the gate
  setAddress(city);
  // every visit plays at full, unhurried speed; only the Skip button hurries it
  state.fast = false;
  $('#skipBtn').hidden = state.fast || reduced();
  $('#dragHint')?.classList.add('gone'); // Skip takes that corner
  if (window.scrollY > 10) { window.scrollTo({ top: 0, behavior: 'smooth' }); await sleep(450); }
  startLoop();
  $('#callout').classList.add('away');
  say(`Chalo! To ${c.name}!`);
  sound.toot();
  await walkTo(GATES[city]);
  if (my !== state.seq) return;
  const gaju = $('#gaju');
  gaju.classList.remove('cheer'); void gaju.offsetWidth; gaju.classList.add('cheer');
  say(`${c.greeting} A letter is waiting for you…`);
  await pace(1500);
  if (my !== state.seq) return;
  // push the camera into the gate; the city opens in the arch while the push is still going
  $('#street').classList.add('zooming');
  scene.poxT = (GATES[city] / VB.w) * 100;
  scene.poyT = ((city === 'udaipur' ? 470 : 460) / VB.h) * 100;
  scene.zoomT = 1050;
  scene.rxT = scene.ryT = 0;
  await pace(reduced() ? 300 : 1100);
  if (my !== state.seq) return;
  const portal = $(`#gate-${city} .portal`)?.getBoundingClientRect();
  const from = portal && portal.width > 4 ? { x: portal.left, y: portal.top, w: portal.width, h: portal.height } : null;
  openCity(city, my, from);
  await pace(2000);
  if (my === state.seq) scene.running = false; // the street is hidden behind the city; let it rest
}

// Stop Gaju's walk to a gate (Back or Escape before the city has opened), so no city opens after the visitor left.
function cancelWalk() {
  state.seq++;
  stopFilm(); // it had started loading for the city that is no longer coming
  state.afterAuth = null;
  resetStreet();
}

function resetStreet() {
  startLoop();
  const street = $('#street');
  street.classList.remove('zooming');
  scene.zoomT = 0; scene.poxT = 50; scene.poyT = 50;
  $('#callout').classList.remove('away');
  document.body.classList.remove('locked');
  state.busy = false;
  sequenceDone();
  setAddress(null);
  setTimeout(() => say('Where to next?', 3500), 600);
}

// ---------------- auth ----------------
function openModal(m) {
  m.hidden = false;
  document.body.classList.add('locked');
  setTimeout(() => m.querySelector('input:not([type=hidden]), button')?.focus(), 60);
}
function closeModal(m) {
  m.hidden = true;
  if ($('#city').hidden) document.body.classList.remove('locked');
}

function setAuthTab(tab, signupTitle) {
  $$('#authModal .tab').forEach((t) => t.setAttribute('aria-selected', t.dataset.tab === tab));
  $$('#authModal .pane').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
  $('#authError').textContent = '';
  if (signupTitle !== undefined) $('#authTitle').textContent = signupTitle ? 'Sign your passport' : 'Welcome back';
}

// Google is the main way in; email (and phone, where it is switched on) are below it.
function openAuth(tab, reason) {
  // the live site has no real SMS yet, so phone login is switched off there (smsMode 'off')
  const phoneOn = state.config.smsMode !== 'off';
  // email sign-in mails a code; it stays off on the live site until a mailer is set up (emailMode 'off')
  const emailOn = state.config.emailMode !== 'off';
  $('#authModal .tab[data-tab="phone"]').hidden = !phoneOn;
  $('#authModal .tab[data-tab="login"]').hidden = !emailOn;
  $('#authModal .tabs').hidden = !phoneOn && !emailOn;
  const signupTitle = tab === 'signup';
  if (tab === 'signup') tab = 'login';
  if (!tab) tab = phoneOn && !state.config.googleClientId ? 'phone' : 'login';
  if (tab === 'phone' && !phoneOn) tab = 'login';
  if (tab === 'login' && !emailOn) tab = phoneOn ? 'phone' : 'none';
  setAuthTab(tab, signupTitle);
  $('#authSub').textContent = reason || 'Sign your passport and Virasat keeps your stamps, seals and points on any device.';
  openModal($('#authModal'));
  renderGoogle({ oneTap: true });
}

function onAuthed(user, isNew) {
  state.user = user;
  renderHeader();
  syncGuestPoints();
  window.google?.accounts?.id?.cancel();
  closeModal($('#authModal'));
  $('#checkpoint').hidden = true;
  checkFading();
  toast(isNew ? `Welcome to Virasat, ${firstName(user.name)}!` : `Welcome back, ${firstName(user.name)}!`);
  const next = state.afterAuth;
  state.afterAuth = null;
  next?.();
}

function busyBtn(form, on) {
  const b = form.querySelector('button[type=submit]:not([hidden])') || form.querySelector('button[type=submit]');
  $$('button[type=submit]', form).forEach((x) => { x.disabled = on; });
  return b;
}

function setupAuth() {
  $$('#authModal .tab').forEach((t) => t.addEventListener('click', () => setAuthTab(t.dataset.tab)));
  $$('[data-tab-go]').forEach((b) => b.addEventListener('click', () => setAuthTab(b.dataset.tabGo)));
  $$('[data-close-modal]').forEach((b) => b.addEventListener('click', () => closeModal(b.closest('.modal'))));
  $$('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) closeModal(m); }));
  $$('[data-auth]').forEach((b) => b.addEventListener('click', () => openAuth(b.dataset.auth)));
  const err = (m) => { $('#authError').textContent = m || ''; };

  // Phone and email both sign in with a 6-digit code: one flow drives both forms.
  const phoneFlow = codeFlow($('#phoneForm'), {
    request: (raw) => api('/api/auth/otp/request', { phone: raw }),
    verify: (to, code, name) => api('/api/auth/otp/verify', { phone: to, code, name }),
    sentTo: (d) => d.phone,
    onCode: (c) => showSms(c),
    done: () => hideSms(),
  });
  codeFlow($('#emailForm'), {
    request: (raw) => api('/api/auth/email/request', { email: raw }),
    verify: (to, code, name) => api('/api/auth/email/verify', { email: to, code, name }),
    sentTo: (d) => d.email,
    // only on your own computer (demo mailer): the code comes back so the form can be tried without email
    onCode: (c) => err(`Demo code (no email is sent on this computer): ${c}`),
  });

  function codeFlow(form, opts) {
    const boxes = $$('[data-boxes] input', form), nameIn = form.querySelector('[name=name]');
    let to = null, isNew = false, timer;
    const stepTo = (s) => $$('.step', form).forEach((x) => { x.hidden = x.dataset.step !== s; });
    const code = () => boxes.map((b) => b.value).join('');
    const fillCode = (c) => { boxes.forEach((b, k) => { b.value = c[k] || ''; }); boxes[Math.min(c.length, 5)].focus(); };
    const startTimer = (secs) => {
      const btn = form.querySelector('[data-resend]'), lab = form.querySelector('[data-timer]');
      btn.disabled = true;
      clearInterval(timer);
      let left = secs;
      const tick = () => {
        lab.textContent = left > 0 ? `in ${left}s` : '';
        if (left <= 0) { btn.disabled = false; clearInterval(timer); }
        left--;
      };
      tick();
      timer = setInterval(tick, 1000);
    };
    const ready = () => code().length === 6 && (!isNew || nameIn.value.trim());
    const request = async (raw) => {
      const r = await opts.request(raw);
      if (!r.ok) { err(r.data.error); return false; }
      to = opts.sentTo(r.data); isNew = r.data.isNew;
      form.querySelector('[data-sent-to]').textContent = to;
      form.querySelector('.new-name').hidden = !isNew;
      stepTo('code');
      fillCode('');
      startTimer(r.data.resendIn || 30);
      err('');
      if (r.data.demoCode) opts.onCode?.(r.data.demoCode);
      return true;
    };
    const verify = async () => {
      const c = code();
      if (c.length !== 6) return err('Enter all 6 digits.');
      const name = nameIn.value;
      if (isNew && !name.trim()) { nameIn.focus(); return err('Tell us your name so Gaju knows what to call you.'); }
      busyBtn(form, true);
      const r = await opts.verify(to, c, name);
      busyBtn(form, false);
      const bx = form.querySelector('[data-boxes]');
      if (!r.ok) {
        err(r.data.error);
        bx.classList.remove('shake'); void bx.offsetWidth; bx.classList.add('shake');
        return;
      }
      opts.done?.();
      stepTo('number');
      form.reset();
      onAuthed(r.data.user, r.status === 201);
    };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!form.querySelector('[data-step=number]').hidden) {
        busyBtn(form, true);
        await request(form.querySelector('[data-step=number] input').value);
        busyBtn(form, false);
      } else verify();
    });
    form.querySelector('[data-change]').onclick = () => { stepTo('number'); err(''); opts.done?.(); form.querySelector('[data-step=number] input').focus(); };
    form.querySelector('[data-resend]').onclick = () => request(to);
    boxes.forEach((b, k) => {
      b.addEventListener('input', () => {
        const d = b.value.replace(/\D/g, '');
        if (d.length > 1) { fillCode(d.slice(0, 6)); } else { b.value = d; if (d && k < 5) boxes[k + 1].focus(); }
        if (ready()) verify();
      });
      b.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !b.value && k > 0) boxes[k - 1].focus();
        if (e.key === 'ArrowLeft' && k > 0) boxes[k - 1].focus();
        if (e.key === 'ArrowRight' && k < 5) boxes[k + 1].focus();
      });
      b.addEventListener('paste', (e) => {
        const d = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6);
        if (d) { e.preventDefault(); fillCode(d); if (ready()) verify(); }
      });
    });
    return { fill: fillCode, ready, verify, nameIn };
  }

  let smsTimer;
  function showSms(c) {
    const s = $('#sms');
    $('#smsBody').innerHTML = `<b>${c}</b> is your Virasat login code. It expires in 5 minutes. <small>(Tap to fill)</small>`;
    s.hidden = false;
    s.onclick = () => {
      phoneFlow.fill(c); hideSms();
      if (phoneFlow.ready()) phoneFlow.verify(); else phoneFlow.nameIn.focus();
    };
    clearTimeout(smsTimer);
    smsTimer = setTimeout(hideSms, 15000);
  }
  function hideSms() { $('#sms').hidden = true; }

  // Google
  $('#googleFallback').onclick = () => {
    $('#authError').textContent = 'Google sign-in is not switched on for this site yet (the owner needs to add a Google Client ID). Use your email for now.';
  };
}

let gisLoaded = null;
function renderGoogle({ oneTap = false } = {}) {
  const id = state.config.googleClientId;
  // No Google client ID yet: hide the button rather than offer one that only shows an error.
  $('#authModal .or').hidden = !id || $('#authModal .tabs').hidden;
  if (!id) { $('#googleFallback').hidden = true; return; }
  gisLoaded ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true; s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  }).then(() => {
    google.accounts.id.initialize({
      client_id: id,
      auto_select: false,
      cancel_on_tap_outside: true,
      use_fedcm_for_prompt: true,
      context: 'signin',
      callback: async ({ credential }) => {
        const r = await api('/api/auth/google', { credential });
        if (!r.ok) { $('#authError').textContent = r.data.error; return; }
        onAuthed(r.data.user, r.status === 201);
      },
    });
  });
  gisLoaded.then(() => {
    const slot = $('#googleSlot');
    slot.innerHTML = '';
    google.accounts.id.renderButton(slot, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: Math.min(360, slot.clientWidth || 360) });
    $('#googleFallback').hidden = true;
    // One Tap: Google offers the account already signed in on this device, so it is a single tap
    if (oneTap && !state.user) google.accounts.id.prompt();
  }).catch(() => { $('#googleFallback').hidden = false; });
}

async function logout() {
  await api('/api/auth/logout', {});
  window.google?.accounts?.id?.disableAutoSelect();
  state.user = null;
  renderHeader();
  syncGuestPoints();
  closeModal($('#journeyModal'));
  toast('Logged out. See you soon!');
}

// ---------------- boot ----------------
async function boot() {
  // Draw the street at once: it needs no data. Everything from the server is asked for together.
  setupStreet();
  const [cities, cfg, me] = await Promise.all([api('/api/cities'), api('/api/config'), api('/api/me')]);
  if (!cities.ok) {
    document.body.insertAdjacentHTML('afterbegin', '<p class="load-error">Virasat could not load right now. Please refresh the page.</p>');
    return;
  }
  CITIES = Object.fromEntries(cities.data.cities.map((c) => [c.id, c]));
  // Demo mode (?demo in the address) also shows timeline events, greetings and places that are not checked yet.
  if (new URLSearchParams(location.search).has('demo')) {
    const d = await api('/api/demo');
    if (d.ok) {
      state.demo = d.data;
      for (const c of Object.values(CITIES)) {
        c.timeline = [...c.timeline, ...(d.data.timeline[c.id] || [])].sort((a, b) => (parseInt(a.year, 10) || 0) - (parseInt(b.year, 10) || 0));
        for (const s of c.sections) s.items.push(...(d.data.facts?.[c.id]?.[s.id] || []));
        c.quiz.push(...(d.data.quiz?.[c.id] || []));
      }
      document.body.insertAdjacentHTML('beforeend', '<div class="demo-badge" title="Shows content the team has not checked yet">Demo · includes drafts not yet checked</div>');
    }
  }
  addPins();
  setupChrome();
  setupAuth();
  initCity({ state, CITIES, api, sound, esc, firstName, openAuth, openModal, closeModal, showEarned, goToCity, goExplore, resetStreet, markSeen, sequenceDone });
  initPoints({ state, api, toast });
  initExplore({ state, CITIES, api, esc, sound, onClose: leaveExplore });
  $('#skipBtn').onclick = speedUp;
  initPassport({ state, CITIES, openModal, closeModal, openAuth, logout, sound, showEarned, say });
  initClasses({ state, CITIES, api, esc, toast, openModal, closeModal, openJourney,
    onJoined: (d) => {
      if (d.user && !state.user) { state.user = d.user; renderHeader(); }
      toast(`You joined ${d.class.name}. Your teacher can see your stamps and scores.`);
    } });
  if (cfg.ok) state.config = cfg.data;
  if (me.ok && me.data.user) state.user = me.data.user;
  // points earned on this device before signing in move into the account (each is checked and paid once)
  if (state.user) syncGuestPoints();
  renderHeader();
  setTimeout(() => say(state.user ? `Namaste, ${firstName(state.user.name)}! Where shall we go?` : "Namaste! I'm Gaju. Where shall we go?", 0), 400);
  setTimeout(checkFading, 2600);
  // arriving on /udaipur (a shared link) walks straight into the city, in the short version
  // A refresh (or Back/Forward) comes straight back to the page it was on: Explore with the same option open,
  // or the city's letter at the same place. A shared link to a city still walks there with Gaju.
  const start = cityInPath(), startExplore = exploreInPath();
  if (startExplore) openExplore(startExplore);
  else if (start && returning) showCityNow(start);
  else if (start) setTimeout(() => goToCity(start, { quick: true }), 500);
  document.documentElement.classList.remove('deep-open');
  addEventListener('popstate', () => {
    const id = cityInPath(), ex = exploreInPath();
    if (ex) {
      if (!exploreIsOpen()) openExplore(ex, { fromCity: !$('#city').hidden });
      else exploreShowTab(location.hash.slice(1) || 'map'); // Back from Games/Learn/Food lands on the map
      return;
    }
    if (exploreIsOpen()) closeExplore();
    if (!id && !$('#city').hidden) $('#cityBack').click();
    else if (!id && state.busy) cancelWalk(); // Back while Gaju is still walking to a gate
    else if (id && $('#city').hidden) showCityNow(id, 'end');
  });
}
boot();
