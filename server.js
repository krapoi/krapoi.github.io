import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server'
const origin='https://studio-passkey-t08.nurturingopal32.chatgpt.site', rpID=new URL(origin).hostname
const utf=new TextEncoder()
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',utf.encode(s)))
const id=()=>crypto.randomUUID()
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'"}
const reply=(data,status=200)=>Response.json(data,{status,headers})
const fail=(code,status=403)=>reply({error:code},status)
export default {async fetch(req,{DB}){
 try {
 const url=new URL(req.url),path=url.pathname,method=req.method,now=Date.now()
 if(!path.startsWith('/api/')){
  const assets=ASSETS
  if(!Object.hasOwn(assets,path))return fail('NOT_FOUND',404)
  return new Response(assets[path],{headers:{...headers,'Content-Type':(path==='/'?'text/html':path.endsWith('css')?'text/css':'text/javascript')+'; charset=utf-8'}})
 }
 if(method!=='GET' && (req.headers.get('origin')!==origin||method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json')))return fail('ORIGIN')
 const raw=method==='POST'?await req.text():'{}'
 if(raw.length>65000)return fail('SIZE',413)
 const b=JSON.parse(raw)
 const sql=(q,...args)=>DB.prepare(q).bind(...args)
 const sid=await hash(req.headers.get('Authorization')||'')
 const session=await sql('SELECT uid,kid FROM sessions WHERE sid=? AND expires>? AND kid IN (SELECT id FROM keys)',sid,now).first()
 const uid=session?.uid
 const action=method+' '+path
 if(action==='POST /api/options'){
  const kind=b.kind
  if(!['register','add','login'].includes(kind))return fail('KIND',400)
  if(kind==='add'&&!uid)return fail('LOGIN_REQUIRED',401)
  const label=kind==='login'?'':String(b.label||'').trim()
  if(kind!=='login'&&(!label||label.length>32))return fail('LABEL',400)
  const owner=kind==='add'?uid:id()
  const list=kind==='add'?(await sql('SELECT id,label FROM keys WHERE uid=?',uid).all()).results:[]
  if(list.some(k=>k.label===label))return fail('LABEL_EXISTS',409)
  const options=kind==='login'?await generateAuthenticationOptions({rpID,userVerification:'required',timeout:120000}):
   await generateRegistrationOptions({rpID,rpName:'Studio Vault',userID:utf.encode(owner),userName:'studio-'+owner.slice(0,8),userDisplayName:label,attestationType:'none',timeout:120000,authenticatorSelection:{residentKey:'required',userVerification:'required'},excludeCredentials:list.map(k=>({id:k.id}))})
  const ticket=id()
  await DB.batch([sql('DELETE FROM challenges WHERE expires<=?',now),sql('DELETE FROM sessions WHERE expires<=?',now),sql('INSERT INTO challenges VALUES(?,?,?,?,?,?,?)',ticket,options.challenge,kind,owner,kind==='add'?sid:'',label,now+120000)])
  return reply({ticket,options})
 }
 if(action==='POST /api/cancel'){
  await sql('DELETE FROM challenges WHERE id=?',b.ticket).run()
  return reply({cancelled:true})
 }
 if(action==='POST /api/verify'){
  const c=await sql('DELETE FROM challenges WHERE id=? AND expires>? RETURNING *',b.ticket,now).first()
  if(!c)return fail('CHALLENGE_USED_OR_EXPIRED')
  const response=b.response
  const common={response,expectedChallenge:c.value,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true}
  let owner=c.uid,kid=response.id
  if(c.kind==='login'){
   const k=await sql('SELECT * FROM keys WHERE id=?',kid).first()
   if(!k)return fail('UNKNOWN_KEY')
   owner=k.uid
   let auth
   try{auth=await verifyAuthenticationResponse({...common,credential:{id:k.id,publicKey:Uint8Array.from(JSON.parse(k.pub)),counter:k.counter}})}catch{return fail('INVALID_SIGNATURE')}
   if(!auth.verified)return fail('INVALID_SIGNATURE')
   const updated=await sql('UPDATE keys SET counter=? WHERE id=? AND counter=?',auth.authenticationInfo.newCounter,kid,k.counter).run()
   if(!updated.meta.changes)return fail('UNKNOWN_KEY')
  }else{
   if(c.kind==='add'&&(uid!==owner||sid!==c.sid))return fail('SESSION_CHANGED')
   let reg
   try{reg=await verifyRegistrationResponse(common)}catch{return fail('INVALID_REGISTRATION')}
   if(!reg.verified)return fail('INVALID_REGISTRATION')
   const key=reg.registrationInfo.credential
   kid=key.id
   const ops=[sql('INSERT INTO keys VALUES(?,?,?,?,?,?)',kid,owner,c.label,JSON.stringify([...key.publicKey]),key.counter,now)]
   if(c.kind==='register'){
    const tag=owner.slice(0,6)
    ops.push(sql('INSERT INTO notes VALUES(?,?)',owner,JSON.stringify(['모의 프로젝트 '+tag+' · 알림 화면 초안','가상 지원처 · 별빛 연구소 '+tag,'연습 회고 · 실험 '+tag+'의 검토 순서를 정리하기'])))
   }
   try{await DB.batch(ops)}catch{return fail('KEY_CONFLICT',409)}
   if(c.kind==='add')return reply({added:true})
  }
  const token=id()+id()
  await sql('INSERT INTO sessions VALUES(?,?,?,?)',await hash('Bearer '+token),owner,kid,now+3600000).run()
  return reply({token})
 }
 if(!uid)return fail('LOGIN_REQUIRED',401)
 if(action==='POST /api/logout'){
  await sql('DELETE FROM sessions WHERE sid=?',sid).run()
  return reply({signedOut:true})
 }
 if(action==='POST /api/delete'){
  const result=await DB.batch([sql('DELETE FROM keys WHERE uid=? AND id=? AND (SELECT count(*) FROM keys WHERE uid=?)>1',uid,b.id,uid),sql('DELETE FROM sessions WHERE uid=? AND kid NOT IN (SELECT id FROM keys)',uid)])
  if(!result[0].meta.changes)return fail('LAST_OR_FOREIGN_KEY')
  return reply({signedOut:b.id===session.kid})
 }
 if(path==='/api/private'||path.startsWith('/api/private/')){
  if(path!=='/api/private'&&path!=='/api/private/'+uid)return fail('NOT_OWNER')
  const data=await sql('SELECT content FROM notes WHERE uid=?',uid).first()
  const keys=(await sql('SELECT id,label,created FROM keys WHERE uid=? ORDER BY created',uid).all()).results
  return reply({uid,items:JSON.parse(data.content),keys})
 }
 return fail('NOT_FOUND',404)
 }catch{return fail('REQUEST_FAILED',400)}
}}
