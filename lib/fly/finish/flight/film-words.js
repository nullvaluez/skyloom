import { useFlyStore } from '../../../../stores/fly-store';
import { resolveAircraft } from '../../player-aircraft.js';
import { formatHour, getShownConditions } from '../../player-conditions.js';
import { toGeo } from '../game/line.js';
import { placeAt } from '../screens/place.js';
import { smooth } from './core.js';
import { BAR } from './reel.js';

const PAINT = '#f6f7f3';
const WORDS = '"Barlow Condensed", sans-serif';
const RUN = '"Skyloom Runway", "Barlow Condensed", sans-serif';
const EDGE = 96; // u from the edge of the 16:9 middle, which is 1920 x 1080 u
const LOW = 794; // where a block of words begins at the foot of the picture, over the replay's bar
const TOP = 104;
const ROOM = 26; // u of air between a word and the aircraft
const SHADE = [[22, 0.45], [8, 0.6], [2.5, 0.85]]; // blur in u, and how dark: what keeps white letters readable before a white cloud
const DARK = [1.1, 0.9]; // s before and after the last chord in which the picture goes dark
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Where the film was flown, when, and in what. */
function headOf({ x, z, wall }) {
  const { lat, lon } = toGeo(x, z);
  const place = placeAt(lat, lon);
  const { aircraftId, conditionsHour } = useFlyStore.getState();
  const there = new Date(Date.now() - (performance.now() - 1000 * wall) + place.tz * 36e5);
  // As the pause says it: the hour the player has set, else the clock of the place.
  const hour = conditionsHour != null ? formatHour(getShownConditions().hour) : there.toISOString().slice(11, 16);
  return { place: place.name, day: there.toISOString().slice(0, 10), facts: [`${there.getUTCDate()} ${months[there.getUTCMonth()]} ${there.getUTCFullYear()}`, hour, resolveAircraft(aircraftId).name] };
}

/** How wide a line gets, u, near enough to look for a place for it. */
const wide = (text, size) => 0.4 * size * text.length;
/** The first of the spots [x, y, w, h] that the aircraft leaves free, else the one it covers least. boxes: where it stands meanwhile, [left, top, right, bottom] in u. */
export function freest(spots, boxes) {
  const over = (a, b, c, d) => Math.max(0, Math.min(b, d + ROOM) - Math.max(a, c - ROOM));
  let best = null;
  for (const spot of spots) {
    const [x, y, w, h] = spot;
    const covered = Math.max(0, ...boxes.map(([l, t, r, b]) => (over(x, x + w, l, r) * over(y, y + h, t, b)) / (w * h)));
    if (!best || covered < best.covered - 0.02) best = { spot, covered };
  }
  return best.spot;
}

/**
 * What the short film says: over its first piece where, when and in what; over the last one what the pilot did, a
 * figure on each beat; then the dark, and one word. The words stand where the aircraft does not: boxAt(i, t) tells
 * where it is in piece i at the moment t of the flight, half heights from the middle (director.js). Every card is
 * painted once and used twice, over the running film (FilmCards.jsx) and in the file of it (clip.js), so that both
 * are the same picture. A card: { x, y, w, h } u; { from, to, rise, fall } s of the film; paint.
 */
