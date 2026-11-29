import { useEffect, useRef, useState } from 'react'
import { ui } from '../../../i18n'
import { useIss } from '../../../state/iss'
import { issSlot } from '../../../state/saves/iss'
import type { Station } from '../station'
import type { ActivityId } from './activities'
import { actBus } from './bus'
import { PlanIcon } from './icons'
import './dayPanels.css'
import { ItemIcon } from './itemIcons'
import { FOODS, SECRETS, SOUVENIRS, itemById, type ItemDef } from './items'
import { PLAN } from './plan'

// 段階 3 の画面のうち、使うときに読む分（IssHud が React.lazy で読む）：遊びのカード、ゲットした物がとぶ絵、
// コレクションの本、1 日のまとめ。はじめの部屋のダウンロードに入れないため、DayHud.tsx と分けた。
// 文はすべて i18n の iss（act・items・book・wrap）。カードは 3 行まで

type T = ReturnType<typeof ui>['iss']
type ModuleKey = keyof T['modules']

/** 遊びのカード：名前と、案内 1 行（＋数）か事実の 3 行。ボタンと、やめる */
export function ActivityCard() {
  const t = ui().iss
  const id = useIss((s) => s.activity) as ActivityId | null
  const u = useIss((s) => s.actUi)
  const loading = useIss((s) => s.actLoading)
  if (loading && !id) return <div className="iss-card iss-act-card loading">…</div>
  if (!id || !u) return null
  const a = t.act[id] as { name: string; steps: Record<string, string>; buttons: Record<string, string>; facts: Record<string, string[]> }
  const lines = u.fact ? (a.facts[u.fact] ?? []).slice(0, 3) : []
  const count = u.count
  const countText = count ? (u.label === 'caught' ? t.caught(count[0], count[1]) : u.label === 'meters' ? `${t.meters(count[0])} / ${t.meters(count[1])}` : u.label === 'day' ? t.day(count[0]) : u.label === 'sunrise' ? t.sunrise(count[0]) : t.count(count[0], count[1])) : null
  return (
    <div className="iss-card iss-act-card" data-act={id} data-step={u.fact ? `fact:${u.fact}` : (u.step ?? '')}>
      <div className="iss-card-name">{a.name}</div>
      {u.fact ? lines.map((l, i) => <p key={i}>{l}</p>) : u.step && <p>{a.steps[u.step]}</p>}
      {!u.fact && countText && <p className="iss-act-count">{countText}</p>}
      {u.meter !== undefined && (
        <div className="iss-meter">
          <i style={{ width: `${Math.round(Math.min(1, Math.max(0, u.meter)) * 100)}%` }} />
        </div>
      )}
      <div className="iss-act-buttons">
        {u.buttons?.map((k) => (
          <button key={k} className="iss-act-btn" data-key={k} onClick={() => actBus.press(k, true)}>
            {a.buttons[k]}
          </button>
        ))}
        <button className="iss-act-exit" onClick={() => actBus.stop()}>
          {t.actExit}
        </button>
      </div>
      {u.hold && <HoldButton label={a.buttons[u.hold]} k={u.hold} />}
    </div>
  )
}

/** 押しているあいだ（ランニングマシンの「はしる」・時間をすすめる） */
function HoldButton({ label, k }: { label: string; k: string }) {
  const off = () => actBus.press(k, false)
  return (
    <button
      className="iss-act-hold"
      data-key={k}
      onPointerDown={(e) => {
        e.preventDefault()
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        actBus.press(k, true)
      }}
      onPointerUp={off}
      onPointerCancel={off}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  )
}

/** ゲットした物が、本のボタンへとぶ（と「ゲット！」） */
export function GotFly() {
  const t = ui().iss
  const got = useIss((s) => s.got)
  const ref = useRef<HTMLDivElement>(null)
  const [show, setShow] = useState<typeof got>(null)
  useEffect(() => {
    if (!got) return
    setShow(got)
    const timer = setTimeout(() => setShow(null), 1900)
    return () => clearTimeout(timer)
  }, [got])
  useEffect(() => {
    const el = ref.current
    if (!el || !show) return
    const btn = document.querySelector('.iss-book-btn')?.getBoundingClientRect()
    const x0 = show.x * innerWidth
    const y0 = show.y * innerHeight
    el.style.transition = 'none'
    el.style.transform = `translate(${x0}px, ${y0}px) scale(1)`
    el.style.opacity = '1'
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        el.style.transition = 'transform 1.1s cubic-bezier(.5,-0.3,.6,1) 0.45s, opacity 0.4s ease 1.4s'
        if (btn) el.style.transform = `translate(${btn.left + btn.width / 2}px, ${btn.top + btn.height / 2}px) scale(0.45)`
        el.style.opacity = '0'
      }),
    )
    return () => cancelAnimationFrame(raf)
  }, [show])
  if (!show) return null
  const def = itemById(show.id)
  if (!def) return null
  return (
    <>
      <div className="iss-got" ref={ref}>
        <ItemIcon shape={def.shape} found />
      </div>
      <div className="iss-got-text" key={show.n}>
        <b>{t.got}</b> {t.items[def.id as keyof T['items']].name}
      </div>
    </>
  )
}

