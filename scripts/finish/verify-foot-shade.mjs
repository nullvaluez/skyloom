/** The eyes of whoever is out get used to the shade (picture.used of image/skylight.js, FINISH_FOOT.shade): a pavement in it is grey and a roof brown, no longer blue and mauve; whoever sits in the aircraft sees what he always saw. */
import { check, imp } from './_physics-world.mjs';
import { SPELLED, lum, onScreen, words } from './_display.mjs';
import { outing } from './_foot-outing.mjs';

const { applySkylight, picture } = await imp('finish/image/skylight.js'), { frameData } = await imp('finish/image/frame-block.js'), { displayAt } = await imp('finish/image/display.js'), { FINISH_FOOT } = await imp('fly-constants.js');
check('the numbers here are the words of the shader', words === SPELLED, words);

const PAINT = { concrete: [168, 162, 150], asphalt: [92, 91, 90], 'white boards': [225, 223, 218], 'a brown roof': [107, 79, 78], 'a grey roof': [104, 100, 98] }, lin = (v) => (v / 255) ** 2.2;
const sunAt = (deg) => { const y = Math.sin((deg * Math.PI) / 180), x = Math.sqrt(1 - y * y); return { sunDir: [x, y, 0], keyDir: [x, Math.abs(y), 0], keyColor: [1, 0.9, 0.8], sun: deg > 0 ? 5.4 : 0.3, overcast: 0, night: Math.min(1, Math.max(0, (-2 - deg) / 10)), cityBounce: 0.5 }; };
/** A paint lying level in the shade, as the screen shows it. */
const shade = (deg, used) => {
  picture.used = used; const e = sunAt(deg); applySkylight(e, {}); const amb = [...frameData.amb], o = displayAt(deg, {}), u = used * (1 - e.night), cast = [o.shadeR + u * (1 - o.shadeR), 1, o.shadeB + u * (1 - o.shadeB)]; picture.used = 0;
  return { amb, of: (p) => onScreen(p.map((v, i) => lin(v) * amb[i]), o, { exposure: 1.7, cast, around: 0.15 }) };
};
const HOURS = [4, 7, 10, 15, 22, 35, 50], blue = (c) => c[2] / c[0], num = (v) => v.toFixed(2);

let worst = [0, ''], least = [9, ''], was = 0;
for (const deg of HOURS) for (const n of ['concrete', 'asphalt', 'white boards', 'a grey roof']) { const v = blue(shade(deg, FINISH_FOOT.shade).of(PAINT[n])); if (v > worst[0]) worst = [v, `${n} at ${deg} degrees`]; if (v < least[0]) least = [v, `${n} at ${deg} degrees`]; was = Math.max(was, blue(shade(deg, 0).of(PAINT[n]))); }
check('grey things in the shade are grey: blue over red as on photographs, 0.8 to 1.5', worst[0] < 1.5 && least[0] > 0.8, `${num(least[0])} (${least[1]}) to ${num(worst[0])} (${worst[1]}); from the aircraft up to ${num(was)}`);
const roofs = HOURS.map((deg) => shade(deg, FINISH_FOOT.shade).of(PAINT['a brown roof']));
check('a brown roof stays brown in it at every hour', roofs.every((c) => c[0] > 1.08 * c[2] && c[0] > c[1]), `red over blue ${num(Math.min(...roofs.map((c) => c[0] / c[2])))} at least; from the aircraft ${num(Math.min(...HOURS.map((deg) => { const c = shade(deg, 0).of(PAINT['a brown roof']); return c[0] / c[2]; })))}`);
check('it stays a little cooler than what the sun lights', HOURS.filter((d) => d < 20).every((deg) => blue(shade(deg, FINISH_FOOT.shade).of(PAINT['white boards'])) > 1.04));
check('and as deep as it was', HOURS.every((deg) => Math.abs(Math.log2(lum(shade(deg, FINISH_FOOT.shade).amb) / lum(shade(deg, 0).amb))) < 1e-6));
const night = shade(-13, 0).amb, nightUsed = shade(-13, 1).amb;
check('by night nothing changes', night.every((v, i) => v === nightUsed[i]));

// ---- one gets used to it, and forgets it again ----
const marks = {}, o = outing({ place: { x: -9249000, z: -4891500 }, land: () => 280, at: { agl: 600 }, sec: 90, script(q) {
  if (q.t > 0.5 && !q.jed) { q.jed = true; marks.before = picture.used; q.service.begin(); }
  if (q.foot.mode === 'sill' && q.foot.since > 1.5 && !q.gone) { q.gone = true; q.press('j'); q.leapt = q.t; }
  if (q.gone) marks.most = Math.max(marks.most ?? 0, Math.abs(picture.used - (q.last ?? picture.used))); q.last = picture.used;
  if (q.gone && marks.out === undefined && q.t > q.leapt + 7) { marks.out = picture.used; q.press('escape'); }
  if (marks.out !== undefined && !q.foot.on) { q.sat ??= q.t; if (q.t > q.sat + 14) { marks.after = picture.used; q.over = true; } }
} });
check('in the aircraft it is nought, seven seconds after the leap all but done, and nought again in the seat', marks.before === 0 && marks.out > 0.9 * FINISH_FOOT.shade && marks.after === 0, JSON.stringify(marks, (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));
check('no picture shows more than a hundredth of it', marks.most < 0.01, num(marks.most * 100) + ' hundredths');
o.service.dispose(); check('and whoever leaves the game leaves nothing behind', picture.used === 0);
