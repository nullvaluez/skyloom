import { ASPHALT, CONCRETE, PAINT } from '../screens/hud-batch.js';

const ON_CAP = [...PAINT]; // a letter on its dark cap keeps its colour whatever the light behind the sentence is

const KM = (m) => (m < 10000 ? (m / 1000).toFixed(1) : String(Math.round(m / 1000)));
/**
 * What he asks and how it stands, in the place and the size in which a line says its split (screens/hud-run.js): over the
 * aircraft, where the eye already is. line: { text, key, alpha } or null; games: games.js.
 */
export function drawWing(h, v, line, games, scale = 1, seated = false) {
  const s = v.u * scale;
  const cx = v.cx + (seated ? 620 * s : 0);
  const y = seated ? 300 * s : v.cy - 275 * s;
  if (line) {
    const size = 66 * s;
    const key = line.key ? h.width(line.key, 54 * s) + 44 * s : 0;
    const gap = key ? 20 * s : 0;
    const w = key + gap + h.width(line.text, size);
    const x = cx - w / 2;
    h.alpha = line.alpha;
    h.group('wing', x - 12 * s, y - 72 * s, x + w + 12 * s, y + 24 * s);
    if (key) {
      h.box(x + key / 2, y - 21 * s, key / 2, 40 * s, 10 * s, { color: ASPHALT, edge: 1 });
      h.text(line.key, x + key / 2, y - 2 * s, 54 * s, { align: 0, edge: 0, color: ON_CAP });
    }
    h.text(line.text, x + key + gap, y, size, { edge: 2.2 });
    h.alpha = 1;
    return;
  }
  if (games.state === 'chase' && games.clock > 3) {
    const on = games.streak > 0;
    h.group('wing', cx - 250 * s, y - 92 * s, cx + 250 * s, y + 64 * s);
    h.text(String(Math.floor(games.on_)), cx, y, 118 * s, { font: 'run', align: 0, edge: 2.6, alpha: on ? 1 : 0.5 });
    h.phrase(on ? 'seconds behind him' : 'get behind him', cx, y + 50 * s, 42 * s, { align: 0, edge: 1.8, alpha: on ? 1 : 0.75 });
  } else if (games.state === 'race') {
    const sec = games.lead / Math.max(80, games.pace); // how far he is ahead, + is bad, as in a split
    h.group('wing', cx - 250 * s, y - 92 * s, cx + 250 * s, y + 64 * s);
    h.text(`${sec > 0 ? '+' : '\u2212'}${Math.abs(sec).toFixed(1)}`, cx, y, 118 * s, { font: 'run', align: 0, edge: 2.6, color: sec > 0 ? CONCRETE : undefined });
    h.phrase(`${KM(games.togo)} km to ${games.goal.name}`, cx, y + 50 * s, 42 * s, { align: 0, edge: 1.8 });
  }
}
