// Food (9 Nov, Jatin): the fourth option on a city's Explore page (/kolkata/explore#food). Three scenes from the
// team's own paintings (11 Nov, Jatin), one pair for each city:
//   1. the street outside the grandma's house. She comes out of her door and welcomes Gaju, and "Go inside"
//      walks the two of them to the door while the view moves in through it;
//   2. her kitchen, where the cook stirs and Gaju watches. "Explore the food" leads on to
//   3. a thali where the city's dishes land in their bowls. Tap a bowl for the dish: its photo, the checked
//      text and source, and its traditional recipe once the team has added one.
// The figures are cut at their joints (puppet.js): trunks, ears, tails, legs, arms and heads turn about their
// own joints, so the paintings themselves move.
//
// The dishes are the city's Food facts and the recipes are the `recipes` table (each checked by a second
// teammate before it shows). Nothing about the food is written into the code.
import { $, $$, fit, smart, reduced } from './lib.js';
import { sceneHTML, puppetHTML, FOOD } from './puppet.js';

let S;   // { ctx, run, panel, showTab, showPlaceOnMap } from explore.js

const SCENES = [['home', 'Ghar'], ['rasoi', 'Rasoi'], ['thali', 'Thali']];
// How each painting sits on the screen: `fx`/`fy` is the point kept in view when the screen is narrower than the
// painting, `span` how much of the painting's width always shows (so both figures stay on a phone), `door` the
// point the view moves into, `walk` how far Gaju walks, `step` the grandma's feet (she turns about them).
const FRAME = {
  kolkata: { street: { fx: 0.55, fy: 0.55, span: 0.7, phone: 0.6, door: [74.7, 50.4], walk: 1.5, step: [77, 85], hello: 'Esho, Gaju!' },
    kitchen: { fx: 0.42, fy: 0.55, span: 0.62, phone: 0.5, steam: [[46.8, 38], [68.8, 34]] } },
  udaipur: { street: { fx: 0.58, fy: 0.6, span: 0.72, phone: 0.62, door: [80, 58.6], walk: 1.5, step: [87, 86], hello: 'Padharo, Gaju!' },
    kitchen: { fx: 0.55, fy: 0.55, span: 0.62, phone: 0.5, steam: [[64.6, 43]] } },
};

export async function renderFood(shared) {
  S = shared;
  const { panel, run, ctx } = S, { esc } = ctx, c = run.c;
  const dishes = c.sections.filter((s) => s.id === 'food').flatMap((s) => s.items);
  const art = FOOD[run.id], frame = FRAME[run.id];
  if (!dishes.length || !art) { panel.innerHTML = `<p class="ex-note">${esc(c.name)}'s food is still being checked.</p>`; return; }
  run.food = { dishes, scene: 0, timers: [] };

  panel.innerHTML = `
    <div class="fd" id="fd" data-scene="home">
      <div class="fd-world" id="fdWorld">
        ${homeHTML(c, art.street, frame.street)}
        ${rasoiHTML(c, art.kitchen, frame.kitchen)}
        ${thaliHTML(c, dishes)}
      </div>
      <nav class="fd-steps" aria-label="Walk through ${esc(c.name)}'s food">
        ${SCENES.map(([id, label], i) => `<button type="button" class="fd-step" data-go="${i}"><span aria-hidden="true">${i + 1}</span>${label}</button>`).join('')}
      </nav>
      <div class="fd-dish" id="fdDish" hidden></div>
    </div>`;

  $$('.fd-step', panel).forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.go))));
  $$('.fd-katori', panel).forEach((b) => b.addEventListener('click', () => openDish(Number(b.dataset.dish))));
  $('#fdInside').addEventListener('click', goInside);
  $('#fdToThali').addEventListener('click', () => go(2));

  const key = (e) => {
    if (e.key === 'Escape' && !$('#fdDish').hidden) { e.stopImmediatePropagation(); closeDish(); }
  };
  document.addEventListener('keydown', key, true);
  run.onLeave = () => { document.removeEventListener('keydown', key, true); clearTimers(); };
  go(0, true);
}

// ---------- the scenes ----------
// A painting placed to fill the screen (cut at the edges only as far as `span` allows), on a blurred copy of itself.
const frameStyle = (rig, f) => `--ar:${(rig.w / rig.h).toFixed(4)}; --fx:${f.fx}; --fy:${f.fy}; --span:${f.span}; --span-phone:${f.phone || f.span}`;

