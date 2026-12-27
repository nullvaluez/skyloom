/** The eye of a landing (flight/camera/landing-rig.js), one key held from cruise to standstill, in node: does one see where one goes, is it one movement, does it end beside the aircraft. `table [types]` prints the picture at each moment. */
import { COURSE, D, RUNWAY, TYPES, check, imp, world } from './_physics-world.mjs';

const { PerspectiveCamera, Vector3, Quaternion } = await import('three');
const { airportPoint } = await imp('operations-airports.js');
const { createLanding } = await imp('finish/landing/service.js');
const { ChaseRig } = await imp('finish/flight/camera/chase-rig.js');
const { LandingRig } = await imp('finish/flight/camera/landing-rig.js');
const { ChaseCamera } = await imp('chase-camera.js');
const { registerCameraModel } = await imp('camera-framing.js');
const { aircraftFacts } = await imp('finish/aircraft/manifest.js');
const { outlineOf } = await imp('finish/flight/camera/outline.js');
const { renderView } = await imp('render-view.js');
const { mercatorScale } = await imp('coords.js');
const { fromScene } = await imp('finish/flight/camera/true-frame.js');
const { getTrueScaleK, setTrueScaleK, installTrueScaleCamera } = await imp('true-scale.js');

const v = new Vector3();
const q = new Quaternion();
/** Films a landing with Space held; sees one picture: half heights from the middle, x right, y up. */
export function film(type, { aspect = 32 / 9, out = 6500, high = 380, sec = 200, keys = () => ({ brake: 1 }), after = 24, side = 0, turn = 0, wind, landing = true, circuit = false, each } = {}) {
  const sim = world(type, { wind });
  const { flight: f, runtime, state: s } = sim;
  runtime.input = { speedPreset: 'cruise' };
  runtime.landing = createLanding({ runtime });
  const p = airportPoint(RUNWAY, (RUNWAY.thresholdA || 0) - out, side);
  f.pos.set(p.x, RUNWAY.a.elevation + high, p.z);
  Object.assign(f, { heading: COURSE + turn / D, pitch: 0, bank: 0, speed: f.cfg.speeds.cruise });
  const { spanM: width, heightM: height, lengthM: length } = aircraftFacts(type);
  registerCameraModel(f, { width, height, length });
  const rig = new ChaseRig(new ChaseCamera(true));
  rig.state = s;
  rig.around = { near: Infinity, groundAt: (x, z) => sim.terrain(x, z), freeLine: () => 1 };
  if (landing) {
    rig.landing = new LandingRig(runtime);
    rig.shake.gives = true;
  }
  const camera = new PerspectiveCamera(55, aspect, 1, 1e6);
  installTrueScaleCamera(camera);
  const r = { type, rows: [], worst: { eye: 0, turn: 0, lens: 0 }, hidden: 0, seen: 0, lost: false, px: {} };
  const last = { eye: new Vector3(), q: new Quaternion(), fov: 0, on: false };
  let stood = null;
  let heard = 0;
  let nose = true;
  for (let i = 0; i < sec * 60; i++) {
    const off = circuit && stood != null && sim.t > stood + 15; // Shift, from beside the aircraft
    sim.frame(off ? { speedPreset: r.up && sim.t > r.up + 2 ? 'cruise' : 'boost', boost: !(r.up && sim.t > r.up + 2), powerPreset: r.off ? null : 2 } : { speedPreset: runtime.input.speedPreset, ...keys(sim.t, runtime.landing, sim) });
    if (off) r.off ??= sim.t;
    // The thump: what the flight service tells the camera of the wheels.
    s.events.length = 0;
    for (; heard < sim.events.length; heard++) if (sim.events[heard].type === 'touchdown') s.events.push(sim.events[heard]);
    const [left, right, third] = s.wheels;
    if (third.on && !nose && (left.on || right.on) && s.tas > 8) s.events.push({ type: 'nose-down', sink: Math.min(3, Math.abs(s.qr * third.body.z)) });
    nose = third.on || !(left.on || right.on);
    const k = mercatorScale(f.latDeg);
    setTrueScaleK(k);
    rig.update(1 / 60, renderView(f), camera, { active: false, dx: 0, dy: 0 }, k, null, false);
    const L = runtime.landing;
    fromScene(camera.quaternion, getTrueScaleK(), q);
    const eye = new Vector3((camera.position.x - s.pos.x) / k, camera.position.y - s.pos.y, (camera.position.z - s.pos.z) / k);
    const t = Math.tan((camera.fov / 2) / D);
    const inv = q.clone().invert();
    const see = (x, y, z) => { v.set(x, y, z).sub(eye).applyQuaternion(inv); return v.z < -0.5 ? { x: v.x / -v.z / t, y: v.y / -v.z / t } : null; };
    const there = (m) => see((m.x - s.pos.x) / k, m.y - s.pos.y, (m.z - s.pos.z) / k);
    const row = { t: sim.t, phase: L.phase, d: L.touch.along - L.along, h: L.height, kt: f.speed * 1.944, L: eye.length(), over: Math.asin(eye.y / eye.length()) * D, fov: camera.fov, eyeH: s.agl + eye.y, w: rig.landing?.w.x ?? 0, body: see(0, 0, 0), horizon: (() => { const h = new Vector3(0, 0, -1).applyQuaternion(q); return Math.tan(-Math.asin(h.y)) / t; })() };
    row.touch = there(L.touch);
    row.chute = rig.landing?.open.x ?? 0;
    row.cloth = L.canopy?.on ? there(L.canopy) : null;
    row.under = row.cloth ? there({ ...L.canopy, y: Math.max(L.canopy.y - L.canopy.r, s.pos.y - s.agl) })?.y : 0;
    row.stop = there(L.stop);
    const ends = outlineOf(type).flatMap(([x, y, z]) => [[x, y, z], [-x, y, z]]).map((e) => { const a = new Vector3(...e).applyQuaternion(s.q); return see(a.x, a.y, a.z); }).filter(Boolean);
    row.top = Math.max(...ends.map((e) => e.y));
    row.low = Math.min(...ends.map((e) => e.y));
    row.side = Math.max(...ends.map((e) => Math.abs(e.x))) / aspect;
    if (last.on && sim.t > 1) {
      const step = eye.distanceTo(last.eye) / Math.max(12, 0.5 * eye.length());
      if (step > r.worst.eye) Object.assign(r.worst, { eye: step, at: `${L.phase} ${sim.t.toFixed(1)}` });
      const a = 2 * Math.acos(Math.min(1, Math.abs(q.dot(last.q)))) * D;
      if (a > r.worst.turn) Object.assign(r.worst, { turn: a, when: `${L.phase} ${sim.t.toFixed(1)}` });
      const lens = Math.abs(camera.fov - last.fov);
      if (lens > r.worst.lens) Object.assign(r.worst, { lens, lensAt: `${L.phase} ${sim.t.toFixed(1)}` });
    }
    // From picture to picture, in lines of a picture 1440 high: how much the way of the eye and the turn of the view change.
    const gone = eye.clone().sub(last.eye);
    const sign = Math.sign(q.dot(last.q)) || 1;
    const turned = 4 * Math.asin(Math.min(1, 0.5 * Math.hypot(sign * q.x - last.q.x, sign * q.y - last.q.y, sign * q.z - last.q.z, sign * q.w - last.q.w)));
    const px = 720 / t;
    if (last.gone && sim.t > 1) {
      if (L.phase === 'roll') r.rolls ??= sim.t;
      const when = row.cloth && row.chute < 0.6 ? 'chute' : r.off ? (sim.t < r.off + 4 ? 'Shift' : 'up') : r.rolls ? (sim.t < r.rolls + 0.4 ? 'touch' : 'roll') : 'air';
      r.px[when] = Math.max(r.px[when] ?? 0, (gone.distanceTo(last.gone) / eye.length()) * px, Math.abs(turned - last.turned) * px);
    }
    Object.assign(last, { on: true, fov: camera.fov, gone, turned });
    last.eye.copy(eye);
    last.q.copy(q);
    r.lost ||= !Number.isFinite(eye.x + q.x + camera.fov) || row.eyeH < 1;
    if ((L.phase === 'approach' || L.phase === 'flare') && row.w > 0.95 && row.d > 45) {
      r.seen++;
      if (!row.touch || row.touch.y < row.top || Math.abs(row.touch.y) > 0.97 || Math.abs(row.touch.x) > 0.9 * aspect) r.hidden++;
    }
    r.rows.push(row);
    each?.(sim, L, rig, row);
    if (L.phase === 'stopped') stood ??= sim.t;
    if (r.off && f.agl > 60) r.up ??= sim.t;
    if (r.up ? sim.t > r.up + 9 : stood != null && sim.t > stood + (circuit ? 90 : after)) break;
  }
  r.stood = stood;
  return r;
}
const num = (x, n = 2) => (x == null || !Number.isFinite(x) ? '-' : x.toFixed(n));
if (process.argv[2] === 'table') {
  for (const type of (process.argv[3] ?? 'fighter,airliner,b777').split(',')) for (const aspect of (process.argv[4] ?? '3.556').split(',').map(Number)) {
    const r = film(type, { aspect });
    const at = [];
    const pick = (name, f) => { const row = r.rows.find(f); if (row) at.push([name, row]); };
    pick('start', () => true);
    pick('taken +1', (x) => x.w > 0.3);
    for (const d of [4000, 2500, 1500, 900, 500, 250, 120, 50]) pick(`${d} m`, (x) => x.phase !== 'none' && x.phase !== 'offer' && x.d < d);
    const down = r.rows.find((x) => x.phase === 'roll')?.t;
    if (down) for (const a of [0, 0.3, 0.6, 1, 2, 4, 8, 14]) pick(`down +${a}`, (x) => x.t >= down + a);
    if (r.stood) for (const a of [0, 0.3, 0.7, 2, 6, 10, 16, 23]) pick(`stands +${a}`, (x) => x.t >= r.stood + a);
    console.log(`\n${type} ${num(aspect)}  touch hidden ${r.hidden} of ${r.seen} pictures, worst eye ${num(r.worst.eye, 3)} (${r.worst.at}) turn ${num(r.worst.turn)} deg (${r.worst.when}) lens ${num(r.worst.lens)}${r.lost ? ' LOST' : ''}`);
    console.log('moment        kt    h     w    dist  over  eyeH  fov   horiz body(x,y)      top   low   side  touch(x,y)    stop(x,y)');
    for (const [name, x] of at) console.log(name.padEnd(12), num(x.kt, 0).padStart(4), num(x.h, 0).padStart(4), num(x.w).padStart(6), num(x.L, 0).padStart(5), num(x.over, 1).padStart(5), num(x.eyeH, 1).padStart(6), num(x.fov, 1).padStart(5), num(x.horizon).padStart(6), `${num(x.body?.x)},${num(x.body?.y)}`.padStart(12), num(x.top).padStart(6), num(x.low).padStart(6), num(x.side).padStart(5), `${num(x.touch?.x)},${num(x.touch?.y)}`.padStart(13), `${num(x.stop?.x)},${num(x.stop?.y)}`.padStart(13));
  }
} else {
  // A brake parachute hangs where the eye was: both the cloth and the aircraft belong in the picture, the runway ahead too.
  for (const type of ['fighter', 'bane'].filter((t) => !process.argv[2] || process.argv[2].includes(t))) for (const aspect of [32 / 9, 16 / 9]) {
    const hang = type === 'bane' ? 37 : 24;
    const r0 = {};
    const r = film(type, { aspect, out: 2600, high: 170, after: 1, keys: (t, L, { flight: f, state: s }) => {
      const on = L.phase === 'roll' && f.speed < 56 && f.speed > 8 ? 1 : 0;
      if (!on && L.canopy?.on && (r0.left ??= t) > t - 1.9) return { brake: 1 }; // let go: it lies where it was
      L.canopy = { on, x: s.pos.x - Math.sin(s.heading) * hang * s.k, y: s.pos.y + 1.5, z: s.pos.z + Math.cos(s.heading) * hang * s.k, r: type === 'bane' ? 4.7 : 2.8 };
      return { brake: 1 };
    } });
    const open = r.rows.filter((x) => x.cloth && x.chute > 0.97 && x.t < (r0.left ?? Infinity)); // let go it may sink out of the picture
    const ok = open.length > 60 && open.every((x) => Math.abs(x.cloth.x) < 0.85 * aspect && Math.abs(x.cloth.y) < 0.9 && x.under > -0.86 && x.side < 0.8 && Math.sign(x.cloth.x) !== Math.sign(x.body.x)) && r.worst.eye < 0.05 && r.worst.turn < 1.4;
    check(`${aspect > 2 ? '32:9' : '16:9'} ${type}: the parachute and the aircraft in one picture`, ok, open.length ? `cloth at ${open.at(-1).cloth.x.toFixed(2)}, its edge not under ${Math.min(...open.map((x) => x.under)).toFixed(2)}, aircraft at ${open.at(-1).body.x.toFixed(2)} of ${aspect.toFixed(2)} half heights, ${r.worst.eye.toFixed(3)} (${r.worst.at}) and ${r.worst.turn.toFixed(2)} degrees a picture at most, ${r.px.chute.toFixed(1)} lines when it opens` : 'never seen');
  }
  // The camera of today for the same landing: what was wrong must show here.
  const before = film('fighter', { landing: false, after: 2 });
  const aside = Math.max(...before.rows.filter((x) => x.phase === 'approach' && x.d < 900).map((x) => Math.abs(x.body.x)));
  // Concorde comes in with its nose so high that the needle of it hides one metre of the forty-five.
  check('the camera before: on final the aircraft stands beside the runway', aside > 0.3, `${aside.toFixed(2)} half heights`);
  const types = process.argv[2] ? process.argv[2].split(',') : TYPES.filter((t) => t !== 'glider');
  {
    // Landing, standstill and take-off are one film.
    const all = types.map((t) => film(t, { circuit: true, out: 2600, high: 170 }));
    const wrong = all.filter((r) => !r.up || r.lost || r.worst.eye > 0.04 || r.worst.turn > 1.2 || r.worst.lens > 0.7 || r.rows.some((x) => x.t > r.off + 3 && x.w > 0.9 && (x.low < -1.03 || Math.abs(x.body.x) > 0.15)) || r.rows.at(-1).w > 0.05);
    const steps = (list) => { const o = {}; for (const r of list) for (const [k, v] of Object.entries(r.px)) if (!(o[k]?.[0] > v)) o[k] = [v, r.type]; return o; };
    const px = steps(all);
    const hard = Object.entries(px).filter(([k, [v]]) => v > (k === 'touch' || k === 'roll' ? 6 : 3.2));
    check('no step from one picture to the next, in lines of 1440', !hard.length, Object.entries(px).map(([k, [v, t]]) => `${k} ${v.toFixed(1)} (${t})`).join(', '));
    check('landing, standstill, off again, back in the chase: one movement', !wrong.length, wrong.length ? wrong.map((r) => `${r.type} up ${!!r.up} eye ${r.worst.eye.toFixed(3)} (${r.worst.at}) turn ${r.worst.turn.toFixed(2)} (${r.worst.when}) lens ${r.worst.lens.toFixed(2)} (${r.worst.lensAt}) low ${Math.min(...r.rows.filter((x) => x.t > r.off + 3 && x.w > 0.9).map((x) => x.low)).toFixed(2)} w ${r.rows.at(-1).w.toFixed(2)}`).join('; ') : `${all.length} types, ${Math.max(...all.map((r) => r.worst.eye)).toFixed(3)} of the distance and ${Math.max(...all.map((r) => r.worst.turn)).toFixed(2)} degrees a picture at most`);
  }
  {
    // Twenty-five knots across, and a start half a kilometre beside the line and fifteen degrees off it: the runway stays upright, the way over to it is one calm movement.
    const all = types.flatMap((t) => [film(t, { wind: [25, 0], out: 2600, high: 170, after: 1 }), film(t, { side: 500, turn: -15, out: 6000, high: 360, after: 1 })]);
    const wrong = all.filter((r) => r.stood == null || r.lost || r.worst.eye > 0.03 || r.worst.turn > 0.7 || r.rows.some((x) => x.w > 0.98 && ['approach', 'flare', 'roll'].includes(x.phase) && (Math.abs(x.body.x) > 0.3 || x.low < -1.03 || x.side > 0.9)) || r.hidden > (r.type === 'concorde' ? 0.25 : 0.15) * r.seen);
    check('across the wind, and from beside the line', !wrong.length, wrong.length ? wrong.map((r) => `${r.type} stood ${r.stood != null} eye ${r.worst.eye.toFixed(3)} (${r.worst.at}) turn ${r.worst.turn.toFixed(2)} (${r.worst.when}) aside ${Math.max(...r.rows.filter((x) => x.w > 0.98 && x.body).map((x) => Math.abs(x.body.x))).toFixed(2)} low ${Math.min(...r.rows.filter((x) => x.w > 0.98).map((x) => x.low)).toFixed(2)} hidden ${r.hidden}/${r.seen}`).join('; ') : `${all.length} landings, view ${Math.max(...all.map((r) => r.worst.turn)).toFixed(2)} degrees a picture at most`);
  }
  for (const aspect of [32 / 9, 16 / 9]) {
    const all = types.map((t) => film(t, { aspect, out: ['prop', 'warbird-prop', 'skylark'].includes(t) ? 3000 : 6500, high: ['prop', 'warbird-prop', 'skylark'].includes(t) ? 190 : 380 }));
    const bad = (f) => all.filter(f).map((r) => r.type).join(' ');
    const line = (name, wrong, detail) => check(`${aspect > 2 ? '32:9' : '16:9'} ${name}`, !wrong, wrong || detail);
    const most = (f) => Math.max(...all.map(f));
    line('every type is filmed until it stands, the eye over the ground', bad((r) => r.stood == null || r.lost), `${all.length} types`);
    line('the place to touch down is seen until the last fifty metres', bad((r) => r.hidden > (r.type === 'concorde' ? 0.15 : 0.03) * r.seen), `hidden in ${(100 * most((r) => r.hidden / r.seen)).toFixed(1)} % of the pictures at most`);
    line('the aircraft stands on the line of the runway and is whole', bad((r) => r.rows.some((x) => x.w > 0.98 && !['none', 'offer', 'stopped'].includes(x.phase) && (Math.abs(x.body.x) > 0.12 || x.low < -1.02 || x.side > 0.9))), '');
    line('no jump: neither the eye nor the view nor the lens', bad((r) => r.worst.eye > 0.03 || r.worst.turn > 0.7 || r.worst.lens > 0.5), `${most((r) => r.worst.eye).toFixed(3)} of its distance, ${most((r) => r.worst.turn).toFixed(2)} and ${most((r) => r.worst.lens).toFixed(2)} degrees a picture`);
    line('it ends in front of the aircraft', bad((r) => { const x = r.rows.at(-1); return !(x.body && Math.abs(x.body.x) < 0.2 && x.eyeH < 25 && x.phase === 'stopped'); }), '');
  }
}
