'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, Points, ShaderMaterial, Vector4 } from 'three';
import { CINEMA_UNIFORMS, cinemaEnvironment } from '@/lib/fly/cinema-frame';
import { EARTH_UNIFORMS } from '@/lib/fly/earth-surface-material';
import { KIND, VESSELS, vesselGeometry } from '@/lib/fly/finish/land/boat-models';
import { CraneShadows } from '@/lib/fly/finish/land/crane-shadows';
import { Fleet, FLEET, TRAIL, wakeLength } from '@/lib/fly/finish/land/fleet';
import { CRANE } from '@/lib/fly/finish/land/ports';
import { SEA_UNIFORMS } from '@/lib/fly/finish/land/sea-field';
import { WAKE } from '@/lib/fly/finish/land/wake-shader';
import { SKY_UNIFORMS } from '@/lib/fly/finish/sky/uniforms';
import { graphicsReviewOn } from '@/lib/fly/satellite-visuals';
import { applyBendAnchor, shareBendUniforms } from '@/lib/fly/toy-world/world-bend';
import { trueHorizontalK } from '@/lib/fly/true-scale';
import { useFlyStore } from '@/stores/fly-store';

const ROWS = TRAIL + 2, ACROSS = 3, VERTS = FLEET * ROWS * ACROSS, R = 6378137;
/** Masthead, port, starboard: colour, then where on the vessel (share of its beam, height in m by kind, share of its length ahead). */
const LAMPS = [[[1, 0.93, 0.8], 0, [25, 58, 14, 18.7, 9.1, 10.2], 0.1], [[1, 0.05, 0.03], -0.48, [13.8, 45, 6, 2, 3.4, 5], 0.22], [[0.05, 1, 0.3], 0.48, [13.8, 45, 6, 2, 3.4, 5], 0.22]];
const PAINT = { newYork: new Color(0.62, 0.16, 0.012), other: new Color(0.52, 0.54, 0.55) };
/** Hulls of freighters, and how many ships that lie at a quay are drawn, how far out (m). */
const HULLS = [[0.022, 0.035, 0.065], [0.075, 0.24, 0.34], [0.02, 0.105, 0.06], [0.045, 0.042, 0.04], [0.2, 0.026, 0.018], [0.02, 0.06, 0.16]], MOORED = 24, MOORED_M = 9000;

/** One draw for all hulls: an instance keeps its own kind of vessel and folds the rest into a point. */
function hullMaterial(night) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
  applyBendAnchor(m);
  const before = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer); shader.uniforms.uNight = night;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aPart; attribute vec4 aShip; varying vec2 vGlow; varying vec4 vOwn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= step(abs(aPart.x - aShip.w), .5); vGlow = vec2(min(aPart.y, 1.), step(1.5, aPart.y)); vOwn = vec4(aShip.rgb, aPart.z);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying vec2 vGlow; varying vec4 vOwn;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vOwn.rgb, vOwn.a);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uNight * mix(vec3(1., .74, .46) * vGlow.x * 1.5, vColor.rgb * 9., vGlow.y);');
  };
  m.customProgramCacheKey = () => `${key()}|land-hull-1`;
  return m;
}

