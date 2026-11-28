# Comm and Statistics pane cost (bench/pane-cost.ts)

2026-11-28T14:58:05.802Z · 1728 × 1000, ratio 2 · runs 4 · load 0.87 2.36 2.97
Builds: main = http://localhost:5301, branch = http://localhost:5302. Renderers: firefox: Firefox; chromium-gpu: ANGLE (NVIDIA, Vulkan 1.4.351 (NVIDIA NVIDIA GeForce RTX 3050 Ti Laptop GPU (0x000025A0)), NVIDIA).

Ranges are over the runs (each run’s median or p95). ms unless named. With `--looks`: eight of twelve talkers and you have a look.

| Measure | firefox main | firefox branch | chromium-gpu main | chromium-gpu branch |
|---|---|---|---|---|
| Comm seed (1000 in one delivery): longest frame / pane script | 12.10–15.96 / 19.84–25.86 | 19.54–25.14 / 25.88–33.34 | 9.96–11.76 / 44.58–52.98 | 18.58–21.57 / 64.91–69.93 |
| Comm: message task, median / p95 | 0.72–0.74 / 1.46–1.72 | 0.70–0.78 / 1.00–1.56 | 0.38–0.41 / 0.58–0.62 | 0.39–0.42 / 0.52–0.67 |
| Comm: frame after a message, median / p95 | 6.06–7.06 / 8.74–9.58 | 7.44–7.98 / 10.76–12.06 | 4.18–4.62 / 6.45–7.60 | 5.34–5.69 / 7.52–9.50 |
| Comm: pane render script, median | 3.18–3.60 | 4.56–4.82 | 1.59–1.69 | 1.60–1.87 |
| Comm burst (50 in 1 s): frames median / p95 / max | 3.64–4.04 / 5.02–6.36 / 5.6–8.9 | 4.46–4.94 / 5.58–6.82 / 6.3–10.2 | 3.32–3.89 / 6.32–8.94 / 7.7–9.7 | 3.13–3.91 / 7.18–8.50 / 8.2–10.2 |
| Comm burst: long frames (LoAF > 50 ms or rAF gap > 50 ms) | 1–2 | 1–2 | 0–1 | 0 |
| Comm burst: main-thread per message (Chromium trace) | — | — | 5.89–6.38 | 6.18–6.71 |
| Statistics: longest frame after a kill, median / max | — / — | — / — | — / — | — / — |
| Statistics: rAF callback time per kill window, median | — | — | — | — |
| Statistics: main-thread per kill (Chromium trace) | — | — | — | — |
| Statistics tick (20 s idle): worst frame per second, median | — | — | — | — |
| Statistics tick: animation frames with callbacks per second | — | — | — | — |
| Statistics tick: main-thread per second (Chromium trace) | — | — | — | — |

