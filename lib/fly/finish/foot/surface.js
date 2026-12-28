import { clamp } from './calc.js';

/**
 * What is under a body and what stands in its way: the land that is drawn, roofs and walls. Everything is asked in absolute scene
 * points (x, z in map units, k of them a true metre; y m). Pure: the game hands in its own senses (service.js), a check others.
 *
 *   world  { heightAt(x, z) -> m or null, columns(x, z, r, bottom) -> what stands there (building-contact.js), hit(from, to, column, normal) -> 0..1 or
 *          Infinity, normal: what hit() writes into, water(x, z) -> bool, kind(x, z) -> 'grass' 'asphalt' ..., deck(x, z, y) -> m or null }
 */
const NEAR = { reach: 40, stale: 14, sec: 1.5 }; // m of buildings that are kept at hand, m one may go and s that may pass before they are asked for again
const ABOVE = 0.55; // m: what is higher than that over the feet is a wall or a roof overhead, never ground
const ROOF = 0.42; // rise of a roof over the half width of a house nobody told us more about
/** Over a fence, m: how high one gets over what is thin, and onto what is not; how much deeper than here it may be behind it; from one's middle to where one comes down. */
export const CLIMB = { over: 3.4, on: 1.3, down: 2.5, near: 0.6, far: 1.1 };
const EASE = 0.02; // m a step of time: so gently a wall sets aside whoever has come down too close to it
/** What the pilot calls it. */
const CALLED = { runway: 'tar', asphalt: 'tar', concrete: 'concrete', deck: 'concrete', grass: 'grass', soil: 'grass', rock: 'concrete', sand: 'sand', snow: 'snow', ice: 'snow', shallows: 'water', water: 'water' };

/**
 * m over the sea of the roof of a house without triangles at (x, z), or -Infinity beside it. box: { ux, uz: along its width, hw, hd: half of it and of its depth,
 * eave: m where roof and wall meet, along: the ridge runs along the width, hip: its ends slope too, lean: 1 or -1, one slope and high on that side,
 * over, verge: how far it reaches beyond the walls at the eaves and at the ends }, all but the eave in map units.
 */
export function roofOf(c, x, z, k) {
  const dx = x - c.x, dz = z - c.z;
  if (!c.box) {
    const d = Math.hypot(dx, dz);
    return d > c.r ? -Infinity : c.topY - ((ROOF * d) / k) * smoothstep(c.r / k);
  }
  const { ux, uz, hw, hd, along, over = 0, verge = 0 } = c.box, u = dx * ux + dz * uz, v = -dx * uz + dz * ux;
  if (Math.abs(u) > hw + (along ? verge : over) || Math.abs(v) > hd + (along ? over : verge)) return -Infinity;
  return pitched(c, u, v);
}
/** Its height at (u, v) of its own axes. */
function pitched({ topY, box: { hw, hd, eave, along, hip, lean } }, u, v) {
  const [long, wide, p, q] = along ? [hw, hd, u, v] : [hd, hw, v, u];
  const down = lean ? (1 - (lean * q) / wide) / 2 : Math.max(Math.abs(q), hip ? Math.abs(p) - (long - wide) : 0) / wide;
  return topY - (topY - eave) * down;
}
const smoothstep = (r) => clamp((14 - r) / 6, 0, 1); // round and wide is a tank or a hall: flat

