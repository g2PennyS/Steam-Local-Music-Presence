// Synthetic adapter. No Steam access. Run only in a sandbox with synthetic inputs.
const fs = require('node:fs')
const path = require('node:path')
const cmd = JSON.parse(fs.readFileSync(0,'utf8'))
if (cmd.op === 'sample') console.log(fs.readFileSync(path.join(__dirname,'event.json'),'utf8'))
else {
  fs.appendFileSync(path.join(__dirname,'events.jsonl'),JSON.stringify(cmd)+'\n')
  console.log('{"ok":true}')
}
