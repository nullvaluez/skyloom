// Shared camera math and materials for the Skyloom aircraft preview.
import { Vector3 } from 'three';

// A low walkaround angle leaves room above the fin for the horizon.
// The approach bearing lines up with the apron taxiway and setting sun.
export const VIEW_POSITIONS = {
  quarter: [.88, .265, -1.1],
  front: [0, .185, -1.52],
  side: [1.52, .215, .025],
  rear: [-.42, .255, 1.45],
  canopy: [.34, .245, -.61],
};

export function hangarCameraGoal(view, viewLength, widthPx, heightPx, inspect = false, span = 0) {
  const portrait = widthPx < heightPx;
  const aspect = widthPx / Math.max(heightPx, 1);
  const compact = !portrait && (heightPx <= 610 || widthPx <= 920);
  const available = inspect || portrait ? .94 : compact ? .48 : .65;
  const close = view === 'canopy';
  const room = close ? .52 : Math.max(1, span/viewLength);
  const scale = Math.max(inspect ? .87 : 1, room / (aspect * available));
  const [x,y,z] = VIEW_POSITIONS[view] || VIEW_POSITIONS.quarter;
  const offsetX = inspect ? 0 : widthPx * (portrait ? -.045 : compact ? .19 : .118);
  const offsetY = inspect ? 0 : heightPx * (portrait ? (heightPx < 660 ? .155 : .106) : .046);
  if (view === 'field') {
    const distance = Math.max(86, viewLength * (portrait ? scale * 1.75 : 2.2));
    return {
      position: [distance*.66, distance*.25, -distance*.74],
      target: [-distance*.13, 2, distance*.17],
      offset: [offsetX, offsetY],
    };
  }
  return {
    position: [x*viewLength*scale, viewLength*(y + Math.min(.17,(scale-1)*.072)), z*viewLength*scale],
    target: [0, viewLength*(close ? .154 : .119), close ? -viewLength*.16 : 0],
    offset: [offsetX, offsetY],
  };
}

export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const _a = new Vector3();
const _b = new Vector3();

/**
 * One eased camera move: from a pose to a goal, swinging round the look
 * target on an arc (spherical interpolation of the offset, shortest way
 * round) instead of cutting through the aircraft on a straight line.
 */
export class CameraGlide {
  constructor() {
    this.active = false;
    this.t = 0;
    this.duration = 1;
    this.from = { position: new Vector3(), target: new Vector3() };
    this.to = { position: new Vector3(), target: new Vector3() };
    this._fromS = { r: 0, theta: 0, phi: 0 };
    this._toS = { r: 0, theta: 0, phi: 0 };
  }

  static spherical(position, target, out) {
    _a.subVectors(position, target);
    out.r = Math.max(1e-3, _a.length());
    out.theta = Math.atan2(_a.x, _a.z);
    out.phi = Math.acos(Math.max(-1, Math.min(1, _a.y / out.r)));
    return out;
  }

  start(fromPosition, fromTarget, toPosition, toTarget, { minSec = 0.9, maxSec = 1.5 } = {}) {
    this.from.position.copy(fromPosition);
    this.from.target.copy(fromTarget);
    this.to.position.copy(toPosition);
    this.to.target.copy(toTarget);
    CameraGlide.spherical(this.from.position, this.from.target, this._fromS);
    CameraGlide.spherical(this.to.position, this.to.target, this._toS);
    let d = this._toS.theta - this._fromS.theta;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this._toS.theta = this._fromS.theta + d;
    const swing = Math.min(1, Math.abs(d) / Math.PI + Math.abs(Math.log(this._toS.r / this._fromS.r)) * 0.6);
    this.duration = minSec + (maxSec - minSec) * swing;
    this.t = 0;
    this.active = true;
  }

  stop() {
    this.active = false;
  }

  /** Advance and write the pose; returns true while the move runs. */
  step(dt, position, target) {
    if (!this.active) return false;
    this.t = Math.min(1, this.t + dt / this.duration);
    const k = easeInOutCubic(this.t);
    target.lerpVectors(this.from.target, this.to.target, k);
    const r = this._fromS.r + (this._toS.r - this._fromS.r) * k;
    const theta = this._fromS.theta + (this._toS.theta - this._fromS.theta) * k;
    const phi = this._fromS.phi + (this._toS.phi - this._fromS.phi) * k;
    _b.set(Math.sin(phi) * Math.sin(theta), Math.cos(phi), Math.sin(phi) * Math.cos(theta)).multiplyScalar(r);
    position.copy(target).add(_b);
    if (this.t >= 1) {
      position.copy(this.to.position);
      target.copy(this.to.target);
      this.active = false;
    }
    return true;
  }
}

// Scale the key, pool and rims using the livery's linear albedo.
const luma = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/**
 * Area-weighted (by triangle count) linear albedo luminance of an airframe:
 * the painted preset's hull/trim/accent when a paint preset is on, else each
 * mesh's material colour times its mean vertex colour. 0.5 when unknown.
 */
export function liveryLuminance(root) {
  const paint = root?.userData?.fleetPaint?.uniforms;
  if (paint?.uFleetPaintOn?.value === 1 && paint.uFleetHull?.value) {
    return 0.75 * luma(paint.uFleetHull.value) + 0.15 * luma(paint.uFleetTrim.value) + 0.1 * luma(paint.uFleetAccent.value);
  }
  let sum = 0;
  let weight = 0;
  root?.traverse?.((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    const tris = (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3;
    if (!(tris > 0)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const m = mats[0];
    if (!m?.color || m.transparent) return;
    let k = luma(m.color);
    const attr = m.vertexColors ? g.getAttribute?.('color') : null;
    if (attr) {
      let s = 0;
      let n = 0;
      const step = Math.max(1, Math.floor(attr.count / 256));
      for (let i = 0; i < attr.count; i += step) {
        s += 0.2126 * attr.getX(i) + 0.7152 * attr.getY(i) + 0.0722 * attr.getZ(i);
        n++;
      }
      if (n) k *= s / n;
    }
    sum += k * tris;
    weight += tris;
  });
  return weight > 0 ? sum / weight : 0.5;
}

/** Light scale for a livery luminance: targetLuma / luma, clamped [minScale, maxScale]. */
export function hangarExposureScale(liveryLuma, cfg = {}) {
  const target = cfg.targetLuma ?? 0.42;
  if (!(liveryLuma > 0)) return 1;
  return Math.min(cfg.maxScale ?? 1, Math.max(cfg.minScale ?? 0.55, target / liveryLuma));
}

/** The reflector render-target size: halved (reflectorScale) on Medium. */
export function hangarReflectorResolution(tier, cfg = null) {
  const base = tier === 'high' ? 1024 : 512;
  if (!cfg || tier !== 'medium') return base;
  return Math.max(128, Math.round(base * (cfg.reflectorScale ?? 0.5)));
}
