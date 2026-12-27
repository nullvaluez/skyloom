import { BufferGeometry } from 'three';
import { BRIDGE_DRAW, HALF_TILE, buildDecks, groundMoved, hideRibbons } from '../../bridge-decks.js';
import { FINISH_LANDMARKS_ON } from '../../finish-line.js';
import { groundChanges } from '../../terrain-ground-query.js';
import { deckStations } from '../landmarks/outlines.js';

/**
 * The decks of ordinary bridges, road tile by road tile.
 *
 * They were one mesh, and whenever one road tile came or went all decks within nine kilometres were built anew: over the East River seventeen
 * times in forty seconds, each time a dozen pictures two milliseconds dearer and then one by twelve to thirty. A tile keeps its own now. They are
 * built once, nearest tile first, and again only when finer ground has come in under them. Near and far is a matter of how much of the tile is
 * drawn: the high decks stand first in its lists, the low ones, which count from four kilometres on, behind them.
 */
const ONCE_S = 1, SOON_M = 600, GONE_M = 2500, KEEP = 1.08, CELL = 100, ROW = 5; // CELL: metres of the map; wider than half a deck and what is hidden beside it, up to 75 degrees north
const kAt = (z) => Math.cosh(z / 6378137); // metres of the map in one metre
const away = (x0, z0, x1, z1, x, z) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

