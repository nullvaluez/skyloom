import { pinned } from './fly-pins.js';
import { LOUNGE_FIDELITY, LOUNGE_GALLERY } from './fly-constants.js';

export function loungeGalleryOn() {
  return pinned(LOUNGE_GALLERY, '__flyLoungeGalleryOverride').enabled === true;
}

// Only the furnished pier has the matching geometry, fixtures and AO atlas.
export function galleryRoom(variant, fidelity = loungeFidelityOn()) {
  return variant === 'pier' && fidelity && loungeGalleryOn();
}

export const loungeFidelity = () => pinned(LOUNGE_FIDELITY, '__flyLoungeFidelityOverride');

export function loungeFidelityOn() {
  return loungeFidelity().enabled === true;
}

// Written by the active lounge and read by the existing display-grade pass.
export const binocularDisplay = { density: 0 };

// Binocular transmission and highlight protection affect the entire view.
// Use the existing sightline result and the apparent brightness of daylight.
export function binocularMeterStops(watch, daylight, skyY, fade, cfg) {
  if (!watch.validated || !watch.binocular || !watch.tracking || !watch.observatory?.selectedIsVisible) return 0;
  if (watch.lockError() > watch.lockTolerance() || !(daylight > 0) || !(skyY > 0)) return 0;
  const skyWeight = Math.min(1, skyY / 0.16);
  return -cfg.binocularHighlightStops * fade * daylight * skyWeight;
}
