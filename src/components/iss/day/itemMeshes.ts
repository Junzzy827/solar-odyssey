import * as THREE from 'three'
import type { ItemShape } from './items'

// 集める物（宇宙食とおみやげ）と荷物の袋の形を、コードで作る（glb も写真も使わない。全部で数十 KB）。
// 部屋は照明の計算をしないので、陰影はマットキャップ（上が明るい丸い絵、Drifters と同じ考え）で付ける。
// ふくろのラベルは、文字のない色の帯と絵だけ（商品名・ロゴは描かない）。
// 大きさは本物よりひとまわり大きく（SCALE）：小さな物でも、近くで見つけて押せるように

export const SCALE = 1.4

export type ItemKit = {
  build: (shape: ItemShape) => THREE.Group
  bag: (tint?: string) => { root: THREE.Group; lid: THREE.Object3D; size: THREE.Vector3 }
  sparkleTex: THREE.Texture
  dispose: () => void
}

export function makeMatcap() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(50, 38, 6, 64, 64, 66)
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(0.4, '#e2e5ea')
  grad.addColorStop(0.82, '#959ca6')
  grad.addColorStop(1, '#5c626b')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** きらきら（物の目印・ひろったときの光） */
function makeSparkle() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 30)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.18, 'rgba(255,244,190,0.9)')
  grad.addColorStop(0.5, 'rgba(255,220,120,0.25)')
  grad.addColorStop(1, 'rgba(255,220,120,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  // 十字の光
  g.strokeStyle = 'rgba(255,255,240,0.9)'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(32, 2)
  g.lineTo(32, 62)
  g.moveTo(2, 32)
  g.lineTo(62, 32)
  g.stroke()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** ふくろのラベル：色の帯と、中身の絵（しずく・おわん・まる）。文字は描かない */
function pouchLabel(band: string, mark: 'drop' | 'bowl' | 'dot' | 'leaf' | 'spots', base = '#d9dde2') {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 160
  const g = c.getContext('2d')!
  g.fillStyle = base
  g.fillRect(0, 0, 128, 160)
  g.fillStyle = band
  g.fillRect(0, 54, 128, 46)
  g.fillStyle = 'rgba(255,255,255,0.85)'
  g.beginPath()
  if (mark === 'drop') {
    g.moveTo(64, 60)
    g.quadraticCurveTo(80, 82, 64, 94)
    g.quadraticCurveTo(48, 82, 64, 60)
  } else if (mark === 'bowl') {
    g.arc(64, 72, 18, 0, Math.PI)
  } else if (mark === 'leaf') {
    g.ellipse(64, 77, 10, 18, 0.6, 0, Math.PI * 2)
  } else if (mark === 'spots') {
    for (const [x, y] of [
      [50, 70],
      [70, 84],
      [80, 66],
    ])
      g.arc(x, y, 5, 0, Math.PI * 2)
  } else g.arc(64, 77, 13, 0, Math.PI * 2)
  g.fill()
  // 小さなしま（バーコードのような、ただの模様）
  g.fillStyle = 'rgba(40,46,56,0.55)'
  for (let i = 0; i < 9; i++) g.fillRect(40 + i * 5 + (i % 3), 120, i % 2 ? 2 : 3, 18)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function cardTex() {
  const c = document.createElement('canvas')
  c.width = 96
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#f4f1e6'
  g.fillRect(0, 0, 96, 128)
  g.fillStyle = '#3d6fb0'
  g.fillRect(0, 0, 96, 18)
  g.fillStyle = '#7b8594'
  for (let i = 0; i < 8; i++) {
    g.fillRect(12, 30 + i * 11, 8, 6)
    g.fillRect(26, 31 + i * 11, 40 + ((i * 17) % 22), 4)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function tortillaTex() {
  const c = document.createElement('canvas')
  c.width = c.height = 96
  const g = c.getContext('2d')!
  g.fillStyle = '#ecd8a8'
  g.fillRect(0, 0, 96, 96)
  for (let i = 0; i < 40; i++) {
    const x = (i * 37) % 96
    const y = (i * 53 + 11) % 96
    g.fillStyle = i % 3 ? 'rgba(170,110,50,0.55)' : 'rgba(120,70,30,0.6)'
    g.beginPath()
    g.ellipse(x, y, 3 + (i % 4), 2 + (i % 3), i, 0, Math.PI * 2)
    g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function bagTex(tint: string) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = tint
  g.fillRect(0, 0, 128, 128)
  // 縫い目と、名札を入れる窓（中は空）
  g.strokeStyle = 'rgba(90,90,80,0.45)'
  g.setLineDash([4, 4])
  g.lineWidth = 2
  g.strokeRect(8, 8, 112, 112)
  g.setLineDash([])
  g.fillStyle = 'rgba(255,255,255,0.65)'
  g.fillRect(40, 48, 48, 30)
  g.strokeStyle = 'rgba(80,80,80,0.5)'
  g.strokeRect(40, 48, 48, 30)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 角の丸い箱（袋・ふくろ用） */
function softBox(w: number, h: number, d: number, r: number) {
  const g = new THREE.BoxGeometry(w, h, d, 6, 6, 4)
  const p = g.getAttribute('position')
  const v = new THREE.Vector3()
  const hw = w / 2 - r
  const hh = h / 2 - r
  const hd = d / 2 - r
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const c = new THREE.Vector3(THREE.MathUtils.clamp(v.x, -hw, hw), THREE.MathUtils.clamp(v.y, -hh, hh), THREE.MathUtils.clamp(v.z, -hd, hd))
    const n = v.clone().sub(c)
    if (n.lengthSq() > 1e-9) v.copy(c).addScaledVector(n.normalize(), r)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

/** ふくらんだふくろ（まん中が厚い） */
function pouchGeo(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d, 8, 10, 2)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (w / 2)
    const y = p.getY(i) / (h / 2)
    const k = Math.max(0.15, (1 - x * x) * (1 - 0.6 * y * y))
    p.setZ(i, p.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
}

function starShape(outer: number, inner: number) {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer
    const a = Math.PI / 2 + (i * Math.PI) / 5
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  s.closePath()
  return s
}

export function makeItemKit(): ItemKit {
  const own: { dispose: () => void }[] = []
  const matcap = makeMatcap()
  const sparkleTex = makeSparkle()
  own.push(matcap)
  const matCache = new Map<string, THREE.Material>()
  const mat = (color: string, map?: THREE.Texture) => {
    const key = color + (map ? map.uuid : '')
    let m = matCache.get(key)
    if (!m) {
      m = new THREE.MeshMatcapMaterial({ color, matcap, map: map ?? null, toneMapped: false })
      matCache.set(key, m)
      own.push(m)
    }
    return m
  }
  const glow = (color: string) => {
    const m = new THREE.MeshBasicMaterial({ color, toneMapped: false })
    own.push(m)
    return m
  }
  const geo = <T extends THREE.BufferGeometry>(g: T) => {
    own.push(g)
    return g
  }
  const tex = (t: THREE.Texture) => {
    own.push(t)
    return t
  }
  // 絵は形ごとに 1 回だけ
  const labels = new Map<string, THREE.Texture>()
  const label = (key: string, make: () => THREE.Texture) => {
    let t = labels.get(key)
    if (!t) {
      t = tex(make())
      labels.set(key, t)
    }
    return t
  }
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(g, m)
    o.position.set(x, y, z)
    return o
  }
  /** ふくろ（ラベルは前の面だけ。ほかは銀色） */
  const pouch = (w: number, h: number, d: number, labelKey: string, band: string, mark: 'drop' | 'bowl' | 'dot' | 'leaf' | 'spots', base?: string) => {
    const g = new THREE.Group()
    const t = label(labelKey, () => pouchLabel(band, mark, base))
    const body = geo(pouchGeo(w, h, d))
    const side = mat(base ?? '#cfd3d8')
    const front = mat('#ffffff', t)
    g.add(new THREE.Mesh(body, [side, side, side, side, front, side]))
    // 上のとじ目
    g.add(mesh(geo(new THREE.BoxGeometry(w * 1.02, h * 0.08, d * 0.35)), mat('#b9bec5'), 0, h * 0.5, 0))
    return g
  }

  const build = (shape: ItemShape): THREE.Group => {
    const g = new THREE.Group()
    switch (shape) {
      case 'tortilla': {
        const t = label('tortilla', tortillaTex)
        g.add(mesh(geo(new THREE.CylinderGeometry(0.1, 0.1, 0.006, 32)), mat('#ffffff', t)))
        break
      }
      case 'drinkPouch': {
        g.add(pouch(0.1, 0.14, 0.024, 'drink', '#e2733a', 'drop'))
        g.add(mesh(geo(new THREE.CylinderGeometry(0.004, 0.004, 0.07, 8)), mat('#f4f4f4'), 0.025, 0.1, 0))
        break
      }
      case 'mealPouch': {
        g.add(pouch(0.13, 0.16, 0.035, 'meal', '#5aa36a', 'bowl'))
        g.add(mesh(geo(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 12).rotateX(Math.PI / 2)), mat('#3b4048'), 0, 0.045, 0.02))
        break
      }
      case 'thermoPouch':
        g.add(pouch(0.12, 0.14, 0.025, 'thermo', '#c9572e', 'bowl', '#b8a58a'))
        break
      case 'curry':
        g.add(pouch(0.12, 0.15, 0.025, 'curry', '#d79a2b', 'spots', '#c8c2b4'))
        break
      case 'nuts': {
        g.add(pouch(0.1, 0.12, 0.03, 'nuts', '#8a6a44', 'dot', '#e8e4da'))
        break
      }
      case 'fruit': {
        g.add(mesh(geo(new THREE.SphereGeometry(0.042, 20, 14)), mat('#f08a1c')))
        const leaf = mesh(geo(new THREE.SphereGeometry(0.014, 8, 6).scale(1.6, 0.35, 0.8)), mat('#4c9a3c'), 0.012, 0.044, 0)
        leaf.rotation.z = 0.5
        g.add(leaf)
        break
      }
      case 'saltPepper': {
        const bottle = geo(new THREE.CylinderGeometry(0.013, 0.013, 0.06, 14))
        const cap = geo(new THREE.CylinderGeometry(0.009, 0.011, 0.016, 12))
        g.add(mesh(bottle, mat('#f2f2f0'), -0.017, 0, 0), mesh(cap, mat('#4f86c6'), -0.017, 0.038, 0))
        g.add(mesh(bottle, mat('#3a3631'), 0.017, 0, 0), mesh(cap, mat('#d34b3c'), 0.017, 0.038, 0))
        g.add(mesh(geo(new THREE.BoxGeometry(0.07, 0.014, 0.03)), mat('#222428'), 0, -0.015, 0))
        break
      }
      case 'dessert': {
        const pts = [new THREE.Vector2(0.0, -0.03), new THREE.Vector2(0.03, -0.03), new THREE.Vector2(0.038, 0.025), new THREE.Vector2(0.0, 0.025)]
        g.add(mesh(geo(new THREE.LatheGeometry(pts, 24)), mat('#e9e6df')))
        g.add(mesh(geo(new THREE.CylinderGeometry(0.039, 0.039, 0.004, 24)), mat('#e8c75a'), 0, 0.027, 0))
        break
      }
      case 'lettuce': {
        const leafGeo = geo(new THREE.SphereGeometry(0.05, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.55, 0.9, 0.18))
        for (let i = 0; i < 5; i++) {
          const l = mesh(leafGeo, mat(i % 2 ? '#7cc45a' : '#a33a52'))
          l.rotation.set(-0.3, (i / 5) * Math.PI * 2, 0.35)
          g.add(l)
        }
        break
      }
      case 'soupCan': {
        g.add(mesh(geo(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 24)), mat('#c5cad0')))
        g.add(mesh(geo(new THREE.CylinderGeometry(0.0405, 0.0405, 0.026, 24)), mat('#b3283a')))
        break
      }
      case 'cookie': {
        g.add(mesh(geo(new THREE.CylinderGeometry(0.036, 0.036, 0.01, 22)), mat('#c58a4a')))
        g.add(mesh(geo(new THREE.CylinderGeometry(0.014, 0.014, 0.011, 5)), mat('#8a5226')))
        break
      }
      case 'pen': {
        g.add(mesh(geo(new THREE.CylinderGeometry(0.0055, 0.0055, 0.12, 10)), mat('#2f5fb8')))
        g.add(mesh(geo(new THREE.CylinderGeometry(0.006, 0.006, 0.035, 10)), mat('#f2f2f2'), 0, 0.07, 0))
        const string = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.06, 0), new THREE.Vector3(0.03, -0.1, 0.01), new THREE.Vector3(0.0, -0.15, -0.01)])
        g.add(mesh(geo(new THREE.TubeGeometry(string, 10, 0.0015, 4)), mat('#e6e1d2')))
        break
      }
      case 'scissors': {
        const blade = geo(new THREE.BoxGeometry(0.008, 0.09, 0.003).translate(0, 0.045, 0))
        const b1 = mesh(blade, mat('#c8ccd2'))
        b1.rotation.z = 0.12
        const b2 = mesh(blade, mat('#c8ccd2'))
        b2.rotation.z = -0.12
        const ring = geo(new THREE.TorusGeometry(0.018, 0.005, 6, 16))
        g.add(b1, b2, mesh(ring, mat('#ef7d2d'), -0.018, -0.02, 0), mesh(ring, mat('#ef7d2d'), 0.018, -0.02, 0))
        const string = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.035, 0), new THREE.Vector3(0.02, -0.08, 0.01), new THREE.Vector3(-0.01, -0.13, 0)])
        g.add(mesh(geo(new THREE.TubeGeometry(string, 10, 0.0015, 4)), mat('#e6e1d2')))
        break
      }
      case 'flashlight': {
        g.add(mesh(geo(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 14)), mat('#3f444c')))
        g.add(mesh(geo(new THREE.CylinderGeometry(0.022, 0.015, 0.03, 16)), mat('#5a616b'), 0, 0.064, 0))
        g.add(mesh(geo(new THREE.CircleGeometry(0.019, 16).rotateX(-Math.PI / 2)), glow('#fff3b0'), 0, 0.0795, 0))
        break
      }
      case 'tape': {
        g.add(mesh(geo(new THREE.TorusGeometry(0.035, 0.014, 10, 24)), mat('#8d9196')))
        g.add(mesh(geo(new THREE.CylinderGeometry(0.022, 0.022, 0.026, 18, 1, true).rotateX(Math.PI / 2)), mat('#c9a57a')))
        break
      }
      case 'hookLoop': {
        g.add(mesh(geo(new THREE.BoxGeometry(0.13, 0.03, 0.004)), mat('#2c2e33')))
        g.add(mesh(geo(new THREE.BoxGeometry(0.13, 0.03, 0.004)), mat('#eeeeea'), 0.02, 0.012, 0.004))
        break
      }
      case 'plush': {
        // ふわほし：黄色い星のぬいぐるみ（このアプリのオリジナル）
        const star = geo(new THREE.ExtrudeGeometry(starShape(0.06, 0.03), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 3, curveSegments: 4 }).translate(0, 0, -0.01))
        g.add(mesh(star, mat('#ffd34d')))
        const eye = geo(new THREE.SphereGeometry(0.0065, 8, 6))
        g.add(mesh(eye, mat('#1e1e24'), -0.014, 0.008, 0.024), mesh(eye, mat('#1e1e24'), 0.014, 0.008, 0.024))
        g.add(mesh(geo(new THREE.TorusGeometry(0.008, 0.0022, 4, 10, Math.PI).rotateZ(Math.PI)), mat('#c2484a'), 0, -0.006, 0.025))
        break
      }
      case 'sock': {
        const leg = geo(new THREE.CapsuleGeometry(0.022, 0.08, 4, 10))
        const foot = geo(new THREE.CapsuleGeometry(0.022, 0.05, 4, 10).rotateZ(Math.PI / 2))
        g.add(mesh(leg, mat('#f1f1ee'), 0, 0.03, 0), mesh(foot, mat('#f1f1ee'), 0.03, -0.035, 0))
        g.add(mesh(geo(new THREE.CylinderGeometry(0.0235, 0.0235, 0.012, 12)), mat('#4f86c6'), 0, 0.07, 0))
        g.add(mesh(geo(new THREE.CylinderGeometry(0.0235, 0.0235, 0.008, 12)), mat('#d34b3c'), 0, 0.05, 0))
        break
      }
      case 'toothbrush': {
        g.add(mesh(geo(new THREE.BoxGeometry(0.012, 0.15, 0.008)), mat('#53b3d6')))
        g.add(mesh(geo(new THREE.BoxGeometry(0.012, 0.025, 0.012)), mat('#f7f7f7'), 0, 0.07, 0.009))
        break
      }
      case 'checklist': {
        const t = label('card', cardTex)
        const side = mat('#f4f1e6')
        g.add(new THREE.Mesh(geo(new THREE.BoxGeometry(0.1, 0.13, 0.003)), [side, side, side, side, mat('#ffffff', t), side]))
        g.add(mesh(geo(new THREE.TorusGeometry(0.008, 0.0018, 6, 12)), mat('#9aa1aa'), 0, 0.068, 0))
        break
      }
      case 'cableTie': {
        g.add(mesh(geo(new THREE.TorusGeometry(0.035, 0.0025, 4, 28)), mat('#25272b')))
        g.add(mesh(geo(new THREE.BoxGeometry(0.012, 0.01, 0.008)), mat('#25272b'), 0.035, 0, 0))
        break
      }
      case 'spoon': {
        g.add(mesh(geo(new THREE.BoxGeometry(0.01, 0.17, 0.004)), mat('#d8dbe0'), 0, -0.03, 0))
        g.add(mesh(geo(new THREE.SphereGeometry(0.02, 12, 8).scale(1, 1.4, 0.35)), mat('#d8dbe0'), 0, 0.07, 0))
        break
      }
      case 'clip': {
        g.add(mesh(geo(new THREE.TorusGeometry(0.03, 0.005, 8, 24).scale(0.7, 1, 1)), mat('#e5762b')))
        g.add(mesh(geo(new THREE.CylinderGeometry(0.0035, 0.0035, 0.04, 8)), mat('#c8ccd2'), 0.019, 0, 0))
        break
      }
    }
    g.scale.setScalar(SCALE)
    return g
  }

  const bag = (tint = '#e9e4d4') => {
    const size = new THREE.Vector3(0.44, 0.24, 0.3)
    const root = new THREE.Group()
    const t = label(`bag:${tint}`, () => bagTex(tint))
    const body = geo(softBox(size.x, size.y * 0.82, size.z, 0.04))
    const side = mat(tint)
    root.add(new THREE.Mesh(body, [side, side, side, side, mat('#ffffff', t), side]))
    root.children[0].position.y = -size.y * 0.09
    // ふた（後ろのふちを軸に開く）
    const lid = new THREE.Group()
    lid.position.set(0, size.y * 0.32, -size.z / 2)
    const lidMesh = mesh(geo(softBox(size.x * 1.01, size.y * 0.16, size.z * 1.01, 0.03)), mat(tint), 0, 0, size.z / 2)
    lid.add(lidMesh)
    // 取っ手（ふたの上のベルト）
    lid.add(mesh(geo(new THREE.BoxGeometry(0.16, 0.012, 0.04)), mat('#6f7a86'), 0, size.y * 0.09, size.z / 2))
    root.add(lid)
    // ジッパーの線
    root.add(mesh(geo(new THREE.BoxGeometry(size.x * 1.02, 0.008, size.z * 1.02)), mat('#5d646d'), 0, size.y * 0.24, 0))
    return { root, lid, size }
  }

  return {
    build,
    bag,
    sparkleTex,
    dispose: () => {
      own.forEach((o) => o.dispose())
      sparkleTex.dispose()
    },
  }
}
