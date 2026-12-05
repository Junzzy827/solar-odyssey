// 主人公を選ぶ画面の絵（public/earth/hero-<n>.webp）を作る。node tools/earth/portraits.mjs（vite を 127.0.0.1:5173 で動かしておく）
import * as THREE from 'three'
import { prepareVrmPeople, VrmPerson, type MotionData } from '../../src/components/walk/vrmPeople'
import { HEROES, loadKid } from '../../src/components/earth/EarthActors'

const W = 480
const H = 640
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true })
r.setSize(W, H)
r.setClearColor(0x000000, 0)
r.outputColorSpace = THREE.SRGBColorSpace
r.toneMapping = THREE.ACESFilmicToneMapping
document.body.appendChild(r.domElement)

/** face：会話欄の顔のアップ（斜め前から、正方形）。ふつうは主人公を選ぶ画面の絵（腰から上） */
async function shoot(i: number, face = false) {
  await prepareVrmPeople()
  const motions = (await fetch('/walk/motions.json').then((x) => x.json())) as MotionData
  const m = await loadKid('/', motions, HEROES[i])
  const p = new VrmPerson(m, () => 0.3)
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb0a590, 1.9))
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.4)
  sun.position.set(face ? 2.5 : 1.5, 2.5, -4)
  scene.add(sun)
  scene.add(p.group)
  const h = HEROES[i].height
  const w = face ? 320 : W
  const hh = face ? 320 : H
  r.setSize(w, hh)
  // 落ち着いて立つ動き（主人公の待ちの動き。前は idleNeutral のとちゅうで、頭と体が傾いて写っていた：junji 2026-12-06）
  for (let k = 0; k < 4; k++) p.pose('idle', 0, 1 / 30)
  p.group.updateMatrixWorld(true)
  let cam: THREE.PerspectiveCamera
  if (face) {
    // 人は -z が前。右斜め前（35 度）から、顔のアップ
    const head = new THREE.Vector3()
    p.group.getObjectByName(m.headName)!.getWorldPosition(head)
    const eye = head.clone().add(new THREE.Vector3(0, 0.06, 0))
    const a = (35 * Math.PI) / 180
    cam = new THREE.PerspectiveCamera(30, 1, 0.05, 20)
    cam.position.copy(eye).add(new THREE.Vector3(Math.sin(a) * 0.68, 0.02, -Math.cos(a) * 0.68))
    cam.lookAt(eye.x, eye.y - 0.05, eye.z)
    // 顔はカメラを向かせない（向くと正面の顔になる）。前を見て、少しだけカメラのほうへ
    const b = (12 * Math.PI) / 180
    p.look(eye.clone().add(new THREE.Vector3(Math.sin(b) * 2, 0, -Math.cos(b) * 2)))
  } else {
    cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 50)
    // ほぼ正面・目の高さから、腰から上
    cam.position.set(0.32, h * 0.9, -2.3)
    cam.lookAt(0, h * 0.76, 0)
  }
  if (!face) p.look(cam.position.clone())
  for (let k = 0; k < 40; k++) p.pose('idle', 0, 1 / 30)
  r.render(scene, cam)
  return r.domElement.toDataURL('image/webp', 0.9)
}
;(window as unknown as { shoot: typeof shoot }).shoot = shoot
