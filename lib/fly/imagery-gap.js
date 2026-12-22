// Esri World Imagery answers 200 with one fixed grey JPEG ("Map data not yet
// available") past the deepest level it holds for a place. Most wilderness ends
// at z17 and most open ocean at z13, so the tile is met on every low flight
// there. It is an absence, not imagery: recognise the exact bytes, and find
// the part of a coarser tile that covers the same ground.

const GAP_BYTES = 2521;
const GAP_FNV = 0x92d9118f; // FNV-1a of the tile, identical at every level and place

export async function isImageryGap(blob) {
  if (blob?.size !== GAP_BYTES) return false;
  let h = 0x811c9dc5;
  for (const b of new Uint8Array(await blob.arrayBuffer())) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h === GAP_FNV;
}

const TILE = /World_Imagery\/MapServer\/tile\/(\d+)\/(\d+)\/(\d+)/;

/** { z, y, x } of an Esri imagery URL, or null for any other source. */
export function imageryTile(url) {
  const m = TILE.exec(url);
  return m && { z: +m[1], y: +m[2], x: +m[3] };
}

/** The tile `up` levels coarser and the [x0, y0, x1, y1] part of it (north up) that `clip` of this tile covers. */
export function imageryAncestor(url, up, clip = [0, 0, 1, 1]) {
  const t = imageryTile(url);
  if (!t || up < 1 || up > t.z) return null;
  const n = 2 ** up, x = Math.floor(t.x / n), y = Math.floor(t.y / n);
  const ox = t.x - x * n, oy = t.y - y * n;
  return {
    url: url.replace(TILE, `World_Imagery/MapServer/tile/${t.z - up}/${y}/${x}`),
    clip: [(ox + clip[0]) / n, (oy + clip[1]) / n, (ox + clip[2]) / n, (oy + clip[3]) / n],
  };
}

/**
 * Draw `clip` of a decoded tile over the whole of ctx's canvas. Reads two texels
 * past the crop, so the smooth filter meets the same neighbours on both sides
 * of a border between two tiles cut from one ancestor.
 */
export function drawImageryPart(ctx, image, clip, size) {
  const W = image.width, H = image.height, pad = 2;
  const x0 = Math.max(0, clip[0] * W - pad), y0 = Math.max(0, clip[1] * H - pad);
  const x1 = Math.min(W, clip[2] * W + pad), y1 = Math.min(H, clip[3] * H + pad);
  const kx = size / ((clip[2] - clip[0]) * W), ky = size / ((clip[3] - clip[1]) * H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, x0, y0, x1 - x0, y1 - y0,
    (x0 - clip[0] * W) * kx, (y0 - clip[1] * H) * ky, (x1 - x0) * kx, (y1 - y0) * ky);
}
