import type { Translation } from './translation'
import type { islandJa } from './island.ja'

// Island town (components/island/), English. Sample URL ?island=sample. A fictional, unnamed island.

export const islandEn: Translation<typeof islandJa> = {
  enter: '🏝 Island town (sample)',
  enterTip: 'See the lighthouse, town and park of an island with a launch site (look prototype)',
  title: 'Island town (prototype)',
  cuts: { lighthouse: 'Lighthouse road', bay: 'Bay and launch site', town: 'Town hill road', park: 'Park and museum' },
  hint: 'Drag to look around · buttons change the place',
  leave: 'Back to space',
}
