/** Every aircraft has a way out of its own, with rules one learns in one try (lib/fly/finish/foot/exit/): when one may leave, what one is told, what the aircraft does about it, that it never takes longer than some eight seconds and that nobody is ever stuck. */
import { TYPES, check, imp } from './_physics-world.mjs';
import { outing, smoothness } from './_foot-outing.mjs';

const { TABLE } = await imp('finish/foot/exit/table.js'), { KT, FT, mayLeave, pressed, tonnes, airAt } = await imp('finish/foot/exit/rules.js'), { wayDown, DOWN } = await imp('finish/foot/exit/down.js'), { atmosphere } = await imp('finish/flight/core.js');
const ias = (tas, y) => tas * Math.sqrt(atmosphere(y, {}).rho / 1.225) * KT, short = [];

check('all 27 have a row', TYPES.length === 27 && TYPES.every((id) => TABLE[id]), TYPES.filter((id) => !TABLE[id]).join(' '));
check('the air is the air: 101.3 kPa at the sea, 26.5 at 10 km', Math.abs(airAt(0) - 101.325) < 0.01 && Math.abs(airAt(10000) - 26.44) < 0.1, `${airAt(10000).toFixed(2)}`);
const a320 = tonnes(TABLE.a320, 31000 / FT); check('eight tonnes hold the door of an A320 shut at 31,000 ft', a320 > 7 && a320 < 9.2, a320.toFixed(1));
check('nothing holds the door of a Cessna', pressed(TABLE.prop, 3000) === 0);
// Low and at an ordinary speed everybody gets out at once; from cruise height nobody through a door.
const slow = { prop: 110, glider: 70, 'warbird-prop': 230 };
check('at 2,000 ft and an easy speed J goes at once, for all of them', TYPES.every((id) => mayLeave(id, { y: 700, ground: 90, ias: slow[id] ?? (TABLE[id].way === 'cockpit' ? 240 : 260) }).ok), TYPES.filter((id) => !mayLeave(id, { y: 700, ground: 90, ias: slow[id] ?? (TABLE[id].way === 'cockpit' ? 240 : 260) }).ok).join(' '));
check('at 35,000 ft no door opens', TYPES.filter((id) => TABLE[id].way !== 'cockpit').every((id) => !mayLeave(id, { y: 10668, ground: 0, ias: 200 }).ok));
check('a fighter that is too fast has its seat', TYPES.filter((id) => TABLE[id].way === 'cockpit').every((id) => mayLeave(id, { y: 700, ias: 420 }).does?.seat === true));
check('over high land nobody is sent into the ground', TYPES.every((id) => { const m = mayLeave(id, { y: 9500, ground: 4300, ias: 180 }); return m.ok || m.does.seat || m.does.y > 4300 + 600; }));
for (const id of TYPES) for (const [y, v] of [[10668, 260], [9000, 480], [600, 520]]) { const m = mayLeave(id, { y, ground: 0, ias: v }); if (!m.ok) short.push(m.why, m.cure); }
check('what one is told is one short line and one shorter one', short.every((s) => s && s.length <= 62) && short.length > 60, `longest ${Math.max(...short.map((s) => s.length))}`);
check('and no word a passenger would not know', !short.some((s) => /differential|pressuri|decompress|IAS|KIAS|AGL|MSL|psi/i.test(s)));
{ const all = [200, 900, 3000, 6400, 10000].map((h) => wayDown({ y0: 3048 + h, y1: 3048, v0: 250, v1: 80 })); check('the way down never lasts longer than eight seconds', all.every((w) => w.sec <= DOWN.most) && DOWN.most <= 8, all.map((w) => w.sec.toFixed(1)).join(' '));
  check('it ends level, at the height and the speed of the door', all.every((w) => { const e = w.at(w.sec); return Math.abs(e.y - 3048) < 0.01 && Math.abs(e.speed - 80) < 0.01 && Math.abs(e.pitch) < 1e-3 && Math.abs(e.bank) < 1e-3; })); }

