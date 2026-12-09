// node docs/reviews/photo-fidelity/tone-gallery.cjs tone-a [sunset,airliner]
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp'),assert=require('node:assert/strict');
const [arm,ids='sunset,airliner']=process.argv.slice(2);assert.match(arm,/^tone-[\w-]+$/);const root=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||'.graphics-review/photo-fidelity');
async function main(){
 const names=['AgX','ACES','Neutral'],width=480,h=270,line=36,overlays=[],receipt={arm,method:'Each row is the same scene-linear half-float framebuffer captured immediately before the production bloom and tone pass. The stock postprocessor displays each curve at identical lighting, exposure, camera, input texels and AA. All native PNGs are ungraded.',rows:{}};
 const label=(txt,w,hh)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hh}"><text x="9" y="25" font-family="Segoe UI,Arial,sans-serif" font-size="18" fill="#20343a">${txt}</text></svg>`);let sections=[];
 names.forEach((n,i)=>overlays.push({input:label(n,width,line),left:i*width,top:0}));
 for(const [i,id] of ids.split(',').entries()){
  const dir=path.join(root,arm,id),m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))),d=m.toneStudy;assert.ok(m.complete&&d);
  assert.ok(names.every(n=>d.settings[n].hdrSHA256===d.info.id));assert.equal(new Set(names.map(n=>d.images[n].sha256)).size,3,'Each stock tone operator must produce a distinguishable native image');
  const top=line+i*(h+line),title=id==='sunset'?'Low sun above the bay':id==='airliner'?'Daylight on the Stratoliner':id;
  overlays.push({input:label(title+' | '+d.info.exposureStops.toFixed(2)+' EV',width*3,line),left:0,top});
  const imgs=[];for(const [j,n] of names.entries()){const f=arm+'/'+id+'/'+n+'.png';overlays.push({input:await sharp(path.join(root,f)).resize(width,h).png().toBuffer(),left:j*width,top:top+line});imgs.push(`<figure><a href="${f}"><img src="${f}" alt="${n} ${title}"></a><figcaption>${n}</figcaption></figure>`);}
  sections.push(`<section><h2>${title}</h2><p>Camera exposure ${d.info.exposureStops.toFixed(3)} EV | HDR peak-channel p99 ${d.info.channelMax.p99.toFixed(3)}. <a href="${arm}/${id}/tone.json">Input and operator receipts</a>.</p><div>${imgs.join('')}</div></section>`);
  receipt.rows[id]={hdr:d.info.id,input:d.info,settings:d.settings,images:d.images};
 }
 const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Same-frame tone comparison | Skyloom</title><style>body{max-width:1640px;margin:35px auto;padding:0 3%;background:#f3f1ed;color:#20333a;font:16px/1.45 system-ui}h1,h2{font-family:Georgia,serif;font-weight:400}h1{font-size:44px;letter-spacing:-.045em}section{border-top:1px solid #bdc8c4;margin-top:32px}section div{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}figure{margin:0}img{width:100%;height:auto;display:block}a{color:#235468}@media(max-width:650px){section div{grid-template-columns:1fr}}</style><main><a href="index.html">Photographic rendering study</a><h1>One HDR frame, three display curves</h1><p>${receipt.method}</p>${sections.join('')}</main></html>`;
 fs.writeFileSync(path.join(root,arm+'.html'),html);fs.writeFileSync(path.join(root,'tone.html'),html);fs.writeFileSync(path.join(root,arm,'comparison.json'),JSON.stringify(receipt,null,2)+'\n');
 const folder=path.join(root,'compare');fs.mkdirSync(folder,{recursive:true});await sharp({create:{width:width*3,height:line+ids.split(',').length*(line+h),channels:3,background:'#ebe9e3'}}).composite(overlays).png().toFile(path.join(folder,arm+'.png'));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
