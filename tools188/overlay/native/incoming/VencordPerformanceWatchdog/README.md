# VencordPerformanceWatchdog

Always-on diagnostic that measures `requestAnimationFrame` / main-thread health
and attributes slowdowns to the offending plugin's source.

- **Classifies each stall by root cause** (the key feature). An independent
  event-loop heartbeat runs alongside the rAF cadence probe, so every flagged
  window is labelled:
  - **throttled** — rAF stalled but the event loop stayed alive: frames weren't
    delivered (compositor/vsync/GPU). *Not* a plugin blocking the thread.
  - **frozen** — the event loop *also* stalled with no long task: the renderer
    process was descheduled/frozen (OS/Electron/power). *Not* a plugin.
  - **blocked** — the loop stalled alongside a long JS task: something is hogging
    the main thread. This is the attributable, actionable culprit.
  - **hidden** — the window was hidden/occluded (expected throttling).
- **Silent until there's a real culprit.** By default (`notificationMode` =
  *blocked only*) it notifies *only* on a **blocked** window, naming the offender
  — so you aren't spammed for throttling/frozen/idle windows that aren't a
  plugin's fault. Set *all stalls* for the old noisy behaviour, or *off* for log
  only. Notifications persist in the Vencord Notification Log.
- **On-demand report.** A "Show rAF Health Report" button in the plugin settings
  shows the current window's stats + classification + ranked offenders any time.
- **Debug file log.** Turn on `debugMode` to append every window summary to
  `watchdog.log`. **Requires a full app restart** (native module).
- **Negligible overhead.** Stack capture is sampled (1-in-N) and gated by
  `captureStacks`; turn it off to confirm the monitor reads a full ~60fps itself.

Disabling the plugin fully restores `requestAnimationFrame`,
`cancelAnimationFrame`, any wrapped timers, and disconnects the long-task
observer and the event-loop heartbeat.

## Reading the debug log line

Each window logs one line, e.g.:

```
fps 18 · maxGap 567ms · p95 33ms · loopLag 540ms · block 0ms (0lt, obs=on) · vis=visible/foc=true → FROZEN
```

- `fps` / `maxGap` / `p95` — rAF cadence for the window.
- `loopLag` — worst event-loop delay from the independent timer heartbeat. **This
  is the discriminator:** low `loopLag` during a big `maxGap` ⇒ the thread was
  fine and rAF was *throttled*; high `loopLag` ⇒ the thread itself stalled.
- `block … (Nlt, obs=on|off)` — long-task blocking ms and count. `obs=off` means
  the longtask observer didn't attach, so `0` is "unknown", not "none".
- `loaf=on|off` — whether the Long-Animation-Frame observer attached (richer
  attribution; needs Chromium 123+).
- `vis=…/foc=…` — visibility state and focus (rules out occlusion).
- `→ CLASS` — the classification (see above).

`blocker N.` lines name what **actually blocked the thread**, from the
Long-Animation-Frame API — e.g. `blocker 1. [setTimeout] app.js:1:602185 poll —
240ms total, 200ms max, 3×`. The `[invokerType]` says *how* it ran
(`setTimeout`, `event-listener`, `promise`, `classic-script`, …), then the
script `file:charPosition function`. **This is the culprit list for a BLOCKED
window** — the rAF offender table can't see non-rAF blocking. Resolve
`file:charPosition` against the source map for the real plugin/line.

**Origin tell (no need to disable plugins):** the file basename says who owns the
code. **`vencorddesktoprenderer.js`** is Vencord + every userplugin — if it
appears as a blocker or a `(forced-layout)` entry, a plugin is implicated.
**`web.<hash>.js` / `<hash>.js`** is Discord's own bundle.

Synthetic blocker keys break down non-script time:
- `(forced-layout) <script>` — a script forced synchronous layout (layout
  thrashing). Names the thrasher even though the cost is "non-script".
- `(rendering: style/layout/paint)` — frame time in the style+layout phase
  (heavy DOM/CSS).
