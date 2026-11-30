// 地球の町のはじまり（主人公を選ぶ → 秒読み → 打ち上げ → 近所の子）を、そのままの流れで撮る。
// node tools/earth/open.mjs <outDir> [phone|portrait]
import { chromium, devices } from 'playwright'
import fs from 'fs'
const [out, mode] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await b.newContext(
  mode === 'phone' ? { ...devices['iPhone 13'], viewport: { width: 844, height: 390 }, isLandscape: true } : mode === 'portrait' ? { ...devices['iPhone 13'] } : { viewport: { width: 1280, height: 720 } },
)
await ctx.addInitScript(() => {
  try {
    localStorage.setItem('solar-voyager:settings', JSON.stringify({ lang: 'ja', music: false, muted: true, quality: 'low' }))
    localStorage.setItem('solar-voyager:start-mode', JSON.stringify('free'))
    localStorage.setItem('solar-voyager:new-content-seen', JSON.stringify(['apollo17']))
  } catch {}
})
const p = await ctx.newPage()
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 300)) })
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 300)))
await p.goto(`${process.env.URL ?? 'http://127.0.0.1:5173/'}?earth=sample#debug`)
await p.waitForSelector('.earth-hero-list button', { timeout: 180000 })
await p.waitForTimeout(1500)
await p.screenshot({ path: `${out}/0-pick.png` })
await p.click(`.earth-hero-list button:nth-child(${Number(process.env.HERO ?? 1) + 1})`)
await p.waitForFunction(() => window.__sv.earth.state.getState().peopleReady, null, { timeout: 180000 })
// 人を読み終えてから、あらためて秒読み（遅い機械では、読み込みのあいだに 1 回目が終わってしまう）
await p.evaluate(() => window.__sv.earth.launch(7, true))
let n = 1
for (const [name, wait] of [['wait', 1.5], ['count', 3], ['ignite', 3.5], ['liftoff', 3], ['up', 4], ['high', 5], ['kid', 5], ['after', 12]]) {
  await p.waitForTimeout(wait * 1000)
  await p.screenshot({ path: `${out}/${n++}-${name}.png` })
  console.log(name, JSON.stringify(await p.evaluate(() => window.__sv.earth.launch())).slice(0, 160))
}
await b.close()
