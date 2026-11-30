import { Suspense, memo, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { Canvas } from '@react-three/fiber'
import { useDpr } from '../../state/quality'
import { QualityGovernor } from '../QualityGovernor'
import { useLang } from '../../i18n/lang'
import { ui } from '../../i18n'
import { isTouchDevice } from '../../state/input'
import { EARTH_FADE, HERO_COUNT, bindEarthKeys, chooseHero, closeCards, earthInput, earthNow, earthScene, leaveEarthTown, nextTalk, openCard, openTalk, startExhibit, toggleRide, useEarthTown } from '../../state/earthTown'
import { EarthWorld } from './EarthWorld'
import { EarthActors, HEROES, earthWalker, talkLines } from './EarthActors'
import { launch } from './earthLaunch'
import { GARDEN, ROCKETS, inGarden } from './townLayout'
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
  const who = useEarthTown((s) => s.who)
  if (talk === null) return null
  const lines = talkLines()
  const last = talk + 1 >= lines.length
  return (
    <div className="earth-talk" onPointerDown={(e) => e.stopPropagation()}>
      <b>{who === 'kid' ? ui().earthTown.kid.name : ui().earthTown.guide.name}</b>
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

/** 主人公を選ぶ（子ども 4 人）。はじめて町に入ったときと、「主人公」ボタンから */
function HeroPicker() {
  const hero = useEarthTown((s) => s.hero)
  const picking = useEarthTown((s) => s.picking)
  if (hero !== null && !picking) return null
  const base = import.meta.env.BASE_URL
  return (
    <div className="earth-hero" onPointerDown={(e) => e.stopPropagation()}>
      <b>{ui().earthTown.hero.title}</b>
      <div className="earth-hero-list">
        {Array.from({ length: HERO_COUNT }, (_, i) => (
          <button key={i} className={hero === i ? 'on' : ''} onClick={() => chooseHero(i)}>
            <img src={`${base}earth/hero-${i}.webp`} alt="" draggable={false} />
          </button>
        ))}
      </div>
      <small>{ui().earthTown.hero.sub}</small>
    </div>
  )
}

/** 打ち上げの秒読み（5 から）と「点火！」「リフトオフ！」 */
function Countdown() {
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 100)
    return () => window.clearInterval(id)
  }, [])
  const left = launch.next - earthNow()
  const c = ui().earthTown.count
  if (launch.ignite < 0 && left > 0 && left <= 5)
    return (
      <div className="earth-count">
        <small>{c.soon}</small>
        <b key={Math.ceil(left)}>{Math.ceil(left)}</b>
      </div>
    )
  if (launch.t >= 0 && launch.t < 6.5)
    return (
      <div className="earth-count">
        <b key={launch.t < 3 ? 'i' : 'l'} className="word">
          {launch.t < 3 ? c.ignite : c.liftoff}
        </b>
      </div>
    )
  return null
}

/** 行き先の印：ロケットの庭までの距離（着いたら消える） */
function GoalChip() {
  const goal = useEarthTown((s) => s.goal)
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!goal) return
    const id = window.setInterval(() => setTick((n) => n + 1), 300)
    return () => window.clearInterval(id)
  }, [goal])
  if (!goal) return null
  const d = Math.hypot(GARDEN.gate.x - earthWalker.x, GARDEN.gate.z - earthWalker.z)
  return (
    <div className="earth-goal">
      <i />
      {ui().earthTown.goal.garden}
      <b>{Math.round(d)} m</b>
    </div>
  )
}

