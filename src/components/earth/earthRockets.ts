import * as THREE from 'three'

// 地球の町のために作ったロケット（実物大、m。原点が地面、+y が上）。
//  ・今の再使用ロケット（このアプリのオリジナル。特定の会社の機体ではない）：高さ 70 m
//  ・最初の人工衛星を上げた時代の小型ロケット（まん中の柱に 4 本の円すいの補助ロケット）：高さ 30 m

function lathe(points: [number, number][], seg = 28) {
  return new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  )
}

function mesh(g: THREE.BufferGeometry, m: THREE.Material) {
  const o = new THREE.Mesh(g, m)
  o.castShadow = true
  o.receiveShadow = true
  return o
}

/** 部品を高さ y に置いて返す（g.add(m).position.y = … と書くと、部品でなく全体が動いてしまう） */
function at(o: THREE.Object3D, y: number) {
  o.position.y = y
  return o
}

/** 今の再使用ロケット。legs：着陸の脚を開く（発射台では閉じている） */
export function buildReusableRocket() {
  const g = new THREE.Group()
  const white = new THREE.MeshStandardMaterial({ color: '#f1f1ee', roughness: 0.42, metalness: 0.1 })
  const dark = new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: 0.6, metalness: 0.3 })
  const accent = new THREE.MeshStandardMaterial({ color: '#1d8f9c', roughness: 0.45, metalness: 0.15 })
  const metal = new THREE.MeshStandardMaterial({ color: '#8a8f96', roughness: 0.35, metalness: 0.8 })
  const R = 1.9
  // 1 段目（下に黒い熱よけ、上に帯）
  g.add(at(mesh(lathe([[R * 0.96, 0], [R, 1.2], [R, 43]]), white), 2))
  g.add(at(mesh(lathe([[R + 0.02, 0], [R + 0.02, 3.2]]), dark), 2))
  g.add(at(mesh(lathe([[R + 0.03, 0], [R + 0.03, 1.6]]), accent), 39))
  // 段のつなぎ（黒）
  g.add(at(mesh(lathe([[R + 0.02, 0], [R + 0.02, 3]]), dark), 45))
  // 2 段目
  g.add(at(mesh(lathe([[R, 0], [R, 9]]), white), 48))
  // 先のおおい（少し太い、丸い先）
  const fair: [number, number][] = [[R, 0], [2.6, 1.6], [2.6, 7]]
  for (let i = 1; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2)
    fair.push([2.6 * Math.cos(a), 7 + 6 * Math.sin(a)])
  }
  g.add(at(mesh(lathe(fair, 32), white), 57))
  g.add(at(mesh(lathe([[2.62, 0], [2.62, 0.5]], 32), accent), 61))
  // エンジン（まん中に 1 つ、まわりに 6 つ）
  const bell = lathe([[0.32, 0], [0.62, -1.9]], 14)
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * Math.PI * 2
    const m = mesh(bell, metal)
    ;(m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide
    m.position.set(i === 6 ? 0 : Math.cos(a) * 1.15, 2.1, i === 6 ? 0 : Math.sin(a) * 1.15)
    g.add(m)
  }
  // 着陸の脚（閉じて機体にそわせた 4 本）と、上のかじの板 4 枚
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    const leg = mesh(new THREE.BoxGeometry(0.7, 9, 0.28), dark)
    leg.position.set(Math.cos(a) * (R + 0.16), 6.8, Math.sin(a) * (R + 0.16))
    leg.rotation.y = -a + Math.PI / 2
    g.add(leg)
    const fin = mesh(new THREE.BoxGeometry(0.12, 2.2, 1.9), dark)
    fin.position.set(Math.cos(a) * (R + 0.95), 43, Math.sin(a) * (R + 0.95))
    fin.rotation.y = -a
    g.add(fin)
  }
  return g
}

