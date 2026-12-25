import { graphicsReviewOn } from '../../satellite-visuals.js';

/**
 * What somebody has judged in the running game. The rest is drawn on review pages only (?graphicsReview=1), until its
 * films have been looked at: then it gets a true here.
 */
const SEEN = {
  touch: true, // smoke, rubber, dust, spray, sparks, splash, breath of engines (touch.js)
  landings: false, // tyre smoke of live traffic
  tatters: false, // rags of cloud
  murk: true, // light of burner and strobes in cloud
  skim: false, // leaves and snow behind a low pass over a wood
  birds: false,
  front: true, // the shock front on the ground
  rime: false,
  static: false,
  crash: false, // the burst of an impact
};
export const shows = (name) => SEEN[name] || graphicsReviewOn();
