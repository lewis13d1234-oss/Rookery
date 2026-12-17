#!/usr/bin/env python3
"""Draws Rookery's built-in reaction GIFs (all original artwork). Run: python3 scripts/make-gifs.py"""
import math, json, random, os
from PIL import Image, ImageDraw, ImageFont
W, H, S, N = 260, 160, 2, 14
FONT = '/usr/share/fonts/opentype/inter/Inter-Black.otf'
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'img', 'gifs')
GIFS = [
  ('gg', 'GG', 'confetti', '#81b64c', '#3d6b1f', 'pawn'), ('nice', 'Nice move!', 'pop', '#5dc9ff', '#1d5f85', 'knight'),
  ('oops', 'Oops!', 'shake', '#ff8a3d', '#8a3d0a', 'pawn'), ('mate', 'Checkmate!', 'pulse', '#ffd24a', '#8a6a00', 'king'),
  ('hmm', 'Hmm...', 'dots', '#9aa0a6', '#40454a', 'knight'), ('wow', 'Wow!', 'bounce', '#c084fc', '#4c1d95', 'rook'),
  ('rematch', 'Rematch?', 'bounce', '#81b64c', '#2f5a14', 'rook'), ('thanks', 'Thanks!', 'pop', '#2ee6a6', '#0f6b4c', 'pawn'),
  ('hello', 'Hello!', 'wave', '#5dc9ff', '#174a6b', 'pawn'), ('luck', 'Good luck!', 'sparkle', '#ffd24a', '#7a5a00', 'king'),
  ('brilliant', 'Brilliant!!', 'sparkle', '#2ee6a6', '#0a5c42', 'knight'), ('blunder', 'Blunder', 'shake', '#ff5f6d', '#7a1620', 'pawn'),
  ('lol', 'LOL', 'bounce', '#ffb000', '#7a4a00', 'pawn'), ('bye', 'See you!', 'wave', '#c084fc', '#3d1a78', 'rook'),
]
def rgb(h): h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
def piece(d, kind, cx, cy, s, col):
    r = lambda x0, y0, x1, y1: [cx + x0 * s, cy + y0 * s, cx + x1 * s, cy + y1 * s]
    d.rounded_rectangle(r(-.55, .55, .55, .8), radius=.1 * s, fill=col)
    if kind == 'pawn':
        d.ellipse(r(-.28, -.75, .28, -.2), fill=col); d.polygon([(cx - .22 * s, cy - .25 * s), (cx + .22 * s, cy - .25 * s), (cx + .42 * s, cy + .55 * s), (cx - .42 * s, cy + .55 * s)], fill=col)
    elif kind == 'rook':
        d.rectangle(r(-.4, -.4, .4, .55), fill=col)
        for x in (-.5, -.17, .17): d.rectangle(r(x, -.8, x + .33, -.35), fill=col)
        d.rectangle(r(-.5, -.45, .5, -.3), fill=col)
    elif kind == 'knight':
        d.polygon([(cx - .45 * s, cy + .55 * s), (cx - .3 * s, cy - .05 * s), (cx - .55 * s, cy - .15 * s), (cx - .1 * s, cy - .75 * s), (cx + .25 * s, cy - .8 * s), (cx + .5 * s, cy - .25 * s), (cx + .45 * s, cy + .55 * s)], fill=col)
    elif kind == 'king':
        d.rectangle(r(-.08, -.95, .08, -.55), fill=col); d.rectangle(r(-.22, -.82, .22, -.68), fill=col)
        d.polygon([(cx - .25 * s, cy - .5 * s), (cx + .25 * s, cy - .5 * s), (cx + .45 * s, cy + .55 * s), (cx - .45 * s, cy + .55 * s)], fill=col)
def star(d, x, y, r, col):
    d.polygon([(x, y - r), (x + r * .28, y - r * .28), (x + r, y), (x + r * .28, y + r * .28), (x, y + r), (x - r * .28, y + r * .28), (x - r, y), (x - r * .28, y - r * .28)], fill=col)
def frame(i, gid, text, fx, c1, c2, kind):
    t = i / N; img = Image.new('RGB', (W * S, H * S)); d = ImageDraw.Draw(img)
    a, b = rgb(c1), rgb(c2)
    for y in range(H * S): d.line([(0, y), (W * S, y)], fill=lerp(lerp(b, a, .35), b, y / (H * S)))
    cx, cy = W * S / 2, H * S * .60; ph = math.sin(t * 2 * math.pi)
    sc, dx, dy = 1.0, 0, 0
    if fx == 'pop': sc = 1 + .12 * math.sin(t * 2 * math.pi) + (.25 * (1 - i / 4) if i < 4 else 0)
    elif fx == 'pulse': sc = 1 + .1 * ph
    elif fx == 'shake': dx = 9 * S * math.sin(t * 6 * math.pi) * (1 - t * .3)
    elif fx in ('bounce',): dy = -14 * S * abs(math.sin(t * 2 * math.pi))
    elif fx == 'wave': dx = 7 * S * math.sin(t * 2 * math.pi)
    random.seed(7)
    if fx == 'confetti':
        for k in range(26):
            x = random.random() * W * S; sp = .6 + random.random(); y = ((random.random() + t * sp) % 1) * H * S
            d.rectangle([x, y, x + 5 * S, y + 8 * S], fill=random.choice([(255, 210, 74), (255, 255, 255), (129, 182, 76), (93, 201, 255), (255, 95, 109)]))
    if fx == 'sparkle':
        for k in range(7):
            x = (.1 + .8 * random.random()) * W * S; y = (.1 + .8 * random.random()) * H * S; ph2 = (t + k / 7) % 1; star(d, x, y, (2 + 9 * abs(math.sin(ph2 * math.pi))) * S, (255, 255, 255))
    pr = 30 * S * (1 + (.06 * ph if fx in ('pop', 'pulse') else 0))
    piece(d, kind, W * S * .5 + dx, H * S * .34 + dy, pr, (255, 255, 255))
    size = int(30 * S * sc * (1 if len(text) < 9 else .85)); f = ImageFont.truetype(FONT, size)
    if fx == 'dots': text = text.rstrip('.') + '.' * (1 + i * 3 // N)
    tw = d.textlength(text, font=f); x = cx - tw / 2 + dx; y = cy + 8 * S + dy * .2
    d.text((x + 2 * S, y + 2 * S), text, font=f, fill=(0, 0, 0), anchor='lm'); d.text((x, y), text, font=f, fill=(255, 255, 255), anchor='lm')
    return img.resize((W, H), Image.LANCZOS)
os.makedirs(OUT, exist_ok=True); meta = []
for gid, text, fx, c1, c2, kind in GIFS:
    fr = [frame(i, gid, text, fx, c1, c2, kind) for i in range(N)]
    pal = [f.quantize(colors=64, method=Image.MEDIANCUT, dither=Image.Dither.NONE) for f in fr]
    pal[0].save(os.path.join(OUT, gid + '.gif'), save_all=True, append_images=pal[1:], duration=90, loop=0, optimize=True, disposal=1)
    meta.append({'id': gid, 'label': text.rstrip('.!?')})
json.dump(meta, open(os.path.join(OUT, 'index.json'), 'w'), indent=0)
print(len(meta), 'gifs', sum(os.path.getsize(os.path.join(OUT, m['id'] + '.gif')) for m in meta) // 1024, 'KB')
