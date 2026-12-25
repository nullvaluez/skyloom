/**
 * A garland or a lit figure of a town (garlands.js), as the worker writes it: twelve numbers.
 *   slot + place east in the tile, place south; how wide the hall is whose floor it hangs over (m, 0: the ground itself); kind + 8 * colours (or figure)
 *   one end x y z from there (m, z south), how far it sags; the other end, dice. Figures (kind 1 looks at the eye, 2 the way it stands): their foot; look x, width, look z, dice.
 */
export const GARLAND_WORDS = 12;
/** Squares of figures.png, and how many metres each is wide (art/finish/homes/figures.mjs). */
export const FIGURES = { buck: 2.3, doe: 2.3, fawn: 2, sleigh: 2.6, snowman: 3.1, santa: 3.1, stable: 2.8, star: 3.4, angel: 2.2, cane: 1.3, gifts: 1.8, penguin: 2.6, joy: 2.1, peace: 2.1, flake: 1.2, wreath: 1.25, giraffe: 6.4, elephant: 5.2, bear: 4.4, flamingo: 3.4, butterfly: 4.2, dolphin: 5, camel: 4.6, swan: 4 };
/** Rows of eight on the sheet. */
export const SHEET_ROWS = 3;
export const FIGURE = Object.fromEntries(Object.keys(FIGURES).map((k, i) => [k, i]));

/** Writes garlands of one tile, T metres wide, into a list. x, y: metres in the tile; ends as [x, height, z] from there. */
export const garlandsInto = (out, T) => ({
  string: (x, y, a, b, colours, dice, { sag = 0, wide = 0 } = {}) => out.push(x / T, y / T, wide, 8 * colours, a[0], a[1], a[2], sag, b[0], b[1], b[2], dice),
  figure: (x, y, [u, h, v], name, dice, { look = null, size = FIGURES[name] } = {}) => out.push(x / T, y / T, 0, (look ? 2 : 1) + 8 * FIGURE[name], u, h, v, 0, look?.[0] ?? 0, size, look?.[1] ?? 0, dice),
});
