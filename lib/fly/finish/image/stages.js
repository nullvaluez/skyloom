/**
 * Work other areas put into the frame. Orders: 100 sun shadows, 200 cockpit
 * depth, 300 world, 310 cockpit colour, 400 occlusion, 500 sky and clouds,
 * 700 rebuild, 800 native layer, 850 canopy glass, 900 display, from 1000 on
 * the canvas. A stage runs before the pipeline's own work of a higher order.
 */
const stages = [];

/**
 * run(ctx) gets { gl, scene, camera, runtime, view, color, depth, target, swap }.
 * Below 700: read ctx.color (render size), draw into ctx.target, call ctx.swap().
 * 700 to 999: ctx.target holds the picture at output size, blend onto it.
 * From 1000: ctx.target is null, the canvas; ctx.depth has output size.
 */
export function addStage({ name, order, run }) {
  const stage = { name, order, run };
  stages.push(stage);
  stages.sort((a, b) => a.order - b.order);
  return () => { const i = stages.indexOf(stage); if (i >= 0) stages.splice(i, 1); };
}

/** Everything with from <= order < to, in order. */
export function runStages(from, to, ctx) {
  for (const s of stages) if (s.order >= from && s.order < to) s.run(ctx);
}
