import { CARRIER } from '../../../../lib/fly/finish/physics/deck.js';
import { KIND, PART } from '../../../../lib/fly/finish/physics/ship/plan.js';
import { mix } from './shape.mjs';

/** What the colour of a jersey says: who directs, who works the catapults and wires, who chocks and tows, fuel, crash crew, safety, who looks after one aircraft. */
const JERSEY = { yellow: '#c79a14', green: '#1f6b3a', blue: '#1d4384', purple: '#5b2f7c', red: '#a5261c', white: '#cfd1cc', brown: '#6b4526', grey: '#5d6468' };

/**
 * Joints, metres from the point between the feet: x to the right, y up, z back. Limbs as [hip or shoulder, knee or elbow, foot or hand];
 * lean: how far the chest is before the hips.
 */
const POSES = {
  stand: { hip: 0.92, lean: 0.02, legs: [[-0.11, 0.48, -0.02], [-0.13, 0.05, 0.02], [0.11, 0.48, -0.02], [0.13, 0.05, 0.02]], arms: [[-0.31, 1.13, 0.03], [-0.27, 0.9, -0.12], [0.31, 1.13, 0.03], [0.27, 0.9, -0.12]] },
  easy: { hip: 0.92, lean: 0, legs: [[-0.12, 0.48, 0], [-0.17, 0.05, 0.05], [0.13, 0.5, -0.05], [0.18, 0.05, -0.04]], arms: [[-0.42, 1.14, 0.08], [-0.2, 1.0, -0.1], [0.42, 1.14, 0.08], [0.2, 1.0, -0.1]] },
  call: { hip: 0.92, lean: 0.03, legs: [[-0.13, 0.48, -0.03], [-0.2, 0.05, 0.08], [0.13, 0.48, -0.03], [0.2, 0.05, -0.1]], arms: [[-0.31, 1.13, 0.03], [-0.27, 0.9, -0.12], [0.44, 1.62, -0.06], [0.4, 1.96, -0.1]] },
  come: { hip: 0.92, lean: 0, legs: [[-0.13, 0.48, 0], [-0.2, 0.05, 0.04], [0.13, 0.48, 0], [0.2, 0.05, 0.04]], arms: [[-0.5, 1.5, -0.08], [-0.42, 1.86, -0.16], [0.5, 1.5, -0.08], [0.42, 1.86, -0.16]] },
  crouch: { hip: 0.5, lean: 0.2, legs: [[-0.16, 0.46, -0.36], [-0.15, 0.05, -0.12], [0.16, 0.3, -0.3], [0.17, 0.05, 0.12]], arms: [[-0.3, 0.72, -0.26], [-0.2, 0.52, -0.5], [0.3, 0.72, -0.26], [0.2, 0.52, -0.5]] },
  fire: { hip: 0.52, lean: 0.26, legs: [[-0.14, 0.5, -0.42], [-0.14, 0.05, -0.36], [0.14, 0.08, -0.12], [0.15, 0.08, 0.34]], arms: [[-0.34, 0.66, -0.2], [-0.36, 0.28, -0.42], [0.34, 1.02, -0.6], [0.32, 1.04, -0.98]] }, // down on one knee, the arm along the slot
  rail: { hip: 0.9, lean: 0.14, legs: [[-0.12, 0.47, -0.02], [-0.15, 0.05, 0.12], [0.12, 0.47, -0.02], [0.15, 0.05, 0.16]], arms: [[-0.36, 1.12, -0.18], [-0.24, 1.08, -0.44], [0.36, 1.12, -0.18], [0.24, 1.08, -0.44]] },
};

