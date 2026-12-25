// Heights of ground and roofs by scene position, for the builder: from an elevation pack of the game where there is one,
// and from what survey.js brought home out of the running game.
import fs from 'node:fs';

const NONE = -32768;
/** public/regions/<id>: fine ground, no roofs. The same interface as a survey. */
export function readPack(dir, cell = 25) {
  const { bounds: [west, south, east, north], quantizationM, noData, variants } = JSON.parse(fs.readFileSync(`${dir}/manifest.json`, 'utf8'));
  const v = variants['2048'];
  const raw = fs.readFileSync(`${dir}/${v.file}`);
  const data = new Uint16Array(raw.buffer, raw.byteOffset, raw.length / 2);
  const ground = (x, z) => {
    const u = ((x - west) / (east - west)) * v.width - 0.5;
    const t = ((north + z) / (north - south)) * v.height - 0.5;
    const i = Math.floor(u);
    const j = Math.floor(t);
    if (i < 0 || j < 0 || i > v.width - 2 || j > v.height - 2) return null;
    const four = [0, 1, v.width, v.width + 1].map((o) => data[j * v.width + i + o]);
    if (four.includes(noData)) return null;
    const a = u - i;
    const b = t - j;
    return ((four[0] * (1 - a) + four[1] * a) * (1 - b) + (four[2] * (1 - a) + four[3] * a) * b) * quantizationM;
  };
  const [x0, z0] = [Math.ceil(west / cell), Math.ceil(-north / cell)];
  const [w, h] = [Math.floor(east / cell) - x0, Math.floor(-south / cell) - z0];
  const field = Int16Array.from({ length: w * h }, (_, o) => { const y = ground((x0 + (o % w)) * cell, (z0 + Math.floor(o / w)) * cell); return y == null ? NONE : Math.round(y * 10); });
  return { cell, x0, z0, w, h, raw: { ground: field, top: new Int16Array(w * h).fill(NONE) }, ground, roof: () => null, tall: [] };
}

export function readSurvey(report) {
  const parts = JSON.parse(fs.readFileSync(report, 'utf8')).shots.map((s) => s.extra).filter((e) => e?.ground);
  const cell = parts[0].cell;
  const x0 = Math.min(...parts.map((p) => p.x0));
  const z0 = Math.min(...parts.map((p) => p.z0));
  const w = Math.max(...parts.map((p) => p.x0 + p.n)) - x0;
  const h = Math.max(...parts.map((p) => p.z0 + p.n)) - z0;
  const ground = new Int32Array(w * h).fill(NONE);
  const top = new Int32Array(w * h).fill(NONE);
  // Decimetres in 16 bits: above 3,276 m they have run over into the negative.
  const read = (b64) => { const b = Buffer.from(b64, 'base64'); return Int32Array.from(new Int16Array(b.buffer, b.byteOffset, b.length / 2), (v) => (v < -5000 && v !== NONE ? v + 65536 : v)); };
  const near = new Float32Array(w * h).fill(Infinity);
  for (const p of parts) {
    const g = read(p.ground);
    const t = read(p.top);
    for (let j = 0; j < p.n; j++) {
      for (let i = 0; i < p.n; i++) {
        const o = (p.z0 - z0 + j) * w + p.x0 - x0 + i;
        const v = j * p.n + i;
        // The stop that stood closest saw the ground at its finest; a roof counts whoever saw it.
        const d = Math.hypot(i - p.n / 2, j - p.n / 2);
        if (g[v] !== NONE && d < near[o]) { ground[o] = g[v]; near[o] = d; }
        top[o] = Math.max(top[o], t[v]);
      }
    }
  }
  const pick = (a, x, z) => { const i = Math.round(x / cell) - x0; const j = Math.round(z / cell) - z0; return i < 0 || j < 0 || i >= w || j >= h || a[j * w + i] === NONE ? null : a[j * w + i] / 10; };
  const tall = [...new Map(parts.flatMap((p) => p.tall).map((t) => [`${Math.round(t[0] / 8)},${Math.round(t[1] / 8)}`, t])).values()];
  return { cell, x0, z0, w, h, raw: { ground, top }, ground: (x, z) => pick(ground, x, z), roof: (x, z) => pick(top, x, z), tall };
}
