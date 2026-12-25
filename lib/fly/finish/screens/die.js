/**
 * The die of a medal, drawn: red height, green polish, blue the field that an ace has in enamel. Face on the left, back on
 * the right. die.worker.js calls it: drawn beside the flight, its wires stood in the way of the finish for two thirds of a second.
 */
export const SIZE = 1024; // a side of the die
export const FIELD = 0.3; // height of the field
const grey = (h, polish = 0, field = 0) => `rgb(${Math.round(h * 255)},${Math.round(polish * 255)},${Math.round(field * 255)})`;
const TOP = 0.92, FLOOR = 0.16; // what is raised, the groove between field and rim
/** The figures as one wire each, in the proportions of Skyloom Runway, so that the time has the body of the line. */
const WIRE = {
  0: 'M138 50H162A88 88 0 0 1 250 138V562A88 88 0 0 1 162 650H138A88 88 0 0 1 50 562V138A88 88 0 0 1 138 50Z',
  1: 'M75 145L170 50V650',
  2: 'M50 185V138A88 88 0 0 1 138 50H162A88 88 0 0 1 250 138V205L50 650H250',
  3: 'M50 170V138A88 88 0 0 1 138 50H162A88 88 0 0 1 250 138V250A78 78 0 0 1 172 328H125M172 328A78 78 0 0 1 250 406V562A88 88 0 0 1 162 650H138A88 88 0 0 1 50 562V530',
  4: 'M180 50L45 480H262M200 320V650',
  5: 'M245 50H60V282C95 262 125 262 162 262A88 88 0 0 1 250 350V562A88 88 0 0 1 162 650H138A88 88 0 0 1 50 562V530',
  6: 'M250 170V138A88 88 0 0 0 162 50H138A88 88 0 0 0 50 138V562A88 88 0 0 0 138 650H162A88 88 0 0 0 250 562V380A88 88 0 0 0 162 292H138A88 88 0 0 0 50 380',
  7: 'M50 50H250L120 650',
  8: 'M138 50H162A82 82 0 0 1 244 132V246A82 82 0 0 1 162 328H138A82 82 0 0 1 56 246V132A82 82 0 0 1 138 50ZM138 328H162A88 88 0 0 1 250 416V562A88 88 0 0 1 162 650H138A88 88 0 0 1 50 562V416A88 88 0 0 1 138 328Z',
  9: 'M250 320A88 88 0 0 1 162 408H138A88 88 0 0 1 50 320V138A88 88 0 0 1 138 50H162A88 88 0 0 1 250 138V562A88 88 0 0 1 162 650H138A88 88 0 0 1 50 562V530',
  ':': 'M60 225V226M60 475V476', '.': 'M60 650V651', ',': 'M64 640L36 730', '-': 'M60 350H240',
};
const wide = (ch) => (':.,'.includes(ch) ? 176 : 362);

export function strike({ path, gates = [], time = '', name = '', size = SIZE }) {
  const draw = new OffscreenCanvas(size * 2, size), out = new OffscreenCanvas(size * 2, size), soft = { willReadFrequently: true }; // drawn by the processor, not by the card the flight needs
  const c = draw.getContext('2d', soft);
  const side = (at) => c.setTransform(size / 2, 0, 0, size / 2, size / 2 + at * size, size / 2);
  const disc = (r, style) => { c.fillStyle = style; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); };
  /** A round wire: the same stroke again and again, narrower and higher. `line` draws it, lengths in its own units. */
  const bead = (line, w, low = FIELD, top = TOP) => {
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      c.lineWidth = w * (1 - 0.94 * t);
      c.strokeStyle = grey(low + (top - low) * Math.sqrt(1 - (1 - t) ** 3), 1);
      line();
    }
  };
  const along = (points) => () => { c.beginPath(); for (const [x, y] of points) c.lineTo(x, y); c.stroke(); };
  const circle = (x, y, r) => () => { c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); };
  c.lineCap = c.lineJoin = 'round';
  for (const at of [0, 1]) {
    side(at);
    c.fillStyle = grey(FLOOR);
    c.fillRect(-1, -1, 2, 2);
    disc(0.795, grey(FIELD, 0, 1));
    bead(circle(0, 0, 0.963), 0.075, FLOOR, 1);
    bead(circle(0, 0, 0.795), 0.03, FLOOR, 0.86);
  }
  side(0);
  gates.forEach((g, i) => {
    const a = ((i + 0.5) / gates.length) * 2 * Math.PI - Math.PI / 2;
    const w = Math.min(0.046, 2.9 / gates.length), at = (r) => [Math.cos(a) * r, Math.sin(a) * r];
    if (g.missed) { c.fillStyle = grey(0); c.beginPath(); c.arc(...at(0.866), w * 0.42, 0, 7); c.fill(); }
    else bead(along([at(0.84), at(g.clean === false ? 0.856 : 0.896)]), w, FLOOR, 0.84);
  });
  if (path?.length) {
    const [w, h, y] = time ? [0.56, 0.5, -0.19] : [0.62, 0.62, 0];
    const line = path.map(([px, py]) => [px * w, py * h + y]);
    const [a, b] = [line[0], line.at(-1)];
    bead(along(line), 0.056);
    bead(circle(...b, 0.0145), 0.082, FIELD, 1);
    c.fillStyle = grey(FIELD, 0, 1);
    c.beginPath(); c.arc(...a, 0.054, 0, 7); c.fill();
    bead(circle(...a, 0.05), 0.034);
  }
  if (time) {
    const k = 0.232 / 700, all = [...time].reduce((n, ch) => n + wide(ch), 0) - 62;
    let x = -all / 2;
    for (const ch of time) {
      if (WIRE[ch]) {
        c.save();
        c.scale(k, k);
        c.translate(x, 1246);
        const line = new Path2D(WIRE[ch]);
        bead(() => c.stroke(line), 112);
        c.restore();
      }
      x += wide(ch);
    }
  }
  side(1);
  bead(circle(0, 0, 0.5), 0.062);
  c.fillStyle = grey(TOP, 1);
  for (const [w, h] of [[0.05, 0.62], [0.025, 0.8], [0, TOP]]) {
    c.strokeStyle = c.fillStyle = grey(h, 1);
    c.lineWidth = w;
    c.beginPath();
    for (const [x, y] of [[0, -0.37], [0.25, 0.25], [0, 0.12], [-0.25, 0.25]]) c.lineTo(x, y);
    c.closePath();
    c.fill();
    if (w) c.stroke();
  }
  if (name) {
    c.textAlign = 'center';
    c.font = '700 0.135px "Barlow Condensed"';
    const word = name.toUpperCase(), step = 0.106;
    [...word].forEach((ch, i) => {
      const a = (i - (word.length - 1) / 2) * step;
      c.save();
      c.rotate(-a);
      for (const [w, h] of [[0.02, 0.6], [0.009, 0.8], [0, TOP]]) {
        c.strokeStyle = c.fillStyle = grey(h, 1);
        c.lineWidth = w;
        if (w) c.strokeText(ch, 0, 0.71); else c.fillText(ch, 0, 0.71);
      }
      c.restore();
    });
  }
  const o = out.getContext('2d', soft);
  o.filter = `blur(${(1.6 * size) / SIZE}px)`; // the shoulders of what is struck
  o.setTransform(1, 0, 0, -1, 0, size); // a texture begins at the bottom
  o.drawImage(draw, 0, 0);
  return o.getImageData(0, 0, size * 2, size).data;
}
