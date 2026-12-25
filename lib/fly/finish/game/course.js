import { frameAt, Line } from './line.js';
import { fromBase64, toBase64 } from './ghost.js';
import { BOX, LANDING } from './landing.js';

/**
 * A course file: 6 bytes a point (the step from the one before, in RES), rings by their distance along the line, and
 * the bot's splits by aircraft. Half a metre would do for the eye; the bends need the finer grain.
 */
const RES = 0.04; // m
const STEP = 40;

export function packCourse({ id, place, name, origin, line, rings, par, facts, tune, view }) {
  const from = Array.from(line.points.slice(0, 3), Math.round);
  const at = [...from];
  const b = new DataView(new ArrayBuffer(line.count * 6));
  line.points.forEach((v, i) => {
    const step = Math.round((v - at[i % 3]) / RES);
    at[i % 3] += step * RES; // what the reader will have: rounding never adds up
    b.setInt16(i * 2, step, true);
  });
  return {
    v: 1, id, place, name, origin, from, line: toBase64(new Uint8Array(b.buffer)),
    rings: rings.map((r) => [Math.round(r.s), Math.round(r.r[0]), Math.round(r.r[1])]), tune, view, facts, par,
  };
}

/** The file as the game uses it. */
export function unpackCourse(file) {
  if (file.v !== 1) throw Error('course version');
  const raw = new DataView(fromBase64(file.line).buffer);
  const points = new Float32Array(raw.byteLength / 2);
  const at = [...file.from];
  for (let i = 0; i < points.length; i++) points[i] = at[i % 3] += raw.getInt16(i * 2, true) * RES;
  const line = new Line(points, STEP);
  const gates = file.rings.map(([s, rx, ry]) => line.gate(s, rx, ry));
  if (file.runway) gates.push(boxOn(line, file.runway));
  return { ...file, frame: frameAt(...file.origin), line, gates };
}
/** The box on a landing's runway: a ring that lies down, its long side along the way. */
function boxOn(line, { at: [x, y, z], heading, rise }) {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const { aimM } = LANDING;
  return { s: line.length, c: { x: x + sin * aimM, y: y + rise * aimM + 0.25, z: z - cos * aimM }, n: { x: 0, y: 1, z: 0 }, u: { x: sin, y: rise, z: -cos }, v: { x: cos, y: 0, z: sin }, rx: BOX[0], ry: BOX[1], power: 5, lies: true };
}

/** The part of a course an aircraft flies: { gates, par: { aceMs, splits } or null, from }. Slow ones fly a part of it. A landing has no clock but floatM. */
export function courseFor(course, aircraftId) {
  const p = course.par?.[aircraftId];
  if (!p) return null;
  if (course.runway) return { gates: course.gates, from: 0, par: null, floatM: p.floatM };
  return { gates: course.gates.slice(p.from, p.to + 1), from: p.from, par: { aceMs: p.splits.at(-1), splits: p.splits } };
}

const loaded = new Map();
/** The course of a row of the catalogue, once. */
export function loadCourse(entry) {
  if (!loaded.has(entry.id)) {
    loaded.set(entry.id, entry.load().then((m) => unpackCourse(m.default ?? m)).catch((e) => { loaded.delete(entry.id); throw e; }));
  }
  return loaded.get(entry.id);
}
