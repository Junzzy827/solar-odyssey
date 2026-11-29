import { useEffect, useRef } from 'react'
import { useStore } from '../state/store'
import { chooseStart, resumeLastStart, useStartChoice } from '../state/startChoice'
import { ui } from '../i18n'
import { useLang } from '../i18n/lang'
import './startChoice.css'

// はじめて起動したときの「自由探検・キャンペーン」の 2 つのボタン（state/startChoice.ts）。
// 言語を選んだすぐあとに出す。宇宙の画面は後ろで読み込むが、この画面は不透明で、選ぶまで見せない。

export function StartChoice() {
  useLang()
  const lang = useStore((s) => s.settings.lang)
  const open = useStartChoice((c) => c.open)
  const first = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (open && lang !== null) first.current?.focus()
  }, [open, lang])

  // 2 回目からの起動：前回キャンペーンなら、読み込みの画面が消えてから続きを始める
  useEffect(() => {
    if (lang === null || open) return
    const id = window.setInterval(() => {
      if (document.getElementById('boot')) return
      window.clearInterval(id)
      resumeLastStart()
    }, 300)
    return () => window.clearInterval(id)
    // 起動したときの 1 回だけ
  }, [lang])

  if (!open || lang === null) return null
  const t = ui().startChoice
  return (
    <div className="start-choice" role="dialog" aria-modal="true" aria-label={t.label}>
      <div className="sc-card">
        <div className="sc-kicker">SOLAR ODYSSEY</div>
        <h1>{t.title}</h1>
        <div className="sc-options">
          <button ref={first} className="sc-option sc-free" onClick={() => chooseStart('free')}>
            <span className="sc-icon" aria-hidden="true">
              🚀
            </span>
            <span className="sc-text">
              <span className="sc-name">
                {t.free.name} <span className="sc-badge">{t.free.badge}</span>
              </span>
              <span className="sc-body">{t.free.body}</span>
            </span>
          </button>
          <button className="sc-option sc-campaign" onClick={() => chooseStart('campaign')}>
            <span className="sc-icon" aria-hidden="true">
              🧭
            </span>
            <span className="sc-text">
              <span className="sc-name">
                {t.campaign.name} <span className="sc-sub">{ui().campaign.title}</span>
              </span>
              <span className="sc-body">{t.campaign.body}</span>
            </span>
          </button>
        </div>
        <p className="sc-later">{t.later}</p>
      </div>
    </div>
  )
}
