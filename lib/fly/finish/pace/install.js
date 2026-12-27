import { graphicsReviewOn } from '../../satellite-visuals';
import { FINISH_PACE_CFG, FINISH_PACE_ON } from '../../finish-line.js';
import { After } from './after.js';
import { installFades } from './ground-twin.js';
import { Landing } from './landing.js';
import { installLinks } from './links.js';
import { installNoColour } from './no-colour.js';
import { quiet } from './quiet.js';
import { installRanges } from './ranges.js';
import { Room } from './room.js';
import { installScene } from './scene.js';
import { installSubmit } from './submit.js';

/**
 * For review `window.__flyPace` holds the parts, each with `on` and `stats`:
 * scripts/finish/pace.cjs --toggle=submit+scene turns them off and on within one page.
 */
const show = (name, part) => { if (graphicsReviewOn() && part) (window.__flyPace ??= {})[name] = part; return part; };

/** What can wait leaves a full picture alone (mounts.jsx). Off until it has been measured over new land on a quiet PC. */
export const paceRoom = FINISH_PACE_CFG.room === true ? show('room', new Room()) : null;

/** New ground lands one family of tiles a picture (mounts.jsx tells it when one begins). */
export const landing = show('landing', new Landing());

/** Layers that bring land have their turn after the picture, not before it (use-after.js). */
export const after = FINISH_PACE_ON ? show('after', new After()) : null;

/** Before the first material compiles (FlyCanvas onCreated). */
export function installPace(renderer) {
  show('quiet', quiet);
  renderer.__flyLinks = show('links', installLinks(renderer, graphicsReviewOn()));
  installFades(renderer);
  installNoColour(renderer);
  if (FINISH_PACE_CFG.ranges === true) show('ranges', installRanges(renderer)); // off until it has been measured and compared on the card
  if (FINISH_PACE_CFG.submit !== false) show('submit', installSubmit(renderer, graphicsReviewOn()));
}

/** Once the scene stands (components/fly/finish/pace/mounts.jsx). Returns its remover. */
export function installPaceScene(renderer, scene) {
  if (FINISH_PACE_CFG.scene === false) return undefined;
  return show('scene', installScene(renderer, scene)).dispose;
}
