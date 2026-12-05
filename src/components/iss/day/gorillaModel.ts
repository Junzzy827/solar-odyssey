import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { makeMatcap } from './itemMeshes'

// ゴリラの着ぐるみの模型（tools/blender/build_gorilla.py → public/models/iss/gorilla.glb、0.25 MB）と、毛並み。
// 毛：同じ体を、少しずつ外へふくらませた「殻」を何枚も重ねる（shell fur）。殻ごとに、毛の根元から先へ細くなる
// 点（毛の 1 本）だけを残して、あとは捨てる。毛の場所は、骨で動かす前の体の位置で決めるので、動いても毛がずれない。
// 頂点の色 R = 毛の量（顔・胸・手のひら・足の裏は 0 = はだか）。部屋と同じく照明は計算せず、マットキャップで陰をつける。
// 骨はアプリが名前で動かす（pose()：体の向きのまま、モデルの軸 X 右・Y 上・Z 前 で回す）

const URL = `${import.meta.env.BASE_URL}models/iss/gorilla.glb`
/** 毛の長さ（m）と、殻の数（スマホは少なく） */
const FUR_LEN = 0.045
const SKIN_COLOR = new THREE.Color('#3d3431')
const FUR_ROOT = new THREE.Color('#1c1917')
const FUR_TIP = new THREE.Color('#77706a')

export type GorillaModel = {
  root: THREE.Group
  /** 骨を回す：モデルの軸（X 右・Y 上・Z 前）での回転（ラジアン、XYZ の順）。前のフレームの値は消える */
  pose: (bone: string, x: number, y: number, z: number) => void
  /** 骨の向き（根元→先）を、モデルの軸での向き（x, y, z）にする。親の骨を先に動かしてから呼ぶ */
  aim: (bone: string, x: number, y: number, z: number) => void
  dispose: () => void
}

let loading: Promise<THREE.Group> | null = null
function loadGlb() {
  if (!loading) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    loading = loader.loadAsync(URL).then((g) => g.scene)
  }
  return loading
}

/** 毛の殻の材質：マットキャップに、ふくらませる・毛の 1 本ずつ残す、を足す */
function furMaterial(matcap: THREE.Texture, shell: number, layers: number) {
  const m = new THREE.MeshMatcapMaterial({ matcap, toneMapped: false })
  const h = shell / layers
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uShell = { value: h }
    sh.uniforms.uLen = { value: FUR_LEN }
    sh.uniforms.uRoot = { value: FUR_ROOT }
    sh.uniforms.uTip = { value: FUR_TIP }
    sh.uniforms.uSkin = { value: SKIN_COLOR }
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 furMask;
uniform float uShell;
uniform float uLen;
varying vec3 vRest;
varying float vFur;`,
      )
      .replace(
        '#include <skinning_vertex>',
        `#include <skinning_vertex>
vRest = position;
vFur = furMask.r;
// 外へふくらませる（毛のない所は動かさない）。先ほど少しだけ下へ垂れる
transformed += normalize(objectNormal) * uShell * uLen * furMask.r;
transformed.y -= uShell * uShell * uLen * 0.35 * furMask.r;`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uShell;
uniform vec3 uRoot;
uniform vec3 uTip;
uniform vec3 uSkin;
varying vec3 vRest;
varying float vFur;
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`,
      )
      .replace(
        'vec4 diffuseColor = vec4( diffuse, opacity );',
        `vec4 diffuseColor = vec4( diffuse, opacity );
{
  // 毛の 1 本：体の位置を 5 mm のます目に分け、ます目ごとに長さと場所をばらつかせる
  vec3 q = vRest * 190.0;
  vec3 cell = floor(q);
  vec3 f = fract(q) - 0.5;
  float len = 0.55 + 0.45 * h31(cell);
  float r = length(f.xy + (vec2(h31(cell + 3.1), h31(cell + 7.7)) - 0.5) * 0.4);
  if (uShell > 0.0) {
    if (vFur < 0.5 || uShell > len || r > 0.62 * (1.0 - uShell / len)) discard;
  }
  float k = uShell / max(len, 0.001);
  vec3 furCol = mix(uRoot, uTip, k * k);
  // 毛の根元は暗く（毛の中の陰）
  furCol *= mix(0.55, 1.0, k);
  diffuseColor.rgb = mix(uSkin, furCol, step(0.5, vFur));
}`,
      )
  }
  m.customProgramCacheKey = () => `gorilla-fur-${shell > 0 ? 1 : 0}`
  return m
}

