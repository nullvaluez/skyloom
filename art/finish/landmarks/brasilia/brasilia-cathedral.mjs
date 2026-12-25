import { model } from '../blender.mjs';
import { circle } from '../kit.mjs';

const cathedral = await model('brasilia-cathedral');
export default function brasilia(k) {
  cathedral(k);
  for (const [x, z] of circle(30, 16)) {
    k.lamp([x, 1.8, z], [x * .59, 12, z * .59], { angle: 21, power: 2.8 });
    k.point([x, 1.25, z], '#ffeac8', { size: .24, power: .72 });
  }
}
