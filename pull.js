const fs = require('node:fs')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const {processes} = require('./presence')

// For command-output consumers only. Empty output cannot close a status app.
module.exports = function(config,snapshot) {
  const dir = path.dirname(path.resolve(config))
  const hold = path.join(dir,'.music-hold')
  const game = hold + '.game'
  const c = JSON.parse(fs.readFileSync(path.join(dir,'presence.json'),'utf8').replace(/^\uFEFF/,''))
  if (fs.existsSync(hold) || !c.games.length || !Array.isArray(c.games)) return
  const names = processes()
  if (!names) return
  if (c.games.some(g=>names.some(n=>n.toLowerCase()===g.toLowerCase()))) {
    fs.writeFileSync(game,'manual resume required')
    return
  }
  if (fs.existsSync(game)) return
  const first = snapshot()
  if (!first) return
  const probe = path.join(dir,'SteamAudioProbe.exe')
  for (let i=0;i<3;i++) {
    const p = spawnSync(probe,[],{encoding:'utf8',timeout:1000})
    if (p.status !== 0) return
    if (p.stdout.split(/\r?\n/).some(line=>{
      const m = /^steam 1 ([0-9.eE+-]+)$/.exec(line)
      return m && Number(m[1]) > 0.0001
    })) {
      if (fs.existsSync(hold) || fs.existsSync(game) ||
          JSON.stringify(first)!==JSON.stringify(snapshot())) return
      return '♫ ' + first.title + (first.artist ? ' - '+first.artist : '')
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,100)
  }
}
