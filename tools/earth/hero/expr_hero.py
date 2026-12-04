# 主人公の表情（シェイプキー）。館長（kanchou）のやり方：目じるしのまわりの場（ガウス）で頂点を動かす・まばたきは描かれた目を線につぶす・
# あごは蝶番まわりの回転・口角は唇の外側 1/3 ごとゆるやかに。控えめに。
import bpy, bmesh, json, os, math, numpy as np
from mathutils import Vector
S=__import__('os').environ.get('HERO_WORK','/tmp/hero-work')
MM=0.001
def sm(e0,e1,x):
    t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)
# 口の切れ目の高さ：目じるしの「合わせ目」は上唇の先（いちばん前に出た所）。本当の唇のさかい（溝の底）は、そこから
# 1.5〜2 mm 下・2〜3 mm 奥にある。先の高さで切ると、上唇の裏（先から溝まで）が下唇にくっついて動き、口を開けた時に
# 下唇の前に薄い板が突き出て、付け根が境界線に見えた。→ 溝の底が高さ seam になるように空間をずらして（warp）から
# 切る・キーを作る。最後に元へもどす（unwarp）。
WARP=None; UTUP=0.0
def _ww(z,seam): return 1-sm(4*MM,10*MM,np.abs(z-(seam-1*MM)))
def warp(P):
    if WARP is None: return P
    xs,dl,seam=WARP; Q=P.copy(); Q[:,2]=P[:,2]+np.interp(P[:,0],xs,dl,left=0,right=0)*_ww(P[:,2],seam); return Q
def unwarp(P):
    if WARP is None: return P
    xs,dl,seam=WARP; d=np.interp(P[:,0],xs,dl,left=0,right=0); z=P[:,2].copy()
    for _ in range(40): z=P[:,2]-d*_ww(z,seam)
    Q=P.copy(); Q[:,2]=z; return Q
