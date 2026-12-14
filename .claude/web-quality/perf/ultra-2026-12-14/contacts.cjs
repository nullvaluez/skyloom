// Detached, post-flight experiment. Never publish the result to game state.
module.exports=async function(){
 const chunks=[...window.__fly.satBuildings.chunks.values()].filter(x=>x.drapeRuns?.length&&x.mesh?.geometry?.index)
  .sort((a,b)=>b.mesh.geometry.index.count-a.mesh.geometry.index.count).slice(0,3);
 function build(){
   onmessage=({data:{index,ranges}})=>{
     const start=performance.now();
     const size=ranges.length/2,owner=new Uint32Array(ranges[ranges.length-1]);
     for(let i=0;i<size;i++)owner.fill(i+1,ranges[2*i],ranges[2*i+1]);
     const ptr=new Uint32Array(size+1);
     for(let i=0;i<index.length;i+=3){const k=owner[index[i]];if(k)ptr[k]++}
     for(let i=0;i<size;i++)ptr[i+1]+=ptr[i];
     const offsets=new Uint32Array(ptr[size]),next=ptr.slice();
     for(let i=0;i<index.length;i+=3){const k=owner[index[i]];if(k)offsets[next[k-1]++]=i}
     postMessage({ptr,offsets,build:performance.now()-start},[ptr.buffer,offsets.buffer]);
   };
 }
 const url=URL.createObjectURL(new Blob(['('+build.toString()+')()'],{type:'text/javascript'}));
 const worker=new Worker(url),out=[];
 try{
   for(const ch of chunks){
     const runs=ch.drapeRuns,idx=ch.mesh.geometry.index.array,range=new Uint32Array(runs.length*2);
     let valid=true;
     for(let j=0;j<runs.length;j++){
       range[2*j]=runs[j].start;range[2*j+1]=runs[j].end;
       valid&&=runs[j].end>runs[j].start&&(!j||runs[j-1].end<=runs[j].start);
     }
     if(!valid){out.push({valid});continue}
     const t=performance.now(),index=idx.slice(),copyMs=performance.now()-t;
     const {ptr,offsets,build}=await new Promise((resolve,reject)=>{
       worker.onmessage=e=>resolve(e.data);worker.onerror=e=>reject(Error(e.message));
       worker.postMessage({index,ranges:range},[index.buffer,range.buffer]);
     });
     const elapsed=performance.now()-t;
     const ref=(first,last)=>{const list=[];for(let i=0;i<idx.length;i+=3){
       const v=idx[i];if(first<=v&&v<last)list.push(i);
     }return list};
     // Validate the exact first-vertex predicate and ascending index offsets on ALL triangles.
     let errors=0,verified=0;
     for(let j=0;j<runs.length;j++){
       const {start,end}=runs[j];
       for(let i=ptr[j];i<ptr[j+1];i++){
         const p=offsets[i];
         if(p%3||p>=idx.length||idx[p]<start||idx[p]>=end||(i>ptr[j]&&p<=offsets[i-1]))errors++;
         verified++;
       }
     }
     const selected=Array.from({length:Math.min(64,runs.length)},(_,i)=>Math.floor(i*runs.length/Math.min(64,runs.length)));
     const a=performance.now(),original=selected.map(j=>ref(runs[j].start,runs[j].end)),baselineMs=performance.now()-a;
     const b=performance.now(),fast=selected.map(j=>offsets.subarray(ptr[j],ptr[j+1])),lookupMs=performance.now()-b;
     for(let k=0;k<selected.length;k++)if(original[k].length!==fast[k].length||original[k].some((v,i)=>v!==fast[k][i]))errors++;
     out.push({runs:runs.length,triangles:idx.length/3,selected:selected.length,verified,errors,copyMs,workerMs:build,roundTripMs:elapsed,baselineMs,lookupMs,indexBytes:offsets.byteLength+ptr.byteLength});
   }
 }finally{worker.terminate();URL.revokeObjectURL(url)}
 return out;
};
