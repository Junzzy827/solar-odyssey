import cv2, numpy as np, sys
# 島の写真の空（?island=sample&look=photo）。tools/earth/sky/make_sky.py と同じ作り方。
# 使い方：python3 -I tools/island/make_sky.py public/island/sky <hdr のあるフォルダ>
# 元：Poly Haven autumn_field_puresky（CC0）の 1k と 4k の .hdr（深い青に薄いすじ雲：灯台の参照写真に近い）
out = sys.argv[1]
src = sys.argv[2]
U_SUN = np.arctan2(0.54, -0.54) / (2*np.pi) + 0.5   # 太陽を島の SUN_DIR の方位へ
def load(p):
    return cv2.imread(p, cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype(np.float32)
def roll(im, u0=0.60107421875):
    W = im.shape[1]
    return np.roll(im, int(round((U_SUN - u0) * W)), axis=1)
# 環境光（1k）：太陽を切り（太陽は平行光で出す）、下半分を地面の照り返しに
e = roll(load(src + '/autumn_field_puresky_1k.hdr'))
H, W = e.shape[:2]
e = np.minimum(e, 4.0)
ground = np.array([0.40, 0.37, 0.30], np.float32)
rows = np.arange(H)[:, None, None]
t = np.clip((rows - H/2) / (H*0.04), 0, 1)        # 地平線の少し下から地面の色に
e = e*(1-t) + ground*t
e = cv2.resize(e, (512, 256), interpolation=cv2.INTER_AREA)
def write_hdr(path, im):
    m = im.max(2)
    ex = np.ceil(np.log2(np.maximum(m, 1e-32)))
    sc = np.where(m > 1e-32, 256.0/np.exp2(ex), 0)
    rgbe = np.zeros(im.shape[:2]+(4,), np.uint8)
    rgbe[..., :3] = np.clip(im*sc[..., None], 0, 255).astype(np.uint8)
    rgbe[..., 3] = np.where(m > 1e-32, ex+128, 0).astype(np.uint8)
    with open(path, 'wb') as f:
        f.write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n' % im.shape[:2])
        f.write(rgbe.tobytes())
write_hdr(out + '/env.hdr', e)
# 背景（空だけ）：上半分＋地平線の下 4%、明るさ K で 0..1 にして sRGB の jpg に
s = roll(load(src + '/autumn_field_puresky_4k.hdr'))
H, W = s.shape[:2]
crop = s[: int(H*0.54)]
K = 1/3.0
v = np.clip(crop*K, 0, 1)
srgb = np.where(v <= 0.0031308, v*12.92, 1.055*np.power(v, 1/2.4)-0.055)
img = (srgb*255+0.5).astype(np.uint8)[:, :, ::-1]
for w, name in [(4096, 'sky-4k.jpg'), (2048, 'sky-2k.jpg')]:
    h = int(img.shape[0]*w/W)
    cv2.imwrite(f'{out}/{name}', cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 84])
print('crop rows', crop.shape, 'K', K, 'pct', np.percentile(crop, [50, 99, 99.9]))
