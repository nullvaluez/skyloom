// Compare fixed areas of native, aligned 1600 x 900 artwork. No image writes.
// node docs/reviews/reference-lighting/biscayne/measure-stills.cjs ROOT BEFORE AFTER REPEAT OFF OUTPUT
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const [root, before, after, repeat, off, output] = process.argv.slice(2);
assert.ok(root && before && after && output, 'Supply the review folder, four arm names and an output JSON path. Use - for an absent diagnostic arm.');
const regions = {
  daylight: {
    'near bay': [1010, 647, 202, 86], 'far wind rows': [995, 449, 165, 22],
    'causeway and shore': [255, 501, 118, 25], 'distant towers': [936, 374, 86, 48],
  },
  airliner: {
    'lit wall': [780, 671, 93, 88], 'shaded face of same tower': [909, 669, 46, 82],
    'wing paint': [665, 530, 65, 12], 'fuselage top': [943, 454, 111, 14],
    'fuselage shade': [944, 524, 110, 14], 'engine side': [714, 610, 58, 29],
  },
  overhead: {
    'long flat roof': [1037, 578, 73, 34], 'adjacent pale roof': [996, 470, 62, 29],
    'small gray roof': [680, 279, 50, 21], 'upper tower wall': [1250, 256, 98, 79],
  },
  broken: {
    'cloud crown region': [449, 82, 156, 80], 'recess region': [482, 271, 157, 65],
    'lit city blocks': [249, 563, 137, 63], 'shadowed city blocks': [725, 682, 191, 106],
  },
  edge: {
    'fin against the cloud': [706, 466, 56, 70], 'outer wing and navigation light': [954, 485, 60, 25],
    'belly and gear against the cloud': [747, 533, 133, 56], 'open sky above wing': [1150, 127, 85, 52],
  },
  sunset: {
    'wing highlight': [766, 519, 14, 4], 'shaded paint': [859, 563, 30, 8],
    'cabin glazing': [705, 533, 12, 9], 'bay on sun path': [729, 846, 144, 45],
    'bay off sun path': [71, 809, 151, 71], 'distant city': [1052, 543, 200, 48],
    'off-axis outer city': [175, 549, 90, 20],
  },
};
// The first original banked flight fixes the solar disk at (826,535). These
// rectangles sample air to its right, clear of the aircraft, plus the actual
// water reflection and water at the same depth outside the reflection.
if(fs.existsSync(path.join(root,before,'sunline','still.png'))&&fs.existsSync(path.join(root,after,'sunline','still.png'))){
  regions.sunline={
    'sky just beside sun':[841,524,17,15], 'sky beyond aureole':[1090,516,61,22],
    'wing in silhouette':[723,463,19,13],'reflected sun path':[784,764,83,73],
    'water away from reflection':[1020,764,83,73]
  };
}
const linear = Array.from({length:256}, (_,i) => { const x=i/255; return x<=.04045 ? x/12.92 : ((x+.055)/1.055)**2.4; });
const round = v => Number(v.toFixed(6));
async function image(arm,scene){
  if(!arm || arm==='-')return null;
  const file=path.join(root,arm,scene,'still.png');
  if(scene==='sunline'&&(arm===repeat||arm===off)&&!fs.existsSync(file))return null;
  const {data,info}=await sharp(file).removeAlpha().raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height,info.channels],[1600,900,3],file);
  return data;
}
function measure(data, rect){
  const [x,y,w,h]=rect,n=w*h,lums=[],sum=[0,0,0]; let clipped=0;
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
    const p=(j*1600+i)*3, R=data[p],G=data[p+1],B=data[p+2];
    const r=linear[R],g=linear[G],b=linear[B];
    sum[0]+=r;sum[1]+=g;sum[2]+=b;lums.push(.2126*r+.7152*g+.0722*b);
    if(Math.max(R,G,B)>=254)clipped++;
  }
  lums.sort((a,b)=>a-b);
  return {meanY:round(lums.reduce((a,b)=>a+b,0)/n),meanRGB:sum.map(v=>round(v/n)),
    p10Y:round(lums[Math.floor(n*.1)]),p90Y:round(lums[Math.floor(n*.9)]),
    percentAnyChannel254:round(100*clipped/n)};
}
function diff(a,b,rect){
  if(!a||!b)return null;
  const [x,y,w,h]=rect; let sum=0;
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
    const p=(j*1600+i)*3;sum+=Math.abs(a[p]-b[p])+Math.abs(a[p+1]-b[p+1])+Math.abs(a[p+2]-b[p+2]);
  }
  return round(sum/(3*w*h));
}
async function main(){
  const result={method:'Fixed screen rectangles [x,y,width,height] on the first native rendered frame. Main regions were placed on the control. An outer-city diagnostic was added during the trials to check warmth away from the sun. Luminance Y is linear Rec.709 after sRGB decoding. Clipping is any output channel at 254 or 255. Difference is mean absolute RGB code difference out of 255. A cloud rectangle describes a fixed view direction across the two different density fields. A/A measures two independent original boots. New flags off is a separate cross-build check.',arms:{before,after,repeat,off},scenes:{}};
  for(const [scene,rois] of Object.entries(regions)){
    const [a,b,r,o]=await Promise.all([before,after,repeat,off].map(name=>image(name,scene)));
    const report=(rect)=>({beforeToAfter:diff(a,b,rect),repeatAA:diff(a,r,rect),originalToOff:diff(a,o,rect)});
    const out={wholeImageDifference:report([0,0,1600,900]),regions:{}};
    for(const [name,rect] of Object.entries(rois)){
      out.regions[name]={rect,before:measure(a,rect),after:measure(b,rect),difference:report(rect)};
    }
    result.scenes[scene]=out;
  }
  fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
