# 顔を正面から見た平らな絵（各画素がテクスチャのどの UV か）を作る
import bpy, glob, os, numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from PIL import Image
S=__import__('os').environ.get('HERO_WORK','/tmp/hero-work')
STEP=float(os.environ.get('STEP','0.0001')); TAG=os.environ.get('TAG','')
for WHO in ['boy','girl']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=glob.glob(f'{S}/in/{WHO}/*.fbx')[0])
    o=[x for x in bpy.data.objects if x.type=='MESH'][0]; me=o.data
    me.calc_loop_triangles()
    tris=[t for t in me.loop_triangles]
    verts=[v.co for v in me.vertices]
    bvh=BVHTree.FromPolygons(verts,[t.vertices for t in tris])
    uvl=me.uv_layers[0].data
    zc=0.915 if WHO=='boy' else 0.905
    ZT=float(os.environ.get('ZT','0.035')); ZB=float(os.environ.get('ZB','-0.035')); XW=float(os.environ.get('XW','0.06'))
    xs=np.arange(-XW,XW,STEP); zs=np.arange(zc+ZT,zc+ZB,-STEP)
    UV=np.full((len(zs),len(xs),2),np.nan,np.float32); DEP=np.full((len(zs),len(xs)),np.nan,np.float32)
    for j,z in enumerate(zs):
        for i,x in enumerate(xs):
            loc,n,fi,d=bvh.ray_cast(Vector((x,-1,z)),Vector((0,1,0)))
            if fi is None: continue
            t=tris[fi]; a,b,c=[verts[k] for k in t.vertices]
            # 重心座標
            v0=b-a; v1=c-a; v2=loc-a
            d00=v0.dot(v0); d01=v0.dot(v1); d11=v1.dot(v1); d20=v2.dot(v0); d21=v2.dot(v1); den=d00*d11-d01*d01
            if den==0: continue
            bv=(d11*d20-d01*d21)/den; bw=(d00*d21-d01*d20)/den; bu=1-bv-bw
            uv=bu*np.array(uvl[t.loops[0]].uv)+bv*np.array(uvl[t.loops[1]].uv)+bw*np.array(uvl[t.loops[2]].uv)
            UV[j,i]=uv; DEP[j,i]=loc.y
    np.save(f'{S}/out/faceuv{TAG}-{WHO}.npy',UV); np.save(f'{S}/out/facedep{TAG}-{WHO}.npy',DEP)
    tex=np.asarray(Image.open(glob.glob(f'{S}/in/{WHO}/*.fbm/Color.jpg')[0]).convert('RGB'))
    T=tex.shape[0]
    ok=~np.isnan(UV[...,0])
    px=np.clip((UV[...,0]*T).astype(int),0,T-1); py=np.clip(((1-UV[...,1])*T).astype(int),0,T-1)
    img=np.zeros(UV.shape[:2]+(3,),np.uint8); img[ok]=tex[py[ok],px[ok]]
    Image.fromarray(img).save(f'{S}/out/faceproj{TAG}-{WHO}.png')
    print(WHO,img.shape, 'uv range', np.nanmin(UV[...,0]),np.nanmax(UV[...,0]),np.nanmin(UV[...,1]),np.nanmax(UV[...,1]))
