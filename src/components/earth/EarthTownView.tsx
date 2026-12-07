import { Suspense, memo, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import { useDpr } from '../../state/quality'
import { QualityGovernor } from '../QualityGovernor'
import { useLang } from '../../i18n/lang'
import { ui } from '../../i18n'
import { isTouchDevice } from '../../state/input'
import { CHART_BODIES, CHEST_SPOTS, FIND_COLOR, FIND_IDS, PARTNER_GUESS, PASSWORD, RALLY_RIGHT, findCount, type ChartBody } from '../../state/earthRally'
import { openNavTab } from '../../ui/nav/registry'
import { SHOW_PHOTO, closeChart, closeKeyCard, closeShowEnd, endCere, endIntro, endShow, nextCere, nextIntro, openChart, openChest, sayPassword } from '../../state/earthTown'
import { EARTH_FADE, EXHIBITS, RALLY, RALLY_SEATS, VR_GOGGLES, answerRally, closeAward, closeParty, closeQuiz, openQuiz, rallyCount, rallyOpen, rallyStep, type RallyId, HERO_COUNT, bindEarthKeys, chooseHero, closeCards, earthGoal, flyShip, earthInput, openPass, closePass, startDeparture, DEPART, ARRIVE, skipArrive, earthNow, earthScene, leaveEarthTown, nextTalk, openCard, openScope, openTalk, setEarthNight, stampCount, startExhibit, toggleRide, touchExhibit, useEarthTown, type ExhibitId } from '../../state/earthTown'
import { EarthWorld } from './EarthWorld'
import { EarthActors, HEROES, earthWalker, heroName, partnerName, talkLines } from './EarthActors'
import { EarthDeparture, ShowSeats, WelcomeHome, departT, sceneT, showT } from './EarthDeparture'
import { launch } from './earthLaunch'
import { BEACH, ROCKETS, atObservatory, goalAt, inFuture, inGarden, inOldRoom } from './townLayout'
import { Dusk, ScopePanel, SkySearch } from './EarthTelescope'
import { touchStep } from './EarthMuseumPlay'
import { applause, fanfare, tick } from './earthSound'
import '../walk/WalkView.css'
import './earthTown.css'

// 地球の町の場面。宇宙の場面とは別の Canvas で描く（そのあいだ宇宙の場面は止める）。

/** 町の絵を読み終えたか見る：読み込みが止まって 0.8 秒たったら「描ける」。遅い回線・遅い機械でも、25 秒（本当の時間）で表紙を開ける */
function WorldReady() {
  const t = useRef({ quiet: 0, born: earthNow(), last: earthNow() })
  useFrame(() => {
    if (useEarthTown.getState().worldReady) return
    const s = t.current
    const now = earthNow()
    s.quiet = useProgress.getState().active ? 0 : s.quiet + Math.min(now - s.last, 0.5)
    s.last = now
    if ((now - s.born > 1.5 && s.quiet > 0.8) || now - s.born > 25) useEarthTown.setState({ worldReady: true })
  })
  return null
}

/** 表紙：町の絵を読み終えるまで、町の写真と名前と読み込みの棒を出す（前は真っ黒だった）。読み終えたら、ふわっと消える */
function Cover() {
  const ready = useEarthTown((s) => s.worldReady)
  const { progress } = useProgress()
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (!ready) return setGone(false)
    const id = window.setTimeout(() => setGone(true), 900)
    return () => window.clearTimeout(id)
  }, [ready])
  if (gone) return null
  const base = import.meta.env.BASE_URL
  const w = ui().earthTown.world
  return (
    <div className={`earth-cover${ready ? ' out' : ''}`} style={{ backgroundImage: `url(${base}earth/cover.webp)` }}>
      <div className="earth-cover-title">
        <small>{w.welcome}</small>
        <b>{w.town}</b>
        <em>{w.townSub}</em>
      </div>
      <div className="earth-cover-bar">
        <i style={{ width: `${Math.max(4, Math.min(100, progress))}%` }} />
        <span>{ui().earthTown.loading}</span>
      </div>
    </div>
  )
}

/** 搭乗券：未来のコーナーで船をえらぶと出る。「発射台へ」で旅立ちの場面 */
function PassCard() {
  const id = useEarthTown((s) => s.pass)
  const hero = useEarthTown((s) => s.hero)
  if (!id) return null
  const t = ui().earthTown.depart
  const ship = ui().ships[id]
  const day = new Date()
  return (
    <div className="earth-pass-wrap" onPointerDown={(e) => e.stopPropagation()}>
      <div className="earth-pass">
        <header>
          <b>{t.pass}</b>
          <small>{t.passSub}</small>
        </header>
        <div className="earth-pass-body">
          <img src={`${import.meta.env.BASE_URL}earth/hero-${hero ?? 0}.webp`} alt="" draggable={false} />
          <dl>
            <dt>{t.passenger}</dt>
            <dd>{heroName()}</dd>
            <dt>{t.ship}</dt>
            <dd>{ship.name}</dd>
            <dt>{t.from}</dt>
            <dd>{t.fromName}</dd>
            <dt>{t.to}</dt>
            <dd>{t.toName}</dd>
            <dt>{t.route}</dt>
            <dd>{t.routeName}</dd>
            <dt>{t.gate}</dt>
            <dd>
              {t.gateName} · {`${day.getFullYear()}.${day.getMonth() + 1}.${day.getDate()}`}
            </dd>
          </dl>
        </div>
        <div className="earth-card-buttons">
          <button className="go" onClick={() => startDeparture(id)}>
            {t.board}
          </button>
          <button onClick={closePass}>{t.close}</button>
        </div>
      </div>
    </div>
  )
}

