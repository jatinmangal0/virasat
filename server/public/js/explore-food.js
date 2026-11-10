// Food (9 Nov, Jatin): the fourth option on a city's Explore page (/kolkata/explore#food). A short walk in
// three scenes, all moving: the bazaar (Gaju walks in past the city's food shops), a home rasoi (the fire
// flickers, steam rises, the cook stirs), and a thali where the city's dishes land in their bowls. Tap a bowl
// for the dish: its photo, the checked text and source, and its traditional recipe once the team has added one.
//
// Everything shown comes from the database: the dishes are the city's Food facts, the shops are the team's
// heritage places in the "Culinary & Foodways" group, and recipes are the `recipes` table (each one checked by
// a second teammate before it shows). Nothing here is written into the code. The kitchen, the cook and the
// shops are drawn fresh in the site's paper-cut style.
import { $, $$, fit, smart, reduced } from './lib.js';
import { puppetHTML, GAJU } from './puppet.js';

let S;   // { ctx, run, panel, showTab, showPlaceOnMap } from explore.js

const SCENES = [['bazaar', 'Bazaar'], ['rasoi', 'Rasoi'], ['thali', 'Thali']];
const SHOP_COLOURS = ['#b5281c', '#2b45a6', '#3c8c5a', '#4b2f8f', '#b9503a', '#c8922f'];
// research notes in a place's description ("verify year") are never shown
const NOTE = /verif|requires|unknown|not yet|to research|tbd|\?/i;
const isFood = (p) => /culinary|foodways|food/i.test(`${p.category} ${p.subcategory}`);

export async function renderFood(shared) {
  S = shared;
  const { panel, run, ctx } = S, { esc } = ctx, c = run.c;
  const dishes = c.sections.filter((s) => s.id === 'food').flatMap((s) => s.items);
  if (!dishes.length) { panel.innerHTML = `<p class="ex-note">${esc(c.name)}'s dishes are still being checked.</p>`; return; }
  panel.innerHTML = '<p class="ex-note">Gaju is on his way to the bazaar…</p>';
  // all the city's checked places, also those without a map position (several old sweet shops have none yet)
  const r = await ctx.api(`/api/cities/${run.id}/places`);
  if (S.run.tab !== 'food' || S.panel !== panel) return;
  const shops = (r.ok ? r.data.places : []).filter(isFood);
  run.food = { dishes, shops, scene: 0, timers: [] };

  panel.innerHTML = `
    <div class="fd" id="fd" data-scene="bazaar">
      <div class="fd-world" id="fdWorld">
        ${bazaarHTML(c, shops, dishes)}
        ${rasoiHTML(c)}
        ${thaliHTML(c, dishes)}
      </div>
      <nav class="fd-steps" aria-label="Walk through ${esc(c.name)}'s food">
        ${SCENES.map(([id, label], i) => `<button type="button" class="fd-step" data-go="${i}"><span aria-hidden="true">${i + 1}</span>${label}</button>`).join('')}
      </nav>
      <div class="fd-pop" id="fdPop" role="dialog" aria-live="polite" hidden></div>
      <div class="fd-dish" id="fdDish" hidden></div>
    </div>`;

  $$('.fd-step', panel).forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.go))));
  $$('.fd-shop', panel).forEach((b) => b.addEventListener('click', () => (b.dataset.dish ? openDish(Number(b.dataset.dish)) : openShop(Number(b.dataset.shop), b))));
  $$('[data-go-thali]', panel).forEach((b) => {
    b.addEventListener('click', () => go(2));
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(2); } });
  });
  $$('.fd-katori', panel).forEach((b) => b.addEventListener('click', () => openDish(Number(b.dataset.dish))));
  $('#fdToRasoi').addEventListener('click', () => go(1));
  $('#fdToThali').addEventListener('click', () => go(2));

  const key = (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#fdDish').hidden) { e.stopImmediatePropagation(); closeDish(); }
    else if (!$('#fdPop').hidden) { e.stopImmediatePropagation(); closePop(); }
  };
  document.addEventListener('keydown', key, true);
  // a tap outside the shop's note closes it
  const away = (e) => { if (!e.target.closest('.fd-pop, .fd-shop')) closePop(); };
  panel.addEventListener('pointerdown', away);
  run.onLeave = () => { document.removeEventListener('keydown', key, true); clearTimers(); };
  // on a tall, narrow screen the kitchen is framed on the stove and the cook, not the whole room
  const frame = () => $('.fd-kitchen', panel)?.setAttribute('viewBox', panel.clientWidth / Math.max(1, panel.clientHeight) < 0.9 ? '420 0 560 700' : '0 0 1200 700');
  frame();
  run.onResize = frame;
  go(0, true);
}

