import { arched, medals } from '../arches.mjs';
import { carving, place, shape } from '../figure.mjs';
import { circle, rect } from '../kit.mjs';
import { range, strip } from '../span.mjs';
import { PEGASUS, TAMER } from './pegasus.mjs';

/**
 * The bridges of the Seine in Paris. Place, bearing, length and width: the map's outlines; street and water: the game's terrain,
 * sampled at both ends. Number, width and kind of the arches: each bridge's article in Wikipedia (Alexandre III: one arch of
 * 107.5 m, 1 to 17 high, fifteen ribs, 32 candelabra, four pylons with gilded Fames; Tournelle: 122 by 23 m, one great arch between
 * two small ones, Sainte Genevieve on a pylon of nearly 15 m on the left bank; Bir-Hakeim: 237 by 24.7 m).
 * ends: road above the water at both quays, mid: in the middle. x runs from the first quay of seine-ends (right bank, mostly) over.
 */
const STONE = '#c6baa2', PALE = '#cfc6b3', GOLD = { sheet: 'metal', tint: '#eeb23c', metal: 1.1, rough: 0.8, lit: 0.8 }, CUT = { sheet: 'limestone', tint: '#cfc4ad', lit: 0.12 }, DARK = { sheet: 'metal', tint: '#4d5550', lit: 0.12 };

function alexandre(k, { deck, half }) {
  k.solid('pylons', () => { for (const s of [-1, 1]) for (const t of [-1, 1]) k.at([s * 63, deck(s * 63), t * (half + 1.6)], 0, () => {
    k.use(CUT).box(6, 1.8, 6, [0, 0, 0]).box(4.1, 11.6, 4.1, [0, 1.8, 0], { top: false }).box(6, 1.5, 6, [0, 13.4, 0], { bottom: true }).box(4.8, 1.5, 4.8, [0, 14.9, 0]); if (k.lod > 1) return;
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.use(CUT).lathe([[0.42, 1.8], [0.36, 12.6], [0.52, 13.4]], { sides: k.lod ? 5 : 9, cx: a * 2.35, cz: b * 2.35 });
    k.at([0, 16.4, 0], s > 0 ? 180 : 0, () => place(k.use(GOLD), shape('pegasus', PEGASUS, [-2.1, -0.1, -1.2], [2.3, 5.3, 1.9], 0.09, [4200, 340][k.lod])));
  }); });
  if (k.lod) return; k.use(GOLD); for (const t of [-1, 1]) for (const x of range(-50, 50, 10)) k.at([x, deck(x) - 1.5, t * (half + 0.15)], t > 0 ? 0 : 180, () => k.plate(circle(0.62, 10).map(([a, b]) => [a, -b]), [], 0.3, { back: false }));
}
/** Saint Genevieve and the child on her tall stone before the left bank. */
const tournelle = (k, { bays, half, deck }) => { const x = (bays[1][1] + bays[2][0]) / 2; k.solid('saint', () => { k.use(CUT).box(4.4, deck(x) + 9, 5, [x, -5, half + 2.4], { top: false }).box(3.2, 10.6, 3.2, [x, deck(x) + 4, half + 2.4]); if (k.lod < 2) k.at([x, deck(x) + 14.6, half + 2.4], 0, () => place(k.use(CUT), shape('genevieve', carving([{ at: [0, 0, 0], h: 4.6, arms: [[1, -0.2, 0.7], [-1, -0.2, 0.7]] }, { at: [0, 0, 0.75], h: 2.5 }]), [-1.4, -0.1, -1], [1.4, 4.9, 1.7], 0.14, [900, 160][k.lod]))); }); };
/** Line 6 over the road on its iron columns. */
const metro = (k, { deck, L }) => {
  const up = (x) => deck(x) + 7.6, iron = { sheet: 'steelwork', tint: '#6f7f78', lit: 0.08 }; k.solid('viaduct', () => { k.use(iron); for (const z of [-3.7, 3.7]) for (const x of range(-L / 2 - 8, L / 2 + 8, 12).slice(0, -1)) k.beam([x, up(x) - 0.82, z], [x + 12.2, up(x + 12) - 0.82, z], 0.4, 1.7); k.use({ sheet: 'track', tint: '#808080' }); strip(k, up, -L / 2 - 8, L / 2 + 8, -3.6, 3.6, 0.1, 24, { uv: (p) => [(p[2] + 3.6) / 3.6, p[0] / 3.6] }); k.use({ sheet: 'floorbeams', tint: '#4f5a55' }); strip(k, up, -L / 2 - 8, L / 2 + 8, -3.7, 3.7, -1, 24, { down: true });
    if (k.lod < 2) for (const x of range(-L / 2 - 6, L / 2 + 6, 6.2)) for (const z of [-3.3, 3.3]) k.use(iron).lathe([[0.32, deck(x)], [0.2, deck(x) + 1], [0.17, up(x) - 2.4], [0.5, up(x) - 1.6]], { sides: k.lod ? 4 : 8, cx: x, cz: z }); });
};
/** A steel arch that carries its deck from above, on both sides: reach from the middle, height over the deck. */
const over = (reach, high, paint) => (k, { deck, half }) => k.solid('over', () => { const n = [18, 10, 5][k.lod], y = (x) => deck(0) - 5.5 + (high + 5.5) * (1 - (x / reach) ** 2); for (const z of [-half + 0.3, half - 0.3]) { for (let i = 0; i < n; i++) { const [a, b] = [i, i + 1].map((j) => -reach + (2 * reach * j) / n); k.use({ sheet: 'steelwork', tint: paint, lit: 0.1 }).beam([a, y(a), z], [b, y(b), z], 0.5, 1.1); } if (k.lod < 2) for (const x of range(-reach, reach, 5.5).slice(1, -1)) k.use({ sheet: 'steel', tint: paint, lit: 0.1 }).beam([x, y(x), z], [x, deck(x), z], 0.16); } });
/** The Zouave, up to whose boots the Parisians count the floods. */
const zouave = (k, { bays, half }) => { if (k.lod < 2) k.solid('zouave', () => { const x = (bays[0][1] + bays[1][0]) / 2; k.use(CUT).box(2.6, 6.2, 2.4, [x, -4, half + 1.4]); k.at([x, 2.2, half + 1.5], 0, () => place(k.use(CUT), shape('zouave', carving([{ at: [0, 0, 0], h: 5.2, arms: [[1, 0.1, 0.5], [-1, -0.7, 0.2]] }]), [-1.6, -0.1, -1.2], [1.6, 5.6, 1.4], 0.14, [900, 160][k.lod]))); }); };
const riders = (k, { deck, half, L }) => { if (k.lod < 2) k.solid('riders', () => { for (const s of [-1, 1]) for (const t of [-1, 1]) { const x = s * (L / 2 + 5), z = t * (half - 1.4), y = deck(x); k.use(CUT).box(4.4, 6, 3, [x, y, z]); k.at([x, y + 6, z - 0.4], s > 0 ? 180 : 0, () => place(k.use(CUT), shape('tamer', TAMER, [-2.1, -0.1, -1.2], [2.3, 5.3, 1.9], 0.09, [3200, 300][k.lod]))); } }); };

