import { airlineFor, contactLabel, typeNameFor } from '../../airport-watch-board.mjs';
import { airDrop } from '../../toy-world/world-bend.js';
import { AMBER } from '../screens/hud-batch.js';
import { thousands } from '../screens/hud-layout.js';
import { DEG, clamp, mix, smooth, wrap } from './calc.js';

/**
 * Binoculars for whoever stands somewhere: a street, the roof of a tower, a mountain. B raises them, and the aircraft nearest to where he looks is in them; the hands follow it until
 * the mouse pulls away; Q and E go to the next one left and right, 1 2 3 or the wheel bring it closer, Escape or a step lowers them. They are the lounge's (airport-watch-camera.mjs
 * has its numbers), but nothing of the lounge runs here: they live inside the eye of foot/service.js.
 */
export const GLASS = {
  powers: [7, 12, 20], range: [5, 25], // times; how far the wheel goes
  raise: 0.36, zooms: 7, wheel: 0.0016, // s until they stand before the eyes; 1/s the power follows, in its logarithm; of that for each pixel of the wheel
  near: 32, least: 1, // degrees from where he looks within which an aircraft is taken; degrees over the horizon from which on one is looked for
  follows: 9.5, fastest: 95, wide: 2.4, // 1/s and degrees a second the hands go after it; so much wider than what is left to turn the picture stays meanwhile
  lets: 0.6, forgets: 2.5, // of the picture's height the mouse has to pull before the hands let go; 1/s that is forgotten
  sway: [0.009, 0.35], // of the picture's height two hands tremble; the share that is left while they follow
  reach: 90e3, lost: 2.5, // m; s nobody hears of it until it is let go
  figure: [0.47, 0.56], // radius of an eyepiece in heights of the picture; how far each stands from the middle, in radii
};
const GROUNDED = 1, FEET = 3.28084, KNOTS = 1.94384, MILE = 1609.34;
const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];

/** The lens through them, degrees, of an eye that has `lens` without. */
export const fovOf = (lens, mag) => (2 * Math.atan(Math.tan((lens / 2) * DEG) / Math.max(1, mag))) / DEG;
/** The highest power that still shows both, what he looks at and what he wants, `off` rad beside it. */
export const slewOf = (lens, off) => (off > 1e-4 ? Math.max(1, Math.tan((lens / 2) * DEG) / Math.tan(Math.min(1.4, (GLASS.wide / 2) * off))) : Infinity);
/** Where an aircraft is drawn, as the eye sees it: { yaw, pitch rad, far m }. eye and pos: scene; k: of the map. */
export function aimAt(t, eye, pos, k, out = {}) {
  const y = (t.ryd ?? t.ry) - (pos ? airDrop(Math.hypot(t.rx - pos.x, t.rz - pos.z), t.ryd ?? t.ry) : 0), dx = (t.rx - eye.x) / k, dz = (t.rz - eye.z) / k, dy = y - eye.y, flat = Math.hypot(dx, dz);
  out.yaw = Math.atan2(dx, -dz); out.pitch = Math.atan2(dy, flat); out.far = Math.hypot(flat, dy); return out;
}
const between = (a, b) => Math.acos(clamp(Math.sin(a.pitch) * Math.sin(b.pitch) + Math.cos(a.pitch) * Math.cos(b.pitch) * Math.cos(a.yaw - b.yaw), -1, 1));
/** Of [{ yaw, pitch }] the one nearest to a look, at most `most` rad beside it. */
export function nearestTo(list, look, most = Math.PI) { let best = null, least = most; for (const q of list) { const d = between(q, look); if (d <= least) { least = d; best = q; } } return best; }
/** The next one to the right (1) or to the left (-1) of it, round the sky. */
export function nextTo(list, look, side, but = null) { let best = null, least = Infinity; for (const q of list) { if (q.hex === but) continue; const v = wrap(q.yaw - look.yaw) * side, d = v > 1e-4 ? v : v + 2 * Math.PI; if (d < least) { least = d; best = q; } } return best; }
/** What it says of itself. route: { from, to } or null. */
export function wordsOf(t, far, route = null) {
  const f = t.fix1 ?? {}, ground = !!(t.flags & GROUNDED), miles = far / MILE, climbs = (f.vUp ?? 0) * FEET * 60;
  return {
    name: contactLabel(t.meta, t.hex), airline: airlineFor(t.meta?.flight) ?? '', type: typeNameFor(t.meta) ?? '', way: route?.from && route?.to ? `${route.from} to ${route.to}` : '',
    high: ground ? 'On the ground' : `${thousands(Math.max(0, Math.round((t.ry * FEET) / 100) * 100))} ft${climbs > 400 ? ', climbing' : climbs < -400 ? ', descending' : ''}`,
    fast: Number.isFinite(f.vE) ? `${Math.round(Math.hypot(f.vE, f.vN) * KNOTS)} knots` : '', far: `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} miles away`,
  };
}
export const quarterOf = (yaw) => COMPASS[((Math.round(yaw / (Math.PI / 4)) % 8) + 8) % 8];
/** From where to where, as the game's own list of routes knows it. Nobody else is asked. */
const askRoute = (callsign, hex) => import('../../../api.js').then((m) => m.fetchFlightRoute(callsign, hex)).then((r) => (r ? { from: r.originCity || r.originName || r.originIata || r.origin, to: r.destinationCity || r.destinationName || r.destinationIata || r.destination } : null));

