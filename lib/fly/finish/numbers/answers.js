import { address } from './names.js';

/**
 * runtime.numbers: which house stands here, what is it called. Out of what the worker tells of every tile (tile.js, tell()): only what a register says and
 * where it is certain whose it is. Scene coordinates; pure but for what is handed in.
 *
 *   ready         the open data of the tile one is over are here, also with nothing in them
 *   near(x, z, r) houses with a number within r true metres, the nearest first: { number, street, town, x, y, z, front, sure, id }; y: the top of the house, over the sea (the land, where nobody draws one); front: the heading it looks at (radians)
 *   under(x, z)   the one whose walls hold the place, two metres beside them at most, or null
 *   say(x, z)     one line: "14 Main Street, Powell"; without a house the street, without a street the town, without a town nothing
 */
const N = 2 ** 14, SPAN = (2 * Math.PI * 6378137) / N, STEP = 7, STREET = 60, TOWN = 1500;

/** tiles: () => the tiles of HOMES (homes-engine.js), at: () => [x, z] of the player, k: () => map units a true metre there, land(x, z): m over the sea or null. */
export function createAnswers({ tiles, at, k, land }) {
  const reaches = new WeakMap(), reachOf = (q) => { let r = reaches.get(q); if (r === undefined) { r = 0; for (let i = 0; i < q.n; i++) r = Math.max(r, Math.hypot(q.at[i * STEP + 4], q.at[i * STEP + 5])); reaches.set(q, r); } return r; }; // m from the middle of the largest house to its corner
  const keyOf = (x, z) => `${Math.floor(x / SPAN + N / 2)}/${Math.floor(z / SPAN + N / 2)}`, corner = (t) => [(t.tx - N / 2) * SPAN, (t.ty - N / 2) * SPAN];
  /** Every told house whose middle lies within reach(told) map units: visit(tile, index, east, south of it, distance). */
  function around(x, z, reach, visit) {
    for (const t of tiles().values()) {
      const q = t.told; if (!q?.n) continue; const [cx, cz] = corner(t), r = reach(q); if (x < cx - r || z < cz - r || x > cx + SPAN + r || z > cz + SPAN + r) continue;
      for (let i = 0; i < q.n; i++) { const dx = x - cx - q.at[i * STEP] * SPAN, dz = z - cz - q.at[i * STEP + 1] * SPAN; if (Math.abs(dx) < r && Math.abs(dz) < r) { const d = Math.hypot(dx, dz); if (d < r) visit(t, i, dx, dz, d); } }
    }
  }
  const words = (t, i) => ({ number: t.told.number[i], street: t.told.street.list[t.told.street.of[i]], town: t.told.town.list[t.told.town.of[i]] });
  function house(t, i) {
    const { told: q } = t, [cx, cz] = corner(t), o = i * STEP, x = cx + q.at[o] * SPAN, z = cz + q.at[o + 1] * SPAN;
    return { ...words(t, i), x, y: (land(x, z) ?? 0) + q.at[o + 6], z, front: (Math.atan2(q.at[o + 2], -q.at[o + 3]) + 2 * Math.PI) % (2 * Math.PI), sure: q.sure[i] / 255, id: `${t.tx}/${t.ty}/${i}` };
  }
  /** Tile and index of the house whose walls hold the place: of two that do the one it lies deeper in, for its size (a school reaches round its neighbours); beside all of them the nearest. */
  function holds(x, z) {
    const m = k(); let best = null, near = 2;
    around(x, z, (q) => (reachOf(q) + 2) * m, (t, i, dx, dz) => { const { at: q } = t.told, o = i * STEP, fx = q[o + 2], fz = q[o + 3], out = Math.max(Math.abs(dx * fz - dz * fx) / m - q[o + 4], Math.abs(dx * fx + dz * fz) / m - q[o + 5]), far = out < 0 ? out / (q[o + 4] * q[o + 5]) : out; if (far < near) { near = far; best = [t, i]; } });
    return best;
  }
  /** The name of the street that runs nearest, STREET metres off at most. */
  function street(x, z) {
    let best = '', near = STREET * k();
    for (const t of tiles().values()) {
      const q = t.streets; if (!q) continue; const [cx, cz] = corner(t); if (x < cx - near || z < cz - near || x > cx + SPAN + near || z > cz + SPAN + near) continue; const u = (x - cx) / SPAN, v = (z - cz) / SPAN;
      for (let i = 0; i < q.of.length; i++) { const [ax, ay, bx, by] = q.at.subarray(i * 4, i * 4 + 4), ex = bx - ax, ey = by - ay, w = Math.min(1, Math.max(0, ((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey || 1))), d = Math.hypot(u - ax - ex * w, v - ay - ey * w) * SPAN; if (d < near) { near = d; best = q.list[q.of[i]]; } }
    }
    return best;
  }
  return {
    get ready() { const t = tiles().get(keyOf(...at())); return !!t && (t.state === 'none' || ((t.state === 'live' || t.state === 'here') && (t.truth ?? 'here') === 'here')); }, // truth: homes-engine.js; among towers nobody asks for it
    near(x, z, r = 60) { const list = []; around(x, z, () => r * k(), (t, i, dx, dz, d) => list.push([d, t, i])); return list.sort((a, b) => a[0] - b[0]).map(([, t, i]) => house(t, i)); },
    under(x, z) { const h = holds(x, z); return h && house(...h); },
    say(x, z) {
      const h = holds(x, z); if (h) return address({ ...words(...h), country: h[0].told.country });
      let town = '', near = Infinity; around(x, z, () => TOWN * k(), (t, i, dx, dz, d) => { if (d < near) { near = d; town = words(t, i).town; } });
      return address({ street: street(x, z), town });
    },
  };
}
