// 宇宙VRラリー（junji 2026-12-05、段階 1）：博物館のコーナーが VR 体験になり、体験するとラリーカードの問いが 1 つ解ける。
// ぜんぶ答えたら受付のリナの所へ。先着 5 名の表彰式（入口の掲示板に、クリアした人数）。
// ブラウザに頼らない計算だけ（テストできるように earthTown.ts から分けた）。文言は src/i18n/earthTown.*（rally）
// あらすじ：https://claude.ai/artifact/DWzPmS3tS8aL58qJf91Nkc
import type { ExhibitId, Stamps, VrDone } from './earthTown'

/** ラリーカードの問い（段階 3 で 6 つ：探査車（エウロパ）と太陽系の部屋を足した。「きみの未来の旅」は最後） */
export const RALLY = ['apollo17', 'shuttle', 'iss', 'rover', 'planets', 'voyage'] as const
export type RallyId = (typeof RALLY)[number]
/** 答えた問い → 答えた時刻（ms） */
export type RallyAnswers = Partial<Record<RallyId, number>>
/** 正しい答えは、えらぶ 3 つのうち何番目か（0 から。文言の choices と同じ順） */
export const RALLY_RIGHT: Record<RallyId, number> = { apollo17: 1, shuttle: 2, iss: 0, rover: 1, planets: 2, voyage: 1 }
/** 相棒の予想（問いのカードで、先に言う）。6 つのうち 2 つ（シャトル・太陽系の部屋）は、まちがえる：
 *  自信のない言い方をするので、よく聞けば分かる。決めるのは自分（junji 2026-12-07 の改善計画・段階 3） */
export const PARTNER_GUESS: Record<RallyId, number> = { apollo17: 1, shuttle: 0, iss: 0, rover: 1, planets: 1, voyage: 1 }
/** 表彰式に出られる人数 */
export const RALLY_SEATS = 5

/** 宝箱（段階 3b）：6 つの答えがそろうと、町のどこかにある宝箱の場所が分かる。場所は遊ぶたびに変わる（答えがそろったときに決める） */
export const CHEST_SPOTS = ['tower', 'lifeguard', 'garden', 'observatory'] as const
export type ChestSpot = (typeof CHEST_SPOTS)[number]
/** 古い天文台の星図の合言葉：宝箱のカギに書いてある 4 つのなぞなぞの答え（惑星の絵を順にならべる。日本語でも英語でも同じ） */
export const CHART_BODIES = ['mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn'] as const
export type ChartBody = (typeof CHART_BODIES)[number]
export const PASSWORD: ChartBody[] = ['moon', 'jupiter', 'earth', 'saturn']
export const passwordOk = (seq: readonly string[]) => seq.length === PASSWORD.length && PASSWORD.every((b, i) => seq[i] === b)

type RallyState = { stamps: Stamps; vr: VrDone; voyage: boolean; rally: RallyAnswers; rallyDone: number; key: boolean; chart: boolean }

/** その問いの VR 体験をすませたか（答えられるようになったか） */
export function rallyOpen(id: RallyId, s: Pick<RallyState, 'stamps' | 'vr' | 'voyage'>) {
  if (id === 'voyage') return s.voyage
  if (id === 'rover' || id === 'planets') return !!s.vr[id]
  return !!s.stamps[id as ExhibitId]
}
export const rallyCount = (ans: RallyAnswers) => RALLY.filter((id) => ans[id]).length
/** 答えられるのに、まだ答えていない問い（いちばん前の 1 つ） */
export function rallyReady(s: Pick<RallyState, 'stamps' | 'vr' | 'voyage' | 'rally'>): RallyId | null {
  return RALLY.find((id) => !s.rally[id] && rallyOpen(id, s)) ?? null
}
/** 入口の掲示板の、クリアした人数。はじめから 1 人いて、ほかの参加者は、きみの少し前を行く（急げば必ず 5 人目に入れる） */
export function boardCount(s: Pick<RallyState, 'rally' | 'rallyDone'>) {
  if (s.rallyDone) return RALLY_SEATS
  // 問いが 6 つになったので、2 問ごとに 1 人ずつ（ぜんぶ答えたとき 4 人。きみが 5 人目）
  return Math.min(RALLY_SEATS - 1, 1 + Math.floor(rallyCount(s.rally) / 2))
}
/** 次にすること：play（その VR を体験する）・answer（カードの問いに答える）・chest（町の宝箱を探す）・
 *  chart（天文台の星図で合言葉）・finish（受付のリナへ）・null（クリアずみ） */
export type RallyStep = { kind: 'play' | 'answer'; id: RallyId } | { kind: 'chest' | 'chart' | 'finish' } | null
export function rallyStep(s: RallyState): RallyStep {
  if (s.rallyDone) return null
  const ready = rallyReady(s)
  if (ready) return { kind: 'answer', id: ready }
  const next = RALLY.find((id) => !s.rally[id])
  if (next) return { kind: 'play', id: next }
  if (!s.key) return { kind: 'chest' }
  if (!s.chart) return { kind: 'chart' }
  return { kind: 'finish' }
}

/** 道中の小さな発見（段階 5）：町と博物館にかくれているミニロケット。見つけると謎解き用紙に並ぶ */
export const FIND_IDS = ['bench', 'booth', 'hall', 'rover', 'planets', 'future'] as const
export type FindId = (typeof FIND_IDS)[number]
export type Finds = Partial<Record<FindId, true>>
export const FIND_COLOR: Record<FindId, string> = { bench: '#e8483a', booth: '#2f7fd8', hall: '#f2b632', rover: '#3aa864', planets: '#8a5bd6', future: '#f08a2c' }
export const findCount = (f: Finds) => FIND_IDS.filter((id) => f[id]).length
