/**
 * Reads the small pictures of hud-luma.js.
 *
 * To read a picture of the card on a 2D canvas is one call, and in it the graphics process stands still until the card is through with
 * everything it has been given: the page's own drawing with it, up to 56 ms, eleven times a second (measured over Midtown). So the copy
 * is asked for by a context of our own, a fence says when the card has made it, and only then is it fetched: nobody waits for the card but
 * this worker. Without such a context, or with `card` off, the old way.
 */
import '../pace/give-back.js';
let g = null, card;
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

function open(width, height) {
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2', { alpha: false, depth: false, antialias: false, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const texture = gl.createTexture(), bytes = width * height * 4;
  gl.bindTexture(gl.TEXTURE_2D, texture); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, gl.createFramebuffer()); gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, gl.createBuffer()); gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_READ);
  return { gl, width, height, bytes };
}

/** The bytes of a picture, or null: this context cannot. */
async function fetchFrom({ gl, width, height, bytes }, picture) {
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  let state; do { await wait(6); state = gl.clientWaitSync(fence, 0, 0); } while (state === gl.TIMEOUT_EXPIRED);
  gl.deleteSync(fence);
  if (state === gl.WAIT_FAILED || gl.isContextLost()) return null;
  const out = new Uint8Array(bytes); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out);
  return out;
}

function draw(picture) {
  const { width, height } = picture;
  g ??= new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true, alpha: false });
  g.drawImage(picture, 0, 0);
  return new Uint8Array(g.getImageData(0, 0, width, height).data.buffer);
}

self.onmessage = async ({ data: [picture, own] }) => {
  let bytes = null;
  if (own) try { card = card === undefined ? open(picture.width, picture.height) : card; if (card) bytes = await fetchFrom(card, picture); } catch { /* the old way */ }
  if (own && bytes === null) card = null;
  bytes ??= draw(picture);
  picture.close();
  self.postMessage(bytes, [bytes.buffer]);
};
