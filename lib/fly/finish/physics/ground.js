import { mercatorScale } from '../../coords.js';
import { airportFrame } from '../../operations-airports.js';
import { surfaceAt } from '../../ops/contact.js';
import { clamp, mix } from '../flight/core.js';

/**
 * What a wheel finds on each kind of ground. grip: friction at the edge of a slide, dry; wet: what rain leaves of it
 * (paving: `film` below); drag: rolling resistance; soft: how much more once the wheel digs in; rough: height of the bumps, m.
 */
export const GROUNDS = Object.freeze({
  runway: { grip: 0.8, wet: 1, drag: 0.015, soft: 0, rough: 0.004 },
  concrete: { grip: 0.78, wet: 0.95, drag: 0.016, soft: 0, rough: 0.007 },
  asphalt: { grip: 0.78, wet: 0.95, drag: 0.016, soft: 0, rough: 0.012 },
  grass: { grip: 0.46, wet: 0.5, drag: 0.055, soft: 0.4, rough: 0.045 },
  soil: { grip: 0.5, wet: 0.55, drag: 0.07, soft: 0.6, rough: 0.06 },
  sand: { grip: 0.42, wet: 1.1, drag: 0.08, soft: 0.8, rough: 0.03 }, // a beach: firm enough for a light single to leave again
  rock: { grip: 0.62, wet: 0.7, drag: 0.03, soft: 0, rough: 0.12 },
  snow: { grip: 0.26, wet: 0.7, drag: 0.07, soft: 0.8, rough: 0.03 },
  ice: { grip: 0.11, wet: 0.6, drag: 0.012, soft: 0, rough: 0.012 },
  shallows: { grip: 0.38, wet: 1, drag: 0.17, soft: 0.5, rough: 0.03 }, // a hand of water over sand, where the shore is near
  deck: { grip: 0.85, wet: 0.9, drag: 0.016, soft: 0.01, rough: 0.008 }, // steel with grit in its paint; soft: no film of water on it
  water: { grip: 0, wet: 1, drag: 0, soft: 0, rough: 0 }, // nothing to roll on: hull.js floats, wheels.js only drags
});
/** What the map calls the land (EARTH_SURFACE, stylized-earth.js) as a ground for wheels. Roads and lots run through what is developed. */
const MAPPED = [null, 'grass', 'soil', 'grass', 'rock', 'sand', 'snow', 'asphalt', 'water', 'soil', 'soil', 'sand', 'asphalt', 'concrete', 'soil'];
/** Share of the dry grip that water on paving leaves at v m/s, tyres at 200 psi: 14 CFR 25.109(c)(1) over the dry .8. */
const film = (v) => { const k = Math.min(1.6, v / 51.444); return (0.692 + k * (-0.658 + k * (0.252 - 0.0331 * k))) / 0.8; };
/** What a tyre finds on a kind of ground at v m/s, wet 0..1. */
export function gripOf(kind, wet, v) {
  const row = GROUNDS[kind];
  return row.grip * mix(1, row.wet * (row.soft || kind === 'rock' || kind === 'ice' ? 1 : film(v)), wet);
}
const KINDS = { taxiway: 'concrete', apron: 'concrete', runway: 'runway' };
const SHORE = 16; // m from dry land a wheel still finds the bottom
const STEP = 0.5; // m: a ground that answers this much differently at the same place has just been loaded finer

/**
 * The ground under one aircraft as a plane that moves with it: height and slope, and what the wheels find there.
 * A runway is the plane of its catalogue record (or the graded field of airports/engine.js, up to a hand's breadth from it); elsewhere
 * it is the terrain that is drawn, one question a frame.
 */
