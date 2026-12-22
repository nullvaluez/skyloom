async () => {
  // Reads the forest's height maps back and compares them with the terrain query at trees near the eye.
  const f = window.__wildForest, r = window.__fly, gl = window.__gl.getContext(), a = r.origin.anchor, eye = f.uniforms.uWfEye.value, size = f.ground.size, k = 1 / Math.cos(r.flight.latDeg * Math.PI / 180), R = 6378137, out = {};
  const tex = window.__gl.properties.get(f.ground.target.texture).__webglTexture, fb = gl.createFramebuffer(), old = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), bands = [[0, 300], [300, 1200], [1200, 3000], [3000, 9000]];
  const maps = f.ground.levels.map((l) => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, l.now); const d = new Float32Array(size * size * 4); gl.readPixels(0, 0, size, size, gl.RGBA, gl.FLOAT, d); return d; });
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, old); gl.deleteFramebuffer(fb);
  const tap = (i, x, z) => { const l = f.ground.levels[i], u = ((x - l.nowAt.x) / (2 * l.halfM * k) + .5) * size - .5, v = ((l.nowAt.z - z) / (2 * l.halfM * k) + .5) * size - .5, x0 = Math.floor(u), y0 = Math.floor(v); if (x0 < 1 || y0 < 1 || x0 > size - 3 || y0 > size - 3) return NaN; const q = (i2, j2) => maps[i][(j2 * size + i2) * 4], s = u - x0, t = v - y0; return (q(x0, y0) * (1 - s) + q(x0 + 1, y0) * s) * (1 - t) + (q(x0, y0 + 1) * (1 - s) + q(x0 + 1, y0 + 1) * s) * t; };
  const S = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }, reach = f.uniforms.uWfReach.value;
  for (const [lo, hi] of bands) {
    const err = []; let miss = 0, seed = 7;
    for (let i = 0; i < 600; i++) {
      seed = (seed * 16807) % 2147483647; const an = seed / 2147483647 * 6.283; seed = (seed * 16807) % 2147483647; const d = Math.sqrt(lo * lo + (hi * hi - lo * lo) * seed / 2147483647) * k;
      const x = eye.x + a.x + Math.cos(an) * d, z = eye.z + a.z + Math.sin(an) * d, g = r.engine.getGroundAt(x / R * 57.29577951, (2 * Math.atan(Math.exp(-z / R)) - Math.PI / 2) * 57.29577951); if (!g) { miss++; continue; }
      const b = S(reach.x * .72, reach.x, d), c = S(reach.y * .72, reach.y, d); let h = b < 1 ? tap(0, x, z) : NaN; if (b > 0) { const m = c < 1 ? tap(1, x, z) : NaN; h = Number.isNaN(h) ? m : h * (1 - b) + m * b; } if (c > 0) { const m = tap(2, x, z); h = Number.isNaN(h) ? m : h * (1 - c) + m * c; }
      if (!(h > -9000)) { miss++; continue; } err.push(Math.abs(h - g.elev));
    }
    err.sort((p, q) => p - q); out[`${lo}-${hi} m`] = { n: err.length, miss, p50: +err[err.length >> 1]?.toFixed(2), p90: +err[Math.floor(err.length * .9)]?.toFixed(2), p99: +err[Math.floor(err.length * .99)]?.toFixed(2), max: +err.at(-1)?.toFixed(2) };
  }
  return out;
}
