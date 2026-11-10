// Food (9 Nov, Jatin): the fourth option on a city's Explore page (/kolkata/explore#food). A short walk in
// three scenes: the bazaar, a home rasoi and a thali. The bazaar and the rasoi are the team's own paintings,
// cut at their joints (puppet.js, 10 Nov): the elephant's trunk, ear and tail, the lantern, aunty ji's head and
// hand, the cook's head and arm move, and steam rises. Then a thali where the city's dishes land in their bowls. Tap a bowl
// for the dish: its photo, the checked text and source, and its traditional recipe once the team has added one.
//
// Everything shown comes from the database: the dishes are the city's Food facts, the shops are the team's
// heritage places in the "Culinary & Foodways" group, and recipes are the `recipes` table (each one checked by
// a second teammate before it shows). Nothing here is written into the code.
import { $, $$, fit, smart, reduced } from './lib.js';
import { puppetHTML, STREET, KITCHEN, AUNTY } from './puppet.js';
import { googleLinkHTML } from './google-card.js';
import { photoOf } from './places.js';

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
  panel.innerHTML = '<p class="ex-note">Opening the bazaar…</p>';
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
  $$('[data-go-thali]', panel).forEach((b) => b.addEventListener('click', () => go(2)));
  $$('.fd-katori', panel).forEach((b) => b.addEventListener('click', () => openDish(Number(b.dataset.dish))));
  // a shop photo that won't load shows the shop's initials instead, like the shops with no photo
  $$('.fd-ph img', panel).forEach((img) => img.addEventListener('error', () => {
    const ph = img.parentElement;
    ph.classList.add('none');
    ph.innerHTML = `<b aria-hidden="true">${esc(ph.dataset.ini)}</b>`;
  }));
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
  go(0, true);
  if (shops.length) loadRatings(panel);
}

// Google's rating and number of ratings on each shop's board, small, once they arrive (only when the site has
// a Google Places key). They come live from Google each visit; Google's name and a link go with them.
async function loadRatings(panel) {
  const r = await S.ctx.api(`/api/cities/${S.run.id}/ratings`);
  if (!r.ok || !r.data.on || S.panel !== panel || !S.run.food) return;
  const f = S.run.food, n = new Intl.NumberFormat('en-IN');
  f.ratings = r.data.ratings;
  let any = false;
  $$('.fd-shop[data-shop]', panel).forEach((b) => {
    const g = f.ratings[f.shops[Number(b.dataset.shop)]?.id];
    if (!g) return;
    any = true;
    $('.fd-sh-meta', b).insertAdjacentHTML('beforeend', ` <span class="fd-stars" aria-label="Rated ${g.rating} out of 5 on Google by ${n.format(g.count)} people">★ ${g.rating.toFixed(1)} <small>(${n.format(g.count)})</small></span>`);
  });
  if (any) $('.fd-board', panel)?.insertAdjacentHTML('beforeend', '<p class="fd-gnote">★ Ratings from Google Maps</p>');
}

