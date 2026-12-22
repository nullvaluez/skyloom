/** wild-review.cjs with the camera held at a pitch: same arguments plus --pitch=<degrees, -90 is straight down>.
 *    node scripts/wild/tilt.cjs --url=... --flags=WILD_FOREST --out=... --shots=smokies@noon --pitch=-90 */
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process');
const args = process.argv.slice(2), pitch = Number(args.find(a => a.startsWith('--pitch='))?.slice(8) ?? -90);
const src = fs.readFileSync(path.join(__dirname, '../wild-review.cjs'), 'utf8'), anchor = "window.__gl.domElement.setAttribute('data-look-canvas', '');";
if (!src.includes(anchor)) throw Error('wild-review.cjs changed');
const hook = `${anchor}
    const cam = r.camera, plain = cam.updateMatrixWorld;
    cam.updateMatrixWorld = function (f) { const h = window.__hold; if (h) { const y = -h.heading / 2, p = ${(pitch * Math.PI / 360).toFixed(6)}, sy = Math.sin(y), cy = Math.cos(y), sp = Math.sin(p), cp = Math.cos(p); this.quaternion.set(cy * sp, sy * cp, -sy * sp, cy * cp); } plain.call(this, f); };`;
const tmp = path.join(__dirname, `../.wild-tilt-${process.pid}.cjs`); fs.writeFileSync(tmp, src.replace(anchor, hook));
try { process.exitCode = spawnSync(process.execPath, [tmp, ...args.filter(a => !a.startsWith('--pitch='))], { stdio: 'inherit' }).status; } finally { fs.unlinkSync(tmp); }
