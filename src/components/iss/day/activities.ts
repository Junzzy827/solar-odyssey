import * as THREE from 'three'
import type { FloatController } from '../floatControl'
import type { LoadedModule } from '../moduleLoader'
import type { StationAnchor } from '../station'
import type { PlanCard } from './plan'

// くらしの遊び（活動）の表。1 つの遊び = 1 行：部屋（module）、模型から測った場所（anchor：station.json の anchors）、
// どの予定のカードがすむか（card）、遊びの中身（load：遊びごとに別のチャンクで、はじめて遊ぶときに読む）。
// 段階 4・5 で遊びを足すときは、ここに 1 行と、enter / update / leave を持つファイルを 1 つ足す。

export type ActivityId = 'eat' | 'treadmill' | 'teeth' | 'lettuce' | 'sleep' | 'earth'

/** 遊びの中から呼ぶもの（IssWorld の ActivityHost が渡す） */
export type ActivityCtx = {
  /** 遊びの 3D の物を入れる group（ステーションの座標） */
  group: THREE.Group
  camera: THREE.PerspectiveCamera
  ctrl: FloatController
  module: LoadedModule
  anchor: StationAnchor
  /** 場面の時計（秒）。撮影のときは 1 コマずつ進む */
  t: number
  /** カメラの行き先：場所と、見る点・上の向き。はじめはなめらかに寄り、着いたらぴったり置く */
  view: (pos: THREE.Vector3, look: THREE.Vector3, up?: THREE.Vector3) => void
  /** 画面のカードの段（i18n の iss.act.<id>.steps のキー）と、ボタン・メーター */
  ui: (u: ActivityUi) => void
  /** 遊びがすんだ（スタンプ・予定のカード）。item があれば、その物ももらう */
  finish: (item?: string) => void
  /** 物をもらう（とび出す光と音） */
  give: (item: string) => void
  /** 音（issAudio の短い音） */
  sound: (s: 'pop' | 'catch' | 'zip' | 'step' | 'ding' | 'crunch' | 'splash') => void
  /** 自動で遊ぶ（撮影・スモーク用：__sv.iss.activity(id, { auto: true })） */
  auto: boolean
  /** 遊びをやめる（「おわる」のボタン） */
  exit: () => void
}

export type ActivityUi = {
  /** 事実のカード（iss.act.<id>.facts.<fact>、3 行まで）。出すときは step は出さない */
  fact?: string
  /** 数の出し方（caught：つかまえた、meters：走った m、day：日目、sunrise：日の出） */
  label?: 'caught' | 'meters' | 'day' | 'sunrise' | 'count'
  /** カードに出す段（iss.act.<id>.steps.<step>）。null は「事実のカード」（iss.act.<id>.lines） */
  step: string | null
  /** 押せるボタン（iss.act.<id>.buttons.<key>） */
  buttons?: string[]
  /** 押しているあいだだけ効くボタン */
  hold?: string
  /** 0〜1 のメーター */
  meter?: number
  /** カードの数（「3 / 6」など）。i18n の関数に渡す */
  count?: [number, number]
}

export type ActivityRuntime = {
  enter: (ctx: ActivityCtx) => void
  update: (ctx: ActivityCtx, dt: number) => void
  leave: (ctx: ActivityCtx) => void
  /** ボタンを押した（hold は押した true・はなした false） */
  press?: (ctx: ActivityCtx, key: string, down: boolean) => void
  /** 3D の中をタップした（当たったら true） */
  tap?: (ctx: ActivityCtx, ray: THREE.Ray) => boolean
}

export type ActivityModule = { create: () => ActivityRuntime }

export type ActivityDef = {
  id: ActivityId
  module: string
  anchor: string
  card: PlanCard | null
  /** 近づくと光る印の場所：anchor の箱の真ん中から、部屋の軸の向きへ何 m 出すか */
  out: number
  /** 印が見える距離 m */
  range: number
  load: () => Promise<ActivityModule>
}

export const ACTIVITIES: ActivityDef[] = [
  { id: 'eat', module: 'node1', anchor: 'galley', card: 'eat', out: 0.55, range: 4, load: () => import('./actEat') },
  { id: 'treadmill', module: 'node3', anchor: 'treadmill', card: 'exercise', out: 0.9, range: 4, load: () => import('./actTreadmill') },
  { id: 'teeth', module: 'node3', anchor: 'hygiene', card: null, out: -0.45, range: 4, load: () => import('./actTeeth') },
  { id: 'lettuce', module: 'columbus', anchor: 'veggie', card: 'experiment', out: 0.5, range: 4, load: () => import('./actLettuce') },
  { id: 'sleep', module: 'node2', anchor: 'crewQuarter', card: 'sleep', out: 0.45, range: 4, load: () => import('./actSleep') },
  { id: 'earth', module: 'cupola', anchor: 'cupolaView', card: 'earth', out: 0.75, range: 3.5, load: () => import('./actEarth') },
]

export const activityById = (id: string) => ACTIVITIES.find((a) => a.id === id)
/** 遊びの「モジュール:こと」（記録の done のキー。plan.ts の COUNTS_FOR と同じ） */
export const activityKey = (a: ActivityDef) => `${a.module}:${a.id}`

/** 遊びの印の場所（anchor の真ん中から、遊ぶ人の浮かぶ向き face へ out m）と、遊ぶ人の浮かぶ場所（さらに前） */
export function activitySpot(def: ActivityDef, a: StationAnchor) {
  const face = new THREE.Vector3(...FACE[def.id]).normalize()
  const c = new THREE.Vector3(...a.center)
  const dot = c.clone().addScaledVector(face, def.out)
  const stand = c.clone().addScaledVector(face, def.out + STAND[def.id])
  return { face, dot, stand, center: c }
}

/** 遊ぶ人が浮かぶ向き（模型の物の前の面の向き。部屋の軸の側） */
export const FACE: Record<string, [number, number, number]> = {
  eat: [1, 0, 0],
  treadmill: [0, 0, 1],
  teeth: [0, 0, 1],
  lettuce: [0, 0, 1],
  sleep: [-1, 0, 0],
  earth: [0, 1, 0],
}
/** 印から、さらに前へ（浮かぶ場所） */
const STAND: Record<string, number> = { eat: 0.5, treadmill: 0.6, teeth: 0.85, lettuce: 0.6, sleep: 0.55, earth: 0.1 }
