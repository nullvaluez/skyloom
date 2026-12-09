// Place native pixels on a labeled board. No resizing or adjustment of the game views.
// node docs/reviews/reference-lighting/biscayne/detail-crops.cjs [review directory]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),sharp=require('sharp');
sharp.concurrency(1);
const root=path.resolve(process.argv[2]||process.env.FLY_BISCAYNE_REVIEW_DIR||'.graphics-review/biscayne-lighting'),dest=path.join(root,'compare');
const arms=['before','after'],w=560,h=252,gap=8,W=w*2+gap;
const banked=arms.every(a=>fs.existsSync(path.join(root,a,'sunline','still.png')));
const scenes=[
  {id:'airliner',left:640,top:417,title:'Aircraft shade',note:banked?'The belly and nacelle catch more blue skylight.':'The fuselage belly and engine housing are lighter.'},
  {id:'overhead',left:840,top:460,title:'Roof shadows',note:'The diagonal bands clear. Cast shadows remain beside the roof.'},
  {id:'broken',left:475,top:64,title:'Broken clouds',note:banked?'A blue opening is visible beneath a shaded cloud bank.':'A larger opening separates the two cloud crowns.'},
];
const svg=(height,body)=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+height+'"><rect width="100%" height="100%" fill="#172027"/><g font-family="Segoe UI, Arial, sans-serif" fill="#f9f7f2">'+body+'</g></svg>');
const top=50,margin=44;
async function build(items,stem){
 fs.mkdirSync(dest,{recursive:true});
 const panels=[{input:svg(top,'<text x="15" y="34" font-size="27" font-weight="650">Original</text><text x="'+(w+gap+15)+'" y="34" font-size="27" font-weight="650">Review flags on</text>'),left:0,top:0}];
 const rows=[];
 for(const [i,s] of items.entries()){
  const y=top+i*(margin+h),rect={left:s.left,top:s.top,width:w,height:h};
  panels.push({input:svg(margin,'<text x="15" y="29" font-size="21" font-weight="650">'+s.title+'</text><text x="202" y="29" font-size="20" fill="#d2dce1">'+s.note+'</text>'),left:0,top:y});
  const record={scene:s.id,note:s.note,nativeRect:rect,files:[]};
  for(const [j,arm] of arms.entries()){
   const file=path.join(root,arm,s.id,'still.png'),m=JSON.parse(fs.readFileSync(path.join(root,arm,s.id,'manifest.json')));
   assert.ok(m.complete && m.first.buffer[0]===1600&&m.first.buffer[1]===900);
   const input=await sharp(file).extract(rect).png().toBuffer();
   panels.push({input,left:j*(w+gap),top:y+margin});
   record.files.push({arm,path:path.relative(root,file).replaceAll('\\','/'),nativeSha256:m.stillSha256,build:m.build});
  }
  rows.push(record);
 }
 await sharp({create:{width:W,height:top+items.length*(margin+h),channels:3,background:'#172027'}}).composite(panels).png().toFile(path.join(dest,stem+'.png'));
 fs.writeFileSync(path.join(dest,stem+'.json'),JSON.stringify({method:'Identical 1:1 native game rectangles on both sides, without resizing, grading or annotations inside the pixels. Coordinates are measured from the upper left of each 1600 x 900 PNG.',rows},null,2)+'\n');
}
(async()=>{
 await build(scenes,'visible-differences');
 if(banked)await build([{id:'sunline',left:574,top:386,title:'Banked sunset',note:'Warm light gathers around the disk just above the cabin.'}],'sunline-detail');
})().catch(e=>{console.error(e);process.exitCode=1;});
