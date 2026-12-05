import type { Vec3 } from '../station'

// 宇宙食とおみやげ（集める物）の一覧。名前とカードの文は i18n の iss.items（id が同じ）。
// 置き方（how）：
//   float  … その場所のあたりを、ゆっくり漂う（Drifters と同じ動き。体でふれると押される）
//   stuck  … at から toward の向きに、壁（模型の当たり判定）を探して、そこに面ファスナーでとめてある
//   bag    … 荷物の袋（bag の id）の中。袋をタップして開けると、ふわっと出てくる
//   reward … 置かない。遊び（activity）をすると、もらえる
//   secret … ひみつ。置き方は物ごとに決める（ゴリラ：gorilla.ts と、collectibles.ts の GORILLA_BAG）
// 場所は three の座標（m、原点はノード 1 の真ん中、+Y 天頂、−Z 前）。部屋のまん中の通り道から少し外れた所

export type ItemKind = 'food' | 'souvenir' | 'secret'
export type ItemHow = 'float' | 'stuck' | 'bag' | 'reward' | 'secret'
/** 形（itemMeshes.ts の作り方と、本の絵 ItemIcon の名前） */
export type ItemShape =
  | 'tortilla'
  | 'drinkPouch'
  | 'mealPouch'
  | 'thermoPouch'
  | 'fruit'
  | 'nuts'
  | 'saltPepper'
  | 'dessert'
  | 'lettuce'
  | 'curry'
  | 'soupCan'
  | 'cookie'
  | 'pen'
  | 'scissors'
  | 'flashlight'
  | 'tape'
  | 'hookLoop'
  | 'plush'
  | 'sock'
  | 'toothbrush'
  | 'checklist'
  | 'cableTie'
  | 'spoon'
  | 'clip'
  | 'gorilla'

export type ItemDef = {
  id: string
  kind: ItemKind
  /** 見つかる部屋（本のカードの「見つけた所」も、この部屋の名前） */
  module: string
  how: ItemHow
  shape: ItemShape
  /** 置く場所（float はそのあたり、stuck は探しはじめる所、bag は袋の場所） */
  at?: Vec3
  /** stuck・bag：壁を探す向き */
  toward?: Vec3
  /** bag：袋の id（同じ袋に 2 つは入れない） */
  bag?: string
  /** reward：もらえる遊び */
  from?: string
}

