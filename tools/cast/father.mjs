// Bake the original Samurai mesh and katana with their source movements.
// Only the build step reads FBX. The browser only needs the common rig file.
import * as T from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
const [base,destination]=process.argv.slice(2);
const art=path.join(base,'Art/Introduction');
const json=name=>JSON.parse(fs.readFileSync(path.join(art,name)));
const meta=json('Export/Manifest.json');
const names=json('Reports/Samurai-RigAudit.json').bones;
const tex=execFileSync('ffmpeg',['-v','error','-i',path.join(art,'Supplied/T_Duel_BaseColor.png'),'-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:5e6});
if(tex.length!==1024*1024*3) throw new Error('Duel texture dimensions changed');
// UVs are baked into the vertex palette from the supplied texture.
T.TextureLoader.prototype.load=()=>new T.Texture();
function get(name) {
  const f=fs.readFileSync(path.join(art,'Export',name+'.fbx'));
  const root=new FBXLoader().parse(f.buffer.slice(f.byteOffset,f.byteOffset+f.byteLength),'');
  root.updateMatrixWorld(true);
  return root;
}
const father=get('SK_Samurai').getObjectByName('SK_Samurai');
const blade=get('SM_Katana').getObjectByName('SM_Katana');
if(!names.every((n,i)=>father.skeleton.bones[i].name===n.name)) throw new Error('Samurai hierarchy changed');
const positions=[],indices=[];
function mesh(source,weapon) {
  const {position,normal,uv,skinIndex,skinWeight}=source.geometry.attributes;
  const ids=new Map();
  for(let i=0;i<position.count;i++){
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    const u=Math.min(1023,Math.max(0,Math.floor(uv.getX(i)*1024)));
    const v=Math.min(1023,Math.max(0,Math.floor((1-uv.getY(i))*1024)));
    const px=3*(1024*v+u);
    const colour=[tex[px]/255,tex[px+1]/255,tex[px+2]/255];
    const weights=weapon ? [[1,56],[0,56]] : [0,1,2,3].map(k=>[skinWeight.getComponent(i,k),skinIndex.getComponent(i,k)]).sort((a,b)=>b[0]-a[0]);
    const a=weights[0][1], b=weights[1][1], w=weights[1][0]/Math.max(weights[0][0]+weights[1][0],.001);
    const key=[x,y,z,a,b,w].join('/');
    const nx=normal.getX(i), ny=normal.getY(i), nz=normal.getZ(i);
    let id=ids.get(key);
    if(id===undefined){
      id=positions.length;
      ids.set(key,id);
      // The FBX mesh is rotated half a turn around Z. AGE1 stores the
      // lateral component with the opposite sign, hence the reversed faces.
      positions.push([weapon?-x:x,-y,z,weapon?-nx:nx,-ny,nz,...colour,a,b,w]);
    } else {
      const row=positions[id];
      row[3]+=weapon?-nx:nx;row[4]-=ny;row[5]+=nz;
    }
    indices.push(id);
    if(!weapon && i%3===2) [indices[i],indices[i-1]]=[indices[i-1],indices[i]];
  }
  console.log(source.name, ids.size,'welded vertices');
}
mesh(father,false);
mesh(blade,true);
for(const v of positions){
  const n=Math.hypot(v[3],v[4],v[5]);
  if(n>1e-5) for(let j=3;j<6;j++) v[j]/=n;
}
const bones=57,m=60,k=38;
const bytes=Buffer.alloc(32+48*positions.length+4*indices.length+bones*m*k*48);
bytes.write('AGE1',0);
[0,positions.length,indices.length/3,bones,k,m].forEach((value,i)=>bytes.writeUInt32LE(value,4+4*i));
bytes.writeFloatLE(1,28);
const verts=new Float32Array(bytes.buffer,32,12*positions.length);
for(let i=0;i<positions.length;i++) verts.set(positions[i],i*12);
const off=32+48*positions.length;
new Uint32Array(bytes.buffer,off,indices.length).set(indices);
const curves=new Float32Array(bytes.buffer,off+4*indices.length);
const inv=father.skeleton.bones.map(b=>b.matrixWorld.clone().invert());
const basis=new T.Matrix4().makeScale(-1,1,1);
const result=new T.Matrix4();
const authored=[3,4,5,6,9,11,13,15,16,17,18,28,29,32,33];
for(const {character,index,name} of meta.clips){
  if(character!=='Samurai' || authored.includes(index)) continue;
  const root=get(name);
  const clip=root.animations[0],skeleton=root.getObjectByName('SK_Samurai').skeleton;
  const mixer=new T.AnimationMixer(root);
  const action=mixer.clipAction(clip);
  action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();
  for(let j=0;j<m;j++) {
    mixer.setTime(j/m*clip.duration);
    root.updateMatrixWorld(true);
    skeleton.bones.forEach((b,i)=>{
      result.copy(basis).multiply(b.matrixWorld).multiply(inv[i]).multiply(basis);
      const n=((index*m+j)*bones+i)*12;
      for(let r=0;r<3;r++) for(let c=0;c<4;c++) curves[n+4*r+c]=result.elements[4*c+r];
    });
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(root);
}
fs.writeFileSync(path.join(destination,'Father.form'),bytes);
const bind=new Float32Array(names.flatMap(({head:[x,y,z]})=>[-y,-x,z]));
fs.writeFileSync(path.join(destination,'bind.f32'),Buffer.from(bind.buffer));
