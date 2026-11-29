import { create } from 'zustand'
import { saveSlot } from './save'
import { startCampaign, startFree, useCampaign } from './campaign'

// 起動したときの「自由探検・キャンペーン」の選択（cratercamper 2026-11-29 の案）。
// - はじめて起動したとき（まだ選んだことがない）：宇宙の画面を見せる前に、2 つのボタンを出す。
//   キャンペーンの人に先の星や遊びを見せないため（ネタばれにならないように）。
// - 自由探検が上でおすすめ（junji 2026-11-17：ふだんは自由探検、キャンペーンは入り口だけ）。
// - 2 回目からは聞かない：最後に選んだほうで始める（キャンペーンの人は、メニューを探さずに続きから）。
// - 行き先つきのリンク（#… や ?…）で開いたときは聞かず、その目的をじゃましない。

export type StartMode = 'free' | 'campaign'

const slot = saveSlot<StartMode | null>('start-mode', null, (v) => (v === 'free' || v === 'campaign' ? v : null))

/** 行き先つきのリンクで開いたか */
const deepLink = () => location.hash.length > 1 || location.search.length > 1

export const useStartChoice = create<{ open: boolean }>(() => ({ open: !deepLink() && slot.load() === null }))

/** 選んだ：覚えて、その遊び方で始める */
export function chooseStart(mode: StartMode) {
  slot.save(mode)
  useStartChoice.setState({ open: false })
  if (mode === 'campaign') startCampaign()
  else startFree()
}

/** 前回キャンペーンで遊んでいたら、起動したときにキャンペーンの続きから（言語が決まり、読み込みの画面が消えてから呼ぶ） */
export function resumeLastStart() {
  if (deepLink() || useStartChoice.getState().open) return
  if (slot.load() === 'campaign' && !useCampaign.getState().active) startCampaign()
}

// あとから航法コンピュータで切り替えたら、それを次の起動の遊び方として覚える
useCampaign.subscribe((s, prev) => {
  if (s.active === prev.active || useStartChoice.getState().open) return
  slot.save(s.active ? 'campaign' : 'free')
})
