import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { thrustFx, warpFx } from '../../state/flight'
import { lowMemory } from '../../state/quality'
import { useStore } from '../../state/store'
import { useShip } from '../../data/ships'

// 相棒のメカ「オリオン」（junji さんのモデル mech_animated.glb）。自機の横を一緒に飛ぶ。
// - 進んでいるときは Fly（前かがみで脚を流す）、止まっているときは Idle で浮かぶ。しばらく何もしないと、宇宙で正座して待つ（Seiza）
// - 8 つのスラスター（thruster_*、ローカル +Y が噴射の向き）から青白い炎。噴かすほど長く、ノズルの奥（nozzle_glow）も明るく
// - 曲がると少し遅れてついてくる（外側にふくらみ、体を傾ける）
// 船の模型の座標で置くので、船と一緒に動き、接近ズームで一緒に縮む。大きさは約 25 m（junji さんの指定。船の長さはそれぞれ 150〜1,200 m）。
// 初めは出さない。表示設定の「オリオンを呼ぶ」で出す（ずっと浮かんでいるのは気になる、junji さん 2026-12-08）

const url = (file: string) => `${import.meta.env.BASE_URL}models/${file}`
const file = () => (lowMemory() ? 'mech-lite.glb' : 'mech.glb')

/** オリオンの高さ（m） */
export const ORION_M = 25
/** 何秒止まっていたら正座するか */
const SEIZA_AFTER = 14
/** 動きを切り替えるときの重ね合わせ（秒） */
const FADE = 0.35

