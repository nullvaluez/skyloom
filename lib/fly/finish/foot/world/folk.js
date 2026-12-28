import { getTrueScaleK } from '../../../true-scale.js';
import { asPicture, linked } from '../../pace/when-linked.js';
import { clamp, lag, mix, smooth, wrap } from '../calc.js';
import { ARRIVE, seenBest } from './arrive.js';
import { createLeash, pointOf } from './leash.js';
import { SEATS, WHO, fetchPeople, peopleMesh } from './people.js';
import { along, nearestOn, stripsNear, waysOf } from './ways.js';

/**
 * Who is about where somebody stands: a few people, as many as the hour, the weather and the place would have out of doors, on the walks beside the
 * streets. They come from round the corner, not out of nothing; whoever passes looks up, steps aside, and walks on. A dog goes beside its master.
 * The numbers of who is out are pure (outNow); the rest moves them and writes what people.js draws.
 */
const FAR = 85, COMES = [38, 74], EVERY = 2.2, NEAR = [2.4, 1.5], FADE = 0.4, LOW = 0.3; // m where one is let go; m off where a new one begins; s between two looks for another; m one keeps from the pilot, in a street of houses and in a crowd; s in which one comes or goes, dot by dot; from so far down (runtime.foot.down) anybody is there at all
const LOOKS = 11, ROUND = 95; // m: from here on he is noticed; how far round the streets are asked for

/** How many parties are out here now (each one to three people), and who: { n, kinds: [[kind, share], ...] }. place: heard.js' words for it. */
export function outNow({ day, hour, town, dense, rain, snows, airC, roof, wood, field, shore, weekday = 3 }) {
  if (roof > 0.5) return { n: 0, kinds: [] };
  const homes = town * (1 - dense), lit = Math.max(day, 0.85 * smooth(16, 17, hour) * smooth(23, 20.5, hour), 0.6 * smooth(5.4, 6.6, hour) * smooth(9, 7, hour)), fair = (1 - 0.8 * rain) * (1 - 0.55 * snows) * (0.35 + 0.65 * smooth(-14, 4, airC)) * smooth(41, 34, airC), free = weekday === 0 || weekday === 6;
  const n = (0.4 * smooth(0, 0.25, town) + 2.1 * homes + 7 * dense + 0.35 * Math.max(field, wood) + 1.2 * shore * day) * lit * fair, school = homes * (free ? 0.7 : smooth(14.8, 15.4, hour) * smooth(18.5, 17, hour)) * day, early = smooth(5.5, 6.5, hour) * smooth(9.6, 8.2, hour), late = smooth(16, 17, hour) * smooth(21, 19, hour);
  return { n, kinds: [['dog', 0.2 + 1.2 * homes * (0.5 + early + late) + 0.4 * wood], ['walker', 0.35 + 2.4 * dense + 0.3 * homes], ['pair', 0.25 + 1.1 * dense + 0.25 * homes], ['runner', 0.12 + 0.55 * homes * (0.5 + early + 0.7 * late) * smooth(-9, 5, airC)], ['child', 0.9 * school * smooth(-10, 2, airC)]] };
}
/** Warm days have other clothes. */
export const figuresFor = (kind, airC, dice) => { const warm = airC > 15 + 4 * (dice - 0.5), him = warm ? 'summer' : 'man', her = warm ? 'summerher' : 'woman', one = dice * 7.31 % 1 < 0.5 ? him : her, other = one === him ? her : him; return { dog: [one, 'dog'], walker: [one], pair: [one, other], runner: [warm ? 'summer' : 'runner'], child: [dice < 0.5 ? him : her, 'child'] }[kind]; };

