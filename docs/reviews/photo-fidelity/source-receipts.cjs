// A second, line-ending-independent fingerprint bridges Windows build
// receipts and the final Git tree. The existing graphics-source receipt
// remains the authority for the files submitted to a particular build.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const repo=path.resolve(__dirname,'../../..'),dirs=['app','components','lib','stores'];
const opts={cwd:repo,maxBuffer:128*1024*1024,windowsHide:true};
const shots=/\.(?:js|jsx|mjs|json)$/;
const sha=(files)=>{
 const h=crypto.createHash('sha256');
 for(const [name,b] of files.sort(([a],[b])=>a<b?-1:a>b?1:0))
  h.update(name+'\0').update(b.toString('utf8').replace(/\r\n/g,'\n')).update('\0');
 return {files:files.length,sha256:h.digest('hex')};
};
function tree(rev){
 const manifest=cp.execFileSync('git',['ls-tree','-r','--full-tree','-z',rev,'--',...dirs],opts).toString('utf8').split('\0').filter(Boolean)
  .map(row=>{const t=row.indexOf('\t');return [row.slice(t+1),row.slice(0,t).split(' ')[2]];}).filter(([name])=>shots.test(name));
 const stream=cp.execFileSync('git',['cat-file','--batch'],{...opts,input:manifest.map(r=>r[1]+'\n').join('')});
 let i=0;return sha(manifest.map(([name,oid])=>{
  const end=stream.indexOf(10,i),[id,type,size]=stream.toString('ascii',i,end).split(' ');
  if(id!==oid||type!=='blob')throw Error('Missing Git object for '+name);
  i=end+1;const bytes=stream.subarray(i,i+Number(size));i+=Number(size)+1;return [name,bytes];
 }));
}
function work(){
 const files=[];function walk(dir){for(const entry of fs.readdirSync(path.join(repo,dir),{withFileTypes:true})){
  const f=dir+'/'+entry.name;if(entry.isDirectory())walk(f);else if(shots.test(f))files.push([f,fs.readFileSync(path.join(repo,f))]);
 }}for(const d of dirs)walk(d);return sha(files);
}
const records={};for(const rev of process.argv.slice(2))records[rev]=rev==='WORKTREE'?work():tree(rev);
console.log(JSON.stringify(records,null,2));
