import { softer } from '../homes/roof-look.js';
import { MARK, PORCH, WALL } from '../homes/row.js';

/** What somebody knows of a home (known.js), as the numbers a home is drawn with: homes/styles.js and plan.js ask here before they throw their dice. Pure. */
const STUFF = { siding: WALL.siding, brick: WALL.brick, stone: WALL.stone, stucco: WALL.render, render: WALL.render, boards: WALL.boards, shakes: WALL.shingle, shingle: WALL.shingle, timber: WALL.timber, concrete: WALL.concrete };
const DOORS = [['red', /red/], ['black', /black|dark$|^dark/], ['blue', /blue/], ['green', /green/], ['brown', /brown|wood/], ['white', /white|cream/], ['grey', /gr[ae]y|slate/]]; // in the order of hDoorPaint (homes/house-shader.js)
/** Shutters of homes/house-shader.js, as light they give back. */
const SHUTTERS = [[0.05, 0.051, 0.053], [0.044, 0.072, 0.054], [0.13, 0.042, 0.042], [0.046, 0.06, 0.096], [0.1, 0.1, 0.1], [0.075, 0.045, 0.028]];
const byte = (v) => Number.isFinite(v) && v >= 0 && v <= 255, colour = (c) => (Array.isArray(c) && c.length === 3 && c.every(byte) ? c : null), light = (v) => (v / 255) ** 2.2;

/** A colour under an even sky as a paint. There a white door frame has the light of white paint, so it is nearly the paint itself; but in the full sun of the game a wall that gives back half is white, so what is lighter than a third comes nearer to it, and a colour grows stronger than on any photograph (the last pass draws lit colours 1.7 times as far apart), so two fifths of it stay out: a brick photographed as 140 74 58 lies among the game's own bricks then, not beside them as an orange one. */
export const paintOf = (rgb) => softer(rgb, 0.6).map((v) => { const l = light(v); return Math.round(255 * (l < 0.33 ? l : 0.33 + (l - 0.33) * 0.72) ** (1 / 2.2)); });

/** The porch as somebody on the street would call it. */
const PORCHES = [[/along|wide|whole/, PORCH.wide], [/portico|gable|small/, PORCH.portico], [/recess|stoop|none/, PORCH.stoop]];
/** How bright a drive is on a photograph, by what it is made of. */
const DRIVES = { concrete: 194, asphalt: 92, gravel: 160 };
/** The same on a whole step of the 31 a paint is packed in (homes/paint.js): between two of them red goes up where green and blue go down, and grey concrete turns mauve. */
export const evenDrive = (bright) => (Math.round((bright / 255) * 31) * 255) / 31;

/** Everything of an entry that can be read, or null: { storeys, hip, pitch, doors, side: 1 on the right, sideways: the garage has its doors in the end wall there, court: in the wall towards the house, dormers, porch: PORCH, front: [east, south], drive: how bright, wear(o): puts its paints on a dressed home }. */
export function readFact(f) {
  if (!f || typeof f !== 'object') return null;
  const [stuff, ...rgb] = Array.isArray(f.wall) ? f.wall : [], wall = STUFF[stuff], paint = colour(rgb), roof = colour(f.roof?.colour), pitch = Number(f.roof?.pitch), look = (Number(f.front) * Math.PI) / 180, side = { left: -1, right: 1 }[f.garage?.side] ?? null, doors = Math.min(3, Math.floor(Number(f.garage?.doors)) || 0) || null;
  const door = DOORS.findIndex(([, r]) => r.test(String(f.door ?? '').toLowerCase())), shade = colour(f.shutters)?.map(light), near = (c) => Math.hypot(...c.map((v, i) => Math.sqrt(v) - Math.sqrt(shade[i])));
  return {
    storeys: f.storeys > 0 && f.storeys < 5 ? Number(f.storeys) : null, hip: { hip: true, gable: false }[f.roof?.form] ?? null, pitch: pitch > 0.05 && pitch < 1.6 ? pitch : null, doors, side, sideways: f.garage?.looks === 'side', court: f.garage?.looks === 'court', dormers: Math.min(3, Math.floor(Number(f.dormers)) || 0), porch: PORCHES.find(([r]) => r.test(String(f.porch ?? '').toLowerCase()))?.[1] ?? null, drive: DRIVES[f.drive] ?? null, front: Number.isFinite(look) ? [Math.sin(look), -Math.cos(look)] : null,
    wear(o) {
      if (wall !== undefined) { o.wall = o.wall2 = wall; o.marks &= ~(MARK.frontOnly | MARK.foot | MARK.bay); } // a second stuff on a part of the front is no whole front of it
      if (paint) o.paint = o.paint2 = paintOf(paint);
      if (f.trim) o.trim = /white/.test(f.trim) ? 0 : 1;
      if (door >= 0) o.door = door;
      if (f.shutters === false) o.marks &= ~MARK.shutters; else if (shade) { o.marks |= MARK.shutters; o.shutter = SHUTTERS.reduce((a, b, i) => (near(b) < near(SHUTTERS[a]) ? i : a), 0); }
      if (roof) o.roofRgb = softer(roof, 0.55);
    },
  };
}