// ---------- the three scenes ----------
function bazaarHTML(c, shops, dishes) {
  const { esc } = S.ctx;
  // with no food shops in the team's list yet (Udaipur), the street has a stall for each dish instead
  const stalls = shops.length
    ? shops.map((p, i) => ({ label: p.name, attr: `data-shop="${i}"`, i }))
    : dishes.map((d, i) => ({ label: d.title, attr: `data-dish="${i}"`, i }));
  const say = shops.length
    ? `Welcome to ${c.name}'s bazaar! Tap a shop, or follow me into a home kitchen.`
    : `Welcome to ${c.name}'s bazaar! Each stall here sells one of the city's dishes. Tap one, or follow me inside.`;
  return `
    <section class="fd-scene fd-bazaar" aria-label="${esc(c.name)}'s bazaar">
      <svg class="fd-sky" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path class="fd-far" d="M0 360h80v-60h40v-30h30v30h50v60h90v-90l40-40 40 40v90h120v-50h60v50h100v-80h70l20-30 20 30v80h120v-40h80v40h150v240H0z"/>
        <g class="fd-sway">
          <path d="M-20 70 Q300 150 600 90 T1220 90" fill="none" stroke="#5a4a42" stroke-width="2"/>
          ${Array.from({ length: 24 }, (_, i) => { const x = i * 52 + 6, y = 74 + 46 * Math.sin((i / 23) * Math.PI) * (i < 12 ? 1 : 0.6) - 14 * Math.sin(i / 3.5);
            return `<path d="M${x} ${y}l16 0l-8 24z" fill="${SHOP_COLOURS[i % SHOP_COLOURS.length]}"/>`; }).join('')}
          ${[180, 520, 880].map((x) => `<g class="fd-lamp" transform="translate(${x} 104)"><path d="M0 0v14" stroke="#5a4a42" stroke-width="2"/><ellipse cx="0" cy="30" rx="13" ry="17" fill="#e9ad1c"/><path d="M-13 30h26" stroke="#b5281c" stroke-width="3"/></g>`).join('')}
        </g>
        <g class="fd-walkers" aria-hidden="true">
          <g transform="translate(0 300)"><circle cx="10" cy="0" r="9"/><path d="M0 12h20l4 50H-4z"/></g>
          <g transform="translate(-140 308)"><circle cx="10" cy="0" r="8"/><path d="M2 11h16l3 44H-1z"/></g>
          <g transform="translate(-320 302)"><circle cx="10" cy="0" r="9"/><path d="M0 12h20l6 48H-6z"/></g>
        </g>
      </svg>
      <div class="fd-ground" aria-hidden="true"></div>
      <div class="fd-shops" id="fdShops" role="list">
        ${stalls.map((s) => `
          <div role="listitem" class="fd-shop-slot"><button type="button" class="fd-shop" ${s.attr} style="--c:${SHOP_COLOURS[s.i % SHOP_COLOURS.length]}; --i:${s.i}">
            <span class="fd-roof" aria-hidden="true"></span>
            <span class="fd-sign">${esc(s.label)}</span>
            <span class="fd-awning" aria-hidden="true"></span>
            <span class="fd-counter" aria-hidden="true"><i></i><i></i><i></i></span>
          </button></div>`).join('')}
      </div>
      <div class="fd-gaju" id="fdGaju" aria-hidden="true">${puppetHTML(GAJU)}</div>
      <div class="fd-bubble" id="fdSay1"><p>${esc(say)}</p><button type="button" class="fd-next" id="fdToRasoi">Into the rasoi →</button></div>
    </section>`;
}

