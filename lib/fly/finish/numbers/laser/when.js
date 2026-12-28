/**
 * When the laser is asked for roofs, and where: from the press of J for the ground one can come down to, nearest to its middle first; under the parachute and on foot for what lies round one; and in the
 * aircraft where somebody goes low and slowly over houses or looks down at them, as the numbers show (../show.js). One question at a time, never one twice, and no more bytes a minute than a
 * few pictures of the land weigh. Pure.
 */
const WIDE = { sill: 300, air: 260, foot: 170, seat: 240 }, ENOUGH = 0.7, BUDGET = 7e6, PURSE = { out: 32e6, seat: 14e6 }, MINUTE = 60e3; // true metres round the place, and the share of them that must be known; bytes a question, bytes a minute
const SPAN = (2 * Math.PI * 6378137) / 2 ** 14, N = 2 ** 14, IN_AIR = new Set(['fall', 'open', 'canopy', 'touch', 'rise']);

/** { x, z, r, out }: scene coordinates and true metres, out: he has left his seat; or null. at: { foot (runtime.foot), x, z, vx, vz (scene units a second), agl (m), speed (m/s), down: how steeply one looks down, 0..1 }. */
export function wish({ foot, x, z, vx = 0, vz = 0, agl, speed, down = 0 }) {
  if (foot?.on) {
    if (foot.mode === 'sill' && foot.reach) return { x: foot.reach.x, z: foot.reach.z, r: Math.min(WIDE.sill, Math.max(120, foot.reach.r)), out: true };
    return IN_AIR.has(foot.mode) ? { x: x + vx * 2, z: z + vz * 2, r: Math.max(WIDE.foot, Math.min(WIDE.air, 0.9 * agl)), out: true } : { x, z, r: WIDE.foot, out: true };
  }
  return (speed < 84 && agl < 430) || (down > 0.6 && speed < 130 && agl < 900) ? { x: x + vx * 3, z: z + vz * 3, r: WIDE.seat, out: false } : null;
}

/** ask(input): the door (ask.js), a promise; told(key): there is something new in that tile; land(key): what HOMES has read of it, or nothing while it does not stand (landOf of yard.js). */
export function createAsker({ ask, told, land = () => null, now = Date.now }) {
  const known = new Map(), spent = []; let busy = false, rest = 0; const stats = { asked: 0, told: 0, bytes: 0, failed: 0, last: null };
  /** The tiles the circle touches, the nearest first, and where its middle lies seen from each. */
  const tilesOf = ({ x, z, r }, k) => { const out = [], u = x / SPAN + N / 2, v = z / SPAN + N / 2, R = (r * k) / SPAN; for (let ty = Math.max(0, Math.floor(v - R)); ty <= Math.min(N - 1, Math.floor(v + R)); ty++) for (let tx = Math.floor(u - R); tx <= Math.floor(u + R); tx++) { const d = Math.hypot(Math.max(tx - u, 0, u - tx - 1), Math.max(ty - v, 0, v - ty - 1)); if (d < R) out.push({ tx, ty, at: [u - tx, v - ty], d }); } return out.sort((p, q) => p.d - q.d); };
  const has = (key, { x, z, r }, k) => known.get(key)?.some((q) => (q.land || !land(key)) && Math.hypot(q.x - x, q.z - z) / k + ENOUGH * r <= q.r) ?? false;
  return {
    stats, get busy() { return busy; },
    /** want: of wish(); k: scene units a true metre. */
    step(want, k) {
      const t = now(); if (!want || busy || t < rest) return; while (spent.length && t - spent[0][0] > MINUTE) spent.shift(); const purse = (want.out ? PURSE.out : PURSE.seat) - spent.reduce((n, [, b]) => n + b, 0); if (purse < BUDGET / 2) return;
      const tile = tilesOf(want, k).find(({ tx, ty }) => !has(`${tx}/${ty}`, want, k)); if (!tile) return; const { tx, ty, at } = tile, key = `${tx}/${ty}`; busy = true; stats.asked++;
      const own = land(key) ?? null; ask({ x: ((tx % N) + N) % N, y: ty, at, reach: want.r, budget: Math.min(BUDGET, purse), land: own }, { said: (part) => { stats.told += part.told; told(key); } }).then((got) => {
        busy = false; if (!got) { rest = now() + MINUTE / 4; return; } spent.push([now(), got.bytes]); stats.bytes += got.bytes; stats.last = got; if (got.cut) { rest = now() + MINUTE; return; } // null: nobody has flown there, or the line rests
        const r = !got.left || !got.done ? want.r : got.far; // as far as all is known; where a question brought nothing the next one would not either
        const list = known.get(key) ?? known.set(key, []).get(key); list.push({ x: want.x, z: want.z, r, land: !!own }); if (list.length > 40) list.shift();
      }, () => { busy = false; stats.failed++; rest = now() + MINUTE; });
    },
  };
}
