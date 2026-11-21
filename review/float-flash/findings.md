# Float-flash diagnosis — one-frame text flash when the stats card finishes hiding

**Date:** 2026-11-21 · **Tree:** `design/instrument` @ `5b900ea` (clean; `7ab3903` is its parent — the one
commit between them touches only `.number-field` stepper styles, unrelated to the card) ·
**Browser under test:** vendored `chromium-1243` (`~/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome`),
cross-checked with Playwright `firefox-1543` · **Viewport:** 1280×960 (wide MQ `(min-width:761px) and
(min-aspect-ratio:4/3)` matches) · site served at `http://127.0.0.1:3281/`.

## Verdict in one paragraph

The reported flash could **not be reproduced as visible pixels** in this headless environment after ~25
instrumented hide runs (End-key, deep-drag, shallow-drag × idle / SwiftShader-GPU / 8× & 20× CPU throttle /
renderer-main-thread jank / boot-restore / resize-restore / mid-morph interrupts, styles + per-frame pixels +
WAAPI logs). What the investigation *did* find, measured and timestamped, is a family of **completion-moment
opacity-transition restarts** — the exact class of bug the owner described — that fire deterministically on
some engines/paths but are currently *invisible* only because the docked pill squeezes the stats grid into
**0px-wide columns** (measured: `gridTemplateColumns: 0px 0px 0px 0px`). Any layout change that gives those
columns ink turns the restart into the reported flash verbatim. Ranked findings and fixes below.

## Root design that produces the flash family

The hide (dock morph) parks the content's **specified** opacity at `1` for the whole flight and lets a
WAAPI animation (which ends at `opacity:0`, `fill:'forwards'`) carry the real fade:

- `styles.css:1217` — `html[data-stats-docked] .stats-shell.morphing .stats-handle, … .stats { opacity: 1; visibility: visible; }`
- `styles.css:1218` — `…morphing… { transition: none !important; }`

Then `finishMorph()`/`morphCleanup()` (`app-pip.js:59–70`, `42–58`) **cancels the animations and removes
`.morphing` in the same microtask**, forcing one style recalc to carry the specified value `1 → 0`. The
docked state declares that hidden value **through a transition**:

- `styles.css:1201` — `html[data-stats-docked] .stats-handle, html[data-stats-docked] .stats { opacity: 0; visibility: hidden; transition: opacity .1s ease, visibility 0s linear .1s; }`

Whether that recalc *snaps* or *restarts a fade from 1* depends on what the engine uses as the transition's
before-change value when the animation above it was just cancelled:

| Engine / path | Before-change value | Result |
| --- | --- | --- |
| Chromium 1243, morph completes (idle/GPU/throttled/janked) | the animation's end value (0) | **snap — no flash** (13 runs, pixels identical to settled) |
| Firefox 1543, morph completes (every hide) | the underlying specified value (1) | **transition restarts from 1** — measured |
| Chromium 1243, `activate()` restore (narrow→wide resize with a docked card; no morph runs) | the narrow-mode computed value (1) | **transition restarts from 1** — measured, deterministic |

## Ranked findings

