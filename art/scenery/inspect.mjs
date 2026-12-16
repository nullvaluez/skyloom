// Build an offline Three.js review sheet for the two editable Blender kits.
// The game never requests this viewer or the inspection GLBs.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import * as architecture from '../../lib/fly/toy-world/worker/sat-buildings/urban-meshes.mjs';
import * as world from '../../lib/fly/scenery-meshes.mjs';
const require=createRequire(import.meta.url);
const root = new URL('../../.graphics-review/asset-pass/',import.meta.url);
mkdirSync(root,{recursive:true});
const source = readFileSync(require.resolve('three'),'utf8');
const license = readFileSync(new URL('../../node_modules/three/LICENSE',import.meta.url),'utf8');
const html=readFileSync(new URL('inspector.html',import.meta.url),'utf8');
const payload = JSON.stringify({architecture,world});
writeFileSync(new URL('index.html',root),html.replace('/* three */',()=> '/* '+license+' */\nconst exports={};\n'+source.replaceAll('</script','<\\/script')).replace('/* mesh data */',()=>payload));
