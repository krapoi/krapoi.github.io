import {startRegistration,startAuthentication} from '@simplewebauthn/browser'
const $=id=>document.getElementById(id),status=$('status')
let token=sessionStorage.getItem('studio'),busy=false
const messages={LABEL_EXISTS:'이미 사용 중인 이름입니다.',LAST_OR_FOREIGN_KEY:'마지막 패스키는 삭제할 수 없습니다.',CHALLENGE_USED_OR_EXPIRED:'인증 시간이 지났습니다. 다시 시도하세요.',LOGIN_REQUIRED:'세션이 만료되었습니다.',UNKNOWN_KEY:'등록되지 않았거나 삭제된 패스키입니다.',INVALID_SIGNATURE:'서명이 유효하지 않습니다.'}
function clear(){
 token=null;sessionStorage.removeItem('studio')
 $('locked').hidden=false;$('open').hidden=true
 $('notes').replaceChildren();$('keys').replaceChildren()
}
async function api(path,body){
 const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})
 const data=await r.json()
 if(r.status===401)clear()
 if(!r.ok)throw Error(messages[data.error]||'처리할 수 없습니다. 다시 시도하세요.')
 return data
}
async function run(fn){
 if(busy)return
 busy=true;status.textContent='확인 중…';$('vault').inert=true
 try{status.textContent=await fn()||''}catch(e){status.textContent=e.message||'연결을 확인하세요.'}
 finally{busy=false;$('vault').inert=false}
}
async function show(){
 const data=await api('private')
 $('notes').replaceChildren();$('keys').replaceChildren()
 for(const item of data.items){
  const p=document.createElement('li');p.textContent=item;$('notes').append(p)
 }
 for(const k of data.keys){
  const p=document.createElement('li'),btn=document.createElement('button')
  p.textContent=k.label+' · '+new Date(k.created).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'})+' 등록 '
  btn.textContent='삭제';btn.disabled=data.keys.length===1
  btn.onclick=()=>{if(confirm('이 패스키를 삭제할까요? 현재 키를 삭제하면 로그아웃됩니다.'))run(async()=>{
   const r=await api('delete',{id:k.id})
   if(r.signedOut)clear();else await show()
   return '서버에서 패스키를 삭제했습니다.'
  })}
  p.append(btn);$('keys').append(p)
 }
 $('locked').hidden=true;$('open').hidden=false
}
async function enter(kind){
 const field=$(kind==='add'?'extra':'label')
 if(!window.PublicKeyCredential)return '패스키를 지원하는 브라우저가 필요합니다.'
 if(kind!=='login'&&!field.value.trim())return '패스키 이름을 입력하세요.'
 const {ticket,options}=await api('options',{kind,label:field.value})
 let response
 try{response=await (kind==='login'?startAuthentication:startRegistration)({optionsJSON:options})}
 catch{await api('cancel',{ticket}).catch(()=>{});return '인증이 취소되었거나 사용할 수 없습니다. 다른 인증기나 저장소를 선택해 주세요.'}
 const r=await api('verify',{ticket,response})
 if(r.token){token=r.token;sessionStorage.setItem('studio',token)}
 field.value=''
 await show()
 return '패스키 인증이 완료되었습니다.'
}
for(const k of ['login','register','add'])$(k).onclick=()=>run(()=>enter(k))
$('logout').onclick=()=>run(async()=>{await api('logout',{});clear();return '로그아웃했습니다.'})
if(token)run(show)
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
setInterval(()=>{if(token&&!busy)run(show)},60000)

