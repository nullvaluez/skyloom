// A hand that flies beside the rocket: asks the core for g toward a place beside it, with its speed. Used in node and in the page (film.cjs), so it stands by itself.
export function chaseBot(core, rocket, off, o = {}) {
  // rocket(t) -> {x,y,z,vx,vy,vz} in the core's own metres; off: where beside it to be (m); returns the command
  const G = 9.80665;
  return (t, cmd) => {
    const a = rocket(t), b = rocket(t + 0.5), p = core.pos, v = core.vel, V = Math.max(20, Math.hypot(v.x, v.y, v.z)), k = core.k ?? 1;
    const dx = (a.x + off[0] - p.x / k), dy = a.y + off[1] - p.y, dz = (a.z + off[2] - p.z / k), far = Math.hypot(dx, dy, dz), w = o.w ?? 0.5;
    let vx = a.vx, vy = a.vy, vz = a.vz; const close = Math.min(1, 500 / Math.max(far, 1)); // far off: toward where it will be
    let x = w * w * dx * close + 1.7 * w * (vx - v.x), y = w * w * dy * close + 1.7 * w * (vy - v.y), z = w * w * dz * close + 1.7 * w * (vz - v.z);
    x += (b.vx - a.vx) * 2; y += (b.vy - a.vy) * 2 + G; z += (b.vz - a.vz) * 2;
    const m = Math.hypot(x, y, z), top = (o.g ?? 7) * G; if (m > top) { x *= top / m; y *= top / m; z *= top / m; }
    const ux = v.x / V, uy = v.y / V, uz = v.z / V, h = Math.max(0.05, Math.hypot(ux, uz)), right = (x * -uz + z * ux) / h / G, up = (y * h - ((x * ux + z * uz) / h) * uy) / G;
    const bank = Math.atan2(right, up), now = core.bank + 0.15 * (core.p || 0);
    cmd.fly = { right: Math.sin(bank), up: Math.cos(bank), load: Math.max(-1, right * Math.sin(now) + up * Math.cos(now)) }; cmd.turn = cmd.pitch = cmd.roll = 0;
    const along = (dx * a.vx + dy * a.vy + dz * a.vz) / Math.max(1, Math.hypot(a.vx, a.vy, a.vz)), want = Math.max(o.least ?? 185, Math.hypot(a.vx, a.vy, a.vz) + along * 0.35); cmd.preset = cmd.speedPreset = 'boost'; cmd.boost = true; cmd.brake = Math.max(0, Math.min(1, (V - want - 6) / 25)); cmd.power = V < want + 3 ? 1 : 0; cmd.want = want;
    return far;
  };
}
