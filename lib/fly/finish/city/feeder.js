/**
 * A finished tile is some eight megabytes, and three sends every buffer of it whole, all of them
 * in the frame that first draws it. Here they go ahead, a megabyte a frame, into buffers that three
 * is then given in place of new ones: it reads an attribute's `usage` just before it asks for one.
 */
const SLICE = 1 << 20;

function createFeeder(renderer) {
  const gl = renderer.getContext(), create = gl.createBuffer.bind(gl), fill = gl.bufferData.bind(gl);
  // PACE keeps its own note of the vertex array that is bound; this one puts back what it found.
  const { bindVertexArray } = typeof WebGL2RenderingContext === 'undefined' ? gl : WebGL2RenderingContext.prototype;
  const tiles = new WeakMap();
  let given = null, left = 0;
  gl.createBuffer = () => given ?? create();
  gl.bufferData = (...a) => { if (given === null) fill(...a); else given = null; };

  /** Room for one buffer. An index has to be bound as an index first, and that is written into the vertex array of the moment: so for that moment none. */
  function room(a, index) {
    const buffer = create(), was = index ? gl.getParameter(gl.VERTEX_ARRAY_BINDING) : null;
    if (index) { bindVertexArray.call(gl, null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer); bindVertexArray.call(gl, was); }
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, buffer);
    fill(gl.COPY_WRITE_BUFFER, a.array.byteLength, a.usage);
    return buffer;
  }

  function hand(a, buffer) {
    const { usage, version } = a, plain = { value: usage, writable: true, enumerable: true, configurable: true };
    Object.defineProperty(a, 'usage', { enumerable: true, configurable: true, get() {
      Object.defineProperty(a, 'usage', plain);
      if (a.version === version) given = buffer; else gl.deleteBuffer(buffer); // changed since it was sent: three sends it again
      return usage;
    } });
  }

  return {
    /** Once a frame. k: how much of a slice this frame may carry (several behind the curtain). */
    begin(k) { left = Math.floor(SLICE * k); },
    /** True when the whole geometry is on the card. */
    send(geometry) {
      let t = tiles.get(geometry);
      if (!t) tiles.set(geometry, t = { list: [geometry.index, ...Object.values(geometry.attributes)], at: 0, buffer: null });
      while (t.list.length) {
        const [a] = t.list, { array } = a, size = array.BYTES_PER_ELEMENT, n = Math.min(array.byteLength - t.at, left & ~3);
        if (n <= 0 && array.byteLength) return false;
        t.buffer ??= room(a, a === geometry.index);
        gl.bindBuffer(gl.COPY_WRITE_BUFFER, t.buffer);
        if (n) gl.bufferSubData(gl.COPY_WRITE_BUFFER, t.at, array, t.at / size, n / size);
        t.at += n;
        left -= n;
        if (t.at < array.byteLength) return false;
        hand(a, t.buffer);
        t.list.shift();
        t.at = 0;
        t.buffer = null;
      }
      return true;
    },
  };
}

/** One for each renderer, however often its city is mounted. */
export const feederOf = (renderer) => (renderer.__cityFeeder ??= createFeeder(renderer));
