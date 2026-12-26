const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const html=fs.readFileSync('index.html','utf8')
const due=Function(html.slice(html.indexOf('function dueAlerts('),html.indexOf('const deviceOwner='))+';return dueAlerts')()
const zone='Asia/Kolkata'
const time=s=>Date.parse('2026-12-26T'+s+':00+05:30')
const task={name:'Test',k:'2026-12-26',time:'11:30',id:'123'}
for(const lead of [0,5,15,30]){
 const now=time('11:30')-lead*60000
 assert.equal(due({tasks:[task],lead},zone,now).length,1)
 assert.equal(due({tasks:[{...task,done:true}],lead},zone,now).length,0)
 assert.equal(due({tasks:[{...task,lead:-1}],lead},zone,now).length,0)
}
assert.equal(due({tasks:[{...task,k:'2026-12-27',time:'00:05',lead:15}]},zone,time('23:50')).length,1)
assert.equal(due({tasks:[task]},zone,time('08:00')).length,1)
assert.equal(due({tasks:[task]},zone,time('21:00')).length,1)
assert.equal(due({tasks:[{...task,snooze:time('10:15')}]},zone,time('10:15')).length,1)
console.log('Timing passed')

const ctx=vm.createContext({require,console,structuredClone})
vm.runInContext("const document={querySelector:()=>({style:{},children:[],replaceChildren(){},scrollIntoView(){}}),querySelectorAll:()=>[],body:{style:{setProperty(){}},classList:{toggle(){}}},addEventListener(){}},location={origin:'https://example.org',pathname:'/'},clearTimeout=()=>{},window={addEventListener(){}},localStorage={removeItem(k){delete this[k]},setItem(k,v){this[k]=v},getItem(k){return this[k]??null}},setInterval=()=>{},setTimeout=()=>{},scrollTo=()=>{}\n",ctx)
for(const path of ['supabase-config.js','sync.js'])vm.runInContext(fs.readFileSync(path,'utf8'),ctx)
for(const match of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(match[1],ctx)
vm.runInContext(`
const assert=require('node:assert/strict')
assert(settings().includes('Enable background reminders'))
let submit
modal=(title,body,fn)=>{submit=fn}
alertOptions();submit({lead:'15',morning:'on',evening:'on'})
assert.equal(D.lead,15)
for(const repeat of ['Daily','Weekly','Monthly']){
 edit(-1,false,'2027-01-31','12:00')
 const err=submit({name:'Test',k:'2027-01-31',time:'12:00',lead:'5',repeat,count:'3',minutes:30})
 assert(!err,err)
 assert(D.tasks.slice(-3).every(t=>t.lead===5))
 console.log(D.tasks.slice(-3).map(t=>t.k))
}
assert.equal(D.tasks.at(-2).k,'2027-02-28')
const t=D.tasks.at(-1)
assert(calendarAlarm(t).includes('TRIGGER:-PT5M'))
taskAlert(t.id);submit({choice:'snooze'})
assert(t.snooze>Date.now())
taskAlert(t.id);submit({choice:'done'})
assert(t.done&&!t.snooze)
console.log('PASS reminders')
`,ctx)
