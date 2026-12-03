# 主人公（Tripo の子ども）に人の骨を付ける。高さ 1 に正規化された A ポーズ、前が -Y、左が +X。
import bpy, bmesh, glob, os, sys, math, json, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector
S=__import__('os').environ.get('HERO_WORK','/tmp/hero-work')
WHO=os.environ.get('WHO','boy')
LMCO=None

def load():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=glob.glob(f'{S}/in/{WHO}/*.fbx')[0])
    o=[x for x in bpy.data.objects if x.type=='MESH'][0]
    o.name='Body'; o.data.name='Body'
    # 首から下だけ三角形を減らす（DECIM 倍）。顔を細かく割って増えた分をここで返す（CI の SwiftShader で町が重くなった）
    global LMCO
    LMCO=np.array([v.co[:] for v in o.data.vertices])   # 関節の位置は減らす前の頂点で測る（減らすと股や脚の断面がずれた）
    r=float(os.environ.get('DECIM','0.6' if WHO=='girl' else '1'))   # 男の子は脚が細く減らすと角ばった
    if r<1:
        g=o.vertex_groups.new(name='dec'); g.add([v.index for v in o.data.vertices if v.co.z<float(os.environ.get('DECZ','0.74'))],1.0,'REPLACE')
        m=o.modifiers.new('dec','DECIMATE'); m.ratio=r; m.vertex_group='dec'; m.vertex_group_factor=1.0
        bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='dec'); o.vertex_groups.remove(o.vertex_groups['dec'])
        print('decimated tris',sum(len(p.vertices)-2 for p in o.data.polygons))
    global CHIN
    CHIN=None
    if os.environ.get('EXPR','1')=='1':
        import expr_hero; expr_hero.S=S; lm=expr_hero.load_lm(WHO); expr_hero.build(o,lm); CHIN=lm['chin']
    # 脚を少し長く（LEG 倍）：足首より上・腰より下だけをのばし、全体を高さ 1 にもどす（靴・上半身の形はそのまま）
    k=float(os.environ.get('LEG','1'))
    if k!=1:
        P=np.array([v.co[:] for v in o.data.vertices]); z=P[:,2]
        za=0.075; zw=float(os.environ.get('WAIST','0.45'))
        z2=np.where(z<za,z,np.where(z<zw,za+(z-za)*k,z+(zw-za)*(k-1)))
        P[:,2]=z2; P/=z2.max()
        z=LMCO[:,2]; LMCO[:,2]=np.where(z<za,z,np.where(z<zw,za+(z-za)*k,z+(zw-za)*(k-1))); LMCO/=z2.max()
        o.data.vertices.foreach_set('co',P.ravel())
        M=z2.max()
        if o.data.shape_keys:
            for kb in o.data.shape_keys.key_blocks:
                Q=np.empty(len(o.data.vertices)*3); kb.data.foreach_get('co',Q); Q=Q.reshape(-1,3); z=Q[:,2]
                Q[:,2]=np.where(z<za,z,np.where(z<zw,za+(z-za)*k,z+(zw-za)*(k-1))); Q/=M
                kb.data.foreach_set('co',Q.ravel())
        o.data.update()
        if CHIN is not None: CHIN=(CHIN+(zw-za)*(k-1))/M
    # 顔は覚えておいたなめらかな法線を使う（それ以外は今の形の法線）
    if 'n0' in o.data.attributes and CHIN is not None:
        n=len(o.data.vertices); N=np.empty(n*3); o.data.attributes['n0'].data.foreach_get('vector',N); N=N.reshape(-1,3)
        N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
        P=np.array([v.co[:] for v in o.data.vertices]); C=np.array([v.normal[:] for v in o.data.vertices])
        face=(P[:,2]>CHIN-0.03)
        C[face]=N[face]
        o.data.normals_split_custom_set_from_vertices([tuple(x) for x in C])
        o.data.attributes.remove(o.data.attributes['n0'])
    return o

