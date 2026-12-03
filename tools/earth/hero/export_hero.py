import bpy, os, glob, numpy as np
from PIL import Image
S=__import__('os').environ.get('HERO_WORK','/tmp/hero-work'); WHO=os.environ.get('WHO','boy')
CT=int(os.environ.get('CTEX','2048')); NT=int(os.environ.get('NTEX','1024'))
src=glob.glob(f'{S}/in/{WHO}/*.fbm')[0]; tex=f'{S}/out/tex-{WHO}'; os.makedirs(tex,exist_ok=True)
Image.open(f'{S}/out/color-{WHO}-fixed.png' if os.path.exists(f'{S}/out/color-{WHO}-fixed.png') else f'{src}/Color.jpg').convert('RGB').resize((CT,CT),Image.LANCZOS).save(f'{tex}/color.jpg',quality=88)
Image.open(f'{S}/out/normal-{WHO}-fixed.png').convert('RGB').resize((NT,NT),Image.LANCZOS).save(f'{tex}/normal.jpg',quality=88)
rough=Image.open(glob.glob(f'{src}/*roughness.jpg')[0]).convert('L').resize((NT,NT),Image.LANCZOS)
g=np.asarray(rough).astype(float); g=np.clip(g*0.75+255*0.3,0,255)   # 肌がてかりすぎないよう粗く
eg=np.asarray(Image.fromarray(np.load(f'{S}/out/eyegloss-{WHO}.npy')).resize((NT,NT),Image.BILINEAR)).astype(float)/255
g=(g*(1-eg)+45*eg).clip(0,255).astype(np.uint8)   # 目はつやつや   # 肌がてかりすぎないよう少し粗く
orm=np.stack([np.full_like(g,255),g,np.zeros_like(g)],-1); Image.fromarray(orm).save(f'{tex}/orm.jpg',quality=88)
bpy.ops.wm.open_mainfile(filepath=f'{S}/out/rig-{WHO}.blend')
o=bpy.data.objects['Body']
m=bpy.data.materials.new(f'hero_{WHO}'); m.use_nodes=True; nt=m.node_tree; bs=nt.nodes['Principled BSDF']
def img(p,cs):
    n=nt.nodes.new('ShaderNodeTexImage'); n.image=bpy.data.images.load(p); n.image.colorspace_settings.name=cs; return n
c=img(f'{tex}/color.jpg','sRGB'); nt.links.new(c.outputs[0],bs.inputs['Base Color'])
r=img(f'{tex}/orm.jpg','Non-Color'); sp=nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(r.outputs[0],sp.inputs[0])
nt.links.new(sp.outputs[1],bs.inputs['Roughness']); nt.links.new(sp.outputs[2],bs.inputs['Metallic'])
n=img(f'{tex}/normal.jpg','Non-Color'); nm=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(n.outputs[0],nm.inputs['Color']); nt.links.new(nm.outputs[0],bs.inputs['Normal'])
o.data.materials.clear(); o.data.materials.append(m)
# 口の中（歯・舌・袋）は絵を使わない別の材質：色は頂点色、両面
if 'mpart' in o.data.attributes:
    mm=bpy.data.materials.new(f'hero_{WHO}_mouth'); mm.use_nodes=True; b2=mm.node_tree.nodes['Principled BSDF']
    b2.inputs['Base Color'].default_value=(0.78,0.78,0.78,1); b2.inputs['Roughness'].default_value=0.75; b2.inputs['Specular IOR Level'].default_value=0.15   # 口の中は少し暗く、反射をおさえる; mm.use_backface_culling=False
    o.data.materials.append(mm)
    A=np.zeros(len(o.data.vertices),int); o.data.attributes['mpart'].data.foreach_get('value',A)
    MI=np.zeros(len(o.data.polygons),int); o.data.attributes['mface'].data.foreach_get('value',MI); o.data.polygons.foreach_set('material_index',MI)
    o.data.attributes.remove(o.data.attributes['mface'])
    o.data.attributes.remove(o.data.attributes['mpart'])
for u in list(o.data.uv_layers)[1:]: o.data.uv_layers.remove(u)
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.data.objects['Rig'].select_set(True)
bpy.ops.export_scene.gltf(filepath=f'{S}/out/hero-{WHO}.glb',export_format='GLB',use_selection=True,export_image_format='JPEG',export_jpeg_quality=88,export_yup=True,export_tangents=False,export_animations=False,export_skins=True,export_morph=True,export_morph_normal=False,export_vertex_color='ACTIVE')
print('size',os.path.getsize(f'{S}/out/hero-{WHO}.glb'))
