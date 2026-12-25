import { photoCamera, renderStill, setPhotoLens } from '../image/still.js';
import { photoComposition, setPhotoComposition } from '../../photo-composition.js';
import { formatHour, getShownConditions } from '../../player-conditions.js';
import { callRuntimeAction } from '../../runtime-bus.js';

/**
 * Photo mode's camera: what its dials can be set to, what they do to the picture, and the shutter. Photo.jsx is its row of
 * words, ../../photo-camera.js the hand that holds it.
 */
const RAD = Math.PI / 180;
const LARGE = 6; // a lens for things the size of an aircraft: a true one blurs nothing at these distances
const SHORT = 2160; // pixels of the short side
const steps = (from, to, by) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);
const ASPECT = { '16:9': 16 / 9, '3:2': 1.5, '4:5': 0.8, 'Square': 1, 'Upright': 9 / 16, 'Wide': 2.39 };
const signed = (v, digits) => (Math.abs(v) < 0.05 ? '0' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)}`);

export const DIALS = [
  { id: 'lens', name: 'Lens', steps: [14, 18, 24, 28, 35, 50, 70, 85, 105, 135, 200, 300], text: (v) => `${v} mm` },
  { id: 'stop', name: 'Aperture', steps: [0, 16, 11, 8, 5.6, 4, 2.8, 2, 1.4], text: (v) => (v ? `f/${v}` : 'All sharp') },
  { id: 'focus', name: 'Focus', steps: [0, 10, 20, 40, 80, 150, 300, 600, 1200, 5000], text: (v) => (!v ? 'Aircraft' : v < 1000 ? `${v} m` : v < 5000 ? `${v / 1000} km` : 'Far') },
  { id: 'tilt', name: 'Tilt', steps: steps(-45, 45, 3), text: (v) => `${signed(v, 0)}°` },
  { id: 'light', name: 'Exposure', steps: steps(-6, 6, 1), text: (v) => signed(v / 3, 1) },
  { id: 'hour', name: 'Hour', steps: steps(0, 95, 1), round: true, text: (v) => formatHour(v == null ? getShownConditions().hour : v / 4) },
  { id: 'frame', name: 'Frame', steps: ['Screen', ...Object.keys(ASPECT)], round: true, text: (v) => v },
];
export const START = Object.freeze({ lens: 35, stop: 0, focus: 0, tilt: 0, light: 0, hour: null, frame: 'Screen' }); // hour: null is the hour it is

/** The settings after one click of a dial. */
export function turn(set, id, dir) {
  const dial = DIALS.find((d) => d.id === id), n = dial.steps.length;
  const at = set[id] ?? Math.round((getShownConditions().hour ?? 12) * 4) % 96;
  const i = dial.steps.indexOf(at) + dir;
  return { ...set, [id]: dial.steps[dial.round ? (i + n) % n : Math.min(n - 1, Math.max(0, i))] };
}

/** In scene units, which are longer than metres away from the equator. */
const lensOf = (set, rig) => (set.stop ? { radiusM: ((LARGE * set.lens) / 2000 / set.stop) * (rig.k ?? 1), focusM: set.focus ? set.focus * (rig.k ?? 1) : Math.round(rig.depth * 10) / 10 } : null);
/** Hands the settings to the camera and the picture; often, since the distance to the aircraft is one of them. */
export function applyPhoto(set, rig) {
  if (!rig) return;
  rig.focalMm = set.lens;
  rig.tiltRad = set.tilt * RAD;
  const lens = lensOf(set, rig), old = photoCamera.lens;
  if (lens?.radiusM !== old?.radiusM || lens?.focusM !== old?.focusM) setPhotoLens(lens);
  if (photoComposition().exposure !== set.light / 3) setPhotoComposition({ exposure: set.light / 3 });
}
export function leavePhoto(rig) {
  setPhotoLens(null);
  setPhotoComposition({ exposure: 0 });
  if (rig) Object.assign(rig, { focalMm: 0, tiltRad: 0, holdFovDeg: 0 });
}

/** The part of the screen that comes into the picture, in CSS pixels. */
export function frameOf(set, w, h) {
  const aspect = ASPECT[set.frame] ?? w / h, width = Math.min(w, h * aspect);
  return { width, height: width / aspect, aspect };
}

/** Takes the picture: many samples through the lens, developed at its own size. Resolves to { blob, filename, width, height }. */
export async function shoot(set, rig, w, h) {
  const { height: shown, aspect } = frameOf(set, w, h);
  const even = (v) => 2 * Math.round(v / 2), [width, height] = aspect >= 1 ? [even(SHORT * aspect), SHORT] : [SHORT, even(SHORT / aspect)];
  const fovDeg = (2 / RAD) * Math.atan(Math.tan((rig.fovDeg / 2) * RAD) * (shown / h));
  rig.holdFovDeg = fovDeg;
  let canvas;
  try { canvas = await renderStill({ width, height, samples: 64, lens: lensOf(set, rig), fovDeg }); } finally { rig.holdFovDeg = 0; }
  const saved = callRuntimeAction('capturePhoto', { canvas });
  if (!saved) throw new Error('The camera is not ready.');
  return saved;
}

/** To the photos of a phone or tablet, else to the downloads. Returns what became of it, or null when it was not wanted after all. */
export async function keepPhoto({ blob, filename }) {
  const file = new File([blob], filename, { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Skyloom' }); return 'Shared'; } catch (e) { if (e?.name === 'AbortError') return null; }
  }
  const url = URL.createObjectURL(blob), a = Object.assign(document.createElement('a'), { href: url, download: filename, rel: 'noopener' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'Saved to your downloads';
}
