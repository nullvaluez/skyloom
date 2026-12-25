/** FINISH_PHYSICS: the air against the formulas it is made from, and what it feels like at the default setting. */
import { D, check, imp, world } from './_physics-world.mjs';

const { Gusts, groundTurbulence, rollShare } = await imp('finish/physics/gusts.js');
const { SCALES, slopeOfAir, shelter } = await imp('finish/physics/relief-flow.js');
const { massOfSpan, vortexPair, decay } = await imp('finish/physics/wakes.js');
const { across, updraft } = await imp('finish/physics/thermals.js');
const { windFactor } = await imp('finish/physics/air-mass.js');
const rms = (a) => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);

// ---- Dryden spectra, MIL-F-8785C ---------------------------------------------------
{
  const [dt, V, sigma, L, b, flat] = [1 / 120, 150, 1.4, 200, 14, { sigma: 1.3, length: 1.8 }];
  const g = new Gusts(3);
  const n = 120 * 1800;
  const u = new Float64Array(n);
  const w = new Float64Array(n);
  const p = new Float64Array(n);
  for (let i = 0; i < n; i++) { g.step(dt, V, sigma, L, flat, b); u[i] = g.u; w[i] = g.w; p[i] = g.p; }
  const power = (x, f) => { // Welch, one frequency
    const m = Math.round(12 / f / dt);
    let sum = 0;
    let count = 0;
    let win = 0;
    for (let i = 0; i < m; i++) win += (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / m)) ** 2;
    for (let s = 0; s + m <= n; s += m >> 1, count++) {
      let re = 0;
      let im = 0;
      for (let i = 0; i < m; i++) { const h = x[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / m)); re += h * Math.cos(2 * Math.PI * f * i * dt); im += h * Math.sin(2 * Math.PI * f * i * dt); }
      sum += re * re + im * im;
    }
    return (2 * dt * sum) / (count * win);
  };
  const along = (f, s, l) => (4 * s * s * (l / V)) / (1 + (2 * Math.PI * f * (l / V)) ** 2);
  const side = (f, s, l) => { const o = (2 * Math.PI * f * (l / V)) ** 2; return (2 * s * s * (l / V) * (1 + 3 * o)) / (1 + o) ** 2; };
  const db = [0.2, 0.4, 0.8, 1.6, 3.2, 6.4].flatMap((f) => [10 * Math.log10(power(u, f) / along(f, sigma * flat.sigma, L * flat.length)), 10 * Math.log10(power(w, f) / side(f, sigma, L))]);
  check('gusts keep the Dryden spectra within 1.5 dB from 0.2 to 6 Hz', db.every((d) => Math.abs(d) < 1.5), `worst ${Math.max(...db.map(Math.abs)).toFixed(1)} dB`);
  check('and their strength: along, up and in roll within 5 %', [rms(u) / sigma / flat.sigma, rms(w) / sigma, rms(p) / sigma / rollShare(L, b)].every((k) => Math.abs(k - 1) < 0.05));
  const at = groundTurbulence(30, 10, { flat: {} });
  check('near the ground sigma is a tenth of the wind and the length is the height', Math.abs(at.sigma - 1) < 1e-9 && Math.abs(at.L - 30) < 1e-6);
}
// ---- wind over a ridge: h = H a2 / (a2 + x2) has an exact potential flow ------------------
{
  const errors = [150, 400, 1000, 2500].map((a) => {
    const H = 0.1 * a;
    const h = (x) => (H * a * a) / (x * x + a * a);
    let err = 0;
    let all = 0;
    for (let z = 20; z < 1200; z *= 1.6) for (let x = -3 * a; x <= 3 * a; x += a / 4) {
      const exact = (-2 * H * a * (a + z) * x) / ((a + z) ** 2 + x * x) ** 2;
      err += (slopeOfAir(SCALES.map((s) => h(x - s)), SCALES.map((s) => h(x + s)), z) - exact) ** 2;
      all += exact ** 2;
    }
    return Math.sqrt(err / all);
  });
  check('lift over a ridge follows the exact flow within 12 %', errors.every((e) => e < 0.12), errors.map((e) => `${(100 * e).toFixed(0)} %`).join(' '));
  const out = {};
  const cliff = SCALES.map((s) => (s >= 180 ? 900 : 0));
  check('no wake behind a gentle hill, a deep one below a cliff, none above it', shelter(SCALES.map((s) => 0.12 * s), 0, 5, out) === 0 && shelter(cliff, 0, 300, out) > 0.9 && shelter(cliff, 0, 1300, out) === 0);
}
// ---- wakes, thermals, wind with height ------------------------------------------------------
{
  const jumbo = vortexPair(massOfSpan(64.4), 64.4, 77, 1.225);
  check('a 747 on approach leaves 540 to 650 m2/s, sinking 1.6 to 2.2 m/s, gone after four minutes', jumbo.gamma > 540 && jumbo.gamma < 650 && jumbo.sink > 1.6 && jumbo.sink < 2.2 && decay(240, jumbo, 0.2) < 0.1, `${jumbo.gamma.toFixed(0)}, ${jumbo.sink.toFixed(2)}`);
  const o = updraft(0.4, 1500, {});
  let mean = 0;
  let area = 0;
  for (let r = 0.005; r < 1; r += 0.01) { mean += across(r) * r; area += r; }
  check('a thermal of a 1,500 m layer is 100 m in radius at 600 m and carries the mean of its model', Math.abs(o.radius - 101) < 3 && Math.abs((mean / area) * o.peak / o.mean - 1) < 0.12);
  check('wind doubles nearly to 600 m and is that of a jet stream at 10 km', windFactor(600, 0.15) > 1.7 && windFactor(600, 0.15) < 2 && windFactor(10500, 0.15) > 4 && windFactor(10500, 0.15) < 6);
}
// ---- the feel: what a pilot who touches nothing gets at the default setting ------------------------
const ride = (id, opts, h, sec = 90) => {
  const s = world(id, opts);
  s.final(20000, h);
  s.operations.gear = s.operations.flaps = 0;
  Object.assign(s.flight, { pitch: 0, speed: s.flight.cfg.speeds.cruise });
  const n = [];
  const y = s.flight.pos.y;
  let off = 0;
  for (let i = 0; i < sec * 60; i++) { s.frame(); if (i > 600) { n.push(s.core.n - 1); off = Math.max(off, Math.abs(s.flight.pos.y - y)); } }
  return { rms: rms(n), peak: Math.max(...n.map(Math.abs)), off };
};
{
  const calm = ride('fighter', { wind: [3, 3], sun: 0.4 }, 600);
  const windy = ride('fighter', { wind: [15, 15], sun: 0.4 }, 300);
  check('fair weather at 2,000 ft is silky in the Vector: under .035 g, and it keeps its height', calm.rms < 0.035 && calm.off < 12, `${calm.rms.toFixed(3)} g rms, peak ${calm.peak.toFixed(2)}, ${calm.off.toFixed(0)} m`);
  check('21 kt at 1,000 ft is felt and never rough: .03 to .2 g', windy.rms > 0.03 && windy.rms < 0.2 && windy.off < 20, `${windy.rms.toFixed(3)} g rms, peak ${windy.peak.toFixed(2)}, ${windy.off.toFixed(0)} m`);
}
{
  // 25 kt against a wall 900 m high, flown along its top edge: up in front of it, rough behind.
  const s = world('fighter', { wind: [25, 0] });
  const wall = (side) => {
    s.final(20000, 700);
    s.operations.gear = s.operations.flaps = 0;
    Object.assign(s.flight, { pitch: 0, speed: 160 });
    let lift = 0;
    let rough = 0;
    for (let i = 0; i < 900; i++) { s.frame(); if (i > 300) { lift += s.world.air.at.ridge / 600; rough += s.world.air.at.sigma / 600; } }
    return { lift, rough, side };
  };
  const k = 1 / Math.cos(40.6 / D);
  const start = s.final(20000, 700).flight.pos.clone();
  const course = s.flight.heading;
  let shift = 0;
  // Ground right of the track (downwind) or left of it stands 900 m high.
  s.world.ground.forget();
  const right = (x, z) => ((x - start.x) * Math.cos(course) + (z - start.z) * Math.sin(course)) / k;
  s.terrain = (x, z) => (right(x, z) * shift > 90 ? 900 : 0);
  shift = 1;
  const front = wall('front');
  shift = -1;
  const lee = wall('lee');
  check('25 kt on a cliff: rising air in front of it, a tumbling lee behind', front.lift > 2 && lee.rough > 2.5 * front.rough && lee.rough < 3.6, `${front.lift.toFixed(1)} m/s up, sigma ${front.rough.toFixed(1)} against ${lee.rough.toFixed(1)}`);
}
