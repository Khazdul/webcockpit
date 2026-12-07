# r8 (stage 97, M40): the largest change per step of the timers' pulse (src/panes/timers.css, 1.4 s ease-in-out,
# two 0.7 s segments) when stepped at 60/30/20/10 Hz.   python3 -I pulse-steps.py
def bez(p1x, p1y, p2x, p2y):
    def s(t, a, b): return 3*(1-t)**2*t*a + 3*(1-t)*t*t*b + t**3
    def y(x):
        lo, hi = 0.0, 1.0
        for _ in range(60):
            m = (lo+hi)/2
            lo, hi = (m, hi) if s(m, p1x, p2x) < x else (lo, m)
        return s((lo+hi)/2, p1y, p2y)
    return y
f = bez(0.42, 0, 0.58, 1)
for name, delta in [('fill/ring opacity 1-0.3', 0.7), ('icon opacity 1-0.35', 0.65), ('icon drop-shadow blur, em', 0.18)]:
    for hz in (60, 30, 20, 10):
        dt = 1000/hz/700
        best = max(abs(f(min(1, i/2000+dt)) - f(i/2000)) for i in range(2001))
        print(f'{name:26s} {hz:3d} Hz  max step {delta*best:.3f}')
