/**
 * No line of a shader is swallowed by a comment. In a shader kept as text in a JavaScript file, `//` runs to the end of ITS line:
 * a statement that slips behind it is gone without an error, and the picture is only a little wrong.
 * Told from prose by its form: a name, an assignment, no two words side by side on its right, a semicolon.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const GLSL = /\b(vec[234]|float|uniform|smoothstep|texture(2D)?|gl_\w+)\b/;
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };

/** The template literals of a source text, each with where it starts; what stands in ${} becomes one letter, so the lines stay. */
function literals(s) {
  const out = [];
  let i = 0;
  const quoted = (q) => { for (i++; i < s.length && s[i] !== q && s[i] !== '\n'; i++) if (s[i] === '\\') i++; i++; };
  const comment = () => { if (s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; } else { const end = s.indexOf('*/', i + 2); i = end < 0 ? s.length : end + 2; } };
  const pattern = () => { let set = false; for (i++; i < s.length && s[i] !== '\n' && (set || s[i] !== '/'); i++) { if (s[i] === '\\') i++; else if (s[i] === '[') set = true; else if (s[i] === ']') set = false; } i++; };
  const code = (inside) => {
    for (let depth = 0; i < s.length;) {
      const c = s[i];
      if (c === '`') template();
      else if (c === "'" || c === '"') quoted(c);
      else if (c === '/' && (s[i + 1] === '/' || s[i + 1] === '*')) comment();
      else if (c === '/' && /(^|[=(,:;!&|?{}[\n]|=>|return)\s*$/.test(s.slice(Math.max(0, i - 12), i))) pattern();
      else { if (c === '{') depth++; else if (c === '}' && inside && depth-- === 0) { i++; return; } i++; }
    }
  };
  function template() {
    const from = ++i;
    let text = '';
    while (i < s.length && s[i] !== '`') {
      if (s[i] === '\\') { text += s[i + 1] === 'n' ? '\n' : ' '; i += 2; } else if (s[i] === '$' && s[i + 1] === '{') { i += 2; code(true); text += 'X'; } else text += s[i++];
    }
    i++;
    out.push({ from, text });
  }
  code(false);
  return out;
}

/** Statements behind the `//` of a line of shader text. */
function swallowed(line) {
  const k = line.search(/(?<!:)\/\//);
  if (k < 0) return [];
  return [...line.slice(k + 2).matchAll(/([A-Za-z_]\w*(?:\.\w+)?)\s*[-+*/]?=\s*([^=;][^;]*);/g)].filter(([, , right]) => !/[A-Za-z_]\w*\s+[A-Za-z_]\w*/.test(right)).map(([all]) => all);
}

const faults = ['float a = 1.; // lit through, never a wall of lightT*=1.-a;', 'x += y; // darker where it is wet natLit *= mix(1., clamp(1.10 / (mu + mv + .34), 1., 1.55), tall) * (1. - .42 * into);'];
const prose = ['vec3 p; // x exposure, y rain, w lens (1 = naked eye; 0 = binoculars up)', 'float s; // y scaled by k0; k0 = 1 when the flag is off', '// pulled toward it (a = 0 at fromM, 1 at toM, true metres);', 'T *= 1. - a; // what is left'];
check('it finds the two that were there', faults.every((l) => swallowed(l).length === 1));
check('and leaves prose alone', prose.every((l) => !swallowed(l).length), prose.flatMap(swallowed).join(' | '));
check('it reads a text with quotes, patterns and nested texts', literals("const r = /`/g, a = '`'; const t = `one ${b ? `two` : \"}\"} three`;").map((l) => l.text).join() === 'two,one X three');

const files = fs.globSync(['lib/fly/**/*.{js,jsx,mjs}', 'components/fly/**/*.{js,jsx,mjs}'], { cwd: ROOT });
const found = [];
let texts = 0;
for (const file of files) {
  const s = fs.readFileSync(path.join(ROOT, file), 'utf8');
  if (!GLSL.test(s)) continue;
  for (const { from, text } of literals(s)) {
    if (!GLSL.test(text)) continue;
    texts++;
    const first = s.slice(0, from).split('\n').length;
    text.split('\n').forEach((line, n) => { for (const one of swallowed(line)) found.push(`${file.replaceAll('\\', '/')}:${first + n} ${one}`); });
  }
}
check('the shaders were found', files.length > 1000 && texts > 900, `${texts} texts in ${files.length} files`);
check('no statement stands behind a comment', !found.length, found.join('\n      '));