const five = (w) => [w, w, w, w, w], N = medals(1.5, CUT), EAGLE = medals(1.7, CUT);
const BRIDGES = {
  'bir-hakeim': { spans: [30, 54, 30, 25, 42, 25], pier: 6, wide: 24.7, ends: [7.1, 10.1], mid: 9.4, kind: 'iron', paint: '#6f7f78', thick: 1.7, extra: metro },
  iena: { spans: five(28), pier: 3.7, wide: 35, ends: [10, 9.9], mid: 10.4, nose: 'round', lanes: 6, spring: 3.4, extra: (k, o) => { EAGLE(k, o); riders(k, o); } },
  debilly: { spans: [22, 75, 22], pier: 2.5, wide: 8, ends: [4.6, 8], mid: 9.4, kind: 'girder', paint: '#46554c', lanes: 0, walk: 4, extra: over(37, 7.2, '#46554c') },
  alma: { spans: [40, 108], pier: 5, wide: 42, ends: [7.9, 8.5], mid: 9.2, kind: 'girder', paint: '#8b9490', lanes: 6, walk: 6, extra: zouave },
  invalides: { spans: [34, 36, 36, 34], pier: 4, wide: 18, ends: [7.2, 7.6], mid: 8.9, nose: 'round', spring: 2.2, lanes: 4 },
  alexandre: { spans: [107.5], wide: 40, ends: [7.9, 8], mid: 9.2, kind: 'iron', paint: '#b4bcb0', spring: 1.5, thick: 1.2, stone: { tint: PALE }, lanes: 6, walk: 8, lamps: 13, extra: alexandre },
  concorde: { spans: [25, 28, 31, 28, 25], pier: 3.6, wide: 35, ends: [8.3, 8.3], mid: 9.6, nose: 'round', spring: 3, lanes: 6, walk: 5 },
  senghor: { spans: [106], wide: 15, ends: [6.6, 6.4], mid: 9.6, kind: 'iron', paint: '#55504a', spring: 0.8, thick: 0.9, lanes: 0, walk: 7.5, lamps: 18 },
  royal: { spans: [19.4, 21, 22, 21, 19.4], pier: 4.4, wide: 17, ends: [9, 8.9], mid: 10.4, nose: 'point', spring: 2.4, lanes: 3 },
  carrousel: { spans: [36.2, 42.2, 36.2], pier: 5, wide: 33, ends: [7.6, 7.8], mid: 9.4, nose: 'round', spring: 1.6, stone: { tint: PALE }, lanes: 6, walk: 5 },
  arts: { spans: [19.8, 19.8, 19.8, 19.8, 19.8, 19.8, 19.8], pier: 2.2, wide: 11, ends: [7.3, 7.4], mid: 8.2, kind: 'iron', paint: '#574e45', spring: 4, thick: 0.9, lanes: 0, walk: 5.5, lamps: 20 },
  'neuf-n': { spans: [16.4, 17.5, 18.5, 19.4, 18.5, 17.5, 16.4], pier: 4.5, wide: 21, ends: [9.4, 10.1], mid: 10.6, nose: 'tower', spring: 2.2, thick: 2, lanes: 3, walk: 5 },
  'neuf-s': { spans: [10.5, 13, 15.5, 14, 11.5], pier: 4.4, wide: 21, ends: [9.9, 9.2], mid: 10.4, nose: 'tower', spring: 2.2, thick: 2, lanes: 3, walk: 5 },
  change: { spans: [31, 31, 31], pier: 4.5, wide: 30, ends: [9.2, 8.2], mid: 9.8, nose: 'round', spring: 1.8, lanes: 5, walk: 5, extra: N },
  'notre-dame-bridge': { spans: [20, 60, 20], pier: 3, wide: 20, ends: [9.7, 9.4], mid: 9.9, kind: 'iron', paint: '#63766c', spring: 1.8, thick: 1.3, lanes: 4 },
  arcole: { spans: [76], wide: 20, ends: [7.8, 8], mid: 8.9, kind: 'iron', paint: '#7f8d90', spring: 1.4, thick: 1.1, lanes: 4 },
  michel: { spans: [17.2, 17.2, 17.2], pier: 4, wide: 30, ends: [7.8, 8.2], mid: 8.6, nose: 'round', spring: 1.8, lanes: 6, walk: 5, extra: N },
  petit: { spans: [31.7], wide: 20, ends: [8.8, 8.8], mid: 9.2, spring: 2.4, lanes: 4 },
  archeveche: { spans: [15, 17, 15], pier: 3.5, wide: 17, ends: [7.7, 7], mid: 7.9, nose: 'point', spring: 1.4, lanes: 2, walk: 3.6 },
  'saint-louis': { spans: [60], wide: 16, ends: [8.3, 8.4], mid: 8.7, kind: 'girder', paint: '#8f938f', lanes: 0, walk: 8 },
  philippe: { spans: [30, 32, 30], pier: 4, wide: 15.2, ends: [8, 8], mid: 9.2, nose: 'round', spring: 1.8, lanes: 2, extra: medals(1.2, CUT) },
  marie: { spans: [14, 16.5, 17.9, 16.5, 14], pier: 3.7, wide: 22.6, ends: [9.7, 9.6], mid: 10.3, nose: 'point', spring: 2.6, thick: 1.8, lanes: 3, walk: 4 },
  tournelle: { spans: [17, 73, 17], pier: 5, wide: 23, ends: [9.1, 8.8], mid: 10.2, spring: 1.6, thick: 1.5, stone: { sheet: 'concrete', tint: '#bdb6a6' }, lanes: 4, extra: tournelle },
  'sully-s': { spans: [46, 49, 46], pier: 4, wide: 20, ends: [7.9, 7.9], mid: 8.8, kind: 'iron', paint: '#7b8785', spring: 1.6, lanes: 4 },
  'sully-n': { spans: [16, 42, 16], pier: 4, wide: 20, ends: [8, 8], mid: 8.8, kind: 'iron', paint: '#7b8785', spring: 1.6, lanes: 4 },
  austerlitz: { spans: five(31.5), pier: 4, wide: 30, ends: [9.9, 10.1], mid: 10.1, nose: 'round', spring: 2.8, lanes: 6, walk: 5 },
  'metro-austerlitz': { spans: [136], wide: 8.5, ends: [11.5, 11.5], mid: 11.7, kind: 'girder', paint: '#8d9a94', lanes: 0, walk: 4, lamps: 60, extra: over(70, 14, '#8d9a94') },
};
export default function build(k, site) {
  const { ends, mid, ...s } = BRIDGES[site.id.replace('seine-', '')], L = s.spans.reduce((a, b) => a + b, 0) + (s.pier ?? 0) * (s.spans.length - 1);
  arched(k, { ...s, stone: { tint: STONE, ...s.stone }, deck: [[-L / 2 - 14, ends[0]], [-L / 4, (ends[0] + 3 * mid) / 4], [L / 4, (ends[1] + 3 * mid) / 4], [L / 2 + 14, ends[1]]] });
}
