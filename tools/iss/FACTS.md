# ISS の場面で使う事実と出典

カード（src/i18n/iss.ja.ts / iss.en.ts）と場面の動きに使っている事実。1 つずつ出典を付けた。
2026-11-27 に確認。出典が見つからなかったものは UNVERIFIED と書いた。

## カードの文

| # | 文（ja） | 事実 | 出典 |
|---|---|---|---|
| 1 | 水は落ちない。まるい玉になって浮かぶ。 | 重力がないと、水の粒は表面積がいちばん小さい形（球）になる | USGS Water Science School「Water in Space」 https://www.usgs.gov/water-science-school/science/water-space-how-does-water-behave-outer-space |
| 2 | つつくと、ぷるぷるゆれて分かれる。 | 場面の遊び（演出）。事実として言っていない | — |
| 3 | 水の中の空気の泡も、上へ浮かばない。 | 同じ USGS のページ。写真のキャプションは "outer space water forms a sphere and air bubble doesn't rise" | https://www.usgs.gov/water-science-school/science/water-space-how-does-water-behave-outer-space ・ https://www.usgs.gov/media/images/outer-space-water-forms-a-sphere-and-air-bubble-doesnt-rise |
| 4 | 宇宙では、毎日 2 時間ほど運動する。 | "Crew members now average two hours of exercise per day"。facts-and-figures のページには "at least two hours a day" | https://www.nasa.gov/missions/station/iss-research/astronaut-exercise ・ https://www.nasa.gov/international-space-station/space-station-facts-and-figures/ |
| 5 | 体を使わないと、骨と筋肉が弱くなるから。 | "Without Earth's gravity, both bone and muscle atrophy, or become smaller and weaker" | https://www.nasa.gov/missions/station/iss-research/astronaut-exercise |
| 6 | 足をペダルにつけ、ベルトで体をとめてこぐ。 | 自転車（CEVIS）では、足をペダルにつけ、"strap in with the seatbelt" | Space Center Houston「Solving Space: Space Bike」 https://spacecenter.org/solving-space-space-bike/ |
| 7 | 床の下の窓から、真下の地球が見える。 | デスティニーの窓は nadir viewing window（真下の地球を見る窓）で、WORF のラックがその前にある | NASA Earth Observatory「ISS Window Observational Research Facility」 https://science.nasa.gov/earth/earth-observatory/iss-window-observational-research-facility/ |
| 8 | ステーションは 地上 約 400 km を飛んでいる。 | "orbits Earth at an average altitude of approximately 250 miles"。250 mi ≈ 402 km | https://www.nasa.gov/learning-resources/for-kids-and-students/what-is-the-international-space-station/ |
| 9 | 90 分ほどで地球を 1 周する。 | "orbiting Earth about every 90 minutes"・"16 orbits of Earth" in 24 hours | https://www.nasa.gov/international-space-station/space-station-facts-and-figures/ |

最初の案の文から 2 つを差し替えた。出典が見つからなかったため。
- 「こぼした水は、吸いとって集める」は 3 に差し替えた。
- 「サドルは無い」は 6 に差し替えた。上の出典にはサドルの話が出てこない。

## 場面の作りに使った事実

| 事実 | 使った所 | 出典 |
|---|---|---|
| 自転車（CEVIS）は US Lab（デスティニー）の LAB1P3 にある | 自転車の印の場所。模型の CEVIS の位置そのもの | NASA GRC PIMS ISS Handbook「CEVIS」 https://gipoc.grc.nasa.gov/pims/pimsdocs/public/ISS%20Handbook/hb_vib_crew_Cycle_Ergometer_with_Vibration_Isolation_System_(CEVIS).pdf |
| 1 周は 92.7 分 | IssEarth.tsx の地球の回る速さ | UNVERIFIED。上の NASA のページには「about 90 minutes」しかない。92.7 分は一般に言われる値。カードには出さない |
| 窓の下に見える地球の最初の場所（北緯 23°・西経 76°、バハマのあたり） | IssEarth.tsx | 演出。事実ではない（軌道傾斜 51.6° の中に入るように選んだ） |
| 窓の内径は約 0.5 m | WINDOW_R 0.26 m | 模型（NASA 3D Resources）の寸法を測った値。本物の寸法は確かめていない（UNVERIFIED） |
| 部屋の大きさ（デスティニーは長さ約 8.5 m、直径約 4.3 m） | — | 模型の寸法をそのまま使った。数字はカードに出していない |

