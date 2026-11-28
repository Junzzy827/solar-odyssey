import { Suspense, lazy, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { useLang } from '../../i18n/lang'
import { ui } from '../../i18n'
import { isTouchDevice } from '../../state/input'
import { ISS_SPOTS, closeIss, issInput, playSpot, useIss, type IssSpot } from '../../state/iss'
import { bindAnchorEl } from './anchors'
import { pokeRef } from './WaterBall'
import { IssMap } from './IssMap'
import { loadStation, type Station } from './station'
import { ActivityDots, BookButton, PickTag, PlanStrip } from './day/DayHud'

// 遊びのカード・本・まとめは、使うときに読む（はじめの部屋のダウンロードに入れない）
const DayPanels = lazy(() => import('./day/DayPanels'))

// ISS の場面の画面：読みこみの幕、部屋（モジュール）の名前と役目（1 行）、もどるボタン、右上の地図、
// 操作の説明、3D の中の光る印（押すと遊べる）と外への口の札、カード（3 行まで）、スマホのスティックと上下・宙返りのボタン。
// 段階 3：今日の予定の帯（左上。段階 2 の「遊んだ印のしるし」の代わり）、くらしの遊びの印とカード、ひろう札、
// コレクションの本（右上、地図の下）、1 日のまとめ（day/DayHud.tsx）。遊びのあいだは、スティックと上下のボタンを隠す

type ModuleKey = keyof ReturnType<typeof ui>['iss']['modules']

/** 全体の地図（部屋の名前のキー・外への口）。IssWorld と同じものを 1 回だけ読む */
function useStation() {
  const [station, setStation] = useState<Station | null>(null)
  useEffect(() => {
    let alive = true
    loadStation()
      .then((s) => alive && setStation(s))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  return station
}

/** 左下のスティック（押す向き） */
function Stick() {
  const base = useRef<HTMLDivElement>(null)
  const [knob, setKnob] = useState<[number, number]>([0, 0])
  const move = (e: RPointerEvent) => {
    const el = base.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const R = r.width / 2
    let x = (e.clientX - r.left - R) / R
    let y = (e.clientY - r.top - R) / R
    const l = Math.hypot(x, y)
    if (l > 1) {
      x /= l
      y /= l
    }
    issInput.stickX = Math.abs(x) < 0.12 ? 0 : x
    issInput.stickY = Math.abs(y) < 0.12 ? 0 : y
    setKnob([x, y])
  }
  const end = () => {
    issInput.stickX = 0
    issInput.stickY = 0
    setKnob([0, 0])
  }
  return (
    <div
      className="iss-stick"
      ref={base}
      onPointerDown={(e) => {
        e.stopPropagation()
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        move(e)
      }}
      onPointerMove={(e) => e.buttons && move(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="iss-knob" style={{ transform: `translate(${knob[0] * 30}px, ${knob[1] * 30}px)` }} />
    </div>
  )
}

/** 押しているあいだだけ */
function Hold({ k, label, className }: { k: 'up' | 'down'; label: string; className: string }) {
  const off = () => (issInput[k] = false)
  return (
    <button
      className={className}
      onPointerDown={(e) => {
        e.preventDefault()
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        issInput[k] = true
      }}
      onPointerUp={off}
      onPointerCancel={off}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  )
}

function SpotDot({ id }: { id: IssSpot }) {
  const t = ui().iss
  const done = useIss((s) => s.done.includes(id))
  const on = useIss((s) => s.spot === id)
  return (
    <button
      className={`iss-dot${done ? ' done' : ''}${on ? ' on' : ''}`}
      data-spot={id}
      ref={(el) => bindAnchorEl(id, el)}
      onClick={() => {
        if (id === 'water') pokeRef.current?.()
        else playSpot(on ? null : id)
      }}
    >
      <i />
      <span>{t.spots[id].name}</span>
    </button>
  )
}

export function IssHud() {
  useLang()
  const t = ui().iss
  const phase = useIss((s) => s.phase)
  const module = useIss((s) => s.module)
  const spot = useIss((s) => s.spot)
  const moved = useIss((s) => s.moved)
  const activity = useIss((s) => s.activity)
  const touch = isTouchDevice()
  const station = useStation()
  // 遊び・本・まとめ・ゲットの絵のどれかが要るようになったら、その画面を読む（一度読んだら出したまま）
  const need = useIss((s) => !!(s.activity || s.actLoading || s.book || s.wrap || s.got))
  const [panels, setPanels] = useState(false)
  useEffect(() => {
    if (need) setPanels(true)
  }, [need])
  // 入ったときは名前を大きく、4 秒たったら小さく
  const [big, setBig] = useState(true)
  useEffect(() => {
    if (phase !== 'inside') return
    setBig(true)
    const timer = setTimeout(() => setBig(false), 4000)
    return () => clearTimeout(timer)
  }, [phase, module])
  const key = (station?.modules.find((m) => m.id === module)?.key ?? 'destiny') as ModuleKey
  const name = t.modules[key] ?? t.modules.destiny
  const outer = station?.modules.flatMap((m) => m.hatches.filter((h) => !h.to && h.kind)) ?? []
  return (
    <div className={`iss-hud${touch ? ' touch' : ''}${activity ? ' in-act' : ''}`}>
      {phase === 'loading' && (
        <div className="iss-loading">
          <div className="iss-loading-title">{t.title}</div>
          <div className="iss-loading-text">{t.loading}</div>
        </div>
      )}
      <div className="iss-anchors">
        {ISS_SPOTS.map((id) => (
          <SpotDot key={id} id={id} />
        ))}
        {outer.map((h) => (
          <div key={h.id} className="iss-outer" data-hatch={h.id} ref={(el) => bindAnchorEl(`outer:${h.id}`, el)}>
            {t.outer[h.kind!]}
          </div>
        ))}
        <ActivityDots />
        <PickTag />
      </div>
      <div className={`iss-name${big ? ' big' : ''}`} data-module={module}>
        <b>{name.name}</b>
        <span>
          {t.nameSep}
          {name.sub}
        </span>
      </div>
      {phase === 'inside' && <PlanStrip station={station} />}
      <button className="iss-exit" onClick={closeIss}>
        {t.exit}
      </button>
      {phase === 'inside' && <IssMap station={station} />}
      {phase === 'inside' && <BookButton />}
      {phase === 'inside' && !moved && !spot && !activity && <div className="iss-help">{touch ? t.helpTouch : t.help}</div>}
      {spot && (
        <div className="iss-card" data-spot={spot}>
          <div className="iss-card-name">{t.spots[spot].name}</div>
          {t.spots[spot].lines.slice(0, 3).map((l, i) => (
            <p key={i}>{l}</p>
          ))}
          <button onClick={() => playSpot(null)}>{spot === 'bike' ? t.bikeOff : t.close}</button>
        </div>
      )}
      {panels && (
        <Suspense fallback={null}>
          <DayPanels station={station} />
        </Suspense>
      )}
      {touch && !activity && <Stick />}
      <div className="iss-moves" style={activity ? { display: 'none' } : undefined}>
        {touch && <Hold k="up" label={t.up} className="iss-up" />}
        {touch && <Hold k="down" label={t.down} className="iss-down" />}
        <button className="iss-flip" onClick={() => useIss.setState({ flips: useIss.getState().flips + 1 })}>
          {t.flip}
        </button>
      </div>
    </div>
  )
}
