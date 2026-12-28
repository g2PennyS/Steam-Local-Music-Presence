'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {randomUUID} = require('node:crypto')
const [action = 'check', config = 'example.json', dir] = process.argv.slice(2)
const out = path.join(__dirname, 'stage')
const js = path.join(out, 'libraryroot.custom.js')
const prior = path.join(__dirname, 'previous.js')
const manifest = JSON.stringify({
  name:'Steam Local Music & Presence', author:'SSC contributors', version:'0.1.0-rc.1',
  description:'Local soundtrack display overrides',
  Patches:[{MatchRegexString:'^Steam$', TargetJs:path.basename(js)}]
}, null, 2)
function requireOk(ok, reason) {
  if (!ok) throw Error(reason)
}
function read(file) {
  return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
}
function write(file, data) {
  const tmp = file + '.' + randomUUID()
  fs.writeFileSync(tmp, data, {flag:'wx'})
  fs.renameSync(tmp, file)
}
function fields(obj, required, optional = []) {
  requireOk(obj && typeof obj === 'object' && !Array.isArray(obj), 'expected object')
  for (const k of Object.keys(obj))
    requireOk([...required, ...optional].includes(k), 'unknown field')
  for (const k of [...required, ...optional.filter(k => Object.hasOwn(obj,k))]) {
    const v = obj[k]
    requireOk(typeof v === 'string' && v.trim() && v.length <= 255 &&
      !/[\x00-\x1f]/.test(v), 'invalid ' + k)
  }
}
function leaf(s) {
  requireOk(!/[\\/:*?"<>|]|[. ]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s), 'unsafe filename')
}
function unique(set, k) {
  requireOk(!set.has(k), 'ambiguous album or file')
  set.add(k)
}
function load() {
  const data = JSON.parse(read(config))
  const names = new Set(), files = new Set()
  requireOk(Array.isArray(data) && data.length, 'empty config')
  for (const entry of data) {
    const {tracks,...a} = entry
    fields(a, ['album','folder'], ['name','cover'])
    leaf(a.folder)
    unique(names, a.album.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase())
    requireOk(Array.isArray(tracks) && tracks.length, 'empty tracks')
    for (const t of tracks) {
      fields(t, ['label','file','title'], ['artist','source','cover'])
      leaf(t.file)
      unique(files, (a.folder + '/' + t.file).toLowerCase())
      if (t.source) {
        leaf(t.source)
        requireOk(/\.(mp3|flac|wav|ogg|m4a)$/i.test(t.source) &&
          path.extname(t.source).toLowerCase() === path.extname(t.file).toLowerCase(), 'format mismatch')
      }
    }
    for (const item of [entry, ...tracks]) if (item.cover) {
      leaf(item.cover)
      const file = path.resolve(path.dirname(config), item.cover)
      const stat = fs.lstatSync(file)
      requireOk(stat.isFile() && stat.size <= 1000000, 'invalid cover size or link')
      const bytes = fs.readFileSync(file)
      const type = bytes.subarray(0,8).toString('hex') === '89504e470d0a1a0a' ? 'png'
        : bytes.subarray(0,3).toString('hex') === 'ffd8ff' ? 'jpeg' : null
      requireOk(type, 'expected PNG or JPEG')
      item.cover = 'data:image/' + type + ';base64,' + bytes.toString('base64')
    }
  }
  return data
}
function snapshot(data) {
  requireOk(dir, 'queue directory required')
  const sample = () => ['queueinfo.vdf','queue.m3u8'].map(f => read(path.join(dir,f)))
  const [info,list] = sample()
  const [again,other] = sample()
  const indices = [...info.matchAll(/"CurrentEntry"\s+"(\d+)"/g)]
  if (info !== again || list !== other || indices.length !== 1) return null
  const paths = list.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#'))
  const item = paths[Number(indices[0][1])]
  if (!item) return null
  const id = item.replaceAll('\\','/').split('/').slice(-2).join('/').toLowerCase()
  for (const a of data) {
    const t = a.tracks.find(t => (a.folder + '/' + t.file).toLowerCase() === id)
    if (t) return {state:'selected', album:a.name || a.album, title:t.title, artist:t.artist || ''}
  }
  return null
}
function main() {
  if (['hold','resume'].includes(action)) return require('./presence')(action,config)
  if (action === 'rollback') {
    requireOk(fs.lstatSync(out).isDirectory() && read(path.join(out,'skin.json')) === manifest, 'unexpected stage')
    write(js, read(prior))
    return
  }
  const data = load()
  if (['plan','apply','restore','undo'].includes(action))
    return require('./audio')(action,data,config,dir)
  if (['status','watch','hold','resume'].includes(action))
    return require('./presence')(action,config,dir,() => snapshot(data))
  if (action === 'check') return console.log('OK', data.length)
  if (action === 'pull') {
    try {
      const text = require('./pull')(config,() => snapshot(data))
      if (text) console.log(text)
    } catch {}
    return
  }
  if (action === 'queue') return console.log(JSON.stringify(snapshot(data)))
  if (action === 'prepare') {
    const pairs = data.flatMap(a => a.tracks.filter(t => t.source).map(t => {
      const source = path.resolve(path.dirname(config), t.source)
      requireOk(fs.lstatSync(source).isFile(), 'expected regular audio file')
      return {source, folder:a.folder, file:t.file}
    }))
    requireOk(pairs.length, 'no sources')
    const dest = fs.mkdtempSync(path.join(__dirname,'prepared-'))
    for (const p of pairs) {
      const folder = path.join(dest,p.folder)
      if (!fs.existsSync(folder)) fs.mkdirSync(folder)
      fs.copyFileSync(p.source,path.join(folder,p.file),fs.constants.COPYFILE_EXCL)
    }
    return console.log(path.basename(dest))
  }
  requireOk(action === 'build', 'use check, build, rollback, prepare or queue')
  const display = data.map(({album,name,cover,tracks}) => ({
    album,name,cover,tracks:tracks.map(({label,title,artist,cover}) => ({label,title,artist,cover}))
  }))
  const code = ';(' + read(path.join(__dirname,'theme.js')) + ')(' + JSON.stringify(display) + ');\n'
  const skin = path.join(out,'skin.json')
  if (!fs.existsSync(out)) fs.mkdirSync(out)
  requireOk(fs.lstatSync(out).isDirectory(), 'unexpected stage')
  if (fs.existsSync(skin)) requireOk(read(skin) === manifest, 'foreign manifest')
  else {
    requireOk(!fs.readdirSync(out).length, 'stage occupied')
    write(skin, manifest)
  }
  if (fs.existsSync(js)) {
    const old = read(js)
    if (old === code) return
    write(prior, old)
  }
  write(js, code)
}
try { main() } catch (e) {
  console.error(e.code || (e instanceof SyntaxError ? 'invalid JSON' : e.message))
  process.exitCode = 1
}




