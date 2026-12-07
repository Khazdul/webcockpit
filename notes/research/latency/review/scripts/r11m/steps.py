# r11: the largest step of a CSS timing function sampled every 50 ms (the quiet page's 20 Hz grid), any phase.
# ease-in-out over 0.7 s x 0.7 opacity (the pulse, r8 F5) and ease over 0.4 s x the bar's change (the group fill).
def bez(p1x, p1y, p2x, p2y):
    def f(x):
        lo, hi = 0.0, 1.0
        for _ in range(60):
            t = (lo + hi) / 2
            bx = 3*(1-t)**2*t*p1x + 3*(1-t)*t*t*p2x + t**3
            lo, hi = (t, hi) if bx < x else (lo, t)
        t = (lo + hi) / 2
        return 3*(1-t)**2*t*p1y + 3*(1-t)*t*t*p2y + t**3
    return f
def maxstep(f, dur, step, phases=200):
    best = 0
    for k in range(phases):
        ph = k / phases * step
        ts = [0.0] + [min(dur, ph + i*step) for i in range(int(dur/step) + 2) if ph + i*step > 0] + [dur]
        ts = sorted(set(ts))
        best = max(best, max(f(b/dur) - f(a/dur) for a, b in zip(ts, ts[1:])))
    return best
ease_in_out, ease = bez(.42, 0, .58, 1), bez(.25, .1, .25, 1)
for hz in (20, 30):
    s = 1 / hz
    print(f"{hz} Hz: pulse fill/ring max step {0.7*maxstep(ease_in_out, 0.7, s):.3f} opacity; group fill max step {maxstep(ease, 0.4, s)*100:.0f} % of the change ({maxstep(ease, 0.4, s)/(s/0.4)*1:.2f}x the even 1/{round(0.4*hz)})")
