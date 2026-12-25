/** PACE: how long a shader program takes to build on this card, without the game.
 *
 *   node scripts/finish/pace-compile.cjs FILE.json [--cut=regex] [--runs=2]
 *
 * FILE is one of raw/shaders/*.json (pace.cjs session writes them). Each run adds a line that makes the text new, so no cache
 * of the driver or the browser answers. --cut=NAME=REPLACEMENT-FILE.js gives a module `(vertex, fragment) => [vertex, fragment]`
 * to try a change. --stubs[=N] empties the N longest functions one at a time and links all versions side by side:
 * what the program gets faster by is what that function costs. A 16x16 page: no slot needed, close to no memory.
 */
const { chromium } = require('playwright'), fs = require('node:fs'), path = require('node:path');
const files = process.argv.slice(2).filter((a) => !a.startsWith('--')), args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((s) => { const [k, ...v] = s.slice(2).split('='); return [k, v.join('=') || true]; }));
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-shader-disk-cache'] });
  const page = await b.newPage({ viewport: { width: 320, height: 200 } });
  /** Every function of the fragment shader with its body, longest first. */
  const functions = (g) => { const out = []; for (const m of g.matchAll(/^[ \t]*((?:highp |mediump )?\w+)\s+(\w+)\s*\(([^;{}]*)\)\s*\{/gm)) { if (m[2] === 'main' || /^(if|for|while|switch|else|return)$/.test(m[1])) continue; let d = 0, i = m.index + m[0].length - 1; const from = i; do { if (g[i] === '{') d++; if (g[i] === '}') d--; i++; } while (d > 0); out.push({ type: m[1].replace(/^\w+p /, ''), name: m[2], args: m[3], from: from + 1, to: i - 1 }); } return out; };
  const link = (page, list) => page.evaluate(async (list) => {
    const gl = (window.__gl ??= document.createElement('canvas').getContext('webgl2')), ext = gl.getExtension('KHR_parallel_shader_compile'); gl.getExtension('WEBGL_multi_draw'); gl.getExtension('EXT_clip_control');
    const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    const jobs = list.map(([name, v, g]) => { const salt = Math.floor(Math.random() * 1e6) + 1, add = (s) => s.replace(/\nvoid main\s*\(\s*(void)?\s*\)\s*\{/, `\nfloat salt${salt}(){return ${salt}.;}\nvoid main() {if(salt${salt}()<0.)return;`), pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, add(v))); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, add(g))); gl.linkProgram(pr); return { name, pr, t0: performance.now(), ms: 0 }; }); gl.flush();
    while (jobs.some((j) => !j.ms)) { for (const j of jobs) if (!j.ms && gl.getProgramParameter(j.pr, ext.COMPLETION_STATUS_KHR)) { j.ms = Math.round(performance.now() - j.t0); if (!gl.getProgramParameter(j.pr, gl.LINK_STATUS)) j.bad = (gl.getProgramInfoLog(j.pr) || gl.getAttachedShaders(j.pr).map((s) => gl.getShaderInfoLog(s)).join(' ')).slice(0, 160); gl.deleteProgram(j.pr); } await new Promise((r) => setTimeout(r, 10)); }
    return jobs.map(({ name, ms, bad }) => ({ name, ms, bad }));
  }, list);
  if (args.stubs) for (const f of files) {
    const p = JSON.parse(fs.readFileSync(f, 'utf8')), [v, g] = ['vertex', 'fragment'].map((k) => p.texts.find((t) => t[0] === k)[1]);
    const zero = (t) => (t === 'void' ? '' : t === 'float' ? 'return 0.;' : t === 'int' ? 'return 0;' : t === 'bool' ? 'return false;' : /^(vec|mat)/.test(t) ? `return ${t}(0.);` : null);
    const outs = (a) => a.split(',').filter((x) => /\bout\b/.test(x)).map((x) => { const [, t, n] = /out\s+(?:highp |mediump )?(\w+)\s+(\w+)/.exec(x); return t === 'float' ? `${n}=0.;` : t === 'int' ? `${n}=0;` : /^(vec|mat)/.test(t) ? `${n}=${t}(0.);` : ''; }).join('');
    const calls = (n) => (g.match(new RegExp(`\\b${n}\\s*\\(`, 'g')) || []).length - 1;
    const list = functions(g).filter((x) => zero(x.type) !== null && calls(x.name) > 0).sort((a, b) => (b.to - b.from) - (a.to - a.from)).slice(0, Number(args.stubs) || 14);
    const jobs = [['nothing cut', v, g], ...list.map((x) => [`${x.name} (${x.to - x.from} characters, ${calls(x.name)} calls)`, v, g.slice(0, x.from) + outs(x.args) + zero(x.type) + g.slice(x.to)])], out = [];
    for (let i = 0; i < jobs.length; i += 8) out.push(...await link(page, jobs.slice(i, i + 8)));
    console.log(path.basename(f)); out.sort((a, b) => a.ms - b.ms).forEach((o) => console.log(`${String(o.ms).padStart(7)} ms without ${o.name}${o.bad ? '  DOES NOT LINK ' + o.bad.replace(/\s+/g, ' ') : ''}`));
    await b.close(); return;
  }
  for (const f of files) {
    const p = JSON.parse(fs.readFileSync(f, 'utf8')); let [v, g] = ['vertex', 'fragment'].map((k) => p.texts.find((t) => t[0] === k)[1]);
    if (args.cut) [v, g] = require(path.resolve(args.cut))(v, g);
    const ms = [];
    for (let i = 0; i < Number(args.runs || 1); i++) ms.push(await page.evaluate(async ([v, g, salt]) => {
      const gl = (window.__gl ??= document.createElement('canvas').getContext('webgl2')), ext = gl.getExtension('KHR_parallel_shader_compile'); gl.getExtension('WEBGL_multi_draw'); gl.getExtension('EXT_clip_control');
      const add = (s) => s.replace(/\nvoid main\s*\(\s*(void)?\s*\)\s*\{/, `\nfloat salt${salt}(){return ${salt}.;}\nvoid main() {if(salt${salt}()<0.)return;`), mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
      const t0 = performance.now(), pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, add(v))); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, add(g))); gl.linkProgram(pr); gl.flush();
      while (!gl.getProgramParameter(pr, ext.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 5));
      const ok = gl.getProgramParameter(pr, gl.LINK_STATUS), t = performance.now() - t0; if (!ok) return 'FAILED ' + (gl.getProgramInfoLog(pr) || gl.getAttachedShaders(pr).map((s) => gl.getShaderInfoLog(s)).join(' ')).slice(0, 500); gl.deleteProgram(pr); return Math.round(t);
    }, [v, g, Math.floor(Math.random() * 1e6) + 1]));
    console.log(`${path.basename(f).padEnd(40)} ${(p.size / 1000).toFixed(0).padStart(5)} KB  ${ms.join(' / ')} ms`);
  }
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
