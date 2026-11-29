// Read the captured production frames. The camera, terrain and colour
// comparisons remain independent so a streaming difference stays visible.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const sharp = require('sharp');

const [captureRoot, flightRoot] = process.argv.slice(2);
assert.ok(captureRoot && flightRoot, 'Supply the capture and flight-throughput directories');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (name, value) => fs.writeFileSync(path.join(captureRoot, name), JSON.stringify(value, null, 2));
const linear = Array.from({ length: 256 }, (_, byte) => {
  const v = byte / 255;
  return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
});
const luminance = (data, i) => .2126 * linear[data[i]] + .7152 * linear[data[i + 1]] + .0722 * linear[data[i + 2]];
const raster = file => sharp(file).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
const rounded = n => +n.toFixed(6);
function medianRect(image, center, radiusX, radiusY) {
  const { width, height, channels } = image.info;
  const x = Math.round(center[0] * (width - 1)), y = Math.round(center[1] * (height - 1));
  const values = [];
  for (let row = y - radiusY; row <= y + radiusY; row++) {
    for (let col = x - radiusX; col <= x + radiusX; col++) values.push(luminance(image.data, (row * width + col) * channels));
  }
  values.sort((a, b) => a - b);
  return { x, y, width: radiusX * 2 + 1, height: radiusY * 2 + 1, medianY: rounded(values[values.length >> 1]) };
}

// Coaming, primary display or attitude instrument, then the near sidewall.
// Each triplet was located on the matching desktop camera capture.
const deckPoints = {
  airliner: {
    ahead: [[.53,.46],[.458,.60],[.17,.83]],
    left: [[.70,.456],[.747,.638],[.228,.88]],
    right: [[.33,.446],[.13,.66],[.88,.61]],
  },
  'warbird-prop': {
    ahead: [[.50,.51],[.443,.61],[.25,.84]],
    left: [[.73,.511],[.72,.641],[.43,.86]],
    right: [[.26,.538],[.128,.674],[.57,.84]],
  },
  f35: {
    ahead: [[.45,.57],[.398,.74],[.19,.86]],
    left: [[.68,.58],[.60,.789],[.35,.90]],
    right: [[.28,.592],[.06,.826],[.613,.89]],
  },
};
async function cockpitValues() {
  const rows = [];
  for (const light of ['noon', 'night']) for (const arm of ['off', 'on']) {
    for (const [deck, angles] of Object.entries(deckPoints)) for (const [angle, points] of Object.entries(angles)) {
      const file = path.join('review-cockpits-' + light + '-' + arm, deck + (angle === 'ahead' ? '' : '-' + angle) + '.png');
      if (!fs.existsSync(path.join(captureRoot, file))) continue;
      const image = await raster(path.join(captureRoot, file));
      const [coaming, instrument, sidewall] = points.map(point => medianRect(image, point, 5, 5));
      rows.push({ light, arm, deck, angle, file: file.split(path.sep).join('/'), coaming, instrument, sidewall });
    }
  }
  write('cockpit-values.json', { method: 'Median linear sRGB luminance in fixed 11-by-11 screen patches, range 0–1. Coordinates are pixels from the top left. These samples describe local value separation.', rows });
}

function compareImages(a, b, region = [0,0,1,1]) {
  const { width, height, channels } = a.info;
  assert.equal(b.info.width, width);
  assert.equal(b.info.height, height);
  assert.equal(b.info.channels, channels);
  const [left,top,right,bottom] = region.map((v, i) => Math.round(v * (i % 2 ? height : width)));
  const pixels = (right-left) * (bottom-top);
  let sum = 0, changed = 0;
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
    const i = (y*width+x)*channels;
    const d = Math.max(Math.abs(a.data[i]-b.data[i]),Math.abs(a.data[i+1]-b.data[i+1]),Math.abs(a.data[i+2]-b.data[i+2]));
    if (d > 8) changed++;
    sum += Math.abs(luminance(a.data,i) - luminance(b.data,i));
  }
  return { width, height, region:[left,top,right,bottom], meanAbsoluteLinearY: rounded(sum / pixels), over8Of255Percent: rounded(100 * changed / pixels) };
}
function compareTiles(a, b) {
  const shared = Object.keys(a).filter(tile => Object.hasOwn(b, tile));
  const mismatches = shared.filter(tile => JSON.stringify(a[tile]) !== JSON.stringify(b[tile]));
  return { originalTiles: Object.keys(a).length, revisedTiles: Object.keys(b).length, shared: shared.length, identicalAttributeHashes: shared.length - mismatches.length, mismatches };
}
function poseDifference(a, b) {
  const positionMetres = Math.hypot(...a.position.map((v,i) => v-b.position[i]));
  const dot = Math.abs(a.camera.reduce((s,v,i) => s+v*b.camera[i],0));
  return { positionWorldUnits: rounded(positionMetres), cameraDegrees: rounded(2*Math.acos(Math.min(1,dot))*180/Math.PI), fovDegrees: rounded(Math.abs(a.fov-b.fov)) };
}
async function worldPixels() {
  const rows = [];
  for (const route of ['paris','paris-turn','paris-sunset','innsbruck','jfk-night']) {
    const dirs = ['off','on'].map(arm => path.join(flightRoot,'review-'+route+'-'+arm,'high','pixels'));
    if (!dirs.every(dir => fs.existsSync(path.join(dir,'quality-views.json')))) continue;
    const eyes = dirs.map(dir => read(path.join(dir,'quality-views.json')));
    const [a,b] = await Promise.all(dirs.map(dir => raster(path.join(dir,'quality-high.png'))));
    const terrain = compareTiles(...dirs.map(dir => read(path.join(dir,'terrain.json'))));
    const row = { route, high:compareImages(a,b), pose:poseDifference(eyes[0][0],eyes[1][0]), terrain,
      quality:eyes.map(views => views.map(({preset,tier,dpr,buffer}) => ({preset,tier,dpr,buffer}))) };
    for (const [field, prefix] of [['cityOnly','city-only'],['repeatOriginal','city-control']]) {
      const control = path.join(flightRoot,'review-'+prefix+'-'+route,'high','pixels');
      if (!fs.existsSync(path.join(control,'quality-views.json'))) continue;
      const frame = await raster(path.join(control,'quality-high.png'));
      row[field] = {
        entireFrame: compareImages(a,frame), exterior: compareImages(a,frame,[.37,.24,.66,.35]),
        pose: poseDifference(eyes[0][0],read(path.join(control,'quality-views.json'))[0]),
        terrain: compareTiles(read(path.join(dirs[0],'terrain.json')), read(path.join(control,'terrain.json'))),
      };
    }
    if (route === 'paris' || route === 'paris-sunset') {
      // Through the centre windscreen, clear of the post, wipers and labels.
      row.horizon = [a,b].map(image => {
        const sky = medianRect(image,[.403,.151],14,3), land = medianRect(image,[.403,.197],14,3);
        return {sky,land,absoluteSeparation:rounded(Math.abs(sky.medianY-land.medianY))};
      });
    }
    rows.push(row);
  }
  write('world-pixels.json', { method:'Original and revised production captures, with all six review switches off or on. Differences include art, lighting, traffic and the streamer. The terrain check compares emitted attribute hashes for shared tile keys. Each fixed image pair carries its measured camera delta. Horizon samples use the same two screen patches on both arms.',rows });
}
(async () => { await cockpitValues(); await worldPixels(); })().catch(error => { console.error(error); process.exitCode = 1; });
