#!/usr/bin/env node
/*
 * LOUNGE_FIDELITY gate (role LOUNGE). Hermetic: source checks plus a pure
 * build of the room (no browser, no server, no timing).
 *
 *  1. The flag defaults on and is read through lib/fly/lounge-fidelity.js
 *     (pinned() with window.__flyLoungeFidelityOverride).
 *  2. LoungeOverlay.jsx: the reticle opening exists only behind FIDELITY, and
 *     the flag-off reticle keeps its fixed geometry (desktop gap 46 / reach 150,
 *     phone reticleFor) and its mask key.
 *  3. room-build.js: every fidelity branch hangs off FID (read once per build),
 *     only existing buckets are used, no textures are created.
 *  4. Build both variants with explicit off pins and compare the default
 *     to an explicit on pin. The rollback is deterministic. Fidelity keeps the
 *     same buckets (draws) and practicals, and stays under LOUNGE_BUDGETS.room
 *     triangles.
 *
 * Usage: node scripts/gate-lounge-fidelity.cjs   (exit 1 on any failure)
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const failures = [];
const notes = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); };

// --- 1. the flag --------------------------------------------------------------
const constants = read('lib/fly/fly-constants.js');
const block = constants.match(/export const LOUNGE_FIDELITY = \{([\s\S]*?)\n\};/);
check(!!block, 'fly-constants.js: LOUNGE_FIDELITY block not found');
if (block) check(/^\s*enabled:\s*true,/m.test(block[1]), 'LOUNGE_FIDELITY is enabled by default');
const helper = read('lib/fly/lounge-fidelity.js');
check(/pinned\(LOUNGE_FIDELITY,\s*'__flyLoungeFidelityOverride'\)/.test(helper), 'lounge-fidelity.js must read the flag via pinned() with __flyLoungeFidelityOverride');

// --- 2. the reticle -----------------------------------------------------------
const overlay = read('components/fly/hud/lounge/LoungeOverlay.jsx');
check(/const FIDELITY = loungeFidelityOn\(\) \? loungeFidelity\(\) : null;/.test(overlay), 'LoungeOverlay: FIDELITY must be null while the flag is off');
check(/function reticleOpening\([^)]*\) \{\s*if \(!FIDELITY \|\| !hit\) return null;/.test(overlay), 'LoungeOverlay: reticleOpening must return null without FIDELITY or a selection');
check(/function drawMask\(ctx, w, h, a, posts = 1, open = null\)/.test(overlay), 'LoungeOverlay: drawMask must default open = null');
check(/gap = open \?\? 46, reach = open == null \? 150 :/.test(overlay), 'LoungeOverlay: desktop flag-off reticle must keep gap 46 / reach 150');
check(/function drawPhoneMask\(ctx, w, h, a, posts, fig, open = null\)/.test(overlay), 'LoungeOverlay: drawPhoneMask must default open = null');
check(/const gap = open \?\? fixed\.gap, reach = open == null \? fixed\.reach :/.test(overlay), 'LoungeOverlay: phone flag-off reticle must keep reticleFor()');
check(/const open = FIDELITY \? reticleOpening\(/.test(overlay), 'LoungeOverlay: the opening must be computed only behind FIDELITY');
check(/\+ \(FIDELITY \? `\|o\$\{open \?\? '-'\}` : ''\);/.test(overlay), 'LoungeOverlay: the mask key may only grow behind FIDELITY');
// The opening is derived from the projected selection (hit.half: wingspan x focal / range), not new data.
check(/hit\.half \+ \(FIDELITY\.reticleMarginPx/.test(overlay), 'LoungeOverlay: the opening must derive from the selection\'s projected half-span');
check(/const half = Math\.max\(VIEW\.markers\.minHalfPx, \(wingspanFor\(t\.meta\?\.category\) \* 0\.5 \* focal\) \/ Math\.max\(1, dist\)\);/.test(overlay), 'LoungeOverlay: the projected half-span (hit.half) must be unchanged');

// --- 3. the room source -------------------------------------------------------
const room = read('lib/fly/lounge/room-build.js');
check(/import \{ (?:galleryRoom, )?loungeFidelityOn \} from '\.\.\/lounge-fidelity\.js';/.test(room), 'room-build.js must import loungeFidelityOn');
check(/^let FID = false;$/m.test(room), 'room-build.js: FID must default to false');
check(/export function buildLoungeRoom\([^)]*\) \{\s*FID = loungeFidelityOn\(\);/.test(room), 'room-build.js: FID must be read once at the start of each build');
const fidUses = room.match(/\bFID\b/g) || [];
notes.push(`room-build.js FID references: ${fidUses.length}`);
for (const line of room.split('\n')) {
  if (!/\bFID\b/.test(line) || /^\s*\/\//.test(line)) continue;
  const guarded = /if \(FID\)|FID \?|fine: FID|FID = |let FID|= FID\s*$/.test(line)
    || line.trim() === 'gallery = galleryRoom(variant, FID);';
  if (!guarded) failures.push(`room-build.js: unguarded FID use: ${line.trim().slice(0, 120)}`);
}
const BUCKETS = ['stone', 'wood', 'metal', 'leather', 'fabric', 'plaster', 'small', 'foliage', 'emissive'];
for (const m of room.matchAll(/\.add\('([a-z]+)'/g)) check(BUCKETS.includes(m[1]), `room-build.js: unknown bucket '${m[1]}' (a new draw)`);
check(!/new (DataTexture|CanvasTexture|Texture)\b|TextureLoader/.test(room), 'room-build.js must not create textures');

// --- 4. pure builds -----------------------------------------------------------
(async () => {
  try {
    const url = (rel) => pathToFileURL(path.join(ROOT, rel)).href;
    const { binocularMeterStops } = await import(url('lib/fly/lounge-fidelity.js'));
    const lock = { validated:true, binocular:true, tracking:true, observatory:{selectedIsVisible:true}, lockError:()=>0, lockTolerance:()=>.02 };
    const mode = { binocularHighlightStops:.45 };
    check(binocularMeterStops(lock,1,.16,1,mode) === -.45, 'full daylight verified lock receives the bounded meter');
    for (const state of [{validated:false},{tracking:false},{binocular:false},{observatory:{selectedIsVisible:false}},{lockError:()=>1}]) {
      check(binocularMeterStops({...lock,...state},1,.16,1,mode) === 0, 'the meter activated without a verified and aligned selection');
    }
    check(binocularMeterStops(lock,0,.16,1,mode)===0 && binocularMeterStops(lock,1,-.1,1,mode)===0, 'night and ground views keep the ordinary response');
    const { buildLoungeRoom } = await import(url('lib/fly/lounge/room-build.js'));
    const { geometrySignature, roomBakeUrl, decodeBake } = await import(url('lib/fly/lounge/room-ao.js'));
    const { LOUNGE_BUDGETS } = await import(url('lib/fly/observation-config.js'));
    const budget = LOUNGE_BUDGETS.room;
    const hadWindow = 'window' in globalThis, prevWindow = globalThis.window;
    const build = (variant, pin, gallery = false) => {
      if (pin === undefined) delete globalThis.window;
      else globalThis.window = { __flyLoungeFidelityOverride: pin, __flyLoungeGalleryOverride: { enabled: gallery } };
      try {
        const r = buildLoungeRoom({ variant });
        return { sig: geometrySignature(r.buckets), tris: r.stats.triangles, buckets: Object.keys(r.buckets).sort().join(','), lights: r.practicals.length };
      } finally {
        if (hadWindow) globalThis.window = prevWindow; else delete globalThis.window;
      }
    };
    for (const variant of ['classic', 'pier']) {
      const off = build(variant, { enabled: false }), off2 = build(variant, { enabled: false });
      const on = build(variant), onPin = build(variant, { enabled: true });
      const enhanced = build(variant, { enabled: true }, true);
      check(build(variant, { enabled: false }, true).sig === off.sig, `${variant}: gallery must respect the fidelity rollback`);
      check((enhanced.sig !== on.sig) === (variant === 'pier'), `${variant}: only the pier has gallery fixtures`);
      check(enhanced.buckets === on.buckets && enhanced.lights === on.lights && enhanced.tris <= budget.triangles,
        `${variant}: gallery exceeded the original draw, fixture or triangle budget`);
      check(off.sig === off2.sig, `${variant}: flag-off build is not deterministic`);
      check(on.sig === onPin.sig && on.tris === onPin.tris, `${variant}: the default and explicitly enabled room must match`);
      check(on.buckets === off.buckets, `${variant}: flag on changed the bucket set (draws): ${on.buckets} vs ${off.buckets}`);
      check(on.lights === off.lights, `${variant}: flag on changed the practical count ${on.lights} vs ${off.lights}`);
      check(on.lights <= 32, `${variant}: ${on.lights} practicals > 32`);
      check(on.buckets.split(',').length <= budget.draws, `${variant}: ${on.buckets.split(',').length} buckets > ${budget.draws} draws`);
      check(on.tris <= budget.triangles, `${variant}: flag-on ${on.tris} triangles > ${budget.triangles}`);
      check(on.sig !== off.sig, `${variant}: flag on built nothing different`);
      for (const [fidelity, result] of [[false, off], [true, on]]) {
        const bytes = fs.readFileSync(path.join(ROOT, 'public', roomBakeUrl(variant, fidelity)));
        const bake = decodeBake(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
        check(bake?.signature === result.sig, `${variant} fidelity=${fidelity}: stale or missing ambient-occlusion bake`);
      }
      notes.push(`${variant}: off ${off.tris} tris, on ${on.tris} tris, buckets ${on.buckets.split(',').length}, practicals ${on.lights}, AO signatures ${off.sig.toString(16)} / ${on.sig.toString(16)}`);
    }
  } catch (err) {
    failures.push(`room build failed: ${err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : err}`);
  }
  for (const n of notes) console.log(`  ${n}`);
  if (failures.length) {
    for (const f of failures) console.error(`FAIL ${f}`);
    console.error(`gate-lounge-fidelity: ${failures.length} failure(s)`);
    process.exit(1);
  }
  console.log('gate-lounge-fidelity: PASS');
})();
