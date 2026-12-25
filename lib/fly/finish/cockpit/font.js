/**
 * The cockpit's own lettering: one stroke per line, like an engraver's pantograph or a HUD tube.
 * Units: capitals 6 high and 4 wide, baseline y = 0. '!' keeps a corner sharp, the others are rounded.
 * One distance-field atlas serves placards, displays and HUD. Pure: pack.mjs uses it in Node too.
 */
const SOURCE = {
'0':'0 0|4 0|4 6|0 6|z','1':'.9 4.9!|2.2 6!|2.2 0','2':'0 4.7|0 6|4 6|4 3.4|0 0!|4 0','3':'0 5|0 6|3.8 6|3.8 3.2|1.5 3.2;1.5 3.2|4 3.2|4 0|0 0|0 1',
'4':'3 0|3 6!|0 1.7!|4.2 1.7','5':'3.8 6|.35 6!|.1 3.1!|.5 3.75|4 3.75|4 0|0 0|0 1','6':'3.8 5.1|3.8 6|0 6|0 0|4 0|4 3.6|0 3.6|0 2.2','7':'0 6|4 6!|1.5 0',
'8':'.25 3.2|3.75 3.2|3.75 6|.25 6|z;0 0|4 0|4 3.2|0 3.2|z','9':'.2 .9|.2 0|4 0|4 6|0 6|0 2.4|4 2.4|4 3.8',
A:'0 0|2 6!|4 0;.7 1.9|3.3 1.9',B:'0 3.2!|0 6!|3.7 6|3.7 3.2|0 3.2!|4 3.2|4 0|0 0!|0 3.2',C:'4 4.7|4 6|0 6|0 0|4 0|4 1.3',D:'0 0!|0 6!|4 6|4 0|0 0!|0 1',
E:'4 6|0 6!|0 0!|4 0;0 3.1|3.2 3.1',F:'4 6|0 6!|0 0;0 3.1|3.2 3.1',G:'4 4.7|4 6|0 6|0 0|4 0|4 2.8!|2.2 2.8',H:'0 0|0 6;4 0|4 6;0 3.1|4 3.1',I:'2 0|2 6',J:'3.6 6|3.6 0|0 0|0 1.6',
K:'0 0|0 6;4 6|0 2.3;1.4 3.6|4 0',L:'0 6|0 0!|3.8 0',M:'0 0|0 6!|2.1 2.4!|4.2 6!|4.2 0',N:'0 0|0 6!|4 0!|4 6',O:'0 0|4 0|4 6|0 6|z',P:'0 0|0 6!|4 6|4 2.8|0 2.8',
Q:'0 0|4 0|4 6|0 6|z;2.4 1.7|4.3 -.4',R:'0 0|0 6!|4 6|4 2.9|0 2.9;2 2.9|4 0',S:'4 4.9|4 6|0 6|0 3.1|4 3.1|4 0|0 0|0 1.1',T:'0 6|4 6;2 6|2 0',U:'0 6|0 0|4 0|4 6',V:'0 6|2 0!|4 6',
W:'0 6|1 0!|2.2 4!|3.4 0!|4.4 6',X:'0 0|4 6;0 6|4 0',Y:'0 6|2 3!|4 6;2 3|2 0',Z:'0 6|4 6!|0 0!|4 0','.':'.4 .1|.4 0',',':'.6 .3|.2 -1','-':'.6 3|3.4 3','+':'.4 3|3.6 3;2 1.4|2 4.6','/':'0 0|4 6',
':':'.4 1|.4 1.1;.4 4|.4 4.1','%':'0 0|4 6;0 4.4|1.6 4.4|1.6 6|0 6|z;2.4 0|4 0|4 1.6|2.4 1.6|z','°':'0 4.3|1.7 4.3|1.7 6|0 6|z','<':'3.6 5.4|.6 3!|3.6 .6','>':'.4 5.4|3.4 3!|.4 .6','(':'1.5 6.4|.3 4.4|.3 1.6|1.5 -.4',')':'.3 6.4|1.5 4.4|1.5 1.6|.3 -.4',
};
const ADVANCE = { I: 4, 1: 4, '.': 1.2, ',': 1.2, ':': 1.2, '°': 2.3, '(': 2, ')': 2, M: 4.2, W: 4.4, ' ': 3.4 };
export const TRACK = 1.7;

