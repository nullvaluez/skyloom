// Offline instrumenter for a diagnostic-only pass in the real scene. Never
// load this program for review pictures or performance measurement. The RGB
// channels are linear, per-ray observations. A keeps the ordinary cloud T.
const fs=require('node:fs'),crypto=require('node:crypto');
const [input,output]=process.argv.slice(2);
if(!input||!output)throw Error('Expected the unmodified assembled march and diagnostic output path');
function once(src,needle,next){if(src.split(needle).length!==2)throw Error(needle);return src.replace(needle,next);}
let s=fs.readFileSync(input,'utf8');
const max=s.includes('photoLimit=uCinema')?'photoLimit':'steps';
const start='float trans=1.,photoMoment=0.;';
s=once(s,start,start+'float photoProbeCount=0.,photoProbeM=0.;');
const pos='  vec3 p=metric(eye+ray*t);';s=once(s,pos,'  photoProbeCount=float(i)+1.;photoProbeM=t*metricRay;\n'+pos);
const final=' gl_FragColor=vec4(livOL,1.-livOA);';
s=once(s,' if(uCinema>.5&&trans<.9999)', ' float photoWaterT=trans;\n if(uCinema>.5&&trans<.9999)');
s=once(s,final,` gl_FragColor=vec4(photoProbeCount/${max},1.-photoWaterT,photoProbeM/rangeM,1.-livOA);`);
fs.writeFileSync(output,s);console.log(crypto.createHash('sha256').update(s).digest('hex'),output);
