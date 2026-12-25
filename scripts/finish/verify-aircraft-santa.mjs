/** Santa in a flight without a picture: he falls out of the sky, the hint is said once a place, J ends behind his sleigh, he waves, goes, and is there again; a jump round the world has him too. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const kept = new Map(), said = [];
globalThis.window ??= globalThis;
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
const { PerspectiveCamera, Vector3 } = await import('three');
const { SleighShow } = await import('../../lib/fly/finish/aircraft/sleigh-show.js');
const { Sleigh } = await import('../../lib/fly/finish/aircraft/sleigh.js');
const { createFlightState } = await import('../../lib/fly/finish/flight/state.js');
const { TrafficEngine, mercatorWorldXZ } = await import('../../lib/fly/traffic-engine.js');
const { useFlyStore } = await import('../../stores/fly-store.js');
const { sleighMarks } = await import('../../lib/fly/finish/aircraft/sleigh-log.js');

const R = 6378137, RAD = Math.PI / 180, file = fs.readFileSync(new URL('../../public/finish/aircraft/sleigh.bin', import.meta.url));
const s = createFlightState(), flight = { pos: new Vector3(), latDeg: 40.158, heading: 1 }, camera = new PerspectiveCamera(60, 32 / 9, 1, 3e5), traffic = new TrafficEngine();
const geoOf = (p) => ({ x: p.x / R / RAD, y: (2 * Math.atan(Math.exp(-p.z / R)) - Math.PI / 2) / RAD });
const runtime = {
  flightState: s, flight, traffic, origin: { anchor: { x: 0, z: 0 } }, run: { state: 'idle' }, operations: { profile: null, phase: 'airborne' }, prompts: { push: (p) => said.push(p), drop() {} }, terraStats: { sharp: true }, cinemaEnvironment: { night: 0, exposure: 1 },
  sky: { light: { sunDir: [0, 0.4, 0.9], sun: [4, 3.6, 3], moon: [0, 0, 0], sky: [0.4, 0.5, 0.8] }, air: { tempC: 2, inCloud: 0 }, cloudBaseM: 1500 },
  engine: { worldToGeo: geoOf, getElevationAt: () => 280, getGroundAt: () => ({ elev: 280, tileZ: 14 }) },
};
const store = () => useFlyStore.getState();
useFlyStore.setState({ screen: 'flight', phase: 'flying', aircraftId: 'fighter', cameraMode: 'chase', hangarOpen: false });
/** FlyScene's way behind a track. */
let warped = null;
runtime.warpTo = (hex, { behindM, aboveM, asideM, kind }) => {
  const t = traffic.tracks.get(hex); if (!t) return false;
  warped = { hex, kind };
  place(t.rx - (Math.sin(t.yaw) * behindM - Math.cos(t.yaw) * asideM) * s.k, t.ryd + aboveM, t.rz + (Math.cos(t.yaw) * behindM + Math.sin(t.yaw) * asideM) * s.k, t.yaw);
  store().bumpWarpEpoch(kind);
  return true;
};
function place(x, y, z, heading) { flight.pos.set(x, y, z); s.pos.copy(flight.pos); s.heading = flight.heading = heading; flight.latDeg = geoOf(flight.pos).y; s.k = 1 / Math.cos(flight.latDeg * RAD); }
const go = (lat, lon) => { const p = mercatorWorldXZ(lon, lat); place(p.x, 650, p.z, 1); };
go(40.158, -83.075);
traffic.setOrigin(0, 0); traffic._skewSec = 0;
s.tas = 192; s.agl = 370; s.view.eye.set(0, 6, 28);
const show = new SleighShow(runtime, new Sleigh(file.buffer.slice(file.byteOffset, file.byteOffset + file.length)));
let clock = 0;
const now = performance.now.bind(performance), start = now();
performance.now = () => start + clock * 1000;
const seen = [];
function fly(sec, each = () => {}) {
  for (let t = 0; t < sec; t += 1 / 60) {
    clock += 1 / 60;
    s.vel.set(Math.sin(s.heading) * s.tas, 0, -Math.cos(s.heading) * s.tas);
    flight.pos.x += (s.vel.x / 60) * s.k; flight.pos.z += (s.vel.z / 60) * s.k; s.pos.copy(flight.pos);
    traffic.update(clock, flight.pos);
    camera.position.set(flight.pos.x, flight.pos.y + 6, flight.pos.z);
    show.frame(1 / 60, camera, 5120, 1440);
    if (seen.at(-1) !== show.path.state) seen.push(show.path.state);
    each();
  }
}
const nm = () => show.path.away / 1852;

