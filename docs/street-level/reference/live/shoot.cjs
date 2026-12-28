/** The live proof as a picture, or to walk about in.
 *   node shoot.cjs out.png data=<folder of export.py> w=960 h=540 n=12 sec=90 look=full|sun|flat|clay eye=x,y,z aim=x,y,z lens=26
 *   node shoot.cjs serve   data=<folder>          prints an address: open it in Chrome, add &walk=1
 *   gpu=1  the computer's own card instead of drawing by software. Frame times mean something only then.
 */
const http = require('http'), fs = require('fs'), path = require('path');
const [out, ...rest] = process.argv.slice(2), A = Object.fromEntries(rest.map((a) => { const [k, ...v] = a.split('='); return [k, v.join('=')]; }));
const DATA = path.resolve(A.data ?? '.street-data/proof'), THREE = process.env.THREE_DIR ?? path.join(__dirname, '../../../../node_modules/three'), types = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };
const root = (u) => (u.startsWith('/three/') ? [THREE, u.slice(7)] : u.startsWith('/data/') ? [DATA, u.slice(6)] : [__dirname, u === '/' ? 'page.html' : u.slice(1)]);
const server = http.createServer((q, r) => {
  const [dir, name] = root(decodeURIComponent(q.url.split('?')[0])), f = path.join(dir, name);
  if (!f.startsWith(dir + path.sep) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(+(A.port ?? 0), '127.0.0.1', async () => {
  const asked = rest.filter((a) => !/^(data|port|sec|gpu)=/.test(a)).join('&'), url = `http://127.0.0.1:${server.address().port}/?${asked}`;
  if (out === 'serve') return console.log(`${url}${asked ? '&' : ''}w=2560&h=1080&n=64&walk=1`);
  const { chromium } = require('playwright'), args = A.gpu ? (process.platform === 'win32' ? ['--use-angle=d3d11'] : []) : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const b = await chromium.launch({ args, headless: !A.gpu }), p = await b.newPage({ viewport: { width: +(A.w ?? 960), height: +(A.h ?? 540) } }), t0 = Date.now(), stop = t0 + (+(A.sec ?? 90)) * 1000;
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/ReadPixels/.test(m.text())) console.log(m.text().slice(0, 1500)); }); p.on('pageerror', (e) => console.log('page error', e.message)); p.setDefaultTimeout(180000);
  await p.goto(url); await p.waitForFunction('window.ready===true', null, { timeout: 120000 }); console.log('ready', Date.now() - t0, 'ms');
  while (!(await p.evaluate('window.step()')) && Date.now() < stop);
  const d = await p.evaluate("document.querySelector('canvas').toDataURL('image/png')"); fs.writeFileSync(out, Buffer.from(d.split(',')[1], 'base64')); console.log(JSON.stringify(await p.evaluate('window.bench'))); await b.close(); server.close();
});
