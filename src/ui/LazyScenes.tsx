import { lazy, Suspense, useEffect, useState } from 'react'
import { leaveSurface, useLanding } from '../state/landing'
import { labEnabled } from '../state/surfaceLab'
import { useEva } from '../state/eva'
import { useWalk } from '../state/walk'
import { useMoonMission } from '../state/moonMission'
import { SceneBoundary } from './SceneBoundary'
import { recallRover } from '../state/rover'
import { useStore } from '../state/store'
import { isTouchDevice } from '../state/input'
import { ISS_SAMPLE, closeIss, openIss, useIss } from '../state/iss'
import { closeShuttle, useShuttle } from '../state/shuttle'
import { endMission } from '../state/moonMission'
import { closeSizeCompare } from '../state/sizeCompare'
import { useInVr } from './useInVr'
import { ShuttleEntry } from '../components/shuttle/ShuttleEntry'
import { EARTH_SAMPLE, awardStamp, comeHome, earthTrip, finishVr, openEarthTown, spaceTrip, useEarthTown, type TripId } from '../state/earthTown'
import { useSizeCompare } from '../state/sizeCompare'
import { ISLAND_SAMPLE, closeIsland, openIsland, useIsland } from '../state/island'
import { ui } from '../i18n'
import { useLang } from '../i18n/lang'

// 地表・船外活動・コロニーの中を歩く場面は、それぞれ別のファイルに分けて、使うときに読み込む。
// 起動のときに読むプログラムが減り、スマホのメモリにも優しい。
// 場面に入る前（暗転しているあいだ）に読み終わるように、起動して落ち着いたら裏でゆっくり先読みもしておく。

const loadSurface = () => import('../components/surface/SurfaceView')
const loadEva = () => import('../components/eva/EvaView')
const loadWalk = () => import('../components/walk/WalkView')
const loadMoonMission = () => import('../components/moonMission/MoonMissionView')
// ISS は入るときに読む（先読みはしない。遊ぶタブのカード・博物館・?iss=sample）
const loadIss = () => import('../components/iss/IssView')
const loadShuttle = () => import('../components/shuttle/ShuttleView')
// 地球の町も試しの URL（?earth=sample）のときだけ
const loadEarth = () => import('../components/earth/EarthTownView')
// 島の町（見た目の試作）も試しの URL（?island=sample）のときだけ
const loadIsland = () => import('../components/island/IslandView')

const SurfaceView = lazy(() => loadSurface().then((m) => ({ default: m.SurfaceView })))
const EvaView = lazy(() => loadEva().then((m) => ({ default: m.EvaView })))
const WalkView = lazy(() => loadWalk().then((m) => ({ default: m.WalkView })))
const MoonMissionView = lazy(() => loadMoonMission().then((m) => ({ default: m.MoonMissionView })))
const IssView = lazy(() => loadIss().then((m) => ({ default: m.IssView })))
const ShuttleView = lazy(() => loadShuttle().then((m) => ({ default: m.ShuttleView })))
const EarthTownView = lazy(() => loadEarth().then((m) => ({ default: m.EarthTownView })))
const IslandView = lazy(() => loadIsland().then((m) => ({ default: m.IslandView })))

/** 起動してからこの秒数たったら、場面のプログラムを先読みする（起動の読み込みと重ならないように） */
const PREFETCH_AFTER = 12

function usePrefetch() {
  useEffect(() => {
    // Safari には requestIdleCallback がない
    const idle = (fn: () => void) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 5000 }) : setTimeout(fn, 200))
    const timer = setTimeout(() => {
      // 1 つずつ、間をあけて読む
      idle(() => void loadSurface().then(() => idle(() => void loadEva().then(() => idle(() => void loadWalk())))))
    }, PREFETCH_AFTER * 1000)
    return () => clearTimeout(timer)
  }, [])
}

/** 地表の場面を閉じて母船へ（失敗したとき。離陸の演出は飛ばす） */
function backFromSurface() {
  try {
    recallRover()
  } catch {
    // ローバーが壊れていても母船へはもどる
  }
  useLanding.setState({ phase: 'idle', bodyId: null, site: null })
}

/** ?iss=sample：言葉を選び、読み込みの画面が消えたら ISS に入る */
function useIssSample() {
  const lang = useStore((s) => s.settings.lang)
  useEffect(() => {
    if (!ISS_SAMPLE || lang === null) return
    const id = window.setInterval(() => {
      if (document.getElementById('boot')) return
      window.clearInterval(id)
      openIss()
    }, 300)
    return () => window.clearInterval(id)
  }, [lang])
}

/** ?earth=sample：言葉を選んだら、地球の町に入る（起動の画面が消えるまでは openEarthTown が待つ） */
function useEarthSample() {
  const lang = useStore((s) => s.settings.lang)
  useEffect(() => {
    if (EARTH_SAMPLE && lang !== null) openEarthTown()
  }, [lang])
}

