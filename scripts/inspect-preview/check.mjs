// Node-only parity and workload checks for the two flight UI pools.
import { register } from 'node:module';
import assert from 'node:assert/strict';
register('../_node-resolve.mjs', import.meta.url);
const { nearestTracks } = await import('../../lib/fly/traffic-engine.js');
const reference = (tracks, n) => [...tracks].sort((a, b) => a.distM - b.distM).slice(0, n);
let seed = 12345;
const generate = length => Array.from({length}, (_,id) => {
  seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
  return { id, distM:id % 17 ? (seed >>> 12) % 512 : Infinity };
});
for (const count of [0,1,39,40,41,63,64,65,150,500,2000]) {
  const items = generate(count);
  const sorted = reference(items,count);
  for (const set of [items,sorted,[...sorted].reverse()]) {
    const saved = set.slice();
    for (const k of [0,1,40,64,200]) assert.deepEqual(nearestTracks(set,k),reference(set,k));
    assert.deepEqual(set,saved);
  }
}
console.log('PASS nearest track order, input stability and ties');
for (const count of [64,150,500,2000]) {
  const tracks = generate(count);
  const time = fn => {
    let total = 0;
    const samples = [];
    for (let i=0; i<13; i++) {
      const start = performance.now();
      for (let j=0; j<150; j++) total += fn(tracks,64)[j%64].id;
      if (i>=3) samples.push((performance.now()-start)*1000/150);
    }
    assert.ok(total > 0);
    return +samples.sort((a,b)=>a-b)[5].toFixed(2);
  };
  console.log(count,'tracks, microseconds per call', {sort:time(reference), bounded:time(nearestTracks)});
}
