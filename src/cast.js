import * as T from 'three';

// These are the native identifiers emitted by the web simulation.
export const foeNames = [null, 'Age70', 'Age80', 'Guardian', 'Skybird', 'Sensei',
  'HuntFang', 'Veteran', 'LightChimera', 'Knight', 'Marshal', 'NightDeity',
  'YoungAldren', 'Age99', 'SpiritWolf', 'SpiritCrane', 'SpiritStag', 'SpiritLeopard',
  'Kohaku', 'WindDragon', 'EarthDragon', 'FireDragon', 'Isogane'];

export function fighterPose(state, i = 0) {
  const free = !i && state[122];
  return {
    x:state[i], z:state[i+1],
    y:i ? state[153] ?? state[71] : state[81]+state[82],
    ground:i ? state[153] ?? state[71] : state[81],
    yaw:Math.atan2(free ? state[120] : state[i+2], free ? state[121] : state[i+3]),
    first:state[i+8], second:state[i+9], t:state[i+10], u:state[i+11], blend:state[i+12],
    time:state[138],glide:!i && !!state[151],rise:i?0:state[83],
    attack:state[i+5]>=0?Math.sin(sat(state[i+6])*Math.PI):0,
    flash:state[i+7]/.14, warning:!!i && state[43]>=0 ? state[109] ? .28 : .09 : 0
  };
}

const sat = n => Math.min(1,Math.max(0,n));
const loop = n => n - Math.floor(n);
const axis = [0,2,1];
const linear = Array.from({length:256},(_,i)=>new T.Color().setRGB(i/255,0,0,T.SRGBColorSpace).r);
const hero = age => age===12 || age===20 || age===40;
const strike = a => (a>=5 && a<=12) || (a>=24 && a<=27);

async function decode(name, bytes) {
  if (bytes[0]===31 && bytes[1]===139) {
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const data = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u32 = j=>data.getUint32(j,true);
  const u16 = j=>data.getUint16(j,true);
  const n=u32(4), indexCount=u32(8), bones=u16(12), clips=u16(14), frames=u16(16);
  const age=u16(18), scale=data.getFloat32(20,true), count=clips*frames;
  const stride=bones*12;
  if (u32(0)!==0x32574345 || !bones || !count || !n || indexCount%3 ||
      48+n*15+indexCount*2+stride*(4+count*2)!==bytes.length) {
    throw new Error('Invalid character data for '+name);
  }
  let at=24;
  function f32() { const n=data.getFloat32(at,true); at+=4; return n; }
  // Delta planes are modulo 65536. For motion the planes hold acceleration.
  function read(length, out, start, step, bias, scale, motion=false) {
    let v=0,d=0;
    for (let j=0;j<length;j++,start+=step) {
      const value=bytes[at+j] | (bytes[at+j+length]<<8);
      d=((motion ? d : 0)+value)&65535;
      v=(v+d)&65535;
      out[start]=bias+scale*(motion ? v<<16>>16 : v);
    }
    at+=2*length;
  }
  const pos=new Float32Array(n*3), normal=new Int8Array(n*3), colors=new Float32Array(n*3);
  const joints=new Uint8Array(n*4), weights=new Uint8Array(n*4);
  for (const k of axis) read(n,pos,k,3,f32(),f32());
  for (const k of axis) for (let j=k;j<n*3;j+=3) normal[j]=bytes[at++];
  for (let k=0;k<3;k++) for (let j=k;j<n*3;j+=3) colors[j]=linear[bytes[at++]];
  for (let k=0;k<2;k++) for (let j=k;j<n*4;j+=4) joints[j]=bytes[at++];
  for (let j=0;j<n*4;j+=4) {
    weights[j+1]=bytes[at++];
    weights[j]=255-weights[j+1];
  }
  const index=new Uint16Array(indexCount);
  read(indexCount,index,0,1,0,1);
  // Changing from lateral/forward/up to Three's Y-up frame flips winding.
  for (let j=0;j<indexCount;j+=3) {
    const b=index[j+1];index[j+1]=index[j+2];index[j+2]=b;
  }
  const anim=new Float32Array(count*stride);
  for(let k=0;k<stride;k++) read(count,anim,k,stride,0,f32(),true);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(pos,3));
  geometry.setAttribute('normal',new T.BufferAttribute(normal,3,true));
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  geometry.setAttribute('skinIndex',new T.BufferAttribute(joints,4));
  geometry.setAttribute('skinWeight',new T.BufferAttribute(weights,4,true));
  geometry.setIndex(new T.BufferAttribute(index,1));
  geometry.computeBoundingBox();
  const box=geometry.boundingBox, size=box.getSize(new T.Vector3());
  return {name,geometry,anim,bones,clips,frames,age,scale,stride,size};
}

