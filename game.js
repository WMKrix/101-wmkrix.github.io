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
function advance(s){s.turn=nextIndex(s);s.drawn=false;s.drawnId=null;s.cover=false;}
function effect(s,c){s.calledSuit=null;s.drawn=false;s.drawnId=null;s.cover=false;
 if(c.r==='6'||c.r==='7'){s.penalty={rank:c.r,count:(s.penalty?.rank===c.r?s.penalty.count:0)+(c.r==='6'?1:2)};}
 else if(c.s==='S'&&c.r==='K'){s.penalty={rank:'K',count:4};}
 else if(c.r==='A'){s.penalty={rank:'A',count:0};}
 else{s.penalty=null;if(c.r==='8')s.cover=true;}
}
function newGame(players,random=Math.random){const s={players:clone(players),round:0,phase:'playing',turn:0,deck:[],discard:[],penalty:null,calledSuit:null,drawn:false,drawnId:null,cover:false,openingQueen:false,log:[],rev:0,result:null,lastAction:null};return newRound(s,random);}
function newRound(s,random=Math.random){s.round++;s.phase='playing';s.result=null;s.log=[];s.deck=shuffle(deck36(),random);s.discard=[];s.penalty=null;s.calledSuit=null;s.drawn=false;s.drawnId=null;s.cover=false;s.openingQueen=false;s.lastAction=null;
 for(const p of s.players){p.hand=[];p.declared=false;}
 for(let n=0;n<4;n++)for(const p of active(s))p.hand.push(s.deck.pop());
 s.turn=s.players.findIndex(p=>!p.out);if(s.round>1){for(let i=1;i<s.round;i++)s.turn=nextIndex(s);}
 const c=s.deck.pop();s.discard.push(c);effect(s,c);if(c.r==='Q'){s.openingQueen=true;}event(s,`Раунд ${s.round}: открыта ${label(c)}.`);s.rev++;return s;
}
function legal(s,c){if(s.phase!=='playing'||s.openingQueen)return false;
 if(s.penalty){return s.penalty.rank!=='K'&&c.r===s.penalty.rank;}
 if(s.drawn && s.drawnId!==c.id)return false;
 if(c.r==='Q')return true;
 return c.s===(s.calledSuit||top(s).s)||c.r===top(s).r;
}
function handPoints(hand){if(hand.length===1){const c=hand[0];if(c.r==='Q')return c.s==='S'?40:20;if(c.r==='K'&&c.s==='S')return 60;}return hand.reduce((sum,c)=>sum+(c.r==='K'&&c.s==='S'?40:POINTS[c.r]),0);}
function finish(s,p,c){const bonus=c.r==='Q'?(c.s==='S'?40:20):0;const rows=[];
 for(const q of active(s)){const before=q.score;const add=q.id===p.id?0:handPoints(q.hand)+bonus;q.score+=add;let reset=false;if(q.score===101){q.score=0;reset=true;}if(q.score>=102)q.out=true;rows.push({id:q.id,name:q.name,add,before,score:q.score,reset,out:q.out});if(q.id!==p.id)event(s,`${q.name}: +${add} очк.${reset?' · ровно 101 → 0':q.out?' · выбывает':''}`);}
 const survivors=active(s);s.phase=survivors.length<=1?'tournamentEnd':'roundEnd';s.result={winner:p.id,winnerName:p.name,champion:survivors.length===1?survivors[0].name:null,rows,bonus};event(s,`${p.name} выигрывает раунд!`);}
