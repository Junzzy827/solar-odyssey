// 画面（IssHud）・デバッグの口（__sv.iss）から、遊びを動かす係（host.ts の ActivityHost）へ伝える口。
// ActivityHost ができたときに中身を入れる。host は、はじめの部屋が見えてから読むので、それまでに来た start は
// 取っておいて、host ができたときに始める（場面がないときは何もしない）
export type StartOptions = { auto?: boolean; now?: boolean }

let queued: { id: string; opt?: StartOptions } | null = null
/** host ができる前に来た start（host が 1 回だけ受け取る） */
export function takeQueued() {
  const q = queued
  queued = null
  return q
}
const queue = (id: string, opt?: StartOptions) => {
  queued = { id, opt }
}
/** host がないときの start（取っておく） */
export const queueStart = queue

export const actBus = {
  /** 遊びを始める（now：その場へ飛ぶ。ちがうときは、印の前まで浮かんで行ってから） */
  start: queue,
  /** 遊びをやめる */
  stop: () => {},
  /** 遊びのボタン（hold は押した true・はなした false） */
  press: (_key: string, _down: boolean) => {},
  /** 物をひろう（HUD の「ひろう」ボタン・E キー） */
  pick: (_id: string) => {},
  /** 袋を開ける */
  openBag: (_id: string) => {},
  /** 置いた物の場所（__sv.iss.itemsAt：撮影・スモーク用） */
  items: (): Record<string, number[]> => ({}),
}
