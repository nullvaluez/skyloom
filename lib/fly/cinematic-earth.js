import { useFlyStore } from '../../stores/fly-store.js';
import { FLEET_PRESENTATION, VECTOR_PARTS } from './fleet-aircraft.mjs';
import { BAY_LIGHT_ON } from './bay-light-flags.js';
import { PHOTO_LIGHT_ON } from './photo-flags.js';
import { FLEET_FIDELITY } from './fly-constants.js';
import { pinned } from './fly-pins.js';

/** Shared art direction. Scene-linear colors; never feed these through Color.set().
 * Ultra is an effects ceiling above the existing high/medium/low scene ladder. */
export const CINEMATIC_EARTH = Object.freeze({
  revision: 1,
  nightHorizon: [.020, .034, .065],
  nightZenith: [.0025, .006, .019],
  camera: { fov: 54, targetWidth: .23, lookAhead: .30, liftM: 1.8, bankShare: .62 },
  profiles: {
    ultra: { cloudScale: .5, cloudSteps: 96, shadowSize: 2048, maxCloudPixels: 2073600 },
    high: { cloudScale: .4, cloudSteps: 72, shadowSize: 2048, maxCloudPixels: 1105920 },
    medium: { cloudScale: .3, cloudSteps: 48, shadowSize: 1024, maxCloudPixels: 360000 },
    low: { cloudScale: .25, cloudSteps: 32, shadowSize: 512, maxCloudPixels: 160000 },
  },
});

export function cinematicEarthOn(state = useFlyStore.getState()) {
  return state.mapStyle === 'satellite' && state.visuals === 'enhanced';
}
export function cinematicQuality(tier, state = useFlyStore.getState()) {
  return CINEMATIC_EARTH.profiles[tier === 'high' && state.qualityPreset === 'ultra' ? 'ultra' : tier]
    || CINEMATIC_EARTH.profiles.medium;
}
export function cloudTargetSize(width, height, profile) {
  const scale = Math.min(profile.cloudScale, Math.sqrt((profile.maxCloudPixels || Infinity) / Math.max(1, width * height)));
  return [Math.max(1, Math.floor(width * scale)), Math.max(1, Math.floor(height * scale))];
}

// Presentation metadata never changes the flight envelope or collision dimensions.
export const VECTOR_PRESENTATION = Object.freeze({
  url: '/models/player-vector-hero-v4.glb',
  mobileUrl: '/models/player-vector-mobile-v4.glb',
  yawFixRad: 0,
  canopyMaterial: 'Canopy glass',
  engines: [[-1.65, -.35, 8.28], [1.65, -.35, 8.28]],
  license: 'MIT', author: 'Skyloom',
  parts: VECTOR_PARTS, liverySlots:['hull','trim','accent'], thumbnail:'/models/player-vector-v4.svg',
});

export function aircraftPresentation(aircraft, phone, state = useFlyStore.getState()) {
  const fleet=aircraft.id === 'fighter' ? VECTOR_PRESENTATION : FLEET_PRESENTATION[aircraft.id];
  if (fleet && cinematicEarthOn(state) && pinned(FLEET_FIDELITY, '__flyFleetFidelityOverride').enabled) {
    const slug = fleet.slug ?? 'vector';
    const url = `/models/player-${slug}-${phone ? 'mobile' : 'hero'}-v5.glb`;
    return { ...aircraft.entry, ...fleet, url, mobileUrl: `/models/player-${slug}-mobile-v5.glb`,
        revision: 5 };
  }
  if(fleet){
    let url=phone?fleet.mobileUrl:fleet.url;
    // Identical geometry, livery, animations and source materials. These
    // copies add a normalized sky-visibility attribute baked on the hull.
    if((BAY_LIGHT_ON||PHOTO_LIGHT_ON)&&cinematicEarthOn(state)&&/^\/models\/player-(skylark|stratoliner)-(hero|mobile)-v3\.glb$/.test(url))url=url.replace('.glb','-bay.glb');
    return {...aircraft.entry,...fleet,url};
  }
  return aircraft.entry;
}
