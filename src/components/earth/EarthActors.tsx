import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { isTouchDevice } from '../../state/input'
import { lowMemory } from '../../state/quality'
import { DEPART, SHOW_PHOTO, closeAward, closeShowEnd, startIntro, endIntro, nextIntro, nextCere, rallyStep, closeParty, spaceTrip, beginArrive, openPass, startDeparture, EXHIBITS, VR_IDS, CHEST_SPOTS, openChest, openChart, closeKeyCard, HERO_COUNT, SKY_IDS, closeScope, earthInput, earthNow, findSky, nextTalk, openCard, openScope, openTalk, reachGarden, releaseSky, seeCase, skyCount, stampCount, touchExhibit, useEarthTown, type EarthNear, type TripId, type FutureShipId } from '../../state/earthTown'
import { ui } from '../../i18n'
import { prepareVrmClone, prepareVrmPeople, VrmPerson, type MotionData, type VrmModel } from '../walk/vrmPeople'
import { Mannequin, type Motion, type Person } from '../walk/figure'
import { ASTRO, CASE, CHART_SPOT, CHEST_AT, inOldRoom, FUTURE_SHIPS, GUIDE, KID, PED_R, ROCKETS, SCOPE, START, STROLLS, exhibitDist, groundAt, inFuture, inGarden, insideMuseum, pushOut, solidAt, spotOf, startAt } from './townLayout'
import { AIM_HOLD, AIM_PART, SCOPE_FOV, SKY, WALK_FOV, earthScope, moveScope, nearestSky, skyDir } from './earthSky'
import { launch, scheduleLaunch } from './earthLaunch'
import { useStamps } from '../../state/stamps'
import { bodies } from '../../state/registry'
import { DEPART_CAM, DEPART_KID, DEPART_KID_YAW, SHOW_CROWD, SHOW_GUIDE, SHOW_ME, SHOW_PARTNER, SHOW_PHOTO_AT, SHOW_PHOTO_CAM, departCam, departFov, departView, resetDepartCam, sceneT } from './EarthDeparture'
import { KICK_DECK, KickScooter } from './kickScooter'
import { CERE, INTRO, TO_BOOTH, partnerSpot } from './partner'
import { wearMedal } from './medal'
import { chime, footstep, setEarthSound, startEarthSound, stopEarthSound, tick } from './earthSound'

// 地球の町の人：自分（後ろから見るカメラ）、近所の子、博物館の案内役（学芸員のリナ）、歩道を歩く町の人。
// 自分は子ども 4 人から選ぶ（Rocketbox の子ども）。町の人は公園と同じ人。案内役は Business_Female_02（junji さんに見せた候補 A。仮）
// 町に入ってすぐ、町はずれの発射台からロケットが上がる：カメラが空を追い、みんなが見上げ、近所の子が「庭に、もっと大きいのがあるよ」と教える。

/** 主人公にできる子ども。絵は public/earth/hero-<n>.webp。はじめの 2 人（HERO_COUNT）が選べる主人公で、
 *  tripo：junji さんの Tripo の子（public/earth/heroes/<file>.glb、2026-12-03 から主人公）。
 *  それ以外は Rocketbox（public/walk/mobs/rocketbox/<file>.glb）で、近所の子（主人公の番号 + 2） */
export const HEROES: { file: string; height: number; tripo?: boolean }[] = [
  { file: 'girl', height: 1.36, tripo: true },
  { file: 'boy', height: 1.38, tripo: true },
  { file: 'Female_Child_01', height: 1.36 },
  { file: 'Male_Child_01', height: 1.38 },
]
const heroUrl = (base: string, h: (typeof HEROES)[number]) => (h.tripo ? `${base}earth/heroes/${h.file}.glb` : `${base}walk/mobs/rocketbox/${h.file}.glb`)
/** 子どもを 1 人読む（Tripo の主人公か Rocketbox の子） */
export async function loadKid(base: string, motions: MotionData, h: (typeof HEROES)[number]) {
  const tp = await import('../walk/trialPeople')
  const [m] = h.tripo ? await tp.loadHeroPeople(base, motions, [h]) : await tp.loadRocketboxPeople(base, motions, [{ ...h, age: 'child' as const }])
  return m
}

/** 案内役の素材（public/walk/mobs/rocketbox/<file>.glb）と身長 */
export const GUIDE_MODEL = { file: 'Business_Female_02', height: 1.66 }
/** 天文学者のハル（天文台の望遠鏡のそば） */
export const ASTRO_MODEL = { file: 'Male_Adult_14', height: 1.74 }

const WALK = 1.7
const RUN = 4.8
const JUMP = 3.6
/** キックボードの速さ（ふつう・こぐ） */
const KICK = 7.5
const KICK_FAST = 11
/** はじめの打ち上げ：点火から、望遠で追う秒数（はじめは強い望遠、14 秒から少し引いて、煙の柱ごと見せる） */
const OPEN_TELE = 30
const G = 9.8
const RAD = 0.32

/** 自分の位置（町の HUD・デバッグが読む） */
export const earthWalker = { x: 0, z: 0, h: 0, yaw: 0, speed: 0 }
/** 相棒の位置（デバッグ・撮影が読む） */
export const earthPartner = { x: 0, z: 0, key: '' }

