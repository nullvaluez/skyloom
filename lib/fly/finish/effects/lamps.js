import { AdditiveBlending, Matrix4, ShaderMaterial, Vector3 } from 'three';
import { GLOW_MODE } from '../../glow-points.js';
import { bindOverlayGate, OVERLAY_GATE_GLSL } from '../../overlay-gate.js';
import { projectModelMatrix } from '../../render-scale.js';
import { smooth } from '../flight/core.js';
import { Beams } from './beams.js';

/**
 * The lamps of every aircraft in view: one instanced draw, the one TrafficLayer fills already (glow-points.js). Only
 * what a lamp looks like is new. A lamp has candela, and the eye gets them over the distance squared. Near by one sees
 * its glass, far away a point that the display lets bloom; rays has only a beam that shines into the eye. In mist and
 * rain the light spreads into a halo.
 */
export const LAMP_AIR = { uDark: { value: 0 }, uMist: { value: 0 }, uShut: { value: 1 } }; // 0 noon..1 night; extinction a metre; one over the exposure of the picture
/** The beams of the landing lamps among them, filled along with the lamps; mounts.jsx draws them. */
export const BEAMS = new Beams(LAMP_AIR);
/** Once a frame. day: light.js daylight; air: runtime.sky.air; exposure: what the display multiplies by. */
export function updateLampAir(day, air, exposure) {
  LAMP_AIR.uDark.value = smooth(0.3, -1.6, Math.log10(Math.max(1e-3, day)));
  LAMP_AIR.uMist.value = 1.5e-5 + 0.02 * air.inCloud + 2.2e-3 * air.rain + 3e-3 * air.snow + 2.5e-4 * smooth(0.8, 1, air.humid);
  LAMP_AIR.uShut.value = 1 / exposure;
}

const vertexShader = /* glsl */ `
#include <common>
attribute vec2 aCorner;
attribute vec3 aCenter;
attribute vec4 aColor; // rgb, candela
attribute vec4 aShape; // x lens, m; w airborne
attribute vec4 aFlash; // hz, phase, duty, mode
attribute vec4 aBeam;  // direction, sharpness
uniform float uTime, uPxScale, uGain, uDark, uMist, uShut;
uniform vec2 uBendCenter; uniform float uBendK, uEyeY, uRefGroundY;
uniform vec2 uAirAgl; uniform float uAirCapFrac; uniform vec2 uAirLiftRange; uniform float uAirCapFar;
varying vec2 vPx;
flat varying vec4 vLamp; // colour, brightness
flat varying vec4 vShape; // radius of the glass in pixels, of the whole picture, share of the light that mist has taken out of the way, how much it blinds
varying vec3 vOvW;
flat varying float vShut;
float flash(vec4 f){
  if (f.w < .5) return 1.;
  float p = fract(uTime * f.x + f.y);
  if (f.w < 1.5) return step(p, f.z);
  if (f.w < 2.5) return max(step(p, f.z), step(abs(p - f.z * 4.), f.z * .5)); // two flashes of forty milliseconds
  return .06 + .94 * pow(max(0., cos(6.2831853 * p)), 24.); // a mirror that goes round
}
void main(){
  gl_Position = vec4(2., 2., 2., 1.);
  vec4 w = modelMatrix * vec4(aCenter, 1.);
  float far = distance(w.xz, uBendCenter), drop = far * far * uBendK;
  if (aShape.w > .5) {
    float airborne = smoothstep(uAirAgl.x, uAirAgl.y, w.y - uRefGroundY), cap = mix(uAirCapFrac, uAirCapFar, smoothstep(uAirLiftRange.x, uAirLiftRange.y, far));
    drop = mix(drop, min(drop, max(0., w.y - uEyeY) * cap), airborne);
  }
  w.y -= drop; vOvW = w.xyz;
  vec4 mv = viewMatrix * w; if (mv.z > -.3) return;
  float dist = length(mv.xyz), metres = dist / length(viewMatrix[1].xyz), beam = 1.;
  if (aBeam.w > 0.) beam = mix(.006, 1., pow(max(dot(normalize((viewMatrix * vec4(aBeam.xyz, 0.)).xyz), -mv.xyz / dist), 0.), aBeam.w));
  float lux = aColor.w * flash(aFlash) * beam / (metres * metres), through = exp(-metres * uMist);
  // The eye answers to the root of the light, and in the dark sixty times as well: by day a lamp is a bright point and no star.
  float bright = mix(.007, .40, uDark) * sqrt(lux * 1e6) * uGain;
  if (bright * through < .006) return;
  float lens = .10 * aShape.x / metres * uPxScale / length(viewMatrix[1].xyz), blind = aBeam.w > 12. ? smoothstep(.15, .9, beam) * smoothstep(40., 900., bright) * mix(.25, 1., uDark) : 0.;
  float R = clamp(2.4 + 1.6 * lens + (1.1 + min(lens, 3.)) * pow(bright, .33) + 70. * blind + 60. * (1. - through) * min(1., bright * .1), 2., 170.);
  vPx = aCorner * R; vLamp = vec4(aColor.rgb, bright); vShut = uShut; vShape = vec4(lens, R, 1. - through, blind);
  // Toward the eye a little, or a lamp would be half inside its own fairing.
  float nearer = max(.05, 1. - min(.35 * length(viewMatrix[1].xyz), dist * .5) / dist);
  mv.xyz *= nearer; mv.xy += aCorner * R * -mv.z / uPxScale;
  gl_Position = projectionMatrix * mv;
}`;