export const flameVertex = /* glsl */ `
varying float vK;
varying vec2 vUv;
void main() {
  vK = position.y;
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
export const flameFragment = /* glsl */ `
uniform float uPower;
uniform float uTime;
varying float vK;
void main() {
  float flick = 0.85 + 0.15 * sin(uTime * 47.0 + vK * 9.0);
  float fade = pow(1.0 - clamp(vK, 0.0, 1.0), 1.6);
  vec3 core = vec3(1.0, 0.95, 1.0);
  vec3 outer = vec3(0.25, 0.6, 1.6);
  vec3 col = mix(core, outer, smoothstep(0.0, 0.45, vK));
  gl_FragColor = vec4(col * fade * flick * (0.5 + 1.2 * uPower), 1.0);
}`

/** 根元が原点、先が +Y 1 の円すい（両面・ふたなし） */
export function flameGeometry() {
  const g = new THREE.ConeGeometry(1, 1, 12, 4, true)
  g.rotateX(Math.PI) // 太い方を原点側に
  g.translate(0, 0.5, 0)
  return g
}

type Thruster = { node: THREE.Object3D; flame: THREE.Mesh; radius: number; length: number; seed: number }

export function MechBuddy() {
  const on = useStore((s) => s.settings.orion)
  const mode = useStore((s) => s.mode)
  if (!on || mode === 'map') return null
  return <Mech />
}

function Mech() {
  const gltf = useGLTF(url(file()))
  const size = useThree((s) => s.size)
  const spec = useShip()
  // 船の模型の座標での高さ（船ごとに 1 単位の長さがちがう）
  const height = ORION_M / spec.metersPerUnit
  const root = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)

  const { scene, mixer, actions, thrusters, glow, flameMat } = useMemo(() => {
    const scene = cloneSkinned(gltf.scene) as THREE.Group
    const flameMat = new THREE.ShaderMaterial({
      vertexShader: flameVertex,
      fragmentShader: flameFragment,
      uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    const geo = flameGeometry()
    const thrusters: Thruster[] = []
    let glow: THREE.MeshStandardMaterial | null = null
    scene.traverse((o) => {
      if (o.name.startsWith('thruster_')) {
        const radius = (o.userData.nozzle_radius_m as number) ?? 0.012
        const length = (o.userData.flame_ref_length_m as number) ?? 0.06
        const flame = new THREE.Mesh(geo, flameMat)
        flame.frustumCulled = false
        flame.renderOrder = 2
        o.add(flame)
        thrusters.push({ node: o, flame, radius, length, seed: thrusters.length * 1.7 })
      }
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      // 骨で動く体は、元の姿勢の囲みで見えない判定をされて消えることがあるので、いつも描く
      mesh.frustumCulled = false
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]
      const fixed = mats.map((m) => {
        if (m.name === 'nozzle_glow') {
          glow ??= m.clone()
          return glow
        }
        // 宇宙の影の側でも真っ黒にならないよう、体の色をほんの少し自分で光らせる（作業灯に照らされている感じ）
        if (m.map && !m.emissiveMap) {
          const c = m.clone()
          c.emissiveMap = m.map
          c.emissive = new THREE.Color(0.22, 0.22, 0.24)
          c.emissiveIntensity = 1
          return c
        }
        return m
      })
      mesh.material = Array.isArray(mesh.material) ? fixed : fixed[0]
    })
    const mixer = new THREE.AnimationMixer(scene)
    const actions = Object.fromEntries(gltf.animations.map((clip) => [clip.name, mixer.clipAction(clip)])) as Record<string, THREE.AnimationAction>
    for (const name of ['Guard', 'Seiza']) {
      actions[name]?.setLoop(THREE.LoopOnce, 1)
      if (actions[name]) actions[name].clampWhenFinished = true
    }
    return { scene, mixer, actions, thrusters, glow: glow as THREE.MeshStandardMaterial | null, flameMat }
  }, [gltf])

  useEffect(() => {
    actions.Idle?.play()
    return () => {
      mixer.stopAllAction()
      flameMat.dispose()
    }
  }, [actions, mixer, flameMat])

  const state = useRef({ current: 'Idle', still: 0, power: 0, time: 0, sway: new THREE.Vector3(), roll: 0, pitch: 0 })

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1)
    const s = state.current
    s.time += dt
    const input = thrustFx.throttle > 0.05 || thrustFx.move.lengthSq() > 0.01 || thrustFx.turn.lengthSq() > 0.02
    const moving = thrustFx.speed > 0.06 || thrustFx.throttle > 0.05 || warpFx.intensity > 0.05
    s.still = input || moving ? 0 : s.still + dt
    const want = moving ? 'Fly' : s.still > SEIZA_AFTER ? 'Seiza' : 'Idle'
    if (want !== s.current && actions[want]) {
      const next = actions[want]
      next.reset().play()
      actions[s.current]?.crossFadeTo(next, FADE, false)
      s.current = want
    }
    mixer.update(dt)

    // 噴射の強さ：飛ぶときは強く、浮かんでいるときは弱く、正座では消す
    const target = s.current === 'Fly' ? 0.55 + 0.45 * Math.max(thrustFx.throttle, warpFx.intensity) : s.current === 'Idle' ? 0.25 : 0
    s.power += (target - s.power) * (1 - Math.exp(-(target > s.power ? 4 : 2) * dt))
    flameMat.uniforms.uPower.value = s.power
    flameMat.uniforms.uTime.value = s.time
    for (const t of thrusters) {
      const flick = 1 + 0.12 * Math.sin(s.time * 31 + t.seed) + 0.06 * Math.sin(s.time * 73 + t.seed * 3)
      const len = t.length * (0.8 + 6 * s.power) * flick * (1 + 2 * warpFx.intensity)
      const r = t.radius * (1.2 + 0.5 * s.power)
      t.flame.scale.set(r, len, r)
      t.flame.visible = s.power > 0.02
    }
    if (glow) glow.emissiveIntensity = 0.6 + 5 * s.power

    // 置き場所：横長の画面では船の右、縦長（スマホを縦）では右上。曲がると外側にふくらんで、少し遅れてついてくる
    const aspect = size.width / Math.max(1, size.height)
    const wide = THREE.MathUtils.clamp((aspect - 0.6) / 1.1, 0, 1)
    const baseX = THREE.MathUtils.lerp(0.3, 0.42, wide)
    const baseY = THREE.MathUtils.lerp(0.1, 0.04, wide)
    const k = 1 - Math.exp(-2.5 * dt)
    s.sway.x += (-thrustFx.turn.y * 0.06 + thrustFx.move.x * -0.025 - s.sway.x) * k
    s.sway.y += (thrustFx.turn.x * 0.03 + thrustFx.move.y * -0.02 - s.sway.y) * k
    s.sway.z += (thrustFx.throttle * 0.05 - s.sway.z) * k
    const bob = Math.sin(s.time * 1.3) * height * 0.06
    root.current.position.set(baseX + s.sway.x, baseY + bob + s.sway.y, -0.05 + s.sway.z)
    // 体の傾き：曲がる向きへロール、飛ぶときは体を前へ倒して水平に近づける
    s.roll += (thrustFx.turn.y * 0.5 - s.roll) * k
    const pitchTo = s.current === 'Fly' ? -0.75 : 0
    s.pitch += (pitchTo - s.pitch) * (1 - Math.exp(-2 * dt))
    body.current.rotation.set(s.pitch, Math.PI, s.roll)
  })

  return (
    <group ref={root}>
      {/* 模型の前は +Z、船の前は -Z なので半回転。高さ約 1 m を height に。体の中心（腰の高さ）で回す */}
      <group ref={body} scale={height}>
        <group position={[0, -0.5, 0]}>
          <primitive object={scene} />
        </group>
      </group>
    </group>
  )
}
