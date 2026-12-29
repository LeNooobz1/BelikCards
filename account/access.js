import {scryptSync,timingSafeEqual,randomBytes,createHash} from 'node:crypto'
import {Buffer} from 'node:buffer'
const lifetime=7*86400
const digest=s=>createHash('sha256').update(s).digest('hex')
const derive=(password,salt)=>scryptSync(password,salt,32,{N:16384,r:8,p:5})
const token=req=>req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-belik=([a-f0-9]{64})(?:;|$)/)?.[1]
const cookie=(v,seconds)=>'__Host-belik='+v+'; Path=/; Max-Age='+seconds+'; Secure; HttpOnly; SameSite=Lax'
export const reject=(error,status=400)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}})
function ok(value,ttl){
 return Response.json({ok:true},{headers:{'Cache-Control':'no-store','Set-Cookie':cookie(value,ttl)}})
}
export async function identify(req,db){
 const key=token(req)
 if(!key)return null
 return db.prepare('SELECT players.id,players.username FROM sessions JOIN players ON sessions.player=players.id WHERE digest=? AND expires>?').bind(digest(key),Date.now()).first()
}
export function validPost(req){
 const origin=req.headers.get('origin')
 return req.method==='POST'&&req.headers.get('content-type')?.split(';')[0]==='application/json'&&(!origin||origin===new URL(req.url).origin)&&!['cross-site','same-site'].includes(req.headers.get('sec-fetch-site'))
}
async function throttle(db,bucket,max,now){
 const counter=await db.prepare('INSERT INTO login_limits VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN expires<=? THEN 1 ELSE attempts+1 END, expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING attempts')
 .bind(bucket,now+600000,now,now).first()
 return counter.attempts>max
}
export async function authenticate(req,db,action){
 if(!validPost(req))return reject('Solicitação inválida.',403)
 const prior=token(req)
 if(action==='logout'){
   if(prior)await db.prepare('DELETE FROM sessions WHERE digest=?').bind(digest(prior)).run()
   return ok('',0)
 }
 if(!['register','login'].includes(action))return reject('Rota inválida.',404)
 if(Number(req.headers.get('content-length'))>4096)return reject('Dados inválidos.')
 const data=await req.json().catch(()=>null)
 if(typeof data?.username!=='string'||typeof data.password!=='string')return reject('Preencha os campos.')
 const username=data.username.trim().normalize('NFC'),canonical=username.toLowerCase(),password=data.password
 if(!/^[\p{L}0-9_-]{3,10}$/u.test(username))return reject('Use de 3 a 10 letras, números, hífen ou sublinhado no usuário.')
 if(password.length<8||password.length>128||!password.trim())return reject('A senha deve ter de 8 a 128 caracteres.')
 const create=action==='register'
 if(create&&password!==data.confirm)return reject('As senhas não coincidem.')
 const now=Date.now(),ip=req.headers.get('cf-connecting-ip'),bucket='user:'+digest(canonical)
 if((ip&&await throttle(db,'ip:'+digest(ip),80,now))||await throttle(db,bucket,10,now))return reject('Muitas tentativas. Tente novamente em 10 minutos.',429)
 let player
 if(create){
   const salt=randomBytes(16).toString('hex'),hash=derive(password,salt).toString('hex')
   player=crypto.randomUUID()
   const save=await db.prepare('INSERT INTO players (id,username,canonical,salt,verifier) VALUES (?,?,?,?,?) ON CONFLICT(canonical) DO NOTHING').bind(player,username,canonical,salt,hash).run()
   if(!save.meta.changes)return reject('Esse usuário já está em uso.',409)
 }else{
   const user=await db.prepare('SELECT id,salt,verifier FROM players WHERE canonical=?').bind(canonical).first()
   const hash=derive(password,user?.salt??'0'.repeat(32))
   if(!user||!timingSafeEqual(hash,Buffer.from(user.verifier,'hex')))return reject('Usuário ou senha incorretos.',401)
   player=user.id
 }
 const key=randomBytes(32).toString('hex')
 await db.batch([
   db.prepare('DELETE FROM login_limits WHERE bucket=? OR expires<=?').bind(bucket,now),
   db.prepare('DELETE FROM sessions WHERE digest=? OR expires<=?').bind(digest(prior||''),now),
   db.prepare('INSERT INTO sessions VALUES (?,?,?)').bind(digest(key),player,now+lifetime*1000)
 ])
 return ok(key,lifetime)
}
