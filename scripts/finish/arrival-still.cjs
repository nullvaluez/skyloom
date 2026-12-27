// Draws the still that stands in the HTML before anything else has come (lib/fly/finish/arrival/first-earth.js) and writes it as a small picture into first-picture.js.
// The page used to draw it itself, as an SVG: its two gradients cost the browser 200 to 250 ms of compiling before the first picture could be shown. Run it again when START changes; verify-arrival.mjs says so.
//   node scripts/finish/arrival-still.cjs [--sheet=out.jpg] (the drawing over the picture, for the eye)
const fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright'), sharp = require('sharp');
const root = path.join(__dirname, '../..'), sheet = process.argv.find((a) => a.startsWith('--sheet='))?.slice(8), W = 7680, H = 1440, SMALL = 3840; // three screens beside each other are no wider
(async () => {
  const { firstEarth, STILL_KEY } = await import('../../lib/fly/finish/arrival/first-earth.js');
  const browser = await chromium.launch({ channel: 'msedge', headless: true }), page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(`<body style="margin:0;background:#000;overflow:hidden"><style>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}</style>${firstEarth()}`); const png = await page.screenshot(); await browser.close();
  const made = await sharp(png).resize(SMALL, (SMALL * H) / W, { kernel: 'lanczos3' }).avif({ quality: 62, effort: 9 }).toBuffer();
  fs.writeFileSync(path.join(root, 'lib/fly/finish/arrival/first-picture.js'), `/** Made by scripts/finish/arrival-still.cjs, never by hand: the still key frame of first-earth.js, ${SMALL} x ${(SMALL * H) / W}. */\nexport const FIRST_PICTURE_OF = '${STILL_KEY}';\nexport const FIRST_PICTURE = 'data:image/avif;base64,${made.toString('base64')}';\n`);
  console.log(`${made.length} bytes`);
  if (sheet) { const cut = { left: 1280, top: 0, width: 5120, height: 1440 }, small = (b) => sharp(b).extract(cut).resize(1600, 450).toBuffer(), near = (b) => sharp(b).extract({ left: 4100, top: 420, width: 1600, height: 450 }).toBuffer(), back = await sharp(made).resize(W, H, { kernel: 'cubic' }).png().toBuffer(); await sharp({ create: { width: 1600, height: 1800, channels: 3, background: '#000' } }).composite([{ input: await small(png), left: 0, top: 0 }, { input: await small(back), left: 0, top: 450 }, { input: await near(png), left: 0, top: 900 }, { input: await near(back), left: 0, top: 1350 }]).jpeg({ quality: 92 }).toFile(sheet); }
})();
