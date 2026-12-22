import * as T from 'three';

// Static mesh batches contain a model-space position, octahedral normal,
// artist RGB and delta-coded indices. Coordinates are already in Dojo cm.
const HARD=0, LEAVES=1, PAINT=2, GLOW=3, SKY=4, WATER=5, WOOD=6, PRACTICE=8, GEAR=16;
const palette={
 // sky haze, density, far scenery in cm, floating pigment, drift speed
 maple:   [0x4e546b,.000132, 8000,0xff653b,-46],
 dojo:    [0xf8d9ae,.000067,14500,0xe56435, 44],
 ashwood: [0xd6c6a9,.000211, 8250,0xff9a32, 54],
 depths:  [0x223447,.000439, 4480,0x68f7ef,-15],
 witch:   [0x22334b,.000310, 5600,0x7affdc,-21],
 mountain:[0xd6e5eb,.000083,20200,0xfffbef, 47],
 kiri:    [0xe3cfaa,.000172, 8900,0xffb345, 43],
 castle:  [0xab8b89,.000080,21000,0xff673a, 44],
 sky:     [0xc1dbef,.000079,21700,0xffe6f4, 33],
 gloom:   [0x462e43,.000251, 7200,0xff985b,-55],
 final:   [0x4d374c,.000086,17200,0xff7532,-73],
 ayame:   [0xc9d2cd,.000077,22000,0xffddd9, 41],
 fox:     [0x60959a,.000281, 6300,0x94ffff,-17],
 wind:    [0xc0dfec,.000062,27300,0xf5fffc, 22],
 island:  [0xacd3cb,.000108,14500,0xffbb39, 38],
 caldera: [0xa44936,.000181,10000,0xff8421,-89],
 pond:    [0x608c9b,.000160, 9660,0xa2e7fa,-23],
};
const linear=Float32Array.from({length:256},(_,i)=>new T.Color().setRGB(i/255,0,0,T.SRGBColorSpace).r);
const isPaint=kind=>kind===PAINT||kind===SKY||kind===GLOW;
async function request(path,signal){
 const response=await fetch(path,{signal});
 if(!response.ok)throw Error('Could not load '+path+' ('+response.status+')');
 return response.arrayBuffer();
}
async function unpack(buf){
 const data=new Uint8Array(buf);
 if(data[0]===69)return data;
 if(typeof DecompressionStream==='undefined')throw Error('Open Ember in a recent browser with gzip support.');
 const stream=new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Keep distant crowns and timber silhouettes while dropping the fine
// grass, branch tips and carved trim that would cover less than a pixel.
function detailBands(positions,indices,kind){
 if(kind!==LEAVES && kind!==WOOD || indices.length<360)return null;
 const n=indices.length, classes=new Uint8Array(n/3), ends=[0,0,0,0];
 for(let i=0;i<n;i+=3){
   const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2];
   const u=positions[b]-positions[a],v=positions[b+1]-positions[a+1],w=positions[b+2]-positions[a+2];
   const x=positions[c]-positions[a],y=positions[c+1]-positions[a+1],z=positions[c+2]-positions[a+2];
   const area=(v*z-w*y)**2+(w*x-u*z)**2+(u*y-v*x)**2;
   const band=area<625?3:area<22500?2:area<250000?1:0;
   classes[i/3]=band;ends[band]+=3;
 }
 const next=[0,0,0,0],sorted=new indices.constructor(n);
 for(let i=1;i<4;i++){next[i]=ends[i-1];ends[i]+=ends[i-1];}
 for(let i=0;i<n;i+=3){
   const band=classes[i/3],j=next[band];
   sorted[j]=indices[i];sorted[j+1]=indices[i+1];sorted[j+2]=indices[i+2];
   next[band]+=3;
 }
 indices.set(sorted);
 return ends;
}

