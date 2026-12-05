// 主人公の絵を作る：node tools/earth/portraits.mjs（先に npx vite --host 127.0.0.1 --port 5173）
import { chromium } from 'playwright'
import fs from 'fs'
const out = new URL('../../public/earth/', import.meta.url).pathname
fs.mkdirSync(out, { recursive: true })
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage()
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 300)) })
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 300)))
await p.goto('http://127.0.0.1:5173/tools/earth/portraits.html')
await p.waitForFunction(() => window.shoot, null, { timeout: 120000 })
// 選べる主人公（はじめの 2 人）だけ
for (let i = 0; i < 2; i++) {
  const d = await p.evaluate((i) => window.shoot(i), i)
  fs.writeFileSync(`${out}hero-${i}.webp`, Buffer.from(d.split(',')[1], 'base64'))
  // 会話欄の顔のアップ
  const f = await p.evaluate((i) => window.shoot(i, true), i)
  fs.writeFileSync(`${out}hero-face-${i}.webp`, Buffer.from(f.split(',')[1], 'base64'))
  console.log('ok', i)
}
await b.close()
