"""Blender 렌더(.cache/art)를 웹용 이미지로 줄여 assets/ 에 둔다."""
import glob, json, os
from PIL import Image
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); os.makedirs('assets', exist_ok=True)
Image.open('.cache/art/floor.png').convert('RGB').resize((1600, 1600), Image.LANCZOS).save('assets/floor.jpg', quality=82, optimize=True)
for i in (1, 2, 3): open(f'assets/sky{i}.jpg', 'wb').write(open(f'.cache/art/sky{i}.jpg', 'rb').read())
def atlas(files, cell, cols, out):
    im = Image.new('RGBA', (cell * cols, cell * -(-len(files) // cols))); pos = {}
    for k, f in enumerate(files):
        im.paste(Image.open(f).convert('RGBA').resize((cell, cell), Image.LANCZOS), (k % cols * cell, k // cols * cell)); pos[os.path.basename(f).split('.')[0].removeprefix('i_')] = k
    im.save(out, quality=86, method=6); print(out, os.path.getsize(out) // 1024, 'KB'); return pos
a = atlas(sorted(glob.glob('.cache/art/i_*.png')), 128, 8, 'assets/icons.webp')
b = atlas(sorted(glob.glob('.cache/art/*.webp')), 256, 5, 'assets/faces.webp')
open('src/ui/atlas.js', 'w', encoding='utf-8', newline='\n').write(f'// tools/pack_images.py 가 만든 그림판 번호\nexport const ICONS = {json.dumps(a)};\nexport const FACES = {json.dumps(b)};\n')
