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

// A soft joint (Food, 12 Nov, Jatin: "images are breaking"): a piece with `soft` fades in over that many
// pixels from its hinge, and the body underneath keeps everything inside that circle. So right at the hinge
// only the still body shows, and further out only the turning piece: no crack opens where they meet. A leg
// (soft 0) fades in over 40px below its top edge instead, where the body keeps the hip.
function softMask(p, w, h) {
  if (p.soft === undefined) return '';
  const top = Math.min(...p.clip.map(([, y]) => y));
  const g = p.soft
    ? `radial-gradient(ellipse ${pct(p.soft, w)} ${pct(p.soft, h)} at ${pct(p.pin[0], w)} ${pct(p.pin[1], h)}, transparent 45%, #000 100%)`
    : `linear-gradient(to bottom, transparent ${pct(top, h)}, #000 ${pct(top + 40, h)})`;
  return ` -webkit-mask-image:${g}; mask-image:${g};`;
}

export function puppetHTML(rig, { cls = '', alt = '' } = {}) {
  const { src, w, h, parts, base } = rig;
  return `<span class="pp-rig ${cls}" style="aspect-ratio:${w} / ${h}" role="img" aria-label="${esc(alt)}"${alt ? '' : ' aria-hidden="true"'}>
    ${base ? `<img class="pp-part pp-base" src="${esc(base)}" alt="" draggable="false" style="z-index:10">` : ''}
    ${parts.map((p) => `<img class="pp-part pp-is-${p.name} ${p.move || ''}" src="${esc(src)}" alt="" draggable="false"
      style="z-index:${10 + (p.z || 0)}; clip-path:polygon(${p.clip.map(([x, y]) => `${pct(x, w)} ${pct(y, h)}`).join(', ')});
      transform-origin:${pct(p.pin[0], w)} ${pct(p.pin[1], h)};${softMask(p, w, h)}${p.delay ? ` animation-delay:${p.delay}s;` : ''}">`).join('')}
  </span>`;
}

// Gaju (assets/gaju.webp, the team's full picture with all four legs, 12 Nov; rig in 418 × 301 units): trunk, ear,
// the lifted front leg, the two front feet, the back feet and the tail move; the body and blanket stay.
export const GAJU = {
  src: 'assets/gaju.webp', w: 418, h: 301,
  parts: [
    // the body, with the trunk, the legs and the tail cut away (they sit underneath and show through)
    { name: 'body', z: 0, pin: [200, 150],
      clip: [[54, 0], [418, 0], [418, 120], [360, 120], [360, 152], [418, 152], [418, 301], [300, 301], [300, 244], [112, 244], [104, 200], [100, 150], [0, 150], [0, 92], [16, 92], [58, 80], [54, 46]] },
    { name: 'trunk', z: -1, pin: [56, 82], move: 'pp-trunk',
      clip: [[0, 0], [62, 0], [66, 50], [70, 92], [16, 100], [0, 96]] },
    { name: 'ear', z: 1, pin: [150, 96], move: 'pp-flap',
      clip: [[150, 46], [180, 44], [204, 58], [210, 96], [204, 132], [180, 150], [152, 148], [146, 120], [150, 100]] },
    { name: 'leg-up', z: -1, pin: [106, 180], move: 'pp-swing pp-late',
      clip: [[0, 140], [128, 140], [132, 200], [132, 252], [0, 252]] },
    { name: 'legs-front', z: -1, pin: [158, 244], move: 'pp-swing',
      clip: [[108, 220], [206, 220], [206, 301], [108, 301]] },
    { name: 'legs-back', z: -1, pin: [256, 248], move: 'pp-swing pp-late',
      clip: [[206, 220], [304, 220], [304, 301], [206, 301]] },
    { name: 'tail', z: -1, pin: [358, 138], move: 'pp-wag',
      clip: [[352, 116], [418, 116], [418, 156], [352, 156]] },
  ],
};

// A painted scene with figures that walk (Food, 11 Nov, Jatin: Gaju and the grandma). The scene's `src` is the
// painting with the figures filled in, and each figure is its own see-through layer the size of the whole
// painting, so a figure can move as one piece (`pp-fig-<name>`) while its joints turn inside it. A figure's
// `body` is its layer with the moving pieces cut out; each piece is the whole figure clipped to that piece.
export function sceneHTML(rig, { cls = '', alt = '' } = {}) {
  const { src, w, h, figs } = rig;
  const part = (fig, p) => `<img class="pp-part pp-is-${p.name} ${p.move || ''}" src="${esc(fig.src)}" alt="" draggable="false"
      style="clip-path:polygon(${p.clip.map(([x, y]) => `${pct(x, w)} ${pct(y, h)}`).join(', ')}); transform-origin:${pct(p.pin[0], w)} ${pct(p.pin[1], h)};${softMask(p, w, h)}">`;
  return `<span class="pp-rig ${cls}" style="aspect-ratio:${w} / ${h}" role="img" aria-label="${esc(alt)}">
    <img class="pp-part pp-base" src="${esc(src)}" alt="" draggable="false">
    ${Object.entries(figs).map(([name, fig]) => `<span class="pp-fig pp-fig-${name}">
      <img class="pp-part" src="${esc(fig.body)}" alt="" draggable="false">
      ${fig.parts.map((p) => part(fig, p)).join('')}
    </span>`).join('')}
  </span>`;
}

// The pictures carry ?v=2 because browsers keep /assets for a week: after the soft joints (12 Nov) a cached old
// body or base showed blurry patches at every joint. Bump it whenever these pictures are rebuilt.
// Food's two scenes for each city, from the team's own paintings (Jatin, 11 Nov): the street outside the
// grandma's house, where she welcomes Gaju in, and her kitchen. Pixel positions are in each painting's own size.
export const FOOD = {
  kolkata: {
    street: { src: 'assets/food/kolkata/street.webp?v=2', w: 1164, h: 655, figs: {
      gaju: { src: 'assets/food/kolkata/gaju.webp?v=2', body: 'assets/food/kolkata/gaju-body.webp?v=2', parts: [
        { name: 'tail', pin: [272, 488], soft: 23, move: 'pp-wag-s', clip: [[226, 474], [278, 474], [278, 508], [226, 508]] },
        { name: 'legs-back', pin: [338, 552], soft: 0, move: 'fd-leg', clip: [[252, 540], [418, 540], [418, 620], [252, 620]] },
        { name: 'legs-front', pin: [498, 548], soft: 0, move: 'fd-leg fd-leg-2', clip: [[418, 540], [582, 526], [582, 620], [418, 620]] },
        { name: 'ear', pin: [466, 395], soft: 36, move: 'pp-flap-s', clip: [[405, 375], [440, 362], [470, 368], [484, 400], [480, 440], [458, 468], [425, 464], [405, 430]] },
        { name: 'trunk', pin: [592, 400], soft: 42, move: 'pp-trunk-s', clip: [[586, 328], [652, 328], [652, 375], [632, 395], [614, 410], [590, 406], [582, 380]] },
      ] },
      nani: { src: 'assets/food/kolkata/nani.webp?v=2', body: 'assets/food/kolkata/nani-body.webp?v=2', parts: [
        { name: 'arm', pin: [782, 345], soft: 55, move: 'fd-welcome', clip: [[674, 362], [700, 356], [740, 342], [768, 326], [786, 328], [792, 350], [772, 370], [736, 388], [712, 402], [690, 410], [674, 404]] },
        { name: 'arm2', pin: [920, 315], soft: 50, move: 'fd-welcome-2', clip: [[908, 298], [936, 302], [966, 332], [994, 348], [994, 398], [968, 398], [946, 374], [913, 346]] },
        { name: 'head', pin: [815, 312], soft: 66, move: 'pp-nod', clip: [[746, 194], [902, 194], [900, 266], [872, 294], [846, 308], [820, 322], [790, 318], [760, 300], [746, 270]] },
      ] },
    } },
    kitchen: { src: 'assets/food/kolkata/kitchen.webp?v=2', base: 'assets/food/kolkata/kitchen-base.webp?v=2', w: 1672, h: 941, parts: [
      { name: 'bird', pin: [1010, 147], soft: 19, move: 'fd-peck', clip: [[994, 116], [1003, 106], [1016, 108], [1024, 124], [1042, 134], [1052, 153], [1040, 154], [1022, 150], [1004, 147], [996, 132]] },
      { name: 'arm', pin: [845, 335], soft: 70, move: 'pp-toss', clip: [[683, 388], [770, 360], [800, 330], [845, 325], [850, 360], [850, 460], [760, 462], [683, 422]] },
      { name: 'head', pin: [910, 300], soft: 62, move: 'pp-nod', clip: [[845, 178], [970, 178], [972, 240], [960, 285], [935, 300], [885, 302], [860, 290], [848, 250]] },
      { name: 'ear', pin: [622, 600], soft: 49, move: 'pp-flap-s', clip: [[615, 555], [660, 548], [690, 570], [695, 640], [685, 690], [650, 700], [620, 670]] },
      { name: 'tail', pin: [392, 870], soft: 36, move: 'pp-wag-s', clip: [[316, 858], [345, 856], [396, 860], [396, 882], [345, 887], [316, 894]] },
    ] },
  },
  udaipur: {
    street: { src: 'assets/food/udaipur/street.webp?v=2', w: 1536, h: 1024, figs: {
      gaju: { src: 'assets/food/udaipur/gaju.webp?v=2', body: 'assets/food/udaipur/gaju-body.webp?v=2', parts: [
        { name: 'tail', pin: [440, 712], soft: 41, move: 'pp-wag-s', clip: [[358, 688], [446, 688], [446, 752], [358, 752]] },
        { name: 'legs-back', pin: [505, 836], soft: 0, move: 'fd-leg', clip: [[392, 826], [630, 826], [630, 942], [392, 942]] },
        { name: 'legs-front', pin: [745, 836], soft: 0, move: 'fd-leg fd-leg-2', clip: [[630, 826], [862, 820], [862, 942], [630, 942]] },
        { name: 'ear', pin: [776, 622], soft: 51, move: 'pp-flap-s', clip: [[668, 590], [700, 575], [740, 575], [770, 590], [790, 630], [785, 680], [760, 700], [715, 700], [680, 680], [668, 640]] },
        { name: 'trunk', pin: [888, 625], soft: 64, move: 'pp-trunk-s', clip: [[885, 520], [984, 520], [984, 566], [945, 575], [925, 600], [915, 630], [888, 638], [872, 612], [878, 570]] },
      ] },
      nani: { src: 'assets/food/udaipur/nani.webp?v=2', body: 'assets/food/udaipur/nani-body.webp?v=2', parts: [
        { name: 'arm', pin: [1110, 600], soft: 63, move: 'fd-welcome', clip: [[976, 604], [1010, 596], [1050, 588], [1090, 573], [1122, 578], [1127, 615], [1095, 641], [1050, 644], [1000, 652], [976, 642]] },
        { name: 'arm2', pin: [1300, 590], soft: 70, move: 'fd-welcome-2', clip: [[1283, 573], [1322, 573], [1352, 613], [1398, 656], [1402, 708], [1363, 708], [1328, 662], [1288, 622]] },
        { name: 'head', pin: [1145, 560], soft: 70, move: 'pp-nod', clip: [[1073, 418], [1278, 418], [1278, 500], [1225, 515], [1195, 530], [1170, 562], [1125, 567], [1090, 547], [1073, 500]] },
      ] },
    } },
    kitchen: { src: 'assets/food/udaipur/kitchen.webp?v=2', base: 'assets/food/udaipur/kitchen-base.webp?v=2', w: 1672, h: 941, parts: [
      { name: 'arm', pin: [1140, 600], soft: 70, move: 'fd-stir', clip: [[995, 420], [1010, 420], [1120, 468], [1160, 478], [1168, 512], [1162, 600], [1130, 615], [1118, 560], [1115, 505], [995, 442]] },
      { name: 'head', pin: [935, 450], soft: 70, move: 'pp-nod', clip: [[862, 298], [1003, 298], [1003, 400], [990, 440], [960, 455], [905, 455], [875, 430], [862, 390]] },
      { name: 'trunk', pin: [735, 592], soft: 54, move: 'pp-trunk-s', clip: [[712, 480], [775, 480], [775, 540], [760, 575], [748, 598], [722, 598], [715, 560]] },
      { name: 'tail', pin: [527, 860], soft: 23, move: 'pp-wag-s', clip: [[486, 846], [532, 846], [532, 890], [486, 890]] },
    ] },
  },
};
