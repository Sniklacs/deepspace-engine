# ART WAVE 1 — integration notes (branch `art-wave-1`, off `xsolla-paystation` f6f7786)

Assembled Oct 25–26 2026. Local only — no deploys. One merge per step, typecheck
guard after each step.

## Merge steps (in order)

| # | Source branch (tip) | Merge commit | Conflicts | Guard after |
|---|---|---|---|---|
| 1 | `landing-collage` (deb52c5) | `61c235e` | 1 — `IntroSequence.tsx` import block: HEAD added `BetaSignupPanel`, branch added `LandingCollage`. Kept BOTH (both are rendered: collage at the gate, beta panel in the done phase). | 137 / TS2339 74 / 0 undef — OK |
| 2 | `site-artwork` (60a834a) | `7fe8e5d` | none | 137 / 74 / 0 — OK |
| 3 | `ground-art` (d9924bc, incl. re-pass f393bbc/ffd07d5/69ae6f8/ee35cc3/d9924bc) | `8d926e1` | none | 137 / 74 / 0 — OK |
| 3b | cleanup | `cb82979` | Removed `site/[object Object]/` (1.9 MB) — a Chromium profile dir the ground-art branch committed by accident (CDP harness artifact, not game content). | 137 / 74 / 0 — OK |
| 4 | `beachhead-satellite-view` (4055fb7) | `3b0b0ab` | none | 137 / 74 / 0 — OK |

Baseline note: a fresh worktree shows 142 diagnostics until the gitignored
generated file `src/routeTree.gen.ts` is present (copied from the main tree);
with it, the fresh tree reproduces the known baseline exactly (137 / 74 / 0).

## Test suite differential (bun test, full suite)

- Base f6f7786 (scratch worktree, same conditions): 2,986 tests — **11 fail** (the known set).
- Merged `art-wave-1` (3b0b0ab): 3,033 tests (+47 from the art branches) — **12 fail**
  = the same 11 **plus one**:
  - `battle windows are pinned to their battle > wiring pins: opens are keyed,
    conclusion + unmount retire the set` (`src/game/war/battle-wave-1014.test.ts:268`).
  - Root cause (verified, not guessed): this is a **source-string pin** asserting
    `BattleHud.tsx` contains `props: { battleId }`. The satview clutter fix deleted
    the duplicate launcher stack from BattleHud; the window opens moved to the side
    rail, which performs them with the same keying — `BattleSideRail.tsx:134`:
    `openWindow(kind, { titleFallback, props: { battleId } })`. The doctrine behavior
    is intact; the pin is aimed at the file the opens used to live in.
  - **Pre-existing on the source branch**: `beachhead-satellite-view` tip 4055fb7
    fails this same test standalone (21 pass / 1 fail in that file). Not created by
    the merge. NOT fixed here — re-aiming the pin at BattleSideRail.tsx is a
    one-line test change left for the parent's call.

## Drive (merged tree, phone 390×844 unless noted; each leg builds + serves this tree)

- **Landing** (`landing-collage-check after`): 12/14 PASS, 0 JS exceptions.
  Collage gate + enter flow + StarMap arrival pass. F3/F4 FAIL = the StarMap
  "claim this world" leg — the same leg already flagged UNPROVEN / suspect probe
  aim on the landing branch itself; not a merge regression (the probe never
  selects the world on the map; F4 falls out of F3).
- **Site artwork** (`site-art-check`): default mode **8 PASS · 0 FAIL**, 0 exceptions.
  After mode (adds the S.7 motion-capture leg) took three runs to read cleanly:
  run 1 (overlapping the beachhead re-run's tail on the shared port-443 front —
  the documented cross-crew contention class) went 3 PASS · 6 FAIL and is
  discounted; the quiet standalone re-run against serverBuild `ca3568d` went
  **8 PASS · 1 FAIL**, 0 exceptions — every surface leg green (both globe
  sheets, Circuit, trip brief, picker, zone cards, launch). The one red is
  **S.7 motion capture**, a flaky capture leg: it re-opens the same sheets
  S.1/S.2 opened fine minutes earlier, and failed differently across runs
  (chipset-only, then both). The living glow itself is evidenced — the first
  after-run's ember burst (14 frames, `shots-siteart/motion-after-390x844-ember/`)
  captured clean. Probe flake, not a product defect.
- **Ground/fight** (`ground-art-check`, ART_MODE=after): **10 PASS · 0 FAIL**, 0 exceptions.
- **Beachhead** (`battle-pan-rail-check`): in the back-to-back chain, P2 (tap-select)
  failed once under load — the same environmental flake the satview crew isolated
  (port/profile contention under parallel builds). **Standalone quiet re-run:
  ALL PASS, fails: 0, exceptions: 0**, against serverBuild `3b0b0ab` (P2 selects
  squad A0; rail steps R1/R2/C1 green; F1 legibility frame saved). E1 is MANUAL —
  the standing fresh-account Battles-tab note.

## Evidence (this folder, all captured on the merged tree and eyeball-graded)

- `1-landing-collage.png` — the approved collage, full title + TAP TO ENTER.
- `2-site-sheet-ember.png` — Outer Ruins sheet: ember plate, yield in the ground.
- `3-fight-first-person.png` — painted sky, fine-grained ground, bolt mid-flight,
  forged-iron FIRE disc.
- `4-beachhead-wide.png` — natural aerial terrain (no lattice), labels de-collided,
  single rail control set. (Bottom-left bars are the Window-Law minimized-window
  tray, not launchers — as flagged by the satview crew.)
