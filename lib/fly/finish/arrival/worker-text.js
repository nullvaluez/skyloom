import { EARTH, LAND, LIT, NX, NY, PUFFS, SKY, STREET, STREET_V, TOP, WAYS } from './fall-earth.js';
import { BOX, BOX_V, CLOUD, CRAFT, CRAFT_V, VEIL } from './fall-air.js';
import { fall } from './fall.js';
import { streets } from './fall-streets.js';
import { START } from './first-earth.js';
import { SKY_WAY, way } from './way.js';
import { EARTH_WAY } from './way-earth.js';
import { DECK } from './way-deck.js';

/** A shader without its comments and spaces. */
const small = (text) => text.replace(/[ \t]*\/\/[^\n]*/g, '').replace(/\n\s+/g, '\n').replace(/\n(?!#)/g, (m, i, all) => (/^#[^\n]*$/.test(all.slice(all.lastIndexOf('\n', i - 1) + 1, i)) ? '\n' : ''));
/** The cloud of a jump is flown through: it keeps its depth, light heaps and dark hollows, where that of the first load is even. */
export const THROUGH = VEIL.replace('shade=mix(shade/max(a,.001),1.,full*.82);', 'shade=max(1.+(mix(shade/max(a,.001),1.,full*.10)-.975)*(2.2+uVeil.w),.12);');
/** That cloud by night: its own dark blue, and the warm light of a town from below. */
const NIGHT = [[0.080, 0.099, 0.148], [0.085, 0.052, 0.026]];
/** Half way between two places. */
const middle = (a, b) => { const R = Math.PI / 180, of = (p) => [Math.cos(p.lat * R) * Math.cos(p.lon * R), Math.cos(p.lat * R) * Math.sin(p.lon * R), Math.sin(p.lat * R)], p = of(a), q = of(b), m = p.map((v, i) => v + q[i] + 1e-6 * (i === 2)), l = Math.hypot(...m); return { lat: Math.asin(m[2] / l) / R, lon: Math.atan2(m[1], m[0]) / R }; };
/** What a jump is drawn from: both ends of the way and its middle from space, the place itself down to its streets. */
const skies = (m, middle, SKY) => { const mid = middle(m.from, m.to); return [[m.from, 0], [m.to, 1.1], [m.from, 0.7], [mid, 1.4], [m.to, 1.8], [m.to, 2.6], [m.to, 3.6]].map(([at, near], i) => ({ z: SKY[i], at, near, main: at === m.to })); };
/** A function as text, without its comments and its margin. */
const lean = (f) => f.toString().replace(/^[ \t]*\/\*\*[\s\S]*?\*\/[ \t]*\r?\n/gm, '').replace(/ \/\*[^\n]*?\*\//g, '').replace(/ \/\/ [^\n]*/g, '').replace(/\r?\n[ \t]+/g, '\n');
/** The worker as text: it stands in the HTML and runs before any file of the game has come. jump: the one that flies from place to place (way.js), which comes with the game. */
export const workerText = (jump = false) => `(${lean(fall)})(self,${JSON.stringify({ LAND, TOP, NX, NY, ...(jump && { NIGHT }), SKY: jump ? SKY_WAY : SKY, LIT, WAYS, PUFFS, START, ...Object.fromEntries(Object.entries({ EARTH: jump ? EARTH_WAY : EARTH, BOX, BOX_V, CLOUD, CRAFT, CRAFT_V, STREET, STREET_V, VEIL: jump ? THROUGH : VEIL, ...(jump && { DECK }) }).map(([k, v]) => [k, small(v)])) })},${streets.toString()}${jump ? `,{way:${lean(way)},middle:${middle.toString()},skies:${skies.toString()}}` : ''})`;