function rasoiHTML(c) {
  const { esc } = S.ctx;
  return `
    <section class="fd-scene fd-rasoi" aria-label="A home kitchen in ${esc(c.name)}">
      <svg class="fd-kitchen" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <rect class="fd-wall" width="1200" height="700"/>
        <g class="fd-band">${Array.from({ length: 40 }, (_, i) => `<circle cx="${i * 30 + 15}" cy="330" r="5"/><path d="M${i * 30} 350q15 -14 30 0q-15 14 -30 0z"/>`).join('')}</g>
        <g class="fd-cut">
          <rect class="fd-window" x="470" y="90" width="300" height="190" stroke="#5a3a20" stroke-width="10"/>
          <g class="fd-sway"><path d="M500 110 q60 40 110 10 q-40 60 -110 -10z" fill="#4f8d4a"/><path d="M650 140 q60 30 100 0 q-40 55 -100 0z" fill="#3c7a3e"/></g>
          <path d="M530 90v190M590 90v190M650 90v190M710 90v190" stroke="#5a3a20" stroke-width="5"/>
        </g>
        <g class="fd-cut">
          <rect x="70" y="200" width="300" height="14" fill="#7a4a2a"/>
          <g class="fd-bob"><ellipse cx="120" cy="180" rx="34" ry="22" fill="#d9a640"/><rect x="104" y="150" width="32" height="12" rx="4" fill="#c8922f"/></g>
          <ellipse cx="200" cy="184" rx="26" ry="18" fill="#b9503a"/><ellipse cx="270" cy="178" rx="30" ry="24" fill="#d9a640"/><rect x="320" y="160" width="30" height="40" rx="6" fill="#e8dcc0"/>
        </g>
        <rect x="0" y="420" width="1200" height="40" fill="#8a5a33"/>
        <rect class="fd-floor" x="0" y="460" width="1200" height="240"/>
        <g class="fd-tiles">${Array.from({ length: 14 }, (_, i) => `<path d="M${i * 100 - 100} 700L${i * 90} 460"/>`).join('')}<path d="M0 540H1200M0 620H1200"/></g>
        <g class="fd-cut"><ellipse cx="280" cy="420" rx="90" ry="26" fill="#c9c9c9"/><ellipse cx="280" cy="412" rx="84" ry="22" fill="#dcdcdc"/>
          <circle cx="240" cy="410" r="11" fill="#e2b43a"/><circle cx="270" cy="404" r="11" fill="#b5281c"/><circle cx="300" cy="404" r="11" fill="#6b3a1f"/><circle cx="325" cy="412" r="11" fill="#3c8c5a"/><circle cx="282" cy="418" r="11" fill="#f2e3c0"/></g>
        <g class="fd-pot" data-go-thali tabindex="0" role="button" aria-label="See what is cooking: serve the thali">
        <g class="fd-cut"><path d="M480 430 q120 -40 240 0 v80 q-120 30 -240 0z" fill="#a65a32"/><path d="M560 500 q40 -40 80 0z" fill="#3a1c10"/></g>
        <path class="fd-flame" d="M575 498 q10 -40 25 -50 q15 10 25 50z" fill="#f7a531"/><path class="fd-flame b" d="M588 498 q8 -26 12 -32 q8 8 12 32z" fill="#ffd25a"/>
        <g class="fd-cut"><path d="M520 400 q80 -20 160 0 q10 40 -10 50 h-140 q-20 -10 -10 -50z" fill="#3a3a3a"/><ellipse cx="600" cy="400" rx="80" ry="12" fill="#555"/></g>
        <g class="fd-steam" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"><path d="M570 380 q-15 -20 0 -40 q15 -20 0 -40"/><path d="M600 380 q-15 -20 0 -40 q15 -20 0 -40"/><path d="M630 380 q-15 -20 0 -40 q15 -20 0 -40"/></g>
        </g>
        <g class="fd-cut">
          <path d="M760 690 q-10 -150 20 -250 q40 -30 80 0 q40 100 30 250z" fill="#e8f0d0"/>
          <path d="M770 690 q-6 -120 14 -230 l20 0 q-30 120 -16 230z" fill="#b5281c"/>
          <path d="M780 470 q40 -25 76 0 v30 h-76z" fill="#4b2f8f"/>
          <circle cx="818" cy="420" r="34" fill="#a8683f"/>
          <path d="M786 412 q30 -40 66 -2 q-4 -24 -30 -30 q-30 -2 -36 32z" fill="#2a1c18"/><circle cx="846" cy="398" r="14" fill="#2a1c18"/>
          <circle cx="808" cy="424" r="3" fill="#2a1c18"/><circle cx="804" cy="413" r="3" fill="#b5281c"/>
          <g class="fd-stir"><path d="M790 480 l-80 -40" stroke="#a8683f" stroke-width="14" stroke-linecap="round"/><path d="M712 440 l-60 -60" stroke="#7a4a2a" stroke-width="6" stroke-linecap="round"/></g>
        </g>
        <g class="fd-cut"><path d="M960 690 q-50 -60 0 -110 h50 q50 50 0 110z" fill="#a65a32"/><rect x="958" y="568" width="54" height="14" rx="4" fill="#8a4524"/>
          <path d="M1060 690 q-35 -45 0 -80 h36 q35 35 0 80z" fill="#c06a3a"/></g>
      </svg>
      <div class="fd-bubble fd-cook-says" id="fdSay2"><p>Come in! Let's fill a thali with ${esc(c.name)}'s dishes.</p><button type="button" class="fd-next" id="fdToThali">Serve the thali →</button></div>
    </section>`;
}

