import { HalfFloatType } from 'three';
import { EffectPass } from 'postprocessing';
import { AerialPerspectiveEffect } from '@/components/fly/AerialPerspective';
import { useFlyStore } from '@/stores/fly-store';
import { cinemaOn, cinemaProfile } from '../../cinema-policy';
import { FINISH_SKY_ON } from '../../finish-line';
import { AERIAL_PERSPECTIVE } from '../../fly-constants';
import { immersiveOn } from '../../immersive';
import { ImmersiveCloudPass } from '../../immersive-cloud-pass';
import { attachLivingGround } from '../../living-ground';
import { aerialR25Wanted } from '../../r25-sky';
import { SkyOverlayPass, setSkyOverlayDeferred } from '../../sky-overlay-pass';
import { provideSkyPrewarm } from '../../sky-prewarm';
import { createSkyPass } from '../sky/sky-pass';

/** The one place that makes the cloud pass: SKY's, or the old one with its switch off. The same outside, a new inside. */
const createClouds = (camera, runtime) => (FINISH_SKY_ON ? createSkyPass(camera, runtime) : new ImmersiveCloudPass(camera, runtime));

/**
 * The passes of the game before the finish line that this frame still runs:
 * haze and clouds. Each goes when its successor is in. They are postprocessing passes; the composer that ran them is not used.
 */
export function createLegacyHosts({ gl, scene, camera, runtime, depthTexture }) {
  const h = { aerial: null, clouds: null, overlay: null };
  const stopLivingGround = attachLivingGround(runtime);
  let key = '', render = [0, 0];

  const start = (pass, [w, hgt]) => {
    pass.initialize(gl, false, HalfFloatType);
    pass.setDepthTexture(depthTexture);
    if (w) pass.setSize(w, hgt);
    return pass;
  };
  const drop = {
    aerial() { h.aerial?.dispose(); h.aerial = null; },
    clouds() { setSkyOverlayDeferred(false); h.overlay?.dispose(); h.clouds?.dispose(); h.overlay = h.clouds = null; },
  };

  /** Rebuild what the look or the quality changed. Returns true when a pass is new. */
  h.configure = () => {
    const s = useFlyStore.getState(), sat = s.mapStyle === 'satellite', cinema = cinemaOn(s);
    const tier = cinema ? cinemaProfile(s.qualityTier).effectsTier : s.qualityTier;
    h.clouds?.setTier(cinema ? s.qualityTier : tier);
    const next = [s.mapStyle, s.visuals, tier, cinema].join('/');
    if (next === key) return false;
    key = next;
    drop.aerial();
    if (sat && !FINISH_SKY_ON && AERIAL_PERSPECTIVE.enabled && (tier === 'high' || immersiveOn('lighting'))) {
      h.aerial = start(new EffectPass(camera, new AerialPerspectiveEffect(s.visuals === 'enhanced' && aerialR25Wanted() ? { r25: true } : {})), render);
    }
    if (!(sat && immersiveOn('clouds'))) drop.clouds();
    else if (!h.clouds) {
      h.clouds = start(createClouds(camera, runtime), render);
      h.clouds.setTier(cinema ? s.qualityTier : tier);
      h.overlay = new SkyOverlayPass(scene, camera, h.clouds);
      setSkyOverlayDeferred(true);
    }
    return true;
  };

  h.setSize = (w, hgt) => {
    if (w === render[0] && hgt === render[1]) return;
    render = [w, hgt];
    for (const p of [h.aerial, h.clouds]) p?.setSize(w, hgt);
  };

  h.setCamera = (camera) => {
    if (h.aerial) h.aerial.mainCamera = camera;
    if (h.clouds) h.clouds.flightCamera = h.overlay.flightCamera = camera;
  };

  provideSkyPrewarm('aerial-pass', () => (h.aerial ? [h.aerial.fullscreenMaterial] : []));
  h.dispose = () => { stopLivingGround?.(); for (const d of Object.values(drop)) d(); };
  return h;
}
