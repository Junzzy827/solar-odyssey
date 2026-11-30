# 主人公（Male_Child_01）の見本：服と顔のテクスチャを塗り直す。
# usage: python3 -I paint_m1.py <src dir with cm001_*_color.png> <out dir>
import sys, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
src, out = sys.argv[1], sys.argv[2]

def soft(mask, r):
    return cv2.GaussianBlur(mask.astype(np.float32), (0, 0), r)

# ---------- 体 ----------
im = cv2.imread(f'{src}/cm001_body_color.png')  # BGR
H, W = im.shape[:2]
flat = im.copy()
for _ in range(3):
    flat = cv2.bilateralFilter(flat, 15, 45, 12)
hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
yy, xx = np.mgrid[0:H, 0:W]
vx, vy = xx / W * 1024, yy / H * 1024  # 見るときの 1024 の座標
torso = (vx > 326) & (vx < 694) & (vy > 10) & (vy < 880)
sleeve = ((vx < 326) | (vx > 700)) & (vy > 445) & (vy < 850)
blue = (hsv[..., 0] > 90) & (hsv[..., 0] < 128) & (hsv[..., 1] > 110) & (hsv[..., 2] > 25)
logo = (vx > 440) & (vx < 585) & (vy > 548) & (vy < 712)
shirt_t = torso & (blue | logo) & (im.sum(2) > 40)
shirt_s = sleeve & blue
jeans = (vy < 440) & ((vx < 310) | (vx > 715)) & (im.sum(2) > 60)

val = cv2.GaussianBlur(hsv[..., 2].astype(np.float32), (0, 0), 14)
def recolor(mask, rgb, keep):
    med = np.median(val[mask])
    k = np.clip(1 + (val / med - 1) * keep, 0.72, 1.18)[..., None]
    col = np.array(rgb[::-1], np.float32)[None, None] * k
    a = soft(mask, 1.2)[..., None]
    flat[:] = np.clip(flat * (1 - a) + col * a, 0, 255)
recolor(shirt_t, (240, 108, 44), 0.45)   # 胴：宇宙服のオレンジ
recolor(shirt_s, (244, 240, 232), 0.35)  # そで：白
recolor(jeans, (52, 74, 122), 0.5)       # ズボン：こん色

pil = Image.fromarray(cv2.cvtColor(flat, cv2.COLOR_BGR2RGB))
S = W / 1024
def emblem(cx, cy, r, flip):
    e = Image.new('RGBA', (int(r * 2.4), int(r * 2.4)), (0, 0, 0, 0))
    d = ImageDraw.Draw(e); c = e.size[0] / 2
    d.ellipse((c - r, c - r, c + r, c + r), fill=(250, 248, 242, 255), outline=(32, 48, 92, 255), width=max(3, int(r * 0.07)))
    # 輪のある星
    pr = r * 0.34; px, py = c - r * 0.28, c + r * 0.22
    d.ellipse((px - pr, py - pr, px + pr, py + pr), fill=(246, 190, 70, 255))
    d.arc((px - pr * 1.7, py - pr * 0.5, px + pr * 1.7, py + pr * 0.5), 200, 520, fill=(32, 48, 92, 255), width=max(3, int(r * 0.06)))
    # ロケット（右上へ）
    rk = Image.new('RGBA', e.size, (0, 0, 0, 0)); rd = ImageDraw.Draw(rk)
    bw, bh = r * 0.2, r * 0.62; bx, by = c + r * 0.2, c - r * 0.12
    rd.polygon([(bx - bw, by + bh / 2), (bx - bw * 1.9, by + bh * 0.82), (bx - bw, by + bh * 0.1)], fill=(226, 70, 50, 255))
    rd.polygon([(bx + bw, by + bh / 2), (bx + bw * 1.9, by + bh * 0.82), (bx + bw, by + bh * 0.1)], fill=(226, 70, 50, 255))
    rd.rounded_rectangle((bx - bw, by - bh / 2, bx + bw, by + bh / 2), radius=bw * 0.5, fill=(32, 48, 92, 255))
    rd.polygon([(bx - bw, by - bh / 2 + bw * 0.4), (bx, by - bh * 0.95), (bx + bw, by - bh / 2 + bw * 0.4)], fill=(226, 70, 50, 255))
    rd.ellipse((bx - bw * 0.5, by - bh * 0.22, bx + bw * 0.5, by - bh * 0.22 + bw), fill=(160, 220, 250, 255))
    rd.polygon([(bx - bw * 0.6, by + bh / 2), (bx, by + bh * 0.95), (bx + bw * 0.6, by + bh / 2)], fill=(250, 170, 40, 255))
    rk = rk.rotate(-32, center=(bx, by), resample=Image.BICUBIC)
    e.alpha_composite(rk)
    # 小さな星
    for sx, sy, sr in [(-0.55, -0.5, 0.06), (0.62, 0.5, 0.05), (-0.1, -0.7, 0.04)]:
        d = ImageDraw.Draw(e); d.ellipse((c + sx * r - sr * r, c + sy * r - sr * r, c + sx * r + sr * r, c + sy * r + sr * r), fill=(32, 48, 92, 255))
    if flip: e = e.rotate(180)
    pil.paste(e, (int(cx * S - e.size[0] / 2), int(cy * S - e.size[1] / 2)), e)
