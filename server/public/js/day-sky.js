// The daylight sky behind a city's letter, in day mode (10 Nov 2026, Jatin's brief): a rich blue that fades
// into a soft mist at the horizon, a gentle sun glow, three layers of paper clouds drifting left to right near
// the top, flocks of birds crossing the middle of the sky below the clouds, thin breeze lines and specks
// sweeping across, and layered green hills along the bottom of the screen.
//
// It sits behind the letter like the night sky does at night (sky.js), and fades back to the page's dark
// background as the letter scrolls away into the timeline, so the timeline's light text stays readable.
// Night mode hides it. It only moves while it can be seen; with "reduce motion" everything rests in place
// (style.css, "daylight sky"), and phones get fewer clouds and breeze lines.
const W = 1600, H = 900;
const SPAN = [-420, 2020]; // clouds, birds and breeze travel this far, from off the left edge to off the right
const r = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;

// a cut-paper cloud: the same puffs twice, a blue-grey one a little lower for the shaded underside
function cloud(w, top, shade) {
  const h = w * 0.3, puffs = [[-0.3, 0.32], [-0.05, 0.42], [0.22, 0.34], [0.4, 0.22]];
  const shape = (fill) => `<ellipse cx="0" cy="${-h * 0.18}" rx="${w / 2}" ry="${h * 0.42}" fill="${fill}"/>
    ${puffs.map(([x, rr]) => `<circle cx="${x * w}" cy="${-h * 0.45}" r="${rr * w * 0.62}" fill="${fill}"/>`).join('')}`;
  return `<g transform="translate(${w * 0.025},${h * 0.2})">${shape(shade)}</g>${shape(top)}`;
}

// something that crosses the sky: placed at x, taking `dur` seconds a crossing, starting where it rests
function crossing(x, dur, inner, cls, dir = 1) {
  const [a, b] = SPAN, frac = dir > 0 ? (x - a) / (b - a) : (b - x) / (b - a);
  return `<g class="ds-cross ${cls}" style="--a:${(dir > 0 ? a : b) - x}px;--b:${(dir > 0 ? b : a) - x}px;animation-duration:${dur}s;animation-delay:${(-frac * dur).toFixed(1)}s">
    <g transform="translate(${x},0)">${inner}</g></g>`;
}

// a bird seen from below: two curved wings, flapping
const bird = (x, y, s, d) => `<g transform="translate(${x},${y}) scale(${s * 1.6})"><path class="ds-wing" style="--d:${d}s"
  d="M-13,-1 Q-7,-9 0,0 Q7,-9 13,-1 Q7,-4 0,3 Q-7,-4 -13,-1 Z" fill="#2c3550"/></g>`;