const fragmentShader = /* glsl */ `
varying vec2 vPx;
flat varying vec4 vLamp;
flat varying vec4 vShape;
varying vec3 vOvW;
flat varying float vShut;
${OVERLAY_GATE_GLSL}
void main(){
  float r = length(vPx), R = vShape.y, edge = 1. - r * r / (R * R); if (edge <= 0.) discard;
  // A pixel of light; from close by the glass with its bright middle and the ring that holds it.
  float glass = vShape.x, q = r / max(glass, 1.), lens = (1. - smoothstep(glass - .7, glass + .7, r)) * (.30 + .70 * exp(-3.5 * q * q) + .18 * smoothstep(.72, .86, q));
  float core = mix(exp(-.9 * r * r), lens, smoothstep(1.3, 2.4, glass)), wide = .8 + .15 * R, glare = min(.022 * vLamp.w, 1.3) * pow(1. + r * r / (wide * wide), -1.6) * edge;
  if (vShape.w > 0.) { // lashes, uneven as they are
    float a = atan(vPx.y, vPx.x), rays = pow(abs(cos(a * 3.5 + .4)), 90.) * (.55 + .45 * cos(a * 2. + 1.)) + .7 * pow(abs(cos(a * 5.5 - .9)), 130.) * (.5 + .5 * cos(a + 2.2));
    glare += vShape.w * (.25 + 1.5 * rays) * exp(-4.2 * r / R) * edge;
  }
  float light = (1. - vShape.z) * (vLamp.w * core + glare) + min(vLamp.w * vShape.z * .012, .7) * exp(-4.5 * r / R) * edge * edge;
  // A strong lamp burns out to white in its middle, whatever its glass.
  vec3 c = mix(vLamp.rgb, vec3(1., .97, .93), smoothstep(1.5, 14., light) * .75);
  gl_FragColor = vec4(c * min(light, 16.) * vShut * max(ovCloudGate(vOvW), .04), 1.);
}`;

/** Candela behind the old system's numbers (FLEET_VIEW.lights), by what kind of lamp it is. */
function candela(intensity, { sharp = 0, mode = GLOW_MODE.STEADY }) {
  if (mode === GLOW_MODE.DOUBLE) return intensity * 36; // strobe, 4,000 at its peak
  if (mode === GLOW_MODE.BEACON) return intensity * 38;
  if (sharp >= 20) return intensity * 2300; // landing lamp, 600,000
  if (sharp >= 5) return intensity * 500; // taxi and turn-off
  return intensity * 3.7; // 45 for a position lamp
}

