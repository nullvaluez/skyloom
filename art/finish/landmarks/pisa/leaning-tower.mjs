import { model } from '../blender.mjs';
import { circle } from '../kit.mjs';

const tower = await model('leaning-tower');
export default function pisa(k) {
  tower(k);
  for (const [x, z] of circle(14, 8)) k.lamp([x, .9, z], [x * .43, 16, z * .43 + 1], { angle: 25, power: 2.3 });
  for (const [x, z] of circle(6, 12)) k.point([x, 49, z + 3.1], '#ffe3b2', { size: .17, power: .69 });
}
