// Convert the native AGE1 rig to compact, independently loadable web files.
// Keep independent precision for rotational and translational channels.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <map>
#include <stdexcept>
#include <vector>
#include <zlib.h>

using namespace std;
namespace fs = std::filesystem;
using V = array<float, 12>;
using Bytes = vector<uint8_t>;

template<typename T> void readFile(istream& f, T* p, size_t count = 1) {
    if (!f.read(reinterpret_cast<char*>(p), count * sizeof(T))) throw runtime_error("Short form file");
}
template<typename T> void put(Bytes& out, T n) {
    auto p = reinterpret_cast<const uint8_t*>(&n);
    out.insert(out.end(), p, p + sizeof(n));
}

#include "father.h"
#include "HeroSilk.h"

// The embroidered shoulder guard is a rigid part in both child and adult
// versions. Keep it in the main mesh, attached to the right sleeve.
void mantle(int age,vector<V>& verts,vector<uint32_t>& ids) {
    HeroSilk::mantle(age,[&](float x,float y,float z,unsigned c){
        const float build=age==12?.769f:.982f;
        const float reach=18.45f*build+.31f*(137*build-z);
        float dx=x+reach,dy=y+.49f*build,dz=std::max(0.f,z-138*build);
        float len=std::max(.01f,std::sqrt(dx*dx+dy*dy+dz*dz));
        ids.push_back(verts.size());
        verts.push_back({x,y,z,dx/len,dy/len,dz/len,(c>>16)/255.f,((c>>8)&255)/255.f,(c&255)/255.f,4,4,0});
    });
}


// Adapt the EHK1 wardrobe to the same twenty socket transforms used by
// the original procedural rig. The kit is authored X forward, Y right.
void costume(const fs::path& path, vector<V>& verts, vector<uint32_t>& ids) {
    ifstream in(path, ios::binary);
    uint32_t magic, count;
    readFile(in, &magic);
    readFile(in, &count);
    if (magic != 0x314b4845 || count > 256) throw runtime_error("Invalid kit");
    const map<string,int> bind = {{"chest",2},{"upperarm_l",12},{"lowerarm_l",13},{"lowerarm_r",5},{"spine_01",1}};
    const map<string,int> armor = {{"head",9},{"spine_05",6},{"spine_04",5},{"spine_02",3},{"spine_01",2},
                                   {"upperarm_l",30},{"upperarm_r",11},{"lowerarm_l",31},{"lowerarm_r",12},{"calf_l",53},{"calf_r",49}};
    for (unsigned piece=0; piece<count; piece++) {
        char socket[32];
        uint32_t n,i;
        readFile(in, socket,32);
        readFile(in, &n);
        readFile(in, &i);
        if (n>65535 || i>600000 || i%3 || socket[31]) throw runtime_error("Invalid kit mesh");
        float joint = (path.stem()=="Father" ? armor : bind).at(string(socket));
        size_t base = verts.size();
        for (unsigned j=0; j<n; j++) {
            float p[3]; uint8_t rgba[4];
            readFile(in,p,3); readFile(in,rgba,4);
            verts.push_back({-p[1],p[0],p[2],0,0,0,rgba[0]/255.f,rgba[1]/255.f,rgba[2]/255.f,joint,joint,0});
        }
        for (unsigned j=0; j<i; j+=3) {
            uint32_t tri[3];
            readFile(in,tri,3);
            for (auto& index:tri) {if(index>=n) throw runtime_error("Invalid kit index"); index+=base; ids.push_back(index);}
            auto& a=verts[tri[0]];auto& b=verts[tri[1]];auto& c=verts[tri[2]];
            for (auto index:tri) for (int k=0;k<3;k++) {
                int s=(k+1)%3,t=(k+2)%3;
                verts[index][3+k]+=(b[s]-a[s])*(c[t]-a[t])-(b[t]-a[t])*(c[s]-a[s]);
            }
        }
        for (size_t j=base;j<verts.size();j++) {
            auto& v=verts[j];
            float r=sqrt(v[3]*v[3]+v[4]*v[4]+v[5]*v[5]);
            if (r<1e-8f) v[5]=1;
            else for (int k=3;k<6;k++) v[k]/=r;
        }
    }
}

