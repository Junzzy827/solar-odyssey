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
export type TalkWho = 'guide' | 'kid'
/** 近くで話せる・見られるもの */
export type EarthNear = TalkWho | ExhibitId | RocketId | null
/** 主人公（子ども 4 人から選ぶ）。素材は components/earth/EarthActors.tsx の HEROES */
export const HERO_COUNT = 4

// ---- 記録（主人公、ロケットの庭に着いたか） ----
type EarthSave = { hero: number | null; garden: boolean }
const slot = saveSlot<EarthSave>('earth-town', { hero: null, garden: false }, (v) => {
  const o = v as Partial<EarthSave> | null
  if (!o || typeof o !== 'object') return null
  const hero = typeof o.hero === 'number' && o.hero >= 0 && o.hero < HERO_COUNT ? Math.floor(o.hero) : null
  return { hero, garden: o.garden === true }
})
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
  start: 'street' | 'museum' | ExhibitId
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
  met: false,
  launchNote: 0,
  who: 'guide',
  hero: slot.load().hero,
  picking: false,
  garden: slot.load().garden,
  goal: null,
  riding: false,
  kidNote: 0,
}))

/** 主人公を選ぶ（記録する） */
export function chooseHero(hero: number) {
  useEarthTown.setState({ hero, picking: false })
  slot.save({ hero, garden: useEarthTown.getState().garden })
}
/** ロケットの庭に着いた（行き先の印を消して、記録する） */
export function reachGarden() {
  const s = useEarthTown.getState()
  if (s.garden && s.goal !== 'garden') return
  useEarthTown.setState({ garden: true, goal: null })
  slot.save({ hero: s.hero, garden: true })
}
export const toggleRide = () => {
  earthInput.ride = true
}

/** 町の場面を出している（宇宙の場面は止める） */
export const earthScene = (phase = useEarthTown.getState().phase) => phase === 'town' || phase === 'leave'
export const earthActive = () => useEarthTown.getState().phase !== 'none'

const setPhase = (phase: EarthPhase) => useEarthTown.setState({ phase, since: earthNow() })

/** 展示から出かけた出来事。終わったら町（その展示の前）へもどる（LazyScenes の useEarthReturn が見る） */
export const earthTrip = { from: null as ExhibitId | null }

export function openEarthTown(start: EarthState['start'] = EARTH_START) {
  if (useEarthTown.getState().phase !== 'none') return
  // 起動の画面（#boot）が消える前には入らない（宇宙の場面を止めると、起動の画面が消えなくなる）
  if (typeof document !== 'undefined' && document.getElementById('boot')) {
    setTimeout(() => openEarthTown(start), 300)
    return
  }
  if (document.pointerLockElement) document.exitPointerLock()
  useEarthTown.setState({ start, near: null, talk: null, card: null, inside: start !== 'street', peopleReady: false, launchNote: 0, goal: null, riding: false, picking: false, kidNote: 0 })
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
    useEarthTown.setState({ phase: 'none', near: null, talk: null, card: null })
    then?.()
  }, EARTH_FADE * 1000)
}

/** 展示の出来事を始める（町を閉じてから）。どれも、ふだんの入口と同じ関数を呼ぶ */
export function startExhibit(id: ExhibitId) {
  const s = useStore.getState()
  if (s.mode === 'map') s.setMode('flight')
  leaveEarthTown(async () => {
    earthTrip.from = id
    if (id === 'apollo17') (await import('./moonMission')).startMoonMission('launch')
    else if (id === 'shuttle') (await import('./shuttle')).openShuttle('pad')
    else (await import('./iss')).openIss()
  })
}

// 話・カード
export const openTalk = (who: TalkWho = 'guide') => useEarthTown.setState({ talk: 0, who, card: null, ...(who === 'guide' ? { met: true } : {}) })
export const nextTalk = (lines: number) => {
  const t = useEarthTown.getState().talk
  useEarthTown.setState({ talk: t === null || t + 1 >= lines ? null : t + 1 })
}
export const closeCards = () => useEarthTown.setState({ talk: null, card: null })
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
  Object.assign(earthInput, { fwd: 0, right: 0, lookX: 0, lookY: 0, jump: false, use: false, zoom: 0, stickX: 0, stickY: 0, shift: false, run: false, ride: false })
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
    if (e.code === 'KeyR') {
      e.stopPropagation()
      if (!e.repeat) earthInput.ride = true
      return
    }
    if (e.code === 'Escape' && !document.pointerLockElement) {
      e.stopPropagation()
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
