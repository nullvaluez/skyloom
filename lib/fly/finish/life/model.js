import { BufferAttribute, DataTexture, FloatType, InstancedBufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, NearestFilter, RGBAFormat } from 'three';
import { fetchAgain } from '../fetch-again.js';

/**
 * A model of LIFE as art/finish/life/sculpt.py writes it: one buffer with all
 * its levels, and its film: for every bone and frame a row of 3x4 matrices.
 */
export function readModel(buffer) {
  const long = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, long))); let at = 4 + long;
  const words = new Int16Array(buffer, at, head.verts * 10), short = new InterleavedBuffer(words, 10), byte = new InterleavedBuffer(new Uint8Array(buffer, at, head.verts * 20), 20), sign = new InterleavedBuffer(new Int8Array(buffer, at, head.verts * 20), 20); at += head.verts * 20;
  const index = new BufferAttribute(new Uint16Array(buffer, at, head.index), 1); at += Math.ceil(head.index / 2) * 4;
  const rows = new Float32Array(buffer, at, head.rows * head.bones * 12), film = new DataTexture(rows, head.bones * 3, head.rows, RGBAFormat, FloatType); film.minFilter = film.magFilter = NearestFilter; film.needsUpdate = true;
  const attributes = { position: new InterleavedBufferAttribute(short, 3, 0, true), aBent: new InterleavedBufferAttribute(sign, 4, 8, true), aCoat: new InterleavedBufferAttribute(byte, 4, 12, true), aBone: new InterleavedBufferAttribute(byte, 4, 16, false) };
  return {
    ...head, film,
    /** The triangles of one level, for a mesh of its own. */
    level(i) { const g = new InstancedBufferGeometry(); for (const [name, a] of Object.entries(attributes)) g.setAttribute(name, a); g.setIndex(index); g.setDrawRange(...head.levels[Math.min(i, head.levels.length - 1)]); g.instanceCount = 0; return g; },
    dispose() { film.dispose(); },
  };
}

/** What borrows another's shape: a lake of lava lies like a waterhole (material.js tells them apart by `hang`). */
const AS = { lava: { from: 'waterhole', hang: 3 }, starling: { from: 'goose', hang: 0, pixels: 1.1 } }; // pixels: how wide it must be to be drawn at all; a cloud of birds is grain
export const fileOf = (name) => AS[name]?.from ?? name;
/** A lamp in somebody's hand (answer.js): eight small faces, drawn never smaller than one can see. */
export function signalModel() {
  const film = new DataTexture(Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0), 3, 1, RGBAFormat, FloatType); film.minFilter = film.magFilter = NearestFilter; film.needsUpdate = true; const at = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1], six = [0, 1, 2, 3, 4, 5];
  return { name: 'signal', flat: true, size: 0.3, body: 1, bands: [0], film, clips: { still: [0, 1] },
    level() { const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('aBent', new BufferAttribute(new Float32Array(six.flatMap((i) => [...at.slice(i * 3, i * 3 + 3), 19 / 127])), 4)); g.setAttribute('aCoat', new BufferAttribute(new Float32Array(24).fill(1), 4)); g.setAttribute('aBone', new BufferAttribute(new Float32Array(six.flatMap(() => [0, 0, 255, 0])), 4)); g.setIndex([0, 2, 4, 4, 2, 1, 1, 2, 5, 5, 2, 0, 4, 3, 0, 1, 3, 4, 5, 3, 1, 0, 3, 5]); g.instanceCount = 0; return g; },
    dispose() { film.dispose(); } };
}
export const loadModel = (name) => name === 'signal' ? Promise.resolve(signalModel()) : fetchAgain(`/finish/life/${fileOf(name)}.bin`, 'arrayBuffer').then(readModel).then((m) => (AS[name] ? { ...m, name, ...AS[name] } : m));
export const PUFFS = new Set(['dust', 'steam', 'ash', 'geyser', 'sparks']);
/** The dust behind a march, the smoke of a volcano, a geyser: no model, one square a puff (material.js, createLifeDust). */
export function dustModel(name = 'dust') {
  const film = new DataTexture(new Float32Array(12), 3, 1, RGBAFormat, FloatType); film.needsUpdate = true;
  return { name, dust: true, flat: true, gores: { steam: 1, ash: 2, geyser: 3, sparks: 4 }[name] ?? 0, size: 12, body: 12, bands: [0], film, clips: { still: [0, 1] },
    level() { const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.instanceCount = 0; return g; },
    dispose() { film.dispose(); } };
}
