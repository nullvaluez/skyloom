#!/usr/bin/env node
/**
 * gate-frame-cadence — CADENCE_TRUTH + LOUNGE_SMOOTH (role FRAME).
 * Hermetic: reads source text, and evaluates the pure helpers it extracts
 * (no bundler, no DOM, no network). Exits 1 on any failure.
 *   node scripts/gate-frame-cadence.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');
let failed = 0;
const check = (ok, msg) => {
  if (ok) console.log(`  ok   ${msg}`);
  else {
    failed++;
    console.log(`  FAIL ${msg}`);
  }
};

/** The text of `export function name(...) {...}` up to its closing column-0 brace. */
function extract(src, name) {
  const at = src.indexOf(`export function ${name}(`);
  if (at < 0) return null;
  const end = src.indexOf('\n}', at);
  return end < 0 ? null : src.slice(at, end + 2).replace(/^export /, '');
}

const constants = read('lib/fly/fly-constants.js');
const pace = read('lib/fly/pace-adapt.js');
const api = read('lib/fly/frame-api.js');
const clock = read('components/fly/PaceClock.jsx');
const canvas = read('components/fly/FlyCanvas.jsx');
const lounge = read('lib/fly/lounge-observatory-runtime.js');
const governor = read('lib/fly/perf-governor.js');

console.log('flags');
for (const f of ['CADENCE_TRUTH', 'LOUNGE_SMOOTH']) {
  const m = constants.match(new RegExp(`export const ${f} = \\{\\s*enabled: (\\w+),`));
  check(m && m[1] === 'true', `${f} is enabled by default`);
}

