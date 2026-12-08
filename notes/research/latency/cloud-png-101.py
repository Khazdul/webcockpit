# Stage 101, goal 1: pictures from cloud-glass-101.mjs's recordings (after cloud-glass-luma-101.mjs).
#   python3 notes/research/latency/cloud-png-101.py <outdir> <out-prefix> <name> [<name> ...]
# <out-prefix>-strip.png: for each run, a strip of consecutive *changed* pictures of the box (the first 12 after 2 s),
# brightness-stretched x3 around the strip's mean so a blink is visible (the label says so);
# <out-prefix>-luma.png: the box's mean luma on every rendered refresh over the recording, one row per run.
import json
import os
import sys

from PIL import Image, ImageDraw

d, prefix, *names = sys.argv[1:]
STRETCH = 3.0
strips, charts = [], []
for name in names:
    base = os.path.join(d, name)
    lj = json.load(open(base + '.luma.json'))
    w, h, t, L = lj['w'], lj['h'], lj['t'], lj['L']
    raw = open(base + '.frames', 'rb').read()
    n = len(t)
    fr = lambda k: raw[k * w * h * 3:(k + 1) * w * h * 3]
    # 12 consecutive changed pictures from 2 s in
    ks, k = [], 1
    while k < n and t[k] - t[0] < 2000:
        k += 1
    while k < n and len(ks) < 12:
        if fr(k) != fr(k - 1):
            ks.append(k)
        k += 1
    mean = sum(L[i] for i in ks) / max(1, len(ks))
    tw, th = w // 2, h // 2
    row = Image.new('RGB', (tw * len(ks) + 4 * len(ks), th + 18), (20, 20, 20))
    dr = ImageDraw.Draw(row)
    for j, kk in enumerate(ks):
        im = Image.frombytes('RGB', (w, h), fr(kk)).resize((tw, th))
        im = im.point(lambda v: max(0, min(255, int(mean + (v - mean) * STRETCH))))
        row.paste(im, (j * (tw + 4), 18))
        dr.text((j * (tw + 4) + 2, 2), f'{t[kk] - t[0]:.0f}ms L{L[kk]:.1f}', fill=(220, 220, 220))
    strips.append((name, row))
    # chart
    W, H = 1200, 160
    c = Image.new('RGB', (W, H + 20), (250, 250, 250))
    dc = ImageDraw.Draw(c)
    lo, hi = min(L), max(L)
    pad = max(2.0, (hi - lo) * 0.1)
    lo, hi = lo - pad, hi + pad
    T = t[-1] - t[0]
    pts = [((ti - t[0]) / T * (W - 60) + 50, 10 + (1 - (v - lo) / (hi - lo)) * (H - 20)) for ti, v in zip(t, L)]
    for y in range(0, 5):
        yy = 10 + y * (H - 20) / 4
        dc.line([(50, yy), (W - 10, yy)], fill=(225, 225, 225))
        dc.text((2, yy - 6), f'{hi - y * (hi - lo) / 4:.1f}', fill=(90, 90, 90))
    dc.line(pts, fill=(40, 90, 200), width=2)
    g = lj['glass']
    dc.text((60, H + 4), f"{name}: box mean luma per rendered refresh over {T / 1000:.1f} s; |dL| p95 {g['dP95']:.2f} max {g['dMax']:.2f}, range {g['max'] - g['min']:.2f}", fill=(0, 0, 0))
    charts.append(c)

SW = max(r.width for _, r in strips) + 160
S = Image.new('RGB', (SW, sum(r.height + 8 for _, r in strips) + 20), (20, 20, 20))
ds = ImageDraw.Draw(S)
ds.text((4, 4), f'consecutive changed pictures of the fixed box (contrast x{STRETCH:g} about the mean)', fill=(255, 255, 255))
y = 20
for name, r in strips:
    ds.text((4, y + 20), name, fill=(255, 255, 255))
    S.paste(r, (160, y))
    y += r.height + 8
S.save(prefix + '-strip.png')
C = Image.new('RGB', (1200, sum(c.height for c in charts)), (255, 255, 255))
y = 0
for c in charts:
    C.paste(c, (0, y))
    y += c.height
C.save(prefix + '-luma.png')
print(prefix + '-strip.png', prefix + '-luma.png')
