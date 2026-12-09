// Preserve a readable offline copy of the engineering notes, capture recipes,
// and the specific code to which the notes link. Keep the checked-in review's
// original repository-relative links in the checkout.
const fs=require('node:fs'),path=require('node:path');
const repo=path.resolve(__dirname,'../../..'),base=path.resolve(repo,'.graphics-review/photo-fidelity');
const local=(from,to)=>path.relative(from,to).split(path.sep).join('/');
const inDir=(f,dir)=>f===dir||f.startsWith(dir+path.sep);
function copy(src,dst){
 if(!fs.existsSync(src)||!fs.statSync(src).isFile())return false;
 fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(src,dst);return true;
}
const notes=['REVIEW.md','RENDERER.md','CAPTURE.md','clouds.md','surfaces.md'];
for(const name of notes){
 const src=path.join(__dirname,name);
 let txt=fs.readFileSync(src,'utf8').replace(/\[([^\]]+)\]\(([^)]+)\)/g,(original,label,target)=>{
   if(/^[a-z]+:|^#/i.test(target))return original;
   const [f,hash]=target.split('#'),abs=path.resolve(__dirname,f),fragment=hash?'#'+hash:'';
   if(inDir(abs,base))return '['+label+']('+local(base,abs)+fragment+')';
   if(path.dirname(abs)===__dirname&&notes.includes(path.basename(abs)))return '['+label+']('+path.basename(abs)+fragment+')';
   if(!inDir(abs,repo))throw Error('Unexpected review link '+target);
   const rel=local(repo,abs);
   if(rel.startsWith('.graphics-review/'))return label+' (`'+rel+'` in the checkout)';
   if(copy(abs,path.join(base,'source',rel)))return '['+label+'](source/'+rel+fragment+')';
   throw Error('Missing review source target '+target);
 });
 fs.writeFileSync(path.join(base,name),txt);
}
for(const name of fs.readdirSync(__dirname)){
 if(/\.(?:cjs|mjs|py)$/.test(name))copy(path.join(__dirname,name),path.join(base,'source/docs/reviews/photo-fidelity',name));
}
fs.writeFileSync(path.join(base,'READ-ME.txt'),[
 'Open index.html in a browser. Select a picture for the native image. All four columns use their original aspect ratios.',
 'The synced film buttons play the original or previous candidate beside the new renderer. Individual PNG and MP4 files are in original, previous and candidate.',
 'Cloud crops use unmagnified pixels. March experiments are explicitly labelled diagnostics and are separate from the production candidate.',
 'REVIEW.md records the changes, limitations, hardware results and how to fly the pass. CAPTURE.md records the matching procedure.',
 'The source subdirectory contains the study recipes and linked source excerpts. Running the game requires the Skyloom checkout.',
 'The images, movies and references are local. Live flight links require a running game server on the review computer.',''
].join('\r\n'));
