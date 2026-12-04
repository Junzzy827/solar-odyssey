import bpy, os, glob, numpy as np
from PIL import Image
S=__import__('os').environ.get('HERO_WORK','/tmp/hero-work'); WHO=os.environ.get('WHO','boy')
CT=int(os.environ.get('CTEX','2048')); NT=int(os.environ.get('NTEX','1024'))
src=glob.glob(f'{S}/in/{WHO}/*.fbm')[0]; tex=f'{S}/out/tex-{WHO}'; os.makedirs(tex,exist_ok=True)
COL=Image.open(f'{S}/out/color-{WHO}-fixed.png' if os.path.exists(f'{S}/out/color-{WHO}-fixed.png') else f'{src}/Color.jpg').convert('RGB').resize((CT,CT),Image.LANCZOS)
Image.open(f'{S}/out/normal-{WHO}-fixed.png').convert('RGB').resize((NT,NT),Image.LANCZOS).save(f'{tex}/normal.jpg',quality=88)
rough=Image.open(glob.glob(f'{src}/*roughness.jpg')[0]).convert('L').resize((NT,NT),Image.LANCZOS)
g=np.asarray(rough).astype(float); g=np.clip(g*0.75+255*0.3,0,255)   # 肌がてかりすぎないよう粗く
eg=np.asarray(Image.fromarray(np.load(f'{S}/out/eyegloss-{WHO}.npy')).resize((NT,NT),Image.BILINEAR)).astype(float)/255
g=(g*(1-eg)+45*eg).clip(0,255).astype(np.uint8)   # 目はつやつや   # 肌がてかりすぎないよう少し粗く
orm=np.stack([np.full_like(g,255),g,np.zeros_like(g)],-1); Image.fromarray(orm).save(f'{tex}/orm.jpg',quality=88)
bpy.ops.wm.open_mainfile(filepath=f'{S}/out/rig-{WHO}.blend')
o=bpy.data.objects['Body']
# 下唇のふち（lipfix=1）：絵の暗い線を唇の色でぬる。折り返しの帯（lipfix=2）の UV はぬった所のまんなかへ。見本は lipfix=3
if 'lipfix' in o.data.attributes:
    from PIL import ImageDraw
    LFX=np.zeros(len(o.data.polygons),int); o.data.attributes['lipfix'].data.foreach_get('value',LFX)
    uvd=o.data.uv_layers.active.data; arr=np.asarray(COL).astype(float)
    def tri(p): return [(uvd[li].uv[0]*CT,(1-uvd[li].uv[1])*CT) for li in p.loop_indices]
    ref=[]
    for p in o.data.polygons:
        if LFX[p.index]==3:
            u=np.mean(tri(p),axis=0); ref.append(arr[int(np.clip(u[1],0,CT-1)),int(np.clip(u[0],0,CT-1))])
    lipc=tuple(int(c) for c in np.median(np.array(ref),axis=0)) if ref else (190,120,110)
    print('lip colour',lipc,len(ref))
    d=ImageDraw.Draw(COL); best=None
    for p in o.data.polygons:
        if LFX[p.index]==1:
            t=tri(p); d.polygon(t,fill=lipc,outline=lipc)
            e1=np.subtract(t[1],t[0]); e2=np.subtract(t[2],t[0]); a=abs(e1[0]*e2[1]-e1[1]*e2[0])
            if best is None or a>best[0]: best=(a,np.mean(t,axis=0))
    if best is not None:
        cu=(best[1][0]/CT,1-best[1][1]/CT)
        for p in o.data.polygons:
            if LFX[p.index]==2:
                for li in p.loop_indices: uvd[li].uv=cu
    o.data.attributes.remove(o.data.attributes['lipfix'])
COL.save(f'{tex}/color.jpg',quality=88)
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
