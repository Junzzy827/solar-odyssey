import * as THREE from 'three'

/** 文字の看板の画像（canvas） */
export function signTexture(lines: { text: string; size: number; color?: string; bold?: boolean }[], w = 1024, h = 256, bg = '#f4efe4', fg = '#2b2620') {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const total = lines.reduce((a, l) => a + l.size * 1.25, 0)
  let y = (h - total) / 2
  for (const l of lines) {
    y += l.size * 0.625
    g.fillStyle = l.color ?? fg
    g.font = `${l.bold ? '700' : '500'} ${l.size}px "Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif`
    g.fillText(l.text, w / 2, y, w - 40)
    y += l.size * 0.625
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
