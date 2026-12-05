import { create } from 'zustand'
import { useStore } from './store'
import { registerSave, saveSlot } from './save'
import { ui } from '../i18n'

// 地球の町（cratercamper さんの案、junji 2026-11-30「地球の町を優先」）。試しの URL（?earth=sample）だけ。
// 今の地球の小さな通りを歩き、宇宙の博物館に入る。歴史の人（案内役）と話し、展示に近づくと、
// その出来事（アポロ17号・スペースシャトル・ISS）を追体験できる。終わると博物館の、その展示の前にもどる。
// 遠くの発射台では、ときどきロケットが打ち上がる（あとで宇宙飛行士になれることは、まだ知らない）。
// 流れ：none → fadeIn（暗転）→ town（明けて歩く）→ leave（暗転）→ none
// 素案：https://claude.ai/artifact/DTk3a1cAxsctEozZHBQeZR

export type EarthPhase = 'none' | 'fadeIn' | 'town' | 'leave'
/** 博物館の展示（追体験できる出来事） */
export type ExhibitId = 'apollo17' | 'shuttle' | 'iss'
export const EXHIBITS: ExhibitId[] = ['apollo17', 'shuttle', 'iss']
/** ロケットの庭の実物大のロケット */
export type RocketId = 'early' | 'shuttle' | 'saturn' | 'reuse'
/** 話せる人：博物館の学芸員、はじめに声をかけてくる近所の子 */
export type TalkWho = 'guide' | 'kid' | 'astro'
/** 天文台の望遠鏡でさがす天体（宇宙の自由探検の行き先と同じ名前） */
export type SkyId = 'moon' | 'jupiter' | 'saturn'
export const SKY_IDS: SkyId[] = ['moon', 'jupiter', 'saturn']
export type SkyFound = Partial<Record<SkyId, true>>
/** 近くで話せる・見られるもの */
export type EarthNear = TalkWho | ExhibitId | RocketId | 'case' | 'scope' | 'future' | null
/** 未来のコーナーの模型（このアプリの船） */
export type FutureShipId = 'sv01' | 'heron' | 'sorakaze' | 'meguri' | 'amatsu'
/** 手帳のスタンプ：やりとげた展示 → 押した時刻（ms） */
export type Stamps = Partial<Record<ExhibitId, number>>
/** 選べるのは 2 人（junji 2026-11-30「左の女の子と男の子だけ」）。残りの 2 人は近所の子になる */
export const HERO_COUNT = 2

// ---- 記録（主人公、ロケットの庭に着いたか、手帳とスタンプ、展示ケースで見た数） ----
type EarthSave = { hero: number | null; garden: boolean; passport: boolean; stamps: Stamps; caseSeen: number; sky: SkyFound; astro: boolean; voyage: boolean }
const FRESH: EarthSave = { hero: null, garden: false, passport: false, stamps: {}, caseSeen: 0, sky: {}, astro: false, voyage: false }
const slot = saveSlot<EarthSave>('earth-town', FRESH, (v) => {
  const o = v as Partial<EarthSave> | null
  if (!o || typeof o !== 'object') return null
  const hero = typeof o.hero === 'number' && o.hero >= 0 && o.hero < HERO_COUNT ? Math.floor(o.hero) : null
  const stamps: Stamps = {}
  if (o.stamps && typeof o.stamps === 'object') for (const id of EXHIBITS) if (typeof o.stamps[id] === 'number') stamps[id] = o.stamps[id]
  const n = Object.keys(stamps).length
  const sky: SkyFound = {}
  if (o.sky && typeof o.sky === 'object') for (const id of SKY_IDS) if (o.sky[id] === true) sky[id] = true
  return {
    hero,
    garden: o.garden === true,
    passport: o.passport === true || n > 0,
    stamps,
    caseSeen: typeof o.caseSeen === 'number' ? Math.max(0, Math.min(n, Math.floor(o.caseSeen))) : 0,
    sky,
    astro: o.astro === true || Object.keys(sky).length > 0,
    voyage: o.voyage === true,
  }
})
const persist = () => {
  const s = useEarthTown.getState()
  slot.save({ hero: s.hero, garden: s.garden, passport: s.passport, stamps: s.stamps, caseSeen: s.caseSeen, sky: s.sky, astro: s.astro, voyage: s.voyage })
}
registerSave({ name: 'earth-town', label: () => ui().earthTown.saveName })

