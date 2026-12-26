'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { addAfterEffect, useFrame, useThree } from '@react-three/fiber';
import { DirectionalLight, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, Vector3 } from 'three';
import { CockpitPassOwner, prepareCockpitPass, publishCockpitPreparation } from '@/lib/fly/cockpit-warm';
import { cockpitRebuild, cockpitWantedFor, DECK_TILT_DEG } from '@/lib/fly/pilot-seat';
import { pendingDeepLink } from '@/lib/fly/deep-link.mjs';
import { buildF35Interior } from '@/lib/fly/f35-interior';
import { createPanoramicDisplays } from '@/lib/fly/panoramic-displays';
import { createPilotDisplays } from '@/lib/fly/pilot-displays';
import { buildFleetInterior } from '@/lib/fly/fleet-interior';
import { openShade, withoutLamps } from '@/lib/fly/finish/cockpit/light';
import { cockpitFrame, DEPTH_MIN, inBand } from '@/lib/fly/finish/cockpit/scene-pass';
import { MOVER, jitterMatrix, picture, setMover } from '@/lib/fly/finish/image/api';
import { useFlyStore } from '@/stores/fly-store';

const cockpitSelected = (s,id) => cockpitWantedFor(s,id) &&
  (s.screen === 'flight' || pendingDeepLink()?.kind !== 'watch');

export function PilotInterior(props) {
  // Outside-only flights do not allocate the panel, textures or geometry.
  // Keep a visited cockpit warm for subsequent cuts within this airframe.
  const { aircraftId } = props;
  const [visited, setVisited] = useState(() => cockpitSelected(useFlyStore.getState(),aircraftId));
  useEffect(() => {
    if (visited) return;
    return useFlyStore.subscribe(s => cockpitSelected(s,aircraftId), selected => {
      if (selected) setVisited(true);
    }, { fireImmediately: true });
  }, [visited,aircraftId]);
  return visited ? <PilotInteriorPass {...props} /> : null;
}

/** A second depth range on the existing canvas. Only the centimetre-scale
 * interior uses it. World depth, postprocessing, and terrain LOD keep using
 * the normal flight projection on both conventional and reversed depth.
 * inPicture (FINISH_COCKPIT, aircraft without a modelled interior): drawn into the
 * world's own picture instead, under its light, exposure and tone curve. */