function build() {
  const night = { value: 0 }, group = new Group(), fleet = new Fleet(), geometry = vesselGeometry();
  const ship = new InstancedBufferAttribute(new Float32Array((FLEET + MOORED) * 4), 4).setUsage(DynamicDrawUsage); geometry.setAttribute('aShip', ship);
  const hulls = new InstancedMesh(geometry, hullMaterial(night), FLEET + MOORED); hulls.name = 'land-boats'; hulls.instanceMatrix.setUsage(DynamicDrawUsage); hulls.frustumCulled = false; hulls.count = 0; hulls.receiveShadow = false;

  const g = new BufferGeometry(), attribute = (name, size) => { const a = new BufferAttribute(new Float32Array(VERTS * size), size).setUsage(DynamicDrawUsage); g.setAttribute(name, a); return a; };
  // A place in a wake is written once, when the vessel passes it; the rest is the vertex shader's.
  attribute('position', 3); const points = attribute('aPoint', 4), rows = attribute('aRow', 4), first = attribute('aFirst', 1), index = [], fours = () => Array.from({ length: FLEET }, () => new Vector4());
  for (let v = 0; v < VERTS; v++) { const r = Math.floor(v / ACROSS) % ROWS; rows.setZ(v, (v % ACROSS) - 1); rows.setW(v, Math.floor(v / ACROSS / ROWS)); first.setX(v, r < 2 ? 2 - r : 0); }
  const own = { uHead: { value: fours() }, uShip: { value: fours() }, uWay: { value: fours() }, uScale: { value: 1 } };
  for (let b = 0; b < FLEET; b++) for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < ACROSS - 1; c++) { const i = (b * ROWS + r) * ACROSS + c; index.push(i, i + 1, i + ACROSS, i + 1, i + ACROSS + 1, i + ACROSS); }
  g.setIndex(index);
  const wake = new Mesh(g, new ShaderMaterial({ ...WAKE, name: 'land-wake', uniforms: { ...own, ...CINEMA_UNIFORMS, ...SKY_UNIFORMS, ...SEA_UNIFORMS, ...shareBendUniforms({}), uEarthPattern: EARTH_UNIFORMS.uEarthPattern, uEarthMaterialPhase: EARTH_UNIFORMS.uEarthMaterialPhase, uNight: night }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: 2 }));
  wake.name = 'land-wakes'; wake.frustumCulled = false; wake.renderOrder = -2;

  const l = new BufferGeometry(), at = new BufferAttribute(new Float32Array(FLEET * LAMPS.length * 3), 3).setUsage(DynamicDrawUsage), tint = new BufferAttribute(new Float32Array(FLEET * LAMPS.length * 4), 4).setUsage(DynamicDrawUsage); l.setAttribute('position', at); l.setAttribute('aTint', tint);
  const lamps = new Points(l, new ShaderMaterial({ name: 'land-boat-lamps', uniforms: { ...shareBendUniforms({}), uNight: night }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'attribute vec4 aTint; uniform vec2 uBendCenter; uniform float uBendK, uNight; varying vec3 vTint; void main() { vec4 w = modelMatrix * vec4(position, 1.); float d = distance(w.xz, uBendCenter); w.y -= d * d * uBendK; vec4 v = viewMatrix * w; gl_Position = projectionMatrix * v; float real = 900. / max(1., -v.z); gl_PointSize = clamp(real, 2.6, 9.); vTint = aTint.rgb * aTint.a * uNight * 5. * clamp(real / 2.6, .22, 1.); if (aTint.a <= 0.) gl_Position = vec4(2., 2., 2., 1.); }',
    fragmentShader: 'varying vec3 vTint; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vTint * exp(-4. * d * d) * (1. - smoothstep(.8, 1., d)), 0.); }' }));
  lamps.name = 'land-boat-lamps'; lamps.frustumCulled = false;
  const cranes = new CraneShadows(); group.add(hulls, wake, lamps, cranes.mesh); group.name = 'land-fleet';
  // ships: whether vessels lie at the ports' quays and their cranes throw shadows. Built on 25 December and not yet looked at in the game: until then in review pages alone.
  return { ships: graphicsReviewOn(), night, group, fleet, cranes, hulls, ship, wake, lamps, at, tint, own, points, rows, written: new Array(FLEET).fill(''), origin: { x: 0, z: 0 }, pose: new Object3D(), heights: new Map(), epoch: null, berths: null, sorted: [0, 0], moored: [] };
}

