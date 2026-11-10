// Kathputli string puppets for the Games picker (10 Nov, Jatin: "4 character cutouts hanging from two top
// strings ... Woman, Man, Woman, Man ... dressed very much in Bengali outfits"). Each city has its own set:
// Bengali dress for Kolkata, Rajasthani dress for Udaipur (Jatin's two city prompts, 10 Nov).
//
// Drawn in SVG as flat painted cut-outs: a carved, painted wooden face with big outlined eyes (the kathputli
// look) and a cream paper edge round the whole figure. Each puppet hangs from two strings tied at its hands,
// so the hands sit raised in a little dance pose. The strings are drawn by the page (explore-games.js) from
// HANDS upwards, so they can run off the top of the screen.
//
// Bengali women: a sari in the Bengali aatpoure drape (no front pleats, the end brought over the left shoulder and
// hanging in front with a bunch of keys), a short-sleeved blouse, sindoor in the parting, a round red bindi,
// shakha-pola (white and red) bangles, alta (red dye) round the feet and a bun with a white flower string.
// Bengali men: a long panjabi with buttons down the front, a dhoti worn in the Bengali way with the pleated kochi
// hanging in front, a shawl over the left shoulder and plain leather slip-ons.
// These are our best understanding of the dress; they are flagged for review by someone from Bengal
// and from Rajasthan.

// The drawing's units: 140 wide, 268 tall. The two strings are tied at the hands.
export const KP = { w: 140, h: 268 };
export const HANDS = [[16, 92], [124, 92]];

// Each city's four puppets, in the order they come down: woman, man, woman, man.
// To use a finished illustration instead of the drawing, give the puppet `art: 'assets/kathputli/<file>.webp'`
// (one line per puppet). The picture should be 140 × 268 in proportion, with the hands at HANDS so the strings
// meet them.
export const PUPPET_SETS = {
  // Kolkata: Bengali dress (Jatin, 10 Nov)
  kolkata: [
    { kind: 'woman', name: 'woman in a white sari with a red border',
      sari: '#f7f1e3', border: '#c0262d', blouse: '#b5262c', fold: '#d9cfb8' },
    { kind: 'man', name: 'man in a cream panjabi, white dhoti and a maroon shawl',
      panjabi: '#efe4c6', trim: '#b8892b', shawl: '#7a1f2b', shawlBorder: '#e2b24a' },
    { kind: 'woman', name: 'woman in a yellow sari with a red border',
      sari: '#eab92e', border: '#c0262d', blouse: '#2e7d4f', fold: '#c89a1e' },
    { kind: 'man', name: 'man in a pale yellow panjabi, white dhoti and a cream shawl',
      panjabi: '#f1d77a', trim: '#8a5a17', shawl: '#efe4c6', shawlBorder: '#b5262c' },
  ],
  // Udaipur: Rajasthani dress (Jatin's Udaipur prompt, 10 Nov), where the kathputli comes from
  udaipur: [
    { kind: 'rajWoman', name: 'woman in a magenta ghagra and a bandhani odhni',
      ghagra: '#c2185b', choli: '#f2a81d', odhni: '#e8572a', dots: '#fff4d6' },
    { kind: 'rajMan', name: 'man in a white angarkha with gold trim and a leheriya safa',
      angarkha: '#f6efe0', trim: '#e2b24a', safa: '#e8572a', stripe: '#f7c744', shawl: '#2b3f8c' },
    { kind: 'rajWoman', name: 'woman in a turquoise ghagra and a red bandhani odhni',
      ghagra: '#1a8f8a', choli: '#c2185b', odhni: '#c0262d', dots: '#fff4d6' },
    { kind: 'rajMan', name: 'man in a saffron angarkha and a bandhani safa',
      angarkha: '#f0a33a', trim: '#f7e3a1', safa: '#c2185b', stripe: '#fff4d6', shawl: '#1a8f8a' },
  ],
};
// a city without its own set gets Udaipur's: Rajasthan is the kathputli's home
export const puppetsFor = (cityId) => PUPPET_SETS[cityId] || PUPPET_SETS.udaipur;
export const PUPPETS = PUPPET_SETS.kolkata;

const INK = '#1b120c', SKIN = '#e2a872', SKIN_DK = '#c4864f', GOLD = '#e2b24a', HAIR = '#140d0a', DHOTI = '#f8f3e6';
const ln = `stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"`;

