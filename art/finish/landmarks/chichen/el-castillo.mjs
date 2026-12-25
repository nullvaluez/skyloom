import { model } from '../blender.mjs';
import { circle } from '../kit.mjs';

const temple = await model('el-castillo');
export default function castillo(k) {
  temple(k);
  for (const [x, z] of circle(44, 12)) k.lamp([x, 1, z], [x * .35, 18, z * .35], { angle: 25, power: 4.8 });
}
