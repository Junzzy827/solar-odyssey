import { endFlight, forgetLaps, startFlight, useSkyFlight } from './state/skyFlight'
import { collectStamp } from './state/stamps'
import { comeHome, openPass, startDeparture, awardStamp, chooseHero, closeScope, earthInput, earthTrip, findSky, givePassport, goToSky, leaveEarthTown, openEarthTown, openScope, setEarthNight, startExhibit, touchExhibit, useEarthTown, openQuiz, answerRally, finishRally, openChest, sayPassword } from './state/earthTown'
import { RALLY, RALLY_RIGHT } from './state/earthRally'
import { dock as dockSim, dockSkip, setDockAuto, pressShutter, startDock, startMarble, useMoonDock } from './state/moonDock'
import { ret as returnSim, returnSkip, setReturnAuto, startReturn, pressTei, retryEntry, tickReturn, useMoonReturn } from './state/moonReturn'
import { beginApolloEva, nextLeg, skipDrive, takeSample, useApolloEva, watchLiftoff } from './state/apolloEva'
import { roverPose as roverPoseRef } from './state/rover'
import { tvDebug } from './components/surface/LunarModule'
import { useHistoric } from './state/historic'
import { crashScene } from './ui/SceneBoundary'
import { constructionSite } from './components/sf/ConstructionSite'
import { build as pioneerBuild, collect as pioneerCollect, debugGive as pioneerGive, deliver as pioneerDeliver, buyUpgrade, endCinema, nameColony, rareSalt, rareTakenToday, startPioneer, stopPioneer, usePioneer } from './state/pioneer'
import * as THREE from 'three'
import { _roots } from '@react-three/fiber'
import { useStore } from './state/store'
import { POND } from './components/walk/park'
import { flightControl, ship, thrustFx, warpFx } from './state/flight'
import { proximity } from './state/proximity'
import { asteroids, bodies, markerOverride, beamTargets, ports, rockBreaks, sim } from './state/registry'
import { useRace } from './state/race'
import { useMission } from './state/mission'
import { MISSIONS } from './data/missions'
import { startChapter } from './state/missionChapters'
import { useBridge } from './state/bridge'
import { shipZoom } from './state/zoom'
import { dockAtPort, observeRun, startObserve, stopObserve, useObserve } from './state/observe'
import { useQuality } from './state/quality'
import { setGoal, toggleAuto, toggleCompare, useGallery, openGallery, closeGallery, selectPart } from './state/gallery'
import { PROBES } from './data/probes'
import type { Trajectory } from './data/trajectory'
import { encounterPace, openProbes, playProbe, probeClock, seekProbe, useProbes } from './state/probes'
import { goToSite, skipDescent, startLanding, startTakeoff, useLanding } from './state/landing'
import { quitRally, startRally, useRally } from './state/rally'
import { useSurfaceLab } from './state/surfaceLab'
import { crewPose, launchRover, recallRover, roverCtl, roverDebug, roverFocus, roverInput, roverPose, useRover } from './state/rover'
import { shipCol } from './components/eva/shipCollider'
import { evaDebug, evaInput, recallEva, startEva, useEva } from './state/eva'
import { evaJobsDebug, jobsRt, useEvaJobs } from './state/evaJobs'
import { evaSite } from './components/eva/hull'
import { closeIss, issDebug, issFilm, issGoto, issInput, issLoaded, openIss, playSpot, useIss } from './state/iss'
import { texList as issTexList, texMemory as issTexMemory } from './components/iss/texManager'
import { actBus as issAct } from './components/iss/day/bus'
import { collection as issCollection, giveItem as issGive, resetDay as issResetDay } from './components/iss/day/dayActions'
import { colonyWalk, endWalk, startWalk, useWalk, walkInput } from './state/walk'
import { berthHubble, boardShuttle, closeShuttle, enterSpot, grabHubble, igniteShuttle, openBayDoors, leaveSpot, openPadSpot, openShuttle, reachOrbit, setShuttleLight, shuttleDebug, shuttleInput, shuttleLaunch, useShuttle } from './state/shuttle'
import { lunar, lunarGo, lunarSkip, manual as lunarManual, startLunar, tickLunar, useMoonLunar } from './state/moonLunar'
import { groundAt as lunarGround } from './components/moonMission/lunarTerrain'
import { startSaturnObserve, toLaunchNight, useExplorer } from './state/saturnExplorer'
import { orbit } from './components/moonMission/explorerCam'
import { liveSky } from './components/moonMission/launchClock'
import { debugSkip as moonSkip, missionInput, missionNow, pressGo, setAuto, sim as moonSim, startMoonMission, useMoonMission } from './state/moonMission'
import { filmForce } from './components/moonMission/launchFilm'
import { CABIN_EYE, CABIN_LOOK } from './components/moonMission/cmCabin'
import { mobDebug, walker, wingFlight } from './components/walk/WalkActors'
import { walkDebug } from './components/walk/WalkWorld'
import { chunkDebug } from './components/walk/WalkChunks'
import { useSkyClock } from './components/surface/skyClock'
import { wideNow } from './components/surface/wideGround'
import { weatherNow } from './components/surface/weather'
import { useSuitWalk, startSuitWalk, endSuitWalk, suitInput, suitDebug, suitCam, suitPose } from './state/suitWalk'
import { useSizeCompare, openSizeCompare, closeSizeCompare, focusOn as sizeFocus, togglePick as sizePick } from './state/sizeCompare'
import { isRare } from './data/pioneer'
import { acceptJob, cancelJob, handoffDone, jobBoard, useDelivery } from './state/delivery'
import { begin as beginColony, build as buildColonyZone, catchUp as colonyCatchUp, useColony } from './state/colony'
import { labPlace } from './components/walk/WalkErrand'
import { jumpDebug, startJump, stopJump, useJump } from './state/jump'
import { placeCup, removeCup, useWaterCup } from './state/waterCup'
import { useSunrise, watchSunrise } from './components/surface/sunrise'
import { surfaceFor } from './data/surfaces'
import { viewAim } from './components/surface/viewAim'
import { arrivalDebug, closeArrival, showArrival, useArrival } from './state/arrival'
import { eclipseClock, eclipseNow, eclipseUniforms, openEclipses, playEclipse, seekEclipse, useEclipse } from './state/eclipse'

