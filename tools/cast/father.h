#pragma once
#include "FatherStance.h"

// Apply the same wrist constraints as EmberIntro.cpp on each retained key.
// Use the original retargeted FBX legs for kicks, flips and aerial attacks.
void swordmaster(vector<V>& curves, const fs::path& bindPath) {
    using Vec=DuelArms::V;
    using Mat=DuelArms::Mat;
    Vec rest[56];
    ifstream file(bindPath,ios::binary);
    readFile(file,rest,56);
    auto toRig=[](Vec p)->Vec{return {-p.y,p.x,p.z};};
    auto toStage=[](Vec p)->Vec{return {p.y,-p.x,p.z};};
    for (int c=0;c<38;c++) for (int j=0;j<60;j++) {
        V* key=&curves[(c*60+j)*57];
        auto putJoint=[&](int i,Vec point,Mat r) {
            Vec offset=toRig(i==56?point:point-r*rest[i]);
            auto x=toRig(r.y*(-1.f)),y=toRig(r.x),z=toRig(r.z);
            key[i]={x.x,y.x,z.x,offset.x,x.y,y.y,z.y,offset.y,x.z,y.z,z.z,offset.z};
        };
        auto origin=[&](int i) {
            auto& m=key[i];
            Vec r=toRig(rest[i]);
            auto dot=[&](int n){return m[n]*r.x+m[n+1]*r.y+m[n+2]*r.z+m[n+3];};
            return toStage({dot(0),dot(4),dot(8)});
        };
        const auto layer=FatherStance::layer(c,j/60.f);
        DuelArms::Result blade;
        if (layer.weight>0) {
            auto body=FatherStance::build(layer.key);
            for (int i=0;i<56;i++) putJoint(i,body.p[i],body.r[i]);
            blade=body.blade;
        } else {
            blade=DuelArms::solveGrip(false,layer.freeGrip,origin(11),origin(30),origin(1));
            for(int s=0;s<2;s++) {
                int i=s?30:11;
                const auto& arm=blade.arm[s];
                putJoint(i,origin(i),arm.upper);
                putJoint(i+1,arm.elbow,arm.lower);
                putJoint(i+2,arm.wrist,arm.hand);
                for (int digit=0;digit<15;digit++) {
                    const auto& d=FatherStance::fingers[15*s+digit];
                    putJoint(i+3+digit,arm.wrist+arm.hand*d.offset,arm.hand*d.basis);
                }
            }
        }
        const Mat sword=blade.arm[0].hand*DuelArms::socket(false)*FatherStance::orient({FatherStance::SeatDegrees,0,0});
        putJoint(56,blade.grip,sword);
    }
}