/** Ferries, freighters, tugs, sails and yachts on the water round the aircraft, each with the wake it has drawn (lib/fly/finish/land/fleet.js). */
export function BoatsLayer({ runtime, flight }) {
  const b = useMemo(() => build(), []);
  useEffect(() => () => { b.hulls.geometry.dispose(); b.hulls.material.dispose(); b.wake.geometry.dispose(); b.wake.material.dispose(); b.lamps.geometry.dispose(); b.lamps.material.dispose(); b.cranes.dispose(); }, [b]);

  useFrame((_, delta) => {
    const kits = runtime.land?.kits, state = useFlyStore.getState(), t0 = performance.now();
    if (!kits) return;
    const { fleet, pose, origin, ship, at, tint, own: U, points, rows, written } = b, k = trueHorizontalK(), px = flight.pos.x, pz = flight.pos.z, dt = state.cameraMode === 'photo' ? 0 : Math.min(delta, 0.1), night = Math.min(1, cinemaEnvironment.night * 1.4);
    if (state.warpEpoch !== b.epoch) { b.epoch = state.warpEpoch; fleet.reset(); b.heights.clear(); }
    const low = flight.pos.y - (flight.groundElev ?? 0) < 4500; b.group.visible = low; if (!low) return;
    const shy = runtime.shows?.boat ?? null; // the fire boat (encounters/service.js) has its water to itself
    fleet.update({ x: px, z: pz, k, dt, night, lanes: kits.ferries(), fresh: (x, z) => kits.fresh(x, z), room: (x, z) => runtime.season?.ice > 0.5 && kits.fresh(x, z) ? 0 : Math.min(kits.room(x, z), runtime.deck ? Math.hypot(x - runtime.deck.pos.x, z - runtime.deck.pos.z) / k - 900 : Infinity, shy ? Math.hypot(x - shy.x, z - shy.z) / k - 230 : Infinity), shy }); // PHYSICS: the ship at sea is given a wide berth
    b.night.value = night;
    origin.x = Math.round(px / 1000) * 1000; origin.z = Math.round(pz / 1000) * 1000; b.group.position.set(origin.x, 0, origin.z);
    const own = (flight.latDeg > 40.4 && flight.latDeg < 41 && px < -8.18e6 && px > -8.27e6) ? PAINT.newYork : PAINT.other;
    let n = 0; U.uScale.value = k;
    fleet.boats.forEach((s, i) => {
      const lampAt = i * LAMPS.length;
      if (!s.on || !s.trail.length) { U.uHead.value[i].w = 0; for (let q = 0; q < LAMPS.length; q++) tint.setW(lampAt + q, 0); return; }
      const part = s.size ?? 1, full = VESSELS[s.kind], v = part === 1 ? full : { ...full, long: full.long * part, beam: full.beam * part }, y = waterLevel(b, runtime, s), dx = Math.cos(s.heading), dz = Math.sin(s.heading), t = s.sailed / v.speed + (s.lane ? performance.now() / 4000 : 0);
      // Hull: bow along -z, lifted by the fast ones, rolled a little by the sea and by a turn.
      const small = 30 / Math.max(30, v.long), roll = 0.035 * small * Math.sin(t * 0.9 + s.sway) + (s.lean ?? 0) * (s.kind >= KIND.sail ? 2.4 : 0.6) + (s.kind === KIND.sail ? 0.16 : 0), pitch = 0.018 * small * Math.sin(t * 1.3 + s.sway * 2) + (s.kind >= KIND.yacht ? 0.045 : 0);
      pose.position.set(s.x - origin.x, y + (s.kind >= KIND.yacht ? 0.3 : 0), s.z - origin.z); pose.rotation.set(pitch, Math.atan2(-dx, -dz), roll, 'YXZ'); pose.scale.set(k, 1, k).multiplyScalar(Math.max(0.001, s.fade) * part); pose.updateMatrix();
      if (n < FLEET) { b.hulls.setMatrixAt(n, pose.matrix); if (s.kind === KIND.container) ship.setXYZW(n, ...HULLS[i % HULLS.length], s.kind); else ship.setXYZW(n, own.r, own.g, own.b, s.kind); n++; }
      LAMPS.forEach(([colour, side, height, ahead], q) => { const h = lampAt + q; at.setXYZ(h, s.x - origin.x + (dx * ahead * v.long - dz * side * v.beam) * k, y + height[s.kind] * part, s.z - origin.z + (dz * ahead * v.long + dx * side * v.beam) * k); tint.setXYZW(h, ...colour, s.fade); });
      U.uHead.value[i].set(s.x - origin.x, s.z - origin.z, s.sailed, s.fade * Math.min(1, s.v / 2.5)); U.uShip.value[i].set(Math.max(2, s.v), v.beam, v.long, wakeLength(s.kind)); U.uWay.value[i].set(dx, dz, y, 0);
      const key = `${s.trail[0].s},${origin.x},${origin.z}`; if (key === written[i]) return;
      written[i] = key;
      for (let r = 2; r < ROWS; r++) {
        const last = s.trail.length - 1, p = s.trail[Math.min(r - 2, last)], older = s.trail[Math.min(r - 1, last)], newer = r > 2 ? s.trail[Math.min(r - 3, last)] : s, l = Math.hypot(newer.x - older.x, newer.z - older.z) || 1;
        for (let c = 0; c < ACROSS; c++) { const o = (i * ROWS + r) * ACROSS + c; points.setXYZW(o, p.x - origin.x, p.z - origin.z, p.s, p.room); rows.setXY(o, (newer.x - older.x) / l, (newer.z - older.z) / l); }
      }
      const from = (i * ROWS + 2) * ACROSS * 4, size = (ROWS - 2) * ACROSS * 4; for (const a of [points, rows]) { a.addUpdateRange(from, size); a.needsUpdate = true; }
    });
    // The ships at the quays (ports.js), nearest first; asked for anew when the map has changed or one has flown on.
    const berths = b.ships ? kits.berths() : null; if (berths && (berths !== b.berths || Math.hypot(px - b.sorted[0], pz - b.sorted[1]) > 600 * k)) { b.berths = berths; b.sorted = [px, pz]; b.cranes.place(berths, px, pz, k); b.moored = berths.filter((s) => s.kind !== CRANE).map((s, id) => ({ ...s, id: 100 + id, d: Math.hypot(s.x - px, s.z - pz) / k })).filter((s) => s.d < MOORED_M).sort((p, q) => p.d - q.d).slice(0, MOORED); }
    b.cranes.update(runtime.engine, origin, k);
    for (const s of b.moored) {
      pose.position.set(s.x - origin.x, waterLevel(b, runtime, s) + 0.25 * Math.sin(performance.now() / 5200 + s.dice * 40), s.z - origin.z); pose.rotation.set(0, Math.atan2(-s.dx, -s.dz), 0.004 * Math.sin(performance.now() / 4100 + s.dice * 30)); pose.scale.set(k, 1, k); pose.updateMatrix();
      b.hulls.setMatrixAt(n, pose.matrix); ship.setXYZW(n, ...HULLS[Math.floor(s.dice * HULLS.length * 0.999)], s.kind); n++;
    }
    b.hulls.count = n; b.hulls.instanceMatrix.needsUpdate = ship.needsUpdate = at.needsUpdate = tint.needsUpdate = true;
    b.wake.visible = n > 0 && !!SEA_UNIFORMS.uSeaField.value; b.lamps.visible = night > 0.02 && n > 0;
    if (window.__flyStats) window.__flyStats.boats = { ms: (b.ms = (b.ms ?? 0) + (performance.now() - t0 - (b.ms ?? 0)) * 0.05), on: n, kinds: fleet.boats.filter((q) => q.on).map((q) => q.kind).join('') };
  }, -0.83);
  return <primitive object={b.group} />;
}

/** The surface a vessel floats on: the sea, or a lake's own level, asked once a second. */
function waterLevel(b, runtime, s) {
  const now = performance.now(); let h = b.heights.get(s.id);
  if (!h || h.x !== s.kind || now - h.at > 1000) { const lat = (Math.atan(Math.sinh(-s.z / R)) * 180) / Math.PI, e = runtime.engine?.getGroundAt((s.x / R / Math.PI) * 180, lat)?.elev; h = { at: now, x: s.kind, y: Number.isFinite(e) ? e : h?.y ?? 0 }; b.heights.set(s.id, h); }
  return h.y;
}
