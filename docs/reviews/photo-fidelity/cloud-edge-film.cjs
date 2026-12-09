// Play the affected part of the native render at its actual pixel scale.
// The two source files have already been aligned by the flight harness.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict'),sharp=require('sharp');
const root=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||'.graphics-review/photo-fidelity'),out=path.join(root,'compare/native-cloud-films');
fs.mkdirSync(out,{recursive:true});
const flights=[
 {a:'original',b:'candidate',frames:360,first:'Original game',name:'original-broken'},
 {a:'march-c-motion',b:'candidate',frames:90,first:'Rejected sampling experiment',name:'rejected-broken'}
];
const W=592,H=384,X=214,Y=32,header=38;
async function run(){
 const record=[];
 for(const q of flights){
  const a=path.join(root,q.a,'broken/flight.mp4'),b=path.join(root,q.b,'broken/flight.mp4');
  for(const [id,f] of [[q.a,a],[q.b,b]]){
   const t=JSON.parse(fs.readFileSync(path.join(root,id,'broken/track.json')));
   assert.ok(t.length>=q.frames&&fs.existsSync(f),id+' native flight incomplete');
  }
  const title=path.join(out,q.name+'.png'),clip=path.join(out,q.name+'.mp4');
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W*2}" height="${header}"><rect width="100%" height="100%" fill="#131b21"/><g font-family="Segoe UI,Arial,sans-serif" font-size="16" fill="#eef2f3"><text x="13" y="25">${q.first}</text><text x="${W+13}" y="25">Rebuilt renderer</text></g></svg>`)).png().toFile(title);
  const crop=`trim=end_frame=${q.frames},setpts=PTS-STARTPTS,crop=${W}:${H}:${X}:${Y}:exact=1`;
  const filter=`[0:v]${crop}[a];[1:v]${crop}[b];[a][b]hstack=inputs=2[ab];[2:v]format=yuv420p[t];[t][ab]vstack=inputs=2:shortest=1[v]`;
  cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y','-i',a,'-i',b,'-loop','1','-framerate','30','-i',title,'-filter_complex',filter,'-map','[v]','-frames:v',String(q.frames),'-an','-c:v','libx264','-crf','15','-preset','fast','-pix_fmt','yuv420p','-movflags','+faststart',clip],{windowsHide:true});
  const j=JSON.parse(cp.execFileSync('ffprobe',['-v','error','-count_frames','-select_streams','v:0','-show_entries','stream=width,height,codec_name,duration,nb_read_frames,avg_frame_rate','-of','json',clip],{encoding:'utf8',windowsHide:true})).streams[0];
  assert.equal(+j.nb_read_frames,q.frames);assert.equal(j.width,W*2);assert.equal(j.height,H+header);assert.equal(+j.duration,q.frames/30);
  record.push({...q,crop:{x:X,y:Y,width:W,height:H},scale:1,probe:j,path:path.relative(root,clip).split(path.sep).join('/')});
 }
 fs.writeFileSync(path.join(out,'sources.json'),JSON.stringify(record,null,2)+'\n');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