export function createFolk({ gl, runtime, scene, foot, dice = Math.random }) {
  let told = null, crowd = null, asked = false, ready = false, dead = false, none = false, greeted = false, stare = 0, long = ARRIVE.looks[1], berth = NEAR[0], hub = foot.pos, low = false, since = 9, ways = [], at = null, looked = -99, shown = 0, turn_ = 0, leash = null;
  const parties = [], spot = {}, stats = { parties: 0, people: 0, ways: 0 };
  const ask = () => { asked = true; fetchPeople().then((t) => { if (!dead) told = t; }).catch((error) => { none = true; console.warn('[foot] nobody is about', error); }); };
  /** They themselves, as one thing, and a leash: made, not drawn. */
  const made = () => { if (!asked) ask(); if (told && !crowd) { crowd = peopleMesh(told); leash = createLeash(); scene.add(crowd.mesh, leash.mesh); } return !!crowd; };
  const links = (m, camera) => linked(gl, m, camera, asPicture(), scene);
  const figure = (name) => told.figures.findIndex((f) => f.name === name);
  const height = (x, z) => foot.stands?.(x, z)?.y ?? foot.pos.y;

  /** first: he comes down there ({ x, z, yaw }); then somebody is about already, where he will see him. */
  function begin(place, k, cut, first = null) {
    const { n, kinds: all } = outNow(place), kinds = first ? all.filter(([kind]) => kind !== 'runner') : all; if (first ? n < 0.12 : parties.length >= Math.min(8, Math.floor(n + dice()))) return; const seats = SEATS - parties.reduce((s, p) => s + p.who.length, 0);
    let r = dice() * kinds.reduce((s, q) => s + q[1], 0); const kind = kinds.find((q) => (r -= q[1]) <= 0)?.[0] ?? 'walker', d = dice(), names = figuresFor(kind, place.airC, d); if (names.length > seats || !ways.length) return;
    // A way that passes the pilot, and a place on it some way off, best where he does not look.
    const near = ways.map((w) => [w, nearestOn(w, hub.x, hub.z, k)]).filter(([, q]) => q.off < 40).sort((a, b) => a[1].off - b[1].off), pick = near[Math.floor(dice() ** 1.7 * Math.min(near.length, 4))]; if (!pick) return;
    if (first) {
      const spots = near.slice(0, 5).flatMap(([way, q]) => [-30, -22, -15, 15, 22, 30].map((m) => ({ way, s: q.at + m, go: m > 0 ? -1 : 1 })).filter((o) => o.s > 4 && o.s < way.long - 4).map((o) => Object.assign(o, (({ x, z }) => ({ x, z }))(along(o.way, o.s, k, spot) ?? spot)))), best = seenBest(spots, first, k, 19); if (!best) return;
      return joins(best.way, best.s, best.go, kind, names, d, 0);
    }
    const [way, q] = pick, off = Math.sqrt(Math.max(0, (cut ? 12 + 40 * dice() : mix(COMES[0], COMES[1], dice())) ** 2 - q.off ** 2)), dir = dice() < 0.5 ? 1 : -1; let s = q.at - dir * off, go = dir; if (s < 3 || s > way.long - 3) { s = q.at + dir * off; go = -dir; } if (s < 3 || s > way.long - 3) return;
    joins(way, s, go, kind, names, d, cut ? 1 : 0);
  }
  function joins(way, s, go, kind, names, d, born) {
    const pace = kind === 'runner' ? 1 : 0.94 + 0.16 * dice();
    parties.push({ kind, way, s, go, pace, side: (dice() - 0.5) * 0.4, aside: 0, there: born, dice: d, who: names.map((name, i) => { const f = told.figures[figure(name)]; const want = name === 'dog' ? 'walk' : kind === 'runner' ? 'jog' : kind === 'dog' && i === 0 ? 'leash' : dice() < 0.45 && kind !== 'pair' ? 'pockets' : 'walk', clip = f.clips[want] ? want : 'walk'; /* not every figure has every clip */ return { name, f, clip, step: dice(), look: 0, nod: 0, yaw: null, dice: (d * 3.17 + i * 0.381 + dice()) % 1, y: null, still: 0, last: null }; }) });
  }
  /** One party goes on: along its way, round the pilot, out of sight. False: it is gone. */
  function goes(p, dt, k, now) {
    const lead = p.who[0], c = lead.f.clips[lead.clip], speed = (c.way / c.sec) * p.pace; p.there = clamp(p.there + (low && !p.leaves ? dt : -dt) / FADE, 0, 1);
    along(p.way, p.s, k, spot); let { x, z, dx, dz } = spot; dx *= p.go; dz *= p.go; const px = (foot.pos.x - x) / k, pz = (foot.pos.z - z) / k, d = Math.hypot(px, pz), ahead = px * dx + pz * dz, across = -px * dz + pz * dx;
    // The pilot in the way: a step aside in time, to the side where there is more room; whoever cannot pass waits a moment.
    const meets = ahead > -0.6 && ahead < 4 + berth && Math.abs(across - p.aside) < berth; p.aside = lag(p.aside, meets ? across + (across > p.aside ? -1 : 1) * (berth + 0.25) : 0, meets ? 1.9 : 0.6, dt); const stares = stare > 0.15 + 0.6 * p.dice && d < ARRIVE.sees && p.kind !== 'runner'; p.wait = lag(p.wait ?? 0, (d < 0.9 && ahead > 0) || stares ? 1 : 0, stares ? 2.6 : 6, dt);
    p.s += p.go * speed * (1 - p.wait) * dt; if (p.s < 0.5 || p.s > p.way.long - 0.5 || Math.hypot(hub.x - x, hub.z - z) / k > FAR) p.leaves = true; if (p.leaves && p.there <= 0) return false;
    p.who.forEach((w, i) => {
      const lane = p.who.length === 1 ? 0 : w.name === 'dog' ? 0.62 + 0.12 * Math.sin(now * 0.7 + p.dice * 9) : i ? 0.36 : -0.34, front = w.name === 'dog' ? 0.35 + 0.35 * Math.sin(now * 0.31 + p.dice * 20) : i * 0.12, off = p.side + p.aside + lane, X = x + (dx * front - dz * off) * k, Z = z + (dz * front + dx * off) * k, want = Math.atan2(dx, -dz) + (w.last ? clamp(-0.5 * (off - w.last.off) / Math.max(dt, 1e-3) / Math.max(0.4, speed), -0.5, 0.5) * -1 : 0);
      w.yaw = w.yaw === null ? want : w.yaw + clamp(wrap(want - w.yaw), -3 * dt, 3 * dt) * (1 - Math.min(1, 1.6 * p.wait)); if (w.high === undefined || (turn_ + i) % 5 === 0) w.high = height(X, Z); const { high } = w; w.y = w.y === null || Math.abs(high - w.y) > 1.2 ? high : lag(w.y, high, 9, dt);
      const f = w.f.clips[w.clip], pace = (speed * (1 - p.wait)) / Math.max(0.05, f.way); w.step = (w.step + (w.name === 'dog' ? pace : p.pace * (1 - p.wait) / f.sec) * dt) % 1; w.rest = ((w.rest ?? p.dice) + dt / (w.f.clips.stand.sec)) % 1; w.still = p.wait;
      // Whoever comes by looks at one who has just come down from the sky.
      const gx = (foot.pos.x - X) / k, gz = (foot.pos.z - Z) / k, far = Math.hypot(gx, gz), sees = wrap(Math.atan2(gx, -gz) - w.yaw), up = stares ? p.wait : 0, cares = up > 0.5 ? 1 : w.name === 'dog' ? 0.8 : 0.35 + 0.65 * smooth(0.25, 0.75, (w.dice * 5.3) % 1), reach = up > 0.5 ? ARRIVE.sees : LOOKS, notices = far < reach && Math.abs(sees) < (up > 0.5 ? 3.2 : 1.9) ? cares * smooth(reach, reach - 3, far) : 0; if (up > 0.5 && Math.abs(sees) > 0.7) w.yaw += Math.sign(sees) * 1.5 * (up - 0.5) * 2 * dt;
      w.look = lag(w.look, clamp(sees, -1.1, 1.1) * notices, 3.2, dt); w.nod = lag(w.nod, notices * clamp(Math.atan2(foot.pos.y + 1.6 - w.y - 0.93 * w.f.tall, Math.max(1, far)), -0.5, 0.5 + 0.35 * up), 3.2, dt); w.vx = w.last ? (X - w.last.x) / Math.max(dt, 1e-3) : 0; w.vz = w.last ? (Z - w.last.z) / Math.max(dt, 1e-3) : 0; w.last = { x: X, z: Z, off };
    });
    return true;
  }
  function write(anchor, camera) {
    let i = 0; const { who } = crowd;
    for (const p of parties) for (const w of p.who) {
      if (i >= SEATS || !w.last) continue; const a = w.f.clips[w.clip], b = w.f.clips.stand, o = i++ * WHO; who[o].set(w.last.x - anchor.x, w.y, w.last.z - anchor.z, w.yaw); who[o + 1].set(a.row, a.frames, w.step, w.still); who[o + 2].set(b.row, b.frames, w.rest, p.there); who[o + 3].set(w.look, w.nod, told.figures.indexOf(w.f), w.dice); who[o + 4].set(w.vx, 0, w.vz, 0);
    }
    const led = parties.find((p) => p.kind === 'dog' && p.there > 0.5 && p.who[1]?.last); leash.mesh.visible = !!led; // one leash: two dogs at a time are rare
    if (led) {
      const k = getTrueScaleK(), [m, d] = led.who, put = (w, clip, bone, rest) => { const a = pointOf(told, w.f.clips[clip], w.step, bone, rest), b = w.still > 0.01 ? pointOf(told, w.f.clips.stand, w.rest, bone, rest) : a, q = a.map((v, i) => mix(v, b[i], w.still)), s = Math.sin(w.yaw), c = Math.cos(w.yaw); return [w.last.x - anchor.x + (c * q[0] - s * q[2]) * k, w.y + q[1], w.last.z - anchor.z + (s * q[0] + c * q[2]) * k]; };
      leash.hang(put(m, m.clip, 8, [m.f.hand[0], m.f.hand[1] - 0.06, m.f.hand[2]]), put(d, d.clip, 2, [0, 0.66, -0.25]), k, camera.position);
    }
    shown = i; crowd.mesh.geometry.instanceCount = Math.max(1, i); for (; i < SEATS; i++) who[i * WHO + 2].w = 0;
  }
  const rest = () => { if (crowd) crowd.mesh.visible = leash.mesh.visible = false; greeted = false; stare = 0; parties.length = 0; ways = []; at = null; shown = 0; };

  return {
    stats, parties, get shares() { return crowd?.mesh.visible ? crowd.who.filter((_, i) => i % WHO === 2).map((v) => v.w) : []; }, // how much of each of them is there
    /** For whoever still sits (world.js ahead). true: linked, false: it links, null: the file is still on its way. */
    ahead: [(camera) => (made() ? links(crowd.mesh, camera) : none || null), (camera) => (made() ? links(leash.mesh, camera) : none || null)],
    /** Everybody as one thing that throws a shadow, or null. */
    get mesh() { return crowd?.mesh.visible ? crowd.mesh : null; },
    /** The nearest of them: { x, y, z, name, far m }, for who hears or barks. */
    nearest(name) { let best = null; for (const p of parties) for (const w of p.who) if (w.last && (!name || w.name === name)) { const far = Math.hypot(w.last.x - foot.pos.x, w.last.z - foot.pos.z) / (foot.k ?? 1); if (!best || far < best.far) best = { x: w.last.x, y: w.y, z: w.last.z, name: w.name, far }; } return best; },
    /** comes: where he will stand (arrive.js), as long as he hangs under the cloth. */
    update({ camera, place, down, now, dt, cut = false, comes = null }) {
      if (!(down > 0)) { if (parties.length || ways.length) rest(); return; } if (!made()) return;
      if (!ready) { ready = [crowd.mesh, leash.mesh].map((m) => links(m, camera)).every(Boolean); if (!ready) return; }
      const k = foot.k ?? 1, anchor = runtime.origin?.anchor; if (!anchor) return; crowd.uniforms.uPpMetre.value = getTrueScaleK(); berth = mix(...NEAR, place.dense); low = down > LOW; hub = comes ?? foot.pos; // round this place they are about: while he hangs under the cloth it is not his own
      if (place.known && (!at || Math.hypot(at.x - hub.x, at.z - hub.z) > 25 * k || (!ways.length && now - looked > 3))) { looked = now; at = { x: hub.x, z: hub.z }; ways = waysOf(stripsNear(runtime.land, at.x, at.z, ROUND, k), k); stats.ways = ways.length; }
      stare = foot.mode === 'canopy' ? smooth(34, 22, foot.agl) : Math.max(0, stare - dt / long); if (comes && !greeted && place.known && ways.length) { greeted = true; long = mix(...ARRIVE.looks, dice()); begin(place, k, false, comes); }
      since += dt; if (place.known && down > 0.55 && since > EVERY && ways.length) { since = 0; begin(place, k, cut); }
      turn_++; for (let i = parties.length - 1; i >= 0; i--) if (!goes(parties[i], Math.min(dt, 0.1), k, now)) parties.splice(i, 1);
      write(anchor, camera); crowd.mesh.visible = shown > 0; stats.parties = parties.length; stats.people = shown;
    },
    rest,
    dispose() { dead = true; rest(); if (crowd) { crowd.mesh.removeFromParent(); crowd.dispose(); leash.dispose(); crowd = null; } },
  };
}
