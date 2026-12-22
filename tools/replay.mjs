// node replay.mjs path/to/sim.js
// Run the entire journey and the nine hunts on Easy using only live controls.
// Optional target path can point to static JS or the unconverted WASM build.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
const path=process.argv[2]?pathToFileURL(process.argv[2]):new URL('../src/sim.js',import.meta.url);
const env={sinf:Math.sin,cosf:Math.cos,atan2f:Math.atan2,fmodf:(x,y)=>x%y};
const game=path.pathname.endsWith('.wasm')
  ? new WebAssembly.Instance(new WebAssembly.Module(readFileSync(path)),{env}).exports
  : (await import(path)).simulation(env);
let state,ticks=0;
function advance(x=0,z=0,sprint=0,guard=0,held=0,dt=1/60){
  state=new Float32Array(game.memory.buffer,game.advance(dt,x,z,sprint,guard,held),192);
  assert(state.every(Number.isFinite),'Non-finite simulation value');
  ticks+=dt>0?1:0;
}
function start(id,checkpoint=0,mask=0){
  game.startChapter(id,0,checkpoint,mask);
  advance(0,0,0,0,0,0);
  assert.equal(state[126],id,'Chapter');
  assert.equal(state[127],checkpoint,'Checkpoint');
  assert.equal(state[128],mask,'Progress');
}
function towards(x=state[72],z=state[73]){
  const dx=x-state[0],dz=z-state[1],distance=Math.hypot(dx,dz)||.001;
  return [dx/distance,dz/distance,distance];
}
function fight(frame){
  const [x,z,distance]=towards(state[20],state[21]);
  if(state[4]<55 && state[129])game.heal();
  if(state[174]===3)game.pressKey(0);
  if(state[174]===2)game.evade(1,0);
  const markDistance=Math.hypot(state[0]-state[160],state[1]-state[161]);
  if(state[156]===2 && Math.abs(markDistance-state[158])<175 && !state[84])game.leap();
  if(state[156]===5){
    const [tx,tz,dist]=towards(state[160],state[161]);
    if(dist>state[158]*.65)return advance(tx,tz,1);
  }
  if(state[43]>=0 && state[44]<.18 && state[69]<=0 && state[5]<0)game.evade(-z,x);
  const range=[2,3,6,8,11,14,16,17,18,19,20,21,22].includes(state[132])?288:160;
  if(distance<range && !state[42] && frame%7===0)game.pressKey([0,2,1,3][Math.floor(frame/7)%4]);
  const run=distance>range*.65;
  advance(run?x:0,run?z:0,1,+(state[174]===1));
}
function forest(frame){
  if(state[40]){
    if(state[116] && state[112]>0){
      if(state[112]===2 && state[117]===2)game.evade(1,0);
      return advance(0,0,0,+(state[112]===1 && state[117]===2));
    }
    return fight(frame);
  }
  const [x,z]=towards();
  if(state[88]>0){
    const lip=[1110,3910,0,10635][state[127]];
    if(lip+state[1]<75 && state[84]===0)game.leap();
    if(state[88]===2 && state[84]===1 && state[83]<215)game.leap();
  }
  advance(x,z,1);
}
function cave(wheels){
  let [x,z]=towards();
  switch(state[127]){
    case 1:
      if(state[1]<-2490 && state[1]>-2600 && !state[84])game.leap();
      if(state[1]<-3270 && state[1]>-3500 && !state[84])game.leap();
      break;
    case 2:{
      if(state[150])return advance();
      const i=wheels[0];
      [x,z]=towards([-580,-308,-36][i],-4130);
      if(state[133]===i && game.interact())wheels.shift();
      break;
    }
    case 4:if(state[133]===3)game.interact();break;
  }
  advance(x,z,1);
}
function mountain(){
  const lips=[540,1080,1760,2320,2880,3440,2520,2940,3440,4140,4780,5480,6000,4680,5340,6000,6720,7240,9460,14560];
  let [x,z]=towards();
  const id=state[177];
  let held=0;
  if(state[134]===10 || state[134]===11){x=state[134]===10?-1:1;z=0;game.leap();}
  else if(state[134]===12){held=1;x=0;z=-1;}
  else if(id!==19){
    if(id===2)[x,z]=towards(-548,-1760);
    if(id===9)[x,z]=towards(546,-4140);
    const gap=lips[id]+state[1];
    if(!state[84] && state[85]<0 && gap<100)game.leap();
    if(state[84]===1 && state[83]<200 && state[83]>0 && state[85]<0)game.leap();
  }
  advance(x,z,1,0,held);
}
const saved=[];
for(const chapter of [11,0,1,2,3,4,5,6,7,8,9,12,13,14,15,16,17,18,19,20]){
  start(chapter);
  const wheels=[0,1,1,2,2,2];
  const milestones=new Set();
  if(state[131]>=5)game.equip(5);
  let frame=0;
  for(;frame<120*60 && !state[124] && !state[125];frame++){
    if(!milestones.has(state[127])){
      milestones.add(state[127]);
      saved.push([chapter,state[127],state[128]]);
    }
    if(chapter===0)forest(frame);
    else if(state[40])fight(frame);
    else if(chapter===1)cave(wheels);
    else if(chapter===2)mountain();
    else if(chapter===16){
      const [x,z,d]=towards();
      advance(d>230?x:0,d>230?z:0,1);
    }else throw Error('Unexpected noncombat mode in chapter '+chapter);
  }
  assert.equal(state[124],1,'Chapter '+chapter+' failed at frame '+frame);
  console.log('Finished',chapter,'in',frame,'frames, checkpoints',Array.from(milestones).join(', '));
}
for(const save of saved)start(...save);
start(10);game.option(1,0);advance();assert.equal(state[40],0);
game.option(1,1);game.option(2,1);advance();assert.equal(state[41],1);
start(5);
for(let i=0;i<2400 && !state[125];i++)advance();
assert.equal(state[125],1,'Loss');
game.retry();advance();
assert.equal(state[4],100,'Health on retry');assert.equal(state[125],0);
console.log('Verified 11 story chapters, 9 hunts, dojo, loss, retry,',saved.length,'save states and',ticks,'ticks.');