function canDraw(s){if(s.phase!=='playing'||s.openingQueen)return false;if(s.penalty)return true;if(s.drawn&&!s.cover)return false;return !current(s).hand.some(c=>legal(s,c));}
function act(s,id,a){if(!s||s.phase!=='playing'||current(s)?.id!==id||!a)return false;const p=current(s);let c;
 if(a.type==='openingSuit'){if(!s.openingQueen||!SUITS.includes(a.suit))return false;s.openingQueen=false;s.calledSuit=a.suit;event(s,`${p.name}: заказаны ${SUIT_NAME[a.suit]}.`);}
 else if(a.type==='declare'){if(p.hand.length!==1||p.declared)return false;p.declared=true;event(s,`${p.name}: 101!`);}
 else if(a.type==='play'){c=p.hand.find(x=>x.id===a.card);if(!c||!legal(s,c)||(c.r==='Q'&&!SUITS.includes(a.suit)))return false;
  p.hand=p.hand.filter(x=>x.id!==c.id);s.discard.push(c);s.lastAction={kind:'play',id:p.id,card:c,rev:s.rev+1};event(s,`${p.name} → ${label(c)}.`);effect(s,c);
  if(c.r==='Q'){s.calledSuit=a.suit;event(s,`${p.name}: заказаны ${SUIT_NAME[a.suit]}.`);}
  if(p.hand.length===1&&!p.declared){p.declared=true;event(s,`${p.name}: 101!`);}else if(p.hand.length!==1)p.declared=false;
  // Eight must be covered even when it was the last card.
  if(!p.hand.length&&c.r!=='8'){finish(s,p,c);}
  else if(c.r!=='8'){advance(s);}else{event(s,`${p.name}: покрой восьмерку.`);}
 }
 else if(a.type==='draw'||a.type==='pass'){
  if(s.openingQueen)return false;
  if(s.penalty){const n=s.penalty.count;const got=take(s,p,n);s.penalty=null;s.lastAction={kind:'draw',id:p.id,count:got.length,rev:s.rev+1};event(s,`${p.name}: ${n?`+${got.length} карт, `:''}пропуск хода.`);advance(s);}
  else if(s.drawn&&!s.cover){if(a.type!=='pass')return false;event(s,`${p.name}: пас.`);advance(s);}
  else if(canDraw(s)){const got=take(s,p,1);s.lastAction={kind:'draw',id:p.id,count:got.length,rev:s.rev+1};if(got.length){s.drawn=true;s.drawnId=got[0].id;event(s,`${p.name} берет карту.`);if(s.cover&&!legal(s,got[0])){s.drawn=false;s.drawnId=null;}}
   else{event(s,'Колода пуста: вынужденный пропуск.');if(!p.hand.length){finish(s,p,top(s));}else advance(s);}}
  else return false;
 }else return false;
 s.rev++;return true;
}
function botSuit(hand,level,s,p){if(level==='easy')return SUITS[Math.floor(Math.random()*4)];const count=x=>hand.filter(c=>c.s===x).length;
 const rival=s.players[nextIndex(s)];const threat=level==='hard'&&rival?.hand.length<=2;
 // Use only visible evidence: suits opponents drew against/passed are not guaranteed absent.
 // In this host-authoritative game the hard bot uses the next opponent's actual hand as requested.
 return SUITS.slice().sort((a,b)=>{const weight=x=>count(x)*3+(threat&&!rival.hand.some(c=>c.s===x)?12:0);return weight(b)-weight(a);})[0];}
function botAction(s){const p=current(s),level=p.level||'medium';if(s.openingQueen)return {type:'openingSuit',suit:botSuit(p.hand,level,s,p)};
 const choices=p.hand.filter(c=>legal(s,c));if(!choices.length)return {type:s.drawn&&!s.cover?'pass':'draw'};
 let c=choices[0];if(level!=='easy'){const rival=s.players[nextIndex(s)],threat=rival.hand.length<=2;const weight=x=>{let v=POINTS[x.r];if(x.s==='S'&&x.r==='K')v=45;if(x.s==='S'&&x.r==='Q')v=28;if(x.r==='A')v=18;
  if(level==='hard'){if(x.r==='Q')v-=30;if(['6','7','A'].includes(x.r))v-=13;if(threat&&(x.r==='7'||(x.r==='K'&&x.s==='S')))v+=55;if(threat&&x.r==='Q')v+=25;if(s.penalty)v+=20;if(x.r==='8'&&p.hand.length===1)v-=100;if(x.r==='Q'&&p.hand.length===1)v+=100;}return v;};c=choices.slice().sort((a,b)=>weight(b)-weight(a))[0];}
 return {type:'play',card:c.id,suit:c.r==='Q'?botSuit(p.hand.filter(x=>x.id!==c.id),level,s,p):undefined};}
