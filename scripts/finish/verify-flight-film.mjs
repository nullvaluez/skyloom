/** FINISH_FLIGHT: the seat, the director's shots, the replay and the rewind, flown through the whole frame in node (design 4.4 and 4.5). */
import { createStage, imp } from './fixtures/flight-stage.mjs';

const { Vector3, Quaternion } = await import('three');
const { createFlightState } = await imp('finish/flight/state.js');
const { packTrack, openTrack } = await imp('finish/flight/track.js');
const { SHOTS, HAND_PICKED } = await imp('finish/flight/camera/shots.js');
const { outlineOf } = await imp('finish/flight/camera/outline.js');
const { SEATS } = await imp('finish/cockpit/seats.js');
const { aircraftFacts } = await imp('finish/aircraft/manifest.js');
const { PLAYER_AIRCRAFT } = await imp('player-aircraft.js');

let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };
const D = 180 / Math.PI;
const apart = (a, b, k) => Math.hypot((a.x - b.x) / k, a.y - b.y, (a.z - b.z) / k);
/** Half a minute of flying about: turns, a reversal, a pull, burner, brake. */
const about = (t) => ({ turn: t < 3 ? 0 : t < 7 ? 1 : t < 11 ? -1 : t < 14 ? 0 : t < 18 ? 0.5 : 0, pitch: t > 5 && t < 6.5 ? 1 : t > 19 && t < 21 ? -0.4 : 0, boost: t > 12 && t < 20, brake: t > 24 && t < 26 ? 1 : 0 });

// ---- 1. what is recorded is what was flown and seen ----
{
  const r = createStage({ y: 700 });
  const flown = [];
  r.run(28, about, (s) => flown.push({ t: s.t, pos: s.pos.clone(), q: s.q.clone(), off: new Vector3((r.camera.position.x + r.anchor.x - s.pos.x) / r.k, r.camera.position.y - s.pos.y, (r.camera.position.z + r.anchor.z - s.pos.z) / r.k), fov: r.camera.fov }));
  const { recording } = r.service;
  const m = createFlightState();
  let place = 0;
  let turn = 0;
  for (const f of flown.slice(2, -2)) {
    recording.read(f.t, m);
    place = Math.max(place, apart(m.pos, f.pos, r.k));
    turn = Math.max(turn, m.q.angleTo(f.q) * D);
  }
  check('the recording holds every moment of 28 s of hard flying within 5 cm and 0.3 deg', place < 0.05 && turn < 0.3, `${(place * 100).toFixed(1)} cm, ${turn.toFixed(2)} deg`);

  const track = packTrack(recording, recording.t0, recording.t1, m);
  const open = openTrack(JSON.parse(JSON.stringify(track)));
  let off = 0;
  let fast = 0;
  const g = { pos: new Vector3(), q: new Quaternion(), vel: new Vector3() };
  for (let t = recording.t0 + 0.3; t < recording.t1 - 0.3; t += 0.037) {
    recording.read(t, m);
    open.at(t - recording.t0, g, r.k);
    off = Math.max(off, apart(m.pos, g.pos, r.k));
    fast = Math.max(fast, g.vel.distanceTo(m.vel));
  }
  check('a saved track (ghost) is within 40 cm of the flight at 10 Hz', off < 0.4 && fast < 8, `${(off * 100).toFixed(0)} cm, speed ${fast.toFixed(1)} m/s, ${(track.data.length / 1024 / (recording.t1 - recording.t0) * 90).toFixed(0)} kB for 90 s`);
  check('and finds the nearest moment', Math.abs(open.nearest(open.at(12.3, g).pos, 11) - 12.3) < 0.11);

  // ---- 2. the replay ----
  const { flight: f } = r;
  const live = ({ flight: f, s }) => JSON.stringify([f.pos, f.heading, f.pitch, f.bank, f.speed, f.path, f.track, f.rollRate, f.enginePower, f.engineSpool, f.dynamics.active, f.dynamics.view.pos, f.dynamics.view.orientation, f.dynamics.view.vel, f.dynamics.core.q, f.dynamics.core.vel, f.dynamics.core.n, f.dynamics.written, s.t]);
  const twin = createStage({ y: 700 }).run(28, about).run(1 / 60, {}); // the same flight without a replay
  r.press('r').run(1 / 60, {});
  const film = [];
  let wrong = 0;
  let outside = 0;
  let cuts = r.s.view.cut;
  let wide = 0; // how far a tip or the nose stands out, half heights
  let unmarked = 0;
  let last = null;
  let frames = 0;
  let real = 0;
  while (r.runtime.replay.state !== 'paused' && real < 60) {
    r.run(1 / 60, {});
    real += 1 / 60;
    const { s } = r;
    const { state } = r.runtime.replay;
    if (real < 0.4 && state === 'off') break;
    if (state !== 'playing') continue;
    recording.read(s.t, m);
    wrong = Math.max(wrong, apart(m.pos, f.pos, r.k), apart(m.pos, f.dynamics.view.pos, r.k));
    if (s.view.id !== last) {
      film.push([s.view.id, s.t]);
      if (last && s.view.cut === cuts) unmarked++;
      last = s.view.id;
    }
    cuts = s.view.cut;
    const { box } = s.view;
    const mount = ['wing', 'fin', 'belly'].includes(s.view.id);
    frames++;
    if (!mount && (Math.abs(box.x) > r.camera.aspect || Math.abs(box.y) > 1)) outside++;
    if (SHOTS[s.view.id]?.hold === 'stand') wide = Math.max(wide, Math.abs(box.x) + box.halfW);
  }
  const { replay } = r.runtime;
  check('R shows the last 25 s, the aircraft where it was', replay.state === 'paused' && replay.ended && wrong < 1e-3 && Math.abs(replay.t1 - replay.t0 - 25) < 0.06, `${real.toFixed(1)} s of film, ${(wrong * 1000).toFixed(2)} mm`);
  const lengths = film.map(([id, t], i) => [id, (film[i + 1]?.[1] ?? replay.t1) - t]);
  check('the film has at least five shots, each 2.4 to 9.5 s, a pass 1.7, and ends behind the aircraft', film.length >= 5 && lengths.every(([id, sec]) => sec > (id === 'flyby' ? 1.7 : 2.4) && sec < 9.5) && last === 'chase', lengths.map(([id, sec]) => `${id} ${sec.toFixed(1)}`).join(', '));
  check('no shot follows itself, every cut is told', film.every(([id], i) => i === 0 || id !== film[i - 1][0]) && unmarked === 0);
  check('the aircraft never leaves the picture, and a tripod keeps all of it in the middle 16:9', outside === 0 && wide < 1.78, `${outside} of ${frames} frames, ${wide.toFixed(2)} half heights`);
  const cut = r.s.view.cut;
  replay.close();
  check('closing gives the live flight back to the last bit', live(r) === live(twin) && !r.runtime.simHold.any());
  let jump = 0;
  const eye = r.camera.position.clone().sub(r.s.pos);
  for (const stage of [r, twin]) stage.run(3, { turn: 1 }, () => { if (stage === r) { jump = Math.max(jump, eye.distanceTo(r.camera.position.clone().sub(r.s.pos))); eye.copy(r.camera.position).sub(r.s.pos); } });
  check('and it flies on as if nobody had looked', live(r) === live(twin) && r.s.mode === 'free', `${apart(r.flight.pos, twin.flight.pos, r.k)} m from a flight without a replay after 3 s`);
  check('the last shot runs on into the flight without a cut', r.s.view.cut === cut && jump < 6, `${jump.toFixed(1)} m in the largest frame`);
  check('the traffic is back at its own time', r.runtime.traffic.shiftSec === 0);
}

