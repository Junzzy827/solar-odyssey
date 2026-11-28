// 段階 3：くらしの遊びを、アプリの中で 1 コマずつ撮る（場面の時計 issDebug.clock を止めて、決まった分だけ進める）。
//   npm run build && npx vite preview --port 5201 --strictPort &
//   node tools/iss/act.mjs --act eat --mod node1 --shots 2,6,10 [--phone] [--out DIR] [--name s3-eat]
//   node tools/iss/act.mjs --act eat --mod node1 --frames 18 --fps 30 --out DIR   （DIR/f0001.jpg … → ffmpeg で動画に）
// --act：遊びの id（__sv.iss.activity(id, { now: true, auto: true })。「none」なら遊びを始めない）
// --before：始める前にページで動かす式。--at：始める前の場所 [x,y,z,yaw,pitch]（JSON）
// --shots：撮る場面の時刻（秒、遊びを始めてから）。--frames：その秒数ぶん、全部のコマを撮る
// --step：コマごとにページで動かす式（引数 t：遊びを始めてからの秒）。--nohud：画面の文字を消す
import { chromium, devices } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d)
const phone = args.includes('--phone')
const out = opt('--out', '/tmp/iss-act')
const url = opt('--url', 'http://localhost:5201/')
const mod = opt('--mod', 'node1')
const act = opt('--act', 'eat')
const name = opt('--name', `s3-${act}`)
const fps = Number(opt('--fps', '30'))
const frames = Number(opt('--frames', '0'))
const shots = opt('--shots', '')
  .split(',')
  .filter(Boolean)
  .map(Number)
const before = opt('--before', '')
const stepJs = opt('--step', '')
const at = opt('--at', '')
mkdirSync(out, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext(
  phone ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } },
)
await ctx.addInitScript((lang) => {
  localStorage.setItem('solar-voyager:settings', JSON.stringify({ lang, music: false, muted: true }))
}, opt('--lang', 'ja'))
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.log('pageerror', e.message)
})
page.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 300)))
await page.goto(`${url}#debug&iss=sample&mod=${mod}`)
await page.waitForFunction(() => !document.getElementById('boot') && window.__sv?.iss, null, { timeout: 240000, polling: 500 })
await page.evaluate((q) => window.__sv.store.getState().updateSettings({ quality: q }), phone ? 'low' : 'high')
await page.waitForFunction(() => window.__sv.iss.state.getState().phase === 'inside', null, { timeout: 300000, polling: 500 })
if (args.includes('--nohud')) await page.addStyleTag({ content: '.iss-hud { display: none !important; }' })
// 印やヒントのアニメ（CSS）は止めない。場面の時計だけ止める
const frame2 = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(0)))))
if (at) {
  await page.evaluate((p) => (window.__sv.iss.debug.goto = p), JSON.parse(at))
  await frame2()
}
await page.waitForFunction(() => window.__sv.iss.debug.settled, null, { timeout: 240000, polling: 250 }).catch(() => console.log('not settled'))
if (before) await page.evaluate(before)
await sleep(800)
await page.evaluate((dt) => (window.__sv.iss.debug.clock = { dt, step: 0 }), 1 / fps)
if (act !== 'none') {
  await page.evaluate((id) => window.__sv.iss.activity(id, { now: true, auto: true }), act)
  await page.waitForFunction((id) => window.__sv.iss.state.getState().activity === id, act, { timeout: 120000, polling: 100 })
}
// 遊びの部屋の絵がそろうまで（時計は止めたまま）
await sleep(600)
await page.waitForFunction(() => window.__sv.iss.debug.settled, null, { timeout: 240000, polling: 250 }).catch(() => console.log('not settled (act)'))
const step = async (n) => {
  await page.evaluate((k) => (window.__sv.iss.debug.clock.step = k), n)
  await page.waitForFunction(() => window.__sv.iss.debug.clock.step === 0, null, { timeout: 120000, polling: 'raf' })
}
// 動画のコマ（quick）は、時計を進めたコマがもう描かれているので、待たずに撮る（SwiftShader は 1 コマ 1〜2 秒）
const shoot = async (file, quick = false) => {
  if (!quick) await frame2()
  await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 180000 })
}
let t = 0
const total = frames || Math.max(0, ...shots) + 0.01
const n = Math.ceil(total * fps)
let si = 0
const sorted = [...shots].sort((a, b) => a - b)
for (let i = 0; i < n; i++) {
  if (stepJs) await page.evaluate(`(${stepJs})(${t})`)
  await step(1)
  t = (i + 1) / fps
  if (frames) await shoot(join(out, `f${String(i + 1).padStart(4, '0')}.jpg`), true)
  while (si < sorted.length && t >= sorted[si] - 1e-6) {
    const file = join(out, `${name}-${String(sorted[si]).replace('.', '_')}.jpg`)
    await shoot(file)
    const info = await page.evaluate(() => {
      const s = window.__sv.iss.state.getState()
      return { act: s.activity, ui: s.actUi, today: s.today, items: s.items.length, f: window.__sv.iss.debug.frame }
    })
    console.log('shot', file, JSON.stringify(info))
    si++
  }
}
const tex = await page.evaluate(() => window.__sv.iss.texMemory?.())
console.log('done', JSON.stringify({ frames: n, errors: errors.length, tex, frame: await page.evaluate(() => window.__sv.iss.debug.frame) }))
await browser.close()
