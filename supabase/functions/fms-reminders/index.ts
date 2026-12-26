import webpush from 'npm:web-push@3.6.7'
import {createClient} from 'npm:@supabase/supabase-js@2.49.4'
import {createECDH,randomBytes} from 'node:crypto'
function dueAlerts(plan, zone, now = Date.now()) {
  const fmt = new Intl.DateTimeFormat('sv-SE', {timeZone:zone, year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  const stamp = ms => fmt.format(new Date(ms))
  const current = stamp(now), day = current.slice(0,10), time = current.slice(-5)
  const open = plan.tasks.filter(t=>t && t.k && !t.done)
  const result = []
  const morning = time==='08:00' && plan.morning!==false
  const evening = time==='21:00' && plan.evening!==false
  if(morning || evening){
    const list = open.filter(t=>t.k<=day).sort((a,b)=>Number(!!b.top)-Number(!!a.top))
    if(list.length || morning) result.push({title:morning?'Morning plan':'Evening review',
      body:list.length?list.length+' pending today or overdue · '+list.slice(0,3).map(t=>t.name).join(' · ').slice(0,180):'No pending tasks today. Plan your day.',
      tag:'summary-'+current})
  }
  const targets = [0,5,15,30].map(n=>stamp(now+n*60000))
  for(const t of open){
    const n = Number(t.lead ?? plan.lead ?? 0)
    const snooze = t.snooze && Math.floor(t.snooze/60000)===Math.floor(now/60000)
    if(!snooze && (!t.time || targets[[0,5,15,30].indexOf(n)]!==t.k+' '+t.time)) continue
    result.push({title:snooze?'Snoozed task':n?'In '+n+' minutes':'Due now',body:String(t.name).slice(0,180),id:t.id,tag:'task-'+t.id})
  }
  return result
}
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const get=async q=>{const {data,error}=await q;if(error)throw Error('database');return data}
const hosts=['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','push.services.mozilla.com']
function prepare(keys,sub,msg){
 const url=new URL(sub.endpoint)
 if(url.protocol!=='https:'||url.port||url.username||url.password||!(hosts.includes(url.hostname)||url.hostname.endsWith('.notify.windows.com'))) throw Error('endpoint')
 return webpush.generateRequestDetails(sub,JSON.stringify(msg),{TTL:900,urgency:'high',vapidDetails:{subject:'https://dhairya2123.github.io/Daily-FMS-/',publicKey:keys.publicKey,privateKey:keys.privateKey}})
}
Deno.serve(async req=>{
 const token=req.headers.get('x-dispatch')
 if(!token||req.method!=='POST')return new Response(null,{status:403})
 const keys=await get(db.from('fms_push_keys').select('*').single())
 if(token!==keys.token)return new Response(null,{status:403})
 const {test}=await req.json()
 if(test){
   const pair=keys.publicKey?keys:webpush.generateVAPIDKeys()
   const client=createECDH('prime256v1')
   const sub={endpoint:'https://fcm.googleapis.com/test',keys:{p256dh:client.generateKeys().toString('base64url'),auth:randomBytes(16).toString('base64url')}}
   const details=prepare(pair,sub,{body:'Test'})
   if(!keys.publicKey)await get(db.from('fms_push_keys').update(pair).eq('id',1).is('publicKey',null))
   return Response.json({ready:!!details.body&&!!details.headers.Authorization})
 }
 const now=Date.now()
 let sent=0,failed=0
 for(const sub of await get(db.from('fms_devices').select('owner_id,endpoint,keys,zone'))){
  try{
   const row=await get(db.from('daily_fms_planners').select('payload').eq('owner_id',sub.owner_id).maybeSingle())
   if(!row?.payload?.alerts)continue
   for(const msg of dueAlerts(row.payload,sub.zone,now)){
    const details=prepare(keys,sub,{...msg,owner:sub.owner_id})
    const res=await fetch(details.endpoint,{method:'POST',headers:details.headers,body:details.body,redirect:'error',signal:AbortSignal.timeout(6000)})
    await res.body?.cancel()
    if([404,410].includes(res.status)){await get(db.from('fms_devices').delete().eq('endpoint',sub.endpoint).eq('owner_id',sub.owner_id));break}
    if(res.ok)sent++;else failed++
   }
  }catch{failed++}
 }
 return Response.json({sent,failed})
})