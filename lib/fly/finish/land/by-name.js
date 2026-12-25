import { sceneIndex } from '../pace/scene.js';

export const shown = (o) => { for (let at = o; at; at = at.parent) if (!at.visible) return false; return true; };

/** Things of a scene that pass a test, found again only after something has come or gone: PACE keeps the list of nodes, nobody walks the tree. */
export class Among {
  constructor(test) { this.test = test; this.list = []; this.version = -1; }
  /** The list as of now. */
  of(scene) {
    const index = sceneIndex(scene);
    if (index && index.version === this.version) return this.list;
    this.version = index?.version ?? -1; this.list.length = 0;
    const look = (o) => { if (this.test(o)) this.list.push(o); };
    if (index) index.nodes.forEach(look); else scene.traverse(look);
    return this.list;
  }
}
