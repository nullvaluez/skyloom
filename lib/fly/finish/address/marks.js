import { mercatorScale } from '../../coords.js';
import { useFlyStore } from '../../../../stores/fly-store';
import { AMBER } from '../screens/hud-batch.js';
import { drawPlace } from '../screens/hud-layout.js';
import { clamp, smooth } from '../foot/calc.js';

/**
 * The one amber mark of the flight view: a ring round his house, what it is called and how far it is; where it is not in the picture, an arrow on the circle on which the
 * arrow to a tracked aircraft stands. Before the house itself the ring has done its work and goes.
 */
export const MARK = { seen: 32, close: [70, 150], name: [2.4, 7.4], every: 0.5 }; // miles from which on it is drawn; m from the eye in which the ring comes; s of an arrival in which its name stands; s between two looks at the land there
const R = 6378137, RAD = Math.PI / 180, MILE = 1609.344, FEET = 3.28084;
const toward = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

/** How far, as one says it: feet up to a thousand, then miles. */
export const howFar = (m) => { const ft = m * FEET; return ft < 1000 ? `${Math.max(50, Math.round(ft / 50) * 50)} ft` : m < 10 * MILE ? `${(m / MILE).toFixed(1)} mi` : `${Math.round(m / MILE)} mi`; };

/** S: of service.js: the house it is about at the moment, where it stands and how far the arrival has come. */
export function createMarks({ runtime, pins, S }) {
  const at = { key: '', x: 0, z: 0, y: 0, asked: -9 }; let alpha = 0, name = 0, now = 0;
  /** Where the top of the house is: told by whoever circles it, else by the land. */
  function find(h) {
    if (S.phase) { at.x = S.x; at.z = S.z; at.y = S.ground + S.top; at.key = ''; return; }
    const key = `${h.lat},${h.lon}`; if (key === at.key && now - at.asked < MARK.every) return;
    if (key !== at.key) { at.key = key; at.x = h.lon * RAD * R; at.z = -Math.log(Math.tan(Math.PI / 4 + (h.lat * RAD) / 2)) * R; at.y = Number.isFinite(h.ground) ? h.ground + 6 : at.y; }
    at.asked = now; const land = runtime.engine?.getElevationAt(h.lon, h.lat); if (land != null) at.y = land + 6;
  }
  return {
    /** Into HudRig's batch. o: { camera, project(x, y, z) from absolute coordinates, scale, dt, out: he is out of the aircraft, quiet: nobody talks about anything else, clean } */
    draw(h, v, { camera, project, scale = 1, dt = 0.016, out = false, quiet = false }) {
      now += dt; const house = S.phase ? S.house : pins.shown; if (!house) { alpha = 0; return; }
      find(house); const { anchor } = runtime.origin, k = mercatorScale(house.lat), ex = camera.position.x + anchor.x, ez = camera.position.z + anchor.z, far = Math.hypot((at.x - ex) / k, at.y - camera.position.y, (at.z - ez) / k), s = v.u * scale;
      const film = S.view && S.phase === 'round' && !S.short, foot = out ? runtime.foot : null, { pos } = runtime.flight, off = Math.hypot((pos.x - at.x) / k, pos.y - at.y, (pos.z - at.z) / k); // off: of him or his aircraft
      const wants = far < MARK.seen * MILE && !quiet && !runtime.worldLoading && useFlyStore.getState().hudMode !== 'off' && !(foot && ['walk', 'touch', 'out', 'in'].includes(foot.mode) && off < 60) ? 1 : 0;
      alpha = toward(alpha, wants, dt / 0.5); const near = out ? smooth(18, 45, far) : smooth(MARK.close[0], MARK.close[1], far), a = alpha * near;
      name = toward(name, film && S.t > MARK.name[0] && S.t < MARK.name[1] ? 1 : 0, dt / 0.5); if (name > 0) drawPlace(h, v, S.name, name, scale);
      if (a <= 0) return;
      const p = project(at.x, at.y, at.z), rim = 46 * s, title = house.name || (pins.isHome(house) ? 'Your house' : 'The house');
      if (!p.behind && p.x > rim && p.x < v.w - rim && p.y > rim && p.y < v.h - rim) {
        const px = v.h / (2 * Math.tan((camera.fov * RAD) / 2)), r = clamp((1.15 * (S.phase ? S.half : 8) * px) / Math.max(20, far), 11 * s, 34 * s), x = p.x + r + 12 * s, text = howFar(off);
        h.alpha = a; h.group('house', p.x - r - 6 * s, p.y - r - 8 * s, x + Math.max(h.width(title, 26 * s), h.width(text, 22 * s)) + 6 * s, p.y + r + 26 * s, true);
        h.ring(p.x, p.y, r, 2.8 * s, { color: AMBER, edge: 1.6 });
        if (!film || S.t > MARK.name[1] + 0.6) { h.text(title, x, p.y + 2 * s, 26 * s, { edge: 2 }); h.phrase(text, x, p.y + 28 * s, 22 * s, { edge: 2 }); }
        h.alpha = 1; return;
      }
      if (film) return; // the take shows it when it wants to
      const w = p.behind || !Number.isFinite(p.angle) ? Math.atan2(p.y - v.cy, p.x - v.cx) : p.angle, angle = Number.isFinite(p.angle) ? p.angle : w, x = v.cx + Math.cos(angle) * 400 * s, y = v.cy + Math.sin(angle) * 400 * s;
      h.alpha = a; h.group('house', x - 60 * s, y - 40 * s, x + 60 * s, y + 40 * s, true); h.tri(x, y, 22 * s, 20 * s, 0, angle, { color: AMBER, edge: 1.6 });
      h.phrase(howFar(off), x - Math.cos(angle) * 48 * s, y - Math.sin(angle) * 34 * s + 8 * s, 24 * s, { align: 0, edge: 2 }); h.alpha = 1;
    },
  };
}
