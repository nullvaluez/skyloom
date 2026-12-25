import { DynamicDrawUsage, Float32BufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh } from 'three';
import { makeNoise } from './noise.js';

const NEVER = -1e6;

/**
 * Many small things of one kind, one draw: a ring of instances. Each is written once with its birth on the flight's clock and
 * the vertex shader does the rest, so a film shows them again and a rewind takes them back.
 */
export class Pool {
  /** most: at a time; parts: [[attribute, size]] in their order; birth: lane of the birth; corners, index: two numbers a vertex and its triangles, a quad if left out. */
  constructor({ name, most, parts, birth, corners = [-1, -1, 1, -1, 1, 1, -1, 1], index = [0, 1, 2, 0, 2, 3], material, order }) {
    this.lanes = parts.reduce((n, [, size]) => n + size, 0);
    this.most = most;
    this.birth = birth;
    this.data = new Float32Array(most * this.lanes);
    this.buffer = new InstancedInterleavedBuffer(this.data, this.lanes, 1).setUsage(DynamicDrawUsage);
    const g = new InstancedBufferGeometry();
    g.setAttribute('aCorner', new Float32BufferAttribute(corners, 2));
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(corners.length * 1.5), 3)); // three counts vertices by it
    g.setIndex(index);
    let at = 0;
    for (const [part, size] of parts) { g.setAttribute(part, new InterleavedBufferAttribute(this.buffer, size, at)); at += size; }
    this.u = material.uniforms;
    this.mesh = Object.assign(new Mesh(g, material), { name, frustumCulled: false, visible: false, renderOrder: order });
    if (this.u.uNoise) this.mesh.onBeforeRender = (renderer) => { this.u.uNoise.value = makeNoise(renderer); };
    this.clear();
  }

  clear() {
    this.data.fill(0);
    for (let i = this.birth; i < this.data.length; i += this.lanes) this.data[i] = NEVER;
    this.head = this.used = 0;
    this.until = NEVER;
    this.origin = null; // scene x and z the ring counts from, so that numbers stay small
    this.whole = true; // the next draw sends all of it
  }

  /** Room for one more that lives until then: where it starts in `data`. x, z: any place near it. */
  take(until, x, z) {
    this.origin ??= { x: Math.round(x), z: Math.round(z) };
    const o = this.head * this.lanes;
    this.head = (this.head + 1) % this.most;
    this.used = Math.min(this.most, this.used + 1);
    this.until = Math.max(this.until, until);
    this.changed(o);
    return o;
  }
  changed(o) { if (!this.whole) this.buffer.addUpdateRange(o, this.lanes); }

  /** The flight goes on from an earlier moment: what came after it has not happened. */
  forget(time) {
    for (let i = this.birth; i < this.data.length; i += this.lanes) if (this.data[i] > time) this.data[i] = NEVER;
    this.whole = true;
  }

  /** Sends what is new. False while nothing of it is left. */
  send(time) {
    const { mesh, buffer } = this;
    mesh.visible = this.until > time && this.used > 0;
    if (!mesh.visible) { this.whole = true; return false; }
    if (this.whole) buffer.clearUpdateRanges();
    if (this.whole || buffer.updateRanges.length) buffer.needsUpdate = true;
    this.whole = false;
    mesh.geometry.instanceCount = this.used;
    mesh.position.set(this.origin.x, 0, this.origin.z);
    this.u.uTime.value = time;
    return true;
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
