import { Vector3 } from 'three';
import { NM } from './sleigh-flight.js';

const GOLD = [1, 0.8, 0.36];
const REACH = 26; // CSS px round a star that a click still means
const c = new Vector3();
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

function star(h, x, y, r, alpha) {
  const look = { color: GOLD, edge: 1.6, alpha };
  h.line(x, y - r, x, y + r, 0.2 * r, look);
  h.line(x - r, y, x + r, y, 0.2 * r, look);
  const d = 0.42 * r;
  h.line(x - d, y - d, x + d, y + d, 0.14 * r, look);
  h.line(x - d, y + d, x + d, y - d, 0.14 * r, look);
}

/**
 * The only sign of him on the flight view: one small golden star on the heading tape, and one at his place in the sky with
 * the distance under it, or at the rim of the picture on the side he is on. him: { x, y, z } from the floating origin, scene
 * units, { m } to him, { bearing } degrees. v: hud-layout's view. Returns where they stand, for the hand: [{ x, y, r }].
 */
export function drawSanta(h, v, him, { camera, headingDeg, scale = 1, project, tape }) {
  const s = v.u * scale, spots = [], off = wrap(him.bearing - headingDeg), alpha = Math.min(1, him.alpha);
  if (alpha <= 0) return spots;
  if (tape) {
    const x = v.cx + Math.max(-32.5, Math.min(32.5, off)) * ((250 * s) / 32), y = 74 * s + 11 * s, in_ = Math.abs(off) <= 32;
    h.group('santa-tape', x - 12 * s, y - 12 * s, x + 12 * s, y + 12 * s, true);
    star(h, x, y, (in_ ? 9 : 7) * s, alpha * (in_ ? 1 : 0.6));
    spots.push({ x, y, r: REACH });
  }
  const p = project(him.x, him.y, him.z), rim = 46 * s;
  if (p && !p.behind && p.x > rim && p.x < v.w - rim && p.y > rim && p.y < v.h - rim) {
    const y = p.y - 20 * s;
    h.group('santa', p.x - 40 * s, y - 16 * s, p.x + 40 * s, y + 62 * s, true);
    star(h, p.x, y - 6 * s, 8 * s, alpha * 0.9);
    h.text(him.m < 0.95 * NM ? `${(him.m / NM).toFixed(1)} nm` : `${Math.round(him.m / NM)} nm`, p.x, p.y + 34 * s, 21 * s, { align: 0, edge: 1.6, alpha: alpha * 0.9 });
    spots.push({ x: p.x, y: p.y, r: REACH * 1.5 });
  } else {
    c.set(him.x, him.y, him.z).applyMatrix4(camera.matrixWorldInverse);
    const a = Math.atan2(c.y, c.x), x = v.cx + Math.cos(a) * (v.w / 2 - rim), y = v.cy - Math.sin(a) * (v.h / 2 - 2.6 * rim);
    h.group('santa', x - 16 * s, y - 16 * s, x + 16 * s, y + 16 * s, true);
    star(h, x, y, 10 * s, alpha * 0.9);
    spots.push({ x, y, r: REACH });
  }
  return spots;
}
