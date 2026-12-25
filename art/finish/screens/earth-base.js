import { loadCoastlines } from '../../../lib/fly/atlas/coastlines.js';
import { CITIES } from '../../../lib/fly/poi/cities.js';

/**
 * The Earth from what the game has on board, by day and by night: coasts, the colours of its climates, its cities.
 * It is there with the first frame and stays wherever no picture has come yet; without a net it is all there is.
 * Two Mercator canvases of `size` pixels a side. Painted once in a page of the browser (its clipping and light are the
 * canvas's own) and kept as public/finish/screens/earth-day.webp and earth-night.webp, 2048 px, quality .9 and .86:
 * painted while one flew it held the game for seconds.
 */
const RAD = Math.PI / 180;
// The colour of the land by latitude, and where a region is not like its latitude: [lon, lat, width, height in degrees, colour].
const BELTS = [[84, '#e4e9ec'], [71, '#a9aca0'], [63, '#4a5233'], [55, '#4c5a35'], [46, '#66693f'], [37, '#857a50'], [28, '#b99d6c'], [19, '#b3965f'], [12, '#7d7a42'], [4, '#3f5a2a'], [-8, '#40592b'], [-17, '#74713f'], [-26, '#a18a5a'], [-36, '#6c6d42'], [-48, '#6a6a4c'], [-60, '#e9edef'], [-85, '#eef1f3']];
const REGIONS = [
  [-42, 73, 34, 24, '#eef2f4'], [-82, 36, 24, 16, '#53683a'], [-111, 36, 22, 18, '#ab8f63'], [-100, 23, 14, 12, '#94824f'], [-88, 16, 12, 10, '#4e6a34'], [-62, -5, 30, 20, '#37532a'], [-70, -25, 9, 24, '#a58d66'], [-68, -44, 9, 16, '#8d8160'],
  [20, 1, 22, 13, '#3a552a'], [8, 6, 16, 7, '#4a6432'], [21, -24, 18, 12, '#a88f5f'], [47, 22, 26, 18, '#c4a470'], [10, 24, 46, 14, '#cbab76'], [78, 22, 18, 18, '#7c7c46'], [102, 16, 22, 18, '#4d6a35'], [112, 28, 20, 14, '#5b6d3c'], [86, 41, 34, 12, '#b9a077'], [88, 33, 24, 7, '#a59c8c'], [62, 36, 22, 14, '#b09868'],
  [133, -25, 28, 15, '#b57e4d'], [149, -29, 9, 16, '#6c6f41'], [142, -5, 22, 12, '#3e5a2b'], [112, 0, 20, 14, '#3b582b'], [172, -42, 12, 14, '#5f7041'], [-3, 54, 14, 12, '#5a6b3a'], [12, 48, 26, 12, '#5d6b3c'],
];

const point = (lon, lat, size) => {
  const s = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * RAD);
  return [(lon / 360 + 0.5) * size, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size];
};

/** The packed coasts come in pieces: ends that meet belong together. */
export function joinCoasts(lines) {
  const near = (l, i, m, j) => Math.abs(l[i] - m[j]) + Math.abs(l[i + 1] - m[j + 1]) < 0.1;
  const flip = (l) => { const out = new Float32Array(l.length); for (let i = 0; i < l.length; i += 2) { out[i] = l[l.length - 2 - i]; out[i + 1] = l[l.length - 1 - i]; } return out; };
  const closed = (l) => near(l, 0, l, l.length - 2);
  const done = lines.filter(closed);
  const open = lines.filter((l) => !closed(l));
  while (open.length) {
    let line = open.pop();
    for (let k = 0; k < open.length; k++) {
      let next = open[k];
      const end = line.length - 2;
      if (near(line, end, next, next.length - 2)) next = flip(next);
      if (!near(line, end, next, 0)) continue;
      const both = new Float32Array(line.length + next.length - 2);
      both.set(line);
      both.set(next.subarray(2), line.length);
      open.splice(k, 1);
      line = both;
      k = -1;
    }
    done.push(line);
  }
  return done;
}