### 1. Opacity-transition restart at hide completion — the reported bug's mechanism
*(style-proven on Firefox for every hide; style-proven on Chromium for the resize/activate restore path; pixel-invisible today only because the pill's stat columns are 0px wide)*

- **Exact cause:** `styles.css:1217` forces specified `opacity:1` during the morph; `app-pip.js:62`
  (`for(const a of m.anims)a.cancel()`) + `morphCleanup` flip to the `styles.css:1201` state
  (`opacity:0` *with* `transition: opacity .1s ease` and `visibility 0s linear .1s`) in one microtask.
  Engines that take the pre-animation underlying value as before-change restart a 1→0 fade exactly at
  completion, and the delayed visibility keeps the content **painted** for the whole fade.
- **Where it manifests (measured):**
  - Firefox, real site, End-key hide — `runs/ff-end-01/samples.json`, trail in `evidence/firefox-restart-trail.txt`:
    last morph frame `t−18ms statsOp=0.0197` → **completion `t+0ms statsOp=1.0, statsVis=visible`,
    `T:opacity` + `T:visibility` at currentTime 0** → fade runs ~110 ms. Frames: `runs/ff-end-01/pill/s0000–s0004.jpg`
    (note: headless Firefox screenshots bypass running transitions — the pinned-state experiment and
    `evidence/firefox-layout-zero-columns.json` establish what that state paints; see “Measurement limits”).
  - Chromium, resize-restore — `runs/resize-cycle-01/` (End-dock → 700px → 1280px), trail in
    `evidence/chromium-resize-restart-trail.txt`: re-activate at `t=30435`;
    `t+0 statsOp=1.0` → `+50ms 0.778` → `+61 0.425` → `+78 0.198` → `+94 0.075` → `+111 0.0`, with
    `T:opacity ×3 running`. Frames: `runs/resize-cycle-01/full/s0035–s0040.jpg` (the fade window itself
    fell between captures; the style stream is the proof).
- **Why it isn't visible today:** inside the docked pill the stats grid has no room —
  `evidence/firefox-layout-zero-columns.json`: pill 40×112 at x=1234; `#stats` h=392.9 but
  **`gridTemplateColumns: "0px 0px 0px 0px"`, all four `.stat` cells w=0** — the restarted fade animates
  zero-width ink. The same is true in Chromium (boot-docked probe measured `#stats` w=38 h=392.8).
  One change to the pill's inner layout (wider `--control`, a padding/gap tweak, a different grid) and this
  restart becomes the owner's flash, on every Firefox hide and every Chromium resize-restore.
- **Minimal fix (one line, `styles.css:1201`):** the dock direction never needs an opacity *transition* —
  the morph supplies the fade; the restore path should snap. Replace
  `transition: opacity .1s ease, visibility 0s linear .1s` with
  `transition: opacity 0s, visibility 0s linear 0s`.
  Then no engine or path can restart a fade from the forced `1`, on any layout.
  (Alternative, JS: in `finishMorph` cancel the content anims one rAF *after* the class removal, so the
  class-flip recalc sees the fill:forwards 0 as before-change — strictly more moving parts; prefer the CSS.)
  Check `check-motion-performance` afterwards: the dock settle loses ~100 ms of trailing transition —
  settle assertions only get faster.

### 2. Focus-ring linger on the pill after a drag-release hide — visible today, but it's a ring, not text
*(pixel-proven in the pinned Chromium)*

- **Exact cause:** `onDown` calls `handle.focus()` (`app-pip.js:248`) → the handle matches `:focus-visible`
  through the whole drag and morph, so the card carries
  `styles.css:1188` `outline: 2px solid var(--accent); outline-offset: 2px; border-color: var(--accent)`.
  At completion the handle is only hidden by the **delayed** visibility transition
  (`styles.css:1201` `visibility 0s linear .1s`), so the accent outline+border stay painted on the pill for
  ~100 ms and then drop **in a single frame** when visibility flips.
- **Where it manifests:** `runs/drag-deep-gpu-03/samples.json`, trail in `evidence/focus-ring-trail.txt`:
  at morph end `focusVisible=1, outline=solid|2px|rgb(36,87,230)|rgb(36,87,230)` through `t+129ms`;
  `t+139ms focusVisible=0, outline=none`. Pixel proof: `runs/drag-deep-normal-01/` — every post-completion
  frame diffs from the settled pill by exactly 15.01 in the pill crop; the diff image
  (`evidence/focus-ring-diff_linger_vs_final.png`) is a **border-only ring**, interior identical;
  `evidence/focus-ring-linger_s27.png` (double blue outline) vs `evidence/focus-ring-final.png` (single gray).
- **Minimal fix:** in `onUp` (`app-pip.js:287`), when the release docks, blur the handle —
  `if(side){ handle.blur(); setDocked(side,!reduced.matches); return; }` (keyboard docks via `End` don't
  pass through `onUp`, so keyboard focus is unaffected).

### 3. Compositor/main-thread divergence — the only mechanism that paints *readable-size* text at
completion; matches the owner's report; **not reproducible headless** (hypothesis, clearly labeled)

- The shell slide is a `transform` WAAPI animation (compositor-driven on a real GPU machine); the card's
  `clip-path` morph and the content fade **both carry main-thread-only properties** (clip-path; the content
  keyframes include `filter: blur()`, which forces the whole animation onto the main thread —
  `app-pip.js:190`). Under real load the compositor can present the card parked at the pill position while
  the main thread's clip/opacity are stale — i.e. a full-size card with readable stat text at the exact
  moment the hide (the slide) completes — for one or two frames. This host is documented
  (skill/`references/host-gate.md`) to run under memory pressure, which is when the owner would have seen it.
- **Attempted repro (all clean):** SwiftShader-composited runs (`runs/drag-deep-gpu-*`, `end-gpu`),
  8×/20× CPU throttle (`runs/end-throttle-*`, `end-jank-01`), and a renderer-main-thread busy-wait
  (`runs/drag-deep-diverge-*`: 14 ms/frame hog during the morph). Headless frame production is unified with
  the renderer, so the divergence cannot form; a real desktop GPU session is required to test it.
- **If it is the owner's observation, the hardening is the same one-liner as finding 1 plus optionally
  splitting the content fade** (drop `filter` from the dock content keyframes so the fade can composite —
  `app-pip.js:190`), which removes the main-thread dependency at completion. That is a judgment call for the
  orchestrator; it changes the melt's look.

## Measured clean (negative results, with method)

| Path | Runs | Evidence |
| --- | --- | --- |
| End-key hide, idle | 3 | `runs/end-normal-0{1,2,3}` — `evidence/negative-control-end-normal.txt`; post-completion frames diff **0.00** vs settled (53 frames) |
| Deep drag-release (overlap ≈300px, tuck fully faded) | 3 | `runs/drag-deep-normal-*` |
| Shallow drag-release (overlap ≈56px, tuck ≈0.85 opacity) | 3 | `runs/drag-shallow-normal-*` |
| Same three paths under real-GL SwiftShader | 6 | `runs/end-gpu-*`, `runs/drag-deep-gpu-*` |
| 8× and 20× CPU throttled | 4 | `runs/end-throttle-*`, `runs/end-jank-01` — cleanup still snaps to 0 (Chromium re-evaluates the fill:forwards anim at recalc time, so jank cannot strand a stale high value) |
| Renderer-main-thread jank during morph | 3 | `runs/drag-deep-diverge-*` |
| Boot/refresh with a docked card (localStorage restore) | 1 | `runs/boot-docked-01` — the docked attr lands before the first style recalc, so no transition ever starts (`so=0` from the first sample) |
| Double-End mid-morph interrupt | 3 | `runs/end-double-*` — `if(card.docked) return;` (`app-pip.js:333`) makes the second press a no-op; the non-animated re-dock path is unreachable from the keyboard |
| WAAPI cancel/snap-back between animation end and cleanup | all runs | `animlog.json` + samples: the `finished` microtask (`finishMorph`) always lands between rendering updates; the finished-uncancelled state never paints |

## Measurement limits discovered (cost hours; recorded for the next person)

1. **`Page.startScreencast` is dead in this environment** — Playwright-managed launch delivers **0 frames
   and stalls the animation pipeline** (a 580 ms dead zone where fresh WAAPI animations refused to start);
   self-launched `--headless=new` + `connectOverCDP` delivers 0–3 frames then stalls, with or without
   `--disable-gpu-vsync --disable-frame-rate-limit` + backgrounding flags. Probes: `screencast-probe.mjs`,
   `screencast-probe2.mjs`. Replacement: dense `Page.captureScreenshot` polling (~48–66 ms/shot floor,
   ~30 fps with two concurrent CDP sessions).
2. **`Page.captureScreenshot` with `clip` RESIZES the emulated viewport to the clip size** on this build
   (innerWidth collapsed 1280→74→660 in `runs/end-normal-*` v2), which flips the wide MQ and calls
   `deactivate()`, killing the morph mid-flight. A per-session `Emulation.setDeviceMetricsOverride` prevents
   it (`clip-probe.mjs`) but is no faster. Full-frame captures are safe; crop afterwards (`analyze.py`).
3. **`Animations.setPlaybackRate` does not exist** in this CDP build; `document.timeline.playbackRate` is
   unreliable (WAAPI ~3× instead of 20×, CSS transitions stall past 20 s — `rate-probe.mjs`).
   To stretch a window, slow the specific `Animation` objects (`a.updatePlaybackRate`) instead.
4. **Playwright's Firefox `page.screenshot` bypasses running/paused CSS transitions** — it captures the
   underlying style, so mid-transition pixels are unobtainable (verified with a transition slowed to 0.02×,
   paused, and even re-pinned as static inline styles: `runs/ff-end-01`). The state was therefore proven
   via the computed-style stream + geometry + hit-testing, and the *layout* consequence (zero-width columns)
   was established separately (`ff-layout.mjs`).
5. `MutationObserver` needs `attributeOldValue: true` to record old values (silent empty strings otherwise).

## Reproduction harness (all under `review/float-flash/`, diagnosis only — no source files touched)

- `hide-repro.mjs` — main driver: self-launched headless chrome via `connectOverCDP`, in-page rAF sampler
  (computed styles of shell/card/`#stats`/handle/dock + their `getAnimations()`), MutationObserver with
  `performance.now()`, `Element.animate` patch logging create/finish/cancel times, dense full-frame capture.
  Scenarios: `end-normal`, `drag-deep-normal`, `drag-shallow-normal`, `end-slow`, `end-double`,
  `end-throttle`, `end-jank`, `end-gpu`, `drag-deep-gpu`, `resize-cycle`, `end-diverge`, `drag-deep-diverge`.
- `firefox-site.mjs` — the same hide on Playwright Firefox (found the transition restart).
- `engine-probe.mjs` — minimal cancel+class-flip page, three engines (isolates the before-change semantics).
- `boot-flash.mjs`, `ff-layout.mjs`, `analyze.py` (pixel diffing), plus the probe scripts above.
- Raw data: `runs/<scenario>-<n>/` (frames + `samples.json` + `mutations.json` + `animlog.json` + `meta.json`).
