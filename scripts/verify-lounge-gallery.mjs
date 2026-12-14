// node scripts/verify-lounge-gallery.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LOUNGE_GALLERY } from '../lib/fly/fly-constants.js';
import { buildLoungeRoom } from '../lib/fly/lounge/room-build.js';
import { geometrySignature, decodeBake, roomBakeUrl } from '../lib/fly/lounge/room-ao.js';
import { registerHooks } from 'node:module';
import { AirfieldHeightField } from '../lib/fly/airfield/airfield-height.js';
registerHooks({resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) specifier = new URL('../'+specifier.slice(2), import.meta.url).href;
  if (specifier.startsWith('.') || specifier.startsWith('file:')) {
    const js = new URL(specifier+'.js', context.parentURL);
    if (fs.existsSync(js)) return next(js.href,context);
  }
  return next(specifier,context);
}});
const { createAirfieldUniforms, createPavementMaterial } = await import('../lib/fly/airfield/airfield-materials.js');
const { exposureNotes } = await import('../lib/fly/lounge/spotter-journal.js');

assert.equal(LOUNGE_GALLERY.enabled, false, 'owner review only');
globalThis.window = { __flyLoungeFidelityOverride:{ enabled:true } };
const original = buildLoungeRoom({variant:'pier'});
const oldSignature = geometrySignature(original.buckets);
const oldKey = createPavementMaterial(createAirfieldUniforms(), .1).customProgramCacheKey();
assert.equal(roomBakeUrl('pier'), '/models/lounge-ao-pier-fidelity-v1.bin');
window.__flyLoungeGalleryOverride = {enabled:true};
const room = buildLoungeRoom({variant:'pier'});
const file = new URL('../public'+roomBakeUrl('pier'), import.meta.url);
const bytes = fs.readFileSync(file);
const bake = decodeBake(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
assert.notEqual(bake.signature, oldSignature);
assert.equal(bake.signature, geometrySignature(room.buckets));
assert.deepEqual(room.blockers, original.blockers);
assert.deepEqual(Object.keys(room.buckets), Object.keys(original.buckets));
assert.equal(roomBakeUrl('classic'), '/models/lounge-ao-fidelity-v1.bin');
assert.equal(roomBakeUrl('pier',false), '/models/lounge-ao-pier-v1.bin');
assert.notEqual(createPavementMaterial(createAirfieldUniforms(), .1).customProgramCacheKey(), oldKey);
console.log('PASS room signature', bake.signature.toString(16), 'walkable footprint and draw groups');

// A short ridge crosses the diagonal of a field cell. Its vertices are
// above different facets. Midpoint clearance needs a separate constraint.
function ridge(exactEdges) {
  const field = new AirfieldHeightField({x0:0,z0:0,step:10,nx:4,nz:4});
  // Two small shoulders already lift the two off-diagonal corners.
  const src = { m:[1,0,0,0,0,1,0,0,0,0,1,0], zoom:15,
    position:[0,0,0, 30,0,0, 0,30,0, 30,30,0, 7,4,1, 4,7,1, 6,4,0,
      10,0,4, 9,0,0, 10,1,0, 0,10,4, 0,9,0, 1,10,0],
    index:[0,1,2, 2,1,3, 4,5,6, 7,8,9, 10,11,12] };
  for (const step of field.rebuild([src], { exactEdges })) void step;
  return field;
}
assert.ok(ridge(false).heightAt(5.5,5.5) < 1);
const surface = ridge(true);
for (let i=0; i<=100; i++) assert.ok(surface.heightAt(7-.03*i,4+.03*i) > 1.0199);
console.log('PASS short terrain edges clear the full apron facet');

const track = {hex:'abc123', meta:{flight:'TEST 12',t:'A320'}, fix1:{}, stale:0};
const watch = { airport:{ident:'KCMH',name:'Columbus',a:{lat:40,lon:-82.9}}, roomHeading:Math.PI/2,
  yaw:0, optics:{mag:12}, selected:track.hex, tracking:true, observatory:{selectedIsVisible:true},
  lockError:()=>.01, lockTolerance:()=>.02 };
const rt = {airportWatch:watch, traffic:{tracks:new Map([[track.hex,track]])}};
const notes = () => exposureNotes(rt,'Window seat',Date.UTC(2026,5,21,17));
assert.equal(notes().bearing, '270°');
assert.equal(notes().power, '12×');
assert.ok(notes().label);
track.stale = 1;
assert.equal(notes().label,'');
track.stale = 0;
watch.tracking = false;
assert.equal(notes().label,'');
watch.tracking = true;
watch.observatory.selectedIsVisible = false;
assert.equal(notes().label,'');
watch.observatory.selectedIsVisible = true;
watch.lockError = () => .04;
assert.equal(notes().label,'');
console.log('PASS photograph metadata excludes stale, hidden, off-centre and unfollowed contacts');
