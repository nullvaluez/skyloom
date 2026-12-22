/** wild-review.cjs with extras, same arguments otherwise:
 *    --pitch=<degrees>      hold the camera at a pitch, -90 is straight down
 *    --burst=<v>:<n>:<step> after each still fly at v m/s and save n full-size frames, step frames apart
 *    --block=<glob>         refuse requests that match, to fly through an outage
 *    --probe=<file.js>      evaluate a function in the page after each still and print what it returns (data URLs in `shots` are saved)
 *    node scripts/wild/tilt.cjs --url=... --flags=WILD_FOREST --out=... --shots=smokies@noon --pitch=-90 */
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process');
const args = process.argv.slice(2), opt = n => args.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3), pitch = opt('pitch'), burst = opt('burst'), probe = opt('probe'), block = opt('block');
const src = fs.readFileSync(path.join(__dirname, '../wild-review.cjs'), 'utf8'), anchor = "window.__gl.domElement.setAttribute('data-look-canvas', '');";
if (!src.includes(anchor)) throw Error('wild-review.cjs changed');
const hook = pitch == null ? anchor : `${anchor}
    const cam = r.camera, plain = cam.updateMatrixWorld;
    cam.updateMatrixWorld = function (f) { const h = window.__hold; if (h) { const y = -h.heading / 2, p = ${(pitch * Math.PI / 360).toFixed(6)}, sy = Math.sin(y), cy = Math.cos(y), sp = Math.sin(p), cp = Math.cos(p); this.quaternion.set(cy * sp, sy * cp, -sy * sp, cy * cp); } plain.call(this, f); };`;
const tmp = path.join(__dirname, `../.wild-tilt-${process.pid}.cjs`); fs.writeFileSync(tmp, src.replace(anchor, hook).replace("await page.route('**/api/weather**'", `${block ? `await page.route('${block}', r => r.abort());\n  ` : ''}await page.route('**/api/weather**'`).replace("report.shots.push(", `${burst ? `{
      const [v, n, step] = '${burst}'.split(':').map(Number), shots = await page.evaluate(async ([v, n, step]) => { const out = [], src = window.__gl.domElement; window.__hold.v = v; let i = -20;
        await new Promise(done => { const f = () => { if (i >= 0 && i % step === 0) { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); out.push(c); } if (++i >= n * step) done(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }); window.__hold.v = 0; return out.map(c => c.toDataURL('image/png')); }, [v, n, step]);
      shots.forEach((d, i) => fs.writeFileSync(path.join(out, name + '__' + time + '__burst' + i + '.png'), Buffer.from(d.split(',')[1], 'base64')));
    } ` : ''}${probe ? `{ const r = await page.evaluate(${JSON.stringify(`(${fs.readFileSync(probe ?? __filename, 'utf8')})()`)}); (r.shots || []).forEach((d, i) => fs.writeFileSync(path.join(out, name + '__probe' + i + '.jpg'), Buffer.from(d.split(',')[1], 'base64'))); delete r.shots; console.log('PROBE', name, JSON.stringify(r)); }\n` : ''}report.shots.push(`));
try { process.exitCode = spawnSync(process.execPath, [tmp, ...args.filter(a => !/^--(pitch|burst|probe|block)=/.test(a))], { stdio: 'inherit' }).status; } finally { fs.unlinkSync(tmp); }
