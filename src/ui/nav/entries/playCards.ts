import { registerNav, useNavContext } from '../registry'
import { ui } from '../../../i18n'
import { closeEclipses } from '../../../state/eclipse'
import { openProbes, playProbe, useProbes } from '../../../state/probes'
import { useStore } from '../../../state/store'
import { flightControl } from '../../../state/flight'
import { startLanding } from '../../../state/landing'
import { campaignLocked, useCampaign } from '../../../state/campaign'
import { openEarthTown, useEarthTown } from '../../../state/earthTown'
import { openIss, useIss } from '../../../state/iss'
import { issSlot } from '../../../state/saves/iss'

// 「遊ぶ」タブの絵のカードだけにある入口（ほかの入口は、もとからある登録にカードを足した）

/** 歴史の偉業：探査機の旅を、その探査機から始める（「学ぶ」の「探査機の旅」と同じ画面） */
function probeCard(id: 'voyager2' | 'hayabusa2', order: number) {
  registerNav({
    id: `probe-${id}`,
    tab: 'play',
    order,
    world: 'real',
    className: 'probe-start',
    label: () => ui().probes[id].name,
    card: {
      shelf: 'feats',
      image: `play-cards/${id}.webp`,
      title: () => ui().playCards.cards[id].title,
      desc: () => ui().playCards.cards[id].desc,
    },
    use: () => ({ on: useProbes((p) => p.open && p.probeId === id), disabled: useNavContext().busy }),
    run: () => {
      closeEclipses()
      openProbes()
      playProbe(id)
    },
  })
}
probeCard('voyager2', 16)
probeCard('hayabusa2', 17)

/** 自由に遊ぶ：火星へ飛んで、そのまま着陸する（地表まで 4 段かかっていたのを 1 回で） */
registerNav({
  id: 'land-mars',
  tab: 'play',
  order: 30,
  className: 'land-mars-start',
  label: () => ui().playCards.cards.landMars.title,
  card: {
    shelf: 'free',
    image: 'play-cards/mars.webp',
    title: () => ui().playCards.cards.landMars.title,
    desc: () => ui().playCards.cards.landMars.desc,
  },
  use: () => {
    const { busy, flight } = useNavContext()
    // キャンペーンでまだ開いていないときは押せない（useCampaign を読んで、開いたら押せるように描き直す）
    useCampaign((c) => c.stage + (c.active ? 100 : 0))
    return { disabled: busy || !flight || campaignLocked('mars') }
  },
  run: () => {
    closeEclipses()
    const s = useStore.getState()
    s.setTarget('mars')
    s.setAutopilot(false)
    // 船を火星の前へ移してから（離陸したとき火星のそばにいるように）、暗転して地表へ
    flightControl.jumpTo = 'mars'
    flightControl.jumps++
    startLanding('mars')
  },
})

/** 物語：地球の町（コーラルポイント）から始める。博物館 → 旅 → 星 → 自分の船で宇宙へ、の入口（2026-12-05 段階 5） */
registerNav({
  id: 'earth-town',
  tab: 'play',
  order: 5,
  world: 'real',
  className: 'earth-town-start',
  label: () => ui().playCards.cards.earthTown.title,
  card: {
    shelf: 'story',
    image: 'play-cards/earth-town.webp',
    title: () => ui().playCards.cards.earthTown.title,
    desc: () => ui().playCards.cards.earthTown.desc,
  },
  use: () => ({ on: useEarthTown((e) => e.phase !== 'none'), disabled: useNavContext().busy }),
  run: () => {
    closeEclipses()
    const s = useStore.getState()
    if (s.mode === 'map') s.setMode('flight')
    openEarthTown('street')
  },
})

/** 歴史の偉業：宇宙ステーション（ISS）の一日。実験棟デスティニーから入り、12 の部屋を浮かんでくらす（2026-12-06 本番へ） */
registerNav({
  id: 'iss',
  tab: 'play',
  order: 18,
  world: 'real',
  className: 'iss-start',
  label: () => ui().playCards.cards.iss.title,
  card: {
    shelf: 'feats',
    image: 'play-cards/iss.webp',
    title: () => ui().playCards.cards.iss.title,
    desc: () => ui().playCards.cards.iss.desc,
    tried: () => issSlot.load().visited.length > 0,
  },
  use: () => {
    const { busy } = useNavContext()
    const mode = useStore((s) => s.mode)
    return { on: useIss((s) => s.phase !== 'none'), disabled: busy || (mode !== 'flight' && mode !== 'map') }
  },
  run: () => {
    closeEclipses()
    const s = useStore.getState()
    if (s.mode === 'map') s.setMode('flight')
    openIss('us_lab')
  },
})