// ---- 2b. the replay as a file ----
{
  const { clipFrame } = await imp('finish/flight/clip.js');
  const wide = clipFrame(5120, 1440);
  const four = clipFrame(7680, 2160);
  check('a wide screen gives its middle 16:9 pixel for pixel, a normal one all of itself', wide.x === 1280 && wide.outW === 2560 && wide.outH === 1440 && clipFrame(2560, 1440).x === 0 && four.outW === 3840, `${JSON.stringify(wide)}`);
  // A browser that only counts, and an encoder that is slower than the game.
  const made = { files: [], stamps: [], closed: 0, blob: null };
  const paper = () => new Proxy({}, { get: (_, k) => (k === 'measureText' ? (s) => ({ width: 8 * s.length }) : () => {}), set: () => true }); // the credits are written in as many lines as they need
  globalThis.document = { createElement: (kind) => (kind === 'a' ? { click() { made.files.push(this.download); } } : { getContext: paper }) };
  globalThis.VideoFrame = class { constructor(_, { timestamp }) { this.timestamp = timestamp; } close() {} };
  const chunk = (n, key) => ({ byteLength: n, type: key ? 'key' : 'delta', copyTo: (to) => to.fill(7) });
  globalThis.VideoEncoder = class {
    static async isConfigSupported() { return { supported: true }; }
    constructor({ output }) { Object.assign(this, { output, state: 'configured', encodeQueueSize: 0 }); made.encoder = this; }
    configure() {}
    encode({ timestamp }, { keyFrame }) { made.stamps.push(timestamp); this.encodeQueueSize++; this.output(chunk(900, keyFrame), made.stamps.length === 1 ? { decoderConfig: { description: new Uint8Array(20) } } : undefined); }
    async flush() {}
    close() { this.state = 'closed'; made.closed++; }
  };
  const { createObjectURL, revokeObjectURL } = URL;
  Object.assign(URL, { createObjectURL: (blob) => { made.blob = blob; return 'blob:'; }, revokeObjectURL() {} });
  const quiet = console.warn;
  console.warn = () => {}; // node has no sound card: the film is saved without
  const r = createStage({ y: 700 });
  const { replay } = r.runtime;
  const step = () => { r.run(1 / 60, {}); replay.clip.drawn({ width: 5120, height: 1440 }, r.s.dt); };
  for (let i = 0; i < 12 * 60; i++) step();
  replay.open({});
  for (let i = 0; i < 200 && replay.state !== 'playing'; i++) step();
  for (let i = 0; i < 100; i++) step();
  replay.clip.start();
  const seen = [];
  // After a cut to a far place the film waits for the land in real time: a fast machine draws any number of frames in that time, so the clock is the limit.
  for (let i = 0, end = performance.now() + 60000; replay.clip.busy && performance.now() < end; i++) {
    step();
    if (i % 2) made.encoder && (made.encoder.encodeQueueSize = Math.max(0, made.encoder.encodeQueueSize - 1)); // half as fast as the game draws
    if (replay.clip.state === 'filming' && made.stamps.length > seen.length) seen.push(replay.t);
    if (i % 20 === 0) await new Promise((q) => setTimeout(q));
  }
  for (let i = 0; i < 2000 && !made.blob; i++) await new Promise((q) => setTimeout(q, 5)); // a slow machine is still writing the file
  const even = made.stamps.every((t, i) => Math.abs(t - (i * 1e6) / 60) < 1);
  let gap = 0;
  for (let i = 2; i < seen.length; i++) gap = Math.max(gap, seen[i] - seen[i - 1]);
  const head = new Uint8Array(await made.blob.arrayBuffer());
  const type = String.fromCharCode(...head.slice(4, 8));
  check('F films the whole replay, a sixtieth of a second a picture though the encoder is slower, and saves it', made.files.length === 1 && /^skyloom_.*\.mp4$/.test(made.files[0]) && type === 'ftyp' && even && gap < 1 / 60 + 1e-6 && Math.abs(seen[0] - replay.t0) < 0.02 && replay.ended && made.stamps.length > 60 * (replay.t1 - replay.t0), `${made.stamps.length} pictures of ${(replay.t1 - replay.t0).toFixed(1)} s, ${made.files[0]}, "${replay.clip.word}"`);
  replay.clip.start();
  for (let i = 0; i < 60; i++) { step(); await null; }
  const filming = replay.clip.busy;
  replay.close();
  check('closing the replay drops an unfinished film', filming && made.files.length === 1 && !replay.clip.busy && replay.state === 'off' && made.closed === 2);
  console.warn = quiet;
  Object.assign(URL, { createObjectURL, revokeObjectURL });
  for (const k of ['document', 'VideoEncoder', 'VideoFrame']) delete globalThis[k];
}

// ---- 3. the rewind ----
for (const seated of [false, true]) {
  const r = createStage({ y: 700 });
  r.store.f35PilotSeat = seated;
  const flown = [];
  r.run(14, (t) => ({ turn: t > 6 && t < 8 ? 1 : t > 10 ? -0.6 : 0, boost: t > 5 }), (s) => flown.push({ t: s.t, v: s.tas, h: s.heading, n: s.n, eye: r.camera.position.clone(), q: r.camera.quaternion.clone() }));
  const at = (t) => flown.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
  const hit = r.s.t;
  const cut = r.s.view.cut;
  r.hit = { kind: 'building' };
  r.run(1 / 60, { turn: 1 });
  check(`${seated ? 'seat' : 'outside'}: an impact is taken over and the world held`, r.handled && r.runtime.simHold.any() && r.s.events.some((e) => e.type === 'impact'));
  let picture = 0;
  let view = 0;
  let sec = 0;
  let back = r.s.t;
  let smooth = true;
  while (r.runtime.simHold.any() && sec < 3) {
    r.run(1 / 60, { turn: 1 });
    sec += 1 / 60;
    smooth &&= r.s.t <= back + 1e-9;
    back = r.s.t;
    if (seated || sec < 0.75 || !r.runtime.simHold.any()) continue; // the jolt has died away
    const f = at(r.s.t);
    if (Math.abs(f.t - r.s.t) > 0.002) continue;
    picture = Math.max(picture, f.eye.distanceTo(r.camera.position));
    view = Math.max(view, f.q.angleTo(r.camera.quaternion) * D);
  }
  const f = at(hit - 5);
  check(`${seated ? 'seat' : 'outside'}: 1.55 s later the aircraft is where it was five seconds before, as fast, on the same heading`, Math.abs(sec - 1.55) < 0.05 && smooth && Math.abs(r.s.t - (hit - 5)) < 0.05 && Math.abs(r.flight.speed - f.v) < 0.5 && Math.abs(r.flight.heading - f.h) * D < 0.5, `${sec.toFixed(2)} s, ${(r.flight.speed - f.v).toFixed(2)} m/s, ${((r.flight.heading - f.h) * D).toFixed(2)} deg`);
  if (!seated) check('the picture runs back through what the player saw', picture < 1.5 && view < 0.6, `${picture.toFixed(2)} m, ${view.toFixed(2)} deg`);
  check(`${seated ? 'seat' : 'outside'}: one break in the picture`, r.s.view.cut === cut + 1, `${r.s.view.cut - cut}`);
  let step = 0;
  const eye = r.camera.position.clone().sub(r.s.pos);
  const turn = r.camera.quaternion.clone();
  let spin = 0;
  r.run(1.2, {}, () => {
    const now = r.camera.position.clone().sub(r.s.pos);
    step = Math.max(step, eye.distanceTo(now));
    spin = Math.max(spin, turn.angleTo(r.camera.quaternion) * D);
    eye.copy(now);
    turn.copy(r.camera.quaternion);
  });
  check(`${seated ? 'seat' : 'outside'}: the pilot flies on without a jump`, r.s.mode === 'free' && step < 2.5 && spin < 3 && r.s.view.cut === cut + 1, `${step.toFixed(2)} m, ${spin.toFixed(2)} deg in the largest frame`);
  check(`${seated ? 'seat' : 'outside'}: what was undone is gone from the recording`, Math.abs(r.service.recording.t1 - r.s.t) < 0.04);
}

