'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
/**
 * LIFE: animals, boats, small aircraft, balloons (lib/fly/finish/life/).
 *
 *   kinds.js     every kind: its model, its way, its months, hours and weather; ../atlas/life.js: who lives in which region
 *   sites.js     where balloons rise; lifts.js: ski lifts, from the map; stands.js: rocks, from a list
 *   director.js  which groups are about round the aircraft
 *   table.js     where each one is this moment: one small picture a frame
 *   material.js  the one material, and the shadow each throws on the ground
 *   model.js     the models of art/finish/life
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { DynamicDrawUsage, InstancedBufferAttribute, MathUtils, Mesh, Vector2, Vector3 } from 'three';
import { cinemaEnvironment } from '@/lib/fly/cinema-frame';
import { mercatorScale } from '@/lib/fly/coords';
import { FINISH_LIFE_CFG } from '@/lib/fly/finish-line';
import { toNative } from '@/lib/fly/finish/image/api';
import { Director } from '@/lib/fly/finish/life/director';
import { inBand } from '@/lib/fly/finish/life/bands';
import { Lifts } from '@/lib/fly/finish/life/lifts';
import { createLifeDust, createLifeMaterial, createLifeShadow, ownUniforms } from '@/lib/fly/finish/life/material';
import { PUFFS, dustModel, loadModel } from '@/lib/fly/finish/life/model';
import { MODE } from '@/lib/fly/finish/life/modes';
import { Stands } from '@/lib/fly/finish/life/stands';
import { LifeVoices } from '@/lib/fly/finish/life/voices';
import { Answer } from '@/lib/fly/finish/life/answer';
import { LifeTable, MOST } from '@/lib/fly/finish/life/table';
import { useFlyStore } from '@/stores/fly-store';

const R = 6378137, BANDS = [0, 42, 170]; // where each level begins, in lengths of the model

/** One model in the scene: a mesh for each level and one for the shadow, all from one buffer. */
function stand(model, shared, ground, reversed, group) {
  const long = model.body ?? model.size * 1.6, level = (i, name, material) => {
    const g = model.level(i), mesh = Object.assign(new Mesh(g, material), { name: `life-${model.name}${name}`, frustumCulled: false, visible: false, raycast() {} }); group.add(mesh);
    return { g, mesh, material, sig: '', write(list, n) { let a = g.attributes.aWho; if (!a || a.count < n) { g.dispose(); a = new InstancedBufferAttribute(new Float32Array(Math.ceil(n * 1.4) + 32), 1).setUsage(DynamicDrawUsage); g.setAttribute('aWho', a); } for (let q = 0; q < n; q++) a.array[q] = list[q]; a.needsUpdate = true; g.instanceCount = n; mesh.visible = n > 0; } };
  };
  const bands = model.bands ?? BANDS, levels = bands.map((from, i) => { const band = [from * long, i < bands.length - 1 ? bands[i + 1] * long : 1e6], own = ownUniforms(shared, model, model.pixels ?? 3, band), l = level(i, i ? `-${i}` : '', model.dust ? createLifeDust(own) : createLifeMaterial(own)); l.mesh.receiveShadow = true; l.band = band; return l; });
  const shade = level(bands.length - 1, '-shade', createLifeShadow(ownUniforms(shared, model, 3, [0, 1e6]), ground, reversed)); shade.mesh.renderOrder = -1; shade.band = model.flat ? [1e9, 1e9] : [0, 260 * long]; // dust and water throw none
  const undo = []; if (model.dust) for (const l of levels) { l.mesh.receiveShadow = false; l.mesh.renderOrder = 3; undo.push(toNative(l.mesh)); }
  return { model, levels, shade, dispose() { for (const f of undo) f?.(); for (const l of [...levels, shade]) { group.remove(l.mesh); l.g.dispose(); l.material.dispose(); } model.dispose(); } };
}