def find_groove(o,lm):
    from mathutils.bvhtree import BVHTree
    bm=bmesh.new(); bm.from_mesh(o.data); T=BVHTree.FromBMesh(bm)
    cl,cr=lm['corners']; seam=lm['seam']; xm=(cl+cr)/2; hw=(cr-cl)/2
    xs=np.arange(cl,cr+1e-9,0.4*MM); zs=np.arange(seam+0.2*MM,seam-4.0*MM,-0.05*MM); dl=[]
    def dep(x,z):
        h=T.ray_cast(Vector((x,lm['mouthDepth']-0.05,z)),Vector((0,1,0))); return h[0].y if h[0] is not None else np.nan
    for x in xs:
        f=np.array([dep(x,z) for z in zs]); f0=np.nanmin(f[:8]) if np.isfinite(f[:8]).any() else np.nan
        f=np.where(f>f0+6*MM,np.nan,f)     # すき間から奥へ抜けた光線は使わない
        if not np.isfinite(f).any(): dl.append(0.0); continue
        k=int(np.nanargmax(f)); dl.append(seam-zs[k] if f[k]-f0>0.3*MM else 0.0)
    bm.free(); dl=np.array(dl)
    med=np.array([np.median(dl[max(0,i-3):i+4]) for i in range(len(dl))])
    ker=np.exp(-0.5*(np.arange(-6,7)/2.5)**2); ker/=ker.sum(); smo=np.convolve(np.pad(med,6,mode='edge'),ker,mode='valid')
    u=np.abs(xs-xm)/hw; env=sm(0,0.3,1-u)
    out=np.clip(smo,0,3*MM)*env+float(os.environ.get('GROOVEBIAS','0.15'))*MM*env*(smo>0.2*MM)
    print('groove below lip tip (mm): centre %.2f max %.2f'%(out[len(out)//2]/MM,out.max()/MM))
    return xs,out,seam
def gauss(P,cx,cz,sx,sz):
    g=np.exp(-0.5*(((P[:,0]-cx)/sx)**2+((P[:,2]-cz)/sz)**2))
    return np.where(g>0.04,(g-0.04)/0.96,0)     # すその遠くは 0（動く頂点を顔の近くだけに）

def refine(o,lm):
    """目・口のまわりを細かく割り、口の合わせ目に切れ目の頂点の列を入れる。合わせ目の頂点の番号を返す"""
    # 元のなめらかな法線を頂点に覚えておく（割った頂点にも引きつぐ。割った所が平らな面に見えてしみになったため）
    # 女の子の上唇は元の形がでこぼこ（口を開けるとふちがギザギザに見えた）→ 上唇のまわりだけ形をなめらかにする（Taubin：やせない）
    if os.environ.get('LIPSMOOTH','1' if THICK else '0')=='1':
        cl_,cr_=lm['corners']; xm_=(cl_+cr_)/2; hw_=(cr_-cl_)/2; sm_=lm['seam']; top_=lm['lipTop']
        bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
        def wv(c):
            if c.y>lm['mouthDepth']+0.010: return 0.0
            ax=np.clip((hw_+5*MM-abs(c.x-xm_))/(3*MM),0,1)
            az=np.clip((c.z-(sm_+0.4*MM))/(1.2*MM),0,1)*np.clip((top_+6*MM-c.z)/(3*MM),0,1)
            return float(ax*az)
        W={v:wv(v.co) for v in bm.verts}; R=[v for v in bm.verts if W[v]>0]
        for it in range(int(os.environ.get('LIPSMOOTHN','12'))):
            for lam in (0.5,-0.53):
                new_={}
                for v in R:
                    nb=[e.other_vert(v).co for e in v.link_edges]
                    if not nb: continue
                    m_=sum(nb,Vector())/len(nb); new_[v]=v.co+(m_-v.co)*lam*W[v]
                for v,c in new_.items(): v.co=c
        bm.to_mesh(o.data); bm.free(); print('upper lip smoothed verts',len(R))
    o.data.shade_smooth()
    N0=np.array([v.normal[:] for v in o.data.vertices])
    a=o.data.attributes.new('n0','FLOAT_VECTOR','POINT'); a.data.foreach_set('vector',N0.ravel())
    global WARP
    WARP=None
    if MOUTH and os.environ.get('GROOVE','1')=='1':
        WARP=find_groove(o,lm)
        Pw=warp(np.array([v.co[:] for v in o.data.vertices])); o.data.vertices.foreach_set('co',Pw.ravel()); o.data.update()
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
    if MOUTH:   # もとからある口の奥の面（女の子は唇の裏に袋のような面があった）を消す：同じ (x,z) でいちばん前の面より奥のもの
        xm=(cl+cr)/2; hw=(cr-cl)/2; V_=[v for v in bm.verts if abs(v.co.x-xm)<hw*1.1 and abs(v.co.z-seam)<9*MM and v.co.y<lm['mouthDepth']+0.03]
        # 正面から見えない面（唇の裏・もとからある口の奥）だけを消す：正面からの光線でいちばん手前の面の奥行きを測り、
        # それより奥にある面を消す。正面から見える形は変わらない
        from mathutils.bvhtree import BVHTree
        bm.faces.ensure_lookup_table(); T=BVHTree.FromBMesh(bm)
        def fdepth(x,z):
            h=T.ray_cast(Vector((x,lm['mouthDepth']-0.05,z)),Vector((0,1,0)))
            return h[0].y if h[0] is not None else 9
        GAP=float(os.environ.get('HIDDEN','0.6'))*MM; cache={}
        def hidden(v):
            k=v.index
            if k not in cache: cache[k]=v.co.y>fdepth(v.co.x,v.co.z)+GAP
            return cache[k]
        bm.verts.index_update()
        def inb(f):
            c=f.calc_center_median(); return abs(c.x-xm)<hw*1.3 and abs(c.z-seam)<15*MM and c.y<lm['mouthDepth']+0.04
        kill=[f for f in bm.faces if inb(f) and all(hidden(v) for v in f.verts)]
        # 下唇の上面（上向きの面、表より奥）：開くと口の中にぎざぎざに見えるので消す（閉じた口では上唇の下の細い影の線になる）
        UP=float(os.environ.get('LIPTOP','0.8'))*MM
        def liptop(f):
            c=f.calc_center_median()
            return abs(c.x-xm)<hw*float(os.environ.get('LIPTOPW','0.75')) and seam-3*MM<c.z<seam+0.2*MM and f.normal.z>0.35 and c.y>fdepth(c.x,seam+0.5*MM)+UP and c.y>fdepth(c.x,c.z)+0.3*MM   # 正面から見えている下唇の面は残す
        setback=fdepth(xm,seam-1.5*MM)-fdepth(xm,seam+0.5*MM); print('mouth: lower lip set back %.1f mm'%(setback/MM))
        if THICK:   # 下唇の上面が奥まで作ってある顔（女の子）だけ
            bm.normal_update(); kill=list(set(kill)|{f for f in bm.faces if liptop(f)})
        # 溝の底から奥へのびる、もとの口の中の残りの面（正面から見えない）：折り返しの帯と重なって、ちらつく点々に見えた
        if WARP is not None:
            def stub(f):
                c=f.calc_center_median()
                return abs(c.x-xm)<hw*0.98 and abs(c.z-seam)<2.5*MM and c.y<lm['mouthDepth']+0.03 and c.y>fdepth(c.x,c.z)+0.3*MM
            st=[f for f in bm.faces if stub(f)]; print('mouth: removed stub faces behind the groove',len(st)); kill=list(set(kill)|set(st))
        bmesh.ops.delete(bm,geom=kill,context='FACES')
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
        print('mouth: removed inner faces',len(kill))
    # 合わせ目と、そのすぐ上下（±0.15 mm）にも切れ目：閉じているときの暗い線をごく細くする
    for zz in (seam,seam+0.15*MM,seam-0.15*MM):
        faces=[f for f in bm.faces if all(cl+0.8*MM<=v.co.x<=cr-0.8*MM and abs(v.co.z-seam)<4*MM and v.co.y<lm['mouthDepth']+0.012 for v in f.verts)]
        geom=list({v for f in faces for v in f.verts})+list({e for f in faces for e in f.edges})+faces
        bmesh.ops.bisect_plane(bm,geom=geom,plane_co=(0,0,zz),plane_no=(0,0,1),dist=1e-7)
    bmesh.ops.dissolve_degenerate(bm,edges=bm.edges[:],dist=2e-6)
    parts=mouth_parts(bm,lm) if MOUTH else None
    bm.to_mesh(o.data); bm.free()
    # 割った所の法線がくずれて灰色のしみになる → 手で付けた法線を消し、全体をなめらかな面に
    bpy.context.view_layer.objects.active=o
    if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    o.data.shade_smooth(); o.data.update()
    print('custom normals left:',o.data.has_custom_normals)
    P=np.array([v.co[:] for v in o.data.vertices])
    seamv=np.nonzero((np.abs(P[:,2]-seam)<1.5e-6)&(P[:,0]>cl)&(P[:,0]<cr)&(P[:,1]<lm['mouthDepth']+0.012))[0]
    lo=np.zeros(len(P),bool)
    if parts is not None:
        lo[parts['seam_lo']]=True
        # 口の中の部品は、いまのなめらかな法線を n0 に（顔の法線を n0 から付け直すため）
        n=len(P); N=np.empty(n*3); o.data.attributes['n0'].data.foreach_get('vector',N); N=N.reshape(-1,3)
        idx=parts['idx']; N[idx]=np.array([o.data.vertices[i].normal[:] for i in idx])
        N[idx[parts['kind']==1]]=np.array((0,-0.94,0.34))   # 口の袋は法線を前向きにそろえる（口角の面だけ真っ黒な三角に見えた）。暗さは頂点色でつける
        o.data.attributes['n0'].data.foreach_set('vector',N.ravel())
        # 下唇の上の面：閉じた口のときの法線（奥・上向き）のままだと、口を開けた時に暗い帯になって隙間に見えた。
        # 合わせ目に近いほど法線を前向きに寄せる（閉じた口では、もともと見えにくい所）
        NB=float(os.environ.get('LIPNRM','0.8')); LBN=float(os.environ.get('LIPNRMW','3.0'))*MM
        if NB>0:
            xm_=(cl+cr)/2; hw_=(cr-cl)/2
            m=(np.abs(P[:,0]-xm_)<hw_)&(P[:,2]<=seam+1e-5)&(P[:,2]>seam-LBN)&(P[:,1]<lm['mouthDepth']+0.008)
            m[idx]=False; m[seamv]&=lo[seamv]
            w=NB*np.clip((P[m,2]-(seam-LBN))/LBN,0,1)*np.clip(1-((P[m,0]-xm_)/hw_)**2,0,1)**0.5
            N[m]=N[m]*(1-w[:,None])+np.array([0,-0.85,0.5])*w[:,None]; N[m]/=np.linalg.norm(N[m],axis=1,keepdims=True)
            o.data.attributes['n0'].data.foreach_set('vector',N.ravel()); print('lower lip normals tilted',int(m.sum()))
        # 下唇の裏の折り返しは、つながる唇のふちと同じ向きの法線から始める（法線の向きが急に変わって境目の線に見えた）
        ns=parts['nsrc']
        if len(ns):
            k=ns[:,2]==-1; a_=ns[k]; f=np.array([1.0,0.85,0.6,0.3])[np.clip(a_[:,3],0,3)][:,None]
            N[a_[:,0]]=N[a_[:,1]]*f+N[a_[:,0]]*(1-f); N[a_[:,0]]/=np.linalg.norm(N[a_[:,0]],axis=1,keepdims=True)+1e-12
            o.data.attributes['n0'].data.foreach_set('vector',N.ravel())
        mp=o.data.attributes.new('mpart','INT','POINT'); A=np.zeros(n,int); A[idx]=parts['kind']; mp.data.foreach_set('value',A)
    print('refine: verts',len(P),'seam verts',len(seamv),'lower copies',int(lo[seamv].sum()))
    return seamv,lo,parts

MOUTH=os.environ.get('MOUTH','1')=='1'
THICK=os.environ.get('THICKLIP','1' if os.environ.get('WHO')=='girl' else '0')=='1'   # 女の子は唇の上面と口の奥がもとから作ってあった
SPLITD=float(os.environ.get('SPLITD','6.0'))   # 唇の表からこの深さ（mm）までの合わせ目を切る
GUM=(0.80,0.42,0.42); TOOTH=(1.0,0.98,0.93); TONGUE=(0.78,0.36,0.36)
def mouth_parts(bm,lm):
    """口の中：合わせ目を切りはなし、奥に口の袋（赤く奥ほど暗い）・上の歯・下の歯・舌を足す。
    返すのは足した頂点の番号・色・あごの動きの重み、合わせ目の下側の頂点"""
    seam=lm['seam']; cl,cr=lm['corners']; xm=(cl+cr)/2; hw=(cr-cl)/2; md=lm['mouthDepth']
    sv=[v for v in bm.verts if abs(v.co.z-seam)<1e-6 and cl<v.co.x<cr and v.co.y<md+0.012]
    S_=set(sv)
    # 唇の表面の奥行き（x ごと）
    # 表の面だけ（女の子は唇の裏にも頂点の列があった）：x ごとにいちばん前の奥行き
    xa=np.array([v.co.x for v in sv]); ya=np.array([v.co.y for v in sv])
    bins=np.arange(cl,cr+0.5*MM,0.5*MM); xs=[];ys=[]
    for b0 in bins:
        m=(xa>=b0)&(xa<b0+0.5*MM)
        if m.any(): xs.append(b0+0.25*MM); ys.append(ya[m].min())
    xs=np.array(xs); ys=np.array(ys)
    ylip=lambda x: np.interp(x,xs,ys)
    sv=[v for v in sv if v.co.y<float(ylip(v.co.x))+SPLITD*MM]; S_=set(sv)
    es=[e for e in bm.edges if e.verts[0] in S_ and e.verts[1] in S_]
    bmesh.ops.split_edges(bm,edges=es)
    # まだ合わせ目をまたいでいる面（切れなかった細い面）は、開くとのびた柱に見えるので消す
    cross=[f for f in bm.faces if min(v.co.z for v in f.verts)<seam-1e-6 and max(v.co.z for v in f.verts)>seam+1e-6
           and abs(f.calc_center_median().x-xm)<hw*0.95 and f.calc_center_median().y<float(ylip(f.calc_center_median().x))+SPLITD*MM]
    # 消すと閉じた口に小さな穴があく（口角の近くに暗い四角が見えた）。合わせ目からのはみ出しがごく小さい面は、はみ出した頂点を
    # この面だけのものに分けて合わせ目の高さへ寄せ、上か下のどちらかにまるごと入れる。大きくまたぐ面だけ消す
    kept=0; dead=[]
    for f in cross:
        low=f.calc_center_median().z<seam
        off=[v for v in f.verts if (v.co.z>seam+1e-6 if low else v.co.z<seam-1e-6)]
        if max(abs(v.co.z-seam) for v in off)>float(os.environ.get('CROSSSNAP','0.4'))*MM: dead.append(f); continue
        for v in off:
            nv_=bmesh.utils.face_vert_separate(f,v) if len(v.link_faces)>1 else v
            if nv_ is not None: nv_.co.z=seam
        kept+=1
    bmesh.ops.delete(bm,geom=dead,context='FACES'); print('mouth: crossing faces snapped',kept,'removed',len(dead))
    # 合わせ目の面の上に寝ている、高さのない細い面（上下どちらでもない）も消す：残ると上と下をつないでのびる
    flat=[f for f in bm.faces if all(abs(v.co.z-seam)<2e-6 for v in f.verts) and abs(f.calc_center_median().x-xm)<hw*1.0
          and f.calc_center_median().y<float(ylip(f.calc_center_median().x))+SPLITD*MM]
    bmesh.ops.delete(bm,geom=flat,context='FACES'); print('mouth: removed in-plane faces',len(flat))
    # 面を消してできた下唇のふち（合わせ目より最大 0.8 mm 下）は合わせ目の高さまで上げる：閉じた口の線にすき間が見えた（男の子）
    if os.environ.get('SEAL','1')=='1':
        bnd0={v for e in bm.edges if len(e.link_faces)==1 for v in e.verts}; ns_=0
        for v in bnd0:
            if 1e-6<=seam-v.co.z<float(os.environ.get('NEARSEAM','800'))*1e-6 and cl<v.co.x<cr and v.co.y<float(ylip(v.co.x))+float(os.environ.get('SEALD','1.0'))*MM and all(f.calc_center_median().z<seam for f in v.link_faces):   # いちばん前の列だけ（奥の列まで上げると、口の中に肌色の壁が立った：女の子）
                v.co.z=seam; ns_+=1
        print('mouth: lower lip edge sealed verts',ns_)
    bm.verts.ensure_lookup_table()
    def classify():
        lo_v=[]; up_v=[]; both=[]
        for v in bm.verts:
            if abs(v.co.z-seam)<1e-6 and cl<v.co.x<cr and v.co.y<float(ylip(v.co.x))+SPLITD*MM and v.link_faces:
                zs_=[f.calc_center_median().z<seam for f in v.link_faces]
                (lo_v if all(zs_) else up_v if not any(zs_) else both).append(v)
        return lo_v,up_v,both
    lo_v,up_v,both=classify()
    # 辺ではなく頂点 1 つだけで上下がつながっている所（もとの形が入り組んだ所）は split_edges で切れず、開くと上下に
    # のびた柱になる → 下側の面だけ頂点を分けて、同じ位置の下側どうしをまとめる
    if both:
        nv=[]
        for v in both:
            for f in [f for f in v.link_faces if f.calc_center_median().z<seam]:
                nv.append(bmesh.utils.face_vert_separate(f,v))
        nv=[v for v in nv if v is not None and v.is_valid]
        bmesh.ops.remove_doubles(bm,verts=nv,dist=1e-9)
        bm.verts.ensure_lookup_table(); n0_=len(both)
        lo_v,up_v,both=classify(); print('mouth: point-joined seam verts split',n0_,'left',len(both))
    new=[]   # (vert, color, jaw weight, kind)
    MF=bm.faces.layers.int.new('mface')
    def V(co,col,jw,kind):
        v=bm.verts.new(co); new.append((v,col,jw,kind)); return v
    def F(vs):
        f=bm.faces.new(vs); f[MF]=1; return f
    def grid(rows,closed=False):
        cols=len(rows[0])
        for i in range(len(rows)-1):
            for j in range(cols if closed else cols-1):
                a,b=rows[i][j],rows[i][(j+1)%cols]; c,d=rows[i+1][(j+1)%cols],rows[i+1][j]
                F((a,b,c,d))
    # 唇の厚み：合わせ目のまわりに残っている面が、表からどこまで奥にあるか（女の子は唇の上面が奥まで作ってあった）
    def back(z0,z1):
        ys_=[v.co.y-float(ylip(v.co.x)) for v in bm.verts if z0<=v.co.z<=z1 and abs(v.co.x-xm)<0.4*hw and v.co.y<md+0.03 and v.link_faces]
        return max(ys_) if ys_ else 0
    lowBack=back(seam-3*MM,seam-1e-6); upBack=back(seam+1e-6,seam+3*MM)
    print('lip depth: upper %.1f mm, lower %.1f mm'%(upBack/MM,lowBack/MM))
    LO=max(0,lowBack-2.5*MM)   # 下の歯・舌をこれだけ奥へ
    # 唇の裏：切り口から奥へまるく折り返す帯（紙のように薄く見えないように）。合わせ目の頂点につなぐので唇といっしょに動く。
    # 帯の奥のはしは口の袋の中まで入れて、唇と口の中のあいだにすき間ができないようにする。口角に向かって短く（丸い弧）
    # 唇と口の中の境目をくっきりさせない：手前の2段は唇の絵（テクスチャ）をそのまま続け、頂点色でだんだん暗く。奥の2段から口の中の材質
    NSRC=[]
    UVL=bm.loops.layers.uv.active
    # 下唇の上のふち：絵（テクスチャ）には口を閉じた時の暗い線が合わせ目の下まで描いてあり、口を開けると下唇の内側に
    # 沿った境目の線に見えた。UV を動かすと別の島の絵を拾ってしまうので、面に印（lipfix）を付け、書き出しの時に絵のその三角形を唇の色でぬる
    LF=bm.faces.layers.int.new('lipfix'); CR=float(os.environ.get('CREASE','1.0'))*MM
    loset=set(lo_v); n_=0
    LIPH=(seam-lm.get('lipBottom',seam-9*MM)) if os.environ.get('LIPH') is None else float(os.environ['LIPH'])*MM
    def inband(v): return (v in loset or (seam-CR<v.co.z<seam-1e-6)) and abs(v.co.x-xm)<hw*0.98 and v.co.y<float(ylip(v.co.x))+2*MM
    for f in bm.faces:
        if sum(inband(v) for v in f.verts)>=2: f[LF]=1; n_+=1
        elif (lambda c: seam-4*MM<c.z<seam-1.5*MM and abs(c.x-xm)<0.5*hw and c.y<float(ylip(c.x))+1.5*MM)(f.calc_center_median()): f[LF]=3   # 唇の色の見本
        elif (lambda c: seam-LIPH<c.z<seam+0.2*MM and abs(c.x-xm)<float(os.environ.get('LIPW','1.4'))*hw and c.y<float(ylip(c.x))+6*MM)(f.calc_center_median()): f[LF]=4   # 下唇ぜんたい：法線の絵のでこぼこ（生成モデルのむら）をならす所
    print('lower lip crease faces',n_)
    # 唇の絵は合わせ目の上に暗い線が描いてあるので、合わせ目から少し唇の側へ入った所の色（UV）を使う
    # 下唇の裏は前から見えるので、口の中の色にはせず、唇のピンクから少しずつ赤くするだけ（黒い帯に見えて隙間に見えた）
    ROLLS={1:((0.5,0.35,(0.34,0.14,0.13)),(1.4,0.75,(0.26,0.09,0.08)),(2.8,0.95,(0.20,0.06,0.05)),(4.6,1.0,(0.16,0.045,0.04))),
           -1:((0.6,0.10,(1.0,1.0,1.0)),(1.4,0.35,(0.85,0.72,0.72)),(2.2,0.80,(0.74,0.52,0.51)),(2.9,1.50,(0.60,0.36,0.35)))}
    RW=float(os.environ.get('ROLLW','0.94'))
    NTEX={1:0,-1:3}   # 上唇の裏は影なので、はじめから口の中の暗い色
    UVL=bm.loops.layers.uv.active
    def uvof(v,sg):
        best=None
        for e in v.link_edges:
            o_=e.other_vert(v); dz_=sg*(o_.co.z-v.co.z)
            if dz_>0.3*MM and o_.link_loops and (best is None or dz_>best[0]): best=(dz_,o_)
        w=best[1] if best else v
        return tuple(w.link_loops[0][UVL].uv) if w.link_loops else (0.0,0.0)
    # 合わせ目のごくわずか下（数 µm）にある下唇の頂点も帯の出発点に入れる：入れないと、帯は合わせ目の頂点どうしをまっすぐ結び、
    # 口を開くとそのあいだの頂点だけ余分に下がって、舌の前に暗いすき間の線が見えた（男の子）
    NEAR=float(os.environ.get('NEARSEAM','800'))*1e-6
    bnd={v for e in bm.edges if len(e.link_faces)==1 for v in e.verts}   # 面を消してできた下唇のふち（合わせ目より少し下）も、ふちなら入れる
    near=[v for v in bm.verts if 1e-6<=seam-v.co.z<NEAR and cl<v.co.x<cr and v in bnd and v.co.y<float(ylip(v.co.x))+SPLITD*MM]
    print('near-seam lower verts',len(near))
    nx=np.array(sorted(v.co.x for v in near)) if near else np.zeros(0)
    def lone(v):   # すぐ横（0.15 mm 以内）に本当のふちの頂点がある合わせ目の頂点は使わない（帯が小さく段になる）
        if not len(nx): return True
        i=np.searchsorted(nx,v.co.x); return min(abs(nx[j]-v.co.x) for j in (max(i-1,0),min(i,len(nx)-1)))>0.15*MM
    for vs,sg in ((up_v,1),([v for v in lo_v if lone(v)]+near,-1)):
        # いちばん前の列だけ（溝の底では合わせ目の頂点が前後に何列もあり、全部を x の順につなぐと帯がジグザグになって点々に見えた）
        row0=sorted([v for v in vs if abs(v.co.x-xm)<RW*hw and v.co.y<float(ylip(v.co.x))+float(os.environ.get('ROWTOL','0.6'))*MM],key=lambda v:v.co.x)
        print('roll row',sg,len(row0),'of',len([v for v in vs if abs(v.co.x-xm)<RW*hw]))
        if len(row0)<3: continue
        def inward(v,d,dz):   # 口のまんなかの奥へ向かう（口角の近くで頬から突き出ないように）
            u=abs(v.co.x-xm)/(RW*hw); t=max(0.0,1-u*u)**0.8; dx=(xm-v.co.x)*0.6; n=np.hypot(dx,1.0)
            return (v.co.x+dx/n*d*t,v.co.y+1.0/n*d*t,v.co.z+sg*dz*t)
        rows=[row0]+[[V(inward(v,d*MM,dz*MM),c,0,5) for v in row0] for d,dz,c in ROLLS[sg]]
        for ri,r in enumerate(rows[1:]):
            for v,src in zip(r,row0): NSRC.append((v,src,sg,ri))
        uv0=[uvof(v,sg) for v in row0]
        for i in range(len(rows)-1):
            for j in range(len(row0)-1):
                q=(rows[i][j],rows[i][j+1],rows[i+1][j+1],rows[i+1][j])
                if i<NTEX[sg]:   # 唇の絵のまま
                    f=bm.faces.new(q); f.normal_update()
                    if sg<0: f[LF]=2
                    if f.normal.dot(Vector((0,-0.5,-sg)))<0: f.normal_flip()   # 唇の材質は片面だけ描く：口の開いた側を表に（逆だと消えて黒い線に見えた）
                    for lp in f.loops:
                        jj=j if lp.vert in (rows[i][j],rows[i+1][j]) else j+1
                        lp[UVL].uv=uv0[jj]
                else: F(q)
    # 口の袋：ふちは唇の裏（上は浅く、下はあごといっしょに動く所まで深く）
    rx=hw*0.97; rzu=3.2*MM; rzd=12*MM; DEP=17*MM; NT=28
    rings=[]
    for v_ in (0,0.25,0.5,0.7,0.85,0.95):
        sc=np.sqrt(max(1-v_*v_,0.02)); ring=[]
        for k in range(NT):
            t=2*np.pi*k/NT; st=np.sin(t)
            x=xm+rx*sc*np.cos(t); z=seam+(rzu if st>0 else rzd)*sc*st
            y=float(ylip(x))+2.2*MM+5*MM*max(0,-st)+1.5*MM*max(0,st)+5.0*MM*np.cos(t)**4+LO*max(0,-st)+DEP*v_   # 口角のあたりは深く（頬や下唇から出ないように）
            ls=max(0.0,1-((x-xm)/hw)**2)**1.2; jw=(1-sm(seam-4*MM,seam+0.8*MM,z))*(ls+(1-ls)*v_)   # 口角の近くは唇と同じだけしか動かない
            dark=v_**0.6; col=tuple(np.array((0.30,0.09,0.09))*(1-dark)+np.array((0.11,0.03,0.03))*dark)
            ring.append(V((x,y,z),col,jw,1))
        rings.append(ring)
    grid(rings,closed=True)
    back=V((xm,float(ylip(xm))+2.2*MM+DEP,seam-3*MM),(0.05,0.01,0.01),0.6,1)
    for k in range(NT): F((rings[-1][k],rings[-1][(k+1)%NT],back))
    # 歯：前・下・後ろの面がある細い帯。歯と歯のあいだは少し暗く。上は歯ぐき
    def teeth(x0,x1,ztop,zbot,yoff,jw,n=8,th=1.4*MM,gum=True,upper=True):
        cols=[];xsx=[]
        for i in range(n):
            for f in (0.02,0.5,0.98): xsx.append(x0+(x1-x0)*(i+f)/n); cols.append(0.82 if f!=0.5 else 1.0)
        zs=[ztop,ztop+(zbot-ztop)*0.35,zbot] if upper else [zbot,zbot+(ztop-zbot)*0.35,ztop]
        edge=zbot if upper else ztop
        def row(z,dy,c0):
            sc_=lambda i: (0.18*MM if cols[i]<1 else 0)*(1 if upper else -1) if abs(z-edge)<1e-9 else 0
            e4=lambda x: (abs(x-xm)/(x1-xm))**4
            lift=lambda x: (1 if upper else -1)*e4(x)*1.5*MM if abs(z-edge)<1e-9 else 0   # はしの歯は短く
            return [V((x,float(ylip(x))+yoff+dy+((x-xm)/hw)**2*1.2*MM+e4(x)*4.0*MM-(0.25*MM if cols[i]==1 and dy==0 else 0),z+sc_(i)+lift(x)),c0(i),jw,2 if upper else 3) for i,x in enumerate(xsx)]
        g=lambda i: GUM
        sh=1.0 if upper else 0.7      # 下の歯は上の歯と唇の影
        tc=lambda i: tuple(np.array(TOOTH)*(0.9+0.1*cols[i])*sh*(1-0.5*((xsx[i]-xm)/hw)**2)*(1-0.85*(abs(xsx[i]-xm)/(x1-xm))**4))   # 奥（口角側）ほど暗い
        front=[row(zs[0],0,g if gum else tc),row(zs[1],0,tc),row(zs[2],0,tc)]
        backr=[row(zs[2],th,tc),row(zs[1],th,tc),row(zs[0],th,g if gum else tc)]
        grid(front+backr)
        for j in (0,-1):   # はしのふた（中が見えて裏の面が白く光らないように）
            for r in range(2): F((front[r][j],front[r+1][j],backr[1-r][j],backr[2-r][j]))
    SLIT=THICK   # 下唇の上面を消した顔：閉じたときすき間から歯が見えないよう、歯を合わせ目から離す
    # 上の歯は、閉じた口では合わせ目より上にかくす（すき間から白く見えた）。口を開くキーで UTUP だけ下ろす
    global UTUP
    UTUP=((0.9 if SLIT else 1.6)+0.3)*MM if WARP is not None else 0.0
    teeth(xm-hw*0.66,xm+hw*0.66,seam+3.4*MM+UTUP,seam+(-0.9 if SLIT else -1.6)*MM+UTUP,2.6*MM,0.0,upper=True)
    teeth(xm-hw*0.6,xm+hw*0.6,seam+(-2.0 if (SLIT or WARP is not None) else -0.6)*MM,seam-3.4*MM-(1.0*MM if (SLIT or WARP is not None) else 0),3.4*MM+LO,1.0,n=8,upper=False)   # 下唇の折り返し（奥へ 2.9 mm）より奥に
    # 舌：平たいだ円体。前は明るく、奥ほど暗く
    c=np.array((xm,float(ylip(xm))+(10.0-float(os.environ.get('TONGUEFWD','0.8')))*MM+LO,seam-3.5*MM)); R=np.array((hw*0.62,7.5*MM,2.4*MM))
    rows=[]
    for a in np.linspace(-np.pi/2,np.pi/2,9)[1:-1]:
        r=[]
        for k in range(16):
            b=2*np.pi*k/16; d=np.array((np.cos(a)*np.cos(b),np.cos(a)*np.sin(b),np.sin(a)))
            q=c+R*d; dark=sm(c[1]-R[1],c[1]+R[1],q[1])*0.8
            r.append(V(tuple(q),tuple(np.array(TONGUE)*(1-dark)),1.0,4))
        rows.append(r)
    grid(rows,closed=True)
    bot=V(tuple(c-np.array((0,0,R[2]))),TONGUE,1.0,4); top=V(tuple(c+np.array((0,0,R[2]))),TONGUE,1.0,4)
    for k in range(16):
        F((rows[0][(k+1)%16],rows[0][k],bot)); F((rows[-1][k],rows[-1][(k+1)%16],top))
    bm.verts.index_update()
    return {'nsrc':np.array([(v.index,src.index,sg,ri) for v,src,sg,ri in NSRC],int).reshape(-1,4),'idx':np.array([v.index for v,_,_,_ in new]),'col':np.array([c for _,c,_,_ in new]),'jw':np.array([w for _,_,w,_ in new]),
            'kind':np.array([k for _,_,_,k in new]),'seam_lo':np.array([v.index for v in lo_v],int),'ylip':(xs,ys)}

def jaw(P,lm,ang,seamv,lo=None):
    """あごを開く（ang 度）。唇は口角でつながったまま、だ円に開く"""
    seam=lm['seam']; cl,cr=lm['corners']; xm=(cl+cr)/2; hw=(cr-cl)/2
    H=np.array([0,lm['mouthDepth']+0.065,seam+0.028])
    below=P[:,2]<seam-1e-6
    wx=1-sm(0.030,0.046,np.abs(P[:,0]-xm))
    wz=1-sm(lm['chin']-0.012,lm['chin']-0.028,P[:,2])   # 首は動かさない（下に行くほど 0）
    wz=np.where(P[:,2]<lm['chin']-0.012,1-sm(lm['chin']-0.012,lm['chin']-0.028,P[:,2]),1.0)
    wy=1-sm(H[1]-0.01,H[1]+0.005,P[:,1])
    lipshape=np.clip(1-((P[:,0]-xm)/(hw*1.02))**2,0,1)**1.2       # 合わせ目では口角に向かって 0（なめらかに：口角の奥が角ばらないように）
    deep=sm(0,0.009,seam-P[:,2])
    w=np.where(below,(lipshape+(1-lipshape)*deep)*wx*wz*wy,0)
    if lo is not None and lo[seamv].any():
        up_=seamv[~lo[seamv]]; lo_=seamv[lo[seamv]]
        w[up_]=0; w[lo_]=(lipshape[lo_])*wx[lo_]*wz[lo_]*wy[lo_]
    else: w[seamv]=0.5*lipshape[seamv]
    a=np.radians(ang)*w
    v=P-H; y=v[:,1]*np.cos(a)-v[:,2]*np.sin(a); z=v[:,1]*np.sin(a)+v[:,2]*np.cos(a)
    D=np.zeros_like(P); D[:,1]=y-v[:,1]; D[:,2]=z-v[:,2]
    if lo is None or not lo[seamv].any(): D[seamv,1]+=0.006*ang/10*lipshape[seamv]          # 合わせ目は口の奥へ（暗い色が見える）
    # 上唇も少し上へ。上のはしで急に 0 にすると、上唇のふちに段ができてギザギザに見えた（女の子）→ なめらかに減らす
    mu=P[:,2]>seam+1e-6
    mu[seamv]=True if (lo is None or not lo[seamv].any()) else ~lo[seamv]   # 下唇の側の合わせ目は上げない（上げると下唇のふちに薄いひれが立った）
    wu=mu*(1-sm(lm['lipTop'],lm['lipTop']+6*MM,P[:,2]))*(1-sm(lm['mouthDepth']+0.008,lm['mouthDepth']+0.016,P[:,1]))
    lsu=np.clip(1-((P[:,0]-xm)/(hw*1.15))**2,0,1)**1.2
    D[:,2]+=0.0012*ang/10*lsu*wu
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
    seamv,lo,parts=refine(o,lm)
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
    dd=np.linalg.norm(P-np.array([(cl+cr)/2,lm['mouthDepth'],seam]),axis=1)
    if parts is not None: dd[parts['idx']]=9
    s0=int(np.argmin(dd))
    skin=np.zeros(n,bool); skin[s0]=True; q=collections.deque([s0])
    while q:
        a_=q.popleft()
        for b_ in adj[a_]:
            if not skin[b_]: skin[b_]=True; q.append(b_)
    print('face skin verts',int(skin.sum()))
    upper*=skin; mouthF*=skin
    # 唇の折り返しの帯は、閉じた口では合わせ目にたたんでおく（すき間から白っぽい面が見えた）。口を開くキーで広げる
    RC=None
    if parts is not None and len(parts['nsrc']) and os.environ.get('ROLLFOLD','1')=='1':
        RI=parts['nsrc'][:,0]; RC=(P[parts['nsrc'][:,1]]-P[RI])*0.95
    def J(a):
        D=jaw(P,lm,a,seamv,lo)*skin[:,None]
        if parts is not None:   # 口の中の下の部分（下の歯・舌・袋の下）も、あごと同じ蝶番で回す
            H=np.array([0,lm['mouthDepth']+0.065,seam+0.028]); keep=parts['kind']!=5; i=parts['idx'][keep]; ang=np.radians(a)*parts['jw'][keep]
            v=P[i]-H; y=v[:,1]*np.cos(ang)-v[:,2]*np.sin(ang); z=v[:,1]*np.sin(ang)+v[:,2]*np.cos(ang)
            D[i,1]=y-v[:,1]; D[i,2]=z-v[:,2]
            D[parts['idx'][parts['kind']==2],2]-=UTUP*sm(0,4,a)
            if RC is not None: D[RI]-=RC*sm(0,3,a)
        return D
    K={}
    K['EyeBlinkRight']=blink(P,eyes[0],upper)
    K['EyeBlinkLeft']=blink(P,eyes[1],upper)
    K['Mouth_Open']=J(10)
    if os.environ.get('DBGSTRETCH'):
        Dm=np.linalg.norm(K['Mouth_Open'],axis=1); sset=set(seamv.tolist()); c_=0
        for p_ in o.data.polygons:
            vs=list(p_.vertices)
            if Dm[vs].max()-Dm[vs].min()>0.004 and np.ptp(P[vs],axis=0).max()<0.004:
                c_+=1
                if c_<=10: print('STRETCH',[(round((P[k,2]-seam)*1e6,2),'seam' if k in sset else '-','lo' if lo[k] else '-',bool(skin[k]),round(Dm[k]*1e3,1)) for k in vs])
        print('STRETCH faces',c_)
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
    Pb=P.copy()
    if RC is not None: Pb[RI]+=RC
    Pr=unwarp(Pb); o.data.vertices.foreach_set('co',Pr.ravel()); o.data.update()
    o.shape_key_add(name='Basis')
    for n,D in K.items():
        D[np.linalg.norm(D,axis=1)<2e-5]=0      # ごく小さい動きは 0 に（ファイルが軽くなる）
        print(n,'moving verts',int((np.abs(D).sum(1)>0).sum()))
        mv_=np.abs(D).sum(1)>0; Q=Pr.copy(); Q[mv_]=unwarp((Pb+D)[mv_]); k=o.shape_key_add(name=n,from_mix=False); k.data.foreach_set('co',Q.ravel()); k.value=0.0   # 新しい Blender は 1 で作る
    # 口の中の暗さ：合わせ目の頂点だけ暗い色（開くと奥が暗く見える。閉じていれば唇の線）
    col=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT')
    C4=np.ones((len(P),4)); xm=(cl+cr)/2; hw=(cr-cl)/2
    f=np.clip(1-((P[seamv,0]-xm)/hw)**2,0,1)**0.7                     # 口角に向かって元の色にもどす（閉じた口角に黒い点が出ないように）
    C4[seamv,:3]=1-f[:,None]*(1-np.array([0.95,0.90,0.89]))   # 唇のふちに暗い線を引かない（折り返しで奥へ暗くする）
    # 上唇の裏（先から溝の底まで）：下を向いた面なので影にする（明るいままだと、上唇の下に薄いピンクの線に見えた）
    if WARP is not None:
        dl=np.interp(P[:,0],WARP[0],WARP[1],left=0,right=0)
        m=(P[:,2]>seam-1e-6)&(P[:,2]<seam+dl+0.3*MM)&(dl>0.2*MM)&(P[:,1]<lm['mouthDepth']+0.012)&(np.abs(P[:,0]-xm)<hw)&~lo
        t=np.clip((P[m,2]-seam)/np.maximum(dl[m],1e-6),0,1.2)
        C4[m,:3]*=(0.38+0.62*sm(0.25,1.1,t))[:,None]
        print('upper lip underside shaded',int(m.sum()))
    if parts is not None:
        C4[parts['idx'],:3]=parts['col']
    if parts is not None and os.environ.get('DBGCOL'):   # 確かめ用：部品ごとに色分け
        pal=np.array([(1,1,1),(1,0,0),(0,0,1),(0,1,0),(1,1,0),(1,0,1)]); C4[parts['idx'],:3]=pal[parts['kind']]
    col.data.foreach_set('color',C4.ravel())
    print('keys',list(K))

def load_lm(who):
    return json.load(open(f'{S}/out/face-lm.json'))[who]
