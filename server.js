const express=require('express'),http=require('http'),{Server}=require('socket.io');
const app=express(),srv=http.createServer(app),io=new Server(srv);
app.get('/',(q,r)=>r.sendFile(__dirname+'/index.html'));
app.get('/health',(q,r)=>r.send('ok'));
const KO={citizen:'시민',mafia:'마피아',police:'경찰',doctor:'의사',jester:'광대',silencer:'침묵자',detective:'탐정',vigilante:'자경단'};
const ORDER=['mafia','police','doctor','citizen','detective','jester','vigilante','mafia','silencer','citizen'];
const ACT=['mafia','police','doctor','silencer','detective','vigilante'];
const EMO=['😀','😡','😱','🤔','👍','👎','🙏','😭','🔪','👉','❌','✅','🤫','🌙'];
const rooms=new Map(),rnd=a=>a[Math.random()*a.length|0],clean=n=>String(n||'').trim().slice(0,8);
const send=(p,ev,d)=>p.sock&&io.to(p.sock).emit(ev,d);
const log=(r,k,t,n,f)=>r.p.forEach(p=>{if(!f||f(p))send(p,'log',{k,t,n})});
const code=()=>{let c;do c=String(1000+Math.random()*9000|0);while(rooms.has(c));return c};
function view(r,p){
 const vc={},mp={};
 Object.values(r.vote).forEach(v=>vc[v]=(vc[v]||0)+1);
 if(p.role=='mafia'&&r.ph=='night')r.p.forEach(x=>{const t=r.act[x.i];if(x.role=='mafia'&&x.alive&&t!=null)mp[t]=(mp[t]||0)+1});
 return{code:r.code,started:r.started,host:r.host==p.pid,ph:r.ph,day:r.day,t:r.t,mp,
  players:r.p.map(x=>({i:x.i,name:x.name,alive:x.alive,conn:x.conn,h:r.host==x.pid,n:vc[x.i]||0,
   role:r.started&&(x===p||!x.alive||r.ph=='end'||(p.role=='mafia'&&x.role=='mafia'))?x.role:null})),
  me:{i:p.i,role:r.started?p.role:null,sil:r.sil.includes(p.i),used:r.used,sel:r.ph=='vote'?r.vote[p.i]:r.act[p.i]}}}
const push=r=>r.p.forEach(p=>send(p,'room',view(r,p)));
function phase(r,ph){
 r.ph=ph;r.t=r.dur[ph];r.act={};r.vote={};
 if(ph=='night'){r.day++;log(r,'sys',`🌙 ${r.day}번째 밤이 되었습니다.`);
  if(r.pend){const d=r.p[r.pend.d],t=r.p[r.pend.t];if(d.alive)log(r,'priv',`🔍 탐정 보고: ${t.name}님의 직업은 ${KO[t.role]}입니다.`,0,x=>x===d);r.pend=null}}
 if(ph=='vote')log(r,'sys','🗳️ 투표 시간입니다. 처형할 사람을 선택하세요.');
 push(r)}
function night(r){
 const al=r.p.filter(x=>x.alive),by=ro=>al.find(x=>x.role==ro),c={},K=[];
 al.filter(x=>x.role=='mafia').forEach(x=>{const t=r.act[x.i];if(t!=null)c[t]=(c[t]||0)+1});
 const m=Object.keys(c).sort((a,b)=>c[b]-c[a]),top=m.filter(x=>c[x]==c[m[0]]),tg=m.length?+rnd(top):null;
 const doc=by('doctor'),dr=doc?r.act[doc.i]:null;
 log(r,'sys',`☀️ ${r.day}번째 아침이 밝았습니다.`);
 if(tg!=null){if(tg===dr)log(r,'sys','마피아의 습격이 있었지만 의사가 누군가를 살려냈습니다!');else K.push(tg)}
 const vg=by('vigilante');
 if(vg&&!r.used&&r.act[vg.i]!=null){r.used=true;const v=r.act[vg.i];if(v===dr)log(r,'sys','누군가의 총격이 있었지만 의사가 막아냈습니다.');else if(!K.includes(v))K.push(v)}
 const po=by('police');
 if(po&&r.act[po.i]!=null){const t=r.p[r.act[po.i]];log(r,'priv',`👮 조사 결과: ${t.name}님은 ${t.role=='mafia'?'마피아입니다':'마피아가 아닙니다'}.`,0,x=>x===po)}
 const de=by('detective');if(de&&r.act[de.i]!=null)r.pend={d:de.i,t:r.act[de.i]};
 const si=by('silencer');r.sil=si&&r.act[si.i]!=null?[r.act[si.i]]:[];
 K.forEach(i=>{r.p[i].alive=false;log(r,'sys',`💀 ${r.p[i].name}님이 밤사이 사망했습니다. 직업: ${KO[r.p[i].role]}`)});
 if(!K.length&&tg!==dr)log(r,'sys','조용한 밤이었습니다.');
 r.p.forEach(x=>{if(x.alive&&r.sil.includes(x.i))log(r,'priv','🤐 침묵자 때문에 오늘은 채팅을 할 수 없습니다. 이모티콘은 사용할 수 있습니다.',0,y=>y===x)});
 if(!win(r))phase(r,'day')}
function vote(r){
 const c={};Object.entries(r.vote).forEach(([a,b])=>{if(r.p[a].alive)c[b]=(c[b]||0)+1});
 const m=Object.keys(c).sort((a,b)=>c[b]-c[a]);
 if(!m.length||(m[1]&&c[m[1]]==c[m[0]]))log(r,'sys','⚖️ 동률이거나 투표가 없어 아무도 처형되지 않았습니다.');
 else{const x=r.p[m[0]];x.alive=false;log(r,'sys',`⚖️ 투표 결과 ${x.name}님이 처형되었습니다. 직업: ${KO[x.role]}`);if(x.role=='jester')return finish(r,'jester')}
 if(!win(r))phase(r,'night')}
