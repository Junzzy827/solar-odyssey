import type { ReactElement } from 'react'
import type { PlanCard } from './plan'

// 絵（SVG）：今日の予定のカード。写真ではなく、かんたんな図。本の物の絵は itemIcons.tsx（本を開いてから読む）

export type Part = [tag: 'rect' | 'circle' | 'ellipse' | 'path' | 'line', attrs: Record<string, string | number>, fill: string]

const PLAN_ICONS: Record<PlanCard, Part[]> = {
  eat: [
    ['rect', { x: 18, y: 14, width: 28, height: 38, rx: 6 }, '#d9dde2'],
    ['rect', { x: 18, y: 28, width: 28, height: 11 }, '#e2733a'],
    ['rect', { x: 37, y: 4, width: 3, height: 14 }, '#f4f4f4'],
    ['circle', { cx: 32, cy: 33.5, r: 3.5 }, '#fff'],
  ],
  experiment: [
    ['rect', { x: 12, y: 8, width: 40, height: 7, rx: 2 }, '#e46fd0'],
    ['path', { d: 'M14 15 L50 15 L44 32 L20 32 Z' }, 'rgba(240,120,220,0.35)'],
    ['path', { d: 'M32 54 C31 44 31 40 32 34' }, '#5aa646'],
    ['ellipse', { cx: 24, cy: 38, rx: 9, ry: 5, transform: 'rotate(-25 24 38)' }, '#7cc45a'],
    ['ellipse', { cx: 40, cy: 36, rx: 9, ry: 5, transform: 'rotate(25 40 36)' }, '#7cc45a'],
    ['rect', { x: 20, y: 52, width: 24, height: 6, rx: 3 }, '#c9b48a'],
  ],
  exercise: [
    ['rect', { x: 6, y: 50, width: 52, height: 7, rx: 3 }, '#4b6b4f'],
    ['circle', { cx: 36, cy: 12, r: 6 }, '#f2f2f0'],
    ['path', { d: 'M34 19 L28 33 L36 40 L32 50 M28 33 L20 46 M33 22 L44 28 M33 22 L22 25' }, 'none'],
    ['line', { x1: 14, y1: 6, x2: 30, y2: 30 }, 'none'],
  ],
  earth: [
    ['circle', { cx: 32, cy: 32, r: 24 }, '#2e6fb8'],
    ['path', { d: 'M18 20 C24 16 30 22 27 28 C24 33 16 30 14 27 Z M36 14 C44 16 50 24 46 28 C42 31 38 24 34 22 Z M30 40 C38 38 44 42 40 50 C36 54 28 50 28 46 Z' }, '#5fae5a'],
    ['path', { d: 'M12 36 C24 30 40 30 52 36' }, 'none'],
  ],
  sleep: [
    ['rect', { x: 18, y: 10, width: 28, height: 46, rx: 12 }, '#5b7fb5'],
    ['circle', { cx: 32, cy: 20, r: 7 }, '#f2e6d0'],
    ['path', { d: 'M46 6 A8 8 0 1 0 56 16 A6 6 0 1 1 46 6 Z' }, '#ffd34d'],
    ['line', { x1: 32, y1: 30, x2: 32, y2: 54 }, 'none'],
  ],
}

/** 線（stroke）で描く部分 */
const PLAN_STROKE: Partial<Record<PlanCard, string>> = { exercise: '#f2f2f0', earth: 'rgba(255,255,255,0.4)', sleep: '#9fb6d8' }

export function PlanIcon({ card }: { card: PlanCard }) {
  const stroke = PLAN_STROKE[card]
  return (
    <svg viewBox="0 0 64 64" className="iss-plan-icon" aria-hidden>
      {PLAN_ICONS[card].map(([tag, a, fill], i) => draw(tag, a, fill, i, stroke, card === 'exercise' && tag === 'line' ? '#a8c8a8' : undefined))}
    </svg>
  )
}

export function draw(tag: Part[0], a: Part[1], fill: string, key: number, stroke?: string, strokeOverride?: string): ReactElement {
  const props: Record<string, string | number> = { ...a, key, fill }
  if (fill === 'none') {
    props.stroke = strokeOverride ?? stroke ?? '#fff'
    props.strokeWidth = 4
    props.strokeLinecap = 'round'
    props.strokeLinejoin = 'round'
  }
  if (tag === 'rect') return <rect {...props} />
  if (tag === 'circle') return <circle {...props} />
  if (tag === 'ellipse') return <ellipse {...props} />
  if (tag === 'line') return <line {...props} />
  return <path {...props} />
}
