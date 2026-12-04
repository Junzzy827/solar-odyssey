import bpy, os, glob, numpy as np
from PIL import Image
S=__import__('os').environ.get('HERO_WORK','/tmp/hero-work'); WHO=os.environ.get('WHO','boy')
CT_OUT=int(os.environ.get('CTEX','2048')); NT=int(os.environ.get('NTEX','1024'))
CT=4096   # 色の絵は元の 4096 のまま手直しし、書き出すときに CT_OUT へ縮める（顔の細かい絵 face.webp は 4096 から取る）
src=glob.glob(f'{S}/in/{WHO}/*.fbm')[0]; tex=f'{S}/out/tex-{WHO}'; os.makedirs(tex,exist_ok=True)
COL=Image.open(f'{S}/out/color-{WHO}-fixed.png' if os.path.exists(f'{S}/out/color-{WHO}-fixed.png') else f'{src}/Color.jpg').convert('RGB').resize((CT,CT),Image.LANCZOS)
NRM=Image.open(f'{S}/out/normal-{WHO}-fixed.png').convert('RGB').resize((NT,NT),Image.LANCZOS)
rough=Image.open(glob.glob(f'{src}/*roughness.jpg')[0]).convert('L').resize((NT,NT),Image.LANCZOS)
g=np.asarray(rough).astype(float); g=np.clip(g*0.75+255*0.3,0,255)   # 肌がてかりすぎないよう粗く
eg=np.asarray(Image.fromarray(np.load(f'{S}/out/eyegloss-{WHO}.npy')).resize((NT,NT),Image.BILINEAR)).astype(float)/255
g=(g*(1-eg)+45*eg).clip(0,255).astype(np.uint8)   # 目はつやつや   # 肌がてかりすぎないよう少し粗く
ORM_G=g; EYE_B=(eg*255).astype(np.uint8)   # orm は材質を作るところで書く（R に髪、B に目の重みを入れるため）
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
    d=ImageDraw.Draw(COL); dn=ImageDraw.Draw(NRM); best=None   # 法線の絵もそこは平らに（肌のざらつきが、のびた面で点々の帯に見えた）
    for p in o.data.polygons:
        if LFX[p.index]==1:
            t=tri(p); d.polygon(t,fill=lipc,outline=lipc)
            tn=[(a_*NT/CT,b_*NT/CT) for a_,b_ in t]; dn.polygon(tn,fill=(128,128,255),outline=(128,128,255))
            e1=np.subtract(t[1],t[0]); e2=np.subtract(t[2],t[0]); a=abs(e1[0]*e2[1]-e1[1]*e2[0])
            if best is None or a>best[0]: best=(a,np.mean(t,axis=0))
    # 下唇ぜんたい（lipfix=3,4）：法線の絵のこまかいでこぼこをならす（男の子の下唇が、あれた肌のようにぼこぼこに見えた）
    from PIL import ImageFilter
    mk=Image.new('L',(NT,NT),0); dm=ImageDraw.Draw(mk)
    for p in o.data.polygons:
        if LFX[p.index] in (1,3,4): dm.polygon([(a_*NT/CT,b_*NT/CT) for a_,b_ in tri(p)],fill=255,outline=255)
    k=float(os.environ.get('LIPFLAT','0.85')); mk=mk.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.5)).point(lambda v:int(v*k))
    NRM=Image.composite(Image.new('RGB',(NT,NT),(128,128,255)),NRM,mk); print('lip normal flattened px',int((np.asarray(mk)>0).sum()))
    # 色の絵も、下唇の中だけでぼかす（口角の近くの白っぽいまだら）。島の外の色がまざらないよう、印の中だけの平均にする
    CB=float(os.environ.get('LIPBLUR','0'))
    if CB>0:
        mc=Image.new('L',(CT,CT),0); dc=ImageDraw.Draw(mc)
        for p in o.data.polygons:
            if LFX[p.index] in (1,3,4): dc.polygon(tri(p),fill=255,outline=255)
        R=float(os.environ.get('LIPBLURR','7'))*CT/2048
        m=np.asarray(mc).astype(np.float32)/255; c=np.asarray(COL).astype(np.float32)
        bm_=np.asarray(mc.filter(ImageFilter.GaussianBlur(R))).astype(np.float32)/255
        bc=np.stack([np.asarray(Image.fromarray((c[...,i]*m).astype(np.uint8)).filter(ImageFilter.GaussianBlur(R))).astype(np.float32) for i in range(3)],-1)/np.maximum(bm_,1e-3)[...,None]
        k=(m*CB)[...,None]; COL=Image.fromarray(np.clip(c*(1-k)+bc*k,0,255).astype(np.uint8))
    if best is not None:
        cu=(best[1][0]/CT,1-best[1][1]/CT)
        for p in o.data.polygons:
            if LFX[p.index]==2:
                for li in p.loop_indices: uvd[li].uv=cu
    o.data.attributes.remove(o.data.attributes['lipfix'])