function readMeshes(data,materials){
 const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
 let p=0;
 function word(){p+=4;return view.getUint32(p-4,true)}
 function delta(){
   let a=data[p++];
   if(a<128)return (a>>>1)^-(a&1);
   let v=a&127,offset=7;
   do {
     a=data[p++];v|=(a&127)<<offset;offset+=7;
     if(offset>35)throw Error('Invalid stage delta');
   } while(a&128);
   return (v>>>1)^-(v&1);
 }
 if(word()!==0x01534d45)throw Error('Unsupported stage file');
 const count=word(),meshes=[];
 if(count>4096)throw Error('Invalid stage batch count');
 for(let i=0;i<count;++i){
   const kind=word(),n=word(),size=word();
   if(n>2000000||size>6000000||size%3||p+6*n+size>data.length)throw Error('Invalid mesh');
   const geometry=new T.BufferGeometry();
   const positions=new Float32Array(n*3);
   for(let axis=0;axis<3;++axis){
     let at=0;
     for(let j=axis;j<positions.length;j+=3)positions[j]=(at+=delta())*.0625;
   }
   geometry.setAttribute('position',new T.BufferAttribute(positions,3));
   if(!isPaint(kind)){
     const normals=new Int8Array(n*3);
     for(let j=0;j<normals.length;j+=3){
       let x=data[p++]/127.5-1,y=data[p++]/127.5-1,z=1-Math.abs(x)-Math.abs(y);
       const m=Math.max(0,-z);
       x+=x>=0?-m:m;y+=y>=0?-m:m;
       const s=127/Math.sqrt(x*x+y*y+z*z);
       normals[j]=Math.round(x*s);normals[j+1]=Math.round(y*s);normals[j+2]=Math.round(z*s);
     }
     geometry.setAttribute('normal',new T.BufferAttribute(normals,3,true));
   }
   const colors=new Uint16Array(n*3);
   for(let j=0;j<colors.length;j++)colors[j]=Math.round(linear[data[p++]]*65535);
   geometry.setAttribute('color',new T.BufferAttribute(colors,3,true));
   const indices=n>65535?new Uint32Array(size):new Uint16Array(size);
   let k=0;
   for(let j=0;j<size;j++){
     k+=delta();
     if(k<0||k>=n)throw Error('Invalid scenery triangle index');
     indices[j]=k;
   }
   geometry.setIndex(new T.BufferAttribute(indices,1));
   geometry.computeBoundingBox();geometry.computeBoundingSphere();
   const mesh=new T.Mesh(geometry,materials[kind]||materials[WOOD]);
   mesh.userData.kind=kind;
   mesh.userData.bands=detailBands(positions,indices,kind);
   mesh.matrixAutoUpdate=kind>=GEAR;
   mesh.receiveShadow=!isPaint(kind);mesh.castShadow=false;
   if(kind===SKY)mesh.renderOrder=10;
   meshes.push(mesh);
 }
 if(p!==data.length)throw Error('Mesh length does not match stage header');
 return meshes;
}