function loops(asset,clip) {
  if (!asset.age) {
    if (asset.clips===15) return clip<2 || (clip>=6 && clip<=9) || clip===14;
    if (asset.clips===9) return clip<2 || clip===7;
    if (asset.clips===8) return clip<2 || clip===4;
    if (asset.clips===6) return clip<2;
  }
  return clip<5 || (clip>=15 && clip<=18);
}
function span(a,b) {
  if (b>=28 && b<=31) return .026;
  if (b===13 || b===32) return .027;
  if (strike(b)) return [5,7,24,26].includes(b) ? .034 : .046;
  if (b===33 || b===4) return .043;
  if (strike(a)) return .064;
  return b===14 ? .055 : .095;
}
function sample(asset,pose,id,t,w) {
  if (w<=0) return;
  const {frames,clips,stride,anim}=asset;
  if (id<0 || id>=clips) id=clips>3 ? 3 : 0;
  const repeat=loops(asset,id);
  const f=repeat ? loop(t)*frames : Math.min(sat(t)*frames,frames-1);
  const k=Math.floor(f), offset=(id*frames+k)*stride;
  const next= k+1<frames ? offset+stride : repeat ? id*frames*stride : offset;
  const x=(f-k)*w, y=w-x;
  for(let j=0;j<stride;j++) pose[j]+=y*anim[offset+j]+x*anim[next+j];
}

// HeroPose::Rig uses the authored leg hierarchy and the continuous stride
// clock to keep feet planted while moving between a walk and a sprint.
function gait(game,slot,a,b,t,u,blend,alpha,dt) {
  const {age,scale,frames,anim}=slot.asset;
  const mem=new Float32Array(game.memory.buffer,game.heroPoseBuffer(),1440);
  function put(id,phase,at) {
    const f=loop(phase)*frames, k=Math.floor(f);
    const i=(id*frames+k)*240, j=(id*frames+(k+1)%frames)*240;
    mem.set(anim.subarray(i,i+240),at);mem.set(anim.subarray(j,j+240),at+240);
    return f-k;
  }
  const fa=put(a,t,0), fb=put(b,u,480);
  mem.set(slot.previous,960);
  game.sampleHeroPose(age,scale,fa,fb,blend,alpha,dt);
  slot.pose.set(mem.subarray(1200,1440));
}

