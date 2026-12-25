/** Reads the small pictures of hud-luma.js. The graphics process answers when it has time, and only this worker waits for it. */
let g = null;
self.onmessage = ({ data: picture }) => {
  const { width, height } = picture;
  g ??= new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true, alpha: false });
  g.drawImage(picture, 0, 0);
  picture.close();
  const bytes = new Uint8Array(g.getImageData(0, 0, width, height).data.buffer);
  self.postMessage(bytes, [bytes.buffer]);
};
