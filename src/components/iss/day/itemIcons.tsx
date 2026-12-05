import type { ItemShape } from './items'
import { draw, type Part } from './icons'

// コレクションの本の物の絵（SVG）。まだ見つけていない物は、同じ形の影（silhouette）で描く。
// 本・ゲットの絵と同じチャンク（DayPanels）で、はじめて使うときに読む

const pouch = (band: string, base = '#d9dde2'): Part[] => [
  ['rect', { x: 16, y: 12, width: 32, height: 42, rx: 7 }, base],
  ['rect', { x: 16, y: 28, width: 32, height: 12 }, band],
  ['rect', { x: 15, y: 10, width: 34, height: 5, rx: 2 }, '#b9bec5'],
]

const ITEM_ICONS: Record<ItemShape, Part[]> = {
  tortilla: [
    ['circle', { cx: 32, cy: 32, r: 24 }, '#ecd8a8'],
    ['circle', { cx: 24, cy: 26, r: 3 }, '#b37a3c'],
    ['circle', { cx: 38, cy: 22, r: 2.5 }, '#b37a3c'],
    ['circle', { cx: 36, cy: 40, r: 3 }, '#9a6430'],
    ['circle', { cx: 22, cy: 40, r: 2 }, '#b37a3c'],
  ],
  drinkPouch: [...pouch('#e2733a'), ['rect', { x: 37, y: 2, width: 3, height: 12 }, '#f4f4f4']],
  mealPouch: [...pouch('#5aa36a'), ['circle', { cx: 32, cy: 21, r: 3 }, '#3b4048']],
  thermoPouch: pouch('#c9572e', '#b8a58a'),
  curry: [...pouch('#d79a2b', '#c8c2b4'), ['circle', { cx: 28, cy: 34, r: 2 }, '#fff'], ['circle', { cx: 36, cy: 34, r: 2 }, '#fff']],
  nuts: [...pouch('#8a6a44', '#e8e4da'), ['ellipse', { cx: 32, cy: 46, rx: 5, ry: 3.5 }, '#a8794a']],
  fruit: [
    ['circle', { cx: 32, cy: 36, r: 18 }, '#f08a1c'],
    ['ellipse', { cx: 38, cy: 15, rx: 8, ry: 4, transform: 'rotate(-20 38 15)' }, '#4c9a3c'],
  ],
  saltPepper: [
    ['rect', { x: 16, y: 18, width: 13, height: 34, rx: 5 }, '#f2f2f0'],
    ['rect', { x: 18, y: 10, width: 9, height: 9, rx: 2 }, '#4f86c6'],
    ['rect', { x: 35, y: 18, width: 13, height: 34, rx: 5 }, '#3a3631'],
    ['rect', { x: 37, y: 10, width: 9, height: 9, rx: 2 }, '#d34b3c'],
  ],
  dessert: [
    ['path', { d: 'M14 24 L50 24 L45 52 L19 52 Z' }, '#e9e6df'],
    ['ellipse', { cx: 32, cy: 24, rx: 18, ry: 5 }, '#e8c75a'],
  ],
  lettuce: [
    ['ellipse', { cx: 24, cy: 34, rx: 10, ry: 18, transform: 'rotate(-25 24 34)' }, '#7cc45a'],
    ['ellipse', { cx: 40, cy: 34, rx: 10, ry: 18, transform: 'rotate(25 40 34)' }, '#7cc45a'],
    ['ellipse', { cx: 32, cy: 30, rx: 9, ry: 20 }, '#a33a52'],
  ],
  soupCan: [
    ['rect', { x: 16, y: 14, width: 32, height: 38, rx: 4 }, '#c5cad0'],
    ['rect', { x: 16, y: 24, width: 32, height: 16 }, '#b3283a'],
  ],
  cookie: [
    ['circle', { cx: 32, cy: 32, r: 20 }, '#c58a4a'],
    ['path', { d: 'M32 20 L35 28 L43 28 L37 33 L39 41 L32 36 L25 41 L27 33 L21 28 L29 28 Z' }, '#8a5226'],
  ],
  pen: [
    ['rect', { x: 29, y: 8, width: 6, height: 40, rx: 3, transform: 'rotate(30 32 32)' }, '#2f5fb8'],
    ['rect', { x: 29, y: 4, width: 6, height: 12, rx: 3, transform: 'rotate(30 32 32)' }, '#f2f2f2'],
  ],
  scissors: [
    ['path', { d: 'M30 34 L22 6 L27 6 L33 30 Z M34 34 L42 6 L37 6 L31 30 Z' }, '#c8ccd2'],
    ['circle', { cx: 24, cy: 46, r: 8 }, '#ef7d2d'],
    ['circle', { cx: 40, cy: 46, r: 8 }, '#ef7d2d'],
    ['circle', { cx: 24, cy: 46, r: 4 }, '#16202c'],
    ['circle', { cx: 40, cy: 46, r: 4 }, '#16202c'],
  ],
  flashlight: [
    ['rect', { x: 26, y: 22, width: 12, height: 36, rx: 4 }, '#3f444c'],
    ['path', { d: 'M20 8 L44 8 L40 22 L24 22 Z' }, '#5a616b'],
    ['rect', { x: 21, y: 6, width: 22, height: 4, rx: 2 }, '#fff3b0'],
  ],
  tape: [
    ['circle', { cx: 32, cy: 32, r: 22 }, '#8d9196'],
    ['circle', { cx: 32, cy: 32, r: 11 }, '#c9a57a'],
    ['circle', { cx: 32, cy: 32, r: 8 }, '#16202c'],
  ],
  hookLoop: [
    ['rect', { x: 6, y: 24, width: 52, height: 10, rx: 2 }, '#2c2e33'],
    ['rect', { x: 10, y: 32, width: 48, height: 10, rx: 2 }, '#eeeeea'],
  ],
  plush: [
    ['path', { d: 'M32 4 L39 23 L59 23 L43 35 L49 55 L32 43 L15 55 L21 35 L5 23 L25 23 Z' }, '#ffd34d'],
    ['circle', { cx: 27, cy: 29, r: 2.5 }, '#1e1e24'],
    ['circle', { cx: 37, cy: 29, r: 2.5 }, '#1e1e24'],
    ['path', { d: 'M28 35 Q32 39 36 35' }, 'none'],
  ],
  sock: [
    ['path', { d: 'M22 6 L38 6 L38 38 L50 44 Q56 50 50 56 L30 56 Q22 56 22 46 Z' }, '#f1f1ee'],
    ['rect', { x: 22, y: 10, width: 16, height: 5 }, '#4f86c6'],
    ['rect', { x: 22, y: 18, width: 16, height: 3 }, '#d34b3c'],
  ],
  toothbrush: [
    ['rect', { x: 29, y: 14, width: 6, height: 46, rx: 3 }, '#53b3d6'],
    ['rect', { x: 27, y: 4, width: 10, height: 14, rx: 2 }, '#f7f7f7'],
  ],
  checklist: [
    ['rect', { x: 14, y: 6, width: 36, height: 52, rx: 3 }, '#f4f1e6'],
    ['rect', { x: 14, y: 6, width: 36, height: 8 }, '#3d6fb0'],
    ['rect', { x: 19, y: 20, width: 26, height: 3 }, '#7b8594'],
    ['rect', { x: 19, y: 28, width: 22, height: 3 }, '#7b8594'],
    ['rect', { x: 19, y: 36, width: 26, height: 3 }, '#7b8594'],
    ['rect', { x: 19, y: 44, width: 18, height: 3 }, '#7b8594'],
  ],
  cableTie: [
    ['circle', { cx: 30, cy: 32, r: 20 }, '#25272b'],
    ['circle', { cx: 30, cy: 32, r: 16 }, '#16202c'],
    ['rect', { x: 44, y: 26, width: 12, height: 12, rx: 2 }, '#25272b'],
  ],
  spoon: [
    ['rect', { x: 29, y: 24, width: 6, height: 38, rx: 3 }, '#d8dbe0'],
    ['ellipse', { cx: 32, cy: 14, rx: 9, ry: 12 }, '#d8dbe0'],
  ],
  clip: [
    ['ellipse', { cx: 32, cy: 32, rx: 16, ry: 24 }, '#e5762b'],
    ['ellipse', { cx: 32, cy: 32, rx: 10, ry: 18 }, '#16202c'],
    ['rect', { x: 43, y: 22, width: 4, height: 20 }, '#c8ccd2'],
  ],
  gorilla: [
    ['ellipse', { cx: 32, cy: 46, rx: 20, ry: 16 }, '#3d3a38'],
    ['ellipse', { cx: 32, cy: 48, rx: 11, ry: 10 }, '#7a655b'],
    ['circle', { cx: 32, cy: 24, r: 15 }, '#3d3a38'],
    ['ellipse', { cx: 32, cy: 29, rx: 10, ry: 7 }, '#7a655b'],
    ['ellipse', { cx: 32, cy: 19, rx: 11, ry: 3 }, '#1c1a19'],
    ['circle', { cx: 27, cy: 23, r: 2.6 }, '#f4f1ea'],
    ['circle', { cx: 37, cy: 23, r: 2.6 }, '#f4f1ea'],
    ['circle', { cx: 27, cy: 23.5, r: 1.4 }, '#1e1e24'],
    ['circle', { cx: 37, cy: 23.5, r: 1.4 }, '#1e1e24'],
    ['ellipse', { cx: 32, cy: 32, rx: 4, ry: 1.3 }, '#1e1e24'],
  ],
}

/** 本の物の絵。found でなければ影だけ */
export function ItemIcon({ shape, found }: { shape: ItemShape; found: boolean }) {
  const parts = ITEM_ICONS[shape]
  return (
    <svg viewBox="0 0 64 64" className="iss-item-icon" aria-hidden>
      {parts.map(([tag, a, fill], i) => {
        if (found) return draw(tag, a, fill, i, '#1e1e24')
        // 影：形だけ（中の穴・線は描かない）
        if (fill === 'none' || fill === '#16202c' || fill === '#1e1e24') return null
        return draw(tag, a, '#3a4656', i)
      })}
    </svg>
  )
}
