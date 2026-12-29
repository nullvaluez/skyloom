import { Matrix4, Vector3 } from 'three';
import { useFlyStore } from '@/stores/fly-store';
import { cameraModelSize } from '../../camera-framing.js';
import { cinemaOn } from '../../cinema-policy';
import { applyShadowCasterRequests } from '../../cinema-shadows.js';
import { lookShadowKeyGain } from '../../look-shadow.js';
import { graphicsReviewOn } from '../../satellite-visuals';
import { getTrueScaleK, toSceneDir } from '../../true-scale.js';
import { cockpitFrame } from '../cockpit/scene-pass.js';
import { frameData } from '../image/frame-block.js';
import { addStage } from '../image/stages.js';
import { flyView } from '../image/view.js';
import { askDepths, createCasters } from './casters.js';
import { OWN_GLASS_ON, PLACE_LIGHT_ON, TOWN_GLASS_ON, WET_STREETS_ON } from './gate.js';
import { createHeights } from './heights.js';
import { createMirrorJet } from './mirror-jet.js';
import { createPlaceRig } from './place-rig.js';
import { createSunMaps } from './sun.js';
import { createWetRig } from './wet.js';

const LOWEST = Math.sin(0.9 * (Math.PI / 180)); // a light lower than this throws its shadows as if it stood here
const GLASS_M = 1700; // from higher up nobody sees what a pane mirrors
const OUT_M = 60, CLOTH_M = 250; // how far off his aircraft may be to share a map with whoever has climbed out of it; how near another one takes the map of his parachute
const TAXI_M = 900, HULL_M = 32; // how far an airport's own moving aircraft have a map of their own; half of a large airliner
/**
 * How much of a shadow the key light throws. As the sun goes down what is left of its light comes from the glow it leaves, wider
 * and wider, and shadows fade. When that is gone too the moon takes over: the key light is dark for that moment (cinema-environment.js).
 */
function shadowStrength(e) {
  if (e.sun < 1e-3) return 0;
  if (e.keyDir[1] !== e.sunDir[1]) return e.keyDir[1] > 0 ? 1 : 0;
  const t = Math.min(1, Math.max(0, (e.sunDir[1] + 0.026) / 0.031)); // -1.5 to .3 degrees
  return t * t * (3 - 2 * t);
}

/** One map for an aircraft and for whoever has left it, out { center, radius, meshes } of runtime.foot.caster: both stand in it while they are near each other, else it is his; nobody misses the shadow of an aircraft that is farther off. */
export function shareMap(body, out, k) {
  if (!out || !body) return body ?? out;
  const far = body.center.distanceTo(out.center), own = body.radius; if (far > OUT_M * k) return out;
  body.radius = Math.max(own, (far + own + out.radius) / 2); if (far > 1e-3) body.center.lerp(out.center, (body.radius - own) / far);
  body.meshes.push(...out.meshes); return body;
}

/** The parachute that lies there and whoever walks by share a map while they are near each other; else it is theirs who walk: they move. */
function withPeople(cloth, people, k) {
  if (!people || !cloth) return people ?? cloth; const far = cloth.center.distanceTo(people.center); if (far > 25 * k) return people;
  const r = Math.max(cloth.radius, people.radius, (far + cloth.radius + people.radius) / 2); return { center: cloth.center.clone().lerp(people.center, far > 1e-3 ? Math.min(1, Math.max(0, (r - cloth.radius) / far)) : 0), radius: r, meshes: [...cloth.meshes, ...people.meshes], flat: people.flat && Math.abs(cloth.center.y - people.center.y) < 3 ? people.flat + 1.5 : undefined };
}

