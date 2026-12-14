// Build a portable, double-clickable review file. No Next route, runtime
// imports, CDN, requests to external services or changes to the main game.
const fs = require('node:fs');
const path = require('node:path');
const { webpack } = require('next/dist/compiled/webpack/webpack');
const { execFileSync } = require('node:child_process');
const swc = require('next/dist/build/swc');
const root = path.resolve(__dirname, '../..');
const out = path.join(root,'.graphics-review','touchdown');
const read = file => fs.readFileSync(path.resolve(__dirname,file),'utf8');
const data = (type,file) => 'data:'+type+';base64,'+fs.readFileSync(path.join(root,'public',file)).toString('base64');

async function build() {
  fs.mkdirSync(out,{recursive:true});
  const config = {
    entry:path.join(__dirname,'player.mjs'), mode:'production',
    output:{path:out,filename:'player.js'}, optimization:{minimize:false},
    devtool:false, performance:false,
  };
  await new Promise((resolve,reject)=>webpack(config,(error,stats)=>{
    if(error) return reject(error);
    if(stats.hasErrors()) return reject(Error(stats.toString({all:false,errors:true})));
    resolve();
  }));
  await swc.loadBindings();
  const { code } = await swc.minify(read(path.join(out,'player.js')), {compress:true,mangle:true});
  const assets = {
    model:data('model/gltf-binary','models/player-stratoliner-hero-v5.glb'),
    sky:data('application/octet-stream','hdri/qwantani_dusk_1_puresky_1k.hdr'),
    sound:data('audio/flac','audio/immersive/stratoliner-states.flac'),
  };
  const credits = [
    read('../../LICENSE'),read('../../node_modules/three/LICENSE'),
    ...read('../../CREDITS.md').split(/\r?\n/).filter(l=>/^- \*\*(Qwantani Dusk|Player aircraft exteriors|Stratoliner flight recording)/.test(l)),
  ].join('\n\n');
  const revision = execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  const html = read('index.html')
    .replace('<head>','<head>\n<meta name="skyloom-revision" content="'+revision+'">')
    .replace('<!-- LICENSES -->',()=>'<!--\n'+credits+'\n-->')
    .replace('<!-- STYLE -->',()=>'<style>'+read('player.css')+'</style>')
    .replace('<!-- PLAYER -->',()=>'<script>window.previewMedia='+JSON.stringify(assets)+';\n'+
      code.replace(/<\/script/gi,'<\\/script')+'</script>');
  const file = path.join(out,'Skyloom-Touchdown.html');
  fs.writeFileSync(file,html);
  console.log(file,fs.statSync(file).size,'bytes');
}
build().catch(e=>{console.error(e);process.exitCode=1;});