COL.resize((CT_OUT,CT_OUT),Image.LANCZOS).save(f'{tex}/color.jpg',quality=88)
# 主人公の見た目（アプリの heroLook.ts）：orm の R = 髪の重み、B = 目の重み（G はざらつき）。金属感は使わない（アプリで 0 にする）
# 髪：頭（女の子は長い髪の届く肩まで）の面の中で、髪の色（茶色・こい・暗い）の所
import colorsys
o.data.update(); uvd_=o.data.uv_layers.active.data
HZ=float(os.environ.get('HAIRZ','0.80' if WHO=='boy' else '0.62'))
mz=Image.new('L',(NT,NT),0); dz=ImageDraw.Draw(mz) if 'ImageDraw' in dir() else None
from PIL import ImageDraw as _ID, ImageFilter as _IF
dz=_ID.Draw(mz)
for p in o.data.polygons:
    if p.material_index==0 and p.center.z>HZ:
        dz.polygon([(uvd_[li].uv[0]*NT,(1-uvd_[li].uv[1])*NT) for li in p.loop_indices],fill=255,outline=255)
c_=np.asarray(COL.resize((NT,NT),Image.BILINEAR)).astype(float)/255
mx=c_.max(-1); mn=c_.min(-1); v_=mx; s_=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
rr,gg,bb=c_[...,0],c_[...,1],c_[...,2]
hue=np.degrees(np.arctan2(np.sqrt(3)*(gg-bb),2*rr-gg-bb))%360
def ss(e0,e1,x): t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)
hairw=ss(0.40,0.50,s_)*(1-ss(0.44,0.54,v_))*ss(8,16,hue)*(1-ss(36,44,hue))   # かばんの革ひも（少し明るい茶）は入れない
hairw*=np.asarray(mz.filter(_IF.GaussianBlur(1))).astype(float)/255
H_R=(np.asarray(Image.fromarray((hairw*255).astype(np.uint8)).filter(_IF.GaussianBlur(0.8)))).astype(np.uint8)
print('hair texels %.1f%%'%(100*(H_R>128).mean()))
# 目玉の中心（アプリで目のつやを丸い目玉として光らせる）：face-lm の目の位置から、表面の少し奥
import json
LMJ=json.load(open(f'{S}/out/face-lm.json'))[WHO]; R_EYE=float(os.environ.get('EYER','0.0085'))
eyes=[]
for e in LMJ['eyes']:
    xs=np.array(e['x']); i=int(np.argmin(np.abs(xs-e['cx']))); zc=(e['top'][i]+e['bot'][i])/2
    eyes.append([e['cx'],e['depth']+R_EYE*0.75,zc])
