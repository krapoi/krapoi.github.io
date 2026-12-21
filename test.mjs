import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomBytes,generateKeyPairSync,createHash,sign} from 'node:crypto'
import {isoCBOR} from '@simplewebauthn/server/helpers'
import assert from 'node:assert/strict'
import worker from './dist/server/index.js'
const origin='https://studio-passkey-t08.nurturingopal32.chatgpt.site'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0001.sql','utf8'))
const DB={prepare(q){return {bind(...args){
 const s=db.prepare(q)
 return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})}
}}},batch:ops=>ops.map(o=>o.run())}
const sha=x=>createHash('sha256').update(x).digest()
const enc=x=>Buffer.from(x).toString('base64url'),dec=x=>Buffer.from(x,'base64url')
const make=()=>({...generateKeyPairSync('ec',{namedCurve:'prime256v1'}),id:enc(randomBytes(32))})
function response(k,challenge,create){
 const client=Buffer.from(JSON.stringify({type:create?'webauthn.create':'webauthn.get',challenge,origin,crossOrigin:false}))
 const data=Buffer.concat([sha(new URL(origin).hostname),Buffer.from([create?69:5,0,0,0,0])])
 const response={clientDataJSON:enc(client)}
 if(create){
  const {x,y}=k.publicKey.export({format:'jwk'})
  const cose=isoCBOR.encode(new Map([[1,2],[3,-7],[-1,1],[-2,dec(x)],[-3,dec(y)]]))
  const authData=Buffer.concat([data,Buffer.alloc(17),Buffer.from([32]),dec(k.id),cose])
  response.attestationObject=enc(isoCBOR.encode(new Map([['fmt','none'],['attStmt',new Map()],['authData',authData]])))
 }else{
  response.authenticatorData=enc(data)
  response.signature=enc(sign('sha256',Buffer.concat([data,sha(client)]),k.privateKey))
 }
 return {id:k.id,rawId:k.id,type:'public-key',clientExtensionResults:{},response}
}
async function api(path,token,b,status=200){
 const req=new Request(origin+'/api/'+path,{method:b?'POST':'GET',headers:{origin,'Content-Type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:b?JSON.stringify(b):undefined})
 const res=await worker.fetch(req,{DB})
 const out=await res.json()
 console.log(path.split(/[/?]/)[0],res.status,out.error||'OK')
 assert.equal(res.status,status)
 return out
}
const seen=new Set()
async function start(k,kind='login',token,label='test'){
 const {ticket,options}=await api('options',token,{kind,label})
 assert(!seen.has(options.challenge));seen.add(options.challenge);console.log(kind,sha(options.challenge).toString("hex").slice(0,12))
 return {ticket,response:response(k,options.challenge,kind!=='login')}
}
const A=make(),B=make(),C=make()
await api('private',null,null,401)
const cancelled=await start(A,'register')
await api('cancel',null,{ticket:cancelled.ticket})
assert.equal(db.prepare('select count(*) n from keys').get().n,0)
const reg=async k=>(await api('verify',null,await start(k,'register'))).token
const a=await reg(A),b=await reg(B)
await api('verify',a,await start(C,'add',a,'spare'))
console.log('test public COSE',Buffer.from(JSON.parse(db.prepare('select pub from keys where id=?').get(A.id).pub)).toString('base64url'))
const first=await api('private',a),second=await api('private',b)
assert.equal(first.keys.length,2)
assert.equal(second.items.length,3)
assert.equal(first.items.length,3)
assert.notDeepEqual(first.items,second.items)
for(const [token,own,other] of [[a,first,second],[b,second,first]]){
 await api('private/'+other.uid,token,null,403)
 assert.deepEqual(await api('private?uid='+other.uid,token,{uid:other.uid}),own)
 await api('delete',token,{id:other.keys[0].id},403)
}
assert.deepEqual(await api('private',a),first)
assert.deepEqual(await api('private',b),second)
await api('logout',a,{})
await api('private',a,null,401)
const bad=await start(A)
bad.response.response.signature=enc(randomBytes(64))
await api('verify',null,bad,403)
const good=await start(A)
const {token}=await api('verify',null,good)
await api('verify',null,good,403)
await api('delete',token,{id:A.id})
await api('verify',null,await start(A),403)
const spare=await api('verify',null,await start(C))
await api('delete',spare.token,{id:C.id},403)
assert.deepEqual((await api('private',spare.token)).items,first.items)
console.log('PASS',seen.size,'unique challenges')

