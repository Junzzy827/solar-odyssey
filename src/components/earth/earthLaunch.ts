import * as THREE from 'three'
import { earthNow } from '../../state/earthTown'
import { LAUNCH_PAD } from './townLayout'

// 町はずれの発射台の打ち上げ（時刻と高さ）。絵（EarthLaunch.tsx）・音（earthSound.ts）・人とカメラ（EarthActors.tsx）が同じ値を読む。
// 流れ：点火（t = 0）→ 3 秒ふかす → 上がる → 90 秒で見えなくなる。次は 4 分後。

/** 点火から、台をはなれるまで（秒） */
export const HOLD = 3
/** 点火から、見えなくなるまで（秒） */
export const FLIGHT = 90
/** 次の打ち上げまで（点火から、秒） */
export const LAUNCH_EVERY = 240
/** 音が町にとどくまで（6 km ÷ 343 m/s ≈ 17 秒）。本物と同じく、光が先で、ごう音はずっとあとから来る */
export const SOUND_DELAY = 17.5

export const launch = {
  /** 次に点火する時刻（earthNow） */
  next: Infinity,
  /** 点火した時刻。飛んでいないときは -1 */
  ignite: -1,
  /** 点火からの秒（飛んでいないときは -1） */
  t: -1,
  /** 機体の高さ（m） */
  h: 0,
  /** ロケットの今の位置（世界） */
  pos: new THREE.Vector3(LAUNCH_PAD.x, 40, LAUNCH_PAD.z),
  /** 町で聞こえる・感じるごう音の強さ（0〜1） */
  rumble: 0,
  /** 町に入って最初の打ち上げ（カメラが空を追い、近所の子が声をかける） */
  opening: false,
  /** この町に入ってから上がった数 */
  count: 0,
  /** はじめの打ち上げを、カメラが映画のように追っている（画面の上下に黒い帯を出す） */
  cine: false,
  /** 時間の速さ（ふだんは 1）。旅立ちの場面では速回し（短い場面のうちに、空高くまで上がるように） */
  rate: 1,
  /** 予約しなおした回数（絵が、前の打ち上げの煙を消す合図） */
  resets: 0,
}

/** 次の打ち上げを予約する（秒後） */
export function scheduleLaunch(inSeconds: number, opening = false) {
  launch.next = earthNow() + inSeconds
  launch.opening = opening
  launch.ignite = -1
  launch.t = -1
  launch.h = 0
  launch.rumble = 0
  launch.count = 0
  launch.rate = 1
  launch.resets++
}

/** 点火から t 秒の高さ（m）。はじめはゆっくり、だんだん速く */
export function launchHeight(t: number) {
  const k = Math.max(0, t - HOLD)
  return 1.15 * k * k + 0.012 * k * k * k
}

/** 毎フレーム（発射台の絵が呼ぶ） */
export function stepLaunch() {
  const now = earthNow()
  if (launch.ignite < 0 && now >= launch.next) {
    launch.ignite = now
    launch.count++
  }
  if (launch.ignite >= 0) {
    launch.t = (now - launch.ignite) * launch.rate
    launch.h = launchHeight(launch.t)
    if (launch.t > FLIGHT) {
      launch.rate = 1
      launch.next = now + LAUNCH_EVERY - FLIGHT
      launch.ignite = -1
      launch.t = -1
      launch.h = 0
      launch.opening = false
    }
  }
  // ごう音：音がとどいてから立ち上がり、高くなるほど小さく、終わりに消える
  const ts = launch.t - SOUND_DELAY
  launch.rumble = launch.t < 0 || ts < 0 ? 0 : Math.min(1, ts / 1.6) * (1 / (1 + launch.h / 3200)) * Math.min(1, Math.max(0, (FLIGHT - launch.t) / 12))
}
