import {simulation} from './sim.js';
import {route,words,score} from './story.js';
import {createView} from './view.js';
import {Sound} from './media.js';
const $=q=>document.querySelector(q);
const all=q=>[...document.querySelectorAll(q)];
const title=$('#title'),panel=$('#panel'),veil=$('#veil'),play=$('#play'),loader=$('#loader');
const touch=matchMedia('(pointer:coarse)').matches;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const key='ember.kiri.web.1';
let prefs={difficulty:1,lang:navigator.language.startsWith('fr')?'fr':'en',music:true,hunts:0,furthest:0,save:null};
let stored=true;
try{Object.assign(prefs,JSON.parse(localStorage.getItem(key)||'{}'))}catch{stored=false}
if(!route.includes(prefs.save?.ch))prefs.save=null;
if(![0,1,2].includes(prefs.difficulty))prefs.difficulty=1;
try{localStorage.setItem(key,JSON.stringify(prefs))}catch{stored=false}
let fr=prefs.lang==='fr',strings=words(fr),t=strings.t;
let screen='home',last,angle=0,view,s,ch=11,progress=false,back,buttons=[],selection=0;
let messageTime=0,hitTime=0,hp=100,serial=0,wheel=0,source='keyboard';
const game=simulation({sinf:Math.sin,cosf:Math.cos,atan2f:Math.atan2,fmodf:(x,y)=>x%y});
const audio=new Sound();
audio.enabled=prefs.music;
function store(){try{localStorage.setItem(key,JSON.stringify(prefs))}catch{stored=false}}
const keys=new Set();
let drag=null,stick=null,joyX=0,joyY=0,run=false,padX=0,padY=0,previous=[];
function resetInput(){
 keys.clear();drag=stick=null;joyX=joyY=padX=padY=0;run=false;
 $('#stick i').style.transform='none';all('#pad .active').forEach(el=>el.classList.remove('active'));
}
function select(index){
 if(!buttons.length)return;
 buttons[selection]?.classList.remove('chosen');
 selection=(index+buttons.length)%buttons.length;
 const b=buttons[selection];b.classList.add('chosen');
 if(!veil.hidden)b.scrollIntoView({block:'nearest'});
}
function action(label,fn,root=panel,badge=''){
 const el=document.createElement('button');const n=buttons.length;
 if(root.id==='menu'||root===panel){el.className='action';el.innerHTML='<i class="diamond"></i>'}
 el.append(document.createTextNode(label));
 if(badge){const b=document.createElement('b');b.textContent=badge;el.append(b)}
 el.onpointerenter=()=>select(n);el.onfocus=()=>select(n);
 el.onclick=()=>{audio.play('ClothLift',.28);fn()};
 buttons.push(el);root.append(el);
 if(n===0)select(0);
}
function modal(name,label,headline,cancel,wide=false){
 screen=name;$('#title').inert=true;back=cancel;resetInput();buttons=[];selection=0;
 panel.className=wide?'wide':'';
 panel.innerHTML='<small class="kicker"></small><h2></h2>';
 $('.kicker').textContent=label;$('#panel h2').textContent=headline;panel.scrollTop=0;
 veil.hidden=false;
 if(audio.music)audio.music.volume=.16;
}
function para(text){const p=document.createElement('p');p.style.whiteSpace='pre-line';p.textContent=text;panel.append(p)}
function grid(cls='folio'){const box=document.createElement('div');box.className=cls;panel.append(box);return box}
const difficulty=()=>t(['Easy','Normal','Hard'],['Facile','Normal','Difficile'])[prefs.difficulty];
const chapterName=i=>i===11?t('Prologue','Prologue'):i===10?t('Dojo','Dojo'):i>11?t('Beast hunts','Chasses'):t('Chapter ','Chapitre ')+String(i+1).padStart(2,'0');
function soundIcon(){
 $('#waves').setAttribute('d',prefs.music?'M16 8q4 4 0 8m3-11q7 7 0 14':'M16 9l6 6m0-6-6 6');
 $('#audio').setAttribute('aria-pressed',String(prefs.music));
}
function mute(){
 prefs.music=audio.enabled=!audio.enabled;store();soundIcon();
 if(!prefs.music)audio.pause();else audio.song(screen==='home'?'Legacy':score[ch]);
}
function changeLanguage(){
 fr=!fr;prefs.lang=fr?'fr':'en';strings=words(fr);t=strings.t;store();home()
}
$('#audio').onclick=mute;$('#lang').onclick=changeLanguage;
$('#fullscreen').hidden=!document.fullscreenEnabled;
$('#fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('#fullscreen').hidden=true}};
for(let i=0;i<55;i++){
 const a=document.createElement('i');a.style.cssText='left:'+Math.random()*99+'%;animation-delay:-'+Math.random()*14+'s;animation-duration:'+(5+Math.random()*9)+'s';$('#sparks').append(a);
}
function home(){
 $('#title').inert=false;
 screen='home';resetInput();progress=false;buttons=[];selection=0;back=null;
 play.hidden=veil.hidden=loader.hidden=true;title.hidden=false;
 if(audio.music)audio.song('Legacy');
 document.documentElement.lang=prefs.lang;$('#subtitle').textContent=t('Voice of the Beasts','La voix des bêtes');
 $('#lang').textContent=prefs.lang.toUpperCase();soundIcon();
 const menu=$('#menu');menu.replaceChildren();
 const add=(name,fn)=>action(name,fn,menu);
 if(prefs.save)add(t('Continue','Continuer'),()=>enter(prefs.save.ch,true,prefs.save));
 add(prefs.save?t('Chapters','Chapitres'):t('New Game','Nouvelle partie'),prefs.save?chapters:newGame);
 add(t('Beast Hunts','Chasses'),hunts);
 add(t('Training','Entraînement'),()=>enter(10));
 add(t('Controls & Settings','Commandes et options'),()=>settings(home));
 footer();
}
function footer(){
 $('#footer').innerHTML=source==='pad'?'<span><kbd>↕</kbd>'+t('Navigate','Naviguer')+'</span><span><kbd>✕</kbd>'+t('Select','Choisir')+'</span>':'<span><kbd>↑</kbd><kbd>↓</kbd>'+t('Navigate','Naviguer')+'</span><span><kbd>'+t('Enter','Entrée')+'</kbd>'+t('Select','Choisir')+'</span>';
}
function newGame(){
 modal('new','Ember',t('Choose difficulty','Choisis la difficulté'),home);
 if(!stored)para(t('Storage is unavailable. Progress will last for this session only.','Stockage indisponible. La progression sera conservée pendant cette session uniquement.'));
 if(prefs.save)para(t('Starting again replaces the current checkpoint. Unlocked chapters and hunts are kept.','Repartir remplace le point de sauvegarde actuel. Les chapitres et chasses restent acquis.'));
 t(['Easy','Normal','Hard'],['Facile','Normal','Difficile']).forEach((label,i)=>action(label,()=>{prefs.difficulty=i;enter(11,true)}));
 action(t('Back','Retour'),home);select(prefs.difficulty)
}
function chapters(){
 modal('chapters',t('The time stone','La pierre du temps'),t('Chapters','Chapitres'),home,true);
 const box=grid();
 route.forEach((id,i)=>{
  if(i<=prefs.furthest)action(strings.places[id],()=>enter(id,false),box,String(i).padStart(2,'0'));
  else{const span=document.createElement('span');span.textContent=chapterName(id);box.append(span)}
 });
 action(t('New Game','Nouvelle partie'),newGame);action(t('Back','Retour'),home);
}
function hunts(){
 const count=prefs.hunts.toString(2).split('1').length-1;
 modal('hunts',count+' / 9',t('Beast Hunts','Chasses'),home,true);
 const box=grid();
 for(let id=12;id<=20;id++)action(strings.places[id],()=>enter(id),box,(prefs.hunts&(1<<(id-12)))?'✓':String(id-11).padStart(2,'0'));
 action(t('Back','Retour'),home)
}
function settings(cancel,idx=0){
 modal('settings','Ember',t('Controls & Settings','Commandes et options'),cancel,true);
 const box=grid('keys');
 const controls=[
 [t('Move','Déplacement'),'WASD / ZQSD'],[t('Camera','Caméra'),t('Drag / R stick','Glisser / Stick D')],
 [t('Sprint','Courir'),'Shift / L3'],[t('Jump twice','Double saut'),t('Space','Espace')+' / ✕'],
 [t('Punch','Poing'),'J / □'],[t('Heavy punch','Poing fort'),'K / R1'],
 [t('Kick','Pied'),'U / △'],[t('Heavy kick','Pied fort'),'I / R2'],
 [t('Guard','Garde'),'G / L1'],[t('Dodge','Esquive'),'L / ○'],
 [t('Heal','Soin'),'H / ↑'],[t('Elements','Éléments'),'V / L2'],
 [t('Interact','Action'),'E / △'],[t('Pause','Pause'),'Esc / Options']
 ];
 for(const [a,b] of controls){const row=document.createElement('div');row.textContent=a;const val=document.createElement('strong');val.textContent=b;row.append(val);box.append(row)}
 para(t('Chain three hits for a finisher.','Enchaîne trois coups pour une attaque finale.')+'    JJK   ·   UUI   ·   JUK   ·   KJI');
 action(t('Difficulty','Difficulté')+'  ·  '+difficulty(),()=>{prefs.difficulty=(prefs.difficulty+1)%3;if(s)game.option(7,prefs.difficulty);store();settings(cancel,0)});
 action(t('Sound','Son')+'  ·  '+(prefs.music?t('On','Activé'):t('Off','Coupé')),()=>{mute();settings(cancel,1)});
 action(t('Back','Retour'),cancel);select(idx);
}
function pause(){
 if(screen==='loading')return;
 modal('pause',chapterName(ch),strings.places[ch],resume);
 action(t('Resume','Reprendre'),resume);
 if(ch===10){
  action(s[41]?t('Passive opponent','Adversaire passif'):t('Start sparring','Lancer le duel'),()=>{game.option(1,1);game.option(2,+!s[41]);resume()});
  action(s[40]?t('Solo practice','Entraînement solo'):t('Bring back Jade','Faire revenir Jade'),()=>{game.option(1,+!s[40]);resume()});
 }
 action(t('Retry checkpoint','Reprendre au dernier point'),retry);
 action(t('Controls & Settings','Commandes et options'),()=>settings(pause));
 if(ch===11)action(t('Skip prologue','Passer le prologue'),()=>{if(progress)prefs.furthest=Math.max(1,prefs.furthest);enter(0,progress)});
 action(t('Main menu','Menu principal'),home);
}
function resume(){
 resetInput();screen='playing';title.hidden=veil.hidden=loader.hidden=true;play.hidden=false;last=performance.now();
 if(audio.enabled)audio.song(score[ch]);
}
function retry(){game.retry();refresh();resume()}
function refresh(){
 game.advance(0,0,0,0,0,0);
 hp=s[4];serial=s[47];hitTime=messageTime=0;audio.tick(s,0);
 $('#damage').style.opacity=0;$('#toast').textContent='';$('#hit').textContent='';
 angle=view.render(s,0);hud(0);checkpoint()
}
function checkpoint(){
 if(!progress||s[124]||s[125])return;
 const prev=prefs.save;
 if(prev&&prev.ch===ch&&prev.cp===s[127]&&prev.mask===s[128]&&prev.power===s[130])return;
 prefs.save={ch,cp:s[127],mask:s[128],power:s[130]};
 prefs.furthest=Math.max(prefs.furthest,route.indexOf(ch));store();
 if(prev&&prev.ch===ch&&s[127]>prev.cp)toast(stored?t('Checkpoint saved','Progression sauvegardée'):t('Checkpoint','Point de reprise'));
}
function failed(error){
 console.error(error);loader.hidden=true;play.hidden=true;
 modal('error','Ember',t('Unable to load the scene','Chargement impossible'),home);
 para(error.message);para(t('Use a recent browser with WebGL 2 and keep the game folder together.','Utilise un navigateur récent avec WebGL 2 et garde les fichiers du jeu ensemble.'));
 action(t('Retry','Réessayer'),()=>enter(ch,progress,progress?prefs.save:null));
 action(t('Main menu','Menu principal'),home);
}
async function enter(id,save=false,restored=null){
 ch=id;progress=save;screen='loading';resetInput();veil.hidden=title.hidden=play.hidden=true;loader.hidden=false;
 $('#loader small').textContent=chapterName(ch);$('#loader h2').textContent=strings.places[ch];
 $('#loader p').textContent=strings.pages[ch]||t('Read the attack markings and strike after a perfect dodge.','Observe les attaques et frappe après une esquive parfaite.');
 audio.song(score[ch]);
 try{
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  view??=createView($('#world'),game);
  game.startChapter(ch,prefs.difficulty,restored?.cp||0,restored?.mask||0);
  if(Number.isInteger(restored?.power))game.equip(restored.power);
  s=new Float32Array(game.memory.buffer,game.advance(0,0,0,0,0,0),192);
  await view.enter(ch);
  refresh();loader.hidden=true;
  if(restored||(ch>=10&&ch!==11)){resume();return}
  modal('story',chapterName(ch),strings.places[ch],resume);
  para(strings.pages[ch]);
  action(ch===11?t('Defend the castle','Défendre le château'):t('Continue','Continuer'),resume);
  if(ch===11)action(t('Skip prologue','Passer le prologue'),()=>enter(0,progress));
 }catch(e){failed(e)}
}
function finished(){
 const lost=!!s[125],hunt=ch>11,final=ch===9;
 const next=route[route.indexOf(ch)+1];
 if(!lost){
  if(hunt)prefs.hunts|=1<<(ch-12);
  if(progress){
   prefs.furthest=Math.max(prefs.furthest,route.indexOf(ch)+(final?0:1));
   if(!final)prefs.save={ch:next,cp:0,mask:0};
   else prefs.save={ch:9,cp:0,mask:0,power:5};
  }
  store();audio.play(final?'LastBlow':'Shatter',.66);
 }
 modal('result',strings.places[ch],lost?t('Fallen','Défaite'):final?t('Dawn over Kiri','L’aube sur Kiri'):hunt?t('Hunt complete','Chasse réussie'):ch===11?t('The child is safe','L’enfant est sauf'):t('Chapter complete','Chapitre terminé'),lost?retry:home);
 if(final&&!lost)para(t('The last blow scatters the demon into the wind. For the first time since the siege, the bells of Kiri ring for the living.','Le dernier coup disperse le démon dans le vent. Pour la première fois depuis le siège, les cloches de Kiri sonnent pour les vivants.'));
 if(ch===11&&!lost)para(t('Your father falls to Aldren. The panther delivers you to his friend in the forest.','Ton père tombe sous les coups d’Aldren. La panthère te confie à son ami dans la forêt.'));
 if(lost)action(t('Retry checkpoint','Réessayer'),retry);
 else if(hunt||final)action(t('Beast Hunts','Chasses'),hunts);
 else action(t('Next','Suite')+'  ·  '+strings.places[next],()=>enter(next,progress));
 if(hunt&&!lost)action(t('Fight again','Rejouer'),retry);
 if(lost)action(t('Controls & Settings','Commandes et options'),()=>settings(finished));
 action(t('Main menu','Menu principal'),home);
}
function elements(){
 if(screen!=='playing'||!s[131])return;
 modal('elements',t('Infusion','Imprégnation'),t('Choose an element','Choisis un élément'),resume);
 wheel=s[130];
 for(let id=0;id<=s[131];id++)action(strings.elements[id]+(s[152]===id&&id&&s[40]?t('  ·  Weakness','  ·  Faiblesse'):''),()=>{game.equip(id);resume()});
 select(wheel)
}
function toast(text){$('#toast').textContent=text;messageTime=1.6}
function text(q,value){const el=$(q);if(el.textContent!==value)el.textContent=value}
function html(q,value){const el=$(q);if(el.lastHtml!==value){el.innerHTML=value;el.lastHtml=value}}
function bar(q,x,max){
 const val='scaleX('+clamp(x/Math.max(1,max),0,1)+')';
 for(const el of all(q+' .rail>*'))if(el.style.transform!==val)el.style.transform=val;
}
const glyph=(key,pad,label)=>source==='pad'?pad:touch?label:key;
const kbd=k=>'<kbd>'+k+'</kbd>';
function hud(dt){
 const fight=!!s[40],goal=s[134],pad=source==='pad',id=s[132],keyJump=glyph(t('Space','Espace'),'✕',t('Jump','Saut'));
 const guard=glyph('G','L1',t('Guard','Garde')),dodge=glyph('L','○',t('Dodge','Esquive')),cut=glyph('J','□',t('Hit','Coup'));
 const act=glyph('E','△',t('Use','Action'));
 if(messageTime>0&&(messageTime-=dt)<=0)text('#toast','');
 text('#who',ch===11?t('Father','Le père'):'Ember');text('#life',s[4]+' / '+s[123]);bar('#hero',s[4],s[123]);
 $('#foe').hidden=!fight;
 const name=ch===0?t(['Ash scout','River outlaw','Camp guard','Bandit captain','Bramble'],['Éclaireur','Pillard','Sentinelle','Capitaine','Ronce'])[s[61]]:strings.names[id];
 if(fight){
  text('#foe .name b',name||'');text('#foe .name span',(s[152]?strings.elements[s[152]]+'  ·  ':'')+s[24]+' / '+s[75]);bar('#foe',s[24],s[75]);
 }
 $('#power').hidden=!s[131];$('#pouch').hidden=ch===11;
 html('#pouch',kbd(pad?'↑':'H')+t('Heal','Soin')+' × '+s[129]);
 html('#power',kbd(pad?'L2':'V')+strings.elements[s[130]]);
 const marker=$('#goal');marker.hidden=!(goal&&goal!==13);
 if(!marker.hidden){
  const [x,y,z]=view.project(s[72],s[74]+103,s[73]);
  const dx=s[72]-s[0],dz=s[73]-s[1],a=Math.atan2(dx,-dz)-angle;
  const off=z>1||z< -1||Math.abs(x)>.84||Math.abs(y)>.6;
  marker.style.left=(off?50+42*Math.sin(a):50+x*50)+'%';
  marker.style.top=(off?50-28*Math.cos(a):50-y*50)+'%';
  marker.firstElementChild.textContent=off?'↑':'';
  marker.firstElementChild.style.transform=off?'rotate('+a+'rad)':'rotate(45deg)';
  marker.classList.toggle('edge',off);
  text('#goal span',Math.round(Math.hypot(dx,dz)*.01)+' m');
 }
 const target=$('#target'),[tx,ty,tz]=view.project(s[20],s[153]+(id===11?176:108),s[21]);
 target.hidden=!fight||s[24]===0||tz>1||goal===15;
 target.style.left=50+tx*50+'%';target.style.top=50-ty*50+'%';
 if(hp>s[4])$('#damage').style.opacity=.83;
 else if(!s[7])$('#damage').style.opacity=0;
 hp=s[4];
 if(serial!==s[47]){
  serial=s[47];hitTime=.59;
  text('#hit',s[48]===8?t('Block','Garde'):s[50]?'−'+s[50]:'');
  $('#hit').style.color=s[49]?'#ff8b76':'#ffdf95';
  const [x,y]=view.project(s[51],s[77]+158,s[52]);$('#hit').style.left=50+x*50+'%';$('#hit').style.top=50-y*50+'%';
 }
 hitTime-=dt;$('#hit').style.opacity=clamp(hitTime*4,0,1);$('#hit').style.marginTop=(hitTime-.59)*72+'px';
 html('#combo',s[14]>1?'<strong>'+s[14]+'</strong> '+t('hits','coups')+'<br>'+s[15]+' '+t('damage','dégâts'):'');
 let mission=goal===15?t('Intercept Kohaku at the torii','Intercepte Kohaku au torii'):strings.goals[goal];
 if(!goal)mission=ch===11?t('Hold Aldren back','Retiens Aldren'):ch===7?t('Break the guard','Bats les gardes')+'  '+(s[155]+1)+' / 3':t('Defeat ','Vaincre ')+name;
 let info=ch===0?t('Sun seals','Sceaux solaires')+'  '+s[76]+' / 3':ch===10?'JJK  ·  UUI  ·  JUK  ·  KJI':'';
 let call='',danger=false;
 if(goal===4)info=Array.from(s.subarray(144,147),v=>['↑','→','↓','←'][(Math.round(v)+40)%4]).join('    ');
 if(s[133]>=0)call=kbd(act)+'  '+(s[133]===3?t('Turn winch','Tourner le treuil'):t('Rotate dial','Tourner le cadran'));
 else if(goal===12)call=t('Hold ','Maintenir ')+kbd(keyJump);
 else if(goal===10||goal===11)call=kbd(goal===10?'←':'→')+' + '+kbd(keyJump);
 else if(s[88]&&s[85]<0)call=kbd(keyJump)+(s[88]===2?t(' twice · Double jump',' × 2 · Double saut'):t(' · Jump onto the ledge',' · Sauter vers la prise'));
 if(fight&&s[116]){
  const lesson=s[112],step=s[113];
  const lessons=t([['Land a light hit','Land a heavy hit'],['Block the strike','Parry at impact'],['Dodge a strike','Dodge at impact']],[['Place un coup léger','Place un coup fort'],['Bloque le coup','Pare à l’impact'],['Esquive le coup','Esquive à l’impact']]);
  const label=lessons[lesson]?.[prefs.difficulty===0&&lesson>0?0:step]||'';
  mission=label;info=t('Training','Apprentissage')+'  '+(step+1)+' / 2';
  const key=lesson===0?(step?glyph('K','R1',t('Heavy','Fort')):cut):lesson===1?guard:dodge;
  call=kbd(key)+' '+(s[117]===2?t('Now!','Maintenant !'):s[117]===1?t('Wait…','Attends…'):label);
  danger=s[117]===2
 }else if(s[174]){
  call=kbd(['',guard,dodge,cut][s[174]])+' '+t(['','Guard!','Dodge!','Strike!'],['','Garde !','Esquive !','Frappe !'])[s[174]];
  call+='<i class="timer" style="transform:scaleX('+clamp(s[175],0,1)+')"></i>';
  danger=true;
 }else if(s[156]){
  danger=s[156]!==5;
  call=s[156]===5?t('Stand inside the green circle','Entre dans le cercle vert'):s[156]===2?kbd(keyJump)+' '+t('Jump the wave','Saute la vague'):kbd(dodge)+' '+t('Leave the marked area','Sors de la zone');
 }else if(fight&&s[103]&&s[102]>=0&&s[102]<.35&&!s[100]){
  danger=true;call=kbd(dodge)+' '+t('Dodge','Esquive')+(!s[109]?'  /  '+kbd(guard)+' '+t('Parry','Pare'):'')
 }else if(s[95]>0)call=kbd(cut)+' '+t('Counter','Riposte');
 else if(s[107]>0)call=t('Perfect guard','Parade parfaite');
 text('#mission small',strings.places[ch]);text('#mission div',mission||'');text('#mission em',info);
 html('#callout',call);$('#callout').hidden=!call;$('#callout').classList.toggle('danger',danger);
 const tips=fight?[[cut,t('Strike','Frapper')],[pad?'R1':'K',t('Heavy','Fort')],[guard,t('Guard','Garde')],[dodge,t('Dodge','Esquive')]]:
 [[pad?t('L stick','Stick G'):t('WASD','ZQSD'),t('Move','Bouger')],[pad?'L3':'Shift',t('Run','Courir')],[keyJump,t('Jump','Saut')]];
 html('#tips',tips.map(([key,label])=>'<span>'+kbd(key)+label+'</span>').join(''));
 if(touch){
  const labels=t(['Heavy','H.Kick','Guard','Kick','Hit','Dodge','Jump'],['Fort','Pied +','Garde','Pied','Coup','Esquive','Saut']);
  if(s[133]>=0)labels[3]=t('Use','Action');
  all('#pad button').forEach((el,i)=>{if(el.textContent!==labels[i])el.textContent=labels[i]});
 }
}
function move(){
 const held=(...codes)=>+codes.some(k=>keys.has(k));
 let u=held('KeyD','ArrowRight')-held('KeyA','KeyQ','ArrowLeft')+joyX+padX;
 let v=held('KeyW','KeyZ','ArrowUp')-held('KeyS','ArrowDown')+joyY+padY;
 const d=Math.max(1,Math.hypot(u,v));u/=d;v/=d;
 return [u*Math.cos(angle)+v*Math.sin(angle),u*Math.sin(angle)-v*Math.cos(angle)]
}
function press(k){
 if(screen!=='playing')return;
 if(k==='pause')return pause();
 if(k==='element')return elements();
 if(k==='jump')game.leap();
 if(k==='dodge')game.evade(...move());
 if(k==='use'||(k==='2'&&s[133]>=0)){if(game.interact())audio.play('StrikeSteel');return}
 if(k==='heal'){const n=game.heal();if(n)toast('+'+n+' HP');return}
 if(['0','1','2','3'].includes(k))game.pressKey(Number(k));
 if(k==='center')view.center();
 if(k==='run')run=!run;
}
function menuKey(k){
 if(screen==='loading')return;
 if(k==='up'||k==='down'||k==='left'||k==='right'){
  const multi=buttons[selection]?.parentElement.className==='folio'&&innerWidth>innerHeight*.8;
  const delta=(k==='up'||k==='down')&&multi?2:1;
  select(selection+(['up','left'].includes(k)?-delta:delta));
 }else if(k==='accept')buttons[selection]?.click();
 else if(k==='back')back?.()
}
$('#pause').onclick=pause;$('#power').onclick=elements;$('#pouch').onclick=()=>press('heal');
const mapping={Space:'jump',KeyL:'dodge',KeyH:'heal',KeyE:'use',KeyJ:'0',KeyK:'1',KeyU:'2',KeyI:'3',KeyV:'element',KeyG:'guard',Escape:'pause',KeyP:'pause',KeyR:'center'};
const nav={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',KeyW:'up',KeyS:'down',KeyZ:'up',Enter:'accept',Space:'accept',Escape:'back',KeyV:'back'};
addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
 if(e.code==='Tab')return;
 if(screen==='home'&&e.code==='Enter'&&document.activeElement?.closest('#tools'))return;
 if(screen==='home'&&e.code.startsWith('Arrow'))document.activeElement?.blur();
 if(nav[e.code]||mapping[e.code])e.preventDefault();
 if(e.repeat)return;
 source='keyboard';if(screen==='home')footer();
 if(screen!=='playing'){menuKey(nav[e.code]);return}
 keys.add(e.code);press(mapping[e.code]);
});
addEventListener('keyup',e=>keys.delete(e.code));
function unfocus(){resetInput();if(screen==='playing')pause()}
addEventListener('blur',unfocus);
document.addEventListener('visibilitychange',()=>{if(document.hidden)unfocus()});
const world=$('#world');
world.onpointerdown=e=>{
 if(screen!=='playing'||drag)return;
 world.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY}
};
world.onpointermove=e=>{
 if(drag?.id!==e.pointerId||screen!=='playing')return;
 view.look((drag.x-e.clientX)*.005,(e.clientY-drag.y)*.004);
 drag.x=e.clientX;drag.y=e.clientY
};
world.onlostpointercapture=()=>drag=null;
world.onwheel=e=>{if(screen==='playing')view.pan(e.deltaY*.0007)};
const stickEl=$('#stick');
function joystick(e){
 if(stick!==e.pointerId)return;
 const box=stickEl.getBoundingClientRect();
 const x=(e.clientX-box.left-box.width*.5)/(box.width*.36),y=(box.top+box.height*.5-e.clientY)/(box.height*.36);
 const len=Math.max(1,Math.hypot(x,y));
 joyX=x/len;joyY=y/len;
 $('#stick i').style.transform='translate('+joyX*83+'%,'+(-joyY*83)+'%)'
}
stickEl.onpointerdown=e=>{stick=e.pointerId;stickEl.setPointerCapture(stick);joystick(e)};
stickEl.onpointermove=joystick;
stickEl.onlostpointercapture=()=>{stick=null;joyX=joyY=0;$('#stick i').style.transform='none'};
for(const b of all('#pad button')){
 const k=b.dataset.key;
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(k);b.classList.add('active');press(k)};
 b.onlostpointercapture=()=>{keys.delete(k);b.classList.remove('active')};
}
let controller=true,axisNav=0;
function gamepad(dt){
 if(!controller)return;
 let pad;
 try{pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean)}catch{controller=false;return}
 if(!pad){padX=padY=0;keys.delete('lb');keys.delete('a');previous=[];return}
 const a=i=>Math.abs(pad.axes[i]||0)>.17?pad.axes[i]:0;
 const down=pad.buttons.map(b=>b.pressed),newPress=down.map((v,i)=>v&&!previous[i]);
 previous=down;
 if(newPress.some(Boolean)&&source!=='pad'){source='pad';if(screen==='home')footer()}
 if(screen!=='playing'){
  if(newPress[0])menuKey('accept');
  else if(newPress[1]||newPress[9]||newPress[6])menuKey('back');
  else for(let j=12;j<16;j++)if(newPress[j])menuKey(['up','down','left','right'][j-12]);
  const dir=Math.abs(a(1))>.6?Math.sign(a(1)):0;
  if(dir&&dir!==axisNav)menuKey(dir<0?'up':'down');
  axisNav=dir;return
 }
 padX=a(0);padY=-a(1);
 view.look(a(2)*dt*2.7,a(3)*dt*1.6);
 for(const [id,key] of [[4,'lb'],[0,'a']])keys[down[id]?'add':'delete'](key);
 ['jump','dodge','0','2','guard','1','element','3',null,'pause','run','center','heal'].forEach((key,i)=>{if(newPress[i])press(key)})
}
function tick(now){
 const dt=clamp((now-last)*.001||0,0,.085);last=now;
 if(!document.hidden)gamepad(dt);
 if(screen==='playing'&&!document.hidden)try{
  const [x,z]=move();
  game.advance(dt,x,z,run||keys.has('ShiftLeft')||keys.has('ShiftRight')||Math.hypot(joyX,joyY)>.88,keys.has('KeyG')||keys.has('guard')||keys.has('lb'),keys.has('Space')||keys.has('jump')||keys.has('a'));
  angle=view.render(s,dt);hud(dt);audio.tick(s,dt);checkpoint();
  if(s[124]||s[125])finished();
 }catch(e){failed(e)}
 requestAnimationFrame(tick)
}
home();requestAnimationFrame(tick);