// ---- 4. the hand-picked shots, all aircraft ----
{
  const odd = [];
  for (const id of ['fighter', 'airliner', 'prop', 'glider', 'cargo']) {
    const r = createStage({ id, y: 260, aspect: 16 / 9 });
    r.run(2, {}).press('v').run(0.5, {});
    if (r.s.view.id !== 'seat') odd.push(`${id}: ${r.s.view.id} for the seat`);
    for (const shot of HAND_PICKED) {
      const { cut } = r.s.view;
      r.press('v').run(1.5, {});
      if (r.s.view.id !== shot) { odd.push(`${id}: ${r.s.view.id} for ${shot}`); continue; }
      if (r.s.view.cut !== cut + 1) odd.push(`${id} ${shot}: ${r.s.view.cut - cut} cuts`);
      const { box } = r.s.view;
      const mount = SHOTS[shot].hold === 'mount';
      r.run(3, (t) => ({ turn: t < 1.5 ? 1 : -1 }), (s) => {
        if (!mount && (Math.abs(box.x) > 1.6 || Math.abs(box.y) > 0.95 || box.halfW < 0.08)) odd.push(`${id} ${shot}: ${box.x.toFixed(2)} ${box.y.toFixed(2)} size ${box.halfW.toFixed(2)}`);
        if (r.camera.position.y < 1) odd.push(`${id} ${shot}: under the ground`);
      });
      if (r.camera.near !== (mount ? 0.7 : 2.5)) odd.push(`${id} ${shot}: near ${r.camera.near}`);
    }
    r.press('v').run(0.2, {});
    if (r.s.view.id !== 'chase' || r.camera.near !== 2.5 || r.store.f35PilotSeat) odd.push(`${id}: ${r.s.view.id} at the end`);
  }
  check('V steps through the seat, five shots and home, the aircraft in the picture, one cut each', odd.length === 0, [...new Set(odd)].slice(0, 4).join('; '));
}

// ---- 5. the director over hills and between towers ----
{
  const hills = (x, z) => 260 + 240 * Math.sin(x / 2300) * Math.cos(z / 1700) + 60 * Math.sin(x / 510 + z / 730);
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const towers = Array.from({ length: 700 }, () => { const x = 8e6 + (random() - 0.5) * 14000; const z = -5e6 + (random() - 0.5) * 14000; return { x, z, r: 25 + 30 * random(), topY: hills(x, z) + 60 + 200 * random(), baseY: 0 }; });
  const r = createStage({ y: 1050, ground: hills, towers });
  r.run(1, {}).press('c');
  const shots = [];
  let hidden = 0;
  let frames = 0;
  let buried = 0;
  let questions = 0;
  const { groundAt } = r.chase.around;
  r.chase.around.groundAt = (x, z) => { questions++; return groundAt(x, z); };
  let worst = 0;
  r.run(90, (t) => ({ turn: 0.28 * Math.sign(Math.sin(t / 5)) }), (s) => {
    worst = Math.max(worst, questions);
    questions = 0;
    if (s.view.id !== shots.at(-1)?.[0]) shots.push([s.view.id, s.t]);
    if (!SHOTS[s.view.id]) return;
    frames++;
    const eye = r.camera.position.clone().add(r.anchor);
    if (eye.y < hills(eye.x, eye.z) + 1) buried++;
    let clear = r.chase.around.freeLine(eye, s.pos) >= 1;
    for (let u = 0.1; u < 1; u += 0.1) if (eye.y + (s.pos.y - eye.y) * u < hills(eye.x + (s.pos.x - eye.x) * u, eye.z + (s.pos.z - eye.z) * u)) clear = false;
    if (!clear) hidden++;
  });
  const long = shots.slice(1, -1).map(([id, t], i) => [id, shots[i + 2][1] - t]);
  check('C films 90 s in shots of 3 to 10 s, a pass 1.7, none after itself', long.length > 9 && long.every(([id, sec]) => sec > (id === 'flyby' ? 1.7 : 2.6) && sec < 10.2) && shots.every(([id], i) => i === 0 || id !== shots[i - 1][0]), long.map(([id, sec]) => `${id} ${sec.toFixed(1)}`).join(', '));
  check('no camera under the ground, the aircraft hidden for less than 3 % of the time', buried === 0 && hidden / frames < 0.03, `${buried}, ${((100 * hidden) / frames).toFixed(1)} %`);
  check('and never more than eight questions to the ground in a frame', worst <= 8, `${worst}`);
  r.run(0.5, { turn: 1 });
  check('half a second of stick brings the chase camera back', r.s.view.id === 'chase');
}

