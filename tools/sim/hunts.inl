Ayame::Journey ayame;
Valley::Field wildland;
Caldera::Run caldera;
void beginHunt(int ch){
    if(ch<=Leopard){
        const int site=ch-Wolf;
        auto home=Ayame::Geo::Site[site];
        ayame.start(game,false);
        auto& p=game.player;
        p.pos=home+Vec{0,690};p.ground=Ayame::Geo::floor(p.pos);
        p.face={0,-1};p.resetLocomotion();
        ayame.advance(game,Step,{},false,false,false,false,false,false);
        arena(home,1330,ch+2,Ayame::Health[site]);
    }else if(ch==Fire){
        caldera.startBoss(game);arena(Caldera::Geo::Court[3],Caldera::Geo::half(3),21,Caldera::Health);
    }else{
        const int zone=ch==Fox?KiriWilds::Mirage:ch==Wind?KiriWilds::Sky:ch==Earth?KiriWilds::Island:KiriWilds::Pond;
        wildland={};wildland.wild.zone=zone;
        const Vec home=KiriWilds::centre(zone);
        KiriWilds::place(wildland,game,home+Vec{0,820},{0,-1},true);
        KiriWilds::duel(wildland,game);
        if(ch==Fox){
            auto& fox=wildland.wild.fox;
            fox.reset(0);fox.begin(KiriWilds::FoxRite::Stalk,2.1f);
        }
        const float size=ch==Fox?KiriWilds::FoxRadius:ch==Wind?KiriWilds::RingRadius:
                         ch==Earth?Tsuchi::Radius:KiriWilds::ReefRadius;
        arena(home,size,ch+2,KiriWilds::health(zone));
    }
}
// Keep optional trials in their home arenas. In the native overworld, walking
// outside the ring returns the player to a different streaming zone.
void hunt(float dt,Vec input,bool sprint,bool block,bool held){
    if(s.chapter<=Leopard){
        ayame.advance(game,dt,input,sprint,block,false,held,false,false);
        game.player.pos=Grove::radial(game.player.pos,s.center,s.radius);
        s.won=ayame.film();return;
    }
    if(s.chapter==Fire){
        caldera.advance(game,dt,input,sprint,block,false,held,false,false,false);
        s.won=caldera.film();return;
    }
    auto& w=wildland.wild;
    game.carrySkills(true,held);
    game.accumulated+=dt;
    while(game.accumulated>=Step){
        game.accumulated-=Step;
        const float delta=game.freeze<=0 && !game.powers.stopped()?game.combatStep(Step):0;
        w.tick(delta);
        const auto aim=s.chapter==Fox?w.fox.advance(game,delta):
            delta>0?KiriWilds::orders(w,game,delta)*(1+.5f*(game.huntTempo()-1)):Vec{};
        game.tick(Step,input,sprint,block,&aim);
        auto& d=w.dragon;
        if(delta>0 && s.chapter!=Fox){
            const bool exhale=d.move==Caldera::Move::Breath && d.elapsed>=d.windup() && d.pose()<.74f;
            d.act(game,delta);
            auto& p=game.player;
            if(s.chapter==Wind && exhale && d.threatens(p.pos) && !game.safe() && p.height<208 && p.hp>0)
                p.pos=p.pos+d.face*(delta*288);
        }
        game.player.pos=Grove::radial(game.player.pos,s.center,s.radius);
        game.bot.pos=Grove::radial(game.bot.pos,s.center,s.chapter==Fox?s.radius:s.radius-225);
        if(s.chapter==Earth){
            game.player.ground=Tsuchi::ground(game.player.pos);
            game.bot.ground=Tsuchi::ground(game.bot.pos);
        }
    }
    if(game.bot.hp<=0 && game.down>1.1f)s.won=true;
}
