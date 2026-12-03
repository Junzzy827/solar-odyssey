// 地球の町の確認画像。QUALITY=high で画質を固定（自動だと、遅い確認用の機械では粗くなる）。node tools/earth/shots.mjs <outDir> '<JSON list>' [phone]
// list: [{ name, at?: 'street'|'museum', tp?: [x, z, yaw, pitch, dist], wait?: secs, js?: '...' }]
import { chromium, devices } from 'playwright'
import fs from 'fs'
const [out, listJson, phone] = process.argv.slice(2)
const list = JSON.parse(listJson)
fs.mkdirSync(out, { recursive: true })
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await b.newContext(phone === 'portrait' ? { ...devices['iPhone 13'] } : phone ? { ...devices['iPhone 13'], viewport: { width: 844, height: 390 }, isLandscape: true } : { viewport: { width: 1280, height: 720 } })
await ctx.addInitScript((q) => {
  try {
    localStorage.setItem('solar-voyager:settings', JSON.stringify({ lang: 'ja', music: false, muted: true, ...(q ? { quality: q } : {}) }))
    localStorage.setItem('solar-voyager:start-mode', JSON.stringify('free'))
    localStorage.setItem('solar-voyager:new-content-seen', JSON.stringify(['apollo17']))
  } catch {}
}, process.env.QUALITY ?? '')
const p = await ctx.newPage()
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 300)) })
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 300)))
const url = process.env.URL ?? 'http://127.0.0.1:5173/'
const first = list[0]?.at ?? 'street'
await p.goto(`${url}?earth=sample${first === "museum" ? "&at=museum" : ""}${process.env.Q ?? ""}#debug`)
await p.waitForFunction(() => window.__sv?.earth?.state.getState().phase === 'town', null, { timeout: 120000 })
// 主人公（HERO=0〜3。HERO=pick なら選ぶ画面のまま）
if (process.env.HERO !== 'pick') await p.evaluate((h) => window.__sv.earth.hero(h), Number(process.env.HERO ?? 0))
await p.waitForFunction(() => window.__sv.earth.state.getState().peopleReady, null, { timeout: 300000 })
await p.waitForTimeout(Number(process.env.SETTLE ?? 3) * 1000)
for (const s of list) {
  if (s.tp) await p.evaluate((t) => window.__sv.earth.tp(...t), s.tp)
  if (s.js) await p.evaluate(s.js)
  await p.waitForTimeout((s.wait ?? 2.5) * 1000)
  await p.screenshot({ path: `${out}/${s.name}.png` })
  console.log('shot', s.name, JSON.stringify(await p.evaluate(() => { const st = window.__sv.earth.state.getState(); return { near: st.near, inside: st.inside, talk: st.talk, card: st.card, goal: st.goal, riding: st.riding } })))
}
await b.close()