// ---- 5b. a film picture holds the aircraft and a place, never an empty sea or a bare sky ----
{
  const ray = new Vector3();
  /** Land, the sun on the water, or both sea and sky, among 25 lines of the picture the camera really shows. */
  const something = (r, ground) => {
    const kinds = new Set();
    for (const u of [-0.9, -0.45, 0, 0.45, 0.9]) for (const v of [-0.9, -0.45, 0, 0.45, 0.9]) {
      ray.set(u, v, 0.5).unproject(r.camera).sub(r.camera.position);
      const flat = Math.hypot(ray.x, ray.z) / r.k;
      let kind = ray.y / flat < -0.001 ? 'sea' : 'sky';
      for (let far = 100; far < 20000; far *= 1.12) {
        const u1 = far / flat;
        const h = ground(r.camera.position.x + r.anchor.x + ray.x * u1, r.camera.position.z + r.anchor.z + ray.z * u1);
        if (r.camera.position.y + ray.y * u1 < h) { kind = h > 0 ? 'land' : 'sea'; break; }
      }
      if (kind === 'sea' && (0.5 * ray.x + 0.8 * ray.z) / Math.hypot(0.5, 0.8) > 0.94 * Math.hypot(ray.x, ray.z)) kind = 'glitter'; // the stage's sun
      kinds.add(kind);
    }
    return kinds.has('land') || kinds.has('glitter') || kinds.size > 1;
  };
  const sea = () => 0;
  const coast = (x) => (x < 8e6 - 4200 ? 160 + 110 * Math.sin(x / 900) : 0);
  const empty = [];
  let looks = 0;
  let close = Infinity;
  const seen = {};
  for (const [where, ground, y, id] of [['at sea', sea, 45, 'fighter'], ['at sea', sea, 300, 'prop'], ['at sea', sea, 2500, 'fighter'], ['off a coast', coast, 600, 'airliner'], ['off a coast', coast, 1500, 'fighter']]) {
    const r = createStage({ y, ground, id, aspect: 16 / 9 });
    const { spanM: width, heightM: height, lengthM: length } = aircraftFacts(id);
    const v = new Vector3();
    r.run(1, {}).press('c');
    const look = (s) => {
      const shot = SHOTS[s.view.id];
      if (!shot || shot.hold === 'mount') return;
      seen[s.view.id] = (seen[s.view.id] ?? 0) + 1;
      // How far the lens stays from the box round the hull.
      v.copy(s.view.eye).applyQuaternion(s.q.clone().invert());
      close = Math.min(close, Math.hypot(Math.max(0, Math.abs(v.x) - width / 2), Math.max(0, Math.abs(v.y) - height / 2), Math.max(0, Math.abs(v.z) - length / 2)));
      if ((shot.id === 'flyby' && s.view.box.halfW > 0.35) || s.frame % 6) return; // at the pass the aircraft is the picture
      looks++;
      if (!something(r, ground)) empty.push(`${where} at ${y} m: ${s.view.id}`);
    };
    r.run(60, (t) => ({ turn: y > 100 ? 0.25 * Math.sign(Math.sin(t / 6)) : 0 }), look);
    r.press('c').run(0.5, {});
    for (let i = 0; i < 6; i++) r.press('v').run(i > 3 ? 6 : 0.7, {}, look); // the drone and the tower, picked by hand
  }
  check('in five films at sea and off a coast the picture behind the aircraft is never empty', empty.length < 0.005 * looks, `${empty.length} of ${looks}, ${JSON.stringify(seen)} ${[...new Set(empty)].slice(0, 5).join('; ')}`);
  check('and no lens comes closer than 4 m to the hull', close > 4, `${close.toFixed(1)} m`);
}

// ---- 5c. clouds ----
{
  // A layer of heaps between 1,150 and 1,900 m, a third of the sky, and an aircraft at its foot.
  const cloudAt = (x, y, z) => (y > 1150 && y < 1900 && Math.sin(x / 900) + Math.cos(z / 1100) > 0.6 ? 1 : 0);
  const r = createStage({ y: 1100, id: 'airliner', ground: (x) => 60 + 50 * Math.sin(x / 700), aspect: 16 / 9 });
  r.runtime.sky.cloudAt = cloudAt;
  let hidden = 0;
  let frames = 0;
  r.run(1, {}).press('c').run(75, (t) => ({ turn: 0.2 * Math.sign(Math.sin(t / 6)) }), (s) => {
    const shot = SHOTS[s.view.id];
    if (!shot || shot.hold === 'mount') return;
    frames++;
    const eye = r.camera.position.clone().add(r.anchor);
    if ([0, 0.25, 0.5, 0.75].some((u) => cloudAt(eye.x + (s.pos.x - eye.x) * u, eye.y + (s.pos.y - eye.y) * u, eye.z + (s.pos.z - eye.z) * u))) hidden++;
  });
  check('no camera stands in a cloud or behind one', frames > 1500 && hidden / frames < 0.03, `${((100 * hidden) / frames).toFixed(1)} % of ${frames} frames`);
}
for (const [where, y, base, top] of [['inside a rain cloud', 1500, 700, 4000], ['right under one', 620, 700, 4000]]) {
  // Tonight over New York: grey from 700 m up. Inside it the aircraft is filmed from close, under it no camera goes in.
  const r = createStage({ y, ground: (x) => 60 + 50 * Math.sin(x / 700), aspect: 16 / 9 });
  Object.assign(r.runtime.sky, { cloudAt: (_, h) => (h > base && h < top ? 1 : 0), cloudBaseM: base, cloudTopM: top });
  const kinds = new Set();
  let far = 0;
  let last = 0;
  let { cut } = r.s.view;
  let above = 0;
  r.run(1, {}).press('c').run(75, (t) => ({ turn: 0.25 * Math.sign(Math.sin(t / 5)) }), (s) => {
    kinds.add(s.view.id);
    const shot = SHOTS[s.view.id];
    if (!shot || shot.hold === 'mount') return;
    const now = s.view.eye.length();
    if (shot.id !== 'flyby' || (now > last && cut === s.view.cut)) far = Math.max(far, now); // to a pass it may come out of the grey
    last = now;
    ({ cut } = s.view);
    if (r.camera.position.y > base) above++;
  });
  check(`${where} the film has several cameras, ${y > base ? 'all close enough to see the aircraft' : 'none of them in the grey'}`, kinds.size > 4 && (y > base ? far < 190 : above === 0), `${[...kinds].join(' ')}; ${far.toFixed(0)} m, ${above} frames above the base`);
}

// ---- 6. the seat ----
{
  const odd = [];
  for (const { id } of PLAYER_AIRCRAFT) {
    const r = createStage({ id, y: 2500, aspect: 16 / 9 });
    r.store.f35PilotSeat = true;
    r.run(2, {});
    const { seat } = r.runtime;
    if (r.owner !== 'pilot' || !seat?.active || !seat.rig) { odd.push(`${id}: not seated`); continue; }
    // The horizon stands 38 percent from the top, at both shapes of screen.
    const high = (1 - r.s.view.fpv.y) / 2;
    if (id === 'fighter' && Math.abs(high - 0.38) > 0.03) odd.push(`${id}: horizon at ${high.toFixed(2)}`);
    const { headBox } = SEATS[id];
    r.run(6, (t) => ({ turn: Math.sign(Math.sin(t * 2)), pitch: t > 2 ? 1 : 0, brake: t > 4 ? 1 : 0, roll: t > 5 ? 1 : 0 }), () => {
      for (const a of ['x', 'y', 'z']) if (seat.eyeShift[a] < headBox[a][0] - 1e-9 || seat.eyeShift[a] > headBox[a][1] + 1e-9) odd.push(`${id}: head out of its box`);
      if (![...seat.head.toArray(), ...seat.body.toArray(), seat.fovDeg].every(Number.isFinite)) odd.push(`${id}: not finite`);
    });
  }
  check('all thirteen: seated, the horizon at its height, the head in its box through a hard fight', odd.length === 0, [...new Set(odd)].slice(0, 4).join('; '));

  const r = createStage({ y: 2500, aspect: 16 / 9 });
  r.store.f35PilotSeat = true;
  r.run(2, {});
  const { seat } = r.runtime;
  const rest = seat.eyeShift.y;
  r.run(1.2, { pitch: 1 });
  check('a pull presses the head down', seat.eyeShift.y < rest - 0.012 && r.s.n > 6, `${((seat.eyeShift.y - rest) * 1000).toFixed(0)} mm at ${r.s.n.toFixed(1)} g`);
  const level = r.s.view.fovDeg;
  r.input.keys.add('z');
  r.run(0.6, {});
  check('Z reads the panel', Math.abs(seat.fovDeg - 34) < 1.5 && seat.zoom > 0.9, `${level.toFixed(0)} to ${seat.fovDeg.toFixed(0)} deg`);
  r.input.keys.clear();
  r.run(1.5, {});
  check('and the wheel leaves the seat only from the plain view', r.chase.scroll(-300, true, true) === null && r.chase.scroll(200, true, true) === null && r.chase.scroll(300, true, true) === null && r.chase.scroll(100, true, true) === false);
  r.input.freeLook.active = true;
  r.input.freeLook.dx = 1;
  r.run(1 / 60, {});
  check('the pilot can look over the shoulder', seat.yaw * D > 150 && seat.eyeShift.x > 0.08, `${(seat.yaw * D).toFixed(0)} deg, ${(seat.eyeShift.x * 100).toFixed(0)} cm aside`);
}

