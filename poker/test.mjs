import {api} from './room.js'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const ds=new DatabaseSync(':memory:')
ds.exec(readFileSync('drizzle/0000_overjoyed_eddie_brock.sql','utf8'))
const db={prepare:q=>({bind:(...args)=>({first:()=>ds.prepare(q).get(...args),run:()=>({meta:ds.prepare(q).run(...args)})})})}
const ids=Array.from({length:9},()=>crypto.randomUUID())
let code
async function call(i,op,extra={}){
 const r=await api(new Request('https://example.org/',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code,id:ids[i],op,name:'Amigo'+i,...extra})}),db)
 const obj=await r.json()
 if(op==='create')code=obj.code
 assert(!obj.game?.deck)
 assert(!JSON.stringify(obj).includes(ids[i]))
 return obj
}
await call(0,'create',{size:2})
await call(1,'join')
let r=await call(0,'start')
assert.equal(r.game.p[0].cards.length,2)
assert.equal(r.game.p[1].cards.length,0)
r=await call(1,'act',{step:r.step,n:-1})
for(let i of [0,1]){
 r=await call(i,'poll')
 assert(r.game.over&&r.game.p.every(x=>!x.cards.length&&!x.rank))
 assert.equal(r.game.p.reduce((a,x)=>a+x.cash,0),2000)
}
r=await call(0,'next',{num:1})
assert(r.game.over&&r.ready[0]&&!r.ready[1])
r=await call(1,'next',{num:1})
assert.equal(r.game.num,2)
const real=Date.now
let time=real()
Date.now=()=>time
for(let i=0;i<20&&!r.game.over;i++){
 if(r.game.turn<0){time+=1000;r=await call(0,'poll')}
 else r=await call(r.game.turn,'act',{n:0,step:r.step})
}
assert(r.game.over&&r.game.p.slice(0,2).every(x=>x.cards.length===2))
await call(0,'create',{size:4})
await call(0,'start')
for(let i of [1,2,3]){
 r=await call(i,'join')
 assert(r.pending&&r.game.p.every(x=>!x.cards.length))
}
assert((await call(4,'join')).error)
for(let i=0;i<100&&!r.game.over;i++){
 time+=1200
 r=await call(0,'poll')
 if(r.game.turn===0)r=await call(0,'act',{n:0,step:r.step})
}
assert(r.game.over)
r=await call(0,'next',{num:1})
for(let i of [1,2,3]){assert(r.game.over);r=await call(i,'next',{num:1})}
assert(r.game.p.every(x=>x.human))
await call(2,'leave')
r=await call(0,'poll')
assert(!r.game.p[2].human)
async function duel(){
 await call(0,'create',{size:2})
 await call(1,'join')
 return call(0,'start')
}
r=await duel()
await call(1,'act',{step:r.step,n:-1})
await call(0,'next',{num:1})
time+=45001
r=await call(0,'next',{num:1})
assert(r.game.over&&r.ready[0]&&!r.ready[1])
assert.equal((await call(1,'poll')).misses,1)
time+=45000
r=await call(0,'poll')
assert.equal(r.game.num,2)
assert(!r.seats[1]&&!r.game.p[1].human)
assert.match((await call(1,'poll')).error,/desconectado/)
r=await duel()
time+=45001
r=await call(1,'poll')
assert(r.game.over&&r.misses===1)
r=await call(1,'next',{num:1})
assert.equal(r.misses,0)
r=await call(0,'next',{num:1})
assert.equal(r.game.num,2)
r=await duel()
time+=45001
r=await call(0,'next',{num:1})
assert(r.game.over)
await call(0,'next',{num:1})
time+=45001
r=await call(0,'poll')
assert(!r.seats[1]&&r.game.num===2)
r=await duel()
await call(1,'act',{step:r.step,n:-1})
await call(0,'next',{num:1})
await call(1,'leave')
assert.equal((await call(0,'poll')).game.num,2)
console.log('OK: unanimidade, saída, inatividade, retorno e privacidade')
function saved(){return JSON.parse(ds.prepare('SELECT state FROM rooms WHERE code=?').get(code).state)}
function fixture(edit){
 const state=saved()
 edit(state)
 ds.prepare('UPDATE rooms SET state=? WHERE code=?').run(JSON.stringify(state),code)
}
await duel()
time+=45001
await call(0,'poll')
await call(0,'next',{num:1})
time+=45001
r=await call(0,'poll')
assert.equal(r.seats[1],null)
assert((await call(2,'join')).error)
const prior=saved().game
r=await call(1,'join')
assert.equal(r.i,1)
assert(!r.pending&&!r.spectator)
assert.deepEqual(r.game.p[1].cards,prior.p[1].cards)
assert.equal(r.game.p[1].cash,prior.p[1].cash)
assert.equal(r.game.p[1].put,prior.p[1].put)
assert.deepEqual(r.game.p[0].cards,[])
assert.equal(r.game.num,prior.num)
await call(0,'create',{size:4})
for(let j=1;j<4;j++)await call(j,'join')
r=await call(0,'start')
r=await call(0,'act',{n:-1,step:r.step})
for(let j=1;j<3;j++)r=await call(j,'act',{n:-1,step:r.step})
assert(r.game.over)
for(let j of [0,2,3])await call(j,'next',{num:1})
time+=90001
r=await call(0,'poll')
assert(!r.seats[1]&&r.game.num===2)
fixture(s=>{s.game.p[0].cash+=s.game.p[1].cash;Object.assign(s.game.p[1],{cash:0,cards:[],out:true,fold:true});s.game.turn=2})
r=await call(1,'join')
assert(r.spectator&&r.i===1&&r.game.p.every(x=>!x.cards.length))
assert.equal(r.game.p[1].cash,0)
const oldStep=r.step
r=await call(1,'act',{step:oldStep,n:0})
assert.equal(r.step,oldStep)
fixture(s=>{s.game.over=true;s.game.turn=-1})
r=await call(1,'next',{num:2})
assert(!r.voters[1]&&!r.ready[1])
for(let j of [0,2,3])r=await call(j,'next',{num:2})
assert.equal(r.game.num,3)
r=await call(1,'poll')
assert(r.spectator&&!r.game.p[1].cash)
await call(1,'leave')
fixture(s=>{Object.assign(s.game.p[1],{out:false,fold:true,cash:200})})
r=await call(1,'join')
assert(!r.spectator&&r.game.p[1].fold&&!r.game.p[1].cards.length)
console.log('OK: retorno no lugar original, cartas, fichas, espectador e desistência')
for(const size of [1,9,3.5])assert((await call(0,'create',{size})).error)
for(let size=2;size<=8;size++){
 r=await call(0,'create',{size})
 assert.equal(r.seats.length,size)
 for(let k=1;k<size;k++)assert.equal((await call(k,'join')).i,k)
 assert((await call(size,'join')).error)
 r=await call(0,'start')
 assert.equal(r.game.p.length,size)
 const dealers=new Set()
 for(let hand=1;hand<=size;hand++){
   dealers.add(r.game.dealer)
   const acted=new Set()
   for(let n=0;n<40&&!r.game.over;n++){
     if(r.game.turn<0){time+=900;r=await call(0,'poll')}
     else{
       acted.add(r.game.turn)
       r=await call(r.game.turn,'act',{step:r.step,n:0})
     }
   }
   assert(r.game.over)
   assert.equal(acted.size,size)
   assert.equal(r.game.p.reduce((a,x)=>a+x.cash,0),1000*size)
   assert.equal(new Set([...r.game.board,...r.game.p.flatMap(x=>x.cards)]).size,5+2*size)
   for(let j=0;j<size;j++){
     assert(r.game.over)
     r=await call(j,'next',{num:hand})
   }
   assert.equal(r.game.num,hand+1)
 }
 assert.equal(dealers.size,size)
}
console.log('OK: mesas de 2 a 8, limite, turnos, distribuição, fichas e votos')
await call(0,'create',{size:8})
for(let j=1;j<8;j++)await call(j,'join')
r=await call(0,'start')
while(!r.game.over)r=await call(r.game.turn,'act',{n:-1,step:r.step})
for(let j=0;j<7;j++)r=await call(j,'next',{num:1})
time+=90001
r=await call(0,'poll')
assert.equal(r.game.num,2)
assert.equal(r.seats[7],null)
const botHand=saved().game.p[7]
r=await call(7,'join')
assert.equal(r.i,7)
assert.deepEqual(r.game.p[7].cards,botHand.cards)
assert.equal(r.game.p[7].cash,botHand.cash)
console.log('OK: reconexão no oitavo lugar')