- `(non-script: gc/other)` — block time outside style/layout (garbage collection
  or browser-internal). A large value here that isn't rendering usually means GC
  pauses.

## Reading attribution keys

Offender keys look like `someplugin.js:1234:11` (file:line:column) — the exact
code location that scheduled the rAF/timer callback.

In a **production (minified) Vencord build**, every plugin is bundled into one
file, so keys are bundle-relative, e.g. `vencorddesktoprenderer.js:1:96231`.
Different call sites still get distinct keys (by column), so the ranking is
meaningful, but the names aren't human-readable. To map a key back to a plugin:

- Resolve `line:column` against the shipped source map (`dist/vencordDesktopRenderer.js.map`), or
- Run a **dev build** (`pnpm watch` / non-minified), where keys carry readable module paths.

Attribution is **sampled** (1-in-N scheduled callbacks, controlled by
`stackSampleRate` and gated by `captureStacks`), so the offender ranking is a
statistical estimate, not an exact per-callback ledger.

## Findings

Notes from real diagnostic runs, kept here for reference.

### Garbage-collection pauses are a top cause of main-thread jank

The most severe stalls observed were **not** slow JavaScript or layout — they were
**V8 garbage-collection pauses**: single frozen frames of **several hundred ms up
to ~1.5 s**, recurring every few seconds. They show up as:

- `→ BLOCKED` windows whose dominant blocker is **`(non-script: gc/other)`**
  (large), while `(rendering: style/layout/paint)` is ~0 ms,
- `heap=` (the `performance.memory` sample) **sawtoothing** — climbing fast, then
  dropping when a GC runs. Heavy churn was ~90 MB/s with the used heap peaking
  over **1 GB**.

A GC pause freezes the whole event loop, so anything that depends on the main
thread (animations, `requestAnimationFrame` loops, canvas capture, input
handling) hitches at the same time.

### Allocation churn is invisible to execution-time profiling

GC pressure comes from **allocation rate**, not CPU time. Code that runs fast but
allocates a lot of short-lived objects per update produces no `longtask` and no
expensive LoAF script — it never appears as a "blocker" — yet it drives the GC
pauses. The only way to attribute it is **DevTools → Memory → Allocation
sampling** (or comparing heap snapshots), which names allocators by source. The
watchdog's job here is to *detect* GC churn (the `(non-script: gc/other)` +
`heap=` sawtooth signature) and point you at that tool; it cannot name the
allocator itself, because no passive web API attributes garbage collection.

### A single plugin can dominate the churn — example: MemberCount

In one investigation the Vencord **MemberCount** plugin was the largest *plugin*
allocator (~21 % of render-driven allocation in an allocation sample). It runs
quickly, so it never showed up in any execution-time blocker list — but in a busy
server it re-processes/allocates on **every member-list update**, churning the
heap. **Disabling MemberCount flattened the heap** (from a >1 GB sawtooth to a
steady ~385 MB) and **eliminated the multi-hundred-ms GC pauses.**

Takeaway: a plugin can cause large, app-wide main-thread stalls **without any
slow code path** — purely through allocation pressure. If you see the GC signature
above, suspect allocation-heavy plugins (especially ones tied to frequently
updating UI like member lists, message lists, presence) and confirm with an
allocation sample.

### What the watchdog can and cannot pin down

- **Can** distinguish, per window: rAF *throttling* (frames not delivered, thread
  alive) vs *frozen* (event loop stalled, no on-thread work) vs *blocked* (long JS
  task, heavy rendering, or — via the heap signature — GC), and attribute rAF/timer
  callbacks and LoAF scripts (incl. forced layout) to a `file:charPosition`.
- **Cannot** attribute garbage collection to the allocating code (no web API
  exposes that), nor see *which* DOM/CSS made a `(rendering…)` frame expensive.
  For both, drop into DevTools (Memory / Performance) once the watchdog has
  localized the kind of problem.