/** ?island=sample：言葉を選んだら、島の町に入る */
function useIslandSample() {
  const lang = useStore((s) => s.settings.lang)
  useEffect(() => {
    if (ISLAND_SAMPLE && lang !== null) openIsland()
  }, [lang])
}

/** 試しの URL のときだけ出す、島の町へ入るボタン */
function IslandEntry() {
  useLang()
  const open = useIsland((s) => s.open)
  if (!ISLAND_SAMPLE || open) return null
  return (
    <button
      style={{ position: 'fixed', left: 12, bottom: 240, zIndex: 40, padding: '8px 14px', borderRadius: 16, border: '1px solid rgba(160,210,255,0.6)', background: 'rgba(14,24,34,0.85)', color: '#e6f2ff', cursor: 'pointer' }}
      title={ui().island.enterTip}
      onClick={() => openIsland()}
    >
      {ui().island.enter}
    </button>
  )
}

/** アポロ17号：地球を回る軌道に乗ったあと（ここまで来たら、手帳のスタンプがもらえる） */
const APOLLO_DONE = new Set(['orbit', 'tli', 'outbound', 'dock', 'marble', 'coast', 'loi', 'undock', 'descent', 'landed', 'home'])

/** 博物館の展示から出かけた出来事（アポロ17号・シャトル・ISS）が終わったら、町のその展示の前へもどる */
function useEarthReturn() {
  useEffect(() => {
    const back = () => {
      const from = earthTrip.from
      if (!from) return
      const ok = earthTrip.ok
      earthTrip.from = null
      earthTrip.ok = false
      void import('../components/earth/EarthActors').then((m) => {
        m.sessionVisits.count++
        m.sessionVisits.last = from
        openEarthTown(from)
        // VR コーナー（探査車・太陽系の部屋）：体験した印と、問いのカード
        if (from === 'rover' || from === 'planets') finishVr(from, ok)
        // やりとげていたら手帳にスタンプ。まだなら「あと少し」のお知らせ
        else if (ok) awardStamp(from)
        else if (!useEarthTown.getState().stamps[from]) useEarthTown.setState({ notYet: from })
      })
    }
    // done：スタンプがもらえる所までやりとげたか（月へ向かう軌道に乗った・シャトルが軌道に着いた・ISS で何か 1 つやった）
    const watch = <S,>(store: { subscribe: (fn: (s: S, p: S) => void) => () => void; getState: () => S }, name: TripId, phase: (s: S) => string, done: (s: S, p: S) => boolean) =>
      store.subscribe((s, p) => {
        if (earthTrip.from === name && phase(s) !== 'none' && done(s, p)) earthTrip.ok = true
        if (earthTrip.from !== name || phase(p) === 'none' || phase(s) !== 'none') return
        // 「もう一度、発射台から」のように一瞬だけ none を通ることがあるので、少し待って、まだ終わったままなら帰る
        window.setTimeout(() => {
          if (earthTrip.from === name && phase(store.getState()) === 'none') back()
        }, 1200)
      })
    const offs = [
      watch(useMoonMission, 'apollo17', (s) => s.phase, (s) => APOLLO_DONE.has(s.phase)),
      watch(useShuttle, 'shuttle', (s) => s.phase, (s) => s.scene === 'orbit' && s.phase === 'cabin'),
      // ISS：かくれているゴリラを見つけたら（ラリーの問いの答え。前に見つけていれば、中に入ったらすぐ）
      watch(useIss, 'iss', (s) => s.phase, (s) => s.phase !== 'loading' && s.items.includes('gorilla')),
      // シャトル：ラリーの VR では、発射台を歩かずに、すぐ乗りこむ（短い版）
      useShuttle.subscribe((s, p) => {
        if (earthTrip.from === 'shuttle' && s.phase === 'pad' && p.phase !== 'pad') void import('../state/shuttle').then((m) => m.boardShuttle())
      }),
      // 探査車の VR：エウロパの地表に着いたら（着いたときに、氷の下の海の話が出る）
      watch(useLanding, 'rover', (s) => (s.phase === 'idle' ? 'none' : s.phase), (s) => s.phase === 'surface'),
      // 太陽系の部屋の VR：大きさくらべを 4 秒より長く見たら
      watch(useSizeCompare, 'planets', (s) => (s.id ? 'open' : 'none'), () => false),
      useSizeCompare.subscribe((s, p) => {
        if (s.id && !p.id && earthTrip.from === 'planets')
          window.setTimeout(() => {
            if (earthTrip.from === 'planets' && useSizeCompare.getState().id) earthTrip.ok = true
          }, 4000)
      }),
    ]
    return () => offs.forEach((f) => f())
  }, [])
}

