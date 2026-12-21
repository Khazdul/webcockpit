| run (UTC) | scenario: phase | `frame_rate` | s | main process % median (min-max) | tab processes % | W | max C | busiest threads |
|---|---|---|---|---|---|---|---|---|
| 12-21214043 | check: still page | ? | 15 | 1 (0-14) | 0 | 5.5 | 66 | - |
| 12-21214043 | check: endless animation | ? | 15 | 221 (195-379) | 0 | 43.2 | 90 | Renderer 83, WRRende~ckend 52, glean.d~patcher 47, MainThread 16, WaylandProxy 13, Compositor 13 |
| 12-21214043 | check: still page again | ? | 15 | 0 (0-1) | 0 | 5.5 | 68 | - |
| 12-21214143 | controls: about:blank | ? | 15 | 1 (0-42) | 0 | 6.3 | 71 | - |
| 12-21214206 | check: still page | ? | 15 | 0 (0-10) | 0 | 5.7 | 65 | - |
| 12-21214206 | check: endless animation | ? | 15 | 5 (4-48) | 0 | 7.4 | 85 | - |
| 12-21214206 | check: still page again | ? | 15 | 0 (0-1) | 0 | 5.6 | 67 | - |
| 12-21214317 | controls: about:blank | 0 | 15 | 0 (0-11) | 0 | 4.8 | 62 | - |
| 12-21214317 | controls: new tab | 0 | 15 | 1 (0-44) | 0 | 5.2 | 62 | - |
| 12-21214317 | controls: static page | 0 | 15 | 0 (0-45) | 0 | 5.9 | 95 | - |
| 12-21214317 | controls-fr0: **given up for heat** after 57.2 s (in "static page") | | | 45 | 0 | 22.4 | 95 | |
| 12-21214436 | controls: about:blank | 0 | 15 | 0 (0-11) | 0 | 4.6 | 60 | - |
| 12-21214436 | controls: new tab | 0 | 15 | 1 (0-43) | 0 | 5.4 | 60 | - |
| 12-21214436 | controls: static page | 0 | 15 | 0 (0-2) | 0 | 4.6 | 65 | - |
| 12-21214537 | play: start page | 0 | 5 | 36 (24-116) | 0 | 26.2 | 89 | WRWorkerLP 9, Renderer 6, WRRende~ckend 6, BgIOThr~Pool  5 |
| 12-21214537 | play: connected, still | 0 | 15 | 1 (0-274) | 0 | 12.4 | 93 | WRWorkerLP 21, MainThread 7 |
| 12-21214537 | play: connected, later | 0 | 15 | 0 (0-44) | 0 | 6.3 | 87 | - |
| 12-21214651 | mod: full | 0 | 15 | 0 (0-84) | 0 | 5.8 | 79 | - |
| 12-21214729 | mod-fr0: **given up for heat** after 4 s (in "start") | | | 92 | 0 | 55.6 | 95 | |
| 12-21214754 | mod-fr0: **given up for heat** after 1 s (in "start") | | | 143 | 0 | 33 | 100 | |
| 12-21214901 | connect-fr0: **given up for heat** after 2 s (in "start") | | | 303 | 29 | 53.1 | 97 | |
| 12-21215255 | connect-fr0: **given up for heat** after 5 s (in "connect") | | | 70 | 149 | 59.5 | 95 | |
| 12-21215427 | variants: nothing | 0 | 4 | 5 (0-9) | 0 | 5.8 | 62 | - |
| 12-21215427 | variants: finish | 0 | 4 | 0 (0-1) | 0 | 4.5 | 60 | - |
| 12-21215427 | variants: restarted | 0 | 4 | 0 (0-51) | 0 | 6.6 | 67 | DOM Worker 5 |
| 12-21215427 | variants: displaynone | 0 | 4 | 2 (0-7) | 0 | 5.3 | 63 | - |
| 12-21215427 | variants: visibility | 0 | 2 | 49 (3-49) | 157 | 35.9 | 99 | MainThread 11 |
| 12-21215427 | variants-A-fr0: **given up for heat** after 31 s (in "visibility") | | | 49 | 157 | 37.1 | 99 | |
| 12-21215516 | variants: nothing | 0 | 4 | 5 (1-9) | 0 | 6.2 | 63 | - |
| 12-21215516 | variants: removed | 0 | 4 | 0 (0-0) | 0 | 4.7 | 62 | - |
| 12-21215516 | variants: paused | 0 | 4 | 1 (0-1) | 0 | 5 | 72 | - |
| 12-21215516 | variants: pausedatonce | 0 | 4 | 94 (0-167) | 1 | 14.7 | 78 | MainThread 23, IndexedDB IO  9, IPDL Background 6, DOM Worker 6, Backgro~Pool  5 |
| 12-21215516 | variants: pausedatonce: after reset | 0 | 5 | 1 (0-43) | 0 | 6.2 | 64 | MainThread 5 |
| 12-21215516 | variants: stepped | 0 | 4 | 1 (0-4) | 0 | 4.8 | 61 | - |
| 12-21215516 | variants: steppedcancel | 0 | 4 | 0 (0-0) | 0 | 4.5 | 59 | - |
| 12-21215516 | variants: steppedremoved | 0 | 4 | 0 (0-1) | 0 | 4.3 | 60 | - |
| 12-21215516 | variants: waapifinish | 0 | 4 | 0 (0-2) | 0 | 7.3 | 89 | - |
| 12-21215620 | variants-C-fr0: **given up for heat** after 1 s (in "start") | | | 140 | 0 | 31.8 | 95 | |
| 12-21215758 | variants: nothing | 0 | 4 | 6 (1-9) | 0 | 6.3 | 61 | - |
| 12-21215758 | variants: running/close | 0 | 5 | 1 (0-35) | 13 | 7.2 | 65 | - |
| 12-21215758 | variants: running/close: closed | 0 | 4 | 1 (0-1) | 0 | 5.9 | 62 | - |
| 12-21215854 | mod: timers | 0 | 15 | 1 (0-142) | 1 | 8.2 | 73 | MainThread 6 |
| 12-21215921 | mod: keys+keysoff | 0 | 15 | 1 (0-171) | 0 | 7.8 | 69 | MainThread 7 |
| 12-21215952 | mod: bgtab | 0 | 15 | 1 (0-137) | 1 | 7.1 | 81 | - |
| 12-21220026 | mod: during bgtab plain | 0 | 15 | 1 (0-141) | 0 | 8.1 | 73 | MainThread 7 |
| 12-21220058 | mod-fr0: **given up for heat** after 4 s (in "start") | | | 42 | 6 | 15.9 | 100 | |
| 12-21220242 | mod: during hide show | 0 | 15 | 1 (0-126) | 0 | 8.1 | 73 | MainThread 7 |
| 12-21220351 | mod: fight | 0 | 15 | 0 (0-45) | 0 | 6 | 64 | - |
| 12-21220433 | mod: fighttabs | 0 | 15 | 0 (0-39) | 0 | 5.8 | 69 | - |
| 12-21220515 | mod-fr0: **given up for heat** after 4 s (in "start") | | | 44 | 8 | 14.8 | 99 | |
| 12-21220700 | mod: pulse+pulseoff | 0 | 15 | 1 (0-145) | 1 | 8.1 | 74 | MainThread 6 |
| 12-21220742 | mod: pulse+pulseoff | 0 | 15 | 1 (0-162) | 1 | 8.1 | 64 | MainThread 6 |
| 12-21220813 | mod: pulse+bgtab | 0 | 15 | 1 (0-161) | 1 | 7.9 | 65 | MainThread 7 |
| 12-21220844 | mod: text+scroll | 0 | 15 | 1 (0-152) | 1 | 7.7 | 79 | MainThread 6 |
| 12-21220915 | mod: fightbg | 0 | 15 | 1 (0-143) | 0 | 7.8 | 85 | MainThread 8 |
| 12-21220957 | mod-fr0: **given up for heat** after 4 s (in "start") | | | 113 | 146 | 55.1 | 100 | |
| 12-21221641 | mod: weather+weatheroff | 0 | 15 | 3 (1-172) | 3 | 8.9 | 69 | MainThread 6 |
| 12-21221714 | restore-fr0: **given up for heat** after 7 s (in "restored~") | | | 10 | 0 | 6.4 | 64 | |
| 12-21221737 | restore-fr0: **given up for heat** after 1 s (in "start") | | | 129 | 0 | 31.1 | 96 | |
| 12-21222415 | restore-fr0: **given up for heat** after 7 s (in "restored~") | | | 9 | 1 | 6.9 | 59 | |
| 12-21222437 | restore-fr0: **given up for heat** after 7 s (in "restored~") | | | 9 | 0 | 5.8 | 60 | |
| 12-21222459 | restore-fr0: **given up for heat** after 7 s (in "restored~") | | | 8 | 0 | 7.4 | 63 | |
| 12-21222521 | restore-fr0: **given up for heat** after 7 s (in "restored~") | | | 9 | 0 | 6.2 | 73 | |
| 12-21222545 | tabops-fr0: **given up for heat** after 1 s (in "start") | | | 143 | 0 | 34.3 | 99 | |
| 12-21223225 | tabops: switch: animation gone | 0 | 15 | 1 (0-139) | 0 | 7.5 | 71 | MainThread 6 |
| 12-21223256 | tabops-fr0: **given up for heat** after 1 s (in "start") | | | 143 | 0 | 34.7 | 100 | |
| 12-21223934 | tabops: reload: animation gone | 0 | 15 | 1 (0-166) | 0 | 7.7 | 74 | MainThread 7 |
| 12-21224007 | tabops: close: tab gone | 0 | 15 | 0 (0-11) | 0 | 5.1 | 68 | - |
| 12-21224033 | tabops-fr0: **given up for heat** after 1 s (in "start") | | | 142 | 0 | 34 | 97 | |
| 12-21224711 | tabops-fr0: **given up for heat** after 6 s (in "start") | | | 206 | 160 | 64.7 | 95 | |
| 12-21224726 | tabops-fr0: **given up for heat** after 5 s (in "start") | | | 237 | 168 | 65 | 95 | |
| 12-21224741 | restore-fr0: **given up for heat** after 1 s (in "start") | | | 140 | 0 | 34.4 | 97 | |
| 12-21225419 | restore-fr0: **given up for heat** after 7 s (in "restored~") | | | 9 | 0 | 6.8 | 62 | |
| 12-21225451 | restore-fr0: **given up for heat** after 7 s (in "restored~") | | | 9 | 0 | 6.2 | 62 | |
| 12-21225522 | restore: restored | 0 | 15 | 0 (0-84) | 0 | 6 | 68 | - |
| 12-21225609 | tabops: tearoff: the new window closed | 0 | 15 | 0 (0-161) | 0 | 8.1 | 79 | MainThread 8 |
| 12-21225651 | mod-fr0: **given up for heat** after 6 s (in "start") | | | 252 | 148 | 69.7 | 100 | |
| 12-21225712 | mod-fr0: **given up for heat** after 1 s (in "start") | | | 139 | 0 | 35.4 | 100 | |
| 12-21225716 | mod-fr0: **given up for heat** after 2 s (in "start") | | | 335 | 26 | 60.4 | 100 | |
| 12-21225722 | mod-fr0: **given up for heat** after 1 s (in "start") | | | 143 | 0 | 34.7 | 96 | |
| 12-21225726 | mod-fr0: **given up for heat** after 1 s (in "start") | | | 139 | 0 | 35.1 | 96 | |
| 12-21225732 | mod-fr0: **given up for heat** after 1 s (in "start") | | | 144 | 0 | 35 | 95 | |
| 12-21225736 | mod-fr0: **given up for heat** after 1 s (in "start") | | | 141 | 0 | 35.1 | 96 | |
| 12-21225742 | mod-fr0: **given up for heat** after 2 s (in "start") | | | 350 | 32 | 60.9 | 99 | |
| 12-21225751 | mod-fr0: **given up for heat** after 1 s (in "start") | | | 139 | 0 | 34.5 | 100 | |
| 12-21225759 | restore-fr0: **given up for heat** after 1 s (in "start") | | | 138 | 0 | 34.7 | 100 | |
| 12-21225803 | restore-fr0: **given up for heat** after 7 s (in "restored~") | | | 8 | 0 | 6.8 | 65 | |
| 12-21225853 | restore-fr0: **given up for heat** after 1 s (in "start") | | | 140 | 0 | 35.2 | 100 | |
| 12-21225906 | popups-fr0: **given up for heat** after 19 s (in "start") | | | 70 | 0 | 20.3 | 95 | |
| 12-21225937 | popups-fr0: **given up for heat** after 1 s (in "start") | | | 140 | 0 | 34.4 | 97 | |
| 12-21225950 | popups: popup menu, open 60 ms | 0 | 15 | 0 (0-147) | 0 | 8 | 83 | MainThread 7 |
| 12-21230042 | popups: popup menu, open 600 ms | 0 | 4 | 0 (0-65) | 0 | 8.3 | 100 | MainThread 6 |
| 12-21230042 | popups-fr0: **given up for heat** after 31 s (in "popup menu, open 600 ms") | | | 65 | 0 | 16.1 | 100 | |
| 12-21230156 | popups: popup menu, open 600 ms | 0 | 15 | 1 (0-139) | 0 | 7.9 | 87 | MainThread 8 |
| 12-21230252 | popups: popup identity, open 60 ms | 0 | 15 | 0 (0-129) | 0 | 8 | 87 | MainThread 8 |
| 12-21230344 | popups: popup notify, open 60 ms | 0 | 8 | 0 (0-70) | 0 | 6.5 | 100 | - |
| 12-21230344 | popups-fr0: **given up for heat** after 31 s (in "popup notify, open 60 ms") | | | 70 | 0 | 16.3 | 100 | |
| 12-21230439 | popups: popup notify, open 60 ms | 0 | 15 | 0 (0-135) | 0 | 8.2 | 69 | MainThread 8 |
| 12-21230531 | popups: popup notify, open 600 ms | 0 | 15 | 1 (0-130) | 0 | 8 | 87 | MainThread 7 |
| 12-21230626 | popups: popup context, open 100 ms | 0 | 15 | 0 (0-144) | 0 | 8 | 68 | MainThread 8 |
| 12-21230726 | popups: popup tooltip, open 100 ms | 0 | 15 | 0 (0-126) | 0 | 8.4 | 94 | MainThread 7 |
| 12-21230818 | mod-fr0: **given up for heat** after 2 s (in "start") | | | 338 | 30 | 61.3 | 95 | |
| 12-21230835 | mod-fr0: **given up for heat** after 1 s (in "start") | | | 140 | 0 | 34.4 | 96 | |
| 12-21230848 | mod-fr0: **given up for heat** after 7 s (in "start") | | | 277 | 144 | 69.6 | 99 | |
| 12-21230917 | mod-fr0: **given up for heat** after 2 s (in "start") | | | 351 | 31 | 63.2 | 99 | |
| 12-21230931 | mod-fr0: **given up for heat** after 2 s (in "start") | | | 339 | 33 | 61.6 | 97 | |
| 12-21230946 | mod-fr0: **given up for heat** after 27 s (in "start") | | | 148 | 71 | 42.8 | 95 | |
| 12-21231030 | restore-fr0: **given up for heat** after 1 s (in "start") | | | 140 | 0 | 34.4 | 100 | |
| 12-21231042 | restore-fr0: **given up for heat** after 1 s (in "start") | | | 137 | 0 | 33.9 | 97 | |
| 12-21231055 | restore-fr0: **given up for heat** after 7 s (in "restored~") | | | 9 | 0 | 7.3 | 63 | |
| 12-21231136 | orphan: orphan p, frame_rate 0 | 0 | 6 | 288 (186-360) | 0 | 49.6 | 91 | Renderer 82, WRRende~ckend 47, glean.d~patcher 40, MainThread 26, WaylandProxy 11, Compositor 11 |
| 12-21231136 | orphan: -1, no restart | -1 | 7 | 191 (184-238) | 0 | 45.9 | 97 | Renderer 81, WRRende~ckend 43, glean.d~patcher 38, MainThread 11, WaylandProxy 10, Compositor 10 |
| 12-21231136 | orphan-fr0: **given up for heat** after 33 s (in "-1, no restart") | | | 194 | 0 | 45.3 | 97 | |
| 12-21231245 | orphan-fr0: **given up for heat** after 1 s (in "start") | | | 141 | 0 | 34.2 | 100 | |
| 12-21231258 | orphan-fr0: **given up for heat** after 18 s (in "start") | | | 101 | 83 | 34.3 | 100 | |
| 12-21231338 | orphan-fr0: **given up for heat** after 1 s (in "start") | | | 140 | 0 | 35.4 | 95 | |
| 12-21231351 | orphan: orphan nothing, frame_rate 0 | 0 | 5 | 174 (148-363) | 0 | 39.7 | 96 | Renderer 70, WRRende~ckend 34, glean.d~patcher 30, MainThread 25, IndexedDB IO  11, Compositor 10 |
| 12-21231351 | orphan-fr0: **given up for heat** after 23.2 s (in "orphan nothing, frame_rate 0") | | | 363 | 0 | 53 | 96 | |
| 12-21231523 | orphan-fr0: **given up for heat** after 18 s (in "start") | | | 111 | 92 | 39.1 | 95 | |
| 12-21231553 | orphan-fr0: **given up for heat** after 1 s (in "start") | | | 139 | 0 | 34.1 | 100 | |
| 12-21231612 | orphan-fr0: **given up for heat** after 1 s (in "start") | | | 141 | 0 | 33.6 | 96 | |
| 12-21231625 | orphan: orphan p, frame_rate 0 | 0 | 3 | 193 (186-330) | 1 | 47.6 | 88 | Renderer 82, WRRende~ckend 44, glean.d~patcher 38, MainThread 16, Compositor 11, WaylandProxy 10 |
| 12-21231625 | orphan: -1, no restart | -1 | 3 | 201 (200-282) | 0 | 47.2 | 87 | Renderer 84, WRRende~ckend 46, glean.d~patcher 40, MainThread 17, Compositor 11, WaylandProxy 10 |
| 12-21231625 | orphan: 0 again | 0 | 2 | 191 (187-191) | 0 | 44.5 | 84 | Renderer 84, WRRende~ckend 42, glean.d~patcher 37, Compositor 11, WaylandProxy 10, MainThread 7 |
| 12-21231712 | orphan: orphan p, frame_rate 0 | 0 | 3 | 192 (189-221) | 0 | 43.7 | 95 | Renderer 85, WRRende~ckend 45, glean.d~patcher 37, Compositor 10, WaylandProxy 9, MainThread 8 |
| 12-21231712 | orphan-fr0: **given up for heat** after 21.2 s (in "orphan p, frame_rate 0") | | | 221 | 1 | 45.4 | 95 | |
| 12-21231746 | orphan-fr0: **given up for heat** after 1 s (in "start") | | | 141 | 0 | 34.7 | 100 | |
| 12-21231759 | orphan-fr0: **given up for heat** after 18 s (in "start") | | | 108 | 90 | 36.9 | 97 | |
| 12-21231829 | orphan: orphan p, frame_rate 0 | 0 | 3 | 190 (185-331) | 0 | 47.8 | 87 | Renderer 82, WRRende~ckend 44, glean.d~patcher 38, MainThread 17, IndexedDB IO  11, WaylandProxy 10 |
| 12-21231829 | orphan: an empty tab in front | 0 | 3 | 157 (156-217) | 0 | 35.6 | 81 | Renderer 61, WRRende~ckend 47, glean.d~patcher 29, MainThread 13, Compositor 8, WaylandProxy 5 |
| 12-21231829 | orphan: the tab closed | 0 | 5 | 157 (153-208) | 0 | 35.4 | 92 | Renderer 62, WRRende~ckend 48, glean.d~patcher 30, Compositor 9, MainThread 8, WaylandProxy 6 |
| 12-21231926 | orphan: orphan nothing, frame_rate 0 | 0 | 3 | 154 (151-280) | 0 | 37.4 | 82 | Renderer 70, WRRende~ckend 34, glean.d~patcher 30, MainThread 15, Compositor 10, DOM Worker 9 |
| 12-21231926 | orphan: -1, no restart | -1 | 3 | 155 (148-219) | 0 | 35.3 | 86 | Renderer 69, WRRende~ckend 33, glean.d~patcher 29, MainThread 12, Compositor 10, WaylandProxy 7 |
| 12-21231926 | orphan: 0 again | 0 | 2 | 148 (148-148) | 0 | 34.2 | 82 | Renderer 69, WRRende~ckend 33, glean.d~patcher 28, Compositor 9, WaylandProxy 7, MainThread 5 |
| 12-21232025 | orphan: orphan p, frame_rate 0 | 0 | 3 | 206 (193-316) | 0 | 46.7 | 83 | Renderer 83, WRRende~ckend 47, glean.d~patcher 38, MainThread 18, Compositor 11, WaylandProxy 10 |
| 12-21232025 | orphan: an empty tab in front | 0 | 3 | 160 (150-205) | 0 | 35.4 | 87 | Renderer 61, WRRende~ckend 45, glean.d~patcher 28, MainThread 12, Compositor 9, WaylandProxy 6 |
| 12-21232025 | orphan: the tab closed | 0 | 5 | 157 (153-210) | 0 | 35.5 | 92 | Renderer 61, WRRende~ckend 48, glean.d~patcher 29, MainThread 9, Compositor 8, WaylandProxy 6 |
| 12-21232152 | mod-fr0: **given up for heat** after 2 s (in "start") | | | 343 | 33 | 61.6 | 97 | |
| 12-21232216 | mod-fr0: **given up for heat** after 2 s (in "start") | | | 355 | 34 | 63.7 | 97 | |
| 12-21232236 | mod-fr0: **given up for heat** after 1 s (in "start") | | | 141 | 0 | 34 | 95 | |
| 12-21232253 | restore-fr0: **given up for heat** after 1 s (in "start") | | | 138 | 0 | 34.5 | 95 | |
| 12-21232337 | restore-fr0: **given up for heat** after 7 s (in "restored~") | | | 9 | 0 | 6.6 | 62 | |
| 12-21232418 | restore-fr0: **given up for heat** after 7 s (in "restored~") | | | 8 | 0 | 6.2 | 58 | |
| 12-21232459 | long-fr0: **given up for heat** after 1 s (in "start") | | | 141 | 0 | 34.8 | 100 | |
| 12-21232512 | long: long, round 1 | 0 | 15 | 0 (0-5) | 0 | 5.5 | 67 | - |
| 12-21232512 | long-fr0: **given up for heat** after 78.1 s (in "between") | | | 68 | 42 | 22.8 | 95 | |
| 12-21232651 | long-fr0: **given up for heat** after 2 s (in "start") | | | 332 | 28 | 61.2 | 100 | |