function win(r){const al=r.p.filter(x=>x.alive),mf=al.filter(x=>x.role=='mafia').length;
 if(!mf){finish(r,'town');return true}if(mf>=al.length-mf){finish(r,'mafia');return true}return false}
function finish(r,w){r.ph='end';r.t=0;log(r,'sys',{town:'🎉 시민 팀 승리!',mafia:'🔪 마피아 팀 승리!',jester:'🤡 광대의 단독 승리!'}[w]);
 log(r,'sys','직업 공개: '+r.p.map(x=>`${x.name}(${KO[x.role]})`).join(', '));push(r)}
function next(r){if(r.ph=='night')night(r);else if(r.ph=='day')phase(r,'vote');else if(r.ph=='vote')vote(r)}
io.on('connection',s=>{
 let r=null,p=null;
 const err=m=>s.emit('err',m);
 const attach=(rm,pl)=>{r=rm;p=pl;pl.sock=s.id;pl.conn=true;s.join(rm.code);push(rm)};
 const drop=()=>{
  if(!r||!p)return;const rm=r,pl=p;r=p=null;pl.conn=false;
  if(!rm.started){rm.p=rm.p.filter(x=>x!==pl);rm.p.forEach((x,i)=>x.i=i)}
  if(!rm.p.some(x=>x.conn)){setTimeout(()=>{if(!rm.p.some(x=>x.conn)){clearInterval(rm.iv);rooms.delete(rm.code)}},60000);return}
  if(rm.host==pl.pid){const h=rm.p.find(x=>x.conn);if(h)rm.host=h.pid}
  push(rm)};
 s.on('create',({name,pid}={})=>{
  name=clean(name);if(!name||!pid)return err('이름을 입력하세요.');
  const rm={code:code(),host:pid,p:[],started:false,act:{},vote:{},day:0,used:false,sil:[],pend:null};
  rooms.set(rm.code,rm);const pl={pid,name,i:0,alive:true,conn:true};rm.p.push(pl);attach(rm,pl)});
 s.on('join',({code:c,name,pid}={})=>{
  const rm=rooms.get(String(c));if(!rm){s.emit('gone');return err('방을 찾을 수 없습니다.')}
  let pl=rm.p.find(x=>x.pid==pid);
  if(!pl){if(rm.started)return err('이미 시작된 게임입니다.');if(rm.p.length>=10)return err('방이 가득 찼습니다.');
   name=clean(name);if(!name||!pid)return err('이름을 입력하세요.');
   pl={pid,name,i:rm.p.length,alive:true,conn:true};rm.p.push(pl)}
  attach(rm,pl)});
 s.on('leave',drop);s.on('disconnect',drop);
 s.on('start',fast=>{
  if(!r||r.started||r.host!=p.pid)return;const n=r.p.length;if(n<4)return err('최소 4명이 필요합니다.');
  const ro=ORDER.slice(0,n).sort(()=>Math.random()-.5);
  r.p.forEach((x,i)=>{x.role=ro[i];x.alive=true});
  Object.assign(r,{started:true,day:0,used:false,sil:[],pend:null,dur:fast?{night:20,day:20,vote:10}:{night:120,day:120,vote:30}});
  log(r,'sys','게임 시작! 각자 자신의 직업을 확인하세요.');
  r.p.filter(x=>x.role=='mafia').forEach(m=>{const o=r.p.filter(x=>x.role=='mafia'&&x!==m).map(x=>x.name).join(', ');log(r,'sys','동료 마피아: '+(o||'없음'),0,x=>x===m)});
  clearInterval(r.iv);r.iv=setInterval(()=>{if(r.ph&&r.ph!='end'&&--r.t<=0)next(r)},1000);phase(r,'night')});
 s.on('act',t=>{
  if(!r||!p||!r.started||!p.alive)return;const x=r.p[t];if(!x||!x.alive)return;
  if(r.ph=='vote'){if(t==p.i)return;r.vote[p.i]=t;return push(r)}
  if(r.ph!='night'||!ACT.includes(p.role))return;
  if(p.role=='mafia'&&x.role=='mafia')return;
  if(p.role=='vigilante'&&r.used)return;
  if(t==p.i&&p.role!='doctor')return;
  r.act[p.i]=t;push(r)});
 s.on('chat',t=>{
  if(!r||!p||r.ph!='day'||!p.alive||r.sil.includes(p.i))return;
  t=String(t||'').trim().slice(0,80);if(t)log(r,'chat',t,p.name)});
 s.on('emo',e=>{
  if(!r||!p||!p.alive||!EMO.includes(e))return;
  if(r.ph=='night'&&p.role=='mafia')log(r,'mafia',e,p.name,x=>x.role=='mafia');
  else if(r.ph=='day'||r.ph=='vote')log(r,'chat',e,p.name)});
 s.on('skip',()=>{if(r&&p&&r.host==p.pid&&r.started)next(r)});
 s.on('again',()=>{
  if(!r||r.host!=p.pid||r.ph!='end')return;clearInterval(r.iv);
  r.p=r.p.filter(x=>x.conn);r.p.forEach((x,i)=>{x.i=i;x.alive=true;x.role=null});
  Object.assign(r,{started:false,ph:null,act:{},vote:{}});io.to(r.code).emit('reset');push(r)});
});
srv.listen(process.env.PORT||3000,()=>console.log('mafia server up'));
