import { Mesh } from 'three';
import { registerRangeHooks } from '../../ultra-shadow-list.js';

/**
 * A buffer on the card that fills piece by piece; three would send it whole at its first draw, fifteen megabytes for
 * New York. It writes through the copy target, which no vertex array remembers.
 */
export class CardBuffer {
  constructor(gl, bytes, index = false) {
    this.gl = gl;
    this.buffer = gl.createBuffer();
    if (index) { // must meet the index's own target first: in a vertex array of its own, and past PACE's note of what is bound
      const { bindVertexArray } = Object.getPrototypeOf(gl), was = gl.getParameter(gl.VERTEX_ARRAY_BINDING), own = gl.createVertexArray();
      bindVertexArray.call(gl, own);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffer);
      bindVertexArray.call(gl, was);
      gl.deleteVertexArray(own);
    }
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, this.buffer);
    gl.bufferData(gl.COPY_WRITE_BUFFER, bytes, gl.STATIC_DRAW);
  }
  write(at, array) {
    this.gl.bindBuffer(this.gl.COPY_WRITE_BUFFER, this.buffer);
    this.gl.bufferSubData(this.gl.COPY_WRITE_BUFFER, at, array);
  }
  /** For three: `count` rows of `stride` numbers of a type (three's GLBufferAttribute, which knows no rows). */
  as(type, elementSize, stride, count) {
    return { isGLBufferAttribute: true, buffer: this.buffer, type, elementSize, stride, itemSize: stride, count, version: 0, normalized: false };
  }
  dispose() { this.gl.deleteBuffer(this.buffer); }
}

/** Pieces of an index of 32 bit numbers; a piece that goes on where the last one ended makes it longer. */
class Pieces {
  constructor(most) { this.starts = new Int32Array(most); this.counts = new Int32Array(most); this.clear(); }
  clear() { this.n = this.total = 0; }
  add(start, count) {
    const last = this.n - 1;
    if (last >= 0 && this.starts[last] + this.counts[last] * 4 === start * 4) this.counts[last] += count;
    else { this.starts[this.n] = start * 4; this.counts[this.n++] = count; }
    this.total += count;
  }
}

/** A mesh that draws pieces of its index in one call, others for the sun than for the eye. A change of pieces sends nothing. */
export class PieceMesh extends Mesh {
  constructor(geometry, material, most) {
    super(geometry, material);
    this.isBatchedMesh = true; // three's way to its multi-draw; its materials undefine USE_BATCHING
    this._matricesTexture = this._indirectTexture = this._colorsTexture = this.colorTexture = null;
    this.eye = new Pieces(most);
    this.sun = new Pieces(most);
    this.show(this.eye);
    this.onBeforeShadow = () => this.show(this.sun);
    this.onAfterShadow = () => this.show(this.eye);
    registerRangeHooks(this);
  }
  show(pieces) { this._multiDrawStarts = pieces.starts; this._multiDrawCounts = pieces.counts; this._multiDrawCount = pieces.n; }
  raycast() {}
}
