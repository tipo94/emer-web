#pragma once
#include "HeroSilk.h"
#include "FatherSilk.h"

// One local-space, double-sided triangle stream. The receiving mesh follows
// exactly the same skinned chest transform as the tunic or samurai gorget.
extern "C" float* cloth(int age,float dt,float time,float speed,float turn,float rise,float spread,float strike) {
    constexpr int capacity=4096;
    static float output[1+capacity*4];
    static HeroSilk::Cloth ribbons;
    static int previousAge;
    int count=0;
    auto emit=[&](float x,float y,float z,unsigned c){
        if (count==capacity) return;
        auto* point=output+1+4*count++;
        point[0]=x;point[1]=z;point[2]=y;point[3]=float(c);
    };
    if (age==0) {
        FatherSilk::draw(time,speed,turn,[&](float x,float y,float z,unsigned c){emit(-y,x,z,c);});
    } else {
        if (age!=previousAge || dt<=0) ribbons={};
        ribbons.step({time,speed,turn,spread,rise,strike},dt);
        ribbons.draw(age,emit,age!=20);
    }
    previousAge=age;
    output[0]=float(count);
    return output;
}
