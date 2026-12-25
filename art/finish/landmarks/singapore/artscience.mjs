import { model } from '../blender.mjs';
import { circle } from '../kit.mjs';

const lotus = await model('artscience');
export default function artscience(k) {
  lotus(k);
  for (const [x,z] of circle(32,10)) {
    k.lamp([x,1.8,z],[x*.74,19,z*.74],{power:3.7,angle:29});
    k.point([x,1.3,z],'#9fe7ee',{size:.15,power:.7});
  }
}
