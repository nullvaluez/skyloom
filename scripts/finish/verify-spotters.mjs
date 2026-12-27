// FINISH_SPOTTERS in node: twenty passes and what a man with a camera would say to each.
// And the service that watches a whole pass, over a valley made here: who says what, who stands where, what it costs.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { finder, verdict, worth } from '../../lib/fly/finish/spotters/judge.js';

const RAD = Math.PI / 180, KT = 1 / 1.943844, JET = { length: 15, span: 10 }, LINER = { length: 63, span: 60 };
/** Heading, pitch, bank (right wing down) in degrees as a quaternion of the game: x east, y up, z south, nose -z. */
function attitude(h, p, b) {
  const mul = (a, c) => [a[3] * c[0] + a[0] * c[3] + a[1] * c[2] - a[2] * c[1], a[3] * c[1] - a[0] * c[2] + a[1] * c[3] + a[2] * c[0], a[3] * c[2] + a[0] * c[1] - a[1] * c[0] + a[2] * c[3], a[3] * c[3] - a[0] * c[0] - a[1] * c[1] - a[2] * c[2]];
  const half = (d) => [Math.sin((d * RAD) / 2), Math.cos((d * RAD) / 2)], [sy, cy] = half(-h), [sx, cx] = half(p), [sz, cz] = half(-b);
  return mul(mul([0, sy, 0, cy], [sx, 0, 0, cx]), [0, 0, sz, cz]);
}
/** He looks north; the aircraft goes by from left to right (heading 90) `off` metres in front and `below` metres under him. bank > 0: right wing down, toward him. */
function pass({ off = 230, below = 60, kt = 420, bank = 0, roll = 0, heading = 90, sun = [0.3, 0.5, 0.8], reheat = 0, vapour = 0, craft = JET, behind = true, n = 1, only = null }) {
  const v = kt * KT, dir = [Math.sin(heading * RAD), 0, -Math.cos(heading * RAD)], vel = dir.map((d) => d * v), q = attitude(heading, 0, bank), best = { score: -1 };
  for (let t = -4; t <= 4; t += 1 / 60) {
    if (only && (t < only[0] || t > only[1])) continue;
    const rel = [vel[0] * t, -below, -off + vel[2] * t], f = finder({ rel, q, vel, p: roll * RAD, qr: 0, r: 0, n, reheat, vapour }, craft, sun && sun.map((s) => s / Math.hypot(...sun))), score = worth(f);
    if (score > best.score) Object.assign(best, { score, t, f });
  }
  return { ...best, says: verdict(best.f, behind) };
}
const TABLE = [
  ['banked toward him, burner, vapour, sun on it', { bank: 52, reheat: 1, vapour: 0.8, n: 5 }, 'Cover', /Nothing/],
  ['the same in the evening, no burner', { bank: 50, vapour: 0.7, n: 5, sun: [0.7, 0.16, 0.7] }, 'Cover', /Nothing/],
  ['banked toward him, dry', { bank: 35 }, 'Keeper', /burner|Lean/],
  ['on its side: a plan, not a picture', { bank: 75, reheat: 1 }, 'Keeper', /less bank/],
  ['wings level, far below him', { below: 120, off: 200 }, 'Keeper', /burner|Lean/],
  ['wings level at his height', { below: 5 }, 'Good', /top/],
  ['banked away, the belly', { bank: -60, below: 20 }, 'Good', /top/],
  ['banked away with everything lit', { bank: -60, below: 20, reheat: 1, vapour: 1 }, 'Good', /top/],
  ['banked, against the sun', { bank: 40, sun: [0, 0.2, -1] }, /Good|Keeper/, /sun was behind/],
  ['above the ridge, against the sky', { bank: 55, below: -40, behind: false }, 'Good', /ridge|top/],
  ['a kilometre and a half away', { off: 1500, below: 100, bank: 50 }, 'Good', /closer/],
  ['four kilometres away', { off: 4000, below: 100, bank: 50 }, null],
  ['thirty metres away at 550 knots', { off: 28, below: 10, kt: 550, bank: 20, only: [-0.12, 0.12] }, 'Soft', /room/],
  ['rolling as it goes by', { bank: 50, roll: 200 }, 'Soft', /steady/],
  ['a slow roll does no harm', { bank: 50, roll: 15 }, 'Keeper', /./],
  ['he looked up too late', { only: [1.6, 4] }, 'Tail only', /leaving/],
  ['a heavy one, level, below him', { craft: LINER, off: 420, below: 150, kt: 240 }, 'Keeper', /./],
  ['at night, banked', { bank: 55, sun: null, reheat: 1 }, /Good|Keeper/, /./],
  ['slow and banked, a long shutter', { kt: 200, bank: 60 }, 'Keeper', /./],
  ['fast, with room, on the line', { kt: 620, off: 320, below: 90, bank: 50, reheat: 1, vapour: 0.6, n: 6 }, 'Cover', /Nothing/],
];
let red = 0;
for (const [what, how, word, why] of TABLE) {
  const { says, f, t, score } = pass(how), ok = word == null ? says == null : says && (word instanceof RegExp ? word.test(says.word) : says.word === word) && why.test(says.why);
  if (!ok) red++;
  if (says) assert.ok(f.fill * f.crop > 0.34 && f.fill * f.crop < 0.7, `${what}: the aircraft takes ${(f.fill * f.crop).toFixed(2)} of the print's width`); // a third to two thirds, always
  if (!ok || process.argv.includes('-v')) console.log(ok ? 'ok ' : 'RED', what.padEnd(48), says ? `${says.word}: ${says.why}` : 'nothing', `score ${score.toFixed(2)} t ${t.toFixed(2)} ${f.mm.toFixed(0)} mm 1/${(1 / f.open).toFixed(0)} fill ${f.fill.toFixed(2)} ahead ${f.ahead.toFixed(2)} top ${f.top.toFixed(2)} room ${(f.room * 1e3).toFixed(1)} rest ${(f.rest * 1e3).toFixed(1)} streak ${f.streak.toFixed(3)}`);
}
assert.equal(red, 0, `${red} of ${TABLE.length} passes are judged as nobody would`);
assert.equal(TABLE.length, 20);
console.log('spotters: 20 passes judged as a photographer would');

