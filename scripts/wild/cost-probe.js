async () => {
  // Frame time with the forest drawn and hidden, in alternating windows of one uncapped page.
  const g = window.__wildForest?.draw.group, gl = window.__gl.getContext(), px = new Uint8Array(4), on = [], off = [], med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  const run = (n) => new Promise((done) => { const t = []; let last = performance.now(), i = 0; const f = () => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const now = performance.now(); if (i > 6) t.push(now - last); last = now; if (++i < n) requestAnimationFrame(f); else done(t); }; requestAnimationFrame(f); });
  if (!g) { const t = await run(400); return { frame: +med(t).toFixed(2) }; }
  const hide = g.updateMatrixWorld; for (let k = 0; k < 10; k++) { g.visible = !(k & 1); (k & 1 ? off : on).push(med(await run(50))); } g.visible = true; void hide;
  return { on: +med(on).toFixed(2), off: +med(off).toFixed(2), forest: +(med(on) - med(off)).toFixed(2), windows: [on, off].map((a) => a.map((v) => +v.toFixed(1))) };
}