/** lights: AircraftLights with its GlowPoints. From now on they are lamps. */
export function withLamps(lights) {
  const { glow } = lights;
  const uniforms = Object.assign(glow.uniforms, LAMP_AIR);
  bindOverlayGate(uniforms);
  glow.mesh.material.dispose();
  glow.mesh.material = new ShaderMaterial({ name: 'effects-lamps', uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
  const { set, update } = glow;
  glow.set = (i, x, y, z, r, g, b, intensity, opts = {}) => {
    const cd = candela(intensity, opts);
    set.call(glow, i, x, y, z, r, g, b, cd, opts);
    if (i === 0) BEAMS.begin();
    if (opts.sharp >= 20) BEAMS.add(x, y, z, cd, opts.beam);
  };
  glow.update = (...a) => { update.apply(glow, a); if (!glow.count) BEAMS.begin(); BEAMS.end(); };
  return lights;
}

/** Cabin windows, the flood on the fin and the lenses of the traffic's models (fleet-material.js uFleetNight), in a picture that opens its eye at night. */
export const fleetGlow = (out, night, sinEl = 1) => { const dusk = Math.max(night, 0.55 * smooth(0.14, -0.03, sinEl)); return out.set(0.36 * dusk, 0.13 * night, 0.3 + 0.4 * night, 0); }; // the cabin is lit before the land goes dark

/** Where the anti-collision lamps sit, on the back and under the belly. */
const beacons = ({ hull, body, red }) => [[0, hull[0] + 0.07, red ?? 0.25 * body[3]], [0, hull[1] - 0.07, 0.1 * body[3]]];
const matrix = new Matrix4();
const at = new Vector3();
const way = new Vector3();
const one = new Vector3(1, 1, 1);
const RED = [1, 0.05, 0.03];
const GREEN = [0.06, 1, 0.42];
const WHITE = [1, 0.96, 0.9];
const WARM = [1, 0.9, 0.74];
const wide = { airborne: true, size: 0.5, beam: [0, 0, 0], sharp: 1.1 };
const strobe = { airborne: true, size: 0.5, hz: 0.85, duty: 0.036, mode: GLOW_MODE.DOUBLE, phase: 0 };
const beacon = { airborne: true, size: 0.5, hz: 1, mode: GLOW_MODE.BEACON, phase: 0 };
/** 0..1: the red lamp turns past us once a second; the one below is half a turn behind. */
export const beaconTurn = (t, phase) => Math.max(0, Math.cos(2 * Math.PI * (t * beacon.hz + phase))) ** 24;
const landing = { airborne: true, size: 0.9, beam: [0, 0, 0], sharp: 22 };

/**
 * The player's lamps among those of the traffic. The aircraft is not posed yet when they are written, so its place comes
 * from the flight state. parts: flight.aircraftVisual (tips, lights); aero: airframe.js; on: flight.presentation.lights; anchor: origin.
 */
export function playerLamps(lights, s, parts, aero, on, anchor) {
  const { night } = lights;
  projectModelMatrix(matrix.compose(s.pos, s.q, one), s.k);
  const put = (p, colour, intensity, opts, bx, by, bz) => {
    at.set(p[0], p[1], p[2]).applyMatrix4(matrix);
    if (opts.beam) way.set(bx, by, bz).applyQuaternion(s.q).toArray(opts.beam);
    lights._put(at.x - anchor.x, at.y, at.z - anchor.z, colour, intensity, opts);
  };
  const steady = 12 * (0.25 + 0.75 * night);
  const [left, right] = parts.tips;
  const { landing: noses } = parts.lights ?? {};
  const [side, tail, radius] = parts.glass ?? [null, parts.lights?.tail, 0.05];
  wide.size = 10 * radius; // the picture of the lamp covers its glass and no more
  if (on?.nav !== false) {
    put(side ? [-side[0], side[1], side[2]] : left, RED, steady, wide, -0.8, 0, -0.6);
    put(side ?? right, GREEN, steady, wide, 0.8, 0, -0.6);
    if (tail) put(tail, WHITE, 0.25 * steady, wide, 0, 0, 1);
  }
  if (on?.beacon !== false) {
    beacons(aero).forEach((p, i) => { beacon.phase = 0.5 * i; put(p, RED, 22, beacon); });
  }
  if (on?.strobe !== false) for (const p of tail ? [left, right, tail] : [left, right]) put(p, WHITE, 110, strobe);
  // They are set to the way one lands: along the path and not along the nose.
  if (on?.landing || (s.surf.gear > 0.7 && s.agl < 450)) for (const p of noses ?? []) put(p, WARM, 130, landing, 0, -Math.sin(s.alpha + 0.05), -Math.cos(s.alpha + 0.05));
}

/**
 * What those lamps do to the skin beside them this moment, for the aircraft's own material (hero.js setFlashes):
 * [x, y, z in body metres, r, g, b, power] of both strobes and both beacons. t: the clock of the draw, s.
 */
export function flashes(out, parts, aero, on, t) {
  const dark = 0.06 + 0.94 * LAMP_AIR.uDark.value;
  const p = (t * strobe.hz) % 1;
  const lit = p < strobe.duty || Math.abs(p - strobe.duty * 4) < strobe.duty / 2 ? 14 * dark * LAMP_AIR.uShut.value : 0;
  const turn = (phase) => beaconTurn(t, phase) * 5 * Math.max(0.3, dark) * LAMP_AIR.uShut.value; // the back reddens by day too
  if (out.of !== parts) {
    out.of = parts;
    out.length = 0;
    for (const [x, y, z] of parts.tips) out.push([x, y + 0.15, z, ...WHITE, 0]);
    for (const [x, y, z] of beacons(aero)) out.push([x, y, z, ...RED, 0]);
  }
  out[0][6] = out[1][6] = on?.strobe === false ? 0 : lit;
  out[2][6] = on?.beacon === false ? 0 : turn(0);
  out[3][6] = on?.beacon === false ? 0 : turn(0.5);
  return out;
}
