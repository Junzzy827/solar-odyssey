// 地球の町（components/earth/）の文言（日本語）。試しの URL（?earth=sample）。
// 案内役のリナはこのアプリのオリジナルの人物（実在の人ではない）

export const earthTownJa = {
  enter: '🏛 地球の町へ（試し）',
  enterTip: '今の地球の町を歩いて、宇宙の博物館へ',
  loading: '地球の町へ…',
  // 舞台：フロリダの海辺の町（架空の町コーラルポイント。近くに発射場がある）
  town: 'コーラルポイント',
  area: { beach: '海辺', street: '通り', museum: '宇宙の博物館', garden: 'ロケットの庭', observatory: '天文台', oldRoom: '宇宙の博物館・昔の天文台', future: '宇宙の博物館・未来のコーナー' },
  /** 未来のコーナーの模型の前：この船に乗って宇宙へ */
  flyShip: (name: string) => `🚀 ${name}で宇宙へ`,
  flyShipTip: 'この船の VR 搭乗券をもらって、VR で宇宙へ飛び立ちます',
  /** おかえり（段階 4）：宇宙から町へ帰る */
  home: {
    back: '🥽 ゴーグルを外して町へ',
    backTip: '「きみの航海」の VR を終えて、博物館の未来のコーナーへもどります',
    coming: 'きみのカプセルが、パラシュートで帰ってくる',
    landed: 'おかえり！',
    note: 'コーラルポイントのみんなが、きみの帰りを待っていた！',
    /** {places} は行ってきた所の名前に置きかえる */
    kid: ['おかえり！ パラシュートで降りてくるの、ここから見えたよ！', '{places}にも行ったの!? いいなあ、こんどはいっしょに行こうね。'],
    kidNone: ['おかえり！ パラシュートで降りてくるの、ここから見えたよ！', '宇宙って、どんな感じだった？ こんど、くわしく教えてね。'],
    guide: ['おかえりなさい、宇宙飛行士さん！ 町のみんなで見ていたのよ。', '{places}まで行ってきたのね。手帳の「星さがし」から、またいつでも出発できるわ。'],
    guideNone: ['おかえりなさい、宇宙飛行士さん！ 町のみんなで見ていたのよ。', 'こんどは天文台で見つけた星へ、行ってみたらどうかしら。'],
    /** 行ってきた所をつなぐ（2 つ以上のとき） */
    and: 'や',
  },
  /** 旅立ちの場面（搭乗券 → 発射台 → 宇宙へ） */
  /** 打ち上げの日（物語の終わり）。lines の who：me（主人公）・partner（相棒）。{me}・{partner} は名前に置きかえる */
  show: {
    title: '3 日後',
    sub: '打ち上げの日 · 招待席',
    count: '打ち上げまで',
    liftoff: '打ち上げから',
    skip: 'とばす ▶',
    lines: [
      { who: 'partner', text: 'いちばん前の席だよ、{me}！ いよいよだね……！' },
      { who: 'me', text: 'すごい……！ 夜が、昼みたいに明るい！' },
      { who: 'partner', text: 'いつか、いっしょに宇宙へ行こうね。' },
      { who: 'guide', text: 'ふたりとも、こっちを向いて！ 記念写真よ。' },
    ],
    /** 記念写真の下の字。{me}・{partner} は名前に置きかえる */
    photo: '打ち上げの日 · {me}と{partner}',
    endSub: '打ち上げウィーク · おしまい',
    end: 'おわり',
    endText: '{me}と{partner}の打ち上げウィークは、これでおしまい。町はこれからも自由に歩けるよ。宇宙へ出るなら、博物館の VR や、宇宙の自由探検で。',
    walk: '町を歩く',
    space: '🚀 宇宙の自由探検へ',
    more: '🎮 ほかの冒険をさがす',
  },
  depart: {
    pass: 'BOARDING PASS',
    passSub: 'VR 搭乗券',
    passenger: '乗る人',
    you: 'きみ',
    ship: '船',
    from: '出発',
    fromName: '博物館 · 未来のコーナー',
    to: '行き先',
    toName: '宇宙（まずは月へ）',
    route: '行き方',
    routeName: 'VR ゴーグルで、宇宙の船へ',
    gate: 'のりば',
    gateName: 'VR',
    board: '🥽 VR で出発',
    close: 'やめる',
    /** {ship} は船の名前に置きかえる */
    count: '打ち上げまで',
    wave: '町のみんなが見送っている',
    liftoff: 'きみを乗せたロケットが、飛び立った！',
    /** {ship} は船の名前に置きかえる */
    orbit: '空の上の軌道で、{ship}が待っている',
    skip: 'とばす ▶',
    toast: '軌道で{ship}に乗りかえた！ 最初の行き先は月です',
  },
  saveName: '地球の町',
  back: '宇宙へ',
  backTip: '町を出て、宇宙の自由探索へ',
  peopleLoading: '町の人が来るのを待っています…',
  arrived: 'フロリダの海辺の町、コーラルポイントに着きました。正面の大きな建物が「宇宙の博物館」です',
  hint: {
    pc: 'WASD 歩く · Shift 走る · R キックボード · スペース ジャンプ · クリックしてマウスで見回す · E 話す・見る · F さわる',
    touch: '左のスティックで歩く · 画面をなぞって見回す',
  },
  run: '走る',
  jump: 'ジャンプ',
  ride: '🛴 乗る',
  rideOff: '🛴 降りる',
  talk: '💬 リナと話す',
  talkKid: '💬 話す',
  talkAstro: '💬 ハルと話す',
  hero: { title: 'だれで冒険する？', sub: 'あとから変えられます', change: '主人公' },
  count: { soon: '打ち上げ', ignite: '点火', liftoff: '発射' },
  goal: { garden: 'ロケットの庭', guide: '入口のブースのリナ', case: 'きみの展示ケース', observatory: '天文台', future: '未来のコーナー', apollo17: 'アポロ17号の展示', shuttle: 'シャトルの展示', iss: 'ISS の展示', rover: '探査車のコーナー', planets: '太陽系の部屋', 'chest-tower': '宝箱（給水塔の足もと）', 'chest-lifeguard': '宝箱（海辺の見張り台）', 'chest-garden': '宝箱（ロケットの庭）', 'chest-observatory': '宝箱（天文台の前）', chart: '古い天文台の星図' },
  /** 今日の冒険（5 つ。この順に案内する） */
  quest: {
    title: '今日の冒険',
    garden: 'ロケットの庭で、本物の大きさを見る',
    passport: 'リナから宇宙飛行士手帳をもらう',
    trip: '展示から、旅を 1 つやりとげる',
    star: '天文台の望遠鏡で、星を 1 つ見つける',
    voyage: '未来のコーナーで船をえらび、宇宙へ飛び立つ',
    all: 'ぜんぶできた！ きみはもう宇宙飛行士',
    /** {n} は数字に置きかえる */
    count: '{n} / 5',
  },
  gardenArrived: 'ロケットの庭に着いた！ どれも本物と同じ大きさです',
  /** {n} は数字に置きかえる */
  times: 'きみの {n} 倍',
  rocket: {
    early: { name: 'スプートニクのロケット', year: '1957年 · はじめての人工衛星を上げた', fact: 'ここから宇宙の時代が始まりました。' },
    shuttle: { name: 'スペースシャトル', year: '1981〜2011年 · くり返し使える宇宙船', fact: '135 回飛んで、ハッブルや ISS を運びました。' },
    saturn: { name: 'サターンV', year: '1967〜1973年 · 人を月へ運んだ', fact: '今でも、人を月へ運んだただ一つのロケットです。' },
    reuse: { name: '再使用ロケット', year: '今 · 飛んで、もどって、また飛ぶ', fact: '1 段目が自分で着陸して、何度も使われます。' },
  },
  /** 道中の小さな発見（ミニロケット）と記念写真。{n} は見つけた数 */
  finds: {
    title: '見つけたミニロケット',
    tip: '町と博物館のどこかに、かくれているよ',
    all: 'ぜんぶ見つけた！',
    found: 'ミニロケットを見つけた！（{n}/6） ラリーカードに並んだよ',
    foundAll: 'ミニロケットを 6 つぜんぶ見つけた！',
    photo: '打ち上げの日の記念写真',
  },
  kid: {
    name: '近所の子',
    call: '「おーい、こっちこっち！」',
    lines: ['見た？ いまの打ち上げ！ 地面がびりびりしたね。', '博物館のうらの「ロケットの庭」に行ってみて。本物と同じ大きさのロケットが立ってるんだ。', '博物館の右の小道から入れるよ。キックボードなら、すぐだよ！'],
    after: ['庭のロケット、見た？ サターンV は首がいたくなるくらい大きいよね。', 'いつか、あれに乗って宇宙へ行きたいな。'],
    proud: ['えっ、宇宙へ行ってきたの!? すごい！', 'ラリーカード、見せて見せて！ いつか、いっしょに行きたいな。'],
  },
  look: '👀 展示を見る',
  touchBtn: '✋ さわる',
  /** さわるたびに出る一言（展示ごと、順に） */
  touch: {
    apollo17: ['上の段が飛び立った！ 下の段は発射台として月に残りました。今もそこにあります。'],
    shuttle: ['ロボットアームが動いた！ 長さ 15 m。この腕でハッブルをつかまえました。'],
    iss: ['デスティニー（実験の部屋）：重さのない所で、実験をします。', 'ズヴェズダ（くらしの部屋）：食べて、ねむる所です。', 'ハーモニー（つなぎ目の部屋）：宇宙船がここにつながります。', 'ザーリャ：1998 年、いちばん最初に打ち上げられた部屋です。'],
  },
  passport: {
    open: '📖 手帳',
    title: '宇宙飛行士手帳',
    sub: '旅をやりとげると、スタンプが押されます',
    gift: 'ラリーカードをもらった！',
    giftSub: '博物館の VR を体験して、6 つの問いを解こう。VR をクリアするとスタンプがふえます',
    ok: 'やった！',
    close: 'とじる',
    name: { apollo17: 'アポロ17号', shuttle: 'シャトル', iss: 'ISS' },
    hint: { apollo17: '地球を回る軌道に乗る', shuttle: 'シャトルで宇宙に着く', iss: 'ISS の倉庫「レオナルド」で、もぞもぞ動く袋を開ける' },
    /** {n} は数字に置きかえる */
    count: 'スタンプ {n} / 3',
    all: '3 つの旅を、ぜんぶやりとげた！',
  },
  celebrate: {
    title: 'VR 体験クリア！',
    sub: 'ラリーカードの問いが、解けるようになった',
    /** {item} は持ち帰った物の名前に置きかえる */
    caseNew: '「{item}」が、きみの展示ケースにならびました',
  },
  /** {hint} はスタンプの条件に置きかえる */
  notYet: 'VR クリアまで、あと少し：{hint}',
  case: {
    title: 'きみの展示ケース',
    item: { apollo17: '月の石', shuttle: 'ハッブルの写真', iss: '宇宙食' },
    none: '旅から帰ると、持ち帰った物がここにならびます',
    /** {n} は数字に置きかえる */
    have: '持ち帰った物：{n} / 3',
  },
  // 天文学者のハルも、このアプリのオリジナルの人物
  astro: {
    name: '天文学者のハル',
    lines: [
      'やあ、いらっしゃい。ぼくは天文学者のハル。この天文台で、毎晩、星を見ているんだ。',
      '宇宙へ行く前に、まず自分の目で見てごらん。月も、木星も、土星も、この町から見えるんだよ。',
      'そこの望遠鏡を使っていいよ。夜まで待って、3 つの星をさがしてみよう。まずは、いちばん明るい月からだ。',
    ],
    again: 'やあ、また来たね。今夜も、よく晴れているよ。',
    /** {n} は数字に置きかえる */
    some: '{n} つ見つけたね。その調子！',
    hint: {
      moon: 'まずは月から。いちばん大きくて明るいから、すぐ見つかるよ。',
      jupiter: '次は木星。月の左上の高い所で、いちばん明るく光っている星だよ。',
      saturn: 'さいごは土星。月の右下の低い所で、少し黄色く光っているよ。',
    },
    all: ['3 つとも見つけたね！ 400 年前、ガリレオも望遠鏡で同じものを見て、世界の見方が変わったんだ。', '見つけた星には、宇宙船で本当に行ける。手帳の「星さがし」から、いつでも出発できるよ。'],
  },
  scope: {
    use: '🔭 望遠鏡をのぞく',
    useDay: '🔭 夜まで待って、のぞく',
    title: '星さがし',
    hintPc: 'クリックしてからマウス（または矢印キー）で望遠鏡を動かす · 星をまん中の輪に入れて、少し待つ',
    hintTouch: '画面をなぞって望遠鏡を動かす · 星をまん中の輪に入れて、少し待つ',
    leave: '望遠鏡からはなれる',
    found: '見つけた！',
    more: 'ほかの星をさがす',
    go: '🚀 宇宙船で行ってみる',
    /** {name} は天体の名前に置きかえる */
    goNote: '町を出て、宇宙の自由探検へ。{name}が行き先になります',
    morning: '☀ 朝にする',
    toNight: '夜になるのを待っています…',
    toDay: '朝になるのを待っています…',
    allFound: '3 つとも見つけた！ ハルに知らせよう',
    /** {n} は数字に置きかえる */
    count: '星さがし {n} / 3',
    passportHint: '天文台の望遠鏡で見つけると、宇宙船で行けるようになります',
    passportGo: '見つけた星をおすと、宇宙船で出発します',
    body: {
      moon: { name: '月', facts: ['地球からおよそ 38 万 km。光でも 1.3 秒かかります。', '暗い所は「海」。大昔に溶岩が広がったあとです。アポロ17号は、そのふちに降りました。'] },
      jupiter: { name: '木星', facts: ['太陽系でいちばん大きい惑星。地球が 11 個ならぶ太さです。', 'そばの 4 つの点は、ガリレオが見つけた月。見るたびに、ならび方が変わります。'] },
      saturn: { name: '土星', facts: ['輪は、氷のつぶの集まり。はばは地球が 20 個ならぶほど広いのに、厚さは数十 m ほどです。', 'はじめて望遠鏡で見たガリレオは、「土星には耳がある」と思いました。'] },
    },
  },
  // 町の中の看板・展示の札（3D の絵）。舞台はフロリダの海辺の町（架空の町コーラルポイント）なので、
  // どの言語でも英語のまま（junji 2026-11-30：博物館の展示がカタカナなのは違和感）
  world: {
    /** VR コーナーの説明の札と、VR ゴーグルの台の札 */
    vrCorner: { rover: ['EUROPA ROVER · VR', 'Drive on the ice of Jupiter\'s moon'] as [string, string], planets: ['THE SOLAR SYSTEM · VR', 'Planets side by side, true to size'] as [string, string] },
    vrStand: 'VR',
    /** 打ち上げウィークの、街灯の柱の旗（2 種類） */
    launchWeek: [
      ['LAUNCH WEEK', 'CORAL POINT'],
      ['PAD 7', 'LIFTOFF IN 3 DAYS'],
    ] as [string, string][],
    booth: { title: 'SPACE VR RALLY', sub: 'LAUNCH WEEK · MUSEUM OF SPACE FLIGHT', reception: 'RECEPTION', board: 'FINISHERS', boardSub: 'FIRST 5 JOIN THE AWARD CEREMONY' },
    museumName: 'MUSEUM OF SPACE FLIGHT',
    museumSub: 'CORAL POINT · FLORIDA',
    timelineTitle: 'OUR JOURNEY TO SPACE',
    timeline: [
      '1957   First satellite circles the Earth',
      '1961   First human in space',
      '1969   First footsteps on the Moon',
      '1972   Apollo 17, the last voyage to the Moon',
      '1981   First Space Shuttle flight',
      '1990   Hubble Space Telescope launched',
      '1998   Building of the ISS begins',
      '2000   People begin living on the ISS',
    ],
    exhibit: {
      apollo17: { title: 'APOLLO 17', year: 'December 1972 · The last voyage to the Moon' },
      shuttle: { title: 'SPACE SHUTTLE', year: 'STS-61 · 1993 · Servicing Hubble' },
      iss: { title: 'INTERNATIONAL SPACE STATION', year: '2000 – today · Living in orbit' },
    },
    rocket: {
      early: { name: 'R-7 · SPUTNIK', year: '1957 · First satellite' },
      shuttle: { name: 'SPACE SHUTTLE', year: '1981 – 2011 · 135 flights' },
      saturn: { name: 'SATURN V', year: '1967 – 1973 · To the Moon' },
      reuse: { name: 'REUSABLE BOOSTER', year: 'Today · Flies, lands, flies again' },
    },
    banners: [
      ['ROCKETS', 'SINCE 1957'],
      ['THE MOON', '1969 – 1972'],
      ['PLANETS', 'ROBOT EXPLORERS'],
      ['THE STARS', 'OBSERVATORY'],
    ] as [string, string][],
    hung: {
      hubble: ['HUBBLE SPACE TELESCOPE', '1990 – today · Full-size test model, 13 m'],
      voyager: ['VOYAGER', '1977 · Now beyond the planets, still calling home'],
      hayabusa2: ['HAYABUSA2', '2014 – 2020 · Brought back pieces of asteroid Ryugu'],
      cassini: ['CASSINI', '1997 – 2017 · Thirteen years around Saturn'],
    } as Record<'hubble' | 'voyager' | 'hayabusa2' | 'cassini', [string, string]>,
    /** 昔の天文台の部屋（英語：町の中の文字） */
    oldRoom: {
      sign: 'THE OLD OBSERVATORY',
      signSub: 'A sky-watcher’s room, around 1600',
      labelTitle: 'BEFORE THE TELESCOPE',
      label1: 'Astronomers measured stars by eye with giant brass instruments,',
      label2: 'like the wall quadrant inside. In 1609 the telescope changed everything.',
      chartTitle: 'Systema Mundi Tychonicum',
    },
    /** 天文台の庭の説明板（英語：町の中の文字） */
    oldGarden: {
      sundialTitle: 'SUNDIAL',
      sundial1: 'The oldest clock: the gnomon’s shadow points to the hour.',
      sundial2: 'Sky-watchers set their days by the Sun long before clocks.',
      scopeTitle: 'THE FIRST TELESCOPES',
      scope1: 'In 1609 Galileo turned a small spyglass to the night sky',
      scope2: 'and saw moons around Jupiter and mountains on the Moon.',
      armTitle: 'ARMILLARY SPHERE',
      arm1: 'A model of the sky: rings for the horizon, the equator',
      arm2: 'and the path of the Sun, with the Earth at the centre.',
    },
    /** 未来のコーナー（英語：町の中の文字） */
    future: {
      kicker: 'NEXT',
      title: 'Your Voyage',
      sub: 'The ships of tomorrow — and the one you will fly.',
    },
    futureShips: {
      sv01: ['SOLAR VOYAGER', 'Survey vessel · 640 m · Your first ship'],
      heron: ['WHITE HERON', 'Exploration carrier · 400 m'],
      sorakaze: ['SORAKAZE', 'Light-sail courier · 150 m · Pushed by sunlight'],
      meguri: ['MEGURI', 'Ring ship · Spins to make gravity'],
      amatsu: ['AMATSUKAZE', 'Observation ship · 270 m'],
    } as Record<'sv01' | 'heron' | 'sorakaze' | 'meguri' | 'amatsu', [string, string]>,
    /** 館内の東の壁に下がる、時代の幕（英語：町の中の文字） */
    eraBanners: [
      ['APOLLO', '1961 – 1972', 'Twelve people walked on the Moon'],
      ['SPACE SHUTTLE', '1981 – 2011', 'A spaceship that flew again and again'],
      ['SPACE STATION', '2000 – today', 'People living in space, every day'],
    ] as [string, string, string][],
    welcomeHome: 'WELCOME HOME',
    welcomeHomeSub: 'CORAL POINT IS PROUD OF YOU',
    garden: 'ROCKET GARDEN',
    caseTitle: 'YOUR DISPLAY CASE',
    caseItem: { apollo17: 'Moon rock', shuttle: 'Hubble photo', iss: 'Space food' },
    obsName: 'CORAL POINT OBSERVATORY',
    obsSub: 'Open every clear night',
    welcome: 'WELCOME TO',
    town: 'CORAL POINT',
    townSub: 'FLORIDA · SPACE COAST',
    street: 'OCEAN AVE',
    lifeguard: 'LIFEGUARD',
    // 通りの古い店（12 軒）：[看板, 小さい字]
    shops: [
      ['HARDWARE', 'TOOLS · PAINT · SINCE 1926'],
      ['SODA FOUNTAIN', 'ICE CREAM · MALTS'],
      ['BAIT & TACKLE', 'LIVE SHRIMP'],
      ['BARBER SHOP', 'WALK-INS WELCOME'],
      ['GROCERY', 'FRESH CITRUS'],
      ['CORAL POINT DINER', 'OPEN 6 AM'],
      ['PHARMACY', 'PRESCRIPTIONS'],
      ['BAKERY', 'KEY LIME PIE'],
      ['SURF SHOP', 'BOARDS · WAX'],
      ['BOOKS', 'MAPS · STAR CHARTS'],
      ['CAFE', 'CUBAN COFFEE'],
      ['RADIO & TV', 'REPAIRS'],
    ],
    ghost: ['ICE COLD DRINKS', 'ROOMS · BOATS · BAIT'],
    tower: 'CORAL POINT',
    beach: 'BEACH →',
  },
  guide: {
    name: '受付のリナ',
    lines: [
      'こんにちは！ 宇宙の博物館の「打ち上げウィーク」へようこそ。わたしは受付のリナ。',
      '今週は「宇宙VRラリー」をやっているの。博物館のコーナーが、ぜんぶ VR 体験になっているのよ。',
      'VR で本物の宇宙の旅を体験すると、ラリーカードの問いの答えが分かるわ。6 つぜんぶ解けたら、ここへもどってきてね。',
      '先着 5 名は表彰式に出られるの！ となりの掲示板に、クリアした人の数が出るわ。急いでね！',
    ],
    again: [
      'おかえりなさい！ どうだった？',
      'ほかの展示にも、まだ見ていない旅があるわ。近づいてみてね。',
    ],
    gift: 'はい、ラリーカード。最初は、博物館に入ってすぐ右の「アポロ17号」がおすすめよ。',
    /** ラリーの次の一歩を教える（リナはヒントだけ） */
    hint: {
      apollo17: '「アポロ17号」の VR がまだね。博物館に入ってすぐ右の、月のジオラマよ。',
      shuttle: '次は「スペースシャトル」の VR。博物館のまん中の、大きなシャトルの前よ。',
      iss: '次は「ISS」の VR。シャトルの奥に、宇宙ステーションの部屋がならんでいるわ。',
      rover: '次は「探査車」の VR。博物館の右の壁ぎわ、氷の台の上のローバーよ。',
      planets: '次は「太陽系の部屋」の VR。博物館の左、惑星がならんだ台よ。',
      voyage: '最後は「きみの航海」。博物館の東の壁、未来のコーナーで船をえらんでね。',
      answer: 'カードに、もう答えられる問いがあるわ。「ラリーカード」を開いてみて。',
      chest: '6 つの答えがそろったのね！ カードのいちばん下に、宝箱のありかが出ているはずよ。',
      chart: '宝箱のカギを見つけたのね！ 博物館の古い天文台の塔、机の上の星図の前で、合言葉を言ってみて。',
    },
    finish: ['えっ、星図の合言葉まで解いたの!? カードを見せて。', '……ぜんぶ正解！ ちょうど 5 人目よ。表彰式をはじめるわ！'],
    after: ['表彰式、おめでとう！ きみはもう、この町の自慢の宇宙飛行士よ。', '天文台では、天文学者のハルが星さがしを手伝ってくれるわ。見つけた星へは、カードの「星さがし」から飛んでいけるの。'],
    back: {
      apollo17: ['おかえりなさい！ 月への旅、やりとげたわね。', '持ち帰った月の石を、奥の「きみの展示ケース」にかざっておいたわ。見てきてね。'],
      shuttle: ['おかえりなさい！ シャトルで宇宙まで行ってきたのね。', 'ハッブルがとった写真を、奥の「きみの展示ケース」にかざっておいたわ。'],
      iss: ['おかえりなさい！ 宇宙でのくらしは、どうだった？', 'おみやげの宇宙食を、奥の「きみの展示ケース」にかざっておいたわ。'],
    },
    /** {next} は展示の名前に置きかえる */
    more: 'まだスタンプのない旅があるわ。次は「{next}」はどう？',
    voyage: ['旅もして、星も見つけたのね。もう、じゅんびはできたみたい。', '東の壁の「未来のコーナー」で、船をえらんでね。VR ゴーグルで、宇宙の船に乗れるわ。'],
    obs: 'そうそう、通りを東へずっと行くと天文台があるの。天文学者のハルが、望遠鏡をのぞかせてくれるわ。',
    all: ['3 つの旅を、ぜんぶやりとげたのね。りっぱな宇宙飛行士よ！', 'ロケットの庭に、きみの旗が立っているわ。見てきてね。'],
    next: '次へ',
    done: 'わかった',
  },
  exhibit: {
    apollo17: {
      title: 'アポロ17号',
      year: '1972年 · 月へ行った最後の旅',
      text: ['サターンV で打ち上げ、月に 3 日間とどまって、', '月面車で 35 km 走りました。', '真夜中の発射台から、この旅を追体験しよう。'],
    },
    shuttle: {
      title: 'スペースシャトル',
      year: '1993年 · ハッブルを直せ（STS-61）',
      text: ['くり返し使える宇宙船で打ち上げ、', '宇宙望遠鏡ハッブルの「目」を直した飛行です。', '夜の発射台から乗りこもう。'],
    },
    iss: {
      title: '国際宇宙ステーション',
      year: '2000年から今まで · 宇宙でくらす',
      text: ['地上 400 km を 90 分で 1 周する家。', '15 の国が力を合わせて作り、ずっと人が住んでいます。', '宇宙食を食べて、ここの 1 日を過ごそう。'],
    },
    rover: {
      title: '探査車 ORV-7',
      year: '木星の月・エウロパ · 氷の上を走る',
      text: ['エウロパは、全体が氷におおわれた木星の月。', '無人のローバーで、氷の原のコースを走ろう。', '光の門をくぐって、ゴールをめざせ！'],
    },
    planets: {
      title: '太陽系の部屋',
      year: '大きさくらべ · 惑星をならべてみよう',
      text: ['いちばん大きな惑星と、地球をならべると？', '本当の大きさのちがいを、目で見てみよう。'],
    },
    go: 'VR で体験する',
    close: 'とじる',
  },
  /** 相棒（段階 2）：選ばなかったほうの主人公。名前は主人公の番号の順（0：女の子、1：男の子。junji 2026-12-05） */
  partner: {
    names: ['ミア', 'カイ'],
    /** {name} は相棒の名前に置きかえる */
    talk: '💬 {name}と話す',
    card: ['受付は、博物館の入口の右だよ。リナさんにラリーカードをもらおう！'],
    play: {
      apollo17: ['アポロ17号の VR、行ってみよう！ 月まで行けるんだって。'],
      shuttle: ['つぎはシャトル！ 宇宙でハッブル望遠鏡を直すんだって。'],
      iss: ['ISS の VR だって。宇宙でくらすって、どんな感じかな。', 'ねえ、ISS のどこかに、何かかくれてるってうわさだよ。'],
      rover: ['探査車の VR だって！ 氷の星を、ローバーで走れるんだよ。'],
      planets: ['太陽系の部屋だ。惑星って、どのくらい大きさがちがうのかな。'],
      voyage: ['最後は「きみの航海」！ 未来のコーナーで、乗りたい船をえらぶんだよ。'],
    },
    answer: ['カード見せて！ その問い、もう分かるんじゃない？'],
    chest: ['答えがそろった！ カードの下に、宝箱のありかが出てるよ！ 行ってみよう！'],
    chart: ['カギのなぞなぞ、いっしょに解こう！ 答えの星を順にならべるんだって。天文台の塔の星図へ！'],
    finish: ['星図が光ったね！ 急いで受付へ！ 5 人目に間に合うよ！'],
    done: ['表彰式、すごかったね！', '打ち上げの日が、もっと楽しみになったね。'],
  },
  /** 冒頭の場面（段階 2）：2 人で、遠くの発射台のロケットを見る。who：partner（相棒）・me（主人公） */
  intro: {
    tag: '第 7 発射台 · 打ち上げまで あと 3 日',
    next: '次へ',
    skip: 'とばす ▶',
    lines: [
      { who: 'partner', text: '見て！ 第 7 発射台に、もうロケットが立ってる！' },
      { who: 'me', text: 'ほんとだ……いよいよだね。' },
      { who: 'partner', text: '打ち上げまで、あと 3 日。博物館では「打ち上げウィーク」をやってるんだって。' },
      { who: 'partner', text: '宇宙VRラリー、いっしょに出ようよ！ 先着 5 名は、表彰式に出られるんだって！' },
      { who: 'me', text: 'よし、行こう！ まずは入口の受付だね。' },
    ],
  },
  /** 宇宙VRラリー（段階 1）。問いは、VR を体験すれば 10 才の子が分かるもの */
  rally: {
    title: '宇宙VRラリー',
    open: '📋 ラリーカード',
    sub: 'VR を体験して、問いを解こう',
    /** {n} は数字に置きかえる */
    count: '{n} / 6',
    q: {
      apollo17: { where: 'アポロ17号の VR', q: 'アポロ17号の宇宙飛行士を、月へ運んだロケットは？', choices: ['スペースシャトル', 'サターンV', 'スプートニクのロケット'], hint: '真夜中の発射台から打ち上がったとき、画面の字に名前が出ていたよ。白くて大きな 3 段のロケット。' },
      shuttle: { where: 'スペースシャトルの VR', q: 'ハッブル宇宙望遠鏡が回っているのは、地上からどのくらいの高さ？', choices: ['約 59 km', '約 5900 km', '約 590 km'], hint: 'シャトルが軌道に着いて船の中に入ると、左上の「STS-61」の横に高さが出ていたよ。' },
      iss: { where: 'ISS の VR', q: 'ISS のどこかに、ジョークでかくれている動物がいるよ。それは何？', choices: ['ゴリラ', 'ペンギン', 'パンダ'], hint: '「レオナルド（荷物の倉庫）」で、もぞもぞ動く大きな袋を開けてみて。' },
      rover: { where: '探査車の VR', q: 'エウロパの氷の下にあると考えられているものは？', choices: ['溶岩の川', '大きな水の海', '砂の砂漠'], hint: 'エウロパに着いたとき、画面に出ていたよ。生き物がいるかもしれない、と言われている理由。' },
      planets: { where: '太陽系の部屋の VR', q: '太陽系でいちばん大きな惑星・木星。地球はおよそ何個入る？', choices: ['13 個', '130 個', '1,300 個'], hint: '太陽系の部屋の VR で、木星と地球をならべたときに出ていたよ。思ったより、ずっと多い。' },
      voyage: { where: '「きみの航海」の VR', q: '「きみの航海」の VR で宇宙に出たとき、最初の行き先は？', choices: ['火星', '月', '土星'], hint: '宇宙に出たとき、画面に行き先が出ていたよ。地球からいちばん近い星。' },
    },
    ok2: '正解',
    solved: '解いた数',
    vrMarks: 'VR クリアの印',
    locked: 'VR で体験すると分かる',
    answer: '✏️ 答える',
    right: '正解！ カードに書いたよ',
    /** 問いのカードの、相棒のひとこと。say の {guess} は相棒の予想（えらぶ言葉）に置きかえる。{me} は主人公の名前。
     *  シャトルと太陽系の部屋は、相棒がまちがえる（自信のない言い方） */
    buddy: {
      say: {
        apollo17: 'あの白くて大きいロケット、かっこよかった！ 画面に名前が出てたよね。「{guess}」で、まちがいないよ！',
        shuttle: 'ハッブルって、けっこう低い所を回ってるんだね。ええと……「{guess}」だったかな？ 自信ないけど……。',
        iss: 'あはは、袋からあんなのが出てくるなんて！ 答えは、ぜったい「{guess}」！',
        rover: '氷の下のこと、着いたときに出てたよ。「{guess}」だと思う！',
        planets: '木星、ほんとに大きかった……。地球は「{guess}」くらい入る、だったっけ？ うーん、どうだったかな。',
        voyage: '宇宙に出たとき、行き先が出てたね。地球のすぐとなり。「{guess}」でしょ！',
      },
      right: 'やった、正解！ {me}、ハイタッチ！',
      rightFixed: 'さすが {me}！ まちがえてたのは、こっちだった。よく見てたね！',
      wrong: 'あれ、ちがった？ たしか……',
    },
    wrong: 'ちがうみたい…',
    ok: 'つぎへ',
    later: 'あとで',
    finish: 'ラリー完了！ 入口のブースのリナに見せよう',
    toTreasure: '6 問ぜんぶ解けた！ 下の「宝のありか」へ行ってみよう',
    /** 宝箱（段階 3b）：場所は遊ぶたびに変わる */
    chest: {
      title: '宝のありか',
      lead: '6 つの答えがそろった！ 宝箱は、ここにある：',
      where: {
        tower: '町でいちばん高い、水のタンクの足もと',
        lifeguard: '海辺の、見張り台の下',
        garden: 'ロケットの庭の、入口を入ってすぐ',
        observatory: '通りの東のはし、天文台のドームの前',
      },
      chip: '宝箱をさがそう',
      open: '🗝 宝箱を開ける',
      locked: '6 つの問いがそろうと、宝のありかが分かる',
    },
    /** 宝箱のカギ：星図の合言葉のなぞなぞ */
    key: {
      title: '星図のカギ',
      sub: '古い天文台の塔の星図の前で、なぞなぞの答えの星を、①から順にならべよう',
      lines: ['① アポロ17号の宇宙飛行士が行った星', '② エウロパが回っている、いちばん大きな惑星', '③ ハッブル望遠鏡と ISS が回っている星', '④ 太陽系の部屋で、輪をつけていた星'],
      ok: 'カードにしまう',
      open: '🗝 カギを見る',
    },
    /** 星図の合言葉 */
    chart: {
      title: '星図の合言葉',
      sub: 'カギのなぞなぞの答えの星を、①から順にえらぼう',
      chip: '天文台の塔の星図で、合言葉を言おう',
      open: '📜 星図に合言葉を言う',
      clear: 'けす',
      say: '合言葉を言う',
      wrong: '星図は、だまったまま……。カギのなぞなぞを、もう一度読んでみよう。',
      right: '星図が光った！ 合言葉は正しい！',
      ok: '受付のリナへ',
      later: 'あとで',
      done: '星図の合言葉：言えた',
      names: { mercury: '水星', venus: '金星', earth: '地球', moon: '月', mars: '火星', jupiter: '木星', saturn: '土星' },
    },
    done: 'クリア！ 表彰式に出た',
    next: { card: '入口のブースで、カードをもらおう', answer: '答えられる問いがある！', finish: '入口のブースのリナへ' },
    /** {where} は VR の名前に置きかえる */
    play: '次：{where}',
    goggles: { on: 'VR ゴーグル、オン', off: 'VR ゴーグルを外した' },
    /** VR コーナーの中で出す説明（問いの答えになる）と、まだ体験したことにならなかったとき */
    vr: {
      europa: 'エウロパの厚い氷の下には、地球の海を全部合わせたより多い水の海があると考えられています。生き物がいるかもしれない場所です。',
      planets: '木星は太陽系でいちばん大きな惑星。地球が 1,300 個以上入る大きさです。',
      notYet: { rover: 'エウロパに着く前に、VR が終わってしまった。もう一度やってみよう！', planets: 'もう少し、ゆっくり見てみよう。惑星にさわると、大きく見られるよ。' },
      /** VR のあいだの印・読みこみ・クリア（{where} は VR の名前に置きかえる） */
      inVr: 'VR · {where}',
      voyage: 'VR · きみの航海',
      loading: 'VR を読みこんでいます…',
      stuck: '町へもどる',
      clear: 'VR クリア！ ラリーカードの問いが解けるよ',
      off: '🥽 ゴーグルを外して町へ',
    },
    award: {
      title: '表彰式',
      sub: '宇宙VRラリー · 打ち上げウィーク',
      text: '{me}と{partner}は、先着 5 名の 5 人目！ 6 つの VR を体験して、宝箱を見つけ、星図の合言葉まで解きました。',
      prize: '記念の金メダル',
      seats: '打ち上げの日の、いちばん前の見学席に招待',
      seat: '5 人目',
      ok: 'ありがとう！',
      /** はじめて閉じるとき（そのまま 3 日後の打ち上げの日へ） */
      next: '3 日後、打ち上げの日へ ▶',
    },
    /** 表彰式の場面（段階 3c）。who：guide（リナ）・me（主人公）・partner（相棒）。{me}・{partner} は名前に置きかえる。
     *  4 行目（3）でメダルがかかる。最後の行のあと、表彰のカード */
    cere: {
      tag: 'LAUNCH WEEK · AWARD CEREMONY',
      lines: [
        { who: 'guide', text: 'みなさん、お待たせしました！ 打ち上げウィーク「宇宙VRラリー」の表彰式をはじめます！' },
        { who: 'guide', text: '先着 5 名の、最後の 1 組。{me}さんと{partner}さん、どうぞ前へ！' },
        { who: 'partner', text: '{me}、呼ばれたよ！ 本当に 5 人目だ！' },
        { who: 'guide', text: '6 つの VR を体験して、宝箱を見つけて、星図の合言葉まで解きました。おめでとう！ 金メダルです！' },
        { who: 'me', text: 'ありがとう！ 2 人で解いたんだ！' },
        { who: 'guide', text: 'それから、ごほうび。3 日後の打ち上げの日、いちばん前の見学席に 2 人をご招待します！' },
        { who: 'partner', text: 'いちばん前で、打ち上げが見られるんだ……！ いよいよだね！' },
      ],
      next: 'つぎへ',
      skip: 'とばす ▶',
    },
  },
  launchNote: '遠くの発射台から、ロケットが打ち上がった！',
}
