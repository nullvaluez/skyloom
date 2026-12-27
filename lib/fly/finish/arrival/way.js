/**
 * A jump: from anywhere to anywhere in one movement. fall.js hands over what it has (`o`), worker-text.js writes this function into the worker of
 * the jump alone; like that one it may use nothing from outside itself.
 *
 * From the map: the eye takes over the map's own view, draws back along the way to where one was, and one's own aircraft comes up from below before
 * the curve of the Earth. Without a map it bursts out of the cloud there. Then one flies the way itself, over the real Earth in this minute's light,
 * and the way is as long as the world needs: a spring draws one toward the place and never arrives (x), lower and slower, at last round it. As soon as
 * the world stands, the rest of the way goes in one swing, and the plunge of the fall begins (fall.js dive()).
 */
export function way(o) {
  const { run, cam, conf, clamp, mix, ease, wrap, RAD, EARTH_M, D0 } = o, { PI, sin, cos, asin, acos, atan2, exp, log, min, max, abs } = Math;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
  const ball = ({ lat, lon }) => [cos(lat * RAD) * cos(lon * RAD), cos(lat * RAD) * sin(lon * RAD), sin(lat * RAD)], place = (p) => ({ lat: asin(clamp(p[2], -1, 1)) / RAD, lon: atan2(p[1], p[0]) / RAD }), angle = (a, b) => acos(clamp(dot(a, b), -1, 1));
  const frame = (p) => { const lo = atan2(p[1], p[0]), la = asin(clamp(p[2], -1, 1)); return { east: [-sin(lo), cos(lo), 0], north: [-sin(la) * cos(lo), -sin(la) * sin(lo), cos(la)] }; };
  const dived = () => run.end?.x ?? 0; // how far the plunge has come: with it yesterday's photograph gives way to the ground of the game and to clouds that stand over it
  let j = null; const cards = new Map();
  const route = (x) => { const w = x * j.arc; return j.A.map((v, i) => v * cos(w) + j.C[i] * sin(w)); };
  /** From where the map looked to where one flies; opposite points go over the way's own middle. */
  const between = (a, b, k) => { const w = angle(a, b), s = sin(w); if (w < 1e-5) return b; if (s < 1e-3) return unit(a.map((v, i) => mix(v, b[i], k) + j.C[i] * sin(PI * k))); return a.map((v, i) => (v * sin((1 - k) * w) + b[i] * sin(k * w)) / s); };

  /** m: { from, to, view: the map's { lat, lon, high, tilt, nx, fov } or null, names: [{ name, x, lat, lon }] } */
  function start(m) {
    const A = ball(m.from), B = ball(m.to), arc = angle(A, B), f = frame(A), h = (m.from.heading ?? 0) * RAD, n = unit(cross(A, arc > 1e-4 ? B : f.north.map((v, i) => v * cos(h) + f.east[i] * sin(h)))), M = m.view ? ball(m.view) : A;
    j = { ...m, A, B, arc, n, C: cross(n, A), M, t: 0, x: 0, v: 0, P: m.view ? (m.air ? 1.6 : clamp(0.95 + 0.5 * angle(M, A), 1, 2.2)) : 0, T: m.air ? 5 : 7 + 1.5 * arc, w: 3.9 / (m.air ? 5 : 7 + 1.5 * arc), D: m.air ? 36 / 6371 : clamp(arc * 0.62 + 0.02, 0.045, 0.42), psi: null, fin: null, shown: new Map() };
    if (!m.view) { j.v = 0.4 * j.w; run.s = m.air ? high() + 0.06 : min(0.62, high() + 0.28); } else run.s = high(); step(0);
  }
  const high = () => log(j.D / D0) / log(o.D1() / D0);
  /** So high that the place, so far ahead, lies well this side of the edge of the Earth: its lights come up over it early, and one sinks as it comes near. */
  const over = (rest) => max(1 / cos(min(rest / 0.62, 1.15)) - 1, 0.5 * rest), /* and so high that the photographs, finer the nearer the place, are fine enough */ at = (up) => { let a = 0, b = 1; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (o.hang(m, o.above(m)).high > up) a = m; else b = m; } return a; };
  function step(dt) {
    j.t += dt; const { fin } = j;
    if (fin) { const q = min(1, (fin.t += dt) / fin.T), c = q * q * q, was = j.x; j.x = fin.x + fin.v * fin.T * (q - 6 * c + 8 * c * q - 3 * c * q * q) + (1 - fin.x) * (10 * c - 15 * c * q + 6 * c * q * q); if (dt) j.v = (j.x - was) / dt; }
    else if (j.t > j.P * 0.5) { j.T += (clamp((0.92 * j.t) / max(run.p * run.p, 0.04), j.air ? 5 : 7.5, 24) - j.T) * (1 - exp(-dt / 2.5)); j.w = 3.9 / j.T; /* as long as the world seems to need */ j.v += (j.w * j.w * (1 - j.x) - 2 * j.w * j.v) * dt; j.x += j.v * dt; if (run.ready != null && j.t > j.P) j.fin = { x: j.x, v: j.v, t: 0, T: clamp(0.9 + (j.air ? 2.2 : 2.5 * min(1, j.arc)) * (1 - j.x), 0.9, 3.4) }; }
    const k = j.P ? ease(j.t / j.P) : 1, p = k < 1 ? between(j.M, route(j.x), k) : route(j.x), f = frame(p), ahead = unit(cross(j.n, p)), psi = atan2(dot(ahead, f.east), dot(ahead, f.north));
    conf.place = j.x >= 0.99999 ? j.to : { ...j.to, ...place(p) }; j.p = p; j.f = f; j.psi = j.psi == null ? wrap(psi) : j.psi + wrap(psi - j.psi);
    if (run.end) return; // the plunge has the height
    const l = j.air ? o.low() : at(0.066), goal = j.air ? high() : clamp(at(over((1 - j.x) * j.arc)), high(), min(l, max(o.allowed(), high()))) + min(0, 0.05 * (exp(-j.t / 14) - 1) + 0.05) , was = run.s; run.s += ((j.air ? goal : min(goal, l)) - run.s) * (1 - exp(-dt / 0.55)); run.v = dt ? clamp((run.s - was) / dt, -0.5, 0.34) : 0;
    if (j.air) { run.side += 0.17 * ease((j.x - 0.72) / 0.24) * dt; return; } // round the place, as wide as one looks: nothing stands still while the world needs longer
    run.side += 0.10 * ease((j.x - 0.84) / 0.15) * dt; // over the place one goes round it
  }
  /** Where the eye hangs on the way: v holds what the fall would have. */
  function pose(v) {
    const k = j.P ? ease(j.t / j.P) : 1, cruise = 1 - ease((j.x - 0.5) / 0.42);
    v.psi = j.psi + run.side; v.nx = mix(v.nx, 0.44, cruise); v.ny = mix(v.ny, -0.36, cruise); v.fov += 9 * clamp(j.v / 0.3) * cruise;
    if (k < 1) { const w = j.view; v.d = exp(mix(log(w.high / EARTH_M), log(v.d), k)); v.e = mix(PI / 2 - w.tilt, v.e, k); v.psi *= k; v.nx = mix(w.nx, v.nx, k); v.ny *= k; v.fov = mix(w.fov, v.fov, k); }
    return v;
  }
  const along = () => [j.x * j.arc * 6371, sin(j.psi), cos(j.psi)];
  /** A point of the Earth in the picture: half heights from its middle, and how much it faces the eye. */
  function seen(p) {
    const at = [dot(p, j.f.east), dot(p, j.f.north), dot(p, j.p)], v = [at[0] - cam.eye[0], at[1] - cam.eye[1], at[2] - 1 - cam.eye[2]], c = o.seenFrom(v), [w, h] = o.size(), t = cam.lens[1];
    return { x: c[0] / -c[2] / t - (cam.lens[2] * w) / h, y: c[1] / -c[2] / t - cam.lens[3], face: c[2] < 0 ? -dot(at, unit(v)) : -1 };
  }
  /** The names of what lies below, each where it is, while it comes toward one; the next one when the last goes under the wing. */
  function words(dt) {
    if (!o.fonts()) return; const [w, h] = o.size(); let free = 2;
    for (const one of j.names ?? []) {
      const q = seen(ball(one)), room = q.face > 0.07 && q.y > -0.5 && abs(q.x) < (w / h) * 0.86 && q.x > -0.9 * (w / h) + 0.9 && !run.end && j.t > j.P * 0.55, a = j.shown.get(one) ?? 0, next = room && free > 0 ? min(1, a + dt / 0.35) : max(0, a - dt / 0.3); if (room) free--; j.shown.set(one, next); if (next <= 0) continue;
      let card = cards.get(one.name); if (!card) cards.set(one.name, (card = o.word(one.name))); const size = 16 / 540;
      o.box(q.x, q.y, (card.w / card.h) * size * 1.3, size * 1.3, [2, 0, 0, 0], [0.95, 0.955, 0.94, 0.94 * next * ease((q.face - 0.05) / 0.16)], card.map);
    }
  }
  /** Where the ring lies: on the place, once it has come over the edge. */
  function goal() { const q = seen(j.B); return { x: q.x, y: q.y, a: ease((q.face - 0.03) / 0.12) * (j.P ? ease((j.t / j.P - 0.7) / 0.3) : 1) }; }
  const near = () => !!j.fin && (j.fin.t >= j.fin.T * 0.95 || (1 - j.x) * j.arc < 0.0015);
  /** The magnetic pole of the north (a degree off is no matter from here), and whether its light can be seen: 0 where the whole way stays far from it. */
  const MAG = ball({ lat: 80.8, lon: -72.7 }), pole = () => { const w = angle(j.p, MAG); return [dot(MAG, j.f.east), dot(MAG, j.f.north), dot(MAG, j.p), 1 - ease((w - 1.05) / 0.35)]; };
  /** How much of yesterday's clouds stays over the dark sea when one is low: until the place is there. */
  return { start, step, pole, along, get cover() { return j?.air ? mix(0.05, -0.055, ease(dived() / 0.5)) : -0.055; }, get air() { return !!j?.air; }, get deck() { return !j.air ? ease((dived() - 0.21) / 0.22) : j.P ? ease((j.t / j.P - 0.55) / 0.4) : 1; }, get clouds() { return j?.air ? 0 : 1 - ease((dived() - 0.17) / 0.24); }, /** The light of the day side, where the sun stands low: as an eye that has opened. */ bright: (el) => 1 + 0.85 * exp(-(((el - 0.1) / 0.24) ** 2)) + 0.18 * ease(el / 0.2), get lit() { return ease(((j?.x ?? 1) - 0.86) / 0.12); }, pose, words, goal, near, get x() { return j?.x ?? 0; } };
}
/** Yesterday's photographs along a way: where each window lies and how early it is wanted. The two ends whole, the middle for the long ones. */
export const SKY_WAY = [4, 4, 5, 5, 5, 6, 7];