function skySVG() {
  const layer = (list, dur, top, shade, cls) => list.map(([x, y, w]) =>
    crossing(x, dur, `<g transform="translate(0,${y})">${cloud(w, top, shade)}</g>`, cls)).join('');
  const clouds = layer([[120, 74, 110], [520, 50, 92], [880, 84, 118], [1260, 58, 100], [1650, 80, 110]], 260, '#eef6fd', '#c9def3', 'ds-far')
    + layer([[300, 150, 170], [800, 172, 150], [1420, 140, 176]], 170, '#f8fbff', '#cfe1f3', 'ds-mid')
    + layer([[40, 236, 230], [1080, 252, 210]], 110, '#ffffff', '#d4e4f2', 'ds-near');
  const flocks = [
    [200, 350, 46, 1, [[0, 0, 1], [-40, -14, 0.85], [-46, 22, 0.8], [-84, 4, 0.7]]],
    [1180, 400, 58, 1, [[0, 0, 0.9], [-36, 18, 0.75], [-62, -8, 0.7]]],
    [760, 320, 70, -1, [[0, 0, 0.7], [30, 13, 0.6]]],
  ].map(([x, y, dur, dir, list], f) => crossing(x, dur,
    `<g class="ds-glide" style="--d:${-f * 1.7}s"><g transform="translate(0,${y}) scale(${dir},1)">${list.map(([bx, by, s], i) => bird(bx, by, s, -(i * 0.13 + f * 0.31))).join('')}</g></g>`,
    'ds-flock', dir)).join('');
  // the breeze: long thin strokes that draw on, slide and fade, with a few specks riding along
  const breeze = [[240, 130, 260, 0], [700, 290, 320, 2.6], [1120, 110, 240, 5.1], [1460, 330, 280, 1.4], [460, 460, 240, 3.8], [1240, 520, 300, 6.4]]
    .map(([x, y, len, d], i) => `<g transform="translate(${x},${y})"><g class="ds-breeze${i > 3 ? ' ds-extra' : ''}" style="--d:${-d}s">
      <path d="M${-len / 2},0 C${-len / 4},-10 ${-len / 10},10 ${len / 8},2 S${len * 0.38},-12 ${len / 2},-4" pathLength="100"/>
      <circle cx="${len * 0.52}" cy="-6" r="2.4"/><circle cx="${len * 0.3}" cy="10" r="1.8"/></g></g>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="ds-sky" gradientUnits="userSpaceOnUse" x1="0" y1="-300" x2="0" y2="760">
      <stop offset="0" stop-color="#1b56b4"/><stop offset=".3" stop-color="#2f78cf"/><stop offset=".55" stop-color="#4d97de"/>
      <stop offset=".74" stop-color="#8ac2ec"/><stop offset=".9" stop-color="#cfe6f5"/><stop offset="1" stop-color="#edf5f3"/></linearGradient>
      <linearGradient id="ds-mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6fbfb" stop-opacity="0"/><stop offset=".6" stop-color="#f6fbfb" stop-opacity=".7"/><stop offset="1" stop-color="#f6fbfb" stop-opacity=".85"/></linearGradient>
      <radialGradient id="ds-sun"><stop offset="0" stop-color="#fffdf2"/><stop offset=".18" stop-color="#fff6cf" stop-opacity=".95"/><stop offset=".5" stop-color="#ffefb8" stop-opacity=".35"/><stop offset="1" stop-color="#ffefb8" stop-opacity="0"/></radialGradient></defs>
    ${r(-400, -1200, W + 800, H + 1200, 'url(#ds-sky)')}
    <circle cx="1330" cy="190" r="300" fill="url(#ds-sun)"/><circle cx="1330" cy="190" r="44" fill="#fffbe8"/>
    <path d="M-400,640 Q-100,560 220,604 T700,586 T1180,606 T1600,570 T2000,600 V900 H-400 Z" fill="#a9d39a"/>
    ${r(-400, 470, W + 800, 330, 'url(#ds-mist)')}
    <path d="M-400,700 Q-60,640 300,674 T860,660 T1360,676 T2000,652 V900 H-400 Z" fill="#7cbd68"/>
    <path d="M-400,760 Q100,712 440,738 T1020,724 T1540,742 T2000,722 V900 H-400 Z" fill="#5aa452"/>
    <path d="M-400,820 Q200,782 580,804 T1220,794 T2000,790 V900 H-400 Z" fill="#3f8a45"/>
    <g class="ds-clouds">${clouds}</g>${flocks}<g class="ds-wind" fill="#ffffff" stroke="#ffffff">${breeze}</g>
  </svg>`;
}

const city = document.getElementById('city');
if (city) {
  const el = document.createElement('div');
  el.className = 'ds-city';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = skySVG();
  city.prepend(el);
  // fade out as the letter's bottom roller rises past the upper part of the screen, into the timeline
  let raf = 0;
  const update = () => {
    raf = 0;
    const roll = document.getElementById('rollBottom');
    const vh = innerHeight || 1;
    const bottom = roll ? roll.getBoundingClientRect().bottom : vh;
    const k = Math.max(0, Math.min(1, (bottom - vh * 0.15) / (vh * 0.45)));
    el.firstElementChild.style.opacity = k.toFixed(3);
    el.classList.toggle('ds-rest', k === 0 || city.hidden || document.body.classList.contains('is-night'));
  };
  const soon = () => { if (!raf) raf = requestAnimationFrame(update); };
  city.addEventListener('scroll', soon, { passive: true });
  addEventListener('resize', soon);
  new MutationObserver(soon).observe(city, { attributes: true, attributeFilter: ['hidden', 'class'] });
  new MutationObserver(soon).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  soon();
}
