import { arched, medals } from '../arches.mjs';

/**
 * Six bridges of the Thames. Place, bearing, length and width: the map's outlines; water and banks: the game's terrain. Spans, kind
 * and colours: each bridge's article in Wikipedia. Westminster 1862: seven iron arches, 250 by 26 m, green as the benches of the Commons;
 * Lambeth 1932: five, red as those of the Lords; Vauxhall 1906: five of steel; Blackfriars 1869: five of wrought iron on columns of red
 * granite; Waterloo 1945: five flat arcs of concrete, 250 ft each; London Bridge 1973: three spans of 260, 340 and 260 ft.
 * ends, mid: the road above the water.
 */
const GRANITE = { sheet: 'granite', tint: '#b9b4aa' }, PORTLAND = { sheet: 'limestone', tint: '#dcdad2' }, GILT = { sheet: 'metal', tint: '#d8a83c', metal: 1, rough: 0.9, lit: 0.4 };
const BRIDGES = {
  westminster: { spans: [28.9, 31.6, 35, 36.6, 35, 31.6, 28.9], pier: 3.2, wide: 26, ends: [5.4, 5.2], mid: 8.4, kind: 'iron', paint: '#4f8468', spring: 1.2, thick: 1.0, stone: GRANITE, lanes: 4, walk: 5, lamps: 32, extra: medals(1.1, GILT) },
  lambeth: { spans: [38, 45.4, 50.3, 45.4, 38], pier: 4.6, wide: 20, ends: [5, 4.6], mid: 9, kind: 'iron', paint: '#b5483f', spring: 1.6, thick: 1.0, stone: GRANITE, lanes: 4, walk: 3 },
  vauxhall: { spans: [39.7, 44, 45.6, 44, 39.7], pier: 5, wide: 24.4, ends: [5.2, 5.4], mid: 9.2, kind: 'iron', paint: '#c96a3c', spring: 1.6, thick: 1.0, stone: GRANITE, lanes: 6, walk: 3.4 },
  blackfriars: { spans: [47.2, 53.3, 56.4, 53.3, 47.2], pier: 5.4, wide: 32, ends: [5.8, 5.6], mid: 9.6, kind: 'iron', paint: '#b84a3f', spring: 1.6, thick: 1.1, stone: { sheet: 'granite', tint: '#a5786a' }, lanes: 6, walk: 5 },
  waterloo: { spans: [70.5, 72.5, 72.5, 72.5, 70.5], pier: 5, wide: 25, ends: [9.6, 9.6], mid: 10.8, kind: 'girder', paint: '#dbdad3', stone: PORTLAND, lanes: 4, walk: 5, lamps: 36 },
  london: { spans: [79, 104, 79], pier: 6, wide: 32, ends: [8.6, 8.2], mid: 10.6, kind: 'girder', paint: '#cfccc4', stone: GRANITE, lanes: 6, walk: 6, lamps: 34 },
};
export default function build(k, site) {
  const { ends, mid, ...s } = BRIDGES[site.id.replace('thames-', '')], L = s.spans.reduce((a, b) => a + b, 0) + s.pier * (s.spans.length - 1);
  arched(k, { ...s, deck: [[-L / 2 - 14, ends[0]], [-L / 4, (ends[0] + 3 * mid) / 4], [L / 4, (ends[1] + 3 * mid) / 4], [L / 2 + 14, ends[1]]] });
}
