// Heritage places on the city map: marigolds coloured by kind, clusters where pins crowd, a list view,
// and a card for each place with its photo credited. Places come from the team's research (the Places tab).
import { $, $$, fit } from './lib.js';
import { googleLinkHTML } from './google-card.js';

// what city.js shares: its ctx, the open city (cur) and relayout()
let ctx, cur, layoutAfterOpen;
export function initPlaces(shared) { ({ ctx, cur, relayout: layoutAfterOpen } = shared); }

// Places come from the team's research (the Places tab on the editor page): the checked ones, plus
// drafts in demo mode. Each sits on the outline map as a marigold, coloured by what kind of place it is.
const PLACE_KINDS = [
  ['built', 'Buildings', /built|architecture|fortif/i],
  ['culture', 'Living culture', /living|intangible|culinary|craft|perform/i],
  ['nature', 'Lakes and nature', /hydro|ecolog|natural|landscape/i],
  ['civic', 'Institutions', /institution|civic|sport|archive|literary/i],
];
export const kindOf = (p) => (PLACE_KINDS.find((k) => k[2].test(p.category || '')) || PLACE_KINDS[0])[0];

// Commons "Special:FilePath" links become a sized https image, plus the file's page for the credit.
// original: where a photo copied into Cloudinary came from, so the credit can still link to its page
export function photoOf(url, original) {
  const commons = (u) => /^https?:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/(.+)$/i.exec(u || '');
  if (/^https:\/\/res\.cloudinary\.com\//.test(url || '')) {
    const m = commons(original);
    return { src: fit(url, 640), page: m ? `https://commons.wikimedia.org/wiki/File:${m[1]}` : original || url };
  }
  const m = commons(url);
  if (m) return { src: `https://commons.wikimedia.org/wiki/Special:FilePath/${m[1]}?width=640`, page: `https://commons.wikimedia.org/wiki/File:${m[1]}` };
  return /^https:\/\//i.test(url || '') ? { src: url, page: url } : null;
}

export async function loadPlaces(run) {
  const r = await ctx.api(`/api/cities/${run.id}/places`);
  const list = [...(r.ok ? r.data.places : []), ...(ctx.state.demo?.places?.[run.id] || [])]
    .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
  if (cur() !== run || !list.length) return;
  // described places are drawn last, so they sit on top
  run.places = list.sort((a, b) => !!a.description - !!b.description);
  if (run.story) { renderPlaces(); layoutAfterOpen(); }
}

// A place the team has not written about yet (no description, no photo) is "bare": kept off the map
// unless the visitor asks for every researched place, so the map shows what it can explain.
export const isBare = (p) => !p.description && !p.image_url;

export function renderPlaces() {
  const { esc } = ctx, list = cur().places;
  if (!list.length) return;
  const told = list.filter((p) => !isBare(p));
  const count = Object.fromEntries(PLACE_KINDS.map((k) => [k[0], told.filter((p) => kindOf(p) === k[0]).length]));
  const bare = list.length - told.length;
  $('#placeLegend').innerHTML = PLACE_KINDS.filter((k) => count[k[0]])
    .map(([id, label]) => `<button class="chip k-${id}" data-kind="${id}" aria-pressed="true"><i></i>${label} <b>${count[id]}</b></button>`).join('')
    + (bare ? `<button class="chip bare-chip" data-bare aria-pressed="false">All researched <b>+${bare}</b></button>` : '')
    + '<button class="chip list-chip" data-list>List</button>';
  $('#places').innerHTML = list.map((p, i) => `<button class="pp k-${kindOf(p)}${p.description ? ' big' : ''}${isBare(p) ? ' bare' : ''}" data-i="${i}"
      style="--d:${(i % 40) * 18}ms" aria-label="${esc(p.name)}" tabindex="-1"><span class="pp-name">${esc(p.name)}</span></button>`).join('');
  $$('#places .pp').forEach((b) => b.addEventListener('click', () => showPlace(Number(b.dataset.i))));
  $$('#placeLegend [data-kind]').forEach((b) => b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', on);
    $('#places').classList.toggle('hide-' + b.dataset.kind, !on);
    placePins();
  }));
  $('#placeLegend [data-bare]')?.addEventListener('click', (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', on);
    $('#places').classList.toggle('show-bare', on);
    placePins();
  });
  $('#placeLegend [data-list]').addEventListener('click', () => showList(null));
}

