'use strict';
(() => {
const VIP_BOTS_HASH = '21b6ea4424c238067e3be9c4f47404278f37fbf173ac58d20034e29a243bcad9';
const VIP_KEY = 'wmkrix_101_vip_bots';
const NICK_KEY = 'wmkrix_101_nick';
const WS_URL = 'wss://stone.wmkrix2.workers.dev/ws';
const SUITS = ['S','H','C','D'];
const SYMBOL = {S:'♠',H:'♥',C:'♣',D:'♦'};
const SUIT_NAME = {S:'пики',H:'червы',C:'трефы',D:'бубны'};
const RANKS = ['6','7','8','9','10','J','Q','K','A'];
const LEVEL = {easy:'Легкий',medium:'Средний',hard:'Сложный'};
const BOT_NAMES = ['Мира','Кай','Нокс'];
const POINTS = {'6':6,'7':7,'8':8,'9':9,'10':10,J:2,Q:3,K:4,A:11};
const shuffle = (a,random=Math.random) => { for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; };
const deck36 = () => SUITS.flatMap(s=>RANKS.map(r=>({id:s+r,s,r})));
const label = c => SYMBOL[c.s]+c.r;
const clone = x => JSON.parse(JSON.stringify(x));
const current = s => s.players[s.turn];
const top = s => s.discard.at(-1);
const active = s => s.players.filter(p=>!p.out);
function player(id,name,isBot=false,level='medium'){return {id,name,isBot,level,score:0,out:false,hand:[],declared:false};}
function event(s,message){s.log.unshift(message);s.log=s.log.slice(0,15);}
function refill(s){if(!s.deck.length && s.discard.length>1){const last=s.discard.pop();s.deck=shuffle(s.discard);s.discard=[last];event(s,'Отбой перемешан в новую колоду.');}}
function take(s,p,n){const cards=[];for(let i=0;i<n;i++){refill(s);if(!s.deck.length)break;const c=s.deck.pop();p.hand.push(c);cards.push(c);}if(cards.length){p.declared=false;}return cards;}
function nextIndex(s,from=s.turn){for(let i=1;i<=s.players.length;i++){const n=(from+i)%s.players.length;if(!s.players[n].out)return n;}return from;}
function advance(s){s.turn=nextIndex(s);s.drawn=false;s.drawnId=null;}
// Special cards resolve once, immediately against the next active player.
function skipCount(c){if(c.r==='6')return 1;if(c.r==='7')return 2;if(c.s==='S'&&c.r==='K')return 4;if(c.r==='A')return 0;return null;}
function applySkip(s,c){const n=skipCount(c);if(n===null)return false;const p=current(s);const got=take(s,p,n);
 s.lastEffect={id:p.id,count:got.length,rank:c.r};
 event(s,`${p.name}: ${n?`+${got.length} карт, `:''}пропуск хода.`);advance(s);return true;}
function setRequestedSuit(s,p,suit){s.requestedSuit=suit;s.pendingSuit=null;event(s,`${p.name}: заказаны ${SUIT_NAME[suit]}.`);}
function openingSuit(s){const p=current(s);if(p.isBot)setRequestedSuit(s,p,botSuit(p.hand,p.level||'medium',s,p));else s.pendingSuit='opening';}
function newGame(players,random=Math.random){const s={players:clone(players),round:0,phase:'playing',turn:0,deck:[],discard:[],requestedSuit:null,pendingSuit:null,drawn:false,drawnId:null,lastEffect:null,log:[],rev:0,result:null,lastAction:null};return newRound(s,random);}
function newRound(s,random=Math.random){s.round++;s.phase='playing';s.result=null;s.log=[];s.deck=shuffle(deck36(),random);s.discard=[];s.requestedSuit=null;s.pendingSuit=null;s.drawn=false;s.drawnId=null;s.lastEffect=null;s.lastAction=null;
 for(const p of s.players){p.hand=[];p.declared=false;}
 for(let n=0;n<4;n++)for(const p of active(s))p.hand.push(s.deck.pop());
 s.turn=s.players.findIndex(p=>!p.out);if(s.round>1){for(let i=1;i<s.round;i++)s.turn=nextIndex(s);}
 const c=s.deck.pop();s.discard.push(c);event(s,`Раунд ${s.round}: открыта ${label(c)}.`);if(c.r==='Q')openingSuit(s);else applySkip(s,c);s.rev++;return s;
}
function legal(s,c){if(s.phase!=='playing'||s.pendingSuit)return false;
 if(!eightOpen(s)&&s.drawn&&s.drawnId!==c.id)return false;
 if(c.r==='Q')return true;
 if(s.requestedSuit)return c.s===s.requestedSuit;
 return c.s===top(s).s||c.r===top(s).r;
}
function handPoints(hand){if(hand.length===1){const c=hand[0];if(c.r==='Q')return c.s==='S'?40:20;if(c.r==='K'&&c.s==='S')return 60;}return hand.reduce((sum,c)=>sum+(c.r==='K'&&c.s==='S'?40:POINTS[c.r]),0);}
function finish(s,p,c){const bonus=c.r==='Q'?(c.s==='S'?40:20):0;const rows=[];
 for(const q of active(s)){const before=q.score;const add=q.id===p.id?0:handPoints(q.hand)+bonus;q.score+=add;let reset=false;if(q.score===101){q.score=0;reset=true;}if(q.score>=102)q.out=true;rows.push({id:q.id,name:q.name,add,before,score:q.score,reset,out:q.out});if(q.id!==p.id)event(s,`${q.name}: +${add} очк.${reset?' · ровно 101 → 0':q.out?' · выбывает':''}`);}
 const survivors=active(s);s.phase=survivors.length<=1?'tournamentEnd':'roundEnd';s.result={winner:p.id,winnerName:p.name,champion:survivors.length===1?survivors[0].name:null,rows,bonus};event(s,`${p.name} выигрывает раунд!`);}
// Верхняя восьмёрка требует закрытия; доступен весь добор, кроме самой верхней карты.
function eightOpen(s){return top(s)?.r==='8';}
function hasStock(s){return s.deck.length>0||s.discard.length>1;}
function canDraw(s){if(s.phase!=='playing'||s.pendingSuit)return false;if(eightOpen(s))return hasStock(s);if(s.drawn)return false;return !current(s).hand.some(c=>legal(s,c));}
function canPass(s){if(s.phase!=='playing'||s.pendingSuit)return false;if(eightOpen(s))return !hasStock(s)&&!current(s).hand.some(c=>legal(s,c));return s.drawn;}
function completePlay(s,p,c){if(c.r==='8'){if(!p.hand.length)finish(s,p,c);return;}
 if(skipCount(c)!==null){advance(s);applySkip(s,c);}else if(p.hand.length)advance(s);
 if(!p.hand.length)finish(s,p,c);
}
function act(s,id,a){if(!s||s.phase!=='playing'||current(s)?.id!==id||!a)return false;const p=current(s);let c;
 if(s.pendingSuit){if(a.type!=='chooseSuit'||!SUITS.includes(a.suit))return false;
  const pending=s.pendingSuit;setRequestedSuit(s,p,a.suit);
  if(pending==='played')completePlay(s,p,top(s));
 }
 else if(a.type==='declare'){if(p.hand.length!==1||p.declared)return false;p.declared=true;event(s,`${p.name}: 101!`);}
 else if(a.type==='play'){c=p.hand.find(x=>x.id===a.card);if(!c||!legal(s,c))return false;
  p.hand=p.hand.filter(x=>x.id!==c.id);s.discard.push(c);s.lastAction={kind:'play',id:p.id,card:c,rev:s.rev+1};event(s,`${p.name} → ${label(c)}.`);
  s.requestedSuit=null;s.drawn=false;s.drawnId=null;s.lastEffect=null;
  if(p.hand.length===1&&!p.declared){p.declared=true;event(s,`${p.name}: 101!`);}else if(p.hand.length!==1)p.declared=false;
  if(c.r==='Q'&&!p.isBot){s.pendingSuit='played';}
  else{if(c.r==='Q')setRequestedSuit(s,p,botSuit(p.hand,p.level||'medium',s,p));completePlay(s,p,c);}
 }
 else if(a.type==='draw'||a.type==='pass'){
  if(a.type==='pass'&&canPass(s)){s.lastEffect=null;event(s,`${p.name}: пас.`);advance(s);}
  else if(a.type==='draw'&&canDraw(s)){s.lastEffect=null;const got=take(s,p,1);s.lastAction={kind:'draw',id:p.id,count:got.length,rev:s.rev+1};if(got.length){s.drawn=!eightOpen(s);s.drawnId=s.drawn?got[0].id:null;event(s,`${p.name} берет карту.`);}
   else{event(s,'Колода пуста: вынужденный пропуск.');advance(s);}}
  else return false;
 }else return false;
 s.rev++;return true;
}
function botSuit(hand,level,s,p){if(level==='easy')return SUITS[Math.floor(Math.random()*4)];const count=x=>hand.filter(c=>c.s===x).length;
 const rival=s.players[nextIndex(s)];const threat=level==='hard'&&rival?.hand.length<=2;
 // Use only visible evidence: suits opponents drew against/passed are not guaranteed absent.
 // In this host-authoritative game the hard bot uses the next opponent's actual hand as requested.
 return SUITS.slice().sort((a,b)=>{const weight=x=>count(x)*3+(threat&&!rival.hand.some(c=>c.s===x)?12:0);return weight(b)-weight(a);})[0];}
function botAction(s){const p=current(s),level=p.level||'medium';if(s.pendingSuit)return {type:'chooseSuit',suit:botSuit(p.hand,level,s,p)};
 const choices=p.hand.filter(c=>legal(s,c));if(!choices.length)return {type:canPass(s)?'pass':'draw'};
 let c=choices[0];if(level!=='easy'){const rival=s.players[nextIndex(s)],threat=rival.hand.length<=2;const weight=x=>{let v=POINTS[x.r];if(x.s==='S'&&x.r==='K')v=45;if(x.s==='S'&&x.r==='Q')v=28;if(x.r==='A')v=18;
  if(level==='hard'){if(x.r==='Q')v-=30;if(['6','7','A'].includes(x.r))v-=13;if(threat&&(x.r==='7'||(x.r==='K'&&x.s==='S')))v+=55;if(threat&&x.r==='Q')v+=25;if(x.r==='Q'&&p.hand.length===1)v+=100;}return v;};c=choices.slice().sort((a,b)=>weight(b)-weight(a))[0];}
 return {type:'play',card:c.id};}
function removeFromGame(s,id){const p=s.players.find(x=>x.id===id);if(!p||p.out)return false;const was=current(s)?.id===id;s.deck.push(...p.hand);shuffle(s.deck);p.hand=[];p.out=true;event(s,`${p.name} покинул игру.`);if(s.phase==='playing'){if(active(s).length<=1){const last=active(s)[0];s.phase='tournamentEnd';s.pendingSuit=null;s.result={winner:last?.id,winnerName:last?.name||'—',champion:last?.name||'—',rows:[],bonus:0};}else if(was){const pending=s.pendingSuit;s.pendingSuit=null;advance(s);if(pending==='opening')openingSuit(s);else if(pending==='played'){s.requestedSuit=top(s).s;event(s,`Масть назначена автоматически: ${SUIT_NAME[s.requestedSuit]} (игрок покинул игру).`);}}}else if(active(s).length<=1){s.phase='tournamentEnd';if(s.result)s.result.champion=active(s)[0]?.name||'—';}s.rev++;return true;}
if(typeof document==='undefined'){if(typeof module!=='undefined')module.exports={deck36,player,newGame,newRound,act,legal,handPoints,botAction,canDraw,canPass,current,removeFromGame,VIP_BOTS_HASH};return;}
// UI and persistence ---------------------------------------------------------
const $=id=>document.getElementById(id);const store={get:k=>{try{return localStorage.getItem(k);}catch{return null;}},set:(k,v)=>{try{localStorage.setItem(k,v);}catch{}}};
const uid=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
const session={get:k=>{try{return sessionStorage.getItem(k);}catch{return null;}},set:(k,v)=>{try{sessionStorage.setItem(k,v);}catch{}},remove:k=>{try{sessionStorage.removeItem(k);}catch{}}};
const ME_KEY='wmkrix_101_me',ROOM_KEY='wmkrix_101_room_v2';
const me=session.get(ME_KEY)||uid();session.set(ME_KEY,me);
let vip=store.get(VIP_KEY)==='1',level='medium',mode='solo',state=null,net=null,botTimer=null,lastRenderRev=-1,lastActionRev=-1,lastRound=-1,toastTimer;
const nick=()=>($('nick').value.trim()||'Игрок').slice(0,24);
function status(id,text,error=false){$(id).textContent=text;$(id).classList.toggle('error',error);}
function toast(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2700);}
function showDialog(id){const d=$(id);if(!d.open)d.showModal();}
function closeDialog(id){if($(id).open)$(id).close();}
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function refreshVIP(){ $('vipBtn').textContent=vip?'👑 VIP-боты активны':'🔑 Ввести код';$('vipBtn').classList.toggle('active',vip);$('vipBtn').disabled=vip;document.querySelector('[data-level="hard"]').textContent=vip?'Сложный':'Сложный 🔒';if(net&&net.isHost()&&!state)renderRoom();}
function selectMode(m){mode=m;$('botTab').classList.toggle('selected',m==='solo');$('onlineTab').classList.toggle('selected',m==='online');$('botTab').setAttribute('aria-pressed',m==='solo');$('onlineTab').setAttribute('aria-pressed',m==='online');$('botSetup').hidden=m!=='solo';$('onlineSetup').hidden=m!=='online';}
function screen(name){for(const id of ['lobby','room','game'])$(id).hidden=id!==name;}
function cardNode(c,interactive=false){const e=el(interactive?'button':'div','card'+(['H','D'].includes(c.s)?' red':''));if(interactive)e.type='button';e.setAttribute('aria-label',`${c.r}, ${SUIT_NAME[c.s]}`);const corner=()=>{const v=el('span','corner');v.append(el('span','',c.r),el('span','',SYMBOL[c.s]));return v;};const b=corner();b.classList.add('bottom');e.append(corner(),el('span','pip',SYMBOL[c.s]),b);return e;}
function avatar(p){return el('span','avatar',p.isBot?'🤖':(p.name[0]||'?').toUpperCase());}
function animateCard(c,from,to){if(!from||!to||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const a=typeof from.getBoundingClientRect==='function'?from.getBoundingClientRect():from,b=typeof to.getBoundingClientRect==='function'?to.getBoundingClientRect():to;if(!a.width||!b.width)return;const f=c?cardNode(c):el('div','card back','♠');f.classList.add('fly-card');Object.assign(f.style,{left:`${a.left}px`,top:`${a.top}px`,width:`${a.width}px`,height:`${a.height}px`});document.body.append(f);requestAnimationFrame(()=>requestAnimationFrame(()=>{f.style.transform=`translate(${b.left-a.left}px,${b.top-a.top}px) scale(${b.width/a.width},${b.height/a.height})`;f.style.opacity='.4';}));setTimeout(()=>f.remove(),360);}
function localTurn(){return state?.phase==='playing'&&current(state)?.id===me&&(!net||net.ready());}
function startSolo(){const players=[player(me,nick())];for(let i=0;i<Number($('botCount').value);i++)players.push(player(uid(),BOT_NAMES[i],true,level));state=newGame(players);lastRenderRev=lastActionRev=lastRound=-1;screen('game');renderGame();scheduleBot();}
function showGame(){if($('game').hidden){screen('game');lastRenderRev=lastActionRev=lastRound=-1;}renderGame();}
function perform(a){if(!state||!localTurn())return;if(net&&!net.isHost()){net.send('action',{action:a,rev:state.rev});return;}commit(me,a);}
function commit(id,a){if(!act(state,id,a))return false;showGame();if(net)net.publish();scheduleBot();return true;}
function scheduleBot(){clearTimeout(botTimer);if(!state||state.phase!=='playing'||!current(state)?.isBot||(net&&(!net.isHost()||!net.ready())))return;const rev=state.rev;botTimer=setTimeout(()=>{if(state&&state.rev===rev&&(!net||(net.isHost()&&net.ready())))commit(current(state).id,botAction(state));},900+Math.floor(Math.random()*501));}
function renderGame(){if(!state)return;const s=state,p=s.players.find(x=>x.id===me),turn=current(s),mine=localTurn();const action=s.lastAction;const previousCard=action?.kind==='play'&&action.id===me?Array.from($('hand').children).find(n=>n.dataset.card===action.card.id):null;const previousOpponent=action?Array.from($('opponents').children).find(n=>n.dataset.player===action.id):null;const origin=(previousCard||previousOpponent?.querySelector('.mini-cards i'))?.getBoundingClientRect();$('roundTitle').textContent=`Раунд ${s.round}`;$('gameMode').textContent=net?`ОНЛАЙН · ${net.code}`:'ОДИНОЧНАЯ ИГРА';$('gameInvite').hidden=!net;
 const scores=$('scores');scores.replaceChildren();for(const q of s.players){const row=el('div','score-row'+(q.id===turn?.id&&s.phase==='playing'?' current':'')+(q.out?' out':''));const name=el('strong','',q.name+(q.id===me?' (ты)':'')+(q.out?' ×':''));row.append(avatar(q),name,el('span','score',String(q.score)));scores.append(row);}
 $('networkStatus').textContent=net?(net.ready()?`● Связь активна · ${net.isHost()?'ты хост':'гость'}`:'○ Нет связи / синхронизация') : '';
 $('feed').replaceChildren(...s.log.slice(0,6).map(x=>el('div','feed-item',x)));
 const opp=$('opponents');opp.replaceChildren();const myIndex=s.players.findIndex(x=>x.id===me);const opponents=s.players.map((_,i)=>s.players[(Math.max(0,myIndex)+i+1)%s.players.length]).filter(x=>x.id!==me&&!x.out);const pos=opponents.length===1?['top']:opponents.length===2?['left','right']:['left','top','right'];opponents.forEach((q,i)=>{const o=el('div',`opponent ${pos[i]}${q.id===turn?.id?' current':''}`);o.dataset.player=q.id;o.append(avatar(q),el('div','opponent-name',q.name+(q.declared?' · 101!':'')));const cards=el('div','mini-cards');for(let j=0;j<Math.min(q.hand.length,7);j++)cards.append(el('i'));o.append(cards,el('span','',`${q.hand.length} карт`));opp.append(o);});
 $('deckCount').textContent=`${s.deck.length} карт`;$('activeSuit').textContent=s.pendingSuit?(s.pendingSuit==='opening'?'Стартовая Дама: выбор масти':'Дама: выбор масти'):`Масть: ${SYMBOL[s.requestedSuit||top(s).s]} ${SUIT_NAME[s.requestedSuit||top(s).s]}`;
 if(lastRenderRev!==s.rev||lastRound!==s.round){$('discardPile').replaceChildren(cardNode(top(s)));}
 $('effectLabel').hidden=!s.lastEffect;$('effectLabel').textContent=s.lastEffect?(s.lastEffect.count?`+${s.lastEffect.count} карт · ход пропущен`:'Ход пропущен'):'';
 $('turnHint').textContent=s.phase!=='playing'?'Раунд завершен':s.pendingSuit?(mine?'Выбери масть':`${turn?.name||'—'} · выбор масти`):mine?(eightOpen(s)?'Закрой восьмёрку или возьми карту':s.drawn?'Сыграй взятой картой или пасуй':'Твой ход'):`Ход: ${turn?.name||'—'}${turn?.isBot?' · думает…':''}`;
 const drawing=mine&&canDraw(s),passing=mine&&canPass(s),eight=eightOpen(s);$('passBtn').disabled=eight?!passing:!(drawing||passing);$('drawDeck').disabled=!drawing;$('passBtn').textContent=eight||s.drawn?'Пас':'Взять';$('declareBtn').disabled=!mine||!!s.pendingSuit||p?.hand.length!==1||p?.declared;$('declareBtn').textContent=p?.declared?'101! ✓':'101!';
 $('handName').textContent=p?.out?'Ты выбыл':'Твоя рука';$('handCount').textContent=`${p?.hand.length||0} карт`;const hand=$('hand');const sig=JSON.stringify([p?.hand.map(c=>c.id),mine,s.requestedSuit,top(s).id,s.drawn,s.drawnId,s.pendingSuit,s.phase,s.round]);if(hand.dataset.sig!==sig){hand.dataset.sig=sig;hand.replaceChildren();const cards=p?.hand||[];hand.style.justifyContent=cards.length>8?'flex-start':'';cards.forEach((c,i)=>{const n=cardNode(c,true);n.dataset.card=c.id;const ok=mine&&legal(s,c);n.disabled=!ok;n.classList.toggle('playable',ok);n.style.setProperty('--tilt',`${Math.max(-9,Math.min(9,(i-(cards.length-1)/2)*3))}deg`);if(lastRound!==s.round)n.style.setProperty('--delay',`${Math.min(i,8)*45}ms`);else n.style.animation='none';n.addEventListener('click',()=>perform({type:'play',card:c.id}));hand.append(n);});}
 if(s.lastAction&&s.lastAction.rev>lastActionRev&&lastRound===s.round){const a=s.lastAction;if(a.kind==='draw'&&a.count){const target=a.id===me?$('hand').lastElementChild:Array.from(opp.children).find(n=>n.dataset.player===a.id)?.querySelector('.mini-cards i');if(target)animateCard(null,$('drawDeck'),target);}if(a.kind==='play')animateCard(a.card,origin||$('drawDeck'),$('discardPile'));}lastActionRev=s.lastAction?.rev??-1;lastRenderRev=s.rev;lastRound=s.round;
 if(s.phase==='playing'&&s.pendingSuit&&turn?.id===me){$('suitPrompt').textContent=s.pendingSuit==='opening'?'Выбери масть перед первым ходом.':'Выбери масть для следующего хода.';for(const b of document.querySelectorAll('[data-suit]'))b.disabled=!mine;showDialog('suitDialog');}else closeDialog('suitDialog');
 if(s.phase!=='playing')renderResult();else closeDialog('resultDialog');}
function renderResult(){const r=state.result;if(!r)return;$('resultTitle').textContent=state.phase==='tournamentEnd'?'🏆 Турнир завершен':'Раунд завершен';$('resultText').textContent=state.phase==='tournamentEnd'?`Победитель: ${r.champion||r.winnerName}`:`Победитель: ${r.winnerName}${r.bonus?` · финиш Дамой +${r.bonus}`:''}`;$('resultScores').replaceChildren(...r.rows.map(q=>el('div','feed-item',`${q.name}: ${q.before} + ${q.add} → ${q.score}${q.reset?' (сброс 101)':q.out?' (выбыл)':''}`)));$('nextRound').hidden=state.phase==='tournamentEnd'||!!(net&&!net.isHost());$('nextRound').disabled=!!(net&&!net.ready());showDialog('resultDialog');}
function nextRound(){if(!state||state.phase!=='roundEnd'||(net&&(!net.isHost()||!net.ready())))return;newRound(state);closeDialog('resultDialog');showGame();if(net)net.publish();scheduleBot();}
// Network adapter ------------------------------------------------------------
// Worker contract required: relay JSON text frames to the other sockets in
// the same ?room=XXXX, without rewriting the payload. No server game logic.
// Change only encode/decode if your Worker uses a different envelope.
const Wire={encode:m=>JSON.stringify(m),decode:raw=>{let m;try{m=JSON.parse(raw);for(let i=0;i<3&&m?.app!=='wmkrix-101';i++){const inner=m?.data??m?.message??m?.payload;if(typeof inner==='string')m=JSON.parse(inner);else if(inner&&typeof inner==='object')m=inner;else break;}}catch{return null;}return m?.app==='wmkrix-101'&&m.v===1?m:null;}};
const HEARTBEAT_MS=2000,HOST_TIMEOUT_MS=35000,GUEST_TIMEOUT_MS=45000,SERVER_TIMEOUT_MS=15000;
function roomCheckpoint(code){
 try{const c=JSON.parse(session.get(ROOM_KEY));return c?.code===code&&c.me===me&&typeof c.host==='string'&&Number.isInteger(c.term)&&Number.isInteger(c.seq)&&Array.isArray(c.roster)&&c.roster.some(p=>p.id===me)?c:null;}catch{return null;}
}
class RoomLink{
 constructor(code,create){
  const saved=create?null:roomCheckpoint(code);
  this.code=code;this.create=create;this.host=saved?.host||(create?me:null);this.term=saved?.term??(create?1:0);this.seq=saved?.seq??0;
  this.roster=saved?.roster||(create?[player(me,nick())]:[]);state=saved?.state||null;
  this.peers=new Map();this.socket=null;this.closed=false;this.synced=false;this.retry=null;this.heartbeat=null;this.connectTimer=null;
  this.lastActivity=0;this.probeStarted=0;this.refreshGrace();
 }
 ready(){return this.socket?.readyState===WebSocket.OPEN&&this.synced;}
 isHost(){return this.host===me;}
 save(){
  if(this.host&&this.roster.some(p=>p.id===me))session.set(ROOM_KEY,JSON.stringify({code:this.code,me,host:this.host,term:this.term,seq:this.seq,roster:this.roster,state}));
 }
 refreshGrace(){
  const now=Date.now();this.lastTick=now;this.lastHostSeen=now;
  for(const p of this.roster)if(!p.isBot&&p.id!==me)this.peers.set(p.id,now);
 }
 send(type,extra={}){
  const ws=this.socket;if(ws?.readyState!==WebSocket.OPEN)return false;
  try{ws.send(Wire.encode({app:'wmkrix-101',v:1,room:this.code,from:me,type,...extra}));return true;}
  catch{this.disconnected(ws);return false;}
 }
 hello(){this.send('hello',{name:nick(),create:this.create,host:this.host,term:this.term});}
 ping(){this.send('ping',{host:this.host,term:this.term});}
 render(){if(state)showGame();else renderRoom();}
 disconnected(ws){
  if(this.closed||this.socket!==ws)return;
  this.socket=null;this.synced=false;clearInterval(this.heartbeat);clearTimeout(this.connectTimer);clearTimeout(botTimer);
  try{ws?.close();}catch{}
  status('roomStatus','Связь потеряна. Переподключение…',true);this.render();
  clearTimeout(this.retry);this.retry=setTimeout(()=>this.connect(),1800);
 }
 connect(){
  if(this.closed||this.socket?.readyState===WebSocket.OPEN||this.socket?.readyState===WebSocket.CONNECTING)return;
  clearTimeout(this.retry);clearInterval(this.heartbeat);clearTimeout(this.connectTimer);
  const previous=this.socket;this.socket=null;try{previous?.close();}catch{}
  this.synced=false;status('roomStatus','Подключение к серверу…');
  let ws;
  try{ws=new WebSocket(`${WS_URL}?room=${encodeURIComponent(this.code)}`);}
  catch{this.disconnected(null);return;}
  this.socket=ws;this.connectTimer=setTimeout(()=>this.disconnected(ws),12000);
  ws.onopen=()=>{
   if(this.closed||this.socket!==ws)return;
   clearTimeout(this.connectTimer);this.lastActivity=Date.now();this.probeStarted=this.lastActivity;this.refreshGrace();
   this.synced=this.isHost();this.hello();if(this.isHost())this.publish();
   if(this.socket!==ws)return;
   this.tick();if(this.socket!==ws)return;
   clearInterval(this.heartbeat);this.heartbeat=setInterval(()=>this.tick(),HEARTBEAT_MS);this.render();scheduleBot();
  };
  ws.onmessage=e=>{if(this.closed||this.socket!==ws)return;const m=Wire.decode(e.data);if(m&&m.room===this.code&&m.from!==me&&typeof m.from==='string')this.receive(m);};
  ws.onerror=()=>this.disconnected(ws);
  ws.onclose=()=>this.disconnected(ws);
 }
 resume(){
  if(this.closed)return;
  this.refreshGrace();this.probeStarted=Date.now();
  if(this.socket?.readyState===WebSocket.OPEN){
   if(!this.isHost())this.synced=false;
   this.ping();this.hello();if(this.isHost())this.publish();this.render();scheduleBot();
  }else if(this.socket?.readyState!==WebSocket.CONNECTING)this.connect();
 }
 publish(){
  if(!this.isHost())return;this.seq++;this.save();
  this.send('snapshot',{host:me,term:this.term,seq:this.seq,roster:this.roster,state});
 }
 tick(){
  if(this.closed||this.socket?.readyState!==WebSocket.OPEN)return;
  const now=Date.now();
  // Таймеры браузера могут надолго остановиться в фоне: сначала даём связь восстановить.
  if(now-this.lastTick>HEARTBEAT_MS*4){this.refreshGrace();this.probeStarted=now;if(!this.isHost())this.synced=false;this.hello();this.render();}
  this.lastTick=now;
  if(now-Math.max(this.lastActivity,this.probeStarted)>SERVER_TIMEOUT_MS){const ws=this.socket;this.disconnected(ws);this.connect();return;}
  this.ping();
  // ping теперь отвечает только сервер. Отдельный presence сообщает о живых ИГРОКАХ.
  this.send('presence',{host:this.host,term:this.term,seq:this.seq});
  if(!this.host||!this.synced){this.hello();if(!this.host)status('roomStatus','Ожидание хоста. Проверь код комнаты.');}
  if(document.hidden||this.socket?.readyState!==WebSocket.OPEN)return;
  if(this.host&&!this.isHost()&&now-this.lastHostSeen>HOST_TIMEOUT_MS){this.elect(this.host);return;}
  if(this.isHost())for(const p of this.roster.slice()){
   if(p.isBot||p.id===me)continue;const last=this.peers.get(p.id);
   if(last!==undefined&&now-last>GUEST_TIMEOUT_MS)this.drop(p.id);
  }
 }
 receive(m){
  const now=Date.now();this.lastActivity=now;
  if(m.type==='pong'){return;} // Активен сервер, но это НЕ heartbeat хоста или гостя.
  if(m.from==='server')return;
  this.peers.set(m.from,now);if(m.from===this.host)this.lastHostSeen=now;
  if(m.type==='hello'&&this.isHost()){
   const old=this.roster.find(x=>x.id===m.from);
   if(!old){
    if(state||this.roster.length>=4){this.send('reject',{to:m.from,host:me,term:this.term,reason:state?'Игра уже началась.':'Комната заполнена.'});return;}
    this.roster.push(player(m.from,typeof m.name==='string'?(m.name.trim()||'Игрок').slice(0,24):'Игрок'));
   }
   this.publish();if(!state)renderRoom();
  }
  else if(m.type==='snapshot'){
   if(m.host!==m.from||!Number.isInteger(m.term)||!Number.isInteger(m.seq)||!Array.isArray(m.roster)||!m.roster.length||m.roster.length>4||!m.roster.every(p=>p&&typeof p.id==='string'&&typeof p.name==='string'))return;
   const accept=!this.host||m.term>this.term||(m.term===this.term&&(m.host===this.host?(m.seq>this.seq||(!this.synced&&m.seq===this.seq)):m.host<this.host));if(!accept)return;
   if(!m.roster.some(p=>p.id===me)){
    if(this.host&&(m.term>this.term||(m.host===this.host&&m.term===this.term))){toast('Ты больше не в комнате.');leave();}
    return;
   }
   this.host=m.host;this.term=m.term;this.seq=m.seq;this.lastHostSeen=now;this.synced=true;this.roster=m.roster;
   for(const p of this.roster)if(!p.isBot&&!this.peers.has(p.id))this.peers.set(p.id,now);
   state=m.state||null;this.save();clearTimeout(botTimer);if(state)showGame();else{screen('room');renderRoom();}scheduleBot();
  }
  else if(m.type==='action'&&this.isHost()&&this.ready()&&state&&m.rev===state.rev&&this.roster.some(p=>p.id===m.from&&!p.isBot)){commit(m.from,m.action);}
  else if(m.type==='presence'){
   if(this.isHost()&&this.roster.some(p=>p.id===m.from)&&(m.host!==me||m.term!==this.term))this.publish();
   else if(!this.isHost()&&m.from===this.host&&m.term===this.term&&(!this.synced||m.seq>this.seq))this.hello();
   else if(this.isHost()&&m.host===m.from&&m.term>this.term)this.hello(); // Проверка после длительного отсутствия прежнего хоста.
  }
  else if(m.type==='leave'&&this.roster.some(p=>p.id===m.from&&!p.isBot)){if(m.from===this.host&&!this.isHost())this.elect(m.from);else if(this.isHost())this.drop(m.from);}
  else if(m.type==='reject'&&m.to===me&&(!this.synced||(m.host===m.from&&m.term>this.term))){const reason=String(m.reason||'Вход отклонен.');leave();status('lobbyStatus',reason,true);}
 }
 elect(dead){
  const now=Date.now();const candidates=this.roster.filter(p=>!p.isBot&&p.id!==dead&&(p.id===me||now-(this.peers.get(p.id)||0)<GUEST_TIMEOUT_MS));
  if(!candidates.length){leave();status('lobbyStatus','Комната закрыта.',true);return;}
  this.host=candidates[0].id;this.term++;this.seq=0;this.synced=this.isHost();this.lastHostSeen=now;this.roster=this.roster.filter(p=>p.id!==dead);this.peers.delete(dead);
  if(state)removeFromGame(state,dead);this.save();if(this.isHost()){toast('Ты новый хост комнаты.');this.publish();}else this.hello();
  this.render();scheduleBot();
 }
 drop(id){
  this.roster=this.roster.filter(p=>p.id!==id);this.peers.delete(id);if(state)removeFromGame(state,id);this.publish();this.render();scheduleBot();
 }
 close(notify=false){
  if(notify)this.send('leave');this.closed=true;this.synced=false;clearInterval(this.heartbeat);clearTimeout(this.retry);clearTimeout(this.connectTimer);
  const ws=this.socket;this.socket=null;try{ws?.close();}catch{}
 }
}
function makeRoom(code,create){if(!/^\d{4}$/.test(code)){status('lobbyStatus','Введи четырехзначный код.',true);return;}if(net){net.close();session.remove(ROOM_KEY);}if(create)session.remove(ROOM_KEY);state=null;net=new RoomLink(code,create);const u=new URL(location.href);u.searchParams.set('room',code);history.replaceState(null,'',u);if(state)showGame();else{screen('room');renderRoom();}net.connect();}
function renderRoom(){if(!net)return;$('roomTitle').textContent=`# ${net.code}`;if(net.ready())status('roomStatus',net.isHost()?'Ты хост · пригласи друзей':'Подключено · ожидание старта');const root=$('roomSeats');root.replaceChildren();for(let i=0;i<4;i++){const p=net.roster[i];const seat=el('div','seat'+(p?' filled':''));if(p){const title=el('strong','',`${p.isBot?'🤖 ':''}${p.name}${p.id===me?' (ты)':''}`);seat.append(title,el('small','',p.isBot?LEVEL[p.level]:p.id===net.host?'Хост':'Игрок'));if(p.isBot&&net.isHost()&&vip){const remove=el('button','','Удалить бота');remove.onclick=()=>{if(!net?.ready()||!net.isHost())return;net.roster=net.roster.filter(x=>x.id!==p.id);net.publish();renderRoom();};seat.append(remove);}}
 else{seat.append(el('strong','','Свободное место'));if(net.isHost()&&vip){const controls=el('div','seat-controls');const select=el('select');select.setAttribute('aria-label','Сложность бота');for(const key of Object.keys(LEVEL)){const option=el('option','',LEVEL[key]);option.value=key;select.append(option);}select.value='medium';const add=el('button','','+ Добавить бота');add.onclick=()=>{if(!net?.ready()||!net.isHost()||!vip||net.roster.length>=4)return;const names=new Set(net.roster.map(x=>x.name));const name=BOT_NAMES.find(x=>!names.has(x))||'Бот';net.roster.push(player(uid(),name,true,select.value));net.publish();renderRoom();};controls.append(select,add);seat.append(controls);}}root.append(seat);}$('startOnline').hidden=!net.isHost();$('startOnline').disabled=!net.ready()||net.roster.length<2;}
function startOnline(){if(!net?.isHost()||!net.ready()||net.roster.length<2)return;state=newGame(net.roster);showGame();net.publish();scheduleBot();}
async function copyRoom(){if(!net)return;const u=new URL(location.href);u.searchParams.set('room',net.code);try{await navigator.clipboard.writeText(u.href);toast('Ссылка скопирована');}catch{window.prompt('Скопируй ссылку:',u.href);}}
function leave(notify=false){clearTimeout(botTimer);if(net)net.close(notify);session.remove(ROOM_KEY);net=null;state=null;closeDialog('resultDialog');closeDialog('suitDialog');const u=new URL(location.href);u.searchParams.delete('room');history.replaceState(null,'',u);screen('lobby');status('lobbyStatus','');}
// Event bindings -------------------------------------------------------------
$('nick').value=store.get(NICK_KEY)||'';$('nick').addEventListener('input',()=>store.set(NICK_KEY,$('nick').value));$('botTab').onclick=()=>selectMode('solo');$('onlineTab').onclick=()=>selectMode('online');$('rulesBtn').onclick=()=>showDialog('rulesDialog');$('vipBtn').onclick=()=>{if(!vip){$('vipInput').value='';status('vipStatus','');showDialog('vipDialog');}};
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>closeDialog(b.dataset.close);
$('vipForm').addEventListener('submit',async e=>{e.preventDefault();const button=e.submitter||$('vipForm').querySelector('[type=submit]');button.disabled=true;try{if(!globalThis.crypto?.subtle)throw new Error('secure');const bytes=new TextEncoder().encode('wmkrix_101_'+$('vipInput').value);const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==VIP_BOTS_HASH){status('vipStatus','Неверный код.',true);return;}store.set(VIP_KEY,'1');vip=true;$('vipInput').value='';refreshVIP();closeDialog('vipDialog');toast('VIP-боты активированы!');}catch{status('vipStatus','Для SHA-256 нужен защищенный контекст (HTTPS или localhost).',true);}finally{button.disabled=false;}});
for(const b of document.querySelectorAll('[data-level]'))b.onclick=()=>{if(b.dataset.level==='hard'&&!vip){$('vipBtn').click();return;}level=b.dataset.level;for(const x of document.querySelectorAll('[data-level]'))x.classList.toggle('selected',x===b);};
$('startSolo').onclick=startSolo;$('createRoom').onclick=()=>{const a=new Uint32Array(1);crypto.getRandomValues(a);makeRoom(String(1000+a[0]%9000),true);};$('roomCode').oninput=()=>{$('roomCode').value=$('roomCode').value.replace(/\D/g,'').slice(0,4);};$('joinRoom').onclick=()=>makeRoom($('roomCode').value,false);$('roomCode').addEventListener('keydown',e=>{if(e.key==='Enter')$('joinRoom').click();});$('copyRoom').onclick=$('gameInvite').onclick=copyRoom;$('startOnline').onclick=startOnline;$('leaveRoom').onclick=()=>leave(true);$('exitGame').onclick=()=>{if(confirm('Выйти из игры?'))leave(true);};$('resultExit').onclick=()=>leave(true);$('nextRound').onclick=nextRound;
$('drawDeck').onclick=()=>perform({type:'draw'});$('passBtn').onclick=()=>{if(state)perform({type:eightOpen(state)||state.drawn?'pass':'draw'});};$('declareBtn').onclick=()=>perform({type:'declare'});$('suitDialog').addEventListener('cancel',e=>e.preventDefault());$('resultDialog').addEventListener('cancel',e=>e.preventDefault());for(const b of document.querySelectorAll('[data-suit]'))b.onclick=()=>{if(state?.pendingSuit)perform({type:'chooseSuit',suit:b.dataset.suit});};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)net?.resume();});refreshVIP();const roomParam=new URLSearchParams(location.search).get('room');if(roomParam&&/^\d{4}$/.test(roomParam)){selectMode('online');$('roomCode').value=roomParam;makeRoom(roomParam,false);}
})();