/** clear(eye, aim): does nothing stand before it? */
export function createGlasses({ runtime, foot, E, clear = () => true, route = askRoute }) {
  const G = { on: false, up: 0, mag: 1, power: GLASS.powers[0], hex: null, held: 0, fov: 50, lens: 50, note: '', since: 0 }, aim = { yaw: 0, pitch: 0, far: 0 }, eye = { x: 0, y: 0, z: 0 }, said = { hex: null, route: null, asks: false };
  let last = null, pulls = 0, silent = 0, turned = 0, notes = 0, wide = null, words = null, told = -1, hint = null, looked = 0;
  const cue = (name) => { try { runtime.airportAudio?.cue?.(name); } catch { /* a sound less */ } }, track = (hex) => { for (const t of runtime.traffic?.items ?? []) if (t.hex === hex) return t; return null; };
  /** All one could see from here. */
  function sky() {
    const list = []; for (const t of runtime.traffic?.items ?? []) { if (!t.fix1 || (t.horizonFade ?? 1) < 0.05 || t.stale === 2 || t.flags & GROUNDED) continue; const q = aimAt(t, eye, runtime.flight?.pos, foot.k, { hex: t.hex }); if (q.far < GLASS.reach && q.far > 25 && q.pitch > GLASS.least * DEG) list.push(q); }
    return list;
  }
  const free = (list) => { const l = [...list]; for (let n = 0; n < 6 && l.length; n++) { const q = nearestTo(l, E); if (clear(eye, q)) return q; l.splice(l.indexOf(q), 1); } return null; }; // the nearest that no house and no hill hides
  function take(hex) { G.hex = hex; last = null; pulls = silent = 0; words = null; told = -1; G.held = 0; if (said.hex !== hex) Object.assign(said, { hex, route: null, asks: false }); if (hex) { G.note = ''; cue('select'); } }
  function tell(note) { G.note = note; notes = 3.2; }
  function raise() { if (G.on) return; G.on = true; G.since = 0; E.taken = true; cue('raise'); const q = free(sky().filter((a) => between(a, E) < GLASS.near * DEG)); if (q) take(q.hex); else { take(null); tell(sky().length ? 'Nothing where you look. E for the next aircraft' : 'No aircraft in the sky here'); } }
  function lower() { if (!G.on) return; G.on = false; cue('lower'); take(null); G.note = ''; }
  const power = (v) => { G.power = clamp(v, ...GLASS.range); };

  Object.assign(G, {
    raise, lower, take, sky,
    /** True when the key was meant for them. */
    key(name) {
      if (name === 'b') { if (G.on) lower(); else raise(); return true; }
      if (!G.on) return false;
      const i = ['1', '2', '3'].indexOf(name);
      if (name === 'escape') lower(); else if (i >= 0) power(GLASS.powers[i]); else if (name === '+' || name === '=') power(G.power * 1.35); else if (name === '-') power(G.power / 1.35);
      else if (name === 'q' || name === 'e') { const l = sky(), at = nextTo(l, E, name === 'e' ? 1 : -1, G.hex); if (at) take(at.hex); else tell('No other aircraft in the sky here'); }
      else if (name === 'mark') { const q = free(sky().filter((a) => between(a, E) < 0.6 * G.fov * DEG)); if (q) take(q.hex); } // a click: this one
      else return false;
      return true;
    },
    /** Once a picture, before the eye is asked. at: scene coordinates of the eyes; lens: of the eye without them. */
    frame(dt, hand, at, lens) {
      eye.x = at.x; eye.y = at.y; eye.z = at.z; G.lens = lens; G.since += dt; if (notes > 0 && (notes -= dt) <= 0) G.note = '';
      if (hand.wheel) { if (!G.on) { if (hand.wheel < 0 && foot.mode === 'walk') raise(); } else { const v = G.power * Math.exp(-GLASS.wheel * hand.wheel); if (v < 0.8 * GLASS.range[0]) lower(); else power(v); } }
      if (G.on && (foot.mode !== 'walk' || Math.abs(hand.ahead) > 0.3 || Math.abs(hand.side) > 0.3)) lower(); // nobody walks with them before his eyes
      G.up = clamp(G.up + (G.on ? dt : -dt) / GLASS.raise, 0, 1);
      let off = 0;
      if (G.on && G.hex) {
        const t = track(G.hex); pulls = pulls * Math.exp(-GLASS.forgets * dt) + Math.hypot(hand.dx, hand.dy) / (G.fov * DEG);
        if (!t || t.stale === 2) { if ((silent += dt) > GLASS.lost) { take(null); tell('It is out of sight'); } } else if (pulls > GLASS.lets) take(null); else {
          silent = 0; aimAt(t, eye, runtime.flight?.pos, foot.k, aim); const most = GLASS.fastest * DEG * dt, k = 1 - Math.exp(-GLASS.follows * dt), from = last ?? aim, y = wrap(from.yaw - E.yaw), p = from.pitch - E.pitch, all = Math.hypot(y * Math.cos(E.pitch), p), share = all > 1e-6 ? Math.min(k, most / all) : k;
          E.yaw = wrap(E.yaw + share * y + (last ? wrap(aim.yaw - last.yaw) : 0)); E.pitch = clamp(E.pitch + share * p + (last ? aim.pitch - last.pitch : 0), -1.5, 1.5); (last ??= {}).yaw = aim.yaw; last.pitch = aim.pitch; // with it, and nearer to it
          off = between(aim, E); if (!said.asks && G.held > 0.6 && t.meta?.flight) { said.asks = true; const { hex } = said; route(t.meta.flight.trim(), t.hex).then((r) => { if (said.hex === hex) { said.route = r; told = -1; } }, () => {}); }
          if ((told -= dt) <= 0) { told = 0.25; words = wordsOf(t, aim.far, said.route); }
        }
      }
      G.held = G.hex && off < (G.fov * DEG) / 8 ? Math.min(1, G.held + dt / 0.3) : Math.max(0, G.held - dt / 0.3);
      const to = G.on && G.up > 0.3 ? Math.min(G.power, slewOf(lens, off)) : 1, step = 1 - Math.exp(-GLASS.zooms * dt); G.mag = Math.exp(mix(Math.log(G.mag), Math.log(to), step)); if (Math.abs(G.mag / to - 1) < 1e-4) G.mag = to;
      turned += dt; if (G.on && !G.hex && (looked -= dt) <= 0) { looked = 0.4; hint = nearestTo(sky(), E); }
    },
    /** What they do to the picture the eye has. */
    picture(pose) {
      if (!(G.up > 0) && !(G.mag > 1.001)) { G.mag = 1; G.fov = pose.fov; return pose; }
      G.fov = pose.fov = fovOf(pose.fov, G.mag); if (E.calm) return pose;
      const a = GLASS.sway[0] * mix(1, GLASS.sway[1], G.held) * G.fov * DEG * G.up, t = 2 * Math.PI * turned; pose.yaw += a * (0.58 * Math.sin(0.23 * t + 1.3) + 0.3 * Math.sin(0.61 * t + 0.4) + 0.12 * Math.sin(1.7 * t + 2.1)); pose.pitch += a * (0.5 * Math.sin(0.19 * t + 2.6) + 0.32 * Math.sin(0.53 * t + 5.1) + 0.18 * Math.sin(1.37 * t + 0.9)); return pose;
    },
    /** The camera the ground is chosen for while they are up: as wide as without them, or everything beside the little picture would be thrown away. Null: the camera itself. */
    wide(camera) {
      if (!(G.mag > 1.2) || !camera?.isPerspectiveCamera) return null; wide ??= camera.clone(false); wide.matrixAutoUpdate = wide.matrixWorldAutoUpdate = false;
      const k = Math.tan((camera.fov / 2) * DEG) / Math.tan((G.lens / 2) * DEG); wide.position.copy(camera.position); wide.quaternion.copy(camera.quaternion); wide.near = camera.near; wide.far = camera.far; wide.aspect = camera.aspect; wide.fov = G.lens;
      wide.matrix.copy(camera.matrix); wide.matrixWorld.copy(camera.matrixWorld); wide.matrixWorldInverse.copy(camera.matrixWorldInverse); wide.projectionMatrix.copy(camera.projectionMatrix); const e = wide.projectionMatrix.elements; e[0] *= k; e[5] *= k; e[8] *= k; e[9] *= k; wide.projectionMatrixInverse.copy(wide.projectionMatrix).invert(); return wide;
    },
    /** Into HudRig's batch: what frames the middle, where the next one is, and what it is that he sees. */
    draw(h, v, { scale = 1, project }) {
      if (G.up < 0.05) return; const s = v.u * scale, a = smooth(0.4, 1, G.up), R = GLASS.figure[0] * v.h, out = R * (1 + GLASS.figure[1]), { cx, cy } = v, t = G.hex ? track(G.hex) : null;
      h.alpha = a * mix(0.5, 0.16, G.held); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { h.line(cx + 46 * s * x, cy + 46 * s * y, cx + 150 * s * x, cy + 150 * s * y, 1.4 * s, { edge: 1 }); for (const m of [72, 98, 124]) h.line(cx + m * s * x + 5 * s * y, cy + m * s * y + 5 * s * x, cx + m * s * x - 5 * s * y, cy + m * s * y - 5 * s * x, 1.4 * s, { edge: 1 }); }
      if (t) { const y = (t.ryd ?? t.ry) - airDrop(Math.hypot(t.rx - runtime.flight.pos.x, t.rz - runtime.flight.pos.z), t.ryd ?? t.ry), p = project(t.rx, y, t.rz), half = clamp((22 / Math.max(50, aim.far)) * (v.h / 2 / Math.tan((G.fov / 2) * DEG)), 26 * s, 0.4 * R) + 12 * s; if (!p.behind && Math.hypot(p.x - cx, p.y - cy) < R) { h.alpha = a * mix(0.9, 0.55, G.held); h.bracket(p.x, p.y, half, half * 0.72, 16 * s, 2.4 * s, { color: AMBER, edge: 1.4 }); } }
      h.alpha = 0.85 * a; h.text(`${Math.round(G.mag)}x`, cx, cy + R - 34 * s, 30 * s, { align: 0, edge: 2 }); h.text(`${quarterOf(E.yaw)}, ${Math.round(E.pitch / DEG)}\u00b0 up`, cx, cy - R + 56 * s, 26 * s, { align: 0, edge: 2 });
      if (G.note) { h.alpha = a; h.text(G.note, cx, cy + 0.5 * R, 32 * s, { align: 0, edge: 2 }); }
      if (G.on && !G.hex && hint) { // where the nearest one is, at the rim
        const x = wrap(hint.yaw - E.yaw) * Math.cos(E.pitch), y = E.pitch - hint.pitch, d = Math.hypot(x, y); if (d > 0.45 * G.fov * DEG) { const q = track(hint.hex), ux = x / d, uy = y / d, r = 0.8 * R; h.alpha = a; h.tri(cx + ux * r, cy + uy * r, 20 * s, 15 * s, 2.4 * s, Math.atan2(uy, ux), { color: AMBER, edge: 1.4 }); if (q) h.text(contactLabel(q.meta, q.hex), cx + ux * (r - 46 * s), cy + uy * (r - 46 * s) + 9 * s, 26 * s, { align: 0, edge: 2 }); }
      }
      if (words && t) {
        h.alpha = a * smooth(0, 0.5, G.held + (G.since > 3 ? 0.5 : 0)); const side = v.w / 2 - out, { name, airline, type, way, high, fast, far } = words;
        if (side > 430 * s) { let y = cy - 96 * s; const x = cx + out + 52 * s, put = (text, size, look) => { if (text) { y += size * 1.24 * s; h.text(text, x, y, size * s, { edge: 2, ...look }); } }; put(name, 64); put(airline, 34); put(type, 34); if (way) { y += 14 * s; put(way, 34, { color: AMBER }); } y += 14 * s; put(high, 30); put(fast, 30); put(far, 30); } // in the dark beside the picture
        else { h.text([name, type || airline].filter(Boolean).join('   '), cx, cy + 0.66 * R, 36 * s, { align: 0, edge: 2 }); h.text([way, high, far].filter(Boolean).join('   '), cx, cy + 0.66 * R + 38 * s, 26 * s, { align: 0, edge: 2, color: way ? AMBER : undefined }); }
      }
      h.alpha = 1;
    },
    /** Is there anything up there worth a pair of glasses? */
    any: () => sky().some((q) => q.far < 45e3 && q.pitch > 6 * DEG),
    reset() { G.on = false; G.up = 0; G.mag = 1; G.held = 0; G.note = ''; G.hex = null; hint = words = last = null; },
  });
  return G;
}