async function finishes(load,folder,time,mood){
 // R, G, B and A hold the Slate, Cypress, Canopy and Loam value fields.
 const texels=new Uint8Array(await load(folder+'relief.bin'));
 if(texels.length!==512*512*4)throw Error('Invalid relief texture');
 const relief=new T.DataTexture(texels,512,512,T.RGBAFormat);
 relief.wrapS=relief.wrapT=T.RepeatWrapping;
 relief.magFilter=T.LinearFilter;relief.minFilter=T.LinearMipmapLinearFilter;
 relief.generateMipmaps=true;relief.anisotropy=4;relief.needsUpdate=true;
 const table={};
 for(const kind of [HARD,LEAVES,PAINT,GLOW,SKY,WATER,WOOD]){
   const settings={vertexColors:true,side:T.DoubleSide};
   if(isPaint(kind)){
     const m=table[kind]=new T.MeshBasicMaterial({...settings,fog:kind!==SKY});
     if(kind===GLOW)m.color.setScalar(1.75);
     continue;
   }
   const mat=table[kind]=new T.MeshLambertMaterial(settings);
   mat.onBeforeCompile=shader=>{
     shader.uniforms.uGrain={value:relief};
     shader.uniforms.uClock=time;
     shader.uniforms.uMood=mood;
     shader.uniforms.uKind={value:kind};
     const vary='varying vec3 vSetPosition; varying vec3 vSetNormal; uniform float uClock; uniform float uKind;\n';
     shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
       #include <begin_vertex>
       vSetPosition=position; vSetNormal=normal;
       if (uKind==1.0) {
         float sway=sin(position.x*.009+position.z*.003+uClock*1.41)+.55*sin(position.y*.019+uClock*.81);
         transformed.x+=sway*1.45;
         transformed.z+=.47*sway;
       }`);
     shader.fragmentShader=vary+'uniform sampler2D uGrain; uniform vec3 uMood;\n'+shader.fragmentShader
       .replace('#include <color_fragment>',`
         #include <color_fragment>
         vec3 axis=abs(normalize(vSetNormal));
         vec2 uv=axis.y>max(axis.x,axis.z)?vSetPosition.xz:(axis.x>axis.z?vSetPosition.zy:vSetPosition.xy);
         float dist=length(vSetPosition-cameraPosition);
         float detail=1.-smoothstep(750.,3100.,dist);
         vec4 tile=texture2D(uGrain,uv/303.);
         vec4 fleck=texture2D(uGrain,uv/99.+vec2(.19,.42));
         float grain=mix(tile.r,tile.a,.36*axis.y)+.25*(fleck.a-.5);
         if (uKind==6.0) grain=mix(tile.r,tile.g,step(diffuseColor.b*1.37,diffuseColor.r))+.18*(fleck.g-.5);
         if (uKind==1.0) grain=tile.b;
         if (uKind==5.0) grain=.5+.3*sin(uv.y*.14+uClock*3.+tile.r*4.+uv.x*.017);
         diffuseColor.rgb*=1.+(grain-.5)*detail*(uKind==1.0?.65:1.04);`)
       .replace('#include <opaque_fragment>',`
         float gold=smoothstep(.64,.99,diffuseColor.r)*smoothstep(.24,.53,diffuseColor.g);
         outgoingLight=diffuseColor.rgb*(uMood+vec3(.11,.085,.057)*gold)+outgoingLight*.63;
         #include <opaque_fragment>`);
   };
   mat.customProgramCacheKey=()=> 'ember-stage-v1';
 }
 return table;
}

// Shorten the boom against structural faces only. Cache the few large
// triangles that matter to the camera instead of testing every painted leaf.
function obstacles(meshes){
 const cells=new Map();
 const v=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
 const spacing=640;
 for(const mesh of meshes){
   const k=mesh.userData.kind;
   if(![HARD,WOOD,PAINT].includes(k))continue;
   const attr=mesh.geometry.attributes.position, indices=mesh.geometry.index.array;
   for(let i=0;i<indices.length;i+=3){
     const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3,p=attr.array;
     const h=Math.max(p[a+1],p[b+1],p[c+1])-Math.min(p[a+1],p[b+1],p[c+1]);
     if(h<82)continue;
     for(let j=0;j<3;j++)v[j].fromBufferAttribute(attr,indices[i+j]);
     const [q,r,s]=v;
     const w=Math.min(q.x,r.x,s.x),e=Math.max(q.x,r.x,s.x);
     const n=Math.min(q.z,r.z,s.z),d=Math.max(q.z,r.z,s.z);
     if(e-w>2800||d-n>2800||e-w+d-n<40)continue;
     const face=[q.clone(),r.clone(),s.clone()];
     for(let x=Math.floor(w/spacing);x<=Math.floor(e/spacing);x++){
       for(let z=Math.floor(n/spacing);z<=Math.floor(d/spacing);z++){
         const id=x*2048+z;
         if(!cells.has(id))cells.set(id,[]);
         cells.get(id).push(face);
       }
     }
   }
 }
 const ray=new T.Ray(),hit=new T.Vector3();
 return function camera(target,eye){
   ray.origin.copy(target);
   ray.direction.subVectors(eye,target);
   const length=ray.direction.length();
   if(length<40)return;
   ray.direction.multiplyScalar(1/length);
   let nearest=length;
   const left=Math.floor(Math.min(target.x,eye.x)/spacing),right=Math.floor(Math.max(target.x,eye.x)/spacing);
   const top=Math.floor(Math.min(target.z,eye.z)/spacing),bottom=Math.floor(Math.max(target.z,eye.z)/spacing);
   for(let x=left;x<=right;x++)for(let z=top;z<=bottom;z++){
     const bucket=cells.get(x*2048+z);
     if(bucket)for(const [a,b,c] of bucket){
       if(!ray.intersectTriangle(a,b,c,false,hit))continue;
       const d=hit.distanceTo(target);
       if(d>57&&d<nearest)nearest=d;
     }
   }
   if(nearest<length){
     eye.copy(target).addScaledVector(ray.direction,Math.max(52,nearest-29));
     eye.y+=Math.min(310,(length-nearest)*.68);
   }
 };
}