## 段階 2：部屋の役目（入ったときの「名前 ・ 役目」）と、外への口の札

2026-11-27 に確認。

| 部屋・札 | 文（ja） | 事実 | 出典 |
|---|---|---|---|
| ユニティ | つなぎの部屋 | ロシアの区画（ザーリャ）と PMA-1 でつながり、ほかの部屋をつなぐ中心 | Wikipedia「US Orbital Segment」 https://en.wikipedia.org/wiki/US_Orbital_Segment |
| デスティニー | アメリカの実験室 | "The Destiny laboratory is the American-built laboratory module" | 同上 |
| ハーモニー | 寝室と港 | 寝室（Crew Quarters）は Node 2 に 4 つまで置く ・ 前と宇宙側の口に宇宙船のドッキング用アダプター | NTRS 20080013462「ISS USOS Crew Quarters Development」 https://ntrs.nasa.gov/citations/20080013462 ・ NASA「Harmony Module」 https://nasa.gov/international-space-station/harmony-module |
| トランクウィリティー | トイレと運動の部屋 | "waste and hygiene compartment and a treadmill"、ARED。生命維持の装置も | NASA「Tranquility Module」 https://www.nasa.gov/international-space-station/tranquility-module |
| キューポラ | 地球を見る窓 | トランクウィリティーにつく窓の部屋 | 同上 ・ ESA「Cupola」 https://www.esa.int/Science_Exploration/Human_and_Robotic_Exploration/International_Space_Station/Cupola |
| クエスト | 宇宙へ出る出入り口 | "used to host spacewalks from the USOS segment" | Wikipedia「US Orbital Segment」（上） |
| コロンバス | ヨーロッパの実験室 | ESA の実験室 | ESA「Columbus」の各ページ（UNVERIFIED：個別のページは開いて確かめていない） |
| きぼう 実験室 | 日本の実験室 | JAXA の実験室（JEM の船内実験室） | UNVERIFIED（一般に知られた事実。出典のページは開いていない） |
| きぼう 保管室 | 日本の倉庫 | "pressurized cargo container"（船内保管室） | Wikipedia「US Orbital Segment」（上） |
| レオナルド | 荷物の倉庫 | "a module used for stowage space"、トランクウィリティーの前の口 | 同上 |
| ビーム | ふくらませた部屋 | "an experimental expandable space station module"、2016 年 5 月にふくらませた。いまは荷物置き | 同上 |
| ビショップ | 小さなエアロック | 民間のエアロック。小さな衛星などを外へ出す | NASA「A New Doorway to Space」 https://www.nasa.gov/humans-in-space/a-new-doorway-to-space |
| 札：russian | この先はロシアの区画 | ユニティの後ろの口は PMA-1 でザーリャへ | Wikipedia「US Orbital Segment」（上） |
| 札：dock | この先は宇宙船がつく港 | ハーモニーの前と宇宙側の口（IDA） | NASA「Harmony Module」（上） |
| 札：berth | ここに貨物船がつながる | ハーモニーの地球側の口に HTV・Dragon・Cygnus ・ ユニティの地球側の口に Cygnus | Wikipedia「US Orbital Segment」（上） ・ NASA Space Station Blog 2021-02-22「Cygnus Resupply Ship Bolted to Station's Unity Module」 https://www.nasa.gov/blogs/spacestation/2021/02/22/cygnus-resupply-ship-bolted-to-stations-unity-module |
| 札：closed | このハッチは閉めたまま | ユニティの宇宙側（Z1 トラス）、トランクウィリティーの宇宙側（中は運動の道具が使っている）。外に部屋は無い | トランクウィリティー：Wikipedia「US Orbital Segment」（上）。ユニティの宇宙側：UNVERIFIED |
| 札：space | この先は宇宙（船外活動の出口） | クエストの外側の部屋（クルーロック）から船外活動に出る | 同上（Quest） |

