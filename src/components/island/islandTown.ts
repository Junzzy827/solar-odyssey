import { MUSEUM, TOWN_SHIFT, fieldAt, roadAt, seeded } from './islandLayout'

// 町と公園の配置（家・小屋・電柱・木）。町は南の丘の坂道ぞい、公園は博物館の前の芝生。

export type House = { x: number; z: number; w: number; d: number; rot: number; floors: 1 | 2; kind: 'house' | 'shed' }
const BASE_HOUSES: House[] = [
  // 坂道の左（西）：畑の向こう
  { x: -275, z: 2300, w: 11, d: 8, rot: 0.05, floors: 1, kind: 'house' },
  { x: -305, z: 2385, w: 9, d: 6, rot: -0.02, floors: 1, kind: 'shed' },
  { x: -248, z: 2205, w: 12, d: 9, rot: 0.1, floors: 2, kind: 'house' },
  { x: -340, z: 2180, w: 10, d: 8, rot: -0.12, floors: 1, kind: 'house' },
  { x: -395, z: 2290, w: 11, d: 8, rot: 0.2, floors: 2, kind: 'house' },
  { x: -225, z: 2120, w: 10, d: 8, rot: 0.0, floors: 1, kind: 'house' },
  // 坂道の右（東）：塀の向こう
  { x: -145, z: 2440, w: 11, d: 9, rot: -0.08, floors: 2, kind: 'house' },
  { x: -128, z: 2340, w: 12, d: 8, rot: 0.04, floors: 2, kind: 'house' },
  { x: -120, z: 2260, w: 10, d: 7, rot: -0.1, floors: 1, kind: 'house' },
  { x: -60, z: 2300, w: 11, d: 9, rot: 0.15, floors: 1, kind: 'house' },
  { x: -95, z: 2130, w: 9, d: 7, rot: 0.05, floors: 2, kind: 'house' },
  { x: -40, z: 2220, w: 8, d: 6, rot: -0.2, floors: 1, kind: 'shed' },
  { x: -170, z: 2030, w: 10, d: 8, rot: 0.1, floors: 1, kind: 'house' },
  { x: -260, z: 2040, w: 11, d: 8, rot: -0.06, floors: 2, kind: 'house' },
]
/** 町の家：手で置いた家と、そのまわりに散らした家（道・畑・ほかの家と重ならない所） */
export const HOUSES: House[] = (() => {
  const out = BASE_HOUSES.map((h) => ({ ...h, x: h.x + TOWN_SHIFT[0], z: h.z + TOWN_SHIFT[1] }))
  const rr = seeded(777)
  for (let i = 0; i < 400 && out.length < 46; i++) {
    const x = TOWN_SHIFT[0] - 200 + (rr() - 0.5) * 420
    const z = TOWN_SHIFT[1] + 2120 + (rr() - 0.5) * 520
    const w = 8 + rr() * 5
    const d = 6 + rr() * 3
    if (roadAt(x, z).d < w + 4 || fieldAt(x, z) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 20)) continue
    out.push({ x, z, w, d, rot: (rr() - 0.5) * 0.4, floors: rr() < 0.4 ? 2 : 1, kind: rr() < 0.18 ? 'shed' : 'house' })
  }
  return out
})()

export type TownTree = { x: number; z: number; s: number; kind: 'tree' | 'big' | 'pine' | 'palm' }
const r = seeded(4242)
export const TOWN_TREES: TownTree[] = [
  // 町の庭木とヤシ
  ...HOUSES.flatMap((h, i) => [
    { x: h.x + (r() - 0.5) * 18, z: h.z + h.d / 2 + 4 + r() * 4, s: 0.8 + r() * 0.6, kind: (i % 3 === 0 ? 'palm' : 'tree') as TownTree['kind'] },
    { x: h.x + (r() > 0.5 ? 1 : -1) * (h.w / 2 + 3 + r() * 3), z: h.z + (r() - 0.5) * 6, s: 0.9 + r() * 0.6, kind: (i % 4 === 1 ? 'pine' : 'tree') as TownTree['kind'] },
    { x: h.x + (r() - 0.5) * 14, z: h.z - h.d / 2 - 3 - r() * 5, s: 1.0 + r() * 0.7, kind: (i % 5 === 2 ? 'palm' : 'tree') as TownTree['kind'] },
  ]),
  // 公園：手前の大きな木（カメラの左上に枝がかかる）、右にヤシ 3 本と松、奥に木の列（高さばらばら）
  { x: MUSEUM.x - 41, z: MUSEUM.z + 202, s: 1.3, kind: 'big' },
  { x: MUSEUM.x - 75, z: MUSEUM.z + 150, s: 1.0, kind: 'big' },
  { x: MUSEUM.x + 62, z: MUSEUM.z + 48, s: 1.35, kind: 'palm' },
  { x: MUSEUM.x + 72, z: MUSEUM.z + 56, s: 1.15, kind: 'palm' },
  { x: MUSEUM.x + 80, z: MUSEUM.z + 44, s: 1.5, kind: 'palm' },
  { x: MUSEUM.x + 112, z: MUSEUM.z + 70, s: 1.4, kind: 'pine' },
  { x: MUSEUM.x + 130, z: MUSEUM.z + 95, s: 1.6, kind: 'pine' },
  { x: MUSEUM.x - 95, z: MUSEUM.z + 40, s: 1.0, kind: 'pine' },
  { x: MUSEUM.x - 120, z: MUSEUM.z + 70, s: 1.2, kind: 'pine' },
  ...Array.from({ length: 34 }, (_, i) => {
    const t = i / 33
    return { x: MUSEUM.x - 260 + t * 520 + (r() - 0.5) * 20, z: MUSEUM.z + 60 + (r() - 0.5) * 30 + Math.abs(t - 0.5) * 30, s: 0.7 + r() * 0.7, kind: (r() < 0.35 ? 'pine' : 'tree') as TownTree['kind'] }
  }).filter((t) => Math.abs(t.x - MUSEUM.x) > 70),
]

/** 電柱（坂道の右ぞい）。電線はとなりどうしをつなぐ */
export const POLES: [number, number][] = [
  [-176, 2470],
  [-160, 2405],
  [-150, 2335],
  [-147, 2270],
  [-155, 2200],
  [-172, 2130],
  [-192, 2060],
].map(([x, z]) => [x + TOWN_SHIFT[0], z + TOWN_SHIFT[1]] as [number, number])