/** 再使用ロケットの発射台（簡単な台と、横の塔・避雷の柱） */
export function buildLaunchStand() {
  const g = new THREE.Group()
  const concrete = new THREE.MeshStandardMaterial({ color: '#b9b6ae', roughness: 0.95 })
  const steel = new THREE.MeshStandardMaterial({ color: '#6d747c', roughness: 0.6, metalness: 0.5 })
  const red = new THREE.MeshStandardMaterial({ color: '#c8402e', roughness: 0.6 })
  const pad = mesh(new THREE.CylinderGeometry(34, 38, 2, 40), concrete)
  pad.position.y = 1
  g.add(pad)
  const table = mesh(new THREE.BoxGeometry(9, 2, 9), steel)
  table.position.y = 3
  g.add(table)
  // 横の塔（骨組みの見た目：柱 4 本と段）
  const tower = new THREE.Group()
  for (const [x, z] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) {
    const c = mesh(new THREE.BoxGeometry(0.5, 62, 0.5), steel)
    c.position.set(x, 33, z)
    tower.add(c)
  }
  for (let y = 6; y <= 62; y += 7) {
    const f = mesh(new THREE.BoxGeometry(5.2, 0.35, 5.2), y % 14 === 6 ? red : steel)
    f.position.y = y
    tower.add(f)
  }
  // 乗りこむ橋
  const arm = mesh(new THREE.BoxGeometry(9, 1.2, 1.6), steel)
  arm.position.set(4.6, 55, 0)
  tower.add(arm)
  tower.position.set(-11, 0, 0)
  g.add(tower)
  // 避雷の柱 3 本
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5
    const m = mesh(new THREE.CylinderGeometry(0.25, 0.7, 84, 8), steel)
    m.position.set(Math.cos(a) * 30, 43, Math.sin(a) * 30)
    g.add(m)
  }
  return g
}

/** 最初の人工衛星の時代の小型ロケット（高さ 30 m） */
export function buildEarlyRocket() {
  const g = new THREE.Group()
  const body = new THREE.MeshStandardMaterial({ color: '#c9cfc4', roughness: 0.55, metalness: 0.2 })
  const green = new THREE.MeshStandardMaterial({ color: '#6f8068', roughness: 0.6, metalness: 0.2 })
  const metal = new THREE.MeshStandardMaterial({ color: '#7a7f86', roughness: 0.4, metalness: 0.8, side: THREE.DoubleSide })
  // まん中の柱：下が細く、補助ロケットの上でいちばん太く、先がとがる
  g.add(at(mesh(lathe([[1.02, 0], [1.02, 6], [1.45, 19], [1.45, 25.5], [1.0, 27.2], [0.0, 30.2]]), body), 1.2))
  g.add(at(mesh(lathe([[1.47, 0], [1.47, 0.6]]), green), 24))
  // 円すいの補助ロケット 4 本（下が太く、先が柱にくっつく）
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    const b = mesh(lathe([[1.32, 0], [1.34, 3], [0.9, 12], [0.0, 19.2]], 20), green)
    b.position.set(Math.cos(a) * 2.25, 1.2, Math.sin(a) * 2.25)
    // 先を柱のほうへ少し倒す
    b.rotation.set(Math.sin(a) * -0.062, 0, Math.cos(a) * 0.062)
    g.add(b)
    // 補助ロケットの外がわの小さな羽（補助ロケットの胴から外へ、板が放射の向き）
    const fin = mesh(new THREE.BoxGeometry(1.3, 1.8, 0.1), body)
    fin.position.set(Math.cos(a) * 4.1, 2.2, Math.sin(a) * 4.1)
    fin.rotation.y = -a
    g.add(fin)
    for (let k = 0; k < 4; k++) {
      const n = mesh(lathe([[0.2, 0], [0.42, -1.1]], 10), metal)
      const ka = (k / 4) * Math.PI * 2
      n.position.set(Math.cos(a) * 2.25 + Math.cos(ka) * 0.55, 1.25, Math.sin(a) * 2.25 + Math.sin(ka) * 0.55)
      g.add(n)
    }
  }
  for (let k = 0; k < 4; k++) {
    const n = mesh(lathe([[0.2, 0], [0.42, -1.1]], 10), metal)
    const ka = (k / 4) * Math.PI * 2 + 0.4
    n.position.set(Math.cos(ka) * 0.5, 1.25, Math.sin(ka) * 0.5)
    g.add(n)
  }
  return g
}
