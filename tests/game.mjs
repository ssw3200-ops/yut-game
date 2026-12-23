import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker,{rules} from '../worker/index.js';
const R=rules();
const s=R.make(['나','AI']);
assert.equal(R.dest({p:5,h:[0,1,2,3,4]},3).p,23);
assert.equal(R.dest({p:10,h:[9]},3).p,23);
assert.equal(R.dest({p:23,h:[22]},3).p,20);
assert.equal(R.dest({p:19,h:[18]},5).p,20);
assert.equal(R.dest({p:23,h:[22]},-1).p,22);
let stacked=R.make(['A','B']);stacked.phase='move';stacked.roll=2;
stacked.pieces[0][0]={p:1,h:[0]};stacked.pieces[0][1]={p:1,h:[0]};stacked.pieces[1][0]={p:3,h:[0,1,2]};
stacked=R.act(stacked,'move',0);assert.equal(stacked.pieces[0][1].p,3);assert.equal(stacked.pieces[1][0].p,0);assert.equal(stacked.turn,0);
let won=R.make(['A','B']);won.pieces[0]=[{p:20,h:[]},{p:20,h:[]},{p:20,h:[]},{p:19,h:[18]}];won.phase='move';won.roll=2;assert.equal(R.act(won,'move',3).winner,0);
let max=0;for(let n=0;n<150;n++){let g=R.make(['A','B','C','D']),moves=0;while(g.winner===null&&moves<5000){g=R.act(g,g.phase==='roll'?'roll':'move',R.ai(g));moves++;}assert.notEqual(g.winner,null);max=Math.max(max,moves);}console.log('150 complete four-player games; maximum actions:',max);
const sql=new DatabaseSync(':memory:');for(const file of ['0000_rooms.sql','0001_chat.sql','0002_chat_index.sql'])sql.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
const env={DB:{prepare(query){return {bind(...args){return{async run(){return{meta:{changes:Number(sql.prepare(query).run(...args).changes)}}},async first(){return sql.prepare(query).get(...args)},async all(){return {results:sql.prepare(query).all(...args)}}}}}}}};
async function api(op,data){let res=await worker.fetch(new Request('https://test/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),env);return {status:res.status,...await res.json()};}
let a=await api('create',{name:'아빠',capacity:2});assert.equal(a.status,200);
let b=await api('join',{name:'친구',code:a.code});assert.equal(b.status,200);assert.equal(b.me,1);
let first=await api('get',{code:a.code,token:a.token});assert.equal(first.players.length,2);
let selection=await api('start',{code:a.code,token:a.token,version:first.version});assert.equal(selection.status,200);assert.equal(selection.state.phase,'select');assert.deepEqual(selection.skins,[null,null]);
assert.equal((await api('action',{code:a.code,token:a.token,version:selection.version,type:'roll'})).status,400);
let chosen=await api('chooseSkin',{code:a.code,token:a.token,version:selection.version,skin:3});assert.equal(chosen.status,200);assert.deepEqual(chosen.skins,[3,null]);
assert.equal((await api('chooseSkin',{code:a.code,token:b.token,version:selection.version,skin:3})).status,409);
assert.equal((await api('chooseSkin',{code:a.code,token:b.token,version:chosen.version,skin:3})).status,400);
assert.equal((await api('chooseSkin',{code:a.code,token:a.token,version:chosen.version,skin:5})).status,400);
assert.equal((await api('chooseSkin',{code:a.code,token:b.token,version:chosen.version,skin:8})).status,400);
let started=await api('chooseSkin',{code:a.code,token:b.token,version:chosen.version,skin:5});assert.equal(started.status,200);assert.equal(started.state.phase,'roll');assert.deepEqual(started.state.playerSkins,[3,5]);
let unauthorized=await api('action',{code:a.code,token:b.token,version:started.version,type:'roll'});assert.equal(unauthorized.status,400);
let roll=await api('action',{code:a.code,token:a.token,version:started.version,type:'roll'});assert.equal(roll.status,200);
let stale=await api('action',{code:a.code,token:a.token,version:started.version,type:'roll'});assert.equal(stale.status,409);
let second=await api('get',{code:a.code,token:b.token});assert.deepEqual(second.state,roll.state);assert(!JSON.stringify(second).includes(a.token));
let unauthorizedGet=await api('get',{code:a.code,token:'wrong'});assert.equal(unauthorizedGet.status,400);
let page=await worker.fetch(new Request('https://test/'),env);assert.equal(page.status,200);let html=await page.text();assert(html.includes('<title>윷놀이'));let js=html.match(/<script>([\s\S]+)<\/script>/)[1];new Function(js);console.log('API two-client room, start, turn, stale write, authorization, sync, HTML script tests passed');

// Shared team tray, player rotation independent of side, team capture/win, character choices.
assert.throws(()=>R.make(['A','B','C'],'team'),/4명/);
let team=R.make(['A','B','C','D'],'team',3,[7,4,1,5]);
assert.deepEqual(team.playerTeams,[0,1,1,0]);assert.deepEqual(team.order,[0,1,3,2]);assert.deepEqual(team.playerSkins,[7,4,1,5]);assert.equal(team.pieces.length,2);
team.phase='move';team.roll=1;team=R.act(team,'move',0);assert.equal(team.turn,1);assert.equal(team.pieces[0][0].p,1);
team.phase='move';team.roll=2;team=R.act(team,'move',0);assert.equal(team.turn,3);assert.equal(R.side(team),0);assert.equal(R.options({...team,phase:'move',roll:1})[0].from,1);
team.phase='move';team.roll=1;team=R.act(team,'move',0);assert.equal(team.pieces[0][0].p,2);assert.equal(team.pieces[1][0].p,0);assert.equal(team.event,'capture');assert.equal(team.turn,3);
team.phase='move';team.roll=1;team.pieces[0]=[{p:20,h:[]},{p:20,h:[]},{p:20,h:[]},{p:19,h:[18]}];team=R.act(team,'move',3);assert.equal(team.winner,0);assert.equal(team.event,'win');assert.equal(R.sideName(team,team.winner),'홍팀');
let maxTeam=0;for(let n=0;n<150;n++){let g=R.make(['A','B','C','D'],'team',n%3+1),moves=0;while(g.winner===null&&moves<5000){g=R.act(g,g.phase==='roll'?'roll':'move',R.ai(g));moves++;}assert.notEqual(g.winner,null);assert(g.winner===0||g.winner===1);assert(g.pieces[g.winner].every(p=>p.p===20));maxTeam=Math.max(maxTeam,moves);}console.log('150 complete team games, AI for all seats; maximum actions:',maxTeam);
for(const [match,capacity] of [['individual',3],['individual',4],['team',4]]){
 let clients=[await api('create',{name:'P1',capacity,match,skin:7})];assert.equal(clients[0].status,200);const code=clients[0].code;
 let notReady=await api('start',{code,token:clients[0].token,version:clients[0].version});assert.equal(notReady.status,400);
 for(let i=1;i<capacity;i++){let p=await api('join',{name:'P'+(i+1),code,skin:i});assert.equal(p.status,200);clients.push(p)}
 let over=await api('join',{name:'P5',code});assert.equal(over.status,400);
 let l=await api('get',{code,token:clients[0].token});assert.equal(l.players.length,capacity);assert.deepEqual(l.skins,Array(capacity).fill(null));
 if(match==='team'){
  let denied=await api('partner',{code,token:clients[1].token,version:l.version,partner:3});assert.equal(denied.status,400);
  l=await api('partner',{code,token:clients[0].token,version:l.version,partner:3});assert.equal(l.status,200);
 }
 let g=await api('start',{code,token:clients[0].token,version:l.version});assert.equal(g.status,200);assert.equal(g.state.phase,'select');
 const picked=[7,1,5,2].slice(0,capacity);
 for(let i=0;i<capacity;i++){g=await api('chooseSkin',{code,token:clients[i].token,version:g.version,skin:picked[i]});assert.equal(g.status,200);assert.deepEqual(g.skins,[...picked.slice(0,i+1),...Array(capacity-i-1).fill(null)]);}
 assert.equal(g.state.phase,'roll');assert.equal(g.state.pieces.length,match==='team'?2:capacity);assert.deepEqual(g.state.playerSkins,picked);
 if(match==='team')assert.deepEqual(g.state.order,[0,1,3,2]);
 let rounds=0;while(g.state.winner===null&&rounds<600){const state=g.state;const res=await api('action',{code,token:clients[state.turn].token,version:g.version,type:state.phase==='roll'?'roll':'move',i:R.ai(state)});assert.equal(res.status,200,JSON.stringify(res));g=res;rounds++;if(rounds%25===0){for(const c of clients){let synced=await api('get',{code,token:c.token});assert.deepEqual(synced.state,g.state);assert.equal(synced.version,g.version)} }}
 assert.notEqual(g.state.winner,null);const restart=await api('restart',{code,token:clients[0].token,version:g.version});assert.equal(restart.status,200);assert.equal(restart.state.phase,'select');assert.deepEqual(restart.skins,Array(capacity).fill(null));let again=restart;
 for(let i=0;i<capacity;i++)again=await api('chooseSkin',{code,token:clients[i].token,version:again.version,skin:picked[capacity-i-1]});
 assert.equal(again.status,200);assert.deepEqual(again.state.playerSkins,[...picked].reverse());assert.deepEqual(again.state.playerTeams,g.state.playerTeams);assert.equal(again.state.winner,null);
 console.log(match,capacity+' clients: confirmed full match, sync, authorization and restart');
}
assert(html.includes('2대2 팀전'));assert(html.includes('우주문어'));assert(html.includes('로켓펭귄'));assert(html.includes('soundBtn'));

assert(html.includes('나만의 말 고르기'));assert(!html.includes('id="skinSeat"'));
const race1=await api('create',{capacity:2}),race2=await api('join',{code:race1.code}),raceStart=await api('start',{code:race1.code,token:race1.token,version:race2.version});
const race=await Promise.all([race1,race2].map(p=>api('chooseSkin',{code:race1.code,token:p.token,version:raceStart.version,skin:6})));
assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
const latest=await api('get',{code:race1.code,token:race1.token});assert.equal(latest.skins.filter(x=>x===6).length,1);assert.equal(latest.state.phase,'select');
console.log('Character selection phases, duplicate rejection, concurrent claims and rematch passed');

// Configurable lobby, guest replaces an AI, host permissions and AI turns.
let host=await api('create',{name:'방장'});assert.equal(host.capacity,2);
const codeMix=host.code;
let mixed=await api('configure',{code:codeMix,token:host.token,version:host.version,match:'team',capacity:2,difficulty:'god'});
assert.equal(mixed.status,200);assert.equal(mixed.capacity,4);assert.equal(mixed.state.match,'team');
mixed=await api('fillAI',{code:codeMix,token:host.token,version:mixed.version});
assert.deepEqual(mixed.aiLevels,[null,'god','god','god']);
let guest=await api('join',{name:'친구',code:codeMix});assert.equal(guest.status,200);assert.equal(guest.me,1);assert.deepEqual(guest.aiLevels,[null,null,'god','god']);assert.equal(guest.players.length,4);
assert.equal((await api('configure',{code:codeMix,token:guest.token,version:guest.version,match:'individual',capacity:2})).status,400);
mixed=await api('configure',{code:codeMix,token:host.token,version:guest.version,match:'individual',capacity:2,difficulty:'hard'});assert.equal(mixed.players.length,2);assert.equal(mixed.state.match,'individual');
mixed=await api('configure',{code:codeMix,token:host.token,version:mixed.version,match:'team',difficulty:'hard'});assert.equal(mixed.capacity,4);
mixed=await api('addAI',{code:codeMix,token:host.token,version:mixed.version});assert.deepEqual(mixed.aiLevels,[null,null,'hard']);
mixed=await api('removeAI',{code:codeMix,token:host.token,version:mixed.version});assert.deepEqual(mixed.aiLevels,[null,null]);
mixed=await api('fillAI',{code:codeMix,token:host.token,version:mixed.version});
mixed=await api('partner',{code:codeMix,token:host.token,version:mixed.version,partner:1});assert.equal(mixed.state.partner,1);
mixed=await api('start',{code:codeMix,token:host.token,version:mixed.version});assert.equal(mixed.state.phase,'select');
mixed=await api('chooseSkin',{code:codeMix,token:host.token,version:mixed.version,skin:7});assert.equal(mixed.state.phase,'select');
mixed=await api('chooseSkin',{code:codeMix,token:guest.token,version:mixed.version,skin:5});assert.equal(mixed.state.phase,'roll');assert.equal(new Set(mixed.skins).size,4);assert.deepEqual(mixed.state.aiLevels,[null,null,'hard','hard']);assert.deepEqual(mixed.state.playerTeams,[0,0,1,1]);
let tickCount=0,steps=0;const realNow=Date.now;let testNow=realNow();Date.now=()=>testNow;
try{
 while(mixed.state.phase!=='done'&&steps++<700){
  testNow+=2000;
  const state=mixed.state;
  const isAI=mixed.aiLevels[state.turn];
  const updated= isAI
   ?await api('tick',{code:codeMix,token:guest.token,version:mixed.version})
   :await api('action',{code:codeMix,token:state.turn===0?host.token:guest.token,version:mixed.version,type:state.phase==='roll'?'roll':'move',i:R.ai(state)});
  assert.equal(updated.status,200,JSON.stringify(updated));assert(updated.version>mixed.version);mixed=updated;if(isAI)tickCount++;
 }
 assert.equal(mixed.state.phase,'done');assert(tickCount>0);
}finally{Date.now=realNow}
assert.equal((await api('tick',{code:codeMix,token:'fake',version:mixed.version})).status,400);
for(const level of ['easy','medium','hard','god']){
 let g=R.make(['사람','AI']);g.phase='move';g.roll=3;g.pieces[0][0]={p:2,h:[0,1]};g.pieces[1][0]={p:5,h:[0,1,2,3,4]};assert(R.options(g).some(o=>o.i===R.ai(g,level,()=>.2)));
 if(level!=='easy')assert.equal(R.ai(g,level,()=>.2),0);
}
console.log('Online room configuration, AI add/remove, guest replacement, mixed team full game, four difficulty levels passed');

// Motion metadata follows exactly the authoritative traversal and captures.
for(const piece of [{p:0,h:[]},{p:5,h:[0,1,2,3,4]},{p:10,h:[9]},{p:23,h:[22]},{p:23,h:[27]},{p:19,h:[18]},{p:21,h:[5]}]){
 for(const n of [-1,1,2,3,4,5]){
  const expected=R.dest(piece,n),route=R.trace(piece,n);
  assert.equal(route[0],piece.p);
  if(expected)assert.equal(route.at(-1),expected.p);
 }
}
let motion=R.make(['나','친구']);
motion=R.act(motion,'roll',undefined,()=>.25);
assert.equal(motion.lastRollActor,0);assert.equal(motion.lastRoll,4);assert.equal(motion.phase,'roll');assert.deepEqual(motion.queue,[4]);
let toss=[.8,.2,.2,.8];motion=R.act(motion,'roll',undefined,()=>toss.shift());assert.deepEqual(motion.queue,[4,2]);assert.equal(motion.phase,'move');
motion=R.act(motion,'move',0);assert.deepEqual(motion.lastMove.path,[0,1,2,3,4]);assert.equal(motion.lastMove.count,1);assert.equal(motion.lastMove.seq,motion.seq);
assert.deepEqual(stacked.lastMove.path,[1,2,3]);assert.equal(stacked.lastMove.count,2);assert.deepEqual(stacked.lastMove.captured,[{side:1,count:1}]);
assert(html.includes('id="motionLayer"'));assert(html.includes('flying-yut'));assert(html.includes('routeLayer'));assert(html.includes('drag-ghost'));
console.log('Roll actor, move trace, existing capture and stack metadata verified');

// Lobby redesign retains all supported modes and defers setup until a mode is selected.
assert(html.includes('lobby-hero'));assert(html.includes('data:image/webp;base64,'));
assert(html.includes('id="localBox"'));assert(html.includes('id="startLocal"'));
for(const id of ['online','solo','local','create','join','nickname','soloDifficulty','playerCount','localDifficulty','closeLocal','closeOnline'])assert(html.includes('id="'+id+'"'));
assert(!html.includes('id="onlineBox" class="onlinebox"'));
console.log('New home lobby, mode settings and embedded cover art verified');

// Explicit departure releases lobby seats, transfers host authority, and preserves active play with bots.
let lh=await api('create',{name:'방장',capacity:3}),lg=await api('join',{code:lh.code,name:'친구'});
let lleft=await api('leave',{code:lh.code,token:lh.token,version:lg.version});assert.equal(lleft.status,200);
let promoted=await api('get',{code:lh.code,token:lg.token});assert.equal(promoted.me,0);assert.equal(promoted.host,0);assert.deepEqual(promoted.players,['친구']);
let botFill=await api('fillAI',{code:lh.code,token:lg.token,version:promoted.version});assert.equal(botFill.status,200);
let old=await api('create',{name:'처음 방장',capacity:2}),friend=await api('join',{code:old.code,name:'이어할 친구'});
let sg=await api('start',{code:old.code,token:old.token,version:friend.version});
sg=await api('chooseSkin',{code:old.code,token:old.token,version:sg.version,skin:0});
sg=await api('chooseSkin',{code:old.code,token:friend.token,version:sg.version,skin:1});
assert.equal(sg.state.phase,'roll');
let leave=await api('leave',{code:old.code,token:old.token,version:sg.version});
assert.equal(leave.status,200);
let handover=await api('get',{code:old.code,token:friend.token});assert.equal(handover.host,1);assert.deepEqual(handover.aiLevels,['medium',null]);assert.equal(handover.state.turn,0);assert.deepEqual(handover.skins,[0,1]);
assert.equal((await api('get',{code:old.code,token:old.token})).status,400);
let savedNow=Date.now;Date.now=()=>savedNow()+10000;
try{let advance=await api('tick',{code:old.code,token:friend.token,version:handover.version});assert.equal(advance.status,200);assert(advance.version>handover.version);}finally{Date.now=savedNow}
assert(html.includes('id="resultSticks"'));assert(html.includes('id="familyNames"'));
console.log('Room-leave, host handoff, bot takeover, new controls verified.');

// Multiple bonus throws accumulate, then any legal result may be used in chosen order.
let q=R.make(['A','B']);q=R.act(q,'roll',undefined,()=>.25);assert.equal(q.phase,'roll');assert.deepEqual(q.queue,[4]);q=R.act(q,'roll',undefined,()=>.8);assert.equal(q.phase,'roll');assert.deepEqual(q.queue,[4,5]);
let last=[.8,.25,.25,.8];q=R.act(q,'roll',undefined,()=>last.shift());assert.equal(q.phase,'move');assert.deepEqual(q.queue,[4,5,2]);q=R.act(q,'chooseRoll',1);assert.equal(q.roll,5);q=R.act(q,'move',0);assert.equal(q.pieces[0][0].p,5);assert.equal(q.turn,0);assert.deepEqual(q.queue,[4,2]);q=R.act(q,'move',0);assert.equal(q.phase,'move');assert.deepEqual(q.queue,[2]);q=R.act(q,'move',0);assert.equal(q.turn,1);assert.equal(q.phase,'roll');assert.deepEqual(q.queue,[]);
let c1=await api('create',{name:'채팅 테스트'}),c2=await api('join',{code:c1.code,name:'친구'});let c=await api('chatSend',{code:c1.code,token:c1.token,message:'안녕!'});assert.equal(c.status,200);assert.equal(c.messages[0].mine,true);assert.equal(c.messages[0].message,'안녕!');
let recv=await api('chatGet',{code:c1.code,token:c2.token});assert.equal(recv.status,200);assert.equal(recv.messages[0].mine,false);assert.equal(recv.messages[0].name,'채팅 테스트');assert(!JSON.stringify(recv).includes(c1.token));
assert.equal((await api('chatGet',{code:c1.code,token:'invalid'})).status,400);assert.equal((await api('chatSend',{code:c1.code,token:c1.token,message:'again'})).status,429);let sync=await api('get',{code:c1.code,token:c1.token});assert.equal(sync.version,c2.version);
assert(html.includes('yut-physics-canvas'));assert(html.includes('cluster-3'));assert(html.includes('id="chatPanel"'));assert(html.includes('id="rollQueue"'));
console.log('Queued rolls, explicit result choice, room chat authorization and independent game version verified.');

// Individual surrender and two-human team agreement; opponents cannot consent for another team.
let sv=R.make(['A','B','C','D'],'team',2);let vote=R.surrender(sv,0,[0,1,2,3]);assert.equal(vote.phase,'roll');assert.deepEqual(vote.surrenderVotes[0],[0]);let opposing=R.surrender(vote,1,[0,1,2,3]);assert.equal(opposing.winner,null);assert.deepEqual(opposing.surrenderVotes[1],[1]);let cancel=R.surrender(opposing,0,[0,1,2,3],true);assert.deepEqual(cancel.surrenderVotes[0],[]);vote=R.surrender(cancel,0,[0,1,2,3]);let vdone=R.surrender(vote,2,[0,1,2,3]);assert.equal(vdone.winner,1);assert.equal(vdone.winReason,'surrender');
let single=R.make(['A','B','C']);single=R.surrender(single,0,[0,1,2]);assert.equal(single.winner,null);assert.equal(single.turn,1);single=R.act(single,'roll',undefined,()=>.4);assert.equal(single.turn,1);single=R.surrender(single,2,[0,1,2]);assert.equal(single.winner,1);
let cpu=R.make(['A','B','C','D'],'team',2);cpu=R.surrender(cpu,0,[0,1]);assert.equal(cpu.winner,1);
let sh=await api('create',{match:'team',name:'팀 방장'});const sc=[sh];for(let i=1;i<4;i++)sc.push(await api('join',{code:sh.code,name:'팀 친구 '+i}));let ss=await api('start',{code:sh.code,token:sh.token,version:sc[3].version});for(let i=0;i<4;i++)ss=await api('chooseSkin',{code:sh.code,token:sc[i].token,version:ss.version,skin:i});let ss1=await api('surrender',{code:sh.code,token:sh.token,version:ss.version});assert.equal(ss1.state.winner,null);let ss2=await api('surrender',{code:sh.code,token:sc[2].token,version:ss1.version});assert.equal(ss2.state.winner,1);assert.equal(ss2.state.winReason,'surrender');
console.log('Individual surrender, two human team agreement, vote cancellation, AI partner and online team vote passed.');
{
 // Away player: AI covers the turn, the seat is kept, and play resumes when they return.
 const clock=Date.now;let at=clock();Date.now=()=>at;
 try{
  const a=await api('create',{name:'가',capacity:2}),b=await api('join',{code:a.code,name:'나'}),code=a.code;
  const poll=t=>api('get',{code,token:t}),pass=async(ms,...tokens)=>{for(let k=0;k<ms;k+=5000){at+=5000;for(const t of tokens)await poll(t);}};
  let r=await api('start',{code,token:a.token,version:b.version});
  r=await api('chooseSkin',{code,token:a.token,version:r.version,skin:0});
  assert.equal((await api('tick',{code,token:a.token,version:r.version})).state.phase,'select');
  await pass(45000,a.token);
  r=await api('tick',{code,token:a.token,version:r.version});assert.equal(r.state.phase,'roll');assert.notEqual(r.skins[1],0);assert.deepEqual(r.away,[false,true]);
  await poll(b.token);r=await poll(a.token);assert.deepEqual(r.away,[false,false]);
  const mine=async(token,seat)=>{let n=0;while(r.state.turn===seat&&r.state.phase!=='done'&&n++<60){const o=r.state.phase==='move'?R.options(r.state)[0].i:undefined;r=await api('action',{code,token,version:r.version,type:r.state.phase,i:o});assert.equal(r.status,200);}};
  await mine(a.token,0);assert.equal(r.state.turn,1);
  let v=r.version;await pass(120000,a.token,b.token);assert.equal((await api('tick',{code,token:a.token,version:v})).version,v,'a present but slow player keeps the turn');
  await pass(30000,a.token);assert.equal((await api('tick',{code,token:a.token,version:v})).version,v,'short absence keeps the turn');
  await pass(20000,a.token);r=await api('tick',{code,token:a.token,version:v});assert.equal(r.version,v+1);assert(r.state.history.some(h=>h.includes('나님이 자리를 비워')));
  let n=0;while(r.state.turn===1&&n++<60){at+=2000;r=await api('tick',{code,token:a.token,version:r.version});assert.equal(r.status,200);}
  assert.equal(r.state.turn,0);assert.equal(r.aiLevels[1],null);
  await mine(a.token,0);await poll(b.token);r=await poll(b.token);assert.deepEqual(r.away,[false,false]);
  v=r.version;at+=5000;assert.equal((await api('tick',{code,token:a.token,version:v})).version,v);
  r=await api('action',{code,token:b.token,version:v,type:'roll'});assert.equal(r.status,200,'returned player acts again');
 }finally{Date.now=clock}
 console.log('Away player: automatic character pick, AI cover, slow player protection and return passed.');
}