// an arm in two parts (shoulder → elbow → hand); `sleeve` covers the part from the shoulder
function arm([sx, sy], [ex, ey], [hx, hy], { sleeve, sleeveTo = 0.5, full = false, bangles = false }) {
  const mx = sx + (ex - sx) * sleeveTo, my = sy + (ey - sy) * sleeveTo;
  let out = `<path d="M${sx} ${sy} L${ex} ${ey} L${hx} ${hy}" fill="none" stroke="${INK}" stroke-width="10.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M${sx} ${sy} L${ex} ${ey} L${hx} ${hy}" fill="none" stroke="${SKIN}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (full) out += `<path d="M${sx} ${sy} L${ex} ${ey} L${hx + (ex - hx) * 0.22} ${hy + (ey - hy) * 0.22}" fill="none" stroke="${INK}" stroke-width="12.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M${sx} ${sy} L${ex} ${ey} L${hx + (ex - hx) * 0.22} ${hy + (ey - hy) * 0.22}" fill="none" stroke="${sleeve}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`;
  else out += `<path d="M${sx} ${sy} L${mx} ${my}" fill="none" stroke="${INK}" stroke-width="13.4" stroke-linecap="round"/><path d="M${sx} ${sy} L${mx} ${my}" fill="none" stroke="${sleeve}" stroke-width="11" stroke-linecap="round"/>`;
  if (bangles) {
    // Bengali: shakha (white conch shell) and pola (red coral) bangles at the wrist.
    // Rajasthani (bangles: 'chuda'): a chuda of ivory-white bangles up the forearm.
    const dx = hx - ex, dy = hy - ey, len = Math.hypot(dx, dy), px = -dy / len, py = dx / len;
    const set = bangles === 'chuda' ? [0.12, 0.24, 0.36, 0.48, 0.6, 0.72].map((t) => [t, '#fbf3e0']) : [[0.62, '#fbf7ee'], [0.7, '#c0262d'], [0.78, GOLD]];
    out += set.map(([t, c]) => {
      const cx = ex + dx * t, cy = ey + dy * t;
      return `<path d="M${(cx - px * 5).toFixed(1)} ${(cy - py * 5).toFixed(1)} L${(cx + px * 5).toFixed(1)} ${(cy + py * 5).toFixed(1)}" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M${(cx - px * 4.4).toFixed(1)} ${(cy - py * 4.4).toFixed(1)} L${(cx + px * 4.4).toFixed(1)} ${(cy + py * 4.4).toFixed(1)}" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`;
    }).join('');
  }
  out += `<circle cx="${hx}" cy="${hy}" r="5" fill="${SKIN}" ${ln}/>`;
  return out;
}

// the carved, painted wooden face: big almond eyes outlined in black, arched brows, red lips, rosy cheeks
function face(woman) {
  return `<ellipse cx="70" cy="50" rx="18.5" ry="22.5" fill="${SKIN}" ${ln}/>
    <path d="M56 41 q6 -${woman ? 4.5 : 5.5} 12 -.5 M72 40.5 q6 -${woman ? 4.5 : 5.5} 12 .5" fill="none" stroke="${INK}" stroke-width="${woman ? 1.6 : 2.2}" stroke-linecap="round"/>
    <path d="M57 49 q6 -6.5 12 0 q-6 5.2 -12 0z M71 49 q6 -6.5 12 0 q-6 5.2 -12 0z" fill="#fff" ${ln}/>
    <path d="M56 49 l-2.4 -1.6 M84 49 l2.4 -1.6" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/>
    <circle cx="63" cy="48.6" r="2.5" fill="${INK}"/><circle cx="77" cy="48.6" r="2.5" fill="${INK}"/>
    <circle cx="63.8" cy="47.8" r=".7" fill="#fff"/><circle cx="77.8" cy="47.8" r=".7" fill="#fff"/>
    <path d="M70 50 q-2.6 6 -.6 8.4 q1.4 .8 2.6 0" fill="none" stroke="${SKIN_DK}" stroke-width="1.4" stroke-linecap="round"/>
    <circle cx="59" cy="58" r="3.6" fill="#e8706a" opacity=".45"/><circle cx="81" cy="58" r="3.6" fill="#e8706a" opacity=".45"/>`;
}