// Places sit on the map where they are. Pins closer than a fingertip are gathered into one numbered
// cluster; tapping it lists them. Places outside the map's frame are listed but not pinned.
export function placePins() {
  const s = cur().story;
  if (!s?.outline?.project) return;
  const box = $('#places');
  $$('.pp-cluster', box).forEach((c) => c.remove());
  const R = s.g.mob ? 26 : 16, groups = [];
  const kindHidden = (p) => box.classList.contains('hide-' + kindOf(p)) || (isBare(p) && !box.classList.contains('show-bare'));
  // described places first, so they lead their cluster
  const order = $$('.pp', box).sort((a, b) => !!cur().places[b.dataset.i].description - !!cur().places[a.dataset.i].description);
  for (const b of order) {
    const p = cur().places[b.dataset.i], xy = s.outline.project(p.longitude, p.latitude);
    b.hidden = !xy;
    b.classList.remove('in-cluster');
    if (!xy) continue;
    b.style.left = xy[0] + 'px'; b.style.top = xy[1] + 'px';
    if (kindHidden(p)) continue;
    if (Number(b.dataset.i) === s.place) continue;   // the open place always shows its own pin
    const g = groups.find((q) => Math.hypot(q.x - xy[0], q.y - xy[1]) < R);
    if (g) g.items.push(b); else groups.push({ x: xy[0], y: xy[1], items: [b] });
  }
  // a numbered bubble is bigger than a pin, so bubbles that would overlap are merged too, until each stands clear
  const BUBBLE = 48; // the widest bubble
  for (let merged = true; merged;) {
    merged = false;
    outer: for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i], b = groups[j];
      if (a.items.length + b.items.length > 2 && Math.hypot(a.x - b.x, a.y - b.y) < BUBBLE) {
        const n = a.items.length + b.items.length;
        a.x = (a.x * a.items.length + b.x * b.items.length) / n; a.y = (a.y * a.items.length + b.y * b.items.length) / n;
        a.items.push(...b.items); groups.splice(j, 1); merged = true; break outer;
      }
    }
  }
  for (const g of groups.filter((q) => q.items.length > 1)) {
    g.items.forEach((b) => b.classList.add('in-cluster'));
    const ids = g.items.map((b) => Number(b.dataset.i));
    box.insertAdjacentHTML('beforeend', `<button class="pp-cluster${ids.length >= 20 ? ' many' : ''}" style="left:${g.x}px;top:${g.y}px" data-ids="${ids.join(',')}"
      aria-label="${ids.length} places here">${ids.length}</button>`);
  }
  $$('.pp-cluster', box).forEach((c) => c.addEventListener('click', () => showList(c.dataset.ids.split(',').map(Number))));
  const shown = groups.reduce((n, q) => n + q.items.length, 0), drafts = cur().places.some((p) => p.draft);
  $('#mapNote').textContent = shown
    ? `${shown} heritage places on the map${drafts ? ' (drafts, not yet checked)' : ''}. Tap a number or a glowing pin, or open the list.`
    : `${cur().c.name}'s places are still being checked. Each one appears here once a second editor has checked its source.`;
}

// The places as a list: everything on the map, or the ones in a cluster. Easier on a phone, and for screen readers.
function showList(ids) {
  const { esc } = ctx, panel = $('#placeList'), box = $('#places');
  const visible = (p) => !box.classList.contains('hide-' + kindOf(p)) && (!isBare(p) || box.classList.contains('show-bare'));
  const items = (ids || cur().places.map((_, i) => i).filter((i) => visible(cur().places[i])))
    .sort((a, b) => cur().places[a].name.localeCompare(cur().places[b].name));
  closePlace();
  panel.innerHTML = `<div class="pl-head"><b>${ids ? `${items.length} places here` : `${items.length} places`}</b>
      <button class="pc-close" aria-label="Close the list">×</button></div>
    <ul>${items.map((i) => { const p = cur().places[i]; return `<li><button data-i="${i}"><i class="k-${kindOf(p)}"></i><span>${esc(p.name)}
      <small>${esc(p.subcategory || 'Heritage place')}${p.description ? '' : ' · not written yet'}</small></span></button></li>`; }).join('')}</ul>`;
  panel.hidden = false;
  $('.pc-close', panel).addEventListener('click', () => { panel.hidden = true; });
  $$('li button', panel).forEach((b) => b.addEventListener('click', () => { panel.hidden = true; showPlace(Number(b.dataset.i)); }));
  $('li button', panel)?.focus({ preventScroll: true });
}

// A tapped pin opens a small card: the photo, what kind of place it is, its name and the start of what the
// team wrote. Tapping the card opens the big card over the map, with every photo and everything we know.
const credit = (p, photo) => `<a href="${ctx.esc(photo.page)}" target="_blank" rel="noopener">Photo: ${ctx.esc(p.image_license && !/^See /.test(p.image_license) ? p.image_license : 'Wikimedia Commons')}</a>`;
const kindLine = (p, tag = 'p') => `<${tag} class="pc-kind k-${kindOf(p)}"><i></i>${ctx.esc(p.subcategory || 'Heritage place')}${p.year ? ` · since ${ctx.esc(p.year)}` : ''}</${tag}>`;
// every photo the database holds for a place (one each today; the big card is ready for more)
const photosOf = (p) => [photoOf(p.image_url, p.image_original), ...(p.photos || []).map((x) => photoOf(x.url || x, x.original))]
  .filter(Boolean).filter((x, i, l) => l.findIndex((y) => y.src === x.src) === i);

