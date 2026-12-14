import {
  Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial,
  OrthographicCamera, Scene, SRGBColorSpace, Vector4, WebGLRenderTarget,
} from 'three';
import { QUICK_INSPECT } from './fly-constants';
import { pinned } from './fly-pins';
import { isMobileGraphicsClass } from './device-class';
import { resolveLiveType } from './live-aircraft';
import { createFleetMaterial, paletteRow } from './fleet-material';
import { resolveTrackLivery } from './operator-livery-render';

export const quickInspectOn = () => pinned(QUICK_INSPECT, '__flyQuickInspectOverride').enabled === true;

// Fit the *projected* outline, including the length plugs. A single sphere
// makes a swept wing tiny at the three-quarter angle. Skip unused variants.
function frame(camera, plane, spec) {
  plane.updateMatrix();
  const m = plane.matrix.elements;
  const { position, aFleetPart: part, aFleetFlex: flex } = plane.geometry.attributes;
  let l = Infinity, b = Infinity, r = -Infinity, t = -Infinity;
  for (let i = 0; i < position.count; i++) {
    let z = position.getZ(i);
    if (spec && part) {
      const mask = part.getZ(i);
      if (mask && !(mask & spec.variant)) continue;
      const plug = part.getW(i);
      z += plug < -.5 ? -spec.plugF : plug > .5 ? spec.plugA : 0;
    }
    const x = position.getX(i), y = position.getY(i) + (flex?.getX(i) || 0);
    const u = m[0] * x + m[4] * y + m[8] * z;
    const v = m[1] * x + m[5] * y + m[9] * z;
    l = Math.min(l,u); r = Math.max(r,u); b = Math.min(b,v); t = Math.max(t,v);
  }
  const h = Math.max((r-l)/2, t-b, 1) * .565;
  camera.left = -2*h; camera.right = 2*h;
  camera.bottom = -h; camera.top = h;
  camera.position.set((r+l)/2, (t+b)/2, 250);
  camera.updateProjectionMatrix();
}