// Byte planes isolate the sparse high bits. A rotated delta keeps runs of
// adjacent vertices and local triangle fans inexpensive under Deflate.
template<typename F> void plane(Bytes& out, size_t n, F sample, bool acceleration=false) {
    size_t off=out.size();
    out.resize(off+n*2);
    int last=0, step=0;
    for (size_t i=0;i<n;i++) {
        int value=sample(i);
        int delta=value-last;
        int d=delta-(acceleration?step:0);
        out[off+i]=uint8_t(d);
        out[off+n+i]=uint8_t(uint16_t(d)>>8);
        last=value;step=delta;
    }
}

void pack(const fs::path& src,const fs::path& dest) {
    const string name=src.stem().string();
    struct Header {uint32_t magic,age,n,t,b,k,m;float scale;} h;
    ifstream f(src,ios::binary);
    readFile(f,&h);
    if (h.magic!=0x31454741 || h.n>65535 || h.t>200000 || h.b>128 || h.k>64 ||
        h.m>120 || !h.n || !h.t || !h.b || !h.k || !h.m) throw runtime_error("Bad rig: "+name);
    vector<V> verts(h.n), poses(h.b*h.k*h.m);
    vector<uint32_t> ix(3*h.t);
    readFile(f,verts.data(),verts.size());
    readFile(f,ix.data(),ix.size());
    readFile(f,poses.data(),poses.size());
    if (name=="Age20") costume(src.parent_path()/"Sunrise.kit",verts,ix);
    if (h.age==12 || h.age==20) mantle(h.age,verts,ix);
    if (name=="Father") {
        costume(src.parent_path()/"Father.kit",verts,ix);
        swordmaster(poses,src.parent_path()/"bind.f32");
    }
    if (verts.size()>65535 || *max_element(ix.begin(),ix.end())>=verts.size()) throw runtime_error("Invalid indices: "+name);
    unsigned frames=h.m;
    Bytes data;
    put(data,0x32574345u);  // ECW2
    put(data,uint32_t(verts.size()));
    put(data,uint32_t(ix.size()));
    put(data,uint16_t(h.b)); put(data,uint16_t(h.k));
    put(data,uint16_t(frames)); put(data,uint16_t(h.age)); put(data,h.scale);
    for (int k=0;k<3;k++) {
        float a=verts[0][k], b=a;
        for (auto& v:verts) {a=min(a,v[k]); b=max(b,v[k]);}
        put(data,a);put(data,(b-a)/65535.f);
        plane(data,verts.size(),[&](size_t i){return lround((verts[i][k]-a)*65535.f/max(.0001f,b-a));});
    }
    for (int k=3;k<12;k++) for (auto& v:verts) {
        float scale=k<6?127:(k==9 || k==10)?1:255;
        data.push_back(uint8_t(lround(clamp(v[k]*scale,-127.f,255.f))));
    }
    plane(data,ix.size(),[&](size_t i){return ix[i];});
    // Bake time series per bone component, a shared quantization grid per
    // channel. Stable matrices compress to runs of zero acceleration.
    for (unsigned b=0;b<h.b;b++) for (int k=0;k<12;k++) {
        float precision=k%4==3?64.f:8192.f;
        float limit=0;
        for (size_t i=b;i<poses.size();i+=h.b) limit=max(limit,abs(poses[i][k]));
        while (limit*precision>32766) precision*=.5f;
        put(data,1.f/precision);
        plane(data,frames*h.k,[&](size_t i){return lround(poses[i*h.b+b][k]*precision);},true);
    }
    auto path=dest/(name+".bin");
    gzFile out=gzopen(path.c_str(),"wb7");
    if (!out || gzwrite(out,data.data(),data.size())!=int(data.size()) || gzclose(out)!=Z_OK) throw runtime_error("Write failed: "+name);
    cout<<name<<"  "<<fs::file_size(path)/1024<<" KiB\n";
}

int main(int argc,char** argv) {
    try {
        for(int i=2;i<argc;i++) pack(argv[i],argv[1]);
    } catch (const exception& e) {cerr<<e.what()<<'\n';return 1;}
}