/** The scene's one directional light is the key light, by day the sun, by night the moon. Its shadows are the sun maps. */
export function createSunRig({ gl, runtime }) {
  const maps = createSunMaps(gl), casters = createCasters(runtime);
  askDepths(gl);
  const direction = new Vector3(), body = { center: new Vector3(), radius: 12, meshes: [] }, flock = { center: new Vector3(), radius: 0, meshes: [] };
  let anchor = { x: 0, z: 0 }, grown = 0;
  const tall = PLACE_LIGHT_ON || TOWN_GLASS_ON || WET_STREETS_ON ? createHeights(gl) : null, place = PLACE_LIGHT_ON ? createPlaceRig(gl, runtime, tall) : null, wet = WET_STREETS_ON ? createWetRig(gl, runtime, maps.ours) : null, jet = OWN_GLASS_ON ? createMirrorJet(gl, runtime, maps.ours) : null;

  /** The player's aircraft and what of it throws a shadow, once this frame's matrices are made. */
  function hero() {
    const { flight, foot } = runtime, rig = flight?.playerRig, out = foot?.on ? foot.caster ?? null : null; // FOOT: whoever has left it sees it, and its shadow, and throws one of his own (foot/kit/caster.js)
    if (!rig || (cockpitFrame.current && !cockpitFrame.current.outside)) return out;
    const size = cameraModelSize(flight);
    body.center.setFromMatrixPosition(rig.matrixWorld); body.center.x += anchor.x; body.center.z += anchor.z;
    body.radius = 0.62 * Math.max(size?.length ?? 20, size?.width ?? 14) * getTrueScaleK();
    body.meshes.length = 0;
    const walk = (o) => { if (!o.visible) return; if (o.isMesh && o.castShadow) { body.meshes.push(o); return; } for (const c of o.children) walk(c); };
    walk(rig);
    return shareMap(body.meshes.length ? body : null, out, getTrueScaleK());
  }
  /** The aircraft an airport moves itself (airports/plays.js), in the shape of traffic-shadows.js `noted`: mesh, metres to the eye, place in the scene, radius. */
  const seat = new Matrix4(), spot = new Vector3(), list = [];
  function taxiing() {
    list.length = 0;
    for (const mesh of runtime.airfields?.moving?.values() ?? []) for (let i = 0; mesh?.visible && i < mesh.count; i++) {
      mesh.getMatrixAt(i, seat); spot.setFromMatrixPosition(seat.premultiply(mesh.matrixWorld));
      const k = getTrueScaleK(), { eye } = flyView, d = Math.hypot((spot.x + anchor.x - eye.x) / k, spot.y - eye.y, (spot.z + anchor.z - eye.z) / k), r = mesh.geometry.boundingSphere?.radius;
      if (d < TAXI_M) list.push([mesh, d, spot.x, spot.y + 3, spot.z, (r > 8 && r < 60 ? r : HULL_M) * k]);
    }
    return list;
  }
  /** The live aircraft nearest to the eye, and those round it that fit a map with texels no larger than a pixel is there. */
  function wing() {
    if (runtime.ship?.caster) return runtime.ship.caster; // near a ship at sea it takes this map (physics/ship/ship.js): it sails on, and the kept maps would leave its shadows behind
    if (runtime.shows?.caster) return runtime.shows.caster; // and near the fire boat (encounters/service.js)
    const all = [...(runtime.liveCasters?.noted ?? []), ...taxiing()], first = all.reduce((a, b) => (a && a[1] < b[1] ? a : b), null);
    const cloth = runtime.foot?.on ? withPeople(runtime.foot.caster?.beside ?? null, runtime.foot.people, getTrueScaleK()) : null; if (cloth && !(first && first[1] < CLOTH_M)) return cloth; // FOOT: the parachute that lies there, unless an aircraft goes by
    if (!first) return null;
    const [, d, x, y, z, r] = first, room = Math.max(r, 1.2 * d * getTrueScaleK()), { center, meshes } = flock;
    let x0 = x - r, x1 = x + r, y0 = y - r, y1 = y + r, z0 = z - r, z1 = z + r;
    meshes.length = 0;
    for (const [mesh, , X, Y, Z, R] of all) {
      if (Math.max(Math.abs(X - x), Math.abs(Y - y), Math.abs(Z - z)) + R > room) continue;
      x0 = Math.min(x0, X - R); x1 = Math.max(x1, X + R); y0 = Math.min(y0, Y - R); y1 = Math.max(y1, Y + R); z0 = Math.min(z0, Z - R); z1 = Math.max(z1, Z + R);
      if (!meshes.includes(mesh)) meshes.push(mesh);
    }
    if (!meshes.length) meshes.push(first[0]);
    center.set((x0 + x1) / 2 + anchor.x, (y0 + y1) / 2, (z0 + z1) / 2 + anchor.z);
    flock.radius = meshes.length > 1 || x1 - x0 > 2.1 * r ? Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 : r;
    return flock;
  }
  const ground = () => runtime.cinemaGeography?.groundVisualM ?? runtime.flight?.groundElev ?? 0;
  const heights = (x, z, radius) => casters.heights(x, z, radius, ground(), getTrueScaleK());
  /** Does the eye stand, sit or roll slowly near the ground? Then the first maps are for what lies within eighty metres. */
  let low = false, asked = 0;
  function nearGround(eye, metresPerS) {
    const now = performance.now();
    if (now - asked < 400) return low;
    asked = now;
    const land = casters.under(eye.x, eye.z); // both know absolute places
    return (low = land !== null && eye.y - land < (low ? 75 : 60) && metresPerS < (low ? 30 : 20));
  }

  const leave = addStage({
    name: 'sun maps', order: 100,
    run({ scene, camera, view }) {
      const e = runtime.cinemaEnvironment;
      const on = e && cinemaOn(useFlyStore.getState()), strength = on ? shadowStrength(e) : 0;
      const glass = on && TOWN_GLASS_ON && (runtime.cinemaGeography?.aglM ?? 0) < GLASS_M, { fieldUp } = frameData;
      maps.also = glass || (on && wet?.wants) || place?.asks ? tall.draw : null;
      if (wet) wet.known = !!maps.also && tall.whole;
      fieldUp[2] = Math.min(1, Math.max(0, fieldUp[2] + (glass && tall.whole ? view.dt : -view.dt) / 0.8)); // the real town passes over the facades of before
      if (glass && runtime.flight?.playerRig) { const e = runtime.flight.playerRig.matrixWorld.elements; frameData.jet[0] = e[12]; frameData.jet[1] = e[13]; frameData.jet[2] = e[14]; } // for its picture in the panes
      if (!strength && !maps.also) { maps.off(); return; }
      anchor = runtime.origin?.anchor ?? anchor;
      direction.fromArray(e.keyDir); direction.y = Math.max(direction.y, LOWEST);
      toSceneDir(direction, direction).normalize();
      if (runtime.worldLoading) grown = performance.now() + 1500; // and a little longer: what came last is in every map then
      const s = view.cut || !(view.dt > 0) ? 0 : 1 / view.dt, vx = (view.eye.x - view.prevEye.x) * s, vz = (view.eye.z - view.prevEye.z) * s, k = getTrueScaleK();
      maps.order({ scene, camera, anchor, direction, strength, k, vx, vz, dt: view.dt, cut: view.cut, low: nearGround(view.eye, Math.hypot(vx, vz) / k), grows: performance.now() < grown, heights, hero, wing, casters });
    },
  });

  const arrived = runtime.arrivals?.expect('shadows', () => maps.whole && (!place || place.whole));
  if (graphicsReviewOn()) window.__flySun = { maps, casters, tall, place, wet, jet };
  return {
    /** Before anything asks for the light: what the old cascades did to it. */
    light(camera) {
      if (gl.capabilities.reversedDepthBuffer && !camera.reversedDepth) { camera._reversedDepth = true; camera.updateProjectionMatrix(); } // three finds out only in the first draw, after the first frame's matrices are kept
      const e = runtime.cinemaEnvironment, sun = runtime.sunLight, on = !!e && cinemaOn(useFlyStore.getState());
      if (!on || !sun) { if (!on) delete runtime.cinemaShadows; return; }
      sun.castShadow = false; sun.intensity = e.sun * lookShadowKeyGain(); sun.color.fromArray(e.keyColor);
      toSceneDir(direction.fromArray(e.keyDir), direction);
      sun.position.copy(sun.target.position).addScaledVector(direction, 2500);
      applyShadowCasterRequests(true);
      const { stats } = maps;
      Object.assign(runtime.cinemaShadows ??= {}, { cascades: 0, paused: false, lookCasters: true, sun: stats }); // parcel homes, the prewarm and the diagnostics ask for these
    },
    dispose() { arrived?.(); leave(); maps.dispose(); place?.dispose(); wet?.dispose(); jet?.dispose(); tall?.dispose(); frameData.fieldUp[2] = 0; delete runtime.cinemaShadows; if (window.__flySun?.maps === maps) delete window.__flySun; },
  };
}
