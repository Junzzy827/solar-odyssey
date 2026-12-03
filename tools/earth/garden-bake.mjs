// 博物館の「昔の天文台の庭」の植物（public/models/garden-kit.glb）を作る。素材は Poly Haven（CC0）の本物をスキャンした鉢植えと花。
//   node tools/earth/garden-bake.mjs
// 元の素材は tools/earth/raw/ に取ってくる（git には入れない）。三角形を減らし、画像は 512〜1024 px の WebP（葉は切り抜きを透明に）にして glb に入れる。
import { NodeIO, Document } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { copyToDocument, prune, dedup, quantize, reorder, simplifyPrimitive, weldPrimitive, transformPrimitive, getBounds } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'

const here = new URL('.', import.meta.url).pathname
const RAW = join(here, 'raw')
const OUT = join(here, '../../public/models/garden-kit.glb')
const UA = 'asset-fetch/1.0'

/**
 * 材質：diff = 色、alpha = 切り抜き（あれば）、size = 画像の一辺
 */
const MATS = {
  pot1: { from: 'potted_plant_01', diff: 'pot_diff', size: 512 },
  pot1_leaves: { from: 'potted_plant_01', diff: 'leaves_diff', alpha: 'leaves_alpha', size: 1024 },
  pot2: { from: 'potted_plant_02', diff: 'pot_diff', size: 512 },
  pot2_leaves: { from: 'potted_plant_02', diff: 'leaves_diff', alpha: 'leaves_alpha', size: 1024 },
  periwinkle: { from: 'periwinkle_plant', diff: 'Diffuse', alpha: 'opacity', size: 1024 },
  gazania: { from: 'flower_gazania', diff: 'Diffuse', alpha: 'Alpha', size: 512 },
  ursinia: { from: 'flower_ursinia', diff: 'Diffuse', alpha: 'Alpha', size: 512 },
  clay: { from: 'planter_pot_clay', diff: 'Diffuse', size: 512 },
}
/**
 * 部品：name = glb の中の名前、from = 素材、nodes = 元の部品（まとめて 1 つに）、mat = 材質、tris = 減らした後の三角形の数。
 * いちばん下を y = 0、まん中を x = z = 0 にそろえる（鉢は、鉢と葉をおなじ基準で）
 */
const PARTS = [
  { name: 'pot1', from: 'potted_plant_01', nodes: ['potted_plant_01_pot', 'potted_plant_01_pebbles', 'potted_plant_01_stem'], mat: 'pot1', tris: 3200, group: 'pot1' },
  { name: 'pot1_leaves', from: 'potted_plant_01', nodes: ['potted_plant_01_leaves'], mat: 'pot1_leaves', tris: 4200, group: 'pot1' },
  { name: 'pot2', from: 'potted_plant_02', nodes: ['potted_plant_02_pot', 'potted_plant_02_dirt'], mat: 'pot2', tris: 2600, group: 'pot2' },
  { name: 'pot2_leaves', from: 'potted_plant_02', nodes: ['potted_plant_02_leaves'], mat: 'pot2_leaves', tris: 3200, group: 'pot2' },
  { name: 'peri_a', from: 'periwinkle_plant', nodes: ['periwinkle_plant_01_LOD0'], mat: 'periwinkle', tris: 800 },
  { name: 'peri_b', from: 'periwinkle_plant', nodes: ['periwinkle_plant_03_LOD0'], mat: 'periwinkle', tris: 800 },
  { name: 'peri_c', from: 'periwinkle_plant', nodes: ['periwinkle_plant_05_LOD0'], mat: 'periwinkle', tris: 700 },
  { name: 'gaz_a', from: 'flower_gazania', nodes: ['flower_gazania_e_LOD0'], mat: 'gazania', tris: 600 },
  { name: 'gaz_b', from: 'flower_gazania', nodes: ['flower_gazania_f_LOD0'], mat: 'gazania', tris: 600 },
  { name: 'urs_a', from: 'flower_ursinia', nodes: ['flower_ursinia_c_LOD0'], mat: 'ursinia', tris: 800 },
  { name: 'urs_b', from: 'flower_ursinia', nodes: ['flower_ursinia_d_LOD0'], mat: 'ursinia', tris: 700 },
  { name: 'clay', from: 'planter_pot_clay', nodes: ['planter_pot_clay'], mat: 'clay', tris: 600 },
]

function curl(url, to) {
  if (existsSync(to) && statSync(to).size > 0) return
  mkdirSync(dirname(to), { recursive: true })
  const r = spawnSync('curl', ['-s', '-f', '-A', UA, '-o', to, url])
  if (r.status !== 0) throw new Error(`download failed: ${url}`)
}
const lists = new Map()
function files(id) {
  if (!lists.has(id)) {
    const to = join(RAW, `${id}.json`)
    curl(`https://api.polyhaven.com/files/${id}`, to)
    lists.set(id, JSON.parse(readFileSync(to, 'utf8')))
  }
  return lists.get(id)
}
function fetchAll() {
  for (const id of new Set(PARTS.map((p) => p.from))) {
    const e = files(id).gltf['1k'].gltf
    curl(e.url, join(RAW, id, `${id}.gltf`))
    for (const [path, v] of Object.entries(e.include ?? {})) curl(v.url, join(RAW, id, path))
  }
  for (const m of Object.values(MATS)) for (const k of [m.diff, m.alpha]) if (k) curl(files(m.from)[k]['1k'].png?.url ?? files(m.from)[k]['1k'].jpg.url, mapPath(m.from, k))
}
const mapPath = (id, k) => join(RAW, id, 'maps', `${k}.png`)