def landmarks(o):
    co=LMCO if LMCO is not None else np.array([v.co[:] for v in o.data.vertices])
    def sl(z,w=0.006,m=None):
        s=co[np.abs(co[:,2]-z)<w]
        return s if m is None else s[m(s)]
    # 股：両脚のあいだ（x≈0）に頂点が出てくるいちばん低い高さ
    crotch=None
    for z in np.arange(0.15,0.6,0.005):
        s=sl(z,0.004)
        if len(s) and (np.abs(s[:,0])<0.008).any(): crotch=z; break
    # 首：横幅がいちばん細い所（0.78〜0.9）
    best=(9,0)
    for z in np.arange(0.78,0.86,0.005):
        s=sl(z,0.004,lambda s:s[:,1]<np.median(s[:,1]))
        if len(s):
            w=np.ptp(s[:,0])
            if w<best[0]: best=(w,z)
    neckz=best[1]
    # 肩の高さ：首の付け根より下で横幅が急に広がる所
    L={}
    def legc(z):
        for w in (0.008,0.015,0.03,0.05):
            s=sl(z,w,lambda s:(s[:,0]>0.01)&(s[:,0]<0.16))
            if len(s)>8: return s.mean(0)
    hipz=crotch+0.045
    ank=0.062
    knz=ank+(hipz-ank)*0.47
    hipc=legc(crotch-0.03); knc=legc(knz); ac=legc(0.085)
    foot=co[(co[:,2]<0.05)&(co[:,0]>0.02)]
    toe_y=foot[:,1].min()
    L['leftUpperLeg']=(hipc[0]*0.92, hipc[1], hipz)
    L['leftLowerLeg']=(knc[0], knc[1]-0.004, knz)
    L['leftFoot']=(ac[0], ac[1]+0.01, ank)
    L['leftToes']=(ac[0]+0.005, toe_y*0.55+ac[1]*0.45, 0.018)
    L['leftToeEnd']=(ac[0]+0.008, toe_y+0.005, 0.015)
    # 体の中心線
    def torso(z): 
        s=sl(z,0.006,lambda s:np.abs(s[:,0])<0.06); return s.mean(0)
    for n,z in [('hips',hipz+0.01),('spine',hipz+0.08),('chest',hipz+0.18),('upperChest',hipz+0.27),('neck',neckz-0.02),('head',neckz+0.035)]:
        c=torso(z); L[n]=(0,c[1],z)
    L['headTop']=(0,L['head'][1],co[:,2].max())
    # 腕：胴から離れた外側の塊（x の隙間の向こう）をたどる
    pts=[]
    for z in np.arange(0.40,0.74,0.01):
        s=sl(z,0.005,lambda s:s[:,0]>0)
        if len(s)<5: continue
        xs=np.sort(s[:,0]); gaps=np.diff(xs); i=gaps.argmax()
        if gaps[i]>0.008: 
            arm=s[s[:,0]>xs[i]+1e-6]; pts.append(arm.mean(0))
    pts=np.array(pts)
    tipz=co[co[:,0]>0.15][:,2].min()
    tip=co[co[:,0]>0.15][co[co[:,0]>0.15][:,2].argmin()]
    # 直線をあてはめ
    c=pts.mean(0); u,sv,vt=np.linalg.svd(pts-c); d=vt[0]; d=d if d[2]>0 else -d   # 上向き
    shz=neckz-0.065
    t=(shz-c[2])/d[2]; sh=c+d*t
    sh[0]=min(sh[0],0.125)
    tip_on=c+d*((tip[2]-c[2])/d[2])
    wrist=tip_on+d*0.085
    elbow=sh+(wrist-sh)*0.52
    L['leftShoulder']=(0.018,L['upperChest'][1],shz+0.005)
    L['leftUpperArm']=tuple(sh); L['leftLowerArm']=tuple(elbow); L['leftHand']=tuple(wrist); L['leftHandEnd']=tuple(tip_on)
    for k in list(L):
        if k.startswith('left'):
            x,y,z=L[k]; L['right'+k[4:]]=(-x,y,z)
    return {k:Vector(v) for k,v in L.items()}