function woman(p) {
  const { sari, border, blouse, fold } = p;
  return `
    <!-- the bun at the nape, with a string of white flowers -->
    <circle cx="90" cy="60" r="9.5" fill="${HAIR}" ${ln}/>
    <path d="M83 54 q8 -4 14 3" fill="none" stroke="#fffaf0" stroke-width="3" stroke-dasharray="1.2 2.6" stroke-linecap="round"/>
    <ellipse cx="70" cy="47" rx="22.5" ry="26" fill="${HAIR}" ${ln}/>
    <!-- neck and arms (hands up to the strings) -->
    <rect x="64" y="66" width="12" height="16" fill="${SKIN}" ${ln}/>
    ${arm([50, 92], [30, 114], [16, 92], { sleeve: blouse, sleeveTo: 0.42, bangles: true })}
    ${arm([90, 92], [110, 114], [124, 92], { sleeve: blouse, sleeveTo: 0.42, bangles: true })}
    <!-- blouse -->
    <path d="M48 90 Q70 78 92 90 L88 140 L52 140z" fill="${blouse}" ${ln}/>
    <!-- the sari: the skirt to the ankles, a broad border at the hem, no front pleats (aatpoure) -->
    <path d="M52 136 L88 136 Q97 196 103 254 L37 254 Q43 196 52 136z" fill="${sari}" ${ln}/>
    <path d="M60 150 Q57 200 52 252 M72 150 L72 252 M82 150 Q86 200 90 252" fill="none" stroke="${fold}" stroke-width="1.3"/>
    <path d="M37.6 242 L102.4 242 L103 254 L37 254z" fill="${border}" ${ln}/>
    <path d="M38.6 238.6 L101.6 238.6" stroke="${GOLD}" stroke-width="1.6" stroke-dasharray="2 2.4"/>
    <!-- the sari across the body from the right hip, over the left shoulder -->
    <path d="M50 142 L89 142 L93 90 L83 85 Q69 112 50 128z" fill="${sari}" ${ln}/>
    <path d="M83 86 Q69 112 50.6 128.4" fill="none" stroke="${border}" stroke-width="5"/>
    <!-- the end hanging in front from the left shoulder, with the bunch of keys tied to it -->
    <path d="M83 85 L97 89 L101 170 L86 174z" fill="${sari}" ${ln}/>
    <path d="M96 90 L100 170 M86.4 166 L100.6 162.6" fill="none" stroke="${border}" stroke-width="4"/>
    <circle cx="93" cy="177" r="3.4" fill="none" stroke="${GOLD}" stroke-width="1.8"/>
    <path d="M91 180 l-1.5 9 M93.6 180.6 l.6 9.6 M96 180 l2.4 8.4" stroke="${GOLD}" stroke-width="1.6" stroke-linecap="round"/>
    <!-- feet, edged with alta -->
    <ellipse cx="60" cy="258" rx="8" ry="4.4" fill="${SKIN}" stroke="#c0262d" stroke-width="2"/>
    <ellipse cx="80" cy="258" rx="8" ry="4.4" fill="${SKIN}" stroke="#c0262d" stroke-width="2"/>
    <!-- face, hair, sindoor, bindi and jewellery -->
    ${face(true)}
    <path d="M51 45 Q51 26 70 26 Q89 26 89 45 Q81 32 70 33 Q59 32 51 45z" fill="${HAIR}"/>
    <path d="M70 26.6 L70 33.2" stroke="#d81b25" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="70" cy="39.2" r="2.8" fill="#d81b25" ${ln}/>
    <path d="M65.6 63 q4.4 2.6 8.8 0 q-4.4 4.6 -8.8 0z" fill="#c0262d" ${ln}/>
    <circle cx="51.6" cy="57" r="1.8" fill="${GOLD}" ${ln}/><path d="M48.6 66 q3 -7 6 0z" fill="${GOLD}" ${ln}/>
    <circle cx="88.4" cy="57" r="1.8" fill="${GOLD}" ${ln}/><path d="M85.4 66 q3 -7 6 0z" fill="${GOLD}" ${ln}/>
    <path d="M60 80 Q70 91 80 80" fill="none" stroke="${GOLD}" stroke-width="2.6"/><circle cx="70" cy="87.6" r="2.6" fill="${GOLD}" ${ln}/>`;
}

