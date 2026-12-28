/**
 * At the door of his aircraft his hands are where they hold on: the real body on its bones, in whole outings, against what the way out tells it (exit/holds.js). In the game the scale of the map goes on changing while he
 * flies north, in the outing's own reckoning it does not: with both in one sum his hands reached for a door ninety metres away, arms stretched out before him. Seen in the first film of an airliner, 28 December.
 */
import { worn } from './_kit-outing.mjs';
import { TYPES, check, imp } from './_physics-world.mjs';

const { TABLE } = await imp('finish/foot/exit/table.js'), { KT } = await imp('finish/foot/exit/rules.js'), { bone } = await imp('finish/foot/kit/arms.js'), T = await imp('true-scale.js'), only = process.argv[2], SPEED = { cessna: 105, glider: 65, mustang: 200, cockpit: 200 }, rows = [];
for (const id of TYPES) {
  if (only ? id !== only : ['a330', 'a350', 'b757', 'b787', 'b777', 'a220', 'airliner', 'crj', 'business', 'military'].includes(id)) continue; let pressed = 0, waits = 0, got = null; const off = [[], []];
  const { o } = await worn({ id, place: { x: -9.2278e6, z: -4.8677e6 }, land: () => 200, at: { alt: 1200, speed: (SPEED[TABLE[id].way] ?? 220) / KT, heading: 0.7 }, ways: true, fps: 30, sec: 9,
    before(kit, q) { T.setTrueScaleK(q.service.S.k * (1 + 1.3e-5)); const h = q.foot.exit?.holds; got = null; if (h) { const real = h.arms; h.arms = (w, s) => (got = real(w, s)); } }, // a hundred metres farther north
    script(q) { q.runtime.prompts ??= { push() {}, drop() {} }; if (q.t > 0.4 && !pressed) { pressed = 1; q.service.begin(); } if (q.foot.mode === 'sill' && q.foot.exit?.phase === 'edge' && ++waits === 8) q.press('j'); if (q.foot.mode === 'fall') q.over = true; } },
  (row, kit, q) => { if (!got || !row.body || !(q.foot.exit.open > 0.99)) return; const { now } = kit.self.body.arms; for (const i of [0, 1]) { const s = i ? 1 : -1, b = bone(s, 'palm') * 12 + 9, { at } = got[i]; off[i].push(Math.hypot(now[b] - s * at[0], now[b + 1] - at[1], now[b + 2] - at[2])); } });
  const mid = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] ?? NaN; rows.push({ id, way: TABLE[id].way, n: off[0].length, left: mid(off[0]), right: mid(off[1]), end: [off[0].at(-1), off[1].at(-1)], errors: o.errors });
}
const holds = rows.filter((r) => r.way !== 'ramp'), far = holds.filter((r) => !(Math.max(r.left, r.right) < 0.18 && Math.max(...r.end) < 0.06)); // on the way one lets go for a moment
check('everybody has something to hold on to', holds.every((r) => r.n > 20), holds.filter((r) => r.n <= 20).map((r) => `${r.id} ${r.n} ${r.errors[0]?.slice(0, 200) ?? ''}`).join(' | '));
check('and his hands are there, within what a glove hides (6 cm) at the edge; on the way, reaching, half of the time within a hand', !far.length, (far.length ? far : holds).slice(0, 8).map((r) => `${r.id} ${(100 * r.left).toFixed(0)} and ${(100 * r.right).toFixed(0)} cm, at the edge ${r.end.map((e) => (100 * e).toFixed(0)).join(' and ')}`).join(' | '));
process.exit(); // the kit's helpers would keep it waiting