o['heroEyes']=json.dumps({'centers':eyes,'r':R_EYE}); print('eyes',eyes)
# 目：法線の絵に丸い目玉のふくらみを描く（目は顔に描いた絵なので、平らなままだと光が目に映らない）。目の中心から外向きの向きを、
# 面ごとの絵の向き（接空間）に直して書く。まわりの肌とは目の重みでなめらかにつなぐ
if os.environ.get('EYEDOME','1')=='1':
    o.data.calc_loop_triangles(); NA=np.asarray(NRM).astype(float).copy(); ew=EYE_B.astype(float)/255; nd=0
    for t in o.data.loop_triangles:
        if o.data.polygons[t.polygon_index].material_index!=0: continue
        Pc=np.array([o.data.vertices[v].co[:] for v in t.vertices])
        Cn=np.mean(Pc,axis=0)
        ce=min(eyes,key=lambda c:np.linalg.norm(Cn-np.array(c)))
        if np.linalg.norm(Cn-np.array(ce))>R_EYE*1.6: continue
        U=np.array([uvd_[li].uv[:] for li in t.loops])
        e1=Pc[1]-Pc[0]; e2=Pc[2]-Pc[0]; d1=U[1]-U[0]; d2=U[2]-U[0]; det=d1[0]*d2[1]-d2[0]*d1[1]
        if abs(det)<1e-12: continue
        T=(e1*d2[1]-e2*d1[1])/det; B=(e2*d1[0]-e1*d2[0])/det; N=np.cross(e1,e2); N/=np.linalg.norm(N)+1e-12
        T=T-N*np.dot(N,T); T/=np.linalg.norm(T)+1e-12; Bs=np.sign(np.dot(np.cross(N,T),B)) or 1.0; Bo=np.cross(N,T)*Bs
        px=U*np.array([NT,NT]); px[:,1]=NT-px[:,1]
        x0,y0=np.floor(px.min(0)).astype(int); x1,y1=np.ceil(px.max(0)).astype(int)
        for yy in range(max(y0,0),min(y1+1,NT)):
            for xx in range(max(x0,0),min(x1+1,NT)):
                q=np.array([xx+0.5,yy+0.5]); v0=px[1]-px[0]; v1=px[2]-px[0]; v2=q-px[0]
                dd=v0[0]*v1[1]-v1[0]*v0[1]
                if abs(dd)<1e-9: continue
                b1=(v2[0]*v1[1]-v1[0]*v2[1])/dd; b2=(v0[0]*v2[1]-v2[0]*v0[1])/dd
                if b1<-0.02 or b2<-0.02 or b1+b2>1.02: continue
                Pp=Pc[0]+b1*(Pc[1]-Pc[0])+b2*(Pc[2]-Pc[0]); nn=Pp-np.array(ce); nn/=np.linalg.norm(nn)+1e-12
                ts=np.array([np.dot(nn,T),np.dot(nn,Bo),max(np.dot(nn,N),0.2)]); ts/=np.linalg.norm(ts)
                w=ew[yy,xx]
                if w<=0: continue
                old=NA[yy,xx]/127.5-1; nv=old*(1-w)+ts*w; nv/=np.linalg.norm(nv)+1e-12
                NA[yy,xx]=(nv+1)*127.5; nd+=1
    NRM=Image.fromarray(np.clip(NA,0,255).astype(np.uint8)); NRM.save(f'{tex}/normal.jpg',quality=88); print('eye dome texels',nd)
