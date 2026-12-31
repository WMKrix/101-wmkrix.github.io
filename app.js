'use strict';
const SUITS={S:['♠','Пики'],H:['♥','Черви'],D:['♦','Бубны'],C:['♣','Трефы']};
const RANKS=['6','7','8','9','10','J','Q','K','A'];
const VALUES={'6':6,'7':7,'8':8,'9':0,'10':10,J:2,Q:3,K:4,A:11};
const rank=c=>c.slice(1), suit=c=>c[0], topCard=s=>s.discard.at(-1);
const clone=x=>JSON.parse(JSON.stringify(x));
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function deck36(){return shuffle(Object.keys(SUITS).flatMap(s=>RANKS.map(r=>s+r)));}
function penalty(hand){
  if(hand.length===1){if(hand[0]==='SQ')return 40;if(hand[0]==='SK')return 60;if(rank(hand[0])==='Q')return 20;}
  return hand.reduce((n,c)=>n+VALUES[rank(c)],0)+(hand.filter(c=>rank(c)==='9').length===4?1:0);
}
function bonus(c){return c==='SK'?-60:c==='SQ'?-40:rank(c)==='Q'?-20:0;}
function lobby(owner){return {owner,rev:0,phase:'lobby',cards:4,round:0,seats:[],deck:[],discard:[],turn:null,mode:'normal',ordered:null,drawn:null,last:null,note:''};}
const active=s=>s.seats.filter(p=>!p.out);
const seat=(s,n)=>s.seats.find(p=>p.name===n);
function take(s){if(!s.deck.length&&s.discard.length>1){const last=s.discard.pop();s.deck=shuffle(s.discard);s.discard=[last];}return s.deck.pop()||null;}
function available(s){return s.deck.length>0||s.discard.length>1;}
function give(s,p,n){let count=0;while(count<n){const c=take(s);if(!c)break;p.hand.push(c);count++;}return count;}
function after(s,name,steps=1){const a=active(s),i=a.findIndex(p=>p.name===name);return a[(i+steps+a.length)%a.length]?.name||null;}
function begin(s,names){s.seats=names.map(name=>({name,score:0,out:false,hand:[]}));s.round=0;deal(s,names[0]);}
function deal(s,first){s.round++;s.phase='play';s.deck=deck36();s.discard=[];s.last=null;s.mode='normal';s.ordered=null;s.drawn=null;for(const p of s.seats)p.hand=[];for(let i=0;i<s.cards;i++)for(const p of active(s))give(s,p,1);s.discard.push(take(s));s.turn=seat(s,first)&&!seat(s,first).out?first:active(s)[0].name;s.note='Новая раздача. Стартовая карта без спецэффектов.';}
function matches(s,c){const t=topCard(s);if(!t)return false;if(s.mode==='eight')return rank(c)==='8'||suit(c)===suit(t);if(s.ordered)return rank(c)==='Q'||suit(c)===s.ordered;return rank(c)==='Q'||rank(c)===rank(t)||suit(c)===suit(t);}
function legal(s,name,c){const p=seat(s,name);return s.phase==='play'&&s.turn===name&&p&&!p.out&&p.hand.includes(c)&&s.mode!=='queen'&&(s.mode!=='drawn'||s.drawn===c)&&matches(s,c);}
function canDraw(s,name){const p=seat(s,name);return s.phase==='play'&&s.turn===name&&p&&!p.out&&(s.mode==='normal'||(s.mode==='eight'&&!p.hand.some(c=>matches(s,c))));}
function advance(s,steps=1){s.turn=after(s,s.turn,steps);s.mode='normal';s.drawn=null;}
function finish(s,winner,c){
  const changes=[];for(const p of active(s)){const delta=p.name===winner?bonus(c):penalty(p.hand);p.score+=delta;const reset=p.score===101;if(reset)p.score=0;if(p.score>=102)p.out=true;changes.push({name:p.name,delta,reset,out:p.out,score:p.score});}
  s.last={winner,card:c,changes};s.phase=active(s).length<=1?'end':'round';s.turn=null;s.mode='normal';s.drawn=null;s.note='Раунд завершён.';
}
function complete(s,p,c){
  const r=rank(c),n=r==='6'?1:r==='7'?2:c==='SK'?4:0,skip=n>0||r==='A';
  s.note=p.name+' сыграл '+r+SUITS[suit(c)][0]+'.';
  if(skip){const target=seat(s,after(s,p.name));const count=n?give(s,target,n):0;s.note+=' '+target.name+': '+(n?'добор '+count+', ':'')+'пропуск хода.';}
  if(!p.hand.length){finish(s,p.name,c);return;}
  advance(s,skip?2:1);
}
function exhaustEight(s,p){if(!available(s)&&!p.hand.some(c=>matches(s,c))){s.note='Нет карт для закрытия восьмёрки. Ход передан.';advance(s);}}
function play(s,p,c){
  p.hand.splice(p.hand.indexOf(c),1);s.discard.push(c);s.ordered=null;s.drawn=null;
  if(rank(c)==='8'){s.mode='eight';s.note=p.name+' должен закрыть восьмёрку.';exhaustEight(s,p);return;}
  if(rank(c)==='Q'){s.mode='queen';s.note=p.name+' выбирает масть.';return;}
  complete(s,p,c);
}
function draw(s,p){
  const c=take(s);if(c)p.hand.push(c);
  if(s.mode==='eight'){s.note=c?p.name+' берёт карту для закрытия восьмёрки.':'Колода исчерпана.';exhaustEight(s,p);}
  else{s.mode='drawn';s.drawn=c;s.note=c?p.name+' взял карту.':'Колода исчерпана. Можно пасовать.';}
}
function forfeit(s,online){
  const before=active(s),lost=before.filter(p=>!online.includes(p.name));if(!lost.length)return false;
  const next=before.slice(before.findIndex(p=>p.name===s.turn)+1).concat(before).find(p=>!lost.includes(p));
  const turnLost=lost.some(p=>p.name===s.turn);for(const p of lost){s.deck.push(...p.hand);p.hand=[];p.out=true;p.forfeit=true;}shuffle(s.deck);
  if(active(s).length<=1){s.phase='end';s.turn=null;s.mode='normal';s.drawn=null;s.last=null;}
  else if(turnLost){if(s.mode==='queen')s.ordered=suit(topCard(s));s.turn=next.name;s.mode='normal';s.drawn=null;}
  s.note='Отключённые игроки исключены.';return true;
}
// The reducer is called only by the current host. Invalid actions do not mutate state.
function reduce(state,name,action,online){
  const s=clone(state),a=action||{},host=name===s.owner,p=seat(s,name);
  if(!online.includes(name))return null;
  if(a.kind==='settings'&&host&&s.phase==='lobby'&&[4,5].includes(a.cards)){s.cards=a.cards;return s;}
  if(a.kind==='start'&&host&&s.phase==='lobby'&&online.length>=2&&online.length<=4){begin(s,online);return s;}
  if(a.kind==='rematch'&&host&&s.phase==='end'&&online.length>=2&&online.length<=4){begin(s,online);return s;}
  if(a.kind==='forfeit'&&host&&['play','round'].includes(s.phase))return forfeit(s,online)?s:null;
  if(active(s).some(x=>!online.includes(x.name)))return null;
  if(a.kind==='next'&&host&&s.phase==='round'&&active(s).length>=2){deal(s,s.last?.winner);return s;}
  if(s.phase!=='play'||s.turn!==name||!p||p.out)return null;
  if(a.kind==='play'&&typeof a.card==='string'&&legal(s,name,a.card)){play(s,p,a.card);return s;}
  if(a.kind==='draw'&&canDraw(s,name)){draw(s,p);return s;}
  if(a.kind==='pass'&&s.mode==='drawn'){s.note=name+' пасует.';advance(s);return s;}
  if(a.kind==='suit'&&s.mode==='queen'&&typeof a.suit==='string'&&Object.prototype.hasOwnProperty.call(SUITS,a.suit)){s.ordered=a.suit;complete(s,p,topCard(s));return s;}
  return null;
}

