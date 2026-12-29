import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {serve} from './routes.js'
const ds=new DatabaseSync(':memory:')
for(const file of readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort())ds.exec(readFileSync('drizzle/'+file,'utf8'))
const db={prepare:q=>({bind:(...args)=>({first:()=>ds.prepare(q).get(...args),run:()=>({meta:ds.prepare(q).run(...args)})})}),batch:xs=>xs.map(x=>x.run())}
const pages={login:'LOGIN',club:'HOME __BELIK_USERNAME__',page:'POKER __BELIK_USERNAME__'}
const req=(path,data,cookie='',origin='https://example.com')=>serve(new Request('https://example.com'+path,{method:data?'POST':'GET',headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify(data)}),db,pages)
const password=crypto.randomUUID(),register='/api/account/register',login='/api/account/login'
const creds={username:'Teste',password,confirm:password}
for(const path of ['/','/poker','/blackjack','/truco','/truco/mineiro','/truco/paulista'])assert.equal(await (await req(path)).text(),'LOGIN')
for(const path of ['/api/table','/api/club'])assert.equal((await req(path,{})).status,401)
assert.equal((await req(register,{...creds,confirm:'bad'})).status,400)
assert.equal((await req(register,{...creds,username:'<ab>'})).status,400)
assert.equal((await req(register,creds,'','https://another.example')).status,403)
const registered=await req(register,creds)
assert.equal(registered.status,200)
const cookie=registered.headers.get('set-cookie').split(';')[0]
assert.match(registered.headers.get('set-cookie'),/Secure; HttpOnly/)
assert.equal(await (await req('/',undefined,cookie)).text(),'HOME Teste')
assert.equal((await req(register,{...creds,username:'teste'})).status,409)
assert.equal((await req(login,{...creds,password:password+'x'})).status,401)
assert(!JSON.stringify(ds.prepare('select * from players').get()).includes(password))
const create={op:'create',account:'Teste',size:2,game:'blackjack',name:'Fake',id:crypto.randomUUID()}
const poker=await (await req('/api/table',create,cookie)).json()
assert.equal(poker.seats[0],'Teste')
const club=await (await req('/api/club',create,cookie)).json()
assert.equal(club.p[0].name,'Teste')
assert.equal((await req('/api/account/logout',{},cookie)).status,200)
assert.equal((await req('/api/club',create,cookie)).status,401)
const r=await req(login,{username:'TESTE',password})
assert.equal(r.status,200)
const second=r.headers.get('set-cookie').split(';')[0]
assert.notEqual(cookie,second)
assert.equal(await (await req('/poker',undefined,second)).text(),'POKER Teste')
assert.equal((await (await req('/api/table',{account:'Teste',op:'poll',code:poker.code},second)).json()).i,0)
ds.exec('update sessions set expires=0')
assert.equal((await req('/api/table',create,second)).status,401)
console.log('OK: cadastro, duplicidade, sessão, identidade, salas, logout e expiração')
