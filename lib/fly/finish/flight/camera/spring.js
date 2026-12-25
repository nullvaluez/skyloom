/** A critically damped follower with its own velocity: it has weight, never overshoots, and moves the same at any frame rate. */
export class Spring {
  constructor(x, omega) {
    this.x = x;
    this.v = 0;
    this.omega = omega;
  }
  step(to, dt, omega = this.omega) {
    const e = Math.exp(-omega * dt);
    const d = this.x - to;
    const c = (this.v + omega * d) * dt;
    this.v = (this.v - omega * c) * e;
    this.x = to + (d + c) * e;
    return this.x;
  }
}

/** The same for a vector: x follows `to`, v is its velocity. */
export function follow(x, v, to, omega, dt) {
  const e = Math.exp(-omega * dt);
  for (const i of ['x', 'y', 'z']) {
    const d = x[i] - to[i];
    const c = (v[i] + omega * d) * dt;
    v[i] = (v[i] - omega * c) * e;
    x[i] = to[i] + (d + c) * e;
  }
}