fly(12);
assert.deepEqual(seen, ['away', 'falls', 'far'], `he falls out of the sky and is there: ${seen}`);
assert(nm() > 3 && nm() < 10, `${nm().toFixed(1)} nm away`);
assert.equal(said.length, 1, 'the hint, once');
assert.match(said[0].lead, /^Santa is \d nm away, ahead to the (left|right)$/); assert.equal(`${said[0].key} ${said[0].text}`, 'J Jump to him');
const track = traffic.tracks.get('santa');
assert(track?.own && Math.abs(track.distM - show.path.away) < 30, 'the traffic knows him where he is');
fly(60); assert.equal(said.length, 1, 'and not again in the same place');
runtime.run.state = 'running'; fly(1); assert(!show.open && show.sign === 0 && !show.jump(), 'on a line there is no star and no jump'); runtime.run.state = 'idle'; fly(2);
assert(show.open && show.jump(), 'J');
fly(0.6);
assert.deepEqual(warped, { hex: 'santa', kind: 'golden' }, 'the way behind any other aircraft, without a curtain');
assert(show.path.state === 'ahead' && show.path.away > 200 && show.path.away < 300, `behind his sleigh: ${show.path.state}, ${show.path.away.toFixed(0)} m`);
s.tas = show.path.speed + 8;
const jumped = clock; let waved = null;
fly(20, () => { if (!waved && said.length > 1) waved = clock - jumped; });
assert(waved < 9, `he waves within seconds (${waved?.toFixed(1)})`);
assert.equal(said[1].text, 'Merry Christmas from everyone up here'); assert.equal(sleighMarks().length, 1); assert.match(sleighMarks()[0].what, /^over /);
assert(show.path.away > 25, `never in one's way (${show.path.away.toFixed(0)} m)`);
fly(75);
assert(seen.join().includes('ahead,leaves,away,falls,far') && nm() > 3, `then up into his star, and back at his distance: ${seen}`);
assert.equal(said.length, 2, 'nobody is told a second time');
go(35.66, 139.75); store().bumpWarpEpoch('far'); fly(11);
assert(show.path.state === 'far' && nm() < 10 && said.length === 3, `over Tokyo he is there within ten seconds and one is told: ${show.path.state}, ${nm().toFixed(1)} nm`);
// Nearby: from high above, he is the first of the neighbourhood and stands before the eye, larger than he is.
{
  const { Others } = await import('../../lib/fly/finish/screens/visit.js');
  const { aircraftName, aircraftType, story, wayWords } = await import('../../lib/fly/finish/screens/aircraft-words.js');
  const others = (runtime.others = new Others(runtime)), t = traffic.tracks.get('santa');
  Object.assign(others, { w: 2560, h: 1440 }); flight.groundElev = 280;
  traffic.tracks.set('abc123', { ...traffic._createTrack('abc123'), meta: { hex: 'abc123', flight: 'DAL1' }, fix1: { t: clock, x: flight.pos.x + 9000, y: 3000, z: flight.pos.z, vE: 100, vN: 0, vUp: 0, latRad: 0.6 } });
  others.go('sky', null, camera);
  for (let i = 0; i < 400; i++) { if (i === 150) others.choose('santa'); clock += 1 / 60; others.update(1 / 60, flight, camera, s.k); const drawn = others.stand(traffic.items, camera, 1 / 60); t.own.stand(drawn.find((c) => c.hex === 'santa')); show.frame(1 / 60, camera, 2560, 1440); }
  assert.equal(others.list[0].hex, 'santa', 'the first in Nearby');
  const c = others.shown.find((q) => q.hex === 'santa'), e = show.sleigh.group.matrix.elements, size = Math.hypot(e[4], e[5], e[6]);
  assert(c && show.modelOn && [...e].every(Number.isFinite), 'he is in the picture');
  assert(size !== 1.75 && show.wasLens, `drawn before the eye at the size that is wanted there (${size.toFixed(2)})`);
  assert.deepEqual([aircraftName(t.meta, 'santa'), aircraftType(t.meta, null), wayWords(show.route), story({ meta: t.meta }).length], ['Santa', 'Sleigh', 'from the North Pole to everywhere', 2]);
  others.end(); traffic.tracks.delete('abc123'); fly(0.5);
  assert(!show.wasLens, 'and afterwards where he is');
}
// The map: his thread, and a click on him.
{
  const { SantaOnMap } = await import('../../lib/fly/finish/aircraft/sleigh-map.js');
  let drawn = 0;
  const globe = { project: (lat, lon, o) => Object.assign(o, { x: 1280 + lon * 6, y: 720 - lat * 6, face: 0.6 }), projectPoint: (p, o) => Object.assign(o, { x: 1280 + 500 * p.x, y: 720 - 500 * p.y, face: 0.5 }) }, batch = { line: (...q) => { assert(q.slice(0, 5).every(Number.isFinite)); drawn++; }, text() {} };
  const map = new SantaOnMap(() => ({ lat: 35.6, lon: 139.7 })), v = { w: 2560, h: 1440, u: 1.3 }, here = { lat: 35.62, lon: 139.75 };
  assert.equal(map.draw(5000, globe, batch, v, { pointer: null, held: null, here }), null); assert(drawn > 200 && drawn < 900, `${drawn} strokes for thread, stars and sleigh`);
  const at = globe.project(35.62, 139.75, {}); let hit = null;
  for (let a = 0; a < 6.3 && !hit; a += 0.2) hit = map.draw(5000, globe, batch, v, { pointer: [at.x + Math.cos(a) * 57, at.y + Math.sin(a) * 57], held: null, here });
  assert(hit?.santa, 'the pointer finds him beside the ring that is you');
}
store().setPhase('paused'); const still = show.path.x; fly(1); assert.equal(show.path.x, still, 'a pause holds him too'); store().setPhase('flying');
useFlyStore.setState({ screen: 'title' }); fly(1); assert(!show.path.here && !traffic.tracks.has('santa'), 'on the title nobody flies');
console.log(`ok santa: ${seen.join(' ')}; waved ${waved.toFixed(1)} s after the jump`);
process.exit(0);
