import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { ui } from '../../i18n'
import { useLang } from '../../i18n/lang'
import { useEarthTown, type SkyId } from '../../state/earthTown'
import { loadCatalog, starFragment, starVertex } from '../Sky'
import { radialGlowTexture } from '../radialGlow'
import { LAMPS, OBS, ROAD, SCOPE, TERRACE } from './townLayout'
import { SKY, earthScope, skyDir } from './earthSky'
import { signTexture } from './earthSigns'

// 天文台（通りの東のはし）：ドームの建物、見晴らし台の望遠鏡と、夜の空（本物の星表の星、月・木星・土星）。
// 望遠鏡をのぞくと夜になる。月・木星・土星は空に本当に置いてあり、望遠鏡（せまい画角のカメラ）で向けると大きく見える。

const base = import.meta.env.BASE_URL
const DEG = Math.PI / 180
/** 天体を置く距離（m。星の球 1800 m の内側） */
const SKY_DIST = 1500

/** ドームの建物・見晴らし台・望遠鏡 */
export function Observatory() {
  useLang()
  const night = useEarthTown((s) => s.night)
  const tube = useRef<THREE.Group>(null)
  const sign = useMemo(() => {
    const t = ui().earthTown.world
    return signTexture(
      [
        { text: t.obsName, size: 70, track: 0.12, gap: 0.45 },
        { text: t.obsSub, size: 36, color: '#6b6257', italic: true },
      ],
      1024,
      256,
      '#f4efe4',
      '#24211d',
      { serif: true, frame: '#7b6a50', grain: 0.5 },
    )
  }, [])
  useEffect(() => () => sign.dispose(), [sign])
  useFrame((_, dt) => {
    const g = tube.current
    if (!g) return
    // のぞいているあいだは、筒がカメラをふさぐので消す
    g.visible = !useEarthTown.getState().scope
    const k = Math.min(1, dt * 4)
    g.rotation.y += (earthScope.az - g.rotation.y) * k
    g.rotation.x += (-earthScope.alt - g.rotation.x) * k
  })
  const stone = '#d9d2c4'
  return (
    <group>
      {/* 通りのはしから見晴らし台への石だたみ */}
      <mesh rotation-x={-Math.PI / 2} position={[(ROAD.x1 - 6 + OBS.x) / 2, 0.045, ROAD.z]} receiveShadow>
        <planeGeometry args={[OBS.x - ROAD.x1 + 6, 9]} />
        <meshStandardMaterial color={stone} roughness={0.95} />
      </mesh>
      <mesh position={[TERRACE.x, 0.06, TERRACE.z]} receiveShadow>
        <cylinderGeometry args={[TERRACE.r, TERRACE.r + 0.3, 0.12, 40]} />
        <meshStandardMaterial color="#e3dccd" roughness={0.9} />
      </mesh>
      {/* 見晴らし台のふちの低いかべ（南がわは開けておく） */}
      <mesh position={[TERRACE.x, 0.35, TERRACE.z]} rotation-y={Math.PI * 0.25}>
        <cylinderGeometry args={[TERRACE.r, TERRACE.r, 0.6, 40, 1, true, 0, Math.PI * 0.9]} />
        <meshStandardMaterial color="#cfc7b6" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>

      {/* ドームの建物 */}
      <group position={[OBS.x, 0, OBS.z]}>
        <mesh position={[0, OBS.h / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[OBS.r, OBS.r, OBS.h, 36]} />
          <meshStandardMaterial color="#efe9dc" roughness={0.85} />
        </mesh>
        <mesh position={[0, OBS.h + 0.25, 0]} castShadow>
          <cylinderGeometry args={[OBS.r + 0.35, OBS.r + 0.35, 0.5, 36]} />
          <meshStandardMaterial color="#b9b2a6" roughness={0.8} />
        </mesh>
        <mesh position={[0, OBS.h + 0.5, 0]} castShadow>
          <sphereGeometry args={[OBS.r, 36, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#f8f8f4" roughness={0.35} metalness={0.25} />
        </mesh>
        {/* ドームのすき間（望遠鏡が空を見る所。南を向く） */}
        <mesh position={[0, OBS.h + 0.5, 0]} rotation-y={0.5}>
          <sphereGeometry args={[OBS.r + 0.06, 8, 16, Math.PI / 2 - 0.13, 0.26, 0, Math.PI / 2 - 0.12]} />
          <meshStandardMaterial color="#27303a" roughness={0.6} />
        </mesh>
        {/* 入口（町のほう＝西を向く）と看板 */}
        <group rotation-y={-Math.PI / 2}>
          <mesh position={[0, 1.5, OBS.r + 0.3]} castShadow>
            <boxGeometry args={[3.4, 3, 1]} />
            <meshStandardMaterial color="#e6dfd0" roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.2, OBS.r + 0.82]}>
            <planeGeometry args={[1.5, 2.4]} />
            <meshStandardMaterial color="#5b3a2a" roughness={0.7} />
          </mesh>
          <mesh position={[0, 4.3, OBS.r + 0.12]}>
            <planeGeometry args={[6.4, 1.6]} />
            <meshStandardMaterial map={sign} roughness={0.8} emissive="#ffffff" emissiveMap={sign} emissiveIntensity={night ? 0.25 : 0} />
          </mesh>
        </group>
      </group>

      {/* 望遠鏡：柱・架台と、空へ向く白い筒 */}
      <group position={[SCOPE.x, 0, SCOPE.z]}>
        <mesh position={[0, 0.9, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.34, 1.8, 16]} />
          <meshStandardMaterial color="#39424d" roughness={0.5} metalness={0.6} />
        </mesh>
        <mesh position={[0, 0.08, 0]}>
          <cylinderGeometry args={[0.75, 0.85, 0.16, 20]} />
          <meshStandardMaterial color="#4a535e" roughness={0.6} metalness={0.4} />
        </mesh>
        <mesh position={[0, 1.95, 0]} castShadow>
          <boxGeometry args={[0.5, 0.5, 0.5]} />
          <meshStandardMaterial color="#2c343d" roughness={0.5} metalness={0.6} />
        </mesh>
        <group ref={tube} position={[0, 2.3, 0]} rotation-order="YXZ" rotation={[-30 * DEG, -8 * DEG, 0]}>
          <mesh rotation-x={Math.PI / 2} position={[0, 0, 0.5]} castShadow>
            <cylinderGeometry args={[0.2, 0.2, 3.2, 20]} />
            <meshStandardMaterial color="#f4f4f0" roughness={0.35} metalness={0.2} />
          </mesh>
          <mesh rotation-x={Math.PI / 2} position={[0, 0, 2.2]} castShadow>
            <cylinderGeometry args={[0.25, 0.25, 0.7, 20, 1, true]} />
            <meshStandardMaterial color="#2c343d" roughness={0.5} side={THREE.DoubleSide} />
          </mesh>
          <mesh rotation-x={Math.PI / 2} position={[0, 0, -1.3]}>
            <cylinderGeometry args={[0.07, 0.1, 0.5, 12]} />
            <meshStandardMaterial color="#1f262d" roughness={0.5} />
          </mesh>
          {/* さがすための小さな望遠鏡 */}
          <mesh rotation-x={Math.PI / 2} position={[0.2, 0.26, 0.2]}>
            <cylinderGeometry args={[0.05, 0.05, 0.9, 10]} />
            <meshStandardMaterial color="#2c343d" roughness={0.5} />
          </mesh>
          {/* つりあいのおもり */}
          <mesh position={[0, -0.55, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 0.7, 8]} />
            <meshStandardMaterial color="#8c949c" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, -0.9, 0]}>
            <cylinderGeometry args={[0.16, 0.16, 0.2, 14]} />
            <meshStandardMaterial color="#59626b" metalness={0.7} roughness={0.4} />
          </mesh>
        </group>
      </group>
      {/* 夜の赤い明かり（星を見る目をくらませない色） */}
      <group position={[TERRACE.x - 7.4, 0, TERRACE.z + 3.4]}>
        <mesh position={[0, 0.55, 0]}>
          <cylinderGeometry args={[0.06, 0.08, 1.1, 8]} />
          <meshStandardMaterial color="#39424d" metalness={0.6} roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.18, 0]}>
          <sphereGeometry args={[0.14, 12, 8]} />
          <meshStandardMaterial color={night ? '#ffd9c8' : '#8a3226'} emissive="#ff5a3a" emissiveIntensity={night ? 2.2 : 0} />
        </mesh>
        {night && <pointLight position={[0, 1.5, 0]} intensity={7} distance={16} decay={1.6} color="#ff8a66" />}
      </group>
    </group>
  )
}