/** 探査車の VR：エウロパに着いたら、氷の下の海の話を 14 秒（問いの答えになる。スマホではお知らせ（toast）が出ないので、自分で出す） */
function EuropaVrNote() {
  useLang()
  const surface = useLanding((l) => l.phase === 'surface')
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!surface || earthTrip.from !== 'rover') return
    setOn(true)
    const id = window.setTimeout(() => setOn(false), 14000)
    return () => {
      window.clearTimeout(id)
      setOn(false)
    }
  }, [surface])
  if (!on) return null
  return (
    <div className="vr-fact-note" onClick={() => setOn(false)}>
      <small>{ui().earthTown.exhibit.rover.title}</small>
      {ui().earthTown.rally.vr.europa}
    </div>
  )
}

/** 町の VR を終える：その場面を閉じる（閉じると useEarthReturn が町へもどす） */
function leaveVr(from: TripId) {
  if (from === 'apollo17') endMission()
  else if (from === 'shuttle') closeShuttle()
  else if (from === 'iss') closeIss()
  else if (from === 'rover') {
    if (useLanding.getState().phase === 'surface') leaveSurface()
    else useLanding.setState({ phase: 'idle', bodyId: null, site: null })
  } else closeSizeCompare()
}

/**
 * 町の VR のあいだの枠：
 *  - 場面が始まるまでは、暗いゴーグルの中（「VR を読みこんでいます…」）。ふだんの宇宙の画面（航法コンピュータなど）を見せない
 *  - 始まったら、上に小さく「VR · アポロ17号の VR」
 *  - 問いが解けるところまで来たら「VR クリア！」と「ゴーグルを外して町へ」（どこで終えればいいか、子どもに分かるように）
 */
function VrFrame() {
  useLang()
  const vr = useInVr()
  const moon = useMoonMission((m) => m.phase)
  const shuttle = useShuttle((s) => s.phase)
  const iss = useIss((s) => s.phase)
  const landing = useLanding((l) => l.phase)
  const size = useSizeCompare((s) => s.id)
  const townOff = useEarthTown((s) => s.phase === 'none')
  const [stuck, setStuck] = useState(false)
  const from = vr.from
  const begun = from === 'apollo17' ? moon !== 'none' : from === 'shuttle' ? shuttle !== 'none' : from === 'iss' ? iss !== 'none' : from === 'rover' ? landing !== 'idle' : from === 'planets' ? size !== null : true
  // 場面が始まっても、その画面が出そろうまで少し、読みこみの幕を残す（宇宙の画面が一瞬見えないように）
  const [started, setStarted] = useState(begun)
  useEffect(() => {
    if (!begun) return setStarted(false)
    const id = window.setTimeout(() => setStarted(true), 1200)
    return () => window.clearTimeout(id)
  }, [begun])
  useEffect(() => {
    setStuck(false)
    if (!from || started) return
    // 読みこみが 25 秒より長くかかったら、町へもどるボタンも出す
    const id = window.setTimeout(() => setStuck(true), 25000)
    return () => window.clearTimeout(id)
  }, [from, started])
  const t = ui().earthTown.rally
  const rally = useEarthTown((s) => s.rally)
  // 自分の船の航海（「きみの航海」の VR）：宇宙を飛んでいるあいだも、VR の中だと分かるように。
  // 行き先（月）が出て少ししたら、クリアの帯（ゴーグルを外して町へ）
  const [voyOk, setVoyOk] = useState(false)
  const inVoyage = !from && vr.voyage && townOff
  useEffect(() => {
    if (!inVoyage) return setVoyOk(false)
    const id = window.setTimeout(() => setVoyOk(true), 12000)
    return () => window.clearTimeout(id)
  }, [inVoyage])
  if (!from)
    return inVoyage ? (
      <>
        <div className="vr-frame-tag voy">
          {t.vr.voyage}
          {rally.voyage === undefined && <small>{t.q.voyage.q}</small>}
        </div>
        {voyOk && (
          <div className="vr-frame-clear">
            <b>{t.vr.clear}</b>
            <button onClick={comeHome}>{t.vr.off}</button>
          </div>
        )}
      </>
    ) : null
  if (!started) {
    // 町が暗くなりきるまでは、町の暗転に任せる
    if (!townOff) return null
    return (
      <div className="vr-frame-load">
        <div className="vr-frame-lens" />
        <p>{t.vr.loading}</p>
        {stuck && (
          <button
            onClick={() => {
              earthTrip.from = null
              earthTrip.ok = false
              openEarthTown(from)
            }}
          >
            {t.vr.stuck}
          </button>
        )}
      </div>
    )
  }
  return (
    <>
      <div className="vr-frame-tag">
        {t.vr.inVr.replace('{where}', t.q[from].where)}
        {/* まだ答えていない問いを、VR のあいだも見えるように（何を見つければいいか、まよわない） */}
        {rally[from] === undefined && !vr.ok && <small>{t.q[from].q}</small>}
      </div>
      {vr.ok && (
        <div className="vr-frame-clear">
          <b>{t.vr.clear}</b>
          <button onClick={() => leaveVr(from)}>{t.vr.off}</button>
        </div>
      )}
    </>
  )
}