function seeded(n: number) {
  let s = n
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

type Stroller = { p: VrmPerson; line: (typeof STROLLS)[number]; x: number; z: number; dir: 1 | -1; speed: number; pause: number; yaw: number }

const turnTo = (from: number, to: number, k: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + d * Math.min(1, k)
}

export function EarthActors() {
  const { camera, scene } = useThree()
  const st = useMemo(
    () => ({
      me: new Mannequin({ height: 1.36, skin: 0xd9b59a, hair: 0x3a2a20, top: 0x4a7aa8, bottom: 0x39404a, shoes: 0x2a2a2a }) as Person,
      height: 1.36,
      guide: null as VrmPerson | null,
      astro: null as VrmPerson | null,
      wasScope: false,
      kid: null as VrmPerson | null,
      kidYaw: KID.yaw,
      kidWave: 0,
      people: [] as Stroller[],
      scooter: null as KickScooter | null,
      vx: 0,
      vz: 0,
      roll: 0,
      yaw: 0,
      body: 0,
      pitch: 0.18,
      dist: 4.4,
      vy: 0,
      air: false,
      phase: 0,
      stride: 0,
      cam: new THREE.Vector3(),
      camInit: false,
      /** はじめの打ち上げ：自分で見回したら、カメラを空へ向けるのをやめる */
      looked: false,
      /** はじめの打ち上げを追うあいだ、カメラを右へずらす量（m） */
      side: 0,
      kidCalled: false,
      kidHeight: 1.36,
      /** 表彰式の金メダル（段階 3c）：かけた人と、そのメダル */
      medal: { me: null as null | { who: object; m: THREE.Object3D }, kid: null as null | { who: object; m: THREE.Object3D } },
      /** 主人公が見えた時刻（相棒を待つのはここから） */
      heroAt: 0,
      /** 相棒の今の所・いる場所の名前・走っていく道・見えないうちに移る */
      px: 0,
      pz: 0,
      pKey: '',
      pPath: [] as { x: number; z: number }[],
      pWarp: false,
      introLine: -1,
      introLineAt: 0,
      introFace: false,
      callKey: '',
      callAt: -99,
      guideAway: false,
      snapped: false,
      pSpeed: 0,
      frustum: new THREE.Frustum(),
      pm: new THREE.Matrix4(),
      lastCount: 99,
    }),
    [],
  )

  // はじめの場所・人の読み込み
  useEffect(() => {
    const s0 = useEarthTown.getState()
    const s = s0.start
    const at = s === 'street' || s === 'home' ? START.street : s === 'museum' ? START.museum : s === 'future' ? START.future : startAt(s)
    earthWalker.x = at.x
    earthWalker.z = at.z
    earthWalker.h = 0
    st.yaw = st.body = at.yaw
    st.camInit = false
    st.looked = false
    st.kidCalled = s !== 'street'
    startEarthSound()
    // 通りから入ったときは、すぐ打ち上げ（主人公を選ぶ画面が出ているあいだは待つ）
    // 通りからのときは、主人公が出て、町の絵を読み終えてから秒読み（前は主人公を選んだ瞬間に始まり、
    // 回線が遅いと、人がそろう前に打ち上げが終わっていた。2026-12-05）
    // 段階 2：通りから入ったときの打ち上げはやめ、相棒と発射台のロケットを見る冒頭の場面にした（打ち上げは 3 日後）
    // 2026-12-06：ときどきの打ち上げもやめた（打ち上げは町の一大イベント。上がるのは旅立ちの場面だけ）
    scheduleLaunch(Infinity)
    const openingGo = (t: { heroShown: boolean; worldReady: boolean; phase: string; arrivePending: boolean }) => {
      // 宇宙から帰ってきた：おかえりの場面
      if (s === 'home' && t.arrivePending && t.heroShown && t.worldReady && t.phase === 'town') return beginArrive()
    }
    const offOpening = useEarthTown.subscribe(openingGo)
    openingGo(useEarthTown.getState())
    let dead = false
    const base = import.meta.env.BASE_URL
    let motions: MotionData | null = null
    let loadedHero = -1
    // 主人公を選ぶ画面のあいだに、選べる子と動きのデータを先に取っておく（選んだらすぐ出る）
    if (s0.hero === null) {
      for (const h of HEROES.slice(0, HERO_COUNT)) void fetch(heroUrl(base, h)).catch(() => {})
      void fetch(`${base}walk/motions.json`).catch(() => {})
    }
    // 主人公をいちばん先に読む（町の人 10 人以上の読み込みを待たない。前は全員を読み終えるまで棒人間のままだった）
    let heroJob: Promise<void> | null = null
    let heroReady: () => void = () => {}
    const heroGate = new Promise<void>((ok) => (heroReady = ok))
    const loadHero = async (hero: number) => {
      if (hero === loadedHero) return
      loadedHero = hero
      st.heroAt = 0
      await prepareVrmClone()
      motions ??= (await fetch(`${base}walk/motions.json`).then((x) => x.json())) as MotionData
      // 相棒は、選ばなかったほうの主人公（段階 2。前は Rocketbox の近所の子）
      const pick = [HEROES[hero], HEROES[1 - hero]]
      const me = await loadKid(base, motions, pick[0])
      if (dead || loadedHero !== hero) return
      const old = st.me
      st.me = new VrmPerson(me, seeded(77), 1, true)
      st.height = pick[0].height
      old.group.removeFromParent()
      old.dispose()
      st.scooter?.dispose()
      st.scooter = null
      useEarthTown.setState({ heroShown: true })
      heroReady()
      // 相棒は主人公のあと（はじめは、いまの場面の所に立つ）
      const kid = await loadKid(base, motions, pick[1])
      if (dead || loadedHero !== hero) return
      st.kid?.dispose()
      st.kid = new VrmPerson(kid, seeded(31), 1, true)
      st.kidHeight = pick[1].height
      const sp = partnerSpot(useEarthTown.getState())
      st.pKey = sp.key
      // 問いに答えるあいだ（いる所が決まっていない）は、主人公のとなり
      const p0 = Number.isFinite(sp.spot.x) ? sp.spot : { x: earthWalker.x + 1.2, z: earthWalker.z + 0.6, yaw: st.body }
      st.px = p0.x
      st.pz = p0.z
      st.kidYaw = p0.yaw
      st.pPath = []
      st.pWarp = false
      st.kid.group.position.set(st.px, groundAt(st.px, st.pz), st.pz)
      st.kid.group.rotation.y = st.kidYaw
    }
    const offHero = useEarthTown.subscribe((n, p) => {
      if (n.hero === null || n.hero === p.hero) return
      heroJob = loadHero(n.hero).catch((e) => (console.error('[earth] hero', e), useEarthTown.setState({ heroShown: true }), heroReady()))
    })
    ;(async () => {
      try {
        // 町の人は、主人公が出てから読む（回線を主人公にゆずる）
        const h0 = useEarthTown.getState().hero
        if (h0 !== null) heroJob = loadHero(h0).catch((e) => (console.error('[earth] hero', e), useEarthTown.setState({ heroShown: true }), heroReady()))
        await heroGate
        if (dead) return
        const models = await prepareVrmPeople()
        if (dead || !models.length) return
        // 町の人：歩道を行ったり来たり（スマホは少なめ）
        const n = lowMemory() ? 3 : STROLLS.length
        const r = seeded(5)
        for (let i = 0; i < n; i++) {
          const model = models[(i * 3 + 1) % models.length] as VrmModel
          const line = STROLLS[i]
          const dir = r() < 0.5 ? 1 : -1
          st.people.push({ p: new VrmPerson(model, seeded(100 + i)), line, x: line.x0 + r() * (line.x1 - line.x0), z: line.z, dir, speed: 1.1 + r() * 0.4, pause: 0, yaw: dir > 0 ? -Math.PI / 2 : Math.PI / 2 })
        }
        // 案内役
        motions ??= (await fetch(`${base}walk/motions.json`).then((x) => x.json())) as MotionData
        const [g, a] = await (await import('../walk/trialPeople')).loadRocketboxPeople(base, motions, [GUIDE_MODEL, ASTRO_MODEL])
        if (dead) return
        st.guide = new VrmPerson(g, seeded(9))
        st.guide.group.position.set(GUIDE.x, groundAt(GUIDE.x, GUIDE.z), GUIDE.z)
        st.guide.group.rotation.y = GUIDE.yaw
        st.astro = new VrmPerson(a, seeded(21))
        st.astro.group.position.set(ASTRO.x, groundAt(ASTRO.x, ASTRO.z), ASTRO.z)
        st.astro.group.rotation.y = ASTRO.yaw
        // 主人公と近所の子を読み終えてから「そろった」
        await heroJob
      } catch (e) {
        console.error('[earth] people', e)
      } finally {
        if (!dead) useEarthTown.setState({ peopleReady: true })
      }
    })()
    return () => {
      dead = true
      offHero()
      offOpening()
      launch.cine = false
      stopEarthSound()
      scheduleLaunch(Infinity)
      st.me.dispose()
      st.guide?.dispose()
      st.astro?.dispose()
      st.kid?.dispose()
      st.scooter?.dispose()
      for (const s of st.people) s.p.dispose()
      st.people = []
      st.guide = st.kid = st.astro = null
      earthScope.fov = WALK_FOV
      st.scooter = null
    }
  }, [st])

  const tmp = useMemo(
    () => ({
      head: new THREE.Vector3(),
      want: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      look: new THREE.Vector3(),
      p: { x: 0, z: 0 },
      pp: new THREE.Vector3(),
      gripL: new THREE.Vector3(),
      gripR: new THREE.Vector3(),
      footL: new THREE.Vector3(),
      footR: new THREE.Vector3(),
      toeL: new THREE.Vector3(),
      toeR: new THREE.Vector3(),
      q: new THREE.Quaternion(),
    }),
    [],
  )

  useFrame(({ gl }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    for (const g of [st.me.group, st.guide?.group, st.astro?.group, st.kid?.group, st.scooter?.group, ...st.people.map((s) => s.p.group)]) if (g && !g.parent) scene.add(g)
    earthCtl.scene = scene
    const w = useEarthTown.getState()
    const now = earthNow()
    if (earthCtl.tp) {
      const t = earthCtl.tp
      earthWalker.x = t.x
      earthWalker.z = t.z
      st.yaw = st.body = t.yaw
      if (t.pitch !== undefined) st.pitch = t.pitch
      if (t.dist !== undefined) st.dist = t.dist
      if (t.body !== undefined) st.body = t.body
      st.camInit = false
      st.looked = true
      st.vx = st.vz = 0
      earthCtl.tp = null
    }
    // 旅立ちの場面：主人公（かくれている）を、カメラの所（外）へ。中・外の明かりや描く物が、カメラに合う
    const scn = sceneT()
    if (scn && w.show) {
      // 打ち上げの日：主人公は招待席（いちばん前）で、相棒のとなり。発射台を向いて立つ
      earthWalker.x = SHOW_ME.x
      earthWalker.z = SHOW_ME.z
      // 記念写真のときは、ふり向いてカメラを見る
      st.yaw = DEPART_KID_YAW
      st.body = DEPART_KID_YAW + Math.PI * THREE.MathUtils.smoothstep(scn.t, SHOW_PHOTO.turn, SHOW_PHOTO.turn + 0.8)
      st.vx = st.vz = 0
    } else if (scn) {
      earthWalker.x = DEPART_CAM.x
      earthWalker.z = DEPART_CAM.z
      // おかえりのあいだ、ふだんの打ち上げは止める（旅立ちは、発射台のロケットに乗る：EarthDeparture が点火の時刻を決める）
      if (scn.mode === 'down' && (launch.next !== Infinity || launch.ignite >= 0)) scheduleLaunch(Infinity)
    }
    const talking = w.talk !== null || w.card !== null || w.hero === null || w.picking || w.scope || w.dusk > 0 || w.pass !== null || w.depart > 0 || w.arrive > 0 || w.intro > 0 || w.cere > 0 || w.show > 0 || w.showEnd
    const inside = insideMuseum(earthWalker.x, earthWalker.z)

    // ---- 冒頭の場面（段階 2）：町と相棒がそろったら始める。相棒が読めなかったら、とばす ----
    if (w.introPending && w.phase === 'town' && w.heroShown && w.worldReady && !w.picking && w.hero !== null) {
      // 相棒を待つのは主人公が見えてから 40 秒（町に着いた時から数えると、遅い PC では主人公を読むだけで 40 秒を過ぎ、場面がとばされた）
      if (!st.heroAt) st.heroAt = now
      if (st.kid) startIntro()
      else if (now - st.heroAt > 40) endIntro()
    }
    if (w.intro || w.cere) {
      const at = w.cere ? CERE.me : INTRO.me
      earthWalker.x = at.x
      earthWalker.z = at.z
      st.yaw = at.yaw
      // 冒頭：2 行目からは、話す人が相手のほうへ体を向ける（聞く人も少し）。棒立ちにしない
      if (w.intro) {
        if (st.introLine !== w.introLine) {
          st.introLine = w.introLine
          st.introLineAt = now
        }
        const who = ui().earthTown.intro.lines[w.introLine]?.who
        const a = w.introLine < 1 ? 0 : who === 'me' ? 0.55 : 0.28
        st.body = turnTo(st.body, at.yaw - a, dt * 4)
      } else st.body = at.yaw
      st.vx = st.vz = 0
      st.looked = true
    }

    // ---- 望遠鏡：なぞって向きを変え、天体をまん中に入れて少し待つと「見つけた」 ----
    if (w.scope !== st.wasScope) {
      st.wasScope = w.scope
      earthScope.fov = w.scope ? SCOPE_FOV : WALK_FOV
      earthScope.aim = earthScope.skip = null
      earthScope.held = earthScope.idle = 0
      st.camInit = false
    }
    if (w.scope) {
      const ease = Math.min(1, dt * 2.6)
      if (w.found) {
        // 見つけた：まん中に合わせて、大きく寄る
        const t = SKY[w.found]
        earthScope.az += Math.atan2(Math.sin(t.az - earthScope.az), Math.cos(t.az - earthScope.az)) * ease
        earthScope.alt += (t.alt - earthScope.alt) * ease
        earthScope.fov += (t.zoom - earthScope.fov) * ease
        earthScope.aim = null
        earthScope.held = earthScope.idle = 0
        earthScope.skip = w.found
      } else {
        moveScope(earthInput.lookX, earthInput.lookY)
        const kx = earthInput.right + earthInput.stickX
        const ky = earthInput.fwd - earthInput.stickY
        if (kx || ky) moveScope(kx * dt * 1.6, -ky * dt * 1.6)
        earthScope.fov += (SCOPE_FOV - earthScope.fov) * ease
        earthScope.idle += dt
        const n = nearestSky(earthScope.az, earthScope.alt, SKY_IDS)
        const range = AIM_PART * SCOPE_FOV * (Math.PI / 180)
        if (n && earthScope.skip && (n.id !== earthScope.skip || n.angle > range * 2)) earthScope.skip = null
        if (n && n.angle < range && n.id !== earthScope.skip) {
          const t = SKY[n.id]
          earthScope.aim = n.id
          earthScope.held += dt
          // まん中へ、そっと引きよせる
          earthScope.az += Math.atan2(Math.sin(t.az - earthScope.az), Math.cos(t.az - earthScope.az)) * Math.min(1, dt * 1.5)
          earthScope.alt += (t.alt - earthScope.alt) * Math.min(1, dt * 1.5)
          if (earthScope.held >= AIM_HOLD) {
            findSky(n.id)
            chime()
          }
        } else {
          earthScope.aim = null
          earthScope.held = 0
        }
      }
      earthInput.lookX = earthInput.lookY = 0
    }

    // ---- 向き ----
    if (earthInput.lookX || earthInput.lookY) st.looked = true
    st.yaw -= earthInput.lookX
    st.pitch = THREE.MathUtils.clamp(st.pitch + earthInput.lookY, -1.35, 1.0)
    earthInput.lookX = earthInput.lookY = 0
    if (earthInput.zoom) {
      st.dist = THREE.MathUtils.clamp(st.dist * (1 + earthInput.zoom * 0.12), 1.8, 10)
      earthInput.zoom = 0
    }
    // はじめの打ち上げ：秒読みの終わりから、カメラが発射台のほうを向き、上がるロケットを追う（自分で見回したら、やめる）
    const watching = launch.t >= 0 && launch.t < 42
    const openingCam = launch.opening && !st.looked && !inside && ((launch.ignite < 0 && launch.next - now < 3.5) || (launch.t >= 0 && launch.t < OPEN_TELE))
    launch.cine = openingCam
    if (openingCam) {
      const dx = launch.pos.x - earthWalker.x
      const dz = launch.pos.z - earthWalker.z
      const elev = Math.atan2(launch.pos.y - 1.2, Math.hypot(dx, dz))
      st.yaw = turnTo(st.yaw, Math.atan2(-dx, -dz), dt * 1.6)
      st.pitch += (THREE.MathUtils.clamp(-elev * 0.9 + 0.02, -1.2, 0.2) - st.pitch) * Math.min(1, dt * 1.6)
    }
    // 秒読みの音と、上がった数
    if (launch.ignite < 0 && launch.next - now < 5 && launch.next - now > 0) {
      const n = Math.ceil(launch.next - now)
      if (n !== st.lastCount) {
        st.lastCount = n
        tick(false)
      }
    } else if (launch.t >= 0 && st.lastCount !== 0) {
      st.lastCount = 0
      tick(true)
    } else if (launch.t < 0 && launch.next - now >= 5) st.lastCount = 99

    // ---- 乗る・降りる ----
    if (earthInput.ride) {
      earthInput.ride = false
      if (!talking && !inside && st.me instanceof VrmPerson) useEarthTown.setState({ riding: !w.riding })
    }
    let riding = w.riding && st.me instanceof VrmPerson
    if (riding && inside) {
      useEarthTown.setState({ riding: false })
      riding = false
    }
    if (riding && !st.scooter) st.scooter = new KickScooter(st.height)
    if (st.scooter) st.scooter.group.visible = riding

    // ---- 歩く・走る・キックボード ----
    let f = earthInput.fwd - earthInput.stickY
    let r = earthInput.right + earthInput.stickX
    if (talking) f = r = 0
    const l = Math.hypot(f, r)
    if (l > 1) {
      f /= l
      r /= l
    }
    const run = earthInput.shift || earthInput.run
    const top = riding ? (run ? KICK_FAST : KICK) : run ? RUN : WALK
    const sp = top * Math.min(1, Math.hypot(f, r))
    const sy = Math.sin(st.yaw)
    const cy = Math.cos(st.yaw)
    // 前 = カメラの向き（-z を yaw だけ回した向き）
    const wx = (-sy * f + cy * r) * sp
    const wz = (-cy * f - sy * r) * sp
    // キックボードは、すぐには止まらない・曲がらない
    const k = riding ? Math.min(1, dt * (sp > 0.1 ? 2.6 : 1.1)) : 1
    st.vx += (wx - st.vx) * k
    st.vz += (wz - st.vz) * k
    tmp.p.x = earthWalker.x + st.vx * dt
    tmp.p.z = earthWalker.z + st.vz * dt
    pushOut(tmp.p, RAD)
    // 町の人・案内役・近所の子の体の中へは入らない（重なって「合体」しないように）
    for (const g of [st.guide?.group, st.astro?.group, st.kid?.group, ...st.people.map((q) => q.p.group)]) {
      if (!g) continue
      const dx = tmp.p.x - g.position.x
      const dz = tmp.p.z - g.position.z
      const d = Math.hypot(dx, dz)
      const min = RAD + 0.32
      if (d < min && d > 1e-4) {
        tmp.p.x = g.position.x + (dx / d) * min
        tmp.p.z = g.position.z + (dz / d) * min
      }
    }
    // 床の高さの差（高い通路のへり・坂の横）：0.45 m より高い段は上がれず、0.6 m より低い所へは落ちない
    {
      const f0 = groundAt(earthWalker.x, earthWalker.z) + earthWalker.h
      const ok = (x: number, z: number) => {
        const f1 = groundAt(x, z)
        return f1 - f0 < 0.45 && f0 - earthWalker.h - f1 < 0.6
      }
      if (!ok(tmp.p.x, tmp.p.z)) {
        if (ok(tmp.p.x, earthWalker.z)) tmp.p.z = earthWalker.z
        else if (ok(earthWalker.x, tmp.p.z)) tmp.p.x = earthWalker.x
        else {
          tmp.p.x = earthWalker.x
          tmp.p.z = earthWalker.z
        }
      }
    }
    const moved = Math.hypot(tmp.p.x - earthWalker.x, tmp.p.z - earthWalker.z)
    earthWalker.speed = moved / Math.max(dt, 1e-4)
    // 壁に当たったら、キックボードの勢いを消す
    if (riding && earthWalker.speed < Math.hypot(st.vx, st.vz) * 0.5) {
      st.vx *= 0.5
      st.vz *= 0.5
    }
    earthWalker.x = tmp.p.x
    earthWalker.z = tmp.p.z
    const before = st.body
    if (Math.hypot(st.vx, st.vz) > 0.25) st.body = turnTo(st.body, Math.atan2(-st.vx, -st.vz), dt * (riding ? 6 : 10))
    else if (!w.show && (openingCam || (watching && !inside && l < 0.05 && !st.looked))) st.body = turnTo(st.body, Math.atan2(-(launch.pos.x - earthWalker.x), -(launch.pos.z - earthWalker.z)), dt * 2)
    const turn = Math.atan2(Math.sin(st.body - before), Math.cos(st.body - before)) / Math.max(dt, 1e-4)
    st.roll += (THREE.MathUtils.clamp(turn * 0.09, -0.3, 0.3) * Math.min(1, earthWalker.speed / 5) - st.roll) * Math.min(1, dt * 6)
    // ジャンプ
    if (earthInput.jump && !st.air && !talking) {
      st.vy = JUMP
      st.air = true
    }
    earthInput.jump = false
    if (st.air) {
      st.vy -= G * dt
      earthWalker.h += st.vy * dt
      if (earthWalker.h <= 0) {
        earthWalker.h = 0
        st.vy = 0
        st.air = false
        footstep(inside, true)
      }
    }
    let motion: Motion = st.air ? 'jump' : earthWalker.speed > 2.6 ? 'run' : earthWalker.speed > 0.15 ? 'walk' : 'idle'
    st.phase += dt * earthWalker.speed
    const floor = groundAt(earthWalker.x, earthWalker.z)
    st.me.group.position.set(earthWalker.x, floor + earthWalker.h + (riding ? KICK_DECK : 0), earthWalker.z)
    st.me.group.rotation.set(0, st.body, 0)
    if (riding && st.scooter && st.me instanceof VrmPerson) {
      const sc = st.scooter
      sc.group.position.set(earthWalker.x, floor + earthWalker.h, earthWalker.z)
      sc.group.rotation.set(0, st.body, 0)
      sc.update(dt, earthWalker.speed, -st.roll)
      st.me.group.rotation.z = -st.roll * 0.6
      sc.grips(tmp.gripL, tmp.gripR)
      st.me.grip(tmp.gripL, tmp.gripR)
      const g = st.me.group
      g.updateMatrixWorld(true)
      g.getWorldQuaternion(tmp.q)
      tmp.footL.set(-0.035, 0, -0.08).applyMatrix4(g.matrixWorld)
      tmp.footR.set(0.035, 0, 0.14).applyMatrix4(g.matrixWorld)
      tmp.toeL.set(-0.12, 0, -1).normalize().applyQuaternion(tmp.q)
      tmp.toeR.set(0.45, 0, -1).normalize().applyQuaternion(tmp.q)
      const fast = Math.min(1, earthWalker.speed / KICK_FAST)
      st.me.stance({ feet: [tmp.footL, tmp.footR], toes: [tmp.toeL, tmp.toeR], crouch: 0.03 + fast * 0.04 + (st.air ? 0.05 : 0), lean: 0.06 + fast * 0.12 })
      motion = 'ride'
    } else if (st.me instanceof VrmPerson) {
      st.me.grip(null, null)
      st.me.stance(null)
    }
    // 自分も、止まっているときはロケットを見上げる
    if (earthCtl.portrait && st.me instanceof VrmPerson) st.me.look(null)
    else if ((w.intro || w.cere) && st.me instanceof VrmPerson) {
      // 冒頭：相棒が話すときは相棒を見る（はじめの「見て！」は、いっしょに発射台を見る）
      // 冒頭：2 人とも発射台のほうを、まっすぐ見る
      st.me.look(null)
      if (w.intro) {
        const line = ui().earthTown.intro.lines[w.introLine]
        const mine = line?.who === 'me' && w.introLine >= 1
        st.me.face({ Smile: mine ? 0.8 : 0.25 })
        st.introFace = true
        // 最後の「よし、行こう！」で、とびはねる
        const since = now - st.introLineAt
        if (mine && w.introLine === ui().earthTown.intro.lines.length - 1 && since > 0.25 && since < 1.4) motion = 'jump'
      }
    } else if (w.show && st.me instanceof VrmPerson) {
      const photo = !!scn && scn.t >= SHOW_PHOTO.turn
      st.me.look(photo ? null : departView.ship)
      st.me.face({ Smile: photo ? 1 : 0 })
      // 上がった！ とびはねて喜ぶ
      if (scn && scn.t > DEPART.ignite + 2.2 && scn.t < DEPART.ignite + 3.4) motion = 'jump'
    }
    else if (st.me instanceof VrmPerson) st.me.look(watching && !inside && earthWalker.speed < 0.3 ? launch.pos : null)
    st.me.pose(motion, st.phase, dt, earthWalker.speed)
    earthWalker.yaw = st.body
    // 足音（歩はばごと）
    if (!riding && !st.air && earthWalker.speed > 0.3) {
      st.stride += moved
      const step = (earthWalker.speed > 2.6 ? 1.05 : 0.62) * (st.height / 1.7)
      if (st.stride > step) {
        st.stride = 0
        footstep(inside, earthWalker.speed > 2.6)
      }
    }

    // ---- 中・外、ロケットの庭 ----
    if (inside !== w.inside) useEarthTown.setState({ inside })
    if (!w.garden && inGarden(earthWalker.x, earthWalker.z)) {
      reachGarden()
      chime()
    }

    // ---- 近くのもの ----
    let near: EarthNear = null
    let best = Infinity
    const dg = Math.hypot(earthWalker.x - GUIDE.x, earthWalker.z - GUIDE.z)
    // 受付のリナは台のうしろ（台の前から話せる）
    if (dg < 3.6) {
      near = 'guide'
      best = dg - 1
    }
    const dk = Math.hypot(earthWalker.x - st.px, earthWalker.z - st.pz)
    if (st.kid && dk < 2.6 && !w.intro && st.pPath.length === 0) {
      near = 'kid'
      best = dk - 1
    }
    // 天文台：天文学者と望遠鏡
    const da = Math.hypot(earthWalker.x - ASTRO.x, earthWalker.z - ASTRO.z)
    if (da < 2.8) {
      near = 'astro'
      best = da - 1
    }
    const ds = Math.hypot(earthWalker.x - SCOPE.x, earthWalker.z - SCOPE.z) - SCOPE.r
    if (ds < 2.6 && ds < best) {
      near = 'scope'
      best = ds
    }
    if (inside) {
      // 高い通路の上からは、下の展示にはさわれない
      const high = earthWalker.h + groundAt(earthWalker.x, earthWalker.z) > 1.5
      for (const id of [...EXHIBITS, ...VR_IDS]) {
        const e = spotOf(id)
        const d = exhibitDist(e, earthWalker.x, earthWalker.z)
        if (!high && d < e.reach && d < best) {
          near = id
          best = d
        }
      }
      // 未来のコーナー：模型の台に近づくと「この船で宇宙へ」
      if (!high && inFuture(earthWalker.x, earthWalker.z)) {
        let fs: FutureShipId | null = null
        let fd = 1.5
        for (const k of FUTURE_SHIPS) {
          const d = Math.hypot(earthWalker.x - k.x, earthWalker.z - k.z) - PED_R
          if (d < fd) {
            fd = d
            fs = k.id
          }
        }
        if (fs && fd < best) {
          near = 'future'
          best = fd
          if (w.fship !== fs) useEarthTown.setState({ fship: fs })
        }
      }
      // きみの展示ケース（前に立つと、新しい品の印が消える）
      if (Math.abs(earthWalker.x - CASE.x) < CASE.gap + 2 && earthWalker.z < CASE.z + 4.2 && best > 0.5) {
        near = 'case'
        if (w.caseSeen !== stampCount(w.stamps)) {
          seeCase()
          chime()
        }
      }
    } else
      for (const k of ROCKETS) {
        const d = Math.hypot(earthWalker.x - k.x, earthWalker.z - k.z) - k.r
        if (d < 9 && d < best) {
          near = k.id
          best = d
        }
      }
    // 宝箱（段階 3b）：場所が分かったら、その前で「開ける」。カギを持っていれば、塔の星図の前で「合言葉」
    if (w.chest >= 0 && !w.rallyDone) {
      const c = CHEST_AT[CHEST_SPOTS[w.chest]]
      const dc = Math.hypot(earthWalker.x - c.x, earthWalker.z - c.z)
      // 相棒は宝箱のとなりで待つので、宝箱を先にする
      if (dc < 2.4 && (near === 'kid' || dc < best + 1)) {
        near = 'chest'
        best = dc
      }
    }
    if (w.key && inOldRoom(earthWalker.x, earthWalker.z)) {
      const dt2 = Math.hypot(earthWalker.x - CHART_SPOT.x, earthWalker.z - CHART_SPOT.z)
      if (dt2 < 1.9) {
        near = 'chart'
        best = dt2
      }
    }
    if (near !== w.near) useEarthTown.setState({ near })
    if (earthInput.touch) {
      earthInput.touch = false
      if (inside && (near === 'apollo17' || near === 'shuttle' || near === 'iss')) {
        touchExhibit(near)
        tick(false)
      }
    }
    if (earthInput.use) {
      earthInput.use = false
      if (w.intro) nextIntro(ui().earthTown.intro.lines.length)
      else if (w.cere) nextCere(ui().earthTown.rally.cere.lines.length)
      else if (w.showEnd) closeShowEnd()
      else if (w.depart || w.arrive || w.vrOn || w.show) {
        // 場面のあいだは何もしない
      } else if (w.pass) startDeparture(w.pass)
      else if (w.award) closeAward()
      else if (w.keyCard) closeKeyCard()
      else if (w.chartCard) {
        // 合言葉のカードは、ボタンでえらぶ
      }
      else if (w.quiz) {
        // 問いのカードは、ボタンでえらぶ（E では閉じない）
      } else if (w.celebrate || w.gift) closeParty()
      else if (w.book) useEarthTown.setState({ book: false })
      else if (w.scope) {
        if (w.found) releaseSky()
        else closeScope()
      } else if (w.talk !== null) nextTalk(talkLines().length)
      else if (w.card) useEarthTown.setState({ card: null })
      else if (near === 'guide' || near === 'kid' || near === 'astro') openTalk(near)
      else if (near === 'scope') openScope()
      else if (near === 'chest') openChest()
      else if (near === 'chart') openChart()
      else if (near === 'future' && w.fship) openPass(w.fship)
      else if (inside && (near === 'apollo17' || near === 'shuttle' || near === 'iss' || near === 'rover' || near === 'planets')) openCard(near)
    }

    // ---- 案内役：近くの人を見る。話しているときは体もこちらへ ----
    tmp.head.set(earthWalker.x, floor + earthWalker.h + st.height * 0.9 + (riding ? KICK_DECK : 0), earthWalker.z)
    if (st.guide) {
      const g = st.guide
      // 打ち上げの日：リナも、2 人のそばで見る（終わったら受付へもどる）
      if (w.show) {
        g.group.position.set(SHOW_GUIDE.x, groundAt(SHOW_GUIDE.x, SHOW_GUIDE.z), SHOW_GUIDE.z)
        g.group.rotation.y = DEPART_KID_YAW
        st.guideAway = true
      } else if (st.guideAway) {
        g.group.position.set(GUIDE.x, groundAt(GUIDE.x, GUIDE.z), GUIDE.z)
        g.group.rotation.y = GUIDE.yaw
        g.group.visible = true
        st.guideAway = false
      }
      if (w.show) {
        g.look(departView.ship)
        g.pose('idle', 0, dt)
        // 記念写真は、リナが撮る（カメラの所にいるので、写らない）
        g.group.visible = !(scn && scn.t >= SHOW_PHOTO.turn)
      } else {
      g.look(dg < 6 ? tmp.head : null)
      const want = dg < 3.5 ? Math.atan2(-(earthWalker.x - GUIDE.x), -(earthWalker.z - GUIDE.z)) : GUIDE.yaw
      g.group.rotation.y = turnTo(g.group.rotation.y, want, dt * 2)
      g.pose((w.talk !== null && w.who === 'guide' && w.talk === 0) || (w.cere && w.cereLine === 1) ? 'wave' : 'idle', 0, dt)
      }
    }

    // ---- 天文学者：近くの人を見る。話しているときは体もこちらへ ----
    if (st.astro) {
      const g = st.astro
      g.look(da < 7 && !w.scope ? tmp.head : null)
      const want = da < 4.5 && !w.scope ? Math.atan2(-(earthWalker.x - ASTRO.x), -(earthWalker.z - ASTRO.z)) : ASTRO.yaw
      g.group.rotation.y = turnTo(g.group.rotation.y, want, dt * 2)
      g.pose(w.talk === 0 && w.who === 'astro' ? 'wave' : 'idle', 0, dt)
    }

    // ---- 近所の子：打ち上げを見上げ、そのあと手をふって庭のことを教える ----
    if (st.kid && scn) {
      // 旅立ち・おかえりの場面：カメラの前で、発射台の船を見送る・出むかえる（手をふる）
      const kd = st.kid
      // 打ち上げの日は、主人公のとなり（相棒）。手はふらない（Tripo の男の子は、手をふるとシャツがゆがむ）
      const at = w.show ? SHOW_PARTNER : DEPART_KID
      kd.group.position.set(at.x, groundAt(at.x, at.z), at.z)
      const photo = w.show > 0 && scn.t >= SHOW_PHOTO.turn
      kd.group.rotation.y = DEPART_KID_YAW - (w.show ? Math.PI * THREE.MathUtils.smoothstep(scn.t, SHOW_PHOTO.turn + 0.15, SHOW_PHOTO.turn + 0.95) : 0)
      kd.look(photo ? null : departView.ship)
      if (w.show) kd.face({ Smile: photo ? 1 : 0 })
      const hop = w.show > 0 && scn.t > DEPART.ignite + 2.6 && scn.t < DEPART.ignite + 3.8
      kd.pose(hop ? 'jump' : !w.show && (scn.mode === 'down' || scn.t > 6.6) ? 'wave' : 'idle', 0, dt)
    } else if (st.kid) {
      // ---- 相棒（段階 2）：決まった場所で待つ。冒頭のあとは受付のブースへ走る。ほかの場所へは、見えないうちに移る ----
      const kd = st.kid
      const sp = partnerSpot(w)
      if (sp.key !== st.pKey) {
        const from = st.pKey
        st.pKey = sp.key
        if (Number.isFinite(sp.spot.x)) {
          if (from === 'intro' && sp.key === 'booth') st.pPath = TO_BOOTH.map((p) => ({ ...p }))
          else st.pWarp = true
        }
      }
      if (st.pWarp) {
        // 画面の外か、遠くにいるときだけ移る（目の前で消えないように）
        st.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        st.frustum.setFromProjectionMatrix(st.pm)
        tmp.pp.set(st.px, groundAt(st.px, st.pz) + 0.7, st.pz)
        const seen = st.frustum.containsPoint(tmp.pp) && Math.hypot(st.px - earthWalker.x, st.pz - earthWalker.z) < 35
        if (!seen) {
          st.px = sp.spot.x
          st.pz = sp.spot.z
          st.kidYaw = sp.spot.yaw
          st.pWarp = false
          st.pPath = []
        }
      }
      let moving = 0
      let introHop = false
      if (st.pPath.length) {
        const t = st.pPath[0]
        const ddx = t.x - st.px
        const ddz = t.z - st.pz
        const d = Math.hypot(ddx, ddz)
        st.pSpeed = Math.min(4.2, st.pSpeed + dt * 4)
        const step = st.pSpeed * dt
        if (d <= step) {
          st.px = t.x
          st.pz = t.z
          st.pPath.shift()
        } else {
          st.px += (ddx / d) * step
          st.pz += (ddz / d) * step
          st.kidYaw = turnTo(st.kidYaw, Math.atan2(-ddx, -ddz), dt * 8)
        }
        moving = st.pSpeed
      } else st.pSpeed = 0
      kd.group.position.set(st.px, groundAt(st.px, st.pz), st.pz)
      earthPartner.x = st.px
      earthPartner.z = st.pz
      earthPartner.key = st.pKey
      const dkk = Math.hypot(earthWalker.x - st.px, earthWalker.z - st.pz)
      if (w.cere) {
        // 表彰式：主人公のとなりに立って、リナのほうを向く
        st.px = CERE.partner.x
        st.pz = CERE.partner.z
        st.pPath = []
        st.pWarp = false
        st.kidYaw = CERE.partner.yaw
        kd.group.position.set(st.px, groundAt(st.px, st.pz), st.pz)
        earthPartner.x = st.px
        earthPartner.z = st.pz
        kd.look(null)
      } else if (w.intro) {
        // 冒頭：2 人で発射台のほうを向く。2 行目からは、話す人が相手のほうへ体を向ける
        const line = ui().earthTown.intro.lines[w.introLine]
        const speaking = line?.who === 'partner' && w.introLine >= 1
        st.kidYaw = turnTo(st.kidYaw, INTRO.partner.yaw + (w.introLine < 1 ? 0 : speaking ? 0.55 : 0.28), dt * 4)
        kd.look(null)
        kd.face({ Smile: speaking ? 0.8 : 0.25 })
        // 「いっしょに出ようよ！」で、とびはねる
        const since = now - st.introLineAt
        introHop = speaking && w.introLine === 3 && since > 0.25 && since < 1.4
      } else if (!moving) {
        // 少しはなれた所に主人公が見えたら、とびはねて「こっち！」と呼ぶ（待つ場所ごとに 1 回）
        if (st.callKey !== st.pKey && dkk > 5 && dkk < 16 && w.passport && !talking && insideMuseum(st.px, st.pz) === inside) {
          st.callKey = st.pKey
          st.callAt = now
          useEarthTown.setState({ kidNote: now })
        }
        const want = dkk < 7 ? Math.atan2(-(earthWalker.x - st.px), -(earthWalker.z - st.pz)) : st.kidYaw
        st.kidYaw = turnTo(st.kidYaw, want, dt * 3)
        kd.look(watching ? launch.pos : dkk < 9 ? tmp.head : null)
      } else kd.look(null)
      kd.group.rotation.y = st.kidYaw
      if (!w.intro && st.introFace) {
        st.introFace = false
        kd.face({ Smile: 0 })
        if (st.me instanceof VrmPerson) st.me.face({ Smile: 0 })
      }
      const calling = now - st.callAt < 1.3
      kd.pose(moving > 0.2 ? 'run' : introHop || calling ? 'jump' : w.talk === 0 && w.who === 'kid' && !w.cere ? 'wave' : 'idle', 0, dt, moving)
    }

    // ---- 表彰式の金メダル：リナにかけてもらってから（場面の 4 行目から）ずっと ----
    const medalOn = w.rallyDone > 0 && (!w.cere || w.cereLine >= 3)
    for (const [k, p, h] of [['me', st.me, st.height], ['kid', st.kid, st.kidHeight]] as const) {
      const cur = st.medal[k]
      if (medalOn && p instanceof VrmPerson && cur?.who !== p) {
        cur?.m.removeFromParent()
        st.medal[k] = { who: p, m: wearMedal(p.group, h) }
      }
      const now2 = st.medal[k]
      if (now2) now2.m.visible = medalOn && now2.who === p
    }

    // ---- 町の人：打ち上げのあいだは立ち止まって見上げる ----
    for (let i = 0; i < st.people.length; i++) {
      const s = st.people[i]
      // 打ち上げの日：町の人も、招待席のうしろと横に集まって見上げる
      if (w.show && i < SHOW_CROWD.length) {
        const c = SHOW_CROWD[i]
        s.p.group.position.set(c.x, groundAt(c.x, c.z), c.z)
        s.yaw = DEPART_KID_YAW
        s.p.group.rotation.y = s.yaw
        s.p.look(departView.ship)
        s.p.pose('idle', 0, dt)
        continue
      }
      if (watching) {
        s.yaw = turnTo(s.yaw, Math.atan2(-(launch.pos.x - s.x), -(launch.pos.z - s.z)), dt * 2.5)
        s.p.group.rotation.y = s.yaw
        s.p.look(launch.pos)
        s.p.pose('idle', 0, dt)
        continue
      }
      s.p.look(null)
      const walkYaw = s.dir > 0 ? -Math.PI / 2 : Math.PI / 2
      s.yaw = turnTo(s.yaw, walkYaw, dt * 4)
      s.p.group.rotation.y = s.yaw
      if (s.pause > 0) {
        s.pause -= dt
        s.p.pose('idle', 0, dt)
        continue
      }
      s.x += s.dir * s.speed * dt
      if (s.x > s.line.x1 || s.x < s.line.x0) {
        s.dir = s.x > s.line.x1 ? -1 : 1
        s.pause = 2 + Math.random() * 4
      }
      // 自分の前ではよけて通る（なめらかに横へ。体どうしが重ならない 1 m 以上はなす）
      let wantZ = s.line.z
      if (Math.abs(s.x - earthWalker.x) < 1.6 && Math.abs(wantZ - earthWalker.z) < 1.0) wantZ = earthWalker.z + Math.sign(s.line.z - earthWalker.z || 1) * 1.0
      s.z += (wantZ - s.z) * Math.min(1, dt * 5)
      s.p.group.position.set(s.x, groundAt(s.x, s.z), s.z)
      s.p.pose('walk', 0, dt, s.speed)
    }

    // ---- カメラ（後ろから。壁の中に入らないように縮める） ----
    // 見上げるとき（pitch がマイナス）は、カメラを地面の下へ回さず、その場で上を向く（大きなロケットを足もとから見上げられる）
    const LOW = -0.1
    const dist = inside ? Math.min(st.dist, 3.6) : riding ? st.dist + 1 : st.dist
    const posPitch = Math.max(st.pitch, LOW)
    const cp = Math.cos(posPitch)
    tmp.dir.set(Math.sin(st.yaw) * cp, Math.sin(posPitch), Math.cos(st.yaw) * cp)
    let kk = 1
    for (let i = 1; i <= 16; i++) {
      const t = (i / 16) * dist
      const x = tmp.head.x + tmp.dir.x * t
      const y = tmp.head.y + tmp.dir.y * t
      const z = tmp.head.z + tmp.dir.z * t
      // 庭のロケットの胴の中にもカメラを入れない
      if (solidAt(x, y, z) || y < 0.25 || ROCKETS.some((k) => y < k.h && Math.hypot(x - k.x, z - k.z) < k.r * 0.55)) {
        kk = Math.max(0.12, (i - 1.3) / 16)
        break
      }
    }
    tmp.want.copy(tmp.head).addScaledVector(tmp.dir, dist * kk)
    if (!st.camInit) {
      st.cam.copy(tmp.want)
      st.camInit = true
    }
    st.cam.lerp(tmp.want, Math.min(1, dt * (isTouchDevice() ? 10 : 14)))
    camera.position.copy(st.cam)
    // はじめの打ち上げを追うあいだ：カメラを右へずらす（発射台は主人公のまっすぐ先なので、そのままだと体のかげになる）
    st.side += ((openingCam ? 1.5 : 0) - st.side) * Math.min(1, dt * 2.5)
    const sideX = Math.cos(st.yaw) * st.side
    const sideZ = -Math.sin(st.yaw) * st.side
    camera.position.x += sideX
    camera.position.z += sideZ
    // 打ち上げのごう音で、地面がふるえる
    const shake = launch.rumble * (inside ? 0.012 : 0.035)
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake
      camera.position.y += (Math.random() - 0.5) * shake
      camera.position.z += (Math.random() - 0.5) * shake
    }
    if (st.pitch >= LOW) camera.lookAt(tmp.head.x + sideX, tmp.head.y + 0.15, tmp.head.z + sideZ)
    else {
      // LOW より下：見る向きの上下だけを変える（LOW のとき、ちょうど頭を見る向きとつながる）
      const e = -LOW + (LOW - st.pitch) * 1.05
      const ce = Math.cos(e)
      tmp.look.set(st.cam.x + sideX - Math.sin(st.yaw) * ce * 10, st.cam.y + 0.15 + Math.sin(e) * 10, st.cam.z + sideZ - Math.cos(st.yaw) * ce * 10)
      camera.lookAt(tmp.look)
    }
    // 撮影用（__sv.earth.portrait(dist, side, up)）：主人公の顔を目の高さの前から撮る
    if (earthCtl.portrait) {
      const pr = earthCtl.portrait
      const a = st.body + Math.PI + pr.side
      camera.position.set(tmp.head.x + Math.sin(a) * pr.dist, tmp.head.y + pr.up, tmp.head.z + Math.cos(a) * pr.dist)
      camera.lookAt(tmp.head.x, tmp.head.y + pr.up, tmp.head.z)
    }
    // 望遠鏡をのぞいているあいだ：カメラは望遠鏡の所から、せまい画角で空を見る
    const cam = camera as THREE.PerspectiveCamera
    if (w.scope) {
      const d = skyDir(earthScope.az, earthScope.alt)
      cam.position.set(SCOPE.x, SCOPE.eye, SCOPE.z)
      cam.lookAt(SCOPE.x + d[0] * 100, SCOPE.eye + d[1] * 100, SCOPE.z + d[2] * 100)
    }
    // 旅立ちの場面：カメラは通りの端から、発射台の自分の船を見る。主人公は船に乗っているので、町にはいない
    const sc2 = sceneT()
    if (sc2) departCam(cam, sc2.mode, Math.max(0, sc2.t), dt)
    else resetDepartCam()
    // 記念写真：同じ所から、ふり向いた 2 人と、うしろの空をのぼるロケットの光
    const photoCut = w.show > 0 && !!sc2 && sc2.t >= SHOW_PHOTO.turn
    if (photoCut) {
      cam.position.set(SHOW_PHOTO_CAM.x, groundAt(SHOW_PHOTO_CAM.x, SHOW_PHOTO_CAM.z) + SHOW_PHOTO_CAM.y, SHOW_PHOTO_CAM.z)
      cam.lookAt(SHOW_PHOTO_AT)
    }
    // はじめの打ち上げ：点火の少し前から 13 秒、望遠で発射台のロケットを見る（6 km 先は、ふつうの画角では点にしか見えない）
    const openTele = openingCam && !sc2 && !w.scope && ((launch.ignite < 0 && launch.next - now < 1.2) || (launch.t >= 0 && launch.t < OPEN_TELE))
    if (openTele) {
      cam.position.copy(DEPART_CAM)
      cam.lookAt(launch.pos.x, launch.pos.y + 22, launch.pos.z)
    }
    // 冒頭の場面：1 行目は望遠で発射台のロケット、そのあとは 2 人を前から
    const introTele = w.intro > 0 && w.introLine === 0 && !sc2
    if (introTele) {
      cam.position.copy(DEPART_CAM)
      cam.lookAt(launch.pos.x, launch.pos.y + 4, launch.pos.z)
    } else if (w.intro && !sc2) {
      cam.position.set(INTRO.cam.x, groundAt(INTRO.cam.x, INTRO.cam.z) + INTRO.cam.y, INTRO.cam.z)
      cam.lookAt(INTRO.mid.x, groundAt(INTRO.mid.x, INTRO.mid.z) + INTRO.mid.y, INTRO.mid.z)
    } else if (w.cere && !sc2) {
      // 表彰式：リナが話すときは横から全体、2 人が話す・メダルをもらうときは台の内がわから 2 人の顔
      const who = ui().earthTown.rally.cere.lines[w.cereLine]?.who
      const c = who === 'guide' && w.cereLine !== 3 ? CERE.wide : CERE.kids
      cam.position.set(c.cam.x, groundAt(c.cam.x, c.cam.z) + c.cam.y, c.cam.z)
      cam.lookAt(c.at.x, groundAt(c.at.x, c.at.z) + c.at.y, c.at.z)
    }
    const teleK = THREE.MathUtils.smoothstep(launch.t, 14, 20)
    const openFov = 3.2 + (11 - 3.2) * teleK
    st.me.group.visible = !sc2 || w.show > 0
    // たて長の画面では、横の画角を合わせる（丸い視野に入る広さを、画面の向きによらず同じに）
    const fov = w.scope ? earthScope.fov / Math.min(1, cam.aspect) : photoCut ? 46 / Math.min(1, cam.aspect) ** 0.5 : sc2 ? departFov(sc2.mode, Math.max(0, sc2.t)) / Math.min(1, cam.aspect) : openTele ? openFov / Math.min(1, cam.aspect) : introTele ? 2.6 / Math.min(1, cam.aspect) : w.intro || w.cere ? 40 / Math.min(1, cam.aspect) ** 0.5 : WALK_FOV
    // 望遠で 6 km 先の発射台を見るときは、もやを遠くへ（ふだんのもや 3〜4 km では、ロケットが白い空にとけて見えなかった。2026-12-06）
    const fog = scene.fog instanceof THREE.Fog ? scene.fog : null
    if (fog) {
      if (fogBase.fog !== fog) {
        fogBase.fog = fog
        fogBase.near = fog.near
        fogBase.far = fog.far
      }
      const tele = (sc2 && sc2.t >= DEPART.tele && sc2.t < DEPART.wide) || openTele || introTele || photoCut
      fog.near = tele ? 5000 : fogBase.near
      fog.far = tele ? 16000 : fogBase.far
    }
    const nearZ = w.scope ? 20 : 0.1
    if (Math.abs(cam.fov - fov) > 1e-4 || cam.near !== nearZ) {
      cam.fov = fov
      cam.near = nearZ
      cam.updateProjectionMatrix()
    }
    // シャッター：いまの絵をもう一度描いて、そのまま写真にする（描いた直後なら、画面の中身を読める）
    if (photoCut && sc2 && sc2.t >= SHOW_PHOTO.snap && !st.snapped) {
      st.snapped = true
      try {
        cam.updateMatrixWorld()
        gl.render(scene, cam)
        const src = gl.domElement
        const c = document.createElement('canvas')
        c.width = 960
        c.height = Math.round((960 * src.height) / Math.max(1, src.width))
        // まん中の 7 割を切り出す（2 人を大きく）
        c.getContext('2d')!.drawImage(src, src.width * 0.15, src.height * 0.14, src.width * 0.7, src.height * 0.7, 0, 0, c.width, c.height)
        useEarthTown.setState({ showPhoto: c.toDataURL('image/jpeg', 0.86) })
      } catch {
        // 写真が撮れなくても、場面は続ける
      }
    }
    if (!w.show) st.snapped = false
    setEarthSound({ rumble: Math.max(launch.rumble, sc2 ? departView.rumble : 0), inside, roll: riding && !st.air ? Math.min(1, earthWalker.speed / KICK_FAST) : 0 })
  })
  return null
}

