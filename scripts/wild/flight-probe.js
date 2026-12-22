async () => {
  // Ten seconds at 200 m/s: the forest's own main-thread costs, counted from a settled scene.
  const f = window.__wildForest, t = [], long = []; // without the forest: the frame figures alone
  if (f) { f.engine.cost = {}; f.ground.stats.msMax = 0; const pre = f.draw.update.bind(f.draw); f.draw.update = (...a) => { const s = performance.now(); pre(...a); t.push(performance.now() - s); }; }
  const po = new PerformanceObserver((l) => { for (const x of l.getEntries()) long.push(Math.round(x.duration)); }); po.observe({ entryTypes: ['longtask'] });
  const p = f?.ground.stats.captures; window.__hold.v = 200; const fr = []; let last = performance.now(); const t0 = last; await new Promise((done) => { const s = (n) => { fr.push(n - last); last = n; if (n - t0 < 10000) requestAnimationFrame(s); else done(); }; requestAnimationFrame(s); }); window.__hold.v = 0; po.disconnect(); if (f) delete f.draw.update; t.sort((a, b) => a - b); fr.sort((a, b) => a - b);
  return { ...(f && { cost: f.engine.cost, captures: f.ground.stats.captures - p, captureAvg: +f.ground.stats.ms.toFixed(2), captureMax: +f.ground.stats.msMax.toFixed(2), listsMed: +t[t.length >> 1].toFixed(2), listsP99: +t[Math.floor(t.length * .99)].toFixed(2) }), longTasks: long, frameMed: +fr[fr.length >> 1].toFixed(1), frameP95: +fr[Math.floor(fr.length * .95)].toFixed(1), frameMax: +fr.at(-1).toFixed(1) };
}
