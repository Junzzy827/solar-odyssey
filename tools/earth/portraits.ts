// 主人公を選ぶ画面の絵（public/earth/hero-<n>.webp）を作る。node tools/earth/portraits.mjs（vite を 127.0.0.1:5173 で動かしておく）
import * as THREE from 'three'
import { prepareVrmPeople, VrmPerson, type MotionData } from '../../src/components/walk/vrmPeople'
import { loadRocketboxPeople } from '../../src/components/walk/trialPeople'
import { HEROES } from '../../src/components/earth/EarthActors'

const W = 480
const H = 640
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true })
r.setSize(W, H)
r.setClearColor(0x000000, 0)
r.outputColorSpace = THREE.SRGBColorSpace
r.toneMapping = THREE.ACESFilmicToneMapping
document.body.appendChild(r.domElement)

async function shoot(i: number) {
  await prepareVrmPeople()
  const motions = (await fetch('/walk/motions.json').then((x) => x.json())) as MotionData
  const [m] = await loadRocketboxPeople('/', motions, [{ ...HEROES[i], age: 'child' }])
  const p = new VrmPerson(m, () => 0.3)
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb0a590, 1.9))
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.4)
  sun.position.set(1.5, 2.5, -4)
  scene.add(sun)
  scene.add(p.group)
  for (let k = 0; k < 40; k++) p.pose('idle', 0, 1 / 30)
  const h = HEROES[i].height
  const cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 50)
  // 人は -z が前。少し右前から、腰から上
  cam.position.set(0.5, h * 1.02, -2.25)
  cam.lookAt(0, h * 0.78, 0)
  r.render(scene, cam)
  return r.domElement.toDataURL('image/webp', 0.9)
}
;(window as unknown as { shoot: typeof shoot }).shoot = shoot
