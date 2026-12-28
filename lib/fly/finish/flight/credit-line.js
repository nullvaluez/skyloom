import { useFlyStore } from '../../../../stores/fly-store';
import { FINISH_NUMBERS_ON } from '../../finish-line.js';
import { attributionsFor } from '../../tile-sources.js';

/** A text in lines no wider than `room`: wide(text) measures it. */
export function linesOf(text, wide, room) {
  const lines = ['']; for (const word of text.split(' ')) { const longer = `${lines.at(-1)} ${word}`; if (lines.at(-1) && wide(longer.trim()) > room) lines.push(word); else lines[lines.length - 1] = longer; }
  return lines.map((s) => s.trim());
}
/** What the maps ask for under every picture that leaves the game: one line at its foot, small and quiet. Those of the houses and their numbers do not go into one: letters squeezed to half their width name nobody. */
export function creditLine(width, height) {
  const { mapStyle, trafficSource } = useFlyStore.getState();
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  const size = Math.max(11, Math.round(height / 90)), font = `500 ${size}px "Barlow Condensed", sans-serif`, room = width - 3 * size, all = ['Skyloom', ...attributionsFor(mapStyle, trafficSource).map((a) => a.label)].join('   ');
  g.font = font; const lines = FINISH_NUMBERS_ON ? linesOf(all, (s) => g.measureText(s).width, room) : [all];
  canvas.width = width;
  canvas.height = Math.round((2.4 + 1.2 * (lines.length - 1)) * size);
  Object.assign(g, { font, textBaseline: 'top', shadowColor: 'rgb(9 12 14 / .85)', shadowBlur: size / 3, fillStyle: 'rgb(246 247 243 / .82)' });
  lines.forEach((s, i) => g.fillText(s, size * 1.4, (0.2 + 1.2 * i) * size, room));
  return canvas;
}
