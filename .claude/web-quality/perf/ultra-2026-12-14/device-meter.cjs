// Optional machine-wide observations outside Chrome. These cover every
// application using the card. Never use them as per-draw GPU timings.
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const {createInterface}=require('node:readline');
module.exports=function meter(file){
  const samples=[];
  const command=spawn('nvidia-smi',[
    '--query-gpu=index,clocks.gr,utilization.gpu,temperature.gpu,power.draw,memory.used',
    '--format=csv,noheader,nounits','--loop=2'
  ],{windowsHide:true,stdio:['ignore','pipe','ignore']});
  command.on('error',err=>console.warn('Device sampler unavailable',err.message));
  createInterface({input:command.stdout}).on('line',line=>{
    const values=line.split(',').map(Number);
    if(values.length!==6||!values.every(Number.isFinite))return;
    const [index,mhz,busy,tempC,watts,memoryMiB]=values;
    samples.push({time:Date.now(),index,mhz,busy,tempC,watts,memoryMiB});
  });
  return ()=>{
    command.kill();
    fs.writeFileSync(file,JSON.stringify(samples),{flag:'wx'});
  };
};
