import { findAirportSurface } from './operations-airports.js';
import { parentSurface } from './ridge-flow.js';
import { worldBoxLonLat, boxChangedSince } from './terrain-ground-query.js';

const WORLD = 2*Math.PI*6378137;

// Stems are emitted in spatial order, with the children of a patch contiguous.
// A newly loaded z17 tile affects a small part of a z14 woodland. Keep the
// saved contacts for all the other patches. The bounds include all four
// slope probes. The ground log also covers in-place edits and resets.
export function invalidateForestHeights(chunk, cache, changes, epoch) {
  if (cache.epoch < 0 || epoch < 0 || epoch === cache.epoch ||
      !boxChangedSince(changes, cache.epoch, cache.box)) {
    // A grid revision or tile event without matching log coverage.
    cache.heights.fill(NaN);
    return;
  }
  if (!cache.patches) {
    const stems=chunk.canopy.l0, pad=12*Math.cosh((Math.abs(chunk.cz)+chunk.span/2)/6378137)+1;
    const patches=[];
    for(let i=0;i<cache.heights.length;i+=64) {
      let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity;
      const end=Math.min(i+64,cache.heights.length);
      for(let j=i;j<end;j++){
        const x=stems[j*5], z=stems[j*5+1];
        west=Math.min(west,x);east=Math.max(east,x);
        north=Math.min(north,z);south=Math.max(south,z);
      }
      const box=worldBoxLonLat(chunk.cx+west-pad,chunk.cz+north-pad,chunk.cx+east+pad,chunk.cz+south+pad);
      patches.push({i,end,box});
    }
    cache.patches=patches;
  }
  for(const p of cache.patches) {
    if(boxChangedSince(changes,cache.epoch,p.box)) cache.heights.fill(NaN,p.i,p.end);
  }
}

// A canopy plan asks for five contacts per stem. In a Mercator flight the
// mesh coordinates follow directly from XYZ. Reuse the ground query's triangle
// buckets and bypass repeated geographic round trips and scene graph walks.
// Special providers and unsupported surfaces use the ordinary ground query.
export class ForestSurface {
  constructor(terrain) {
    this.terrain = terrain;
    this.levels = [];
    this.invalidate();
  }
  invalidate() {
    this.dirty = true;
    this.last = null;
  }
  rebuild() {
    this.levels.length = 0;
    this.terrain.forEachLoadedTile(tile => {
      if (tile.z < 12 || !tile.model?.geometry?.index) return;
      const n = 2**tile.z, span = WORLD/n;
      const level = this.levels[tile.z] ??= new Map();
      level.set(tile.y*n+tile.x, { tile, span, x: (tile.x+.5)*span-WORLD/2, z: (tile.y+.5)*span-WORLD/2 });
    });
    this.dirty = false;
  }
  height(x,z) {
    const terrain = this.terrain;
    if (terrain._groundProvider || terrain.map?.projection?.ID !== '3857') return NaN;
    if (this.dirty) this.rebuild();
    let leaf = this.last;
    if (!leaf || Math.abs(x-leaf.x)>=leaf.span*.5 || Math.abs(z-leaf.z)>=leaf.span*.5) {
      leaf = null;
      for (let i=this.levels.length-1; i>=12; i--) {
        const level = this.levels[i];
        if (!level) continue;
        const n = 2**i;
        const tx = (x/WORLD+.5)*n, ty = (z/WORLD+.5)*n;
        if (Number.isInteger(tx) || Number.isInteger(ty)) return NaN;
        leaf = level.get(Math.floor(ty)*n+Math.floor(tx));
        if (leaf) break;
      }
      this.last = leaf;
    }
    const g = leaf?.tile.model?.geometry;
    if (!g?.index || !leaf.tile.parent || !g.attributes.position) return NaN;
    if (g !== leaf.geo || leaf.version !== g.attributes.position.version || leaf.iv !== g.index.version) {
      leaf.geo = g;
      leaf.version = g.attributes.position.version;
      leaf.iv = g.index.version;
      leaf.sample = parentSurface(g);
    }
    const surface = findAirportSurface(x,z);
    if (surface) return surface.height;
    return leaf.sample ? leaf.sample((x-leaf.x)/leaf.span,(leaf.z-z)/leaf.span) : NaN;
  }
}
