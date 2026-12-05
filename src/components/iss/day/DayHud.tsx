import { useState } from 'react'
import { ui } from '../../../i18n'
import { isTouchDevice } from '../../../state/input'
import { useIss } from '../../../state/iss'
import { bindAnchorEl } from '../anchors'
import type { Station } from '../station'
import { ACTIVITIES } from './activities'
import { actBus } from './bus'
import { PlanIcon } from './icons'
import { FOODS, SOUVENIRS, itemById } from './items'
import { PLAN, PLAN_ROOM, sleepReady, type PlanCard } from './plan'

// 段階 3 の画面のうち、はじめから出す分：今日の予定の帯、遊びの印、ひろう札、本のボタン。
// 遊びのカード・本・まとめは DayPanels.tsx（使うときに読む）。文はすべて i18n の iss。カードは 3 行まで

type T = ReturnType<typeof ui>['iss']

/** 今日の予定：5 まいの絵のカード。押すと 1 行のヒントと矢印。スマホではたためる */
export function PlanStrip({ station }: { station: Station | null }) {
  const t = ui().iss
  const today = useIss((s) => s.today)
  const guide = useIss((s) => s.guide)
  const module = useIss((s) => s.module)
  const activity = useIss((s) => s.activity)
  const [folded, setFolded] = useState(false)
  const ready = sleepReady(today)
  const hint = (() => {
    if (!guide) return ready && !today.includes('sleep') ? t.plan.sleepReady : null
    const card = guide as PlanCard
    if (today.includes(card) && card !== 'sleep') return t.plan.doneHint
    return module === PLAN_ROOM[card] ? t.plan.here : t.plan.hints[card]
  })()
  const n = today.filter((c) => (PLAN as string[]).includes(c)).length
  if (folded)
    return (
      <div className="iss-plan folded">
        <button className="iss-plan-unfold" onClick={() => setFolded(false)}>
          {t.plan.unfold(n)}
        </button>
      </div>
    )
  return (
    <div className={`iss-plan${activity ? ' busy' : ''}`}>
      <div className="iss-plan-cards" role="list" aria-label={t.plan.title}>
        {PLAN.map((c) => {
          const done = today.includes(c)
          const pulse = c === 'sleep' && ready && !done
          return (
            <button
              key={c}
              role="listitem"
              className={`iss-plan-card${done ? ' done' : ''}${guide === c ? ' on' : ''}${pulse ? ' pulse' : ''}`}
              data-card={c}
              onClick={() => useIss.setState({ guide: guide === c ? null : c })}
            >
              <PlanIcon card={c} />
              <span>{t.plan.cards[c]}</span>
              {done && <i className="iss-stamp" aria-hidden />}
            </button>
          )
        })}
        <button className="iss-plan-fold" onClick={() => setFolded(true)} aria-label={t.plan.fold}>
          ‹
        </button>
      </div>
      {hint && !activity && (
        <div className="iss-plan-hint" data-module={station ? module : ''}>
          {hint}
        </div>
      )}
    </div>
  )
}

/** 遊びの光る印（3D の中の場所に、IssWorld が動かす） */
export function ActivityDots() {
  const t = ui().iss
  const activity = useIss((s) => s.activity)
  const guide = useIss((s) => s.guide)
  const today = useIss((s) => s.today)
  return (
    <>
      {ACTIVITIES.map((a) => {
        const done = a.card ? today.includes(a.card) : false
        const target = !!guide && a.card === guide
        return (
          <button
            key={a.id}
            className={`iss-dot iss-act-dot${done ? ' done' : ''}${target ? ' target' : ''}`}
            data-act={a.id}
            style={activity ? { display: 'none' } : undefined}
            ref={(el) => bindAnchorEl(`act:${a.id}`, el)}
            onClick={() => actBus.start(a.id)}
          >
            <i />
            <span>{t.act[a.id].start}</span>
          </button>
        )
      })}
      <div className="iss-guide" ref={(el) => bindAnchorEl('guide', el)} aria-hidden>
        <b />
      </div>
    </>
  )
}

/** ひろう札（近くにある物・袋の上） */
export function PickTag() {
  const t = ui().iss
  const reach = useIss((s) => s.reach)
  const activity = useIss((s) => s.activity)
  const touch = isTouchDevice()
  const [kind, id] = reach ? reach.split(':') : ['', '']
  const def = kind === 'item' ? itemById(id) : undefined
  return (
    <button
      className="iss-pick"
      ref={(el) => bindAnchorEl('pick', el)}
      style={!reach || activity ? { display: 'none' } : undefined}
      onClick={() => (kind === 'item' ? actBus.pick(id) : actBus.openBag(id))}
    >
      {kind === 'bag' ? t.bagOpen : t.pick}
      {def && <small>{t.items[def.id as keyof T['items']].name}</small>}
      {!touch && <em>{t.pickHintKey}</em>}
    </button>
  )
}

/** 本のボタン（右上、地図の下）。ゲットした物は、ここへとんでくる */
export function BookButton() {
  const t = ui().iss
  const items = useIss((s) => s.items)
  const total = FOODS.length + SOUVENIRS.length
  return (
    <button className="iss-book-btn" onClick={() => useIss.setState({ book: true, guide: null })} aria-label={t.book.open}>
      <svg viewBox="0 0 64 64" aria-hidden>
        <rect x="10" y="8" width="44" height="50" rx="5" fill="#3d6fb0" />
        <rect x="16" y="8" width="5" height="50" fill="#2a4f82" />
        <path d="M37 20 L40 28 L48 28 L42 33 L44 41 L37 36 L30 41 L32 33 L26 28 L34 28 Z" fill="#ffd34d" />
      </svg>
      <span>
        {items.filter((id) => itemById(id)?.kind !== 'secret').length}/{total}
      </span>
    </button>
  )
}

