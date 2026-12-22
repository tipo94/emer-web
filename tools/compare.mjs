import {simulation} from '../src/sim.js';
import fs from 'node:fs';
const env={sinf:Math.sin,cosf:Math.cos,atan2f:Math.atan2,powf:Math.pow,fmodf:(x,y)=>x%y,sqrtf:Math.sqrt};
const game=simulation(env), wasm=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(process.argv[2])),{env}).exports;
function call(key,...args){ game[key](...args);wasm[key](...args) }
let total=0;
for(let ch=0;ch<Number(process.argv[3]||21);ch++){
 call('startChapter',ch,1,0,0);
 for(let i=0;i<1800;i++){
  const inp=[1/60,Math.sin(i/110)*.29,-.9,1,+(i%200>165),+(i%105<30)];
  if(i%18===0)call('pressKey',i/18%4);
  if(i%105===0)call('leap');
  if(i%270===155)call('evade',.3,-1);
  if(i%308===252)call('heal');
  let a=new Float32Array(game.memory.buffer,game.advance(...inp),192),b=new Float32Array(wasm.memory.buffer,wasm.advance(...inp),192);
  if(i===0)console.log(ch,'start',a[126],a[132],a[0],a[1],a[20],a[21],a[4],a[24],a[40],a[75]);
  for(let j=0;j<a.length;j++)if(!Number.isFinite(a[j])||a[j]!==b[j])throw Error([ch,i,j,a[j],b[j]])
  if(a[125])call('retry');
  total++;
 }
}
console.log(total,'simulation ticks match');
