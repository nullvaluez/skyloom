import { BoxGeometry, Mesh } from 'three';
import { getTrueScaleK } from '../../../true-scale.js';
import { surfaceAt } from '../../../ops/contact.js';
import { asPicture, linked } from '../../pace/when-linked.js';
import { later } from '../../pace/later.js';
import { smooth } from '../calc.js';
import { Footprint } from './footprint.js';
import { BARK_UNIFORMS, openBark } from './bark.js';
import { FOOT_LIFT, LIFT, liftAt, packed } from './lift.js';
import { NearCanvas } from './near-canvas.js';
import { NEAR, NEAR_UNIFORMS } from './near-uniforms.js';
import { GROUND_UNIFORMS, GroundSheet, openStuffs } from './sheet.js';
import { PHASE } from './sheet-shader.js';

/**
 * The ground at one's feet in the game: while somebody is out of the aircraft and low, the pages round him are painted finer and finer, and once
 * the coarse ones are there the land rises by a kerb, slowly and long before he touches it: the sheet over the tiles, and with it whatever stands on
 * lawns and drives (wfRaise in wild/forest-ground.js). It goes the same way when he sits again.
 */
const REACH = 100; // m, true: the sheet, and what it lifts
const PAINT_BELOW = 150, STAND_BELOW = 115, GONE_ABOVE = 170; // m under his feet
const COMES = 2.4, GOES = 0.9; // s
const PAGES = 2, PAGE_MS = 0.8; // painted in a picture, and the time after which a second one waits
const GATHER = 0.12, LOOKS = 0.8; // s between two looks at the tiles, and at what else lies here
const PARKED = 150; // m round an aircraft that stands on the land: it stands on the terrain, not on a lawn
const REST = 60; // s after which the pages of somebody who sits again are let go