/** Whole outings, one for each type and case. alt m, speed kt indicated. */
const fly = (id, { alt, kt, script, sec = 60, land = () => 200 }) => outing({ id, place: { x: -9.22e6, z: -4.87e6 }, land, at: { alt, speed: kt / KT / Math.sqrt(atmosphere(alt, {}).rho / 1.225), heading: 0.7 }, ways: true, sec, fps: 60, script });
const told = (o) => { o.runtime.prompts = { push() {}, drop() {} }; return { get length() { return o.foot.refuses?.times ?? 0; } }; };
const rows = [];
for (const id of TYPES) {
  const row = TABLE[id]; let prompts = null, asked = null, out = null, at = null;
  const o = fly(id, { alt: 10668, kt: row.way === 'cessna' || row.way === 'glider' ? 80 : 250, script: (q) => {
    prompts ??= told(q); if (q.t > 0.5 && asked === null) { asked = q.t; q.service.begin(); } if (asked !== null && at === null && q.t > asked + 1.5) { at = q.t; if (!q.foot.on) q.service.begin(); }
    if (q.foot.on && q.foot.mode === 'sill' && q.foot.exit?.phase === 'edge' && out === null) { out = q.t; q.press('j'); } if (q.foot.mode === 'fall' && q.foot.since > 1.2) q.over = true;
  }, sec: 25 });
  rows.push({ id, prompts, sec: out === null ? null : out - at, y: o.rows.at(-1).jet.y, mode: o.rows.at(-1).mode, errors: o.errors, smooth: smoothness(o.rows.slice(4)) });
}
const own = rows.filter((r) => TABLE[r.id].way === 'liner');
check('from cruise height: told first, then it goes down and one stands at the door', own.every((r) => r.prompts.length === 1 && r.sec !== null && r.mode === 'fall' && r.y < 4300), own.filter((r) => !(r.prompts.length === 1 && r.sec !== null && r.mode === 'fall' && r.y < 4300)).map((r) => `${r.id} ${r.prompts.length} ${r.sec} ${r.mode} ${r.y.toFixed(0)}`).join(', '));
check('no longer than eight seconds down and three and a half at the door', own.every((r) => r.sec < 11.8), `at most ${Math.max(...own.map((r) => r.sec ?? 99)).toFixed(1)} s`);
check('nobody was thrown back into his seat', rows.every((r) => !r.errors.length), rows.filter((r) => r.errors.length).map((r) => `${r.id}: ${r.errors[0].slice(0, 160)}`).join(' | '));
// J is always answered, in the very next picture, by whatever knows the reason: a pen that writes down what is drawn, an aircraft that is told of the jerk.
{
  const { createRefusal } = await imp('finish/foot/exit/refusal.js'), said = [], jerks = [], tones = []; let R = null;
  const node = () => ({ connect() {}, disconnect() {}, start() { tones.push(1); }, stop() {}, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} } });
  const runtime = { finishFlight: { event: (e) => jerks.push(e) }, audio: { ctx: { state: 'running', currentTime: 0, destination: {}, createOscillator: node, createGain: node } } }, pen = { alpha: 1, group() {}, ring() {}, line() {}, box() {}, width: (s, z) => 0.45 * z * s.length, text(s, x, y, z) { said.push([s, x, y, z, pen.alpha]); }, phrase(s, x, y, z) { said.push([s, x, y, z, pen.alpha]); } }, v = { w: 5120, h: 1440, u: 1440 / 1080, cx: 2560 };
  R = createRefusal(runtime); R.tell({ why: '390 kt: too fast to climb out', cure: 'again: the ejection seat' }, 9); R.draw(pen, v, { dt: 1 / 60 }); R.draw(pen, v, { dt: 1 / 60 });
  check('a refused J is heard and felt at once', jerks.length === 1 && jerks[0].type === 'bump' && tones.length === 4, `${tones.length} tones, ${jerks.length} jerk`);
  check('and seen within a tenth of a second, in letters of two hand\'s breadths and near the middle', said.length > 2 && said.at(-1)[4] > 0.6 && said.every(([, , y, z]) => y > 0.2 * v.h && y < 0.5 * v.h && z >= 50), said.slice(-3).map(([s, , y, z]) => `"${s}" ${z.toFixed(0)} px at ${(y / v.h).toFixed(2)}`).join(', '));
  for (let i = 0; i < 60 * 9.5; i++) R.draw(pen, v, { dt: 1 / 60 }); const n = said.length; R.draw(pen, v, { dt: 1 / 60 }); check('and it is gone when a second J is no longer meant for it', said.length === n && !R.told);
}