// ---------- the three scenes ----------
function bazaarHTML(c, shops, dishes) {
  const { esc } = S.ctx;
  // with no food shops in the team's list yet (Udaipur), the signboards are the city's dishes instead
  const area = (p) => (p.more || []).find(([k]) => k === 'Neighbourhood')?.[1] || '';
  const stalls = shops.length
    ? shops.map((p, i) => ({ label: p.name, attr: `data-shop="${i}"`, i, photo: photoOf(p.image_url, p.image_original)?.src,
      line: p.description && !NOTE.test(p.description) ? p.description : '', area: area(p) }))
    : dishes.map((d, i) => ({ label: d.title, attr: `data-dish="${i}"`, i, photo: d.image?.src ? smart(d.image.src, 320) : '', line: '', area: '' }));
  const initials = (t) => t.replace(/[^A-Za-z ]/g, '').split(/\s+/).filter((w) => w.length > 1 && !/^(and|the|of)$/i.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const say = shops.length
    ? `Aao beta! Welcome to ${c.name}'s bazaar. Tap a shop's board, or come with me into a home kitchen.`
    : `Aao beta! Welcome to ${c.name}'s bazaar. Each board is one of the city's dishes. Tap one, or come into the kitchen.`;
  return `
    <section class="fd-scene fd-bazaar" aria-label="${esc(c.name)}'s bazaar">
      <div class="fd-blur" style="background-image:url(${STREET.src})" aria-hidden="true"></div>
      <div class="fd-street">
        ${puppetHTML(STREET, { alt: 'A painted bazaar street: food stalls, a decorated elephant carrying snacks, a lantern overhead' })}
        <span class="fd-glow" aria-hidden="true"></span>
        <span class="fd-puff" style="--x:19%; --y:42%" aria-hidden="true"></span><span class="fd-puff" style="--x:19%; --y:42%; --d:1.3s" aria-hidden="true"></span>
        <span class="fd-puff" style="--x:73%; --y:57%; --d:.6s" aria-hidden="true"></span>
      </div>
      <div class="fd-board">
        <h3>${shops.length ? `Food shops in ${esc(c.name)}` : `${esc(c.name)}'s dishes`}</h3>
        <div class="fd-shops" role="list">
          ${stalls.map((s) => `<div role="listitem" class="fd-shop-card" style="--c:${SHOP_COLOURS[s.i % SHOP_COLOURS.length]}">
            <button type="button" class="fd-shop" ${s.attr} aria-label="${esc(s.label)}${s.area ? `, ${esc(s.area)}` : ''}">
              <span class="fd-ph${s.photo ? '' : ' none'}" data-ini="${esc(initials(s.label) || s.label[0])}"${s.photo ? ` style="--bg:url('${esc(s.photo)}')"` : ''}>${s.photo
                ? `<img src="${esc(s.photo)}" alt="" loading="lazy">` : `<b aria-hidden="true">${esc(initials(s.label) || s.label[0])}</b>`}</span>
              <span class="fd-sh-name">${esc(s.label)}</span>
              ${s.line ? `<span class="fd-sh-line">${esc(s.line)}</span>` : ''}
              <span class="fd-sh-meta">${s.area ? `<span class="fd-sh-area">${esc(s.area)}</span>` : ''}</span>
            </button>
            ${shops.length ? googleLinkHTML({ name: s.label, city: c.name }, esc, 'Google reviews') : ''}
          </div>`).join('')}
        </div>
      </div>
      <div class="fd-aunty" id="fdAunty">${puppetHTML(AUNTY, { alt: 'Aunty ji, holding out a sweet' })}</div>
      <div class="fd-bubble" id="fdSay1"><p>${esc(say)}</p><button type="button" class="fd-next" id="fdToRasoi">Into the rasoi →</button></div>
    </section>`;
}

function rasoiHTML(c) {
  const { esc } = S.ctx;
  return `
    <section class="fd-scene fd-rasoi" aria-label="A home kitchen in ${esc(c.name)}">
      <div class="fd-blur" style="background-image:url(${KITCHEN.src})" aria-hidden="true"></div>
      <div class="fd-kit">
        ${puppetHTML(KITCHEN, { alt: 'A painted home kitchen: a woman in a white saree cooks at the stove while someone sits by the counter' })}
        <span class="fd-puff" style="--x:35%; --y:35%" aria-hidden="true"></span><span class="fd-puff" style="--x:37%; --y:35%; --d:1.1s" aria-hidden="true"></span>
        <span class="fd-puff small" style="--x:58.6%; --y:32%; --d:.5s" aria-hidden="true"></span>
        <button type="button" class="fd-pot" data-go-thali aria-label="See what is cooking: serve the thali"></button>
      </div>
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
  f.scene = n;
  fd.dataset.scene = SCENES[n][0];
  $$('.fd-step', fd).forEach((b, i) => { b.classList.toggle('on', i === n); b.setAttribute('aria-current', i === n ? 'step' : 'false'); });
  $$('.fd-scene', fd).forEach((s, i) => { s.classList.toggle('on', i === n); s.inert = i !== n; });
  $$('.fd-bubble', fd).forEach((b) => b.classList.remove('show'));
  if (!first) S.ctx.sound?.whoosh();
  slide(n);
  if (n === 0) later(() => $('#fdSay1').classList.add('show'), first ? 500 : 1300);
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
  const g = S.run.food.ratings?.[p.id];
  const ph = photoOf(p.image_url, p.image_original);
  pop.innerHTML = `<button type="button" class="fd-x" aria-label="Close">×</button>
    ${ph ? `<figure class="fd-pop-ph" style="--bg:url('${esc(ph.src)}')"><img src="${esc(ph.src)}" alt="${esc(p.name)}">
      <figcaption><a href="${esc(ph.page)}" target="_blank" rel="noopener">Photo: ${esc(p.image_license && !/^See /.test(p.image_license) ? p.image_license : 'Wikimedia Commons')}</a></figcaption></figure>` : ''}
    <p class="fd-kind">${esc(p.subcategory || 'Food')}</p>
    <h3>${esc(p.name)}</h3>
    ${text ? `<p>${esc(text)}</p>` : ''}
    ${g ? `<p class="fd-gline">★ ${g.rating.toFixed(1)} on Google from ${new Intl.NumberFormat('en-IN').format(g.count)} ratings${g.url ? ` · <a href="${esc(g.url)}" target="_blank" rel="noopener">Open in Google Maps</a>` : ''}</p>` : ''}
    <p class="fd-glink">${googleLinkHTML({ name: p.name, city: S.run.c.name }, esc)}</p>
    ${onMap ? '<button type="button" class="fd-map-btn">See it on the map</button>' : ''}`;
  const box = $('#fd').getBoundingClientRect(), r = btn.getBoundingClientRect();
  pop.style.left = `${Math.max(8, Math.min(r.left - box.left, box.width - 300))}px`;
  pop.style.top = `${Math.max(8, r.top - box.top + 40)}px`;
  pop.hidden = false;
  // with a photo inside, a note opened low on the screen moves up so all of it shows
  pop.style.top = `${Math.max(8, Math.min(parseFloat(pop.style.top), box.height - pop.offsetHeight - 8))}px`;
  $('.fd-pop-ph img', pop)?.addEventListener('error', (e) => e.target.closest('figure').remove());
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
