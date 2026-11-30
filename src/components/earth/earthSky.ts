import type { SkyId } from '../../state/earthTown'

// 天文台の夜空：望遠鏡でさがす 3 つの天体（月・木星・土星）の場所と、望遠鏡の向き。
// 向きは az（方位。0 = 南（+z）、プラスが東（+x））と alt（高さ）で表す（どちらもラジアン）。
// 天体は本物より大きく描く（月は約 3 倍）：肉眼でも見つけやすく、望遠鏡で大きく見えるように。

const DEG = Math.PI / 180

export type SkyTarget = {
  az: number
  alt: number
  /** 見かけの直径（度） */
  size: number
  /** 見つけたあとに寄る画角（度） */
  zoom: number
}
export const SKY: Record<SkyId, SkyTarget> = {
  moon: { az: -20 * DEG, alt: 36 * DEG, size: 1.6, zoom: 2.5 },
  jupiter: { az: 16 * DEG, alt: 50 * DEG, size: 0.26, zoom: 1.6 },
  saturn: { az: -62 * DEG, alt: 27 * DEG, size: 0.22, zoom: 0.8 },
}
/** さがすときの画角（度）と、ふだんの画角 */
export const SCOPE_FOV = 9
export const WALK_FOV = 60
/** まん中からこの角度（画角に対する割合）に入れて、HOLD 秒そのままにすると「見つけた」 */
export const AIM_PART = 0.16
export const AIM_HOLD = 0.7
/** 望遠鏡が向けられる高さ */
export const ALT_MIN = 6 * DEG
export const ALT_MAX = 80 * DEG

/** 望遠鏡のいまの向き・画角。aim：まん中に入っている天体と、入ってからの秒数 */
/** skip：いま見終わった天体（いちど視野のまん中から外すまで、また「見つけた」にしない） */
export const earthScope = { az: -8 * DEG, alt: 30 * DEG, fov: WALK_FOV, aim: null as SkyId | null, held: 0, idle: 0, skip: null as SkyId | null }

export function resetScope() {
  earthScope.az = -8 * DEG
  earthScope.alt = 30 * DEG
  earthScope.aim = null
  earthScope.held = 0
  earthScope.idle = 0
}

/** 向き → 単位ベクトル（x 東、y 上、z 南） */
export function skyDir(az: number, alt: number): [number, number, number] {
  const c = Math.cos(alt)
  return [Math.sin(az) * c, Math.sin(alt), Math.cos(az) * c]
}

/** 2 つの向きのあいだの角度（ラジアン） */
export function skyAngle(az0: number, alt0: number, az1: number, alt1: number) {
  const a = skyDir(az0, alt0)
  const b = skyDir(az1, alt1)
  return Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])))
}

/** いまの向きにいちばん近い天体と、そこまでの角度 */
export function nearestSky(az: number, alt: number, ids: readonly SkyId[]): { id: SkyId; angle: number } | null {
  let best: { id: SkyId; angle: number } | null = null
  for (const id of ids) {
    const angle = skyAngle(az, alt, SKY[id].az, SKY[id].alt)
    if (!best || angle < best.angle) best = { id, angle }
  }
  return best
}

/** 画面の上で、その天体がある向き（度。0 = 右、90 = 上）。ヒントの矢印に使う */
export function skyArrow(az: number, alt: number, id: SkyId) {
  const t = SKY[id]
  // 南を向くと、東（az プラス）は左に見える
  const dx = -Math.atan2(Math.sin(t.az - az), Math.cos(t.az - az)) * Math.cos((alt + t.alt) / 2)
  const dy = t.alt - alt
  return Math.atan2(dy, dx) / DEG
}

/** 望遠鏡を動かす（画角が小さいほど、ゆっくり） */
export function moveScope(dx: number, dy: number) {
  const k = earthScope.fov / WALK_FOV
  // 右へなぞると、右（西）を向く
  earthScope.az -= (dx * k) / Math.max(0.3, Math.cos(earthScope.alt))
  earthScope.alt = Math.max(ALT_MIN, Math.min(ALT_MAX, earthScope.alt - dy * k))
}