function placePose(slot,p,game) {
  const {asset,pose,previous,skeleton}=slot;
  const {first:a=0,second:b=a,t=0,u=t,blend=0,dt=0}=p;
  const active=hero(asset.age);
  if (slot.last!==-1 && dt>0 && (a!==slot.last || b!==slot.second || (strike(a) && slot.phase>t+.25))) {
    previous.set(pose);
    slot.duration=active || asset.clips>=32 ? span(slot.last,a) : asset.clips===15 ? .073 : .043;
    slot.left=slot.duration;
  }
  slot.last=a;slot.second=b;slot.phase=t;
  let alpha=1;
  if (dt<=0) slot.left=0;
  if (slot.left>0) {
    slot.left=Math.max(0,slot.left-dt);
    const x=1-slot.left/slot.duration;alpha=x*x*(3-2*x);
  }
  if (p.palette) pose.set(p.palette.subarray(0,pose.length));
  else if (active && game?.sampleHeroPose && a>=0 && a<=2 && b>=0 && b<=2) {
    gait(game,slot,a,b,t,u,blend,alpha,dt);
    slot.gait=true;
  } else {
    if (slot.gait) {game?.resetHeroPose?.();slot.gait=false;}
    pose.fill(0);
    sample(asset,pose,a,t,1-blend);
    sample(asset,pose,b,u,blend);
    if(alpha<1) for (let j=0;j<pose.length;j++) pose[j]=previous[j]+(pose[j]-previous[j])*alpha;
  }
  // Native matrices are already inverse-bind corrected. A detached skeleton
  // lets instances share all vertex buffers, including their ink hulls.
  for (let k=0,j=0;k<asset.bones;k++,j+=12) {
    skeleton.bones[k].matrixWorld.set(
      pose[j],pose[j+2],pose[j+1],pose[j+3],
      pose[j+8],pose[j+10],pose[j+9],pose[j+11],
      pose[j+4],pose[j+6],pose[j+5],pose[j+7],
      0,0,0,1);
  }
}

function paint() {
  const material=new T.MeshLambertMaterial({vertexColors:true});
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>',`#include <shadowmap_pars_fragment>
        #include <shadowmask_pars_fragment>`)
      .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',`
        float key=.5;
        #if NUM_DIR_LIGHTS > 0
          key=dot(normal,normalize(directionalLights[0].direction));
        #endif
        float light=key*step(.48,getShadowMask());
        float aa=clamp(.65*fwidth(light),.006,.17);
        vec3 tone=mix(vec3(.39,.43,.59),vec3(.79,.81,.9),smoothstep(.085-aa,.085+aa,light));
        tone=mix(tone,vec3(1.26,1.14,1.04),smoothstep(.56-aa,.56+aa,light));
        float rim=1.-smoothstep(.04,.31,max(dot(normal,normalize(vViewPosition)),0.));
        vec3 outgoingLight=diffuseColor.rgb*tone+totalEmissiveRadiance
          +vec3(.18,.09,.04)*rim*smoothstep(-.14,.42,light);
      `);
  };
  return material;
}

function ink() {
  const material=new T.MeshBasicMaterial({side:T.BackSide,color:0x20172a,toneMapped:false});
  material.onBeforeCompile=shader=>{
    // Shift only the rear faces away from the silhouette. Use the skinned
    // normal before FLIP_SIDED so the width follows the posed character.
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec3 n=normalMatrix*objectNormal;
      vec2 dir=vec2(projectionMatrix[0][0]*n.x, projectionMatrix[1][1]*n.y);
      gl_Position.xy+=dir/max(length(n),.001)*min(.57,.00125*gl_Position.w);
      gl_Position.z+=.00010*gl_Position.w;
    `);
  };
  return material;
}

// Render the original HeroSilk and FatherSilk triangle streams in their
// local sockets. Only the two bias-cut scarf tails change shape each frame.
function flutter(slot,p,game) {
  const {root,asset,skeleton}=slot;
  if (!game?.cloth || !(hero(asset.age) || asset.name==='Father')) return;
  const {dt=0,yaw=0,rise=0,attack=0}=p;
  const speed=slot.ready && dt>0 ? Math.hypot(root.position.x-slot.x,root.position.z-slot.z)/dt : 0;
  const turn=slot.ready && dt>0 ? Math.sin(slot.yaw-yaw)/(.15+4*dt) : 0;
  slot.x=root.position.x;slot.z=root.position.z;slot.yaw=yaw;slot.ready=true;
  const at=game.cloth(asset.age,dt,p.time??0,speed,turn,rise,slot.spread,attack);
  const bytes=new Float32Array(game.memory.buffer,at,1+4096*4);
  const count=bytes[0];
  if (!slot.scarf) {
    const geo=new T.BufferGeometry();
    for(const key of ['position','color']) geo.setAttribute(key,new T.BufferAttribute(new Float32Array(3*count),3).setUsage(T.DynamicDrawUsage));
    const cloth=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
    cloth.matrixAutoUpdate=false;cloth.frustumCulled=false;
    root.add(cloth);slot.scarf=cloth;
  }
  const {position,color}=slot.scarf.geometry.attributes;
  for(let n=0,j=1;n<count*3;n+=3,j+=4){
    position.array[n]=bytes[j];position.array[n+1]=bytes[j+1];position.array[n+2]=bytes[j+2];
    const c=bytes[j+3];
    color.array[n]=linear[c>>16];color.array[n+1]=linear[(c>>8)&255];color.array[n+2]=linear[c&255];
  }
  position.needsUpdate=color.needsUpdate=true;
  slot.scarf.matrix.copy(skeleton.bones[asset.name==='Father'?6:2].matrixWorld);
  slot.scarf.matrixWorldNeedsUpdate=true;
}

