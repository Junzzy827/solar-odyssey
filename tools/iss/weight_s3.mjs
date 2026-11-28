// 段階 3：重さを測る（本番のビルドを vite preview で出して）。
//   node tools/iss/weight_s3.mjs [--phone] [--out DIR] [--url http://localhost:5201/]
// はじめの部屋のダウンロード … 段階 2 と同じ数え方（ISS を開いてから、デスティニーが見えるまで。ほかの場面の先読みは数えない）。
//   そのあと 15 秒に読んだもの（遊びの係・集める物・画面の分）は firstAfter に分けて出す（はじめの部屋に入っていないことの確かめ）
// 遊びのあいだ … 遊びごとに、その場で始めて（__sv.iss.activity(id, { now: true })）、テクスチャのメモリ（部屋の絵＋光の絵＋窓の地球）と描画の数
// 集める物 … 集める物のチャンク（itemMeshes・collectibles）の大きさと、作ったテクスチャ（キャンバス）の大きさ
import { chromium, devices } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d)
const phone = args.includes('--phone')
const out = opt('--out', '/tmp/iss-weight')
const url = opt('--url', 'http://localhost:5201/')
mkdirSync(out, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext(phone ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } })
await ctx.addInitScript(() => {
  localStorage.setItem('solar-voyager:settings', JSON.stringify({ lang: 'ja', music: false, muted: true }))
})
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
let phase = 'off'
const files = { first: [], after: [], act: [] }
let prefetched = false
page.on('response', async (r) => {
  const u = r.url()
  if (/assets\/WalkView-[^/]*\.js/.test(u)) prefetched = true
  if (phase === 'off' || u.startsWith('blob:')) return
  const at = phase
  try {
    const b = (await r.body()).length
    files[at].push([u.replace(/^.*?\/\/[^/]+\//, ''), b])
  } catch {
    // 本体の無い返事
  }
})
await page.goto(`${url}#debug`)
await page.waitForFunction(() => !document.getElementById('boot') && window.__sv?.iss, null, { timeout: 240000, polling: 500 })
await page.evaluate(() => window.__sv.store.getState().updateSettings({ quality: 'high' }))
for (let i = 0; i < 120 && !prefetched; i++) await sleep(500)
await sleep(2000)
phase = 'first'
const t0 = Date.now()
await page.evaluate(() => window.__sv.iss.open('us_lab'))
await page.waitForFunction(() => window.__sv.iss.loaded().includes('us_lab'), null, { timeout: 240000, polling: 50 })
const loadSec = (Date.now() - t0) / 1000
phase = 'after'
await page.waitForFunction(() => window.__sv.iss.state.getState().phase === 'inside' && window.__sv.iss.debug.loaded, null, { timeout: 240000, polling: 250 })
await sleep(15000)
phase = 'act'
const sum = (l, re) => l.filter(([u]) => !re || re.test(u)).reduce((a, [, b]) => a + b, 0)

const EARTH_MB = (2 * (phone ? 1024 * 512 : 2048 * 1024) * 4 * 4) / 3 / 1e6
const acts = []
for (const id of ['eat', 'treadmill', 'teeth', 'lettuce', 'sleep', 'earth']) {
  await page.evaluate((id) => window.__sv.iss.activity(id, { now: true }), id)
  const started = await page
    .waitForFunction((id) => window.__sv.iss.state.getState().activity === id, id, { timeout: 180000, polling: 250 })
    .then(() => true)
    .catch(() => false)
  if (!started) {
    const st = await page.evaluate(() => ({ module: window.__sv.iss.state.getState().module, loaded: window.__sv.iss.loaded(), loading: window.__sv.iss.state.getState().actLoading }))
    console.log('did not start', id, JSON.stringify(st))
    acts.push({ id, error: 'did not start', ...st })
    continue
  }
  await sleep(800)
  await page.waitForFunction(() => window.__sv.iss.debug.settled, null, { timeout: 300000, polling: 300 }).catch(() => console.log('not settled', id))
  await sleep(2500)
  const f = await page.evaluate(() => ({ ...window.__sv.iss.debug.frame, module: window.__sv.iss.state.getState().module, loaded: window.__sv.iss.loaded(), texMB: window.__sv.iss.texMemory() / 1e6 }))
  const e = f.loaded.some((m) => m === 'cupola' || m === 'us_lab' || m === 'jpm') ? EARTH_MB : 0
  acts.push({ id, ...f, earthMB: e, totalMB: +(f.texMB + e).toFixed(1) })
  console.log('act', JSON.stringify(acts[acts.length - 1]))
  await page.screenshot({ path: join(out, `w3-${phone ? 'phone' : 'pc'}-${id}.jpg`), type: 'jpeg', quality: 80, timeout: 180000 })
  await page.evaluate(() => window.__sv.iss.stopActivity())
  await page.waitForFunction(() => !window.__sv.iss.state.getState().activity, null, { timeout: 30000, polling: 250 })
}
const chunk = (re) => [...files.first, ...files.after, ...files.act].filter(([u]) => re.test(u)).map(([u, b]) => [u.replace(/^.*assets\//, ''), b])
const report = {
  device: phone ? 'phone 390x844' : 'pc 1280x720',
  loadSec,
  firstRoomMB: {
    total: sum(files.first) / 1e6,
    iss: sum(files.first, /models\/iss\//) / 1e6,
    code: sum(files.first, /(^|\/)assets\//) / 1e6,
    files: files.first.length,
  },
  firstAfter: files.after.map(([u, b]) => [u.replace(/^.*assets\//, 'assets/'), b]).filter(([u]) => u.startsWith('assets/')),
  dayChunks: chunk(/(host|collectibles|itemMeshes|DayPanels|act[A-Z][a-zA-Z]*|dayActions)-[^/]*\.(js|css)$/),
  acts,
  maxActTexMB: Math.max(...acts.filter((a) => !a.error).map((a) => a.totalMB)),
  maxActCalls: Math.max(...acts.filter((a) => !a.error).map((a) => a.calls)),
  errors,
  firstFiles: files.first,
}
writeFileSync(join(out, `weight-s3-${phone ? 'phone' : 'pc'}.json`), JSON.stringify(report, null, 1))
console.log(JSON.stringify({ ...report, firstFiles: undefined }, null, 1))
await browser.close()
