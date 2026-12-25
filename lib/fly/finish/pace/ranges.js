/**
 * A small change to a big buffer is a small one on the card too.
 *
 * On Windows a buffer of vertices stands twice: where the page writes, in the memory of the computer, and where the card
 * draws from. After any write ANGLE copies ALL of it over at the next draw, in the middle of the world's pass, and the next
 * write waits until the card is done with that. A house put down on finer ground brought three megabytes over, a third of
 * a megabyte of a shopping mall thirty, picture after picture.
 *
 * What the card itself has written, though, counts as the newest there is: from then on its copy is the only one, and
 * copyBufferSubData changes exactly the range it is told. So a big buffer that is about to be changed in part is adopted:
 * the card writes its first eight bytes (transform feedback) and gets them back at once. Every part then goes through a
 * small buffer that has rested long enough for nobody to be reading it.
 *
 * Big buffers are static whatever they were asked to be: the others ANGLE keeps in the computer's memory and sends again for
 * every draw that reads them.
 */
const BIG = 1 << 17, PIECE = 1 << 20, RESTS_MS = 120;
const SPARES = [[4096, 160], [16384, 160], [65536, 96], [262144, 32], [PIECE, 12]]; // bytes, how many at most
const ARRAY = 0x8892, INDEX = 0x8893, READ = 0x8f36, WRITE = 0x8f37, FEEDBACK = 0x8e22, FEEDBACK_BUFFER = 0x8c8e, DISCARD = 0x8c89, DRAW_FRAMEBUFFER = 0x8ca9, STATIC = 0x88e4, LINES = 1;
const BOUND = { [ARRAY]: 0x8894, [WRITE]: 0x8f37 }, PROGRAM = 0x8b8d, VERTEX_ARRAY = 0x85b5, FRAMEBUFFER = 0x8ca6;