function PilotInteriorPass({ runtime, pilot, aircraftId, inPicture = false }) {
  const gl = useThree(s => s.gl);
  const invalidate = useThree(s => s.invalidate);
  const camera = useThree(s => s.camera);
  const outside = useThree(s => s.scene);
  const framePending = useRef(false);
  const owner = useMemo(() => new CockpitPassOwner(), []);
  useLayoutEffect(() => owner.attach(pilot), [owner, pilot]);
  const picture = useRef(null);
  useFrame(() => {
    framePending.current = !!owner.pilot?.active;
    if (inPicture && framePending.current && picture.current) cockpitFrame.current = picture.current;
  }, -29);
  useEffect(() => {
    const scene = new Scene();
    const optical = new PerspectiveCamera(62, 1, .016, 14);
    const lens = { view: optical.matrixWorldInverse, projection: optical.projectionMatrix, depthRange: [DEPTH_MIN, 1] };
    const fill = new HemisphereLight('#c8dbeb', '#8c8175', 1.32);
    const sun = new DirectionalLight('#fff0d6', 2.0);
    const bounce = new DirectionalLight('#b1c8d6', .60);
    bounce.position.set(-.4,.8,1);
    scene.add(fill,sun,bounce);
    const compact = Math.min(gl.domElement.clientWidth, gl.domElement.clientHeight) < 600;
    const rebuilt = cockpitRebuild();
    const buildDisplays = rebuilt ? createPanoramicDisplays : createPilotDisplays;
    const displays = aircraftId === 'f35' ? buildDisplays(compact) : null;
    const interior = displays ? buildF35Interior(scene, displays) : buildFleetInterior(aircraftId, scene, compact);
    const controls = interior.controls ?? {stick:[interior.stick], throttle:[interior.throttle], yoke:[], plunger:[]};
    // The bow casts across the instrument tray as the aircraft turns. Its
    // shadow fits this one-metre space and is reused between lighting changes.
    sun.castShadow = !compact;
    sun.target.position.set(0,-.36,-.52);
    scene.add(sun.target);
    sun.shadow.mapSize.set(1024,1024);
    Object.assign(sun.shadow.camera,{left:-1.25,right:1.25,top:1.25,bottom:-1.25,near:.15,far:6});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias=.0018;
    sun.shadow.autoUpdate=false;
    const direction = new Vector3(), shadowDirection = new Vector3();
    scene.traverse(object => {
      if (!object.isMesh || object.material.transparent) return;
      object.receiveShadow = true;
      object.castShadow = object.material !== interior.panel && !object.material.alphaTest;
    });
    let visor;
    if (displays) {
      visor = new Mesh(new PlaneGeometry(1,rebuilt ? 396/840 : 206/520), new MeshBasicMaterial({
        map:displays.hud.texture, transparent:true, depthTest:false, depthWrite:false, toneMapped:false,
      }));
      visor.renderOrder=3;
      visor.position.set(0,rebuilt ? Math.tan(DECK_TILT_DEG*Math.PI/180) : .18,-1);
      optical.add(visor);
    }
    scene.add(optical);
    const prep = { aircraftId, status:'waiting', started:performance.now() };
    const unpublish = publishCockpitPreparation(runtime,prep);
    const abort = new AbortController();
    // A settled hangar sleeps on demand. Give the selected deck a final
    // frame even if the last scan arrives after terrain staging stops.
    let wake = setTimeout(invalidate, 3600);
    let warmEnvironment, warmMaps = false, warmShadows;
    let generation = 0;
    const contextLost = () => {
      generation++;
      prep.status = 'lost';
      owner.setReady(false);
    };
    const restored = () => {
      prep.started = performance.now();
      warmEnvironment = warmShadows = undefined;
      prep.status = 'waiting';
      clearTimeout(wake);
      wake = setTimeout(invalidate, 3600);
      invalidate();
    };
    gl.domElement.addEventListener('webglcontextlost', contextLost);
    gl.domElement.addEventListener('webglcontextrestored', restored);
    const prepare = (mapsReady) => {
      const current = generation;
      // A ready seat may be preparing again after a covered environment or
      // quality change. Keep the exterior until the new optical pass is ready.
      owner.setReady(false);
      prep.status = 'compiling';
      warmEnvironment = scene.environment = outside.environment;
      warmMaps = mapsReady;
      warmShadows = gl.shadowMap.enabled;
      sun.shadow.needsUpdate = sun.castShadow;
      prepareCockpitPass(gl, scene, optical, abort.signal, inPicture ? gl.__flyMainDraw?.owner?.inputBuffer : null).then(() => {
        if (abort.signal.aborted || current !== generation) return;
        const loaded = interior.maps.every(map => map.image);
        if (outside.environment !== warmEnvironment || loaded !== warmMaps || gl.shadowMap.enabled !== warmShadows) {
          prepare(loaded);
          return;
        }
        prep.status = 'ready';
        prep.readyAt = performance.now();
        owner.setReady(true);
      }).catch(error => {
        if (abort.signal.aborted || current !== generation) return;
        if (error?.code === 'WEBGL_CONTEXT_LOST') { contextLost(); return; }
        prep.status = 'fallback';
        owner.setReady(true);
      });
    };
    const inverse = new Quaternion();
    let lastDraw = -1, nextDisplay = -1;
    const paint = addAfterEffect((now) => {
      if (prep.status === 'waiting' || (prep.status === 'ready' && useFlyStore.getState().screen !== 'flight')) {
        // The background environment and bump scans select real shader keys.
        // Network failure must still permit the existing untextured deck.
        const age = performance.now() - prep.started;
        const mapsReady = interior.maps.every(map => map.image);
        const keysChanged = outside.environment !== warmEnvironment || warmMaps !== mapsReady ||
          gl.shadowMap.enabled !== warmShadows;
        if (keysChanged && (age > 3500 || (outside.environment && mapsReady))) prepare(mapsReady);
      }
      if (inPicture || !framePending.current || !owner.pilot?.active) return;
      framePending.current = false;
      const main = gl.__flyMainDraw;
      if (main?.enabled && main.frames === lastDraw) return;
      lastDraw = main?.frames;
      draw(now, null);
    });
    function draw(now, target) {
      const { pilot } = owner;
      if (optical.aspect !== camera.aspect || optical.fov !== camera.fov) {
        optical.aspect = camera.aspect; optical.fov = camera.fov;
        optical.updateProjectionMatrix();
      }
      const cmd = pilot.command;
      const ops = runtime.operations;
      const thrust = ops?.lowSpeed ? ops.throttle : rebuilt || runtime.flight?.dynamics?.active
        ? runtime.flight?.enginePower ?? .55 : cmd?.boost || cmd?.speedPreset === 'boost' ? 1 : cmd?.speedPreset === 'slow' ? .15 : .55;
      if (displays?.visor) {
        const span = 2*Math.tan(camera.fov*Math.PI/360)*camera.aspect;
        const width = Math.min(compact ? 1.03 : .87, span * (compact ? .85 : .72));
        visor.scale.setScalar(width);
        displays.visor(runtime,pilot.world,width,visor.position.y);
      }
      if (now >= nextDisplay) {
        if (displays?.visor) displays.update(runtime);
        else if (visor) {
          const width = MathUtils.clamp(2*Math.tan(camera.fov*Math.PI/360)*camera.aspect*.62,.67,compact ? .90 : .68);
          visor.scale.setScalar(width);
          displays.update(runtime,pilot.world,width,visor.position.y);
        } else interior.update(runtime, runtime.flight?.engineSpool ?? thrust);
        const moving = Math.abs(runtime.flight?.rollRate ?? 0) > .1 || Math.abs(runtime.flight?.pitchRate ?? 0) > .1;
        nextDisplay = now + (rebuilt && moving ? (compact ? 83 : 45) : (compact ? 100 : 65));
      }
      optical.quaternion.copy(pilot.head);
      optical.position.copy(pilot.eyeShift);
      const sky = runtime.sun;
      const elevation = MathUtils.clamp(sky?.sinEl ?? .72, -1, 1);
      const day = MathUtils.smoothstep(elevation,-.12,.25);
      const az = sky?.az ?? -.8, horizontal = Math.sqrt(1 - elevation * elevation);
      inverse.copy(pilot.body).invert();
      direction.set(-Math.sin(az)*horizontal, elevation, Math.cos(az)*horizontal).applyQuaternion(inverse);
      sun.position.copy(sun.target.position).addScaledVector(direction,3);
      if (sun.castShadow && direction.dot(shadowDirection)<.9998) {
        sun.shadow.needsUpdate=true;
        shadowDirection.copy(direction);
      }
      fill.position.set(0,1,0).applyQuaternion(inverse);
      sun.intensity = .06 + 2.65 * day;
      fill.intensity = .24 + 1.30 * day;
      bounce.color.setRGB(.36+.32*day,.62+.16*day,.56+.30*day);
      bounce.intensity = rebuilt ? .47 + .62 * day : .30 + .32 * day;
      if (rebuilt) {
        // The seat faces a panel in shadow even when the valley is in full
        // sun. Keep the blue skylight distinct from the warmer direct light.
        fill.intensity = .32 + 1.68 * day;
        sun.intensity = .06 + 3.15 * day;
      }
      if (visor) {
        interior.panel.emissiveIntensity = rebuilt ? .40 + .66 * day : .39 + .57 * day;
        visor.material.opacity = rebuilt ? .76 + .24 * day : .52 + .46 * day;
      } else interior.illumination(day);
      if (interior.gearLever) interior.gearLever.rotation.x = -.54 + 1.07*(ops?.gear ?? 0);
      if (cmd) {
        const lateral = (rebuilt || runtime.flight?.dynamics?.active) && runtime.flight?.cfg.rollControl && !ops?.lowSpeed
          ? cmd.roll || cmd.turn || 0 : cmd.turn || 0;
        for (const stick of controls.stick) stick.rotation.set((cmd.pitch ?? 0)*.14,0,-lateral*.14);
        for (const throttle of controls.throttle) throttle.rotation.x = .39 - .72*thrust;
        for (const yoke of controls.yoke) {
          yoke.rotation.z = -lateral*.56;
          yoke.position.z = (cmd.pitch ?? 0)*.055;
        }
        for (const plunger of controls.plunger) plunger.position.z = (1-thrust)*.038;
      }
      const light = target && runtime.sky?.light;
      if (light) {
        // The world's own light and the same adapted shade as the modelled interiors, less what a cabin hides.
        const { air } = runtime.sky, exposure = picture.exposure;
        const key = light.sun[1] >= light.moon[1] ? light.sun : light.moon;
        const shade = withoutLamps(openShade(runtime.sky, exposure));
        sun.color.fromArray(key).multiplyScalar(air.sunEye); sun.intensity = 1;
        fill.color.fromArray(shade.up); fill.groundColor.fromArray(shade.down); fill.intensity = .42*shade.lift;
        bounce.color.fromArray(shade.down); bounce.intensity = .18*shade.lift;
        if (visor) { interior.panel.emissiveIntensity /= exposure; visor.visible = false; } // finish/cockpit/hud.js draws the symbols
      }
      scene.environment = outside.environment;
      scene.environmentIntensity = (light ? .3 : 1) * (.20 + .90 * day) * Math.min(2, outside.environmentIntensity ?? 1);
      scene.environmentRotation.setFromQuaternion(inverse);
      const autoClear = gl.autoClear, currentTarget = gl.getRenderTarget(), autoReset = gl.info.autoReset;
      try {
        gl.setRenderTarget(target);
        gl.autoClear = false;
        gl.info.autoReset = false;
        gl.state.buffers.depth.setMask(true);
        if (target) {
          jitterMatrix(optical.projectionMatrix);
          inBand(gl, () => gl.render(scene, optical));
          optical.updateProjectionMatrix();
          setMover(MOVER.COCKPIT, scene.matrixWorld, lens);
        }
        else { gl.clearDepth(); gl.render(scene, optical); }
      } finally {
        gl.autoClear = autoClear;
        gl.info.autoReset = autoReset;
        gl.setRenderTarget(currentTarget);
      }
    }
    if (inPicture) picture.current = { depth() {}, color: (_, target) => draw(performance.now(), target) };
    return () => {
      if (cockpitFrame.current === picture.current) cockpitFrame.current = null;
      picture.current = null;
      abort.abort();
      clearTimeout(wake);
      gl.domElement.removeEventListener('webglcontextlost', contextLost);
      gl.domElement.removeEventListener('webglcontextrestored', restored);
      unpublish();
      owner.setReady(false);
      paint();
      displays?.dispose();
      sun.shadow.dispose();
      for (const map of interior.maps) map.dispose();
      const materials = new Set();
      scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); materials.add(o.material); } });
      for (const material of materials) material.dispose();
      scene.clear();
    };
  }, [aircraftId, camera, gl, inPicture, invalidate, outside, owner, runtime]);
  return null;
}
