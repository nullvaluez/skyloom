// Adjacent, already-resident earth tiles in one r185 render pass. Three
// still owns the program, VAOs, matrices, draw ranges, draw order and every
// upload. Share only its current material binding. Never cache a GL handle.
const sceneInputs = new Set([
  'directionalShadowMatrix', 'directionalLightShadows', 'directionalLights',
  'hemisphereLights', 'ambientLightColor', 'CSM_cascades', 'cameraNear', 'shadowFar',
  'envMap', 'envMapRotation', 'envMapIntensity', 'fogColor', 'fogDensity',
]);
const surfaceInputs = new Set(['map', 'mapTransform', 'roughness', 'diffuse', 'opacity', 'metalness', 'emissive']);

function compatible(a, b) {
  return a !== b && a.side === b.side && a.opacity === b.opacity && a.color.equals(b.color) &&
    a.roughness === b.roughness && a.metalness === b.metalness && a.emissive.equals(b.emissive) &&
    a.emissiveIntensity === b.emissiveIntensity && !a.envMap && !b.envMap &&
    a.transparent === b.transparent && a.blending === b.blending &&
    a.depthWrite === b.depthWrite && a.depthFunc === b.depthFunc && a.depthTest === b.depthTest &&
    a.colorWrite === b.colorWrite && !a.wireframe && !b.wireframe &&
    !a.stencilWrite && !b.stencilWrite && !a.polygonOffset && !b.polygonOffset;
}

// Any unfamiliar input stays on the native path. Per-tile bindings must
// also be set if the current value happens to equal that of the FIRST
// tile, as a different tile may have been submitted since then.
function makePlan(owner, props) {
  const local = [], textures = [], compare = [];
  for (const u of props.uniformsList) {
    const id = u.id, holder = props.uniforms[id];
    if (sceneInputs.has(id) || surfaceInputs.has(id)) continue;
    if (!holder || id[0] !== 'u') return null;
    if (id === 'uR25Relief' || id === 'uLodFadeMap') {
      if (u.type !== 0x8b5e) return null;
      textures.push(u);
    } else if (id.startsWith('uLod') || id === 'uR25HasRelief' || id === 'uR25TileXf') {
      if (u.type !== 0x1406 && !(u.type >= 0x8b50 && u.type <= 0x8b52)) return null;
      local.push(u);
    } else if (holder !== owner[id]) {
      if (!owner[id]) return null;
      compare.push(id);
    }
  }
  return { local, textures, compare };
}

export function terrainBindings(renderer, stats) {
  const gl = renderer.getContext(), pairs = new WeakMap();
  let first, firstProps, camera, scene, frame, target, borrowed;

  function bind(uniform, texture) {
    const unit = uniform?.cache?.[0];
    if (!Number.isInteger(unit) || !texture?.isTexture || texture.isVideoTexture ||
        texture.isRenderTargetTexture || texture.isDataArrayTexture || texture.isCubeTexture) return false;
    const meta = renderer.properties.get(texture);
    if (!meta.__webglTexture || meta.__version !== texture.version) return false;
    renderer.state.bindTexture(gl.TEXTURE_2D, meta.__webglTexture, gl.TEXTURE0 + unit);
    return true;
  }

  function apply(props, material) {
    const owner = firstProps.uniforms, inputs = props.uniforms;
    let cache = pairs.get(owner);
    if (!cache) pairs.set(owner, cache = new WeakMap());
    const full = props.uniformsList;
    let plan = cache.get(full);
    if (plan === undefined) {
      plan = makePlan(owner, props);
      cache.set(full, plan);
    }
    if (!plan) return false;
    for (const id of plan.compare) if (inputs[id].value !== owner[id].value) return false;
    const uniforms = props.currentProgram.getUniforms().map;
    if (!bind(uniforms.map, material.map)) return false;
    // If a tile is new or dirty, submit its own material below. That full
    // upload also resets all texture units already bound for this tile.
    for (const u of plan.textures) {
      const texture = inputs[u.id].value;
      // r25ReliefN returns before sampling on tiles without relief. The
      // first resident draw already populated this sampler's texture unit.
      if (u.id === 'uR25Relief' && texture == null && inputs.uR25HasRelief?.value < .5) continue;
      if (!bind(u, texture)) return false;
    }
    if (material.map.matrixAutoUpdate) material.map.updateMatrix();
    uniforms.mapTransform?.setValue(gl, material.map.matrix);
    for (const u of plan.local) u.setValue(gl, inputs[u.id].value);
    stats.batched++;
    stats.shared += full.length - plan.local.length - plan.textures.length - 2;
    return true;
  }

  function select(view, world, material) {
    const props = renderer.properties.get(material);
    const now = renderer.info.render.frame, pass = renderer.getRenderTarget();
    // A,B,A: r185 still considers A current after B borrowed its program.
    // Force a native refresh before A returns, even across an empty draw
    // which reset our run without issuing a material change in Three.
    if (borrowed === material) renderer.state.useProgram(null);
    borrowed = null;
    if (!props.currentProgram || !Array.isArray(props.uniformsList) || !props.uniforms ||
        props.__version !== material.version || props.lightProbeGrid) {
      reset();
      return material;
    }
    if (first && frame === now && view === camera && world === scene && target === pass &&
        firstProps.currentProgram === props.currentProgram && firstProps.__version === first.version &&
        compatible(first, material) && apply(props, material)) {
      borrowed = first;
      return first;
    }
    first = material;
    firstProps = props;
    camera = view;
    scene = world;
    target = pass;
    frame = now;
    return first;
  }

  function reset() {
    first = firstProps = scene = camera = target = null;
  }
  return {select, reset};
}
