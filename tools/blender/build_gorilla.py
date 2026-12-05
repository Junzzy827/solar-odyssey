"""
ISS のひみつのゴリラ（ゴリラの着ぐるみを着た宇宙飛行士）を Blender で作る。2016 年、スコット・ケリー宇宙飛行士が
ふたごの兄弟から届いたゴリラの着ぐるみで仲間をおどろかせた、本当の話がもと。

- 体：皮（skin）モディファイアで骨組みから太い胴・長いうで・短い足を作り、頭（メタボール：頭の山・まゆの出っぱり・
  口のまわり・あご・ほお）とくっつけて、ボクセルで 1 枚の皮にし、なめらかにして減らす
- 毛：形には付けない。three.js 側で、体を少しずつふくらませた殻を何枚も重ねて、ふさふさにする（day/gorillaFur.ts）。
  頂点の色 R = 毛の量（1 毛、0 はだか）：顔・胸・手のひら・足の裏ははだか（本物のゴリラの肌の黒）
- 骨：hips spine chest neck head、shoulder/upperarm/forearm/hand、thigh/shin/foot（.L/.R）。アプリが名前で動かす
- 目（Eye_L/R、こげ茶でつやあり）は head の骨に、背中のファスナー（Zipper）は chest の骨につける（着ぐるみ！）

座標は Blender のまま（Z 上、顔は −Y 向き。three.js では Y 上、顔が +Z）。単位 m、足の裏が z=0、背の高さ 約 1.55 m。
実行（bpy の venv）:
  /home/user/.bpyvenv/bin/python tools/blender/build_gorilla.py
  PREVIEW=1  確認の画像を PREVIEW_DIR（既定 /tmp）に
  EXPORT=1   public/models/iss/gorilla.glb（そのあと node tools/glb/compress.mjs）
"""

import math
import os

import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Vector  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get('OUT', os.path.join(ROOT, 'public', 'models', 'iss', 'gorilla.glb'))
PREVIEW_DIR = os.environ.get('PREVIEW_DIR', '/tmp')
TRIS = int(os.environ.get('TRIS', '14000'))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def link(o):
    scene.collection.objects.link(o)
    return o