PARENT={'hips':None,'spine':'hips','chest':'spine','upperChest':'chest','neck':'upperChest','head':'neck',
 'leftShoulder':'upperChest','leftUpperArm':'leftShoulder','leftLowerArm':'leftUpperArm','leftHand':'leftLowerArm',
 'leftUpperLeg':'hips','leftLowerLeg':'leftUpperLeg','leftFoot':'leftLowerLeg','leftToes':'leftFoot'}
for k,v in list(PARENT.items()):
    if k.startswith('left'): PARENT['right'+k[4:]]=('right'+v[4:]) if v.startswith('left') else v
TAIL={'hips':'spine','spine':'chest','chest':'upperChest','upperChest':'neck','neck':'head','head':'headTop',
 'Shoulder':'UpperArm','UpperArm':'LowerArm','LowerArm':'Hand','Hand':'HandEnd','UpperLeg':'LowerLeg','LowerLeg':'Foot','Foot':'Toes','Toes':'ToeEnd'}

def build_arm(L):
    a=bpy.data.armatures.new('Rig'); r=bpy.data.objects.new('Rig',a); bpy.context.scene.collection.objects.link(r)
    bpy.context.view_layer.objects.active=r; bpy.ops.object.mode_set(mode='EDIT')
    for n in PARENT:
        b=a.edit_bones.new(n); b.head=L[n]
        side='left' if n.startswith('left') else 'right' if n.startswith('right') else ''
        key=n[len(side):]
        if side: tail=L[side+TAIL[key]]
        else: tail=L[TAIL[n]]
        if n=='hips': tail=L['hips']+Vector((0,0,0.06))
        b.tail=tail
        b.roll=0
    for n,p in PARENT.items():
        if p: a.edit_bones[n].parent=a.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    return r

def seg_dist(P,a,b):
    ab=b-a; t=np.clip(((P-a)@ab)/(ab@ab),0,1); return np.linalg.norm(P-(a+t[:,None]*ab),axis=1)

