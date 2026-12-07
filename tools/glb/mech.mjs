// junji さんのメカ（mech_animated.glb、Tripo の 4K テクスチャ）を、アプリ用に軽くする。
// 画像を 2048（パソコン）と 1024（スマホ）の WebP に縮め、形を meshopt で可逆圧縮する。骨・動き・thruster_* はそのまま。
//   node tools/glb/mech.mjs path/to/mech_animated.glb
//   → public/models/mech.glb（2048）と public/models/mech-lite.glb（1024）
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions'
import { reorder } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { spawnSync } from 'node:child_process'
import { statSync } from 'node:fs'

const RESIZE = (size) =>
  `import sys,io\nfrom PIL import Image\nim=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB')\nim=im.resize((${size},${size}),Image.LANCZOS)\nb=io.BytesIO(); im.save(b,"WEBP",quality=88,method=6); sys.stdout.buffer.write(b.getvalue())`

await MeshoptDecoder.ready
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

const src = process.argv[2]
for (const [out, size] of [['public/models/mech.glb', 2048], ['public/models/mech-lite.glb', 1024]]) {
  const doc = await io.read(src)
  for (const tex of doc.getRoot().listTextures()) {
    const r = spawnSync('python3', ['-I', '-c', RESIZE(size)], { input: Buffer.from(tex.getImage()), maxBuffer: 1 << 28 })
    if (r.status !== 0) throw new Error(r.stderr.toString())
    tex.setImage(new Uint8Array(r.stdout)).setMimeType('image/webp')
    tex.setURI(tex.getURI().replace(/\.jpe?g$/i, '.webp'))
  }
  doc.createExtension(EXTTextureWebP).setRequired(true)
  await doc.transform(reorder({ encoder: MeshoptEncoder }))
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  await io.write(out, doc)
  console.log(out, (statSync(out).size / 1e6).toFixed(2), 'MB')
}
