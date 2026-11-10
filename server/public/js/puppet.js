// Cut-out puppets (10 Nov, Jatin: "use their photo and make their joints move"). One real picture is cut into
// a few pieces with clip-paths (no new image files), and each piece turns about its own joint, like a paper
// puppet held together with split pins. The body stays still and the trunk, ears, legs and tail move, so the
// picture itself looks alive instead of a drawing bouncing as a whole.
//
// A whole painted scene has a `base`: the same picture with the moving pieces painted over (made once with
// inpainting), so when a piece turns, the wall behind it shows instead of a second copy of the piece.
//
// A rig: { src, base?, w, h, parts: [{ name, clip: [[x, y], ...], pin: [x, y], z, move }] }, all in the picture's own
// pixels. `move` names a motion in the CSS ("pp-swing", "pp-flap", ...). Pieces under the body (z < 0) are
// cut a little longer than they show, so a turning joint never opens a gap.
import { esc } from './lib.js';

const pct = (v, of) => `${((v / of) * 100).toFixed(2)}%`;

export function puppetHTML(rig, { cls = '', alt = '' } = {}) {
  const { src, w, h, parts, base } = rig;
  return `<span class="pp-rig ${cls}" style="aspect-ratio:${w} / ${h}" role="img" aria-label="${esc(alt)}"${alt ? '' : ' aria-hidden="true"'}>
    ${base ? `<img class="pp-part pp-base" src="${esc(base)}" alt="" draggable="false" style="z-index:10">` : ''}
    ${parts.map((p) => `<img class="pp-part pp-is-${p.name} ${p.move || ''}" src="${esc(src)}" alt="" draggable="false"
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

// The team's own pictures (Jatin, 10 Nov: "The pictures I sent are ours"), cut at their joints.
// Street (assets/food/street.webp, 572 × 719): the lantern swings, the elephant's trunk, ear and tail move.
export const STREET = {
  src: 'assets/food/street.webp', base: 'assets/food/street-base.webp', w: 572, h: 719,
  parts: [
    { name: 'lantern', z: 1, pin: [42, 0], move: 'pp-lantern', clip: [[38, 0], [47, 0], [50, 8], [63, 28], [60, 48], [58, 84], [26, 84], [24, 50], [21, 28], [34, 8]] },
    { name: 'trunk', z: 1, pin: [44, 452], move: 'pp-trunk-s', clip: [[20, 450], [64, 448], [64, 500], [60, 562], [18, 562], [14, 500]] },
    { name: 'ear', z: 1, pin: [100, 412], move: 'pp-flap-s', clip: [[95, 378], [142, 383], [146, 420], [134, 455], [104, 455], [94, 420]] },
    { name: 'tail', z: 1, pin: [238, 472], move: 'pp-wag-s', clip: [[233, 468], [254, 468], [254, 512], [233, 512]] },
  ],
};

// Kitchen (assets/food/kitchen.webp, 736 × 927): the cook's head nods, her arm works the pan, the legs of the
// person sitting on the left swing.
export const KITCHEN = {
  src: 'assets/food/kitchen.webp', base: 'assets/food/kitchen-base.webp', w: 736, h: 927,
  parts: [
    { name: 'legs', z: 1, pin: [62, 496], move: 'pp-dangle', clip: [[28, 492], [92, 488], [104, 560], [138, 622], [138, 648], [30, 648], [38, 580]] },
    { name: 'arm', z: 2, pin: [275, 466], move: 'pp-toss', clip: [[226, 352], [300, 348], [292, 380], [276, 380], [270, 420], [284, 470], [256, 478], [240, 440], [240, 395], [226, 385]] },
    { name: 'head', z: 2, pin: [356, 352], move: 'pp-nod', clip: [[314, 256], [394, 256], [398, 300], [392, 340], [372, 356], [340, 356], [318, 334], [312, 300]] },
  ],
};

// Aunty ji (assets/food/aunty.webp, 192 × 273, cut out of its background): she nods and holds out the sweet.
export const AUNTY = {
  src: 'assets/food/aunty.webp', w: 192, h: 273,
  parts: [
    { name: 'body', z: 0, pin: [96, 200], clip: [[0, 84], [55, 86], [78, 98], [108, 114], [156, 114], [156, 154], [192, 154], [192, 273], [0, 273]] },
    { name: 'head', z: 1, pin: [105, 116], move: 'pp-nod', clip: [[0, 0], [192, 0], [192, 100], [148, 102], [138, 122], [108, 124], [78, 106], [55, 94], [0, 92]] },
    { name: 'hand', z: 2, pin: [138, 138], move: 'pp-offer', clip: [[136, 98], [192, 98], [192, 154], [136, 154]] },
  ],
};
