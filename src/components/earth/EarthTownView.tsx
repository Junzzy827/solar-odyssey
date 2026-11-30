import { Suspense, memo, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { Canvas } from '@react-three/fiber'
import { useDpr } from '../../state/quality'
import { QualityGovernor } from '../QualityGovernor'
import { useLang } from '../../i18n/lang'
import { ui } from '../../i18n'
import { isTouchDevice } from '../../state/input'
import { EARTH_FADE, bindEarthKeys, closeCards, earthInput, earthNow, earthScene, leaveEarthTown, nextTalk, openCard, openTalk, startExhibit, useEarthTown } from '../../state/earthTown'
import { EarthWorld } from './EarthWorld'
import { EarthActors, talkLines } from './EarthActors'
import '../walk/WalkView.css'
import './earthTown.css'

// 地球の町の場面。宇宙の場面とは別の Canvas で描く（そのあいだ宇宙の場面は止める）。

const EarthCanvas = memo(function EarthCanvas() {
  const dpr = useDpr(1.75)
  return (
    <Canvas shadows="percentage" dpr={dpr} gl={{ alpha: false }} camera={{ fov: 60, near: 0.1, far: 6000 }}>
      <Suspense fallback={null}>
        <EarthWorld />
        <EarthActors />
      </Suspense>
      <QualityGovernor />
    </Canvas>
  )
})

/** スマホの移動スティック（左下） */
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
    earthInput.stickX = Math.abs(x) < 0.12 ? 0 : x
    earthInput.stickY = Math.abs(y) < 0.12 ? 0 : y
    setKnob([x, y])
  }
  const end = () => {
    earthInput.stickX = 0
    earthInput.stickY = 0
    setKnob([0, 0])
  }
  return (
    <div
      className="eva-stick"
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
      <div className="eva-knob" style={{ transform: `translate(${knob[0] * 34}px, ${knob[1] * 34}px)` }} />
    </div>
  )
}

/** 少しのあいだだけ出すお知らせ */
function TimedNote({ at, secs, text }: { at: number; secs: number; text: string }) {
  const [, setTick] = useState(0)
  useEffect(() => {
    const t = window.setTimeout(() => setTick((n) => n + 1), Math.max(0, (at + secs + 0.1 - earthNow()) * 1000))
    return () => window.clearTimeout(t)
  }, [at, secs])
  if (earthNow() - at > secs) return null
  return <div className="walk-note">{text}</div>
}

/** 案内役との話（下のカード。押すと次へ） */
function TalkCard() {
  const talk = useEarthTown((s) => s.talk)
  if (talk === null) return null
  const lines = talkLines()
  const last = talk + 1 >= lines.length
  return (
    <div className="earth-talk" onPointerDown={(e) => e.stopPropagation()}>
      <b>{ui().earthTown.guide.name}</b>
      <p>{lines[talk]}</p>
      <button onClick={() => nextTalk(lines.length)}>
        {last ? ui().earthTown.guide.done : ui().earthTown.guide.next}
        <kbd>E</kbd>
      </button>
    </div>
  )
}

/** 展示の説明と「この時代へ行く」 */
function ExhibitCard() {
  const card = useEarthTown((s) => s.card)
  if (!card) return null
  const x = ui().earthTown.exhibit[card]
  return (
    <div className="earth-card" onPointerDown={(e) => e.stopPropagation()}>
      <b>{x.title}</b>
      <small>{x.year}</small>
      {x.text.map((t, i) => (
        <p key={i}>{t}</p>
      ))}
      <div className="earth-card-buttons">
        <button className="go" onClick={() => startExhibit(card)}>
          🚀 {ui().earthTown.exhibit.go}
        </button>
        <button onClick={closeCards}>{ui().earthTown.exhibit.close}</button>
      </div>
    </div>
  )
}

