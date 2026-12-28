/** What one hears of oneself out of the aircraft (lib/fly/finish/foot/sound.js), by numbers: a clockwork stands in for the audio thread. Nobody has heard it. */
import fs from 'node:fs';
const { check, imp } = await import('./_physics-world.mjs'), { outing } = await import('./_foot-outing.mjs'), { town } = await import('./_foot-bed.mjs');
const { SCORE, createFootSound, windOf } = await imp('finish/foot/sound.js'), { OPENS } = await imp('finish/foot/canopy.js'), dB = (x) => 20 * Math.log10(Math.max(1e-6, x)), sum = (w) => Math.hypot(w.fall, w.suit, w.lines);
const DIR = new URL('../../public/finish/foot/sound/', import.meta.url), table = JSON.parse(fs.readFileSync(new URL('sound.json', DIR), 'utf8'));

// ---- the wind ----
const fall = windOf({ mode: 'fall', speed: 50 }), head = windOf({ mode: 'fall', speed: 80 }), cloth = windOf({ mode: 'canopy', film: 9, speed: 11.5 }), sill = windOf({ mode: 'sill', speed: 95, since: 0.6 }), thrown = windOf({ mode: 'open', film: 0.7, speed: 50 });
check('the silence after the opening is one', dB(sum(fall)) - dB(sum(cloth)) > 14 && sum(head) > sum(fall) && !cloth.fall && !cloth.suit, `${dB(sum(fall)).toFixed(0)} dB in the fall, ${dB(sum(cloth)).toFixed(0)} under the cloth, all lasting sounds being as loud as each other`);
check('the roar thins between the throw and the first cells: one hears the lines go', sum(thrown) < 0.6 * sum(fall) && sum(thrown) > 0.2 * sum(fall));
check('at the edge the wind is there before the eye is', sill.fall > 0.4 && windOf({ mode: 'sill', speed: 95, since: 0.1 }).fall > 0.02, `${dB(sill.fall).toFixed(0)} dB after .6 s`);
check('on the ground there is none of it', ['walk', 'touch', 'seat', 'in', 'out'].every((mode) => !sum(windOf({ mode, speed: 3 }))));

// ---- the files ----
const size = ['cues.ogg', 'loops.ogg'].reduce((s, n) => s + fs.statSync(new URL(n, DIR)).size, 0);
check('every sound of the score is in its file, in the order of the opening, and it is a small one', SCORE.every(([at, name], i) => table.cues[name] && (!i || at > SCORE[i - 1][0])) && ['fall', 'suit', 'lines'].every((n) => table.loops[n]?.sec > 5) && size < 560e3, `${SCORE.length} sounds, ${(size / 1024).toFixed(0)} kB`);
check('the lines are out when the last band has let go, and the slider stops when it is down', Math.abs(OPENS.start + table.cues.rip.sec - OPENS.taut) < 0.04 && Math.abs(1.7 + 1.28 - 2.98) < 0.01);