def select_only(objs, active=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


# ---------------- 骨組み（皮モディファイアの点と太さ） ----------------
# 点の名前: (位置, 太さ x, 太さ y)。左右は L を作って R は鏡
P = {
    'pelvis': ((0, 0.03, 0.9), 0.24, 0.2),
    'belly': ((0, -0.01, 1.06), 0.33, 0.3),
    'chest': ((0, 0.01, 1.26), 0.39, 0.3),
    'upper': ((0, 0.07, 1.4), 0.39, 0.29),
    'neck': ((0, 0.02, 1.47), 0.25, 0.22),
    'headb': ((0, -0.04, 1.52), 0.15, 0.14),
}
SIDE = {
    'shoulder': ((0.3, 0.03, 1.39), 0.19, 0.18),
    'elbow': ((0.56, 0.04, 1.1), 0.145, 0.14),
    'wrist': ((0.73, 0.0, 0.84), 0.115, 0.105),
    'knuckle': ((0.78, -0.05, 0.72), 0.125, 0.095),
    'hip': ((0.15, 0.03, 0.84), 0.16, 0.16),
    'knee': ((0.19, -0.02, 0.5), 0.135, 0.135),
    'ankle': ((0.2, 0.02, 0.13), 0.1, 0.1),
    'toe': ((0.21, -0.14, 0.07), 0.095, 0.07),
}
EDGES = [('pelvis', 'belly'), ('belly', 'chest'), ('chest', 'upper'), ('upper', 'neck'), ('neck', 'headb')]
SIDE_EDGES = [('upper', 'shoulder'), ('shoulder', 'elbow'), ('elbow', 'wrist'), ('wrist', 'knuckle'), ('pelvis', 'hip'), ('hip', 'knee'), ('knee', 'ankle'), ('ankle', 'toe')]


def build_body():
    names, verts, radii = [], [], []
    for k, (p, rx, ry) in P.items():
        names.append(k)
        verts.append(p)
        radii.append((rx, ry))
    for s, sx in (('L', 1), ('R', -1)):
        for k, (p, rx, ry) in SIDE.items():
            names.append(f'{k}.{s}')
            verts.append((p[0] * sx, p[1], p[2]))
            radii.append((rx, ry))
    idx = {n: i for i, n in enumerate(names)}
    edges = [(idx[a], idx[b]) for a, b in EDGES]
    for s in ('L', 'R'):
        for a, b in SIDE_EDGES:
            ia = idx[a] if a in idx else idx[f'{a}.{s}']
            edges.append((ia, idx[f'{b}.{s}']))
    me = bpy.data.meshes.new('skel')
    me.from_pydata(verts, edges, [])
    o = link(bpy.data.objects.new('Body', me))
    sk = o.modifiers.new('skin', 'SKIN')
    sk.use_smooth_shade = True
    sk.branch_smoothing = 0.6
    for i, v in enumerate(me.skin_vertices[0].data):
        v.radius = radii[i]
        v.use_root = names[i] == 'pelvis'
    sub = o.modifiers.new('sub', 'SUBSURF')
    sub.levels = 2
    select_only([o])
    bpy.ops.object.modifier_apply(modifier='skin')
    bpy.ops.object.modifier_apply(modifier='sub')
    return o


def build_head():
    """頭：メタボールで頭の山・まゆ・口のまわり・あご・ほお・耳"""
    mb = bpy.data.metaballs.new('headmb')
    mb.resolution = 0.007
    mb.render_resolution = 0.007
    o = link(bpy.data.objects.new('HeadMB', mb))
    c = Vector((0, -0.09, 1.58))
    K = 1.3  # 頭の大きさ（着ぐるみの頭は大きめ）

    def el(pos, size, neg=False, stiff=2.0):
        # 実際の半径は size の 0.57 倍になるので 1.75 倍。neg はけずる（目のくぼみ・鼻の穴・口）
        e = mb.elements.new()
        e.type = 'ELLIPSOID'
        e.co = c + Vector(pos) * K
        e.radius = 1.0
        e.size_x, e.size_y, e.size_z = (x * 1.75 * K for x in size)
        e.stiffness = stiff
        e.use_negative = neg
        return e

    el((0, 0.03, 0.0), (0.105, 0.11, 0.115))  # 頭
    el((0, 0.05, 0.1), (0.03, 0.08, 0.06))  # 頭のてっぺんの山（矢状稜）
    el((0, -0.1, 0.05), (0.1, 0.04, 0.032), stiff=3.0)  # まゆの出っぱり（太く、前へ）
    el((0, -0.12, -0.055), (0.085, 0.065, 0.06), stiff=2.5)  # 口のまわり（つき出た口）
    el((0, -0.168, -0.022), (0.058, 0.032, 0.032), stiff=3.0)  # 鼻（ひらたく、はば広い）
    el((0, -0.14, -0.11), (0.07, 0.045, 0.035), stiff=2.5)  # 下くちびる・あご
    for sx in (1, -1):
        el((0.09 * sx, -0.05, -0.03), (0.04, 0.045, 0.055))  # ほお
        el((0.046 * sx, -0.118, 0.014), (0.03, 0.03, 0.024), neg=True, stiff=3.0)  # 目のくぼみ
        el((0.025 * sx, -0.2, -0.032), (0.017, 0.02, 0.013), neg=True, stiff=4.0)  # 鼻の穴
    el((0, -0.178, -0.085), (0.065, 0.03, 0.006), neg=True, stiff=4.0)  # 口の線
    el((0, -0.02, -0.11), (0.1, 0.08, 0.06))  # 首へつなぐ
    select_only([o])
    bpy.ops.object.convert(target='MESH')
    h = bpy.context.view_layer.objects.active
    h.name = 'Head'
    return h


def boolean_join(a, b):
    select_only([a, b], a)
    bpy.ops.object.join()
    return a


def remesh_smooth(o):
    r = o.modifiers.new('rm', 'REMESH')
    r.mode = 'VOXEL'
    r.voxel_size = 0.008
    sm = o.modifiers.new('sm', 'SMOOTH')
    sm.iterations = 4
    sm.factor = 0.5
    select_only([o])
    bpy.ops.object.modifier_apply(modifier='rm')
    bpy.ops.object.modifier_apply(modifier='sm')
    # 減らす
    n = len(o.data.polygons) * 2
    if n > TRIS:
        d = o.modifiers.new('dec', 'DECIMATE')
        d.ratio = TRIS / n
        bpy.ops.object.modifier_apply(modifier='dec')
    bpy.ops.object.shade_smooth()


def add_ears(body):
    """耳（小さな丸いひだ）：体に足す"""
    for sx in (1, -1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1, location=(0.15 * sx, -0.08, 1.6))
        e = bpy.context.view_layer.objects.active
        e.scale = (0.015, 0.034, 0.042)
        bpy.ops.object.transform_apply(scale=True)
        boolean_join(body, e)


def fur_mask(o):
    """頂点の色 R = 毛の量。顔・胸・手のひら・足の裏ははだか。G = 肌の明るさの変化（しわの代わりの少しのむら）"""
    me = o.data
    col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    hc = Vector((0, -0.09, 1.58))
    for v in me.vertices:
        p = v.co
        fur = 1.0
        # 顔：頭の前（まゆの下から、あごまで）
        d = p - hc
        if d.y < -0.06 and -0.21 < d.z < 0.075 and abs(d.x) < 0.15 - max(0, d.z) * 0.6:
            fur = 0.0
        # まゆの上の短い毛：少し
        elif d.y < -0.08 and 0.075 <= d.z < 0.12 and abs(d.x) < 0.13:
            fur = 0.35
        # 胸（大きな胸の筋肉の、はだかの所）
        if p.y < -0.12 and 1.2 < p.z < 1.42 and abs(p.x) < 0.2:
            fur = min(fur, 0.0)
        # 手のひら（手の内がわ・前）と、足の裏
        for sx in (1, -1):
            k = Vector((0.71 * sx, -0.05, 0.74))
            if (p - k).length < 0.1 and (p.y < -0.06 or p.z < 0.71):
                fur = 0.0
        if p.z < 0.05:
            fur = 0.0
        col.data[v.index].color = (fur, 0.5, 0.5, 1.0)


# ---------------- 骨（アプリが名前で動かす） ----------------
BONES = [
    # 名前, 親, 頭, しっぽ
    ('hips', None, (0, 0.02, 0.9), (0, 0.01, 1.06)),
    ('spine', 'hips', (0, 0.01, 1.06), (0, 0.01, 1.24)),
    ('chest', 'spine', (0, 0.01, 1.24), (0, 0.02, 1.44)),
    ('neck', 'chest', (0, 0.0, 1.44), (0, -0.04, 1.52)),
    ('head', 'neck', (0, -0.04, 1.52), (0, -0.09, 1.78)),
]
SIDE_BONES = [
    ('shoulder', 'chest', (0.06, 0.02, 1.41), (0.24, 0.02, 1.40)),
    ('upperarm', 'shoulder', (0.24, 0.02, 1.40), (0.49, 0.03, 1.12)),
    ('forearm', 'upperarm', (0.49, 0.03, 1.12), (0.66, -0.01, 0.86)),
    ('hand', 'forearm', (0.66, -0.01, 0.86), (0.72, -0.06, 0.69)),
    ('thigh', 'hips', (0.13, 0.02, 0.86), (0.17, -0.03, 0.52)),
    ('shin', 'thigh', (0.17, -0.03, 0.52), (0.18, 0.02, 0.14)),
    ('foot', 'shin', (0.18, 0.02, 0.14), (0.19, -0.15, 0.06)),
]


def build_armature():
    arm = bpy.data.armatures.new('Rig')
    ao = link(bpy.data.objects.new('Rig', arm))
    select_only([ao])
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.edit_bones
    for n, par, h, t in BONES:
        b = eb.new(n)
        b.head, b.tail = h, t
        if par:
            b.parent = eb[par]
            b.use_connect = False
    for s, sx in (('L', 1), ('R', -1)):
        for n, par, h, t in SIDE_BONES:
            b = eb.new(f'{n}.{s}')
            b.head = (h[0] * sx, h[1], h[2])
            b.tail = (t[0] * sx, t[1], t[2])
            p = par if par in ('chest', 'hips') else f'{par}.{s}'
            b.parent = eb[p]
            b.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    return ao


def skin_to(body, rig):
    select_only([body, rig], rig)
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')


def material(name, color, rough=0.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = tuple(int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    b.inputs['Base Color'].default_value = (c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2, 1)
    b.inputs['Roughness'].default_value = rough
    return m


def attach(o, rig, bone):
    o.parent = rig
    o.parent_type = 'BONE'
    o.parent_bone = bone
    # 骨の先に付くので、いまの場所を保つ
    bm = rig.matrix_world @ rig.data.bones[bone].matrix_local
    from mathutils import Matrix
    o.matrix_parent_inverse = (bm @ Matrix.Translation(Vector((0, rig.data.bones[bone].length, 0)))).inverted()


def build_eyes(rig):
    eyes = []
    for s, sx in (('L', 1), ('R', -1)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.019, location=(0.0585 * sx, -0.222, 1.6))
        e = bpy.context.view_layer.objects.active
        e.name = f'Eye_{s}'
        e.data.materials.append(bpy.data.materials.get('Eye') or material('Eye', '#2a160c', 0.15))
        bpy.ops.object.shade_smooth()
        attach(e, rig, 'head')
        eyes.append(e)
    return eyes


def build_zipper(rig, body):
    # 背中の皮の上（後ろから光線を当てて測る）
    hit = body.ray_cast(Vector((0, 1.0, 1.27)), Vector((0, -1, 0)))
    ZIP_Y = (hit[1].y if hit[0] else 0.2) + 0.006
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, ZIP_Y, 1.27))
    z = bpy.context.view_layer.objects.active
    z.name = 'Zipper'
    z.scale = (0.012, 0.01, 0.22)
    z.rotation_euler = (math.radians(-6), 0, 0)
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, ZIP_Y + 0.008, 1.37))
    t = bpy.context.view_layer.objects.active
    t.scale = (0.024, 0.008, 0.04)
    bpy.ops.object.transform_apply(scale=True)
    select_only([z, t], z)
    bpy.ops.object.join()
    z.data.materials.append(material('Zipper', '#b9bec6', 0.3))
    attach(z, rig, 'chest')
    return z


