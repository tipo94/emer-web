// Each mesh lives in a separate classic script. This also lets a downloaded
// game stream its assets directly from disk without starting an HTTP server.
const loads=new Map();
window.emberChunk=(key,encoded)=>{
 const job=loads.get(key);
 if(!job)return;
 const data=atob(encoded), bytes=new Uint8Array(data.length);
 for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i);
 job.resolve(bytes.buffer);
};
export function asset(path){
 const key=path.replace(/^\.\//,'').replace(/\.bin$/,'');
 if(loads.has(key))return loads.get(key).promise;
 const script=document.createElement('script'), job={};
 job.promise=new Promise((resolve,reject)=>{
  job.resolve=resolve;
  const file=['stage/ashwood','stage/depths','stage/mountain'].includes(key)?key.replace('stage/','trails/'):key;
  script.src='./'+file+'.js';
  script.onerror=()=>reject(Error('Missing asset: '+key));
  script.onload=()=>reject(Error('Unreadable asset: '+key));
  document.head.append(script);
 }).finally(()=>{script.remove();loads.delete(key)});
 loads.set(key,job);
 return job.promise;
}
export class Sound {
 constructor(){this.tracks=new Map();this.enabled=true;this.foot=0}
 song(name){
  if(name!==this.track){
   this.music?.pause();this.track=name;
   this.music=new Audio('./audio/'+name+'.mp3');this.music.loop=true;
  }
  this.music.volume=.42;
  if(this.enabled)this.music.play().catch(()=>{});
 }
 pause(){this.music?.pause()}
 play(name,level=.58){
  if(!this.enabled)return;
  if(!this.tracks.has(name))this.tracks.set(name,new Audio('./audio/'+name+'.mp3'));
  const a=this.tracks.get(name);a.volume=level;
  if(!a.paused)a.currentTime=0;
  a.play().catch(()=>{});
 }
 tick(s,dt){
  if(!dt){this.serial=s[47];this.action=-1;this.air=0;this.warn=-1;this.power=s[130];return}
  if(s[5]>=0&&s[5]!==this.action)this.play(s[126]===11?'StrikeKatanaAir':'StrikeSwing');
  if(s[68]>0&&!this.dash)this.play('StrikeDash');
  if(s[43]>=0&&this.warn!==s[43])this.play('StrikeTell',.37);
  if(s[84]>this.air)this.play('ClothLift',.5);
  if(s[84]===0&&this.air)this.play('BodyLand',.4);
  if(s[130]!==this.power&&s[130]&&s[130]<6)this.play('Aura'+['','Fire','Water','Lightning','Wind','Light'][s[130]]);
  if(this.serial!==s[47])this.play(s[106]||s[107]?'StrikeParry':s[48]===8?'StrikeGuard':s[126]===11?'StrikeSteel':s[50]>=15?'StrikeHeavy':'StrikeHit',.84);
  this.foot-=dt;
  if(s[92]>.2&&!s[84]&&s[5]<0&&this.foot<=0){
   this.play([0,2,4,12,13,14,15,16].includes(s[126])?'FootEarth1':'FootStone1',.24);this.foot=s[91]>.5?.24:.36
  }
  this.action=s[5];this.dash=s[68];this.serial=s[47];this.warn=s[43];this.air=s[84];this.power=s[130];
 }
}
