// Only the far sun cascades are reusable. WebGLShadowMap owns shadow.matrix
// and only changes it when rendering a map. Keep that matrix and its depth
// buffer together, even while CSM computes the next snapped light position.
// The player, nearby traffic and the single-map phone path always render live.
export function scheduleWorldShadows(rig, anchor, now) {
  const stats = rig.worldShadowStats ??= { drawsRequested: 0, reused: 0, invalidations: 0 };
  if (rig.shadowPaused) return stats;
  for (let i=1; i<rig.lights.length; i++) {
    const { shadow, position } = rig.lights[i], cam = shadow.camera;
    const state = shadow.userDataWorld;
    const span = cam.right - cam.left;
    const limit = Math.min(60, span * .013);
    const dirty = !state || !shadow.map || shadow.needsUpdate ||
      state.ax !== anchor?.x || state.az !== anchor?.z ||
      state.span !== span || state.far !== cam.far || state.near !== cam.near ||
      state.size !== shadow.mapSize.x || state.light.distanceToSquared(rig.lightDirection) > 1e-6 ||
      state.origin.distanceToSquared(position) > limit*limit;
    // Three clears needsUpdate after a successful submission. Never consume
    // another owner's invalidation. A fast roll, teleport or resize wins.
    shadow.autoUpdate = false;
    // A requested refresh may be consumed after the auxiliary reflection.
    // The previous depth texture is still valid for that pass unless cut.
    const reusable = !!state && !dirty;
    if (dirty || now-state.time >= (i === rig.lights.length-1 ? .066 : .036)) {
      shadow.needsUpdate = true;
      const next = shadow.userDataWorld ??= { origin:position.clone(), light:rig.lightDirection.clone() };
      next.reusable = reusable;
      next.origin.copy(position); next.light.copy(rig.lightDirection);
      next.ax = anchor?.x; next.az = anchor?.z; next.time=now;
      next.span=span; next.far=cam.far; next.near=cam.near; next.size=shadow.mapSize.x;
      stats.drawsRequested++;
      if (dirty) stats.invalidations++;
    } else stats.reused++;
  }
  return stats;
}

// The mirrored projection is stored with its texture. World-space lookup
// keeps static buildings anchored while the current water normals move.
// Bound the parallax error, and never reuse across a floating-origin cut.
export function reuseReflection(snapshot, camera, runtime, width, height, now) {
  if (!snapshot || !camera?.quaternion || !camera?.position) return false;
  const anchor=runtime.origin?.anchor;
  if(snapshot.width!==width || snapshot.height!==height || snapshot.epoch!==runtime.warpEpoch ||
    snapshot.ax!==anchor?.x || snapshot.az!==anchor?.z || snapshot.fov!==camera.fov ||
    snapshot.aspect!==camera.aspect || now-snapshot.time>=.085 || now<snapshot.time) return false;
  const travel=Math.max(.6,Math.min(18,Math.abs(camera.position.y)*.042));
  return snapshot.eye.distanceToSquared(camera.position)<travel*travel &&
    Math.abs(snapshot.rotation.dot(camera.quaternion))>.99993;
}

export function recordReflection(snapshot, camera, runtime, width, height, now) {
  const next=snapshot ?? { eye:camera.position.clone(),rotation:camera.quaternion.clone() };
  next.eye.copy(camera.position);next.rotation.copy(camera.quaternion);
  next.ax=runtime.origin?.anchor?.x;next.az=runtime.origin?.anchor?.z;
  next.epoch=runtime.warpEpoch;next.fov=camera.fov;next.aspect=camera.aspect;
  next.width=width;next.height=height;next.time=now;
  return next;
}
