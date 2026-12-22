// Port of Ember's controller to a fixed-size, freestanding browser ABI.
// Positions, velocities, events and attack timing come from the game headers.
#include "headers.h"
#include "../cast/drape.h"
extern "C" void* memcpy(void* to,const void* from,__SIZE_TYPE__ n) {
    auto* out=static_cast<unsigned char*>(to);auto* in=static_cast<const unsigned char*>(from);
    for(__SIZE_TYPE__ i=0;i<n;++i)out[i]=in[i];
    return to;
}
extern "C" void* memset(void* to,int b,__SIZE_TYPE__ n) {
    auto* out=static_cast<unsigned char*>(to);
    for(__SIZE_TYPE__ i=0;i<n;++i)out[i]=b;
    return to;
}

namespace {
using Dojo::Vec;
using Dojo::clip;
using Dojo::Element;
using Dojo::bigger;
using Dojo::smaller;
using Key=BladeClash::Key;
enum Chapter { Ashwood,Cave,Mountain,Master,Kiri,Castle,Sky,Gloom,Mage,Deity,DojoHall,Maple,
               Wolf,Crane,Stag,Leopard,Fox,Wind,Earth,Fire,Crab };
struct State {
    int chapter=Ashwood,checkpoint=0,mask=0,deaths=0,doses=1;
    int maxElement=0,enemy=0,enemyLife=0;
    bool won=false,lost=false,jump=false,guardBefore=false;
    float elapsed=0,healTime=0,radius=0;
    Vec center;
    Key prompt=Key::None;
};
State s;
Dojo::Match game;
Grove::Journey level;
Depths::Level cave;
Ascent::Level mountain;
Peak::Duel peak;
CastleIntro::Sequence intro;
SkyKeep::Run sky;
NightCrown::Run night;
KnightMotion::Stride stride;
float view[192];
HeroPose::M heroPoseMemory[120];
HeroPose::FollowThrough heroFollowThrough;
constexpr float Step=1.f/120;
void arena(Vec center,float radius,int enemy,int health){
    s.center=center;s.radius=radius;s.enemy=enemy;s.enemyLife=health;
}
void duel(Vec center,float ground,float separation,float radius,int enemy,int health,int weapon,Element weakness){
    Peak::place(game,center,ground,separation);
    game.bot.hp=health;game.bot.weapon=weapon;game.bot.weakness=weakness;
    game.setAggressive(true);
    arena(center,radius,enemy,health);
}
void sentinel(int wave){
    s.checkpoint=wave;
    duel({0,-10000},930,345,1020,9,147+wave*66,3,wave==0?Element::Fire:wave==1?Element::Water:Element::Light);
    game.bot.haste=1.f+.16f*wave;
}
void birdDuel(){
    peak.start(game,true);
    arena(Ascent::Summit,1000,4,Peak::EagleHP);
    s.checkpoint=Ascent::ArenaIndex;
}
void loadCave(int checkpoint,int mask){
    using L=Depths::Level;
    cave.start(game,checkpoint>=6);
    if(checkpoint>=7){cave.room=Depths::Room::Passage;cave.retry(game);}
    else if(checkpoint>0 && checkpoint<6){
        cave.room=Depths::Room::Seals;
        cave.lit|=L::Bank;
        if(checkpoint>=2)cave.lit|=L::High;
        if(checkpoint>=3)cave.lock.restoreOpen();
        else if(checkpoint==2){
            for(int i=0;i<3;i++)for(int n=(mask>>(i*2))&3;n>0;n--)cave.lock.click(i);
        }
        if(checkpoint>=4)cave.lit|=L::Mine;
        if(checkpoint>=5)cave.lit|=L::Gate;
        cave.retry(game);
    }
    cave.retries=0;
}
void saveCave(){
    using L=Depths::Level;
    s.checkpoint=cave.open()?7:cave.fighting()?6:cave.has(L::Gate)?5:cave.has(L::Mine)?4:
                 cave.unlocked()?3:cave.has(L::High)?2:cave.has(L::Bank)?1:0;
    auto& h=cave.lock.handles;
    s.mask=h[0]|(h[1]<<2)|(h[2]<<4);
    if(cave.fighting())arena(Depths::Ring,1080,3,Dojo::GuardianHealth);
    else s.radius=s.enemy=s.enemyLife=0;
}
void syncForest(){
    s.checkpoint=level.stage;s.mask=level.mask;s.won=level.won();
    if(!level.won())arena(Grove::Foes[level.stage],game.present?(level.stage==4?1050:770):0,level.stage==4?2:1,Grove::health(level.stage));
    else s.radius=s.enemy=s.enemyLife=0;
}
#include "hunts.inl"
void setupAbilities(){
    const int c=s.chapter;
    s.maxElement=(c<Mountain || c==Maple)?0:c==Mountain?1:c<=Sky?4:5;
    game.equip(c==Deity || c==Gloom?Element::Light:c==Mage || c==Sky?Element::Wind:
               c==Castle?Element::Lightning:s.maxElement?Element::Fire:Element::Bare);
    if((c> Kiri && c!=Maple) || c==DojoHall)game.arts.learned|=1u<<3;
    if(c==Deity || c==Mage){
        // A web run skips the collectible Ki detours before the final two fights.
        for(int& rank:game.ki.ranks)rank=4;
    }
    if(c>=Wolf)game.equip(game.bot.weakness);
    s.doses=c==Maple?0:c>=Sky?2:1;
    if(c==DojoHall){game.arts.learned=Dojo::HuntArts::All;game.arts.legacy=15;}
}
void start(int ch,int difficulty,int cp,int mask){
    s={};s.chapter=ch>=0 && ch<=Crab?ch:Ashwood;
    game={};game.difficulty=difficulty==0?Dojo::Difficulty::Easy:difficulty==2?Dojo::Difficulty::Hard:Dojo::Difficulty::Normal;
    level={};stride={};heroFollowThrough.reset();
    game.player.ageScale=s.chapter==Ashwood?.769f:s.chapter==Maple?1.f:.982f;
    switch(s.chapter){
        case Ashwood:
            level.stage=cp>=0 && cp<5?cp:0;
            level.mask=mask&7;
            level.spawn(game);level.migrateClimbs(game);syncForest();break;
        case Cave:
            loadCave(cp>=0 && cp<=7?cp:0,mask&63);saveCave();break;
        case Mountain:
            mountain.start(game,cp>=Ascent::ArenaIndex);
            if(mountain.summit()){
                if(cp==Ascent::TempleIndex){
                    mountain.grantGlide(game);
                    mountain.retry(game);s.checkpoint=Ascent::TempleIndex;
                }else birdDuel();
            }else if(cp==2 || cp==9 || cp==16){
                mountain.checkpoint=cp;mountain.retry(game);s.checkpoint=cp;
            }
            game.tigerLeap=true;
            break;
        case Master:
            peak.start(game,false);
            arena(Ascent::Temple,690,5,Peak::MasterHP);
            break;
        case Kiri:
            duel(Valley::Sites[3],0,370,1300,6,Dojo::GuardianHealth,0,Element::Fire);
            game.bot.guardian=game.bot.ursine=true;
            game.player.ground=Valley::floorAt(game.player.pos);
            game.bot.ground=Valley::floorAt(game.bot.pos);
            break;
        case Castle:
            duel({},0,309,1030,7,Dojo::VeteranHealth,4,Element::Lightning);break;
        case Sky:
            sky.startBoss(game);arena(SkyKeep::Geo::Court[2],2000,8,SkyKeep::Health);
            break;
        case Gloom:
            sentinel(cp>=0 && cp<3?cp:0);break;
        case Mage:
        case Deity:
            night.start(game);
            night.advance(game,0,{},false,false,false,false,false,false,true);
            if(ch==Deity){
                night.phase=NightCrown::Phase::Reveal;
                night.advance(game,0,{},false,false,false,false,false,false,true);
            }
            arena({},NightCrown::Rim,ch==Mage?10:11,ch==Mage?HeronCourt::Health:NightCrown::Health);
            break;
        case DojoHall:
            level.story=false;level.spawn(game);
            arena({},950,13,game.bot.hp);break;
        case Maple:
            intro.start(game);intro.beginDuel(game);
            arena({},950,12,CastleIntro::BossHealth);break;
        default:beginHunt(ch);break;
    }
    setupAbilities();
}
bool busy(){
    return s.won || s.lost || (s.chapter==Cave && cave.busy()) ||
           (s.chapter==Mountain && mountain.attached()) || (s.chapter==Maple && intro.clash.active());
}
void fight(float dt,Vec input,bool sprint,bool block){
    game.accumulated+=dt;
    while(game.accumulated>=Step){
        game.accumulated-=Step;
        const Vec stalk=s.chapter==Kiri?BeastTactics::ground(game,Step,BeastTactics::Kind::Kage,s.center,s.radius):Vec{};
        game.tick(Step,input,sprint,block,s.chapter==Kiri?&stalk:nullptr);
        for(auto* fighter:{&game.player,&game.bot}){
            fighter->pos=Grove::radial(fighter->pos,s.center,s.radius);
            if(s.chapter==Kiri)fighter->ground=Valley::floorAt(fighter->pos);
        }
    }
    if(game.bot.hp<=0 && game.down>.89f){
        if(s.chapter==Gloom && s.checkpoint<2){
            const auto element=game.element();
            const int hp=game.player.hp;
            sentinel(s.checkpoint+1);
            game.equip(element);game.player.hp=int(smaller(game.maxHP(),hp+22));game.arts.learned|=1u<<3;
        }else s.won=true;
    }
}
void tick(float dt,Vec input,bool sprint,bool block,bool held){
    if(s.won || s.lost || dt<=0)return;
    dt=clip(dt,0,.2f);s.elapsed+=dt;s.healTime=bigger(0,s.healTime-dt);
    switch(s.chapter){
        case Ashwood:{
            const int lesson=game.lesson, prior=game.lessonStep;
            const int blocks=game.blockedHits,evades=game.evadedHits;
            level.advance(game,dt,input,sprint,block);
            // On Easy both repetitions teach the underlying action. Normal
            // and Hard retain the precise second parry and perfect dodge.
            if(game.difficulty==Dojo::Difficulty::Easy && lesson==game.lesson &&
               prior==1 && game.lessonStep==1){
                if(lesson==1 && game.blockedHits>blocks)game.learn(3);
                if(lesson==2 && game.evadedHits>evades)game.learn(5);
            }
            syncForest();break;
        }
        case Cave:
            s.won=cave.advance(game,dt,input,sprint,block);
            if(cave.foresterScene())cave.skipForester();
            saveCave();break;
        case Mountain:
            if(mountain.summit()){
                if(peak.advance(game,dt,input,sprint,block)){
                    mountain.grantGlide(game);s.checkpoint=Ascent::TempleIndex;
                    s.radius=s.enemy=s.enemyLife=0;
                }
            }else{
                s.won=mountain.advance(game,dt,input,sprint,block,held,s.jump);
                if(mountain.summit())birdDuel();
                else if(!mountain.canGlide())s.checkpoint=mountain.checkpoint;
            }
            break;
        case Master:
            s.won=peak.advance(game,dt,input,sprint,block);break;
        case Kiri:case Castle:case Gloom: fight(dt,input,sprint,block);break;
        case Sky:
            sky.advance(game,dt,input,sprint,block,false,held,false,false,false);
            game.player.pos=Grove::radial(game.player.pos,s.center,s.radius);
            if(!sky.boss())s.won=sky.film();
            break;
        case Mage:case Deity:
            night.advance(game,dt,input,sprint,block,false,held,false,false,false);
            s.won=!night.fighting();break;
        case DojoHall:
            level.advance(game,dt,input,sprint,block);
            if(game.down>1.3f)game.reset();
            break;
        case Maple:
            if(block && !s.guardBefore)s.prompt=Key::Guard;
            intro.advance(game,dt,input,sprint,block,s.prompt);
            s.prompt=Key::None;s.guardBefore=block;
            s.won=intro.outcome!=CastleIntro::Outcome::None;break;
        default:hunt(dt,input,sprint,block,held);break;
    }
    s.jump=false;
    if(!s.won && !s.lost && s.chapter!=DojoHall && game.player.hp<=0 && game.down>.75f){
        ++s.deaths;s.lost=true;
    }
}
Dojo::Pose foeMotion(){
    const auto& b=game.bot;
    if(!game.present)return {};
    switch(s.enemy){
        case 3:case 4:case 6:case 14:case 15:case 16:case 17:case 18:
            return BeastMotion::sample(game,b,game.down);
        case 5:case 9:
            if(game.signature.kind==Dojo::SignatureKind::Staff)return KnightMotion::staff(game);
            if(!b.hp)return {5,5,clip(game.down*.87f,0,.979f)};
            if(b.stunned>0 || b.disarmed>0)return {5,5,.19f*b.recoil()};
            if(b.attack>=0)return {2+b.attack,2+b.attack,b.progress()};
            return {0,1,b.idle,b.cycle,b.motion};
        case 7:return KnightMotion::sample(game,stride.update(b,false),s.elapsed);
        case 8:return SkyLightFX::pose(sky,game);
        case 10:return NightCrown::magePose(night.mage,game);
        case 11:return b.disarmed>0?Dojo::Pose{5,5,clip(1-b.disarmed/Dojo::DisarmTime)}:NightCrown::deityPose(night);
        case 12:return FirstDuel::duel(game,stride.update(b,false));
        case 19:case 20:case 22:return KiriWilds::pose(wildland,game);
        case 21:return CalderaFilm::pose(caldera,game);
        default:return b.sample(game.present,game.down);
    }
}
void pose(int base,const Dojo::Pose& p){
    view[base+8]=p.first;view[base+9]=p.second;view[base+10]=p.t;view[base+11]=p.u;view[base+12]=p.blend;
}
void copyFighter(const Dojo::Fighter& f,int base){
    float* v=view+base;
    v[0]=f.pos.x;v[1]=f.pos.z;v[2]=f.face.x;v[3]=f.face.z;
    v[4]=f.hp;v[5]=f.attack;v[6]=f.progress();v[7]=f.flash;
    pose(base,base?foeMotion():f.sample(game.present,game.down));
    v[13]=f.guarding;v[14]=f.chain;v[15]=f.total;v[16]=f.previous;v[17]=f.last;
    v[18]=f.chainLife;v[19]=f.stunned;
}
void mark(Vec at){
    const int n=int(view[159]);if(n>=7)return;
    view[160+2*n]=at.x;view[161+2*n]=at.z;view[159]=n+1;
}
void danger(int type,float t,float radius,Vec at){
    view[156]=type;view[157]=clip(t);view[158]=radius;mark(at);
}
void telegraph(){
    if(!game.present || game.down>0 || s.won)return;
    const auto& sig=game.signature;
    if(sig.active()){
        using K=Dojo::SignatureKind;
        switch(sig.kind){
            case K::Wave:danger(2,sig.progress(),sig.size(),sig.origin);break;
            case K::Staff:danger(3,sig.progress(),sig.size(),sig.origin);break;
            case K::Axe:danger(3,sig.progress(),sig.size(),sig.target);break;
            case K::Prism:danger(4,sig.progress(),sig.size(),sig.target);break;
            case K::Spear:danger(1,sig.progress(),sig.size(),sig.origin);mark(sig.target);break;
            default:break;
        }
    }else if(s.chapter==Cave && cave.pulse>0){
        danger(2,1,cave.pulse,cave.source);
    }else if(s.chapter==Sky && sky.beast.active()){
        using namespace SkyKeep;
        const auto& b=sky.beast;
        if(b.move==Move::Ring)danger(2,b.progress(),b.radius,b.center);
        else if(b.move==Move::Pillars){
            danger(3,b.progress(),PillarRadius,b.center);
            for(int i=1;i<b.count();++i)mark(b.pillar(i));
        }else danger(3,b.progress(),b.move==Move::Pounce?PounceRadius:HelixRadius,b.center);
    }else if(s.chapter==Mage){
        using namespace HeronCourt;
        const auto& m=night.mage;
        if(m.spell==Spell::Fan){
            if(m.casting()){
                danger(1,m.progress(),75,m.origin);
                mark(m.origin+(m.target-m.origin).unit()*1600);
            }else if(!m.fanSpent){
                for(auto& bolt:m.bolts)if(bolt.life>0)danger(6,1,52,bolt.pos);
            }
        }else if(m.casting() || m.pulse>0){
            if(m.spell==Spell::Wave)danger(2,m.progress(),m.radius,m.origin);
            else if(m.spell==Spell::Sigil)danger(3,m.progress(),m.radius,m.target);
        }
    }else if(s.chapter==Deity){
        using R=NightCrown::Rite;
        if(night.rite==R::Tide)danger(2,night.progress(),night.radius(),night.origin);
        if(night.rite==R::Talons){
            danger(1,night.progress(),night.width(),night.origin);
            mark(night.origin+night.face*night.length());
        }
        if(night.rite==R::Quills){
            danger(3,night.progress(),night.quillRadius(),night.target);
            for(int i=1;i<night.quills();++i)mark(night.quill(i));
        }
        if(night.rite==R::Eclipse)danger(5,night.progress(),night.safeRadius(),night.target);
    }else if(s.chapter>=Wind){
        const auto& d=s.chapter==Fire?caldera.dragon:wildland.wild.dragon;
        if(d.move==Caldera::Move::Slam)danger(2,d.progress(),d.radius,d.waveCenter());
        if(d.move==Caldera::Move::Bite && !d.hit){
            danger(1,d.progress(),144,d.origin);mark(d.origin+d.face*Caldera::BiteRange);
        }
        if(d.move==Caldera::Move::Breath && d.pose()<=.74f){
            danger(1,d.progress(),Caldera::BreathWidth,d.origin);mark(d.origin+d.face*Caldera::BreathLength);
        }
    }
}
void navigation(){
    const auto& p=game.player;
    Vec goal=game.bot.pos;
    float elevation=game.bot.ground;
    int objective=0;
    view[133]=-1;
    if(s.chapter==Ashwood){
        goal=level.goal(game);elevation=Grove::altitude(goal.z);objective=game.present?0:1;
    }else if(s.chapter==Cave){
        using L=Depths::Level;
        goal=cave.fighting()?game.bot.pos:cave.goal(p.pos);elevation=Depths::floorZ(goal);
        objective=cave.open()?8:cave.fighting()?0:cave.has(L::Gate)?7:cave.has(L::Mine)?6:
                  cave.unlocked()?5:cave.has(L::High)?4:cave.has(L::Bank)?3:2;
        const int id=cave.mechanism(game);
        if(id==Depths::WinchAction)view[133]=3;
        if(id>=Depths::WheelLeft)view[133]=id-Depths::WheelLeft;
        view[140]=cave.grate();view[141]=cave.seal();
        view[142]=cave.lock.door();view[143]=cave.lock.bolt();
        for(int i=0;i<3;i++){view[144+i]=cave.lock.dial(i);view[147+i]=cave.lock.grip(i);}
    }else if(s.chapter==Mountain && !mountain.summit()){
        goal=mountain.goal(p.pos);
        const int hand=mountain.targetHand(p.pos);
        elevation=hand>=0?CragRoute::holds[hand].height:mountain.floor(goal);
        objective=mountain.canGlide()?12:mountain.waiting()?(mountain.direction()<0?10:11):9;
        if(mountain.support==Ascent::TempleIndex)objective=14;
        view[177]=mountain.support;view[178]=hand;
    }else if(s.chapter==DojoHall)objective=13;
    else if(s.chapter==Fox && !game.present){
        objective=15;goal=wildland.wild.fox.destination();elevation=0;
    }
    view[72]=goal.x;view[73]=goal.z;view[74]=elevation;view[75]=s.enemyLife;
    view[134]=objective;
}
void extension(){
    view[123]=game.maxHP();view[124]=s.won;view[125]=s.lost;view[126]=s.chapter;
    view[127]=s.checkpoint;view[128]=s.mask;view[129]=s.doses;view[130]=int(game.element());
    view[131]=s.maxElement;view[132]=s.enemy;view[135]=s.radius;view[136]=s.center.x;view[137]=s.center.z;
    view[138]=s.elapsed;view[139]=s.deaths;
    for(int i=140;i<192;i++)view[i]=0;
    view[150]=busy();view[151]=game.gliding || (s.chapter==Mountain && mountain.gliding());
    view[152]=int(game.bot.weakness);view[153]=game.bot.elevation()+KnightMotion::altitude(game);
    view[154]=s.healTime;view[155]=s.chapter==Gloom?s.checkpoint:0;
    navigation();telegraph();
    if(s.chapter==Ashwood && game.difficulty==Dojo::Difficulty::Easy &&
       game.lessonFloor() && game.threatening() && (game.lesson==1 || game.lesson==2))
        view[117]=game.incoming()<=(game.lesson==1?.45f:.19f)?2:1;
    if(s.chapter==Maple){
        view[176]=int(intro.outcome);
        const auto& exchange=intro.clash;
        if(exchange.active()){
            const auto frame=exchange.frame();const BladeClash::Stage stage(game);
            const Vec father=stage.father(frame),knight=stage.knight(frame);
            view[0]=father.x;view[1]=father.z;view[2]=stage.axis.x;view[3]=stage.axis.z;
            view[20]=knight.x;view[21]=knight.z;view[22]=-stage.axis.x;view[23]=-stage.axis.z;
            pose(0,frame.father);pose(20,frame.knight);
            if(exchange.waiting() && exchange.time>=BladeClash::DrawTime){
                view[174]=int(BladeClash::prompt(exchange.next));view[175]=exchange.remaining();
            }
        }
    }
}
}
extern "C" {
float* heroPoseBuffer(){return heroPoseMemory[0].v;}
void resetHeroPose(){heroFollowThrough.reset();}
void sampleHeroPose(int age,float scale,float t,float u,float blend,float alpha,float dt)
{
    HeroPose::Rig rig(age,scale);HeroPose::M a[20],b[20];
    rig.blend(heroPoseMemory,heroPoseMemory+20,t,a);
    rig.blend(heroPoseMemory+40,heroPoseMemory+60,u,b);
    rig.blend(a,b,blend,heroPoseMemory+100);
    if(alpha<1)rig.blend(heroPoseMemory+80,heroPoseMemory+100,alpha,heroPoseMemory+100);
    heroFollowThrough.apply(heroPoseMemory+100,rig,HeroPose::presentation(game.player,game.present),dt);
}
void startChapter(int ch,int difficulty,int checkpoint,int mask){start(ch,difficulty,checkpoint,mask);}
void initMatch(){start(Ashwood,1,0,0);}
void retry(){
    const int count=s.deaths;
    const auto e=game.element();
    start(s.chapter,int(game.difficulty),s.checkpoint,s.mask);
    game.equip(e);s.deaths=count;
}
int equip(int element){
    if(element>=0 && element<=s.maxElement)game.equip(Element(element));
    return int(game.element());
}
int interact(){return s.chapter==Cave && !busy() && cave.useFeature(game);}
int heal(){
    auto& p=game.player;
    if(busy() || s.doses<=0 || p.hp<=0 || p.hp>=game.maxHP() || p.climbing() || s.healTime>0)return 0;
    int amount=int(smaller(game.maxHP()-p.hp,45));
    p.hp+=amount;s.healTime=1.12f;s.doses--;return amount;
}
void option(int which,float value){
    switch(which){
        case 0:retry();break;
        case 1:if(s.chapter==DojoHall)game.setPresent(value!=0);break;
        case 2:if(s.chapter==DojoHall)game.setAggressive(value!=0);break;
        case 3:game.player.ageScale=clip(value,.7f,1.1f);break;
        case 4:start(s.chapter==DojoHall?Ashwood:DojoHall,int(game.difficulty),0,0);break;
        case 5:start(Ashwood,int(game.difficulty),0,0);break;
        case 6:equip(value>.5f?1:0);break;
        case 7:game.difficulty=Dojo::Difficulty(int(clip(value,0,2)));break;
    }
}
void pressKey(int value){
    if(s.chapter==Maple && intro.clash.active()){s.prompt=Key::Cut;return;}
    if(!busy())game.press(value);
}
void evade(float x,float z){
    if(s.chapter==Maple && intro.clash.active()){s.prompt=Key::Dodge;return;}
    if(busy())return;
    if(s.chapter==Mage)night.mage.evadeFrom=game.player.pos;
    if(s.chapter==Deity)night.evadeFrom=game.player.pos;
    game.evade({x,z});
}
void leap(){
    if(s.chapter==Mountain && mountain.waiting()){s.jump=true;return;}
    if(!busy() && !(s.chapter==Mountain && mountain.flight))game.jump();
}
float cameraLimit(float x,float z,float y,float dx,float dz,float dy){
    if(s.chapter==Ashwood || s.chapter==DojoHall)return level.cameraLimit(game,{x,z},y,{dx,dz},dy);
    if(s.chapter==Cave || s.chapter==Mountain){
        for(int i=2;i<=40;i++){
            const float f=i/40.f;
            const Vec q{x+dx*f,z+dz*f};
            float h=y+dy*f;
            if(s.chapter==Cave?cave.blocksCamera(q,h):h<mountain.floor(q)+45)return bigger(.16f,f-.03f);
        }
    }
    return 1;
}
float* advance(float dt,float x,float z,int sprint,int guard,int jumpHeld){
    tick(dt,{x,z},sprint!=0,guard!=0,jumpHeld!=0);
    copyFighter(game.player,0);copyFighter(game.bot,20);
    view[40]=game.present;view[41]=game.aggressive;view[42]=game.queued;
    view[43]=game.warning;view[44]=game.windup;view[45]=game.freeze;
    view[46]=game.impactLife;view[47]=game.serial;view[48]=game.impact;
    view[49]=game.source;view[50]=game.points;view[51]=game.contact.x;view[52]=game.contact.z;
    view[53]=game.normal.x;view[54]=game.normal.z;view[55]=game.down;view[56]=game.record;
    for(int i=0;i<3;i++)view[57+i]=i<game.queued?game.queue[i]:-1;
    view[60]=level.story;view[61]=level.stage;view[62]=level.mask;view[63]=level.messageTime;
    view[64]=level.event;view[65]=level.eventSerial;view[66]=level.clock;view[67]=level.retries;
    view[68]=game.evasion;view[69]=game.cooldown;
    view[70]=game.player.ground;view[71]=game.bot.ground;
    view[76]=level.blessings();view[77]=s.chapter==Ashwood?Grove::altitude(game.contact.z):game.player.ground;
    for(int i=0;i<3;i++)view[78+i]=Grove::altitude(Grove::Charms[i].z);
    const auto& p=game.player;
    view[81]=p.ground;view[82]=p.height;view[83]=p.vertical;view[84]=p.jumps;
    view[85]=p.climbTime;view[86]=p.landing;view[87]=p.airMove;view[88]=s.chapter==Ashwood?level.hint(game):0;
    view[89]=p.ledge;view[90]=p.airTime;view[91]=p.runMix;view[92]=p.motion;
    view[93]=game.fire;view[94]=game.fireHit;view[95]=game.counter;view[96]=game.counterHit;
    view[97]=game.perfect;view[98]=game.dodges;view[99]=game.focusEvents;view[100]=game.safe();
    view[101]=game.retaliating;view[102]=game.incoming();view[103]=game.threatening();
    view[104]=game.bot.disarmed;view[105]=game.parries;view[106]=game.parryHit;
    view[107]=game.parryEffect;view[108]=game.healed;
    view[109]=game.specialIncoming();
    view[110]=game.guardWindow;view[111]=game.guardHeld;
    view[112]=game.lesson;view[113]=game.lessonStep;view[114]=game.lessonFeedback;
    view[115]=game.lessonEvents;view[116]=game.lessonFloor();view[117]=game.lessonCue();
    view[118]=game.blockedHits;view[119]=game.evadedHits;
    view[120]=game.player.visualHeading.x;view[121]=game.player.visualHeading.z;
    view[122]=HeroPose::presentation(game.player,game.present).active;
    extension();
    return view;
}
}
