import { BufferAttribute, BufferGeometry } from 'three';
import { airportFrame, airportPoint, airportPavements, airportTaxiExits } from './operations-airports';

const RUNWAY_GLYPHS={
  '0':['01110','11011','11011','11011','11011','11011','01110'],
  '1':['00110','01110','00110','00110','00110','00110','01111'],
  '2':['01110','11011','00011','00110','01100','11000','11111'],
  '3':['11110','00011','00011','01110','00011','00011','11110'],
  '4':['10010','10010','10010','11111','00010','00010','00010'],
  '6':['01110','11000','11000','11110','11011','11011','01110'],
  C:['01111','11000','11000','11000','11000','11000','01111'],
  '5':['11111','11000','11000','11110','00011','00011','11110'],
  '7':['11111','00011','00110','00110','01100','01100','01100'],
  '8':['01110','11011','11011','01110','11011','11011','01110'],
  '9':['01110','11011','11011','01111','00011','00011','01110'],
  R:['11110','11011','11011','11110','11100','11010','11011'],
  L:['11000','11000','11000','11000','11000','11000','11111'],
};

// Keep the paint and light groups in draw order. Count small rectangles first
// so a batch of arriving airports never grows or copies per-vertex JS arrays.
export function airportPavementGeometry(airport, enhanced) {
  const f = airportFrame(airport);
  const rectangles = [];
  const cell = enhanced ? 12 : 5; // keep bend chord error below the surface lift
  let vertexCount = 0;
  function rectangle(s, t, w, l, color, lift = .025) {
    const rows = Math.ceil(l / cell), cols = Math.ceil(w / cell);
    rectangles.push({ s, t, w, l, color, lift, rows, cols });
    vertexCount += rows * cols * 6;
  }
  const dark=[.13,.15,.16],concrete=[.30,.32,.33],white=[.85,.84,.78],yellow=[.8,.58,.08];
  const offset=airport.taxiOffset*airport.taxiSide, width=airport.id==='KOSU'?20:48;
  if(enhanced)for(const side of [-1,1]){
    rectangle(-8,side*(airport.width/2+4),8,f.length+16,[.25,.27,.22],.018);
    rectangle(-15,side*(airport.width/2+11),6,f.length+30,[.29,.32,.20],.012);
  }
  for(const r of airportPavements(airport))rectangle(r.s0,(r.c0+r.c1)/2,r.c1-r.c0,r.s1-r.s0,r.kind==='runway'?dark:concrete);
  for(let s=45;s<f.length-45;s+=60)rectangle(s,0,1.2,27,white,.055);
  for(const side of [-1,1])rectangle(0,side*(airport.width/2-1),.6,f.length,white,.055);
  for(const start of [8+(airport.thresholdA||0),f.length-30-(airport.thresholdB||0)])for(let c=-airport.width/2+4;c<airport.width/2-3;c+=4)rectangle(start,c,1.7,20,white,.055);
  // Authored stencil paint shares the runway mesh/material (no text draw).
  for(const reverse of [false,true]){
    const label=reverse?airport.reciprocal:airport.runway,direction=reverse?-1:1;
    const base=reverse?f.length-(airport.thresholdB||0)-44:(airport.thresholdA||0)+44;
    [...label].forEach((char,index)=>(RUNWAY_GLYPHS[char]||[]).forEach((row,y)=>{
      for(let x=0;x<5;x++)if(row[x]==='1'){
        const s=base+direction*(6-y)*1.2,c=direction*((index-1)*4.2+(x-2)*.65);
        rectangle(s-(reverse?1.2:0),c,.65,1.2,white,.06);
      }
    }));
  }
  if(airport.authored!==false){
  rectangle(40,offset,.45,f.length-80,yellow,.055);
  for(const s of airportTaxiExits(airport))rectangle(s-.25,offset/2,Math.abs(offset),.5,yellow,.055);
  rectangle(airport.standAlong-.25,offset+airport.taxiSide*40,80,.5,yellow,.055);
  // Paired hold-short lines across every connector, on the taxiway side.
  for(const exit of airportTaxiExits(airport))for(const delta of [0,1.4,3,4.4]){
    const cross=airport.taxiSide*(airport.width/2+12+delta);
    if(delta<2)rectangle(exit-width/2,cross,.5,width,yellow,.06);
    else for(let s=exit-width/2;s<exit+width/2;s+=4)rectangle(s,cross,.5,2,yellow,.06);
  }
  // Stand stop bar and a T at the parked aircraft's nose.
  rectangle(airport.standAlong-7,offset+airport.taxiSide*75,.7,14,yellow,.06);
  }
  const paintCount=vertexCount;
  if(airport.authored!==false||airport.lighted)for(let s=0;s<f.length;s+=60)for(const side of [-1,1])rectangle(s,side*(airport.width/2+1),1.5,1.5,[1,.9,.65],.12);
  if(airport.authored!==false)for(let s=0;s<f.length;s+=45)rectangle(s,offset+width/2,1.4,1.4,[.2,.45,1],.12);

  const positions = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(positions.length);
  let offset3 = 0;
  const point = {};
  function vertex(along, cross, lift, color) {
    airportPoint(airport, along, cross, point);
    positions[offset3] = point.x - f.x;
    positions[offset3 + 1] = point.y - airport.a.elevation + lift;
    positions[offset3 + 2] = point.z - f.z;
    colors[offset3] = color[0];
    colors[offset3 + 1] = color[1];
    colors[offset3 + 2] = color[2];
    offset3 += 3;
  }
  for (const { s, t, w, l, color, lift, rows, cols } of rectangles) {
    for (let row = 0; row < rows; row++) {
      const a0 = s + l * row / rows, a1 = s + l * (row + 1) / rows;
      for (let col = 0; col < cols; col++) {
        const c0 = t - w / 2 + w * col / cols, c1 = t - w / 2 + w * (col + 1) / cols;
        vertex(a0, c0, lift, color);
        vertex(a1, c1, lift, color);
        vertex(a1, c0, lift, color);
        vertex(a0, c0, lift, color);
        vertex(a0, c1, lift, color);
        vertex(a1, c1, lift, color);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.addGroup(0, paintCount, 0);
  geometry.addGroup(paintCount, vertexCount - paintCount, 1);
  return geometry;
}
