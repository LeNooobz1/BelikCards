import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const js=readFileSync('games/club.html','utf8').split('<script>')[1].split('</script>')[0]
function run(pathname,test){
 let callback=null
 const nodes={}
 const context={location:{pathname},document:{getElementById:k=>nodes[k]??={}},assert,setTimeout:f=>callback=f,clearTimeout:()=>callback=null,tick:()=>{assert(callback);const f=callback;callback=null;f()}}
 vm.runInNewContext(js+'\n'+test,context,{timeout:12000})
 console.log(pathname,'OK')
}
run('/','assert(app.innerHTML.includes("/poker"))')
run('/truco','assert(app.innerHTML.includes("/truco/mineiro"))')
run('/blackjack',`
assert.equal(total(['A♠','A♥','9♥']),21)
assert.equal(total(['K♠','A♦','Q♥']),21)
bank=950;initial=1000;dealer=['K♥','8♠'];hands=[{cs:['A♥','K♣'],stake:50}];phase='play';settle();assert.equal(bank,1075)
bank=950;initial=1000;dealer=['K♥','8♠'];hands=[{cs:['8♥','8♣'],stake:50}];idx=0;phase='play';shoe=['2♣','K♣','Q♥'];bjMove('split');assert.equal(hands.length,2);bjMove('double');bjMove('stand');assert.equal(bank,1100)
for(let k=0;k<300;k++){
 newBet();deal()
 for(let t=0;t<40&&phase!=='end';t++){
   if(phase==='house')tick()
   else bjMove(total(hands[idx].cs)<17?'hit':'stand')
 }
 assert.equal(phase,'end');assert(bank>=0&&Number.isInteger(bank))
}`)
for(const path of ['/truco/mineiro','/truco/paulista'])run(path,`
power='4';assert(strength('4♣')>strength('3♣'));assert(strength('4♣')>strength(mg?'7♥':'4♥'))
for(let n=0;n<50;n++){
 points=[0,0];starter=-1;newTru()
 if(n===0){ask(0);respond('raise');assert.equal(offer,1);respond('accept');assert.equal(level,2);assert.equal(turn,0)}
 for(let t=0;t<2000&&!points.some(x=>x>=12);t++){
  if(state==='end')newTru()
  else if(state==='choice'&&special===0)choice(true)
  else if(state==='offer'&&offer===1)respond('accept')
  else if(state==='play'&&turn===0)playT(0)
  else tick()
 }
 assert(points.some(x=>x>=12))
}
points=[limit,limit];newTru();assert(iron&&!mayRaise(0));assert(!$('controls').innerHTML.includes(cards[0][0]))
points=[limit,0];newTru();assert.equal(state,'choice');choice(false);assert.equal(points[1],levels[0])
`)
