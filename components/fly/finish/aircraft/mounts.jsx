'use client';
/* eslint-disable react-hooks/immutability -- scene objects and the flight runtime are written by the frame loop. */
// Everything FINISH_AIRCRAFT mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
// Props: World and Root get { runtime, flight, origin, engine, scene, aircraft, aircraftId }, Shell gets { runtime, onExit }.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Quaternion, Vector3 } from 'three';
import { PlayerPlane } from '../../PlayerPlane';
import { useAdventureStore } from '@/stores/adventure-store';
import { useFlyStore } from '@/stores/fly-store';
import { useTitleHidden } from '@/lib/fly/front-door';
import { playerVisible } from '@/lib/fly/player-visibility';
import { registerCameraModel } from '@/lib/fly/camera-framing';
import { registerSkyOverlay } from '@/lib/fly/sky-overlay-pass';
import { poseAircraftRig } from '@/lib/fly/aircraft-pose';
import { renderView } from '@/lib/fly/render-view';
import { aircraftFacts, heroSlug } from '@/lib/fly/finish/aircraft/manifest';
import { linerOf } from '@/lib/fly/finish/aircraft/airliners';
import { lampGlass } from '@/lib/fly/finish/aircraft/models';
import { createRig } from '@/lib/fly/finish/aircraft/hero-rig';
import { addBounce, updateBounce } from '@/lib/fly/finish/aircraft/hero-light';
import { flying, heroPrograms } from '@/lib/fly/finish/aircraft/hero';
import { lightDiscs } from '@/lib/fly/finish/aircraft/traffic-discs';
import { MOVER, picture, tagMover } from '@/lib/fly/finish/image/api';
import { Plume } from '@/lib/fly/finish/aircraft/plume';
import { FINISH_EFFECTS_ON } from '@/lib/fly/finish-line';
import { hotMetal } from '@/lib/fly/finish/effects/light';
import { beaconTurn } from '@/lib/fly/finish/effects/lamps';
import { PropDisc } from '@/lib/fly/finish/aircraft/prop';
import { paintOf, useHero } from './HeroAircraft';
import { SleighMount } from './SleighMount';

const eye = new Vector3();
const sunBody = new Vector3();
const toBody = new Quaternion(), toHull = new Quaternion();

export function World(props) {
  const slug = heroSlug(props.aircraftId);
  const { runtime } = props;
  const calm = useRef({ base: 0, wrote: null });
  // The curtain also waits for the aircraft one meets on arrival: no silhouette turns into a jet before one's eyes.
  useEffect(() => runtime.arrivals?.expect('traffic', () => !runtime.liveFleet?.waiting, { waitMs: 8000 }), [runtime]);
  useFrame((_, dt) => {
    if (runtime.sky) { updateBounce(runtime.sky.light, props.flight.latDeg, (props.flight.pos.x / (Math.PI * 6378137)) * 180, runtime.season?.snow ?? 0, dt, runtime.flightState?.overWater); lightDiscs(runtime.sky.light, runtime.cinemaEnvironment?.exposure ?? 1, dt); }
    const ao = runtime.aoPass?.configuration;
    if (ao && ao.intensity === calm.current.wrote) ao.intensity = calm.current.base;
  }, -31);
  // Screen-space occlusion is tuned for city blocks; on a hull a few metres away it is a cloud of
  // blotches, and the hull carries its own occlusion. It fades from 30 m to 10 m, after its rig (-0.9) has written.
  useFrame(({ camera }) => {
    const ao = runtime.aoPass?.configuration;
    const rig = runtime.flight?.playerRig;
    if (!ao || !rig || runtime.pilotView) return;
    const t = Math.min(1, Math.max(0, (camera.position.distanceTo(eye.setFromMatrixPosition(rig.matrixWorld)) - 10) / 20));
    if (t >= 1) return;
    calm.current.base = ao.intensity;
    calm.current.wrote = ao.intensity = ao.intensity * t * t * (3 - 2 * t);
  }, -0.5);
  return <>{slug ? <><Programs /><FlyingHero key={props.aircraftId} {...props} slug={slug} /></> : <OldAircraft key={props.aircraftId} {...props} />}<SleighMount runtime={runtime} /></>;
}
/** What a hull is drawn with stays ready while one aircraft goes and the next one comes. */
function Programs() {
  const group = useRef(null);
  const glass = useRef(null);
  useEffect(() => {
    const held = heroPrograms();
    tagMover(held.group, MOVER.PLAYER); // as the hulls will be
    const off = registerSkyOverlay(held.glass);
    group.current.add(held.group);
    glass.current = held.glass.material;
    return () => { glass.current = null; off(); held.group.removeFromParent(); held.dispose(); };
  }, []);
  useFrame(({ scene }) => { if (glass.current) glass.current.envMap = scene.environment; }, -30); // as FlyingHero does: a mirror is part of the program
  return <group ref={group} />;
}
export const Root = null;
export const Shell = null;

