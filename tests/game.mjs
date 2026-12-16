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
const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../drizzle/0000_rooms.sql',import.meta.url),'utf8'));
const env={DB:{prepare(query){return {bind(...args){return{async run(){return{meta:{changes:Number(sql.prepare(query).run(...args).changes)}}},async first(){return sql.prepare(query).get(...args)}}}}}}};
async function api(op,data){let res=await worker.fetch(new Request('https://test/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),env);return {status:res.status,...await res.json()};}
let a=await api('create',{name:'아빠',capacity:2});assert.equal(a.status,200);
let b=await api('join',{name:'친구',code:a.code});assert.equal(b.status,200);assert.equal(b.me,1);
let first=await api('get',{code:a.code,token:a.token});assert.equal(first.players.length,2);
let started=await api('start',{code:a.code,token:a.token,version:first.version});assert.equal(started.status,200);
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
 let l=await api('get',{code,token:clients[0].token});assert.equal(l.players.length,capacity);assert.deepEqual(l.skins,[7,...Array.from({length:capacity-1},(_,i)=>i+1)]);
 if(match==='team'){
  let denied=await api('partner',{code,token:clients[1].token,version:l.version,partner:3});assert.equal(denied.status,400);
  l=await api('partner',{code,token:clients[0].token,version:l.version,partner:3});assert.equal(l.status,200);
 }
 let g=await api('start',{code,token:clients[0].token,version:l.version});assert.equal(g.status,200);
 assert.equal(g.state.pieces.length,match==='team'?2:capacity);assert.deepEqual(g.state.playerSkins,l.skins);
 if(match==='team')assert.deepEqual(g.state.order,[0,1,3,2]);
 let rounds=0;while(g.state.winner===null&&rounds<600){const state=g.state;const res=await api('action',{code,token:clients[state.turn].token,version:g.version,type:state.phase==='roll'?'roll':'move',i:R.ai(state)});assert.equal(res.status,200,JSON.stringify(res));g=res;rounds++;if(rounds%25===0){for(const c of clients){let synced=await api('get',{code,token:c.token});assert.deepEqual(synced.state,g.state);assert.equal(synced.version,g.version)} }}
 assert.notEqual(g.state.winner,null);const restart=await api('restart',{code,token:clients[0].token,version:g.version});assert.equal(restart.status,200);assert.deepEqual(restart.state.playerSkins,g.state.playerSkins);assert.deepEqual(restart.state.playerTeams,g.state.playerTeams);assert.equal(restart.state.winner,null);
 console.log(match,capacity+' clients: confirmed full match, sync, authorization and restart');
}
assert(html.includes('2대2 팀전'));assert(html.includes('우주문어'));assert(html.includes('로켓펭귄'));assert(html.includes('soundBtn'));