/** 旅立ちの場面の字：はじめの暗転、秒読み、見送り、発射、とばす */
function DepartOverlay() {
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 100)
    return () => window.clearInterval(id)
  }, [])
  const ship = useEarthTown((s) => s.departShip)
  const t = departT()
  // 秒読みの音（最後の 5 秒）
  const last = useRef(99)
  const n = Math.ceil(DEPART.ignite - t)
  useEffect(() => {
    if (n === last.current || n > 5 || n < 0) return
    last.current = n
    tick(n === 0)
  }, [n])
  // 場面の終わり：軌道で待つ船へ（場面の時計で数える。止まっていた時間は数えない）
  const over = !!ship && t >= DEPART.end
  useEffect(() => {
    if (over && ship) flyShip(ship)
  }, [over, ship])
  if (t < 0 || !ship) return null
  const d = ui().earthTown.depart
  const left = DEPART.ignite - t
  const curtain = t < DEPART.fade ? 1 - t / DEPART.fade : t > DEPART.out ? Math.min(1, (t - DEPART.out) / (DEPART.end - DEPART.out - 0.1)) : 0
  return (
    <>
      <div className="earth-cine on" />
      {t > 0.8 && t < DEPART.tele && <div className="earth-depart-note">{d.wave}</div>}
      {left > 0 && left <= 5.5 && t >= 0.8 && (
        <div className="earth-count earth-depart-count">
          <small>{d.count}</small>
          <b>T−00:{String(Math.ceil(left)).padStart(2, '0')}</b>
        </div>
      )}
      {t > DEPART.ignite + 1.2 && t < DEPART.wide && <div className="earth-depart-note big">{d.liftoff}</div>}
      {t >= DEPART.wide + 0.6 && t < DEPART.out && <div className="earth-depart-note">{d.orbit.replace('{ship}', ui().ships[ship].name)}</div>}
      <button className="earth-depart-skip" onPointerDown={(e) => e.stopPropagation()} onClick={() => flyShip(ship)}>
        {d.skip}
      </button>
      <div className="earth-depart-curtain" style={{ opacity: curtain }} />
    </>
  )
}

/** 打ち上げの日（物語の終わり）の字：「3 日後」の幕 → 招待席の 2 人 → 秒読み → 発射 → 2 人のひとこと → 暗転して、おわりのカード */
function ShowOverlay() {
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 100)
    return () => window.clearInterval(id)
  }, [])
  const t = showT() ?? 0
  const last = useRef(99)
  const n = Math.ceil(DEPART.ignite - t)
  useEffect(() => {
    if (n === last.current || n > 5 || n < 0) return
    last.current = n
    tick(n === 0)
  }, [n])
  // 上がって少ししたら、見ている人たちの拍手
  const clap = t > DEPART.ignite + 2.5
  useEffect(() => {
    if (clap) applause()
  }, [clap])
  const over = t >= DEPART.end
  useEffect(() => {
    if (over) endShow()
  }, [over])
  const d = ui().earthTown.show
  const left = DEPART.ignite - t
  // 「3 日後」の幕は真っ黒のまま、明けるときにゆっくり
  const curtain = t < -0.5 ? 1 : t < DEPART.fade ? 1 - (t + 0.5) / (DEPART.fade + 0.5) : t > DEPART.out ? Math.min(1, (t - DEPART.out) / (DEPART.end - DEPART.out - 0.1)) : 0
  const line = t > 0.8 && t < DEPART.tele + 0.4 ? d.lines[0] : t >= DEPART.wide + 0.4 && t < DEPART.wide + 2.1 ? d.lines[1] : t >= DEPART.wide + 2.1 && t < SHOW_PHOTO.turn ? d.lines[2] : t >= SHOW_PHOTO.turn && t < SHOW_PHOTO.snap ? d.lines[3] : null
  // シャッターの白い光（0.5 秒）
  const flash = t >= SHOW_PHOTO.snap && t < SHOW_PHOTO.snap + 0.5 ? 1 - (t - SHOW_PHOTO.snap) / 0.5 : 0
  // 台をはなれてからの、ロケットの時計の秒（場面は 2.4 倍の速回し。点火から 3 秒は、台の上でふかす）
  const up = (t - DEPART.ignite) * 2.4 - 3
  return (
    <>
      <div className="earth-cine on" />
      {line && (
        <div className="earth-depart-note earth-show-line">
          <em>{line.who === 'me' ? heroName() : line.who === 'guide' ? ui().earthTown.guide.name : partnerName()}</em>
          {names(line.text)}
        </div>
      )}
      {/* 放送の時計：秒読みのあとは、打ち上げからの時間（大きな字のさけびは出さない） */}
      {t >= 0.8 && t < SHOW_PHOTO.turn && (
        <div className="earth-count earth-depart-count">
          <small>{up >= 0 ? d.liftoff : d.count}</small>
          <b>{up >= 0 ? `T+00:${String(Math.min(59, Math.floor(up))).padStart(2, '0')}` : `T−00:${String(Math.max(0, Math.ceil(left))).padStart(2, '0')}`}</b>
        </div>
      )}
      <button className="earth-depart-skip" onPointerDown={(e) => e.stopPropagation()} onClick={endShow}>
        {d.skip}
      </button>
      <div className="earth-depart-curtain" style={{ opacity: curtain }} />
      {flash > 0 && <div className="earth-show-flash" style={{ opacity: flash }} />}
      {t < -0.4 && (
        <div className="earth-show-title">
          <b>{d.title}</b>
          <small>{d.sub}</small>
        </div>
      )}
    </>
  )
}

/** 物語のおわりのカード（打ち上げの日のあと） */
function ShowEndCard() {
  const on = useEarthTown((s) => s.showEnd)
  const photo = useEarthTown((s) => s.showPhoto)
  if (!on) return null
  const d = ui().earthTown.show
  return (
    <div className="earth-party earth-show-end" onPointerDown={(e) => e.stopPropagation()}>
      <div className="earth-party-card">
        <small>{d.endSub}</small>
        {photo && (
          <figure className="earth-show-photo">
            <img src={photo} alt="" draggable={false} />
            <figcaption>{names(d.photo)}</figcaption>
          </figure>
        )}
        <b>{d.end}</b>
        <p>{names(d.endText)}</p>
        <div className="earth-show-end-btns">
          <button onClick={closeShowEnd}>
            {d.walk}
            <kbd>E</kbd>
          </button>
          <button
            onClick={() => {
              closeShowEnd()
              leaveEarthTown()
            }}
          >
            {d.space}
          </button>
          <button
            onClick={() => {
              closeShowEnd()
              leaveEarthTown(() => openNavTab('play'))
            }}
          >
            {d.more}
          </button>
        </div>
      </div>
    </div>
  )
}

