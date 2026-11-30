# RIG HARDENING — checkpoint

Branch `rig-harden` off wave-line eccc77a · worktree ~/workspace/rig-harden-wt
Scope (HARD): only `site/flow-check/run.mjs` changed (+ this note and the
run record `last-run.md`). No product code. No pour/deploy.
Bind 127.0.0.146 · CDP 9776 · FLOW_PORT 4576.

## The three fixes (commit 0c3b0dd, run.mjs +116/−13)

1. **Marker-field polling.** New helpers beside `onGlobe`: `markerCount`
   (raw `__markers` size), `legendSiteTotal` (the counts riding the
   Legend rows' labels), `awaitMarkers(ms)` (poll ~8s for a non-empty
   field), `markerFieldDead` (field stayed empty through the poll while
   the Legend stands populated). Gates: 2.5 and 2.6 return MANUAL
   ("marker field unreadable this run") under the dead-field condition
   instead of judging on an empty field; 2.8 gates the same way;
   `probeForSheet` warms the field (`awaitMarkers(6000)`) before aiming
   so an empty read no longer demotes every tap to the blind grid; 3.1's
   "no site sheet" FAIL is guarded by the same condition, so an
   unreadable field can no longer cascade into garbage verdicts.
2. **2.3 instrumentation.** Every row, every run: `elementFromPoint` at
   the tap point and the raw before/after state (aria-pressed + full
   class string) go in the log as `[diag] 2.3 …` lines; a dead read
   screenshots the panel (`shots/legend-dead.png`) and the verdict note
   quotes the evidence (tap point, what it hit, state → state).
3. **6.3 hunt-miss grading.** The store-dialog hunt is tri-state
   (dialog absent / dialog open without an exit / exit in hand). A
   missed hunt grades MANUAL — "store dialog not open when its exit
   came due — NOT REACHED; the exit was not measured on a stranger
   element" — and the old page-wide Close|Back|Leave fallback that
   measured a random 136×36 element is gone. FAIL survives only where
   it is honest: a verified-open store dialog carrying no exit (EXIT
   LAW), or the dialog's own exit measured under 44px. A zero-size exit
   rect (folded/minimized dialog) grades MANUAL, not a 0×0 conviction.

## The 2.3 mystery — NAMED by the instrumentation, then fixed (commit 9817a65)

Run 1's `[diag] 2.3` lines + `shots/legend-dead.png` are unambiguous:
both dead rows' taps landed on the module's **FIRST VISIT walkthrough
card** — `elementFromPoint` at (104,461) and (67,505) returned its
`SECTION.rounded-xl "🖍️ First visit · The Wo…"`, states read
`true|… → true|…` untouched, and the screenshot shows "World sites 29"
and the T1 chip ghosted beneath the card, whose top edge sits between
"Alliance holdings" (y≈415, flipped fine) and "World sites" (y≈461).
Not the adjutant card (the verdict crew's catch — real, but not this
run's cover), not stale coordinates: the walkthrough card mounts after
`goGlobe`'s boundary dismissal, and the loop's in-loop dismissal
(`dismissAdjutantCards`) doesn't know its selectors. Fix, same family
as rig-23's: 2.3's loop now also calls `dismissWalkthrough()` before
every tap (test and restore). Run 2's diag lines show both rows hitting
their own controls (`SPAN.flex-1 "World sites"`, `BUTTON.flex "T1"`)
and flipping true→false: **2.3 is 8/8**.

## Proof — two full harness runs on this branch

- Run 1 (hardening only), log `~/workspace/tools/logs/flow-righarden-proof-2026-11-19.log`:
  **PASS 30 · FAIL 0 · KNOWN 0 · MANUAL 6 · JS exceptions 0 · exit 0**
- Run 2 (final tree, HEAD 9817a65), log `~/workspace/tools/logs/flow-righarden-proof2-2026-11-19.log`:
  **PASS 29 · FAIL 0 · KNOWN 0 · MANUAL 7 · JS exceptions 0 · exit 0**
  (Run record: last-run.md.) The one-line delta vs run 1 is 2.10
  (PASS → MANUAL "arena marker not among the live markers at this
  zoom") — its designed honest grade, also its proof6 grade; marker
  luck at that zoom, unrelated to this change.

Against the rig-23 proof (PASS 24 · FAIL 3 · MANUAL 9):
- **3.2 JUDGED, GREEN, both runs**: "‹ Back to the globe" → the world
  map (brief closed, ALT readout up). The ac7ee29 exploration-exit fix
  is confirmed by the harness, with 2.8 ("Outer Ruins" sheet), 3.1,
  4.1 and 4.2 all PASS around it — the cascade is gone.
- 2.5 judged on real marker evidence (spread 108→134px run 1,
  110→136px run 2); 2.6 passed on pixels both runs.
- 6.3 graded MANUAL (NOT REACHED) both runs — no stranger measured.
- MANUAL 7 (run 2) = 2.7 · 2.10 · 5.3 · 6.1 · 6.2 · 6.3 · 8.2. The 6.x
  cluster shares one root, field-logged: on this path 6.4 passes on
  body text while its own diag shows `dialogs: [], buy: false` — the
  storefront (dialog + store-buy controls) never stood in either run,
  so 6.1 has no live buy control and 6.3 no dialog to exit. The Nov 19
  re-run did stand the dialog (44×44, PASS), so the surface exists;
  whether 6.4's entrance sometimes leaves it folded is the next rig
  crew's question, with a suggested change in the field log.

## Scope fence
`git diff --stat eccc77a..HEAD` = run.mjs, last-run.md,
RIG-HARDEN-CHECKPOINT.md — nothing else. Shots from the runs are
gitignored (legend-dead.png from run 1 remains on disk in shots/ as
the 2.3 evidence).