def preview(objs):
    import numpy as np  # noqa: F401
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = int(os.environ.get('PREVIEW_SAMPLES', '24'))
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 900, 900
    scene.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w')
    scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.55, 0.6, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.6
    ld = bpy.data.lights.new('sun', 'SUN')
    ld.energy = 3
    lo = link(bpy.data.objects.new('sun', ld))
    lo.rotation_euler = (math.radians(50), 0, math.radians(-30))
    cam = bpy.data.cameras.new('cam')
    cam.lens = 50
    co = link(bpy.data.objects.new('cam', cam))
    scene.camera = co
    for name, (pos, at) in {
        'front': ((0.9, -3.2, 1.25), (0, 0, 0.95)),
        'side': ((3.3, 0.0, 1.1), (0, 0, 0.9)),
        'face': ((0.25, -1.1, 1.66), (0, -0.05, 1.6)),
        'back': ((-1.2, 3.0, 1.3), (0, 0, 0.95)),
    }.items():
        co.location = pos
        d = Vector(at) - Vector(pos)
        co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(PREVIEW_DIR, f'gorilla-{name}.png')
        bpy.ops.render.render(write_still=True)
        print('preview', scene.render.filepath)


def main():
    body = build_body()
    head = build_head()
    boolean_join(body, head)
    add_ears(body)
    remesh_smooth(body)
    fur_mask(body)
    m = material('Fur', '#24211f', 0.8)
    if os.environ.get('PREVIEW'):
        # 確認の画像では、はだかの所を少し明るく
        nt = m.node_tree
        ca = nt.nodes.new('ShaderNodeVertexColor')
        ca.layer_name = 'Col'
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.inputs[6].default_value = (0.06, 0.05, 0.05, 1)
        mix.inputs[7].default_value = (0.02, 0.018, 0.017, 1)
        nt.links.new(ca.outputs['Color'], sep.inputs[0])
        nt.links.new(sep.outputs[0], mix.inputs[0])
        nt.links.new(mix.outputs[2], nt.nodes['Principled BSDF'].inputs['Base Color'])
    body.data.materials.append(m)
    rig = build_armature()
    skin_to(body, rig)
    eyes = build_eyes(rig)
    zip_ = build_zipper(rig, body)
    print('tris', sum(len(p.vertices) - 2 for p in body.data.polygons))
    if os.environ.get('PREVIEW'):
        preview([body, *eyes, zip_])
    if os.environ.get('EXPORT'):
        os.makedirs(os.path.dirname(OUT), exist_ok=True)
        select_only([rig, body, *eyes, zip_], rig)
        bpy.ops.export_scene.gltf(
            filepath=OUT,
            export_format='GLB',
            use_selection=True,
            export_yup=True,
            export_skins=True,
            export_animations=False,
            export_tangents=False,
            export_vertex_color='ACTIVE',
            export_all_vertex_colors=False,
        )
        print('exported', OUT, os.path.getsize(OUT))


main()
