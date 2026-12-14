// Executed inside a disposable Playwright page. No readback or clock pins in
// flight timings. Frozen input and repeated controls are mandatory for parity.
module.exports = async function ultraFrameProof() {
  const rt = window.__fly, api = window.__flyUltraReview, composer = window.__flyComposer;
  let scene = rt.engine.object;
  while (scene.parent) scene = scene.parent;
  const state = scene.__r3f.root.getState(), renderer = state.gl, gl = renderer.getContext();
  const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
  if (!api || renderer !== composer.renderer || !api.get()) throw Error('Review pins or renderer missing');
  // Also check the actual Comlink endpoint using a detached copy of the
  // final partition. Exercise sampled cold queries independently of the
  // worker implementation. Never wait for this in a gameplay callback.
  async function workerProof() {
    const engine = rt.satBuildings;
    const chunk = [...engine.chunks.values()].filter(c => c.mesh?.geometry?.index && c.drapeRuns?.length)
      .sort((a,b) => b.mesh.geometry.index.count - a.mesh.geometry.index.count)[0];
    if (!chunk) throw Error('No city geometry for the worker proof');
    const index = chunk.mesh.geometry.index.array.slice(), ranges = new Uint32Array(chunk.drapeRuns.length * 2);
    for (const [i, run] of chunk.drapeRuns.entries()) { ranges[i*2] = run.start; ranges[i*2+1] = run.end; }
    const worker = engine._pool.find(s => !s.n) || engine._pool[0];
    const reply = await Promise.race([
      worker.api.contactOffsets({ revision:1, job:93, index, ranges }),
      new Promise((_,reject) => setTimeout(() => reject(Error('Contact RPC timed out')), 15000)),
    ]);
    if (reply?.job !== 93 || reply?.revision !== 1) throw Error('Wrong contact reply');
    const { starts, offsets } = reply;
    let errors = 0, sampled = 0;
    for (let r=0;r<starts.length-1;r++) {
      for (let n=starts[r];n<starts[r+1];n++) {
        const i = offsets[n], v = index[i];
        if (i%3 || i>=index.length || v<ranges[2*r] || v>=ranges[2*r+1] || (n>starts[r] && i<=offsets[n-1])) errors++;
      }
      if (r % Math.ceil((starts.length-1)/64) === 0) {
        let n=starts[r];
        for (let i=0;i<index.length;i+=3) if (index[i]>=ranges[2*r] && index[i]<ranges[2*r+1]) {
          if (offsets[n++]!==i) errors++;
        }
        if (n!==starts[r+1]) errors++;
        sampled++;
      }
    }
    // Exercise scheduling and publication on the actual engine too. A
    // saturated pool must retain synchronous contacts instead of stalling.
    const prep=engine._contacts;
    const until=performance.now()+8000;
    const previous=prep.stats.built;
    while(performance.now()<until && prep.stats.built===previous && !prep.stats.failures) {
      if (!engine.building && !engine.queue.length && chunk.mesh) prep.request(chunk);
      await new Promise(resolve=>setTimeout(resolve,150));
    }
    return { errors, sampled, offsets:offsets.length, triangles:index.length/3, ms:reply.workerMs, preparation:{...prep.stats} };
  }
  const worker = api.paths.contacts ? await workerProof() : null;
  rt.simHold.add('review');
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const now = performance.now.bind(performance), time = now(), date = Date.now();
  state.setFrameloop('never');
  await new Promise(resolve => setTimeout(resolve, 500));
  performance.now = () => time;
  Date.now = () => date;
  const subs = state.internal.subscribers.filter(s => [-.9,-.5,1].includes(s.priority));
  const grains = composer.passes.flatMap(p => [...(p.effects || [])]).filter(e => e.name === 'FilmGrade');
  let mirror = null, draws;
  // Compare source bytes too. Interleaved attributes share storage.
  // Visit each distinct typed view once per frozen capture.
  const reference = new Map(), visited = new Set();
  let firstCapture = true, geometryMismatch = 0, geometryBytes = 0;
  function checkAttribute(attribute) {
    const view = attribute?.isInterleavedBufferAttribute ? attribute.data?.array : attribute?.array;
    if (!view || visited.has(view)) return;
    visited.add(view);
    const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
    if (firstCapture) {
      reference.set(view, bytes.slice());
      geometryBytes += bytes.length;
      return;
    }
    const ref = reference.get(view);
    if (!ref || ref.length !== bytes.length) { geometryMismatch++; return; }
    for (let i=0;i<bytes.length;i++) if (ref[i] !== bytes[i]) { geometryMismatch++; break; }
  }
  const render = renderer.render, direct = renderer.renderBufferDirect;
  renderer.render = function(...args) {
    const target = this.getRenderTarget();
    if (target?.texture.name === 'coastal-city-reflection') mirror = target.texture;
    return render.apply(this, args);
  };
  renderer.renderBufferDirect = function(camera, scene, geo, mat, obj, group) {
    if (draws && geo.drawRange.count && (!obj.isInstancedMesh || obj.count)) {
      checkAttribute(geo.index);
      for (const attribute of Object.values(geo.attributes)) checkAttribute(attribute);
      for (const attributes of Object.values(geo.morphAttributes)) for (const attribute of attributes) checkAttribute(attribute);
      checkAttribute(obj.instanceMatrix);
      checkAttribute(obj.instanceColor);
      draws.push([camera.id, obj.id, geo.id, mat.id, geo.drawRange.start, geo.drawRange.count,
        group?.start, group?.count, obj.count].join('/'));
    }
    return direct.apply(this, arguments);
  };
  function frame(on) {
    api.set(on);
    for (const grain of grains) grain.frame = 0;
    let seed=3;
    Math.random=()=>((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    mirror = null;
    const old = renderer.__flyMainDraw.frames;
    for (const s of subs) s.ref.current(state, 0, undefined);
    if (renderer.__flyMainDraw.frames !== old+1) throw Error('Preflight held the proof frame');
  }
  // Read depth textures as ordinary texels through a temporary sampler with
  // compare disabled. Use R32F for depth, RGBA32F for the half-float mirror.
  // Restore all touched GL state before the next control or candidate draw.
  if (!gl.getExtension('EXT_color_buffer_float')) throw Error('Float readback unavailable');
  const program = gl.createProgram();
  for (const [type,text] of [
    [gl.VERTEX_SHADER,'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}'],
    [gl.FRAGMENT_SHADER,'precision highp float; uniform highp sampler2D dataTex; out vec4 color; void main(){color=texelFetch(dataTex,ivec2(gl_FragCoord.xy),0);}'],
  ]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,'#version 300 es\n'+text); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader); gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  const sampler=gl.createSampler();
  gl.samplerParameteri(sampler,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.samplerParameteri(sampler,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  function readTexture(tex,depth) {
    const src = renderer.properties.get(tex).__webglTexture;
    if (!src) throw Error('Texture unavailable '+tex.name);
    const {width:w,height:h}=tex.image, get=k=>gl.getParameter(k);
    const prev={program:get(gl.CURRENT_PROGRAM),unit:get(gl.ACTIVE_TEXTURE),mask:get(gl.COLOR_WRITEMASK),
      view:get(gl.VIEWPORT),read:get(gl.READ_FRAMEBUFFER_BINDING),draw:get(gl.DRAW_FRAMEBUFFER_BINDING),vao:get(gl.VERTEX_ARRAY_BINDING)};
    gl.activeTexture(gl.TEXTURE0);
    const bound=get(gl.TEXTURE_BINDING_2D), oldSampler=get(gl.SAMPLER_BINDING);
    const caps=[gl.SCISSOR_TEST,gl.BLEND,gl.DEPTH_TEST,gl.STENCIL_TEST,gl.CULL_FACE].filter(k=>gl.isEnabled(k));
    const f=gl.createFramebuffer(), out=gl.createTexture();
    try {
      for (const k of caps) gl.disable(k);
      gl.bindFramebuffer(gl.FRAMEBUFFER,f);
      gl.bindTexture(gl.TEXTURE_2D,out);
      gl.texStorage2D(gl.TEXTURE_2D,1,depth?gl.R32F:gl.RGBA32F,w,h);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,out,0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete readback');
      gl.viewport(0,0,w,h); gl.colorMask(true,true,true,true);
      gl.bindVertexArray(null); gl.useProgram(program); gl.bindSampler(0,sampler);
      gl.bindTexture(gl.TEXTURE_2D,src); gl.drawArrays(gl.TRIANGLES,0,3);
      const data=new Float32Array(w*h*(depth?1:4));
      gl.readPixels(0,0,w,h,depth?gl.RED:gl.RGBA,gl.FLOAT,data);
      const error=gl.getError();
      if (error) throw Error('GL readback failed '+tex.name+' '+error);
      if (!data.some(v=>v!==data[0])) throw Error('Constant texture '+tex.name);
      return new Uint8Array(data.buffer);
    } finally {
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,prev.draw);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,prev.read);
      gl.deleteFramebuffer(f);gl.deleteTexture(out);
      gl.bindTexture(gl.TEXTURE_2D,bound);gl.bindSampler(0,oldSampler);gl.activeTexture(prev.unit);
      gl.useProgram(prev.program);gl.bindVertexArray(prev.vao);gl.viewport(...prev.view);gl.colorMask(...prev.mask);
      for (const k of caps) gl.enable(k);
    }
  }
  const shadows=[];
  scene.traverse(o=>{if(o.isLight && o.castShadow && o.shadow?.map?.depthTexture) shadows.push(o.shadow.map.depthTexture);});
  function capture(on) {
    draws=[];
    visited.clear();
    const stats = {...api.stats};
    // A frozen world otherwise takes the stable-key path throughout the
    // proof. Revalidate the real materials against both compile delegates
    // on these readback frames only. Leave textures, visibility and geometry
    // alone. A newly pending shader must fail the equality check.
    const warm=window.__flyStats.composerWarm;
    const dispatched=warm.sceneDispatches, depth=warm.depthDispatches;
    if(api.paths.preflight) {
      const materials=new Set();
      scene.traverseVisible(o=>{
        for (const m of Array.isArray(o.material)?o.material:[o.material]) if(m?.isMaterial)materials.add(m);
      });
      for(const material of materials)material.needsUpdate=true;
    }
    frame(on);
    if(api.paths.preflight&&(warm.error||warm.sceneDispatches<=dispatched||warm.depthDispatches<=depth||warm.heldObjects)) {
      throw Error('Color and depth compilation did not complete on the readback frame');
    }
    firstCapture=false;
    if (visited.size!==reference.size) geometryMismatch++;
    const color=new Uint8Array(width*height*4);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,color);
    if (gl.getError() || !new Uint32Array(color.buffer).some((v,i,a)=>v!==a[0])) throw Error('Invalid canvas readback');
    const buffers={color, depth:readTexture(composer.depthTexture,true)};
    shadows.forEach((tex,i)=>{buffers['shadow'+i]=readTexture(tex,true);});
    if(mirror) buffers.mirror=readTexture(mirror,false);
    const delta=Object.fromEntries(Object.entries(api.stats).map(([k,v])=>[k,v-stats[k]]));
    const list=draws;
    draws=null;
    return {buffers, list, delta};
  }
  for (let i=0;i<4;i++) frame(false);
  const ref=capture(false), shots=[];
  for (const on of [false,true,true,false]) {
    const shot=capture(on), diff={};
    for (const name of new Set([...Object.keys(ref.buffers),...Object.keys(shot.buffers)])) {
      const a=ref.buffers[name], b=shot.buffers[name];
      if (!a || !b || a.length!==b.length) { diff[name]=-1; continue; }
      let n=0;
      for(let i=0;i<a.length;i++) if(a[i]!==b[i]) n++;
      diff[name]=n;
    }
    shots.push({on, diff, sameDraws:ref.list.length===shot.list.length && ref.list.every((d,i)=>shot.list[i]===d),
      draws:shot.list.length, delta:shot.delta});
  }
  const measured = Object.fromEntries(Object.keys(ref.buffers).map(k=>[k,ref.buffers[k].length]));
  // Remove all per-draw instrumentation before optional controlled timing.
  // The runner uses Chrome thread time outside each synchronous render block.
  reference.clear();
  visited.clear();
  renderer.render = render;
  renderer.renderBufferDirect = direct;
  window.__ultraBatch = ({on,n}) => {
    const before = {...api.stats};
    const initialTriangles = renderer.info.render.triangles;
    const start = now();
    for (let i=0;i<n;i++) frame(on);
    return {on,n,wall:(now()-start)/n,
      empty:(api.stats.empty-before.empty)/n, reused:(api.stats.reused-before.reused)/n,
      triangles:(renderer.info.render.triangles-initialTriangles)/n, sharp:rt.terraStats?.sharp, gl:gl.getError()};
  };
  const summary={measured, geometryBytes, geometryMismatch, worker, shots, width,height, paths:api.paths,
    scene:{...window.__flyStats.composerWarm.sceneIndex}, subscribers:subs.map(s=>s.priority)};
  summary.pass=geometryBytes>0 && !geometryMismatch && shadows.length===3 && measured.mirror>0 &&
    (!worker || (worker.errors===0 && worker.offsets===worker.triangles && worker.sampled>0 && !worker.preparation.failures)) &&
    shots.every(s=>s.sameDraws && Object.values(s.diff).every(n=>n===0)) &&
    shots.filter(s=>s.on).every(s=>(!api.paths.city || s.delta.empty>0) && (!api.paths.terrain || s.delta.reused>0)) &&
    (!api.paths.scene || summary.scene.reads>0) &&
    (!api.paths.shadows || shots.filter(s=>s.on).every(s=>s.delta.shadowLists>0 && s.delta.roots>0));
  return summary;
};
