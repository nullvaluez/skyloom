import { flightSettings } from '../flight/settings.js';

const EDGE = 74, FOOT = 212; // px of white round a picture 1800 wide; below it, where one writes
const INK = '#23283a', WAX = '#c22a1d', PAPER = '#fffdf7';
let hand = null;
/** The hand it is written in, the game's own file; if it never comes, one of the machine's. */
const learn = () => (hand ??= (async () => {
  const face = new FontFace('Skyloom Hand', 'url(/fonts/PatrickHand-Regular.ttf)');
  await face.load();
  document.fonts.add(face);
})().catch(() => {}));

let grain = null;
/** One tile of film grain: grey noise with a little body, centred on middle grey. */
function grainTile() {
  if (grain) return grain;
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), d = g.createImageData(n, n), raw = Float32Array.from({ length: n * n }, () => Math.random() + Math.random() + Math.random() - 1.5);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const at = (a, b) => raw[((y + b + n) % n) * n + ((x + a + n) % n)], v = 128 + 34 * (0.62 * at(0, 0) + 0.2 * (at(1, 0) + at(0, 1)) + 0.1 * at(1, 1)), i = (y * n + x) * 4;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return (grain = c);
}

const pad = (n) => String(n).padStart(2, '0');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const minuteOf = (at) => { const d = new Date(at); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const dayWords = (at) => { const d = new Date(at); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
export const speedWords = (kt) => (flightSettings().units === 'metric' ? `${Math.round(kt * 1.852)} km/h` : `${Math.round(kt)} knots`);
export const bankWords = (deg) => (Math.abs(deg) < 5 ? 'wings level' : `${Math.round(Math.abs(deg))}° of bank`);

/** A stroke of a soft wax pencil: several thin lines that do not quite agree. */
function wax(g, points, width) {
  g.save(); g.strokeStyle = WAX; g.lineCap = g.lineJoin = 'round';
  for (let i = 0; i < 7; i++) {
    g.globalAlpha = 0.34; g.lineWidth = width * (0.35 + 0.1 * i % 0.4); g.beginPath();
    points.forEach(([x, y], j) => { const a = x + (Math.sin(i * 12.9 + j * 4.1) * width) / 3, b = y + (Math.sin(i * 7.7 + j * 9.3) * width) / 3; if (j) g.lineTo(a, b); else g.moveTo(a, b); });
    g.stroke();
  }
  g.restore();
}

/** The picture on its paper: white edge, what he wrote below it, and his word for it in red wax. Resolves to { canvas, blob }. */
export async function paper(picture, pass) {
  await learn();
  const w = picture.width, h = picture.height, u = w / 1800, edge = Math.round(EDGE * u), foot = Math.round(FOOT * u), c = document.createElement('canvas'); c.width = w + 2 * edge; c.height = h + edge + foot;
  const g = c.getContext('2d');
  g.fillStyle = PAPER; g.fillRect(0, 0, c.width, c.height);
  g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.1; g.fillStyle = g.createPattern(grainTile(), 'repeat'); g.fillRect(0, 0, c.width, c.height); g.restore();
  // The print: a little harder and a little deeper than the screen, the corners of a long lens, grain.
  g.filter = 'contrast(1.07) saturate(1.05)'; g.drawImage(picture, edge, edge); g.filter = 'none';
  g.save(); g.beginPath(); g.rect(edge, edge, w, h); g.clip();
  const fall = g.createRadialGradient(edge + w / 2, edge + h / 2, h * 0.42, edge + w / 2, edge + h / 2, w * 0.62);
  fall.addColorStop(0, 'rgba(0,0,0,0)'); fall.addColorStop(1, 'rgba(6,8,14,.3)'); g.fillStyle = fall; g.fillRect(edge, edge, w, h);
  g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.27; g.fillStyle = g.createPattern(grainTile(), 'repeat'); g.fillRect(edge, edge, w, h);
  g.restore();
  // By hand: no line quite level.
  const write = (text, x, y, px, { fill = INK, tilt = 0, align = 'left' } = {}) => { g.save(); g.translate(x, y); g.rotate(tilt); g.fillStyle = fill; g.textAlign = align; g.textBaseline = 'alphabetic'; g.font = `${Math.round(px * u)}px "Skyloom Hand", "Segoe Print", cursive`; g.fillText(text, 0, 0); const wide = g.measureText(text).width; g.restore(); return wide; };
  const base = h + edge, left = edge + 6 * u, right = w + edge - 10 * u;
  write(`${pass.stand.name}, ${pass.place.name}`, left, base + 88 * u, 70, { tilt: -0.006 });
  write(`${dayWords(pass.at)}, ${minuteOf(pass.at)}.  ${speedWords(pass.kt)}, ${bankWords(pass.bank)}`, left + 2 * u, base + 156 * u, 48, { tilt: -0.004 });
  const wide = write(pass.word, right, base + 96 * u, 92, { fill: WAX, tilt: -0.02, align: 'right' });
  write(pass.why, right, base + 166 * u, 46, { tilt: -0.012, align: 'right' });
  if (pass.rank === 3) wax(g, [[right - wide - 8 * u, base + 114 * u], [right - wide * 0.5, base + 108 * u], [right + 4 * u, base + 104 * u]], 9 * u);
  if (pass.rank === 4) wax(g, Array.from({ length: 34 }, (_, i) => { const a = -2.2 + (i / 33) * 6.9, grow = 1 + i * 0.002; return [right - wide / 2 + Math.cos(a) * (wide / 2 + 40 * u) * grow, base + 62 * u + Math.sin(a) * 50 * u * grow]; }), 8 * u);
  const blob = await new Promise((ok) => { c.toBlob(ok, 'image/jpeg', 0.84); });
  return { canvas: c, blob };
}