/** おかえりの場面の字：空から船が降りてくる → 着いた → 暗転して町へ */
function ArriveOverlay() {
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 100)
    return () => window.clearInterval(id)
  }, [])
  const sc = sceneT()
  const over = !!sc && sc.mode === 'down' && sc.t >= ARRIVE.end
  useEffect(() => {
    if (over) skipArrive()
  }, [over])
  if (!sc || sc.mode !== 'down') return null
  const t = sc.t
  const d = ui().earthTown.home
  const curtain = t < ARRIVE.fade ? 1 - t / ARRIVE.fade : t > ARRIVE.out ? Math.min(1, (t - ARRIVE.out) / (ARRIVE.end - ARRIVE.out - 0.1)) : 0
  return (
    <>
      <div className="earth-cine on" />
      {t > 0.8 && t < ARRIVE.land && <div className="earth-depart-note">{d.coming}</div>}
      {t >= ARRIVE.land && <div className="earth-depart-note big">{d.landed}</div>}
      <button className="earth-depart-skip" onPointerDown={(e) => e.stopPropagation()} onClick={skipArrive}>
        {ui().earthTown.depart.skip}
      </button>
      <div className="earth-depart-curtain" style={{ opacity: curtain }} />
    </>
  )
}

/** 冒頭の場面の字（段階 2）：映画の帯、1 行目は発射台の札、話す人の顔と名前とセリフ。押すと次へ */
function IntroOverlay() {
  const line = useEarthTown((s) => s.introLine)
  const hero = useEarthTown((s) => s.hero) ?? 0
  const t = ui().earthTown.intro
  const l = t.lines[line]
  if (!l) return null
  const me = l.who === 'me'
  const face = me ? hero : 1 - hero
  return (
    <div className="earth-intro" onPointerDown={(e) => e.stopPropagation()} onClick={() => nextIntro(t.lines.length)}>
      <div className="earth-cine on" />
      {line === 0 && <div className="earth-intro-tag">{t.tag}</div>}
      <div className={`earth-intro-say${me ? ' me' : ''}`} key={line}>
        <img src={`${import.meta.env.BASE_URL}earth/hero-face-${face}.webp`} alt="" draggable={false} />
        <div>
          <b>{me ? heroName() : partnerName()}</b>
          <p>{l.text}</p>
        </div>
        <button>
          {t.next}
          <kbd>E</kbd>
        </button>
      </div>
      <button
        className="earth-depart-skip"
        onClick={(e) => {
          e.stopPropagation()
          endIntro()
        }}
      >
        {t.skip}
      </button>
    </div>
  )
}

/** {me}・{partner} を名前に */
const names = (text: string) => text.split('{me}').join(heroName()).split('{partner}').join(partnerName())

/** 表彰式の場面（段階 3c）：受付の前で、リナが 2 人の名前を呼ぶ。拍手と紙ふぶき、メダル、ごほうびは打ち上げの日の見学席 */
function CereOverlay() {
  const line = useEarthTown((s) => s.cereLine)
  const hero = useEarthTown((s) => s.hero) ?? 0
  const t = ui().earthTown.rally.cere
  const l = t.lines[line]
  useEffect(() => {
    // 名前を呼ばれたら拍手、メダルでファンファーレ
    if (line === 1) applause(4.5)
    if (line === 3) {
      fanfare()
      window.setTimeout(() => applause(3), 900)
    }
  }, [line])
  if (!l) return null
  const who = l.who
  const face = who === 'me' ? hero : 1 - hero
  return (
    <div className="earth-intro earth-cere" onPointerDown={(e) => e.stopPropagation()} onClick={() => nextCere(t.lines.length)}>
      <div className="earth-cine on" />
      {line === 0 && <div className="earth-intro-tag">{t.tag}</div>}
      <div className={`earth-intro-say ${who}`} key={line}>
        {who === 'guide' ? <em className="earth-cere-mic">🎤</em> : <img src={`${import.meta.env.BASE_URL}earth/hero-face-${face}.webp`} alt="" draggable={false} />}
        <div>
          <b>{who === 'me' ? heroName() : who === 'partner' ? partnerName() : ui().earthTown.guide.name}</b>
          <p>{names(l.text)}</p>
        </div>
        <button>
          {t.next}
          <kbd>E</kbd>
        </button>
      </div>
      <button
        className="earth-depart-skip"
        onClick={(e) => {
          e.stopPropagation()
          endCere()
        }}
      >
        {t.skip}
      </button>
    </div>
  )
}

/** はじめの打ち上げをカメラが追うあいだ、映画のように上下に黒い帯 */
function useLaunchCine() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const id = window.setInterval(() => setOn(launch.cine), 120)
    return () => window.clearInterval(id)
  }, [])
  return on
}
function CineBars() {
  const on = useLaunchCine()
  return <div className={`earth-cine${on ? ' on' : ''}`} />
}

const EarthCanvas = memo(function EarthCanvas() {
  const dpr = useDpr(1.75)
  return (
    <Canvas shadows="percentage" dpr={dpr} gl={{ alpha: false }} camera={{ fov: 60, near: 0.1, far: 30000 }}>
      <Suspense fallback={null}>
        <EarthWorld />
        <EarthActors />
        <EarthDeparture />
        <ShowSeats />
        <WelcomeHome />
      </Suspense>
      <WorldReady />
      {/* スマホ：画像は一辺 512 まで（iPhone のメモリ不足でページが落ちないように。2026-12-04） */}
      <QualityGovernor phoneMaxTexture={512} />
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
      <b>{who === 'kid' ? partnerName() : who === 'astro' ? ui().earthTown.astro.name : ui().earthTown.guide.name}</b>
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
          🥽 {ui().earthTown.exhibit.go}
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

/** 打ち上げの時計（本物の中継のような T− / T+）。秒読みは 10 秒前から、上がってから 30 秒まで */
function Countdown() {
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 100)
    return () => window.clearInterval(id)
  }, [])
  const left = launch.next - earthNow()
  const c = ui().earthTown.count
  const before = launch.ignite < 0 && left > 0 && left <= 10
  const after = launch.t >= 0 && launch.t < 30
  if (!before && !after) return null
  const sec = before ? Math.ceil(left) : Math.floor(launch.t)
  const state = after ? (launch.t < 3 ? c.ignite : c.liftoff) : ''
  return (
    <div className={`earth-count${after ? ' go' : ''}`}>
      <small>{c.soon}</small>
      <b>
        T{before ? '−' : '+'}00:{String(sec).padStart(2, '0')}
      </b>
      {state && <em>{state}</em>}
    </div>
  )
}

