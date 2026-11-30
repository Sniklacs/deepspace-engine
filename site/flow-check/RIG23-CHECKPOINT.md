# RIG 2.3 TOUCH-UP — checkpoint

Branch `rig-23` off wave-line ce3483d · worktree ~/workspace/rig-23-wt
Scope (HARD): only `site/flow-check/run.mjs` changed (+ this note and the
run record `last-run.md`). No product code. No pour/deploy.
Bind 127.0.0.145 · CDP 9775 · FLOW_PORT 4575.

## The fix (commit 117b327, run.mjs +15/−2, all inside check 2.3)

As named by the globe-toggles verdict crew (TOGGLES-CHECKPOINT.md):
1. `dismissAdjutantCards(1500)` now runs before EVERY tap in 2.3's
   candidate loop — the test tap and the restore tap — so a card the
   loop's own flipping trips can be answered through its own controls
   before it eats a tap, the same discipline step boundaries keep.
2. Each tap aims at a centre re-read fresh by label (`rowCentre()`),
   never the loop-start snapshot in `cands`, whose coordinates go
   stale as the panel reflows. The snapshot still supplies the
   candidate list and labels; the existing restore lookup now shares
   the same `rowCentre()` helper.

## Proof — full harness, this branch, 2026-11-19T13:01Z
Log: ~/workspace/tools/logs/flow-rig23-proof-2026-11-19.log
**PASS 24 · FAIL 3 · KNOWN 0 · MANUAL 9 · JS exceptions 0 · exit 3**
(Run record: last-run.md, HEAD 117b327 — the harness ran the fixed file.)

### The honest headline: 2.3 did NOT flip to 8/8
2.3 verdict, unchanged from the pre-fix runs:
"6/8 toggles visibly changed state; unresponsive: World sites29, T1"
(the check still PASSes — it fails only at zero responses).
And the in-loop dismissal NEVER fired: the run's only "adjutant card
answered" lines are at founding (prologue Skip, Meet Skip), the
Appointment seam ("Later") and the Settings seam ("Not now") — none
inside 2.3. In this run the card mechanism the verdict crew
photographed did not occur (or stands where the dismissal probe's
selectors don't reach), yet the same two rows read dead. The named
fix is in and is correct as far as it goes — it removes the proven
card failure mode and the stale-coordinate failure mode — but a
further rig-side cause keeps candidates #7/#8 reading dead, still
unisolated. Field-logged with a suggested change (2.3 should record
elementFromPoint + raw before/after reads per row and screenshot the
panel on a dead read, so the next run carries evidence, not inference).
Both rows remain hand-proven alive on this build (globe-toggles crew);
this is not a product defect.

### 3.2 went UNJUDGED this run
2.8 FAILed (see below), so 3.1 FAILed (no sheet to explore from) and
3.2 graded MANUAL — "exploration room not reached this run". The
ac7ee29 exit fix was never reached, so this run says nothing about
it, green or red. Not chased (outside this crew's scope).

### Full table vs the flow-rig crew's proof6 (PASS 30 · FAIL 1 · MANUAL 5)
This run is WORSE on axes unrelated to the 2.3 change:
- FAIL 2.8 — aimed at every live site marker; no site sheet opened.
  2.5/2.6 both noted "marker field unreadable this frame" (canvas
  __markers empty at read time) while the 2.2 inventory showed the
  Legend counts populated (World sites29 · Chorus sites15 ·
  Satellites30). Cascade: 3.1 FAIL; 3.2/4.1/4.2 MANUAL (not reached).
- FAIL 3.1 — no site sheet available to explore from (2.8 cascade).
- FAIL 6.3 — "store exit is 136×36px"; the check's own diag logged
  "store dialog hunt missed; dialogs present: []" first, so the size
  was measured on an element that is not a store exit in an open
  dialog. (The Nov 19 re-run measured the real exit at 44×44, PASS.)
- MANUAL 9 = proof6's 5 (2.7 · 2.10 · 5.3 · 6.2 · 8.2) + 3.2/4.1/4.2
  (room not reached) + 6.1 ("−" disabled on this run's fresh colony —
  receipt check needs a stocked profile).
Everything proof6 passed outside the cascade still passes, including
5.1/5.2 (guided battle reached), 7.1–7.4 (Settings family), 2.4 (ALT
band switch — the verdict crew's other hand-cleared suspect).
All three oddities above are field-logged with suggested changes.

## Scope fence
`git diff --stat ce3483d..HEAD` = run.mjs, last-run.md,
RIG23-CHECKPOINT.md — nothing else. Shots from the run are gitignored.