/** 町から宇宙へ出て、帰るまでに新しくスタンプを押した所（3 つまで、名前をつなぐ）。なければ '' */
function tripPlaces(until: number) {
  const since = spaceTrip.since
  if (!since) return ''
  const st = useStamps.getState().stamps
  const ids = Object.keys(st).filter((id) => st[id] >= since && st[id] <= until + 1000)
  return ids
    .slice(0, 3)
    .map((id) => bodies.get(id)?.name ?? id)
    .join(ui().earthTown.home.and)
}

/** 案内役の話（はじめて・もう一度） */
export function talkLines() {
  const t = ui().earthTown
  const s = useEarthTown.getState()
  // 受付のリナ：宇宙VRラリー（ラリーカードを渡す・次の一歩のヒント・表彰式）
  if (s.who === 'guide') return rallyLines()
  // 宇宙から帰ってきた（この町にいるあいだ）：行ってきた所をほめる
  if (s.homeAt && s.who === 'kid') {
    const places = tripPlaces(s.homeAt)
    return (places ? t.home.kid : t.home.kidNone).map((l) => l.replace('{places}', places))
  }
  if (s.who === 'kid') return partnerLines()
  if (s.who === 'astro') {
    const n = skyCount(s.sky)
    if (n >= SKY_IDS.length) return t.astro.all
    if (!s.astro) return t.astro.lines
    const next = SKY_IDS.find((id) => !s.sky[id])!
    return [n ? t.astro.some.replace('{n}', String(n)) : t.astro.again, t.astro.hint[next]]
  }
  return []
}
/** 相棒の話（段階 2）：ラリーの次の一歩に合わせて */
function partnerLines() {
  const t = ui().earthTown.partner
  const s = useEarthTown.getState()
  if (!s.passport) return t.card
  const step = rallyStep(s)
  if (!step) return t.done
  if (step.kind === 'finish') return t.finish
  if (step.kind === 'chest') return t.chest
  if (step.kind === 'chart') return t.chart
  if (step.kind !== 'play') return t.answer
  return t.play[step.id]
}
/** 相棒の名前（選ばなかったほうの主人公） */
export const partnerName = (hero = useEarthTown.getState().hero) => ui().earthTown.partner.names[1 - (hero ?? 0)]
/** 主人公の名前 */
export const heroName = (hero = useEarthTown.getState().hero) => ui().earthTown.partner.names[hero ?? 0]
/** 受付のリナの話。リナはヒントだけ（答えは言わない） */
function rallyLines() {
  const t = ui().earthTown
  const s = useEarthTown.getState()
  if (!s.passport) return [...t.guide.lines, t.guide.gift]
  const step = rallyStep(s)
  if (!step) return t.guide.after
  if (step.kind === 'finish') return t.guide.finish
  // 宝箱・星図：場所のヒントだけ
  if (step.kind === 'chest') return [t.guide.hint.chest, t.rally.chest.where[CHEST_SPOTS[Math.max(0, s.chest)]]]
  if (step.kind === 'chart') return [t.guide.hint.chart]
  // 宇宙から帰ってきたばかり：おかえり（行ってきた所）＋ ヒント
  const home = s.homeAt ? (tripPlaces(s.homeAt) ? t.home.guide : t.home.guideNone).slice(0, 1) : []
  return [...home, step.kind !== 'play' ? t.guide.hint.answer : t.guide.hint[step.id]]
}
/** 展示から帰ってきた回数（この起動のあいだ）。帰ってきたら案内役の話が「おかえりなさい」になる */
export const sessionVisits = { count: 0, last: null as TripId | null }

/** デバッグ・撮影：その場所へ（__sv.earth.tp）。yaw：向き、pitch：カメラの上下、dist：カメラの距離、body：体の向き（省略時は yaw） */
/** 町のもやの、ふだんの近さ・遠さ（望遠のあいだだけ変える） */
const fogBase = { fog: null as THREE.Fog | null, near: 0, far: 0 }
export const earthCtl = { tp: null as null | { x: number; z: number; yaw: number; pitch?: number; dist?: number; body?: number }, scene: null as THREE.Scene | null, portrait: null as null | { dist: number; side: number; up: number } }
export function earthTeleport(x: number, z: number, yaw = 0, pitch?: number, dist?: number, body?: number) {
  earthCtl.tp = { x, z, yaw, pitch, dist, body }
}