// ---- 7. the gap one flies at stays open ----
{
  // The drawn aircraft as a few points, through the camera of the frame; the gap is 3 hundredths of the picture height round the flight path.
  const hull = { nose: [0, 0, -10], left: [-8.9, 0, 3.5], right: [8.9, 0, 3.5], tail: [0, 0, 8.8], fin: [0, 3.4, 8] };
  const covers = (r) => {
    const { s, camera, anchor, k } = r;
    const at = Object.fromEntries(Object.entries(hull).map(([name, p]) => {
      const v = new Vector3().fromArray(p).applyQuaternion(s.q);
      v.set(s.pos.x + v.x * k - anchor.x, s.pos.y + v.y, s.pos.z + v.z * k - anchor.z).project(camera);
      return [name, [v.x * camera.aspect, v.y]];
    }));
    const { x, y } = s.view.fpv;
    const near = ([ax, ay], [bx, by]) => {
      const u = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      return Math.hypot(x - ax - u * (bx - ax), y - ay - u * (by - ay));
    };
    const side = ([ax, ay], [bx, by]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    const wing = [side(at.nose, at.left), side(at.left, at.right), side(at.right, at.nose)];
    const inside = wing.every((v) => v > 0) || wing.every((v) => v < 0);
    return inside || Math.min(near(at.nose, at.tail), near(at.left, at.right), near(at.nose, at.fin), near(at.tail, at.fin)) < 0.03;
  };
  const late = [];
  for (const aspect of [16 / 9, 32 / 9]) {
    for (const [name, cmd] of Object.entries({ reversal: (t) => ({ turn: t < 3 ? 1 : -1 }), 'reversal with a pull': (t) => ({ turn: t < 3 ? 1 : -1, pitch: 0.6 }), weave: (t) => ({ turn: Math.sign(Math.sin(t * 1.57)) }), pull: (t) => ({ pitch: t < 2 ? 1 : 0 }), burner: () => ({ boost: true }), push: (t) => ({ pitch: t < 1 ? -1 : 0 }) })) {
      const r = createStage({ y: 700, aspect }).run(2, {});
      let since = 0;
      let longest = 0;
      r.run(7, cmd, () => { since = covers(r) ? since + 1 / 60 : 0; longest = Math.max(longest, since); });
      if (longest > 0.3) late.push(`${aspect < 2 ? '16:9' : '32:9'} ${name} ${longest.toFixed(2)} s`);
    }
    const low = createStage({ y: 34, aspect }).run(3, {});
    let hides = 0;
    low.run(4, (t) => ({ boost: t > 1 }), () => { hides += covers(low) ? 1 : 0; });
    if (hides) late.push(`${aspect < 2 ? '16:9' : '32:9'} at 34 m ${hides} frames`);
  }
  check('the aircraft never stands before the gap it flies at for more than 0.3 s', late.length === 0, late.join(', '));
}

// ---- 8. between towers ----
{
  // Blocks of 80 m with 30 m avenues, drawn as rows of round columns.
  const { k } = createStage({});
  const towers = [];
  for (let bx = -8; bx < 8; bx++) for (let bz = -22; bz < 4; bz++) for (let i = 0; i < 7; i++) for (const [x, z] of [[24 + i * 10.3, 18], [24 + i * 10.3, 80], [24, 18 + i * 10.3], [86, 18 + i * 10.3]]) towers.push({ x: 8e6 + (bx * 110 + x) * k, z: -5e6 + (bz * 98 + z) * k, r: 9 * k, topY: 240, baseY: 0 });
  let closest = Infinity;
  let short = Infinity;
  let hidden = 0;
  let step = 0;
  for (const [aside, cmd] of [[8, () => ({})], [0, (t) => ({ turn: 0.16 * Math.sin(t * 2.2) })], [6, (t) => ({ pitch: t > 2 ? 1 : 0, turn: t > 1.8 && t < 2.1 ? 0.5 : 0 })], [0, (t) => ({ turn: t > 1.6 ? 1 : 0, pitch: t > 1.6 ? 0.5 : 0 })]]) {
    const r = createStage({ y: 95, towers });
    r.flight.pos.x += aside * k;
    let hit = false;
    let last = null;
    const room = (x, z) => towers.reduce((d, c) => Math.min(d, (Math.hypot(c.x - x, c.z - z) - c.r) / k), Infinity);
    r.run(4, cmd, (s, t) => {
      hit ||= room(s.pos.x, s.pos.z) < 3; // the aircraft itself would have struck by now
      if (hit || t < 0.3) return;
      const eye = r.camera.position.clone().add(r.anchor);
      if (eye.y < 240) closest = Math.min(closest, room(eye.x, eye.z));
      if (r.chase.around.freeLine(eye, s.pos) < 1) hidden++;
      if (last) step = Math.max(step, last.distanceTo(s.view.eye));
      last = s.view.eye.clone();
      short = Math.min(short, last.length());
    });
  }
  check('between towers the chase camera is never in a wall, never behind one and never on the tail', closest > 1.5 && hidden === 0 && short > 14 && step < 3.5, `${closest.toFixed(1)} m from the closest wall, ${hidden} frames hidden, ${short.toFixed(1)} m from the aircraft, ${step.toFixed(1)} m the largest step`);
}
// ---- 9. the last moments before a contact ----
{
  // A block of 70 by 70 m and 240 high, drawn as round columns, met in a dive on its roof, straight on, and cleared by a pull.
  const { k } = createStage({});
  const block = [];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) block.push({ x: 8e6 + (i - 3.5) * 9 * k, z: -5e6 - (900 + j * 9) * k, r: 7 * k, topY: 240, baseY: 0 });
  const out = [];
  for (const [name, y, cmd] of [['dive on the roof', 352, (t) => ({ pitch: t > 2.4 && t < 4.8 ? -1 : t > 4.8 ? 1 : 0 })], ['straight on', 170, (t) => ({ turn: t % 1 < 0.5 ? 0.06 : -0.06 })], ['over the edge', 252, (t) => ({ pitch: t > 4.6 ? 1 : 0 })]]) {
    const r = createStage({ y, towers: block });
    let near = Infinity;
    let hidden = 0;
    let step = 0;
    let last = null;
    let hit = null;
    r.run(7, cmd, (s, t) => {
      const next = s.pos.clone().addScaledVector(new Vector3(s.vel.x * k, s.vel.y, s.vel.z * k), 1 / 60);
      if (hit == null && r.chase.around.freeLine(s.pos, next) < 1) hit = t;
      if (hit != null && t > hit) return;
      const eye = r.camera.position.clone().add(r.anchor);
      near = Math.min(near, s.view.eye.length());
      if (r.chase.around.freeLine(eye, s.pos) < 1) hidden++;
      if (last) step = Math.max(step, last.distanceTo(s.view.eye));
      last = s.view.eye.clone();
    });
    out.push({ name, near, hidden, step, hit });
  }
  check('up to a contact, and over a roof, the camera keeps 14 m from the aircraft and sees it', out.every((o) => o.near > 13.9 && !o.hidden && o.step < 2.5) && out[0].hit && out[1].hit && !out[2].hit,
    out.map((o) => `${o.name}: ${o.near.toFixed(1)} m, ${o.hidden} hidden, step ${o.step.toFixed(1)} m, ${o.hit == null ? 'clear' : `contact ${o.hit.toFixed(2)} s`}`).join('; '));
}
// ---- 10. hands: the keys nobody finds alone, and a stick that reaches its edge ----
{
  const { createHints, HINTS } = await imp('finish/flight/hints.js');
  const { cursorStick, isStick, meansToSteer, readPad, readStick } = await imp('finish/flight/stick.js');
  const said = [];
  const prompts = { push: (p) => said.push(p), drop() {} };
  const r = createStage({ y: 700 });
  const fly = (hints, sec, cmd, extra) => r.run(sec, cmd, (s) => hints.update(s, 1 / 60, { prompts, seat: r.runtime.pilot, film: false, crew: false, free: true, ...extra }));
  let hints = createHints();
  fly(hints, 100, {});
  check('a quiet flight is told of the other cameras and of the film crew, 45 s apart', said.map((p) => p.key + p.pad).join(' ') === 'VY CB', said.map((p) => p.text).join('; '));
  said.length = 0;
  r.flight.pos.y = 90;
  fly(hints, 6, (t) => ({ turn: Math.sign(Math.sin(t * 2)), boost: true }));
  fly(hints, 6, {});
  check('a low hard turn may be watched again', said.some((p) => p.key === 'R'), said.map((p) => p.key).join(' '));
  said.length = 0;
  hints = createHints();
  fly(hints, 3, {}, { film: true });
  hints = createHints();
  for (let i = 0; i < 5; i++) fly(hints, 100, {});
  check('who has used a key, or was told often enough, is not told again', !said.some((p) => p.key === 'R') && HINTS.every((h) => said.filter((p) => p.text === h.text).length <= h.times), said.map((p) => p.key).join(' '));
  // Somebody flies his first loop: he is told of the smoke once, and a hard level turn all the way round does not count as one.
  said.length = 0;
  hints = createHints();
  const moves = (axis, up) => { const q = { x: 0, y: 0, z: 0, w: 1 }; let a = 0; return (sec) => { for (let t = 0; t < sec; t += 1 / 60) { a += 0.5 / 60; const lie = up ? a / 2 : 0; q.x = Math.sin(lie); q.w = Math.cos(lie); hints.update({ ...r.runtime.flightState, q, p: 0, qr: 0, [axis]: 0.5, grounded: false }, 1 / 60, { prompts, seat: null, film: false, crew: false, free: true }); } }; };
  moves('qr', false)(16);
  const level = said.filter((p) => p.key === 'O').length;
  moves('qr', true)(16);
  moves('qr', true)(16);
  check('the first loop tells of the smoke, once; a level turn does not', level === 0 && said.filter((p) => p.key === 'O').length === 1, said.map((p) => p.key).join(' '));
  // What stands on the horizon beside a leaning picture is a turn, whether the cursor follows the horizon or the screen; straight up stays a pull.
  const lean = (x, y, tilt) => { const o = cursorStick({ mouse: { x: x / (16 / 9), y: -y }, grip: 1, tilt }, 16 / 9); return [o.turn, o.pitch]; };
  const beside = lean(0.5 * Math.cos(0.55), 0.5 * Math.sin(0.55), 0.55);
  const across = lean(0.45, 0, 0.55);
  const above = lean(0, 0.6, 0.55);
  const plain = lean(0, 0.6, 0);
  check('pointing along the leaning horizon turns and does not climb', Math.abs(beside[1]) < 1e-9 && beside[0] > 0.2 && across[1] === 0 && above[1] > 0.75 * plain[1] && lean(0.3, 0.4, 0)[1] === lean(0.3, 0.4, undefined)[1], `${beside.map((v) => v.toFixed(2))}, up ${above[1].toFixed(2)} of ${plain[1].toFixed(2)}`);

  // The cursor after a click far out: a nudge steers nothing, then it takes hold without a jerk; near the middle at once.
  const clock = performance.now;
  let time = 1000;
  performance.now = () => time;
  const mouse = { mouse: { x: 0, y: 0 }, grip: 0 };
  const still = !meansToSteer(mouse, -0.5, 0.7, 32 / 9) && !meansToSteer(mouse, -0.503, 0.7, 32 / 9) && meansToSteer(mouse, -0.5, 0.75, 32 / 9);
  const pull = (x, sec) => {
    Object.assign(mouse, { mouse: { x, y: 0 }, grip: 0, gripAt: undefined });
    const out = [];
    for (let i = 0; i <= sec * 60; i++) { time += 1000 / 60; out.push(cursorStick(mouse, 32 / 9).turn); }
    return out;
  };
  const wide = pull(-0.6, 1.7);
  const close = pull(0.08, 0.6);
  performance.now = clock;
  check('after a click on a button the cursor takes hold gently, near the middle at once', still && Math.abs(wide[18]) < 0.12 && Math.abs(wide[45]) > 0.4 && Math.abs(wide[45]) < 0.6 && wide.at(-1) === -1 && Math.max(...wide.map((v, i) => (i ? Math.abs(v - wide[i - 1]) : 0))) < 0.02 && close.findIndex((v) => v === close.at(-1)) < 26 && close.at(-1) > 0.1, `${[18, 45, 90].map((i) => wide[i].toFixed(2)).join(' ')}; ${close.at(-1).toFixed(2)} after ${(close.findIndex((v) => v === close.at(-1)) / 60).toFixed(2)} s`);
  // A worn controller whose stick stops at .95 of its circle still gives all of it, and one at rest gives nothing.
  const input = { press() {}, freeLook: {}, addLook() {}, setLookActive() {} };
  const pad = (x, y) => { readPad(input, { axes: [x, y, 0, 0], buttons: [] }, 1 / 60); return [input.padX, input.padY]; };
  check('a gamepad stick at .95 of its circle is full deflection, .1 is nothing', Math.abs(pad(0.95, 0)[0] - 1) < 1e-6 && Math.max(...pad(0.672, 0.672).map((v) => Math.abs(v - 1))) < 0.01 && pad(0.1, 0.05)[0] === 0, pad(0.5, 0).map((v) => v.toFixed(2)).join(' '));
  // A joystick on its own, then one with a throttle beside it.
  const joystick = { id: 'Extreme 3D', connected: true, mapping: '', axes: [0, 0, 0, 0, 0, 0, 0.9], buttons: [{ pressed: true }] };
  const lever = { id: 'TWCS Throttle', connected: true, mapping: '', axes: [0, 0, 0.8], buttons: [] };
  const hand = { press() {} };
  const at = (...pads) => { readStick(hand, joystick, pads); return `${hand.padSlow ? 'slow' : hand.padBoost ? 'burner' : 'cruise'} ${hand.padPower.toFixed(1)}`; };
  const speeds = [at(joystick)];
  for (const v of [0.8, 0.2, -0.4, -1]) { joystick.axes[6] = v; speeds.push(at(joystick)); }
  joystick.axes[5] = -1;
  joystick.axes[0] = 1;
  hand.lever = null;
  at(lever, joystick);
  lever.axes[2] = -1;
  check('a joystick steers, twists, brakes, and its lever is the whole range of speed', isStick(joystick) && !isStick(lever) && speeds.join(', ') === 'cruise 0.0, slow 0.2, cruise 0.0, cruise 0.7, burner 1.0' && at(lever, joystick) === 'burner 1.0' && hand.padRoll === -1 && hand.padBrake === 1 && Math.abs(hand.padX - 1) < 1e-6, speeds.join(', '));
}
// ---- somebody who has never flown points at the next ring where he saw it a quarter of a second ago, with a hand that is never exact ----
{
  const real = performance.now;
  let clock = 1000;
  performance.now = () => clock;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  const r = createStage({ y: 700 });
  const { flight, input, s, k } = r;
  r.run(1, {});
  const gap = 5.5 * s.tas;
  const rings = [];
  let [x, y, z, h] = [flight.pos.x / k, flight.pos.y, flight.pos.z / k, flight.heading];
  for (const [bend, climb] of [[0, 0], [0, 0], [0.25, 0], [0.35, 0.05], [0.1, 0.08], [-0.4, 0.02], [-0.45, -0.08], [0, -0.1], [0.3, 0], [0.6, 0.06], [0.2, 0]]) {
    h += bend;
    x += Math.sin(h) * gap;
    z -= Math.cos(h) * gap;
    y += gap * climb;
    rings.push(new Vector3(x * k, y, z * k));
  }
  const v = new Vector3();
  const seen = [];
  const hand = { x: 0, y: 0 };
  const miss = [];
  let least = 1;
  let steep = 0;
  input._el = { clientWidth: 5120, clientHeight: 1440 };
  for (let i = 0, t = 0; i < rings.length && t < 90; t += 1 / 60) {
    clock += 1000 / 60;
    const to = (n) => v.copy(rings[n]).sub(flight.pos).multiply(new Vector3(1 / k, 1, 1 / k)).dot(s.vel) / s.tas ** 2; // s until it is passed
    const next = to(i) < 0.9 && i + 1 < rings.length ? i + 1 : i;
    v.copy(rings[next]).sub(r.anchor).project(r.camera);
    seen.push([t, v.z > 1 ? null : [v.x, -v.y]]);
    const [, was] = seen.findLast(([at]) => at <= t - 0.25) ?? [];
    if (was) for (const [j, axis] of ['x', 'y'].entries()) hand[axis] += (Math.max(-1, Math.min(1, was[j])) - hand[axis]) * (1 - Math.exp(-1 / 60 / 0.22));
    Object.assign(input.mouse, { x: hand.x + 0.006 * rnd(), y: hand.y + 0.012 * rnd() });
    input.mouseActive = true;
    const { turn, pitch } = input.read(true);
    r.frame(1 / 60, { turn, pitch });
    least = Math.min(least, s.n);
    steep = Math.max(steep, Math.abs(s.gamma));
    if (to(i) >= 0) continue;
    v.copy(rings[i]).sub(flight.pos).multiply(new Vector3(1 / k, 1, 1 / k));
    miss.push(Math.sqrt(Math.max(0, v.lengthSq() - (v.dot(s.vel) / s.tas) ** 2)));
    i++;
  }
  performance.now = real;
  const mean = miss.reduce((a, b) => a + b, 0) / miss.length;
  check('a beginner with a mouse flies through a line of rings: no hopping about the horizon, nothing thrown to the roof', miss.length === rings.length && mean < 30 && Math.max(...miss) < 60 && least > -2 && steep < 0.24, `past the middle by ${miss.map((m) => m.toFixed(0)).join(' ')} m, ${least.toFixed(1)} g at the least, ${((steep * 180) / Math.PI).toFixed(0)} deg at the steepest`);
}
// ---- the short film ----
{
  const { BAR } = await imp('finish/flight/reel.js');
  const r = createStage({ y: 300, aspect: 16 / 9 });
  r.run(20, {});
  check('no short film of half a minute from twenty seconds of flight', r.runtime.replay.open({ reel: true }) && (r.run(3, {}), r.runtime.replay.reel === null));
  r.runtime.replay.close();
  r.run(70, (t) => ({ turn: t % 16 < 4 ? 1 : t % 16 > 9 && t % 16 < 12 ? -1 : 0, pitch: t % 16 < 4 ? 0.6 : 0, boost: t > 40 && t < 47 }));
  const { replay } = r.runtime;
  const { pos } = r.flight;
  const stood = pos.clone();
  replay.open({ reel: true });
  for (let i = 0; i < 900 && replay.state !== 'playing'; i++) r.frame(1 / 60, {});
  const { reel } = replay;
  const cuts = [];
  /** Frames in which a corner of the aircraft lies in the words that stand on the picture. */
  let covered = 0;
  const wordsClear = () => {
    const { words, t } = replay;
    const up = words.cards.slice(0, -1).filter((c) => words.alpha(c, t) > 0.2);
    const flip = words.cards[0].x > 200;
    for (const end of up.length ? outlineOf('fighter') : []) {
      const v = new Vector3(...end).applyQuaternion(r.s.q);
      v.set(r.s.pos.x + v.x * r.k - r.anchor.x, r.s.pos.y + v.y, r.s.pos.z + v.z * r.k - r.anchor.z).project(r.camera);
      const [x, y] = [960 + 540 * v.x * r.camera.aspect, 540 - 540 * v.y];
      if (v.z < 1 && up.some((c) => { const head = c === words.cards[0]; const wide = head ? 480 : 270; const left = c.x + (head && flip ? 1376 - wide : 24); return x > left && x < left + wide && y > c.y + 34 && y < c.y + 158; })) return covered++;
    }
  };
  let { cut } = r.s.view;
  let jumps = 0;
  let bars = 0;
  for (let i = 0; i < 40 * 60 && replay.state === 'playing'; i++) {
    r.frame(1 / 60, {});
    if (r.s.view.cut !== cut) cuts.push(replay.t);
    ({ cut } = r.s.view);
    if (r.s.dt < 0 || r.s.dt > 0.05) jumps++;
    wordsClear();
    bars += r.s.events.filter((e) => e.type === 'ring').length;
  }
  const off = Math.max(...cuts.map((t) => Math.abs(t / BAR - Math.round(t / BAR)) * BAR));
  check('the short film: eight pieces in 32 s, every cut on the first beat of a bar, and no jump of time inside one', replay.ended && Math.abs(reel.sec - 31.7) < 0.2 && reel.parts.length === 8 && cuts.length === 7 && off < 0.03 && jumps === 0 && bars === 11, `${reel.sec.toFixed(1)} s, ${replay.shots.map((q) => q.id).join(' ')}, cuts off the beat by ${off.toFixed(3)} s`);
  const apart = reel.parts.every((p, i) => reel.parts.every((q, j) => i === j || p.at + p.span < q.at || p.at > q.at + q.span));
  check('and shows no moment twice', apart);
  const { words } = replay;
  const [head, ...rest] = words.cards;
  const name = rest.at(-1);
  const last = reel.parts.at(-1);
  check('it says where, when and in what before the first cut, three figures in its last piece, and one word in the dark', head.to < reel.parts[1].from && rest.length === 4 &&
    rest.slice(0, 3).every((c) => c.from >= last.from && c.to < reel.end) && words.dark(0) === 0 && words.dark(last.from + 2) === 0 && words.dark(name.from + 0.9) === 1 && name.to < reel.sec && / 20\d\d, \d\d:\d\d, Vector, /.test(words.text), words.text);
  replay.close();
  check('no word stands on the aircraft', covered === 0, `${covered} frames`);
  check('and gives the aircraft back where it stood', pos.distanceTo(stood) < 1e-6);
}
// ---- what a flight is worth telling of, and worth a film ----
{
  const { figuresOf } = await imp('finish/flight/figures.js');
  const flight = (of) => Array.from({ length: 600 }, (_, i) => ({ t: i / 5, n: 1, agl: 900, near: Infinity, tas: 230, mach: 0.7, y: 1200, ground: false, water: false, ...of(i / 5) }));
  const told = (sights, marks = []) => figuresOf(sights, marks, 0.2).map((f) => [f.before, f.value, f.after, f.label].filter(Boolean).join(' ')).join('; ');
  const wild = told(flight((t) => (t > 40 && t < 45 ? { n: 8.6 } : t > 60 && t < 62 ? { agl: 11.6, water: true } : t > 80 && t < 90 ? { tas: 420, mach: 1.24 } : {})));
  check('three figures, the rarest last: how low, how hard, how fast', wild === 'Mach 1.24 at the fastest; 8.6 g held for 5 seconds; 38 ft above the water', wild);
  const home = told(flight((t) => (t > 100 ? { ground: true, tas: 20, agl: 2 } : t > 80 ? { agl: 90 * (100.2 - t) / 20, tas: 70 } : {})), [{ type: 'touchdown', t: 100, sink: 0.9 }]);
  check('a landing tells how softly, and being low on the way in is no feat', home.endsWith('175 ft a minute at touchdown') && !/above the/.test(home), home);

  const { createGift } = await imp('finish/flight/gift.js');
  const replay = { state: 'off', offer: null };
  const kept = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) } });
  const said = [];
  const prompts = { push: (p) => said.push(p), drop: () => {} };
  const gift = createGift({ recording: { t0: 0, t1: 200 }, replay });
  const wheels = [0, 1, 2].map(() => ({ on: false, spin: 0 }));
  const s = { events: [], grounded: false, tas: 80, n: 1, stick: { x: 0, y: 0 }, wheels };
  const live = (sec, more = {}) => { for (let i = 0; i < sec * 10; i++) { gift.update(s, 0.1, { prompts, thrill: 0, sun: [0, 0.6, 0], free: true, ...more }); s.events = []; } };
  live(20);
  s.events = [{ type: 'touchdown', sink: 1 }];
  s.grounded = true;
  live(6);
  const rolling = said.length;
  s.tas = 6; // it stands, in a wind
  wheels[0].on = wheels[1].on = true;
  live(4);
  const { offer } = replay;
  live(14);
  check('the first landing is offered as a film once the aircraft stands, for a few seconds', rolling === 0 && said.length === 1 && said[0].text === 'Your first landing, as a film' && said[0].key === 'R' && offer?.reel === true && replay.offer === null, said[0]?.text);
  s.grounded = false;
  s.tas = 200;
  s.events = [{ type: 'run-finish', medal: 'gold', name: 'Hudson line' }];
  live(0.2, { free: false });
  live(170, { free: false });
  const during = said.length;
  live(4);
  check('a medal is offered after its result has gone, and not twice', during === 1 && said.length === 2 && said[1].text === 'Hudson line, gold, as a film' && (live(100), said.length === 2), said[1]?.text);
}
// ---- the edge of the screen never cuts the aircraft ----
{
  const end = new Vector3();
  const cut = [];
  for (const id of ['fighter', 'warbird-jet', 'f35', 'airliner']) {
    const r = createStage({ id, y: 1500 });
    let out = 0;
    let far = 0;
    // Hard both ways and pulled, a reversal with the burner, a roll, High-G, a push.
    r.run(40, (t) => ({ turn: t < 2 ? 0 : t < 8 ? 1 : t < 14 ? -1 : t > 16 && t < 20 ? 1 : t > 20 && t < 24 ? -1 : 0, pitch: (t > 3 && t < 8) || (t > 10 && t < 14) || (t > 17 && t < 24) || (t > 28 && t < 31) ? 1 : t > 32 && t < 34 ? -0.7 : 0, roll: t > 25 && t < 27 ? 1 : 0, boost: t > 16 && t < 24, brake: (t > 10 && t < 13) || (t > 28 && t < 30) ? 1 : 0 }), (s) => {
      let most = 0;
      for (const e of outlineOf(id)) {
        end.fromArray(e).applyQuaternion(s.q);
        end.set(s.pos.x - r.anchor.x + end.x * r.k, s.pos.y + end.y, s.pos.z - r.anchor.z + end.z * r.k).project(r.camera);
        most = Math.max(most, Math.abs(end.x), Math.abs(end.y));
      }
      far = Math.max(far, most);
      if (most > 1) out++;
    });
    if (out > 12 || far > 1.03) cut.push(`${id}: ${out} frames, ${far.toFixed(2)}`);
  }
  check('in every hard turn, reversal, pull and roll the whole aircraft stays on a 32:9 screen', cut.length === 0, cut.join('; '));
}
// ---- nor does a wing stand under the speed or the height, but for the moment in which it sweeps past ----
{
  const { Radius, textHalf } = await imp('finish/screens/hud-layout.js');
  const [w, rows, u] = [5120, 1440, 1440 / 1080];
  const p = new Vector3();
  const under = [];
  for (const id of ['fighter', 'f35', 'warbird-jet', 'c17']) {
    const r = createStage({ id, y: 900 });
    const outline = outlineOf(id);
    const radius = new Radius();
    let row = 0;
    let longest = 0;
    r.run(24, (t) => ({ turn: t > 2 && t < 9 ? 1 : t > 13 && t < 20 ? -1 : 0, pitch: t > 4 && t < 8 ? 0.8 : 0 }), (s, t) => {
      radius.step(s.view.box, rows, u, textHalf(w, rows, '16:9'), 1 / 60, t < 0.1);
      const [left, right] = radius.sides(s.view.box, rows, u, w, 1 / 60, t < 0.1);
      const at = outline.map((e) => {
        p.fromArray(e).applyQuaternion(s.q);
        p.set(s.pos.x - r.anchor.x + p.x * r.k, s.pos.y + p.y, s.pos.z - r.anchor.z + p.z * r.k).project(r.camera);
        return [(p.x * w) / 2, (p.y * rows) / 2];
      });
      const covers = ([x, y]) => y > 30 * u && y < 86 * u && ((x < -left && x > -left - 100 * u) || (x > right && x < right + 110 * u));
      const meets = at.some((a, i) => at.some((b, j) => j < i && Array.from({ length: 17 }, (_, n) => n / 16).some((f) => covers([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]))));
      row = meets ? row + 1 : 0;
      longest = Math.max(longest, row);
    });
    if (longest > 36) under.push(`${id}: ${(longest / 60).toFixed(1)} s`);
  }
  check('nor does a wing stand under the speed or the height in a turn', under.length === 0, under.join('; '));
}
process.exitCode = bad ? 1 : 0;
