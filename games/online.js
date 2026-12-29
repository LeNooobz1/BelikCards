const ranks='4567QJKA23', suits='♦♠♥♣', bots=['Leo','Luna','Theo','Mia','Nina','Max']
const rand=n=>Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*n)
function pack(truco){
 const values=truco?[...ranks]:'A 2 3 4 5 6 7 8 9 10 J Q K'.split(' ')
 const d=values.flatMap(r=>[...suits].map(s=>r+s))
 for(let i=d.length-1;i>0;i--){const j=rand(i+1);[d[i],d[j]]=[d[j],d[i]]}
 return d
}
const human=p=>p.id&&!p.pending
const group=(r,i)=>r.mode==='livre'?i:i%2
const teamName=(r,t)=>r.mode==='livre'?r.p[t].name:'Equipe '+(t?'B':'A')
const teams=r=>r.scores.map((_,i)=>i).filter(i=>!r.out.includes(i))
const levels=r=>r.game==='mineiro'?[2,4,6,10,12]:[1,3,6,9,12]
function disconnect(r,i,reserve){
 const p=r.p[i]
 if(reserve)p.saved={id:p.id,name:p.name}
 p.id=null;p.name=bots[i];p.pending=false;p.ready=true
 if(r.phase==='bets'&&!p.wager)p.wager=Math.min(50,p.bank)
}
function missed(r,i){
 const p=r.p[i]
 if(human(p)&&++p.misses>=2)disconnect(r,i,true)
}
function schedule(r,now){
 let ms=45000
 if(r.phase==='pause')ms=1900
 else if(r.phase==='dealer')ms=850
 else if(r.phase==='lobby')ms=0
 else if(r.actor>=0&&!human(r.p[r.actor]))ms=880
 r.until=now+ms
}
function finish(r,note){
 r.phase='end';r.actor=-1;r.note=note
 for(const p of r.p)p.ready=!human(p)
}
function start(r){
 r.round++
 for(const p of r.p){p.pending=false;p.ready=false}
 if(r.game==='blackjack'){
   r.phase='bets';r.actor=-1;r.dealer=[];r.note=''
   for(const p of r.p){
     if(p.bank<10)p.bank=1000
     p.hands=[];p.wager=human(p)?0:Math.min(50,p.bank)
   }
   return
 }
 if(r.scores.some(s=>s>=12)){r.scores.fill(0);r.round=1}
 const d=pack(true)
 for(const p of r.p)p.cards=d.splice(0,3)
 r.up=r.game==='mineiro'?null:d.pop()
 r.power=r.up?ranks[(ranks.indexOf(r.up[0])+1)%10]:null
 r.plays=[];r.out=[];r.history=[];r.level=0;r.raiser=-1;r.note=''
 r.turn=(r.round-1)%r.p.length;r.actor=r.turn;r.phase='play'
 const close=r.scores.map((s,i)=>s===12-levels(r)[0]?i:-1).filter(i=>i>=0)
 r.iron=close.length===r.scores.length;r.locked=close.length>0
 if(close.length===1){
   r.phase='choice';r.actor=representative(r,close[0])
 }
}
const val=c=>c[0]==='A'?11:Math.min(10,+c.slice(0,-1)||10)
function sum(cs){
 let n=cs.reduce((a,c)=>a+val(c),0)
 for(const c of cs)if(n>21&&c[0]==='A')n-=10
 return n
}
function deal(r){
 const d=r.deck=pack(false)
 r.dealer=[d.pop(),d.pop()]
 for(const p of r.p){
   p.before=p.bank;p.bank-=p.wager
   p.hands=[{cards:[d.pop(),d.pop()],stake:p.wager}]
 }
 r.phase='bj';r.actor=0;r.index=0
 if(sum(r.dealer)===21)return settle(r)
 nextBJ(r)
}
function nextBJ(r){
 while(r.actor<r.p.length){
   const p=r.p[r.actor]
   if(r.index>=p.hands.length){r.actor++;r.index=0;continue}
   if(sum(p.hands[r.index].cards)>=21){r.index++;continue}
   return
 }
 r.phase='dealer';r.actor=-1
}
function settle(r){
 const d=sum(r.dealer),natural=d===21&&r.dealer.length===2
 for(const p of r.p){
   for(const h of p.hands){
     const n=sum(h.cards),bj=n===21&&h.cards.length===2&&p.hands.length===1
     const pay=n>21?0:natural?(bj?1:0):bj?2.5:d>21||n>d?2:n===d?1:0
     p.bank+=h.stake*pay
     h.result=pay===2.5?'Blackjack':pay===2?'Vitória':pay===1?'Empate':n>21?'Estourou':'Derrota'
   }
   p.net=p.bank-p.before
 }
 finish(r,'Casa · '+d)
}
function moveBJ(r,op){
 const p=r.p[r.actor],h=p.hands[r.index],cs=h.cards
 if(op==='stand')r.index++
 else if(op==='hit')cs.push(r.deck.pop())
 else if(cs.length===2&&p.bank>=h.stake){
   if(op==='double'){p.bank-=h.stake;h.stake*=2;cs.push(r.deck.pop());r.index++}
   else if(op==='split'&&p.hands.length===1&&val(cs[0])===val(cs[1])){
     p.bank-=h.stake;p.hands.push({cards:[cs.pop(),r.deck.pop()],stake:h.stake})
     cs.push(r.deck.pop());if(val(cs[0])===11)r.index=2
   }else return false
 }else return false
 nextBJ(r);return true
}
function strength(r,c){
 const m=r.up?(c[0]===r.power?suits.indexOf(c[1]):-1):['7♦','A♠','7♥','4♣'].indexOf(c)
 return m<0?ranks.indexOf(c[0]):10+m
}
function representative(r,t){
 const k=r.p.findIndex((p,i)=>group(r,i)===t&&human(p))
 return k>=0?k:t
}
function award(r,t,reason=''){
 if(t<0)return finish(r,'Mão empatada')
 const value=levels(r)[r.level]
 r.scores[t]+=value
 finish(r,reason+teamName(r,t)+' +'+value+(r.scores[t]>=12?' · Venceu a partida!':''))
}
function resume(r){
 r.phase='play';r.actor=r.turn
 if(r.out.includes(group(r,r.turn)))advance(r)
}
function offer(r,t){
 r.bid=t;r.queue=teams(r).filter(x=>x!==t)
 r.phase='offer';r.actor=representative(r,r.queue[0])
}
function respond(r,op){
 const t=group(r,r.actor)
 if(r.phase==='choice'){
   if(op==='accept')r.level=1
   else if(op==='run')r.out.push(t)
   else return false
   if(teams(r).length===1)award(r,teams(r)[0],'Correu · ')
   else resume(r)
   return true
 }
 if(op==='raise'&&r.level<3){
   r.level++;r.raiser=r.bid;offer(r,t);return true
 }
 if(!['accept','run'].includes(op))return false
 if(op==='run')r.out.push(t)
 r.queue.shift()
 if(teams(r).length===1)award(r,teams(r)[0],'Correu · ')
 else if(r.queue.length)r.actor=representative(r,r.queue[0])
 else{r.level++;r.raiser=r.bid;resume(r)}
 return true
}
function advance(r){
 for(let j=1;j<=r.p.length;j++){
   const k=(r.turn+j)%r.p.length
   if(!r.out.includes(group(r,k))&&!r.plays.some(x=>x.i===k)){
     r.actor=r.turn=k;return
   }
 }
 const live=r.plays.filter(x=>!r.out.includes(group(r,x.i)))
 const best=Math.max(...live.map(x=>strength(r,x.c)))
 const high=live.filter(x=>strength(r,x.c)===best)
 const win=new Set(high.map(x=>group(r,x.i))).size===1?group(r,high[0].i):-1
 r.history.push(win)
 r.leader=win<0?live[0].i:high[0].i
 r.phase='pause';r.actor=-1
 r.note=win<0?'Vaza empatada':teamName(r,win)+' venceu a vaza'
}
function afterTrick(r){
 const valid=r.history.filter(t=>t>=0&&!r.out.includes(t))
 const twice=valid.find(t=>valid.filter(x=>x===t).length===2)
 if(twice!==undefined)return award(r,twice)
 if(r.history.length===3||r.history.length===2&&valid.length===1&&r.history.includes(-1))return award(r,valid[0]??-1)
 r.plays=[];r.turn=r.leader;resume(r)
}
function moveT(r,op,k){
 if(r.phase!=='play')return respond(r,op)
 const t=group(r,r.actor),p=r.p[r.actor]
 if(op==='raise'&&!r.locked&&r.level<4&&r.raiser!==t){offer(r,t);return true}
 if(op!=='card'||!Number.isInteger(k)||!p.cards[k])return false
 r.plays.push({i:r.actor,c:p.cards.splice(k,1)[0]});advance(r);return true
}
function tick(r){
 if(r.phase==='end'){
   for(const [i,p] of r.p.entries())if(human(p)&&!p.ready)missed(r,i)
   if(r.p.some(p=>p.id)&&r.p.every(p=>p.ready))start(r)
 }else if(r.phase==='bets'){
   for(const [i,p] of r.p.entries())if(!p.wager){missed(r,i);p.wager=10}
   deal(r)
 }else if(r.phase==='dealer'){
   if(sum(r.dealer)<17&&r.p.some(p=>p.hands.some(h=>sum(h.cards)<=21)))r.dealer.push(r.deck.pop())
   else settle(r)
 }else if(r.phase==='pause')afterTrick(r)
 else{
   const p=r.p[r.actor],wasHuman=human(p)
   if(wasHuman)missed(r,r.actor)
   if(r.phase==='bj')return moveBJ(r,!wasHuman&&sum(p.hands[r.index].cards)<16?'hit':'stand')
   const strengths=p.cards.map(c=>strength(r,c)),max=Math.max(...strengths)
   if(r.phase!=='play')return respond(r,wasHuman||max<4&&rand(3)?'run':max>=11&&r.phase==='offer'&&r.level<3&&!rand(4)?'raise':'accept')
   if(!wasHuman&&!r.locked&&r.raiser!==group(r,r.actor)&&r.level<4&&max>=10&&!rand(4))return moveT(r,'raise')
   const top=Math.max(-1,...r.plays.map(x=>strength(r,x.c)))
   const order=strengths.map((_,i)=>i).sort((a,b)=>strengths[a]-strengths[b])
   moveT(r,'card',r.iron||wasHuman?rand(p.cards.length):order.find(i=>strengths[i]>top)??order[0])
 }
}
function view(r,i,now){
 const {game,mode,phase,round,actor,note,step,scores,level,locked,iron,up,power,plays,history,raiser,bid,index}=r
 const bj=game==='blackjack',show=phase==='end'||phase==='dealer'
 const p=r.p.map((x,k)=>{
   const {name,bank,wager,ready,hands,pending}=x
   const who={name,ready,pending,bot:!x.id,reserved:!!x.saved}
   if(bj)return {...who,bank,wager,hands,net:phase==='end'?x.net:undefined}
   const visible=!iron&&!r.p[i].pending&&((k===i&&!pending)||(phase==='choice'&&group(r,k)===group(r,i)&&group(r,actor)===group(r,i)&&!pending))
   return {...who,team:group(r,k),out:r.out.includes(group(r,k)),cards:x.cards.map(c=>visible?c:null)}
 })
 return {game,mode,phase,round,actor,note,step,scores,level,locked,iron,up,power,plays,history,raiser,bid,index,p,i,host:r.p.findIndex(x=>x.id),misses:r.p[i].misses,remaining:r.until-now,dealer:bj?r.dealer.map((c,k)=>show||k===0?c:null):undefined}
}
function processRoom(r,c,now){
 let i=r.p.findIndex(x=>x.id===c.id)
 let changed=false
 if(c.op==='join'&&i<0){
   if(c.game!==r.game)return 'Abra a mesma modalidade da sala.'
   const old=r.p.findIndex(p=>p.saved?.id===c.id)
   i=old<0?r.p.findIndex(p=>!p.id&&!p.saved):old
   if(i<0)return 'Sala cheia.'
   const name=old<0?String(c.name||'').trim():r.p[i].saved.name
   if(!/^[\p{L}\d _-]{1,10}$/u.test(name))return 'Digite um nome de até 10 letras ou números.'
   if(r.p.some((x,k)=>k!==i&&((x.id&&x.name.toLowerCase()===name.toLowerCase())||x.saved?.name.toLowerCase()===name.toLowerCase())))return 'Esse nome já está em uso.'
   const pending=old<0&&!['lobby','end'].includes(r.phase)
   Object.assign(r.p[i],{name,id:c.id,pending,misses:0,ready:false,saved:null})
   if(r.actor===i||r.phase==='end')schedule(r,now)
   changed=true
 }
 if(i<0)return 'Você saiu da sala. Entre novamente pelo código.'
 const me=r.p[i]
 if(c.op==='leave'){
   disconnect(r,i,false);changed=true
   if(r.actor===i)schedule(r,now)
 }else if(r.phase!=='lobby'&&now>=r.until){
   tick(r);schedule(r,now);changed=true
 }else if(r.phase==='lobby'){
   if(c.op==='start'&&i===r.p.findIndex(x=>x.id)){
     start(r);schedule(r,now);changed=true
   }else if(c.op==='swap'&&Number.isInteger(c.k)&&r.p[c.k]&&!r.p[c.k].id){
     r.p[i]=r.p[c.k];r.p[i].name=bots[i];r.p[c.k]=me;i=c.k;changed=true
   }
 }else if(c.round===r.round&&human(me)){
   if(c.op==='ready'&&r.phase==='end'&&!me.ready){me.ready=true;changed=true}
   else if(c.op==='bet'&&r.phase==='bets'&&!me.wager&&[10,50,100,200,500].includes(c.k)&&me.bank>=c.k){
     me.wager=c.k;changed=true
   }else if(r.actor===i&&c.step===r.step){
     changed=r.game==='blackjack'?moveBJ(r,c.op):moveT(r,c.op,c.k)
     if(changed)schedule(r,now)
   }
   if(changed)me.misses=0
 }
 if(r.phase==='bets'&&r.p.every(p=>p.wager)){deal(r);schedule(r,now);changed=true}
 if(r.phase==='end'&&r.p.some(p=>p.id)&&r.p.every(p=>p.ready)){start(r);schedule(r,now);changed=true}
 if(changed)r.step++
 return {changed,info:r.p[i].id?view(r,i,now):{error:'Você saiu da sala por inatividade. Entre novamente para voltar.'}}
}
const reply=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store'}})
export async function online(req,db){
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return reply({},400)
 const c=await req.json().catch(()=>null)
 if(!c||typeof c.id!=='string'||!/^[-a-f0-9]{36}$/.test(c.id))return reply({},400)
 const now=Date.now()
 if(c.op==='create'){
   const {game,mode}=c
   if(!['blackjack','paulista','mineiro'].includes(game))return reply({},400)
   const count=game==='blackjack'?c.size:mode==='3x3'?6:4
   if(game==='blackjack'?![2,3,4].includes(count):!['2x2','3x3','livre'].includes(mode))return reply({error:'Formato inválido.'})
   const code=Array.from({length:6},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[rand(32)]).join('')
   const r={step:0,game,mode:game==='blackjack'?'bj':mode,phase:'lobby',round:0,actor:-1,until:0,dealer:[],out:[],scores:Array(mode==='livre'?4:2).fill(0),p:Array.from({length:count},(_,i)=>({name:bots[i],bank:1000,cards:[],hands:[],id:null}))}
   const res=processRoom(r,{...c,op:'join'},now)
   if(typeof res==='string')return reply({error:res})
   await db.prepare('DELETE FROM rooms WHERE updated<?').bind(now-86400000).run()
   await db.prepare('INSERT INTO rooms VALUES (?,?,0,?)').bind('club:'+code,JSON.stringify(r),now).run()
   return reply({...res.info,code})
 }
 if(typeof c.code!=='string'||!/^[A-Z2-9]{6}$/.test(c.code))return reply({error:'Confira o código de seis caracteres.'})
 const key='club:'+c.code
 for(let retry=0;retry<6;retry++){
   const row=await db.prepare('SELECT * FROM rooms WHERE code=?').bind(key).first()
   if(!row||row.updated<now-86400000)return reply({error:'Sala inexistente ou expirada.'})
   const r=JSON.parse(row.state)
   const res=processRoom(r,c,now)
   if(typeof res==='string')return reply({error:res})
   if(res.changed){
     const q=r.p.some(p=>p.id||p.saved)?db.prepare('UPDATE rooms SET state=?,rev=rev+1,updated=? WHERE code=? AND rev=?').bind(JSON.stringify(r),now,key,row.rev):db.prepare('DELETE FROM rooms WHERE code=? AND rev=?').bind(key,row.rev)
     if(!(await q.run()).meta.changes)continue
   }
   return reply({...res.info,code:c.code})
 }
 return reply({},503)
}
