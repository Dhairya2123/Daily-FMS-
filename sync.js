// The public project key identifies the app. PostgreSQL policies enforce ownership.
const cfg=window.dailyFmsConfig
const configured=!!(cfg?.url&&cfg?.publishableKey)
const redirectTo=location.origin+location.pathname.replace(/index\.html$/,'')
let db,owner='',accountEmail='',cloudActive=false,cloudRev=0,baseline='',queueTimer,writing=false,reading=false,otherCopy=null,authEpoch=0,networkIssue=false
const tableName='daily_fms_planners'
const unsentKey=id=>'daily-fms-pending:'+id
let googleReady=cfg.google
function signInPanel(signup=false){
 if(!db)return toast('Sign-in service unavailable. Reload to try again.')
 if(owner){
  let box=empty('Signed in as '+E(accountEmail))
  if(cloudActive)box+=empty('Your cloud planner is separate from this browser’s original local profile. Export a backup before replacing any entries.')+btn('Export this planner','backup()')+btn('Retry sync','dlg.close();refreshCloud()')+btn('Import original local planner','importLocal()')
  else box+=empty('Your browser entries stay local until you choose to copy them.')+btn('Open my cloud planner','dlg.close();refreshCloud()')
  if(otherCopy)box+=empty('A newer version is saved on another device. Download your version before choosing.')+btn('Use cloud version','chooseVersion(false)')+btn('Replace cloud with this version','chooseVersion(true)')
  modal('Cloud account',box+btn('Sign out on this device','logoutCloud()'),()=>{},null,'Close')
  return
 }
 const title=signup?'Create account':'Sign in'
 modal(title,empty('Use the same email on both devices. Your local planner stays separate until you import it.')+field('Email address','email','','email','required autocomplete=email')+field('Password','password','','password','required minlength=8 autocomplete='+(signup?'new-password':'current-password'))+btn(signup?'Already registered? Sign in':'New here? Create account','signInPanel('+!signup+')')+(googleReady?btn('Continue with Google','googleLogin()'):'')+(!signup?btn('Email a sign-in link',"requestEmailLink()"):''),f=>{emailLogin(f,signup)},null,title)
}
function requestEmailLink(){
 modal('Email sign-in link',field('Email address','email','','email','required autocomplete=email')+empty('Open the link in this browser.'),f=>{sendLink(f.email)},null,'Send link')
}
async function emailLogin(f,signup){
 try{
 const login={email:f.email.trim(),password:f.password}
 const {data,error}=signup?await db.auth.signUp({...login,options:{emailRedirectTo:redirectTo}}):await db.auth.signInWithPassword(login)
 if(error)return toast(error.message)
 if(!data.session)modal('Check your email',empty('Open the confirmation link, then return here and sign in with your email and password.'),()=>{},null,'OK')
 }catch{toast('Could not reach Supabase. Check your connection.')}
}
async function sendLink(email){
 try{const {error}=await db.auth.signInWithOtp({email,options:{emailRedirectTo:redirectTo}})
 toast(error?'Could not send a link. Check the address or wait before retrying.':'Check your email. Open the link in this browser.')}catch{toast('Unable to reach Supabase.')}
}
async function googleLogin(){
 const {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo}})
 if(error)toast('Google sign-in unavailable.')
}
function pendingCopy(id){try{return JSON.parse(localStorage.getItem(unsentKey(id)))}catch{return null}}
function storePending(){
 try{localStorage.setItem(unsentKey(owner),JSON.stringify({rev:cloudRev,data:D}));return true}catch{return false}
}
function save(){
 if(!cloudActive)return localSave()
 if(JSON.stringify(D)===baseline&&!writing){
  if(!otherCopy){localStorage.removeItem(unsentKey(owner));syncStatus(networkIssue?'Retry sync':'Synced')}
  return
 }
 let cached=storePending()
 syncStatus(otherCopy?'Resolve conflict':cached?'Saving…':'Keep open · Saving')
 clearTimeout(queueTimer);if(!otherCopy)queueTimer=setTimeout(writeCloud,550)
}
async function writeCloud(){
 if(!cloudActive||writing||otherCopy||!owner||reading)return
 const encoded=JSON.stringify(D)
 if(encoded===baseline)return
 let epoch=authEpoch,who=owner,version=cloudRev
 writing=true
 try{
  const payload=JSON.parse(encoded)
  const op=version?db.from(tableName).update({payload}).eq('owner_id',who).eq('revision',version):db.from(tableName).insert({owner_id:who,payload})
  const {data,error}=await op.select('revision').maybeSingle()
  if(epoch!==authEpoch)return
  if(error?.code==='23505'||(!error&&!data)){syncStatus('Checking version');setTimeout(refreshCloud,20);return}
  if(error)throw error
  cloudRev=data.revision;baseline=encoded;networkIssue=false
  if(JSON.stringify(D)===encoded){localStorage.removeItem(unsentKey(who));syncStatus('Synced')}
  else{storePending();setTimeout(writeCloud,50)}
 }catch{if(epoch===authEpoch){networkIssue=true;syncStatus('Unsynced · Retry')}}
 finally{if(epoch===authEpoch)writing=false}
}
function verifyProfile(x){
 if(!validBackup(x)||!Object.keys(fresh()).every(k=>k in x)||!Object.keys(x.logs).every(k=>/^\d{4}-\d\d-\d\d$/.test(k))||!x.theme.every(c=>/^#[a-f0-9]{6}$/i.test(c))||!x.habits.every(h=>h.days.length&&h.days.every(d=>Number.isInteger(d)&&d>=0&&d<=6)))throw Error('Invalid profile')
 return x
}
function showCloud(x,rev){
 const next=verifyProfile(x)
 cloudActive=true;demo=false;cloudRev=rev;otherCopy=null;networkIssue=false
 D=next;baseline=rev?JSON.stringify(x):'';syncStatus('Synced');render()
}
async function refreshCloud(){
 if(!owner||reading||writing||otherCopy)return
 if(dlg.open||document.activeElement?.matches('input,textarea,select'))return
 const epoch=authEpoch,who=owner
 reading=true
 try{
  const {data,error}=await db.from(tableName).select('revision,payload').eq('owner_id',who).maybeSingle()
  if(epoch!==authEpoch)return
  if(error)throw error
  if(dlg.open||document.activeElement?.matches('input,textarea,select'))return
  networkIssue=false
  let version=data?.revision||0
  if(!cloudActive){
   const pending=pendingCopy(who)
   if(pending){
    const pendingVersion=pending.rev;showCloud(pending.data,pendingVersion);baseline='';storePending()
    if(version!==pending.rev&&data)otherCopy=data
   }else{
    const local=localStorage.getItem('dailyFMS3false')
    view='Today';key=today()
    showCloud(data?.payload||fresh(),version)
    if(!data&&local&&confirm('Copy your existing browser planner to '+accountEmail+'? Your local copy will stay on this device.')){D=verifyProfile(JSON.parse(local));render()}
   }
  }else if(version!==cloudRev){
   if(!data)throw Error()
   if(JSON.stringify(D)!==baseline)otherCopy=data
   else showCloud(data.payload,version)
  }
  if(otherCopy){syncStatus('Resolve conflict');signInPanel()}
  else if(JSON.stringify(D)!==baseline)setTimeout(writeCloud,10)
  else syncStatus('Synced')
 }catch{if(epoch===authEpoch){networkIssue=true;syncStatus('Sync unavailable');if(!cloudActive)toast('Cloud unavailable. Your local planner is still available.')}}
 finally{if(epoch===authEpoch)reading=false}
}
function chooseVersion(mine){
 if(!otherCopy||!confirm(mine?'Replace the newer cloud version with this device’s entries?':'Discard this device’s pending edits and load the cloud version?'))return
 let remote=otherCopy;otherCopy=null;dlg.close()
 if(mine){cloudRev=remote.revision;baseline='';save()}else showCloud(remote.payload,remote.revision)
}
function importLocal(){
 if(otherCopy||writing||reading)return toast('Finish syncing before importing.')
 try{const x=localStorage.getItem('dailyFMS3false');if(!x)return toast('No local profile here. Restore a backup in Settings.')
 const local=verifyProfile(JSON.parse(x))
 if(confirm('Replace your signed-in cloud planner with the original local copy? Export your cloud backup first.')){dlg.close();D=local;render()}}catch{toast('Cannot read the local profile.')}
}
async function logoutCloud(){
 if(writing||otherCopy||(cloudActive&&JSON.stringify(D)!==baseline))return toast('Save or resolve pending edits before signing out.')
 if(typeof deviceOwner==='function'&&deviceOwner()===owner){try{await stopPush()}catch{return toast('Could not unregister notifications. Check your connection and retry.')}}
 const {error}=await db.auth.signOut({scope:'local'})
 if(error)toast('Could not sign out. Retry when online.')
}
function accountChanged(user){
 if((user?.id||'')===owner)return
 clearTimeout(queueTimer);authEpoch++;reading=writing=false;otherCopy=null
 const wasCloud=cloudActive;cloudActive=false;owner=user?.id||'';accountEmail=user?.email||''
 if(dlg.open)dlg.close()
 if(wasCloud){D=null;view='Today';load();render()}
 if(owner)refreshCloud()
}
function startAuth(){
 if(!configured)return
 if(!window.supabase){toast('Cloud service unavailable. Local mode is active.');return}
 fetch(cfg.url+'/auth/v1/settings',{headers:{apikey:cfg.publishableKey}}).then(r=>r.json()).then(settings=>{googleReady=settings.external?.google===true}).catch(()=>{})
 db=window.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{flowType:'pkce',storageKey:'daily-fms-auth-v1',detectSessionInUrl:true}})
 db.auth.onAuthStateChange((event,s)=>{if(event==='SIGNED_OUT'||s?.user)setTimeout(()=>accountChanged(s?.user),0)})
 setInterval(()=>{if(!document.hidden&&owner)refreshCloud()},15000)
 window.addEventListener('online',refreshCloud)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)writeCloud();else refreshCloud()})
}