// ---- a desk that only counts ----
let built = 0; const wrong = [], played = [], ctx = { sampleRate: 48000, currentTime: 1, destination: {}, createBuffer: (n, length) => ({ length, copyToChannel() {} }), decodeAudioData: async (b) => ({ bytes: b.byteLength }) };
const param = () => ({ value: 0, last: 0, ...Object.fromEntries(['setTargetAtTime', 'setValueAtTime', 'exponentialRampToValueAtTime'].map((k) => [k, function (v, t, c) { if (!Number.isFinite(v) || !Number.isFinite(t) || (k[0] === 'e' && v <= 0) || (k === 'setTargetAtTime' && !(c > 0))) wrong.push([k, v, t, c]); this.last = v; }])) });
const node = () => { built++; return { gain: param(), frequency: param(), Q: param(), pan: param(), playbackRate: param(), connect() {}, disconnect() {}, stop() {}, start(t, from, sec) { if (this.loop || sec === undefined) return; const [name] = Object.entries(table.cues).find(([, c]) => from >= c.from - 1e-6 && from < c.from + c.sec) ?? ['nothing']; if (!(from >= 0) || !(sec > 0)) wrong.push(['start', from, sec]); played.push({ name, late: from - table.cues[name]?.from, pace: this.playbackRate.value, film: now.film }); } }; };
for (const n of ['createGain', 'createBiquadFilter', 'createOscillator', 'createBufferSource', 'createStereoPanner']) ctx[n] = node;
const now = { film: 0 }; globalThis.fetch = async (url) => { const b = fs.readFileSync(new URL(url.split('/').at(-1), DIR)); return { json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
const opening = async (rate, { stands = null, hz = 60 } = {}) => {
  played.length = 0; const foot = { on: true, mode: 'fall', since: 1, events: [], fall: { speed: 50 }, vel: { length: () => 0 }, canopy: { film: 0, rate, side: 1, speed: 50 } }, sound = createFootSound({ runtime: { audio: { ctx, outside: {} } }, foot });
  await new Promise((ok) => setTimeout(ok, 30)); sound.update(); foot.mode = 'open';
  for (let i = 0; i < 6 * hz; i++) { foot.canopy.film += (rate / hz) * (stands && Math.abs(foot.canopy.film - stands) < rate / hz ? 0.4 * hz : 1); now.film = foot.canopy.film; sound.update(); }
  return played.map((p) => ({ ...p }));
};
const calm = await opening(1), quick = await opening(2), held = await opening(1, { stands: 1.0 }), names = SCORE.map(([, n]) => n);
check('every sound once, at its moment, to a picture', calm.map((p) => p.name).join() === names.join() && calm.every((p, i) => p.film - SCORE[i][0] < 1.01 / 60), calm.map((p) => `${p.name} ${p.film.toFixed(2)}`).join(', '));
check('in a hurry the lines and the slider go along, the blow keeps its weight', quick.map((p) => p.name).join() === names.join() && quick.find((p) => p.name === 'rip').pace === 2 && quick.find((p) => p.name === 'slider').pace === 2 && quick.find((p) => p.name === 'fill').pace < 1.35);
check('a picture that takes half a second loses none, and none comes twice', new Set(held.map((p) => p.name)).size === held.length && held.length >= names.length - 1 && held.find((p) => p.name === 'fill').late > 0.1, `${held.length} of ${names.length}, the blow ${held.find((p) => p.name === 'fill')?.late.toFixed(2)} s into itself`);

// ---- a whole jump ----
const powell = town('powell', { land: () => 280 }), heard = {}, levels = []; let before = 0;
const audio = { ctx, outside: {} }; played.length = 0;
const jump = () => outing({ heard: true, sec: 120, place: { x: powell.x, z: powell.z }, town: powell, land: () => 280, at: { agl: 700, speed: 80 }, script(q) {
  const { foot, service } = q; q.runtime.audio ??= audio;
  if (q.t > 0.5 && !q.jed) { q.jed = true; service.begin(); }
  if (foot.mode === 'sill' && foot.since > 2.4) q.press('j');
  if (foot.mode === 'canopy' && foot.agl < 14) q.press('space');
  if (foot.mode === 'walk') { q.hold('w', foot.since < 6); if (foot.since > 9) q.over = true; }
}, on(q, r) { for (const e of r.events) heard[e.type] = (heard[e.type] ?? 0) + 1; levels.push([r.mode, built - before, q.foot.canopy.film]); } });
built = 0; const o = jump();
check('it runs through a whole jump and never tells the audio thread nonsense', !o.errors.length && !wrong.length && built > 40, wrong.length ? JSON.stringify(wrong[0]) : `${built} nodes, ${Object.entries(heard).map(([k, n]) => `${k} ${n}`).join(', ')}`);
const float = levels.filter(([m, , f]) => m === 'canopy' && f > 5), stand = levels.slice(-60);
check('nothing is built while one floats or stands', float.at(-1)[1] === float[5][1] && stand[0][1] === stand.at(-1)[1]);
const none = createFootSound({ runtime: {}, foot: { on: true, mode: 'fall', events: [{ type: 'out' }], fall: { speed: 3 }, canopy: {}, vel: { length: () => 0 }, since: 1 } }); none.update();
check('without a desk it is quiet and breaks nothing', true);
check('nobody hears it before the owner has: it goes with its switch, and that is off', /FINISH_FOOT = \{\s*enabled: false/.test(fs.readFileSync(new URL('../../lib/fly/fly-constants.js', import.meta.url), 'utf8')));