// The flight renderer owns the airframes, paint atlases and WebGL context.
// Draw one isolated subject on demand. No second Canvas loop, reparenting,
// synchronous readPixels or disposal of borrowed buffers. At most one read
// in flight and one pending pose, even under fast swipes or repeated Q / E.
export function createInspectModel(renderer, world, fleet, archetypes) {
  const mobile = isMobileGraphicsClass();
  const width = mobile ? 768 : 960, height = width / 2;
  const scene = new Scene(), camera = new OrthographicCamera(-2, 2, 1, -1, .1, 500);
  const sun = new DirectionalLight(0xfff3d9, 2.35);
  sun.position.set(-4, 6, 3);
  const rim = new DirectionalLight(0xc9ecff, 3);
  rim.position.set(2, 3, -5);
  scene.add(sun, rim, new HemisphereLight(0xe0f3ff, 0x9aaabd, 1.56));
  scene.environmentIntensity = .52;
  const shared = { ...fleet.shared, uFleetNight: { value: new Vector4(.04, .12, .3, 0) } };
  const materials = new Map();
  const portraits = new Map(); // at most 3.4 MiB on touch / 7.1 MiB on desktop
  let target, pixels, subject, pending, active, busy = false, disposed = false;

  function pose(track, turn, pitch) {
    const spec = resolveLiveType(track);
    const family = spec && fleet.families[spec.family];
    const source = family ? family.hero || family.mid : archetypes[track.archetype];
    if (!source) return false;
    let material = materials.get(source);
    if (!material) {
      material = family
        ? createFleetMaterial(family.f, family.parts, shared, { portrait: true, parkedDetail: true })
        : new MeshStandardMaterial({ vertexColors: !!source.geometry.attributes.color, roughness: .38, metalness: .16 });
      materials.set(source, material);
    }
    if (family) {
      const u = material.userData.fleet;
      const row = paletteRow(family.f.palette, spec.seed);
      const gear = track.flags & 1 || family.f.gear?.type === 'fixed' || family.f.helicopter;
      const reg = track.meta.r ? fleet.atlas.slots.findIndex(slot => slot?.reg === track.meta.r) : -1;
      u.aFleetA.value.set(gear ? 1 : 0, 0, 0, gear ? .12 : 1);
      u.aFleetB.value.set(row + 256 * (spec.variant & 255) + 65536 * (reg + 1), spec.seed, spec.plugF, spec.plugA);
      if (u.aFleetLivery) u.aFleetLivery.value = (resolveTrackLivery(track, family.f.palette)?.index ?? -1) + 1;
    }
    if (!subject) {
      subject = new Mesh(source.geometry, material);
      subject.frustumCulled = false;
      scene.add(subject);
    }
    subject.geometry = source.geometry;
    subject.material = material;
    subject.rotation.set(.37 + pitch, 2.65 + turn, -.16, 'ZXY');
    frame(camera, subject, spec);
    scene.environment = world.environment;
    return true;
  }

  async function draw(readback) {
    if (!target) {
      target = new WebGLRenderTarget(width, height, { colorSpace: SRGBColorSpace, samples: mobile ? 0 : 4 });
      // Compile for the sRGB target used below, before first contact.
      const previous = renderer.getRenderTarget();
      let ready;
      try {
        renderer.setRenderTarget(target);
        ready = renderer.compileAsync(scene, camera);
      } finally {
        renderer.setRenderTarget(previous);
      }
      await ready;
      if (disposed) return;
    }
    const prev = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    const color = renderer.getClearColor(new Color());
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(prev);
      renderer.setClearColor(color, alpha);
    }
    // The warmup has no consumer. Compile and exercise the exact same draw
    // but don't allocate a pack buffer, copy pixels or wait on a GPU fence.
    if (!readback) return;
    pixels ??= new Uint8Array(width * height * 4);
    const reading = renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height, pixels);
    // Three leaves its pack buffer bound during the fence wait. The world
    // may need its own depth sample before this promise resolves.
    const gl = renderer.getContext();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    await reading;
    return new ImageData(new Uint8ClampedArray(pixels.buffer), width, height);
  }

  async function drain() {
    busy = true;
    try {
      while (pending && !disposed) {
        active = pending;
        const { track, turn, pitch, key } = active;
        pending = null;
        if (!pose(track, turn, pitch)) continue;
        const image = await draw(!!key);
        if (disposed) break;
        if (!image) continue;
        if (!turn && !pitch && key) {
          portraits.set(key, new ImageData(image.data.slice(), width, height));
          if (portraits.size > (mobile ? 3 : 4)) portraits.delete(portraits.keys().next().value);
        }
        active.paint?.(image);
      }
    } catch (error) {
      if (!disposed) console.warn('Aircraft preview unavailable', error);
    } finally {
      active = null;
      busy = false;
      if (disposed) target?.dispose();
    }
  }

  return {
    // Piggyback on the existing fleet warmup. No network lookup, passport
    // write or new airframe build. Keep it outside the flight readiness gate.
    warm() {
      if (disposed || busy || target) return;
      pending = { track: { meta: { t: 'B789' }, archetype: 0 }, turn: 0, pitch: 0 };
      void drain();
    },
    request(track, paint, turn = 0, pitch = 0) {
      if (disposed || !track?.meta || (!paint && busy)) return;
      const key = [track.hex, track.meta.t, track.meta.r, track.meta.flight, track.flags & 1].join('/');
      // A hover or adjacent-target prefetch can still be in flight on tap.
      // Attach the current canvas to that result instead of drawing twice.
      if (paint) pending = null;
      if (!turn && !pitch && portraits.has(key)) {
        paint?.(portraits.get(key));
        return;
      }
      if (active?.key === key && active.turn === turn && active.pitch === pitch) {
        active.paint = paint;
        return;
      }
      pending = { track, turn, pitch, paint, key };
      if (!busy) void drain();
    },
    dispose() {
      disposed = true;
      pending = null;
      portraits.clear();
      for (const m of materials.values()) m.dispose();
      if (!busy) target?.dispose();
    },
  };
}
