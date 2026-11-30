// 主人公の見本を見比べる道具：Rocketbox の元の FBX（顔の形つき）をそのまま読み、トゥーンにして撮る。
// node tools/earth/herolab/lab.mjs <outDir>（vite を 127.0.0.1:5173 で動かしておく。素材は tools/mobs/.rocketbox_stage/<名前>/）
import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { toonify } from '../../../src/components/walk/toonPeople'

const STAGE = '/tools/mobs/.rocketbox_stage/'
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
r.outputColorSpace = THREE.SRGBColorSpace
r.toneMapping = THREE.ACESFilmicToneMapping
document.body.appendChild(r.domElement)

type Opt = { faceLine?: number; face?: Record<string, number>; mode?: 'face' | 'body' | 'back'; w?: number; h?: number; arms?: number }
async function shoot(name: string, opt: Opt = {}) {
  const W = opt.w ?? 640
  const H = opt.h ?? 800
  r.setSize(W, H)
  const dir = `${STAGE}${name}/`
  const manager = new THREE.LoadingManager()
  manager.setURLModifier((url) => {
    const m = /([A-Za-z0-9_]+)\.tga$/i.exec(url)
    return m ? `${dir}${m[1]}.jpg` : url
  })
  manager.addHandler(/\.tga$/i, new THREE.TextureLoader(manager))
  const done = new Promise<void>((res) => (manager.onLoad = () => res()))
  const fbx = await new FBXLoader(manager).loadAsync(`${dir}${name}.fbx`)
  await done
  const shapes: string[] = []
  fbx.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh
    if (!mesh.isMesh) return
    const sw = (m: THREE.Material) => {
      const s = m as THREE.MeshPhongMaterial
      if (s.map) s.map.colorSpace = THREE.SRGBColorSpace
      return new THREE.MeshStandardMaterial({ name: s.name, map: s.map ?? null })
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(sw) : sw(mesh.material)
    // 顔の形（名前の終わりで合わせる：'MouthSmileLeft' など）
    const dict = mesh.morphTargetDictionary
    if (dict && mesh.morphTargetInfluences) {
      shapes.push(...Object.keys(dict))
      for (const [k, v] of Object.entries(opt.face ?? {})) for (const [n, i] of Object.entries(dict)) if (n.endsWith(k)) mesh.morphTargetInfluences[i] = v
    }
  })
  toonify(fbx, opt.faceLine)
  const bone = (re: RegExp) => {
    let b: THREE.Object3D | null = null
    fbx.traverse((o) => {
      if (!b && re.test(o.name)) b = o
    })
    return b as THREE.Object3D | null
  }
  const a = opt.arms ?? 1.42
  bone(/^Bip01_L_UpperArm$/)?.rotateX(a)
  bone(/^Bip01_R_UpperArm$/)?.rotateX(-a)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xdfe7ee)
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb0a590, 1.9))
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.4)
  scene.add(sun)
  scene.add(fbx)
  fbx.updateMatrixWorld(true)
  const head = new THREE.Vector3()
  bone(/^Bip01_Head$/)!.getWorldPosition(head)
  const eye = new THREE.Vector3()
  bone(/^Bip01_LEye$/)!.getWorldPosition(eye)
  const eyeR = new THREE.Vector3()
  bone(/^Bip01_REye$/)!.getWorldPosition(eyeR)
  eye.add(eyeR).multiplyScalar(0.5)
  const box = new THREE.Box3().setFromObject(fbx)
  const size = box.getSize(new THREE.Vector3())
  const up = new THREE.Vector3(0, 1, 0)
  const tall = size.y
  const fwd = eye.clone().sub(head)
  fwd.y = 0
  fwd.normalize()
  const side = up.clone().cross(fwd).normalize()
  const ctr = box.getCenter(new THREE.Vector3())
  const cam = new THREE.PerspectiveCamera(24, W / H, 1, 5000)
  const mode = opt.mode ?? 'face'
  const foot = box.min.y
  const at = (k: number) => new THREE.Vector3(ctr.x, foot + tall * k, ctr.z)
  if (mode === 'face') {
    cam.position.copy(at(0.93)).addScaledVector(fwd, tall * 0.7).addScaledVector(side, tall * 0.16)
    cam.lookAt(at(0.9))
  } else if (mode === 'back') {
    cam.position.copy(at(0.9)).addScaledVector(fwd, -tall * 2.5).addScaledVector(side, -tall * 0.66)
    cam.lookAt(at(0.55))
  } else {
    cam.position.copy(at(0.8)).addScaledVector(fwd, tall * 2.65).addScaledVector(side, tall * 0.66)
    cam.lookAt(at(0.52))
  }
  sun.position.copy(ctr).addScaledVector(fwd, 400).addScaledVector(side, 150).add(new THREE.Vector3(0, 250, 0))
  r.render(scene, cam)
  return { img: r.domElement.toDataURL('image/jpeg', 0.92), shapes: [...new Set(shapes)].length, size: size.toArray() }
}
;(window as unknown as { shoot: typeof shoot }).shoot = shoot
