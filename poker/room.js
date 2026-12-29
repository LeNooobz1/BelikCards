const fmt=n=>n.toLocaleString('pt-BR'),names=['Leo','Luna','Theo','Mia','Nina','Max','Bia','Caio'],suits='♠♥♦♣',ranks=['Carta alta','Um par','Dois pares','Trinca','Sequência','Flush','Full house','Quadra','Straight flush','Royal flush']

const limit=45000
function play(room,cmd,id,now){
let {p,deck,board,dealer,num,turn,bet,min,over,result}=room.game||{}
function score(cards){
let v=cards.map(c=>c%16).sort((a,b)=>b-a),u=[...new Set(v)],groups=u.map(r=>v.filter(x=>x==r).length)
let of=n=>u.filter((r,i)=>groups[i]==n),q=of(4),t=of(3),pairs=of(2)
function straight(a){a=[...new Set(a)];if(a[0]==14)a.push(1);return a.find((r,i)=>r-a[i+4]==4)}
let f=[0,1,2,3].map(s=>cards.filter(c=>c>>4==s)).find(a=>a.length>=5)
if(f){f=f.map(c=>c%16).sort((a,b)=>b-a);let h=straight(f);if(h)return [h==14?9:8,h]}
if(q.length)return [7,q[0],u.find(r=>r!=q[0])]
if(t.length&&(pairs.length||t[1]))return [6,t[0],Math.max(t[1]||0,pairs[0]||0)]
if(f)return [5,...f.slice(0,5)]
if(straight(u))return [4,straight(u)]
if(t.length)return [3,t[0],...of(1).slice(0,2)]
if(pairs.length>1)return [2,...pairs.slice(0,2),u.find(r=>!pairs.slice(0,2).includes(r))]
return [pairs.length,...pairs,...of(1).slice(0,5-pairs.length*2)]
}
function cmp(a,b){for(let i=0;i<a.length;i++)if(a[i]!=b[i])return a[i]-b[i];return 0}
const pack=()=>Array.from({length:52},(_,i)=>16*Math.floor(i/13)+2+i%13)
function draw(d){return d.splice(Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*d.length),1)[0]}
const live=()=>p.filter(x=>!x.fold),pot=()=>p.reduce((a,x)=>a+x.total,0),can=x=>!x.fold&&x.cash>0
function next(i,ok){for(let j=1;j<=p.length;j++)if(ok(p[(i+j)%p.length]))return (i+j)%p.length;return -1}
function pay(x,n){n=Math.min(n,x.cash);x.cash-=n;x.total+=n;x.put+=n}
function reset(){p=names.slice(0,room.size).map((name,i)=>({name,i,cash:1000}));dealer=0;num=0;start()}
function start(){
num++;result="";deck=pack();board=[];over=false;bet=min=20;dealer=next(dealer,x=>x.cash)
for(let x of p)Object.assign(x,{out:!x.cash,fold:!x.cash,cards:x.cash?[draw(deck),draw(deck)]:[],put:0,total:0,last:null,move:x.cash?'':'Eliminado'})
let s=live().length==2?dealer:next(dealer,can),b=next(s,can)
pay(p[s],10);pay(p[b],20);for(let i of [s,b])p[i].move=(i==s?'SB · ':'BB · ')+p[i].put
advance(b)
}
function limits(x){let max=x.put+x.cash,low=Math.min(max,bet?bet+min:20);return {max,low,raise:max>bet&&(x.last==null||bet-x.last>=min)&&p.some(y=>y!=x&&can(y)&&y.cash+y.put>bet)}}
function act(n){
if(over||turn<0)return
let x=p[turn],old=bet,due=bet-x.put
if(n<0){x.fold=true;x.move='Desistiu'}
else{
if(n>bet){let l=limits(x);if(!l.raise||n<l.low||n>l.max)return;let delta=n-bet;if(delta>=min)min=delta;bet=n}
pay(x,bet-x.put);x.last=bet;x.move=!x.cash?'All-in · '+x.put:bet>old?(old?'Aumentou ':'Apostou ')+bet:due?'Pagou '+x.put:'Mesa'
}
advance(turn)
}
function advance(i){
if(live().length==1)return finish()
let count=p.filter(can).length
turn=next(i,x=>can(x)&&(x.put<bet||(count>1&&x.last==null)))
if(turn<0&&board.length==5)return finish()
room.at=now+(turn<0?600:room.seats[turn]&&!room.seats[turn].pending?limit:850)
}
function street(){
 for(let k=board.length?1:3;k--;)board.push(draw(deck))
 bet=0;min=20
 for(let x of p){x.last=null;x.put=0;if(can(x))x.move=''}
 advance(dealer)
}
function bot(){
let x=p[turn],known=x.cards.concat(board),pool=pack().filter(c=>!known.includes(c)),win=0
for(let k=0;k<65;k++){let d=pool.slice(),b=board.slice();while(b.length<5)b.push(draw(d));let a=score(x.cards.concat(b)),share=1
for(let j=1;j<live().length;j++){let c=cmp(a,score([draw(d),draw(d),...b]));if(c<0){share=0;break}if(!c)share++}
if(share)win+=1/share}
let w=win/65,call=Math.min(x.cash,bet-x.put),l=limits(x),r=Math.random()
if(l.raise&&x.last==null&&(r<.045||w>.56&&r<w*.73||w>.34&&r<.16))return act(Math.min(l.max,Math.max(l.low,bet+10*Math.ceil(pot()*.045))))
act(call&&w+.09*Math.random()<call/(pot()+call)&&r>.12?-1:0)
}
function finish(){
turn=-1;over=true
let levels=[...new Set(p.map(x=>x.total))].sort((a,b)=>a-b),prev=0,wins=new Map()
for(let x of live())x.rank=score(x.cards.concat(board))
for(let n of levels){
let all=p.filter(x=>x.total>=n),sum=(n-prev)*all.length;prev=n;if(!sum)continue
let a=all.filter(x=>!x.fold).sort((x,y)=>cmp(y.rank,x.rank)||((x.i+p.length-1-dealer)%p.length)-((y.i+p.length-1-dealer)%p.length))
if(!a.length)a=live()
let winners=a.filter(x=>!cmp(x.rank,a[0].rank))
winners.forEach((x,k)=>{let v=Math.floor(sum/winners.length)+(k<sum%winners.length?1:0);x.cash+=v;if(all.length>1)wins.set(x,(wins.get(x)||0)+v)})
}
result=[...wins].map(([x,n])=>x.name+' +'+fmt(n)+(live().length>1?' · '+ranks[x.rank[0]]:'')).join(' / ')
room.at=now+limit
for(const seat of seats)if(seat){seat.ready=false;seat.until=room.at}
}
const seats=room.seats
let i=seats.findIndex(s=>s?.id===id)
let dirty=false
const done=()=>over&&p.filter(x=>x.cash).length<2
const reserved=room.reserved??=Array(room.size).fill(null)
const watching=k=>!!p&&!done()&&(over?!p[k].cash:p[k].out)
const voter=(seat,k)=>!!seat&&!watching(k)
function begin(){
 for(const seat of seats)if(seat)seat.pending=false
 if(!p||done()){reserved.fill(null);room.removed=[];reset()}
 else start()
 for(let x of p){
   const seat=seats[x.i]
   if(seat){seat.pending=false;seat.ready=false;delete seat.until}
   x.name=seat?.name||names[x.i]
 }
 dirty=true
}
if(cmd.op==='join'&&i<0){
 const k=reserved.findIndex(s=>s?.id===id)
 if(k>=0&&!seats[k]){
   const {name}=reserved[k]
   seats[k]={id,name,pending:false,ready:false,misses:0,until:over?now+limit:undefined}
   reserved[k]=null
   i=k
   p[k].name=name
   if(turn===k)room.at=now+limit
   dirty=true
 }
}
if(cmd.op==='join'&&i<0){
 const name=String(cmd.name||'').trim()
 if(!/^[\p{L}\d _-]{1,10}$/u.test(name))return 'Use até 10 letras ou números.'
 if([...seats,...reserved].some(s=>s?.name.toLowerCase()===name.toLowerCase()))return 'Esse nome já está na mesa.'
 i=seats.findIndex((s,j)=>!s&&!reserved[j]&&(!p||done()||p[j].cash>0||(!over&&!p[j].out)))
 if(i<0)return 'Não há bot disponível nesta mesa.'
 seats[i]={id,name,pending:!!p,ready:false,misses:0,until:over?now+limit:undefined}
 dirty=true
}
const reason='Você foi desconectado após duas rodadas sem resposta.'
if(i<0)return (reserved.some(s=>s?.id===id)||room.removed?.includes(id))?reason:'Você saiu da sala.'
function remove(k){
 seats[k]=null
 if(p){p[k].name=names[k];if(turn===k)room.at=now+800}
 dirty=true
}
function miss(k){
 const seat=seats[k]
 seat.misses=(seat.misses||0)+1
 if(seat.misses>=2){
   reserved[k]={id:seat.id,name:seat.name}
   remove(k)
 }
 dirty=true
}
if(cmd.op==='leave'){
 if(watching(i))reserved[i]={id,name:seats[i].name}
 remove(i)
}
if(!p&&cmd.op==='start'&&i===seats.findIndex(Boolean))begin()
else if(p){
 if(over){
   for(const [k,seat] of seats.entries()){
     if(!voter(seat,k)||seat.ready)continue
     if(!seat.until){seat.until=now+limit;dirty=true}
     while(seats[k]&&seat.until<=now){
       miss(k)
       seat.until+=limit
     }
   }
   if(cmd.op==='next'&&cmd.num===num&&voter(seats[i],i)&&!seats[i].ready){
     seats[i].ready=true
     seats[i].misses=0
     dirty=true
   }
   if(seats.some(Boolean)&&seats.every((s,k)=>!voter(s,k)||s.ready))begin()
 }else if(room.at<=now){
   if(turn<0)street()
   else if(!seats[turn]||seats[turn].pending)bot()
   else {miss(turn);act(bet>p[turn].put?-1:0)}
   dirty=true
 }else if(cmd.op==='act'&&turn===i&&!watching(i)&&!seats[i].pending&&cmd.step===room.step){
   const n=cmd.n,l=limits(p[i])
   if(n===-1||n===0||(Number.isSafeInteger(n)&&l.raise&&n>=l.low&&n<=l.max)){
     seats[i].misses=0
     act(n);dirty=true
   }
 }
}
if(p)room.game={p,deck,board,dealer,num,turn,bet,min,over,result}
if(dirty)room.step++
if(!seats[i]&&cmd.op!=='leave')return {dirty,info:{error:reason}}
const info={i,step:room.step,host:seats.findIndex(Boolean),seats:seats.map(s=>s?.name||null),pending:seats[i]?.pending,remaining:room.at-now}
if(p){
 info.spectator=watching(i)
 info.misses=seats[i]?.misses||0
 if(over){
   info.ready=seats.map(s=>!!s?.ready)
   info.voters=seats.map(voter)
   const waiting=seats.filter((s,k)=>voter(s,k)&&!s.ready)
   info.remaining=(voter(seats[i],i)&&!seats[i].ready?seats[i].until:Math.min(...waiting.map(s=>s.until)))-now
 }
 const reveal=over&&live().length>1
 info.game={board,dealer,num,turn,bet,min,over,result,done:done(),p:p.map(({cards,rank,...x})=>({
 ...x,human:!!seats[x.i]&&!seats[x.i].pending,
 cards:!x.fold&&(reveal||(!over&&x.i===i&&!info.pending))?cards:[]
 }))}
}
return {info,dirty}
}
const reply=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store'}})
export async function api(request,db){
 if(request.method!=='POST'||!request.headers.get('content-type')?.startsWith('application/json'))return reply({},400)
 const cmd=await request.json().catch(()=>null)
 if(!cmd||typeof cmd.id!=='string'||!/^[-a-f0-9]{36}$/.test(cmd.id))return reply({},400)
 let code=String(cmd.code||''),now=Date.now()
 if(cmd.op==='create'){
   code=Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join('')
   if(!Number.isInteger(cmd.size)||cmd.size<2||cmd.size>names.length)return reply({error:'Escolha de 2 a 8 jogadores.'})
   const room={size:cmd.size,step:0}
   room.seats=Array(room.size).fill(null)
   const res=play(room,{...cmd,op:'join'},cmd.id,now)
   if(typeof res==='string')return reply({error:res})
   await db.prepare('DELETE FROM rooms WHERE updated<?').bind(now-86400000).run()
   await db.prepare('INSERT INTO rooms VALUES (?,?,0,?)').bind(code,JSON.stringify(room),now).run()
   return reply({...res.info,code})
 }
 if(!/^[A-Z2-9]{6}$/.test(code))return reply({error:'Código inválido.'})
 for(let retry=0;retry<5;retry++){
   const row=await db.prepare('SELECT * FROM rooms WHERE code=?').bind(code).first()
   if(!row||row.updated<now-86400000)return reply({error:'Sala inexistente ou expirada.'})
   const room=JSON.parse(row.state)
   const res=play(room,cmd,cmd.id,now)
   if(typeof res==='string')return reply({error:res})
   if(res.dirty){
     const query=room.seats.some(Boolean)||room.reserved?.some(Boolean)?
       db.prepare('UPDATE rooms SET state=?,rev=rev+1,updated=? WHERE code=? AND rev=?').bind(JSON.stringify(room),now,code,row.rev):
       db.prepare('DELETE FROM rooms WHERE code=? AND rev=?').bind(code,row.rev)
     if(!(await query.run()).meta.changes)continue
   }
   return reply({...res.info,code})
 }
 return reply({},503)
}