// 録画・動作確認用（#debug のときだけ読み込む）：アプリの中身をブラウザのコンソールや録画スクリプトから動かせるようにする。
// __sv.camera に関数を入れると、毎フレームの最後にカメラを上書きできる（紹介動画のカメラワーク用）

type CameraFn = (camera: THREE.PerspectiveCamera, dt: number) => void
const sv = {
  THREE,
  /** その場面の受け皿の中でわざと失敗させる（'surface' | 'eva' | 'walk' | 'app'） */
  crashScene,
  store: useStore,
  race: useRace,
  mission: useMission,
  missions: MISSIONS,
  bridge: useBridge,
  gallery: { state: useGallery, setGoal, toggleAuto, toggleCompare, openGallery, closeGallery, selectPart },
  probes: { state: useProbes, clock: probeClock, open: openProbes, play: playProbe, seek: seekProbe },
  probeTrajectory: (id: string) => PROBES.find((p) => p.id === id)?.trajectory,
  /** 再生の速さ（日／秒）。動画のコマ撮り用 */
  probePace: (t: Trajectory, ms: number) => encounterPace(t, ms, 0.55),
  jump: { state: useJump, start: startJump, stop: stopJump, debug: jumpDebug },
  arrival: { state: useArrival, show: showArrival, close: closeArrival, debug: arrivalDebug },
  pioneer: { state: usePioneer, start: startPioneer, stop: stopPioneer, give: pioneerGive, collect: pioneerCollect, deliver: pioneerDeliver, build: pioneerBuild, skip: endCinema, upgrade: buyUpgrade, name: nameColony, site: constructionSite,
    /** 自機の前で岩が砕けたことにする（かけらが船に集まるかの確認） */
    breakRock: (type: 0 | 1 | 2, size: number) => {
      const at = new THREE.Vector3(0, 0, -6).applyQuaternion(ship.quaternion).add(ship.position)
      for (const f of rockBreaks) f(type, size, at)
    },
    /** 自機の前で珍しい岩が砕けたことにする（何番目かは珍しい岩の 1 つを探す） */
    breakRare: () => {
      const mesh = asteroids.meshes[0]
      if (!mesh) return false
      for (let i = 0; i < mesh.count; i++) {
        if (!isRare(0, i, rareSalt()) || rareTakenToday(`0-${i}`)) continue
        const at = new THREE.Vector3(0, 0, -6).applyQuaternion(ship.quaternion).add(ship.position)
        const type = (asteroids.types.get(mesh)?.[i] ?? 0) as 0 | 1 | 2
        for (const f of rockBreaks) f(type, 0.2, at, { shape: 0, index: i })
        return true
      }
      return false
    },
  },
  waterCup: { state: useWaterCup, place: placeCup, remove: removeCup, aim: viewAim },
  sunrise: { state: useSunrise, watch: (id: string) => { const d = surfaceFor(id); if (d) watchSunrise(d) } },
  suitWalk: { state: useSuitWalk, start: startSuitWalk, end: endSuitWalk, input: suitInput, debug: suitDebug, cam: suitCam, pose: suitPose, crew: crewPose },
  sizeCompare: { state: useSizeCompare, open: openSizeCompare, close: closeSizeCompare, focus: sizeFocus, pick: sizePick },
  delivery: { state: useDelivery, board: jobBoard, accept: acceptJob, cancel: cancelJob, handoff: handoffDone, lab: labPlace },
  colony: { state: useColony, begin: beginColony, build: buildColonyZone, catchUp: colonyCatchUp },
  eclipse: { state: useEclipse, clock: eclipseClock, now: eclipseNow, uniforms: eclipseUniforms, open: openEclipses, play: playEclipse, seek: seekEclipse },
  landing: { state: useLanding, start: startLanding, skip: skipDescent, takeoff: startTakeoff, site: goToSite },
  rally: { state: useRally, start: startRally, quit: quitRally },
  skyFlight: { state: useSkyFlight, start: startFlight, end: endFlight, forget: forgetLaps },
  surfaceLab: useSurfaceLab,
  wide: wideNow,
  rover: { state: useRover, launch: launchRover, recall: recallRover, input: roverInput, debug: roverDebug, focus: roverFocus, ctl: roverCtl, pose: roverPose },
  // 月ミッション（アポロ17号の追体験）
  moonMission: { state: useMoonMission, sim: moonSim, input: missionInput, start: startMoonMission, go: pressGo, auto: setAuto, skip: moonSkip, filmForce, cabinEye: CABIN_EYE, cabinLook: CABIN_LOOK, observe: startSaturnObserve, explorer: useExplorer, toNight: toLaunchNight, orbit, now: missionNow, sky: liveSky, chapter: startChapter },
  moonDock: { state: useMoonDock, sim: dockSim, skip: dockSkip, auto: setDockAuto, shutter: pressShutter, dock: startDock, marble: startMarble },
  moonReturn: { state: useMoonReturn, sim: returnSim, skip: returnSkip, auto: setReturnAuto, start: startReturn, tei: pressTei, retry: retryEntry, tick: tickReturn },
  apolloEva: { state: useApolloEva, begin: beginApolloEva, skip: skipDrive, take: takeSample, next: nextLeg, liftoff: watchLiftoff, pose: roverPoseRef, tv: tvDebug },
  moonLunar: { lunar, state: useMoonLunar, start: startLunar, go: lunarGo, manual: lunarManual, skip: lunarSkip, tick: tickLunar, ground: lunarGround },
  // コロニーの中を歩く。start('colony') でコロニーの中にいることにして始める（テスト用）
  // スペースシャトルの乗員室（見本）。open() で入る、debug.place(x, y, z, yaw) で動かす、debug.info() で重さ
  shuttle: { state: useShuttle, open: openShuttle, close: closeShuttle, light: setShuttleLight, spot: enterSpot, leave: leaveSpot, input: shuttleInput, debug: shuttleDebug, padSpot: openPadSpot, board: boardShuttle, ignite: igniteShuttle, orbit: reachOrbit, launch: shuttleLaunch, doors: openBayDoors, grab: grabHubble, berth: berthHubble },
  walk: {
    state: useWalk,
    input: walkInput,
    walker,
    wing: wingFlight,
    mobs: mobDebug,
    debug: walkDebug,
    chunks: chunkDebug,
    pond: POND,
    start: (id = 'colony', name = 'Colony') => {
      colonyWalk.inside = { id, name: () => name }
      startWalk()
    },
    end: endWalk,
    inside: () => colonyWalk.inside?.id ?? null,
  },
  // 地球の町（?earth=sample）。open('museum')、tp(x, z, yaw, pitch, dist) でその場所へ、exhibit('iss') で展示の出来事へ
  earth: {
    state: useEarthTown,
    open: openEarthTown,
    leave: leaveEarthTown,
    exhibit: startExhibit,
    trip: earthTrip,
    hero: chooseHero,
    /** 第 2 段：passport()（手帳をもらう）、stamp('apollo17')（スタンプを押す）、touch('iss')（展示をさわる） */
    passport: givePassport,
    stamp: awardStamp,
    touch: touchExhibit,
    /** 打ち上げ：launch()（今の値）、launch(5)（5 秒後に点火。opening で、はじめの打ち上げとして） */
    launch: (inSeconds?: number, opening = false) =>
      import('./components/earth/earthLaunch').then((m) => {
        if (inSeconds !== undefined) m.scheduleLaunch(inSeconds, opening)
        return { ...m.launch }
      }),
    /** 第 3 段（天文台）：night(true)、scope()（のぞく）、scope(false)、aim('jupiter')（望遠鏡を向ける）、aim(az, alt)（度）、found('moon')、go('moon') */
    night: setEarthNight,
    scope: (open = true) => (open ? openScope() : closeScope()),
    aim: (a: number | 'moon' | 'jupiter' | 'saturn', alt = 30) =>
      import('./components/earth/earthSky').then((m) => {
        if (typeof a === 'string') Object.assign(m.earthScope, { az: m.SKY[a].az + 0.004, alt: m.SKY[a].alt })
        else Object.assign(m.earthScope, { az: (a * Math.PI) / 180, alt: (alt * Math.PI) / 180 })
        return { ...m.earthScope }
      }),
    found: findSky,
    sky: () => import('./components/earth/earthSky').then((m) => ({ ...m.earthScope })),
    go: goToSky,
    /** 段階 3（旅立ち）：pass('sv01')（搭乗券）、depart('heron')（旅立ちの場面） */
    pass: openPass,
    depart: startDeparture,
    /** 段階 4（おかえり）：home()（宇宙から町へ帰る）、collect('moon')（宇宙のスタンプを押す。帰ったときの話に出る） */
    home: comeHome,
    /** 物語の終わり：打ち上げの日の観覧（show()）。おわりのカードは state.showEnd */
    show: () => import('./state/earthTown').then((m) => m.startShow()),
    collect: collectStamp,
    /** 宇宙VRラリー（段階 1）：quiz('iss')（問いのカード）、answer('iss', 0)、finish()（表彰式）、reset()（ラリーを最初から） */
    quiz: openQuiz,
    answer: answerRally,
    finish: finishRally,
    resetRally: () => useEarthTown.setState({ rally: {}, rallyDone: 0, quiz: null, award: false, chest: -1, key: false, chart: false, keyCard: false, chartCard: false }),
    /** 段階 3b：allAnswered()（6 問を正解にする）、chest(0〜3)（宝箱の場所を決める）、openChest()、say(['moon','jupiter','earth','saturn']) */
    allAnswered: () => RALLY.forEach((id) => answerRally(id, RALLY_RIGHT[id])),
    chest: (n: number) => useEarthTown.setState({ chest: n }),
    openChest,
    /** VR をクリアしたことにする（「VR クリア！」の帯を見る） */
    vrOk: () => import('./state/earthTown').then((m) => (m.earthTrip.ok = true)),
    say: sayPassword,
    input: earthInput,
    /** 主人公の顔のアップ（目の高さ、正面から）：portrait(0.6, 0.3, 0)。portrait() で戻す */
    portrait: (dist?: number, side = 0, up = 0) => void import('./components/earth/EarthActors').then((m) => (m.earthCtl.portrait = dist ? { dist, side, up } : null)),
    tp: (x: number, z: number, yaw = 0, pitch?: number, dist?: number, body?: number) => void import('./components/earth/EarthActors').then((m) => m.earthTeleport(x, z, yaw, pitch, dist, body)),
    where: () => import('./components/earth/EarthActors').then((m) => ({ ...m.earthWalker })),
    /** 段階 2：相棒の位置と、いる場所の名前 */
    partner: () => import('./components/earth/EarthActors').then((m) => ({ ...m.earthPartner })),
    scene: () => import('./components/earth/EarthActors').then((m) => m.earthCtl.scene),
  },
  // 宇宙ステーション（ISS）の見本（?iss=sample）。open() で実験棟に入る
  iss: { state: useIss, open: openIss, close: closeIss, play: playSpot, input: issInput, debug: issDebug, tex: issTexList, texMemory: issTexMemory, goto: issGoto, loaded: issLoaded, film: issFilm,
    // 段階 3：くらしの遊び・集める物。activity('eat', { now: true, auto: true })、finishActivity() で今の遊びをすぐすませる
    activity: (id: string, opt?: { now?: boolean; auto?: boolean }) => issAct.start(id, opt),
    stopActivity: () => issAct.stop(),
    press: (key: string, down = true) => issAct.press(key, down),
    finishActivity: (id?: string) => {
      const now = useIss.getState().activity
      if (!now || (id && now !== id)) return false
      issDebug.finish = true
      return true
    },
    give: (id: string) => issGive(id),
    pick: (id: string) => issAct.pick(id),
    openBag: (id: string) => issAct.openBag(id),
    itemsAt: () => issAct.items(),
    collection: issCollection,
    resetDay: issResetDay,
  },
  eva: { site: evaSite, state: useEva, start: startEva, recall: recallEva, input: evaInput, debug: evaDebug, jobs: evaJobsDebug, jobsRt, jobsState: useEvaJobs, col: shipCol },
  historic: useHistoric,
  skyClock: useSkyClock,
  weather: weatherNow,
  ship,
  shipZoom,
  observe: { state: useObserve, start: startObserve, stop: stopObserve, dock: dockAtPort, run: observeRun },
  quality: useQuality,
  flightControl,
  warpFx,
  thrustFx,
  bodies,
  ports,
  markerOverride,
  beamTargets,
  asteroids,
  proximity,
  sim,
  camera: null as CameraFn | null,
  setCamera: null as unknown as (fn: CameraFn | null) => void,
  /** i 番目の canvas（0：宇宙、着陸中は 1 が地表）の R3F の状態 */
  root: (i = 0) => {
    const canvas = document.querySelectorAll('canvas')[i]
    return canvas ? _roots.get(canvas)?.store.getState() : undefined
  },
}
;(window as unknown as { __sv: typeof sv }).__sv = sv

// カメラの上書き：入れるたびに登録し直して、ほかの useFrame（追いかけカメラ・マップの操作など）より後に動かす
let unsubscribe: (() => void) | null = null
export function setCamera(fn: CameraFn | null) {
  sv.camera = fn
  unsubscribe?.()
  unsubscribe = null
  const canvas = document.querySelector('canvas')
  const root = canvas && _roots.get(canvas)
  if (!fn || !root) return
  const state = root.store.getState()
  const ref = { current: (_: unknown, dt: number) => sv.camera?.(state.camera as THREE.PerspectiveCamera, dt) }
  unsubscribe = state.internal.subscribe(ref as never, 0, root.store)
}
Object.assign(sv, { setCamera })
