import { Vector3, Vector4 } from 'three';
import { LABELS, TRAFFIC, WARP } from '../../fly-constants.js';
import { M_TO_FT } from '../../coords.js';
import { airDrop } from '../../toy-world/world-bend.js';
import { useFlyStore } from '@/stores/fly-store';
import { CONCRETE } from './hud-batch.js';
import { thousands } from './hud-layout.js';

/**
 * Live aircraft on the flight view: a small open triangle for each, names for the few that matter, brackets
 * and a leader line for the one being tracked; and picking them with the pointer.
 */
const MAX_TRIANGLES = 22;
const MAX_NAMES = 8;
const NEAR_M = 5 * 1852;
const FAR_M = 26 * 1852;
const CONE = Math.cos((12 * Math.PI) / 180);
const clip = new Vector4();
const ray = new Vector3();
const forward = new Vector3();
const probe = new Vector3();

export const miles = (m) => { const nm = m / 1852; return nm < 10 ? nm.toFixed(1) : String(Math.round(nm)); };
export const callsign = (t) => t.meta?.flight?.trim() || t.meta?.r || t.hex?.toUpperCase() || '';

/** Screen place of a point relative to the anchor; `behind` keeps the true side for a point behind the eye. */
export function projectPoint(x, y, z, camera, w, h, out = {}) {
  clip.set(x, y, z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
  const k = 1 / Math.max(1e-3, Math.abs(clip.w));
  out.behind = clip.w <= 0;
  out.x = (clip.x * k * 0.5 + 0.5) * w;
  out.y = (0.5 - clip.y * k * 0.5) * h;
  out.angle = Math.atan2(-clip.y, out.behind && Math.abs(clip.x) < 1e-3 ? -1 : clip.x);
  return out;
}

export class Labels {
  constructor(runtime) {
    this.runtime = runtime;
    this.hits = [];
    this.marks = []; // triangles drawn this frame
    this.cursor = { x: -1, y: -1, on: false };
    this.press = null;
    this.los = 0;
    this.names = new Map(); // hex -> 0..1, names fade in and out
    this.live = false; // set by the rig: the flight view is up
  }

  /** Pointer picking. The HUD is in the canvas, so listen on the window and leave real controls alone. */
  attach() {
    const { cursor } = this;
    const control = (e) => e.target?.closest?.('[data-zone],[data-overlay],[data-sk-screen],button,a,input');
    const open = () => {
      const s = useFlyStore.getState();
      return this.live && s.phase === 'flying' && !s.atlasOpen && !s.hangarOpen && !s.logbookOpen && s.cameraMode !== 'photo';
    };
    const at = (x, y, reach) => {
      let best = null;
      let bestD = reach;
      for (const t of this.hits) {
        const d = t.rect && x > t.rect[0] && x < t.rect[2] && y > t.rect[1] && y < t.rect[3] ? 0 : Math.hypot(t.sx - x, t.sy - y) * (t.hex === this.runtime.hoverHex ? 0.7 : 1);
        if (d < bestD) { bestD = d; best = t.hex; }
      }
      return best;
    };
    this.at = at;
    const on = {
      pointermove: (e) => {
        if (this.press && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) > 6) this.press = null;
        cursor.on = !control(e);
        cursor.x = e.clientX;
        cursor.y = e.clientY;
      },
      pointerdown: (e) => {
        const hex = e.button === 0 && open() && !control(e) ? at(e.clientX, e.clientY, WARP.hoverRadiusPx) : null;
        this.press = hex ? { hex, id: e.pointerId, x: e.clientX, y: e.clientY } : null;
      },
      pointerup: (e) => {
        const p = this.press;
        this.press = null;
        if (p && p.id === e.pointerId && open()) useFlyStore.getState().setInspectHex(p.hex);
      },
      pointercancel: () => { this.press = null; },
      blur: () => { this.press = null; },
    };
    for (const [type, fn] of Object.entries(on)) window.addEventListener(type, fn);
    return () => {
      for (const [type, fn] of Object.entries(on)) window.removeEventListener(type, fn);
      this.runtime.hoverHex = null;
    };
  }

  /** One terrain sight line a frame, round robin, so the raycasts never bunch up. */
  sight(items) {
    const { engine, flight } = this.runtime;
    const t = items[this.los++ % items.length];
    if (!t || !engine) return;
    t._losDim = false;
    if (t.distM < LABELS.occlusionMinDistM) return;
    for (const f of [0.45, 0.75]) {
      probe.set(flight.pos.x + (t.rx - flight.pos.x) * f, flight.pos.y + (t.ry - flight.pos.y) * f, flight.pos.z + (t.rz - flight.pos.z) * f);
      const g = engine.worldToGeo(probe);
      const e = engine.getElevationAt(g.x, g.y);
      if (e != null && probe.y < e - LABELS.occlusionMarginM) { t._losDim = true; return; }
    }
  }

  place(t, camera, w, h) {
    const { flight, origin } = this.runtime;
    const y = t.ryd - airDrop(Math.hypot(t.rx - flight.pos.x, t.rz - flight.pos.z), t.ryd);
    ray.set(t.rx - origin.anchor.x, y, t.rz - origin.anchor.z);
    const p = projectPoint(ray.x, ray.y, ray.z, camera, w, h, (t._sk ??= {}));
    ray.sub(camera.position).normalize();
    p.ahead = ray.dot(forward);
    return p;
  }

  /** quiet: somebody else is talking. The marks stay, their names wait. */
  draw(h, v, camera, { clear, scale, dt, quiet = false }) {
    const { runtime, hits, cursor } = this;
    const s = v.u * scale;
    const store = useFlyStore.getState();
    const items = runtime.traffic?.getNearest(TRAFFIC.pickPoolSize, runtime.flight.pos) ?? [];
    hits.length = 0;
    this.marks.length = 0;
    camera.getWorldDirection(forward);
    if (items.length) this.sight(items);
    const tracked = store.inspectHex || store.lockedHex;
    let shapes = 0;
    let names = 0;
    const want = [];
    for (const t of items) {
      const fade = t.horizonFade ?? 1;
      if ((t.own || t.distM < LABELS.minDistM) && t.hex !== tracked) continue;
      if (fade <= 0.05 || !Number.isFinite(t.ryd)) continue;
      const p = this.place(t, camera, v.w, v.h);
      if (p.behind || p.x < -40 || p.x > v.w + 40 || p.y < -20 || p.y > v.h + 20) continue;
      const hit = { hex: t.hex, sx: p.x, sy: p.y, rect: null, t };
      hits.push(hit);
      if (t.hex === tracked) continue;
      const near = Math.min(1, Math.max(0, (FAR_M - t.distM) / (0.4 * FAR_M)));
      const alpha = near * fade * (t._losDim ? 0.35 : 1);
      if (alpha < 0.03 || shapes >= MAX_TRIANGLES || clear(p.x, p.y)) continue;
      // Aircraft on one far airfield are one mark, not a heap: the nearest stands for them.
      if (this.marks.some((m) => Math.abs(m.x - p.x) < 20 * s && Math.abs(m.y - p.y) < 16 * s)) continue;
      this.marks.push(p);
      shapes++;
      h.group(`t:${t.hex}`, p.x - 10 * s, p.y - 10 * s, p.x + 10 * s, p.y + 10 * s, true);
      h.tri(p.x, p.y, 15 * s, 13 * s, 2 * s, -Math.PI / 2, { alpha });
      if (names < MAX_NAMES && alpha > 0.4 && (t.hex === runtime.hoverHex || p.ahead > CONE || t.distM < NEAR_M)) {
        names++;
        want.push(hit);
      }
    }
    this.nameTags(h, v, want, s, dt, quiet);
    const target = tracked && items.find((t) => t.hex === tracked);
    if (target) this.target(h, v, target, camera, s, store);
    // Hover: the nearest aircraft in reach of a free cursor.
    runtime.hoverHex = cursor.on && this.live && !store.inspectHex ? this.at?.(cursor.x, cursor.y, WARP.hoverRadiusPx) ?? null : null;
    const hover = runtime.hoverHex && hits.find((q) => q.hex === runtime.hoverHex);
    if (hover) {
      h.group('hover', hover.sx - 20 * s, hover.sy - 20 * s, hover.sx + 20 * s, hover.sy + 20 * s);
      h.bracket(hover.sx, hover.sy, 20 * s, 20 * s, 8 * s, 2.4 * s, {});
    }
  }

  nameTags(h, v, want, s, dt, quiet) {
    const taken = [];
    const keep = new Set();
    for (const hit of want) {
      const { t } = hit;
      const name = callsign(t);
      const w = h.width(name, 21 * s);
      const x0 = hit.sx + 14 * s;
      const y = hit.sy + 6 * s;
      const rect = [x0 - 4 * s, y - 20 * s, x0 + w + 4 * s, y + 8 * s];
      if (taken.some((r) => rect[0] < r[2] && rect[2] > r[0] && rect[1] < r[3] && rect[3] > r[1])) continue;
      const a = Math.min(1, (this.names.get(t.hex) ?? 0) + (quiet && t.hex !== this.runtime.hoverHex ? -dt : dt) / 0.25);
      if (a <= 0) continue;
      taken.push(rect);
      keep.add(t.hex);
      hit.rect = [hit.sx - 10 * s, rect[1], rect[2], rect[3]];
      this.names.set(t.hex, a);
      h.alpha = a;
      h.group(`n:${t.hex}`, ...rect, true);
      h.text(name, x0, y, 21 * s);
      h.alpha = 1;
    }
    for (const hex of this.names.keys()) if (!keep.has(hex)) this.names.delete(hex);
  }

  /** Brackets on the tracked aircraft, a leader to its name; off screen an arrow on a circle. */
  target(h, v, t, camera, s, store) {
    const p = t._sk && this.hits.some((q) => q.hex === t.hex) ? t._sk : this.place(t, camera, v.w, v.h);
    const name = callsign(t);
    const inside = !p.behind && p.x > 40 * s && p.x < v.w - 40 * s && p.y > 40 * s && p.y < v.h - 40 * s;
    if (!inside) {
      const r = 400 * s;
      const x = v.cx + Math.cos(p.angle) * r;
      const y = v.cy + Math.sin(p.angle) * r;
      h.group('target', x - 40 * s, y - 40 * s, x + 40 * s, y + 40 * s, true);
      h.tri(x, y, 22 * s, 20 * s, 0, p.angle, {});
      const tx = x - Math.cos(p.angle) * 44 * s;
      const ty = y - Math.sin(p.angle) * 34 * s;
      h.phrase(`${miles(t.distM)} nm`, tx, ty + 8 * s, 24 * s, { align: 0 });
      return;
    }
    const size = Math.min(150 * s, Math.max(22 * s, (22 / Math.max(60, t.distM)) * v.h / (2 * Math.tan((camera.fov * Math.PI) / 360)) * 1.1));
    const side = p.x > v.cx + v.half * 0.55 ? -1 : 1;
    const ex = p.x + side * (size + 34 * s);
    const ey = p.y - size - 26 * s;
    const info = [`${miles(t.distM)} nm`, `${thousands(Math.round((t.ry * M_TO_FT) / 100) * 100)} ft`, t.meta?.t].filter(Boolean).join('   ');
    const w = Math.max(h.width(name, 30 * s), h.width(info, 22 * s));
    const x0 = side > 0 ? ex : ex - w;
    h.group('target', x0 - 4 * s, ey - 26 * s, x0 + w + 4 * s, ey + 32 * s, true);
    const soft = store.lockState === 'soft' && !store.inspectHex;
    h.bracket(p.x, p.y, size, size, Math.min(size * 0.7, 14 * s), 2.6 * s, soft ? { color: CONCRETE } : {});
    h.line(p.x + side * size, p.y - size, ex - side * 8 * s, ey, 2 * s, soft ? { color: CONCRETE } : {});
    h.text(name, x0, ey + 2 * s, 30 * s);
    h.phrase(info, x0, ey + 27 * s, 22 * s);
    const hit = this.hits.find((q) => q.hex === t.hex);
    if (hit) hit.rect = [x0, ey - 26 * s, x0 + w, ey + 32 * s];
  }
}