export async function drawEarth(size) {
  let seed = 7;
  const chance = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const make = () => Object.assign(document.createElement('canvas'), { width: size, height: size });
  const coasts = new Path2D();
  for (const line of joinCoasts(await loadCoastlines())) {
    for (let i = 0; i < line.length; i += 2) {
      const [x, y] = point(line[i], line[i + 1], size);
      if (i) coasts.lineTo(x, y); else coasts.moveTo(x, y);
    }
    coasts.closePath();
  }
  const day = make();
  const c = day.getContext('2d');
  const down = (stops) => { const g = c.createLinearGradient(0, 0, 0, size); for (const [lat, colour] of stops) g.addColorStop(point(0, lat, size)[1] / size, colour); return g; };
  c.fillStyle = down([[85, '#0b2238'], [50, '#0a2440'], [0, '#0b2c50'], [-50, '#0a2440'], [-85, '#0b2238']]);
  c.fillRect(0, 0, size, size);
  c.lineJoin = 'round';
  // Shallow water along the coasts.
  c.filter = `blur(${size / 340}px)`;
  c.strokeStyle = '#1b4a68';
  c.lineWidth = size / 200;
  c.stroke(coasts);
  c.filter = 'none';
  c.save();
  c.clip(coasts, 'evenodd');
  c.fillStyle = down(BELTS);
  c.fillRect(0, 0, size, size);
  for (const [lon, lat, w, h, colour] of REGIONS) {
    const [x, y] = point(lon, lat, size), [x1] = point(lon + w / 2, lat, size), [, y1] = point(lon, lat + h / 2, size);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, colour);
    g.addColorStop(0.45, `${colour}c8`);
    g.addColorStop(1, `${colour}00`);
    c.save();
    c.translate(x, y);
    c.scale((x1 - x) * 1.25, (y - y1) * 1.25);
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  // Hills and fields: a grain on three scales, so that the land is not a sheet of paint.
  const grain = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = grain.getContext('2d'), dots = g.createImageData(256, 256);
  for (let i = 0; i < dots.data.length; i += 4) { dots.data[i] = dots.data[i + 1] = dots.data[i + 2] = 40 + 175 * chance(); dots.data[i + 3] = 255; }
  g.putImageData(dots, 0, 0);
  c.globalCompositeOperation = 'soft-light';
  for (const [k, a] of [[1, 0.5], [2, 0.55], [6, 0.6]]) {
    c.globalAlpha = a;
    for (let y = 0; y < size; y += 256 * k) for (let x = 0; x < size; x += 256 * k) c.drawImage(grain, x, y, 256 * k, 256 * k);
  }
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = '#c9c9c4';
  c.fillRect(0, 0, size, size);
  c.restore();
  const night = make();
  const n = night.getContext('2d');
  n.fillStyle = '#04050f';
  n.fillRect(0, 0, size, size);
  n.globalCompositeOperation = 'lighter';
  const dot = (x, y, r, a) => { const g = n.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,222,166,${a})`); g.addColorStop(0.35, `rgba(255,196,120,${a * 0.5})`); g.addColorStop(1, 'rgba(255,170,90,0)'); n.fillStyle = g; n.fillRect(x - r, y - r, 2 * r, 2 * r); };
  const px = size / 2048;
  CITIES.forEach(([, lat, lon], i) => {
    const [x, y] = point(lon, lat, size), big = i < 303;
    dot(x, y, (big ? 5.5 : 3) * px, big ? 0.95 : 0.6);
    // Towns round a city, thinner with distance.
    for (let k = 0; k < (big ? 14 : 4); k++) { const a = chance() * 6.283, r = 26 * px * chance() ** 1.6 + 3 * px; dot(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.6 * px, 0.4 * chance() + 0.12); }
  });
  // Nobody lives on the sea.
  n.globalCompositeOperation = 'destination-in';
  n.fillStyle = '#000';
  n.fill(coasts, 'evenodd');
  n.globalCompositeOperation = 'destination-over';
  n.fillStyle = '#04050f';
  n.fillRect(0, 0, size, size);
  return { day, night };
}
