import type { Translation } from './translation'
import type { earthTownJa } from './earthTown.ja'

// Earth town (components/earth/), English. Sample URL ?earth=sample. Rina is this app's own character.

export const earthTownEn: Translation<typeof earthTownJa> = {
  enter: '🏛 Earth town (sample)',
  enterTip: 'Walk a town on Earth today and visit the Museum of Space',
  loading: 'To the Earth town…',
  town: 'Earth town',
  area: { street: 'Street', museum: 'Museum of Space' },
  back: 'To space',
  backTip: 'Leave the town for free flight',
  peopleLoading: 'Waiting for the townspeople…',
  arrived: 'Welcome to the Earth town. The big building ahead is the Museum of Space',
  hint: {
    pc: 'WASD walk · Shift run · Space jump · Click, then mouse to look · E talk / look',
    touch: 'Left stick to walk · Drag the screen to look around',
  },
  run: 'Run',
  jump: 'Jump',
  talk: '💬 Talk to Rina',
  look: '👀 Look at the exhibit',
  museumName: 'Museum of Space',
  museumSub: 'MUSEUM OF SPACE',
  guide: {
    name: 'Rina, the curator',
    lines: [
      "Hello! Welcome to the Museum of Space. I'm Rina, the curator.",
      'People have looked up at the sky for a very long time. Long ago they set up stones to see where the Sun rose, and knew the seasons.',
      'Then, a little over 60 years ago, people finally went into space. What you see here are records of those real journeys.',
      'Walk up to an exhibit and you can step into that moment: Apollo 17 to the Moon, the Shuttle that fixed Hubble, and life on the ISS. Where will you start?',
    ],
    again: ['Welcome back! How was it?', "There are more journeys in the other exhibits. Go and have a look."],
    next: 'Next',
    done: 'OK',
  },
  exhibit: {
    apollo17: {
      title: 'Apollo 17',
      year: '1972 · The last journey to the Moon',
      text: ['Launched on a Saturn V, it stayed on the Moon for 3 days', 'and drove 35 km on the lunar rover.', 'Live it again, from the launch pad at dusk.'],
    },
    shuttle: {
      title: 'Space Shuttle',
      year: "1993 · Fix Hubble (STS-61)",
      text: ['A spacecraft that could fly again and again', "flew up to fix the Hubble telescope's eyesight.", 'Climb aboard on the pad at night.'],
    },
    iss: {
      title: 'International Space Station',
      year: 'Since 2000 · Living in space',
      text: ['A home 400 km up that goes around Earth every 90 minutes.', '15 countries built it together, and people have lived there ever since.', 'Eat space food and spend a day on board.'],
    },
    go: 'Step into this moment',
    close: 'Close',
  },
  timelineTitle: "Humanity's journey into space",
  timeline: [
    '1957  The first satellite goes around Earth',
    '1961  The first person goes into space',
    '1969  People stand on the Moon for the first time',
    '1972  Apollo 17, the last trip to the Moon',
    '1981  The Space Shuttle flies for the first time',
    '1990  The Hubble Space Telescope goes up',
    '1998  Building the ISS begins',
    '2000  People start living on the ISS',
  ],
  launchNote: 'A rocket just launched from the distant pad!',
}
