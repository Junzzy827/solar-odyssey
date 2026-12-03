# 主人公の表情（シェイプキー）。館長（kanchou）のやり方：目じるしのまわりの場（ガウス）で頂点を動かす・まばたきは描かれた目を線につぶす・
# あごは蝶番まわりの回転・口角は唇の外側 1/3 ごとゆるやかに。控えめに。
import bpy, bmesh, json, os, math, numpy as np
from mathutils import Vector
S=__import__('os').environ.get('HERO_WORK','/tmp/hero-work')
MM=0.001
def sm(e0,e1,x):
    t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)
def gauss(P,cx,cz,sx,sz):
    g=np.exp(-0.5*(((P[:,0]-cx)/sx)**2+((P[:,2]-cz)/sz)**2))
    return np.where(g>0.04,(g-0.04)/0.96,0)     # すその遠くは 0（動く頂点を顔の近くだけに）

def refine(o,lm):
    """目・口のまわりを細かく割り、口の合わせ目に切れ目の頂点の列を入れる。合わせ目の頂点の番号を返す"""
    # 元のなめらかな法線を頂点に覚えておく（割った頂点にも引きつぐ。割った所が平らな面に見えてしみになったため）
    o.data.shade_smooth()
    N0=np.array([v.normal[:] for v in o.data.vertices])
    a=o.data.attributes.new('n0','FLOAT_VECTOR','POINT'); a.data.foreach_set('vector',N0.ravel())
    bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    zones=[]
    for e in lm['eyes']:
        zones.append((min(e['x'])-5*MM,max(e['x'])+5*MM,min(e['bot'])-6*MM,max(e['top'])+13*MM,e['depth']+0.014))
    cl,cr=lm['corners']
    zones.append((cl-10*MM,cr+10*MM,lm['chin']-4*MM,lm['lipTop']+8*MM,lm['mouthDepth']+0.022))
    def inz(co):
        return any(a<=co.x<=b and c<=co.z<=d and co.y<=dy for a,b,c,d,dy in zones)
    # 顔の肌の塊だけ割る（顔の前に下がる髪の房は割らない）：口のまんなかにいちばん近い頂点から、つながっている所
    seeds=[Vector(((cl+cr)/2,lm['mouthDepth'],lm['seam']))]+[Vector((e['cx'],e['depth'],(max(e['top'])+min(e['bot']))/2)) for e in lm['eyes']]
    starts=[min(bm.verts,key=lambda v:(v.co-cm).length_squared) for cm in seeds]
    skin=set(starts); st=list(starts)
    while st:
        a=st.pop()
        for e in a.link_edges:
            b=e.other_vert(a)
            if b not in skin and inz(b.co): skin.add(b); st.append(b)
    edges=[e for e in bm.edges if e.verts[0] in skin and e.verts[1] in skin]
    if os.environ.get('SUBDIV','1')=='1': bmesh.ops.subdivide_edges(bm,edges=edges,cuts=int(os.environ.get('CUTS','1')),use_grid_fill=True)
    bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
    # 口の合わせ目で切る
    seam=lm['seam']
    # 合わせ目と、そのすぐ上下（±0.15 mm）にも切れ目：閉じているときの暗い線をごく細くする
    for zz in (seam,seam+0.15*MM,seam-0.15*MM):
        faces=[f for f in bm.faces if all(cl+0.8*MM<=v.co.x<=cr-0.8*MM and abs(v.co.z-seam)<4*MM and v.co.y<lm['mouthDepth']+0.012 for v in f.verts)]
        geom=list({v for f in faces for v in f.verts})+list({e for f in faces for e in f.edges})+faces
        bmesh.ops.bisect_plane(bm,geom=geom,plane_co=(0,0,zz),plane_no=(0,0,1),dist=1e-7)
    bmesh.ops.dissolve_degenerate(bm,edges=bm.edges[:],dist=2e-6)
    bm.to_mesh(o.data); bm.free()
    # 割った所の法線がくずれて灰色のしみになる → 手で付けた法線を消し、全体をなめらかな面に
    bpy.context.view_layer.objects.active=o
    if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    o.data.shade_smooth(); o.data.update()
    print('custom normals left:',o.data.has_custom_normals)
    P=np.array([v.co[:] for v in o.data.vertices])
    seamv=np.nonzero((np.abs(P[:,2]-seam)<1e-5)&(P[:,0]>cl)&(P[:,0]<cr)&(P[:,1]<lm['mouthDepth']+0.012))[0]
    print('refine: verts',len(P),'seam verts',len(seamv))
    return seamv

