import * as THREE from 'three'

// 昔の天文台の部屋の光。
// 格納庫の天井の大きな照明（点光源・影なし）は部屋の天井を突きぬけて当たってしまうので、
// 部屋の壁・床・家具の材質は、場面の光を使わず、ろうそく 3 本と窓の月明かりだけで照らす（シェーダーを差しかえる）。
// 光の位置は毎フレーム、カメラから見た座標で入れる（roomLightTick）。

/** 格納庫の天井の照明の強さ（1 = ふつう）。昔の部屋に入ると落とす（目がなれる感じ） */
export const hallDim = { k: 1 }

export const ROOM_LIGHTS = 4
/** 光の場所（世界の座標）と色・強さ。0〜2 はろうそく、3 は窓の外の月 */
export const roomLightWorld: { pos: THREE.Vector3; color: THREE.Color; power: number }[] = []
for (let i = 0; i < ROOM_LIGHTS; i++) roomLightWorld.push({ pos: new THREE.Vector3(), color: new THREE.Color(), power: 0 })

const uniforms = {
  uRLPos: { value: Array.from({ length: ROOM_LIGHTS }, () => new THREE.Vector3()) },
  uRLCol: { value: Array.from({ length: ROOM_LIGHTS }, () => new THREE.Color()) },
  /** 部屋の中に回りこむ、うすい光（ろうそくの色をおびた暗さ） */
  uRLAmb: { value: new THREE.Color(0.034, 0.037, 0.052) },
  /** 映りこみ（環境マップ）の残し方。真鍮が少し光るくらい */
  uRLEnv: { value: 0.12 },
}

/** 毎フレーム：光をカメラの座標へ */
export function roomLightTick(camera: THREE.Camera) {
  const v = camera.matrixWorldInverse
  roomLightWorld.forEach((l, i) => {
    uniforms.uRLPos.value[i].copy(l.pos).applyMatrix4(v)
    uniforms.uRLCol.value[i].copy(l.color).multiplyScalar(l.power)
  })
}

/** この材質を、部屋の光だけで照らす */
export function roomLit<T extends THREE.MeshStandardMaterial>(m: T): T {
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uRLPos[${ROOM_LIGHTS}];
uniform vec3 uRLCol[${ROOM_LIGHTS}];
uniform vec3 uRLAmb;
uniform float uRLEnv;`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
reflectedLight.directDiffuse = vec3(0.0);
reflectedLight.directSpecular = vec3(0.0);
reflectedLight.indirectDiffuse = BRDF_Lambert(material.diffuseColor) * uRLAmb * 3.14159;
reflectedLight.indirectSpecular *= uRLEnv;
for (int i = 0; i < ${ROOM_LIGHTS}; i++) {
  vec3 lv = uRLPos[i] - geometryPosition;
  float d = max(length(lv), 0.05);
  IncidentLight il;
  il.direction = lv / d;
  il.color = uRLCol[i] / (0.35 + d * d);
  il.visible = true;
  RE_Direct(il, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}`,
      )
  }
  m.customProgramCacheKey = () => 'oldroom-lit'
  return m
}
