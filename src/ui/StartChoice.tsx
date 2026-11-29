import { useEffect, useRef } from 'react'
import { useStore } from '../state/store'
import { chooseStart, resumeLastStart, useStartChoice, type StartMode } from '../state/startChoice'
import { ui } from '../i18n'
import { useLang } from '../i18n/lang'
import './startChoice.css'

// はじめて起動したときの「自由探検・キャンペーン」の 2 枚の写真カード（state/startChoice.ts）。
// 言語を選んだすぐあとに出す。宇宙の画面は後ろで読み込むが、この画面は不透明で、選ぶまで見せない。
// 写真はアプリの中で撮ったもの（public/images/start/。tools なしで撮り直すときは PR #249 の説明）：
//   自由探検＝土星の環の前を飛ぶ SV-01、キャンペーン＝光る柱（試料の目印）が立つ月面を進むローバー

const IMG = (name: string) => `${import.meta.env.BASE_URL}images/start/${name}.webp`

export function StartChoice() {
  useLang()
  const lang = useStore((s) => s.settings.lang)
  const open = useStartChoice((c) => c.open)
  const first = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (open && lang !== null) first.current?.focus()
  }, [open, lang])

  // 2 回目からの起動：前回キャンペーンなら、読み込みの画面が消えてから続きを始める（起動したときの 1 回だけ）
  useEffect(() => {
    if (lang === null || open) return
    const id = window.setInterval(() => {
      if (document.getElementById('boot')) return
      window.clearInterval(id)
      resumeLastStart()
    }, 300)
    return () => window.clearInterval(id)
  }, [lang])

  if (!open || lang === null) return null
  const t = ui().startChoice
  const card = (mode: StartMode, kicker: string, name: string, body: string, go: string, badge?: string) => (
    <button ref={mode === 'free' ? first : undefined} className={`sc-option sc-${mode}`} onClick={() => chooseStart(mode)}>
      <img className="sc-photo" src={IMG(mode)} alt="" draggable={false} />
      <span className="sc-shade" aria-hidden="true" />
      {badge && <span className="sc-badge">{badge}</span>}
      <span className="sc-text">
        <span className="sc-kicker">{kicker}</span>
        <span className="sc-name">{name}</span>
        <span className="sc-body">{body}</span>
        <span className="sc-go">
          {go} <span aria-hidden="true">›</span>
        </span>
      </span>
    </button>
  )
  return (
    <div className="start-choice" role="dialog" aria-modal="true" aria-label={t.label}>
      <div className="sc-wrap">
        <div className="sc-logo">SOLAR ODYSSEY</div>
        <h1>{t.title}</h1>
        <div className="sc-options">
          {card('free', t.free.kicker, t.free.name, t.free.body, t.free.go, t.free.badge)}
          {card('campaign', t.campaign.kicker, ui().campaign.title, t.campaign.body, t.campaign.go)}
        </div>
        <p className="sc-later">{t.later}</p>
      </div>
    </div>
  )
}
