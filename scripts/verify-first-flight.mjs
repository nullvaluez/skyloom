import assert from 'node:assert/strict';
import { createFirstFlight, newPilot } from '../lib/fly/first-flight.js';

const fresh = { tutorial: 'new' };
for (const key of ['fly-last-setup-v1','fly-aircraft','fly-first-flight-v1','fly-f35-view']) {
  assert.equal(newPilot(fresh, { getItem: k => k === key ? 'saved' : null }), false);
}
assert.equal(newPilot(fresh, { getItem: () => null }), true);
assert.equal(newPilot({tutorial:'skipped'}),false);

function scenario() {
  const guide=createFirstFlight();
  const state={active:true,epoch:1,crash:0,bank:0,altitude:700,nearest:'abc',lock:'abc',now:0};
  const tick=patch=>guide.sample(Object.assign(state,patch));
  assert.equal(tick({bank:Math.PI/18}),null);
  assert.equal(guide.progress,10);
  assert.equal(tick({bank:-Math.PI/9}),'bank');
  assert.equal(tick({altitude:849}),null);
  assert.equal(guide.progress,149);
  assert.equal(tick({epoch:2,altitude:2100}),null);
  assert.equal(tick({crash:1,altitude:2500}),null);
  assert.equal(tick({altitude:2650}),'climb');
  assert.equal(tick({}),null);
  return {guide,tick};
}
{
  const {guide,tick}=scenario();
  assert.equal(tick({lock:'other'}),null);
  assert.equal(tick({lock:'abc'}),'lock');
  assert.equal(guide.step,'done');
  assert.equal(tick({}),null);
}
{
  const {guide,tick}=scenario();
  tick({nearest:null,lock:null,now:1000});
  tick({now:4900}); assert.equal(guide.step,'lock');
  tick({now:5100}); assert.equal(guide.step,'atlas');
  tick({active:false,atlasOpen:true});
  assert.equal(tick({active:true,atlasOpen:false}),null);
  tick({active:false,atlasOpen:true});
  assert.equal(tick({epoch:3,atlasOpen:false}),'atlas');
  assert.equal(guide.step,'done');
}
{
  const {guide,tick}=scenario();
  assert.equal(tick({lock:'other',eligibleLock:true}),'lock');
  assert.equal(guide.step,'done');
}
{
  const guide=createFirstFlight();
  assert.equal(guide.skip(),'skip');
  assert.equal(guide.skip(),null);
}
console.log('PASS saved preferences, bank, climb, warp and crash baselines, new lock, quiet sky, Atlas and skip');
