import * as THREE from 'three'

// 町の看板・札の文字の画像（canvas）。
// 書体は 2 つだけにそろえる：博物館・町の看板＝セリフ（石に彫った文字のような、上品な書体）、道路・ライフガードなどの標識＝サンセリフ。
// 字間（track）・左寄せ・細いわく・彫った文字（engrave）が使える。長い文字は、はみ出さないように自動で小さくする。

export const SERIF = 'Georgia,"Times New Roman","Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif'
export const SANS = '"Helvetica Neue",Arial,"Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif'

export type SignLine = {
  text: string
  size: number
  color?: string
  bold?: boolean
  /** セリフ体（指定がなければ看板全体の serif に従う） */
  serif?: boolean
  italic?: boolean
  /** 字間（文字の大きさに対する割合。0.2 = 0.2 文字分） */
  track?: number
  /** 下の行とのあいだ（文字の大きさに対する割合、ふつう 0.25） */
  gap?: number
}

export type SignStyle = {
  align?: 'center' | 'left'
  /** 左右の余白（px） */
  pad?: number
  /** 内側の細いわくの色 */
  frame?: string
  /** 石に彫った文字（上に暗い影、下に明るい線） */
  engrave?: boolean
  serif?: boolean
  /** 背景をうすくむらにする（紙・石・金属の感じ） */
  grain?: number
  /** 行のあいだの細い線を、この行のあとに引く（行の番号） */
  ruleAfter?: number
  ruleColor?: string
}

function fontOf(l: SignLine, s: SignStyle, size: number) {
  const serif = l.serif ?? s.serif ?? false
  return `${l.italic ? 'italic ' : ''}${l.bold ? '700' : serif ? '400' : '500'} ${size}px ${serif ? SERIF : SANS}`
}

/** 字間をつけた文字の幅 */
function spacedWidth(g: CanvasRenderingContext2D, text: string, track: number) {
  if (!track) return g.measureText(text).width
  let w = 0
  for (const ch of text) w += g.measureText(ch).width + track
  return w - track
}

/** 字間をつけて 1 行書く（x は左端） */
function drawSpaced(g: CanvasRenderingContext2D, text: string, x: number, y: number, track: number) {
  if (!track) {
    g.fillText(text, x, y)
    return
  }
  for (const ch of text) {
    g.fillText(ch, x, y)
    x += g.measureText(ch).width + track
  }
}

export function drawSign(g: CanvasRenderingContext2D, lines: SignLine[], w: number, h: number, bg: string | null, fg: string, s: SignStyle = {}) {
  if (bg) {
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)
  }
  if (s.grain) {
    // 背景のむら（大きなしみと細かい粒）
    for (let i = 0; i < 260; i++) {
      const k = (i * 7919) % 1000
      g.fillStyle = i % 2 ? `rgba(0,0,0,${s.grain * 0.06})` : `rgba(255,255,255,${s.grain * 0.06})`
      g.fillRect((k * 37) % w, (k * 53 + i * 11) % h, 2 + (i % 5), 2 + (i % 3))
    }
  }
  const pad = s.pad ?? Math.round(w * 0.06)
  if (s.frame) {
    g.strokeStyle = s.frame
    g.lineWidth = Math.max(2, Math.round(h * 0.012))
    const m = Math.round(Math.min(w, h) * 0.06)
    g.strokeRect(m, m, w - m * 2, h - m * 2)
  }
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  // 1 行ずつ、はみ出すなら小さく
  const sized = lines.map((l) => {
    let size = l.size
    const track = (l.track ?? 0) * size
    g.font = fontOf(l, s, size)
    const width = spacedWidth(g, l.text, track)
    if (width > w - pad * 2) size = Math.floor(size * ((w - pad * 2) / width))
    return { l, size }
  })
  const total = sized.reduce((a, { l, size }, i) => a + size * (i === sized.length - 1 ? 1 : 1 + (l.gap ?? 0.25)), 0)
  let y = (h - total) / 2
  sized.forEach(({ l, size }, i) => {
    const track = (l.track ?? 0) * size
    g.font = fontOf(l, s, size)
    const width = spacedWidth(g, l.text, track)
    const x = s.align === 'left' ? pad : (w - width) / 2
    const cy = y + size / 2
    if (s.engrave) {
      g.fillStyle = 'rgba(0,0,0,0.28)'
      drawSpaced(g, l.text, x, cy - Math.max(1, size * 0.03), track)
      g.fillStyle = 'rgba(255,255,255,0.55)'
      drawSpaced(g, l.text, x, cy + Math.max(1, size * 0.03), track)
    }
    g.fillStyle = l.color ?? fg
    drawSpaced(g, l.text, x, cy, track)
    y += size * (1 + (l.gap ?? 0.25))
    if (s.ruleAfter === i) {
      g.fillStyle = s.ruleColor ?? fg
      const rw = s.align === 'left' ? Math.min(w - pad * 2, w * 0.28) : w * 0.22
      // 線は、この行の字のすぐ下（字の大きさの 0.2 下）
      g.fillRect(s.align === 'left' ? pad : (w - rw) / 2, cy + size * 0.62, rw, Math.max(2, Math.round(h * 0.008)))
    }
  })
}

/** 文字の看板の画像 */
export function signTexture(lines: SignLine[], w = 1024, h = 256, bg: string | null = '#f4efe4', fg = '#2b2620', style: SignStyle = {}) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  drawSign(g, lines, w, h, bg, fg, style)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