/** The aircraft that still wait for their new model. */
function OldAircraft({ runtime, flight, aircraft }) {
  const group = useRef(null);
  const meshes = useRef(0);
  useFrame(() => {
    const g = group.current;
    g.visible = !runtime.pilotView && !runtime.stage?.heroShown;
    g.userData.warmForLaunch = !!runtime.stage?.heroShown; // SCREENS: its twin stands in the hall meanwhile
    let n = 0;
    g.traverse((o) => { if (o.isMesh) n++; });
    if (n !== meshes.current) { meshes.current = n; addBounce(g); }
  }, -29);
  return <group ref={group}><PlayerPlane flight={flight} aircraft={aircraft} /></group>;
}

function FlyingHero({ runtime, flight, aircraft, aircraftId, slug }) {
  const group = useRef(null);
  const hero = useHero(slug, aircraftId);
  const rig = useMemo(() => createRig(aircraftFacts(aircraftId).gear?.radius, linerOf(aircraftId)), [aircraftId]);
  const marks = useRef({}); // what is drawn in the air beside the airframe: plume, disc
  const titleHidden = useTitleHidden();
  const observing = useFlyStore((s) => !!s.airportWatch);
  const parked = useFlyStore((s) => s.airportWatch?.playerParked ?? null);
  const livery = useAdventureStore((s) => s.progress.liveries[aircraftId]);

  useEffect(() => { hero?.wear(paintOf(aircraftId, livery)); }, [hero, aircraftId, livery]);
  useEffect(() => {
    if (!hero) return undefined;
    const f = aircraftFacts(aircraftId);
    const anchors = { id: aircraftId, tips: f.tips, engines: f.engines.map((e) => e.pos), lights: { tail: f.lights.tail, landing: f.lights.landing }, glass: lampGlass(aircraftId) };
    anchors.wear = (key) => hero.wear(paintOf(aircraftId, key)); // a paint tried on in flight, not saved
    anchors.drawPaints = () => hero.drawPaints(); // GAME: ahead of a paint that is about to be put on
    anchors.paints = () => hero.u.uPaint.value; // FOOT: the parachute wears them too; the first four are the paint that is on
    flight.playerRig = group.current; // world-readiness.js: the aircraft stands
    flight.aircraftVisual = anchors;
    const release = registerCameraModel(flight, { width: f.spanM, height: f.heightM, length: f.lengthM });
    const air = {
      plume: !FINISH_EFFECTS_ON && aircraft.afterburner?.enabled && f.engines.length ? new Plume(f.engines.map((e) => ({ pos: e.pos, radius: e.radius * 1.12 }))) : null,
      disc: f.prop ? new PropDisc(f.prop) : null,
    };
    marks.current = air;
    const drawn = [air.plume?.mesh, air.disc?.mesh].filter(Boolean);
    if (drawn.length) hero.object.add(...drawn);
    const off = [...drawn, hero.mesh.glass].map((o) => registerSkyOverlay(o)); // drawn after the clouds
    return () => {
      release();
      off.forEach((undo) => undo());
      air.plume?.dispose();
      air.disc?.dispose();
      marks.current = {};
      if (flight.aircraftVisual === anchors) delete flight.aircraftVisual;
      flight.playerRig = null;
    };
  }, [hero, flight, aircraft, aircraftId]);

  useFrame(({ camera, size, scene }, delta) => {
    const g = group.current;
    const store = useFlyStore.getState();
    // Without the old hover bob: half a metre up and down, it took the Mustang's nose out of its pilot's view, and lamps, flames and cameras on the hull know nothing of it.
    poseAircraftRig(g, renderView(flight), flight.presentation, { latDeg: flight.latDeg });
    g.visible = !!hero && playerVisible({ titleHidden, observing, parked }) && !runtime.stage?.heroShown && !runtime.cockpit?.open; // COCKPIT: open while its pilot looks through it
    g.userData.warmForLaunch = !!runtime.stage?.heroShown; // SCREENS: its twin stands in the hall meanwhile
    // A loaded aircraft can outlive its flight service by one frame during a switch.
    const s = runtime.flightState;
    if (!hero || !g.visible || !s) return;
    flying(slug);
    const dt = store.phase === 'paused' || store.cameraMode === 'photo' ? 0 : Math.min(delta, 0.1);
    rig.k.seat = runtime.pilotView ? 1 : 0; // the seat view brings its own cabin and canopy
    rig.k.canopy = runtime.foot?.lid ?? 0; // FINISH_FOOT: open while its pilot climbs out
    rig.k.left = !runtime.foot?.on ? 0 : runtime.foot.mode === 'sill' ? runtime.foot.exit?.crew ?? 0 : Math.max(1, runtime.foot.exit?.crew ?? 0); // and nobody sits in it any more; 3: its canopy is gone too
    rig.k.blown = (runtime.foot?.on && runtime.foot.exit?.blown) || 0; rig.k.sunk = (runtime.foot?.on && runtime.foot.exit?.sunk) || 0;
    hero.opens(runtime.foot?.hole ?? null); // FOOT: whose door he stands in
    hero.pose(rig.update(s, dt, flight.presentation?.onStrip ? flight.presentation : null), dt);
    const { air } = runtime.sky;
    hero.setRain(Math.max(air.rain, runtime.pilotView ? 0 : 0.5 * air.inCloud), dt, s.tas);
    // Hot metal: nothing by day at cruise, straw to white with the burner.
    hotMetal(hero.u.uHeat.value, rig.heat);
    const night = runtime.cinemaEnvironment?.night ?? 0;
    const phase = (performance.now() * 0.00105) % 1;
    const flash = phase < 0.05 || (phase > 0.16 && phase < 0.21) ? 1 : 0;
    hero.u.uLamp.value.set(2.5 + 16 * night, s.surf.gear > 0.5 ? 7 : 40 * flash, 5 * night, 0.012 * (runtime.sky.light.sky[1] + 0.02));
    const red = flight.presentation?.lights?.beacon === false ? 0 : 22 + 20 * night, clock = performance.now() / 1000;
    hero.u.uBeacon.value.set(0.12 + red * beaconTurn(clock, 0), 0.12 + red * beaconTurn(clock, 0.5)); // dark red glass between two flashes
    hero.u.uSheen.value = Math.min(1.7, 0.32 / Math.max(1e-6, night ** 3)) / picture.exposure; // a low sun lying in a flat wing turns it to gold, not to a white plate with a cut end
    hero.u.uSunHull.value.fromArray(night > 0.5 ? runtime.sky.light.moonDir : runtime.sky.light.sunDir).applyQuaternion(toHull.copy(g.quaternion).invert());
    hero.u.uCabin.value = 0.03 + 1.1 * night;
    hero.u.uPaintGlow.value = 1.2 * night;
    // The simpler level only where its error (4 mm on a 20 m jet) is well below a pixel.
    const px = size.height / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(1, camera.position.distanceTo(eye.setFromMatrixPosition(g.matrixWorld))));
    const e = runtime.cinemaEnvironment;
    const light = runtime.sky.light;
    const glass = hero.mesh.glass.material;
    glass.envMap = scene.environment;
    glass.envMapIntensity = scene.environmentIntensity;
    hero.u.uExposure.value = e?.exposure ?? 1;
    const day = light.sunDir[1] > -0.02;
    hero.u.uGlintDir.value.fromArray(day ? light.sunDir : light.moonDir);
    hero.u.uGlint.value.fromArray(day ? light.sun : light.moon).multiplyScalar(runtime.sky.air.sunEye * (1 - 0.8 * night));
    const { plume, disc } = marks.current;
    plume?.update(s.reheat, s.mach, s.pos.y, dt, (e?.exposure ?? 1) * (1.7 - night));
    hero.setFire(plume?.level ?? runtime.aircraftFx?.fire ?? 0, g.matrixWorld, camera);
    hero.setFlashes(runtime.aircraftFx?.flashes, g.matrixWorld, camera);
    hero.u.uRime.value = runtime.aircraftFx?.rime ?? 0;
    disc?.update(rig.k.blur, delta, sunBody.copy(hero.u.uGlintDir.value).applyQuaternion(toBody.copy(s.q).invert()), light, e?.exposure ?? 1);
    hero.level = px * Math.max(1, hero.asset.model.lengthM / 20) > (hero.level ? 75 : 60) ? 0 : 1;
    hero.mesh.glass.visible = !runtime.pilotView;
  }, -30);

  return <group ref={group} matrixAutoUpdate={false} visible={false}>{hero && <primitive object={hero.object} dispose={null} />}</group>;
}