function thaliHTML(c, dishes) {
  const { esc } = S.ctx, n = dishes.length;
  return `
    <section class="fd-scene fd-thali" aria-label="A thali of ${esc(c.name)}'s dishes">
      <div class="fd-plate">
        <p class="fd-plate-mid">Tap a bowl</p>
        ${dishes.map((d, i) => {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2, R = n > 6 ? 33 : 30;
          const img = d.image?.src;
          return `<button type="button" class="fd-katori${img ? '' : ' no-photo'}" data-dish="${i}" style="left:${(50 + R * Math.cos(a)).toFixed(2)}%; top:${(50 + R * Math.sin(a)).toFixed(2)}%; --i:${i}">
            <span class="fd-bowl">${img ? `<img src="${esc(smart(img, 200))}" alt="" loading="lazy">` : ''}</span>
            <b>${esc(d.title)}</b></button>`;
        }).join('')}
      </div>
    </section>`;
}

// ---------- moving between scenes ----------
function clearTimers() { (S.run.food?.timers || []).forEach(clearTimeout); if (S.run.food) S.run.food.timers = []; }
const later = (fn, ms) => S.run.food.timers.push(setTimeout(fn, reduced() ? 0 : ms));

function go(n, first = false) {
  const f = S.run.food, fd = $('#fd');
  if (!fd || (!first && f.scene === n)) return;
  clearTimers();
  closePop(); closeDish();
  const from = f.scene;
  f.scene = n;
  fd.dataset.scene = SCENES[n][0];
  $$('.fd-step', fd).forEach((b, i) => { b.classList.toggle('on', i === n); b.setAttribute('aria-current', i === n ? 'step' : 'false'); });
  $$('.fd-scene', fd).forEach((s, i) => { s.classList.toggle('on', i === n); s.inert = i !== n; });
  $$('.fd-bubble', fd).forEach((b) => b.classList.remove('show'));
  if (!first) S.ctx.sound?.whoosh();
  // leaving the bazaar, Gaju walks off to the right first
  const gaju = $('#fdGaju');
  if (from === 0 && n !== 0 && !first && !reduced()) {
    gaju.classList.add('walk', 'off');
    later(() => slide(n), 650);
  } else slide(n);
  if (n === 0) {
    gaju.classList.remove('off', 'here');
    gaju.classList.add('walk');
    void gaju.offsetWidth;
    later(() => gaju.classList.add('here'), 60);
    later(() => { gaju.classList.remove('walk'); $('#fdSay1').classList.add('show'); }, 1900);
  }
  if (n === 1) later(() => $('#fdSay2').classList.add('show'), 1300);
}
function slide(n) { $('#fdWorld').style.setProperty('--at', n); }

