/** Making the World Feel Alive. Exercise the public binaries without the Blender cache. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { inflateRawSync } from 'node:zlib';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { WORLD_PLACES, WORLD_SITES } from '../../lib/fly/finish/landmarks/world-sites.js';
import { REPLACED, REPLACED_US, replaces } from '../../lib/fly/finish/landmarks/outlines.js';
import { readVertices, readTriangles } from '../../lib/fly/finish/landmarks/file.js';
import { FACADES, KIND, PLAIN, STRIDE } from '../../lib/fly/finish/landmarks/surfaces.js';
import { lampsOf } from '../../lib/fly/finish/landmarks/night.js';

register('../_node-resolve.mjs', import.meta.url);
globalThis.window = { location: { search: '' }, localStorage: { getItem: () => null } };
const { Place } = await import('../../lib/fly/finish/landmarks/engine.js');
const { SITES, US_PLACES } = await import('../../lib/fly/finish/landmarks/sites.js');
assert.equal(new Set(SITES.map((s) => s.id)).size, SITES.length);
const publicDir = new URL('../../public/finish/landmarks/', import.meta.url);
const files = JSON.parse(readFileSync(new URL('places.json', publicDir)));
const site = (id) => WORLD_SITES.find((s) => s.id === id);
await MeshoptDecoder.ready;
let total = 0;
for (const [key, place] of Object.entries(WORLD_PLACES)) {
  const payload = readFileSync(new URL(files[key], publicDir));
  const data = inflateRawSync(payload), start = 8 + data.readUInt32LE(4);
  const marks = JSON.parse(data.subarray(8, start)), file = { start, bytes: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) };
  const sites = WORLD_SITES.filter((s) => s.place === key);
  assert.deepEqual(marks.map((m) => m.id), sites.map((s) => s.id));
  const sums = [0, 0, 0];
  let gpu = 0;
  for (const [i, mark] of marks.entries()) {
    const s = sites[i];
    const distance = Math.hypot((s.lat-place.lat)*111195, (s.lon-place.lon)*111195*Math.cos(place.lat*Math.PI/180));
    assert(distance < place.radiusM, s.id);
    for (const name of s.poi ?? []) assert((US_PLACES.has(s.place) ? REPLACED_US : REPLACED).has(name), name);
    assert(!replaces(s, 420, 420));
    assert(mark.solids.length && mark.solids.every((q) => q.vertices && q.indices));
    assert(s.foot === 'ground' ? Number.isFinite(mark.ground) : Number.isFinite(s.foot));
    for (const n of [0, .5, 1]) {
      const colors = lampsOf(s, n, { month: 6, day: 14, hour: 20.1 });
      assert(colors.length === 3 && colors.flat().every(Number.isFinite), s.id);
    }
    for (const [lod, level] of mark.levels.entries()) {
      const indices = readTriangles(file, mark, lod, 0);
      assert(indices.every((j) => j < level.vertices));
      sums[lod] += indices.length / 3;
      gpu += level.vertices * STRIDE + indices.byteLength;
      let top = -Infinity, base = Infinity;
      for (let b = 0; b < level.v.length; b++) {
        const [p, attr] = readVertices(file, mark, lod, b, i*3+lod);
        const a = new Uint8Array(attr.buffer);
        for (let v=0, t=0; v<p.length; v+=3, t+=STRIDE-12) {
          assert(Number.isFinite(p[v]+p[v+1]+p[v+2]));
          top = Math.max(top,p[v+1]);
          base = Math.min(base,p[v+1]);
          assert.equal(a[t+18], i*3+lod);
          const wall = a[t+14] === KIND.wall || a[t+14] === KIND.raised;
          assert((wall ? FACADES : PLAIN)[a[t+12]], s.id);
          if (wall) assert(a[t+15] && a[t+16] && a[t+17], s.id);
        }
      }
      assert(base <= .6 && Math.abs(top-s.height)<3, `${s.id} lod${lod}: ${base} to ${top}`);
    }
  }
  assert(sums[0] > sums[1] && sums[1] > sums[2], key);
  assert(sums[0] < 120000 && sums[1] < 20000 && sums[2] < 5000, key);
  assert(gpu < 12*1024*1024 && payload.length < 2500000, key);
  total += payload.length;
  console.log(key,sums.join('/'),'triangles',payload.length,'download bytes',gpu,'mesh bytes');
}
console.log(total, 'bytes across', Object.keys(WORLD_PLACES).length, 'places');

// A vertical track has zero horizontal length. It must stay finite when the
// cab stops, turn around smoothly and return to precisely the same point.
const lifts = WORLD_SITES.filter((s) => s.ride);
assert.equal(lifts.length, 3);
const step = (item, sec) => Place.prototype.ride.call({ k: 1.4 },item,sec);
const cars = lifts.map((s) => ({ site:s, x:25, z:100, y:s.foot }));
for (let t=0; t<=80; t+=.25) for (const item of cars) {
  const before = item.y;
  step(item,t);
  assert(item.x === 25 && item.z === 100);
  assert(item.y >= item.site.foot && item.y <= item.site.foot+116);
  if (t) assert(Math.abs(item.y-before) < 1.3);
}
assert.equal(cars[0].y, lifts[0].foot);
step(cars[0],40);
assert.equal(cars[0].y, lifts[0].foot+116);
const rope = {site:{ride:{to:[3,4,2],sag:1,seconds:5,phase:0,right:5}},x:0,y:0,z:0};
step(rope,0);
assert(Math.abs(rope.x+5.6)<1e-8 && Math.abs(rope.z-4.2)<1e-8);
assert(replaces(site('lincoln-memorial'),54,-5) && !replaces(site('lincoln-memorial'),90,0));
assert(replaces(site('jefferson-memorial'),-3,-45));
assert(replaces(site('parthenon'),23,30) && !replaces(site('parthenon'),52,28));
assert(replaces(site('hagia-sophia'),65.7,-4.5));
// Clear the elevator outlines and terminal wings, keep the Dallas hotel,
// the Hatteras oil house and the separate block north of Griffith.
assert(replaces(site('reunion-tower'), 9.4, 1.4) && !replaces(site('reunion-tower'), -28, 17));
assert(replaces(site('sunsphere'), 0, 0) && !replaces(site('sunsphere'), 50, -42));
assert(replaces(site('cape-hatteras'), 0, 0) && !replaces(site('cape-hatteras'), 3, -25));
assert(replaces(site('griffith-observatory'), -21, 12) && !replaces(site('griffith-observatory'), 27, -56));
assert(replaces(site('union-terminal'), -45, 42) && replaces(site('union-terminal'), 10, -66));
assert(replaces(site('nebraska-capitol'), -29, 27) && !replaces(site('nebraska-capitol'), 90, 0));
assert(replaces(site('tower-americas'), -5.8, -21.4) && !replaces(site('tower-americas'), -33, -30));
assert(replaces(site('la-city-hall'), 0, 0) && !replaces(site('la-city-hall'), 52, 64));
assert(REPLACED_US.has('Griffith Observatory') && !REPLACED.has('Griffith Observatory')); // with FINISH_US off the map keeps its own building there
console.log('World architecture, replacement footprints and elevator travel OK');
