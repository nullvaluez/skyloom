import { CardBuffer } from '../landmarks/card.js';

/**
 * Work that comes to the card a little a frame. A step is called again and again until it is done: it answers 'more' (go on
 * at once if there is time), 'part' (this was enough for one picture, unless nobody sees it), 'wait' (for something else, so
 * in the next frame) or nothing at all when it is finished.
 */
const PIECE = 1 << 20; // bytes in one upload

/** Goes on with a list of steps for about `ms`; true while there is something left. covered: behind the curtain. */
export function advance(steps, ms, covered = false) {
  const until = performance.now() + ms;
  while (steps.length) { const r = steps[0](); if (!r) steps.shift(); else if (r === 'wait' || (r === 'part' && !covered)) break; if (performance.now() > until) break; }
  return steps.length > 0;
}

const FORM = { byte: ['RGBA', 'UNSIGNED_BYTE'], 1028: ['RED', 'HALF_FLOAT'], RGBA32UI: ['RGBA_INTEGER', 'UNSIGNED_INT'], 1030: ['RG', 'UNSIGNED_BYTE'] }; // 1028: three's RedFormat, half floats in all of mine
/** A DataTexture: first its room on the card, then its rows, a megabyte a frame. */
export function textureStep(renderer, t) {
  const gl = renderer.getContext(), { data, width, height } = t.image, row = data.length / height, rows = Math.max(1, Math.floor(PIECE / (data.byteLength / height))); let y = -1;
  return () => {
    if (y < 0) { t.source.dataReady = false; renderer.initTexture(t); t.source.dataReady = true; y = 0; return 'part'; }
    const n = Math.min(rows, height - y), { state, properties } = renderer, form = FORM[t.internalFormat ?? t.format] ?? FORM.byte;
    state.bindTexture(gl.TEXTURE_2D, properties.get(t).__webglTexture);
    state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); state.pixelStorei(gl.UNPACK_ALIGNMENT, t.unpackAlignment);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, width, n, gl[form[0]], gl[form[1]], data.subarray(y * row, (y + n) * row));
    state.unbindTexture();
    return (y += n) < height ? 'part' : undefined;
  };
}

/**
 * The arrays of a geometry, a megabyte a frame, before it is drawn for the first time: three would send all of them in that
 * frame, seven megabytes for the houses of Kennedy. Its sphere must be known, and every row four bytes wide or a multiple.
 */
export function geometryStep(renderer, g) {
  const gl = renderer.getContext(), KIND = { Float32Array: gl.FLOAT, Uint32Array: gl.UNSIGNED_INT, Int8Array: gl.BYTE, Uint8Array: gl.UNSIGNED_BYTE }, list = [...Object.entries(g.attributes), ['', g.index]];
  let card = null, at = 0;
  return () => {
    const [name, a] = list[0], { array } = a, n = Math.min(PIECE, array.byteLength - at);
    card ??= new CardBuffer(gl, array.byteLength, !name);
    card.write(at, new Uint8Array(array.buffer, array.byteOffset + at, n));
    if ((at += n) < array.byteLength) return 'part';
    const on = Object.assign(card.as(KIND[array.constructor.name], array.BYTES_PER_ELEMENT, a.itemSize, a.count), { normalized: a.normalized });
    if (name) g.setAttribute(name, on); else g.setIndex(Object.assign(on, { array: new array.constructor(0) })); // others ask an index for its array: the city's streamer stopped at every picture without one
    list.shift(); card = null; at = 0;
    return list.length ? 'part' : undefined;
  };
}

/** Sets how much of a mesh is drawn and gives back what it was. */
function amount(m, n) {
  const g = m.geometry; let was;
  if (m.isInstancedMesh) { was = m.count; m.count = n; } else if (g.isInstancedBufferGeometry) { was = g.instanceCount; g.instanceCount = n; } else { was = g.drawRange.count; g.setDrawRange(0, n); }
  return was;
}
/**
 * Meshes nobody sees yet: each is handed to the renderer with nothing to draw, so that its program links and its triangles
 * arrive before it is due. list(): the meshes, asked for when it begins; together(): how many at a time.
 */
export function firstDraws(renderer, list, together = () => 1) {
  let left = null; const on = [];
  const begin = () => { for (const most = together(); on.length < most && left.length;) { const m = left.shift(); on.push({ m, was: amount(m, 0), culled: m.frustumCulled, frames: 0, sent: false }); m.frustumCulled = false; m.visible = true; } return on.length ? 'wait' : undefined; };
  return () => {
    if (!left) { left = [...list()]; return begin(); }
    for (const o of on.splice(0)) {
      const ready = renderer.properties.get(o.m.material).currentProgram?.isReady();
      if (ready ? !o.sent : ++o.frames < 900) { o.sent = !!ready; on.push(o); continue; } // the link itself runs elsewhere; the frame after it the triangles go over
      amount(o.m, o.was); o.m.frustumCulled = o.culled; o.m.visible = false;
    }
    return begin();
  };
}