def jaw(P,lm,ang,seamv):
    """あごを開く（ang 度）。唇は口角でつながったまま、だ円に開く"""
    seam=lm['seam']; cl,cr=lm['corners']; xm=(cl+cr)/2; hw=(cr-cl)/2
    H=np.array([0,lm['mouthDepth']+0.065,seam+0.028])
    below=P[:,2]<seam-1e-6
    wx=1-sm(0.030,0.046,np.abs(P[:,0]-xm))
    wz=1-sm(lm['chin']-0.012,lm['chin']-0.028,P[:,2])   # 首は動かさない（下に行くほど 0）
    wz=np.where(P[:,2]<lm['chin']-0.012,1-sm(lm['chin']-0.012,lm['chin']-0.028,P[:,2]),1.0)
    wy=1-sm(H[1]-0.01,H[1]+0.005,P[:,1])
    lipshape=np.clip(1-((P[:,0]-xm)/(hw*1.02))**2,0,1)**0.6       # 合わせ目では口角に向かって 0
    deep=sm(0,0.009,seam-P[:,2])
    w=np.where(below,(lipshape+(1-lipshape)*deep)*wx*wz*wy,0)
    w[seamv]=0.5*lipshape[seamv]
    a=np.radians(ang)*w
    v=P-H; y=v[:,1]*np.cos(a)-v[:,2]*np.sin(a); z=v[:,1]*np.sin(a)+v[:,2]*np.cos(a)
    D=np.zeros_like(P); D[:,1]=y-v[:,1]; D[:,2]=z-v[:,2]
    D[seamv,1]+=0.006*ang/10*lipshape[seamv]          # 合わせ目は口の奥へ（暗い色が見える）
    up=(P[:,2]>=seam)&(P[:,2]<lm['lipTop']+2*MM)&(P[:,1]<lm['mouthDepth']+0.012)
    D[up,2]+=0.0012*ang/10*lipshape[up]                # 上唇も少し上へ
    return D

def blink(P,e,front):
    x=np.array(e['x']); top=np.array(e['top']); bot=np.array(e['bot'])
    t=np.interp(P[:,0],x,top); b=np.interp(P[:,0],x,bot)
    zc=b+0.28*(t-b); U=5.5*MM; L=2.5*MM; z=P[:,2]
    zn=z.copy()
    # まつげの線（まぶたのふち）は細くまとめ、その上の肌を大きくのばしてまぶたにする：g(u)=2u²-u³（上の端でなめらかにつながる）
    m1=(z>=t)&(z<t+U); u=(z[m1]-t[m1])/U; zn[m1]=zc[m1]+(2*u*u-u**3)*(t[m1]+U-zc[m1])
    m2=(z>=zc)&(z<t); zn[m2]=zc[m2]
    m3=(z>=b)&(z<zc); zn[m3]=zc[m3]
    m4=(z>=b-L)&(z<b); zn[m4]=b[m4]-L+(z[m4]-(b[m4]-L))*(zc[m4]-(b[m4]-L))/L
    wx=sm(x.min()-1.5*MM,x.min()+0.5*MM,P[:,0])*(1-sm(x.max()-0.5*MM,x.max()+1.5*MM,P[:,0]))
    D=np.zeros_like(P); D[:,2]=(zn-z)*wx*front
    # とじたまぶたは少し前にふくらむ
    D[:,1]-=0.0012*wx*front*np.exp(-0.5*((z-zc)/(2*MM))**2)*((z>=b-L)&(z<t+U))
    return D