function fillet(points, closed, radius = 1.35) {
  const n = points.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const b = points[i];
    const a = points[(i - 1 + n) % n];
    const c = points[(i + 1) % n];
    if ((!closed && (i === 0 || i === n - 1)) || b.sharp) {
      out.push([b.x, b.y]);
      continue;
    }
    const la = Math.hypot(a.x - b.x, a.y - b.y);
    const lc = Math.hypot(c.x - b.x, c.y - b.y);
    const k = Math.min(radius, la / 2, lc / 2);
    const s = [b.x + ((a.x - b.x) / la) * k, b.y + ((a.y - b.y) / la) * k];
    const e = [b.x + ((c.x - b.x) / lc) * k, b.y + ((c.y - b.y) / lc) * k];
    for (let j = 0; j <= 6; j++) {
      const t = j / 6;
      const u = 1 - t;
      const q = u * u + 1.6 * u * t + t * t;
      out.push([(u * u * s[0] + 1.6 * u * t * b.x + t * t * e[0]) / q, (u * u * s[1] + 1.6 * u * t * b.y + t * t * e[1]) / q]);
    }
  }
  if (closed) out.push(out[0]);
  return out;
}

const STROKES = Object.fromEntries(Object.entries(SOURCE).map(([ch, text]) => [ch, text.split(';').map((part) => {
  const steps = part.split('|');
  const closed = steps.at(-1) === 'z';
  if (closed) steps.pop();
  return fillet(steps.map((s) => {
    const [x, y] = s.replace('!', '').trim().split(' ').map(Number);
    return { x, y, sharp: s.includes('!') };
  }), closed);
})]));
const ORDER = Object.keys(SOURCE);
/** The lines of one letter, [x, y] in units; for whoever draws them himself (aircraft/near/coat.js). */
export const strokesOf = (ch) => STROKES[ch];

// One cell covers `span` units; distance is stored up to `reach`. Above the strokes stand the printed letters (lettering.py), signed, up to `printReach`.
export const FONT = { cols: 8, rows: 12, strokeRows: 6, cell: 64, x0: -2.3, y0: -1.8, span: 9.6, reach: 2.4, printReach: 1.2 };
export const advance = (ch) => ADVANCE[ch] ?? 4;
export const textUnits = (s) => { let w = -TRACK; for (const c of s) w += advance(c) + TRACK; return Math.max(0, w); };

/** Calls put(cell, x) for every glyph; x in units from the left edge of the text. */
export function layoutText(s, put) {
  let x = 0;
  for (const c of s) {
    const cell = ORDER.indexOf(c);
    if (cell >= 0) put(cell, x, advance(c));
    x += advance(c) + TRACK;
  }
}

/** Unsigned distance to the strokes, one byte a texel: 255 on the line, 0 at `reach` units. Rows run upward. */
export function fontField() {
  const { cols, strokeRows: rows, cell, x0, y0, span, reach } = FONT;
  const w = cols * cell;
  const data = new Uint8Array(w * rows * cell);
  ORDER.forEach((ch, g) => {
    const ox = (g % cols) * cell;
    const oy = Math.floor(g / cols) * cell;
    for (let j = 0; j < cell; j++) {
      for (let i = 0; i < cell; i++) {
        const px = x0 + ((i + 0.5) / cell) * span;
        const py = y0 + ((j + 0.5) / cell) * span;
        let best = reach * reach;
        for (const line of STROKES[ch]) {
          for (let k = 1; k < line.length; k++) {
            const [ax, ay] = line[k - 1];
            const dx = line[k][0] - ax;
            const dy = line[k][1] - ay;
            const l = dx * dx + dy * dy;
            const t = l ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
            best = Math.min(best, (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2);
          }
        }
        data[(oy + j) * w + ox + i] = Math.round(255 * (1 - Math.sqrt(best) / reach));
      }
    }
  });
  return { data, width: w, height: rows * cell };
}