場面の作り：
- 部屋のつながり・口の場所は模型（NASA 3D Resources）の Module_Connect と部屋の箱の接し方から求めた（tools/iss/modules.json）。
  模型にはロシアの区画と、ドッキング中の宇宙船は入っていない。
- 模型のトランクウィリティーの左舷の口（ビショップ側）は閉じたハッチしか無いので、右舷の開いたハッチを回して置いた（build_module.py）。

## 出さないと決めたもの

- 実在の宇宙飛行士の名前・言葉は出さない。
- NASA・各国の宇宙機関・会社のロゴ、記章、クルーのワッペンは出さない（tools/iss/logo_masks.json で消している）。

## 段階 3：くらしの遊び・集める物のカード

2026-11-28 に確認。カードの文（iss.act.*.facts と iss.items.*.lines）と、遊びの作りに使った事実。

| 使った所 | 文（ja） | 事実 | 出典 |
|---|---|---|---|
| ごはん：トルティーヤ | パンのかわりに、トルティーヤを 食べる。／パンくずが浮いて、機械や目に入ると こまるから。 | "Tortillas provide an easy and acceptable solution to the breadcrumb and microgravity-handling problem"・"Tortillas have been a favorite of astronauts and are standard fare aboard ISS" ・ パンのくずは "can interfere with sensitive equipment" | NASA Fact Sheet「Space Food」 https://www.nasa.gov/wp-content/uploads/2015/05/167750main_fs_spacefood508c.pdf ・ NASA「Space Station 20th: Food on ISS」 https://www.nasa.gov/history/space-station-20th-food-on-iss ・ Space.com「Food in space」 https://www.space.com/what-do-astronauts-eat-space-food |
| ごはん・塩とこしょう | 塩とこしょうも、浮かないように 液体になっている。／塩は 水に、こしょうは 油に とかしてある。 | "Salt and pepper have to be in liquid form, or people could breathe it in or it could get in their eyes." "The salt is dissolved in water and the pepper in a food-grade oil." ・ "liquid pepper and liquid salt" | Space.com（上） ・ NASA Fact Sheet（上） |
| ごはん：飲み物 | 飲み物は、粉の入った ふくろ。水を入れて…。ストローで すって飲む。 | "Drinks are often powders in pouches in which one can add water and use a specially adapted straw to consume." | CSA「Eating in space」 https://www.asc-csa.gc.ca/eng/astronauts/living-in-space/eating-in-space.asp |
| ごはん：お湯でもどす | かわかした食べ物に、お湯を入れて もどす。／かわかしてあるので、軽くて 長もち。 | "One way to conserve weight during launch is to remove water from certain food items." ・ "rehydrating it with hot or cold water" | NASA Fact Sheet（上） ・ CSA（上） |
| ごはん：面ファスナー | ふくろは テーブルの 面ファスナーに くっつける。 | "all packaging includes a little Velcro dot to stick the item to the surfaces"（カードでは商標の名前を使わず「面ファスナー」） | CSA（上） |
| ごはん：食卓の場所 | 遊びの場所（ユニティの食卓） | "It is positioned in Node 1 (Unity) and a table is also available there" ・ 模型のギャレー（Galley_Base・PWD）の場所を tools/iss/anchors.py で測った | Mental Floss「What Is the Kitchen Like on the ISS?」（元宇宙飛行士の寄稿） https://www.mentalfloss.com/article/583166/kitchen-on-iss-international-space-station |
| ふくろ入りの おかず | 熱で 菌をなくして、ふくろに とじてある。あたためるだけで…。 | "Thermostabilized foods are heat processed to destroy harmful microorganisms and enzymes." ・ "reheated in the food warmer" | NASA Fact Sheet（上） ・ CSA（上） |
| とどいた くだもの | 貨物船で、新しい くだものが とどく。／いたみやすいので、早く食べる。 | "Fresh food can be delivered periodically to the ISS by cargo vessel." ・ "A limited supply of fresh fruits and vegetables regularly arrives with each visiting vehicle" ・ 冷蔵がないので "must be eaten within the first few days … or they will spoil" | CSA（上） ・ NASA 20th（上） ・ NASA Fact Sheet（上） |
| はさみ | 食べ物の ふくろを 切って あける。 | "a pair of scissors for cutting open plastic seals" | NASA Fact Sheet（上） |
| カレー | 日本の 宇宙食の ひとつ。 | JAXA の宇宙日本食の一覧に、カレー（Chicken curry・Beef curry など）がある | JAXA「Japanese Space Food」 https://humans-in-space.jaxa.jp/en/life/food-in-space/japanese-food/ |
| ボルシチ | 赤い色の 野菜の スープ。お湯で もどす。 | 今の ISS の、水でもどす食べ物の例に "borscht" | Scientific Russia「Astronauts' menu」 https://en.scientificrussia.ru/articles/astronauts-menu （どの国の分かは書いていないので、カードでは国を言わない） |
| メープルの クッキー | カナダから とどいた、メープル味の おかし。／ひと口の 大きさで、くずが 出ない。 | カナダのクッキー Canasnack に "maple cream" の味があり、ひと口の大きさで "no crumbs on orbit" | CSA「Canadian food for the International Space Station」 https://www.asc-csa.gc.ca/eng/sciences/osm/food.asp |
| ナッツ・プリン・長いスプーン | かけらが 出にくい おやつ／デザートも ちゃんと ある／ふくろの 底まで とどく 長さ | 一般的な説明 | UNVERIFIED（出典のページは開いていない） |
| 運動（ランニングマシン） | ゴムのひもで 体を引っぱり、足をベルトにつける。 | "equipped with a bungee harness, exercises on the T2 treadmill" | NASA「Exercising on the T2 Treadmill」 https://www.nasa.gov/image-article/exercising-t2-treadmill |
| 運動 | 骨と筋肉のために、毎日 2 時間ほど 運動する。 | 段階 1 の 4・5 と同じ | 上の表 |
| 運動の場所 | トランクウィリティーのラック（模型の Node3_Int_Rack.COLBERT） | トランクウィリティーに "a treadmill" | NASA「Tranquility Module」 https://www.nasa.gov/international-space-station/tranquility-module |
| 歯みがき | 水は 玉になって、ブラシに くっつく。 | 袋から水を少し出し、浮いた水の玉をブラシで受けると、毛にしみこむ（宇宙飛行士のビデオの説明） | Space.com「How to Brush Your Teeth in Space (Video)」 https://www.space.com/20478-how-astronauts-brush-teeth-video.html |
| 歯みがき | 歯みがき粉は のみこむか、タオルに はき出す。 | "you'll need to either swallow all that frothy, minty lather at the end, or spit it into a towel" ・ "most astronauts use an edible toothpaste" | BBC Sky at Night「How astronauts keep clean in space」 https://www.skyatnightmagazine.com/space-missions/how-astronauts-shower-wash-keep-clean-in-space ・ CSA「Personal hygiene in space」 https://asc-csa.gc.ca/eng/astronauts/living-in-space/personal-hygiene-in-space.asp |
| 歯みがき | かみは、すすがない シャンプーで あらう。 | "To wash their hair, they use a no-rinse shampoo." ・ "Astronauts wash their hair with a 'rinseless' shampoo" | CSA（上） ・ NASA「Morning Routine in Space」 https://www.nasa.gov/general/morning-routine-in-space/ |
| 歯みがきの場所 | トランクウィリティーのトイレと体をふく所（模型の Node3_Int_Rack_WHC） | トランクウィリティーに "waste and hygiene compartment" | NASA「Tranquility Module」（上） |
| くつした | ステーションでは、せんたくを しない。 | "It is impossible to wash clothes on board the ISS!" "wear their clothes until they are too dirty and then throw them out" | CSA「Personal hygiene in space」（上） |
| 野菜を育てる箱 | 赤と青の光で育てるので、ピンク色に見える。 | "Since plants reflect a lot of green light and use more red and blue wavelengths, the Veggie chamber typically glows magenta pink." | NASA「Growing Plants in Space」 https://www.nasa.gov/content/growing-plants-in-space |
| 野菜を育てる箱 | 土のかわりに、小さな まくらに 種をうえる。 | "Each plant grows in a 'pillow' filled with a clay-based growth media and fertilizer." ・ "Each plant pillow receives two or three seeds" | 同上 ・ NASA「Veggie Fact Sheet」 https://www.nasa.gov/wp-content/uploads/2019/04/veggie_fact_sheet_508.pdf |
| 野菜を育てる箱 | 宇宙で育てた レタスを、食べたこともある。 | "On Aug. 10, 2015, the crew enjoyed the fruits of their labor." | Veggie Fact Sheet（上） |
| 野菜の場所と日数 | コロンバスの箱（模型の EXPRESS_Rack_ATLAS_Veggie Lightcap）・時間をすすめて 33 日 | Veggie は "Columbus Laboratory Module" に 2014-05-07 に置いた ・ "The crop grew for 33 days"（VEG-01 B） | Veggie Fact Sheet（上） |
| 寝室 | 上も下もないので、立ったままでも ねむれる。／ねぶくろは、かべや 天井に とめてある。 | "There is no up or down" ・ "Astronauts can attach their sleeping bags to a wall or a ceiling" ・ "most of the crew sleep in their own small cabins" | ESA Kids「Sleeping in space」 https://www.esa.int/kids/en/learn/Life_in_Space/Living_in_space/Sleeping_in_space |
| 寝室 | ステーションでは、1 日に 16 回 日がのぼる。 | "There are 16 sunsets and sunrises every 24 hours on the ISS" | 同上 |
| 寝室の場所 | ハーモニーの寝室（模型の Node2_Int_CrwQtr の扉） | 寝室は Node 2 に置く | 段階 2 の表（NTRS 20080013462） |
| 寝室の中 | 模型には寝室の中が無いので、中の小部屋はコードで作った（大きさは演出） | — | UNVERIFIED（寸法は確かめていない） |
| キューポラ | 7 つの窓から、地球を 見わたせる。 | "Window Assy, (6 side and 1 top)" ・ "a beautiful view of Earth" | ESA「Cupola」 https://www.esa.int/Science_Exploration/Human_and_Robotic_Exploration/International_Space_Station/Cupola |
| キューポラ | 90 分ほどで、地球を 1 周する。／昼の側と 夜の側を…。 | 段階 1 の 9 と、上の 16 回の日の出 | 上の表 |
| ふわほし | 宇宙に 着くと、ふわっと 浮く ぬいぐるみ。「無重力になった」と 教えてくれる 目印。 | 宇宙船に小さなぬいぐるみを持っていき、浮いたら無重力になった目印（zero-g indicator）にする。ふわほしは、この遊びのための自作の形（実在のキャラクターではない） | NASA Commercial Crew Blog 2021-07-29「Public Shares Zero-G Indicator Ideas」 https://www.nasa.gov/blogs/commercialcrew/2021/07/29/public-shares-zero-g-indicator-ideas-for-nasas-boeing-starliner-launch |
| ペン・かい中電灯・灰色の テープ・面ファスナー・チェックリスト・結束バンド・カラビナ | 船内の道具の、一般的な説明 | 一般的な説明。実在の商品の名前は使わない | UNVERIFIED（出典のページは開いていない） |

演出（事実として言っていないもの）：
- ごはんの「にげたかけらが吸いこみ口へ流れる」・歯みがきの「あわが浮く」・野菜の「押すと時間がすすむ」は遊びの動き。
- ねるときの 16 回の日の出は、1 回 0.35 秒の早回し。
- 集める物の場所は、子どもが見る所を選んだ演出（本物の置き場所ではない）。