export const EARTH_FADE = 0.7

const QUERY = typeof location !== 'undefined' ? location.search + location.hash : ''
/** 試しの URL（?earth=sample）。起動したら、すぐ地球の町に入る */
export const EARTH_SAMPLE = /[?&#]earth=sample\b/.test(QUERY)
/** 試しの URL で、はじめの場所を決める（?earth=sample&at=museum）。動作確認・撮影用 */
export const EARTH_START: 'street' | 'museum' = /[?&#]at=museum\b/.test(QUERY) ? 'museum' : 'street'

type EarthState = {
  phase: EarthPhase
  since: number
  /** はじめに立つ所。street：通りの端（博物館が正面）、museum：博物館の中、ex：その展示の前 */
  start: 'street' | 'museum' | 'home' | ExhibitId
  /** 近くにあるもの（ボタンを出す） */
  near: EarthNear
  /** 開いているカード：話（何行目か）と相手、展示の説明 */
  talk: number | null
  who: TalkWho
  card: ExhibitId | null
  /** 博物館の中にいる */
  inside: boolean
  /** 人の模型を読み終えた */
  peopleReady: boolean
  /** 町の絵（建物・地面の画像）を読み終えて、描けるようになった。それまでは表紙の絵を出し、はじめの打ち上げも待つ */
  worldReady: boolean
  /** 主人公の人形が出た（重いロケットの模型は、このあとに読む。回線を主人公にゆずる） */
  heroShown: boolean
  /** 案内役と話したことがある（この起動のあいだ） */
  met: boolean
  /** 遠くのロケットが上がっている（お知らせを出す時刻。0 は出さない） */
  launchNote: number
  /** 主人公（まだ選んでいないときは null：選ぶ画面を出す） */
  hero: number | null
  /** 主人公を選ぶ画面を開いている（あとから変えるとき） */
  picking: boolean
  /** ロケットの庭に着いたことがある */
  garden: boolean
  /** 行き先の印（まだ行っていない所へ案内する） */
  goal: 'garden' | null
  /** キックボードに乗っている */
  riding: boolean
  /** 近所の子が声をかけた時刻（お知らせを出す。0 は出さない） */
  kidNote: number
  /** 宇宙飛行士手帳をもらった */
  passport: boolean
  stamps: Stamps
  /** 展示ケースで見た持ち帰り品の数（スタンプより少なければ、新しい品がある） */
  caseSeen: number
  /** 手帳を開いている */
  book: boolean
  /** 手帳をもらった演出を出している */
  gift: boolean
  /** 帰ってきた演出：スタンプが押された展示 */
  celebrate: ExhibitId | null
  /** 帰ってきたが、スタンプにはまだ足りなかった展示（お知らせを出す） */
  notYet: ExhibitId | null
  /** 展示をさわった回数（段を切りはなす・とびらを開ける・部屋を光らせる） */
  touch: Record<ExhibitId, number>
  /** 天文台：望遠鏡で見つけた天体、天文学者に会ったことがある */
  sky: SkyFound
  astro: boolean
  /** 夜（望遠鏡をのぞくと夜になる。「朝にする」でもどる） */
  night: boolean
  /** 望遠鏡をのぞいている */
  scope: boolean
  /** 望遠鏡のまん中にとらえて、大きく見ている天体 */
  found: SkyId | null
  /** いま見つけたのが、はじめてだった（「見つけた！」を出す） */
  foundNew: boolean
  /** 昼と夜を切りかえる暗転を始めた時刻（0 は暗転していない） */
  dusk: number
  /** 未来のコーナーで、いちばん近い模型（near が 'future' のとき） */
  fship: FutureShipId | null
  /** 自分の船で町から宇宙へ飛び立ったことがある（今日の冒険の最後） */
  voyage: boolean
  /** 搭乗券のカードを出している船（未来のコーナーで船をえらんだ） */
  pass: FutureShipId | null
  /** 旅立ちの場面：始めた時刻（0 は出ていない）と、その船 */
  depart: number
  departShip: FutureShipId | null
  /** おかえりの場面：始めた時刻（0 は出ていない）。船は departShip */
  arrive: number
  /** おかえりの場面を、町がそろうのを待って始める */
  arrivePending: boolean
  /** 宇宙から帰ってきた時刻（町の「WELCOME HOME」の幕と、みんなの「おかえり」。0 は帰ってきていない） */
  homeAt: number
}

export const earthNow = () => performance.now() / 1000

export const useEarthTown = create<EarthState>(() => ({
  phase: 'none',
  since: 0,
  start: EARTH_START,
  near: null,
  talk: null,
  card: null,
  inside: false,
  peopleReady: false,
  worldReady: false,
  heroShown: false,
  met: false,
  launchNote: 0,
  who: 'guide',
  hero: slot.load().hero,
  picking: false,
  garden: slot.load().garden,
  goal: null,
  riding: false,
  kidNote: 0,
  passport: slot.load().passport,
  stamps: slot.load().stamps,
  caseSeen: slot.load().caseSeen,
  book: false,
  gift: false,
  celebrate: null,
  notYet: null,
  touch: { apollo17: 0, shuttle: 0, iss: 0 },
  sky: slot.load().sky,
  astro: slot.load().astro,
  night: false,
  scope: false,
  found: null,
  foundNew: false,
  dusk: 0,
  fship: null,
  voyage: slot.load().voyage,
  pass: null,
  depart: 0,
  departShip: null,
  arrive: 0,
  arrivePending: false,
  homeAt: 0,
}))

/** 主人公を選ぶ（記録する） */
export function chooseHero(hero: number) {
  useEarthTown.setState({ hero, picking: false })
  persist()
}
/** ロケットの庭に着いた（行き先の印を消して、記録する） */
export function reachGarden() {
  const s = useEarthTown.getState()
  if (s.garden && s.goal !== 'garden') return
  useEarthTown.setState({ garden: true, goal: null })
  persist()
}

/** 手帳をもらう（学芸員の話の終わり。まだ持っていないときだけ演出を出す） */
export function givePassport() {
  if (useEarthTown.getState().passport) return
  useEarthTown.setState({ passport: true, gift: true })
  persist()
}
/** スタンプを押す（冒険から帰ってきたとき）。はじめてのときだけ演出を出す */
export function awardStamp(id: ExhibitId) {
  const s = useEarthTown.getState()
  if (s.stamps[id]) return false
  useEarthTown.setState({ passport: true, stamps: { ...s.stamps, [id]: Date.now() }, celebrate: id, gift: false })
  persist()
  return true
}
/** 展示ケースを見た（新しい品の印を消す） */
export function seeCase() {
  const s = useEarthTown.getState()
  const n = stampCount(s.stamps)
  if (s.caseSeen === n) return
  useEarthTown.setState({ caseSeen: n })
  persist()
}
export const stampCount = (stamps: Stamps = useEarthTown.getState().stamps) => EXHIBITS.filter((id) => stamps[id]).length
/** 展示をさわる（回数を進める） */
export const touchExhibit = (id: ExhibitId) => useEarthTown.setState((s) => ({ touch: { ...s.touch, [id]: s.touch[id] + 1 } }))

export const skyCount = (sky: SkyFound = useEarthTown.getState().sky) => SKY_IDS.filter((id) => sky[id]).length

// ---- 天文台：夜にする・望遠鏡をのぞく・天体を見つける ----
/** 昼と夜を切りかえる暗転の長さ（秒。半分で暗くなりきり、そこで切りかえる） */
export const DUSK_FADE = 1.2
/** 昼と夜を切りかえる（暗転のまん中で切りかわる）。then は切りかわったときに呼ぶ */
export function setEarthNight(night: boolean, then?: () => void) {
  const s = useEarthTown.getState()
  if (s.night === night) return then?.()
  if (s.dusk) return
  useEarthTown.setState({ dusk: earthNow() })
  window.setTimeout(() => {
    useEarthTown.setState({ night })
    then?.()
  }, (DUSK_FADE / 2) * 1000)
  window.setTimeout(() => useEarthTown.setState({ dusk: 0 }), DUSK_FADE * 1000)
}
/** 望遠鏡をのぞく（昼なら、夜になるのを待つ） */
export function openScope() {
  const s = useEarthTown.getState()
  if (s.scope || s.phase !== 'town') return
  if (document.pointerLockElement) document.exitPointerLock()
  setEarthNight(true, () => useEarthTown.setState({ scope: true, found: null, foundNew: false, talk: null, card: null, book: false, riding: false }))
}
export const closeScope = () => useEarthTown.setState({ scope: false, found: null, foundNew: false })
/** 天体をまん中にとらえた（はじめてなら記録する） */
export function findSky(id: SkyId) {
  const s = useEarthTown.getState()
  const first = !s.sky[id]
  useEarthTown.setState({ found: id, foundNew: first, ...(first ? { sky: { ...s.sky, [id]: true as const }, astro: true } : {}) })
  if (first) persist()
  if (document.pointerLockElement) document.exitPointerLock()
}
/** 大きく見るのをやめて、さがすのにもどる */
export const releaseSky = () => useEarthTown.setState({ found: null, foundNew: false })
/** 天文学者に会った（記録する） */
export function meetAstro() {
  if (useEarthTown.getState().astro) return
  useEarthTown.setState({ astro: true })
  persist()
}
/** 見つけた天体へ、宇宙船で行く（町を出て、自由探検でその天体を行き先にする） */
export function goToSky(id: SkyId) {
  const s = useStore.getState()
  if (s.mode === 'map') s.setMode('flight')
  useEarthTown.setState({ scope: false, found: null, book: false })
  leaveEarthTown(() => useStore.getState().setTarget(id))
}

export { earthGoal, questDone, QUESTS, type EarthGoal, type QuestId } from './earthGoal'

export const toggleRide = () => {
  earthInput.ride = true
}

/** 町の場面を出している（宇宙の場面は止める） */
export const earthScene = (phase = useEarthTown.getState().phase) => phase === 'town' || phase === 'leave'
export const earthActive = () => useEarthTown.getState().phase !== 'none'

const setPhase = (phase: EarthPhase) => useEarthTown.setState({ phase, since: earthNow() })

/** 展示から出かけた出来事。終わったら町（その展示の前）へもどる（LazyScenes の useEarthReturn が見る） */
export const earthTrip = { from: null as ExhibitId | null, ok: false }

export function openEarthTown(start: EarthState['start'] = EARTH_START) {
  if (useEarthTown.getState().phase !== 'none') return
  // 起動の画面（#boot）が消える前には入らない（宇宙の場面を止めると、起動の画面が消えなくなる）
  if (typeof document !== 'undefined' && document.getElementById('boot')) {
    setTimeout(() => openEarthTown(start), 300)
    return
  }
  if (document.pointerLockElement) document.exitPointerLock()
  useEarthTown.setState({ start, near: null, talk: null, card: null, inside: start !== 'street' && start !== 'home', peopleReady: false, worldReady: false, heroShown: false, launchNote: 0, goal: null, riding: false, picking: false, kidNote: 0, book: false, gift: false, celebrate: null, notYet: null, touch: { apollo17: 0, shuttle: 0, iss: 0 }, night: false, scope: false, found: null, foundNew: false, dusk: 0, pass: null, depart: 0, departShip: null, arrive: 0, arrivePending: false, homeAt: 0 })
  setPhase('fadeIn')
  window.setTimeout(() => {
    if (useEarthTown.getState().phase === 'fadeIn') setPhase('town')
  }, EARTH_FADE * 1000)
}

/** 町を出る（暗転して宇宙へ）。then は暗転しきったときに呼ぶ（展示の出来事を始める） */
export function leaveEarthTown(then?: () => void) {
  if (useEarthTown.getState().phase !== 'town') return
  if (document.pointerLockElement) document.exitPointerLock()
  setPhase('leave')
  window.setTimeout(() => {
    if (useEarthTown.getState().phase !== 'leave') return
    useEarthTown.setState({ phase: 'none', near: null, talk: null, card: null, scope: false, found: null, night: false })
    then?.()
  }, EARTH_FADE * 1000)
}

/** 未来のコーナーの模型の船に乗りかえて、町から宇宙へ（旅立ちの場面のあと。場面を飛ばすときも、これ） */
export function flyShip(id: FutureShipId) {
  const s = useStore.getState()
  if (s.mode === 'map') s.setMode('flight')
  if (useEarthTown.getState().phase === 'town' && !useEarthTown.getState().voyage) {
    useEarthTown.setState({ voyage: true })
    persist()
  }
  spaceTrip.ship = id
  spaceTrip.since = Date.now()
  leaveEarthTown(() => {
    useEarthTown.setState({ depart: 0, departShip: null, pass: null })
    // 宇宙に出たら、地球のそば（町の上の空から出たように）
    void import('./flight').then((f) => {
      f.flightControl.jumpTo = 'earth'
      f.flightControl.jumps++
    })
    void import('../ui/ShipPicker').then((m) => {
      m.chooseShip(id)
      // 宇宙に出たら、最初の行き先は月（町から見えていた、いちばん近い星）
      const st = useStore.getState()
      if (!st.targetId) st.setTarget('moon')
      st.showToast(ui().earthTown.depart.toast)
    })
  })
}

/** 町から自分の船で宇宙へ出た旅（段階 4：帰ってきたとき、町が「おかえり」を言う）。この起動のあいだだけ覚える */
export const spaceTrip = { ship: null as FutureShipId | null, since: 0 }

/** おかえりの場面の時間（秒）。暗転 → 空から船が降りてくる（望遠）→ 着いた（広く、子が手をふる）→ 暗転して町を歩く */
export const ARRIVE = { fade: 0.7, land: 8.5, wide: 7, out: 12, end: 12.8 }
/** 宇宙から町へ帰る（自分の船で）。船が発射台に降りる場面のあと、通りの端に立つ */
export function comeHome() {
  if (useEarthTown.getState().phase !== 'none') return
  const ship = spaceTrip.ship ?? 'sv01'
  openEarthTown('home')
  // 場面は、主人公と町の絵がそろってから（EarthActors が beginArrive を呼ぶ）
  useEarthTown.setState({ departShip: ship, arrivePending: true, homeAt: Date.now() })
}
/** おかえりの場面を始める（町がそろったとき） */
export function beginArrive() {
  if (!useEarthTown.getState().arrivePending) return
  const at = earthNow()
  useEarthTown.setState({ arrive: at, arrivePending: false })
  window.setTimeout(() => {
    if (useEarthTown.getState().arrive === at) useEarthTown.setState({ arrive: 0, departShip: null })
  }, ARRIVE.end * 1000)
}
export const skipArrive = () => useEarthTown.setState({ arrive: 0, arrivePending: false, departShip: null })

// ---- 旅立ちの場面（段階 3）：搭乗券 → 町から見える発射台で、自分の船が浮かび、空へ ----
/** 旅立ちの場面の時間（秒）。暗転 → 発射台の船（秒読み）→ 点火 → 上がる → 暗転して宇宙へ */
export const DEPART = { fade: 0.7, ignite: 6.2, up: 7.2, out: 18.5, end: 19.4 }
/** 搭乗券を出す（未来のコーナーの「この船で宇宙へ」） */
export const openPass = (id: FutureShipId) => {
  if (document.pointerLockElement) document.exitPointerLock()
  useEarthTown.setState({ pass: id, talk: null, card: null, book: false, riding: false })
}
export const closePass = () => useEarthTown.setState({ pass: null })
/** 発射台へ：旅立ちの場面を始める。終わったら flyShip */
export function startDeparture(id: FutureShipId) {
  const s = useEarthTown.getState()
  if (s.phase !== 'town' || s.depart) return
  useEarthTown.setState({ pass: null, depart: earthNow(), departShip: id, talk: null, card: null, book: false, riding: false, night: false })
  window.setTimeout(() => {
    const t = useEarthTown.getState()
    if (t.depart && t.departShip === id) flyShip(id)
  }, DEPART.end * 1000)
}

/** 展示の出来事を始める（町を閉じてから）。どれも、ふだんの入口と同じ関数を呼ぶ */
export function startExhibit(id: ExhibitId) {
  const s = useStore.getState()
  if (s.mode === 'map') s.setMode('flight')
  leaveEarthTown(async () => {
    earthTrip.from = id
    earthTrip.ok = false
    if (id === 'apollo17') (await import('./moonMission')).startMoonMission('launch')
    else if (id === 'shuttle') (await import('./shuttle')).openShuttle('pad')
    else (await import('./iss')).openIss()
  })
}

// 話・カード
export const openTalk = (who: TalkWho = 'guide') => useEarthTown.setState({ talk: 0, who, card: null, ...(who === 'guide' ? { met: true } : {}) })
export const nextTalk = (lines: number) => {
  const s = useEarthTown.getState()
  const t = s.talk
  const end = t === null || t + 1 >= lines
  useEarthTown.setState({ talk: end ? null : t + 1 })
  // 学芸員の話を最後まで聞いたら、手帳をもらう
  if (end && t !== null && s.who === 'guide') givePassport()
  if (end && t !== null && s.who === 'astro') meetAstro()
}
export const closeCards = () => useEarthTown.setState({ talk: null, card: null, book: false })
export const openCard = (card: ExhibitId) => useEarthTown.setState({ card, talk: null })

// ---- 入力（キーボードと画面のボタンの両方から書き込む） ------------------------------------

export const earthInput = {
  fwd: 0,
  right: 0,
  lookX: 0,
  lookY: 0,
  jump: false,
  /** 話す・見る（E。読んだら false にもどす） */
  use: false,
  zoom: 0,
  stickX: 0,
  stickY: 0,
  shift: false,
  /** スマホの「走る」 */
  run: false,
  /** キックボードに乗る・降りる（R。読んだら false にもどす） */
  ride: false,
  /** 展示をさわる（F。読んだら false にもどす） */
  touch: false,
}

const keys = new Set<string>()
const has = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0)
const HOLD = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'])

function fromKeys() {
  earthInput.fwd = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown')
  earthInput.right = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft')
  earthInput.shift = keys.has('ShiftLeft') || keys.has('ShiftRight')
}

export function resetEarthInput() {
  Object.assign(earthInput, { fwd: 0, right: 0, lookX: 0, lookY: 0, jump: false, use: false, zoom: 0, stickX: 0, stickY: 0, shift: false, run: false, ride: false, touch: false })
  keys.clear()
}

/** キーボード：WASD/矢印 歩く・Shift 走る・スペース ジャンプ・E 話す/見る・マウス 向き・ホイール 距離・Esc カードを閉じる */
export function bindEarthKeys() {
  resetEarthInput()
  const down = (e: KeyboardEvent) => {
    if (useEarthTown.getState().phase !== 'town') return
    const tag = (e.target as HTMLElement | null)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA') return
    if (e.code === 'Space') {
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) earthInput.jump = true
      return
    }
    if (e.code === 'KeyE' || e.code === 'Enter') {
      e.stopPropagation()
      if (!e.repeat) earthInput.use = true
      return
    }
    if (e.code === 'KeyF') {
      e.stopPropagation()
      if (!e.repeat) earthInput.touch = true
      return
    }
    if (e.code === 'KeyR') {
      e.stopPropagation()
      if (!e.repeat) earthInput.ride = true
      return
    }
    if (e.code === 'Escape' && !document.pointerLockElement) {
      e.stopPropagation()
      if (useEarthTown.getState().scope) closeScope()
      closeCards()
      return
    }
    if (!HOLD.has(e.code)) return
    e.preventDefault()
    e.stopPropagation()
    keys.add(e.code)
    fromKeys()
  }
  const up = (e: KeyboardEvent) => {
    if (!keys.delete(e.code)) return
    fromKeys()
  }
  const blur = () => {
    keys.clear()
    fromKeys()
  }
  const wheel = (e: WheelEvent) => {
    if (useEarthTown.getState().phase === 'town') earthInput.zoom += Math.sign(e.deltaY)
  }
  const move = (e: MouseEvent) => {
    if (!document.pointerLockElement || useEarthTown.getState().phase !== 'town') return
    earthInput.lookX += e.movementX * 0.0022
    earthInput.lookY += e.movementY * 0.0022
  }
  window.addEventListener('keydown', down, true)
  window.addEventListener('keyup', up, true)
  window.addEventListener('blur', blur)
  window.addEventListener('wheel', wheel, { passive: true })
  window.addEventListener('mousemove', move)
  return () => {
    window.removeEventListener('keydown', down, true)
    window.removeEventListener('keyup', up, true)
    window.removeEventListener('blur', blur)
    window.removeEventListener('wheel', wheel)
    window.removeEventListener('mousemove', move)
  }
}
