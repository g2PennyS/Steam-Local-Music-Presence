const fs = require('node:fs')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const {createHash,randomUUID} = require('node:crypto')
const assert = require('node:assert/strict')

function hash(file) {
  assert(fs.lstatSync(file).isFile(),'regular file required')
  const h = createHash('sha256')
  const buf = Buffer.alloc(1024*1024)
  const fd = fs.openSync(file,'r')
  try {
    let n
    while ((n = fs.readSync(fd,buf)) > 0) h.update(buf.subarray(0,n))
  } finally { fs.closeSync(fd) }
  return h.digest('hex')
}

function probe(file) {
  const p = spawnSync(process.env.FFPROBE || 'ffprobe', [
    '-v','error','-protocol_whitelist','file','-format_whitelist','mp3,wav,flac,ogg,mov',
    '-select_streams','a:0','-show_entries','stream=codec_name:format=format_name,duration',
    '-of','json',file], {encoding:'utf8',timeout:30000})
  assert(p.status === 0,'ffprobe failed, check file and FFPROBE')
  const {streams,format} = JSON.parse(p.stdout)
  const kind = format.format_name.split(',')[0]
  const ext = path.extname(file).slice(1).toLowerCase()
  assert(kind === (ext === 'm4a' ? 'mov' : ext) && streams[0]?.codec_name,'container mismatch')
  const seconds = Number(format.duration)
  assert(Number.isFinite(seconds) && seconds > 0,'duration unavailable')
  return {codec:streams[0].codec_name,seconds}
}

module.exports = function(action,data,config,dir) {
  assert(dir,'supply the soundtrack parent directory')
  const root = fs.realpathSync(dir)
  const vault = path.join(__dirname,'backup')
  const journal = path.join(vault,'plan.json')
  const restoring = ['restore','undo'].includes(action)
  const commit = ['apply','undo'].includes(action)
  const rows = []
  if (restoring) assert(fs.lstatSync(vault).isDirectory(),'unsafe backup')
  const saved = restoring && JSON.parse(fs.readFileSync(journal,'utf8'))
  for (const a of data) for (const t of a.tracks) {
    if (!t.source) continue
    const folder = path.join(root,a.folder)
    assert(fs.lstatSync(folder).isDirectory(),'linked album')
    const target = path.join(folder,t.file)
    const before = hash(target)
    const i = rows.length
    const copy = path.join(vault,String(i))
    const source = restoring ? copy : path.resolve(path.dirname(config),t.source)
    const after = hash(source)
    if (restoring) {
      const rec = saved[i]
      assert(rec?.target === target && rec.before === after &&
        (rec.after === before || before === after),'backup or destination changed')
    } else {
      const old = probe(target), next = probe(source)
      assert(next.codec === old.codec,'codec mismatch')
      const short = next.seconds <= 90 || next.seconds < old.seconds * 0.5
      console.log(a.folder,t.file,old.seconds,'->',next.seconds,next.codec,short ? 'WARNING possible preview' : '')
      if (short && commit) assert(process.argv.includes('--allow-short'),'review preview warning')
    }
    rows.push({source,target,copy,before,after})
  }
  assert(rows.length && (!restoring || rows.length === saved.length),'slot set mismatch')
  if (!commit) return console.log('preview only', rows.map(r=>path.basename(r.target)))
  assert(process.argv.includes('--confirm'),'requires --confirm')
  if (!restoring) {
    fs.mkdirSync(vault)
    for (const r of rows) {
      fs.copyFileSync(r.target,r.copy,fs.constants.COPYFILE_EXCL)
      assert(hash(r.copy) === r.before,'backup failed')
    }
    fs.writeFileSync(journal,JSON.stringify(rows.map(({target,before,after})=>({target,before,after}))),{flag:'wx'})
  }
  for (const r of rows) {
    if (r.before === r.after) continue
    const tmp = r.target + '.' + randomUUID()
    fs.copyFileSync(r.source,tmp,fs.constants.COPYFILE_EXCL)
    assert(hash(tmp) === r.after && hash(r.target) === r.before,'file changed during copy')
    fs.renameSync(tmp,r.target)
    assert(hash(r.target) === r.after,'verification failed')
  }
  console.log('verified',rows.length)
}
