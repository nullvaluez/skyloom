import { ball, carving, ease, limb, melt, pleat } from '../figure.mjs';
const groom = (h) => carving([{ at: [-0.35, 0, 1.05], h, turn: -0.5, arms: [[1, 0.9, 0.3], [-1, 0.5, 0.6]] }]), FAME = groom(3.5), WARRIOR = groom(3.7);
/** Fame holds Pegasus: a horse that rears with its forelegs drawn up, wings half open; it looks towards -x. */
function horse(x, y, z, winged) {
  const s = Math.abs(z), two = (a, b, r0, r1) => limb(x, y, s, [a[0], a[1], a[2]], [b[0], b[1], b[2]], r0, r1);
  let d = melt(limb(x, y, z, [0.85, 1.95, 0], [-0.45, 2.85, 0], 0.60, 0.62), ball(x - 0.95, y - 1.85, z, 0.62, 0.66, 0.60), 0.4);
  d = melt(d, two([0.95, 1.7, 0.32], [1.35, 0.95, 0.36], 0.34, 0.17), 0.25); d = melt(d, two([1.35, 0.95, 0.36], [1.05, 0.05, 0.36], 0.15, 0.13), 0.1); // hind legs
  d = melt(d, two([-0.65, 2.75, 0.28], [-1.45, 3.0 + 0.25 * Math.sign(z), 0.32], 0.27, 0.15), 0.2); d = melt(d, two([-1.45, 3.0 + 0.25 * Math.sign(z), 0.32], [-1.3, 2.25 + 0.25 * Math.sign(z), 0.32], 0.13, 0.12), 0.08); // forelegs
  d = melt(d, limb(x, y, z, [-0.6, 3.0, 0], [-1.05, 4.2, 0], 0.46, 0.28), 0.3); d = melt(d, limb(x, y, z, [-1.05, 4.3, 0], [-1.72, 3.95, 0], 0.25, 0.14), 0.12); // neck, head
  d = melt(d, limb(x, y, z, [-0.72, 4.45, 0], [-0.15, 3.35, 0], 0.13, 0.16, 0.5) - 0.05 * pleat(y / 0.22), 0.1); // mane
  d = melt(d, limb(x, y, z, [1.35, 2.15, 0], [1.95, 1.0, 0.1], 0.13, 0.2), 0.12); // tail
  const lean = s - 0.52 - 0.42 * ease(2.8, 4.8, y), wing = Math.max(ball(x - 0.65, y - 3.95, lean, 1.35, 1.0, 0.09) - 0.03 * pleat((x * 0.55 + (y - 3.2) * 0.8) / 0.26), 2.7 - y + (x + 0.5) * 0.25);
  return Math.min(winged ? melt(d, wing, 0.12) : d, (winged ? FAME : WARRIOR)(x, y, z)) * 0.85;
}
export const PEGASUS = (x, y, z) => horse(x, y, z, true), TAMER = (x, y, z) => horse(x, y, z, false);