export function LifeLayer({ runtime, flight }) {
  const gl = useThree((s) => s.gl), root = useRef(null), life = useMemo(() => ({ models: new Map(), films: {}, list: new Float64Array(MOST), shared: { uLife: { value: null }, uLifeEye: { value: new Vector3() }, uLifeK: { value: 1 }, uLifeSun: { value: new Vector3(0, 1, 0) }, uLifeRes: { value: new Vector2(1, 1) }, uLifeNight: { value: 0 }, uLifeAir: { value: new Vector3() } }, at: 0, ms: 0, epoch: null }), []);
  useEffect(() => {
    window.__flyLife = life;
    return () => { for (const m of life.models.values()) m.dispose?.(); life.models.clear(); life.table?.dispose(); life.lifts?.dispose(); life.table = life.director = life.lifts = null; if (window.__flyLife === life) delete window.__flyLife; };
  }, [life]);

  // After every camera rig and NATURE's height maps.
  useFrame(({ camera, clock }) => {
    const t0 = performance.now(), ground = runtime.groundMaps, anchor = runtime.origin?.anchor, terrain = runtime.engine; if (!ground?.ready || !anchor || !root.current || !runtime.landAt) return;
    if (life.ground !== ground) { life.ground = ground; life.table?.dispose(); life.table = new LifeTable(ground); life.shared.uLife.value = life.table.target.texture; life.director = new Director(life.table, life.rows); life.director.films = life.films; life.lifts?.dispose(); life.lifts = new Lifts(life.director, life.table); life.stands = new Stands(life.director, life.table); for (const m of life.models.values()) m.dispose?.(); life.models.clear(); }
    const { director, table, shared } = life, t = clock.elapsedTime, k = mercatorScale(flight.latDeg ?? 0), x = camera.position.x + anchor.x, z = camera.position.z + anchor.z, store = useFlyStore.getState();
    if (store.warpEpoch !== life.epoch) { life.epoch = store.warpEpoch; life.lifts.reset(); life.stands.reset(); director.reset(); if (life.answer) life.answer.lit = []; }
    const wx = runtime.weather?.wx, sky = runtime.sky?.light, now = life.now ??= {}, sin = runtime.sun?.sinEl ?? sky?.sunDir?.y ?? 0.4; Object.assign(now, { sun: Math.asin(MathUtils.clamp(sin, -1, 1)) * MathUtils.RAD2DEG, wind: Math.hypot(wx?.windX ?? 3, wx?.windZ ?? 1), temp: Number.isFinite(wx?.tempC) ? wx.tempC : runtime.season?.tempC ?? 12, wet: (runtime.sky?.air?.rain ?? 0) + (runtime.sky?.air?.snow ?? 0) > 0.05 });
    const c = life.ctx ??= { now, landAt: (a, b) => { if (runtime.waterAt?.(a, b)) return 8; const land = runtime.landAt(a, b); return land === 8 && runtime.season?.ice > 0.5 ? 6 : land; }, /* under ice no boat sails and no gull swims */ groundAt: (a, b) => runtime.engine?.getElevationAt((a / R) * MathUtils.RAD2DEG, Math.atan(Math.sinh(-b / R)) * MathUtils.RAD2DEG) ?? NaN };
    Object.assign(c, { x, z, y: camera.position.y, k, t, lat: flight.latDeg ?? 0, lon: (x / R) * MathUtils.RAD2DEG, curtain: !!runtime.worldLoading, heading: flight.heading ?? 0, speed: flight.speed ?? 100, agl: flight.agl ?? 500 }); if (!terrain) return;
    if (t - (life.said ?? -9) > 1) { life.said = t; const when = new Date(window.__flySunOverride ?? Date.now()), month = when.getUTCMonth() + 1, winter = c.lat > 0 ? [11, 12, 1, 2, 3, 4].includes(month) : [6, 7, 8, 9].includes(month); Object.assign(c, { month, day: when.getUTCDate(), rises: (when.getUTCHours() + when.getUTCMinutes() / 60 + c.lon / 15 + 24) % 24 < 12, high: flight.groundElev ?? 0, snow: winter && Math.abs(c.lat) > 28, vis: runtime.weather?.wx?.visM ?? 20000, windYaw: Math.atan2(wx?.windX ?? 1, -(wx?.windZ ?? 0)) }); }
    director.update(c); life.lifts.update(c); life.stands.update(c); if (FINISH_LIFE_CFG.voices) (life.voices ??= new LifeVoices()).update(director, c, runtime.audio); if (FINISH_LIFE_CFG.answer) (life.answer ??= new Answer()).update(director, c, runtime); if (t - life.at > 0.5) director.retry();
    for (const name of director.wants) if (!life.models.has(name)) { life.models.set(name, null); (PUFFS.has(name) ? Promise.resolve(dustModel(name)) : loadModel(name)).then((model) => { if (life.table !== table) return model.dispose(); life.films[name] = model.clips; life.models.set(name, stand(model, shared, ground.uniforms, gl.state.buffers.depth.getReversed(), root.current)); director.dress(life.films); }).catch(() => setTimeout(() => life.models.delete(name), 9000)); }
    root.current.position.set(anchor.x, 0, anchor.z); shared.uLifeEye.value.copy(camera.position); gl.getDrawingBufferSize(shared.uLifeRes.value); shared.uLifeNight.value = Math.min(1, cinemaEnvironment.night * 1.4); shared.uLifeK.value = k; shared.uLifeAir.value.set(wx?.windX ?? 2, wx?.windZ ?? 1, t); if (sky?.sunDir) shared.uLifeSun.value.copy(sky.sunDir);
    if (t - life.at > 0.25 || life.version !== director.version) { life.at = t; life.version = director.version; lists(life, director, x, z, k, t, camera.position.y); }
    if (table.linked(gl) && director.groups.some(Boolean)) table.render(gl, t, camera.position, [director.base[0] - anchor.x, director.base[1] - anchor.z], k);
    life.ms += (performance.now() - t0 - life.ms) * 0.05; if (window.__flyStats) window.__flyStats.life = { ms: life.ms, groups: director.groups.reduce((n, g) => n + (g ? 1 : 0), 0) };
  }, -0.81);
  return <group ref={root} name="life" />;
}

/** Which seats each level draws: whole groups, by how far their nearest and farthest member can be. */
function lists(life, director, x, z, k, t, y) {
  const { list } = life;
  for (const [name, m] of life.models) {
    if (!m) continue;
    for (const l of [...m.levels, m.shade]) {
      let n = 0, sig = '';
      for (const g of director.groups) {
        if (!g || g.row.model !== name) continue; const [px, pz] = director.place(g, t); if (!inBand(g, px, pz, x, y, z, k, l.band)) continue; sig += `${g.i}:${g.first}:${g.n},`; for (let q = 0; q < g.n; q++) list[n++] = g.first + q;
      }
      if (sig !== l.sig) { l.sig = sig; l.write(list, n); }
    }
  }
}