export class DeckTiles {
  /** engine: the roads; pair: makes a mesh for decks and one for their lights at night, `add` puts them into the scene. */
  constructor(engine, pair, add) {
    Object.assign(this, { engine, pair, add, tiles: new Map(), spare: [], cells: new Map(), dirty: new Set(), job: null, t: -Infinity, ids: 1 });
    this.stats = { builds: 0, ms: 0, worstMs: 0 };
    this.under = (x, z) => {
      const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const l = this.cells.get((gx + a) * 73856093 + (gz + b) * 19349663);
        if (l) for (let i = 0; i < l.length; i += ROW) if ((l[i + 1] - x) ** 2 + (l[i + 2] - z) ** 2 <= l[i + 3] && (l[i] === null || l[i].state > l[i + 4])) return true;
      }
      return false;
    };
    const known = FINISH_LANDMARKS_ON ? deckStations() : []; // the famous ones are always there
    for (let i = 0; i < known.length; i += 3) this._station(null, known[i], known[i + 1], known[i + 2], 0);
  }

  _station(tile, x, z, half, low) {
    const key = Math.floor(x / CELL) * 73856093 + Math.floor(z / CELL) * 19349663, r = half + BRIDGE_DRAW.hideNearM * kAt(z);
    let l = this.cells.get(key); if (!l) this.cells.set(key, (l = []));
    l.push(tile, x, z, r * r, low); tile?.cells.add(key);
  }
  _forget(tile) {
    for (const key of tile.cells) {
      const l = this.cells.get(key); let n = 0;
      for (let i = 0; i < l.length; i += ROW) if (l[i] !== tile) { for (let q = 0; q < ROW; q++) l[n + q] = l[i + q]; n += ROW; }
      if (n) l.length = n; else this.cells.delete(key);
    }
    tile.cells.clear();
  }

  /** The flat lights on the ground of this tile and of those beside it have to be looked through again: its own now. */
  _ribbons(tile) {
    hideRibbons(tile.ch, this.under);
    for (const ch of this.engine.chunks.values()) if (ch !== tile.ch && ch.bridges?.ribbon && Math.max(Math.abs(ch.cx - tile.ch.cx), Math.abs(ch.cz - tile.ch.cz)) < HALF_TILE * 3) this.dirty.add(ch);
  }

  _show(tile, state) {
    if (state === tile.state) return;
    const { v, deck, glow } = tile, much = (all, part) => (state === 2 ? all : state === 1 ? part : 0); tile.state = state;
    for (const [mesh, g, n] of [[deck, v.geometry, much(v.geometry?.index.count, v.tall.index)], [glow, v.glow, much(v.glow?.index.count, v.tall.glow)]]) { mesh.visible = !!g && n > 0; if (g) g.setDrawRange(0, n); }
    this._ribbons(tile);
  }

  _drop(tile) {
    this.tiles.delete(tile.key); if (this.job?.tile === tile) this.job = null;
    if (!tile.v) return;
    tile.state = 0; this._ribbons(tile); this._forget(tile); this._empty(tile); this.spare.push([tile.deck, tile.glow]);
  }
  _empty({ v, deck, glow }) { v.geometry?.dispose(); v.glow?.dispose(); deck.visible = glow.visible = false; deck.geometry = glow.geometry = this.none ??= new BufferGeometry(); }

  /** Once a second: who is there, how far, how much of it is drawn. */
  _survey({ px, pz, maxVerts }) {
    const { engine, tiles } = this, k = kAt(pz), far = ({ cx, cz }) => away(cx - HALF_TILE, cz - HALF_TILE, cx + HALF_TILE, cz + HALF_TILE, px, pz) / k;
    for (const tile of [...tiles.values()]) { const ch = engine.chunks.get(tile.key); if (ch !== tile.ch || ch.state !== 'ready' || ch.bridges !== tile.source || (tile.dist = far(ch)) > BRIDGE_DRAW.maxDistM + GONE_M) this._drop(tile); }
    for (const [key, ch] of engine.chunks) {
      if (ch.state !== 'ready' || !ch.bridges || tiles.has(key)) continue;
      const dist = far(ch); if (dist <= BRIDGE_DRAW.maxDistM + SOON_M) tiles.set(key, { key, ch, source: ch.bridges, dist, state: 0, v: null, deck: null, glow: null, cells: new Set(), epoch: 0, at: -Infinity });
    }
    this.near = [...tiles.values()].sort((a, b) => a.dist - b.dist);
    let sum = 0;
    for (const tile of this.near) { const { v, state } = tile; if (!v) continue;
      const [low, high] = v.boxes.map((b) => away(...b, px, pz) / k), more = (n) => sum + n <= maxVerts || sum === 0; // a box without anything in it is endlessly far away
      let s = low <= BRIDGE_DRAW.nearM * (state === 2 ? KEEP : 1) ? 2 : high <= BRIDGE_DRAW.maxDistM * (state ? KEEP : 1) ? 1 : 0;
      if (s === 2 && !more(v.verts)) s = 1; if (s === 1 && !more(v.tall.verts)) s = 0;
      sum += s === 2 ? v.verts : s === 1 ? v.tall.verts : 0; this._show(tile, s);
      if (tile.ch.mesh && tile.ch._wpRibMesh !== tile.ch.mesh) this.dirty.add(tile.ch); // built anew: its lights are all there again
    }
  }

  /** The next tile to build: the nearest that has none, or whose ground is finer now. */
  _next(t, w) {
    for (const tile of this.near ?? []) {
      if (tile.v && (t - tile.at < (tile.v.held ? 1.5 : tile.dist < BRIDGE_DRAW.nearM ? 4 : 12) || !groundMoved([tile.ch], tile.epoch))) continue;
      if (this.tiles.get(tile.key) !== tile) continue;
      const { cx, cz } = tile.ch; tile.at = t; tile.epoch = groundChanges.epoch(); this.near = this.near.filter((q) => q !== tile);
      return (this.job = { tile, it: buildDecks([tile.ch], w.sample, cx, cz, w.kOf, w.px, w.pz, w.maxVerts, w.side, true) });
    }
    return null;
  }

  _land({ tile }, v) {
    if (tile.v) { this._forget(tile); this._empty(tile); } else [tile.deck, tile.glow] = this.spare.pop() ?? this.add(this.pair());
    const { ch, deck, glow } = tile, pad = ch.mesh?.userData.bendMarginM ?? 0, was = tile.state;
    v.tall ??= { index: 0, glow: 0, drawn: 0, verts: 0 }; tile.v = v; tile.state = -1;
    for (const [mesh, g] of [[deck, v.geometry], [glow, v.glow]]) { if (g) { mesh.geometry = g; g.boundingSphere.radius += pad; } mesh.position.set(ch.cx, 0, ch.cz); }
    for (let i = 0; i < v.drawn.length; i += 3) this._station(tile, v.drawn[i], v.drawn[i + 1], v.drawn[i + 2], i < v.tall.drawn ? 0 : 1);
    this.stats.builds++; this._show(tile, was); // a new one waits for the next look at the distances
    if (!was) this.t = -Infinity;
  }

  /** One turn: at most a millisecond and a half. */
  turn(t, w) {
    const t0 = performance.now(), end = t0 + BRIDGE_DRAW.frameMs;
    if (t - this.t >= ONCE_S) { if (w.held()) return; this.t = t; this._survey(w); }
    do {
      if (this.dirty.size) { const [ch] = this.dirty; this.dirty.delete(ch); hideRibbons(ch, this.under); continue; }
      if (!this.job && !this._next(t, w)) break;
      const r = this.job.it.next(); if (r.done) { const { job } = this; this.job = null; this._land(job, r.value); }
    } while (performance.now() < end);
    const ms = performance.now() - t0; this.stats.ms += ms; this.stats.worstMs = Math.max(this.stats.worstMs, ms);
  }

  dispose() { for (const tile of this.tiles.values()) if (tile.v) this._empty(tile); this.tiles.clear(); this.none?.dispose(); }
}
