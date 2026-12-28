/** A home as the card draws it, asked in node: the house shader's own text (lib/fly/finish/homes/house-shader.js through _glsl-run.mjs) over the 16 words of its row. No card, no picture.
 *
 *    const run = houseRun();    run.walls(row)  ->  [{ code, L, H, storeys, p(u, v), n, door, cars, asks(u, v), colour(u, v) }]    run.things(row): the pieces of porch, chimney and deck
 *
 *  Everything in the frame of the home: x to the right of somebody on the street, y up from its floor, z to the street. code: 1 front 2 back 3 left 4 right, and 10 for each body. */
import { glsl } from './_glsl-run.mjs'; import { buildHouse } from '../../lib/fly/finish/homes/house-model.js'; import * as SHADER from '../../lib/fly/finish/homes/house-shader.js'; import { GROUND_GLSL } from '../../lib/fly/wild/forest-ground.js'; import { ROW_W, WORDS } from '../../lib/fly/finish/homes/row.js';

/** What node reads otherwise than the card: no precision, no derivatives, the top byte of a word, and level ground. */
const own = (t) => `uniform vec2 uBendCenter; uniform float uBendK;\n${t.replace(GROUND_GLSL, 'float wfHeight(vec2 p, float d) { return 0.; }').replace(/precision \w+ \w+;/g, '').replace(/\bhighp /g, '').replace(/#include[^\n]*/g, '').replace('return float(u >> 24);', 'return float(u >> 24 & 255u);')}`;
export function houseRun({ HOUSE, HOUSE_PARTS } = SHADER) {
  const stage = (m) => [glsl(own(m.vertex)), glsl(own(m.fragment))], [V, F] = stage(HOUSE), [W] = stage(HOUSE_PARTS), models = [false, true].map((parts) => [false, true].map((told) => buildHouse(0, parts, told)));
  /** Every piece that is there: { e, body, corners: [{ p, n, at, wall, paint, more, night, foot }] }. */
  const pieces = (row, parts = false) => {
    const words = Uint32Array.from(row), v = parts ? W : V, g = models[+parts][(words[3] >>> 28 & 3) === 2 ? 1 : 0], P = g.attributes.position.array, A = g.attributes.aPart.array, I = g.index.array, out = []; words[1] &= 0xffff0000; // it looks along +z
    v.set({ uHomeRows: (x, y) => { const o = (y * ROW_W + x) * 4; return Array.from(words.subarray(o % WORDS, o % WORDS + 4)); }, uHomeTile: Array.from({ length: 40 }, () => [0, 0, 0, 1]), uHomeEye: [0, 0, 1], uHomeBand: [0, 1e9, 1e9, 1e9], uHomeK: 1, uBendCenter: [0, 0], uBendK: 0, hWall: [0, 0, 0, 0], hPaint: [0, 0, 0], hAt: [0, 0, 0, 0], hRake: 0 }); // nothing is left of the home before
    for (let q = 0; q < I.length; q += 6) { const corners = []; for (const i of [I[q], I[q + 1], I[q + 2], I[q + 5]]) { if (!v.call('hmVertex', 0, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], [A[i * 4], A[i * 4 + 1], 0, 0])) return []; const p = v.get('hP').slice(); if (p[1] < -20) break; v.call('hmPass'); corners.push({ p, n: v.get('hN').slice(), ...Object.fromEntries([['at', 'vHmAt'], ['wall', 'vHmWall'], ['paint', 'vHmPaint'], ['more', 'vHmMore'], ['night', 'vHmNight'], ['foot', 'vHmFoot']].map(([k, name]) => [k, v.get(name).slice()])) }); } if (corners.length === 4) out.push({ e: P[I[q] * 3], body: A[I[q] * 4], corners }); }
    return out;
  };
  const between = (c, s, t, k) => c[0][k].map((_, j) => (c[0][k][j] * (1 - s) + c[1][k][j] * s) * (1 - t) + (c[3][k][j] * (1 - s) + c[2][k][j] * s) * t), TAKES = Object.entries({ vHmAt: 'at', vHmWall: 'wall', vHmPaint: 'paint', vHmMore: 'more', vHmNight: 'night', vHmFoot: 'foot' });
  const hand = (corners, s, t) => F.set({ ...Object.fromEntries(TAKES.map(([k, f]) => [k, between(corners, s, t, f)])), qOn: false, rOn: false, dOn: false, qShut: false, sLight: 0, hLamp: [0, 0, 0], hGlass: 0, uHomeNight: [0, 0, 0, 0], uHomeFestive: 0, __px: 0.01 });
  /** What a wall asks for at a point of it, u m along it and v m over the floor: { window, garage, door }, each { x, y: its middle, half } or null. */
  const asks = (corners, s, t) => {
    const at = (s) => { hand(corners, s, t); F.call('hTake'); F.call('hWallOf', F.get('vHmAt').slice(0, 2), [0.01, 0.01], [1, 1, 1]); return { u: F.get('vHmAt')[0], v: F.get('vHmAt')[1], ...Object.fromEntries(['qOn', 'qAt', 'qHalf', 'rOn', 'rAt', 'rHalf', 'dOn', 'dAt'].map((k) => [k, structuredClone(F.get(k))])) }; };
    const p = at(s), q = p.qOn || p.rOn || p.dOn ? at(s + 1e-6) : p, middle = (k) => ({ x: p.u - p[k][0] * (Math.sign((q[k][0] - p[k][0]) * (q.u - p.u)) || 1), y: p.v - p[k][1] }); // of two doors side by side one is drawn from right to left
    return { window: p.qOn ? { ...middle('qAt'), half: p.qHalf } : null, garage: p.rOn ? { ...middle('rAt'), half: p.rHalf } : null, door: p.dOn ? middle('dAt') : null };
  };
  const colour = (corners, s, t) => { hand(corners, s, t); return F.call('hSurface').slice(); };
  /** The upright pieces of its walls, up to the gutter. */
  const walls = (row) => pieces(row).filter((q) => q.e < 4 && q.corners[0].at[2] === 1).map(({ body, corners }) => {
    const [L, H, st] = corners[0].wall, us = corners.map((c) => c.at[0]), vs = corners.map((c) => c.at[1]), u0 = us[0], u1 = us[1], v0 = vs[0], v1 = vs[3], to = (u, v) => [(u - u0) / (u1 - u0), (v - v0) / (v1 - v0)];
    return { body, code: corners[0].at[3], L, H, storeys: Math.floor(st), n: corners[0].n, door: corners[0].more[0], cars: Math.round(corners[0].more[1]), corners, p: (u, v) => between(corners, ...to(u, v), 'p'), asks: (u, v) => asks(corners, ...to(u, v)), colour: (u, v) => colour(corners, ...to(u, v)) };
  });
  return { pieces, walls, things: (row) => pieces(row, true) };
}