function removeFromGame(s,id){const p=s.players.find(x=>x.id===id);if(!p||p.out)return false;const was=current(s)?.id===id;s.deck.push(...p.hand);shuffle(s.deck);p.hand=[];p.out=true;event(s,`${p.name} покинул игру.`);if(s.phase==='playing'){if(active(s).length<=1){const last=active(s)[0];s.phase='tournamentEnd';s.result={winner:last?.id,winnerName:last?.name||'—',champion:last?.name||'—',rows:[],bonus:0};}else if(was){advance(s);}}else if(active(s).length<=1){s.phase='tournamentEnd';if(s.result)s.result.champion=active(s)[0]?.name||'—';}s.rev++;return true;}
if(typeof document==='undefined'){if(typeof module!=='undefined')module.exports={deck36,player,newGame,newRound,act,legal,handPoints,botAction,canDraw,current,removeFromGame,VIP_BOTS_HASH};return;}
// UI and persistence ---------------------------------------------------------
const $=id=>document.getElementById(id);const store={get:k=>{try{return localStorage.getItem(k);}catch{return null;}},set:(k,v)=>{try{localStorage.setItem(k,v);}catch{}}};
const uid=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
const me=uid();let vip=store.get(VIP_KEY)==='1',level='medium',mode='solo',state=null,net=null,botTimer=null,pendingQueen=null,lastRenderRev=-1,lastActionRev=-1,lastRound=-1,toastTimer;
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
function scheduleBot(){clearTimeout(botTimer);if(!state||state.phase!=='playing'||!current(state)?.isBot||(net&&(!net.isHost()||!net.ready())))return;const rev=state.rev;botTimer=setTimeout(()=>{if(state&&state.rev===rev&&(!net||net.isHost()))commit(current(state).id,botAction(state));},900+Math.floor(Math.random()*501));}
function renderGame(){if(!state)return;const s=state,p=s.players.find(x=>x.id===me),turn=current(s),mine=localTurn();const action=s.lastAction;const previousCard=action?.kind==='play'&&action.id===me?Array.from($('hand').children).find(n=>n.dataset.card===action.card.id):null;const previousOpponent=action?Array.from($('opponents').children).find(n=>n.dataset.player===action.id):null;const origin=(previousCard||previousOpponent?.querySelector('.mini-cards i'))?.getBoundingClientRect();$('roundTitle').textContent=`Раунд ${s.round}`;$('gameMode').textContent=net?`ОНЛАЙН · ${net.code}`:'ОДИНОЧНАЯ ИГРА';$('gameInvite').hidden=!net;
 const scores=$('scores');scores.replaceChildren();for(const q of s.players){const row=el('div','score-row'+(q.id===turn?.id&&s.phase==='playing'?' current':'')+(q.out?' out':''));const name=el('strong','',q.name+(q.id===me?' (ты)':'')+(q.out?' ×':''));row.append(avatar(q),name,el('span','score',String(q.score)));scores.append(row);}
 $('networkStatus').textContent=net?(net.ready()?`● Связь активна · ${net.isHost()?'ты хост':'гость'}`:'○ Нет связи / синхронизация') : '';
 $('feed').replaceChildren(...s.log.slice(0,6).map(x=>el('div','feed-item',x)));
 const opp=$('opponents');opp.replaceChildren();const myIndex=s.players.findIndex(x=>x.id===me);const opponents=s.players.map((_,i)=>s.players[(Math.max(0,myIndex)+i+1)%s.players.length]).filter(x=>x.id!==me&&!x.out);const pos=opponents.length===1?['top']:opponents.length===2?['left','right']:['left','top','right'];opponents.forEach((q,i)=>{const o=el('div',`opponent ${pos[i]}${q.id===turn?.id?' current':''}`);o.dataset.player=q.id;o.append(avatar(q),el('div','opponent-name',q.name+(q.declared?' · 101!':'')));const cards=el('div','mini-cards');for(let j=0;j<Math.min(q.hand.length,7);j++)cards.append(el('i'));o.append(cards,el('span','',`${q.hand.length} карт`));opp.append(o);});
 $('deckCount').textContent=`${s.deck.length} карт`;$('activeSuit').textContent=s.openingQueen?'Стартовая Дама: выбор масти':`Масть: ${SYMBOL[s.calledSuit||top(s).s]} ${SUIT_NAME[s.calledSuit||top(s).s]}`;
 if(lastRenderRev!==s.rev||lastRound!==s.round){$('discardPile').replaceChildren(cardNode(top(s)));}
 $('effectLabel').hidden=!s.penalty&&!s.cover;$('effectLabel').textContent=s.penalty?(s.penalty.count?`Штраф +${s.penalty.count} · ${s.penalty.rank==='K'?'без перевода':'перевод '+s.penalty.rank}`:'Пропуск · перевод A'):'Восьмерка: еще один ход';
 $('turnHint').textContent=s.phase!=='playing'?'Раунд завершен':mine?s.openingQueen?'Выбери масть':s.penalty?'Переведи штраф или прими его':s.cover?'Покрой восьмерку':s.drawn?'Сыграй взятой картой или пасуй':'Твой ход':`Ход: ${turn?.name||'—'}${turn?.isBot?' · думает…':''}`;
 const can=mine&&!s.openingQueen&&(!!s.penalty||(!s.cover&&s.drawn)||canDraw(s));$('passBtn').disabled=!can;$('drawDeck').disabled=!can||(!s.penalty&&s.drawn&&!s.cover);$('passBtn').textContent=s.penalty?(s.penalty.count?`Принять +${s.penalty.count}`:'Пропустить'):s.drawn&&!s.cover?'Пас':'Взять';$('declareBtn').disabled=!mine||p?.hand.length!==1||p?.declared;$('declareBtn').textContent=p?.declared?'101! ✓':'101!';
 $('handName').textContent=p?.out?'Ты выбыл':'Твоя рука';$('handCount').textContent=`${p?.hand.length||0} карт`;const hand=$('hand');const sig=JSON.stringify([p?.hand.map(c=>c.id),mine,s.penalty,s.calledSuit,s.drawnId,s.cover,s.openingQueen,s.phase,s.round]);if(hand.dataset.sig!==sig){hand.dataset.sig=sig;hand.replaceChildren();const cards=p?.hand||[];hand.style.justifyContent=cards.length>8?'flex-start':'';cards.forEach((c,i)=>{const n=cardNode(c,true);n.dataset.card=c.id;const ok=mine&&legal(s,c);n.disabled=!ok;n.classList.toggle('playable',ok);n.style.setProperty('--tilt',`${Math.max(-9,Math.min(9,(i-(cards.length-1)/2)*3))}deg`);if(lastRound!==s.round)n.style.setProperty('--delay',`${Math.min(i,8)*45}ms`);else n.style.animation='none';n.addEventListener('click',()=>{if(c.r==='Q'){pendingQueen=c.id;showDialog('suitDialog');}else perform({type:'play',card:c.id});});hand.append(n);});}
 if(s.lastAction&&s.lastAction.rev>lastActionRev&&lastRound===s.round){const a=s.lastAction;if(a.kind==='draw'&&a.count){const target=a.id===me?$('hand').lastElementChild:Array.from(opp.children).find(n=>n.dataset.player===a.id)?.querySelector('.mini-cards i');if(target)animateCard(null,$('drawDeck'),target);}if(a.kind==='play')animateCard(a.card,origin||$('drawDeck'),$('discardPile'));}lastActionRev=s.lastAction?.rev??-1;lastRenderRev=s.rev;lastRound=s.round;
 if(mine&&s.openingQueen){pendingQueen='opening';showDialog('suitDialog');}else if(!mine&&$('suitDialog').open){pendingQueen=null;closeDialog('suitDialog');}
 if(s.phase!=='playing')renderResult();else closeDialog('resultDialog');}