emblem(512, 628, 50 * S, False)   # 胸
emblem(512, 250, 118 * S, True)   # 背中（えり側が上）
pil.save(f'{out}/cm001_body_color.jpg', quality=92)

# ---------- 頭 ----------
hd = cv2.imread(f'{src}/cm001_head_color.png')
sm = hd.copy()
for _ in range(3):
    sm = cv2.bilateralFilter(sm, 13, 38, 10)
hvx, hvy = xx / W * 1024, yy / H * 1024
face = soft((hvy < 740) & (hd.sum(2) > 40), 3)[..., None]
res = hd * (1 - face) + sm * face
# 肌の影を少し持ち上げて、明るくやわらかく（髪はそのまま）
hh = cv2.cvtColor(hd, cv2.COLOR_BGR2HSV)
skin = soft((hh[..., 0] < 22) & (hh[..., 1] > 40) & (hh[..., 1] < 150) & (hh[..., 2] > 120) & (hvy < 740), 4)[..., None]
big = cv2.GaussianBlur(res, (0, 0), 40)
res = res * (1 - skin * 0.45) + np.maximum(res, big) * (skin * 0.45)
# ほほの赤み
for cx, cy in [(398, 352), (624, 352)]:
    d = np.hypot((hvx - cx) / 52, (hvy - cy) / 34)
    a = np.clip(1 - d, 0, 1)[..., None] ** 1.5 * 0.34
    res = res * (1 - a) + np.array([150, 150, 246], np.float32) * a
res = np.clip(res, 0, 255).astype(np.uint8)
hp = Image.fromarray(cv2.cvtColor(res, cv2.COLOR_BGR2RGB))
# 目：大きくはっきりした虹彩、ふち、光の点
ex, ey, R = 268 * S, 952 * S, 27 * S
eye = Image.new('RGBA', (int(R * 2.6), int(R * 2.6)), (0, 0, 0, 0)); d = ImageDraw.Draw(eye); c = eye.size[0] / 2
d.ellipse((c - R, c - R, c + R, c + R), fill=(38, 52, 44, 255))
for k in range(30, 0, -1):
    t = k / 30; rr = R * 0.9 * t
    col = (int(92 + 50 * (1 - t)), int(112 + 44 * (1 - t)), int(84 + 30 * (1 - t)), 255)
    d.ellipse((c - rr, c - rr, c + rr, c + rr), fill=col)
d.ellipse((c - R * 0.42, c - R * 0.42, c + R * 0.42, c + R * 0.42), fill=(18, 16, 16, 255))
d.ellipse((c - R * 0.52, c - R * 0.62, c - R * 0.08, c - R * 0.18), fill=(255, 255, 255, 255))
d.ellipse((c + R * 0.22, c + R * 0.2, c + R * 0.42, c + R * 0.4), fill=(255, 255, 255, 220))
eye = eye.filter(ImageFilter.GaussianBlur(1.2))
hp.paste(eye, (int(ex - c), int(ey - c)), eye)
hp.save(f'{out}/cm001_head_color.jpg', quality=92)
print('ok')
