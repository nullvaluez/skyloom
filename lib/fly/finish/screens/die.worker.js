/** Strikes the dies of medals beside the page: { id, ...what strike() takes } in, { id, pixels } out. */
import '../pace/give-back.js';
import { strike } from './die.js';

const letters = new FontFace('Barlow Condensed', 'url(/fonts/barlow-condensed-latin-700-normal.woff2)', { weight: '700' }).load().then((font) => self.fonts.add(font), () => {});
self.onmessage = async ({ data: { id, ...what } }) => {
  await letters;
  const pixels = strike(what);
  self.postMessage({ id, pixels }, [pixels.buffer]);
};
