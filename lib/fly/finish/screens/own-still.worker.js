/** Makes a photograph of the title out of what the canvas showed, and puts it away (own-still.js). */
import '../pace/give-back.js';
const webp = (canvas, quality) => canvas.convertToBlob({ type: 'image/webp', quality });
onmessage = async ({ data: { picture, width, store, url } }) => {
  try {
    const height = Math.round((width * picture.height) / picture.width), large = new OffscreenCanvas(width, height), small = new OffscreenCanvas(18, 5);
    const pen = large.getContext('2d'); pen.imageSmoothingQuality = 'high'; pen.drawImage(picture, 0, 0, width, height);
    const mix = new OffscreenCanvas(180, 50), rough = mix.getContext('2d'); rough.imageSmoothingQuality = 'high'; rough.drawImage(large, 0, 0, 180, 50); const dot = small.getContext('2d'); dot.imageSmoothingQuality = 'high'; dot.drawImage(mix, 0, 0, 18, 5);
    // A picture taken through a curtain is dark and empty: nobody wants to be greeted by that.
    const px = rough.getImageData(0, 0, 180, 50).data, light = new Float32Array(9000); let sum = 0; for (let i = 0; i < 9000; i++) sum += light[i] = (px[i * 4] * 0.2126 + px[i * 4 + 1] * 0.7152 + px[i * 4 + 2] * 0.0722) / 255;
    let detail = 0; for (let y = 0; y < 50; y++) for (let x = 1; x < 180; x++) detail += Math.abs(light[y * 180 + x] - light[y * 180 + x - 1]);
    if (sum / 9000 < 0.03 || detail / 9000 < 0.004) { postMessage({ url, empty: true }); return; }
    const [photo, blur] = await Promise.all([webp(large, 0.86), webp(small, 0.5)]), bytes = new Uint8Array(await blur.arrayBuffer());
    await (await caches.open(store)).put(url, new Response(photo, { headers: { 'content-type': photo.type } }));
    postMessage({ url, blur: `data:${blur.type};base64,${btoa(String.fromCharCode(...bytes))}`, size: photo.size });
  } catch (error) { postMessage({ url, error: String(error?.message ?? error) }); } finally { picture.close(); }
};