function renderResult(){const r=state.result;if(!r)return;$('resultTitle').textContent=state.phase==='tournamentEnd'?'🏆 Турнир завершен':'Раунд завершен';$('resultText').textContent=state.phase==='tournamentEnd'?`Победитель: ${r.champion||r.winnerName}`:`Победитель: ${r.winnerName}${r.bonus?` · финиш Дамой +${r.bonus}`:''}`;$('resultScores').replaceChildren(...r.rows.map(q=>el('div','feed-item',`${q.name}: ${q.before} + ${q.add} → ${q.score}${q.reset?' (сброс 101)':q.out?' (выбыл)':''}`)));$('nextRound').hidden=state.phase==='tournamentEnd'||!!(net&&!net.isHost());showDialog('resultDialog');}
function nextRound(){if(!state||state.phase!=='roundEnd'||(net&&!net.isHost()))return;newRound(state);closeDialog('resultDialog');showGame();if(net)net.publish();scheduleBot();}
// Network adapter ------------------------------------------------------------
// Worker contract required: relay JSON text frames to the other sockets in
// the same ?room=XXXX, without rewriting the payload. No server game logic.
// Change only encode/decode if your Worker uses a different envelope.
const Wire={encode:m=>JSON.stringify(m),decode:raw=>{let m;try{m=JSON.parse(raw);for(let i=0;i<3&&m?.app!=='wmkrix-101';i++){const inner=m?.data??m?.message??m?.payload;if(typeof inner==='string')m=JSON.parse(inner);else if(inner&&typeof inner==='object')m=inner;else break;}}catch{return null;}return m?.app==='wmkrix-101'&&m.v===1?m:null;}};
class RoomLink{
 constructor(code,create){this.code=code;this.create=create;this.host=create?me:null;this.term=create?1:0;this.seq=0;this.roster=create?[player(me,nick())]:[];this.peers=new Map();this.socket=null;this.closed=false;this.synced=create;this.retry=null;this.heartbeat=null;this.pending=null;this.lastHostSeen=Date.now();this.connect();}
 ready(){return this.socket?.readyState===WebSocket.OPEN&&this.synced;}
 isHost(){return this.host===me;}
 send(type,extra={}){if(this.socket?.readyState!==WebSocket.OPEN)return false;this.socket.send(Wire.encode({app:'wmkrix-101',v:1,room:this.code,from:me,type,...extra}));return true;}
 connect(){if(this.closed)return;this.synced=this.isHost();status('roomStatus','Подключение к серверу…');const ws=new WebSocket(`${WS_URL}?room=${encodeURIComponent(this.code)}`);this.socket=ws;
  ws.onopen=()=>{if(this.closed||this.socket!==ws)return;this.lastHostSeen=Date.now();this.send('hello',{name:nick(),create:this.create,host:this.host,term:this.term});if(this.isHost())this.publish();this.tick();clearInterval(this.heartbeat);this.heartbeat=setInterval(()=>this.tick(),2000);if(state)showGame();else renderRoom();};
  ws.onmessage=e=>{if(this.closed||this.socket!==ws)return;const m=Wire.decode(e.data);if(m&&m.room===this.code&&m.from!==me&&typeof m.from==='string')this.receive(m);};
  ws.onerror=()=>{if(this.closed)return;status('roomStatus','Не удалось связаться с WebSocket. Повторное подключение…',true);};
  ws.onclose=()=>{if(this.closed||this.socket!==ws)return;clearInterval(this.heartbeat);clearTimeout(botTimer);this.synced=false;status('roomStatus','Связь потеряна. Переподключение…',true);if(state)showGame();clearTimeout(this.retry);this.retry=setTimeout(()=>this.connect(),1800);};}
 publish(){if(!this.isHost())return;this.seq++;this.send('snapshot',{host:me,term:this.term,seq:this.seq,roster:this.roster,state});}
 tick(){if(this.closed||this.socket?.readyState!==WebSocket.OPEN)return;const now=Date.now();this.send('ping',{host:this.host,term:this.term});if(!this.host){this.send('hello',{name:nick(),create:false,host:null,term:this.term});status('roomStatus','Ожидание хоста. Проверь код комнаты.');return;}
  if(!this.isHost()&&now-this.lastHostSeen>8500){this.elect(this.host);return;}
  if(this.isHost()){for(const p of this.roster.slice()){if(p.isBot||p.id===me)continue;const last=this.peers.get(p.id);if(last!==undefined&&now-last>14000)this.drop(p.id);} }
 }
 receive(m){this.peers.set(m.from,Date.now());if(m.from===this.host)this.lastHostSeen=Date.now();
  if(m.type==='hello'&&this.isHost()){const old=this.roster.find(x=>x.id===m.from);if(!old){if(state||this.roster.length>=4){this.send('reject',{to:m.from,reason:state?'Игра уже началась.':'Комната заполнена.'});return;}this.roster.push(player(m.from,typeof m.name==='string'?(m.name.trim()||'Игрок').slice(0,24):'Игрок'));}this.publish();if(!state)renderRoom();}
  else if(m.type==='snapshot'){if(m.host!==m.from||!Number.isInteger(m.term)||!Number.isInteger(m.seq)||!Array.isArray(m.roster)||m.roster.length>4)return;
   const accept=!this.host||m.term>this.term||(m.term===this.term&&(m.host===this.host?m.seq>this.seq:m.host<this.host));if(!accept)return;
   if(!m.roster.some(p=>p.id===me)){if(!this.host){return;}if(m.term>this.term||(m.host===this.host&&m.term===this.term)){toast('Ты больше не в комнате.');leave();}return;}
   this.host=m.host;this.term=m.term;this.seq=m.seq;this.lastHostSeen=Date.now();this.synced=true;this.roster=m.roster;for(const p of this.roster)if(!p.isBot&&!this.peers.has(p.id))this.peers.set(p.id,Date.now());state=m.state||null;clearTimeout(botTimer);if(state)showGame();else{screen('room');renderRoom();}scheduleBot();}
  else if(m.type==='action'&&this.isHost()&&state&&m.rev===state.rev&&this.roster.some(p=>p.id===m.from&&!p.isBot)){commit(m.from,m.action);}
  else if(m.type==='ping'){if(this.isHost()&&this.roster.some(p=>p.id===m.from)&&m.host!==me)this.publish();}
  else if(m.type==='leave'&&this.roster.some(p=>p.id===m.from&&!p.isBot)){if(m.from===this.host&&!this.isHost())this.elect(m.from);else if(this.isHost())this.drop(m.from);}
  else if(m.type==='reject'&&m.to===me&&!this.synced){const reason=String(m.reason||'Вход отклонен.');leave();status('lobbyStatus',reason,true);}
 }
 elect(dead){const now=Date.now();const candidates=this.roster.filter(p=>!p.isBot&&p.id!==dead&&(p.id===me||now-(this.peers.get(p.id)||0)<14000));if(!candidates.length){leave();status('lobbyStatus','Комната закрыта.',true);return;}
  this.host=candidates[0].id;this.term++;this.seq=0;this.synced=true;this.lastHostSeen=now;this.roster=this.roster.filter(p=>p.id!==dead);if(state)removeFromGame(state,dead);if(this.isHost()){toast('Ты новый хост комнаты.');this.publish();}if(state)showGame();else renderRoom();scheduleBot();}
 drop(id){this.roster=this.roster.filter(p=>p.id!==id);this.peers.delete(id);if(state)removeFromGame(state,id);this.publish();if(state)showGame();else renderRoom();scheduleBot();}
 close(){this.send('leave');this.closed=true;clearInterval(this.heartbeat);clearTimeout(this.retry);if(this.socket)this.socket.close();}
}
function makeRoom(code,create){if(!/^\d{4}$/.test(code)){status('lobbyStatus','Введи четырехзначный код.',true);return;}if(net)net.close();state=null;net=new RoomLink(code,create);const u=new URL(location.href);u.searchParams.set('room',code);history.replaceState(null,'',u);screen('room');renderRoom();}
function renderRoom(){if(!net)return;$('roomTitle').textContent=`# ${net.code}`;if(net.ready())status('roomStatus',net.isHost()?'Ты хост · пригласи друзей':'Подключено · ожидание старта');const root=$('roomSeats');root.replaceChildren();for(let i=0;i<4;i++){const p=net.roster[i];const seat=el('div','seat'+(p?' filled':''));if(p){const title=el('strong','',`${p.isBot?'🤖 ':''}${p.name}${p.id===me?' (ты)':''}`);seat.append(title,el('small','',p.isBot?LEVEL[p.level]:p.id===net.host?'Хост':'Игрок'));if(p.isBot&&net.isHost()&&vip){const remove=el('button','','Удалить бота');remove.onclick=()=>{net.roster=net.roster.filter(x=>x.id!==p.id);net.publish();renderRoom();};seat.append(remove);}}
 else{seat.append(el('strong','','Свободное место'));if(net.isHost()&&vip){const controls=el('div','seat-controls');const select=el('select');select.setAttribute('aria-label','Сложность бота');for(const key of Object.keys(LEVEL)){const option=el('option','',LEVEL[key]);option.value=key;select.append(option);}select.value='medium';const add=el('button','','+ Добавить бота');add.onclick=()=>{if(!net.isHost()||!vip||net.roster.length>=4)return;const names=new Set(net.roster.map(x=>x.name));const name=BOT_NAMES.find(x=>!names.has(x))||'Бот';net.roster.push(player(uid(),name,true,select.value));net.publish();renderRoom();};controls.append(select,add);seat.append(controls);}}root.append(seat);}$('startOnline').hidden=!net.isHost();$('startOnline').disabled=!net.ready()||net.roster.length<2;}
