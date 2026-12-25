import { graphicsReviewOn } from '../../satellite-visuals';
import { FINISH_PACE_CFG } from '../../finish-line.js';
import { installFades } from './ground-twin.js';
import { installLinks } from './links.js';
import { installNoColour } from './no-colour.js';
import { installScene } from './scene.js';
import { installSubmit } from './submit.js';

/**
 * For review `window.__flyPace` holds the parts, each with `on` and `stats`:
 * scripts/finish/pace.cjs --toggle=submit+scene turns them off and on within one page.
 */
const show = (name, part) => { if (graphicsReviewOn() && part) (window.__flyPace ??= {})[name] = part; return part; };

/** Before the first material compiles (FlyCanvas onCreated). */
export function installPace(renderer) {
  renderer.__flyLinks = show('links', installLinks(renderer));
  installFades(renderer);
  installNoColour(renderer);
  if (FINISH_PACE_CFG.submit !== false) show('submit', installSubmit(renderer));
}

/** Once the scene stands (components/fly/finish/pace/mounts.jsx). Returns its remover. */
export function installPaceScene(renderer, scene) {
  if (FINISH_PACE_CFG.scene === false) return undefined;
  return show('scene', installScene(renderer, scene)).dispose;
}