export function showPlace(i) {
  const { esc } = ctx, p = cur().places[i], card = $('#placeCard');
  if (!p) return;
  cur().story.place = i;
  $('#placeList').hidden = true;
  $$('#places .pp').forEach((b) => b.classList.toggle('sel', Number(b.dataset.i) === i));
  placePins();
  const photo = photosOf(p)[0];
  card.innerHTML = `
    <button class="pc-close" aria-label="Close">×</button>
    <button class="pc-open" type="button" aria-label="${esc(p.name)}: read more">
      ${photo ? `<span class="pc-photo"><img src="${esc(photo.src)}" alt="" loading="lazy"></span>` : ''}
      <span class="pc-body">
        ${kindLine(p, 'span')}
        <b class="pc-name">${esc(p.name)}</b>
        ${p.native_name ? `<span class="pc-native">${esc(p.native_name)}</span>` : ''}
        <span class="pc-text">${p.description ? esc(p.description) : 'Our team is still writing about this place.'}</span>
        <span class="pc-more">Tap to read more <span aria-hidden="true">→</span></span>
      </span>
    </button>`;
  card.hidden = false;
  card.classList.toggle('no-photo', !photo);
  $('img', card)?.addEventListener('error', (ev) => { ev.target.closest('.pc-photo').hidden = true; card.classList.add('no-photo'); });
  $('.pc-close', card).addEventListener('click', () => closePlace());
  $('.pc-open', card).addEventListener('click', () => openPlace(i));
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) card.animate([{ opacity: 0, transform: 'translateY(14px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
}

// The big card, over the map (a little of the map still shows round it). Photos first, then the facts.
export function openPlace(i) {
  const { esc } = ctx, p = cur().places[i], box = $('#placeMore');
  if (!p) return;
  const photos = photosOf(p);
  const facts = p.more || [];   // labelled research columns (server/api/places.js); the year is in the kind line
  box.innerHTML = `
    <div class="pm-back" data-close></div>
    <article class="pm-card${photos.length ? '' : ' no-photo'}" role="dialog" aria-modal="true" aria-labelledby="pmName" tabindex="-1">
      <button class="pc-close pm-close" data-close aria-label="Close">×</button>
      ${photos.length ? `<div class="pm-photos">
        <div class="pm-strip">${photos.map((ph, k) => `<figure class="pm-photo"><img src="${esc(ph.src.replace(/([?&]width=)640\b/, '$11280').replace(',w_640/', ',w_1280/'))}" alt="${k ? '' : esc(p.name)}" loading="lazy">
          <figcaption>${credit(p, ph)}</figcaption></figure>`).join('')}</div>
        ${photos.length > 1 ? `<div class="pm-dots">${photos.map((_, k) => `<button type="button" data-k="${k}" aria-label="Photo ${k + 1} of ${photos.length}"></button>`).join('')}</div>` : ''}
      </div>` : ''}
      <div class="pm-info">
        ${kindLine(p)}
        <h2 id="pmName">${esc(p.name)}</h2>
        ${p.native_name ? `<p class="pc-native">${esc(p.native_name)}</p>` : ''}
        <p class="pm-text">${p.description ? esc(p.description) : 'Our team is still writing about this place.'}</p>
        ${facts.length ? `<dl class="pm-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
        <p class="pm-google">${googleLinkHTML({ name: p.name, city: cur().c.name }, esc)}</p>
        <p class="pc-foot">${p.source_url ? `<a href="${esc(p.source_url)}" target="_blank" rel="noopener">Source</a>` : ''}${p.draft ? '<span class="draft">draft, not yet checked</span>' : ''}</p>
      </div>
    </article>`;
  box.hidden = false;
  $$('[data-close]', box).forEach((b) => b.addEventListener('click', () => closePlace(true)));
  // a photo that will not load is left out; with none left, the words take the whole card
  $$('img', box).forEach((img) => img.addEventListener('error', () => {
    img.closest('figure').hidden = true;
    if (!$$('.pm-photo', box).some((f) => !f.hidden)) $('.pm-card', box)?.classList.add('no-photo');
  }));
  const strip = $('.pm-strip', box);
  if (strip) {
    const dots = $$('.pm-dots button', box);
    dots.forEach((d) => d.addEventListener('click', () => strip.scrollTo({ left: strip.clientWidth * Number(d.dataset.k), behavior: 'smooth' })));
    const mark = () => { const k = Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth)); dots.forEach((d, j) => d.setAttribute('aria-current', j === k)); };
    strip.addEventListener('scroll', mark, { passive: true });
    mark();
  }
  ctx.sound?.tap();
  $('.pm-card', box).focus({ preventScroll: true });
}

// Close the big card (keepSmall: the small card stays, as when backing out of the big one), or both.
export function closePlace(keepSmall = false) {
  const more = $('#placeMore');
  const wasOpen = more && !more.hidden;
  if (more) { more.hidden = true; more.innerHTML = ''; }
  if (keepSmall && wasOpen) { $('#placeCard .pc-open')?.focus({ preventScroll: true }); return; }
  const card = $('#placeCard');
  if (!card) return;
  card.hidden = true;
  $$('#places .pp.sel').forEach((b) => b.classList.remove('sel'));
  if (cur()?.story) cur().story.place = null;
}
