import { Quaternion, Vector3 } from 'three';
import { smooth } from '../core.js';

/**
 * Two in one picture. While somebody flies beside us (FINISH_WING) a film shows both: the middle of the picture moves
 * toward him, the lens opens a little where that is not enough, and where even that would not do he is let go.
 */
const TOWARD = 0.42; // of the way from us to him: we stay the heavier one
const KEEPS = 0.7; // share of the room ahead of us that is given up for him
const WIDER = [1.8, 2.6]; // times the lens: up to the first for him, beyond the second not at all
const FAR = [80, 120]; // m from us, where he stops being company
const NEAR = 14; // m: no camera stands nearer to his way than that
const v = new Vector3();
const c = new Vector3();
const back = new Quaternion();

/**
 * q: the view of a camera at `off` that looks at us; mate: where he is; both in true metres from us, axes of the world.
 * own, his: half of what they measure, m. tan: of half the lens. Into out: { x, y } half heights by which the view turns to the right
 * and up, `wide` what tan is multiplied with.
 */
export function frameBoth(q, off, mate, own, his, tan, aspect, out) {
  out.x = out.y = 0;
  out.wide = 1;
  if (!mate) return out;
  back.copy(q).invert();
  v.copy(off).negate().applyQuaternion(back);
  c.copy(mate).sub(off).applyQuaternion(back);
  const seen = smooth(4, 14, -c.z) * (1 - smooth(FAR[0], FAR[1], mate.length()));
  if (!seen || v.z > -1) return out;
  const a = 1 / (-v.z * tan);
  const b = 1 / (-c.z * tan);
  const x0 = v.x * a;
  const y0 = v.y * a;
  const x1 = c.x * b;
  const y1 = c.y * b;
  const x = KEEPS * x0 + TOWARD * (x1 - x0);
  const y = y0 + 0.5 * (y1 - y0);
  const wide = Math.max(1,
    Math.max(Math.abs(x0 - x) + own * a, Math.abs(x1 - x) + his * b) / (0.88 * aspect),
    Math.max(Math.abs(y0 - y) + 0.6 * own * a, Math.abs(y1 - y) + 0.6 * his * b) / 0.88);
  const much = seen * (1 - smooth(WIDER[0], WIDER[1], wide));
  out.x = x * much;
  out.y = y * much;
  out.wide = 1 + (wide - 1) * much;
  return out;
}

/** What he is worth to a planned picture: 0 not in it, up to 1; less than nothing where one of us hides the other; null where the camera would stand in his way. */
export function worthOf(off, mate, own, his, tan, aspect) {
  c.copy(mate).sub(off);
  const far = off.length();
  const d = c.length();
  if (d < NEAR + his) return null;
  const cos = -c.dot(off) / (d * far);
  if (cos < 0.2 || mate.length() > FAR[1]) return 0;
  const apart = Math.sqrt(1 - Math.min(1, cos * cos)) / cos / tan; // half heights
  const [a, b] = [own / (far * tan), his / (d * tan)];
  if (apart < 0.8 * (a + b)) return d < far ? -1.2 : -0.3;
  return (1 - smooth(WIDER[0], WIDER[1], ((1 - TOWARD) * apart + Math.max(a, b)) / (0.88 * aspect))) * smooth(0.02, 0.08, b);
}
