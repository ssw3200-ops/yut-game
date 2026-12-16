function rules(){
 const labels={ '-1':'빽도',1:'도',2:'개',3:'걸',4:'윷',5:'모'};
 const make=(names)=>({names,pieces:names.map(()=>Array.from({length:4},()=>({p:0,h:[]}))),turn:0,phase:'roll',roll:null,sticks:[],bonus:0,history:[],winner:null,seq:0});
 function next(p,prev,first){
  if(p===5&&first)return 21;
  if(p===10&&first)return 26;
  if(p===23)return first||prev===27?28:24;
  return ({21:22,22:23,24:25,25:15,26:27,27:23,28:29,29:20})[p]??p+1;
 }
 function dest(piece,n){
  let p=piece.p, h=[...piece.h];
  if(n===-1){if(p<=0||p===20)return null;return {p:h.pop()??0,h};}
  for(let i=0;i<n;i++){if(p===20)break;let q=next(p,h[h.length-1],i===0);h.push(p);p=q;}
  return {p,h};
 }
 function options(s){if(s.phase!=='move')return [];let seen=new Set();return s.pieces[s.turn].flatMap((piece,i)=>{
  if(piece.p===20||piece.p>0&&seen.has(piece.p))return [];if(piece.p>0)seen.add(piece.p);let d=dest(piece,s.roll);return d?[{i,from:piece.p,to:d.p}]:[];
 });}
 function log(s,msg){s.history.unshift(msg);s.history=s.history.slice(0,8);}
 function finishTurn(s){s.roll=null;if(s.bonus>0){s.bonus--;s.phase='roll';log(s,s.names[s.turn]+' 한 번 더!');}else{s.turn=(s.turn+1)%s.names.length;s.phase='roll';}}
 function act(state,type,i,random=Math.random){
  let s=structuredClone(state);if(s.winner!==null)throw Error('이미 끝난 경기예요.');
  if(type==='roll'){
   if(s.phase!=='roll')throw Error('먼저 말을 움직여 주세요.');
   s.sticks=Array.from({length:4},()=>random()<.5?1:0);let n=s.sticks.reduce((a,b)=>a+b,0);s.roll=n===0?5:n===1&&s.sticks[0]===1?-1:n;s.lastRoll=s.roll;s.rollSeq=(s.rollSeq||0)+1;
   log(s,s.names[s.turn]+' · '+labels[s.roll]+'!');
   if(s.roll>=4)s.bonus++;
   s.phase='move';if(!options(s).length){log(s,'움직일 수 있는 말이 없어요.');finishTurn(s);}
  }else if(type==='move'){
   let o=options(s).find(o=>o.i===i);if(!o)throw Error('움직일 수 없는 말이에요.');
   let a=s.pieces[s.turn],p=a[i].p,d=dest(a[i],s.roll),moved=0;
   a.forEach((v,j)=>{if(j===i||p>0&&p!==20&&v.p===p){a[j]={p:d.p,h:[...d.h]};moved++;}});
   if(d.p!==0&&d.p!==20){
    let captured=0;s.pieces.forEach((team,t)=>{if(t!==s.turn)team.forEach((v,j)=>{if(v.p===d.p){team[j]={p:0,h:[]};captured++;}});});
    if(captured){s.bonus++;log(s,s.names[s.turn]+' 상대 말 '+captured+'개 잡기!');}
    let stacked=a.filter(v=>v.p===d.p).length;if(stacked>moved)log(s,'말 '+stacked+'개 업기!');
   }
   if(d.p===20)log(s,s.names[s.turn]+' 말 '+moved+'개 완주!');
   if(a.every(v=>v.p===20)){s.winner=s.turn;s.phase='done';log(s,s.names[s.turn]+' 승리!');}else finishTurn(s);
  }else throw Error('잘못된 행동입니다.');
  s.seq++;return s;
 }
 function ai(s){let opts=options(s);return opts.map(o=>{let n=o.to===20?100:o.to===0?-20:0;let team=s.pieces[s.turn];n+=s.pieces.flatMap((v,t)=>t===s.turn?[]:v).filter(v=>v.p===o.to&&o.to!==0&&o.to!==20).length*35;n+=team.filter(v=>v.p===o.to&&o.to!==0&&o.to!==20).length*12;n+=o.from===0?3:7;return {...o,n:n+Math.random()*4};}).sort((a,b)=>b.n-a.n)[0]?.i;}
 return {make,act,options,dest,ai,labels};
}
const R=rules();
const TTL=24*60*60*1000;
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const name=(s)=>String(s||'').trim().slice(0,12)||'놀이 친구';
const safeCode=(s)=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
const randomCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join('');
function roomResult(row,token){
 let players=JSON.parse(row.players),state=JSON.parse(row.state),me=players.findIndex(p=>p.token===token);
 if(me<0)throw Error('방 참가 정보가 없어요.');
 return {code:row.code,players:players.map(p=>p.name),me,state,version:row.version,capacity:state.capacity};
}
async function api(req,env){
 if(!env.DB)return json({error:'온라인 서버 준비 중입니다.'},503);
 let url=new URL(req.url),op=url.pathname.split('/').pop();
 let body=await req.json();if(!body||typeof body!=='object'||Array.isArray(body))throw Error('잘못된 요청입니다.');
 if(op==='create'){
  await env.DB.prepare('DELETE FROM yut_rooms WHERE code IN (SELECT code FROM yut_rooms WHERE updated<? LIMIT 20)').bind(Date.now()-TTL).run();
  let token=crypto.randomUUID(),players=[{name:name(body.name),token}],state={capacity:Math.max(2,Math.min(4,Math.floor(Number(body.capacity)||2))),phase:'lobby'};
  for(let i=0;i<6;i++){
   let code=randomCode(),row={code,players:JSON.stringify(players),state:JSON.stringify(state),version:0};
   let result=await env.DB.prepare('INSERT OR IGNORE INTO yut_rooms(code,state,players,version,updated) VALUES(?,?,?,?,?)').bind(code,row.state,row.players,0,Date.now()).run();
   if(result.meta.changes){return json({...roomResult(row,token),token});}
  }throw Error('새 방을 만들지 못했어요. 다시 시도해 주세요.');
 }
 let code=safeCode(body.code),token=String(body.token||'');if(code.length!==6)throw Error('방 코드 6자리를 입력해 주세요.');
 let row=await env.DB.prepare('SELECT * FROM yut_rooms WHERE code=? AND updated>?').bind(code,Date.now()-TTL).first();
 if(!row)throw Error('방이 없거나 만료되었어요.');
 let players=JSON.parse(row.players),s=JSON.parse(row.state);
 if(op==='get')return json(roomResult(row,token));
 if(req.method!=='POST')return json({error:'잘못된 요청입니다.'},405);
 let me=players.findIndex(p=>p.token===token);
 if(op==='join'){
  if(me>=0)return json({...roomResult(row,token),token});
  if(s.phase!=='lobby'||players.length>=s.capacity)throw Error('이미 시작했거나 인원이 가득 찼어요.');
  token=crypto.randomUUID();players.push({name:name(body.name),token});
 }else{
  if(me<0)throw Error('방 참가 정보가 없어요.');
  if(Number(body.version)!==row.version)return json({error:'다른 플레이어가 먼저 움직였어요. 다시 확인해 주세요.'},409);
  if(op==='start'){if(me!==0||s.phase!=='lobby'||players.length<2)throw Error('두 명 이상 모이면 방장이 시작할 수 있어요.');s={...R.make(players.map(p=>p.name)),capacity:s.capacity};}
  else if(op==='action'){if(s.turn!==me)throw Error('내 차례가 아니에요.');s=R.act(s,body.type,body.i,()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296);}
  else if(op==='restart'){if(me!==0||s.phase!=='done')throw Error('방장이 다시 시작할 수 있어요.');s={...R.make(players.map(p=>p.name)),capacity:s.capacity};}
  else throw Error('잘못된 요청입니다.');
 }
 let updated={code,players:JSON.stringify(players),state:JSON.stringify(s),version:row.version+1};
 let result=await env.DB.prepare('UPDATE yut_rooms SET state=?,players=?,version=?,updated=? WHERE code=? AND version=?').bind(updated.state,updated.players,updated.version,Date.now(),code,row.version).run();
 if(!result.meta.changes)return json({error:'방 정보가 바뀌었어요. 다시 시도해 주세요.'},409);
 return json({...roomResult(updated,token),token});
}
const css=`
*{box-sizing:border-box}html,body{margin:0;min-height:100%;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Noto Sans KR",sans-serif;color:#2c3c31}body{background:#f5efe3;background-image:radial-gradient(ellipse at 50% 0%,#fffdf5 0%,#f5efe3 60%);font-size:16px}button,input,select{font:inherit}button{cursor:pointer;touch-action:manipulation;border:0;font-weight:800;transition:transform .15s,filter .15s}button:active{transform:scale(.96)}button:disabled{cursor:not-allowed;opacity:.5;transform:none}button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #e29c43;outline-offset:3px}button,input,select{-webkit-tap-highlight-color:transparent}.wrap{max-width:1100px;margin:auto;padding:18px 19px 36px}.brand{display:flex;justify-content:space-between;align-items:center;margin:0 0 16px}.logo{display:flex;align-items:center;gap:9px;font-weight:950;letter-spacing:-.05em;font-size:22px}.mark{display:inline-grid;place-items:center;background:#235743;color:#fff5dd;width:37px;height:37px;border-radius:12px;font-size:22px;transform:rotate(-5deg);box-shadow:0 3px 0 #143e2e}.mini{font-size:13px;color:#6e786c;font-weight:700}.ghost{background:#fff9ed;border:1px solid #dbd2bf;border-radius:11px;color:#375544;padding:10px 13px}.primary{background:#235743;color:#fff8e8;border-radius:16px;padding:15px 18px;box-shadow:0 4px 0 #153c2b}.primary:hover{filter:brightness(1.08)}.gold{background:#f0a744;color:#482f13;box-shadow:0 4px 0 #c47d25}.screen{display:none}.screen.active{display:block}.lobby{max-width:760px;margin:28px auto}.hero{position:relative;overflow:hidden;background:#235743;border-radius:28px;color:#fff6e5;padding:28px 26px 30px;box-shadow:0 9px 0 #163d2e,0 18px 40px #304d3f22;min-height:232px}.hero:after{content:"";position:absolute;right:-30px;bottom:-72px;width:250px;height:250px;border:2px solid #ffffff26;border-radius:50%;box-shadow:0 0 0 22px #ffffff0a,0 0 0 47px #ffffff0a;pointer-events:none}.hero h1{font-size:clamp(44px,7vw,72px);line-height:1;letter-spacing:-.08em;margin:18px 0 12px}.hero p{line-height:1.6;margin:0;font-weight:650;color:#e1eacc}.hero .little{font-size:14px;color:#f6cf87;font-weight:800;letter-spacing:.12em}.hero-yuts{position:absolute;right:34px;top:32px;width:142px;height:160px;transform:rotate(-27deg);display:flex;gap:10px;z-index:1}.hero-yuts .stick{width:26px;height:145px;box-shadow:3px 7px 7px #092a2860}.hero-yuts .stick:nth-child(2){transform:translateY(18px)}.hero-yuts .stick:nth-child(3){transform:translateY(-8px)}.hero-yuts .stick:nth-child(4){transform:translateY(16px)}.field{display:flex;gap:10px;align-items:center;margin:26px 0 13px}.field label{font-weight:800;white-space:nowrap}.field input,input.code,select{min-width:0;flex:1;background:#fffdf7;border:1px solid #d8d1bd;border-radius:12px;padding:12px 14px;color:#344736}.modes{display:grid;grid-template-columns:1fr 1fr;gap:13px}.mode{background:#fffcf4;border:1px solid #ddd6c3;border-radius:20px;padding:19px;text-align:left;box-shadow:0 4px 0 #e7dec8;color:#2b4736;min-height:142px}.mode b{display:block;font-size:23px;margin:10px 0 5px;letter-spacing:-.05em}.mode span{font-size:14px;font-weight:600;color:#72766a}.mode .emoji{font-size:34px}.onlinebox,.localbox{margin-top:19px;background:#fffcf4;border:1px solid #ded7c5;padding:20px;border-radius:20px;display:none}.onlinebox.show,.localbox.show{display:block}.onlinebox h2,.localbox h2{margin:0 0 10px;font-size:20px}.row{display:flex;gap:10px;align-items:center}.row>*{min-width:0}.row .primary{flex:1}.code{text-transform:uppercase;font-weight:900;letter-spacing:.16em}.sep{margin:16px 0;border:0;border-top:1px solid #ded7c5}.help{background:transparent;text-decoration:underline;color:#667660;padding:10px 0;font-size:14px}.gamegrid{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:20px;align-items:start}.boardbox{padding:clamp(10px,2vw,22px);border-radius:24px;background:#b56c36;box-shadow:0 8px 0 #824724,0 14px 24px #794f2f32;border:2px solid #cc904e;background-image:repeating-linear-gradient(3deg,#ffffff08 0 2px,#4127080c 3px 5px,transparent 6px 14px)}.board{position:relative;aspect-ratio:1/1;background:radial-gradient(ellipse,#fff0cc,#f7dba5 76%,#eec68a);border-radius:19px;border:3px solid #864a26;box-shadow:inset 0 2px 9px #72471742;overflow:hidden}.board:before{content:"";position:absolute;inset:3%;border:1px solid #b4773d55;border-radius:11px;pointer-events:none}.boardcenter{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:44%;height:44%;border-radius:50%;border:1px solid #af6d3333;box-shadow:0 0 0 8px #af6d330a,0 0 0 15px #af6d3308;pointer-events:none}.line{position:absolute;height:2px;background:#aa753e;transform-origin:left center;opacity:.7;pointer-events:none}.node{position:absolute;width:7.6%;aspect-ratio:1;border-radius:100%;border:2px solid #a56e3c;background:#ffedc6;transform:translate(-50%,-50%);display:grid;place-items:center;box-shadow:0 2px 1px #a9672840;color:#9b632e;font-size:clamp(8px,1.9vw,13px);font-weight:900;padding:0;z-index:2}.node.big{width:10.8%;background:#ecd098;border:2px solid #906334}.node.start{width:12%;background:#275742;border:3px solid #fff3ce;color:#fff6db;box-shadow:0 0 0 2px #275742;font-size:clamp(7px,1.6vw,12px)}.node:disabled{opacity:1;cursor:default;transform:translate(-50%,-50%)}.node:active{transform:translate(-50%,-50%) scale(.96)}.node.target{outline:3px dashed #2c8054;outline-offset:3px;background:#e2f3c5;animation:hint 1.3s infinite}.node.pick{cursor:pointer;outline:3px solid #fff8e6;outline-offset:3px}.node.pick:hover{filter:brightness(1.15)}@keyframes hint{50%{outline-offset:6px}}.token{width:90%;aspect-ratio:1;display:grid;place-items:center;position:absolute;inset:5%;border-radius:100%;font-size:clamp(11px,2.6vw,23px);color:white;background:var(--team);border:2px solid #fff5d9;box-shadow:0 2px 0 var(--dark),inset 0 2px 2px #ffffff75;font-weight:950}.token small{position:absolute;right:-25%;top:-22%;border-radius:50%;background:#fffdf1;color:#253b30;border:1px solid #a09878;font-size:clamp(8px,1.6vw,13px);width:62%;height:62%;display:grid;place-items:center}.side{display:grid;gap:13px}.turnbox,.teamcard,.throwbox,.history,.waitcard{background:#fffdf5;border:1px solid #dfd6c2;border-radius:18px;padding:15px;box-shadow:0 3px 0 #e7dec8}.turnbox{background:#235743;color:#fff5e1;border:0;position:relative;overflow:hidden}.turnbox .mini{color:#afd1b2}.turnbox h2{margin:6px 0 2px;font-size:24px;letter-spacing:-.05em}.turnbox p{margin:4px 0;font-size:14px;color:#e0ead4}.teams{display:grid;grid-template-columns:1fr;gap:9px}.teamcard.active{border:2px solid var(--team)}.teamhead{display:flex;align-items:center;gap:9px;justify-content:space-between}.teamname{display:flex;align-items:center;gap:8px;font-weight:850;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.teamcolor{width:19px;height:19px;border-radius:50%;background:var(--team);border:2px solid var(--dark);flex:none}.teamhead .mini{white-space:nowrap}.pieces{display:flex;gap:8px;align-items:center;margin-top:10px}.piece{display:grid;place-items:center;width:37px;height:37px;border-radius:50%;color:#fff;background:var(--team);border:2px solid var(--dark);box-shadow:0 2px 0 var(--dark);font-size:13px}.piece.on{background:#fff4d9;color:var(--dark);box-shadow:none}.piece.done{background:#e4edcf;color:#4e793d;border-color:#b7c69c;box-shadow:none}.piece.pick{outline:3px dashed #4b8d56;outline-offset:2px}.piece:disabled{opacity:1}.throwbox{text-align:center}.throwbox .result{font-size:30px;font-weight:1000;color:#2b5c42;min-height:41px;letter-spacing:-.05em}.sticks{height:85px;display:flex;justify-content:center;align-items:center;gap:12px;perspective:400px;margin:4px 0 9px}.stick{display:block;width:23px;height:74px;border-radius:9px;background:linear-gradient(90deg,#996132,#e4a965 22%,#f8cf91 45%,#bc7c3d 86%);border:1px solid #a66b33;position:relative;box-shadow:3px 4px 4px #a66b3344;transform:rotate(10deg);transition:transform .25s}.stick:before{content:"";position:absolute;inset:3px 5px;border-left:1px solid #9f69374a;border-right:1px solid #fff3c970;border-radius:8px}.stick.flat{background:linear-gradient(90deg,#edc17e,#fff0bf 35%,#fbe1a6 70%,#ce9657);transform:rotate(-9deg)}.stick.flat:after{content:"×";position:absolute;inset:0;display:grid;place-items:center;color:#a86b38;font-weight:900;font-size:19px}.stick.marked.flat:after{content:"●";font-size:11px;color:#9f4439}.sticks.toss .stick{animation:toss .56s cubic-bezier(.2,.7,.3,1) both}.sticks.toss .stick:nth-child(2){animation-delay:.035s}.sticks.toss .stick:nth-child(3){animation-delay:.07s}.sticks.toss .stick:nth-child(4){animation-delay:.11s}@keyframes toss{0%{transform:translateY(15px) rotate(10deg)}45%{transform:translateY(-65px) rotate(180deg) rotateY(170deg)}100%{transform:translateY(0) rotate(-18deg)}}#rollBtn{width:100%;font-size:20px;padding:14px}.history h3{margin:0 0 8px;font-size:16px}.history p{margin:5px 0;color:#687566;font-size:14px;line-height:1.35}.boardhint{text-align:center;margin:14px 0 0;font-size:14px;color:#6b6659;font-weight:700}.waitcard{text-align:center;max-width:570px;margin:35px auto;padding:28px}.roomcode{font-size:43px;font-weight:1000;letter-spacing:.15em;color:#235743;background:#f1e9d8;border-radius:15px;padding:14px;margin:18px 0}.waitcard h2{margin:4px 0}.waitlist{display:grid;gap:9px;text-align:left;margin:20px 0}.waitplayer{background:#f5f0e4;border-radius:11px;padding:12px;display:flex;justify-content:space-between;font-weight:750}.waitplayer.empty{color:#9e9b8b}.waitcard .primary{width:100%;margin:8px 0}.modal{display:none;position:fixed;inset:0;background:#1a2f25aa;z-index:8;align-items:center;justify-content:center;padding:18px;backdrop-filter:blur(5px)}.modal.show{display:flex}.dialog{width:min(480px,100%);background:#fff9ed;border-radius:22px;padding:24px;max-height:85vh;overflow:auto;box-shadow:0 15px 55px #0004}.dialog h2{margin:0 0 12px}.dialog p{line-height:1.6;margin:10px 0}.dialog button{width:100%;margin-top:12px}.status{font-size:14px;font-weight:800;color:#77614b;min-height:20px;margin:10px 0;text-align:center}.status:empty{display:none}.status.err{color:#a84634}.roomtag{font-size:13px;font-weight:750;color:#556e5d;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.confetti{font-size:48px;text-align:center}.back{display:none}.back.show{display:block}
@media(max-width:760px){.wrap{padding:12px 10px 25px}.brand{margin-bottom:10px}.gamegrid{display:flex;flex-direction:column;gap:10px}.gamegrid>div{width:100%}.side{display:contents}.turnbox{order:-2;width:100%;padding:11px 14px;display:flex;align-items:center;justify-content:space-between;gap:8px}.turnbox h2{font-size:20px;margin:2px 0}.turnbox p{margin:0;max-width:50%;text-align:right}.boardbox{order:-1;max-width:540px;margin:auto;padding:9px;border-radius:19px}.boardhint{margin:8px 0 0;font-size:13px}.teams{width:100%;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;order:1}.teamcard{padding:10px 9px}.teamname{font-size:14px}.teamhead .mini{font-size:12px}.piece{width:30px;height:30px}.pieces{gap:7px;margin-top:7px}.throwbox{width:100%;display:grid;grid-template-columns:1fr 1.1fr;align-items:center;gap:1px 12px;padding:8px 12px;order:0}.throwbox .result{font-size:25px;min-height:26px}.sticks{grid-row:1/3;height:68px;gap:11px;margin:0}.stick{height:60px;width:20px}.throwbox #rollBtn{font-size:18px;padding:10px}.history{width:100%;order:2}.hero{padding:25px 19px;min-height:208px}.hero-yuts{right:15px;top:33px;transform:rotate(-27deg) scale(.75);transform-origin:top right}.hero p{font-size:14px;max-width:63%}.lobby{margin:18px auto}.mode{padding:14px;min-height:134px}.mode b{font-size:20px}.mode span{font-size:13px}.hero .little{font-size:12px}.logo{font-size:20px}.brand .ghost{font-size:13px;padding:8px 10px}.waitcard{margin:20px auto;padding:20px}.roomcode{font-size:36px}}
.node.start>span{line-height:1.1;max-width:80%;word-break:keep-all}.node.selected,.piece.selected{outline:3px solid #235743;outline-offset:3px}.node.target{z-index:4}.teamname>span:last-child{overflow:hidden;text-overflow:ellipsis}.teamname .teamcolor{flex-shrink:0}.gamegrid>div:first-child{min-width:0}.row input{width:100%}.piece{flex-shrink:0}.boardhint:empty{display:none}.gamegrid .status:empty{display:none}.hero-yuts{pointer-events:none}.mode:hover{background:#fff7e5}.node .token{pointer-events:none}.boardbox{touch-action:manipulation}@media(max-width:380px){.hero-yuts{right:5px;transform:rotate(-27deg) scale(.62)}.hero p{max-width:67%}.mode b{font-size:19px}.mode{padding:12px}.piece{width:26px;height:26px}.pieces{gap:5px}.teamhead{gap:3px}.teamname{gap:4px}.teamcolor{width:15px;height:15px}.brand .row{gap:5px}.brand .logo{font-size:17px}.brand .mark{width:29px;height:29px}.roomtag{display:none}.node.start{font-size:9px}}@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;
const html=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>윷놀이 · 세아이랩</title><meta name="description" content="혼자서도 친구와도 즐기는 전통 윷놀이"><style>${css}</style></head><body><main class="wrap">
<header class="brand"><div class="logo"><span class="mark">윷</span> 세아이랩 윷놀이</div><div class="row"><span id="roomTag" class="roomtag"></span><button id="back" class="ghost back">홈</button><button id="help" class="ghost" aria-label="윷놀이 규칙">놀이 방법</button></div></header>
<section id="home" class="screen active lobby"><div class="hero"><span class="little">우리 함께 한 판!</span><h1>윷놀이</h1><p>던지고, 업고, 잡고!<br>말 네 개를 모두 데려오세요.</p><div class="hero-yuts" aria-hidden="true"><i class="stick flat"></i><i class="stick"></i><i class="stick flat"></i><i class="stick"></i></div></div>
<div class="field"><label for="nickname">내 별명</label><input id="nickname" maxlength="12" placeholder="별명을 입력하세요" autocomplete="off"></div>
<div class="modes"><button id="solo" class="mode"><span class="emoji">🤖</span><b>혼자 하기</b><span>AI와 1:1 대결</span></button><button id="online" class="mode"><span class="emoji">🧑‍🤝‍🧑</span><b>온라인 대결</b><span>친구와 2~4인 대결</span></button><button id="local" class="mode" style="grid-column:1/-1;min-height:80px;display:flex;gap:18px;align-items:center"><span class="emoji">🏡</span><div><b style="margin:0 0 4px">같이 하기</b><span>한 기기로 가족과 번갈아 플레이</span></div></button></div>
<div id="onlineBox" class="onlinebox"><h2>온라인 방 만들기</h2><div class="row"><select id="capacity" aria-label="최대 인원"><option value="2">2인</option><option value="3">3인</option><option value="4">4인</option></select><button id="create" class="primary">방 만들기</button></div><hr class="sep"><h2>친구 방 참가</h2><div class="row"><input id="joinCode" class="code" maxlength="6" placeholder="방 코드" aria-label="방 코드"><button id="join" class="primary">참가</button></div><div id="homeStatus" class="status" role="status"></div></div>
<div id="localBox" class="localbox"><h2>함께할 인원</h2><div class="row"><select id="localCount" aria-label="플레이 인원"><option>2</option><option>3</option><option>4</option></select><button id="localStart" class="primary">시작하기</button></div></div></section>
<section id="waiting" class="screen"><div class="waitcard"><h2>친구를 기다리고 있어요</h2><p class="mini">방 코드를 친구에게 알려 주세요.</p><div id="roomCode" class="roomcode"></div><button id="copy" class="ghost">초대 링크 복사</button><div id="waitlist" class="waitlist"></div><button id="startOnline" class="primary">게임 시작</button><div id="waitStatus" class="status" role="status"></div></div></section>
<section id="game" class="screen"><div class="gamegrid"><div><div class="boardbox"><div id="board" class="board" aria-label="윷놀이판"><div class="boardcenter"></div></div></div><div id="boardHint" class="boardhint">윷을 던지고 말을 선택하세요.</div><div id="gameStatus" class="status" role="status"></div></div><div class="side"><div class="turnbox"><div><div class="mini" id="modeLabel"></div><h2 id="turnTitle"></h2></div><p id="turnInstruction"></p></div><div class="throwbox"><div id="sticks" class="sticks"></div><div id="result" class="result">윷 던지기</div><button id="rollBtn" class="primary gold">윷 던지기</button></div><div id="teams" class="teams"></div><div class="history"><h3>놀이 기록</h3><div id="history"></div></div></div></div></section>
<div id="rulesModal" class="modal" role="dialog" aria-modal="true" aria-label="놀이 방법"><div class="dialog"><h2>윷놀이 방법</h2><p>윷을 던지고 도(1), 개(2), 걸(3), 윷(4), 모(5)만큼 이동해요. 표시된 윷 하나만 앞면이면 빽도(뒤로 1칸)예요.</p><p>모서리나 가운데에 정확히 멈추면 다음 이동 때 지름길을 갈 수 있어요. 가운데에서 출발하면 도착 방향으로 가요.</p><p>같은 팀의 말은 업어서 함께 이동해요. 상대 말을 잡거나 윷·모가 나오면 한 번 더 던져요. 말 네 개가 모두 도착하면 승리!</p><button class="primary" id="closeHelp">알겠어요!</button></div></div>
<div id="winModal" class="modal" role="dialog" aria-modal="true"><div class="dialog"><div class="confetti">🎉</div><h2 id="winTitle" style="text-align:center"></h2><p style="text-align:center">말 네 개를 모두 데려왔어요!</p><button id="replay" class="primary">다시 한 판</button><button id="winHome" class="ghost">홈으로</button><button id="dismissWin" class="ghost">게임판 보기</button></div></div></main>
<script>const R=(${rules.toString()})();(${client.toString()})();</script></body></html>`;
function client(){
 const $=id=>document.getElementById(id);
 const E=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!=null)x.textContent=txt;return x};
 const teams=[['#d35b46','#9e382a','🐯'],['#4879c5','#3158a2','🐳'],['#e1a02d','#aa7219','🐥'],['#7c55ab','#573689','🐰']];
 const coords={0:[89,89],20:[89,89],5:[89,11],10:[11,11],15:[11,89],23:[50,50]};
 for(let n=1;n<5;n++)coords[n]=[89,89-n*15.6];
 for(let n=6;n<10;n++)coords[n]=[89-(n-5)*15.6,11];
 for(let n=11;n<15;n++)coords[n]=[11,11+(n-10)*15.6];
 for(let n=16;n<20;n++)coords[n]=[11+(n-15)*15.6,89];
 Object.assign(coords,{21:[76,24],22:[63,37],24:[37,63],25:[24,76],26:[24,24],27:[37,37],28:[63,63],29:[76,76]});
 let mode='home',s=null,room=null,selected=null,waiting=false,pollBusy=false,pollEpoch=0,lastRollSeq=-1,lastSeq=-1,aiTimer=null,actionBusy=false,rollAnimateTimer=null,winShown=false;
 const safeStore={get(k){try{return sessionStorage.getItem(k)}catch{return null}},set(k,v){try{sessionStorage.setItem(k,v)}catch{}},remove(k){try{sessionStorage.removeItem(k)}catch{}}};
 const name=()=>($('nickname').value.trim().slice(0,12)||'나');
 $('nickname').value=safeStore.get('yut.name')||'';
 $('nickname').oninput=()=>safeStore.set('yut.name',$('nickname').value);
 const code=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
 const setStatus=(id,msg='',err=false)=>{let el=$(id);el.textContent=msg;el.classList.toggle('err',err)};
 function show(id){for(let p of document.querySelectorAll('.screen'))p.classList.toggle('active',p.id===id);$('back').classList.toggle('show',id!=='home');$('roomTag').textContent=room?'방 '+room.code:'';window.scrollTo(0,0);}
 function resetView(){selected=null;lastRollSeq=-1;lastSeq=-1;winShown=false;clearTimeout(aiTimer);clearTimeout(rollAnimateTimer);$('winModal').classList.remove('show');}
 function localStart(kind,count=2){if(waiting)return;pollEpoch++;room=null;safeStore.remove('yut.room');mode=kind;resetView();s=R.make(kind==='solo'?[name(),'AI 친구']:[name(),...Array.from({length:count-1},(_,i)=>'친구 '+(i+2))]);show('game');setStatus('gameStatus');render();}
 function myTurn(){return (mode==='local'||mode==='solo'&&s?.turn===0||mode==='online'&&room?.me===s?.turn)&&s?.phase!=='done'}
 function createBoard(){
  let b=$('board');
  const line=(a,c)=>{let A=coords[a],C=coords[c],x=C[0]-A[0],y=C[1]-A[1],l=E('div','line');l.style.cssText='left:'+A[0]+'%;top:'+A[1]+'%;width:'+Math.hypot(x,y)+'%;transform:rotate('+Math.atan2(y,x)+'rad)';b.append(l)};
  [[0,5],[5,10],[10,15],[15,0],[5,15],[10,0]].forEach(([a,c])=>line(a,c));
  for(let n of [0,...Array.from({length:19},(_,i)=>i+1),...Array.from({length:9},(_,i)=>i+21)]){
   let e=E('button','node'+([5,10,15,23].includes(n)?' big':'')+(n===0?' start':''));e.id='node'+n;e.type='button';e.style.left=coords[n][0]+'%';e.style.top=coords[n][1]+'%';e.setAttribute('aria-label',n===0?'출발과 도착':n===23?'가운데':n+'번 칸');e.onclick=()=>tapNode(n);b.append(e);
  }
 }
 createBoard();
 function select(i){if(!myTurn()||s.phase!=='move'||actionBusy)return;let o=R.options(s).find(v=>v.i===i);if(!o)return;selected=i;render();}
 function tapNode(n){if(!myTurn()||actionBusy||s.phase!=='move')return;let opts=R.options(s),cur=opts.find(o=>o.i===selected);if(cur&&(cur.to===n||cur.to===20&&n===0)){perform('move',cur.i);return}let o=opts.find(o=>o.from===n);if(o)select(o.i);}
 function selectedOption(){return R.options(s).find(o=>o.i===selected)}
 function teamStyle(e,t){e.style.setProperty('--team',teams[t][0]);e.style.setProperty('--dark',teams[t][1]);}
 function render(){
  if(!s||s.phase==='lobby')return;
  let turn=s.turn,play=myTurn()&&!actionBusy,opts=s.phase==='move'&&play?R.options(s):[];
  if(!opts.some(o=>o.i===selected))selected=null;
  if(opts.length&&selected===null&&opts.every(o=>o.from===opts[0].from&&o.to===opts[0].to))selected=opts[0].i;
  const target=selectedOption();
  for(let n of [0,...Array.from({length:19},(_,i)=>i+1),...Array.from({length:9},(_,i)=>i+21)]){
   let node=$('node'+n),owner=-1,count=0;node.replaceChildren();node.classList.remove('target','pick','selected');node.disabled=true;
   if(n===0)node.append(E('span','', '출발·도착'));
   else if(n===23)node.append(E('span','','★'));
   else if([5,10,15].includes(n))node.append(E('span','','◆'));
   if(n>0)for(let t=0;t<s.pieces.length;t++){let c=s.pieces[t].filter(v=>v.p===n).length;if(c){owner=t;count=c;break}}
   if(owner>=0){let token=E('div','token',teams[owner][2]);teamStyle(token,owner);if(count>1)token.append(E('small','',count));node.append(token)}
   if(n>0&&opts.some(o=>o.from===n)){node.classList.add('pick');node.disabled=false;}
   if(target&&(target.to===n||target.to===20&&n===0)){node.classList.add('target');node.disabled=false;}
   if(target&&target.from===n&&n>0)node.classList.add('selected');
  }
  $('modeLabel').textContent=mode==='solo'?'AI 대결':mode==='local'?'가족 대결':'온라인 대결';
  $('turnTitle').textContent=s.phase==='done'?s.names[s.winner]+' 승리!':teams[turn][2]+' '+s.names[turn]+' 차례';
  $('turnInstruction').textContent=s.phase==='done'?'경기가 끝났어요':!myTurn()?'상대가 놀고 있어요':s.phase==='roll'?'윷을 던져요!':selected===null?'움직일 말을 골라요':'초록색 목적지를 눌러요';
  $('boardHint').textContent=s.phase==='move'&&play?(selected===null?'아래 팀 카드 또는 윷판에서 움직일 말을 누르세요.':'초록색 표시를 누르면 이동해요.'):'';
  $('rollBtn').textContent=s.phase==='move'?(play&&target?'말 이동하기':'말을 선택하세요'):(s.phase==='done'?'다시 한 판':'윷 던지기');
  $('rollBtn').disabled=s.phase==='done'?mode==='online'&&room?.me!==0:!play||s.phase==='move'&&!target;
  let sticks=$('sticks'),seq=s.rollSeq||0,animate=seq!==lastRollSeq&&seq>0;lastRollSeq=seq;
  if(animate||seq===0||!sticks.children.length){sticks.replaceChildren();for(let i=0;i<4;i++)sticks.append(E('i','stick'+(s.sticks?.[i]?' flat':'')+(i===0?' marked':'')));if(animate){beep();sticks.classList.remove('toss');void sticks.offsetWidth;sticks.classList.add('toss');clearTimeout(rollAnimateTimer);rollAnimateTimer=setTimeout(()=>sticks.classList.remove('toss'),760);}}
  $('result').textContent=s.lastRoll!=null?R.labels[s.lastRoll]+(s.lastRoll===-1?' · −1':' · '+s.lastRoll):'준비!';
  let cards=$('teams');cards.replaceChildren();
  s.names.forEach((nm,t)=>{
   const tc=E('article','teamcard'+(turn===t?' active':''));teamStyle(tc,t);
   let h=E('div','teamhead'),tn=E('div','teamname');tn.append(E('span','teamcolor'),E('span','',teams[t][2]+' '+nm+(mode==='online'&&room?.me===t?' (나)':'')));
   h.append(tn,E('span','mini',s.pieces[t].filter(v=>v.p===20).length+'/4 도착'));tc.append(h);
   let pieces=E('div','pieces');s.pieces[t].forEach((p,i)=>{
    let btn=E('button','piece'+(p.p===20?' done':p.p>0?' on':'')+(t===turn&&opts.some(o=>o.i===i)?' pick':'')+(t===turn&&selected===i?' selected':''),p.p===20?'✓':p.p===0?teams[t][2]:i+1);
    btn.type='button';btn.title=p.p===20?'완주':p.p===0?'대기 중인 말 '+(i+1):'윷판 위 말 '+(i+1);btn.setAttribute('aria-label',nm+' '+btn.title);btn.disabled=t!==turn||!opts.some(o=>o.i===i);btn.onclick=()=>select(i);pieces.append(btn)
   });tc.append(pieces);cards.append(tc)
  });
  $('history').replaceChildren(...s.history.map(h=>E('p','',h)));
  if(s.phase==='done'&&!winShown){winShown=true;$('winTitle').textContent=teams[s.winner][2]+' '+s.names[s.winner]+' 승리!';$('replay').disabled=mode==='online'&&room.me!==0;$('replay').textContent=$('replay').disabled?'방장이 다시 시작할 수 있어요':'다시 한 판';$('winModal').classList.add('show')}
  lastSeq=s.seq;
  clearTimeout(aiTimer);if(mode==='solo'&&s.turn===1&&s.phase!=='done'){aiTimer=setTimeout(()=>{if(mode!=='solo'||s.turn!==1)return;try{s=R.act(s,s.phase==='roll'?'roll':'move',s.phase==='move'?R.ai(s):undefined);selected=null;render()}catch(e){setStatus('gameStatus','AI 대결을 진행할 수 없어요.',true)}},s.phase==='roll'?850:1050)}
 }
 async function call(op,payload){let res=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'});let data=await res.json().catch(()=>({error:'서버 응답을 확인할 수 없어요.'}));if(!res.ok||data.error)throw Error(data.error||'연결에 실패했어요.');return data;}
 function persist(){if(room)safeStore.set('yut.room',JSON.stringify({code:room.code,token:room.token}));}
 function accept(data,token){if(room&&data.code===room.code&&data.version<room.version)return;let previous=room;room={...data,token:token||data.token||previous?.token};persist();s=data.state;
  if(s.phase==='lobby'){if(!$('waiting').classList.contains('active'))show('waiting');renderLobby()}
  else{if(!$('game').classList.contains('active')){resetView();show('game')}else if(s.seq===0&&previous?.state?.phase==='done')resetView();if(!previous||previous.version!==room.version){selected=null}render();}
 }
 function renderLobby(){let cap=s.capacity||2;$('roomCode').textContent=room.code;$('waitlist').replaceChildren(...Array.from({length:cap},(_,i)=>{let e=E('div','waitplayer'+(room.players[i]?'':' empty'));e.append(E('span','',room.players[i]?teams[i][2]+' '+room.players[i]+(room.me===i?' (나)':''):'친구 기다리는 중…'),E('span','',room.players[i]?(i===0?'방장':'참가 완료'):'빈자리'));return e}));$('startOnline').disabled=room.me!==0||room.players.length<2||actionBusy;$('startOnline').textContent=room.me===0?'게임 시작':'방장이 시작할 때까지 기다려요';}
 async function poll(epoch){if(mode!=='online'||!room||epoch!==pollEpoch)return;let current=room;if(!pollBusy&&!actionBusy){pollBusy=true;try{let data=await call('get',{code:current.code,token:current.token});if(epoch===pollEpoch&&room?.code===current.code){if(data.version!==room.version)accept(data,current.token);setStatus(s.phase==='lobby'?'waitStatus':'gameStatus');}}catch(e){if(epoch===pollEpoch)setStatus(s?.phase==='lobby'?'waitStatus':'gameStatus',e.message+' (다시 연결 중)',true)}finally{pollBusy=false}}
  if(epoch===pollEpoch)setTimeout(()=>poll(epoch),1000);
 }
 async function connect(op){if(waiting)return;let payload={name:name(),capacity:Number($('capacity').value),code:code($('joinCode').value)};if(op==='join'&&payload.code.length!==6){setStatus('homeStatus','방 코드를 6자리 입력해 주세요.',true);return;}waiting=true;$('solo').disabled=$('local').disabled=$('create').disabled=$('join').disabled=true;setStatus('homeStatus','연결하는 중…');try{const data=await call(op,payload);mode='online';resetView();room=null;accept(data);poll(++pollEpoch);setStatus('homeStatus');}catch(e){setStatus('homeStatus',e.message,true)}finally{waiting=false;$('create').disabled=$('join').disabled=false}}
 async function onlineAction(op,extra={}){if(actionBusy||!room)return;const current=room,epoch=pollEpoch;actionBusy=true;if(s.phase==='lobby')renderLobby();else render();try{let data=await call(op,{code:current.code,token:current.token,version:current.version,...extra});if(epoch===pollEpoch){accept(data,current.token);setStatus(s.phase==='lobby'?'waitStatus':'gameStatus')}}catch(e){if(epoch===pollEpoch)setStatus(s.phase==='lobby'?'waitStatus':'gameStatus',e.message,true)}finally{actionBusy=false;if(epoch===pollEpoch){if(s.phase==='lobby')renderLobby();else render()}}}
 function perform(type,i){if(!myTurn()||actionBusy)return;try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume()}catch{};if(mode==='online'){onlineAction('action',{type,i});return}try{s=R.act(s,type,i);selected=null;render()}catch(e){setStatus('gameStatus',e.message,true)}}
 let audio;function beep(){try{if(!audio||audio.state!=='running')return;let o=audio.createOscillator(),g=audio.createGain();o.type='triangle';o.frequency.setValueAtTime(430,audio.currentTime);o.frequency.exponentialRampToValueAtTime(130,audio.currentTime+.13);g.gain.setValueAtTime(.06,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.17);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.18);}catch{}}
 function replay(){if(mode==='online'){onlineAction('restart');return}localStart(mode,s.names.length)}
 function home(){if(s?.phase&&s.phase!=='done'&&!confirm('게임에서 나갈까요?'))return;pollEpoch++;mode='home';s=null;room=null;actionBusy=false;resetView();safeStore.remove('yut.room');show('home');setStatus('homeStatus');}
 $('solo').onclick=()=>localStart('solo');
 $('online').onclick=()=>{$('onlineBox').classList.toggle('show');$('localBox').classList.remove('show')};
 $('local').onclick=()=>{$('localBox').classList.toggle('show');$('onlineBox').classList.remove('show')};
 $('localStart').onclick=()=>localStart('local',Number($('localCount').value));
 $('joinCode').oninput=()=>{$('joinCode').value=code($('joinCode').value)};
 $('create').onclick=()=>connect('create');$('join').onclick=()=>connect('join');$('startOnline').onclick=()=>onlineAction('start');
 $('copy').onclick=async()=>{let url=new URL(location.href);url.search='';url.searchParams.set('room',room.code);try{await navigator.clipboard.writeText(url.href);setStatus('waitStatus','초대 링크를 복사했어요!')}catch{setStatus('waitStatus','친구에게 방 코드 '+room.code+'을 알려 주세요.')}};
 $('rollBtn').onclick=()=>{if(s.phase==='done')replay();else if(s.phase==='roll')perform('roll');else if(selected!==null)perform('move',selected)};
 $('back').onclick=$('winHome').onclick=home;$('replay').onclick=replay;
 $('dismissWin').onclick=()=>$('winModal').classList.remove('show');$('help').onclick=()=>$('rulesModal').classList.add('show');$('closeHelp').onclick=()=>$('rulesModal').classList.remove('show');
 let invite=code(new URLSearchParams(location.search).get('room'));if(invite){$('joinCode').value=invite;$('onlineBox').classList.add('show');}
 let saved;try{saved=JSON.parse(safeStore.get('yut.room')||'null')}catch{}
 if(saved&&(!invite||invite===saved.code)){setStatus('homeStatus','이전 방에 연결 중…');call('get',saved).then(data=>{if(mode!=='home')return;mode='online';accept(data,saved.token);poll(++pollEpoch)}).catch(()=>{safeStore.remove('yut.room');setStatus('homeStatus','이전 방에 다시 참가해 주세요.');$('onlineBox').classList.add('show')});}
}
export default {
 async fetch(req,env){
  const path=new URL(req.url).pathname;
  if(path.startsWith('/api/')){
   if(req.method!=='POST')return json({error:'POST 요청만 가능합니다.'},405);
   try {
    if(Number(req.headers.get('Content-Length')||0)>4096)return json({error:'요청이 너무 큽니다.'},413);
    if(!req.headers.get('Content-Type')?.includes('application/json'))return json({error:'잘못된 요청입니다.'},415);
    return await api(req,env);
   }catch(e){return json({error:e.message?.includes('D1_')?'온라인 서버가 준비 중이에요. 잠시 후 다시 시도해 주세요.':String(e.message||'연결에 실패했어요.')},400)}
  }
  if(path!=='/'&&path!=='/index.html')return new Response('Not found',{status:404});
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
 }
};

export {rules};
