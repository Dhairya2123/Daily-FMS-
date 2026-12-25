// Run with node tests/insert.cjs. All inputs below are synthetic.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const html=fs.readFileSync('index.html','utf8')
const code=html.slice(html.indexOf('// Dashboard insert.'),html.indexOf('function upgrade(){'))
const ctx={date:s=>new Date(s),iso:d=>d.toISOString().slice(0,10),pad:x=>String(x).padStart(2,'0'),key:'2028-05-01',assert}
vm.runInNewContext(code,ctx)
const rows=ctx.csvGrid('Date,Task,Done,Extra,Complete\r\n18/05/2028,"A, B",TRUE,Review,No\r\n2028-05-19,"Multi\nline",0,,')
const options={first:1,last:rows.length,kind:'Tasks',day:0,title:1,done:2,extra:3,extraDone:4}
const state={tasks:[],habits:[],goals:[],notes:''}
const a=ctx.makeRows(rows,options,state)
assert.equal(a.items.length,3)
assert.equal(a.items[0].name,'A, B')
assert.equal(a.items[0].k,'2028-05-18')
assert.equal(a.items[0].done,true)
assert.equal(a.items[1].done,false)
assert.equal(a.items[2].name,'Multi\nline')
assert.equal(ctx.makeRows(rows,options,{tasks:a.items}).dupes,3)
for(const kind of ['Table','Habits','Goals','Notes'])assert.equal(ctx.makeRows(rows,{...options,kind},state).items.length,2)
assert.equal(ctx.importDay('31/02/2028'),null)
assert.equal(ctx.importDay('29/02/2028'),'2028-02-29')
assert.throws(()=>ctx.csvGrid('a,"unclosed'))
console.log('PASS table parsing, mapping, dates and duplicate prevention')