register('../_node-resolve.mjs', import.meta.url);
Object.assign(globalThis, { window: globalThis, localStorage: { getItem: () => null, setItem() {} }, document: { createElement: () => ({ getContext: () => null }), addEventListener() {} } });
const { Euler } = await import('three'), { createSpotters, toScene } = await import('../../lib/fly/finish/spotters/service.js'), { PLACES } = await import('../../lib/fly/finish/spotters/places.js');
const { createFlightState } = await import('../../lib/fly/finish/flight/state.js'), { picture } = await import('../../lib/fly/finish/image/skylight.js'), { frameData } = await import('../../lib/fly/finish/image/frame-block.js');
picture.sunDeg = 33; [0.4, 0.55, -0.7].forEach((v, i) => { frameData.sunDir[i] = v; });
const loop = PLACES[0], east = loop.stands[0], home = toScene(loop.lat, loop.lon), k = 1 / Math.cos(loop.lat * RAD), E = 6378137;
/** Flies past `off` metres beside the middle of the valley, heading south-west, and leans at the people. */
function flyBy({ off = 0, bank = -34, kt = 420, high = 85, back = 1800 }) {
  const st = createFlightState(), said = [], hd = 225 * RAD, across = { x: Math.cos(hd), z: Math.sin(hd) }, v = kt * KT;
  const ground = (lon, lat) => { const p = toScene(lat, lon), a = ((p.x - home.x) * across.x + (p.z - home.z) * across.z) / k; return { elev: 270 + Math.min(230, Math.max(0, Math.abs(a) - 50) * 0.8), tileZ: 15 }; };
  const runtime = { flightState: st, engine: { getGroundAt: ground }, prompts: { push: (p) => said.push(p.text), drop() {} }, input: { consumePress: () => false }, flight: { dynamics: { F: { L: 16, b: 11 } } }, replay: { state: 'off' }, aircraftFx: { vapor: 0 } };
  const sp = createSpotters(runtime), root = sp.people.root, eye = { position: { x: 0, y: 400, z: 0 }, aspect: 2 }; const times = []; let up = 0, glints = 0;
  Object.assign(st, { mode: 'free', k, tas: v, agl: high, heading: hd, bank: bank * RAD, n: 2 }); st.vel.set(Math.sin(hd) * v, 0, -Math.cos(hd) * v); st.q.setFromEuler(new Euler(0, -hd, -bank * RAD, 'YXZ'));
  for (let s = -back; s < 2600; s += v / 60) {
    st.t += 1 / 60; st.pos.set(home.x + (Math.sin(hd) * s + across.x * off) * k, 270 + high, home.z + (-Math.cos(hd) * s + across.z * off) * k); eye.position.x = st.pos.x - Math.sin(hd) * 40 * k; eye.position.z = st.pos.z + Math.cos(hd) * 40 * k;
    const t0 = performance.now(); sp.frame(1 / 60); sp.people.frame(1 / 60, eye, 1440); times.push(performance.now() - t0);
    for (const m of root.children) if (m.morphTexture?.image.data.some((x, j) => j % 2 === 1 && x > 0.8)) up++;
    if (root.children.at(-1).geometry.attributes.aAt.array.some((x, j) => j % 4 === 3 && x > 0.4)) glints++;
  }
  // Enter belongs to him while his sentence stands, and to nobody here before.
  let asked = 0; sp.darkroom.open = () => { asked++; return true; }; runtime.input.consumePress = () => true; sp.keys();
  // A matrix on the card has 32 bits: seven million metres from its origin it knows half metres, and round people turn to folded paper.
  const most = Math.max(...root.children.slice(0, 3).flatMap((m) => Array.from({ length: m.count }, (_, i) => Math.max(Math.abs(m.instanceMatrix.array[i * 16 + 12]), Math.abs(m.instanceMatrix.array[i * 16 + 14])))), ...Array.from(root.children.at(-1).geometry.attributes.aAt.array, Math.abs));
  const people = root.children.slice(0, 3).reduce((sum, m) => sum + m.count, 0);
  sp.dispose();
  return { said, asked, most, home: root.position.x, last: sp.last, up, glints, people, perFrame: times.sort((a, b) => a - b)[times.length >> 1] }; // the middle one: this PC is seldom alone
}
const good = flyBy({}), far = flyBy({ off: 7500 }), sky = flyBy({ high: 250, bank: -50 });
assert.equal(good.said.length, 1, `one sentence, not ${good.said.length}: ${good.said}`);
assert.match(good.said[0], /^(Keeper|Good|Cover)\. A print from Cad (East|West)$/);
assert.equal(good.asked, 1, 'Enter brings the print while the sentence stands');
assert.equal(far.asked, 0, 'and nothing where nothing was said');
assert.ok(good.up > 30, 'after a good pass arms go up');
assert.ok(good.glints > 20, 'a front lens throws the sun back on the way in');
assert.ok(good.last.land && !sky.last.land, 'he knows whether the hillside or the sky stands behind the aircraft');
assert.ok(good.most < 20000, `people and glints are kept ${good.most.toFixed(0)} m from their own origin: too far for 32 bits`);
assert.ok(Math.abs(good.home - home.x) < 1, 'and their origin is the place itself');
assert.equal(good.people, east.people + loop.stands[1].people);
assert.equal(far.said.length + far.up, 0, 'nobody says anything about somebody seven kilometres away');
assert.ok(good.perFrame < 0.25, `${good.perFrame.toFixed(3)} ms a frame`);
console.log(`spotters: ${good.said[0]}; ${good.people} people, arms up, glints; ${(good.perFrame * 1000).toFixed(0)} microseconds a frame beside them`);