export async function makeGorillaModel(layers: number): Promise<GorillaModel> {
  const src = await loadGlb()
  const own: { dispose: () => void }[] = []
  const matcap = makeMatcap()
  own.push(matcap)
  // 骨入りの模型は SkeletonUtils で写す（ふつうの clone だと、体が元の骨を見たままになる）
  const scene = cloneSkinned(src)
  const root = new THREE.Group()
  root.name = 'iss-gorilla'
  // 原点を体のまん中（おなかのあたり）に：浮かぶ・回るときの中心
  scene.position.y = -1.08
  root.add(scene)
  let body: THREE.SkinnedMesh | null = null
  scene.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) body = o as THREE.SkinnedMesh
  })
  if (!body) throw new Error('gorilla: no skinned mesh')
  const skin = body as THREE.SkinnedMesh
  // 毛の量（頂点の色 R）を、名前を変えて渡す（vertexColors は使わない）
  const geo = skin.geometry
  const col = geo.getAttribute('color')
  if (col) geo.setAttribute('furMask', col)
  else geo.setAttribute('furMask', new THREE.Float32BufferAttribute(new Float32Array(geo.getAttribute('position').count * 4).fill(1), 4))
  skin.material = furMaterial(matcap, 0, layers)
  own.push(skin.material as THREE.Material)
  skin.frustumCulled = false
  // 殻：同じ形と骨を使う
  for (let i = 1; i <= layers; i++) {
    const m = furMaterial(matcap, i, layers)
    own.push(m)
    const shell = new THREE.SkinnedMesh(geo, m)
    shell.bind(skin.skeleton, skin.bindMatrix)
    shell.frustumCulled = false
    shell.renderOrder = i
    skin.parent!.add(shell)
    shell.position.copy(skin.position)
    shell.quaternion.copy(skin.quaternion)
    shell.scale.copy(skin.scale)
  }
  // 目（つやのあるこげ茶）・ファスナー
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || mesh === skin || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return
    const eye = o.name.startsWith('Eye')
    const m = new THREE.MeshMatcapMaterial({ matcap, color: eye ? '#3a1d0e' : '#c3c8cf', toneMapped: false })
    own.push(m)
    mesh.material = m
  })

  // 骨：休みの姿（向き）を覚えて、モデルの軸での回転を、骨の休みの向きの中へ写して掛ける
  scene.updateMatrixWorld(true)
  const bones = new Map<string, { bone: THREE.Bone; rest: THREE.Quaternion; world: THREE.Quaternion }>()
  const modelInv = new THREE.Quaternion()
  scene.getWorldQuaternion(modelInv).invert()
  skin.skeleton.bones.forEach((b) => {
    const w = new THREE.Quaternion()
    b.getWorldQuaternion(w)
    w.premultiply(modelInv)
    bones.set(b.name.replace(/[._]/g, ''), { bone: b, rest: b.quaternion.clone(), world: w })
  })
  const _e = new THREE.Euler()
  const _r = new THREE.Quaternion()
  const _w = new THREE.Quaternion()
  const pose = (name: string, x: number, y: number, z: number) => {
    const b = bones.get(name.replace(/[._]/g, ''))
    if (!b) return
    // D = W⁻¹ · R · W（W：骨の休みの向き、モデルの中で）
    _r.setFromEuler(_e.set(x, y, z))
    _w.copy(b.world).invert().multiply(_r).multiply(b.world)
    b.bone.quaternion.copy(b.rest).multiply(_w)
  }
  // 骨の、模型の中での今の向き（親をたどって掛ける）
  const modelQuat = (o: THREE.Object3D, out: THREE.Quaternion) => {
    out.identity()
    for (let p: THREE.Object3D | null = o; p && p !== scene; p = p.parent) out.premultiply(p.quaternion)
    return out
  }
  const _y = new THREE.Vector3()
  const _d = new THREE.Vector3()
  const _p = new THREE.Quaternion()
  const aim = (name: string, x: number, y: number, z: number) => {
    const b = bones.get(name.replace(/[._]/g, ''))
    if (!b) return
    // 休みの向き W の +Y（骨の向き）を、d へ回す：Q = (W の +Y → d) · W、ローカル = 親⁻¹ · Q
    _y.set(0, 1, 0).applyQuaternion(b.world)
    _d.set(x, y, z).normalize()
    _r.setFromUnitVectors(_y, _d).multiply(b.world)
    modelQuat(b.bone.parent!, _p).invert()
    b.bone.quaternion.copy(_p).multiply(_r)
  }
  return {
    root,
    pose,
    aim,
    dispose: () => own.forEach((o) => o.dispose()),
  }
}