export function createSurface(world) {
  const near = { x: NaN, z: NaN, at: -Infinity, bottom: 0, list: [] };
  const from = { x: 0, y: 0, z: 0 }, to = { x: 0, y: 0, z: 0 };
  const normal = world.normal ?? { x: 0, y: 0, z: 0 }; // the game's is three's own vector
  let last = 0; // m, the land as it was known last

  /** The buildings round a point, asked for only when one has come far enough. */
  function around(x, z, k, now) {
    const { reach, stale, sec } = NEAR;
    if (!(Math.hypot(x - near.x, z - near.z) < stale * k) || now - near.at > sec) Object.assign(near, { x, z, at: now, list: world.columns(x, z, reach * k, -Infinity) });
    return near.list;
  }
  const S = {
    land(x, z) { const h = world.heightAt(x, z); if (h != null) last = h; return last; },
    forget() { near.at = -Infinity; near.x = NaN; },

    /**
     * The highest thing under a body whose feet are at y. Into out: { y, kind, roof, over: something is above its head, column }.
     */
    under(x, y, z, k, now, out) {
      let h = S.land(x, z);
      const water = world.water(x, z) === true;
      out.kind = water ? 'water' : CALLED[world.kind(x, z)] ?? 'grass';
      out.roof = out.over = false;
      out.column = null;
      const deck = world.deck?.(x, z, y);
      if (deck != null && deck > h) { h = deck; out.kind = 'concrete'; }
      const land = h;
      for (const c of around(x, z, k, now)) {
        if (Math.hypot(c.x - x, c.z - z) > c.r || c.topY < land) continue;
        let top = -Infinity;
        if (c.chunk || c.geometry || c.solid) {
          from.x = to.x = x; from.z = to.z = z;
          from.y = Math.min(y + ABOVE, c.topY + 1); to.y = land - 1;
          const f = from.y > to.y ? world.hit(from, to, c) : Infinity;
          if (f <= 1) top = from.y + (to.y - from.y) * f;
          if (y + ABOVE < c.topY && !out.over) {
            from.y = y + ABOVE; to.y = c.topY + 1;
            out.over = world.hit(from, to, c) <= 1;
          }
        } else {
          top = roofOf(c, x, z, k);
          if (top > y + ABOVE) { out.over = true; top = -Infinity; }
        }
        if (top > h && top <= y + ABOVE) { h = top; out.roof = !c.box?.kind; out.kind = c.box?.kind ?? 'roof'; out.column = c; }
      }
      out.y = h;
      return out;
    },

    /** The highest thing within r metres. */
    highest(x, z, r, k) {
      let h = S.land(x, z);
      for (const c of world.columns(x, z, r * k, h)) h = Math.max(h, c.topY);
      return h;
    },

    /** Walls: how far a body of radius r gets from (x, z) by (dx, dz) at the height y of its feet; it slides along what it meets. over: something is above its head: then a wall met from its back is a house that was loaded over him, and he walks out of it. Into out { x, z, blocked }. */
    move(x, y, z, dx, dz, r, k, now, over, out) {
      out.x = x + dx; out.z = z + dz; out.blocked = false;
      const list = around(x, z, k, now);
      for (let again = 0; again < 3; again++) {
        let hit = null;
        for (const c of list) {
          if (c.topY < y + ABOVE || (c.bottomY ?? -Infinity) > y + 1.9 || Math.hypot(c.x - out.x, c.z - out.z) > c.r + 2 * k) continue;
          hit = c.chunk || c.geometry || c.solid ? wall(c, x, y, z, out, r, k, over) : (c.box || !over) && post(c, x, y, z, out, r, k);
          if (hit) { out.blocked = true; break; }
        }
        if (!hit) return out;
      }
      out.x = x; out.z = z; // a corner
      return out;
    },

    /**
     * What has stopped him, may he climb it? No gate is drawn in the wire round a ball field or a tennis court, and whoever comes down in there wants out again. (ux, uz): the way he pushes.
     * Into out what under() says of the place behind, { x, z: where that is, high: m over his feet he has to get }, or false: a wall of a house, a dugout, a roof overhead.
     */
    climb(x, y, z, ux, uz, k, now, out) {
      const list = around(x, z, k, now), C = CLIMB, free = (high) => !list.some((c) => {
        if (c.topY < y + high || (c.bottomY ?? -Infinity) > y + high) return false;
        if (!(c.chunk || c.geometry || c.solid)) { for (let d = 0.2; d <= C.far + 0.3; d += 0.2) if (roofOf(c, x + ux * d * k, z + uz * d * k, k) > y + high) return true; return false; }
        from.x = x; from.z = z; from.y = to.y = y + high; to.x = x + ux * (C.far + 0.35) * k; to.z = z + uz * (C.far + 0.35) * k;
        return world.hit(from, to, c) <= 1;
      });
      let high = ABOVE; while (high <= C.over && !(free(high) && free(high + 0.45))) high += 0.15;
      if (high > C.over || (high === ABOVE && S.land(x + ux * C.far * k, z + uz * C.far * k) > y + ABOVE)) return false; // too high; or it is the land itself that is too steep
      if (high > C.on) for (let d = 0.2; d < C.far; d += 0.15) { S.under(x + ux * d * k, y + high, z + uz * d * k, k, now, out); if (out.y - y > C.on) return false; } // it has a top of its own: a wall, a hut, no wire
      for (const far of high > C.on ? [C.far] : [C.near, C.far]) {
        let best = null; for (const by of [0, -0.2, 0.2]) { const at = x + ux * (far + by) * k, to_ = z + uz * (far + by) * k; S.under(at, y + high - ABOVE + 0.05, to_, k, now, out); if (!best || out.y > best.y + 0.02) best = { ...out, x: at, z: to_ }; } // the boards of a stand have cracks: he comes down on them, not in there
        const rise = best.y - y; if (!best.over && best.kind !== 'water' && rise > -C.down && rise < C.on) return Object.assign(out, best, { high });
      }
      return false;
    },
  };

  /** A wall of triangles, felt with three rays below the knee, where what is no ground any more begins, and at the chest; what is left of the way goes along it. */
  function wall(c, x, y, z, out, r, k, over) {
    const dx = out.x - x, dz = out.z - z, long = Math.hypot(dx, dz);
    if (long < 1e-6) return false;
    const ux = dx / long, uz = dz / long, reach = long + r * k;
    for (const high of [ABOVE + 0.02, 1.5]) for (const side of [0, -0.7, 0.7]) {
      from.x = x - uz * side * r * k; from.z = z + ux * side * r * k; from.y = to.y = y + high;
      to.x = from.x + ux * reach; to.z = from.z + uz * reach;
      const f = world.hit(from, to, c, normal);
      if (!(f <= 1)) continue;
      let nx = normal.x, nz = normal.z;
      const n = Math.hypot(nx, nz);
      if (n < 1e-6) continue;
      nx /= n; nz /= n;
      if (nx * ux + nz * uz > 0) { if (over) continue; nx = -nx; nz = -nz; }
      const into = -(nx * ux + nz * uz) * (reach - f * reach); // so far through the wall it would go
      out.x += nx * into; out.z += nz * into;
      return true;
    }
    return false;
  }
  /** A house nobody told us the outline of, or its box: out of it by the shortest way. The walls of a box end where its roof begins: whoever is on it or comes in over the eaves meets none, and whoever it was loaded over walks out. */
  function post(c, x, y, z, out, r, k) {
    const px = out.x - c.x, pz = out.z - c.z;
    if (c.box) {
      const { ux, uz, hw, hd } = c.box, R = r * k, sx = x - c.x, sz = z - c.z, u = px * ux + pz * uz, v = -px * uz + pz * ux, a = hw + R - Math.abs(u), b = hd + R - Math.abs(v), was = Math.min(hw + R - Math.abs(sx * ux + sz * uz), hd + R - Math.abs(sz * ux - sx * uz)); // m he is in it, and was before this step
      if (a <= 1e-6 || b <= 1e-6 || was > R + 0.05 * k || pitched(c, clamp(u, -hw, hw), clamp(v, -hd, hd)) <= y + ABOVE) return false;
      const out_ = Math.min(a, b) - Math.max(0, was - EASE * k); if (out_ <= 1e-6) return false;
      const du = a < b ? Math.sign(u || 1) * out_ : 0, dv = a < b ? 0 : Math.sign(v || 1) * out_;
      out.x += du * ux - dv * uz; out.z += du * uz + dv * ux;
      return true;
    }
    const d = Math.hypot(px, pz), room = c.r + r * k;
    if (d >= room - 1e-6) return false;
    const s = d > 1e-6 ? room / d : 0;
    out.x = s ? c.x + px * s : c.x + room; out.z = s ? c.z + pz * s : c.z;
    return true;
  }
  return S;
}
