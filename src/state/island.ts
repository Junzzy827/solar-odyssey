import { create } from 'zustand'

// 島の町（junji 2026-12-02「島を試作してみたい」）。見た目の試作で、試しの URL（?island=sample）だけ。
// 発射場のある、名前のない架空の島：灯台の坂・湾の向こうの発射場・町の坂道・芝生の公園と宇宙の博物館。
// 今は固定のカメラ 4 か所（カット）を見て回るだけ。あとで博物館の望遠鏡から来る「思い出の島」にする予定。
// 参照と観察メモ：refs/OBSERVATIONS.md

export type IslandCut = 'lighthouse' | 'bay' | 'town' | 'park'
export const ISLAND_CUTS: IslandCut[] = ['lighthouse', 'bay', 'town', 'park']

const QUERY = typeof location !== 'undefined' ? location.search + location.hash : ''
/** 試しの URL（?island=sample）。起動したら、すぐ島に入る */
export const ISLAND_SAMPLE = /[?&#]island=sample\b/.test(QUERY)
const cutQ = /[?&#]cut=(\w+)/.exec(QUERY)?.[1] as IslandCut | undefined
/** はじめのカット（?island=sample&cut=town）。撮影用 */
export const ISLAND_START: IslandCut = cutQ && ISLAND_CUTS.includes(cutQ) ? cutQ : 'lighthouse'

type IslandState = {
  open: boolean
  cut: IslandCut
}

export const useIsland = create<IslandState>(() => ({ open: false, cut: ISLAND_START }))

export function openIsland(cut: IslandCut = ISLAND_START) {
  if (useIsland.getState().open) return
  // 起動の画面（#boot）が消える前には入らない（宇宙の場面を止めると、起動の画面が消えなくなる）
  if (typeof document !== 'undefined' && document.getElementById('boot')) {
    setTimeout(() => openIsland(cut), 300)
    return
  }
  if (document.pointerLockElement) document.exitPointerLock()
  useIsland.setState({ open: true, cut })
}

export const closeIsland = () => useIsland.setState({ open: false })
export const setIslandCut = (cut: IslandCut) => useIsland.setState({ cut })
