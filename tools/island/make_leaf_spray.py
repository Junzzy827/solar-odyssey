# 写真の葉の束（?look=photo の茂み・広葉樹の葉）。Poly Haven island_tree_01 の葉の写真（CC0）から、
# 1 枚ずつの葉を切り出し、丸い範囲に何百枚も重ねて 1 枚の絵（葉の束）にする。
# 使い方：python3 -I tools/island/make_leaf_spray.py <leaves_diff.png> <leaves_alpha.png> <出力.png>
import sys, random
import numpy as np
from PIL import Image
import cv2

diff = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32) / 255
alpha = np.asarray(Image.open(sys.argv[2]).convert('L')).astype(np.float32) / 255
n, lab, stats, _ = cv2.connectedComponentsWithStats((alpha > 0.5).astype(np.uint8))
sprites = []
for j in range(1, n):
    x0, y0, w, h = stats[j, :4]
    sl = (slice(y0, y0 + h), slice(x0, x0 + w))
    if h < 120 or w < 50:
        continue  # 小さなかけら（茎・ごみ）は使わない
    rgba = np.dstack([diff[sl], alpha[sl]])
    sprites.append(Image.fromarray((rgba * 255).astype(np.uint8), 'RGBA'))
print('leaves', len(sprites))
S = 512
R = S * 0.42
out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
rnd = random.Random(7)
for i in range(330):
    d = (rnd.random() ** 0.5) * R
    a = rnd.random() * 6.2832
    x = S / 2 + np.cos(a) * d
    y = S / 2 + np.sin(a) * d
    sp = rnd.choice(sprites)
    L = S * (0.075 + rnd.random() * 0.035)
    k = L / sp.height
    im = sp.resize((max(2, int(sp.width * k)), max(2, int(sp.height * k))), Image.LANCZOS).rotate(rnd.random() * 360, expand=True, resample=Image.BICUBIC)
    # 重なりの奥は暗く、ふちは日の当たる明るい葉。葉ごとのばらつき
    v = 0.55 + 0.25 * (d / R) + rnd.random() * 0.35
    arr = np.asarray(im).astype(np.float32)
    arr[..., :3] *= v
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')
    out.alpha_composite(im, (int(x - im.width / 2), int(y - im.height / 2)))
# 透明な所に、葉の平均の色を入れる（縮小したとき、ふちが黒くならないように）
arr = np.asarray(out).astype(np.float32)
m = arr[..., 3] > 128
avg = arr[m][:, :3].mean(0)
arr[~m, :3] = avg
# 色の明るさを、今までの絵（緑の平均 およそ 100/255）にそろえる（色は木ごとの色をかけて決める）
g = arr[m][:, 1].mean()
arr[..., :3] *= 100 / g
Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA').save(sys.argv[3])
print('avg', avg, 'green mean', g)
