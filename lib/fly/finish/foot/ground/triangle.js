import { BufferAttribute, BufferGeometry } from 'three';

/** One triangle over the whole picture. */
export const triangleGeometry = () => new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