export class FilmWords {
  constructor(reel, boxAt = () => null) {
    const { place, day, facts } = headOf(reel.opening);
    const { figures } = reel;
    const beat = BAR / 4;
    const last = reel.parts.length - 1;
    const end = reel.parts[last];
    /** The aircraft in a piece while its words stand. */
    const boxes = (i, from, to) => [0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => boxAt(i, reel.moment(from + f * (to - from)))).filter(Boolean)
      .map(([l, b, r, t]) => [960 + 540 * l, 540 - 540 * t, 960 + 540 * r, 540 - 540 * b]);
    this.end = reel.end;
    this.place = place;
    this.day = day; // where it was flown, for the name of the file
    this.text = [place, ...facts, ...figures.map((f) => [f.before, f.value, f.after, f.label].filter(Boolean).join(' '))].join(', ');

    const first = { from: beat, to: reel.parts[1].from - 0.3, rise: 0.5, fall: 0.45 };
    const w = Math.max(wide(place, 76), wide(facts.join('    '), 28));
    const right = 1920 - EDGE - w;
    const at = freest([[EDGE, LOW, w, 124], [right, LOW, w, 124], [EDGE, TOP, w, 124], [right, TOP, w, 124]], boxes(0, first.from, first.to));
    const flip = at[0] !== EDGE; // set against the other edge
    const pieces = facts.map((text, i) => ({ text, font: i === 1 ? RUN : WORDS }));

    const says = { from: end.from + beat, to: reel.end - 0.35, rise: 0.22, fall: 0.7 };
    const row = [320 * figures.length, 124];
    const column = [300, 146 * figures.length];
    const far = 1920 - EDGE;
    const [fx, fy, , fh] = freest([[EDGE, LOW, ...row], [far - row[0], LOW, ...row], [EDGE, LOW + 124 - column[1], ...column], [far - column[0], LOW + 124 - column[1], ...column], [EDGE, TOP, ...row], [far - row[0], TOP, ...row]], boxes(last, says.from, says.to));
    const stacked = fh > row[1];

    this.cards = [
      { x: flip ? 1920 - EDGE - 1400 + 24 : EDGE - 24, y: at[1] - 34, w: 1400, h: 178, ...first, paint({ put, width }) {
        const x = flip ? 1376 : 24;
        put(place, x, 98, 76, { spacing: -0.012, align: flip ? 'right' : 'left' });
        let along = flip ? x - pieces.reduce((sum, p, i) => sum + width(p.text, 28, p.font) + (i ? 26 : 0), 0) : x;
        for (const { text, font } of pieces) along += put(text, along, 140, 28, { font }) + 26;
      } },
      ...figures.map((f, i) => ({ ...says, x: fx - 24 + (stacked ? 0 : 320 * i), y: fy - 34 + (stacked ? 146 * i : 0), w: 340, h: 178, from: says.from + i * beat, paint({ put }) {
        let x = 24;
        if (f.before) x += put(f.before, x, 98, 34) + 10;
        x += put(f.value, x, 98, 62, { font: RUN }) + 10;
        if (f.after) put(f.after, x, 98, 34);
        put(f.label, 24, 138, 26);
      } })),
      { x: 660, y: 470, w: 600, h: 160, from: reel.end + 0.2, to: reel.sec - 0.1, rise: 0.9, fall: 0.6, paint({ put }) { put('Skyloom', 300, 108, 104, { spacing: -0.01, align: 'center' }); } },
    ];
    this.pressed = { px: 0, all: [] };
    this.ready = Promise.all([globalThis.document?.fonts?.load(`700 60px ${WORDS}`, 'Aé'), globalThis.document?.fonts?.load(`700 60px ${RUN}`, '0')]).catch(() => {});
  }
  /** How much of a card is there at a moment of the film, and how dark it is behind them. */
  alpha({ from, to, rise, fall }, t) { return smooth(from, from + rise, t) * smooth(to, to - fall, t); }
  dark(t) { return smooth(this.end - DARK[0], this.end + DARK[1], t); }
  /** The cards as canvases, px pixels to a u. */
  press(px) {
    if (this.pressed.px !== px) this.pressed = { px, all: this.cards.map((c) => print(c, px)) };
    return this.pressed.all;
  }
  /** Into a picture of the film. */
  draw(g, width, height, t) {
    const dark = this.dark(t);
    if (dark > 0) {
      g.globalAlpha = dark;
      g.fillStyle = '#000';
      g.fillRect(0, 0, width, height);
    }
    const px = height / 1080;
    const left = width / 2 - 960 * px;
    this.press(px).forEach((canvas, i) => {
      const a = this.alpha(this.cards[i], t);
      if (a <= 0) return;
      g.globalAlpha = a;
      g.drawImage(canvas, Math.round(left + this.cards[i].x * px), Math.round(this.cards[i].y * px));
    });
    g.globalAlpha = 1;
  }
}

function print({ w, h, paint }, px) {
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const g = canvas.getContext('2d');
  const face = (size, font) => { g.font = `700 ${size * px}px ${font}`; };
  /** put writes one line with its shade and returns how wide it is, in u. */
  paint({
    width(text, size, font) {
      face(size, font);
      return g.measureText(text).width / px;
    },
    put(text, x, y, size, { font = WORDS, spacing = 0, align = 'left' } = {}) {
      face(size, font);
      Object.assign(g, { letterSpacing: `${spacing * size * px}px`, textAlign: align, textBaseline: 'alphabetic' });
      const far = 2 * canvas.width; // the letters fall outside, their shade inside
      for (const [blur, alpha] of SHADE) {
        Object.assign(g, { shadowColor: `rgb(9 12 14 / ${alpha})`, shadowBlur: blur * px, shadowOffsetX: far, fillStyle: '#000' });
        g.fillText(text, x * px - far, y * px);
      }
      Object.assign(g, { shadowColor: 'transparent', shadowBlur: 0, shadowOffsetX: 0, fillStyle: PAINT });
      g.fillText(text, x * px, y * px);
      const { width } = g.measureText(text);
      g.letterSpacing = '0px';
      return width / px;
    },
  });
  return canvas;
}
