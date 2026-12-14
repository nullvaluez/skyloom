// Run an isolated production build on loopback. Stop by creating raw/stop-PORT.
const fs = require('node:fs'), path=require('node:path'), {spawn}=require('node:child_process');
const port=process.argv[2], directory=process.env.FLY_BUILD_DIR;
if(!/^\d{4,5}$/.test(port)||!directory)throw Error('Set FLY_BUILD_DIR and pass a numeric port.');
fs.mkdirSync(path.join(__dirname,'raw'),{recursive:true});
const stop=path.join(__dirname,'raw','stop-'+port);
const started=Date.now();
const stopRequested=()=>fs.statSync(stop,{throwIfNoEntry:false})?.mtimeMs>=started;
const wait=setInterval(()=>{
  if(stopRequested())return process.exit(0);
  if(!fs.existsSync(path.join(directory,'BUILD_ID'))||fs.existsSync(path.join(directory,'lock')))return;
  clearInterval(wait);
  const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',port],{stdio:'inherit',windowsHide:true});
  const watch=setInterval(()=>{if(stopRequested())child.kill()},500);
  child.on('exit',code=>{clearInterval(watch);process.exitCode=code||0;});
},1000);
