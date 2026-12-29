import {online as api} from "./online.js"
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const ds=new DatabaseSync(':memory:')
ds.exec(readFileSync('drizzle/0000_overjoyed_eddie_brock.sql','utf8'))
const db={prepare:q=>({bind:(...args)=>({first:()=>ds.prepare(q).get(...args),run:()=>({meta:ds.prepare(q).run(...args)})})})}
const ids=Array.from({length:7},()=>crypto.randomUUID())
let code,game
async function call(i,op,extra={}){
 const r=await api(new Request('https://example.org/',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({game,code,id:ids[i],op,name:'Amigo'+i,...extra})}),db)
 const obj=await r.json()
 if(op==="create")code=obj.code;assert(!obj.deck)
 assert(!obj.game?.deck)
 assert(!JSON.stringify(obj).includes(ids[i]))
 return obj
}
let now=Date.now(),r
Date.now=()=>now
async function doAction(i,op,k){
 r=await call(i,op,{k,round:r.round,step:r.step})
 assert(!r.error,r.error)
}
async function table(size,mode,n=size){
 r=await call(0,'create',{mode,size})
 assert.equal(r.p.length,size)
 for(let k=1;k<n;k++)await doAction(k,'join')
 if(n===size)assert((await call(size,'join')).error)
 await doAction(0,'start')
}
async function complete(){
 for(let n=0;n<100&&r.phase!=='end';n++){
   if(['pause','dealer'].includes(r.phase)||r.p[r.actor]?.bot||r.p[r.actor]?.pending){
     now+=2000;await doAction(0,'poll')
   }else if(r.phase==='bets')await doAction(r.p.findIndex(p=>!p.wager),'bet',50)
   else if(r.phase==='bj'){
     assert.equal(r.dealer[1],null)
     await doAction(r.actor,'stand')
   }else if(['offer','choice'].includes(r.phase))await doAction(r.actor,'accept')
   else if(r.phase==='play')await doAction(r.actor,'card',0)
   else assert.fail(r.phase)
 }
 assert.equal(r.phase,'end')
}
for(game of ['blackjack','mineiro','paulista']){
 for(const type of game==='blackjack'?[2,3,4]:['livre','2x2','3x3']){
   let size=game==='blackjack'?type:type==='3x3'?6:4
   await table(size,type)
   if(game!=='blackjack'){
     let other=await call(1,'poll')
     assert(other.p[0].cards.every(x=>x===null))
     assert(other.p[1].cards.every(Boolean))
     const step=r.step
     await doAction(1,'card',0);assert.equal(r.step,step)
     await doAction(0,'raise');assert.equal(r.phase,'offer')
     await doAction(1,'raise');assert.equal(r.level,1)
   }
   for(let round=0;round<12;round++){
     await complete()
     if(game==='blackjack')assert(r.p.every(x=>x.bank>=0&&x.hands[0].result))
     for(let k=0;k<size;k++){assert.equal(r.phase,'end');await doAction(k,'ready')}
   }
   await table(size,type,1);await complete()
   console.log(game,type,'OK')
 }
}
game='blackjack'
assert((await call(0,'create',{size:5})).error)
await table(4,'bj')
for(let k=0;k<3;k++)await doAction(k,'bet',10)
now+=46000;await doAction(0,'poll')
await complete()
for(let k=0;k<3;k++)await doAction(k,'ready')
now+=46000;await doAction(0,'poll')
if(!r.p[3].reserved){now+=46000;await doAction(0,"poll")}
assert(r.p[3].reserved)
await doAction(3,'join')
assert.equal(r.i,3)
game='paulista'
await table(4,'livre')
await doAction(0,'raise')
for(let k=1;k<4;k++)await doAction(k,'run')
assert.equal(r.scores[0],1)
await table(6,'3x3',2)
await doAction(2,'join');assert(r.p[2].pending)
assert(r.p[2].cards.every(c=>!c))
await complete()
await doAction(0,'ready');await doAction(1,'ready')
assert(!r.p[2].pending)
console.log('reconexão, recusa, reserva, entrada OK')