export function createGround({ runtime, engine, operations }) {
  const g = {
    kind: 'grass', known: false, runway: null, // the surface record of ops/contact.js while on paving
    h: 0, sx: 0, sz: 0, // m under the aircraft, as the wheels feel it; rise per metre east and south
    raw: 0, // m, as it was answered
    x: 0, z: 0, // where h was measured, in the core's own metres
    grip: 0.5, drag: 0.05, soft: 0, rough: 0,
    eased: 0, // m the wheels still have to be lifted by after the terrain below them was loaded finer
    vx: 0, vy: 0, vz: 0, // m/s it moves itself: waves, and the deck of a ship
  };
  const sampled = [0, 0, 0, 0];
  const dry = [false, false, false, false]; // land that far to each side of a wheel in the water
  const sea = { height: 0, velocity: 0, dx: 0, dz: 0 };
  let turn = 0;
  const heightAt = (x, z) => {
    const geo = engine.worldToGeo(point(x, z));
    return engine.getElevationAt(geo.x, geo.y);
  };

  g.heightAt = heightAt;
  /** The deck of the ship (deck.js), if that is what lies below. */
  const boards = (flight, core, k) => {
    const { deck } = runtime;
    const { board } = core;
    if (board) board.deck = null;
    if (!deck || Math.hypot(flight.pos.x - deck.pos.x, flight.pos.z - deck.pos.z) > 600 * k) return false;
    if (board) {
      board.deck = deck;
      board.x = core.pos.x + (deck.pos.x - flight.pos.x) / k;
      board.z = core.pos.z + (deck.pos.z - flight.pos.z) / k;
    }
    return flight.pos.y > deck.pos.y - 6 && deck.holds(deck.local(flight.pos.x, flight.pos.z, point(0, 0)));
  };
  g.update = (flight, core, dt) => {
    const { x, z } = flight.pos;
    const k = mercatorScale(flight.latDeg);
    if (g.kind === 'deck') g.known = false; // whatever is beside it is no step in the ground
    g.vx = g.vy = g.vz = 0;
    if (boards(flight, core, k)) {
      runtime.deck.plane(x, z, g);
      const { grip, drag, soft, rough } = GROUNDS.deck;
      Object.assign(g, { kind: 'deck', known: true, runway: null, raw: g.h, x: core.pos.x, z: core.pos.z, eased: 0, grip, drag, soft, rough });
      return g;
    }
    const before = g.known ? g.raw + g.sx * (core.pos.x - g.x) + g.sz * (core.pos.z - g.z) : null; // where the last answer expected it
    const surface = surfaceAt(operations, x, z);
    const paved = surface && surface.kind !== 'grass';
    let kind = paved ? KINDS[surface.kind] ?? 'concrete' : kindAt(runtime, x, z);
    let h = paved ? surface.height : heightAt(x, z) ?? flight.groundElev;
    if (kind === 'runway') {
      const frame = airportFrame(surface.airport);
      const slope = (surface.airport.b.elevation - surface.airport.a.elevation) / frame.length;
      g.sx = slope * frame.ux;
      g.sz = slope * frame.uz;
      turn = 0;
    } else {
      // The slope over the length of the undercarriage, one side a frame.
      const reach = clamp(core.F.L * 0.3, 4, 12);
      const side = turn++ % 4;
      const at = heightAt(x + (side === 0 ? reach : side === 1 ? -reach : 0) * k, z + (side === 2 ? reach : side === 3 ? -reach : 0) * k);
      sampled[side] = at == null ? 0 : clamp((at - h) / reach, -0.5, 0.5);
      if (turn < 4) sampled[side ^ 1] = -sampled[side];
      const ease = turn < 5 ? 1 : 0.4;
      g.sx = mix(g.sx, (sampled[0] - sampled[1]) / 2, ease);
      g.sz = mix(g.sz, (sampled[2] - sampled[3]) / 2, ease);
      if (kind === 'water') {
        const d = (side < 2 ? 1 : -1) * SHORE * k;
        dry[side] = kindAt(runtime, x + (side % 2 ? 0 : d), z + (side % 2 ? d : 0)) !== 'water';
        if (dry[0] || dry[1] || dry[2] || dry[3]) kind = 'shallows';
        else {
          // The waves that are drawn, as far as they are known here; a hull lies over the short ones.
          const wave = runtime.waterSurfaceAt?.(x, z, sea);
          h += wave ? wave.height : 0;
          g.sx = wave ? clamp(0.6 * wave.dx, -0.16, 0.16) : 0;
          g.sz = wave ? clamp(0.6 * wave.dz, -0.16, 0.16) : 0;
          g.vy = wave ? clamp(wave.velocity, -4, 4) : 0;
        }
      } else dry[side] = true;
    }
    g.runway = paved ? surface : null;
    // Finer terrain arrives below an aircraft that already stands, or above one that flies low: carry it there, do not throw it.
    const jump = before == null ? 0 : h - before;
    const buried = core.pos.y - core.wheels.clearance < h + STEP;
    if (Math.abs(jump) > STEP && (core.onWheels > 0 || (jump > 0 && buried))) g.eased += jump;
    if (g.eased) {
      const part = clamp(g.eased, -4 * dt, 4 * dt);
      g.eased -= part;
      if (!core.onWheels && !buried) g.eased = 0;
    }
    g.raw = h;
    g.h = h - g.eased;
    g.x = core.pos.x;
    g.z = core.pos.z;
    if (kind !== g.kind || !g.known) g.kind = kind;
    const row = GROUNDS[g.kind];
    const wet = runtime.sky?.wetness ?? 0;
    g.grip = gripOf(g.kind, wet, Math.hypot(core.vel.x, core.vel.z));
    g.drag = row.drag;
    g.soft = row.soft;
    g.rough = row.rough;
    g.known = true;
    return g;
  };
  g.forget = () => { g.known = false; g.eased = 0; turn = 0; dry.fill(false); };
  return g;
}

const spot = { x: 0, y: 0, z: 0 };
const point = (x, z) => { spot.x = x; spot.z = z; return spot; };

/** What the land under a wheel is, off the paving: LAND's answer once it exists, else what the map says. */
export function kindAt(runtime, x, z) {
  if (runtime.waterAt?.(x, z) === true) return 'water';
  const kind = runtime.landKindAt?.(x, z);
  if (kind && GROUNDS[kind]) return kind;
  return MAPPED[runtime.landAt?.(x, z)] ?? 'grass';
}