console.log('flag-off paths');
check(/if \(truthRef\.current\) truthRef\.current\.probed\(hz\);\s*else noteCadence\(\{ displayHz: hz \}\);/.test(clock), 'PaceClock: flag-off probe publishes displayHz verbatim');
check(clock.includes(': { setFrameCadence, frameCadence, cadenceState, governorHolds };'), 'PaceClock: flag-off window.__flyFrame shape unchanged');
check(/const tcfg = cadenceTruthOn\(\) \? cadenceTruth\(\) : null;/.test(clock), 'PaceClock: truth controller only with the flag');
check(canvas.includes("const paceFps=presentationFps({paceOn:PACE_ON,mode:PACE_ON?frameCadence():'60',always:frameloop==='always',mobile:mobileFlight,observing,displayHz:cadenceState().displayHz,heavy:qualityPreset==='ultra'});"), 'FlyCanvas: presentationFps call unchanged');
check(/if\(cadenceTruthOn\(\)\)noteCadenceTruth\(/.test(canvas), 'FlyCanvas: truth policy feed gated');
check(/\.\.\.\(ctruth\.enabled \? \{ cadenceTruth:/.test(api), 'frame-api: report field only when enabled');
check(/const policyRefresh = \(refresh\) => \{\s*if \(!cadenceTruthOn\(\)\) return refresh;/.test(governor) && /const refresh = policyRefresh\(estimate\);/.test(governor), 'perf-governor: boot estimate advisory only with the flag (identity off)');
check(/if \(cadenceTruthOn\(\)\) noteCadenceTruth\(\{ govHz: best \}\);/.test(governor) && /if \(!cadenceTruthOn\(\)\) return undefined;\s*return subscribeCadence\(\(\) => gov\.retarget\(\)\);/.test(governor), 'perf-governor: govHz report and cap retarget gated');
check(lounge.includes(': [...(runtime.traffic?.items ?? [])].sort((a, b) => Number(b.hex === watch.selected) - Number(a.hex === watch.selected)'), 'lounge: legacy sort retained for flag off');
check(/const orderedTracks = smooth \? orderTracksExact\(/.test(lounge), 'lounge: keyed order only with the flag');
check(/if \(smooth\) observatory\.smoothHistory = /.test(lounge), 'lounge: history accessor only with the flag');
check(/const noteCause = \(cause\) => \{ if \(smooth && /.test(lounge), 'lounge: cause notes inert with the flag off');

console.log('diagnostic fields');
const ct = api.match(/const ctruth = \{([^}]*)\}/);
for (const k of ['requested', 'inForce', 'reason', 'observedHz']) check(ct && new RegExp(`\\b${k}:`).test(ct[1]), `cadenceTruthState().${k}`);
check(/export function cadenceTruthState\(\)/.test(api), 'frame-api exports cadenceTruthState');

console.log('pure behaviour');
try {
  const reasonsM = pace.match(/export const CADENCE_REASONS = Object\.freeze\((\[[^\]]*\])\)/);
  const reasons = reasonsM ? JSON.parse(reasonsM[1].replace(/'/g, '"')) : [];
  const verdict = new Function(`${extract(pace, 'cadenceVerdict')}; return cadenceVerdict;`)();
  const corroborate = new Function(`${extract(pace, 'capIsCorroborated')}; return capIsCorroborated;`)();
  check(!corroborate(30,48,null,32,false,1,1,4), 'a 30 Hz boot probe contradicted by a 48 Hz governor stays advisory');
  check(!corroborate(30,30,null,30,false,0.3,1,4), 'a busy CPU cannot establish an OS cap');
  check(!corroborate(30,30,null,30,false,1,0.5,4), 'an uneven 30 fps workload cannot establish an OS cap');
  check(corroborate(30,30,null,30,false,1,1,4) && !corroborate(30,30,30,30,true,1,1,4), 'a quiet real cap is honoured, a self-imposed 30 fps pump is excluded');
  const obsMk = new Function(`${extract(pace, 'createObservedCadence')}; return createObservedCadence;`)();
  const cases = [
    [{ probeHz: 30 }, 60, 'probe-advisory'],
    [{ probeHz: 120 }, 60, 'requested'],
    [{}, 60, 'probe-pending'],
    [{ probeHz: 30, capHz: 30 }, 30, 'os-cap'],
    [{ mode: '30', probeHz: 120 }, 30, 'battery-saver'],
    [{ probeHz: 30, policy: true }, 60, 'display-policy'],
    [{ mode: 'display', probeHz: 144 }, 144, 'player-preference'],
    [{ mode: 'display', probeHz: 30 }, 60, 'player-preference'],
  ];
  for (const [input, inForce, reason] of cases) {
    const v = verdict(input);
    const preference = input.mode === 'display' ? 'display' : input.mode === '30' ? 30 : 60;
    check(v.inForce === inForce && v.reason === reason && reasons.includes(v.reason) && v.requested === preference, `verdict ${JSON.stringify(input)} -> ${inForce} ${reason}`);
  }
  const o = obsMk(120);
  let t = 1000;
  for (let i = 0; i < 120; i++) o.push((t += 1000 / 60));
  check(o.hz() === null, 'observed: null until the window is full');
  o.push((t += 1000 / 60));
  check(Math.abs(o.hz() - 60) < 0.01, 'observed: 60 Hz from 16.7 ms draws');
  o.push((t += 400));
  check(Math.abs(o.hz() - 120000 / (119 * 1000 / 60 + 400)) < 0.01, 'observed: a visible stall counts in completed-draw throughput');
  const sampleState = {};
  const controller = new Function('cadenceTruthState','noteCadenceTruth','createObservedCadence','cadenceVerdict','frameCadence',
    extract(clock.replace('function createTruth(', 'export function createTruth('),'createTruth')+'; return createTruth;')(
      ()=>sampleState, next=>Object.assign(sampleState,next), obsMk, verdict, ()=>'60')({observeFrames:4});
  const owner={enabled:true,frames:0};
  for (let i=0;i<48;i++) {
    if (i%4===0) owner.frames++;
    controller.frame(1000+i*1000/60,owner,true);
  }
  check(sampleState.observedHz===15,'the 60 Hz simulation with one completed image every four ticks reports 15 Hz');
  controller.frame(9000,owner,false);
  for (let i=1;i<=12;i++) {
    owner.frames++;
    controller.frame(10000+i*1000/60,owner,true);
  }
  check(sampleState.observedHz===60,'an on-demand menu gap is excluded when a new flight measurement begins');
  check(verdict({mode:'display', probeHz:144, presentFps:72}).inForce === 72, 'Match display shows the actual Ultra half-rate pump');

  const order = new Function(`${extract(lounge, 'orderTracksExact')}; return orderTracksExact;`)();
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let same = true;
  const scratch = { idx: [], dist: new Float64Array(0), sel: new Uint8Array(0) };
  for (let trial = 0; trial < 200 && same; trial++) {
    const n = Math.floor(rnd() * 150);
    const items = [];
    for (let i = 0; i < n; i++) {
      const r = rnd();
      items.push({ hex: `h${Math.floor(rnd() * 40)}`, rx: r < 0.05 ? undefined : Math.round(rnd() * 20) * 500 - 5000, rz: r > 0.95 ? NaN : Math.round(rnd() * 20) * 500 - 5000 });
    }
    const sel = `h${Math.floor(rnd() * 40)}`;
    const sx = 120, sz = -40;
    const legacy = [...items].sort((a, b) => Number(b.hex === sel) - Number(a.hex === sel) || Math.hypot(a.rx - sx, a.rz - sz) - Math.hypot(b.rx - sx, b.rz - sz));
    const fast = order(items, sel, sx, sz, scratch);
    same = legacy.length === fast.length && legacy.every((x, i) => x === fast[i]);
  }
  check(same, 'orderTracksExact matches the legacy order (200 trials, ties, NaN, selected)');
} catch (err) {
  check(false, `pure helpers evaluate: ${err.message}`);
}

if (failed) {
  console.log(`gate-frame-cadence: ${failed} failure(s)`);
  process.exit(1);
}
console.log('gate-frame-cadence: pass');