function blobGeometry() {
  const g=new T.PlaneGeometry(1,1);
  g.rotateX(-Math.PI/2);
  return g;
}

function contactShadow(geometry) {
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{opacity:{value:.44}},
    vertexShader:`varying vec2 p;
      void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float opacity;
      void main(){gl_FragColor=vec4(.055,.032,.069,opacity*pow(max(0.,1.-dot(p,p)),2.));}`
  });
  return new T.Mesh(geometry,mat);
}

async function getBytes(url) {
  const res=await fetch(url);
  if (!res.ok) throw new Error('Cannot load '+url+' ('+res.status+')');
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * Coordinates and scale are in world centimetres and yaw in radians.
 * The low-level "show" accepts optional overrides for tint, flash, ground
 * height, shadow, shadowSize, warning and raw skinning palette.
 */
export function createCast(scene,{game,base='./cast/',load=getBytes,outline=true,cacheSize=10,onError=console.error}={}) {
  const sources=new Map(), slots=new Map(), queued=new Map();
  const border=ink(), shadowGeometry=blobGeometry();
  let disposed=false;
  function collect() {
    if (sources.size<=cacheSize) return;
    for(const [name,source] of sources) {
      if (sources.size<=cacheSize) break;
      if ([...slots.values()].some(slot=>slot.name===name)) continue;
      source.geometry.dispose();
      sources.delete(name);
    }
  }
  async function ensure(name) {
    if (!name || disposed) return;
    if (sources.has(name)) return sources.get(name);
    if (queued.has(name)) return queued.get(name);
    const promise=(async()=>{
      const bytes=await load(base+name+'.bin',name);
      if (disposed) return;
      const asset=await decode(name,bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
      if (disposed) {asset.geometry.dispose();return;}
      sources.set(name,asset);
      return asset;
    })();
    queued.set(name,promise);
    try {return await promise;} finally {queued.delete(name);}
  }
  function release(slot) {
    if (!slot.asset) return;
    if (slot.gait) {game?.resetHeroPose?.();slot.gait=false;}
    if (slot.wings) {remove(slot.wings);slot.wings=null;}
    if (slot.scarf) {
      slot.scarf.geometry.dispose();slot.scarf.material.dispose();
      slot.scarf.removeFromParent();slot.scarf=null;
    }
    slot.skeleton.dispose();slot.body.material.dispose();slot.patch.material.dispose();
    slot.root.remove(slot.body,slot.patch);
    slot.asset=slot.skeleton=slot.body=slot.patch=slot.pose=slot.previous=null;
  }
  function attach(slot,asset) {
    slot.asset=asset;slot.pose=new Float32Array(asset.stride);slot.previous=slot.pose.slice();
    slot.last=-1;slot.left=0;slot.spread=0;slot.ready=false;
    slot.skeleton=new T.Skeleton(Array.from({length:asset.bones},()=>new T.Bone()));
    function rig(mat) {
      const mesh=new T.SkinnedMesh(asset.geometry,mat);
      mesh.bindMode=T.DetachedBindMode;
      mesh.bind(slot.skeleton,new T.Matrix4());
      mesh.frustumCulled=false;
      mesh.boundingSphere=new T.Sphere(new T.Vector3(0,90,0),Math.max(240,asset.size.length()));
      return mesh;
    }
    slot.body=rig(paint());slot.body.name=asset.name;slot.body.receiveShadow=slot.body.castShadow=true;
    if (outline) slot.body.add(rig(border));
    slot.patch=contactShadow(shadowGeometry);
    slot.root.add(slot.body,slot.patch);
    slot.root.userData.body=slot.body;
    slot.root.userData.palette=slot.pose;
    slot.root.userData.clips=asset.clips;
    slot.root.userData.scale=asset.scale;
    collect();
  }
  function update(slot,p) {
    const {asset,body,patch}=slot;
    const {flash=0,warning=0,tint=0xffffff,scale=1,y=0,ground=y,shadow=true}=p;
    const large=asset.name==='Age80' || asset.name==='NightDeity' || asset.name==='LightChimera' || asset.name.endsWith('Dragon');
    const size=p.shadowSize ?? (large ? 348 : asset.size.x>235 ? 212 : 140*asset.scale);
    patch.visible=shadow;
    patch.position.y=(ground-y+.85)/scale;
    patch.scale.set(size,1,size*.72);
    patch.material.uniforms.opacity.value=.4/(1+Math.max(0,y-ground)*.013);
    body.castShadow=shadow;
    body.material.color.set(tint);
    body.material.emissive.setRGB(.63*flash+warning,.23*flash+warning*.14,.06*flash+warning*.027);
    placePose(slot,p,game);
    if (hero(asset.age)) {
      const dt=p.dt??0;
      slot.spread=dt>0?sat(slot.spread+dt*(p.glide?4.7:-5.5)):Number(!!p.glide);
      if (slot.spread>0) {
        if (!slot.wings) slot.wings=Symbol('wings');
        const u=sat(slot.spread/.71), mix=sat((u-.59)/.41);
        const wings=show(slot.wings,'Glide',{y:128-3*slot.spread,z:-6+22*slot.spread,
          first:2,t:u*59/60,second:1,u:(p.time??0)*.58,blend:mix*mix*(3-2*mix),shadow:false});
        if (wings.parent!==slot.root) slot.root.add(wings);
      } else if (slot.wings) hide(slot.wings);
    }
    flutter(slot,p,game);
  }
  function show(id,name,p={}) {
    if (!name) return hide(id);
    let slot=slots.get(id);
    if (!slot) {
      const root=new T.Group();
      root.name=String(id);scene.add(root);
      slot={root,name:null};slots.set(id,slot);
    }
    const root=slot.root;
    root.visible=true;
    root.position.set(p.x??0,p.y??0,p.z??0);
    root.rotation.y=p.yaw??0;
    root.scale.setScalar(p.scale??1);
    slot.state=p;
    if (slot.name!==name) {
      release(slot);
      root.userData={};
      slot.name=name;
      if (sources.has(name)) attach(slot,sources.get(name));
      else ensure(name).then(asset=>{
        if (!asset || slot.name!==name || slot.asset || disposed) return;
        attach(slot,asset);update(slot,slot.state);
      }).catch(err=>{
        if (slot.name===name) root.userData.error=err;
        onError(err);
      });
    }
    if(slot.asset) update(slot,p);
    return root;
  }
  function hide(id) {
    const slot=slots.get(id);
    if (slot) slot.root.visible=false;
    return slot?.root;
  }
  function remove(id) {
    const slot=slots.get(id);
    if (!slot) return;
    slot.name=null;release(slot);slot.root.removeFromParent();slots.delete(id);
  }
  function dispose() {
    disposed=true;
    for (const id of slots.keys()) remove(id);
    for(const asset of sources.values()) asset.geometry.dispose();
    sources.clear();border.dispose();shadowGeometry.dispose();
  }
  return {show,hide,remove,dispose,
    preload:names=>Promise.all((typeof names==='string' ? [names] : names).map(ensure)),
    ready:name=>sources.has(name),get:id=>slots.get(id)?.root};
}