function homeHTML(c, rig, f) {
  const { esc } = S.ctx;
  return `
    <section class="fd-scene fd-home" aria-label="Outside a home in ${esc(c.name)}">
      <div class="fd-blur" style="background-image:url(${rig.src})" aria-hidden="true"></div>
      <div class="fd-frame">
        <div class="fd-pic" style="${frameStyle(rig, f)}; --door:${f.door[0]}% ${f.door[1]}%; --walk:${f.walk}%; --step:${f.step[0]}% ${f.step[1]}%">
          ${sceneHTML(rig, { alt: `A street in ${c.name}. Gaju the elephant stands outside a house, and a grandma comes out of her door to welcome him in.` })}
        </div>
      </div>
      <div class="fd-door-light" aria-hidden="true"></div>
      <div class="fd-bubble fd-say-home" id="fdSay1"><p><b>${esc(f.hello)}</b> Come inside, the food is nearly ready.</p>
        <button type="button" class="fd-next" id="fdInside">Go inside →</button></div>
    </section>`;
}

function rasoiHTML(c, rig, f) {
  const { esc } = S.ctx;
  return `
    <section class="fd-scene fd-rasoi" aria-label="The grandma's kitchen in ${esc(c.name)}">
      <div class="fd-blur" style="background-image:url(${rig.src})" aria-hidden="true"></div>
      <div class="fd-frame">
        <div class="fd-pic" style="${frameStyle(rig, f)}">
          ${puppetHTML(rig, { alt: `A home kitchen in ${c.name}: the cook stirs a pot on the stove while Gaju watches.` })}
          ${f.steam.map(([x, y], i) => `<span class="fd-puff" style="--x:${x}%; --y:${y}%; --d:${i * 0.7}s" aria-hidden="true"></span><span class="fd-puff" style="--x:${x}%; --y:${y}%; --d:${i * 0.7 + 1.3}s" aria-hidden="true"></span>`).join('')}
        </div>
      </div>
      <div class="fd-bubble fd-say-rasoi" id="fdSay2"><p>Sit, sit! Let's see what ${esc(c.name)} cooks.</p></div>
      <button type="button" class="fd-cta" id="fdToThali">Explore the food <span aria-hidden="true">→</span></button>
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
  closeDish();
  f.scene = n;
  fd.dataset.scene = SCENES[n][0];
  $$('.fd-step', fd).forEach((b, i) => { b.classList.toggle('on', i === n); b.setAttribute('aria-current', i === n ? 'step' : 'false'); });
  $$('.fd-scene', fd).forEach((s, i) => { s.classList.toggle('on', i === n); s.inert = i !== n; });
  $$('.fd-bubble', fd).forEach((b) => b.classList.remove('show'));
  if (!first) S.ctx.sound?.whoosh();
  const home = $('.fd-home', fd);
  home.classList.remove('out', 'go');
  if (n === 0) {
    // the grandma steps out of her doorway, then speaks
    later(() => home.classList.add('out'), first ? 500 : 700);
    later(() => $('#fdSay1').classList.add('show'), first ? 1700 : 1900);
  }
  if (n === 1) later(() => $('#fdSay2').classList.add('show'), 1200);
}

// "Go inside": she waves him in, Gaju walks up to the door, and the view goes in through the doorway.
function goInside() {
  const home = $('.fd-home');
  if (!home || home.classList.contains('go')) return;
  S.ctx.sound?.tap();
  $('#fdSay1').classList.remove('show');
  home.classList.add('out', 'go');
  later(() => go(1), 3000);
}

// ---------- one dish ----------
function openDish(i) {
  const { esc } = S.ctx, list = S.run.food.dishes, d = list[i], box = $('#fdDish');
  if (!d) return;
  S.ctx.sound?.tap();
  const img = d.image?.src, host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'source'; } };
  const rec = d.recipe;
  box.innerHTML = `
    <div class="fd-dish-back"></div>
    <article class="fd-card${img ? '' : ' no-photo'}" role="dialog" aria-modal="true" aria-labelledby="fdDishName" tabindex="-1">
      <button type="button" class="fd-x" aria-label="Close">×</button>
      ${img ? `<figure class="fd-photo"><img src="${esc(fit(img, 900))}" alt="${esc(d.image.caption || d.title)}">
        ${d.image.credit || d.image.page ? `<figcaption>${d.image.page ? `<a href="${esc(d.image.page)}" target="_blank" rel="noopener">Photo: ${esc(d.image.credit || 'Wikimedia Commons')}</a>` : `Photo: ${esc(d.image.credit)}`}</figcaption>` : ''}</figure>` : ''}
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
  $(`.fd-katori[data-dish="${i}"]`, $("#fd"))?.focus({ preventScroll: true });
}
