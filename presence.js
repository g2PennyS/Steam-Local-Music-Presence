const fs = require('node:fs')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const assert = require('node:assert/strict')

// The adapter owns only its music session. Never clear a game's presence.
class Gate {
  constructor(c) {
    this.c = c
    this.blockedUntil = 0
    this.last = undefined
    this.latched = false
  }
  step(event, track, now, held, send) {
    const game = event.launching === true || event.game === true ||
      this.c.games.some(g => event.processes?.some(n => n.toLowerCase() === g.toLowerCase()))
    if (game) {
      this.blockedUntil = now + this.c.cooldownMs
      if (!this.c.autoResume) this.latched = true
    }
    const online = event.connected === true
    const allow = !held && !game && !this.latched && now >= this.blockedUntil &&
      online && event.launching === false && event.game === false &&
      event.playing === true && event.audible === true && event.enabled === true &&
      Array.isArray(event.processes) && track
    const text = allow ? '♫ ' + track.title + (track.artist ? ' - ' + track.artist : '') : ''
    const key = JSON.stringify([online,text])
    if (this.last !== key) {
      if (!send(text ? {op:'set',text} : {op:'release'})) {
        this.last = undefined
        return false
      }
      this.last = key
    }
    return text
  }
}
function processes() {
  const p = spawnSync(path.join(process.env.SystemRoot,'System32','tasklist.exe'),['/FO','CSV','/NH'],{encoding:'utf8',timeout:3000,maxBuffer:4194304})
  if (p.status !== 0) return null
  const names = [...p.stdout.matchAll(/^"([^"]+)","[0-9]+"/gm)].map(m=>m[1])
  return names.length ? names : null
}
function invoke(file, command) {
  const p = spawnSync(process.execPath,[file],{input:JSON.stringify(command),encoding:'utf8',timeout:3000})
  if (p.status !== 0) return {}
  try { return JSON.parse(p.stdout) || {} } catch { return {} }
}
module.exports = function(action,config,dir,snapshot) {
  const base = path.dirname(path.resolve(config))
  const hold = path.join(base,'.music-hold')
  const ack = hold + '.ack'
  const latch = hold + '.game'
  const exists = fs.existsSync
  if (action === 'hold') {
    const token = require('node:crypto').randomUUID()
    fs.writeFileSync(hold,token)
    for (let i=0;i<100;i++) {
      if (exists(ack) && fs.readFileSync(ack,'utf8') === token)
        return console.log('release acknowledged')
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,100)
    }
    throw Error('hold saved; release unconfirmed, exit status app manually before launch')
  }
  if (action === 'resume') {
    for (const f of [hold,latch]) if (exists(f)) fs.unlinkSync(f)
    return
  }
  const c = JSON.parse(fs.readFileSync(path.join(base,'presence.json'),'utf8').replace(/^\uFEFF/,''))
  assert(Array.isArray(c.games) && c.games.every(n=>typeof n === 'string' && n) &&
    typeof c.autoResume === 'boolean' && Number.isInteger(c.cooldownMs) && c.cooldownMs >= 1000,'invalid policy')
  const adapter = path.join(base,'adapter.js')
  const gate = new Gate(c)
  const send = cmd => invoke(adapter,cmd).ok === true
  function tick() {
    let track = null
    try { track = snapshot() } catch {}
    const e = invoke(adapter,{op:'sample'})
    const event = {...e, processes:c.games.length ? processes() : []}
    gate.latched = exists(latch)
    const token = exists(hold) && fs.readFileSync(hold,'utf8')
    const result = gate.step(event,track,Date.now(),exists(hold),
      action === 'status' ? () => true : send)
    if (action === 'status') return console.log(result)
    if (gate.latched && !exists(latch)) fs.writeFileSync(latch,'game')
    if (result === false) console.error('adapter did not acknowledge')
    if (token && result === '' && gate.token !== token && send({op:'release'})) {
      fs.writeFileSync(ack,token)
      gate.token = token
    }
  }
  if (action === 'status') return tick()
  assert(dir && exists(adapter),'queue directory and trusted adapter.js required')
  const lock = path.join(base,'.music-watch')
  fs.mkdirSync(lock)
  function stop() {
    if (!send({op:'release'})) console.error('release unconfirmed')
    fs.rmdirSync(lock)
  }
  process.on('exit',stop)
  process.on('SIGINT',()=>process.exit())
  process.on('SIGTERM',()=>process.exit())
  tick()
  setInterval(tick,750)
}
module.exports.Gate = Gate

module.exports.processes = processes
