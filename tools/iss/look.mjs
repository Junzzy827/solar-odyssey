// 段階 3：決めた場所・向きから、アプリの中を撮る（遊びや小物を置く場所さがし・確かめ用）。
//   npx vite preview --port 5201 --strictPort &   （npm run build のあと）
//   node tools/iss/look.mjs --mod node3 --views '[["a",-3,0,-0.2,1.57,0]]' [--out DIR] [--phone] [--hud] [--js "..."]
// views：[名前, x, y, z, yaw, pitch]（three の座標 m。yaw 0 で前 −Z、π/2 で左舷 −X を見る）
// --js：撮る前にページで動かす式（__sv.iss.activity('eat') など）。--wait：その式が true になるまで待つ
import { chromium, devices } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d)
const phone = args.includes('--phone')
const out = opt('--out', '/tmp/iss-look')
const url = opt('--url', 'http://localhost:5201/')
const mod = opt('--mod', 'us_lab')
const views = JSON.parse(opt('--views', '[]'))
const js = opt('--js', '')
const wait = opt('--wait', '')
const hud = args.includes('--hud')
const settle = Number(opt('--settle', '1500'))
mkdirSync(out, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext(phone ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } })
await ctx.addInitScript((lang) => {
  localStorage.setItem('solar-voyager:settings', JSON.stringify({ lang, music: false, muted: true }))
}, opt('--lang', 'ja'))
const page = await ctx.newPage()
page.on('pageerror', (e) => console.log('pageerror', e.message))
page.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 300)))
await page.goto(`${url}#debug&iss=sample&mod=${mod}`)
await page.waitForFunction(() => !document.getElementById('boot') && window.__sv?.iss, null, { timeout: 240000, polling: 500 })
await page.evaluate(() => window.__sv.store.getState().updateSettings({ quality: 'high' }))
await page.waitForFunction(() => window.__sv.iss.state.getState().phase === 'inside', null, { timeout: 300000, polling: 500 })
if (!hud) await page.addStyleTag({ content: '.iss-hud { display: none !important; }' })
const frames2 = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(0)))))
for (const [name, x, y, z, yaw, pitch] of views) {
  await page.evaluate((p) => (window.__sv.iss.debug.goto = p), [x, y, z, yaw, pitch])
  await frames2()
  await sleep(400)
  await page.waitForFunction(() => window.__sv.iss.debug.settled, null, { timeout: 240000, polling: 200 }).catch(() => console.log('not settled', name))
  if (js) await page.evaluate(js)
  if (wait) await page.waitForFunction(wait, null, { timeout: 240000, polling: 250 }).catch(() => console.log('wait timed out', name))
  await sleep(settle)
  await frames2()
  const file = join(out, `${name}.jpg`)
  await page.screenshot({ path: file, type: 'jpeg', quality: 85, timeout: 180000 })
  const info = await page.evaluate(() => ({ m: window.__sv.iss.state.getState().module, l: window.__sv.iss.loaded().join(','), f: window.__sv.iss.debug.frame }))
  console.log('shot', file, JSON.stringify(info))
}
await browser.close()
