import { Vector3 } from 'three';
import { airframeLayout } from '../../fleet-layout.js';
import { FLEET_FAMILIES } from '../../fleet-types.js';
import { HUE, LAMP } from './lamps.js';

/** The lamps of the aircraft that move over an airport (plays.js), twelve numbers each as lamps.js has them: wing tips and tail, the turning red ones while engines run, white flashes and landing lamps near the runway, a taxi lamp on the way. */
export const LAMPS_EACH = 10;
const v = new Vector3(), f = new Vector3();
export function writeRideLamps(mesh, rides) {
  const { rows, feet } = mesh.userData; let n = 0; const most = rows.length / 12;
  for (const { m, foot, family, engines, land, taxi, strobe, k } of rides) {
    const { anchors: a, len, hh } = airframeLayout(FLEET_FAMILIES[family]); f.set(0, 0, -1).transformDirection(m);
    const put = (p, kind, sharp, phase, hue, cd, back = 0) => { if (n >= most || !p) return; v.set(p.x, p.y, p.z).applyMatrix4(m); feet.array[n] = foot; const o = n++ * 12; rows[o] = v.x; rows[o + 1] = v.y; rows[o + 2] = v.z; rows[o + 3] = kind; rows[o + 4] = f.x; rows[o + 5] = f.z; rows[o + 6] = sharp; rows[o + 7] = phase; rows[o + 8] = hue; rows[o + 9] = 0; rows[o + 10] = cd; rows[o + 11] = back; };
    put(a.navL, LAMP.all, 0, 0, HUE.red, 60); put(a.navR, LAMP.all, 0, 0, HUE.green, 60); put(a.tail, LAMP.all, 0, 0, HUE.white, 40);
    if (engines) { put(a.beaconTop, LAMP.pulse, 0, k, HUE.red, 420); put(a.beaconBottom, LAMP.pulse, 0, k + 0.5, HUE.red, 420); }
    if (strobe) for (const s of [a.strobeL, a.strobeR]) put(s, LAMP.strobe, 0.01, 0, HUE.flash, 9000);
    if (land) for (const s of a.landing.slice(0, 2)) put(s, LAMP.one, 26, 0, HUE.white, 160000);
    if (taxi || land) put(a.taxi ?? { x: 0, y: -hh, z: -len * 0.4 }, LAMP.one, 9, 0, HUE.white, 30000);
  }
  for (const o of mesh.userData.on) o.geometry.instanceCount = n;
  if (n) { const b = mesh.geometry.attributes.aAt.data; b.addUpdateRange(0, n * 12); b.needsUpdate = true; feet.needsUpdate = true; }
  return n;
}
