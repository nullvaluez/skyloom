/** FINISH LINE, COCKPIT: lamps, lit pages, glass and the pilot's body. What a cabin does by night, against the sun and under load, in numbers. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BufferGeometry, Matrix4, Quaternion } from 'three';
register('../_node-resolve.mjs', import.meta.url);
const root = path.resolve(import.meta.dirname, '../..'), lib = path.join(root, 'lib/fly/finish');
const load = (f) => import(pathToFileURL(path.join(lib, f)));
const { FIT, lampAt, lipOf } = await load('cockpit/interior.js'), { CityRing, LAMPS, rowOf } = await load('cockpit/night.js'), { panesOf } = await load('cockpit/panes.js'), { unpackInterior } = await load('cockpit/unpack.js');
const { CanopyGlass, HALO } = await load('cockpit/glass.js'), { PilotBody } = await load('cockpit/body.js'), { MODELLED, SEATS } = await load('cockpit/seats.js'), { createCabinLight, openShade, withoutLamps } = await load('cockpit/light.js');
const { isSecond } = await load('cockpit/assets.js'), { hairOf } = await load('cockpit/hair.js');
const text = (f) => readFileSync(path.join(lib, f), 'utf8').replace(/\r\n/g, '\n');
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `: ${detail}` : ''}`); };
const D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Every cabin has lamps of its own colour, and a deck a soft one overhead.
const cabins = Object.keys(FIT).flatMap((id) => (existsSync(path.join(root, 'public/finish/cockpit', `${id}2.bin`)) ? [id, `${id}2`] : [id])), decks = Object.entries(MODELLED).filter(([seat]) => SEATS[seat]?.shell === 'deck').map(([, id]) => id);
const wrong = cabins.filter((id) => { const l = rowOf(LAMPS, id); return !l || [l.ink, l.lamp].some((c) => Math.max(...c) < 0.6 || Math.max(...c) > 1.001 || Math.min(...c) < 0); });
check('every cabin has legends and lamps in a colour of its own', wrong.length === 0, wrong.join() || cabins.join());
check('a deck has a soft lamp overhead', decks.length > 4 && decks.every((id) => rowOf(LAMPS, id).dome > 0), decks.join());

// The lit pages stand where the model has them: in front of the eye, turned to it, under the lip that keeps them out of the windscreen.
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a.reduce((s, x, k) => s + x * b[k], 0);
for (const id of cabins) {
  const file = path.join(root, 'public/finish/cockpit', `${id}.bin`);
  if (!existsSync(file)) continue;
  const it = await unpackInterior(readFileSync(file)), panes = panesOf(it, rowOf(FIT, id).pages), eye = it.info.eye ?? [0, 0, 0], [height, place] = lipOf(rowOf(FIT, id), it.info);
  const low = panes.find((p) => !p.page.startsWith('mcp')); // the row of selectors stands in the lip itself
  const turned = panes.filter((p) => dot(cross(p.u, p.v), eye.map((x, k) => x - p.at[k])) > 0), large = panes[0] ? 2 * Math.hypot(...panes[0].u) : 0;
  check(`${id}: its pages are lamps, turned to the eye and under the lip`, panes.length > 0 && turned.length === panes.length && large > 0.04 && large < 0.8 && low?.at[1] < height && low.at[2] < place + 0.06, `${panes.length}, the largest ${(large * 100).toFixed(0)} cm wide, ${low?.page} at ${low?.at.map((x) => x.toFixed(2))}`);
}

// A town on the left lights what faces left, and no more in all than one that lies all round.
const ring = new CityRing(), level = new Quaternion(), ground = [1, 0.6, 0.3], lit = (fill) => { ring.steep.fill(0); ring.flat.fill(0); fill(); const l = createCabinLight(); ring.into(l, ground, level, 1); return l; };
const left = lit(() => { ring.steep[6] = ring.flat[6] = 1; }), round = lit(() => { ring.steep.fill(1); ring.flat.fill(1); });
check('a town on the left lights the left', left.Lx.x < -0.5 * left.L0.x && Math.abs(round.Lx.x) < 1e-6 && Math.abs(left.L0.x / round.L0.x - 1) < 0.25 && left.Ly.x < 0, `in all ${(left.L0.x / round.L0.x).toFixed(2)} of a town all round, aside ${left.Lx.x.toFixed(3)} of ${left.L0.x.toFixed(3)}`);

// Colour by lamplight: only an alpha below zero, which the cabin alone writes and only by night, changes anything in the display stage.
const shown = text('image/display.js'), seam = shown.match(/rodsSee=([^;]+);\s*\n\s*vec3 c=/)?.[1], glass = text('cockpit/glass.js');
const rods = (a) => new Function('here', 'clamp', `return ${seam.replace(/(\d)\.(?!\d)/g, '$1')};`)({ a }, clamp);
check('the display stage is as before wherever no cabin stands', !!seam && [0, 0.03, 0.5, 1, 1.7, 9].every((a) => rods(a) === 1) && rods(-1) === 0 && rods(-0.5) === 0.5 && (shown.match(/rodsSee/g) ?? []).length === 3, `rodsSee = ${seam}`);
check('and the rebuilt picture comes with an alpha of one, the cabin writes only by night', /oColor=vec4\(c,1\.\);/.test(text('image/native.js')) && /if \(night > 0\) \{[^\n]*uNight\.value = night;/.test(glass) && /vec4\(0\., 0\., 0\., -uNight\)/.test(glass));

// The sun on the glass: fine hairs within some twelve degrees of it, dust that never lies over the land.
const near = (deg) => { const s = Math.cos(deg * D); return { hair: HALO.deep * s ** HALO.wide + HALO.close * s ** HALO.near, veil: HALO.veil * s ** HALO.haze }; };
const [h2, h6, h12, h20] = [2, 6, 12, 20].map(near);
check('hair scratches wake up close to the sun and nowhere else', h2.hair > 0.06 && h6.hair < 0.3 * h2.hair && h12.hair < 0.01 * h2.hair && h20.hair < 1e-6, [h2, h6, h12].map((h) => h.hair.toFixed(4)).join(', at 2, 6, 12 degrees ').replace(/^/, 'share of the sun '));
check('dust is a breath of light, not a veil', near(0).veil < 0.004 && h12.veil < 0.0006 && h20.veil < 2e-5, `${near(0).veil.toFixed(4)}, at 12 degrees ${h12.veil.toFixed(5)}`);
// What the pane gives back of the cabin: low beside the panel, nothing ahead and nothing above the eyes.
const [, a, b, c, d] = glass.match(/float beside\(vec3 p\) \{[^\n]*smoothstep\(([-.\d]+), ([-.\d]+), p\.y - uLip\.z\) \* smoothstep\(([-.\d]+), ([-.\d]+),/)?.map(Number) ?? [];
const beside = (az, el, r = 0.7) => smoothstep(a, b, r * Math.sin(el * D)) * smoothstep(c, d, Math.abs(Math.sin(az * D)));
check('the canopy is clear ahead and overhead', beside(0, -8) === 0 && beside(20, 0) === 0 && beside(45, 5) === 0 && beside(70, 20) === 0 && beside(45, -8) > 0.6, `low beside the panel ${beside(45, -8).toFixed(2)}, at the horizon there ${beside(45, 0).toFixed(2)}`);

// The pilot's head: the same at every frame rate, never past nine degrees, never a jump, at rest again within a second.
const lag = (x, to, k, dt) => x + (to - x) * (1 - Math.exp(-k * dt));
const base = () => ({ dt: 0, t: 0, n: 1, ny: 0, ax: 0, p: 0, buffet: 0, transonic: 0, reheat: 0, turb: 0, race: 0, wake: 0, grounded: false, wheels: [{ on: false, spin: 0 }, { on: false, spin: 0 }], tas: 180, surface: 'asphalt', surf: { gear: 0 }, ride: { load: 0 }, events: [] });
function fly(fps, seconds, plan, marks) {
  const dt = 1 / fps, s = base(), pilot = new PilotBody(), at = [], rate = { x: 0, y: 0, z: 0 };
  let bank = 0, n = 1, roll = 0, step = 0, was = null;
  for (let i = 0; i < seconds * fps; i++) {
    const t = i * dt, w = plan(t, dt) ?? {};
    s.dt = dt; s.t = t; s.events = w.events ?? []; s.p = lag(s.p, w.p ?? 0, 6, dt); bank += s.p * dt; n = lag(n, w.n ?? 1, 4, dt); s.n = n; s.ax = lag(s.ax, w.ax ?? 0, 5, dt); rate.x = (9.81 * (n - Math.cos(bank))) / s.tas;
    pilot.step(s, dt, { rate, right: Math.sin(bank) });
    roll = Math.max(roll, Math.abs(pilot.roll) / D);
    const here = [pilot.x, pilot.y, pilot.z];
    if (was) step = Math.max(step, Math.hypot(...here.map((x, k) => x - was[k])) * (fps / 60));
    was = here;
    if (marks.some((m) => Math.abs(t - m) < dt / 2 + 1e-9)) at.push([...here, pilot.pitch, pilot.yaw, pilot.roll]);
  }
  return { at, roll, step, end: Math.hypot(pilot.x, pilot.y, pilot.z), lean: Math.abs(pilot.roll) / D };
}
const turn = (t) => ({ p: t > 1 && t < 1.6 ? 2.2 : t > 6 && t < 6.6 ? -2.2 : 0, n: t > 1.4 && t < 6.1 ? 5 : 1 }), down = (t, dt) => ({ events: t <= 1 && t + dt > 1 ? [{ type: 'touchdown', sink: 1.6 }] : [], ax: t > 2.5 ? -0.35 : 0 });
const marks = [1.3, 1.6, 2, 3, 5, 6.4, 7], flights = [30, 60, 144].map((fps) => fly(fps, 9, turn, marks)), apart = Math.max(...[0, 2].flatMap((k) => flights[k].at.flatMap((q, i) => q.map((x, j) => Math.abs(x - flights[1].at[i][j]) / (j < 3 ? 0.03 : 9 * D)))));
check('a turn moves the head alike at 30, 60 and 144 pictures a second', flights.every((f) => f.at.length === marks.length) && apart < 0.12, `worst ${(apart * 100).toFixed(1)} % of its way`);
const hard = fly(60, 7, (t) => ({ p: t < 1 ? 0 : t < 1.5 ? 4.2 : t < 2.5 ? -4.2 : t < 3.5 ? 4.2 : t < 4 ? -4.2 : 0, n: t > 1 && t < 4 ? 6 : 1 }), []), land = fly(60, 6, down, []);
check('the head never leans past nine degrees and stands level again', Math.max(...flights.map((f) => f.roll), hard.roll) <= 9 && flights[1].roll > 4 && flights[1].lean < 1.2, `turn ${flights[1].roll.toFixed(1)}, reversals ${hard.roll.toFixed(1)}, afterwards ${flights[1].lean.toFixed(1)}`);
check('it is never in another place at once', Math.max(flights[1].step, hard.step, land.step) < 0.0045 && flights[1].end < 0.006, `largest step ${(Math.max(flights[1].step, hard.step, land.step) * 1000).toFixed(1)} mm a picture at 60, at rest ${(flights[1].end * 1000).toFixed(1)} mm off`);

// While the game is held, the flight state's time stands still and so must the head: a blow half a second old would never die away.
const held = new Function('s', 'dt', `return ${text('flight/camera/seat-rig.js').match(/this\.pilot\.step\(s, ([^{]+), \{/)[1]};`);
{
  const s = base(), pilot = new PilotBody(), rate = { x: 0, y: 0, z: 0 }; let low = 9, high = -9;
  s.dt = 1 / 60; s.events = [{ type: 'touchdown', sink: 2 }]; pilot.step(s, held(s, 1 / 60), { rate, right: 0 }); s.events = [];
  pilot.step(s, held(s, 1 / 60), { rate, right: 0 }); s.dt = 0;
  for (let i = 0; i < 180; i++) { pilot.step(s, held(s, 1 / 60), { rate, right: 0 }); low = Math.min(low, pilot.y); high = Math.max(high, pilot.y); }
  check('in a pause the cabin stands still', high - low < 1e-6, `${((high - low) * 1000).toFixed(2)} mm in three seconds after a touchdown`);
}
// The glider's cabin has no lamps: it keeps the night it had before the others got theirs.
const night = { light: { sunDir: [0, -0.4, 0], sun: [0, 0, 0], sky: [0.039, 0.07, 0.163], ground: [0.108, 0.058, 0.045], horizon: [0.016, 0.013, 0.021] }, air: { sunEye: 1 } };
const bright = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], bare = openShade(night, 2.9), eased = withoutLamps(openShade(night, 2.9));
check('a cabin without lamps is not left in the dark', bright(eased.up) * eased.lift > 2.5 * bright(bare.up) * bare.lift && bright(eased.down) * eased.lift > 12 * bright(bare.down) * bare.lift && /withoutLamps\(openShade\(/.test(readFileSync(path.join(root, 'components/fly/PilotInterior.jsx'), 'utf8')), `${(eased.lift * bright(eased.up)).toFixed(2)} from above, ${(eased.lift * bright(eased.down)).toFixed(2)} from below`);
// Under the lip of the glareshield lies its shade: the soft lamp overhead lights a display only where nothing of the model stands before it.
const meets = ({ info, arrays: { position }, index }, from, way, far) => {
  const P = (i) => [0, 1, 2].map((k) => info.centre[k] + (position[i * 4 + k] / 32767) * info.half[k]);
  for (let t = 0; t < info.opaque; t += 3) {
    const [a, b, c] = [P(index[t]), P(index[t + 1]), P(index[t + 2])], e = b.map((x, k) => x - a[k]), g = c.map((x, k) => x - a[k]), h = cross(way, g), det = dot(e, h);
    if (Math.abs(det) < 1e-12) continue;
    const s = from.map((x, k) => x - a[k]), u = dot(s, h) / det, q = cross(s, e), w = dot(way, q) / det, at = dot(g, q) / det;
    if (u >= 0 && w >= 0 && u + w <= 1 && at > 0.004 && at < far) return true;
  }
  return false;
};
for (const id of cabins.filter((n) => rowOf(LAMPS, n).dome > 0.05)) {
  const file = path.join(root, 'public/finish/cockpit', `${id}.bin`);
  if (!existsSync(file)) continue;
  const it = await unpackInterior(readFileSync(file)), lip = lipOf(rowOf(FIT, id), it.info), page = panesOf(it, rowOf(FIT, id).pages).find((p) => p.at[1] < -0.24), lamp = [0, 0.36, -0.06];
  if (!page) continue;
  const to = lamp.map((x, k) => x - page.at[k]), long = Math.hypot(...to), past = page.at[1] < lip[0] ? smoothstep(lip[1] - 0.06, lip[1] + 0.10, page.at[2] + ((lip[0] - page.at[1]) * to[2]) / long / Math.max(to[1] / long, 0.05)) : 1;
  const covered = meets(it, page.at, to.map((x) => x / long), long - 0.1); // the roof it hangs in does not count
  check(`${id}: the lamp overhead does not shine through the glareshield`, covered ? past < 0.35 : past > 0.35, `${past.toFixed(2)} of it on ${page.page}, ${covered ? 'in the shade' : 'free'} in the model`);
}
// What is drawn in the first picture has been linked before, by day and by night; the hairs are cut in slices.
{
  const drawn = [], linked = new Set(), known = new Map(), heard = {}; let turns = 0, asked = null;
  const any = new Proxy({}, { get: (_, k) => (k === 'isContextLost' ? () => false : () => null) });
  const gl = { capabilities: { reversedDepthBuffer: true }, domElement: { addEventListener(name, f) { (heard[name] ??= []).push(f); }, removeEventListener() {} }, autoClear: true, extensions: { has: () => true }, getContext: () => any,
    compile(scene) { const all = new Set(); scene.traverse((o) => o.material && all.add(o.material)); for (const m of all) { if (m.name === 'canopy-hair') asked ??= turns; known.set(m, { currentProgram: { isReady: () => linked.has(m.name) } }); } return all; },
    properties: { get: (m) => known.get(m) }, state: new Proxy({}, { get: () => new Proxy(() => {}, { get: () => () => {} }) }), getRenderTarget: () => null, setRenderTarget() {}, getClearAlpha: () => 0, setClearAlpha() {}, clear() {}, getClearColor() {}, setClearColor() {},
    render(scene) { scene.traverse((o) => { if (o.material && !linked.has(o.material.name)) drawn.push(o.material.name); }); } };
  const canopy = new CanopyGlass(new BufferGeometry(), {}, null, true, 24), waits = text('cockpit/interior.js').match(/this\.canopy \? \[(this\.canopy\.scenes[^\n]*?)\] : \[\]/)[1];
  for (const [, i] of waits.matchAll(/scenes\[(\d)\]/g)) linked.add(canopy.materials[i].name);
  for (const n of [0, 1]) canopy.draw(gl, { width: 5120, height: 1440, texture: null }, new Matrix4(), { lift: 1, night: n });
  check('nothing of the canopy is drawn before it has linked', drawn.length === 0, drawn.join() || [...linked].join());
  const count = setInterval(() => { turns++; }, 0), first = hairOf(gl); first.catch(() => {});
  for (let i = 0; i < 4000 && asked === null; i++) await new Promise((go) => { setTimeout(go, 2); });
  clearInterval(count);
  check('the hair scratches are cut in slices', asked > 5, `${asked} turns of the clock in between`);
  for (const f of heard.webglcontextlost ?? []) f(); const again_ = hairOf(gl); again_.catch(() => {});
  check('and are drawn again after a lost context', again_ !== first && /restored = \(\) => \{ live\?\.canopy\?\.comb\(gl\);/.test(readFileSync(path.join(root, 'components/fly/finish/cockpit/CockpitView.jsx'), 'utf8')));
}
// The arms have weight and the hands fly: late, one swing, then still; never in another place at once, alike at every frame rate.
if (existsSync(path.join(root, 'public/finish/cockpit/vector2.bin'))) {
  const { Flyer, Hands } = await load('cockpit/hands.js'), { info } = await unpackInterior(readFileSync(path.join(root, 'public/finish/cockpit/vector2.bin'))), names = Object.keys(info.parts), ramp = (a, b, t) => clamp((t - a) / (b - a), 0, 1);
  const run = (fps) => {
    const hands = Hands.of(info, names), flyer = new Flyer(), M = names.map(() => new Matrix4()), out = { x: 0, y: 0, spool: 0 }, o = { at: [], step: 0, most: 0, end: 0, stick: [], rest: 0 }; let was = null, events = 0;
    for (let i = 0; i <= 9 * fps; i++) { // a hard turn from 1 to 4 s, wheels on the runway at 6 s
      const t = i / fps, dt = 1 / fps, on = ramp(1, 1.25, t) - ramp(4, 4.25, t), aileron = ramp(1, 1.05, t) - ramp(1.35, 1.45, t) - ramp(4, 4.05, t) + ramp(4.35, 4.45, t), land = !events && t >= 6;
      if (land) events++;
      const s = { n: 1 + 6 * on, ny: 0, ax: 0, p: 4 * aileron, buffet: 0, turb: 0, ride: { load: 0 }, surf: { aileron, elevator: 0.5 * on }, events: land ? [{ type: 'touchdown', sink: 2 }] : [] };
      flyer.fly({ stickX: t > 1 && t < 4 ? 1 : 0, stickY: 0, throttle: 0.6, burner: 0 }, s, dt, out);
      hands.step(dt, M, { throttle: new Matrix4(), stick: new Matrix4(), load: s.n, tremble: 0, share: 1, s, breath: 0 });
      const g = hands.right.give; if (was) o.step = Math.max(o.step, (Math.hypot(g.x - was[0], g.y - was[1], g.z - was[2]) * fps) / 60); was = g.toArray(); o.most = Math.max(o.most, g.length());
      if (Math.abs((t * 10) % 1) < 1e-6 || i % (fps / 10) === 0) { o.at.push(g.y); o.stick.push(out.x); }
      if (t > 5.4 && t < 6) o.rest = Math.max(o.rest, g.length()); if (t > 7.6) o.end = Math.max(o.end, g.length());
    }
    return o;
  };
  const runs = [30, 60, 120].map(run), [, r] = runs, far = Math.max(...r.at.map((y, i) => (i > 59 && i < 64 ? 0 : Math.max(...runs.map((q) => Math.abs(q.at[i] - y)))))); // the knock itself comes a picture earlier or later
  check('an arm sinks under a load, is knocked by the wheels and lies still again', Math.min(...r.at.slice(15, 40)) < -0.010 && Math.min(...r.at.slice(60, 66)) < -0.008 && r.most < 0.03 && r.rest < 0.002 && r.end < 0.0015, `deepest ${(1e3 * Math.min(...r.at.slice(15, 40))).toFixed(1)} mm in the turn, ${(1e3 * Math.min(...r.at.slice(60, 66))).toFixed(1)} on the wheels, ${(1e3 * r.end).toFixed(2)} at the end`);
  check('an arm is never in another place at once, alike at 30, 60 and 120 pictures a second', r.step < 0.0045 && far < 0.0025, `largest step ${(1e3 * r.step).toFixed(2)} mm, apart ${(1e3 * far).toFixed(2)} mm`);
  const lies = (bank) => { const hands = Hands.of(info, names), M = names.map(() => new Matrix4()), s = { n: 1, ny: 0, ax: 0, p: 0, bank, buffet: 0, turb: 0, ride: { load: 0 }, surf: {}, events: [] }; for (let i = 0; i < 180; i++) hands.step(1 / 60, M, { throttle: new Matrix4(), stick: new Matrix4(), load: 1, tremble: 0, share: 1, s }); const { elements: q } = M[names.indexOf('l-palm')], [x, y, z] = info.parts['l-index1'].at; return [q[0] * x + q[4] * y + q[8] * z + q[12] - x, hands.left.give.x]; }, [[r90, arm90], [l90]] = [lies(Math.PI / 2), lies(-Math.PI / 2)];
  check('on its side the aircraft lets the arm hang toward the lower wing, and the hand gives with it', arm90 > 0.008 && r90 > 0.0015 && r90 < 0.008 && l90 < -0.0015, `arm ${(1e3 * arm90).toFixed(1)} mm, hand ${(1e3 * r90).toFixed(1)} and ${(1e3 * l90).toFixed(1)} mm`);
  check('the hand on the stick leads the roll, lets go while the turn lasts, and stops it with the other side', Math.max(...r.stick.slice(10, 14)) > 0.7 && Math.abs(r.stick[30]) < 0.4 && Math.min(...r.stick.slice(40, 46)) < -0.5, `${r.stick.slice(9, 16).map((x) => x.toFixed(1)).join(' ')} .. ${r.stick[30].toFixed(2)} .. ${r.stick.slice(40, 46).map((x) => x.toFixed(1)).join(' ')}`);
}
// The hand beside the levers rides on them and the other one on stick or wheel: a captain has his throttles on the right.
{
  const { Hands } = await load('cockpit/hands.js'), wrong = [], stretched = []; let seen = 0;
  for (const id of cabins.filter((n) => n.endsWith('2'))) {
    const { info } = await unpackInterior(readFileSync(path.join(root, 'public/finish/cockpit', `${id}.bin`))), names = Object.keys(info.parts), hands = Hands.of(info, names); if (!hands) continue; seen++;
    const M = names.map(() => new Matrix4()), at = (side) => info.parts[`${side}-palm`].at[0], levers = Math.abs(at('r') - info.parts.throttle.at[0]) < Math.abs(at('l') - info.parts.throttle.at[0]) ? 'r' : 'l', other = levers === 'r' ? 'l' : 'r', moved = (side) => M[names.indexOf(`${side}-palm`)].elements[14];
    for (let i = 0; i < 60; i++) hands.step(1 / 60, M, { throttle: new Matrix4().makeTranslation(0, 0, -0.07), stick: new Matrix4(), load: 1, tremble: 0 });
    if (Math.abs(moved(levers) + 0.07) > 0.004 || Math.abs(moved(other)) > 0.004) wrong.push(`${id}: ${levers} ${moved(levers).toFixed(3)}, ${other} ${moved(other).toFixed(3)}`);
    const arm = names.indexOf(`${levers}-arm`), long = arm < 0 ? 1 : Math.cbrt(M[arm].determinant()); if (Math.abs(long - 1) > 0.14) stretched.push(`${id} ${long.toFixed(2)}`);
  }
  check('the hand beside the levers holds them, the other one flies', seen > 0 && wrong.length === 0, wrong.join('; ') || `${seen} cabins`);
  check('a pushed throttle takes the elbow along instead of stretching the sleeve', stretched.length === 0, stretched.join() || 'within 14 %');
}
// A file's name says which edition it is, so that its pictures are asked for beside its mesh.
const files = readdirSync(path.join(root, 'public/finish/cockpit')).filter((n) => n.endsWith('.bin') && n !== 'font.bin').map((n) => n.slice(0, -4)), odd = [], unlit = [];
for (const id of files) {
  const { info } = await unpackInterior(readFileSync(path.join(root, 'public/finish/cockpit', `${id}.bin`)));
  if (isSecond(id) !== (info.v === 2)) odd.push(id);
  for (const f of info.floods ?? []) if (![...lampAt(f), ...f.dir, f.wide].every(Number.isFinite) || lampAt(f)[3] > 0.1) unlit.push(`${id} ${f.name}`);
}
check('every lamp one can see is a place and a size in numbers', unlit.length === 0 && /set\(\.\.\.lampAt\(f\)\)/.test(text('cockpit/interior.js')), unlit.join());
check('the name of a file says which edition it is', odd.length === 0 && !/mesh\.then\(/.test(text('cockpit/assets.js')), odd.join() || files.join());
process.exit(bad ? 1 : 0);
