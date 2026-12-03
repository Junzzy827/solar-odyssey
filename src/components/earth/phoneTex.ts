import * as THREE from 'three'

// スマホ（iPhone）向けに、画像を小さくする。
// iPhone の Safari は、ページが使うメモリが上限をこえると、警告なしにページごと落とす。
// 町・博物館・庭・塔の画像を合わせると、スマホでも 500 MB 近くになっていた（2026-12-04 計測）ので、
// 庭と塔の中の画像は、スマホでは一辺 512（凹凸・粗さは 256）までにする。

/**
 * 画像の長い辺を max までに縮める（元の大きな画像は手放す）。同じ画像を使う写し（clone）もいっしょに小さくなる。
 * 切り抜き（透明）のある画像には使わない：canvas を通すと、透明な所の色が黒くなって、ふちが暗くなる
 */
export function shrinkTex<T extends THREE.Texture | null | undefined>(t: T, max: number): T {
  const im = t?.image as (CanvasImageSource & { width: number; height: number }) | undefined
  if (!t || !im || !im.width || !im.height) return t
  const s = max / Math.max(im.width, im.height)
  if (s >= 1) return t
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(im.width * s))
  c.height = Math.max(1, Math.round(im.height * s))
  const g = c.getContext('2d')
  if (!g) return t
  g.drawImage(im, 0, 0, c.width, c.height)
  // 元が canvas なら、その画素も手放す
  if (im instanceof HTMLCanvasElement) im.width = im.height = 0
  t.image = c
  t.needsUpdate = true
  return t
}

/** 材質の画像をまとめて縮める：色は max、凹凸・粗さ・影は half まで */
export function shrinkMaterial(m: THREE.Material, max = 512, half = 256) {
  const s = m as THREE.MeshStandardMaterial
  if (s.transparent || s.alphaTest > 0) return
  shrinkTex(s.map, max)
  shrinkTex(s.normalMap, half)
  shrinkTex(s.roughnessMap, half)
  shrinkTex(s.aoMap, half)
}
