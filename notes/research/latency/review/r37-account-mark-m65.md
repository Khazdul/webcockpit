# r37: code and method review, stage 101 (the account mark: no glass blur under an overlay, M65)

**r37: review of stage 101 `feat/101-account-mark` (9e7d3574, 5281c506, f595eb9c; ADR 0206 Proposed) and series M65**

**Verdict: PASS with notes.** The rule is correct, small and scoped. Every frame it matches lies under a full-stack veil, and the change it makes there is below what anyone can see: in Chromium at most 3/255 settled, and at most 7/255 even with the veil frozen at opacity 0 (F2). It drops nothing else, and the blur comes back in the same style flush as the pop. The e2e test proves the property and fails on `main`. M65's headline holds: under `frame_rate` 0 the ranges do not overlap, and CPU agrees, 31 → 21 % in both B runs. Three should-fixes go in ADR 0206 and the stage entry before acceptance: F3 (the screenshot proof), F7 (the effect's size was measured with twice the filters) and F8 (the spread).

Checks ran under the lock (`s101/MEASURING`, 15:52–15:54 and ~16:00, released): one Playwright Chromium + one Playwright Firefox pair on port 5700, plus one Chromium open-moment pair. Headless, 1280×800, `?skyFreeze`, the Profiles page and its NEW dialog. Files are in the reviewer's scratchpad, not kept. No unit or tsc run: the change in `src` is one CSS rule.

**Code**

- **F1 (note): the selector matches only frames that a veil covers completely.**
  - `data-under` is set by `stack.tsx` (`under = !isTop && i >= page`) only on frames between the page and the top overlay. Every `overlay: true` push (36 sites) renders `Dialog`, which always draws `.wc-lk-veil`. That veil is `inset: 0` in the overlay frame, which is `inset: 0` in the stack. On the start surface every frame is `inset: 0` too (start.css).
  - So the veil covers the whole under-frame whatever the dialog's size, and on the phone as well. Inline dialogs (`is-inline`) are not stack overlays and are not matched.
  - The veil is translucent: rgba 0.42–0.7, and Paper 0.14–0.3. But where Paper applies (windows, the ESC menu) the under-frame has no blur on `main` either: `--lk-glass-blur: none` and `.wc-lk-inwin > .wc-lk-win` has none. The large and full boxes have no blur. So the rule changes pixels only on the start surface's Lykta pages: the `.wc-lk-win` blur(9px) and the glass buttons' blur(4px).
