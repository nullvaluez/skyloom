import { DataTexture, LinearFilter, RedFormat, UnsignedByteType, Vector4 } from 'three';

/** Where there is water round a place, as a small picture for the card: 255 in the open, 0 on land. The street kits of LAND know it (land/kits.js, room()); it is asked a line a picture, for ever anew, since tiles come and go. */
const SIDE = 96, HALF_M = 1250;
export class Shore {
  /** x, z: the middle on the map (Mercator metres), k: metres of map a metre. */
  constructor(x, z, k) {
    this.x = x; this.z = z; this.half = HALF_M * k; this.line = 0; this.known = 0; this.data = new Uint8Array(SIDE * SIDE); this.rest = 0;
    this.texture = Object.assign(new DataTexture(this.data, SIDE, SIDE, RedFormat, UnsignedByteType), { minFilter: LinearFilter, magFilter: LinearFilter, name: 'encounter-shore', needsUpdate: true }); this.at = new Vector4(0, 0, 1 / (2 * this.half), 0);
  }
  /** kits: runtime.land.kits, anchor: of the floating origin. */
  update(kits, anchor) {
    this.at.x = this.x - this.half - anchor.x; this.at.y = this.z - this.half - anchor.z; if (!kits || this.rest-- > 0) return;
    const { data, line, half } = this, step = (2 * half) / SIDE; let changed = false, known = 0;
    for (let i = 0; i < SIDE; i++) { const room = kits.room(this.x - half + (i + 0.5) * step, this.z - half + (line + 0.5) * step); if (Number.isNaN(room)) continue; known++; const v = room < 4 ? 0 : room < 12 ? 150 : 255; if (data[line * SIDE + i] !== v) { data[line * SIDE + i] = v; changed = true; } }
    this.known += known; if (changed) this.texture.needsUpdate = true; if (++this.line === SIDE) { this.line = 0; this.rest = this.known === SIDE * SIDE ? 600 : 30; this.known = 0; }
  }
  dispose() { this.texture.dispose(); }
}
