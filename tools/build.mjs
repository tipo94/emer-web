import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {locations} from '../src/story.js';
import {foeNames} from '../src/cast.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const out=resolve(root,'dist');
async function pack(key,src,files){
 await mkdir(resolve(out,key),{recursive:true});
 for(const name of new Set(files)){
  const bytes=await readFile(resolve(src,name+'.bin'));
  const folder=key==='stage'&&['ashwood','depths','mountain'].includes(name)?'trails':key;
  await mkdir(resolve(out,folder),{recursive:true});
  await writeFile(resolve(out,folder,name+'.js'),'window.emberChunk("'+key+'/'+name+'","'+bytes.toString('base64')+'");\n');
 }
}
if(process.argv[2]&&process.argv[3]){
 await pack('cast',process.argv[2],['Age12','Age20','Father','Glide',...foeNames.filter(Boolean)]);
 await pack('stage',process.argv[3],['relief',...locations]);
}
await build({
 absWorkingDir:root,entryPoints:['src/main.js'],bundle:true,minifyIdentifiers:true,minifySyntax:true,
 plugins:[{name:'iterators',setup(ctx){
  // Untasked's static parser does not recognize yield in class methods.
  ctx.onLoad({filter:/three[.]core[.]js$/}, async ({path})=>({
   contents:(await readFile(path,'utf8')).replace(/\*\[ Symbol.iterator \]\(\) \{([^}]+)\}/g,(_,body)=>
     '[Symbol.iterator](){return [' + Array.from(body.matchAll(/yield (this[.]\w+);/g),m=>m[1]).join(',')+'].values()}')
  }));
 }}],target:'es2020',format:'iife',legalComments:'inline',outfile:'dist/ember.js'
});
