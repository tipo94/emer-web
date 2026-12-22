// Build compact, spatially batched scenery from Ember's authored sets.
// Input coordinates are east, north, up. Output is Three.js east, up, south.
#include <array>
#include <cstdint>
#include <cmath>
#include <map>
#include <vector>
#include <tuple>
#include <cstdlib>
#include <string>
#include <fstream>
#include <iostream>
#include <algorithm>
#include <unordered_map>
#include <stdexcept>
#include <zlib.h>
#include "MapleCourt.h"
#include "FormData.h"
#include "Atelier.h"
#include "ThresholdArt.h"
#include "GroveScenery.h"
using namespace std;
using P=ThresholdArt::V;
using Triangle=array<unsigned,3>;
using RGB=Atelier::RGB;
using Byte=uint8_t;
using Bytes=vector<Byte>;
string root;
Bytes readFile(const string &path) {
    ifstream input(root+"/"+path, ios::binary|ios::ate);
    if(!input) throw runtime_error("Missing mesh "+path);
    Bytes data(input.tellg());
    input.seekg(0);
    if(!input.read((char*)data.data(),data.size())) throw runtime_error("Invalid mesh "+path);
    return data;
}

enum Kind { Hard, Foliage, Paint, Glow, Sky, Water, Wood, Grass, Practice, Gear=16 };
struct Vertex { P position,normal; RGB tint; };
struct Mesh { vector<Vertex> vertices; vector<unsigned> indices; };
struct Batch {
    vector<unsigned> indices;
    vector<Vertex> vertices;
    // The local remap is only valid while ingesting one source mesh.
    unordered_map<unsigned,unsigned> remap;
};
using Tile=tuple<int,int,int>;
using Batches=map<Tile,Batch>;
Batches batches;
string stage;
int cell;
struct Crop{float x,z,r;};
vector<Crop> limits;
void submit(const Mesh &m,int kind) {
    const bool always=kind==Sky || kind>=Practice;
    for(size_t t=0;t<m.indices.size();t+=3){
        const unsigned a=m.indices[t],b=m.indices[t+1],c=m.indices[t+2];
        const P& p=m.vertices[a].position;
        const P& q=m.vertices[b].position;
        const P& r=m.vertices[c].position;
        const P center=(p+q+r)*(1./3.);
        if(!limits.empty() && !always) {
            bool keep=false;
            for(const auto &clip:limits) if(
              min({p.x,q.x,r.x})<clip.x+clip.r && max({p.x,q.x,r.x})>clip.x-clip.r &&
              min({p.z,q.z,r.z})<clip.z+clip.r && max({p.z,q.z,r.z})>clip.z-clip.r
            ){keep=true;break;}
            if(!keep)continue;
        }
        const int x=always?0:round(center.x/cell);
        const int z=always?0:round(center.z/cell);
        auto &out=batches[{kind,x,z}];
        for(auto index:{a,b,c}){
            auto [entry,added]=out.remap.emplace(index,out.vertices.size());
            if(added)out.vertices.push_back(m.vertices[index]);
            out.indices.push_back(entry->second);
        }
    }
    for(auto& batch:batches)batch.second.remap.clear();
}
Byte channel(float f){return Byte(round(clamp(f,0.f,1.f)*255));}
void delta(Bytes& data,int change) {
    uint32_t v=(uint32_t(change)<<1)^uint32_t(change>>31);
    while(v>=128){data.push_back((v&127)|128);v>>=7;}
    data.push_back(v);
}
void writeStage(const string& path) {
    Bytes out={'E','M','S',1};
    auto word=[&](uint32_t n){for(int j=0;j<4;j++)out.push_back((n>>(j*8))&255);};
    word(batches.size());
    size_t vertices=0,triangles=0;
    for(const auto& [key, b]:batches){
        const auto kind=get<0>(key);
        word(kind);word(b.vertices.size());word(b.indices.size());
        vertices+=b.vertices.size();triangles+=b.indices.size()/3;
        // Delta coding and separate channels keep repeating tiles inexpensive.
        for(int axis=0;axis<3;axis++){
            int previous=0;
            for(auto& v:b.vertices){
                const auto p=v.position;
                const int next=lround((axis==0?p.x:axis==1?p.y:p.z)*16);
                delta(out,next-previous);previous=next;
            }
        }
        if(kind!=Glow && kind!=Sky && kind!=Paint) for(auto& v:b.vertices){
            // Octahedrally encode the unit normal.
            auto n=v.normal;
            const double length=abs(n.x)+abs(n.y)+abs(n.z);
            n=length>1e-8?n*(1./length):P{0,1,0};
            const double u=n.z<0?copysign(1.-abs(n.y),n.x):n.x;
            const double v2=n.z<0?copysign(1.-abs(n.x),n.y):n.y;
            out.push_back(channel(.5+.5*u));out.push_back(channel(.5+.5*v2));
        }
        for(const auto& v:b.vertices){
            out.push_back(channel(v.tint.r));out.push_back(channel(v.tint.g));out.push_back(channel(v.tint.b));
        }
        int last=0;
        for(auto index:b.indices){delta(out,int(index)-last);last=index;}
    }
    auto file=gzopen(path.c_str(),"wb8");
    if(!file || gzwrite(file,out.data(),out.size())!=int(out.size()) || gzclose(file)!=Z_OK)throw runtime_error("Could not write "+path);
    cout<<stage<<" : "<<triangles<<" faces, "<<vertices<<" vertices, "<<batches.size()<<" batches, "<<ifstream(path,ios::ate|ios::binary).tellg()<<" bytes"<<endl;
}
void court(const string& file) {
    using namespace MapleCourt;
    auto data=readFile(file);
    Scene scene;
    if(!scene.Read(data.data(),data.size()))throw runtime_error(file);
    for(unsigned id=0;id<Count;id++){
        auto &layer=scene.Layers[id];
        Mesh m;
        int kind=id==Architecture?(stage=="ashwood"?Wood:Paint):id==Horizon?Sky:id==Paving?Hard:
                 id==Canopy?(stage=="ashwood"?Foliage:Paint):id==Lantern?Glow:Wood;
        m.vertices.reserve(layer.VertexCount);
        for(unsigned j=0;j<layer.VertexCount;j++){
            auto v=layer.At(j);
            m.vertices.push_back({{v.Y,v.Z,-v.X},{},{v.R/255.f,v.G/255.f,v.B/255.f}});
        }
        for(unsigned j=0;j<layer.IndexCount;j+=3){
            unsigned a=layer.Index(j),b=layer.Index(j+2),c=layer.Index(j+1);
            const P p=m.vertices[a].position;
            const P n=cross(m.vertices[b].position-p,m.vertices[c].position-p);
            for(unsigned k:{a,b,c}){
                m.vertices[k].normal=m.vertices[k].normal+n;
                m.indices.push_back(k);
            }
        }
        submit(m,kind);
    }
    if(stage=="dojo"){
        auto grove=readFile("Forms/Grove.bin");
        Grove::Scenery g;
        if(!g.read(grove.data(),grove.size()))throw runtime_error("Grove");
        Mesh platform;
        const auto& src=g.shapes[30];
        for(auto& v:src.points){
            platform.vertices.push_back({{v.x+Grove::Practice.x,v.z+Grove::Practice.top,-v.y-Grove::Practice.front},
                                         {double(v.nx),double(v.nz),-double(v.ny)},{v.r/255.f,v.g/255.f,v.b/255.f}});
        }
        platform.indices=src.indices;
        submit(platform,Practice);
    }
}
void castPart(const string& name) {
    using S=Atelier::Surface;
    const auto kind=Atelier::surface(name);
    auto raw=readFile("Forms/"+name+".cast");
    EmberMotion::Form form;
    if(!form.read(raw.data(),raw.size(),true))throw runtime_error("Unsupported cast "+name);
    form.animate(0,0,0,0,0,0);
    const auto n=form.info.vertices;
    Atelier::Sun sun;
    vector<EmberMotion::Sample> points;
    points.reserve(n);
    for(unsigned i=0;i<n;i++)points.push_back(form.skin(i));
    sun.build(kind,n,form.indices.size(),form.indices.data(),[&](int i){
        const auto& v=points[i];return Atelier::Point{-v.x,v.y,v.z};
    });
    const bool horizon=name.find("Sky")!=string::npos && name.rfind("Sky",0)!=0 ||
        name.find("Horizon")!=string::npos || name=="NightDawn" || name=="NightEclipse" ||
        name=="CitadelNight" || name=="SkyClouds";
    const int mat=horizon?Sky:kind==S::Sea?Water:
        kind==S::Canopy || kind==S::Cedar || kind==S::Garden || kind==S::Verge?Foliage:
        kind==S::Timber || kind==S::Palace?Wood:Hard;
    Mesh m;
    m.vertices.reserve(n);
    for(unsigned i=0;i<n;i++){
        const auto &v=points[i];const auto &s=form.source[i];
        auto tint=Atelier::paint(kind,{s.r,s.g,s.b},-v.x,v.y,v.z,-v.nx,v.ny,v.nz,sun.shade(-v.x,v.y,v.z));
        m.vertices.push_back({{-v.x,v.z,-v.y},{-v.nx,v.nz,-v.ny},tint});
    }
    m.indices=std::move(form.indices);
    for(unsigned i=0;i<m.indices.size();i+=3)swap(m.indices[i+1],m.indices[i+2]);
    submit(m,mat);
}
void depths(){
    using namespace ThresholdArt;
    Mesh parts[Total];
    struct Lamp{P at;double radius;bool blue;};
    const Lamp lamps[]={
      {{-321,3907,493},762,true},{{124,3935,557},516,false},{{-455,421,210},643,false},{{424,416,239},605,false},
      {{419,1687,392},1440,true},{{-1370,-10,224},780,false},{{-3020,1540,170},886,false},{{-2200,2530,448},878,false},
      {{-2290,3290,413},702,true},{{-1152,5352,567},889,true},{{-103,3475,752},1250,false},{{1480,3065,280},813,false},
      {{4020,3500,221},974,false},{{3840,4630,135},650,true},{{3260,2080,260},814,false},{{2150,169,276},735,false},
      {{3450,1120,268},722,false},{{3140,5730,428},1090,true},{{2380,6500,334},962,true},{{9,6474,760},1610,true},
      {{-831,6500,443},937,true},{{-130,7320,370},900,false},{{-1560,8046,320},721,false}};
    build([&](Finish id,unsigned color,P a,P b,P c){
        auto& m=parts[id];
        auto n=normalized(cross(b-a,c-a));
        if(dot(n,n)<0.1)return;
        for(P p:{a,b,c}){
            double warm=0,cool=0;
            for(auto& source:lamps){
                auto d=p-source.at;
                double s=max(0.,1.-dot(d,d)/(source.radius*source.radius));
                auto& strength=source.blue?cool:warm;
                strength=max(strength,s*s);
            }
            RGB tint={((color>>16)&255)/255.f,((color>>8)&255)/255.f,(color&255)/255.f};
            if(id!=Flame){
                double fill=id==Cedar || id>=Grate?1.:.88;
                tint.r*=.76*fill+.78*warm+.13*cool;
                tint.g*=.93*fill+.41*warm+.5*cool;
                tint.b*=1.08*fill+.56*cool-.27*warm;
            }
            m.indices.push_back(m.vertices.size());
            m.vertices.push_back({{p.x,p.z,-p.y},{n.x,n.z,-n.y},tint});
        }
    });
    const int types[]={Hard,Hard,Wood,Foliage,Glow,Water};
    for(int id=0;id<Total;id++)submit(parts[id],id<Grate?types[id]:Gear+id-Grate);
}
int main(int argc,char** argv){
    if(argc<5)return 1;
    root=argv[1];stage=argv[3];
    cell=stage=="kiri"?3400:stage=="ashwood"?1500:stage=="depths"?1450:2550;
    for(int i=4;i<argc;i++){
        string part=argv[i];
        if(part[0]=='@'){
            Crop c{};
            if(sscanf(part.c_str(),"@%f,%f,%f",&c.x,&c.z,&c.r)!=3)throw runtime_error("Invalid clip");
            limits.push_back(c);
        }
        else if(part=="threshold")depths();
        else if(part.find(".court")!=string::npos)court(part);
        else castPart(part);
    }
    writeStage(string(argv[2])+"/"+stage+".bin");
}
