// Cut-out puppets (10 Nov, Jatin: "use their photo and make their joints move"). One real picture is cut into
// a few pieces with clip-paths (no new image files), and each piece turns about its own joint, like a paper
// puppet held together with split pins. The body stays still and the trunk, ears, legs and tail move, so the
// picture itself looks alive instead of a drawing bouncing as a whole.
//
// A rig: { src, w, h, parts: [{ name, clip: [[x, y], ...], pin: [x, y], z, move }] }, all in the picture's own
// pixels. `move` names a motion in the CSS ("pp-swing", "pp-flap", ...). Pieces under the body (z < 0) are
// cut a little longer than they show, so a turning joint never opens a gap.
import { esc } from './lib.js';

const pct = (v, of) => `${((v / of) * 100).toFixed(2)}%`;

export function puppetHTML(rig, { cls = '', alt = '' } = {}) {
  const { src, w, h, parts } = rig;
  return `<span class="pp-rig ${cls}" style="aspect-ratio:${w} / ${h}" role="img" aria-label="${esc(alt)}"${alt ? '' : ' aria-hidden="true"'}>
    ${parts.map((p) => `<img class="pp-part pp-${p.name} ${p.move || ''}" src="${esc(src)}" alt="" draggable="false"
      style="z-index:${10 + (p.z || 0)}; clip-path:polygon(${p.clip.map(([x, y]) => `${pct(x, w)} ${pct(y, h)}`).join(', ')});
      transform-origin:${pct(p.pin[0], w)} ${pct(p.pin[1], h)};${p.delay ? ` animation-delay:${p.delay}s;` : ''}">`).join('')}
  </span>`;
}

// Gaju (assets/gaju.webp, 418 × 301): trunk, ear, front legs, back legs and tail move; the body and blanket stay.
export const GAJU = {
  src: 'assets/gaju.webp', w: 418, h: 301,
  parts: [
    // the body, with the trunk, the legs and the tail cut away (they sit underneath and show through)
    { name: 'body', z: 0, pin: [200, 150],
      clip: [[82, 0], [418, 0], [418, 116], [352, 116], [352, 156], [418, 156], [418, 301], [304, 301], [304, 252], [112, 252], [112, 301], [0, 301], [0, 128], [58, 128], [84, 64]] },
    { name: 'trunk', z: -1, pin: [62, 120], move: 'pp-trunk',
      clip: [[0, 0], [90, 0], [96, 70], [92, 140], [12, 140], [0, 118]] },
    { name: 'ear', z: 1, pin: [146, 96], move: 'pp-flap',
      clip: [[136, 50], [176, 44], [208, 58], [216, 96], [208, 132], [180, 150], [150, 146], [138, 120]] },
    { name: 'legs-front', z: -1, pin: [165, 236], move: 'pp-swing',
      clip: [[104, 226], [212, 226], [212, 301], [104, 301]] },
    { name: 'legs-back', z: -1, pin: [262, 240], move: 'pp-swing pp-late',
      clip: [[212, 230], [312, 230], [312, 301], [212, 301]] },
    { name: 'tail', z: -1, pin: [350, 136], move: 'pp-wag',
      clip: [[336, 110], [418, 110], [418, 160], [336, 160]] },
  ],
};