export function installRanges(renderer) {
  const gl = renderer.getContext(), raw = typeof WebGL2RenderingContext === 'undefined' ? gl : WebGL2RenderingContext.prototype;
  if (!gl.copyBufferSubData || !gl.beginTransformFeedback) return null;
  const fill = gl.bufferData.bind(gl), send = gl.bufferSubData.bind(gl), point = gl.vertexAttribPointer.bind(gl);
  let sizes = new WeakMap(), read = new WeakSet(), own = new WeakSet(); // bytes of a buffer; those whose numbers the card reads as they are; the adopted ones
  let pen = null, racks = [];
  const stats = { adopted: 0, parts: 0, partMB: 0, spares: 0, spareMB: 0 }, lane = { on: true, stats };

  function start() {
    const program = gl.createProgram(), target = gl.createFramebuffer(), pixel = gl.createRenderbuffer(), before = gl.getParameter(FRAMEBUFFER), was = gl.getParameter(gl.RENDERBUFFER_BINDING);
    for (const [kind, text] of [[gl.VERTEX_SHADER, 'flat out float nothing;void main(){nothing=0.;gl_Position=vec4(0.);}'], [gl.FRAGMENT_SHADER, 'void main(){}']]) { const s = gl.createShader(kind); raw.shaderSource.call(gl, s, `#version 300 es\n${text}`); gl.compileShader(s); gl.attachShader(program, s); }
    gl.transformFeedbackVaryings(program, ['nothing'], gl.INTERLEAVED_ATTRIBS);
    raw.linkProgram.call(gl, program);
    gl.bindRenderbuffer(gl.RENDERBUFFER, pixel); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, 1, 1);
    raw.bindFramebuffer.call(gl, DRAW_FRAMEBUFFER, target); gl.framebufferRenderbuffer(DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, pixel);
    raw.bindFramebuffer.call(gl, DRAW_FRAMEBUFFER, before); gl.bindRenderbuffer(gl.RENDERBUFFER, was);
    pen = { program, target, points: gl.createVertexArray(), out: gl.createTransformFeedback() };
    racks = SPARES.map(([size, most]) => ({ size, most, list: [], next: 0 }));
  }

  /** A small buffer nobody reads any more: the one used longest ago, or a new one. */
  function spare(bytes) {
    const rack = racks.find((r) => r.size >= bytes), { list, size, most } = rack, now = performance.now();
    let s = list[rack.next];
    if ((!s || now - s.at < RESTS_MS) && list.length < most) {
      s = { buffer: gl.createBuffer(), at: 0 };
      gl.bindBuffer(READ, s.buffer); fill(READ, size, STATIC);
      list.splice(rack.next, 0, s); stats.spares++; stats.spareMB += size / 1048576;
    } else gl.bindBuffer(READ, s.buffer);
    rack.next = (rack.next + 1) % list.length;
    s.at = now;
  }

  /** n numbers of `data` from `from` on, to byte `at` of an adopted buffer. */
  function write(buffer, at, data, from, n) {
    const unit = data.BYTES_PER_ELEMENT, most = PIECE / unit;
    gl.bindBuffer(WRITE, buffer);
    for (let i = 0; i < n; i += most) {
      const k = Math.min(most, n - i), bytes = k * unit;
      spare(bytes);
      send(READ, 0, data, from + i, k);
      gl.copyBufferSubData(READ, WRITE, 0, at + i * unit, bytes);
      stats.parts++; stats.partMB += bytes / 1048576;
    }
  }

  /** `data` is all of the buffer, as three has it: its first eight bytes are written twice. */
  function adopt(buffer, data) {
    const program = gl.getParameter(PROGRAM), array = gl.getParameter(VERTEX_ARRAY), target = gl.getParameter(FRAMEBUFFER);
    for (const t of [ARRAY, READ, WRITE]) gl.bindBuffer(t, null); // what is written may be bound nowhere else
    raw.bindVertexArray.call(gl, pen.points); raw.useProgram.call(gl, pen.program); raw.bindFramebuffer.call(gl, DRAW_FRAMEBUFFER, pen.target);
    gl.bindTransformFeedback(FEEDBACK, pen.out); gl.bindBufferBase(FEEDBACK_BUFFER, 0, buffer);
    gl.enable(DISCARD); gl.beginTransformFeedback(LINES); raw.drawArrays.call(gl, LINES, 0, 2); gl.endTransformFeedback(); gl.disable(DISCARD);
    gl.bindBufferBase(FEEDBACK_BUFFER, 0, null); gl.bindTransformFeedback(FEEDBACK, null);
    raw.bindFramebuffer.call(gl, DRAW_FRAMEBUFFER, target); raw.useProgram.call(gl, program); raw.bindVertexArray.call(gl, array); gl.bindBuffer(ARRAY, buffer);
    own.add(buffer); stats.adopted++;
    write(buffer, 0, data, 0, 8 / data.BYTES_PER_ELEMENT);
  }

  gl.bufferData = (target, data, usage, ...rest) => {
    const bytes = typeof data === 'number' ? data : data?.byteLength ?? 0;
    if (target in BOUND) { const buffer = gl.getParameter(BOUND[target]); if (buffer) { sizes.set(buffer, bytes); own.delete(buffer); } }
    fill(target, data, lane.on && bytes >= BIG && (target in BOUND || target === INDEX) ? STATIC : usage, ...rest);
  };
  gl.bufferSubData = (...a) => {
    const [target, at, data, from = 0, n = 0] = a, unit = data?.BYTES_PER_ELEMENT;
    if (target in BOUND && unit) {
      const buffer = gl.getParameter(BOUND[target]), count = n || data.length - from;
      if (!own.has(buffer) && lane.on && target === ARRAY && sizes.get(buffer) >= BIG && read.has(buffer) && at === from * unit && data.byteLength === sizes.get(buffer)) adopt(buffer, data);
      if (own.has(buffer)) { write(buffer, at, data, from, count); return; }
    }
    send(...a);
  };
  // Three bytes or three shorts are nothing the card can read: ANGLE makes four of them, out of the computer's copy. Such a buffer stays as it is.
  const odd = new WeakSet();
  gl.vertexAttribPointer = (i, n, type, ...rest) => {
    const buffer = gl.getParameter(BOUND[ARRAY]);
    if (buffer) { if (n === 3 && type !== 0x1406 && type !== 0x140b) { odd.add(buffer); read.delete(buffer); } else if (!odd.has(buffer)) read.add(buffer); }
    point(i, n, type, ...rest);
  };
  start();
  gl.canvas?.addEventListener?.('webglcontextrestored', () => { sizes = new WeakMap(); read = new WeakSet(); own = new WeakSet(); start(); });
  return lane;
}