/** コレクションの本：宇宙食・おみやげの 2 つのタブ、見つけた物は色つき。押すとカード（名前＋2 行＋見つけた所） */
export function Book({ station }: { station: Station | null }) {
  const t = ui().iss
  const open = useIss((s) => s.book)
  const items = useIss((s) => s.items)
  const [tab, setTab] = useState<'food' | 'souvenir'>('food')
  const [sel, setSel] = useState<string | null>(null)
  if (!open) return null
  const list = tab === 'food' ? FOODS : SOUVENIRS
  const found = new Set(items)
  const pick = sel ? itemById(sel) : null
  const roomName = (d: ItemDef) => {
    const key = (station?.modules.find((m) => m.id === d.module)?.key ?? 'destiny') as ModuleKey
    return (t.modules[key] ?? t.modules.destiny).name
  }
  const close = () => {
    setSel(null)
    useIss.setState({ book: false })
  }
  return (
    <div className="iss-book" onClick={close}>
      <div className="iss-book-panel" onClick={(e) => e.stopPropagation()}>
        <div className="iss-book-title">{t.book.title}</div>
        <div className="iss-book-tabs">
          {(['food', 'souvenir'] as const).map((k) => {
            const l = k === 'food' ? FOODS : SOUVENIRS
            return (
              <button
                key={k}
                className={tab === k ? 'on' : ''}
                data-tab={k}
                onClick={() => {
                  setTab(k)
                  setSel(null)
                }}
              >
                {k === 'food' ? t.book.foods : t.book.souvenirs} {l.filter((d) => found.has(d.id)).length}/{l.length}
              </button>
            )
          })}
        </div>
        <div className="iss-book-scroll">
          <div className="iss-book-grid">
            {list.map((d) => (
              <button key={d.id} className={`iss-book-cell${found.has(d.id) ? ' found' : ''}${sel === d.id ? ' on' : ''}`} data-item={d.id} onClick={() => setSel(sel === d.id ? null : d.id)}>
                <ItemIcon shape={d.shape} found={found.has(d.id)} />
              </button>
            ))}
          </div>
          {/* ひみつ（数には入れない）：見つけるまでは「？」 */}
          <div className="iss-book-secret">
            <span>{t.book.secret}</span>
            {SECRETS.map((d) => (
              <button key={d.id} className={`iss-book-cell${found.has(d.id) ? ' found' : ''}${sel === d.id ? ' on' : ''}`} data-item={d.id} onClick={() => setSel(sel === d.id ? null : d.id)}>
                {found.has(d.id) ? <ItemIcon shape={d.shape} found /> : <span className="iss-book-q">?</span>}
              </button>
            ))}
          </div>
        </div>
        {pick && (
          <div className="iss-book-card" data-item={pick.id}>
            {found.has(pick.id) ? (
              <>
                <div className="iss-card-name">{t.items[pick.id as keyof T['items']].name}</div>
                {t.items[pick.id as keyof T['items']].lines.slice(0, 2).map((l, i) => (
                  <p key={i}>{l}</p>
                ))}
                <p className="iss-book-where">{t.book.where(roomName(pick))}</p>
              </>
            ) : (
              <>
                <div className="iss-card-name">{t.book.unknown}</div>
                <p>{pick.kind === 'secret' ? t.book.secretHint : t.book.notYet}</p>
              </>
            )}
          </div>
        )}
        <button className="iss-book-close" onClick={close}>
          {t.book.close}
        </button>
      </div>
    </div>
  )
}

/** 1 日のまとめ（ねて起きたあと） */
export function WrapUp() {
  const t = ui().iss
  const wrap = useIss((s) => s.wrap)
  const today = useIss((s) => s.today)
  const items = useIss((s) => s.items)
  if (!wrap) return null
  const days = issSlot.load().days
  const f = FOODS.filter((d) => items.includes(d.id)).length
  const s = SOUVENIRS.filter((d) => items.includes(d.id)).length
  return (
    <div className="iss-wrap">
      <div className="iss-wrap-panel">
        <div className="iss-wrap-title">{t.wrap.title}</div>
        <div className="iss-wrap-stamps">
          {PLAN.map((c) => (
            <span key={c} className={today.includes(c) ? 'done' : ''}>
              <PlanIcon card={c} />
              {today.includes(c) && <i className="iss-stamp" aria-hidden />}
            </span>
          ))}
        </div>
        <p>{t.wrap.line}</p>
        <p className="iss-wrap-count">
          <span>{t.wrap.foods(f, FOODS.length)}</span>
          <span>{t.wrap.souvenirs(s, SOUVENIRS.length)}</span>
        </p>
        {days > 0 && <p className="iss-wrap-days">{t.wrap.days(days)}</p>}
        <button onClick={() => useIss.setState({ wrap: false })}>{t.wrap.again}</button>
      </div>
    </div>
  )
}

/** 使うときに読む画面をまとめて出す */
export default function DayPanels({ station }: { station: Station | null }) {
  return (
    <>
      <ActivityCard />
      <GotFly />
      <Book station={station} />
      <WrapUp />
    </>
  )
}
