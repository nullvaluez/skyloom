import { model } from '../blender.mjs';
import { circle } from '../kit.mjs';

const hall = await model('prayer-hall');
export default function prayerHall(k) {
  hall(k);
  for (const [x, z] of circle(18, 12)) {
    k.lamp([x, 6.1, z], [x * .61, 12, z * .61], { angle: 32, power: .6 });
    k.point([x, 6.16, z], '#ffcf89', { size: .17, power: .66 });
  }
}
