# 顔の目じるし（まぶたの線・眉・口）を正面図から測って JSON に
import numpy as np, cv2, json, sys
S=sys.argv[1]
CFG={'boy':dict(zc=0.915,eyes=[(268,442,438,508),(712,444,900,510)],img='faceproj-boy-fixed.png',
               seam=0.861,corners=(-0.0206,0.0166),lipTop=0.8644,lipBot=0.8556,chin=0.832),
     'girl':dict(zc=0.905,eyes=[(290,240,475,302),(725,238,915,300)],img='faceproje-girl.png',
               seam=0.8728,corners=(-0.0206,0.0194),lipTop=0.8744,lipBot=0.8676,chin=0.846)}
out={}
for who,c in CFG.items():
    im=cv2.cvtColor(cv2.imread(f'{S}/out/{c["img"]}'),cv2.COLOR_BGR2HSV).astype(float)
    dep=np.load(f'{S}/out/facedepe-{who}.npy'); depm=np.load(f'{S}/out/facedepm-{who}.npy')
    X=lambda i:-0.06+i*1e-4; Z=lambda j:c['zc']+0.035-j*1e-4
    eyes=[]
    for (x0,y0,x1,y1) in c['eyes']:
        pad=12; sub=im[y0-pad:y1+pad,x0-pad:x1+pad]
        ring=np.concatenate([sub[:5].reshape(-1,3),sub[-5:].reshape(-1,3)])
        sS,sV=np.median(ring[:,1]),np.median(ring[:,2])
        eye=(sub[...,2]<0.72*sV)|(sub[...,1]<0.5*sS)
        eye=cv2.morphologyEx(eye.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
        xs=[];top=[];bot=[]
        for i in range(sub.shape[1]):
            r=np.nonzero(eye[:,i])[0]
            if len(r)<3: continue
            xs.append(X(x0-pad+i)); top.append(Z(y0-pad+r.min())); bot.append(Z(y0-pad+r.max()))
        xs=np.array(xs); top=np.array(top); bot=np.array(bot)
        k=np.ones(9)/9; 
        top=np.convolve(np.pad(top,4,mode='edge'),k,'valid'); bot=np.convolve(np.pad(bot,4,mode='edge'),k,'valid')
        cy=int((y0+y1)/2); cx=int((x0+x1)/2)
        eyes.append(dict(x=xs[::3].round(5).tolist(),top=top[::3].round(5).tolist(),bot=bot[::3].round(5).tolist(),
                         depth=float(np.nanmedian(dep[y0:y1,x0:x1])),cx=X(cx),h=float(np.max(top-bot))))
        print(who,'eye x',xs.min().round(4),xs.max().round(4),'open mm',round(float(np.max(top-bot))*1000,2),'depth',round(eyes[-1]['depth'],4))
    # 口のまんなかの深さ（正面図 m：x=-0.045+i*0.0002, z=zc-0.025-j*0.0002）
    j=int(round((c['zc']-0.025-c['seam'])/0.0002)); i=int(round((0.045+(c['corners'][0]+c['corners'][1])/2)/0.0002))
    mdep=float(np.nanmedian(depm[j-3:j+4,i-5:i+6]))
    out[who]=dict(eyes=eyes,seam=c['seam'],corners=c['corners'],lipTop=c['lipTop'],lipBot=c['lipBot'],chin=c['chin'],mouthDepth=mdep)
    print(who,'mouth depth',round(mdep,4))
json.dump(out,open(f'{S}/out/face-lm.json','w'),indent=1)