orm=np.stack([H_R,ORM_G,EYE_B],-1); Image.fromarray(orm).save(f'{tex}/orm.jpg',quality=92)
NRM.save(f'{tex}/normal.jpg',quality=88)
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
# 顔の細かい絵（face.webp）：顔を正面から写した 2 つめの UV（属性 _FACEUV）と、そこに描いた 1024 の絵。
# 体の絵（2048 の 1 枚）では顔が 2〜3 % しかなく、目やまつげがにじむ → 元の 4096 の絵から顔だけ取り直し、
# 少しくっきりさせて、頬の赤みを足す。アプリ（heroLook.ts）は透明度の分だけ体の絵の上にのせる。
# 正面から見えない面・髪・口の中には使わない（_FACEUV を絵の外に置き、そこは透明）
if os.environ.get('FACE','1')=='1':
    FT=int(os.environ.get('FTEX','1024')); me=o.data; me.calc_loop_triangles()
    ez=float(np.mean([e[2] for e in eyes])); HW=float(os.environ.get('FACEW','0.068'))
    fz0=ez-HW*1.25; fsz=2*HW   # 正方形：横 ±HW、縦はあごの下から額まで
    def fuv(co): return ((co[0]+HW)/fsz,(co[2]-fz0)/fsz)
    uva=me.uv_layers[0].data
    Hn=H_R.astype(float)/255
    pc=np.zeros((len(me.polygons),3)); me.polygons.foreach_get('center',pc.ravel())
    pn=np.zeros((len(me.polygons),3)); me.polygons.foreach_get('normal',pn.ravel())
    ok=np.zeros(len(me.polygons),bool)
    for p in me.polygons:
        if p.material_index!=0 or pn[p.index,1]>-0.2: continue
        u,v=fuv(pc[p.index])
        if not (0.01<u<0.99 and 0.01<v<0.99): continue
        uv=np.mean([uva[li].uv[:] for li in p.loop_indices],axis=0)
        if Hn[int(np.clip((1-uv[1])*NT,0,NT-1)),int(np.clip(uv[0]*NT,0,NT-1))]>0.3: continue
        ok[p.index]=True
    # 頂点ごと：正面から写した位置（_FACEUV）と、まわりの面がみな使える面か（_FACEW、1 か 0。境目の頂点は 0 で、そこへ向けて薄れる）
    vw=np.ones(len(me.vertices),np.float32)
    for p in me.polygons:
        if not ok[p.index]:
            for vi in p.vertices: vw[vi]=0
    co=np.zeros((len(me.vertices),3)); me.vertices.foreach_get('co',co.ravel())
    lay=me.attributes.new('_FACEUV','FLOAT2','POINT'); lay.data.foreach_set('vector',np.stack([(co[:,0]+HW)/fsz,(co[:,2]-fz0)/fsz],-1).astype(np.float32).ravel())
    lw_=me.attributes.new('_FACEW','FLOAT','POINT'); lw_.data.foreach_set('value',vw)
    C4=np.asarray(COL).astype(np.float32); T4=C4.shape[0]
    def samp(u,v):   # 4096 の色を線形補間で
        x=np.clip(u*T4-0.5,0,T4-1.001); y=np.clip((1-v)*T4-0.5,0,T4-1.001); x0=np.floor(x).astype(int); y0=np.floor(y).astype(int); fx=(x-x0)[...,None]; fy=(y-y0)[...,None]
        return (C4[y0,x0]*(1-fx)*(1-fy)+C4[y0,x0+1]*fx*(1-fy)+C4[y0+1,x0]*(1-fx)*fy+C4[y0+1,x0+1]*fx*fy)
    RGB=np.zeros((FT,FT,3),np.float32); A=np.zeros((FT,FT),np.float32); ZB=np.full((FT,FT),9.0,np.float32)
    def rast(t):
        P=np.array([fuv(me.vertices[vi].co) for vi in t.vertices])*FT; P[:,1]=FT-P[:,1]
        x0,y0=np.floor(P.min(0)).astype(int); x1,y1=np.ceil(P.max(0)).astype(int)
        x0=max(x0,0); y0=max(y0,0); x1=min(x1,FT-1); y1=min(y1,FT-1)
        if x1<x0 or y1<y0: return None
        gx,gy=np.meshgrid(np.arange(x0,x1+1)+0.5,np.arange(y0,y1+1)+0.5)
        v0=P[1]-P[0]; v1=P[2]-P[0]; dd=v0[0]*v1[1]-v1[0]*v0[1]
        if abs(dd)<1e-9: return None
        b1=((gx-P[0,0])*v1[1]-v1[0]*(gy-P[0,1]))/dd; b2=(v0[0]*(gy-P[0,1])-(gx-P[0,0])*v0[1])/dd
        ins=(b1>=-1e-4)&(b2>=-1e-4)&(b1+b2<=1+1e-4)
        if not ins.any(): return None
        b0=1-b1-b2; Y=np.array([me.vertices[vi].co[1] for vi in t.vertices])
        dep=(b0*Y[0]+b1*Y[1]+b2*Y[2])[ins]
        return gy[ins].astype(int),gx[ins].astype(int),b0[ins],b1[ins],b2[ins],dep
    tris=[t for t in me.loop_triangles if ok[t.polygon_index]]
    R=[rast(t) for t in tris]
    for r in R:   # 1 回目：いちばん手前の深さ（前は -Y）
        if r is None: continue
        yy,xx,_,_,_,dep=r; np.minimum.at(ZB,(yy,xx),dep)
    # 2 回目：手前に見えている所だけ色を取る。ほとんどが奥に隠れている面（唇の折り返し・まぶたの裏など）は使わない
    EPS=float(os.environ.get('FACEEPS','0.0006'))
    vis=np.zeros(len(me.polygons)); tot=np.zeros(len(me.polygons))
    for t,r in zip(tris,R):
        if r is None: continue
        yy,xx,b0,b1,b2,dep=r; front=dep<=ZB[yy,xx]+EPS
        vis[t.polygon_index]+=front.sum(); tot[t.polygon_index]+=len(dep)
        if not front.any(): continue
        U=np.array([uva[li].uv[:] for li in t.loops])
        uu=b0*U[0,0]+b1*U[1,0]+b2*U[2,0]; vv=b0*U[0,1]+b1*U[1,1]+b2*U[2,1]
        fw=-pn[t.polygon_index,1]; w=float(np.clip((fw-0.45)/0.3,0,1)); w=w*w*(3-2*w)   # 横を向いた面（あご・頬の外）は元の絵へ
        f=front; RGB[yy[f],xx[f]]=samp(uu[f],vv[f]); A[yy[f],xx[f]]=w
    hid=(tot>0)&(vis<0.6*tot); ok&=~hid
    for p in me.polygons:
        if hid[p.index]:
            for vi in p.vertices: vw[vi]=0
    # 境目の頂点をもう 1 列 0 にする（隠れた面と接する面が、手前の面の色を半分ひろって白いふちになった：鼻のわき・あご）
    for _ in range(int(os.environ.get('FACERING','1'))):
        z_=vw.copy()
        for p in me.polygons:
            if min(vw[vi] for vi in p.vertices)==0:
                for vi in p.vertices: z_[vi]=0
        vw=z_
    lw_.data.foreach_set('value',vw)
    CNT=(A>0).astype(np.int16)
    print('hidden faces',int(hid.sum()))
    # へりはやわらかく（体の絵へなめらかにもどる）。色は透明な所へ少しにじませておく（ミップマップで黒がまざらないよう）
    # あごから下は元の絵へもどす（正面から写すと、下を向いた面がのびて、あごの線に筋が出た）
    zz=fz0+(1-(np.arange(FT)+0.5)/FT)*fsz; A*=np.clip((zz-LMJ['chin']-0.004)/0.012,0,1)[:,None].astype(np.float32)
    Ai=Image.fromarray((A*255).astype(np.uint8)).filter(_IF.MinFilter(11)).filter(_IF.GaussianBlur(4))
    A=np.asarray(Ai).astype(np.float32)/255
    has=(CNT>=1)
    img=Image.fromarray(np.clip(RGB,0,255).astype(np.uint8)); m_=Image.fromarray((has*255).astype(np.uint8))
    for _ in range(6):
        big=img.filter(_IF.MaxFilter(3)) if False else img.filter(_IF.GaussianBlur(2)); mb=m_.filter(_IF.GaussianBlur(2))
        a_=np.asarray(img).astype(np.float32); b_=np.asarray(big).astype(np.float32); ma=np.asarray(m_).astype(np.float32)/255; mbb=np.asarray(mb).astype(np.float32)[...,None]/255
        fill=b_/np.maximum(mbb,1e-3)
        a_=np.where(ma[...,None]>0.5,a_,fill); img=Image.fromarray(np.clip(a_,0,255).astype(np.uint8)); m_=Image.fromarray(((ma>0.5)|(mbb[...,0]>0.05)).astype(np.uint8)*255)
    # くっきり：元の絵を 4 倍ほどにのばしているので、のばした分のにじみを少しもどす
    US=float(os.environ.get('FACESHARP','0.45'))
    img=img.filter(_IF.UnsharpMask(radius=3,percent=int(US*100),threshold=1))
    c=np.asarray(img).astype(np.float32)
    # 頬の赤み（junji さん 2026-12-04「頬の赤みとかもうっすら」）：目の下・少し外側に、やわらかい楕円
    BL=float(os.environ.get('BLUSH','0.35'))
    gx,gy=np.meshgrid((np.arange(FT)+0.5)/FT*fsz-HW,fz0+(1-(np.arange(FT)+0.5)/FT)*fsz)
    bw=np.zeros((FT,FT),np.float32)
    for e in eyes:
        cxx=e[0]*1.18; czz=e[2]-0.027
        bw=np.maximum(bw,np.exp(-(((gx-cxx)/0.0125)**2+((gy-czz)/0.0085)**2)))
    tint=np.array([1.0,0.80,0.80],np.float32)
    c=c*(1-(bw*BL)[...,None])+c*tint*(bw*BL)[...,None]
    # 唇：少しだけ血色を足す（肌と同じ色に見えて、表情がぼやける）
    LP=float(os.environ.get('LIPTINT','0.25')); LM=LMJ
    cxs=LM['corners']; lc=(LM['lipTop']+LM['lipBot'])/2; lh=max(LM['lipTop']-LM['lipBot'],0.004)
    lw=np.exp(-(((gx-(cxs[0]+cxs[1])/2)/((cxs[1]-cxs[0])*0.45))**4+((gy-lc)/(lh*1.6))**4))
    red=np.clip((c[...,0]-c[...,1])/np.maximum(c[...,0],1)-0.28,0,0.3)/0.3   # もともと赤みのある所（唇）だけ
    k=(lw*red*LP)[...,None]; c=c*(1-k)+c*np.array([1.0,0.84,0.86],np.float32)*k
    c=np.clip(c,0,255).astype(np.uint8)
    out=np.dstack([c,(A*255).astype(np.uint8)])
    out[0,:,3]=out[-1,:,3]=out[:,0,3]=out[:,-1,3]=0
    Image.fromarray(out,'RGBA').save(f'{tex}/face.webp',quality=90,method=6)
    print('face texture', FT, 'covered %.1f%%'%(100*(A>0.5).mean()), 'faces', int(ok.sum()), 'bytes', os.path.getsize(f'{tex}/face.webp'))
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.data.objects['Rig'].select_set(True)
bpy.ops.export_scene.gltf(filepath=f'{S}/out/hero-{WHO}.glb',export_format='GLB',use_selection=True,export_image_format='JPEG',export_jpeg_quality=88,export_yup=True,export_tangents=False,export_animations=False,export_skins=True,export_morph=True,export_morph_normal=False,export_vertex_color='ACTIVE',export_extras=True,export_attributes=True)
print('size',os.path.getsize(f'{S}/out/hero-{WHO}.glb'))
