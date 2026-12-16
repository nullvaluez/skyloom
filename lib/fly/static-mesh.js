import { BufferAttribute } from 'three';

// Match the GPU's signed-normalized conversion. Run only after transforms,
// splits and merges, on owned geometry. Interleaved and animated attributes
// retain the loader's representation. The shader still receives a vec3.
export function packedNormals(values) {
  const packed = new Int16Array(values.length);
  for (let i=0;i<values.length;i++) packed[i]=Math.round(Math.max(-1,Math.min(1,values[i]))*32767);
  return new BufferAttribute(packed,3,true);
}

export function compactStaticMesh(geometry) {
  const n = geometry.attributes.normal;
  if (n && n.itemSize===3 && !n.isInterleavedBufferAttribute && n.array instanceof Float32Array &&
      !geometry.morphAttributes.normal?.length && !geometry.attributes.skinIndex) {
    geometry.setAttribute('normal', packedNormals(n.array));
  }
  // Only narrow when every possible vertex is representable. 65535 is the
  // reserved primitive-restart index in a WebGL2 unsigned-short draw.
  const idx=geometry.index;
  if (idx?.array instanceof Uint32Array && geometry.attributes.position.count<=65535) {
    geometry.setIndex(new BufferAttribute(new Uint16Array(idx.array),1));
  }
  return geometry;
}
