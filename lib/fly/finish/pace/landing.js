
/**
 * New ground lands one family of tiles a picture.
 *
 * Four children take their parent's place together: four meshes, their materials and programs, an airport's level, and houses
 * and roads that settle on them. What the net brings comes in clumps, and two or three families between two pictures made the
 * second one late. Behind the curtain nobody waits for a turn.
 */
export class Landing {
  constructor() { this.queue = []; this.free = true; this.stats = { turns: 0, most: 0 }; }

  /** For three-tile, before it puts new tiles into the world: nothing, or a promise to wait for. */
  turn = () => {
    if (this.free) return undefined;
    return new Promise((go) => { this.queue.push(go); this.stats.most = Math.max(this.stats.most, this.queue.length); });
  };

  /** Once a picture. covered: nobody sees a long one. */
  frame(covered) {
    this.free = covered;
    for (let n = covered ? Infinity : this.queue.length > 12 ? 2 : 1; n > 0 && this.queue.length; n--) { this.queue.shift()(); this.stats.turns++; }
  }

  dispose() { this.free = true; for (const go of this.queue.splice(0)) go(); }
}
