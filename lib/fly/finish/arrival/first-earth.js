import { FIRST_PICTURE } from './first-picture.js';

/**
 * The first picture of all, in the HTML itself: the curve of the Earth against space, before a single file has come. It is drawn by the
 * very lens with which the worker begins (fall.js, s = 0), so the live Earth takes its place without a step. The eye hangs `D0` Earth
 * radii from the place, which stands `NX`, `NY` half heights from the middle of the screen; the horizon stands `OVER` degrees over it.
 * What stands in the page is a small picture of this drawing (first-picture.js, made by scripts/finish/arrival-still.cjs): the programs of
 * its gradients alone kept the first picture off the glass for a quarter of a second.
 */
export const START = { D0: 0.5, OVER: 11.6, FOV: 38, NX: 0.56, NY: -0.1 };

const { sin, cos, tan, acos, asin, atan2, sqrt, hypot, PI } = Math, RAD = PI / 180;
/** The limb of a ball through a flat lens is an ellipse. In half heights: its middle, how wide and how high; x right, y down. */
export function limb({ D0: d, OVER, FOV, NX, NY } = START) {
  let e = 38 * RAD, r = 1; for (let i = 0; i < 40; i++) { r = hypot(d * cos(e), 1 + d * sin(e)); e = OVER * RAD + acos(1 / r) - atan2(d * cos(e), 1 + d * sin(e)); }
  const low = PI / 2 - e - atan2(d * cos(e), 1 + d * sin(e)), y = -sin(low), z = -cos(low), a = cos(asin(1 / r)) ** 2, k = a - y * y, mid = (-y * z) / k, b = sqrt(((y * z) ** 2 / k - a + z * z) / k), h = tan((FOV * RAD) / 2);
  return { x: NX, y: -(mid / h + NY), rx: (b * sqrt(k / a)) / h, ry: b / h, r, e: e / RAD };
}
const n = (v) => +v.toFixed(4);
/** Which lens the still was drawn with. */
export const STILL_KEY = Object.values(limb()).map(n).join(' ');
/** What stands in the page (app/layout.js): as high as the glass, its middle in the middle of it. */
export const firstPicture = () => `<img alt="" decoding="sync" src="${FIRST_PICTURE}">`;
/** The drawing. Its left shoulder lies in the night: the sun begins ahead and to the right (fall.js, ways.from). */
export function firstEarth() {
  const { x, y, rx, ry } = limb(), air = [[0.86, '2a5fc0', 0], [0.965, '3f7fe0', 0.10], [0.993, '7db4ff', 0.42], [1, 'd4e8ff', 0.95], [1.0035, '6aa6ff', 0.5], [1.012, '2f6fe0', 0.22], [1.045, '1c4fc0', 0]];
  const turn = `translate(${n(x)} ${n(y)}) scale(${n(rx)} ${n(ry)})`, stops = air.map(([at, c, o]) => `<stop offset="${n(at / 1.05)}" stop-color="#${c}" stop-opacity="${o}"/>`).join('');
  return `<svg viewBox="-.05 -1 .1 2" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><radialGradient id="sk-air" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1.05" gradientTransform="${turn}">${stops}</radialGradient><linearGradient id="sk-day" gradientUnits="userSpaceOnUse" x1="${n(x - rx * 0.95)}" y1="0" x2="${n(x + rx * 0.7)}" y2="0"><stop offset="0" stop-color="#222"/><stop offset=".5" stop-color="#999"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="sk-lit" maskUnits="userSpaceOnUse" x="-12" y="-4" width="24" height="12"><rect x="-12" y="-4" width="24" height="12" fill="url(#sk-day)"/></mask></defs><ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="#04070d"/><rect x="-12" y="-4" width="24" height="12" fill="url(#sk-air)" mask="url(#sk-lit)"/></svg>`;
}