function man(p) {
  const { panjabi, trim, shawl, shawlBorder } = p;
  return `
    <rect x="64" y="66" width="12" height="16" fill="${SKIN}" ${ln}/>
    ${arm([48, 94], [30, 116], [16, 92], { sleeve: panjabi, full: true })}
    ${arm([92, 94], [110, 116], [124, 92], { sleeve: panjabi, full: true })}
    <!-- the dhoti: loose round each leg, the pleated kochi hanging in front -->
    <path d="M47 194 L68 194 L66 252 L47 252 Q43 222 47 194z M72 194 L93 194 Q97 222 93 252 L74 252z" fill="${DHOTI}" ${ln}/>
    <path d="M52 206 Q55 228 52 248 M88 206 Q85 228 88 248" fill="none" stroke="#d6cdb8" stroke-width="1.3"/>
    <path d="M63 194 L77 194 L82 246 L58 246z" fill="${DHOTI}" ${ln}/>
    <path d="M66 198 L63 244 M70 198 L70 244 M74 198 L77 244" fill="none" stroke="#cfc5ae" stroke-width="1.2"/>
    <path d="M58.4 242 L81.6 242" stroke="#7a1f2b" stroke-width="2"/>
    <!-- the panjabi: long, to the knee, with a band collar, buttons down the front and slits at the sides -->
    <path d="M46 92 Q70 80 94 92 L99 202 L41 202z" fill="${panjabi}" ${ln}/>
    <path d="M43.6 186 L44.6 202 M96.4 186 L95.4 202" stroke="${INK}" stroke-width="1.4"/>
    <path d="M70 84 L70 132" stroke="${INK}" stroke-width="1.2"/>
    ${[92, 102, 112, 122].map((y) => `<circle cx="70" cy="${y}" r="1.8" fill="${trim}" ${ln}/>`).join('')}
    <rect x="63" y="79" width="14" height="6" rx="2" fill="${panjabi}" ${ln}/>
    <!-- the shawl over the left shoulder, hanging in front -->
    <path d="M80 86 L96 91 L101 186 L87 189z" fill="${shawl}" ${ln}/>
    <path d="M87.6 182 L100.6 179.4 M87.4 177 L100.4 174.4" stroke="${shawlBorder}" stroke-width="2"/>
    <path d="M87 190 l-1 4 M91 189.4 l-.6 4.4 M95 188.6 l.2 4.4 M99 187.8 l.8 4.2" stroke="${shawl}" stroke-width="1.4" stroke-linecap="round"/>
    <!-- plain leather slip-ons -->
    <path d="M48 256 q8 -7 18 -1 q1 4 -2 5 h-14 q-3 -1 -2 -4z M74 255 q10 -6 18 1 q1 3 -2 4 h-14 q-3 -1 -2 -5z" fill="#6b3e1f" ${ln}/>
    <!-- face, side-parted hair and moustache -->
    ${face(false)}
    <path d="M50.6 46 Q49 22 70 22 Q91 22 89.4 46 Q87 33 79 31.4 Q66 30 57 37.6 Q52.6 40.6 50.6 46z" fill="${HAIR}" ${ln}/>
    <path d="M60 31 Q66 27.4 74 28.6" fill="none" stroke="#3a2a22" stroke-width="1.2"/>
    <path d="M61.6 59.6 q4.2 -3.4 8.4 -.6 q4.2 -2.8 8.4 .6 q-4.2 2.2 -8.4 .8 q-4.2 1.4 -8.4 -.8z" fill="${HAIR}"/>
    <path d="M66.4 64.4 q3.6 2 7.2 0" fill="none" stroke="#a8433a" stroke-width="1.8" stroke-linecap="round"/>`;
}

