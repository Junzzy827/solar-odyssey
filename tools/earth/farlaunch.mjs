// 打ち上げを決まった時刻で撮る（時計を止めて、点火から T 秒の絵）。node tools/earth/farlaunch.mjs <out> T1 T2 ...（環境 X Z P：立つ所とカメラの上下）
import { chromium } from 'playwright'
import fs from 'fs'
const [out, ...ts] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } })
await ctx.addInitScript(() => {
  try {
    localStorage.setItem('solar-voyager:settings', JSON.stringify({ lang: 'ja', music: false, muted: true, quality: 'high' }))
    localStorage.setItem('solar-voyager:start-mode', JSON.stringify('free'))
    localStorage.setItem('solar-voyager:new-content-seen', JSON.stringify(['apollo17']))
  } catch {}
  const o = performance.now.bind(performance)
  let shift = 0
  let pin = null
  performance.now = () => (pin !== null ? pin : o() + shift)
  window.__shift = (s) => (shift += s * 1000)
  window.__pin = (s) => (pin = s === null ? null : s * 1000)
  window.__real = () => o() / 1000
  window.__yawOff = 0.13
})
const p = await ctx.newPage()
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 300)))
await p.goto(`http://127.0.0.1:5173/?earth=sample${process.env.Q ?? ''}#debug`)
await p.waitForSelector('.earth-hero-list button', { timeout: 180000 })
await p.click('.earth-hero-list button:nth-child(2)')
await p.waitForFunction(() => window.__sv.earth.state.getState().peopleReady, null, { timeout: 180000 })
await p.evaluate(() => window.__sv.store.getState().updateSettings({ quality: 'high' }))
const [x, z] = [Number(process.env.X ?? 0), Number(process.env.Z ?? 34)]
await p.evaluate(([x, z, pp]) => window.__sv.earth.tp(x, z, Math.atan2(3398 + x, 4945 + z) + (Number(window.__yawOff) || 0), pp, 6), [x, z, Number(process.env.P ?? -0.25)])
const base = await p.evaluate(() => window.__real())
await p.evaluate((b) => window.__pin(b), base)
await p.evaluate(() => window.__sv.earth.launch(0, false))
await p.waitForTimeout(4000)
const ign = (await p.evaluate(async () => await window.__sv.earth.launch())).ignite
for (const T of ts.map(Number)) {
  // 2 回目の時刻で絵を進め（1 回目は前の時刻の残り）、そのあと撮る
  await p.evaluate((v) => window.__pin(v), ign + T - 0.01)
  await p.waitForTimeout(2500)
  await p.evaluate((v) => window.__pin(v), ign + T)
  await p.waitForTimeout(2500)
  await p.screenshot({ path: `${out}/t${T}.png` })
  console.log(T, JSON.stringify(await p.evaluate(async () => { const l = await window.__sv.earth.launch(); return [l.t, l.h, l.rumble] })))
}
await b.close()