// Transport: the Worker relays messages; the host commits every transition.
const BASE='https://durak-worker.wmkrix2.workers.dev';
const ROOM_CODE=/^[A-Z0-9]{4}$/;
const SESSION_KEY=code=>'wmkrix101.session.'+code;
function sessionFor(code){
  try{let value=sessionStorage.getItem(SESSION_KEY(code));if(!/^[a-f0-9]{32}$/.test(value||'')){value=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');sessionStorage.setItem(SESSION_KEY(code),value);}return value;}catch{return '';}
}
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;};
let socket=null,room='',nick='',me='',host='',members=[],state=null,ready=false,joining=false,manual=false;
let heartbeat=0,retry=0,timeout=0,retries=0,pending=false,pendingTimer=0,toastTimer=0;
let drawnKey='',handKey='',noticeKey='';
let sessionToken='',protocol=0,lastPong=0,networkHint='';
const isHost=()=>!!me&&me===host;
const connected=()=>ready&&socket?.readyState===WebSocket.OPEN;
const offline=()=>state?active(state).filter(p=>!members.includes(p.name)):[];
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4500);}
function status(text,mode){$('connection').textContent=text;$('connection').dataset.status=mode;}
function send(msg){if(!socket||socket.readyState!==WebSocket.OPEN)return false;try{socket.send(JSON.stringify(msg));return true;}catch{return false;}}
function publish(){if(isHost()&&state)send({type:'101/state',from:me,state});}
function commit(next){next.owner=me;next.rev=(state?.rev||0)+1;state=next;pending=false;publish();render();}
function apply(name,a,rev){if(!isHost()||!state||!members.includes(name))return;if(rev!==state.rev){publish();return;}const next=reduce(state,name,a,members);if(next)commit(next);else{send({type:'101/error',from:me,to:name,rev:state.rev});if(name===me)toast('Действие сейчас недоступно.');}}
function act(a){if(!connected()||pending||!state)return;if(isHost()){apply(me,a,state.rev);return;}pending=true;if(!send({type:'101/action',from:me,rev:state.rev,action:a})){pending=false;toast('Нет соединения.');return;}clearTimeout(pendingTimer);pendingTimer=setTimeout(()=>{pending=false;send({type:'101/sync',from:me});render();toast('Ожидание ответа хоста.');},2500);render();}
function names(list){return Array.isArray(list)?list.map(x=>typeof x==='string'?x:x?.name).filter(x=>typeof x==='string'&&x):[];}
function reconcile(){
  if(!me||!host||!members.includes(me))return;
  ready=true;joining=false;clearTimeout(timeout);retries=0;networkHint='';status('Подключено','on');
  if(isHost()){
    if(!state)commit(lobby(me));else if(state.owner!==me)commit(clone(state));else publish();
  }else send({type:'101/sync',from:me});
  render();
}
const CARD_ID=/^[SHDC](?:6|7|8|9|10|J|Q|K|A)$/;
function validState(s){
  if(!s||typeof s.owner!=='string'||!Number.isSafeInteger(s.rev)||s.rev<0||!['lobby','play','round','end'].includes(s.phase)||![4,5].includes(s.cards)||!Number.isSafeInteger(s.round)||s.round<0||!['normal','drawn','eight','queen'].includes(s.mode)||!(s.ordered===null||Object.prototype.hasOwnProperty.call(SUITS,s.ordered))||!Array.isArray(s.seats)||!Array.isArray(s.deck)||!Array.isArray(s.discard)||s.seats.length>4)return false;
  if(!s.seats.every(p=>p&&typeof p.name==='string'&&Array.isArray(p.hand)&&Number.isSafeInteger(p.score)&&typeof p.out==='boolean')||new Set(s.seats.map(p=>p.name)).size!==s.seats.length)return false;
  const cards=[...s.deck,...s.discard,...s.seats.flatMap(p=>p.hand)];
  if(!cards.every(c=>typeof c==='string'&&CARD_ID.test(c))||new Set(cards).size!==cards.length)return false;
  if(s.phase==='lobby')return s.seats.length===0&&cards.length===0;
  if(cards.length!==36||!s.discard.length||s.seats.length<2)return false;
  if(s.phase==='play'&&(!active(s).some(p=>p.name===s.turn)||active(s).length<2))return false;
  if(s.phase==='round'&&(!s.last||!s.seats.some(p=>p.name===s.last.winner)||!Array.isArray(s.last.changes)))return false;
  if(s.last&&(!Array.isArray(s.last.changes)||!s.last.changes.every(x=>x&&typeof x.name==='string'&&Number.isSafeInteger(x.delta))))return false;
  return true;
}
function receive(raw){
  let m;try{m=JSON.parse(raw);}catch{return;}if(!m||typeof m!=='object'||Array.isArray(m)||typeof m.type!=='string')return;
  let sender=typeof m.sender==='string'?m.sender:null;
  if(m.type==='broadcast'){
    const envelope=m;try{m=typeof m.data==='string'?JSON.parse(m.data):m.data||m.message;}catch{return;}
    if(!m||typeof m!=='object'||Array.isArray(m)||typeof m.type!=='string')return;
    sender=typeof envelope.sender==='string'?envelope.sender:(typeof m.sender==='string'?m.sender:null);
  }
  // A real relay stamps sender. A peer must never impersonate a server event.
  if(sender&&['welcome','system','pong'].includes(m.type))return;
  if(sender&&m.type.startsWith('101/')&&m.from!==sender)return;
  if(m.type==='welcome'&&typeof m.yourName==='string'){
    protocol=Math.max(protocol,Number(m.protocol)||1);lastPong=Date.now();me=m.yourName;nick=me;saveNick(me);$('nickname').value=me;reconcile();return;
  }
  if(m.type==='system'&&Array.isArray(m.players)){
    const list=names(m.players),explicitHost=typeof m.host==='string'?m.host:m.host?.name||'';
    if(!list.length)return;
    if(new Set(list).size!==list.length){
      // The original Worker allows duplicate names. The newcomer must choose another name.
      if(!ready){leave();toast('Никнейм уже занят. Введите другой никнейм и войдите снова.');}return;
    }
    members=list;host=explicitHost||list[0];
    if(!me&& !explicitHost && list.includes(nick)){protocol=0;me=nick;}
    if(Number(m.protocol)>=2){protocol=2;lastPong=Date.now();}
    reconcile();return;
  }
  if(m.type==='pong'){lastPong=Date.now();return;}
  if(!ready)return;
  if(m.type==='101/sync'&&isHost()&&members.includes(m.from)){publish();return;}
  if(m.type==='101/action'){apply(m.from,m.action,m.rev);return;}
  if(m.type==='101/state'&&!isHost()&&m.from===host&&validState(m.state)&&m.state.owner===host){
    if(state&&state.owner===host&&m.state.rev<state.rev)return;
    state=m.state;pending=false;clearTimeout(pendingTimer);render();return;
  }
  if(m.type==='101/error'&&m.from===host&&m.to===me){pending=false;clearTimeout(pendingTimer);render();toast('Ход отклонён хостом.');}
}
function saveNick(value){try{localStorage.setItem('wmkrix101.nick',value);}catch{}}
function setURL(code){const u=new URL(location.href);if(code)u.searchParams.set('room',code);else u.searchParams.delete('room');history.replaceState(null,'',u);}
function clearNetwork(){clearInterval(heartbeat);clearTimeout(retry);clearTimeout(timeout);clearTimeout(pendingTimer);pending=false;}
function connect(){
  clearNetwork();ready=false;joining=true;me='';host='';members=[];protocol=0;lastPong=Date.now();networkHint='';
  status(retries?'Переподключение…':'Подключение…','wait');render();
  const url=new URL(BASE.replace('https:','wss:')+'/ws');url.searchParams.set('room',room);url.searchParams.set('name',nick);url.searchParams.set('game','101');if(sessionToken)url.searchParams.set('session',sessionToken);
  let ws;try{ws=new WebSocket(url);}catch(e){joining=false;networkHint='Не удалось открыть WebSocket: '+e.message;status('Ошибка соединения','off');render();toast(networkHint);return;}
  socket=ws;
  ws.onopen=()=>{if(socket!==ws)return;heartbeat=setInterval(()=>{if(protocol>=2&&Date.now()-lastPong>75000){networkHint='Сервер не ответил на ping.';ws.close();return;}send({type:'ping'});},25000);};
  ws.onmessage=e=>{if(socket===ws)receive(e.data);};
  ws.onerror=()=>{if(socket===ws){networkHint='WebSocket недоступен. Проверьте адрес Worker и привязку ROOMS.';status('Ошибка соединения','wait');render();}};
  ws.onclose=e=>{
    if(socket!==ws)return;clearNetwork();const wasReady=ready;ready=false;joining=false;if(manual)return;
    networkHint=networkHint||(wasReady?'Связь с комнатой потеряна.':'Нет ответа от комнаты. Возможно, она заполнена или Worker не обновлён.');
    status('Связь потеряна','off');render();
    if(e.code===4001){toast('Эта сессия открыта в другой вкладке.');return;}
    if(retries>=(state?6:2)){const msg=networkHint;if(!state){const code=room;leave();$('roomInput').value=code;}toast(msg+' Попробуйте войти снова.');return;}
    retries++;retry=setTimeout(connect,Math.min(1000*2**(retries-1),12000));
  };
  timeout=setTimeout(()=>{if(!ready&&socket===ws){networkHint='Worker не прислал список игроков за 12 секунд.';ws.close();}},12000);
}
function enter(code,name){room=code.toUpperCase();nick=name;me='';state=null;members=[];host='';manual=false;retries=0;sessionToken=sessionFor(room);saveNick(name);setURL(room);connect();}
function leave(){manual=true;clearNetwork();const ws=socket;socket=null;if(ws)ws.close();try{if(room)sessionStorage.removeItem(SESSION_KEY(room));}catch{}room='';me='';host='';members=[];state=null;ready=false;joining=false;retries=0;sessionToken='';networkHint='';drawnKey=handKey=noticeKey='';setURL('');status('Не подключено','off');render();}
function getNick(){const value=$('nickname').value.trim();if(!value){toast('Введите никнейм.');$('nickname').focus();return null;}return value;}
async function createRoom(){
  const name=getNick();if(!name||joining||room)return;joining=true;render();status('Создание комнаты…','wait');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
  try{
    const url=BASE+'/create';let res=await fetch(url,{cache:'no-store',signal:controller.signal});
    if(res.status===405)res=await fetch(url,{method:'POST',signal:controller.signal});
    if(!res.ok){let message='HTTP '+res.status;try{const body=await res.json();if(body.error)message+=': '+body.error;}catch{}throw Error(message);}
    const data=await res.json(),code=String(data.roomId??'').toUpperCase();if(!ROOM_CODE.test(code))throw Error('Worker вернул некорректный код комнаты');
    enter(code,name);
  }catch(e){joining=false;status('Не подключено','off');toast('Не удалось создать комнату: '+(e.name==='AbortError'?'сервер не ответил':e.message));render();}finally{clearTimeout(timer);}
}
async function copyInvite(){const u=new URL(location.href);u.searchParams.set('room',room);try{await navigator.clipboard.writeText(u.href);toast('Ссылка скопирована!');}catch{const input=el('textarea');input.value=u.href;input.style.position='fixed';input.style.opacity='0';document.body.append(input);input.select();const ok=document.execCommand('copy');input.remove();if(ok)toast('Ссылка скопирована!');else window.prompt('Скопируйте ссылку:',u.href);}}

