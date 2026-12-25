import { Box3, BufferAttribute, BufferGeometry, Matrix4, Sphere, Vector3 } from 'three';
import { compileSceneAsync } from '../compile-scene-safe.js';
import { adoptRoom, buildLoungeRoom } from './room-build.js';
import { bakeRoomTextures, prepareRoomTextures } from './room-textures.js';

/**
 * The lounge's room, made ahead of the visit and kept for the session: asked for when somebody opens the list of airports
 * (components/fly/AirportLounge.jsx), built in a worker, its maps drawn once their programs stand. Nothing here waits in a frame.
 */
const plans = new Map(); // variant -> Promise of { room, bake }

function geometry({ index, attributes, sphere, box }) {
  const g = new BufferGeometry();
  for (const [name, [array, size]] of Object.entries(attributes)) g.setAttribute(name, new BufferAttribute(array, size));
  g.setIndex(new BufferAttribute(index, 1));
  g.boundingSphere = new Sphere(new Vector3(...sphere), sphere[3]); g.boundingBox = new Box3(new Vector3(...box), new Vector3(...box.slice(3)));
  return g;
}
/** { room, bake }: the room of room-build.js; bake is the baked shade when it is already in the room, else undefined. Never fails. */
export function roomPlan(variant) {
  if (!plans.has(variant)) {
    plans.set(variant, new Promise((done) => {
      const here = () => done({ room: buildLoungeRoom({ variant }) });
      let worker = null, watch = 0;
      try {
        worker = new Worker(new URL('./room.worker.js', import.meta.url), { type: 'module' });
        const end = (then) => { clearTimeout(watch); worker.terminate(); then(); };
        watch = setTimeout(() => end(here), 15000);
        worker.onmessage = ({ data }) => end(() => {
          if (data.error) return here();
          const room = adoptRoom({ ...data.room, buckets: Object.fromEntries(Object.entries(data.buckets).map(([n, g]) => [n, geometry(g)])) }, data.walk);
          return done({ room, bake: data.bake ?? undefined });
        });
        worker.onerror = (e) => { e.preventDefault?.(); end(here); };
        worker.postMessage({ variant });
      } catch { here(); }
    }));
  }
  return plans.get(variant);
}

/** runtime.loungeAhead(): the plan of the room in use, for whoever enters the lounge (airport-watch-runtime.js). Gives back its end. */
export function offerPlan(runtime, variantOf) {
  const ahead = () => roomPlan(variantOf());
  runtime.loungeAhead = ahead;
  return () => { if (runtime.loungeAhead === ahead) delete runtime.loungeAhead; };
}
/** Stands in runtime.loungeRoom until there is a room: not shown, its programs awaited. Gives back its end. */
export function noRoomYet(runtime) {
  const none = { active: false, shown: false, opacity: 0, weight: 0, inverse: new Matrix4(), programWarm: { required: true, status: 'waiting' } }; // the frame writes into inverse, room or not
  runtime.loungeRoom ??= none;
  return () => { if (runtime.loungeRoom === none) delete runtime.loungeRoom; };
}

const baked = new WeakMap(); // renderer -> Map(variant -> Promise of { maps, bytes })
/** The surface maps, drawn once a session. `anew`: after a lost context. */
export function roomMaps(gl, variant, anew = false) {
  const mine = baked.get(gl) ?? baked.set(gl, new Map()).get(gl);
  if (anew) mine.delete(variant);
  if (!mine.has(variant)) {
    const job = prepareRoomTextures(gl, variant, compileSceneAsync).then((release) => { try { return bakeRoomTextures(gl, variant); } finally { release(); } });
    mine.set(variant, job); job.catch(() => { if (mine.get(variant) === job) mine.delete(variant); });
  }
  return mine.get(variant);
}
