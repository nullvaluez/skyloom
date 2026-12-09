let data=null,pending=null,near=null,nearWait=null;
export function loadPhotoNeighbours(){return nearWait??=(fetch('/materials/photo-clouds/neighbours.rg').then(r=>{if(!r.ok)throw Error(`Cloud neighbourhood ${r.status}`);return r.arrayBuffer();}).then(b=>{if(b.byteLength!==512*512*2)throw Error('Invalid cloud neighbourhood');return near=new Uint8Array(b);}).catch(e=>{nearWait=null;throw e;}));}
export function photoNeighbours(xx,zz){if(!near)return 0;const i=2*((Math.floor(xx*4)&511)+512*(Math.floor(zz*4)&511));return near[i]+near[i+1]*256;}
export function loadPhotoCumulus(){return pending??=(fetch('/materials/photo-clouds/cumulus.rgba').then(r=>{if(!r.ok)throw Error(`Cumulus volume ${r.status}`);return r.arrayBuffer();}).then(b=>{if(b.byteLength!==128*48*128*4)throw Error('Invalid cumulus distance field');return data=new Uint8Array(b);}).catch(e=>{pending=null;throw e;}));}
// Trilinear counterpart of the level-zero UNORM texture. X/Z tile and height
// clamps, so the same volume works before, inside and above the layer.
export function samplePhotoCumulus(x,y,z,bytes=data){
 if(!bytes)return 0;
 x=x*128-.5;y=Math.max(0,Math.min(47,y*48-.5));z=z*128-.5;
 const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),fx=x-ix,fy=y-iy,fz=z-iz,hy=Math.min(47,iy+1);
 const lo0=128*(iy+48*(iz&127)),hi0=128*(hy+48*(iz&127)),lo1=128*(iy+48*((iz+1)&127)),hi1=128*(hy+48*((iz+1)&127)),a=ix&127,b=(ix+1)&127;
 return ((1-fz)*((1-fy)*(bytes[4*(a+lo0)]*(1-fx)+bytes[4*(b+lo0)]*fx)+fy*(bytes[4*(a+hi0)]*(1-fx)+bytes[4*(b+hi0)]*fx))
 +fz*((1-fy)*(bytes[4*(a+lo1)]*(1-fx)+bytes[4*(b+lo1)]*fx)+fy*(bytes[4*(a+hi1)]*(1-fx)+bytes[4*(b+hi1)]*fx)))/255;
}
