import { SIDES, heightAt, wallAt } from './masses.js';

/**
 * The walls of a house while its openings are laid into them: what of them is free, what lies there already, what trim goes with them (facts.js says what H is).
 * An opening is laid where its wall is free: no other body, roof or porch stands before it, and its trim ends under the board of the eave. That keeps a window
 * off a corner, out of another roof, and no two boards in one place. Pure.
 */
export const DROP = 0.2, THICK = 0.17, CASING = { board: 0.17, band: 0.12, head: 0.24, brick: 0.056, none: 0 }; // m: from the gutter down to the boxed eave, of a roof; how far a trim stands over its hole
export const HEAD = 2.19, SILL = 0.73; // m over the floor of its storey: where the homes of the rows have their windows
export const MASON = new Set(['brick', 'ledge', 'ashlar', 'stucco']), TURN = { f: 0, r: Math.PI / 2, l: -Math.PI / 2, b: Math.PI };
export const r2 = (v) => Math.round(v * 100) / 100;

export const lowest = (m) => Math.min(...SIDES.filter((s) => m[s].t).map((s) => m[s].y)), mid = (m) => (m.x0 + m.x1) / 2;
export const friezeOf = (H) => (H.wood ? 0.155 : 0.115);
/** The slot a wall is made of where its openings are. */
export const slotAt = (H, m, s) => (s === 'f' && (H.front || m.accent) ? 'second' : 'wall');
/** The trim that goes with the stuff of a slot. */
export const trimOf = (H, slot) => { const stuff = H.paints[slot][0]; return stuff === 'stucco' ? 'band' : !MASON.has(stuff) ? 'board' : H.R.own(15) < 0.5 ? 'head' : 'brick'; };
/** From what height on the front gable of a body is of another stuff than its wall, with a board between the two; null: it is not. */
export function gableAt(H, m) {
  const y = m.f.t ? Infinity : Math.min(...['l', 'r'].map((s) => (m[s].t ? m[s].y + m[s].t * m[s].over : Infinity))) - 0.19;
  return Number.isFinite(y) && y > Math.max(H.F, m.foot ?? 0) + 2.3 && m.x1 - m.x0 > 1.8 && (H.shakes || (H.front && H.R.own(11) < 0.4)) ? r2(y) : null;
}
/** The holes of a body so far, a list a side. */
export function holesOf(H, w) { let of = H.holes.get(w.m); if (!of) H.holes.set(w.m, (of = {})); return (of[w.s] ??= []); }

/** The foremost wall at x that a man on the lawn meets, y high: [its line, its body], or null. */
export function foremost(masses, x, y) {
  let best = null; for (const m of masses) if (!m.open && !m.small && (m.foot ?? 0) < y && x > m.x0 + 0.02 && x < m.x1 - 0.02 && (!best || m.z1 > best[0]) && heightAt(m, x, m.z1 - 0.02) > y) best = [m.z1, m]; return best;
}

/** What of a body is asked a hundred thousand times, as plain numbers: its edges, its slopes, how low its eaves are. */
const plain = (m) => ({ m, x0: m.x0 - m.l.over, x1: m.x1 + m.r.over, z0: m.z0 - m.b.over, z1: m.z1 + m.f.over, f: m.f.t, r: m.r.t, b: m.b.t, l: m.l.t, fy: m.f.y, ry: m.r.y, by: m.b.y, ly: m.l.y, low: (m.open ? lowest(m) - DROP : m.foot ?? 0) - 0.03 });
/** Does a body fill this place, with its walls, its boxed eaves or its roof? */
function fills(p, x, y, z) {
  if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) return false; let top = Infinity; if (p.f) top = Math.min(top, p.fy + (p.z1 - z) * p.f); if (p.b) top = Math.min(top, p.by + (z - p.z0) * p.b); if (p.r) top = Math.min(top, p.ry + (p.x1 - x) * p.r); if (p.l) top = Math.min(top, p.ly + (x - p.x0) * p.l);
  if (y > top + 0.06) return false; const { m } = p; if (x > m.x0 - 0.04 && x < m.x1 + 0.04 && z > m.z0 - 0.04 && z < m.z1 + 0.04) return y > p.low;
  const under = (t, edge) => y > (t ? edge - DROP - 0.04 : top - 0.34); return (z > m.z1 && under(p.f, p.fy)) || (x > m.x1 && under(p.r, p.ry)) || (z < m.z0 && under(p.b, p.by)) || (x < m.x0 && under(p.l, p.ly));
}

/**
 * masses: the bodies (masses.js), the roof of a porch among them; blocks: what else stands before the walls, [x0, z0, x1, z1, how high]. A wall: { m: its body,
 * s: its side, at: the line it stands in, a, b: from and to, along x in front and behind, else along z; way: where out is; put: what is laid into it }.
 */
