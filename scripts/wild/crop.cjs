/** node scripts/wild/crop.cjs out.png <scale> file@x,y,w,h ... : crops side by side */
const sharp = require('sharp'); const [, , out, scale, ...items] = process.argv;
(async () => { const parts = []; let x = 0, H = 0; for (const it of items) { const [f, r] = it.split('@'), [l, t, w, h] = r.split(',').map(Number), W = Math.round(w * scale), hh = Math.round(h * scale); parts.push({ input: await sharp(f).extract({ left: l, top: t, width: w, height: h }).resize(W, hh, { kernel: 'lanczos3' }).png().toBuffer(), left: x, top: 0 }); x += W + 4; H = Math.max(H, hh); }
  await sharp({ create: { width: x, height: H, channels: 3, background: '#000' } }).composite(parts).png().toFile(out); })();