/** 試しの URL のときだけ出す、地球の町へ入るボタン（町を出たあとに、もう一度入れるように） */
function EarthEntry() {
  useLang()
  const none = useEarthTown((s) => s.phase === 'none')
  const moon = useMoonMission((m) => m.phase !== 'none')
  const shuttle = useShuttle((s) => s.phase !== 'none')
  const iss = useIss((s) => s.phase !== 'none')
  const busy = moon || shuttle || iss
  // 町から自分の船で出てきた：「コーラルポイントへ帰る」（船が町の発射台に降りる）。試しの URL でなくても出す
  const home = spaceTrip.ship !== null
  if ((!EARTH_SAMPLE && !home) || !none || busy) return null
  // 置く所：PC は上のまん中（切りかえの下）、スマホは左のスティックの上。左下は、星の説明や「はじめての3つ」のカードに重なる（2026-12-05 写真で確かめた）
  return (
    <button
      className="earth-entry"
      style={{ position: 'fixed', ...(isTouchDevice() ? { left: 12, bottom: 148 } : { left: '50%', top: 92, transform: 'translateX(-50%)' }), zIndex: 40, padding: '8px 14px', borderRadius: 16, border: '1px solid rgba(255,214,150,0.6)', background: 'rgba(30,24,14,0.85)', color: '#f6ead2', cursor: 'pointer' }}
      title={home ? ui().earthTown.home.backTip : ui().earthTown.enterTip}
      onClick={() => (home ? comeHome() : openEarthTown('street'))}
    >
      {home ? ui().earthTown.home.back : ui().earthTown.enter}
    </button>
  )
}

export function LazyScenes() {
  usePrefetch()
  useIssSample()
  useEarthSample()
  useIslandSample()
  useEarthReturn()
  const earth = useEarthTown((s) => s.phase !== 'none')
  const island = useIsland((s) => s.open)
  const landing = useLanding((l) => l.phase !== 'idle') || labEnabled()
  const eva = useEva((e) => e.phase !== 'none')
  const walk = useWalk((w) => w.phase !== 'none')
  const moon = useMoonMission((m) => m.phase !== 'none')
  const iss = useIss((s) => s.phase !== 'none')
  const shuttle = useShuttle((s) => s.phase !== 'none')
  return (
    <>
      {/* 場面が失敗したら「問題が起きました。もどる」：その場面を閉じて、宇宙の自由探索へ */}
      <SceneBoundary name="surface" onBack={backFromSurface}>
        <Suspense fallback={null}>{landing && <SurfaceView />}</Suspense>
      </SceneBoundary>
      <SceneBoundary name="eva" onBack={() => useEva.setState({ phase: 'none' })}>
        <Suspense fallback={null}>{eva && <EvaView />}</Suspense>
      </SceneBoundary>
      <SceneBoundary name="walk" onBack={() => useWalk.setState({ phase: 'none' })}>
        <Suspense fallback={null}>{walk && <WalkView />}</Suspense>
      </SceneBoundary>
      <SceneBoundary name="moonMission" onBack={() => useMoonMission.setState({ phase: 'none' })}>
        <Suspense fallback={null}>{moon && <MoonMissionView />}</Suspense>
      </SceneBoundary>
      <SceneBoundary name="iss" onBack={closeIss}>
        <Suspense fallback={null}>{iss && <IssView />}</Suspense>
      </SceneBoundary>
      {/* スペースシャトルの乗員室（試しの URL ?shuttle=sample のときだけ入口が出る） */}
      <SceneBoundary name="shuttle" onBack={() => useShuttle.setState({ phase: 'none', spot: null })}>
        <Suspense fallback={null}>{shuttle && <ShuttleView />}</Suspense>
      </SceneBoundary>
      <ShuttleEntry />
      {/* 地球の町（試しの URL ?earth=sample のときだけ） */}
      <SceneBoundary name="earth" onBack={() => useEarthTown.setState({ phase: 'none' })}>
        <Suspense fallback={null}>{earth && <EarthTownView />}</Suspense>
      </SceneBoundary>
      <EarthEntry />
      <EuropaVrNote />
      <VrFrame />
      {/* 島の町（見た目の試作。試しの URL ?island=sample のときだけ） */}
      <SceneBoundary name="island" onBack={closeIsland}>
        <Suspense fallback={null}>{island && <IslandView />}</Suspense>
      </SceneBoundary>
      <IslandEntry />
    </>
  )
}