// UI: all player-provided text is rendered with textContent, never innerHTML.
function card(c,clickable=false){const button=el(clickable?'button':'div','card'+(['H','D'].includes(suit(c))?' red':''));const r=rank(c),symbol=SUITS[suit(c)][0];for(const pos of ['',' bottom']){const corner=el('span','corner'+pos);corner.append(el('span','',r),el('span','',symbol));button.append(corner);}button.append(el('span','pip',symbol));button.setAttribute('aria-label',r+' '+SUITS[suit(c)][1]);if(clickable)button.type='button';return button;}
function scoreRow(p,delta){const row=el('div','score-row'+(p.out?' out':state.turn===p.name?' active':''));let statusText=p.forfeit?'Вышел':p.out?'Выбыл ≥102':!members.includes(p.name)?'Нет связи':state.turn===p.name?'Ходит':'В игре';if(delta?.reset)statusText='101! Обнулён';row.append(el('b','',p.name+(p.name===me?' · Вы':'')),el('span','points',p.score+' / 101'),el('span','',delta?((delta.delta>0?'+':'')+delta.delta):p.hand.length+' карт'),el('span','status',statusText));return row;}
function renderLobby(){
  $('roomCode').textContent=room||'----';$('playerCount').textContent=members.length+' / 4';$('players').replaceChildren(...members.map(n=>{const li=el('li');li.append(el('span','',n+(n===me?' · Вы':'')),el('small','',n===host?'Хост':'Игрок'));return li;}));
  $('startCards').value=String(state?.cards||4);$('startCards').disabled=!connected()||!isHost();$('start').disabled=!connected()||!state||!isHost()||members.length<2||members.length>4;
  $('lobbyHint').textContent=!connected()?(networkHint||'Подключение к комнате…'):!state?'Получаем настройки хоста…':members.length>4?'В комнате больше четырёх игроков.':!isHost()?'Ожидаем начала игры от хоста.':members.length<2?'Пригласите ещё одного игрока.':'Все готовы? Начинайте партию.';
}
function renderGame(){
  const p=seat(state,me),paused=offline().length>0,turn=state.phase==='play'&&state.turn===me&&p&&!p.out,interactive=connected()&&!paused&&!pending;
  const spectator=!p||p.out;$('tableCode').textContent=room;$('roundTitle').textContent='Раунд '+state.round;
  const rows=state.seats.map(x=>scoreRow(x));for(const n of members.filter(n=>!seat(state,n))){const row=el('div','score-row');row.append(el('b','',n),el('span','points','—'),el('span','','—'),el('span','status','Наблюдает'));rows.push(row);}$('scoreRows').replaceChildren(...rows);
  $('opponents').replaceChildren(...active(state).filter(x=>x.name!==me).map(x=>el('span','opponent'+(x.name===state.turn?' active':''),x.name+' · '+x.hand.length+' ▧')));
  $('turnLabel').textContent=state.phase!=='play'?'Раздача завершена':paused?'Игра приостановлена':turn?'Ваш ход':'Ходит: '+state.turn;
  $('deckCount').textContent='Колода · '+state.deck.length;$('discardCount').textContent='Сброс · '+state.discard.length;
  $('deck').disabled=!interactive||!canDraw(state,me);const t=topCard(state);if(t!==drawnKey){drawnKey=t;$('discard').replaceChildren(...(t?[card(t)]:[]));}
  $('orderedSuit').hidden=!state.ordered;$('orderedSuit').textContent=state.ordered?'Заказано: '+SUITS[state.ordered].join(' '):'';
  $('suitPicker').hidden=!(turn&&state.mode==='queen');document.querySelectorAll('[data-suit]').forEach(b=>b.disabled=!interactive);
  $('pass').hidden=!(turn&&state.mode==='drawn');$('pass').disabled=!interactive;
  $('tableHint').textContent=paused?'Нет связи: '+offline().map(x=>x.name).join(', '):state.note;
  $('handCount').textContent=p&&!p.out?'· '+p.hand.length:'';
  const hand=spectator?[]:p.hand,key=JSON.stringify([me,hand]);if(key!==handKey){handKey=key;const scroll=$('hand').scrollLeft;$('hand').replaceChildren(...hand.map(c=>{const b=card(c,true);b.dataset.card=c;b.addEventListener('click',()=>act({kind:'play',card:c}));return b;}));$('hand').scrollLeft=scroll;}
  for(const b of $('hand').children){const ok=interactive&&legal(state,me,b.dataset.card);b.disabled=!ok;b.classList.toggle('playable',!!ok);}
  $('handHint').textContent=spectator?'Вы наблюдаете за партией.':!connected()?'Восстанавливаем связь…':paused?'Ожидаем возвращения игроков.':state.phase!=='play'?'Раздача завершена.':!turn?'Ожидайте своего хода.':state.mode==='queen'?'Выберите масть.':state.mode==='eight'?'Закройте восьмёрку или берите карты, пока не найдёте подходящую.':state.mode==='drawn'?'Сыграйте взятую карту или нажмите «Пас».':'Выберите подсвеченную карту или нажмите на колоду.';
  $('forfeit').hidden=!(isHost()&&paused&&state.phase==='play');$('forfeit').disabled=!connected()||pending;renderResult();
}
function renderResult(){
  const d=$('result');if(!['round','end'].includes(state.phase)){if(d.open)d.close();return;}
  const end=state.phase==='end',winner=end?active(state)[0]?.name:state.last?.winner;
  $('resultKicker').textContent=end?'МАТЧ ЗАВЕРШЁН':'РАУНД '+state.round+' ЗАВЕРШЁН';$('resultTitle').textContent=winner?(end?'Победитель: ':'Раунд выиграл: ')+winner:'Матч завершён';
  $('resultText').textContent=end?'Итоговый счёт всех участников.':'Очки за оставшиеся карты и бонус победителя.';
  const changes=state.last?.changes||[];$('resultRows').replaceChildren(...state.seats.map(p=>scoreRow(p,changes.find(x=>x.name===p.name))));
  const resets=changes.filter(x=>x.reset).map(x=>x.name);$('resultNotice').textContent=resets.length?'101! Счёт обнулён! '+resets.join(', '):'';
  const key=state.round+':'+state.rev+':'+resets.join(',');if(resets.length&&noticeKey!==key){noticeKey=key;toast('101! Счёт обнулён! '+resets.join(', '));}
  const next=$('next');next.textContent=!isHost()?'Ожидаем хоста…':end?'Сыграть ещё раз ↻':offline().length?'Исключить отключённых':'Следующий раунд →';next.disabled=!connected()||!isHost()||pending||(end&&(members.length<2||members.length>4));if(!d.open)d.showModal();
}
function render(){const inGame=!!state&&state.phase!=='lobby';$('menu').hidden=!!room;$('lobby').hidden=!room||inGame;$('game').hidden=!room||!inGame;$('create').disabled=joining||!!room;$('join').disabled=joining||!!room;if(!inGame&&$('result').open)$('result').close();if(room){if(inGame)renderGame();else renderLobby();}}
function init(){
  try{$('nickname').value=localStorage.getItem('wmkrix101.nick')||'';}catch{}
  const code=(new URL(location.href).searchParams.get('room')||'').toUpperCase();if(ROOM_CODE.test(code))$('roomInput').value=code;
  $('create').addEventListener('click',createRoom);$('joinForm').addEventListener('submit',e=>{e.preventDefault();const name=getNick(),code=$('roomInput').value.trim().toUpperCase();if(!name)return;if(!ROOM_CODE.test(code)){toast('Введите код из четырёх символов.');return;}if(!joining&&!room)enter(code,name);});
  $('roomInput').addEventListener('input',e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4);});$('copy').addEventListener('click',copyInvite);$('startCards').addEventListener('change',e=>act({kind:'settings',cards:Number(e.target.value)}));$('start').addEventListener('click',()=>act({kind:'start'}));$('deck').addEventListener('click',()=>act({kind:'draw'}));$('pass').addEventListener('click',()=>act({kind:'pass'}));$('forfeit').addEventListener('click',()=>act({kind:'forfeit'}));$('next').addEventListener('click',()=>act({kind:state.phase==='end'?'rematch':offline().length?'forfeit':'next'}));document.querySelectorAll('[data-suit]').forEach(b=>b.addEventListener('click',()=>act({kind:'suit',suit:b.dataset.suit})));document.querySelectorAll('[data-leave]').forEach(b=>b.addEventListener('click',()=>{if(confirm('Выйти из комнаты?'))leave();}));$('result').addEventListener('cancel',e=>e.preventDefault());render();
}
if(typeof document!=='undefined')init();
