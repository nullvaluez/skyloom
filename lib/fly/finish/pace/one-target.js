import { NearestFilter, RGBAIntegerFormat, UnsignedIntType, WebGLRenderTarget } from 'three';
import { Quad } from '../image/quad.js';

/**
 * One colour target for a long program with two outputs.
 *
 * On Windows a program is compiled when it links, on a thread of its own, and
 * ANGLE takes one colour target for granted. A first draw into two compiles it
 * once more, on the main thread of the graphics process, while the page waits:
 * 4 s for the clouds. So the long program writes both outputs into one picture
 * of integers, as the half floats they would have become anyway, and a program
 * of one line puts them where they belong.
 */
const OUTPUT = /layout\s*\(\s*location\s*=\s*([01])\s*\)\s*out\s+vec4\s+(\w+)\s*;/g, MAIN = 'void main(){';

/** The text of a fragment shader with two vec4 outputs, writing both into the target of a TwoFromOne. */
export function oneTarget(fragment) {
  const names = [], text = fragment.replace(OUTPUT, (_, i, name) => { names[i] = name; return `${i === '0' ? 'layout(location=0) out highp uvec4 packedOutputs;' : ''}vec4 ${name};`; });
  if (!names[0] || !names[1] || text.split(MAIN).length !== 2) throw Error('oneTarget() needs two outputs and one main()');
  const [a, b] = names;
  return `${text.replace(MAIN, 'void bothOutputs(){')}\n${MAIN}bothOutputs();packedOutputs=uvec4(packHalf2x16(${a}.xy),packHalf2x16(${a}.zw),packHalf2x16(${b}.xy),packHalf2x16(${b}.zw));}`;
}

export class TwoFromOne {
  constructor(name) {
    this.packed = new WebGLRenderTarget(2, 2, { format: RGBAIntegerFormat, type: UnsignedIntType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });
    this.packed.texture.name = name;
    this.quad = new Quad(name, `layout(location=1) out vec4 oSecond;uniform highp usampler2D uPacked;
void main(){uvec4 p=texelFetch(uPacked,ivec2(gl_FragCoord.xy),0);oColor=vec4(unpackHalf2x16(p.x),unpackHalf2x16(p.y));oSecond=vec4(unpackHalf2x16(p.z),unpackHalf2x16(p.w));}`, { uPacked: { value: this.packed.texture } });
  }

  /** draw(target) makes the long program's one draw; `pair` is the target with the two half float pictures. False: nothing has come into them yet. */
  render(renderer, pair, draw) {
    if (this.packed.width !== pair.width || this.packed.height !== pair.height) this.packed.setSize(pair.width, pair.height);
    draw(this.packed);
    return this.quad.render(renderer, pair);
  }

  dispose() { this.packed.dispose(); this.quad.dispose(); }
}
