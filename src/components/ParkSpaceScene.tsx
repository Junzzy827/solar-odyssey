import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { lowMemory } from '../state/quality'

const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'specularMap', 'lightMap', 'displacementMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap'] as const

/**
 * スマホで地表の場面（地球の町・着陸・公園など）にいるあいだ、止めている宇宙の場面の画像と影を GPU から降ろす。
 * 宇宙の場面は Canvas を隠して止めているだけなので、惑星や船の画像（スマホで 140 MB ほど）が GPU に残ったままになり、
 * 地表の場面の画像と合わさって iPhone のメモリの上限をこえ、Safari がページごと読みこみ直していた（junji 2026-12-04、塔の中で見渡したとき）。
 * 降ろすのは GPU の写しだけ（元の画像は残る）なので、宇宙にもどって次に描くとき、three.js が自分で載せ直す。
 */
export function ParkSpaceScene({ parked }: { parked: boolean }) {
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    if (!parked || !lowMemory()) return
    // 場面が切り替わった直後（まだ最後の 1 枚を描いているかもしれない）をさけて、少し待つ
    const id = window.setTimeout(() => {
      const seen = new Set<THREE.Texture>()
      const drop = (t: unknown) => {
        const tex = t as THREE.Texture | null | undefined
        // 描画先（レンダーターゲット）の画像は元の絵が無いので降ろさない
        if (!tex || !tex.isTexture || (tex as THREE.Texture & { isRenderTargetTexture?: boolean }).isRenderTargetTexture || seen.has(tex)) return
        seen.add(tex)
        tex.dispose()
      }
      scene.traverse((o) => {
        const light = o as THREE.DirectionalLight
        if (light.isLight && light.shadow?.map) {
          light.shadow.map.dispose()
          light.shadow.map = null
        }
        const mat = (o as THREE.Mesh).material
        if (!mat) return
        for (const m of Array.isArray(mat) ? mat : [mat]) {
          const rec = m as unknown as Record<string, unknown>
          for (const k of SLOTS) drop(rec[k])
          // 自作シェーダーの画像
          const uniforms = (m as THREE.ShaderMaterial).uniforms
          if (uniforms) for (const u of Object.values(uniforms)) drop(u?.value)
        }
      })
    }, 1500)
    return () => window.clearTimeout(id)
  }, [parked, scene])
  return null
}