- **F2 (note): it is invisible under the veil.**
  - Settled, Chromium: with the rule vs. without it (the frame's `data-under` taken off and `display:block` kept), max 3.4/255 gray, mean 0.18, over 1178×689 px.
  - The open instant, Chromium: veil and dialog paused at opacity 0, the worst case of the 0.2 s fade, where the blur goes off at once. Inside the window, max 7/255, mean 0.9. That figure includes the sky's load-to-load drift between the two contexts.
  - The control proves the capture can see the blur: the top frame with all backdrop filters vs. none gave max 168/255.
  - Not checked: a day sky with bright cloud edges behind the window. Low risk: a 0.58 fill and the soft blobs.
- **F3 (should-fix): the ADR's "pixel for pixel" proof is blind.**
  - `m65-diag/shot-{blur,noblur,blur2}.png` are byte-identical (sha256 b972c3a1…), and there was no control. In r37's Playwright Firefox, the same top-frame control (all filters vs. none) differs by only max 2/255, where Chromium differs by 168. Playwright's Firefox capture hardly renders `backdrop-filter`, so identical shots prove nothing.
  - The shots also used a different rule (F1 in `diag.spec.ts`: the token plus `.wc-lk-win`), not the shipped one.
  - Fix, in ADR 0206 "The look" and the stage entry: replace the sentence with "Under the veil the change is at most 3/255 settled and 7/255 at the first frame of the veil's fade (Playwright's Chromium, review r37; its top-frame control differs by 168/255). Playwright's Firefox screenshots do not show the blur (control 2/255), so they prove nothing here." Also fix the source comment in `look-overlay.css`: "(the screenshots are the same pixel for pixel)" becomes "(at most 3/255, review r37)".
- **F4 (note): nothing else is dropped, nothing flashes.**
  - Only `backdrop-filter` and `-webkit-backdrop-filter` are set. `filter` (the drop-shadows, `saturate(0.9)`) is untouched. Pseudo-elements are not matched by `*`, and none in `src` carry a backdrop filter.
  - On the pop, `data-under` and `hidden` leave in the same render, and there is no veil fade-out, so the blur is back in the next frame. Holds never apply to overlays.
  - On open, the blur goes before the veil has faded in. That is F2's open instant: invisible.
  - Docks, panes and the poster lie outside stacks and are unaffected.
- **F5 (note): the e2e test is sound.**
  - `overlay-blur.spec.ts` asserts no drawn backdrop filter inside `[data-under]`, the page still drawn, and the blur back after Esc. On `main`, `under` holds 8 entries (r37 census: `wc-lk-back`, `wc-lk-win`, six `wc-lk-btn`), so the test fails there.
  - It covers the Profiles page, not the Account page. Enough, because the rule is generic.

**Method (M65)**

- **F6 (note): the protocol is right.**
  - `notes-m65.txt` (15:30:24) was written before the first block (15:32:07), and its failure criteria are explicit.
  - The blocks ran A-r1, B-r1, B-r2, A-r2: ABBA for `sys0`, one a side elsewhere. Builds e2eb598c vs. 5281c506 = the merge base and the fix, and `git diff -- src` patch-id 06f9698a equals the branch's whole `src` diff.
  - The load guard and hypr-idle (0.0–0.2 %) passed every block.
  - The reducer's verdict (ranges do not overlap and |d| > 0.3 W) is applied honestly. `DIFFERENT` holds with a 0.61 W gap, and n = 1 cells are labelled `check`.
- **F7 (should-fix): the effect's size was measured with about twice the filters the ADR names.**
  - The growing session is symmetric between arms: one server per build, the same run index per arm. But it inflates the effect: main's filters under the veil rose 7 → 16 across its runs, and its `sys0` dialog runs had 13 and 14. A user with one device has 7 (`diag5`: 6.1 → 4.5 W).
  - Fix, in ADR 0206 Consequences: "M65's main `frame_rate` 0 dialog runs had 13–14 backdrop filters under the veil, not 7 (the fake server's sessions). The −1.24 W is for that page; for one device the diagnostic's −1.6 W (`diag5`, Playwright's Firefox) is the closer figure, with no series behind it."
- **F8 (should-fix): name the foreign Chromium and qualify the spread.**
  - A foreign Chromium (pid 531243, `--top-chrome-webui`, the owner's browser) ran through all 16 windows (`m65.log`). It is not in the CPU column.
  - B's two `sys0` dialog runs (4.35 W at 21.0 % CPU, 5.57 W at 20.5 %) have the same page CPU. The 1.2 W lies outside the measured processes: GPU or package, or that browser.
  - The `dialog-nomark` runs painted 20/s (A-r2) and 13/s (B-r2) where they should be still. Their watts are level, so this does not matter for the verdict, but it is unexplained.
  - Fix: add to "Not clean in M65": "a foreign Chromium (the owner's) ran through the series; B's 4.35/5.57 W runs had the same page CPU (21 %), so the spread is outside the page; two no-mark runs painted (20/s, 13/s), unexplained". State the CPU figure (31 → 21 %) as the robust one.
- **F9 (note): the prediction misses are reported honestly.** Firefox as installed gave −1.94, outside the predicted −1.0…+0.3, and Chromium −0.84 where "near level" was predicted. The ADR and the stage entry both say the prediction missed in size, and why.

**ADR 0206 vs. data:** the table, CPU, paints and census figures match `m65-reduced.txt`, and the patch-id matches. The only mismatches are those in F3, F7 and F8.
