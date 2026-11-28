# usage: crop.py NN [query] — shoots at scale 4 and tiles the four joints, a heading and screen ends
import sys, subprocess
from PIL import Image
n = sys.argv[1]; q = sys.argv[2] if len(sys.argv) > 2 else '&layout=all&tint=blue'; name = sys.argv[3] if len(sys.argv) > 3 else 'joints'
w = f'work-{n}'
subprocess.run(['node','shot.mjs',f'{w}/page.html?v={n}{q}',w,'_x4','--scale','4'],check=True,capture_output=True)
im = Image.open(f'{w}/_x4.png'); S=4
spots = [(330,95),(1070,95),(330,720),(1070,685),(1070,0),(1560,700),(1320,425),(0,725)] if 'all' in q else [(1070,0),(1070,840),(1320,500),(1090,180),(1090,680),(1400,500),(1090,500),(1500,670)]
out = Image.new('RGB',(4*320+30,2*320+10),(60,0,60))
for i,(x,y) in enumerate(spots):
    c = im.crop((x*S,y*S,(x+80)*S,(y+80)*S))
    out.paste(c,((i%4)*330,(i//4)*330))
out.save(f'{w}/{name}.png')