def weights(o,r,L):
    me=o.data; P=np.array([v.co[:] for v in me.vertices]); n=len(P)
    names=list(PARENT); B=len(names)
    bones=r.data.bones
    D=np.stack([seg_dist(P,np.array(bones[k].head_local),np.array(bones[k].tail_local)) for k in names],1)
    allow=np.ones((n,B),bool)
    idx={k:i for i,k in enumerate(names)}
    crotch=L['leftUpperLeg'][2]-0.03
    neckz=L['neck'][2]
    legs={s:[idx[s+k] for k in ['UpperLeg','LowerLeg','Foot','Toes']] for s in ['left','right']}
    arms={s:[idx[s+k] for k in ['Shoulder','UpperArm','LowerArm','Hand']] for s in ['left','right']}
    for s,sg in [('left',1),('right',-1)]:
        other='right' if s=='left' else 'left'
        m=(P[:,0]*sg>0)
        allow[np.ix_(m,legs[other]+arms[other])]=False   # 反対側の手足は使わない
    low=P[:,2]<crotch
    allow[np.ix_(low,[idx[k] for k in names if 'Leg' not in k and 'Foot' not in k and 'Toes' not in k and k!='hips'])]=False
    # 胴より下の手首から先は手だけ（腰に手が付かないように距離で決まる）
    # 首より上（髪・顔）は頭と首だけ
    hi=P[:,2]>neckz+0.02
    if CHIN is not None:
        # 顔（あごより上の前側）は頭だけ：表情のために細かく割った所で重みがまだらになり、しわ・しみに見えたため
        hi|=(P[:,2]>CHIN-0.012)&(P[:,1]<L['head'][1]-0.02)
    allow[hi]=False; allow[hi,idx['head']]=True; allow[hi,idx['neck']]=True
    # 塊（つながった部品）：首より上にある塊はまるごと頭。かばんは腰
    bm=bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
    comp=-np.ones(n,int); c=0
    for v in bm.verts:
        if comp[v.index]>=0: continue
        st=[v]; comp[v.index]=c
        while st:
            a=st.pop()
            for e in a.link_edges:
                b=e.other_vert(a)
                if comp[b.index]<0: comp[b.index]=c; st.append(b)
        c+=1
    E=np.array([[e.verts[0].index,e.verts[1].index] for e in bm.edges])
    rigid={}
    for k in range(c):
        m=comp==k; Q=P[m]
        if Q[:,2].min()>neckz-0.1 and Q[:,2].max()>neckz+0.03 and np.abs(Q[:,0]).max()<0.1: rigid[k]='head'
        elif Q[:,0].max()<-0.05 and Q[:,2].min()>0.4 and Q[:,2].max()<0.6 and Q[:,1].max()>0.06: rigid[k]='hips'   # かばん（右の腰）
    # 胴と一体のかばん（男の子）：胴の塊で、右の腰の高さにある所は腕を使わない（腕を振ってもかばんが付いてこない）
    armb=arms['left']+arms['right']
    for k in range(c):
        m=comp==k; Q=P[m]
        if np.abs(Q[:,0]).max()<0.2 and Q[:,2].max()>0.7 and Q[:,2].min()<0.5:
            z=m&(P[:,2]<0.62)
            allow[np.ix_(z,armb)]=False
            bag=z&(P[:,0]<-0.085)
            allow[bag]=False; allow[bag,idx['hips']]=True; allow[bag,idx['spine']]=True
            print('torso part',k,'no-arm verts',int(z.sum()),'bag verts',int(bag.sum()))
    for k,b in rigid.items():
        m=comp==k; allow[m]=False; allow[m,idx[b]]=True
    print('rigid parts',{k:(b,int((comp==k).sum())) for k,b in rigid.items()})
    Wt=np.where(allow,1.0/(D**float(os.environ.get('WPOW','8'))+1e-30),0)
    Wt/=Wt.sum(1,keepdims=True)
    # なめらかに：となりの頂点と平均（許された骨の中で）
    deg=np.bincount(E.ravel(),minlength=n).astype(float)+1
    for it in range(int(os.environ.get('SMOOTH','4'))):
        acc=Wt.copy()
        np.add.at(acc,E[:,0],Wt[E[:,1]]); np.add.at(acc,E[:,1],Wt[E[:,0]])
        Wt=np.where(allow,acc/deg[:,None],0); Wt/=Wt.sum(1,keepdims=True)
    # 胴（背骨・肩・首）はなめらかに曲がるよう、胴の骨が主な頂点だけさらに平らに（手足の関節はくっきりのまま）
    tor=[idx[k] for k in ['hips','spine','chest','upperChest','neck','leftShoulder','rightShoulder']]
    for it in range(int(os.environ.get('TSMOOTH','12'))):
        rows=Wt[:,tor].sum(1)>0.6
        acc=Wt.copy()
        np.add.at(acc,E[:,0],Wt[E[:,1]]); np.add.at(acc,E[:,1],Wt[E[:,0]])
        nw=np.where(allow,acc/deg[:,None],0); nw/=nw.sum(1,keepdims=True)
        Wt[rows]=nw[rows]
    # 4 本まで
    o4=np.argsort(-Wt,1)[:,4:]; np.put_along_axis(Wt,o4,0,1); Wt/=Wt.sum(1,keepdims=True)
    for k in names: o.vertex_groups.new(name=k)
    for b in range(B):
        g=o.vertex_groups[names[b]]
        nz=np.nonzero(Wt[:,b]>0.01)[0]
        for vi in nz: g.add([int(vi)],float(Wt[vi,b]),'REPLACE')
    mod=o.modifiers.new('Rig','ARMATURE'); mod.object=r
    o.parent=r

if __name__=='__main__':
    o=load(); L=landmarks(o)
    json.dump({k:[round(x,4) for x in v] for k,v in L.items()},open(f'{S}/out/lm-{WHO}.json','w'),indent=0)
    r=build_arm(L)
    for k in ['hips','neck','head','leftUpperLeg','leftLowerLeg','leftFoot','leftUpperArm','leftLowerArm','leftHand','leftHandEnd']: print(k,[round(x,3) for x in L[k]])
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); r.select_set(True); bpy.context.view_layer.objects.active=r
    weights(o,r,L)
    bpy.ops.wm.save_as_mainfile(filepath=f'{S}/out/rig-{WHO}.blend')