def build(o,lm):
    seamv=refine(o,lm)
    P=np.array([v.co[:] for v in o.data.vertices])
    eyes=sorted(lm['eyes'],key=lambda e:e['cx'])          # [右目(-x), 左目(+x)]
    upper=(P[:,1]<max(e['depth'] for e in eyes)+0.014).astype(float)
    mouthF=(P[:,1]<lm['mouthDepth']+0.02).astype(float)
    cl,cr=lm['corners']; seam=lm['seam']
    C=[np.array([cl,seam]),np.array([cr,seam])]
    def corner(dx_out,dz,dy=0,sx=7*MM,sz=6*MM):
        D=np.zeros_like(P)
        for side,c in ((-1,C[0]),(1,C[1])):
            g=gauss(P,c[0],c[1],sx,sz)*mouthF
            D[:,0]+=side*dx_out*g; D[:,2]+=dz*g; D[:,1]+=dy*g
        return D
    def lips(dz_up,dz_lo,dy=0):
        D=np.zeros_like(P); xm=(cl+cr)/2
        g=gauss(P,xm,seam,(cr-cl)*0.55,4*MM)*mouthF
        D[:,2]+=np.where(P[:,2]>=seam,dz_up,dz_lo)*g; D[:,1]+=dy*g
        return D
    def brows(dz_in,dz_out,dx_in=0):
        D=np.zeros_like(P)
        for e in eyes:
            x=np.array(e['x']); bz=max(e['top'])+9*MM
            inner=x[np.argmin(np.abs(x))]; outer=x[np.argmax(np.abs(x))]
            gi=gauss(P,inner,bz,6*MM,5*MM)*upper; go=gauss(P,outer,bz,7*MM,5*MM)*upper
            D[:,2]+=dz_in*gi+dz_out*go; D[:,0]+=-np.sign(inner)*dx_in*gi
        return D
    def cheeks(dz,dy):
        D=np.zeros_like(P)
        for side,c in ((-1,C[0]),(1,C[1])):
            g=gauss(P,c[0]+side*6*MM,seam+13*MM,10*MM,8*MM)*upper
            D[:,2]+=dz*g; D[:,1]+=dy*g
        return D
    def lowlid(dz):
        D=np.zeros_like(P)
        for e in eyes:
            x=np.array(e['x']); g=gauss(P,e['cx'],min(e['bot'])-1.5*MM,6*MM,1.8*MM)*upper
            D[:,2]+=dz*g
        return D
    # 顔の肌の塊（口のまんなかからつながっている所）だけ動かす。髪の房は動かさない
    E=np.array([e.vertices[:] for e in o.data.edges]); n=len(P)
    import collections
    adj=[[] for _ in range(n)]
    for a_,b_ in E: adj[a_].append(b_); adj[b_].append(a_)
    s0=int(np.argmin(np.linalg.norm(P-np.array([(cl+cr)/2,lm['mouthDepth'],seam]),axis=1)))
    skin=np.zeros(n,bool); skin[s0]=True; q=collections.deque([s0])
    while q:
        a_=q.popleft()
        for b_ in adj[a_]:
            if not skin[b_]: skin[b_]=True; q.append(b_)
    print('face skin verts',int(skin.sum()))
    upper*=skin; mouthF*=skin
    J=lambda a: jaw(P,lm,a,seamv)*skin[:,None]
    K={}
    K['EyeBlinkRight']=blink(P,eyes[0],upper)
    K['EyeBlinkLeft']=blink(P,eyes[1],upper)
    K['Mouth_Open']=J(10)
    # 笑顔：口角を唇の外側 1/3 ごと、ゆるやかに上・外・少し奥へ。頬が上がり、下まぶたが少し上がる
    K['Smile']=corner(1.4*MM,2.2*MM,0.8*MM,sx=8*MM,sz=6*MM)+cheeks(1.0*MM,-0.6*MM)+lowlid(0.6*MM)
    K['Sad']=corner(0,-1.6*MM)+brows(1.6*MM,-0.4*MM)
    K['Angry']=brows(-1.8*MM,0.3*MM,1.0*MM)+lips(-0.5*MM,0.5*MM)+corner(0,-0.6*MM)
    K['Surprised']=brows(2.4*MM,2.0*MM)+J(4)
    K['Vowel_A']=J(8)
    K['Vowel_I']=J(1.5)+corner(2.6*MM,0.4*MM,0.6*MM)
    K['Vowel_U']=J(2)+corner(-3.2*MM,0)+lips(0,0,-2.4*MM)
    K['Vowel_E']=J(4)+corner(1.8*MM,0.2*MM)
    K['Vowel_O']=J(5.5)+corner(-2.4*MM,0)+lips(0,0,-1.6*MM)
    o.shape_key_add(name='Basis')
    for n,D in K.items():
        D[np.linalg.norm(D,axis=1)<2e-5]=0      # ごく小さい動きは 0 に（ファイルが軽くなる）
        print(n,'moving verts',int((np.abs(D).sum(1)>0).sum()))
        k=o.shape_key_add(name=n,from_mix=False); k.data.foreach_set('co',(P+D).ravel()); k.value=0.0   # 新しい Blender は 1 で作る
    # 口の中の暗さ：合わせ目の頂点だけ暗い色（開くと奥が暗く見える。閉じていれば唇の線）
    col=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT')
    C4=np.ones((len(P),4)); xm=(cl+cr)/2; hw=(cr-cl)/2
    f=np.clip(1-((P[seamv,0]-xm)/hw)**2,0,1)**0.7                     # 口角に向かって元の色にもどす（閉じた口角に黒い点が出ないように）
    C4[seamv,:3]=1-f[:,None]*(1-np.array([0.22,0.07,0.07]))
    col.data.foreach_set('color',C4.ravel())
    print('keys',list(K))

def load_lm(who):
    return json.load(open(f'{S}/out/face-lm.json'))[who]
