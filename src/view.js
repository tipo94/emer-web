import * as T from 'three';
import {createStage} from './stage.js';
import {createCast,foeNames,fighterPose} from './cast.js';
import {asset} from './media.js';
import {locations,enemies} from './story.js';
const clamp=T.MathUtils.clamp;
const colors=[0xffcc79,0xff682d,0x52d6ff,0xd193ff,0x54f6bd,0xffef91,0xdf9945];
const player=ch=>ch===11?'Father':ch===0?'Age12':'Age20';
const large=id=>[2,3,4,6,8,11,19,20,21,22].includes(id);
export function createView(root,game){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,4,130000);
 const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
 const canvas=renderer.domElement;
 root.replaceChildren(canvas);
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 const key=new T.DirectionalLight(0xffefd7,2.4),fill=new T.HemisphereLight(0xd0e3ff,0x73698d,1.26);
 key.castShadow=true;
 Object.assign(key.shadow.camera,{left:-1140,right:1140,top:1140,bottom:-1140,near:1,far:5300});
 key.shadow.mapSize.set(1536,1536);key.shadow.bias=-.0002;key.shadow.normalBias=.63;
 scene.add(key,key.target,fill);
 const stage=createStage(scene,{load:asset}),cast=createCast(scene,{game,load:asset});
 const effects=makeEffects(scene),aim=new T.Vector3(),eye=camera.position,v=new T.Vector3();
 let yaw=0,pitch=.23,zoom=1,shake=0,mix=0,low=false,slow=0,t=0,lastHit=0,orbit=0,heading=0,arm=0;
 function resize(){
  camera.aspect=innerWidth/innerHeight;camera.fov=camera.aspect<.82?61:camera.aspect<1.25?49:42;camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio,low?1:1.55,Math.sqrt((low?1050000:2500000)/(innerWidth*innerHeight))));
  renderer.setSize(innerWidth,innerHeight);
 }
 resize();addEventListener('resize',resize);
 function look(dx,dy){yaw+=dx;pitch=clamp(pitch+dy,.02,1.02)}
 function pan(amount){zoom=clamp(zoom+amount,.71,1.6)}
 function center(){yaw=0;pitch=.23;zoom=1}
 async function enter(ch){
  center();orbit=t=shake=slow=lastHit=arm=0;
  const list=[player(ch),foeNames[enemies[ch]]];
  if(ch===0)list.push('Age80');
  if(ch===2)list.push('Glide');
  cast.remove('hero');cast.remove('bot');
  await Promise.all([stage.load(locations[ch]),cast.preload(list)]);
  const dark=[1,7,8,9,11,19].includes(ch);
  key.color.set(dark?0xffbe94:0xfff0cc);key.intensity=dark?1.95:2.55;fill.intensity=dark?.92:1.35;
 }
 function project(x,y,z){
  v.set(x,y,z).project(camera);
  return [v.x,v.y,v.z]
 }
 function render(s,dt){
  if(dt>.04)slow++;else slow=Math.max(0,slow-1);
  if(!low&&slow>42){low=true;stage.reduce();key.shadow.mapSize.set(768,768);key.shadow.map?.dispose();key.shadow.map=null;resize()}
  const ch=s[126],id=s[132],fight=!!s[40],big=large(id);
  const a=fighterPose(s),b=fighterPose(s,20);
  if(!dt||s[122])heading=a.yaw;
  else heading+=clamp(Math.atan2(Math.sin(a.yaw-heading),Math.cos(a.yaw-heading)),-dt*17,dt*17);
  const hero=cast.show('hero',player(ch),{...a,yaw:heading,dt});
  const bot=id&&(fight||ch===0)&&s[134]!==15?cast.show('bot',foeNames[id],{...b,dt}):cast.hide('bot');
  if(s[68]>0)hero.userData.body?.material.emissive.setRGB(.22,.11,.04);
  const dist=Math.hypot(s[0]-s[20],s[1]-s[21]);
  if(!dt){mix=+fight;orbit=fight&&ch!==11&&ch!==10?.75:0;lastHit=s[47]}
  const alpha=dt?1-Math.exp(-7*dt):1;
  mix+=((fight?1:0)-mix)*alpha;
  const side=(ch===11||ch===10)?0:.79;
  // Feather the orbit to keep both profiles visible in close combat.
  let desired=side*mix;
  if(fight&&dist<450){
   const rel=Math.atan2(s[20]-s[0],s[1]-s[21])-yaw-desired;
   const angle=Math.atan2(Math.sin(2*rel),Math.cos(2*rel))*.5;
   if(Math.abs(angle)<.78)desired+=angle-(angle>0?.78:-.78);
  }
  orbit+=(desired-orbit)*alpha;
  const angle=yaw+orbit;
  const close=ch===11&&s[150];
  const height=(ch===0?94:119)*(1-mix)+(big?128:91)*mix;
  const w=mix*.5;
  const cx=a.x+(b.x-a.x)*w,cz=a.z+(b.z-a.z)*w;
  const cy=a.y+height+(b.y-a.y)*w-.23*s[82]*(1-mix);
  const damp=!dt||aim.distanceToSquared(v.set(cx,cy,cz))>240000?1:1-Math.exp(-dt*17);
  aim.x+=(cx-aim.x)*damp;aim.y+=(cy-aim.y)*damp;aim.z+=(cz-aim.z)*damp;
  const floor=(ch===0?387:455)*(1-mix)+(close?322:big?580:413)*mix;
  const reach=floor+mix*Math.max(0,dist-165)*.67+(s[85]>=0?58:0)+s[82]*.44;
  const fit=(mix*dist+(big?264:135))/(Math.tan(camera.fov*Math.PI/360)*camera.aspect*1.72);
  arm+=(Math.max(reach*zoom,fit)-arm)*damp;
  const tilt=pitch+mix*(close?-.085:.076)+(s[156]?.125:0);
  eye.set(-Math.sin(angle)*Math.cos(tilt),Math.sin(tilt),Math.cos(angle)*Math.cos(tilt)).multiplyScalar(arm).add(aim);
  stage.camera(aim,eye);
  const limit=game.cameraLimit(aim.x,aim.z,aim.y,eye.x-aim.x,eye.z-aim.z,eye.y-aim.y);
  if(limit<1){eye.lerp(aim,1-limit);eye.y+=200*(1-limit)}
  if(s[47]!==lastHit){shake=s[50]>12?9:4;lastHit=s[47]}
  eye.x+=shake*(Math.random()-.5);eye.y+=shake*(Math.random()-.5);shake*=Math.exp(-dt*21);
  camera.lookAt(aim);
  key.position.set(aim.x-1110,aim.y+1830,aim.z+860);key.target.position.copy(aim);
  t+=dt;
  stage.update(camera,aim,t,s);
  effects(s,dt,hero,t);
  renderer.render(scene,camera);
  return angle;
 }
 return {enter,render,project,look,pan,center,canvas,renderer};
}
function makeEffects(scene){
 const group=new T.Group();scene.add(group);
 function item(geo,color,opacity,additive=false){
  const m=new T.Mesh(geo,new T.MeshBasicMaterial({color,opacity,transparent:true,side:T.DoubleSide,depthWrite:false,blending:additive?T.AdditiveBlending:T.NormalBlending}));
  m.rotation.x=-Math.PI*.5;m.visible=false;group.add(m);return m
 }
 const wheel=new T.RingGeometry(.968,1,84),disk=new T.CircleGeometry(1,72),strip=new T.PlaneGeometry(1,1);
 const rings=Array.from({length:7},()=>[item(wheel,0xff622b,.92),item(disk,0xea3115,.15),item(wheel,0xffd07b,.7)]);
 const lanes=[item(strip,0xff381c,.4),item(strip,0xff381c,.4)];
 const bolts=Array.from({length:7},()=>item(new T.OctahedronGeometry(1),0xff8a30,1,true));
 const arc=item(new T.RingGeometry(.87,1,45,1,.05,2.34),0xffaf34,.5,true);
 const pulse=item(wheel,0xd8ffaf,.72,true),guard=item(new T.SphereGeometry(86,24,16),0x6ccfff,.13,true);
 const sparks=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending}),92);
 sparks.frustumCulled=false;scene.add(sparks);
 const dummy=new T.Object3D(),color=new T.Color(),origin=new T.Vector3();
 let age=9,serial=0,intensity=0;
 return function update(s,dt,hero,t){
  for(const child of group.children)child.visible=false;
  const type=s[156],n=s[159],radius=Math.max(1,s[158]),progress=s[157],y=s[81]+5;
  for(let i=0;i<n;i++){
   const x=s[160+i*2],z=s[161+i*2];
   if(type===1||type===4){
    const dx=s[162]-x,dz=s[163]-z;
    for(let j=0;j<(type===1?1:2);j++){
     const lane=lanes[j];lane.visible=true;
     lane.position.set(type===1?x+dx/2:x,y,type===1?z+dz/2:z);
     lane.scale.set(radius*2,type===1?Math.hypot(dx,dz):2900,1);
     lane.rotation.order='YXZ';lane.rotation.y=type===1?Math.atan2(dx,dz):j*Math.PI/2;
     lane.material.opacity=.26+.45*progress;
    }break
   }
   if(type===6){const b=bolts[i];b.visible=true;b.position.set(x,y+76,z);b.scale.setScalar(radius*.75);b.rotation.y=t*4}
   const [outline,area,charge]=rings[i];
   for(const ring of rings[i]){
    ring.visible=true;ring.position.set(x,y+i*.25,z);ring.scale.setScalar(radius);
    ring.material.color.set(type===5?0x5dffc9:ring===charge?0xffcf76:0xff4526)
   }
   area.material.opacity=type===2?.018:.09+.19*progress;charge.scale.setScalar(radius*progress);
  }
  if(s[154]){pulse.visible=true;pulse.scale.setScalar(145*(1-s[154]*.8));pulse.position.set(s[0],y,s[1])}
  if(s[13]){guard.visible=true;guard.position.set(s[0],s[81]+s[82]+85,s[1])}
  const move=s[5],phase=s[6];
  if(move>=0&&phase>.12&&phase<.73){
   arc.visible=true;arc.position.copy(hero.position);arc.position.y+=move<2?107:83;
   arc.scale.setScalar(s[126]===11?173:move>=4?151:107);
   arc.rotation.set(-1.6+.44*Math.sin(move*6.92),0,hero.rotation.y-2.22+phase*3.1);
   arc.material.color.set(colors[s[130]]);arc.material.opacity=.61*Math.sin((phase-.12)*5.11);
  }
  if(!dt){serial=s[47];age=10}
  if(s[47]!==serial){
   serial=s[47];age=0;origin.set(s[51],s[77]+95,s[52]);intensity=s[50]>12?1.5:1;
  }
  age+=dt;
  let count=0;
  function particle(x,y,z,a,r,gold){
   dummy.position.set(x,y,z);dummy.scale.set(r,r*3.8,r);dummy.rotation.set(.5*a,a,1.7*a);dummy.updateMatrix();
   sparks.setMatrixAt(count,dummy.matrix);sparks.setColorAt(count++,color.set(gold));
  }
  if(age<.36)for(let i=0;i<41;i++){
   const a=i*2.3999,r=(46+i%8*18)*intensity*Math.sqrt(age*3);
   particle(origin.x+Math.sin(a)*r,origin.y+Math.cos(a*4)*r-570*age*age,origin.z+Math.cos(a)*r,a,3.2*(1-age/.36),i%3?0xffbb4e:0xfff0b4)
  }
  if(s[130]&&hero.userData.palette){
   const p=hero.userData.palette;
   for(const bone of [6,14]){
    const k=bone*12,f=(i)=>p[k+i+3]+(p[k+i]*(bone===6?-30:30)+p[k+i+1]*5+p[k+i+2]*76);
    dummy.position.set(f(0),f(8),f(4)).applyQuaternion(hero.quaternion).add(hero.position);
    const {x,y,z}=dummy.position;
    for(let j=0;j<14;j++){const a=j*2.4+t*3.4,q=(j*.618+t*1.98)%1;particle(x+Math.sin(a)*8,y+q*28,z+Math.cos(a)*8,a,2.7*(1-q),colors[s[130]])}
   }
  }
  sparks.count=count;sparks.instanceMatrix.needsUpdate=true;
  if(sparks.instanceColor)sparks.instanceColor.needsUpdate=true;
 }
}
