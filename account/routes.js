import {authenticate,identify,reject,validPost} from './access.js'
import {api} from '../poker/room.js'
import {online} from '../games/online.js'

export async function serve(req,db,pages){
 const path=new URL(req.url).pathname
 if(path.startsWith('/api/account/'))return authenticate(req,db,path.slice('/api/account/'.length))
 const player=await identify(req,db)
 if(path==='/api/club'||path==='/api/table'){
   if(!player)return reject('Entre novamente na conta.',401)
   if(!validPost(req))return reject('Solicitação inválida.',403)
   const data=await req.json().catch(()=>null)
   if(!data||typeof data!=='object')return reject('Dados inválidos.')
   if(data.account!==player.username)return reject('Conta alterada. Atualize a página.',401)
   const gameReq=new Request(req.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,id:player.id,name:player.username})})
   return (path==='/api/table'?api:online)(gameReq,db)
 }
 const html=player?(path==='/poker'?pages.page:pages.club).replaceAll('__BELIK_USERNAME__',()=>player.username):pages.login
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}})
}
