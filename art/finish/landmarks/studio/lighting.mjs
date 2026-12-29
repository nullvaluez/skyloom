import { model } from '../blender.mjs';
import { circle } from '../kit.mjs';

// Steady pin lights on the galleries and obstruction beacons at mast tips.
// The solids take their three light groups from the same clock as the city.
const decks = {
  'tower-americas': [[16.56, 176.2]],
  'space-needle': [[20.1, 151.6], [19.4, 157.3]], 'cn-tower': [[22.9, 346], [8.9, 448]],
  'sky-tower': [[20.3, 199], [10.3, 221]], 'n-seoul': [[12.1, 122]],
  'fernsehturm': [[16.5, 206.6]], 'oriental-pearl': [[22.85, 274], [25.35, 98]],
  'cairo-tower': [[12.5, 148.5]], 'taipei-101': [],
};
const floods = {
  'sunsphere': [15, 28, 6],
  'nebraska-capitol': [40, 68, 12, 25],
  'la-city-hall': [34, 90, 12, 48],
  'casa-rosada': [64, 14, 12], 'pyramid-sun': [153, 48, 12],
  'brandenburg-gate': [28, 12, 8], 'lincoln-memorial': [39, 18, 10],
  'jefferson-memorial': [36, 14, 12], 'washington-monument': [37, 36, 8],
  'obelisco': [12, 17, 4], 'parthenon': [41, 7, 12], 'hagia-sophia': [57, 31, 12],
  'toji': [16, 14, 8], 'great-torii': [10, 8, 4], 'gateway-india': [27, 16, 8],
  'india-gate': [27, 21, 8], 'lotus-temple': [38, 14, 9], 'us-capitol': [38, 51, 12, 31],
};

export async function studioModel(site) {
  const assemble = await model(site.asset ?? site.id);
  return (k) => {
    assemble(k);
    if (k.lod) return;
    if (site.id === 'reunion-tower') {
      // Every other latitude is offset half a bay, as on the model's open web.
      for (let j = 1; j < 18; j++) {
        const angle = j*Math.PI/18, r = 18.27*Math.sin(angle);
        for (let i = 0; i < 15; i++) {
          const a = (2*i + j%2)*Math.PI/15;
          k.point([r*Math.cos(a), 153-18.27*Math.cos(angle), -r*Math.sin(a)], '#f7f5ff', { size: .17, power: .75 });
        }
      }
      for (const [x,z] of circle(1.3, 4)) k.point([x,171,z], '#f7f5ff', { size: .17, power: .75 });
    }
    if (site.id === 'cape-hatteras') {
      for (const [x,z] of circle(1.9, 6)) k.point([x,57.35,z], '#fff3d2', { size: .41, power: 1.2 });
    }
    if (site.id === 'griffith-observatory') {
      // Warm white on the walls from the lawn and the terraces.
      for (const x of [-31, -23, -15, -6, 6, 15, 23, 31]) k.lamp([x, .8, -25], [x, 6, -11], { angle: 34, power: 2.3 });
      for (const s of [-1, 1]) for (const z of [-4, 8, 18]) k.lamp([s*49, .8, z], [s*34, 4, z], { angle: 32, power: 1.5 });
      for (const [x,z] of circle(24, 14)) {
        if (z > -10) k.lamp([x, .8, 23+z], [x*.5, 8, 23+z*.5], { angle: 36, power: 1.6 });
      }
      // The three domes, softly from below.
      for (const [x,z] of circle(19, 10)) k.lamp([x, 8.4, 23+z], [x*.25, 19, 23+z*.25], { angle: 40, power: .6 });
      for (const at of [-29.37, 29.37]) for (const [x,z] of circle(9, 6)) {
        k.lamp([at+x, 8, -5.1+z], [at+x*.25, 15, -5.1+z*.25], { angle: 40, power: .22 });
      }
      // The astronomers on the front lawn.
      for (const [x,z] of circle(8.5, 6)) k.lamp([-.3+x, -.2, -64.2+z], [-.3+x*.1, 6.5, -64.2+z*.1], { angle: 44, power: .24 });
    }
    if (site.id === 'la-city-hall') {
      for (const [x,z] of circle(19, 8)) k.lamp([x, 108, z], [x*.48, 122, z*.48], { angle: 32, power: 2.5 });
      // The pyramid crown is floodlit, and brighter the higher it goes.
      for (const [x,z] of circle(15, 8)) k.lamp([x, 126, z], [x*.2, 131.5, z*.2], { angle: 34, power: 1.6 });
      for (const [x,z] of circle(10.5, 8)) k.lamp([x, 134, z], [0, 135, 0], { angle: 34, power: 1.8 });
      for (const z of [-12, -6, 0, 6, 12]) k.lamp([-50, 5, z], [-41, 15, z], { angle: 28, power: 1.1 });
    }
    if (site.id === 'tower-americas') {
      for (const [x,z] of circle(18, 6)) k.lamp([x, 7, z], [x*.32, 32, z*.32], { angle: 24, power: 3.2 });
    }
    if (decks[site.id]) {
      for (const [r, y] of decks[site.id]) for (const [x,z] of circle(r, 24)) {
        k.point([x,y,z], '#ffe7c1', { size: .21, power: .65 });
      }
      k.point([0,site.height+.12,0], '#ff381c', { kind: 1, size: .52, power: 2.2 });
    }
    if (floods[site.id]) {
      const [radius, h, count, high = 1.4] = floods[site.id];
      for (const [x,z] of circle(radius,count)) {
        k.lamp([x,high,z], [x*.25,h,z*.25], { angle: 33, power: radius*radius*.0058, size: 1.1 });
      }
    }
    if (site.id === 'union-terminal') {
      for (const x of [-31,-24,-16,-8,0,8,16,24,31]) {
        k.lamp([x,1,-21], [x*.9,21,0], { angle: 24, power: 6, size: 1.3 });
      }
    }
    if (site.id === 'green-point') for (const [x,z] of circle(1,64)) {
      k.point([91*x, 40.8 + 4.4*x*x, 71*z], '#f4f6ff', { size: .57, power: 1.35 });
    }
  };
}
