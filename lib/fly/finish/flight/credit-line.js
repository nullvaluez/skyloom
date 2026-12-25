import { useFlyStore } from '../../../../stores/fly-store';
import { attributionsFor } from '../../tile-sources.js';

/** What the maps ask for under every picture that leaves the game: one line at its foot, small and quiet. */
export function creditLine(width, height) {
  const { mapStyle, trafficSource } = useFlyStore.getState();
  const canvas = document.createElement('canvas');
  const size = Math.max(11, Math.round(height / 90));
  canvas.width = width;
  canvas.height = Math.round(2.4 * size);
  const g = canvas.getContext('2d');
  Object.assign(g, { font: `500 ${size}px "Barlow Condensed", sans-serif`, textBaseline: 'top', shadowColor: 'rgb(9 12 14 / .85)', shadowBlur: size / 3, fillStyle: 'rgb(246 247 243 / .82)' });
  g.fillText(['Skyloom', ...attributionsFor(mapStyle, trafficSource).map((a) => a.label)].join('   '), size * 1.4, 0.2 * size, width - 3 * size);
  return canvas;
}