/** 行き先の印：次に行く所の名前と、そこまでの距離 */
function GoalChip() {
  const goal = useEarthTown((s) => earthGoal(s))
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!goal) return
    const id = window.setInterval(() => setTick((n) => n + 1), 300)
    return () => window.clearInterval(id)
  }, [goal])
  if (!goal) return null
  const at = goalAt(goal)
  const d = Math.hypot(at.x - earthWalker.x, at.z - earthWalker.z)
  return (
    <div className="earth-goal">
      <i />
      {ui().earthTown.goal[goal]}
      <b>{Math.round(d)} m</b>
    </div>
  )
}

/** 宇宙VRラリーの小さなカード（左上）：何問解けたか・次の一歩。答えられる問いがあれば「答える」 */
function RallyChip() {
  const key = useEarthTown((s) => {
    if (!s.passport) return 'none'
    const st = rallyStep(s)
    return `${rallyCount(s.rally)}|${st ? (st.kind === 'play' || st.kind === 'answer' ? `${st.kind}:${st.id}` : st.kind) : 'done'}`
  })
  const prevN = useRef(key.split('|')[0])
  const [glow, setGlow] = useState(false)
  useEffect(() => {
    const n = key.split('|')[0]
    if (n === prevN.current) return
    prevN.current = n
    setGlow(true)
    const id = window.setTimeout(() => setGlow(false), 4000)
    return () => window.clearTimeout(id)
  }, [key])
  const chest = useEarthTown((s) => s.chest)
  const t = ui().earthTown.rally
  if (key === 'none') return null
  const [n, step] = key.split('|')
  const [kind, id] = step.split(':') as [string, RallyId | undefined]
  return (
    <div className={`earth-quest earth-rally-chip${glow ? ' glow' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
      <header>
        <b>{t.title}</b>
        <small>{t.count.replace('{n}', n)}</small>
      </header>
      {kind === 'done' ? (
        <p className="all">{t.done}</p>
      ) : kind === 'finish' ? (
        <p className="all">{t.finish}</p>
      ) : kind === 'chest' ? (
        <p>
          🗝 {t.chest.chip}
          <small className="earth-chip-where">{t.chest.where[CHEST_SPOTS[Math.max(0, chest)]]}</small>
        </p>
      ) : kind === 'chart' ? (
        <p>📜 {t.chart.chip}</p>
      ) : kind === 'answer' && id ? (
        <button className="earth-rally-answer" onClick={() => openQuiz(id)}>
          ✏️ {t.next.answer}
        </button>
      ) : (
        id && <p>{t.play.replace('{where}', t.q[id].where)}</p>
      )}
    </div>
  )
}

/** 謎解き用紙の問い 1 つ：Q 番号・問い・答えの空欄（まだ：？？？と鍵・答えられる：「答える」・答えた：手書きの答えと「正解」の印） */
function RallyRow({ id, n }: { id: RallyId; n: number }) {
  const done = useEarthTown((s) => !!s.rally[id])
  const open = useEarthTown((s) => rallyOpen(id, s))
  const t = ui().earthTown.rally
  const q = t.q[id]
  return (
    <li className={`earth-sheet-q${done ? ' done' : open ? ' ready' : ''}`}>
      <em>Q{n}</em>
      <div>
        <p>{q.q}</p>
        <div className="blank">
          {done ? (
            <>
              <b>{q.choices[RALLY_RIGHT[id]]}</b>
              <i>{t.ok2}</i>
            </>
          ) : open ? (
            <button onClick={() => openQuiz(id)}>{t.answer}</button>
          ) : (
            <span>
              ？？？<small>🔒 {q.where}</small>
            </span>
          )}
        </div>
      </div>
    </li>
  )
}
/** 手帳のスタンプ 1 つ（押してあれば日付、まだなら条件） */
function Stamp({ id, at, pop }: { id: ExhibitId; at?: number; pop?: boolean }) {
  const t = ui().earthTown
  const day = at ? new Date(at) : null
  return (
    <div className={`earth-stamp ${id}${at ? ' on' : ''}${pop ? ' pop' : ''}`}>
      <em>{id === 'apollo17' ? '🌙' : id === 'shuttle' ? '🛰' : '🏠'}</em>
      <b>{t.passport.name[id]}</b>
      <small>{day ? `${day.getFullYear()}.${day.getMonth() + 1}.${day.getDate()}` : t.passport.hint[id]}</small>
    </div>
  )
}

/** ラリーカード（謎解き用紙）：方眼の紙に、上に帯と参加者の札、4 つの問いと答えの空欄、VR の印、星さがし */
function PassportCard() {
  const book = useEarthTown((s) => s.book)
  const stamps = useEarthTown((s) => s.stamps)
  const hero = useEarthTown((s) => s.hero)
  const n = useEarthTown((s) => rallyCount(s.rally))
  const done = useEarthTown((s) => s.rallyDone > 0)
  const chart = useEarthTown((s) => s.chart)
  if (!book) return null
  const t = ui().earthTown.rally
  return (
    <div className="earth-book earth-sheet" onPointerDown={(e) => e.stopPropagation()}>
      <header>
        <div className="band">
          <small>{ui().earthTown.world.booth.sub}</small>
          <b>{t.title}</b>
        </div>
        <div className="id">
          <img src={`${import.meta.env.BASE_URL}earth/hero-${hero ?? 0}.webp`} alt="" draggable={false} />
          <small>{t.solved}</small>
          <strong>
            {n}
            <span>/{RALLY.length}</span>
          </strong>
        </div>
      </header>
      <p className="lead">{done ? t.done : n < RALLY.length ? t.sub : chart ? t.finish : t.toTreasure}</p>
      <ol className="earth-sheet-qs">
        {RALLY.map((id, i) => (
          <RallyRow key={id} id={id} n={i + 1} />
        ))}
      </ol>
      <TreasureRow />
      <div className="earth-sheet-foot">
        <small>{t.vrMarks}</small>
        <div className="earth-stamps small">
          {EXHIBITS.map((id) => (
            <Stamp key={id} id={id} at={stamps[id]} />
          ))}
        </div>
      </div>
      <Keepsakes />
      {done && <div className="earth-sheet-clear">CLEAR</div>}
      <SkySearch />
      <button onClick={closeCards}>{ui().earthTown.passport.close}</button>
    </div>
  )
}

/** ミニロケットの絵（見つけた色でぬる。まだのものは点線のりんかく） */
function RocketMark({ color }: { color: string | null }) {
  return (
    <svg viewBox="0 0 24 32" className={color ? 'on' : ''} aria-hidden>
      <path d="M12 2c4 4 5.5 9 5.5 14v7h-11v-7C6.500 11 8 6 12 2z" fill={color ? '#f8f5ec' : 'none'} stroke={color ? '#16233f' : '#9aa2b4'} strokeWidth="1.4" strokeDasharray={color ? undefined : '2.4 2'} />
      {color && <path d="M12 2c2.300 2.300 3.700 4.800 4.600 7.500H7.400C8.300 6.800 9.700 4.300 12 2z" fill={color} />}
      {color && <circle cx="12" cy="14.500" r="2.200" fill="#16233f" />}
      <path d="M6.500 19l-4 6h4zM17.500 19l4 6h-4z" fill={color ?? 'none'} stroke={color ? '#16233f' : '#9aa2b4'} strokeWidth="1.2" strokeDasharray={color ? undefined : '2.4 2'} />
      {color && <path d="M9.500 23h5l-2.500 6z" fill="#f2b632" />}
    </svg>
  )
}

/** 謎解き用紙の下：道中で見つけたミニロケットと、打ち上げの日の記念写真（段階 5） */
function Keepsakes() {
  const finds = useEarthTown((s) => s.finds)
  const photo = useEarthTown((s) => s.showPhoto)
  const launchDay = useEarthTown((s) => s.launchDay)
  const t = ui().earthTown.finds
  const n = findCount(finds)
  return (
    <div className="earth-sheet-keep">
      <div className="rockets">
        <small>
          {t.title} <b>{n}</b>/{FIND_IDS.length}
        </small>
        <div>
          {FIND_IDS.map((id) => (
            <RocketMark key={id} color={finds[id] ? FIND_COLOR[id] : null} />
          ))}
        </div>
        <small className="tip">{n === FIND_IDS.length ? t.all : t.tip}</small>
      </div>
      {launchDay && photo && (
        <figure>
          <img src={photo} alt="" draggable={false} />
          <figcaption>{t.photo}</figcaption>
        </figure>
      )}
    </div>
  )
}

/** ミニロケットを見つけたときの上の一言 */
function FindNote() {
  const at = useEarthTown((s) => s.findAt)
  const n = useEarthTown((s) => findCount(s.finds))
  if (!at) return null
  const t = ui().earthTown.finds
  return <TimedNote at={at} secs={6} text={(n === FIND_IDS.length ? t.foundAll : t.found).replace('{n}', String(n))} />
}

/** 謎解き用紙の下：宝のありか（6 問そろうと出る）・カギ・星図の合言葉 */
function TreasureRow() {
  const chest = useEarthTown((s) => s.chest)
  const key = useEarthTown((s) => s.key)
  const chart = useEarthTown((s) => s.chart)
  const t = ui().earthTown.rally
  return (
    <div className={`earth-sheet-treasure${chest >= 0 ? ' on' : ''}`}>
      <em>🗺</em>
      <div>
        <b>{t.chest.title}</b>
        {chest < 0 ? (
          <span className="locked">🔒 {t.chest.locked}</span>
        ) : (
          <span className="where">{t.chest.where[CHEST_SPOTS[chest]]}</span>
        )}
        {key && (
          <div className="row">
            <button onClick={() => useEarthTown.setState({ keyCard: true })}>{t.key.open}</button>
            {chart && <i>{t.chart.done}</i>}
          </div>
        )}
      </div>
    </div>
  )
}

/** 宝箱のカギ：星図の合言葉のなぞなぞ 4 つ */
function KeyCard() {
  const on = useEarthTown((s) => s.keyCard)
  if (!on) return null
  const t = ui().earthTown.rally.key
  return (
    <div className="earth-quiz-wrap" onPointerDown={(e) => e.stopPropagation()}>
      <div className="earth-quiz earth-sheet-paper earth-key">
        <header>
          <em>🗝</em>
          <b>{t.title}</b>
        </header>
        <p className="q">{t.sub}</p>
        <ol className="earth-key-lines">
          {t.lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ol>
        <div className="earth-card-buttons">
          <button className="go" onClick={closeKeyCard}>
            {t.ok}
          </button>
        </div>
      </div>
    </div>
  )
}

/** 惑星の絵（丸に色。土星は輪） */
function Planet({ id }: { id: ChartBody }) {
  return <i className={`earth-planet ${id}`} />
}

/** 星図の合言葉：惑星の絵を 4 つ、順にえらんで言う */
function ChartCard() {
  const on = useEarthTown((s) => s.chartCard)
  const done = useEarthTown((s) => s.chart)
  const [seq, setSeq] = useState<ChartBody[]>([])
  const [wrong, setWrong] = useState(0)
  const [right, setRight] = useState(false)
  useEffect(() => {
    setSeq([])
    setWrong(0)
    setRight(false)
  }, [on])
  if (!on) return null
  const t = ui().earthTown.rally.chart
  const pick = (b: ChartBody) => {
    if (right || seq.length >= PASSWORD.length) return
    setSeq([...seq, b])
    tick(true)
  }
  const say = () => {
    if (sayPassword(seq)) {
      setRight(true)
      fanfare()
    } else {
      setWrong((n) => n + 1)
      setSeq([])
      tick(false)
    }
  }
  return (
    <div className="earth-quiz-wrap" onPointerDown={(e) => e.stopPropagation()}>
      <div className={`earth-quiz earth-sheet-paper earth-chart${right || done ? ' right' : ''}`}>
        <header>
          <em>📜</em>
          <b>{t.title}</b>
        </header>
        <p className="q">{t.sub}</p>
        <div className="earth-chart-slots">
          {PASSWORD.map((_, i) => (
            <span key={i} className={seq[i] ? 'on' : ''}>
              <small>{'①②③④'[i]}</small>
              {seq[i] && (
                <>
                  <Planet id={seq[i]} />
                  <b>{t.names[seq[i]]}</b>
                </>
              )}
            </span>
          ))}
        </div>
        {!right && (
          <div className="earth-chart-bodies">
            {CHART_BODIES.map((b) => (
              <button key={b} onClick={() => pick(b)} disabled={seq.length >= PASSWORD.length}>
                <Planet id={b} />
                <span>{t.names[b]}</span>
              </button>
            ))}
          </div>
        )}
        {right && <i className="earth-quiz-stamp">{ui().earthTown.rally.ok2}</i>}
        {right ? <p className="note ok">{t.right}</p> : wrong > 0 && <p className="note" key={wrong}>{t.wrong}</p>}
        <div className="earth-card-buttons">
          {right ? (
            <button className="go" onClick={closeChart}>
              {t.ok}
            </button>
          ) : (
            <>
              <button className="go" disabled={seq.length < PASSWORD.length} onClick={say}>
                {t.say}
              </button>
              <button onClick={() => setSeq([])}>{t.clear}</button>
              <button onClick={closeChart}>{t.later}</button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** 問いのカード：3 つからえらぶ。ちがえばヒント（もう一度えらべる）、正しければカードに書く */
function QuizCard() {
  const id = useEarthTown((s) => s.quiz)
  const hero = useEarthTown((s) => s.hero) ?? 0
  const [wrong, setWrong] = useState<number[]>([])
  const [right, setRight] = useState(false)
  useEffect(() => {
    setWrong([])
    setRight(false)
  }, [id])
  if (!id) return null
  const t = ui().earthTown.rally
  const q = t.q[id]
  const pick = (i: number) => {
    if (right) return
    if (answerRally(id, i)) {
      setRight(true)
      fanfare()
    } else {
      setWrong((w) => [...w, i])
      tick(false)
    }
  }
  // 相棒のひとこと：はじめは VR の感想と予想。答えたあとは、いっしょに喜ぶ（予想がはずれていたら、みとめる）・ヒントを思い出す
  const guess = PARTNER_GUESS[id]
  const buddy = right
    ? guess === RALLY_RIGHT[id]
      ? t.buddy.right
      : t.buddy.rightFixed
    : wrong.length > 0
      ? `${t.buddy.wrong} ${q.hint}`
      : t.buddy.say[id].replace('{guess}', q.choices[guess])
  return (
    <div className="earth-quiz-wrap" onPointerDown={(e) => e.stopPropagation()}>
      <div className={`earth-quiz earth-sheet-paper${right ? ' right' : ''}`}>
        <header>
          <em>Q{RALLY.indexOf(id) + 1}</em>
          <b>{t.title}</b>
          <small>{q.where}</small>
        </header>
        <p className="q">{q.q}</p>
        <div className="earth-quiz-buddy" key={`${right}-${wrong.length}`}>
          <img src={`${import.meta.env.BASE_URL}earth/hero-face-${1 - hero}.webp`} alt="" draggable={false} />
          <p>
            <b>{partnerName()}</b>
            {names(buddy)}
          </p>
        </div>
        <div className="earth-quiz-choices">
          {q.choices.map((c, i) => (
            <button key={i} className={wrong.includes(i) ? 'wrong' : right && RALLY_RIGHT[id] === i ? 'right' : ''} disabled={wrong.includes(i) || right} onClick={() => pick(i)}>
              {c}
            </button>
          ))}
        </div>
        {right && <i className="earth-quiz-stamp">{t.ok2}</i>}
        {right && <p className="note ok">{t.right}</p>}
        <div className="earth-card-buttons">
          {right ? (
            <button className="go" onClick={closeQuiz}>
              {t.ok}
            </button>
          ) : (
            <button onClick={closeQuiz}>{t.later}</button>
          )}
        </div>
      </div>
    </div>
  )
}

/** 表彰のカード（表彰式の場面のあと）：先着 5 名の 5 人目。4 つの席の人と、きみたち 2 人。メダルと見学席 */
function AwardCard() {
  const on = useEarthTown((s) => s.award)
  const hero = useEarthTown((s) => s.hero)
  const seen = useEarthTown((s) => s.launchDay)
  useEffect(() => {
    if (!on) return
    const id = window.setTimeout(fanfare, 300)
    return () => window.clearTimeout(id)
  }, [on])
  if (!on) return null
  const a = ui().earthTown.rally.award
  return (
    <div className="earth-party earth-award" onPointerDown={(e) => e.stopPropagation()} onClick={closeAward}>
      <div className="earth-party-card">
        <small>{a.sub}</small>
        <b>🏅 {a.title}</b>
        <div className="earth-award-seats">
          {Array.from({ length: RALLY_SEATS }, (_, i) =>
            i < RALLY_SEATS - 1 ? (
              <span key={i}>{i + 1}</span>
            ) : (
              <span key={i} className="me">
                <img src={`${import.meta.env.BASE_URL}earth/hero-${hero ?? 0}.webp`} alt="" draggable={false} />
                <img src={`${import.meta.env.BASE_URL}earth/hero-${1 - (hero ?? 0)}.webp`} alt="" draggable={false} />
                <em>{a.seat}</em>
              </span>
            ),
          )}
        </div>
        <p>{names(a.text)}</p>
        <p className="prize">🥇 {a.prize}</p>
        <p className="prize">🚀 {a.seats}</p>
        <button>
          {seen ? a.ok : a.next}
          <kbd>E</kbd>
        </button>
      </div>
    </div>
  )
}

/** VR ゴーグル：かける（レンズの形にまわりが暗くなり、とじる）・外す（ひらいて町がもどる） */
function VrGoggles() {
  const on = useEarthTown((s) => s.vrOn)
  const off = useEarthTown((s) => s.vrOff)
  const ready = useEarthTown((s) => s.worldReady)
  const [, setTick] = useState(0)
  const showOff = off > 0 && ready
  useEffect(() => {
    if (!showOff) return
    const id = window.setTimeout(() => useEarthTown.setState({ vrOff: 0 }), 1700)
    return () => window.clearTimeout(id)
  }, [showOff])
  useEffect(() => {
    if (!on) return
    const id = window.setInterval(() => setTick((n) => n + 1), 1000)
    return () => window.clearInterval(id)
  }, [on])
  const t = ui().earthTown.rally.goggles
  if (on)
    return (
      <div className="earth-vr in" style={{ animationDuration: `${VR_GOGGLES}s` }}>
        <div className="lens" style={{ animationDuration: `${VR_GOGGLES}s` }} />
        <b>{t.on}</b>
      </div>
    )
  if (showOff)
    return (
      <div className="earth-vr out">
        <div className="lens" />
        <b>{t.off}</b>
      </div>
    )
  return null
}

/** 手帳をもらった・スタンプが押された（スタンプが押される動きだけ。紙吹雪はやめた。押すと閉じる） */
function Celebration() {
  const gift = useEarthTown((s) => s.gift)
  const id = useEarthTown((s) => s.celebrate)
  const stamps = useEarthTown((s) => s.stamps)
  useEffect(() => {
    if (!gift && !id) return
    // 幕が明けてから鳴らす
    const t = window.setTimeout(fanfare, id ? 900 : 100)
    return () => window.clearTimeout(t)
  }, [gift, id])
  if (!gift && !id) return null
  const t = ui().earthTown
  const close = closeParty
  return (
    <div className="earth-party" onPointerDown={(e) => e.stopPropagation()} onClick={close}>
      <div className="earth-party-card">
        <b>{id ? t.celebrate.title : t.passport.gift}</b>
        <small>{id ? t.celebrate.sub : t.passport.giftSub}</small>
        <div className="earth-stamps">
          {EXHIBITS.map((x) => (
            <Stamp key={x} id={x} at={stamps[x]} pop={x === id} />
          ))}
        </div>
        {id && <p>{t.celebrate.caseNew.replace('{item}', t.case.item[id])}</p>}
        <button>
          {t.passport.ok}
          <kbd>E</kbd>
        </button>
      </div>
    </div>
  )
}

/** さわった展示の一言（さわるたびに変わる） */
function TouchNote({ id }: { id: ExhibitId }) {
  const n = useEarthTown((s) => s.touch[id])
  const step = touchStep(id, n)
  if (step === 0) return null
  return (
    <div className="earth-touch" key={n}>
      {ui().earthTown.touch[id][step - 1]}
    </div>
  )
}

/** きみの展示ケースの前：持ち帰った物の一覧 */
function CaseBanner() {
  const stamps = useEarthTown((s) => s.stamps)
  const t = ui().earthTown.case
  const n = stampCount(stamps)
  return (
    <div className="earth-rocket case">
      <b>{t.title}</b>
      <strong>{n ? t.have.replace('{n}', String(n)) : t.none}</strong>
      <small>{EXHIBITS.map((id) => `${stamps[id] ? '✓' : '・'} ${t.item[id]}`).join('　')}</small>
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
    <div className="earth-rocket plaque">
      <b>{t.name}</b>
      <strong>
        {k.h} m<span>{ui().earthTown.times.replace('{n}', String(Math.round(k.h / mine)))}</span>
      </strong>
      <small>
        {t.year}
        <br />
        {t.fact}
      </small>
    </div>
  )
}

/** 操作の説明：町に入ってから 1 分だけ（ずっと出ていると画面がうるさい） */
function KeyHint({ text }: { text: string }) {
  const [show, setShow] = useState(true)
  useEffect(() => {
    const id = window.setTimeout(() => setShow(false), 60000)
    return () => window.clearTimeout(id)
  }, [])
  return show ? <div className="walk-hint">{text}</div> : null
}

function EarthPanel() {
  useLang()
  const inside = useEarthTown((s) => s.inside)
  const near = useEarthTown((s) => s.near)
  const fship = useEarthTown((s) => s.fship)
  const talk = useEarthTown((s) => s.talk)
  const card = useEarthTown((s) => s.card)
  const peopleReady = useEarthTown((s) => s.peopleReady)
  const worldReady = useEarthTown((s) => s.worldReady)
  const kidNote = useEarthTown((s) => s.kidNote)
  const garden = useEarthTown((s) => s.garden)
  const riding = useEarthTown((s) => s.riding)
  const hero = useEarthTown((s) => s.hero)
  const picking = useEarthTown((s) => s.picking)
  const passport = useEarthTown((s) => s.passport)
  const overlay = useEarthTown((s) => s.book || s.gift || s.celebrate !== null || s.quiz !== null || s.award || s.vrOn > 0 || s.keyCard || s.chartCard)
  const notYet = useEarthTown((s) => s.notYet)
  const notYetVr = useEarthTown((s) => s.notYetVr)
  const since = useEarthTown((s) => s.since)
  const night = useEarthTown((s) => s.night)
  const scope = useEarthTown((s) => s.scope)
  const dusk = useEarthTown((s) => s.dusk)
  const arrive = useEarthTown((s) => s.arrive)
  const intro = useEarthTown((s) => s.intro > 0)
  const cere = useEarthTown((s) => s.cere > 0)
  const arrivePending = useEarthTown((s) => s.arrivePending)
  const [run, setRun] = useState(false)
  useEffect(() => bindEarthKeys(), [])
  // おかえりの場面が終わったら「みんなが待っていた」
  const [homeNote, setHomeNote] = useState(0)
  const hadArrive = useRef(false)
  useEffect(() => {
    if (arrive) hadArrive.current = true
    else if (hadArrive.current) {
      hadArrive.current = false
      setHomeNote(earthNow())
    }
  }, [arrive])
  // 庭に着いたときのお知らせ（この町にいるあいだに着いたときだけ）
  const [gardenAt, setGardenAt] = useState(0)
  const hadGarden = useRef(garden)
  useEffect(() => {
    if (garden && !hadGarden.current) setGardenAt(earthNow())
    hadGarden.current = garden
  }, [garden])
  // 庭・天文台にいるか（場所の名前）
  const [inG, setInG] = useState(false)
  const [inO, setInO] = useState(false)
  const [inB, setInB] = useState(false)
  const [corner, setCorner] = useState<'oldRoom' | 'future' | null>(null)
  useEffect(() => {
    const id = window.setInterval(() => {
      setCorner(inOldRoom(earthWalker.x, earthWalker.z) ? 'oldRoom' : inFuture(earthWalker.x, earthWalker.z) ? 'future' : null)
      setInG(inGarden(earthWalker.x, earthWalker.z))
      setInO(atObservatory(earthWalker.x))
      setInB(earthWalker.z > BEACH.sand - 4)
    }, 400)
    return () => window.clearInterval(id)
  }, [])
  const stop = (e: RPointerEvent) => e.stopPropagation()
  const touch = isTouchDevice()
  const choosing = hero === null || picking
  const pass = useEarthTown((s) => s.pass)
  const depart = useEarthTown((s) => s.depart)
  const show = useEarthTown((s) => s.show)
  // 映画のような場面（はじめの打ち上げ・旅立ち・おかえり）のあいだは、行き先の印と「今日の冒険」をかくす（黒い帯や字に重なる）
  const launchCine = useLaunchCine()
  const scene = depart > 0 || arrive > 0
  const cine = scene || launchCine
  const busy = talk !== null || card !== null || choosing || overlay || dusk > 0 || pass !== null
  const talkTo = near === 'guide' || near === 'kid' || near === 'astro' ? near : null
  // 'shuttle' は展示（中）とロケット（庭）の両方にあるので、中か外かで分ける
  const rocketNear = !inside && ROCKETS.some((r) => r.id === near)
  const exhibit = inside && (near === 'apollo17' || near === 'shuttle' || near === 'iss') ? near : null
  const vrCorner = inside && (near === 'rover' || near === 'planets') ? near : null
  // 冒頭・旅立ち・おかえりの場面のあいだは、場面の字と帯だけ
  if (intro)
    return (
      <div className="walk-ui earth-ui">
        <IntroOverlay />
      </div>
    )
  if (cere)
    return (
      <div className="walk-ui earth-ui">
        <CereOverlay />
      </div>
    )
  if (depart)
    return (
      <div className="walk-ui earth-ui">
        <DepartOverlay />
      </div>
    )
  if (show)
    return (
      <div className="walk-ui earth-ui">
        <ShowOverlay />
      </div>
    )
  if (arrive || arrivePending)
    return (
      <div className="walk-ui earth-ui">
        {arrive ? <ArriveOverlay /> : <Cover />}
      </div>
    )
  // 望遠鏡をのぞいているあいだは、望遠鏡の画面だけ
  if (scope)
    return (
      <div className="walk-ui earth-ui">
        <ScopePanel />
        <Dusk />
      </div>
    )
  return (
    <div className="walk-ui earth-ui">
      <div className="walk-badge" style={launchCine ? { visibility: 'hidden' } : undefined}>
        <b>{ui().earthTown.town}</b>
        {inside ? ui().earthTown.area[corner ?? 'museum'] : inG ? ui().earthTown.area.garden : inO ? ui().earthTown.area.observatory : inB ? ui().earthTown.area.beach : ui().earthTown.area.street}
      </div>
      <div className="walk-buttons" onPointerDown={stop}>
        {night && <button onClick={() => setEarthNight(false)}>{ui().earthTown.scope.morning}</button>}
        {passport && <button onClick={() => useEarthTown.setState({ book: true, talk: null, card: null })}>{ui().earthTown.rally.open}</button>}
        <button onClick={() => useEarthTown.setState({ picking: true })}>{ui().earthTown.hero.change}</button>
        <button title={ui().earthTown.backTip} onClick={() => leaveEarthTown()}>
          {ui().earthTown.back}
        </button>
      </div>
      {!busy && talkTo && (
        <button className="walk-sit earth-use" onPointerDown={stop} onClick={() => openTalk(talkTo)}>
          {talkTo === 'guide' ? ui().earthTown.talk : talkTo === 'astro' ? ui().earthTown.talkAstro : ui().earthTown.partner.talk.replace('{name}', partnerName())}
          <kbd>E</kbd>
        </button>
      )}
      {!busy && near === 'scope' && (
        <button className="walk-sit earth-use scope" onPointerDown={stop} onClick={openScope}>
          {night ? ui().earthTown.scope.use : ui().earthTown.scope.useDay}
          <kbd>E</kbd>
        </button>
      )}
      {!busy && near === 'future' && fship && (
        <button className="walk-sit earth-use" title={ui().earthTown.flyShipTip} onPointerDown={stop} onClick={() => openPass(fship)}>
          {ui().earthTown.flyShip(ui().ships[fship].name)}
          <kbd>E</kbd>
        </button>
      )}
      {!busy && exhibit && (
        <div className="walk-sit earth-use earth-use-two" onPointerDown={stop}>
          <button onClick={() => openCard(exhibit)}>
            {`${ui().earthTown.look}：${ui().earthTown.exhibit[exhibit].title}`}
            <kbd>E</kbd>
          </button>
          <button className="touch" onClick={() => touchExhibit(exhibit)}>
            {ui().earthTown.touchBtn}
            <kbd>F</kbd>
          </button>
        </div>
      )}
      {!busy && exhibit && <TouchNote id={exhibit} />}
      {!busy && near === 'chest' && (
        <button className="walk-sit earth-use" onPointerDown={stop} onClick={openChest}>
          {useEarthTown.getState().key ? ui().earthTown.rally.key.open : ui().earthTown.rally.chest.open}
          <kbd>E</kbd>
        </button>
      )}
      {!busy && near === 'chart' && (
        <button className="walk-sit earth-use" onPointerDown={stop} onClick={openChart}>
          {ui().earthTown.rally.chart.open}
          <kbd>E</kbd>
        </button>
      )}
      {!busy && vrCorner && (
        <button className="walk-sit earth-use" onPointerDown={stop} onClick={() => openCard(vrCorner)}>
          {`${ui().earthTown.look}：${ui().earthTown.exhibit[vrCorner].title}`}
          <kbd>E</kbd>
        </button>
      )}
      {!busy && near === 'case' && <CaseBanner />}
      <PassportCard />
      <Celebration />
      <QuizCard />
      <KeyCard />
      <ChartCard />
      <AwardCard />
      <ShowEndCard />
      {notYet && !busy && <TimedNote at={since + 1} secs={9} text={ui().earthTown.notYet.replace('{hint}', ui().earthTown.passport.hint[notYet])} />}
      {notYetVr && !busy && <TimedNote at={since + 1} secs={9} text={ui().earthTown.rally.vr.notYet[notYetVr]} />}
      <TalkCard />
      <ExhibitCard />
      <PassCard />
      <CineBars />
      <Cover />
      <HeroPicker />
      <Dusk />
      <VrGoggles />
      {!busy && rocketNear && <RocketBanner />}
      {!busy && !inside && !scene && <Countdown />}
      {!busy && !cine && <GoalChip />}
      {!busy && worldReady && !cine && <RallyChip />}
      {!peopleReady && !choosing && worldReady && <div className="walk-loading earth-people-loading">{ui().earthTown.peopleLoading}</div>}
      {kidNote > 0 && !busy && !rocketNear && <TimedNote at={kidNote} secs={9} text={ui().earthTown.kid.call} />}
      {!busy && !cine && <FindNote />}
      {homeNote > 0 && !busy && <TimedNote at={homeNote} secs={8} text={ui().earthTown.home.note} />}
      {gardenAt > 0 && !busy && !rocketNear && <TimedNote at={gardenAt} secs={7} text={ui().earthTown.gardenArrived} />}
      <KeyHint text={touch ? ui().earthTown.hint.touch : ui().earthTown.hint.pc} />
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
