# 参照と撮影を横に並べる。python3 tools/island/compare.py <ref.png> <shot.png> <out.png>
import sys
from PIL import Image, ImageDraw
ref, shot, out = sys.argv[1:4]
H = 450
a = Image.open(ref).convert('RGB'); b = Image.open(shot).convert('RGB')
a = a.resize((round(a.width * H / a.height), H)); b = b.resize((round(b.width * H / b.height), H))
c = Image.new('RGB', (a.width + b.width + 8, H + 26), (24, 28, 34))
c.paste(a, (0, 26)); c.paste(b, (a.width + 8, 26))
d = ImageDraw.Draw(c)
d.text((8, 6), 'reference', fill=(230, 230, 230)); d.text((a.width + 16, 6), 'in app', fill=(230, 230, 230))
c.save(out)