function person(s, x, y, z, yaw, jersey, pose = 'stand') {
  const { hip, lean, legs, arms } = POSES[pose], neck = hip + 0.56, bar = (a, b, r) => s.bar(a, b, r, 5), plain = { kind: KIND.plain, rough: 0.85 };
  s.at([x, y, z], { yaw }, () => {
    s.ink('#1a2433', plain); for (const [k, i] of [[-0.09, 0], [0.09, 2]]) { bar([k, hip, 0], legs[i], 0.085); bar(legs[i], legs[i + 1], 0.07); }
    s.ink('#121212', plain); for (const i of [1, 3]) s.block(legs[i][0], 0, legs[i][2] - 0.04, 0.11, 0.1, 0.28);
    const chest = [0, neck, -lean]; s.ink(JERSEY[jersey], plain); // the vest is worn over it, in the same colour
    s.skin([[0.19, 0.14, 0], [0.2, 0.15, 0.45], [0.24, 0.16, 0.85], [0.13, 0.1, 1.02]].map(([w, d, t]) => Array.from({ length: 6 }, (_, i) => { const a = (-(i + 0.5) / 6) * 2 * Math.PI, m = mix([0, hip - 0.04, 0], chest, t); return [m[0] + w * Math.cos(a) * 1.05, m[1], m[2] + d * Math.sin(a)]; })), { closed: true, crease: 60 });
    for (const [k, i] of [[-0.23, 0], [0.23, 2]]) { bar([k, neck - 0.07, -lean], arms[i], 0.06); bar(arms[i], arms[i + 1], 0.05); }
    s.ink('#8a5d47', plain); for (const i of [1, 3]) s.ball(...arms[i], 0.055, 5);
    s.ink('#7d5442', plain).ball(0, neck + 0.16, -lean - 0.03, 0.105, 6); s.ink(JERSEY[jersey], { ...plain, rough: 0.45 }).ball(0, neck + 0.21, -lean + 0.01, 0.125, 7); s.ink('#0c1013', { ...plain, rough: 0.2 }).box([-0.1, neck + 0.13, -lean - 0.15], [0.1, neck + 0.21, -lean - 0.09], { off: 'a' });
  });
}

const on = (d, off) => { const { strip: l } = CARRIER; return [l.x - d * Math.sin(l.turn) + off * Math.cos(l.turn), l.z - d * Math.cos(l.turn) - off * Math.sin(l.turn)]; };
/** Everybody on deck: near level only. yaw 0 looks to the bow. */
export function people(s) {
  if (s.lod) return;
  for (const [x, z, yaw, jersey, pose] of [
    [24.0, 29.2, 150, 'blue', 'easy'], [24.5, 30.4, 40, 'blue'], [23.2, 30.3, 95, 'green', 'easy'], [21.4, 34.6, -70, 'red'], [21.6, 31.4, -100, 'red', 'easy'], [23.3, 12.6, -30, 'purple'], [22.4, 13.1, 60, 'purple', 'easy'],
    [23.0, -55.2, 100, 'brown', 'call'], [23.4, -41.2, 60, 'brown'], [24.0, -15.2, 110, 'brown', 'easy'], [22.0, -28.4, -120, 'blue'], [15.8, 3.6, -60, 'blue', 'easy'], [16.4, 8.2, 200, 'yellow'],
    [16.2, -57.4, -80, 'green', 'crouch'], [16.6, -55.4, -100, 'green', 'crouch'], [18.6, -44.6, -95, 'green', 'crouch'], [-1.0, -57.0, 90, 'green', 'crouch'], [-13.6, -56.6, 90, 'green', 'crouch'], [2.4, -66.8, 120, 'white'], [17.6, -70.5, -110, 'red', 'easy'],
    [-0.6, -31.5, 200, 'yellow', 'come'], [6.0, -25.5, 215, 'blue'], [21, 104, 170, 'brown', 'easy'], [18.6, 98.6, -60, 'blue'], [30.6, 63.6, 180, 'yellow'],
  ]) person(s, x, 0, z, yaw, jersey, pose);
  for (const [d, off, yaw, jersey, pose] of [[92, 19.6, -110, 'yellow', 'call'], [90, 21.2, -100, 'green'], [96, 21.6, -100, 'green', 'easy'], [70, 20.4, -120, 'white'], [150, 19.8, -120, 'yellow', 'come']]) { const [x, z] = on(d, off); person(s, x, 0, z, yaw, jersey, pose); }
  for (const [x, z, yaw, jersey, pose] of [[-27.4, 113.4, 172, 'white', 'call'], [-26.4, 113.6, 178, 'white'], [-28.4, 114.2, 165, 'white', 'easy'], [-26.8, 116.4, 190, 'green'], [-25.6, 118.6, 175, 'white', 'easy']]) person(s, x, -0.8, z, yaw, jersey, pose); // who talk the pilot down
  for (const [z, jersey, pose] of [[22.4, 'grey', 'rail'], [24.2, 'blue', 'rail'], [27.8, 'grey', 'rail'], [29.0, 'brown', 'rail'], [35.4, 'grey', 'easy']]) person(s, 24.72, 8.45, z, -90, jersey, pose); // and who only watch
  // The one who gives the shot: hand up while he waits, down on his knee with his arm along the slot when it goes.
  for (const x of [3.0, -14.6]) { s.part(PART.ready, () => person(s, x, 0, -73, 150, 'yellow', 'call')); s.part(PART.fires, () => person(s, x, 0, -73, 0, 'yellow', 'fire')); }
}