import {runInNewContext} from 'node:vm'
const script=readFileSync('poker/index.html','utf8').split('<script>')[1].split('</script>')[0]
const nodes={msg:{insertAdjacentHTML(where,html){this.innerHTML+=html}}}
const document={getElementById:id=>nodes[id]??={}}
const modal=nodes.modal={open:true}
runInNewContext(script.slice(0,script.lastIndexOf('setInterval('))+`
guide()
assert.equal(modal.innerHTML.match(/role="img"/g).length,10)
assert.equal(modal.innerHTML.match(/class="card /g).length,50)
examples.forEach(([hand],i)=>{
 const cards=hand.split(' ').map(c=>pack().find(n=>('..23456789TJQKA'[n%16].replace('T','10')+suits[n>>4])===c))
 assert.equal(new Set(cards).size,5)
 assert.equal(score(cards)[0],9-i)
})
for(const size of [7,8]){
 room={seats:Array(size).fill('Amigo'),i:size-1,game:{p:Array.from({length:size},(_,i)=>({name:'Amigo'+i,cards:[2,3],cash:1000,put:0,total:0,human:true})),turn:size-1,dealer:0,num:1,bet:0,min:20,over:false,board:[]}}
 updateTable()
 assert.equal($('table').innerHTML.match(/class="seat /g).length,size)
 assert.equal(p[0].name,'Amigo'+(size-1))
}
`,{assert,document,modal})
console.log('OK: 10 exemplos, 50 cartas, mesas de 7 e 8')
