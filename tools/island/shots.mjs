// 島の町（?island=sample）の確認画像。node tools/island/shots.mjs <outDir> [cut,cut,...] [phone]
// 固定カメラのカットを順に撮る。参照（refs/）と並べるときは tools/island/compare.py
import { chromium, devices } from 'playwright'
import fs from 'fs'
const [out, cutsArg, phone] = process.argv.slice(2)
const cuts = (cutsArg ?? 'lighthouse,bay,town,park').split(',').map((c) => c.trim())
fs.mkdirSync(out, { recursive: true })
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await b.newContext(phone ? { ...devices['iPhone 13'], viewport: { width: 844, height: 390 }, isLandscape: true } : { viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) } })
await ctx.addInitScript(() => {
  try {
    localStorage.setItem('solar-voyager:settings', JSON.stringify({ lang: 'ja', music: false, muted: true, quality: 'high' }))
    localStorage.setItem('solar-voyager:start-mode', JSON.stringify('free'))
    localStorage.setItem('solar-voyager:new-content-seen', JSON.stringify(['apollo17']))
  } catch {}
})
const p = await ctx.newPage()
p.setDefaultTimeout(240000)
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 300)) })
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 300)))
const url = process.env.URL ?? 'http://127.0.0.1:5173/'
await p.goto(`${url}?island=sample&cut=${cuts[0].startsWith('pose:') ? 'lighthouse' : cuts[0]}${process.env.UI === 'on' ? '' : '&ui=off'}${process.env.Q ?? ''}#debug`)
await p.waitForFunction(() => !!window.__island, null, { timeout: 240000 })
if (process.env.UI !== 'on') await p.addStyleTag({ content: '.clean-screen-button{display:none!important}' })
try { await p.evaluate(() => window.__sv?.store?.getState().updateSettings({ quality: 'high' })) } catch {}
for (const c of cuts) {
  if (c.startsWith('pose:')) {
    // pose:x,y,z,tx,ty,tz（確認用の自由なカメラ）
    await p.evaluate((v) => { window.__island.look.pose = v }, c.slice(5).split('/').map(Number))
  } else {
    await p.evaluate((c) => { window.__island.look.pose = null; window.__island.cut(c) }, c)
  }
  await p.waitForTimeout(Number(process.env.SETTLE ?? 12) * 1000)
  await p.screenshot({ path: `${out}/${c.startsWith('pose:') ? 'pose' + cuts.indexOf(c) : c}.png`, timeout: 240000 })
  console.log('shot', c)
}
await b.close()