export const ITEMS: ItemDef[] = [
  // ---- 宇宙食 ----
  { id: 'tortilla', kind: 'food', module: 'node1', how: 'reward', shape: 'tortilla', from: 'eat' },
  { id: 'drinkPouch', kind: 'food', module: 'node1', how: 'reward', shape: 'drinkPouch', from: 'eat' },
  { id: 'mealPouch', kind: 'food', module: 'node1', how: 'reward', shape: 'mealPouch', from: 'eat' },
  { id: 'thermoPouch', kind: 'food', module: 'node1', how: 'bag', shape: 'thermoPouch', bag: 'galleyBag', at: [-0.75, 0.55, 2.75], toward: [-1, 0, 0] },
  { id: 'fruit', kind: 'food', module: 'node2', how: 'float', shape: 'fruit', at: [0.25, -0.95, -15.0] },
  { id: 'nuts', kind: 'food', module: 'us_lab', how: 'stuck', shape: 'nuts', at: [0.6, 0.35, -5.4], toward: [1, 0, 0] },
  { id: 'saltPepper', kind: 'food', module: 'node1', how: 'stuck', shape: 'saltPepper', at: [-0.7, 0.45, 1.55], toward: [-1, 0, 0] },
  { id: 'dessert', kind: 'food', module: 'pmm', how: 'bag', shape: 'dessert', bag: 'pmmBag1', at: [-6.45, -0.55, -6.3], toward: [0, -1, 0] },
  { id: 'lettuce', kind: 'food', module: 'columbus', how: 'reward', shape: 'lettuce', from: 'lettuce' },
  { id: 'curry', kind: 'food', module: 'jpm', how: 'float', shape: 'curry', at: [-6.2, 0.35, -14.85] },
  { id: 'soup', kind: 'food', module: 'node1', how: 'float', shape: 'soupCan', at: [0.35, 0.3, 2.25] },
  { id: 'cookie', kind: 'food', module: 'beam', how: 'bag', shape: 'cookie', bag: 'beamBag', at: [-6.45, -0.75, 3.7], toward: [0, -1, 0] },
  // ---- おみやげ（船内のいつもの道具） ----
  { id: 'pen', kind: 'souvenir', module: 'us_lab', how: 'float', shape: 'pen', at: [-0.25, -0.35, -8.3] },
  { id: 'scissors', kind: 'souvenir', module: 'node1', how: 'stuck', shape: 'scissors', at: [-0.7, 0.75, 2.2], toward: [-1, 0, 0] },
  { id: 'flashlight', kind: 'souvenir', module: 'bishop', how: 'float', shape: 'flashlight', at: [-8.95, 0.1, 0.05] },
  { id: 'tape', kind: 'souvenir', module: 'pmm', how: 'float', shape: 'tape', at: [-6.2, 0.35, -4.6] },
  { id: 'hookLoop', kind: 'souvenir', module: 'node3', how: 'stuck', shape: 'hookLoop', at: [-5.6, 0.3, 0.35], toward: [0, 1, 0] },
  { id: 'plush', kind: 'souvenir', module: 'cupola', how: 'float', shape: 'plush', at: [-6.15, -2.25, 0.25] },
  { id: 'sock', kind: 'souvenir', module: 'node2', how: 'reward', shape: 'sock', from: 'sleep' },
  { id: 'toothbrush', kind: 'souvenir', module: 'node3', how: 'reward', shape: 'toothbrush', from: 'teeth' },
  { id: 'checklist', kind: 'souvenir', module: 'airlock', how: 'float', shape: 'checklist', at: [4.1, 0.25, 0.35] },
  { id: 'cableTie', kind: 'souvenir', module: 'columbus', how: 'stuck', shape: 'cableTie', at: [3.7, -0.35, -14.6], toward: [0, 0, 1] },
  { id: 'spoon', kind: 'souvenir', module: 'jlp', how: 'float', shape: 'spoon', at: [-9.7, 3.35, -14.85] },
  { id: 'clip', kind: 'souvenir', module: 'pmm', how: 'bag', shape: 'clip', bag: 'pmmBag2', at: [-7.0, 0.35, -4.3], toward: [-1, 0, 0] },
  // ---- ひみつ（本の数には入れない） ----
  // ゴリラの着ぐるみ：レオナルドのもぞもぞ動く大きな袋の中に、ゴリラがかくれている（2016 年の本当の話）
  { id: 'gorilla', kind: 'secret', module: 'pmm', how: 'secret', shape: 'gorilla', bag: 'gorillaBag', at: [-6.45, -0.6, -5.2], toward: [0, -1, 0] },
]

/** 袋（中に物が入っていない袋も、さがす楽しみに置く） */
export type BagDef = { id: string; module: string; at: Vec3; toward: Vec3 }
export const EMPTY_BAGS: BagDef[] = [
  { id: 'pmmBag3', module: 'pmm', at: [-5.9, 0.4, -6.9], toward: [1, 0, 0] },
  { id: 'pmmBag4', module: 'pmm', at: [-6.45, 0.6, -3.8], toward: [0, 1, 0] },
]

export const itemById = (id: string) => ITEMS.find((i) => i.id === id)
export const FOODS = ITEMS.filter((i) => i.kind === 'food')
export const SOUVENIRS = ITEMS.filter((i) => i.kind === 'souvenir')
export const SECRETS = ITEMS.filter((i) => i.kind === 'secret')
export const GORILLA = itemById('gorilla')!
