import * as THREE from 'three'

// キックボード（立って乗る、小さな車輪 2 つとハンドルの板）。地球の町を速く走るための乗り物。
// 座標は人と同じ：原点が地面、-z が前、+y が上。乗る人の背に合わせてハンドルの高さを変える。

/** 板の上面の高さ（乗る人の足の高さ） */
export const KICK_DECK = 0.13

export class KickScooter {
  readonly group = new THREE.Group()
  /** 傾く本体 */
  readonly body = new THREE.Group()
  private wheels: THREE.Mesh[] = []
  private own: { dispose(): void }[] = []
  private grip: { x: number; y: number; z: number }

  /** height：乗る人の身長（m） */
  constructor(height: number, color = '#e2543a') {
    const keep = <T extends { dispose(): void }>(x: T) => (this.own.push(x), x)
    const paint = keep(new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.2 }))
    const metal = keep(new THREE.MeshStandardMaterial({ color: '#b9bec6', roughness: 0.3, metalness: 0.85 }))
    const rubber = keep(new THREE.MeshStandardMaterial({ color: '#1d1f23', roughness: 0.85 }))
    const gripTape = keep(new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: 0.95 }))
    const add = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = this.body) => {
      keep(g)
      const o = new THREE.Mesh(g, m)
      o.castShadow = true
      parent.add(o)
      return o
    }
    this.grip = { x: 0.17, y: height * 0.62, z: -0.36 }
    // 板
    const deck = add(new THREE.BoxGeometry(0.15, 0.03, 0.62), paint)
    deck.position.set(0, KICK_DECK - 0.015, 0.02)
    add(new THREE.BoxGeometry(0.13, 0.004, 0.5), gripTape).position.set(0, KICK_DECK + 0.002, 0.04)
    // 前へ上がる首と、まっすぐな柱
    const neck = add(new THREE.BoxGeometry(0.05, 0.04, 0.2), paint)
    neck.position.set(0, KICK_DECK + 0.04, -0.34)
    neck.rotation.x = 0.55
    const stemH = this.grip.y - 0.16
    const stem = add(new THREE.CylinderGeometry(0.017, 0.02, stemH, 12), metal)
    stem.position.set(0, 0.16 + stemH / 2, -0.4 + 0.02)
    stem.rotation.x = -0.06
    // ハンドルとにぎり
    const bar = add(new THREE.CylinderGeometry(0.014, 0.014, this.grip.x * 2 + 0.1, 10), metal)
    bar.rotation.z = Math.PI / 2
    bar.position.set(0, this.grip.y, this.grip.z)
    for (const s of [-1, 1]) {
      const g = add(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 10), rubber)
      g.rotation.z = Math.PI / 2
      g.position.set(s * (this.grip.x + 0.01), this.grip.y, this.grip.z)
    }
    // 車輪（前後）と、後ろの泥よけ
    for (const z of [-0.43, 0.36]) {
      const w = add(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 20), rubber)
      w.rotation.z = Math.PI / 2
      w.position.set(0, 0.075, z)
      const hub = add(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 12), metal, w)
      hub.position.set(0, 0, 0)
      this.wheels.push(w)
    }
    add(new THREE.BoxGeometry(0.06, 0.012, 0.16), paint).position.set(0, 0.165, 0.36)
    this.group.add(this.body)
  }

  /** ハンドルのにぎり（世界の位置）。前が -z なので、左手は -x の側 */
  grips(left: THREE.Vector3, right: THREE.Vector3) {
    // group ごと行列を新しくする（body だけだと、親の 1 コマ前の位置になり、走っているとハンドルが体のほうへずれて肘が曲がる）
    this.group.updateMatrixWorld(true)
    left.set(-this.grip.x, this.grip.y, this.grip.z).applyMatrix4(this.body.matrixWorld)
    right.set(this.grip.x, this.grip.y, this.grip.z).applyMatrix4(this.body.matrixWorld)
  }

  /** 毎フレーム：車輪を回し、曲がるほうへ傾ける */
  update(dt: number, speed: number, roll: number) {
    for (const w of this.wheels) w.rotation.x -= (speed * dt) / 0.075
    this.body.rotation.z = roll
  }

  dispose() {
    this.group.removeFromParent()
    for (const d of this.own) d.dispose()
  }
}
