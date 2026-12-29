import { Frustum, Matrix4 } from 'three';

/**
 * Ground that comes into the picture is drawn in that picture.
 *
 * three-tile hides the tiles outside the view and asks them anew in its walk, twenty times a second: up to three pictures
 * late. And the walk turns back at a tile that is being loaded, so what was hidden below one that is just being folded
 * together stayed hidden until the coarse one had come over the line. After a leap the look swings by forty to eighty
 * degrees in a third of a second: the land had holes, with the houses standing on them.
 *
 * So the hidden ones are written down after every walk, and every picture asks them. Nothing is hidden here and nothing
 * is fetched: that stays with the walk.
 */
const frustum = new Frustum(), matrix = new Matrix4();
const stands = (tile) => tile._model?.parent === tile;

export class InView {
  constructor(map) {
    const { rootTile: root } = map, walk = root.update;
    Object.assign(this, { root, hidden: [], walked: true });
    this.stats = { hidden: 0, shown: 0 };
    root.update = (params) => { this.walked = true; return walk.call(root, params); };
  }

  /** After the map's own update, with the camera it was given. */
  look(camera) {
    const { hidden, stats } = this;
    if (this.walked) { this.walked = false; hidden.length = 0; this.write(this.root); stats.hidden = hidden.length; }
    if (hidden.length === 0) return;
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let n = 0;
    for (const tile of hidden) {
      if (!stands(tile) || tile._model.visible) continue;
      if (!frustum.intersectsBox(tile.BBox)) { hidden[n++] = tile; continue; }
      tile._inFrustum = tile._model.visible = true;
      stats.shown++;
    }
    hidden.length = n;
  }

  write(tile) {
    if (stands(tile) && !tile._model.visible) this.hidden.push(tile);
    for (const child of tile.children) if (child.isTile) this.write(child);
  }
}