export function createGround({ gl, runtime, scene }) {
  const sheet = new GroundSheet(), print = new Footprint(), warm = new Mesh(new BoxGeometry(1, 1, 1), sheet.material), stats = { pages: 0, ms: 0, msMax: 0, stands: 0, wanted: 0 };
  let near = null, stuffs = false, ready = false, stands = 0, gathered = -9, looked = -9, free = false, seated = 0, sharp = false, place = null, dead = false, kit0 = null, barks = null; // barks: null not asked for, false on its way, true here
  warm.receiveShadow = true;
  openStuffs(gl).then(() => { stuffs = true; }, (error) => console.error('[foot] the ground did not come', error));
  const restored = () => near?.reset(); gl.domElement.addEventListener('webglcontextrestored', restored);

  /** An airfield lies on slabs of its own, and an aircraft that was left standing has its wheels on the terrain: there the land stays as it is. */
  function clear(x, z, k) {
    const away = runtime.flight?.away; if (away?.pos && runtime.foot?.jet?.phase === 'parked' && Math.hypot(away.pos.x - x, away.pos.z - z) < PARKED * k) return false;
    if (!runtime.operations) return true; if (surfaceAt(runtime.operations, x, z)) return false;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI; if (surfaceAt(runtime.operations, x + Math.cos(a) * REACH * k, z + Math.sin(a) * REACH * k)) return false; }
    return true;
  }
  const down = () => { FOOT_LIFT.value.w = 0; if (dead) BARK_UNIFORMS.uBarkNear.value = 0; const maps = runtime.groundMaps?.uniforms; if (maps) maps.uWfGround.value.w = 0; sheet.hide(); };
  const drop = () => { near?.dispose(); near = null; ready = sharp = false; };

  const share = { over(x, z) { // absolute map place -> m over the terrain
    const anchor = runtime.origin?.anchor, v = FOOT_LIFT.value; if (!anchor || !(v.w > 0)) return 0; const seen = print.over(x, z), up = liftAt(x - anchor.x, z - anchor.z); return seen == null ? up : seen * (up / LIFT);
  }, get stands() { return stands; }, get sharp() { return sharp; }, stats, turf: { ...NEAR_UNIFORMS, uFootTone: GROUND_UNIFORMS.uFootTone, uFootStuff: GROUND_UNIFORMS.uFootStuff, uFootPhase: GROUND_UNIFORMS.uFootPhase } }; // turf: the blades of the lawn, for whoever stands in it (grain.js)

  return {
    share,
    /** Has the ground linked? Asked while he still sits (mounts.jsx); the two programs its pages are painted with need a strip of the land and come with the first page. */
    ahead: (camera) => stuffs && linked(gl, warm, camera, asPicture(), scene),
    update(camera, dt, now) {
      const { foot, origin, land, groundMaps, engine } = runtime, anchor = origin?.anchor; if (!anchor || dead) return;
      const out = foot?.on === true, k = getTrueScaleK(), x = camera.position.x + anchor.x, z = camera.position.z + anchor.z, high = foot?.agl ?? 1e4;
      seated = out ? 0 : seated + dt; if (near && seated > REST) drop();
      if (out && !near && high < PAINT_BELOW * 2 && land?.canvas?.ready) { near = new NearCanvas(land.canvas); place = null; }
      if (out && stuffs && barks === null && high < PAINT_BELOW * 2) { /* after the lawn: that is what one lands on */ barks = false; openBark(gl).then(() => { barks = true; }, (error) => console.error('[foot] the bark did not come', error)); }
      const bark = BARK_UNIFORMS.uBarkNear, wears = out && barks === true && high < GONE_ABOVE ? 1 : 0; if (bark.value !== wears) bark.value = Math.min(1, Math.max(0, bark.value + Math.sign(wears - bark.value) * dt / 1.2));
      const epoch = foot?.place?.() ?? null; if (near && epoch !== place) { place = epoch; near.reset(); stands = 0; }
      if (now - looked > LOOKS) { looked = now; free = out && high < PAINT_BELOW && clear(x, z, k); }

      // ---- the pages, the ones that are missed most first
      if (near && ((out && high < PAINT_BELOW) || stands > 0)) {
        const wanted = near.update({ x, z, k, look: { x: -camera.matrixWorld.elements[8], z: -camera.matrixWorld.elements[10] }, anchor, now, dt }), missing = (level) => wanted.some((p) => p.level === level && !(p.born >= 0) && !p.none), coarse = missing(NEAR - 1), middle = missing(NEAR - 2);
        ready = near.ready === true && !coarse && !middle; sharp = near.ready === true && !wanted.length; stats.wanted = wanted.length;
        later('foot pages', () => {
          if (!near) return; let left = PAGES;
          for (const page of wanted) {
            if (left <= 0) break; const kit = land.kits.need(page, now, false); page.none = kit === undefined; if (!kit) continue; // undefined: the map has nothing there, null and false: it is on its way
            if (!near.ready) { kit0 ??= kit.strips.find(Boolean); if (kit0 && !near.asked) { near.asked = true; near.prepare(gl, kit0); } break; }
            if (!land.canvas.feed(gl, kit, false)) { left = 0; break; }
            const t0 = performance.now(); near.paint(gl, page, kit, now); const ms = performance.now() - t0; stats.pages++; stats.ms += ms; stats.msMax = Math.max(stats.msMax, ms); left = ms < PAGE_MS ? left - 1 : 0;
          }
        }, dt);
      }

      // ---- the land rises, and goes down again
      const U = GROUND_UNIFORMS, programs = stuffs && near && linked(gl, warm, camera, asPicture(), scene), wants = out && free && ready && programs && high < (stands > 0 ? GONE_ABOVE : STAND_BELOW);
      stands = Math.min(1, Math.max(0, stands + (wants ? dt / COMES : -dt / GOES))); stats.stands = stands;
      if (!(stands > 0) || !groundMaps?.uniforms) { down(); return; }
      const share_ = smooth(0, 1, stands), reach = Math.floor(REACH * k); FOOT_LIFT.value.set(camera.position.x, camera.position.z, reach, LIFT * share_); groundMaps.uniforms.uWfGround.value.w = packed(reach, share_);
      U.uFootEye.value = camera.position.y; U.uFootPhase.value.set(((x / k) % PHASE + PHASE) % PHASE, ((z / k) % PHASE + PHASE) % PHASE); U.uFootKerb.value.copy(land.canvas.u.uKerb.value); U.uFootRim.value.z = smooth(0.08, 0.5, stands);
      if (now - gathered > GATHER) { gathered = now; sheet.gather(engine?.map, camera.position.x, camera.position.z, REACH * k); }
      sheet.follow(); if (foot.on) print.update(gl, { eye: { x, z }, feet: { x: foot.pos.x, z: foot.pos.z }, k, now });
    },
    group: sheet.group,
    dispose() { dead = true; down(); gl.domElement.removeEventListener('webglcontextrestored', restored); drop(); print.dispose(); warm.geometry.dispose(); sheet.dispose(); },
  };
}
