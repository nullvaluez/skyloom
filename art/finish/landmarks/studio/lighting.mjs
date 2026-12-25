import { model } from '../blender.mjs';
import { circle } from '../kit.mjs';

// Steady pin lights on the galleries and obstruction beacons at mast tips.
// The solids take their three light groups from the same clock as the city.
const decks = {
  'space-needle': [[20.1, 151.6], [19.4, 157.3]], 'cn-tower': [[22.9, 346], [8.9, 448]],
  'sky-tower': [[20.3, 199], [10.3, 221]], 'n-seoul': [[12.1, 122]],
  'fernsehturm': [[16.5, 206.6]], 'oriental-pearl': [[22.85, 274], [25.35, 98]],
  'cairo-tower': [[12.5, 148.5]], 'taipei-101': [],
};
const floods = {
  'casa-rosada': [64, 14, 12], 'pyramid-sun': [153, 48, 12],
  'brandenburg-gate': [28, 12, 8], 'lincoln-memorial': [39, 18, 10],
  'jefferson-memorial': [36, 14, 12], 'washington-monument': [37, 36, 8],
  'obelisco': [12, 17, 4], 'parthenon': [41, 7, 12], 'hagia-sophia': [57, 31, 12],
  'toji': [16, 14, 8], 'great-torii': [10, 8, 4], 'gateway-india': [27, 16, 8],
  'india-gate': [27, 21, 8], 'lotus-temple': [38, 14, 9], 'us-capitol': [38, 51, 12],
};

export async function studioModel(site) {
  const assemble = await model(site.asset ?? site.id);
  return (k) => {
    assemble(k);
    if (k.lod) return;
    if (decks[site.id]) {
      for (const [r, y] of decks[site.id]) for (const [x,z] of circle(r, 24)) {
        k.point([x,y,z], '#ffe7c1', { size: .21, power: .65 });
      }
      k.point([0,site.height+.12,0], '#ff381c', { kind: 1, size: .52, power: 2.2 });
    }
    if (floods[site.id]) {
      const [radius, h, count] = floods[site.id], high = site.id === 'us-capitol' ? 31 : 1.4;
      for (const [x,z] of circle(radius,count)) {
        k.lamp([x,high,z], [x*.25,h,z*.25], { angle: 33, power: radius*radius*.0058, size: 1.1 });
      }
    }
    if (site.id === 'green-point') for (const [x,z] of circle(1,64)) {
      k.point([91*x, 40.8 + 4.4*x*x, 71*z], '#f4f6ff', { size: .57, power: 1.35 });
    }
  };
}
