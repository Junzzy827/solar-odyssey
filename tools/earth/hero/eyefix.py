# 男の子の目：女の子の目（白目・黒目・まつげのバランス）を正面図の上で移し、テクスチャに書き戻す
import numpy as np, cv2, glob, sys
S=__import__('os').environ.get('HERO_WORK','/tmp/hero-work')
P={w:cv2.cvtColor(cv2.imread(f'{S}/out/faceproj-{w}.png'),cv2.COLOR_BGR2RGB).astype(np.float32) for w in ['boy','girl']}
UV={w:np.load(f'{S}/out/faceuv-{w}.npy') for w in ['boy','girl']}
H,W=P['boy'].shape[:2]
# 目の箱（正面図の画素、0.1 mm）：黒目〜白目の見えている所
EYES=[((290,240,475,302),(268,442,438,508)),((725,238,915,300),(712,444,900,510))]
out=P['boy'].copy(); mask=np.zeros((H,W),np.float32); core=np.zeros((H,W),np.float32)
for g,b in EYES:
    sx=(b[2]-b[0])/(g[2]-g[0]); sy=(b[3]-b[1])/(g[3]-g[1])
    M=np.float32([[sx,0,b[0]-g[0]*sx],[0,sy,b[1]-g[1]*sy]])
    warped=cv2.warpAffine(P['girl'],M,(W,H),flags=cv2.INTER_CUBIC)
    cx,cy=(b[0]+b[2])/2,(b[1]+b[3])/2; rx,ry=(b[2]-b[0])/2,(b[3]-b[1])/2
    yy,xx=np.mgrid[0:H,0:W]; e=((xx-cx)/(rx+14))**2+((yy-cy)/(ry+16))**2
    m=np.clip((1.25-e)/0.5,0,1)            # ふちをぼかす
    ring=(e>1.1)&(e<1.6)
    # 肌の色をそろえる（女の子の肌 → 男の子の肌）
    d=out[ring].mean(0)-warped[ring].mean(0)
    skin=np.clip((warped.mean(2)-90)/60,0,1)[...,None]   # 明るい所（肌）だけ色を寄せる、白目は少しだけ
    warped=warped+d*skin*0.9
    out=out*(1-m[...,None])+warped*m[...,None]
    mask=np.maximum(mask,m)
    ce=((xx-cx)/rx)**2+((yy-cy)/ry)**2; core=np.maximum(core,np.clip((1.0-ce)/0.3,0,1))
out=np.clip(out,0,255)
cv2.imwrite(f'{S}/out/faceproj-boy-fixed.png',cv2.cvtColor(out.astype(np.uint8),cv2.COLOR_RGB2BGR))
np.save(f'{S}/out/eyecore-boy.npy',core)
def writeback(who,img,mask,core):
    src=glob.glob(f'{S}/in/{who}/*.fbm/Color.jpg')[0]
    tex=cv2.cvtColor(cv2.imread(src),cv2.COLOR_BGR2RGB).astype(np.float32); T=tex.shape[0]
    U=UV[who]; ok=(~np.isnan(U[...,0]))&((mask>0.005)|(core>0.005))
    tx=np.clip((U[ok][:,0]*T).astype(int),0,T-1); ty=np.clip(((1-U[ok][:,1])*T).astype(int),0,T-1)
    idx=ty*T+tx
    n=np.bincount(idx,minlength=T*T); 
    acc=np.stack([np.bincount(idx,weights=img[ok][:,c]*mask[ok],minlength=T*T) for c in range(3)],1)
    mw=np.bincount(idx,weights=mask[ok],minlength=T*T)
    cw=np.bincount(idx,weights=core[ok],minlength=T*T)
    hit=n>0
    flat=tex.reshape(-1,3)
    a=np.zeros(T*T); a[hit]=mw[hit]/n[hit]
    newc=np.zeros_like(flat); newc[mw>0]=acc[mw>0]/mw[mw>0][:,None]
    flat[:]=flat*(1-a[:,None])+newc*a[:,None]
    c=np.zeros(T*T); c[hit]=cw[hit]/n[hit]
    return flat.reshape(T,T,3), c.reshape(T,T)
tex,c=writeback('boy',out,mask,core)
cv2.imwrite(f'{S}/out/color-boy-fixed.png',cv2.cvtColor(np.clip(tex,0,255).astype(np.uint8),cv2.COLOR_RGB2BGR))
np.save(f'{S}/out/eyegloss-boy.npy',(c*255).astype(np.uint8))
# 女の子は目のつやだけ
GE=[(290,240,475,302),(725,238,915,300)]
Hg,Wg=P['girl'].shape[:2]; yy,xx=np.mgrid[0:Hg,0:Wg]; core=np.zeros((Hg,Wg),np.float32)
for b in GE:
    cx,cy=(b[0]+b[2])/2,(b[1]+b[3])/2; rx,ry=(b[2]-b[0])/2,(b[3]-b[1])/2
    ce=((xx-cx)/rx)**2+((yy-cy)/ry)**2; core=np.maximum(core,np.clip((1.0-ce)/0.3,0,1))
_,c=writeback('girl',P['girl'],np.zeros_like(core),core)
np.save(f'{S}/out/eyegloss-girl.npy',(c*255).astype(np.uint8))
print('ok')
# 目のまわりの法線マップを平らに（凹凸で白目が暗く沈むのを防ぐ）
for who,EB in [('boy',[e[1] for e in EYES]),('girl',GE)]:
    Hh,Ww=P[who].shape[:2]; yy,xx=np.mgrid[0:Hh,0:Ww]; m=np.zeros((Hh,Ww),np.float32)
    for b in EB:
        cx,cy=(b[0]+b[2])/2,(b[1]+b[3])/2; rx,ry=(b[2]-b[0])/2,(b[3]-b[1])/2
        e=((xx-cx)/(rx+10))**2+((yy-cy)/(ry+12))**2; m=np.maximum(m,np.clip((1.2-e)/0.4,0,1))
    nsrc=glob.glob(f'{S}/in/{who}/*.fbm/Normal.jpg')[0]
    nt=cv2.imread(nsrc).astype(np.float32); T=nt.shape[0]
    U=UV[who]; ok=(~np.isnan(U[...,0]))&(m>0.005)
    tx=np.clip((U[ok][:,0]*T).astype(int),0,T-1); ty=np.clip(((1-U[ok][:,1])*T).astype(int),0,T-1); idx=ty*T+tx
    n=np.bincount(idx,minlength=T*T); w=np.bincount(idx,weights=m[ok],minlength=T*T)
    a=np.zeros(T*T); a[n>0]=w[n>0]/n[n>0]
    flat=nt.reshape(-1,3); neutral=np.array([255,128,128],np.float32)  # BGR
    flat[:]=flat*(1-a[:,None])+neutral*a[:,None]
    cv2.imwrite(f'{S}/out/normal-{who}-fixed.png',flat.reshape(T,T,3).astype(np.uint8))
print('normals ok')
