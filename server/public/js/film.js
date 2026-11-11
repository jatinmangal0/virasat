// The city's film behind the letter (Udaipur and Kolkata; Jatin, 11 Nov 2026).
//
// A video of the city, hosted by Virasat itself (not a YouTube embed), plays muted behind the scroll from the
// moment the arch opens: before the dove comes, while it flies in, and while the closed scroll waits for the
// seal to be broken. When the scroll unrolls, the film fades out with the drawn scene and the letter takes over.
//
// "Keep watching" brings the film to the front, with its own controls and sound, from where it already is.
// "Back to the letter" puts it behind again (or closes it, once the letter is open).
//
// It starts loading, hidden, the moment the gate is picked (warmFilm), so it is already playing when the arch
// opens. The drawn scene (hero.js) stays underneath and shows until the film is playing, or if it can't play.
// Visitors who ask for less motion or less data get no film in the background, but can still choose to watch.
// Each film: `hd` (full quality, with sound, only for "Keep watching"), `sd` (a lighter 720p copy without sound,
// for every screen behind the letter), a still for while it loads, and its credit. The films are served by Vercel,
// so the big copy is fetched only when someone asks to watch: it keeps the site inside its data allowance.
const FILMS = {
  udaipur: {
    // "Udaipur | City Palace Tour | INDIA" by EXPLORER on YouTube, Creative Commons Attribution (reuse allowed);
    // chosen by Jatin, 11 Nov 2026. Black letterbox bars cropped off; 1080p60 and 720p30 copies.
    hd: 'assets/film-udaipur-1080.mp4',
    sd: 'assets/film-udaipur-720.mp4',
    poster: 'assets/film-udaipur.webp',
    source: 'https://www.youtube.com/watch?v=Fh-7iGoNfBU',
    title: 'Udaipur | City Palace Tour',
    by: 'EXPLORER',
    licence: 'CC BY',
  },
  kolkata: {
    // Jatin's own file ("Kolkata vid.mp4", 11 Nov 2026, 1 min): no source to credit yet
    hd: 'assets/film-kolkata-1080.mp4',
    sd: 'assets/film-kolkata-720.mp4',
    poster: 'assets/film-kolkata.webp',
    source: '',
    title: '',
    by: '',
  },
};

const $ = (s) => document.querySelector(s);
let film = null; // { city, f, video, shown, watching }

const quiet = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData;
// behind the letter every screen gets the lighter copy; "Keep watching" switches to the full-quality one
const pick = (f) => f.sd || f.hd;

export const hasFilm = (cityId) => !!FILMS[cityId];

function layer() {
  let el = $('#cityFilm');
  if (!el) {
    $('#citySky').insertAdjacentHTML('afterend', `
      <div class="city-film" id="cityFilm" aria-hidden="true">
        <video id="filmVideo" muted playsinline loop preload="auto" disablepictureinpicture tabindex="-1"></video>
      </div>
      <div class="film-bar" id="filmBar" hidden>
        <button class="film-watch" id="filmWatch" type="button"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg><span>Keep watching</span></button>
        <a class="film-credit" id="filmCredit" target="_blank" rel="noopener"></a>
      </div>`);
    el = $('#cityFilm');
    const v = $('#filmVideo');
    // shown only once it is really playing, so nobody sees a black box or a frozen first frame
    v.addEventListener('playing', () => el.classList.add('playing'));
    v.addEventListener('error', () => { if (!film?.watching) stopFilm(); });
    $('#filmWatch').addEventListener('click', () => (film?.watching ? unwatch() : watch()));
  }
  return el;
}

// The gate is picked: start loading (and, unless the visitor asked for calm, playing) the film, hidden.
export function warmFilm(cityId) {
  if (film?.city === cityId) return;
  stopFilm();
  const f = FILMS[cityId];
  if (!f) return;
  const el = layer(), v = $('#filmVideo');
  film = { city: cityId, f, video: v, shown: false, watching: false };
  el.className = 'city-film';
  v.poster = f.poster || '';
  if (quiet()) { v.preload = 'none'; v.removeAttribute('src'); return; }
  v.preload = 'auto';
  v.muted = true;
  v.src = pick(f);
  v.play().catch(() => { /* autoplay refused: the drawing stays, "Keep watching" still works */ });
}

