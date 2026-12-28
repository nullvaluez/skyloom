import { Quaternion, Vector3 } from 'three';
import { lag, mix, smooth } from '../calc.js';
import { picture } from '../../image/api.js';
import { frameData } from '../../image/frame-block.js';

/**
 * The light that falls on the wing in this picture, in the wing's own frame. The door of the cockpit (image/skylight.js withOwnLight) takes the shade away
 * from everything drawn through it, so it is copied here first: once a picture, after the sky and before anything is drawn.
 */
const HIDES = 0.55; // so much of the sky over one the wing hides
const ENTERS = 0.40; // of a sun that stands ahead shines into the noses and is spread there (fitted with LOOK in cloth-glsl.js)
const BRIGHT = 0.55, GREYS = 0.6; // the eye gets used to the cloth over one: toward this in the picture it opens (cloth-glsl.js EASES); and it takes most of the sky's blue for white, or yellow cloth in the shade would be olive
const LAMP = { colour: [1, 0.90, 0.74], strength: 2.4, sun: [-2, -6], up: [0.6, 0.8], fades: 6 }; // on the helmet, at 1 m; it comes with the dusk (degrees of sun) and when one looks up (sine)
const back = new Quaternion(), v = new Vector3();

export function createLight(u) {
  const amb = u.uAmb.value, tint = [0, 0, 0], ahead = [0, 0, 0];
  let lamp = 0;
  /** As flyAmbient in image/chunk.js. n: true frame. */
  const shade = (n, i, sx, sz) => { const a = n.x * sx + n.z * sz, y = n.y * n.y, x = a * a; return y * amb[n.y > 0 ? 0 : 1].getComponent(i) + x * amb[a > 0 ? 2 : 3].getComponent(i) + Math.max(0, 1 - y - x) * amb[4].getComponent(i); };
  return {
    plain: false, // true beside a path tracer: no eye that gets used to anything
    /** Of the light that falls on the wing, what comes through both skins: tints is the mean over its cells. */
    dyed(ramp) {
      const [, , gain, power] = u.uNylon.value, through = (c) => gain * c ** power + 0.004;
      for (let i = 0; i < 3; i++) tint[i] = ramp.top.reduce((s, c, a) => s + (a ? 2 : 1) * through(c[i]) * through(ramp.low[a][i]), 0) / 9;
      u.uTint.value.fromArray(tint);
      ramp.top.forEach((c, i) => { u.uTop.value[i].fromArray(c); u.uLow.value[i].fromArray(ramp.low[i]); });
    },
    /** turn: of the wing, true frame; eye: how much of the sun reaches one; looks: where the eyes look, wing's frame; open: how far the wing stands. */
    update(turn, eye, looks, open, dt) {
      const { sunDir: d, sunE, amb: a, mist } = frameData, flat = Math.hypot(d[0], d[2]) || 1, sx = d[0] / flat, sz = d[2] / flat, inside = mist[3];
      back.copy(turn).invert();
      u.uToSun.value.set(d[0], d[1], d[2]).applyQuaternion(back).normalize();
      u.uUp.value.set(0, 1, 0).applyQuaternion(back); u.uFlat.value.set(sx, 0, sz).applyQuaternion(back);
      u.uSun.value.set(sunE[0], sunE[1], sunE[2]).multiplyScalar(eye * (1 - inside));
      // Inside a cloud there is one grey light from all sides (shader-gate.js flyMist).
      for (let i = 0; i < 5; i++) for (let c = 0; c < 3; c++) amb[i].setComponent(c, mix(a[4 * i + c], mist[c] * (0.84 + (i === 0 ? 0.3 : i === 1 ? -0.3 : 0) + (i === 2 ? 0.12 : i === 3 ? -0.12 : 0)), inside));
      if (!this.plain) for (let i = 0; i < 5; i++) { const l = amb[i], grey = 0.2126 * l.x + 0.7152 * l.y + 0.0722 * l.z; l.set(mix(l.x, 1.05 * grey, GREYS), mix(l.y, grey, GREYS), mix(l.z, 0.93 * grey, GREYS)); }
      u.uBright.value = this.plain ? 0 : BRIGHT / picture.exposure;
      v.set(0, 0, -1).applyQuaternion(turn); v.y = 0; if (v.lengthSq() < 1e-6) v.set(0, 0, -1); v.normalize();
      for (let c = 0; c < 3; c++) { ahead[c] = shade(v, c, sx, sz) + ENTERS * u.uSun.value.getComponent(c) * Math.max(0, v.x * d[0] + v.z * d[2]); u.uUnder.value.setComponent(c, mix(amb[0].getComponent(c), 0.42 * tint[c] * (u.uSun.value.getComponent(c) * Math.max(0, d[1]) + amb[0].getComponent(c)), HIDES * open)); }
      u.uFront.value.fromArray(ahead); u.uOpen.value = open;
      const up = looks.dot(u.uUp.value);
      lamp = lag(lamp, smooth(...LAMP.sun, picture.sunDeg) * smooth(...LAMP.up, up), LAMP.fades, dt);
      u.uLamp.value.fromArray(LAMP.colour).multiplyScalar(lamp * LAMP.strength); u.uLook.value.copy(looks);
      return lamp;
    },
  };
}
