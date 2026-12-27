import { Matrix4, Quaternion, Vector3 } from 'three';
import { cutHistory } from '../image/view.js';

/** Where else one can look from while it flies: C goes from one's own seat out beside one's own wing, where both are in the picture, to a tripod by the pad, to the flank of the rocket, and back. In the last act the tripod stands by the landing place and the other eye rides on the first stage. */
const UP = new Vector3(0, 1, 0), VIEWS = [null, 'beside', 'pad', 'flank'];
export class Eyes {
  constructor(launch) {
    this.launch = launch; this.view = null; this.eye = new Vector3(); this.to = new Vector3(); this.up = new Vector3(); this.m = new Matrix4(); this.q = new Quaternion(); this.fov = null;
    this.key = (e) => { if (e.code !== 'KeyC' || e.repeat || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA/.test(e.target?.tagName ?? '') || !this.may()) return; e.stopImmediatePropagation(); e.preventDefault(); this.view = VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length]; cutHistory('rocket eye'); };
    window.addEventListener('keydown', this.key, true);
  }
  may() { const { t, eye } = this.launch; return (t > -20 && t < 104 && eye.length() < 40000) || (t > 206 && t < 262); }
  /** After the game's own camera stands: takes its place. base: the pad in the scene as it is drawn. */
  apply(camera, base, k) {
    if (this.view && !this.may()) { this.view = null; cutHistory('rocket eye'); }
    if (this.fov !== null && this.view === null) { camera.fov = this.fov; this.fov = null; camera.updateProjectionMatrix(); }
    if (!this.view) return false;
    const { launch, eye, to, up } = this, { t } = launch, late = t > 200, a = late ? launch.way.at(t, (this.w ??= {})) : launch.path(Math.max(0, t), (this.w ??= {})), nose = up.set(late ? a.nx : a.vx, late ? a.ny : a.vy, late ? a.nz : a.vz); if (!late && nose.length() < 40) nose.lerp(UP, 1 - nose.length() / 40); nose.normalize();
    this.fov ??= camera.fov; let want;
    if (this.view === 'pad') { const h = late ? launch.home : { x: 0, z: 0 }; if (late) eye.set(h.x + 190, 13 + (h.y || 0), h.z - 50); else eye.set(-262, 5, -345); /* tower and rocket side by side, the evening sun on them, the dark side of the sky behind */ to.set(a.x, a.y, a.z).addScaledVector(nose, 10); want = Math.min(46, Math.max(3.2, (2 * Math.atan((late ? 60 : 104) / Math.max(60, eye.distanceTo(to))) * 180) / Math.PI)); up.copy(UP); }
    else if (this.view === 'beside') { // one's own aircraft before the column: it is small, the other one is not
      const f = launch.runtime.flight.pos, own = (this.own ??= new Vector3()).set((f.x - launch.at.x) / k, f.y - (launch.floor ?? 0), (f.z - launch.at.z) / k), away = (this.away ??= new Vector3()), from = (this.from ??= new Vector3()); to.set(a.x, a.y, a.z).addScaledVector(nose, late ? 20 : -45);
      from.copy(own).sub(to); const d = from.length(); from.y -= 0.12 * d; from.normalize(); if (this.was !== 'beside') away.copy(from); else away.lerp(from, 0.08).normalize(); const l = Math.hypot(away.x, away.z) || 1; eye.copy(own).addScaledVector(away, 60); eye.x += (-away.z / l) * 23; eye.z += (away.x / l) * 23; eye.y += 11; to.lerp(own, 0.08); up.copy(UP); want = 48;
    } else { const s = launch.view.side; eye.set(a.x, a.y, a.z).addScaledVector(nose, late ? 40 : 57).addScaledVector(s, 6.4); to.copy(eye).addScaledVector(nose, -30).addScaledVector(s, -1.2); const shake = 0.02 * Math.min(1, late ? a.burn : launch.view.power); to.x += shake * 30 * Math.sin(t * 71) * Math.sin(t * 23); to.z += shake * 30 * Math.sin(t * 83 + 1) * Math.sin(t * 19); up.copy(s); want = 62; }
    if (this.view === 'pad' && this.was === 'pad' && camera.fov !== want) want = camera.fov === this.fov ? want : this.last + (want - this.last) * 0.12; this.last = want; this.was = this.view;
    const drop = launch.drop(eye.x, eye.z) - launch.drop(0, 0), fall = launch.drop(to.x, to.z) - launch.drop(0, 0); eye.set(base.x + eye.x * k, base.y + eye.y - drop, base.z + eye.z * k); to.set(base.x + to.x * k, base.y + to.y - fall, base.z + to.z * k);
    camera.position.copy(eye); camera.quaternion.setFromRotationMatrix(this.m.lookAt(eye, to, up)); camera.fov = want; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); return true;
  }
  dispose() { window.removeEventListener('keydown', this.key, true); }
}