function EarthPanel() {
  useLang()
  const inside = useEarthTown((s) => s.inside)
  const near = useEarthTown((s) => s.near)
  const talk = useEarthTown((s) => s.talk)
  const card = useEarthTown((s) => s.card)
  const peopleReady = useEarthTown((s) => s.peopleReady)
  const launchNote = useEarthTown((s) => s.launchNote)
  const [run, setRun] = useState(false)
  useEffect(() => bindEarthKeys(), [])
  // 着いたときのお知らせは、通りから入ったときだけ（展示から帰ってきたときは出さない）
  const [note, setNote] = useState(() => useEarthTown.getState().start === 'street')
  useEffect(() => {
    const t = window.setTimeout(() => setNote(false), 9000)
    return () => window.clearTimeout(t)
  }, [])
  const stop = (e: RPointerEvent) => e.stopPropagation()
  const touch = isTouchDevice()
  const busy = talk !== null || card !== null
  return (
    <div className="walk-ui earth-ui">
      <div className="walk-badge">
        <b>{ui().earthTown.town}</b>
        {inside ? ui().earthTown.area.museum : ui().earthTown.area.street}
      </div>
      <div className="walk-buttons" onPointerDown={stop}>
        <button title={ui().earthTown.backTip} onClick={() => leaveEarthTown()}>
          {ui().earthTown.back}
        </button>
      </div>
      {!busy && near && (
        <button className="walk-sit earth-use" onPointerDown={stop} onClick={() => (near === 'guide' ? openTalk() : openCard(near))}>
          {near === 'guide' ? ui().earthTown.talk : `${ui().earthTown.look}：${ui().earthTown.exhibit[near].title}`}
          <kbd>E</kbd>
        </button>
      )}
      <TalkCard />
      <ExhibitCard />
      {!peopleReady && <div className="walk-loading">{ui().earthTown.peopleLoading}</div>}
      {note && !busy && <div className="walk-note">{ui().earthTown.arrived}</div>}
      {launchNote > 0 && !note && !busy && <TimedNote at={launchNote} secs={6} text={ui().earthTown.launchNote} />}
      <div className="walk-hint">{touch ? ui().earthTown.hint.touch : ui().earthTown.hint.pc}</div>
      <Stick />
      <div className="walk-pad" onPointerDown={stop}>
        <button
          className={run ? 'on' : ''}
          onPointerDown={() => {
            earthInput.run = !run
            setRun(!run)
          }}
        >
          {ui().earthTown.run}
        </button>
        <button onPointerDown={() => (earthInput.jump = true)}>{ui().earthTown.jump}</button>
      </div>
    </div>
  )
}

/** 画面をなぞって見回す。PC はクリックでマウスを固定して、動かすだけで見回す */
function useLookDrag() {
  const last = useRef<{ id: number; x: number; y: number } | null>(null)
  return {
    onPointerDown: (e: RPointerEvent) => {
      if (useEarthTown.getState().phase !== 'town') return
      if (e.pointerType === 'mouse' && e.target instanceof HTMLCanvasElement && !document.pointerLockElement && !isTouchDevice()) {
        void e.target.requestPointerLock?.()
        return
      }
      last.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    },
    onPointerMove: (e: RPointerEvent) => {
      const l = last.current
      if (!l || l.id !== e.pointerId) return
      const k = e.pointerType === 'touch' ? 0.006 : 0.004
      earthInput.lookX += (e.clientX - l.x) * k
      earthInput.lookY += (e.clientY - l.y) * k
      l.x = e.clientX
      l.y = e.clientY
    },
    onPointerUp: () => (last.current = null),
    onPointerCancel: () => (last.current = null),
  }
}

export function EarthTownView() {
  const phase = useEarthTown((s) => s.phase)
  const since = useEarthTown((s) => s.since)
  const scene3d = earthScene(phase)
  const look = useLookDrag()
  const [, setTick] = useState(0)
  // 幕が動いているあいだだけ描き直す
  useEffect(() => {
    if (phase === 'none') return
    let raf = 0
    const start = earthNow()
    const loop = () => {
      setTick((n) => n + 1)
      if (earthNow() - start < EARTH_FADE + 0.1) raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase])
  if (phase === 'none') return null
  const T = earthNow() - since
  const curtain = phase === 'fadeIn' || phase === 'leave' ? Math.min(1, T / EARTH_FADE) : Math.max(0, 1 - T / EARTH_FADE)
  return (
    <div className={scene3d ? 'surface-view solid walk-view earth-view' : 'surface-view walk-view earth-view'} {...look}>
      {scene3d && <EarthCanvas />}
      {scene3d && <EarthPanel />}
      <div className="surface-curtain" style={{ opacity: curtain, pointerEvents: curtain > 0.5 ? 'auto' : 'none' }} />
    </div>
  )
}