function motes(parent){
 const geometry=new T.PlaneGeometry(1,1);
 const dust=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({
   color:0xffffff,transparent:true,opacity:.77,depthWrite:false,side:T.DoubleSide,
 }),148);
 dust.frustumCulled=false;parent.add(dust);
 const temp=new T.Object3D();
 return function(target,time,theme,reduced){
   const speed=theme[4];
   dust.count=reduced?61:148;
   dust.material.color.set(theme[3]);
   for(let i=0;i<dust.count;i++){
     const x=target.x+((i*121.38+300000-target.x)%2150)-1075;
     const z=target.z+((i*831.18+240000-target.z)%2240)-1120;
     const phase=time+i*17.7;
     temp.position.set(x+Math.sin(phase*.74)*62,target.y-185+((i*313.1-time*speed)%752+752)%752,z+Math.sin(phase*.6)*28);
     temp.rotation.set(i+time*.72,i*.61+time*1.45,i+time*.4);
     const s=i%5===0&&speed>0?6.8:1.3+.32*(i%4);
     temp.scale.set(s*.62,s,1);temp.updateMatrix();dust.setMatrixAt(i,temp.matrix);
   }
   dust.instanceMatrix.needsUpdate=true;
 };
}
function charms(parent){
 const seal=new T.MeshBasicMaterial({color:0xffe486});
 const light=new T.MeshBasicMaterial({color:0xfff8d2});
 const pieces=[[-1830,366,-1910],[-1850,270,-4400],[1980,493,-10890]].map(coords=>{
   const g=new T.Group();g.position.set(...coords);parent.add(g);
   const crystal=new T.Mesh(new T.OctahedronGeometry(20),light);crystal.scale.y=1.55;g.add(crystal);
   const ring=new T.Mesh(new T.TorusGeometry(42,1.8,5,40),seal);g.add(ring);
   const ring2=ring.clone();ring2.scale.setScalar(.81);ring2.rotation.y=1.57;g.add(ring2);
   return g;
 });
 return (time,mask,state)=>{
   for(let i=0;i<pieces.length;i++){
     const piece=pieces[i];
     piece.visible=mask>=0&&!(mask&(1<<i));
     if(piece.visible&&state.length>80)piece.position.y=state[78+i]+268;
     piece.rotation.y=time*1.33+i;
     piece.children[0].position.y=Math.sin(time*2.7)*7;
   }
 };
}
function gears(meshes){
 const moving={};
 for(const mesh of meshes){
   const part=mesh.userData.kind-GEAR;
   if(part<0)continue;
   moving[part]=mesh;
   if(part>=5){
     const dial=part<8;
     const x=part===11?3520:[-580,-308,-36][(part-5)%3];
     const y=part===11?107:dial?520:373;
     const z=part===11?-2168:dial?-4217:-4205;
     mesh.geometry.translate(-x,-y,-z);
     mesh.position.set(x,y,z);
   }
 }
 return state=>{
   const grate=state[140]||0,seal=state[141]||0,door=state[142]||0,bolt=state[143]||0;
   moving[0].position.y=475*grate;
   moving[1].position.y=460*seal;
   moving[2].position.y=515*door;
   moving[3].position.z=257*bolt;
   moving[4].position.z=-257*bolt;
   for(let j=0;j<6;j++)moving[5+j].rotation.z=-(state[144+j]||0)*Math.PI*.5;
   moving[11].rotation.z=grate*Math.PI;
 };
}

