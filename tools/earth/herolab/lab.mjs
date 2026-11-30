import { chromium } from 'playwright'
import fs from 'fs'
const out = process.argv[2]
fs.mkdirSync(out, { recursive: true })
const list = JSON.parse(process.argv[3])
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage()
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 300)))
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 200)) })
await p.goto('http://127.0.0.1:5173/tools/earth/herolab/lab.html')
await p.waitForFunction(() => window.shoot, null, { timeout: 120000 })
for (const [file, name, opt] of list) {
  const s = await p.evaluate(([n, o]) => window.shoot(n, o), [name, opt])
  fs.writeFileSync(`${out}/${file}.jpg`, Buffer.from(s.img.split(',')[1], 'base64'))
  console.log(file, s.shapes, s.size.map((v) => v.toFixed(0)).join(','))
}
await b.close()
