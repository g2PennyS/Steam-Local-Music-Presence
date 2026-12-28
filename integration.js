const fs = require('node:fs')
const path = require('node:path')
const {spawn,spawnSync} = require('node:child_process')
const assert = require('node:assert/strict')
const {Gate} = require('./presence')
const policy = {games:['fixture.exe'],cooldownMs:2000,autoResume:false}
const gate = new Gate(policy)
const base = {enabled:true,playing:true,audible:true,connected:true,game:false,launching:false,processes:[]}
const track = {title:'First',artist:'A'}
let now = 0
const log = []
const tick = (e={},t=track) => gate.step({...base,...e},t,now,false,c=>!!log.push(c.op))
assert.equal(tick(),'♫ First - A')
tick()
tick({}, {title:'Next'})
tick({playing:false})
tick({audible:false})
tick()
tick({launching:true})
tick({processes:['FIXTURE.exe']})
tick({connected:false,game:true})
tick({game:true})
now=9000
assert.equal(tick(),'')
assert.deepEqual(log,['set','set','release','set','release','release','release'])
gate.latched=false
policy.autoResume=true
tick({game:true})
now+=1999
assert.equal(tick(),'')
now++
assert(tick())
tick({connected:false})
assert(tick())
assert.equal(tick({processes:null}),'')
assert.equal(tick({enabled:false}),'')
console.log('PASS game priority, cooldown, disconnect, manual and automatic resume')

const d = fs.mkdtempSync(path.join(__dirname,'fixture-'))
for (const f of ['toolkit.js','theme.js','presence.js','audio.js','format-music.js'])
  fs.copyFileSync(path.join(__dirname,f),path.join(d,f))
fs.copyFileSync(path.join(__dirname,'adapter-demo.js'),path.join(d,'adapter.js'))
process.chdir(d)
const json = (f,v)=>fs.writeFileSync(f,JSON.stringify(v))
function run(args,fail=false) {
  const p=spawnSync(process.execPath,['toolkit.js',...args.split(' ')],{encoding:'utf8',timeout:15000})
  assert.equal(p.status,fail?1:0,p.stderr)
  return p.stdout.trim()
}
function wav(seconds) {
  const b=Buffer.alloc(44+16000*seconds)
  Buffer.from('524946462600000057415645666d74201000000001000100401f0000803e0000020010006461746102000000','hex').copy(b)
  b.writeUInt32LE(b.length-8,4)
  b.writeUInt32LE(b.length-44,40)
  return b
}
fs.mkdirSync('Steam/Demo',{recursive:true})
const slot='Steam/Demo/slot.wav'
fs.writeFileSync(slot,wav(3))
fs.writeFileSync('local.wav',wav(1))
json('local.json',[{album:'Fixture',folder:'Demo',tracks:[
  {...track,label:'Slot',file:'slot.wav',source:'local.wav'},
  {label:'Slot2',file:'second.wav',title:'Second',artist:'B'}]}])
assert.match(run('plan local.json Steam'),/WARNING/)
run('apply local.json Steam --confirm',true)
assert.deepEqual(fs.readFileSync(slot),wav(3))
run('apply local.json Steam --confirm --allow-short')
assert.deepEqual(fs.readFileSync(slot),wav(1))
run('restore local.json Steam')
fs.writeFileSync(slot,wav(2))
run('undo local.json Steam --confirm',true)
fs.writeFileSync(slot,wav(1))
run('undo local.json Steam --confirm')
assert.deepEqual(fs.readFileSync(slot),wav(3))
console.log('PASS ffprobe, preview warning, apply, drift rejection, restore')
json('presence.json',{...policy,games:[]})
json('event.json',base)
fs.writeFileSync('queue.m3u8','Demo/slot.wav\nDemo/second.wav')
const select = i=>fs.writeFileSync('queueinfo.vdf','"CurrentEntry" "'+i+'"')
select(0)
assert.equal(run('status local.json .'),'♫ First - A')
const watcher = spawn(process.execPath,['toolkit.js','watch','local.json','.'],{stdio:'inherit'})
async function waitFor(op,text) {
  for(let i=0;i<60;i++){
    await new Promise(r=>setTimeout(r,100))
    if(!fs.existsSync('events.jsonl')) continue
    const last=JSON.parse(fs.readFileSync('events.jsonl','utf8').trim().split('\n').at(-1))
    if(last.op===op && last.text===text)return
  }
  throw Error('timeout '+op)
}
async function test(){
  try {
    await waitFor('set','♫ First - A')
    select(1)
    await waitFor('set','♫ Second - B')
    run('hold local.json')
    await waitFor('release')
    run('resume local.json')
    await waitFor('set','♫ Second - B')
    json('event.json',{...base,playing:false})
    await waitFor('release')
    console.log('PASS watch, switch, acknowledged hold, resume, pause')
  } finally {watcher.kill()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