// ---------- a shop's note ----------
function openShop(i, btn) {
  const { esc } = S.ctx, p = S.run.food.shops[i], pop = $('#fdPop');
  if (!p) return;
  S.ctx.sound?.tap();
  const text = p.description && !NOTE.test(p.description) ? p.description : '';
  const onMap = Number.isFinite(p.latitude) && Number.isFinite(p.longitude);
  pop.innerHTML = `<button type="button" class="fd-x" aria-label="Close">×</button>
    <p class="fd-kind">${esc(p.subcategory || 'Food')}</p>
    <h3>${esc(p.name)}</h3>
    ${text ? `<p>${esc(text)}</p>` : ''}
    ${onMap ? '<button type="button" class="fd-map-btn">See it on the map</button>' : ''}`;
  const box = $('#fd').getBoundingClientRect(), r = btn.getBoundingClientRect();
  pop.style.left = `${Math.max(8, Math.min(r.left - box.left, box.width - 300))}px`;
  pop.style.top = `${Math.max(8, r.top - box.top + 40)}px`;
  pop.hidden = false;
  $('.fd-x', pop).addEventListener('click', closePop);
  $('.fd-map-btn', pop)?.addEventListener('click', () => S.showPlaceOnMap(p.id));
}
function closePop() { const pop = $('#fdPop'); if (pop) pop.hidden = true; }

// ---------- one dish ----------
function openDish(i) {
  const { esc } = S.ctx, list = S.run.food.dishes, d = list[i], box = $('#fdDish');
  if (!d) return;
  closePop();
  S.ctx.sound?.tap();
  const img = d.image?.src, host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'source'; } };
  const rec = d.recipe;
  box.innerHTML = `
    <div class="fd-dish-back"></div>
    <article class="fd-card${img ? '' : ' no-photo'}" role="dialog" aria-modal="true" aria-labelledby="fdDishName" tabindex="-1">
      <button type="button" class="fd-x" aria-label="Close">×</button>
      ${img ? `<figure class="fd-photo"><img src="${esc(fit(img, 900))}" alt="${esc(d.image.caption || d.title)}">
        ${d.image.credit ? `<figcaption>${d.image.page ? `<a href="${esc(d.image.page)}" target="_blank" rel="noopener">Photo: ${esc(d.image.credit)}</a>` : `Photo: ${esc(d.image.credit)}`}</figcaption>` : ''}</figure>` : ''}
      <div class="fd-info">
        <p class="fd-kind">${esc(S.run.c.name)} · Food</p>
        <h2 id="fdDishName">${esc(d.title)}</h2>
        <p class="fd-text">${esc(d.text)}</p>
        ${d.src ? `<p class="fd-src">Source: <a href="${esc(d.src)}" target="_blank" rel="noopener">${esc(host(d.src))}</a></p>` : ''}
        <section class="fd-recipe" aria-labelledby="fdRecipeHead">
          <h3 id="fdRecipeHead">Traditional recipe</h3>
          ${rec ? `
            <div class="fd-rec-cols">
              <div><h4>You need</h4><ul>${rec.ingredients.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
              <div><h4>Method</h4><ol>${rec.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div>
            </div>
            <p class="fd-src">${rec.from ? `Recipe from ${esc(rec.from)}` : ''}${rec.from && rec.src ? ' · ' : ''}${rec.src ? `<a href="${esc(rec.src)}" target="_blank" rel="noopener">${esc(host(rec.src))}</a>` : ''}</p>`
          : `<p class="fd-soon">Our team is still collecting this recipe. Each one comes from a family or a cookbook, and a second teammate checks it before it shows here.</p>`}
        </section>
        <div class="fd-more">
          <button type="button" class="fd-prev" aria-label="Previous dish">← ${esc(list[(i - 1 + list.length) % list.length].title)}</button>
          <button type="button" class="fd-nextdish" aria-label="Next dish">${esc(list[(i + 1) % list.length].title)} →</button>
        </div>
      </div>
    </article>`;
  box.hidden = false;
  const card = $('.fd-card', box);
  $('.fd-x', box).addEventListener('click', closeDish);
  $('.fd-dish-back', box).addEventListener('click', closeDish);
  $('.fd-prev', box).addEventListener('click', () => openDish((i - 1 + list.length) % list.length));
  $('.fd-nextdish', box).addEventListener('click', () => openDish((i + 1) % list.length));
  card.focus({ preventScroll: true });
  S.run.food.open = i;
}
function closeDish() {
  const box = $('#fdDish');
  if (!box || box.hidden) return;
  box.hidden = true;
  box.innerHTML = '';
  const i = S.run.food.open;
  S.run.food.open = null;
  $(`.fd-katori[data-dish="${i}"], .fd-shop[data-dish="${i}"]`, $('#fd'))?.focus({ preventScroll: true });
}