// The cream paper edge round each cut-out. Put this once on the page; every puppet uses #kpCut.
export const KP_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
  <filter id="kpCut" x="-10%" y="-10%" width="120%" height="120%">
    <feMorphology in="SourceAlpha" operator="dilate" radius="2.4" result="edge"/>
    <feFlood flood-color="#f3e6c8"/><feComposite in2="edge" operator="in" result="paper"/>
    <feMerge><feMergeNode in="paper"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <!-- bandhani: small tie-dye dots, used over the odhni and the ghagra -->
  <pattern id="kpDots" width="7" height="7" patternUnits="userSpaceOnUse">
    <circle cx="1.8" cy="1.8" r=".9" fill="#fff4d6" opacity=".85"/><circle cx="5.3" cy="5.3" r=".9" fill="#fff4d6" opacity=".85"/>
  </pattern></defs></svg>`;

// Rajasthani woman: a flared ghagra with bandhani dots and gota-patti (gold ribbon) borders, a choli, an odhni
// over the head and across the body, a borla on the forehead, a nath (nose ring), a chuda of bangles and
// silver anklets.
function rajWoman(p) {
  const { ghagra, choli, odhni, dots } = p;
  return `
    <!-- the odhni falling behind, from the head to the hips -->
    <path d="M47 46 Q46 18 70 17 Q94 18 93 46 L104 132 Q70 140 36 132z" fill="${odhni}" ${ln}/>
    <path d="M47 46 Q46 18 70 17 Q94 18 93 46 L104 132 Q70 140 36 132z" fill="url(#kpDots)"/>
    <rect x="64" y="66" width="12" height="16" fill="${SKIN}" ${ln}/>
    ${arm([50, 92], [30, 114], [16, 92], { sleeve: choli, sleeveTo: 0.4, bangles: 'chuda' })}
    ${arm([90, 92], [110, 114], [124, 92], { sleeve: choli, sleeveTo: 0.4, bangles: 'chuda' })}
    <!-- choli, with a strip of waist showing above the ghagra -->
    <path d="M48 90 Q70 78 92 90 L89 122 L51 122z" fill="${choli}" ${ln}/>
    <path d="M52 92 Q70 84 88 92" fill="none" stroke="${GOLD}" stroke-width="2.4"/>
    <rect x="52" y="121" width="36" height="9" fill="${SKIN}" ${ln}/>
    <!-- the ghagra: a wide flared skirt, bandhani dots, mirror work and gota-patti bands at the hem -->
    <path d="M51 128 L89 128 Q110 192 117 252 L23 252 Q30 192 51 128z" fill="${ghagra}" ${ln}/>
    <path d="M51 128 L89 128 Q110 192 117 252 L23 252 Q30 192 51 128z" fill="url(#kpDots)"/>
    <path d="M58 134 Q48 192 40 248 M70 134 L70 248 M82 134 Q92 192 100 248" fill="none" stroke="#00000033" stroke-width="1.4"/>
    <path d="M24.4 236 L115.6 236 L117 252 L23 252z" fill="${GOLD}" ${ln}/>
    ${[32, 44, 56, 70, 84, 96, 108].map((x) => `<circle cx="${x}" cy="244" r="2.6" fill="#e9eef2" stroke="${INK}" stroke-width=".9"/>`).join('')}
    <path d="M27 226 L113 226" stroke="${GOLD}" stroke-width="2.6"/>
    <!-- the odhni's end across the front, from the left shoulder to the right hip, tucked at the waist -->
    <path d="M92 88 L84 84 Q66 110 50 132 L60 136 Q74 114 92 94z" fill="${odhni}" ${ln}/>
    <path d="M84 84 Q66 110 50 132" fill="none" stroke="${GOLD}" stroke-width="2.6"/>
    <!-- feet with silver anklets -->
    <ellipse cx="60" cy="257" rx="8" ry="4.4" fill="${SKIN}" ${ln}/><ellipse cx="80" cy="257" rx="8" ry="4.4" fill="${SKIN}" ${ln}/>
    <path d="M53 253.6 h14 M73 253.6 h14" stroke="#dfe6ea" stroke-width="2.2" stroke-dasharray="1.6 1.4"/>
    <!-- face, hair parting under the odhni, borla, nath, earrings -->
    ${face(true)}
    <path d="M51 45 Q51 27 70 27 Q89 27 89 45 Q81 33 70 34 Q59 33 51 45z" fill="${HAIR}"/>
    <path d="M47 46 Q46 18 70 17 Q94 18 93 46 Q90 24 70 23 Q50 24 47 46z" fill="${odhni}" ${ln}/>
    <path d="M48.6 40 Q50 22 70 21 Q90 22 91.4 40" fill="none" stroke="${GOLD}" stroke-width="2.2"/>
    <path d="M70 23 L70 31" stroke="${GOLD}" stroke-width="1.4"/><circle cx="70" cy="34" r="3.4" fill="${GOLD}" ${ln}/>
    <path d="M65.6 63 q4.4 2.6 8.8 0 q-4.4 4.6 -8.8 0z" fill="#c0262d" ${ln}/>
    <circle cx="74.6" cy="58" r="4.6" fill="none" stroke="${GOLD}" stroke-width="1.6"/>
    <path d="M78.6 56.4 Q84 52 88 54" fill="none" stroke="${GOLD}" stroke-width="1" stroke-dasharray="1.2 1.2"/>
    <circle cx="51.6" cy="58" r="2.6" fill="${GOLD}" ${ln}/><circle cx="88.4" cy="58" r="2.6" fill="${GOLD}" ${ln}/>
    <path d="M60 80 Q70 92 80 80" fill="none" stroke="${GOLD}" stroke-width="3"/>`;
}

// Rajasthani man: a knee-length angarkha tied at the side, with gold gota-patti trim, a dhoti, a shawl, a
// leheriya or bandhani safa (turban) with a kalgi (plume), a big curled moustache and pointed jootis.
function rajMan(p) {
  const { angarkha, trim, safa, stripe, shawl } = p;
  return `
    <rect x="64" y="66" width="12" height="16" fill="${SKIN}" ${ln}/>
    ${arm([48, 94], [30, 116], [16, 92], { sleeve: angarkha, full: true })}
    ${arm([92, 94], [110, 116], [124, 92], { sleeve: angarkha, full: true })}
    <!-- dhoti below the angarkha -->
    <path d="M47 194 L68 194 L66 250 L47 250 Q43 222 47 194z M72 194 L93 194 Q97 222 93 250 L74 250z" fill="${DHOTI}" ${ln}/>
    <path d="M63 194 L77 194 L80 242 L60 242z" fill="${DHOTI}" ${ln}/>
    <path d="M66 198 L64 240 M70 198 L70 240 M74 198 L76 240" fill="none" stroke="#cfc5ae" stroke-width="1.2"/>
    <!-- the angarkha: fitted at the chest, flared to the knee, the front crossing over and tied at the side -->
    <path d="M46 92 Q70 80 94 92 L92 128 Q104 168 106 204 L34 204 Q36 168 48 128z" fill="${angarkha}" ${ln}/>
    <path d="M64 84 Q74 104 91 118" fill="none" stroke="${trim}" stroke-width="3"/>
    <path d="M48 128 L92 128" stroke="${trim}" stroke-width="2.4"/>
    <path d="M35 196 L105 196" stroke="${trim}" stroke-width="4"/>
    <path d="M90 118 l6 8 M90 118 l2 10" stroke="${trim}" stroke-width="1.6" stroke-linecap="round"/>
    <!-- a shawl over the left shoulder -->
    <path d="M80 86 L95 91 L99 172 L86 175z" fill="${shawl}" ${ln}/>
    <path d="M86.6 168 L98.6 165.4" stroke="${GOLD}" stroke-width="2"/>
    <!-- jootis with curled, pointed toes -->
    <path d="M46 258 q2 -7 14 -6 q6 1 8 6 h-18 q-4 -4 -8 -3 q2 3 4 3z M72 258 q2 -5 8 -6 q12 -1 14 6 q4 0 8 -3 q-2 3 -4 3z" fill="#b5262c" ${ln}/>
    <path d="M52 255 h10 M78 255 h10" stroke="${GOLD}" stroke-width="1.4"/>
    <!-- face, safa with kalgi, moustache -->
    ${face(false)}
    <path d="M58.6 59.6 q5.4 -4.4 11.4 -1 q6 -3.4 11.4 1 q3.6 .6 5 -3.6 q.6 6 -5 6.6 q-6 .6 -11.4 -1 q-5.4 1.6 -11.4 1 q-5.6 -.6 -5 -6.6 q1.4 4.2 5 3.6z" fill="${HAIR}"/>
    <path d="M66.4 65 q3.6 1.8 7.2 0" fill="none" stroke="#a8433a" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M93 34 Q102 48 98 78 L92 76 Q94 52 88 40z" fill="${safa}" ${ln}/>
    <path d="M45 42 Q40 12 70 10 Q100 12 95 42 Q84 33 70 33 Q56 33 45 42z" fill="${safa}" ${ln}/>
    <path d="M48 32 Q60 16 76 14 M47 40 Q62 22 86 17 M54 36 Q70 22 93 26 M64 34 Q78 26 95 36" fill="none" stroke="${stripe}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M45 42 Q56 33 70 33 Q84 33 95 42" fill="none" stroke="${INK}" stroke-width="1.4"/>
    <path d="M78 18 Q84 0 92 -6 Q88 6 82 20z" fill="#f6efe0" ${ln}/>
    <circle cx="79" cy="21" r="3.2" fill="${GOLD}" ${ln}/>`;
}

const DRAW = { woman, man, rajWoman, rajMan };

// A finished illustration (p.art) when there is one, otherwise the drawing.
export function kathputliSVG(p) {
  if (p.art) return `<img class="kp-svg kp-art" src="${p.art}" alt="" draggable="false">`;
  return `<svg class="kp-svg" viewBox="0 0 ${KP.w} ${KP.h}" aria-hidden="true" focusable="false">
    <g filter="url(#kpCut)">${(DRAW[p.kind] || woman)(p)}</g></svg>`;
}