/** ロケットの足もと：名前・高さ・自分の何倍か */
function RocketBanner() {
  const near = useEarthTown((s) => s.near)
  const hero = useEarthTown((s) => s.hero)
  const k = ROCKETS.find((r) => r.id === near)
  if (!k) return null
  const t = ui().earthTown.rocket[k.id]
  const mine = HEROES[hero ?? 0].height
  return (
    <div className="earth-rocket">
      <b>
        {t.name} <em>{k.h} m</em>
      </b>
      <strong>{ui().earthTown.times.replace('{n}', String(Math.round(k.h / mine)))}</strong>
      <small>
        {t.year}
        <br />
        {t.fact}
      </small>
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
  const kidNote = useEarthTown((s) => s.kidNote)
  const garden = useEarthTown((s) => s.garden)
  const riding = useEarthTown((s) => s.riding)
  const hero = useEarthTown((s) => s.hero)
  const picking = useEarthTown((s) => s.picking)
  const [run, setRun] = useState(false)
  useEffect(() => bindEarthKeys(), [])
  // 庭に着いたときのお知らせ（この町にいるあいだに着いたときだけ）
  const [gardenAt, setGardenAt] = useState(0)
  const hadGarden = useRef(garden)
  useEffect(() => {
    if (garden && !hadGarden.current) setGardenAt(earthNow())
    hadGarden.current = garden
  }, [garden])
  // 庭にいるか（場所の名前）
  const [inG, setInG] = useState(false)
  useEffect(() => {
    const id = window.setInterval(() => setInG(inGarden(earthWalker.x, earthWalker.z)), 400)
    return () => window.clearInterval(id)
  }, [])
  const stop = (e: RPointerEvent) => e.stopPropagation()
  const touch = isTouchDevice()
  const choosing = hero === null || picking
  const busy = talk !== null || card !== null || choosing
  const talkTo = near === 'guide' || near === 'kid' ? near : null
  const rocketNear = ROCKETS.some((r) => r.id === near)
  const exhibit = near === 'apollo17' || near === 'shuttle' || near === 'iss' ? near : null
  return (
    <div className="walk-ui earth-ui">
      <div className="walk-badge">
        <b>{ui().earthTown.town}</b>
        {inside ? ui().earthTown.area.museum : inG ? ui().earthTown.area.garden : ui().earthTown.area.street}
      </div>
      <div className="walk-buttons" onPointerDown={stop}>
        <button onClick={() => useEarthTown.setState({ picking: true })}>{ui().earthTown.hero.change}</button>
        <button title={ui().earthTown.backTip} onClick={() => leaveEarthTown()}>
          {ui().earthTown.back}
        </button>
      </div>
      {!busy && talkTo && (
        <button className="walk-sit earth-use" onPointerDown={stop} onClick={() => openTalk(talkTo)}>
          {talkTo === 'guide' ? ui().earthTown.talk : ui().earthTown.talkKid}
          <kbd>E</kbd>
        </button>
      )}
      {!busy && exhibit && (
        <button className="walk-sit earth-use" onPointerDown={stop} onClick={() => openCard(exhibit)}>
          {`${ui().earthTown.look}：${ui().earthTown.exhibit[exhibit].title}`}
          <kbd>E</kbd>
        </button>
      )}
      <TalkCard />
      <ExhibitCard />
      <HeroPicker />
      {!busy && <RocketBanner />}
      {!choosing && <Countdown />}
      {!busy && <GoalChip />}
      {!peopleReady && !choosing && <div className="walk-loading">{ui().earthTown.peopleLoading}</div>}
      {kidNote > 0 && !busy && !rocketNear && <TimedNote at={kidNote} secs={9} text={ui().earthTown.kid.call} />}
      {gardenAt > 0 && !busy && !rocketNear && <TimedNote at={gardenAt} secs={7} text={ui().earthTown.gardenArrived} />}
      <div className="walk-hint">{touch ? ui().earthTown.hint.touch : ui().earthTown.hint.pc}</div>
      <Stick />
      <div className="walk-pad" onPointerDown={stop}>
        {!inside && (
          <button className={riding ? 'on' : ''} onPointerDown={() => toggleRide()}>
            {riding ? ui().earthTown.rideOff : ui().earthTown.ride}
          </button>
        )}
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