export function createStage(scene,{load:fetchAsset=request,folder='stage/'}={}){
 const stage=new T.Group(),effects=new T.Group();scene.add(stage,effects);
 const time={value:0},mood={value:new T.Vector3(.39,.4,.42)};
 const dust=motes(effects),seals=charms(effects);
 let ready=null,active=null,reduced=false,meshes=[],gear=null,testCamera=null,controller=null;
 stage.visible=effects.visible=false;
 function hide(){
   controller?.abort();
   stage.visible=effects.visible=false;
   scene.fog=null;
 }
 function show(id){
   const [color,haze]=palette[id];
   scene.fog=new T.FogExp2(color,haze);scene.background=new T.Color(color);
   stage.visible=effects.visible=true;
   if(id==='depths'||id==='witch')mood.value.set(.31,.38,.48);
   else if(id==='gloom'||id==='final')mood.value.set(.43,.32,.46);
   else mood.value.set(.42,.42,.45);
 }
 async function load(id){
   if(!Object.hasOwn(palette,id))throw Error('Unknown location '+id);
   if(active===id){controller?.abort();show(id);return;}
   controller?.abort();
   const pending=controller=new AbortController();
   ready??=finishes(fetchAsset,folder,time,mood).catch(e=>{ready=null;throw e;});
   const [materials,data]=await Promise.all([ready,fetchAsset(folder+id+'.bin',pending.signal).then(unpack)]);
   if(pending.signal.aborted)return;
   const next=readMeshes(data,materials);
   const camera=obstacles(next);
   const updateGear=id==='depths'?gears(next):null;
   for(const old of meshes)old.geometry.dispose();
   stage.clear();stage.add(...next);
   active=id;meshes=next;gear=updateGear;testCamera=camera;
   show(id);
 }
 function update(cam,target,seconds,state=[]){
   if(!stage.visible)return;
   const theme=palette[active];
   if(cam.far<130000){cam.far=130000;cam.updateProjectionMatrix();}
   time.value=seconds;
   const capped=active==='kiri'&&reduced?4450:active==='ashwood'&&reduced?3600:Infinity;
   const distance=Math.min(capped,theme[2]*(reduced?.72:1));
   if(reduced)scene.fog.density=Math.max(theme[1],1.7/distance);
   for(const mesh of meshes){
     const kind=mesh.userData.kind;
     if(kind===SKY||kind>=GEAR)continue;
     if(kind===PRACTICE){mesh.visible=state[40]===0;continue;}
     const box=mesh.geometry.boundingBox;
     const d=box.distanceToPoint(cam.position);
     const ranges=mesh.userData.bands;
     const budget=d*(reduced?1.8:1)*(kind===LEAVES?1.22:1);
     if(ranges){
       const band=budget>4100?0:budget>2210?1:budget>1150?2:3;
       mesh.geometry.setDrawRange(0,ranges[band]);
     }
     mesh.visible=d<distance&&mesh.geometry.drawRange.count>0;
     // Ashwood already bakes its canopy shadows into the native pigments.
     mesh.castShadow=mesh.visible&&!reduced&&(kind===WOOD||kind===PAINT)&&d<935;
   }
   seals(seconds,active==='ashwood'?(state[62]||0):-1,state);
   gear?.(state);
   dust(target,seconds,theme,reduced);
 }
 return {load,hide,update,
   camera(target,eye){if(stage.visible)testCamera?.(target,eye);},
   reduce(){reduced=true;},
   get id(){return active;}
 };
}