export class Walls {
  constructor(masses, blocks = []) {
    this.masses = masses; this.blocks = blocks;
    this.list = masses.filter((m) => !m.open && !m.small).flatMap((m) => SIDES.map((s) => { const x = s === 'f' || s === 'b'; return { m, s, at: wallAt(m, s), a: x ? m.x0 : m.z0, b: x ? m.x1 : m.z1, way: s === 'f' || s === 'r' ? 1 : -1, x, put: [], known: new Map() }; }));
    for (const w of this.list) w.near = masses.filter((m) => { if (m === w.m) return false; const [a, b] = w.x ? [m.x0 - m.l.over, m.x1 + m.r.over] : [m.z0 - m.b.over, m.z1 + m.f.over], [c, d] = w.x ? [m.z0 - m.b.over, m.z1 + m.f.over] : [m.x0 - m.l.over, m.x1 + m.r.over]; return b > w.a - 0.1 && a < w.b + 0.1 && (w.way > 0 ? c < w.at + 0.7 && d > w.at : d > w.at - 0.7 && c < w.at); }).map(plain); // whoever may stand before it
  }
  of(m, s) { return this.list.find((w) => w.m === m && w.s === s); }
  /** The place before a wall, u along it. */
  spot(w, u, out) { const v = w.at + w.way * out; return w.x ? [u, v] : [v, u]; }
  /** How high a wall goes at u: up to the boxed eave, or to the board under its gable. */
  top(w, u) { return Math.min(w.m[w.s].t ? w.m[w.s].y - DROP : Infinity, heightAt(w.m, ...this.spot(w, u, -0.02)) - THICK); }
  /** Is the wall seen at u between two heights, with nothing before it? Of two walls in one line the first body's is the one that is seen. */
  free(w, u, y0, y1, before = [0.06, 0.3, 0.6]) {
    if (y0 < (w.m.foot ?? 0)) return false;
    for (const m of this.masses) {
      if (m === w.m) break; const [a, b] = w.x ? [m.x0, m.x1] : [m.z0, m.z1]; if (m.open || Math.abs(wallAt(m, w.s) - w.at) > 0.03 || u < a - 0.12 || u > b + 0.12 || (m.foot ?? 0) > y1) continue;
      if (heightAt(m, ...this.spot(w, Math.min(b - 0.02, Math.max(a + 0.02, u)), -0.02)) > y0) return false;
    }
    if (!w.near.length && !this.blocks.length) return true; const n = Math.max(2, Math.ceil((y1 - y0) / 0.28)); for (let i = 0; i <= n; i++) for (const out of before) { // an eave is a foot thick
      const y = y0 + ((y1 - y0) * i) / n, [x, z] = this.spot(w, u, out); if (w.near.some((m) => fills(m, x, y, z)) || this.blocks.some(([x0, z0, x1, z1, top]) => x > x0 && x < x1 && z > z0 && z < z1 && y < top)) return false;
    }
    return true;
  }
  /** The stretches of a wall that are free between two heights and reach up to them: [[from, to]]. */
  fields(w, y0, y1) {
    const key = `${y0.toFixed(2)} ${y1.toFixed(2)}`; let out = w.known.get(key); if (out) return out; w.known.set(key, (out = [])); let from = null; const n = Math.max(1, Math.round((w.b - w.a) / 0.1)), at = (i) => w.a + ((w.b - w.a) * i) / n;
    for (let i = 0; i <= n; i++) {
      const ok = this.top(w, at(i)) > y1 && this.free(w, at(i), y0, y1); if (ok && from === null) from = at(i);
      if (from !== null && (!ok || i === n)) { const to = ok ? at(i) : at(i - 1); if (to - from > 0.3) out.push([from, to]); from = null; }
    }
    return out;
  }
  /** Is there room for something from u0 to u1 between two heights: free wall, and nothing laid there before? */
  room(w, u0, u1, y0, y1) { return this.fields(w, y0, y1).some(([a, b]) => u0 >= a - 0.005 && u1 <= b + 0.005) && !w.put.some((q) => u0 < q[1] && u1 > q[0] && y0 < q[3] && y1 > q[2]); }
  /** The same, as near to u as it goes, at most `far` beside it; wide: half of what it needs. -> where, or null. */
  near(w, u, wide, y0, y1, far = 0.9) { for (let d = 0; d <= far + 1e-6; d += 0.1) for (const v of d ? [u - d, u + d] : [u]) if (this.room(w, v - wide, v + wide, y0, y1)) return v; return null; }
  lay(w, u, wide, y0, y1) { w.put.push([u - wide, u + wide, y0, y1]); }
}
