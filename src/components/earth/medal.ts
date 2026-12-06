import * as THREE from 'three'

// 表彰式（段階 3c）の金メダル：金の円盤（星の浮き彫り）と、首にかける赤いリボン。
// 人の胸の骨につける（歩いても胸についてくる）。前は -z（この町の人の前）。

const MAT = {
  gold: new THREE.MeshStandardMaterial({ color: '#ffcf55', emissive: '#7a5200', emissiveIntensity: 0.35, roughness: 0.28, metalness: 0.9 }),
  ribbon: new THREE.MeshStandardMaterial({ color: '#d8323c', roughness: 0.7 }),
  stripe: new THREE.MeshStandardMaterial({ color: '#f4f0e6', roughness: 0.7 }),
}

function star(r: number, inner: number) {
  const sh = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? inner : r
    if (i === 0) sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
    else sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
  }
  return new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: false })
}

/** メダル 1 つ（原点はメダルのまん中）。h は人の背の高さ（リボンの長さを合わせる） */
export function makeMedal(h: number) {
  const g = new THREE.Group()
  g.name = 'medal'
  const k = h / 1.36
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * k, 0.042 * k, 0.008, 28), MAT.gold)
  disc.rotation.x = Math.PI / 2
  g.add(disc)
  const s = new THREE.Mesh(star(0.028 * k, 0.012 * k), MAT.gold)
  s.position.z = -0.008
  s.rotation.y = Math.PI
  g.add(s)
  // リボン：メダルの上から首の左右へ、V の字
  const len = 0.24 * k
  for (const side of [-1, 1]) {
    const r = new THREE.Group()
    r.position.set(side * 0.012, 0.035 * k, 0.004)
    r.rotation.z = -side * 0.42
    // 上の端は首のうしろへ（+z がうしろ）
    r.rotation.x = 0.5
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.03 * k, len, 0.003), MAT.ribbon)
    band.position.y = len / 2
    r.add(band)
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.008 * k, len, 0.0035), MAT.stripe)
    line.position.y = len / 2
    r.add(line)
    g.add(r)
  }
  g.traverse((o) => {
    o.castShadow = false
    o.renderOrder = 1
  })
  return g
}

/** 人（group は足もとが原点、前が -z）の胸にメダルをかける。胸の骨があれば骨につける */
export function wearMedal(group: THREE.Object3D, h: number) {
  const m = makeMedal(h)
  m.position.set(0, h * 0.665, -0.105 * (h / 1.36))
  group.add(m)
  group.updateMatrixWorld(true)
  const bone = group.getObjectByName('upperChest') ?? group.getObjectByName('chest') ?? group.getObjectByName('spine')
  if (bone) bone.attach(m)
  return m
}