// The city view opens: put the film behind the scroll and offer "Keep watching".
export function showFilm(cityId) {
  if (film?.city !== cityId) warmFilm(cityId);
  if (!film) return;
  film.shown = true;
  layer().classList.add('shown');
  $('#city')?.classList.add('film-on');
  const credit = $('#filmCredit'), f = film.f;
  credit.hidden = !f.source;
  if (f.source) {
    credit.href = f.source;
    credit.textContent = `Film: ${f.title || 'watch on YouTube'}${f.by ? ` · ${f.by}` : ''}${f.licence ? ` (${f.licence})` : ''}`;
  }
  $('#filmBar').hidden = false;
  if (!quiet() && film.video.paused) film.video.play().catch(() => {});
}

// "Keep watching": the film comes to the front, full screen, with its controls and sound.
function watch() {
  if (!film) return;
  const v = film.video, el = layer();
  film.watching = true;
  if (v.getAttribute('src') !== film.f.hd) {
    // the lighter copy was playing behind the letter (or none, for calm visitors): the full-quality one takes
    // over from the same point
    const t = v.currentTime || 0;
    v.src = film.f.hd;
    if (t) v.addEventListener('loadedmetadata', () => { v.currentTime = t; }, { once: true });
  }
  el.classList.add('watching', 'shown');
  el.removeAttribute('aria-hidden');
  $('#city').classList.add('film-watching');
  document.body.classList.add('film-watching');
  v.controls = true;
  v.loop = false;
  v.muted = false;
  v.tabIndex = 0;
  v.setAttribute('aria-label', 'Film of the city');
  const btn = $('#filmWatch');
  btn.querySelector('span').textContent = 'Back to the letter';
  btn.querySelector('svg').innerHTML = '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" fill="none"/>';
  v.play().catch(() => {});
  v.focus({ preventScroll: true });
}

// Back to the letter: the film goes behind again, quiet; or, if the letter has opened meanwhile, it goes.
function unwatch() {
  if (!film) return;
  const v = film.video, el = layer();
  film.watching = false;
  el.classList.remove('watching');
  el.setAttribute('aria-hidden', 'true');
  $('#city').classList.remove('film-watching');
  document.body.classList.remove('film-watching');
  v.controls = false;
  v.loop = true;
  v.muted = true;
  v.tabIndex = -1;
  const btn = $('#filmWatch');
  btn.querySelector('span').textContent = 'Keep watching';
  btn.querySelector('svg').innerHTML = '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>';
  if (film.gone || $('#city')?.classList.contains('opened')) return fadeFilm();
  if (quiet()) v.pause(); else v.play().catch(() => {});
  $('#city')?.focus({ preventScroll: true });
}

// The scroll unrolls: the film fades out with the drawn scene (but not while someone is watching it).
export function fadeFilm() {
  if (!film) return;
  film.gone = true;
  if (film.watching) return;
  const el = layer();
  el.classList.add('leaving');
  $('#filmBar').hidden = true;
  $('#city')?.classList.remove('film-on');
  setTimeout(() => { if (film?.gone && !film.watching) stopFilm(); }, 1300);
}

// Stop and unload the film (after it fades, or when the visitor goes back to the street).
export function stopFilm() {
  const el = $('#cityFilm');
  film = null;
  if (!el) return;
  const v = $('#filmVideo');
  v.pause();
  v.removeAttribute('src');
  v.removeAttribute('poster');
  v.controls = false; v.loop = true; v.muted = true; v.tabIndex = -1;
  v.load(); // lets go of the download
  el.className = 'city-film';
  el.setAttribute('aria-hidden', 'true');
  $('#filmBar').hidden = true;
  $('#city')?.classList.remove('film-on', 'film-watching');
  document.body.classList.remove('film-watching');
  const btn = $('#filmWatch');
  btn.querySelector('span').textContent = 'Keep watching';
  btn.querySelector('svg').innerHTML = '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>';
}

// Escape while watching goes back to the letter (true: handled).
export function filmEscape() {
  if (!film?.watching) return false;
  unwatch();
  return true;
}