// ---- 夜の空 -----------------------------------------------------------------------------------

const BODY_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vN;
  void main() {
    vUv = uv;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const BODY_FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 uSun;
  uniform float uGain;
  uniform float uAmb;
  varying vec2 vUv;
  varying vec3 vN;
  void main() {
    float d = dot(normalize(vN), uSun);
    // 昼と夜のさかいは、少しだけやわらかく
    float l = smoothstep(-0.04, 0.18, d) * (0.45 + 0.55 * max(d, 0.0));
    gl_FragColor = vec4(texture2D(map, vUv).rgb * (uAmb + l * uGain), 1.0);
    #include <colorspace_fragment>
  }
`

function loadTex(name: string) {
  const t = new THREE.TextureLoader().load(`${base}textures/${name}`)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** 空の天体 1 つ（地面のほうを向け、北を上に）。sun：光の来る向き（見る人から見て、右・上・手前） */
function makeBody(id: SkyId, tex: THREE.Texture, sun: [number, number, number], gain: number, amb: number) {
  const t = SKY[id]
  const g = new THREE.Group()
  const d = skyDir(t.az, t.alt)
  g.position.set(d[0] * SKY_DIST, d[1] * SKY_DIST, d[2] * SKY_DIST)
  g.lookAt(0, 0, 0)
  g.updateMatrix()
  const R = SKY_DIST * Math.tan((t.size / 2) * DEG)
  const L = new THREE.Vector3(...sun).normalize().applyQuaternion(g.quaternion)
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, uSun: { value: L }, uGain: { value: gain }, uAmb: { value: amb } },
    vertexShader: BODY_VERT,
    fragmentShader: BODY_FRAG,
    fog: false,
    toneMapped: false,
  })
  // 絵のまん中（経度 0）を、見る人のほうへ
  const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 24), mat)
  ball.rotation.y = -Math.PI / 2
  const tilt = new THREE.Group()
  tilt.add(ball)
  g.add(tilt)
  return { g, tilt, R, mat }
}

function NightBodies() {
  const scope = useEarthTown((s) => s.scope)
  const o = useMemo(() => {
    const texs = [loadTex('2k_moon.jpg'), loadTex('2k_jupiter.jpg'), loadTex('2k_saturn.jpg'), loadTex('2k_saturn_ring_alpha.png')]
    const root = new THREE.Group()
    // 月：左上から日が当たる（少し欠けた月）
    const moon = makeBody('moon', texs[0], [-0.86, 0.3, 0.42], 1.35, 0.012)
    moon.tilt.rotation.z = 0.25
    // 木星と、ガリレオの 4 つの月（赤道の線にならぶ）
    const jup = makeBody('jupiter', texs[1], [-0.3, 0.1, 0.95], 1.25, 0.02)
    jup.tilt.rotation.z = -0.22
    const moonMat = new THREE.MeshBasicMaterial({ color: '#fff4dc', fog: false, toneMapped: false })
    const moonGeo = new THREE.SphereGeometry(1, 10, 8)
    const moons = [-4.4, -2.5, 3.0, 4.0].map((x, i) => {
      const m = new THREE.Mesh(moonGeo, moonMat)
      m.scale.setScalar(jup.R * [0.05, 0.045, 0.06, 0.055][i])
      m.position.set(x * jup.R, 0, 0)
      jup.tilt.add(m)
      return { m, x, w: [1.0, 0.5, 0.25, 0.11][i], ph: i * 1.7 }
    })
    // 土星と輪（輪は赤道の面。こちらへ少しかたむける）
    const sat = makeBody('saturn', texs[2], [-0.35, 0.2, 0.9], 1.3, 0.02)
    const inner = sat.R * 1.24
    const outer = sat.R * 2.27
    const ringGeo = new THREE.RingGeometry(inner, outer, 128, 1)
    const pos = ringGeo.attributes.position
    const uv = ringGeo.attributes.uv
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (Math.hypot(pos.getX(i), pos.getY(i)) - inner) / (outer - inner), 0.5)
    const ringMat = new THREE.MeshBasicMaterial({ map: texs[3], transparent: true, side: THREE.DoubleSide, fog: false, toneMapped: false, depthWrite: false, color: '#f3e6c8' })
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = Math.PI / 2
    sat.tilt.add(ring)
    sat.tilt.rotation.set(24 * DEG, 0, 0.3)
    root.add(moon.g, jup.g, sat.g)
    // 肉眼で見つけやすいように、やわらかい光をそえる（望遠鏡では消す）
    const glowTex = radialGlowTexture([
      [0, 255, 255, 255, 1],
      [0.25, 255, 250, 235, 0.45],
      [1, 255, 245, 220, 0],
    ])
    const glows = (
      [
        ['moon', 7, 0.5, '#dfe8ff'],
        ['jupiter', 9, 0.95, '#fff2d0'],
        ['saturn', 9, 0.7, '#ffe6a8'],
      ] as const
    ).map(([id, k, opacity, color]) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending, opacity, color }))
      const d = skyDir(SKY[id].az, SKY[id].alt)
      // 天体より少し向こうに置く（月の面にかぶらないように）
      s.position.set(d[0], d[1], d[2]).multiplyScalar(SKY_DIST * 1.02)
      s.scale.setScalar(SKY_DIST * Math.tan((SKY[id].size / 2) * DEG) * k)
      root.add(s)
      return s
    })
    return { root, moons, glows, moonMat: moon.mat, jupR: jup.R, dispose: () => {
      for (const t of texs) t.dispose()
      glowTex.dispose()
      root.traverse((x) => {
        const m = x as THREE.Mesh
        m.geometry?.dispose()
        ;(m.material as THREE.Material | undefined)?.dispose()
      })
    } }
  }, [])
  useEffect(() => () => o.dispose(), [o])
  useFrame(({ camera, clock }) => {
    // 遠い空なので、歩いても動かない（カメラについて行く）
    o.root.position.copy(camera.position)
    // 木星の月は、ゆっくり行ったり来たり（本物は数日でひと回り）
    const t = clock.elapsedTime * 0.05
    for (const m of o.moons) m.m.position.x = m.x * o.jupR * (0.82 + 0.18 * Math.cos(t * m.w * 6 + m.ph))
    for (const g of o.glows) g.visible = !scope
    // 肉眼では、月をまぶしく（望遠鏡では、もようが見える明るさに）
    o.moonMat.uniforms.uGain.value = scope ? 1.35 : 3.2
  })
  return <primitive object={o.root} />
}

function NightStars() {
  const [geometry, setGeometry] = useState<THREE.BufferGeometry | null>(null)
  const gl = useThree((s) => s.gl)
  const ref = useRef<THREE.Points>(null)
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uPx: { value: 1 }, uExposure: { value: 1.5 } },
        vertexShader: starVertex,
        fragmentShader: starFragment,
        blending: THREE.AdditiveBlending,
        // 丘や家のうしろの星は、かくれる
        depthTest: true,
        depthWrite: false,
        fog: false,
      }),
    [],
  )
  useEffect(() => {
    let alive = true
    loadCatalog().then(
      (g) => alive && setGeometry(g),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => () => material.dispose(), [material])
  useFrame(({ camera }) => {
    material.uniforms.uPx.value = gl.getPixelRatio()
    ref.current?.position.copy(camera.position)
  })
  if (!geometry) return null
  return <points ref={ref} geometry={geometry} material={material} rotation={[-0.95, 0.7, 0.2]} frustumCulled={false} />
}

/** 街灯の明かり（夜だけ） */
function LampGlows() {
  const tex = useMemo(
    () =>
      radialGlowTexture([
        [0, 255, 240, 200, 1],
        [0.3, 255, 225, 160, 0.4],
        [1, 255, 210, 140, 0],
      ]),
    [],
  )
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <group>
      {LAMPS.map((l, i) => (
        <sprite key={i} position={[l.x, 5.0, l.z + (l.z < ROAD.z ? 1.0 : -1.0)]} scale={[3.4, 3.4, 1]}>
          <spriteMaterial map={tex} transparent depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} fog={false} opacity={0.9} />
        </sprite>
      ))}
    </group>
  )
}

/** 夜の空（星・月・木星・土星）と、街灯の明かり。夜のあいだだけ出す */
export function NightSky() {
  return (
    <>
      <NightStars />
      <NightBodies />
      <LampGlows />
    </>
  )
}
