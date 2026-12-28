const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {spawnSync} = require('node:child_process')
const d = fs.mkdtempSync(path.join(__dirname,'fixture-'))
for (const f of ['toolkit.js','theme.js','example.json','audio.js','presence.js'])
  fs.copyFileSync(path.join(__dirname,f),path.join(d,f))
process.chdir(d)
function run(args, fail = false) {
  const p = spawnSync(process.execPath,['toolkit.js', ...args.split(' ')],{encoding:'utf8'})
  assert.equal(p.status,fail ? 1 : 0,p.stderr)
  return p.stdout.trim()
}
const write = fs.writeFileSync
const data = JSON.parse(fs.readFileSync('example.json'))
const a = data[0], [x,y] = a.tracks
const save = () => write('local.json','\uFEFF'+JSON.stringify(data))
run('check')
run('build')
const file = 'stage/' + JSON.parse(fs.readFileSync('stage/skin.json')).Patches[0].TargetJs
const code = () => fs.readFileSync(file,'utf8')
const original = code()
y.file = '01A.MP3'
save()
run('build local.json',true)
assert.equal(code(),original)
y.file = '01b.flac'
x.source = '../bad.mp3'
save()
run('prepare local.json',true)
x.source = 'silent.wav'
save()
run('check local.json',true)
x.file = '01a.wav'
const wav = Buffer.from('524946462600000057415645666d74201000000001000100401f0000803e00000200100064617461020000000000','hex')
write(x.source,wav)
x.cover = a.cover = 'tile.png'
write(a.cover,'bad')
save()
run('build local.json',true)
write(a.cover,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'))
const dest = run('prepare local.json')
assert.deepEqual(fs.readFileSync(path.join(dest,a.folder,x.file)),wav)
assert.deepEqual(fs.readFileSync(x.source),wav)
run('build local.json')
run('build local.json')
assert(!code().includes('silent.wav'))
assert(code().includes('data:image/png'))
const queue = () => JSON.parse(run('queue local.json .'))
write('queue.m3u8','#EXTM3U\r\nDemo\\01a.wav\r\n#EXTINF:1,ignored\r\nDemo/01b.FLAC')
write('queueinfo.vdf','"CurrentEntry" "1"')
assert.equal(queue().artist,'B')
write('queueinfo.vdf','"CurrentEntry" "0"')
assert.equal(queue().title,'北')
for (const bad of ['','"CurrentEntry" "5"','"CurrentEntry" "-1"']) {
  write('queueinfo.vdf',bad)
  assert.equal(queue(),null)
}
console.log('PASS config, prepare, covers, queue')
let mutations, writes = 0, pending
function element(textContent) {
  const attrs = new Map()
  return {textContent, nodeType:1, closest:()=>true,
    style:{setProperty(){writes++}, removeProperty(){}},
    setAttribute(k,v){attrs.set(k,v);writes++},getAttribute:k=>attrs.get(k),
    hasAttribute:k=>attrs.has(k),removeAttribute:k=>attrs.delete(k)}
}
const heading = element('Ｄemo   DISC'), rows = a.tracks.map(t=>element(t.label)), img = element('')
const page = Object.assign(element(''),{
  querySelector:s=>s.includes('img') ? img : heading,querySelectorAll:()=>rows
})
const window = {}
require('node:vm').runInNewContext(code(),{window,
  document:{head:{append(){}},body:{},createElement:()=>({remove(){}}),
    querySelectorAll:()=>[page],removeEventListener(){}},
  getComputedStyle:()=>({fontSize:'13px'}),
  MutationObserver:class {constructor(cb){mutations=cb} observe(){} disconnect(){}},
  setTimeout(cb){pending=cb;return 1},clearTimeout(){}})
const refresh = () => {mutations([{target:page}]);pending()}
const label = el => el.getAttribute('data-ssc-label')
assert.deepEqual(rows.map(label),['北 - A','南 - B'])
assert.equal(label(heading),a.name)
assert(rows[0].hasAttribute('data-ssc-icon'))
assert(img.hasAttribute('data-ssc-art'))
const before = writes
refresh()
assert.equal(before,writes)
rows[0].textContent = 'changed'
refresh()
assert.equal(label(rows[1]),undefined)
assert(!img.hasAttribute('data-ssc-art'))
rows[0].textContent = x.label
heading.textContent = 'Other'
refresh()
assert.equal(label(rows[0]),undefined)
heading.textContent = a.album
refresh()
assert.equal(label(rows[0]),'北 - A')
window.__ssc()
assert.equal(label(rows[0]),undefined)
run('rollback')
assert.equal(code(),original)
console.log('PASS generated patch, duplicate rows, cleanup, idempotence, rollback')