/** 色（と切り抜き）を 1 枚の WebP に。切り抜きの外は、近くの葉の色でうめる（縮めたときに黒いふちが出ないように） */
async function image(m) {
  const S = m.size
  const rgb = await sharp(mapPath(m.from, m.diff)).resize(S, S).removeAlpha().raw().toBuffer()
  if (!m.alpha) return sharp(rgb, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 82 }).toBuffer()
  const a = await sharp(mapPath(m.from, m.alpha)).resize(S, S).greyscale().raw().toBuffer()
  // うめる：ぼかした色（中だけ）を、外に入れる
  const known = Buffer.alloc(S * S * 4)
  for (let i = 0; i < S * S; i++) {
    const w = a[i] > 127 ? 255 : 0
    for (let c = 0; c < 3; c++) known[i * 4 + c] = w ? rgb[i * 3 + c] : 0
    known[i * 4 + 3] = w
  }
  const blur = await sharp(known, { raw: { width: S, height: S, channels: 4 } }).blur(12).raw().toBuffer()
  const out = Buffer.alloc(S * S * 4)
  for (let i = 0; i < S * S; i++) {
    const inside = a[i] > 127
    const w = blur[i * 4 + 3] / 255
    for (let c = 0; c < 3; c++) out[i * 4 + c] = inside ? rgb[i * 3 + c] : w > 0.001 ? Math.min(255, blur[i * 4 + c] / w) : 60
    out[i * 4 + 3] = a[i]
  }
  return sharp(out, { raw: { width: S, height: S, channels: 4 } }).webp({ quality: 85, alphaQuality: 90 }).toBuffer()
}

function bounds(prims) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  const v = [0, 0, 0]
  for (const prim of prims) {
    const pos = prim.getAttribute('POSITION')
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, v)
      for (let k = 0; k < 3; k++) (min[k] = Math.min(min[k], v[k])), (max[k] = Math.max(max[k], v[k]))
    }
  }
  return { min, max }
}

async function bake() {
  await MeshoptEncoder.ready
  await MeshoptSimplifier.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
  const out = new Document()
  const buffer = out.createBuffer()
  const scene = out.createScene('garden-kit')
  const mats = {}
  for (const [k, m] of Object.entries(MATS)) {
    const tex = out.createTexture(k).setMimeType('image/webp').setImage(new Uint8Array(await image(m))).setURI(`${k}.webp`)
    const mat = out.createMaterial(k).setBaseColorTexture(tex).setRoughnessFactor(0.85).setMetallicFactor(0)
    if (m.alpha) mat.setAlphaMode('MASK').setAlphaCutoff(0.5).setDoubleSided(true)
    mats[k] = mat
  }
  const sources = new Map()
  const report = []
  // 先に部品ごとに形を作り、同じ group の部品はまとめた大きさで原点をそろえる
  const made = []
  for (const part of PARTS) {
    if (!sources.has(part.from)) sources.set(part.from, await io.read(join(RAW, part.from, `${part.from}.gltf`)))
    const src = sources.get(part.from)
    const prims = []
    let before = 0
    for (const nn of part.nodes) {
      const node = src.getRoot().listNodes().find((n) => n.getName() === nn)
      if (!node) throw new Error(`${part.from}: no node ${nn}`)
      const mesh = copyToDocument(out, src, [node.getMesh()]).get(node.getMesh())
      for (const prim of mesh.listPrimitives()) {
        const mtx = node.getWorldMatrix()
        transformPrimitive(prim, mtx)
        for (const sem of prim.listSemantics()) if (!['POSITION', 'NORMAL', 'TEXCOORD_0'].includes(sem)) prim.setAttribute(sem, null)
        weldPrimitive(prim, {})
        before += prim.getIndices().getCount() / 3
        prim.setMaterial(mats[part.mat])
        prims.push(prim)
      }
    }
    // 部品の三角形の数に合わせて、どの形も同じ割合で減らす
    const ratio = Math.min(1, part.tris / before)
    for (const prim of prims) if (ratio < 1) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error: 0.1 })
    made.push({ part, prims, before })
  }
  const groups = new Map()
  for (const m of made) {
    const g = m.part.group ?? m.part.name
    groups.set(g, [...(groups.get(g) ?? []), ...m.prims])
  }
  const origin = new Map()
  for (const [g, prims] of groups) {
    const b = bounds(prims)
    origin.set(g, [-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2])
  }
  for (const m of made) {
    const o = origin.get(m.part.group ?? m.part.name)
    const mesh = out.createMesh(m.part.name)
    for (const prim of m.prims) {
      transformPrimitive(prim, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, o[0], o[1], o[2], 1])
      mesh.addPrimitive(prim)
    }
    const node = out.createNode(m.part.name).setMesh(mesh)
    scene.addChild(node)
    const b = getBounds(node)
    const after = m.prims.reduce((n, p) => n + p.getIndices().getCount() / 3, 0)
    report.push(`${m.part.name.padEnd(14)} ${String(m.before).padStart(7)} → ${String(after).padStart(6)} tris   ${b.max.map((v, i) => (v - b.min[i]).toFixed(2)).join(' × ')} m`)
  }
  for (const a of out.getRoot().listAccessors()) a.setBuffer(buffer)
  await out.transform(prune(), dedup(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 14 }))
  out.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
  await io.write(OUT, out)
  console.log(report.join('\n'))
  console.log(`wrote public/models/garden-kit.glb (${(statSync(OUT).size / 1e6).toFixed(2)} MB)`)
}

fetchAll()
await bake()
