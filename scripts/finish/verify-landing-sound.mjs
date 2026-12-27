/** FINISH_LANDING: what a landing sounds like, by numbers. The wheels' own program (public/finish/landing/sound/wheels.js) runs here as it does on the audio thread; the rest plays on a clockwork that only counts. */
import fs from 'node:fs';
globalThis.__flyFinishLandingOverride = { enabled: true };
const { check, imp } = await import('./_physics-world.mjs');
const DIR = new URL('../../public/finish/landing/sound/', import.meta.url);
const table = JSON.parse(fs.readFileSync(new URL('sound.json', DIR), 'utf8'));
const code = fs.readFileSync(new URL('../../lib/fly/finish/landing/sound.js', import.meta.url), 'utf8');
const missing = [...code.matchAll(/say\('([a-z-]+\d?)'/g)].map((m) => m[1]).filter((n) => !table.cues[n]);
check('every short sound the landing asks for is in its file', !missing.length, missing.join(', '));

// ---- the wheels' program ----
let Wheels;
globalThis.sampleRate = 48000;
globalThis.AudioWorkletProcessor = class {};
globalThis.registerProcessor = (_, c) => { Wheels = c; };
new Function(fs.readFileSync(new URL('wheels.js', DIR), 'utf8'))();
/** v(t) m/s for sec: the two voices, and when the main wheels met a joint. */
function roll(v, sec, more = {}) {
  const w = new Wheels();
  const [joints, groan, at] = [[], [], []];
  for (let i = 0; i < (sec * 48000) / 128; i++) {
    const t = (i * 128) / 48000;
    const a = [new Float32Array(128)];
    const b = [new Float32Array(128)];
    const n = w.n[0];
    const p = { speed: [v(t)], load: [1], nose: [1], foot: [0], rough: [0], pitch: [1], base: [6] };
    for (const [k, x] of Object.entries(more)) p[k] = [x];
    w.process([], [a, b], p);
    if (w.n[0] > n) at.push(t);
    joints.push(...a[0]);
    groan.push(...b[0]);
  }
  return { at, rms: (x) => Math.sqrt(x.reduce((s, y) => s + y * y, 0) / x.length), joints, groan };
}
const beats = [60, 20, 6].map((v) => { const { at } = roll(() => v, 8); return (at.at(-1) - at[1]) / (at.length - 2) / (7.6 / v); });
check('the joints of the runway beat by the way that is rolled: every 7.6 m, at 60, 20 and 6 m/s', beats.every((b) => Math.abs(b - 1) < 0.03), beats.map((b) => b.toFixed(3)).join(' '));
const slow = roll((t) => Math.max(0, 60 - 7 * t), 9);
const gaps = slow.at.slice(1).map((t, i) => t - slow.at[i]);
check('braking, the beat only gets slower', gaps.slice(1).every((g, i) => g > gaps[i] - 0.004), `${(1 / gaps[1]).toFixed(1)} a second, at the end ${(1 / gaps.at(-1)).toFixed(1)}`);
const [free, braked, stands] = [roll(() => 8, 2), roll(() => 8, 2, { foot: 1 }), roll(() => 0, 2, { foot: 1 })];
check('the brakes groan when somebody stands on them, not when it rolls free, and not when it stands', free.rms(free.groan) < 1e-6 && braked.rms(braked.groan) > 0.03 && stands.rms(stands.groan) < 1e-6 && stands.rms(stands.joints) < 1e-6, `${braked.rms(braked.groan).toFixed(3)}`);
const dB = (x) => 20 * Math.log10(x);
const [full, half] = [1, 0.5].map((foot) => { const r = roll(() => 8, 6, { foot }); return dB(r.rms(r.groan)); });
check('the groan is as loud as the foot, and no louder than the other voices of the ground (-20 dB)', Math.abs(full + 20) < 3 && Math.abs(full - half - 6) < 2, `${full.toFixed(1)} dB, half the foot ${half.toFixed(1)} dB`);
const fast = roll(() => 60, 6);
check('a joint is a knock under the wheels and no drum', Math.max(...fast.joints.filter((_, i) => i % 7 === 0).map(Math.abs)) < 0.5 && Math.abs(dB(fast.rms(fast.joints)) + 20) < 3, `${dB(fast.rms(fast.joints)).toFixed(1)} dB`);
const loud = roll(() => 70, 6, { load: 1.4, nose: 1.4, foot: 1 });
check('nothing in it goes over full scale', [loud.joints, loud.groan].every((x) => x.every((y) => Math.abs(y) <= 1)));

// ---- the whole on a clockwork: which sound answers which moment, and that nothing is built while it only rolls ----
const { LandingSound } = await imp('finish/landing/sound.js');
let built = 0;
const node = () => { built++; const param = () => ({ value: 0, setTargetAtTime() {} }); return new Proxy({ connect: (x) => x, disconnect() {}, start() {}, gain: param(), playbackRate: param() }, {}); };
const said = [];
const levels = {};
const audio = { ctx: { createGain: node, createBufferSource: node }, engine: {}, inside: {}, outside: {}, loops: {}, table: { cues: {} }, loading: null, fetchSound: async (n) => (n.endsWith('.json') ? table : {}), byTheGround: () => true, cue: (name, { level } = {}) => { built += 3; levels[name.replace('landing-', '')] = level; said.push(name.replace('landing-', '')); } };
const sound = new LandingSound(audio);
await sound.bring();
const F = { m: 70000, eng: 'fan', stop: 0.4, L: 37, ias: { slow: 70 } };
const wheel = (on) => ({ on, load: +on, skid: 0 });
const s = { mode: 'free', grounded: false, surface: null, eas: 72, tas: 72, ax: 0, vel: { x: 0, y: -0.7, z: -72 }, view: { inside: false }, wheels: [0, 1, 2].map(() => wheel(false)), surf: { gear: 0, flap: 0, spoiler: 0, reverse: 0, brake: 0 }, events: [] };
const L = { phase: 'approach', since: 5, along: -900, fast: 0, error: 0, cross: 0, verdict: 'good', foot: 0, events: [], strip: {}, result: { quality: 'Smooth' } };
const frame = (events = [], n = 1) => { for (let i = 0; i < n; i++) { L.events = i ? [] : events; for (const w of s.wheels) w.spin = w.on ? Math.min(-s.vel.z, (w.spin ?? 0) + 15) : 0; sound.each(s, L, 1 / 60, F); sound.hear(s, L, { F, glide() {}, step: 1 / 60, quiet: 1, spool: 0.3 }); } return said.splice(0); };
frame();
const answers = { taken: 'yes', refused: 'refused', round: 'away', chute: 'chute' };
const deaf = Object.entries(answers).filter(([type, name]) => !frame([{ type }]).includes(name)).map(([type]) => type);
check('taken, refused, go round and the parachute each have their sound', !deaf.length, deaf.join(', '));
{
  L.phase = 'approach'; frame([], 60); const open = sound.breath; L.phase = 'flare'; frame([], 90); const held = sound.breath; s.grounded = true; frame([], 12); const out = sound.breath; Object.assign(s, { grounded: false }); L.phase = 'approach'; frame([], 60);
  check('the flare is a held breath, and it is out within a fifth of a second of the touch', open > 0.98 && held < 0.25 && out > 0.9, `${open.toFixed(2)} ${held.toFixed(2)} ${out.toFixed(2)}`);
}
check('the steps to the ground: one for each number', [100, 50, 40, 30, 20, 10].every((ft) => frame([{ type: 'call', ft }]).join() === 'step'));
s.surf.gear = 0.5; const opens = frame(); s.surf.gear = 1; const locks = frame();
check('the wheels: doors first, three locks when they are down', opens.includes('doors') && locks.filter((n) => n === 'lock').length === 3, `${opens} / ${locks}`);
check('in the slot, and that it will not work: said when the landing says so, and only then', frame([{ type: 'slot' }], 240).filter((n) => n === 'slot').length === 1 && frame([{ type: 'doubt', why: 'fast' }], 240).filter((n) => n === 'no').length === 1);
const touches = (sink) => { s.grounded = false; s.vel.y = -sink; s.wheels = [0, 1, 2].map(() => wheel(false)); frame([], 40); Object.assign(s, { grounded: true, surface: 'runway' }); s.wheels[0] = wheel(true); const a = frame(); s.wheels[1] = wheel(true); return [a, frame()]; };
const [butter, hard] = [touches(0.5), touches(3.2)];
check('one wheel, the other: two chirps, a sigh; a hard one goes through the airframe and a soft one does not', butter.every((x) => x.some((n) => n.startsWith('chirp'))) && butter[0].includes('sigh') && !butter.flat().includes('airframe') && hard[0].includes('airframe'), `${butter.join(' | ')} against ${hard.join(' | ')}`);
check('the rubber is heard at the very touch, while the wheel still stands', levels['chirp-1'] > 0.2, `${levels['chirp-1']?.toFixed(2)}`);
s.wheels[2] = wheel(true); frame([], 30); s.surf.spoiler = 1; check('the spoilers thump up', frame().includes('boards'));
frame([], 60); const before = built; frame([], 600);
check('ten seconds of rolling build no node', built === before, `${built - before}`);
{ // what it costs the main thread, the middle of 40 rounds: a number to read, for a busy PC proves nothing
  const took = [];
  for (let i = 0; i < 40; i++) { const t = performance.now(); frame([], 500); took.push((performance.now() - t) / 500); }
  console.log(`      a frame of it: ${(1000 * took.sort((a, b) => a - b)[20]).toFixed(1)} microseconds here`);
}
L.phase = 'roll'; let v = 9; const end = []; while (v > 0) { v -= 3.2 / 60; s.vel.z = -Math.max(0, v); s.vel.y = 0; end.push(...frame()); }
end.push(...frame([{ type: 'stopped' }]));
check('the end: one squeak, the rock back, and how good it was', ['squeak', 'settle', 'good-1'].every((n) => end.filter((x) => x === n).length === 1), end.join(' '));
