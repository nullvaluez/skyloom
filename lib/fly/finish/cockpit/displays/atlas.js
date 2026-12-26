/** Where each display page lives in an interior's picture, pixels from the top left: x, y, width, height. Pages no interior shows together may overlap. */
export const ATLAS = { width: 2048, height: 1024 };
export const PAGES = {
  pcd: [0, 0, 1536, 616],
  efis: [0, 0, 1024, 640], mfd: [1024, 0, 1024, 640], eicas: [0, 640, 512, 384], mcp: [512, 640, 1024, 32], isfd: [1536, 640, 384, 384], cdu: [512, 700, 512, 176],
  ...Object.fromEntries('j-speed j-height j-adi j-hsi j-climb j-aoa j-mach j-g j-rpm j-rpm2 j-nozzle j-cabin j-radar j-air j-clock'.split(' ').map((name, i) => [name, [(i % 6) * 256, Math.floor(i / 6) * 256, 256, 256]])),
  crt: [1536, 0, 384, 384], watch: [1024, 768, 256, 256], eicas2: [1536, 560, 512, 464], eicas4: [1536, 560, 512, 464], mcp4: [0, 768, 1024, 32],
  'g-pfd': [0, 0, 1024, 640], 'g-mfd': [1024, 0, 1024, 640],
  's-speed': [0, 0, 256, 256], 's-height': [256, 0, 256, 256], 's-vario': [512, 0, 256, 256], 's-load': [768, 0, 256, 256], oudie: [1536, 0, 448, 576],
  ...Object.fromEntries('w-speed w-gyro w-horizon w-height w-turn w-climb w-boost w-rpm w-clock w-air w-load w-terrain w-cabin'.split(' ').map((name, i) => [name, [(i % 8) * 256, (i >> 3) * 256, 256, 256]])),
  pfd: [0, 0, 768, 768], nav: [768, 0, 768, 768], stby: [1536, 0, 384, 384], ufc: [1536, 384, 512, 176],
  dial0: [0, 768, 256, 256], dial1: [256, 768, 256, 256], dial2: [512, 768, 256, 256], dial3: [768, 768, 256, 256], dial4: [1024, 768, 256, 256],
};
/** Dials with a painted face: they do not shine, they are lit. The warbird's and the glider's know their own night. */
export const PAINTED = /^(j-(?!radar)|dial|watch|w-|s-)/;
