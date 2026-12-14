import assert from 'node:assert/strict';
import { painterlyMaskBlend } from '../lib/fly/painterly-mask.js';
import { ultraMaskBlend } from '../lib/fly/ultra-mask.js';

let seed=423593;
const next=n=>Math.floor(((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)*n);
function make(size, type) {
  const classes=new Uint8Array(size*size), blend=new Uint8Array(classes.length), exclusion=blend.slice();
  const base=next(16);
  for(let i=0;i<classes.length;i++){
    classes[i]=type===0 ? next(17) : type===1 ? base : 1+(((i%size)>>4)+((Math.floor(i/size))>>3))%6;
    blend[i]=next(3)?255:next(256);
    exclusion[i]=type!==1 && next(type===0?5:160)===0?255:0;
  }
  return {size,classes,blend,exclusion};
}
let regions=0, pixels=0;
function compare(mask,neighbors,...rect){
  const expected=painterlyMaskBlend(mask,neighbors,...rect);
  assert.deepEqual(ultraMaskBlend(mask,neighbors,...rect),expected);
  regions++; pixels+=expected.length;
}
for(const size of [3,4,7,9,16,23,32,64,128,256]){
  for(let n=0;n<(size>64?8:120);n++){
    const neighbors={}, mask=make(size,n%3);
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)if((x||y)&&next(2))
      neighbors[x+','+y]=make(size,next(3));
    const original=structuredClone({mask,neighbors});
    const x=next(size),y=next(size);
    compare(mask,neighbors);
    compare(mask,neighbors,x,y,1+next(size-x),1+next(size-y));
    compare(mask,neighbors,next(2)?0:size-3,0,3,size);
    compare(mask,neighbors,0,next(2)?0:size-3,size,3);
    assert.deepEqual({mask,neighbors},original);
  }
}
// Include each isolated cardinal, diagonal and mixed path with a raw
// blend of 255 so that min() cannot mask a different feather value.
const mask=make(9,1);
mask.blend.fill(255);
for(let id=0;id<17;id++)for(let j=0;j<81;j++){
  mask.classes.fill(id);mask.classes[j]=255;
  compare(mask,{});
}
console.log('PASS mask feather bytes and immutable sources', {regions,pixels});
if(process.argv.includes('--bench')){
  const tile=make(256,2), neighbors={'1,0':make(256,2),'-1,0':make(256,0)};
  let sum=0;
  function run(fn){
    const start=performance.now();
    for(let i=0;i<20;i++)sum+=fn(tile,neighbors)[i*254];
    return (performance.now()-start)/20;
  }
  const a=[],b=[];
  for(let i=0;i<10;i++){
    if(i%2){b.push(run(ultraMaskBlend));a.push(run(painterlyMaskBlend));}
    else {a.push(run(painterlyMaskBlend));b.push(run(ultraMaskBlend));}
  }
  const median=v=>+v.sort((x,y)=>x-y)[4].toFixed(3);
  console.log({control:median(a),candidate:median(b),unit:'ms per synthetic 256 tile',sum});
}
