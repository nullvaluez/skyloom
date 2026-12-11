/**
 * ONE WORLD LIGHT: GPU timer queries (light report §5 step 9). Named spans
 * (the shadow atlas, the composer's whole chain) are timed on the GPU with
 * EXT_disjoint_timer_query_webgl2 and published, a few frames late, to
 * `runtime.lightStats.gpu` (milliseconds, smoothed). Where the extension is
 * missing (SwiftShader, most phones, privacy-hardened browsers) the record
 * says `available: false` and nothing is issued.
 *
 * WebGL2 allows one TIME_ELAPSED query open at a time, so spans must not
 * nest; an overlapping begin is skipped and counted.
 */
const SMOOTH = 0.1;

export class GpuTimer {
  constructor(gl) {
    this.gl = gl;
    this.ext = gl?.getExtension?.('EXT_disjoint_timer_query_webgl2') ?? null;
    this.open = null;
    this.pending = [];
    this.ms = {};
    this.skipped = 0;
    this.disjoint = 0;
  }

  get available() {
    return !!this.ext;
  }

  begin(name) {
    if (!this.ext || this.open || this.pending.length > 32) {
      if (this.ext && this.open) this.skipped++;
      return false;
    }
    const q = this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.open = { name, q };
    return true;
  }

  end(name) {
    if (!this.open || this.open.name !== name) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push(this.open);
    this.open = null;
  }

  /** Collect finished queries (call once a frame, outside any span). */
  poll() {
    if (!this.ext) return this.ms;
    const gl = this.gl;
    const lost = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
    while (this.pending.length) {
      const { name, q } = this.pending[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      this.pending.shift();
      if (lost) this.disjoint++;
      else {
        const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        this.ms[name] = this.ms[name] == null ? ms : this.ms[name] + (ms - this.ms[name]) * SMOOTH;
      }
      gl.deleteQuery(q);
    }
    return this.ms;
  }

  dispose() {
    if (!this.ext) return;
    if (this.open) {
      this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
      this.gl.deleteQuery(this.open.q);
      this.open = null;
    }
    for (const { q } of this.pending) this.gl.deleteQuery(q);
    this.pending.length = 0;
  }
}