function startOnline(){if(!net?.isHost()||!net.ready()||net.roster.length<2)return;state=newGame(net.roster);showGame();net.publish();scheduleBot();}
async function copyRoom(){if(!net)return;const u=new URL(location.href);u.searchParams.set('room',net.code);try{await navigator.clipboard.writeText(u.href);toast('Ссылка скопирована');}catch{window.prompt('Скопируй ссылку:',u.href);}}
function leave(){clearTimeout(botTimer);if(net)net.close();net=null;state=null;pendingQueen=null;closeDialog('resultDialog');closeDialog('suitDialog');const u=new URL(location.href);u.searchParams.delete('room');history.replaceState(null,'',u);screen('lobby');status('lobbyStatus','');}
// Event bindings -------------------------------------------------------------
$('nick').value=store.get(NICK_KEY)||'';$('nick').addEventListener('input',()=>store.set(NICK_KEY,$('nick').value));$('botTab').onclick=()=>selectMode('solo');$('onlineTab').onclick=()=>selectMode('online');$('rulesBtn').onclick=()=>showDialog('rulesDialog');$('vipBtn').onclick=()=>{if(!vip){$('vipInput').value='';status('vipStatus','');showDialog('vipDialog');}};
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>{if(b.dataset.close==='suitDialog'){if(state?.openingQueen&&localTurn())return;pendingQueen=null;}closeDialog(b.dataset.close);};
$('vipForm').addEventListener('submit',async e=>{e.preventDefault();const button=e.submitter||$('vipForm').querySelector('[type=submit]');button.disabled=true;try{if(!globalThis.crypto?.subtle)throw new Error('secure');const bytes=new TextEncoder().encode('wmkrix_101_'+$('vipInput').value);const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==VIP_BOTS_HASH){status('vipStatus','Неверный код.',true);return;}store.set(VIP_KEY,'1');vip=true;$('vipInput').value='';refreshVIP();closeDialog('vipDialog');toast('VIP-боты активированы!');}catch{status('vipStatus','Для SHA-256 нужен защищенный контекст (HTTPS или localhost).',true);}finally{button.disabled=false;}});
for(const b of document.querySelectorAll('[data-level]'))b.onclick=()=>{if(b.dataset.level==='hard'&&!vip){$('vipBtn').click();return;}level=b.dataset.level;for(const x of document.querySelectorAll('[data-level]'))x.classList.toggle('selected',x===b);};
$('startSolo').onclick=startSolo;$('createRoom').onclick=()=>{const a=new Uint32Array(1);crypto.getRandomValues(a);makeRoom(String(1000+a[0]%9000),true);};$('roomCode').oninput=()=>{$('roomCode').value=$('roomCode').value.replace(/\D/g,'').slice(0,4);};$('joinRoom').onclick=()=>makeRoom($('roomCode').value,false);$('roomCode').addEventListener('keydown',e=>{if(e.key==='Enter')$('joinRoom').click();});$('copyRoom').onclick=$('gameInvite').onclick=copyRoom;$('startOnline').onclick=startOnline;$('leaveRoom').onclick=leave;$('exitGame').onclick=()=>{if(confirm('Выйти из игры?'))leave();};$('resultExit').onclick=leave;$('nextRound').onclick=nextRound;
$('drawDeck').onclick=()=>perform({type:'draw'});$('passBtn').onclick=()=>perform({type:state?.drawn&&!state?.cover&&!state?.penalty?'pass':'draw'});$('declareBtn').onclick=()=>perform({type:'declare'});$('suitDialog').addEventListener('cancel',e=>{if(state?.openingQueen&&localTurn())e.preventDefault();else pendingQueen=null;});$('resultDialog').addEventListener('cancel',e=>e.preventDefault());for(const b of document.querySelectorAll('[data-suit]'))b.onclick=()=>{const card=pendingQueen;if(!card)return;pendingQueen=null;closeDialog('suitDialog');perform(card==='opening'?{type:'openingSuit',suit:b.dataset.suit}:{type:'play',card,suit:b.dataset.suit});};
window.addEventListener('pagehide',()=>{if(net)net.send('leave');});refreshVIP();const roomParam=new URLSearchParams(location.search).get('room');if(roomParam&&/^\d{4}$/.test(roomParam)){selectMode('online');$('roomCode').value=roomParam;makeRoom(roomParam,false);}
})();
