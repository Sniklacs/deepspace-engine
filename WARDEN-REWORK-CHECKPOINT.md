# WARDEN REWORK — CHECKPOINT (Nov 23 2026, integration crew)

**Branch:** `warden-rework` · **Commit:** `05b7139` (one commit on wave-line tip a04df63)
**Diff:** exactly 3 files, all art. No loader/renderer code touched. **NOT POURED** — coordinator verifies and pours to TEST.

## What shipped

The owner-stamped Draconian Warden rework (skeleton → design → decoration; squint-passed at 110px before this crew took it) wired onto all three surfaces:

| Surface | File | Result |
|---|---|---|
| Field body FRONT | `site/public/art/troops/bodies/draconians/warden-front.webp` | 420×830 RGBA, 154,472 B |
| Field body BACK | `site/public/art/troops/bodies/draconians/warden-back.webp` | 396×759 RGBA, 138,330 B |
| Portrait | `site/public/art/troops/draconians-warden.webp` | 1280×1920 RGB, 304,376 B |

## Format findings (inspected first, matched exactly)

- OLD bodies were **RGBA cutouts, tight-cropped to the alpha bbox** (zero margins), front 482×830 (46.6% transparent, ~0.8% semi), back 411×759 (42.3% transparent). The renderer (`BeachheadView.tsx` `figureBodyFor`) draws at fixed figure height, width from natural aspect, anchored on the feet line (bottom edge) — so the replacements keep the same heights (830/759) and tight alpha crops. New semi-alpha kept to the 2-px antialias band only (front 1.48%, back 1.63%) — no halo stock.
- Background removal: flood-fill from the flat grey (58/56) with adaptive step + seed-distance cap, detached ember specks dropped (79 px front / 1,229 px back). QA composites on bright sky verified: no eaten figure regions, no grey fringe. The back's right-hand core-glow spill is KEPT — he holds the core, the spill is correct.
- OLD portrait was a 1280×1920 RGB rectangle (411,068 B). The new portrait is a 2:3 crop of the rework FRONT at the same 1280×1920, composed horns-to-below-knees like the old one (horns clear of the top edge, core in hand centred) — `TroopsTab` renders it `object-cover` at focal `center 25%`; the crop was checked against that focal point.
- **Design-mismatch find:** the OLD body (black-scaled rifleman, dome-emitter backpack) and the OLD portrait (blue engineer, hex-shield wall) were two unrelated designs for the same unit. The rework follows the portrait's design (blue scales, hand core, one hex shield), so body and portrait agree for the first time. Logged to `~/workspace/field-log.md` with a suggested one-design-sheet-per-kind change.

## Proof — driven on the local build (serverBuild verified = 05b7139)

Proof drive: `~/workspace/warden-proof/warden-drive.mjs` (fork of the in-tree beachhead-figures drive, kept OUTSIDE the repo so the branch diff stays the 3 art files). Final run (run 17, log `~/workspace/warden-proof/drive-run17.log`): **9/9 PASS, exit 0, zero JS exceptions.** Fresh account founded via the /play road; fixture seeded a turreted fortress (warden ×4 in the garrison), a staged FOB party, and a warden-only column on a due-north road.

| Surface | Verdict | Evidence |
|---|---|---|
| Front body, FIELD RANGE | **PROVEN** | `shots/W1-sector-field-range.png` — fortress stands as 8 figures at sector height (probe: mode=figures, n=8), warden rep in the file |
| Front body, NEAR | **PROVEN** | `shots/W2-bunker-near.png` + `crop-fortress-figures.png` — the blue Warden (horns, core in hand, hex shield, tail) stands at the file's right end among bulwarks/reavers/thunder |
| Front body, SINGLE FIGURE | **PROVEN** | `shots/W2B-fob-warden-front.png` + `crop17-fob.png` — staged party at the FOB; the Warden reads alone at the row's end, unmistakably the new art |
| Back body, IN THE FIELD | **PROVEN** | `shots/W3-warden-march-back.png` + `crop17-march.png` — two warden reps marching due north (heading within the 120° back cone, `BACK_MIN_RAD`): blue scaled backs, long blue tails centre-back, ember seams, no faces |
| Portrait, TROOPS PANEL | **PROVEN** | `shots/W4-troops-panel.png` — the Warden card wears the new portrait (img loaded at native 1280×1920); blue dragon head, core in hand, shield edge, focal crop correct |
| Portrait, FORMATION BUILDER | **PROVEN** | `shots/W5-formation-builder.png` — builder overlay opened on a created formation ("Ward Proof", leader Vaera Sun); the palette's Warden row carries the new portrait (img loaded) |

Facing law used, not fought: garrison figures face front unless their bunker is under conversion; marching figures wear backs only within 60° of due north (`marchDirForHeading`, `BACK_MIN_RAD = 2π/3`). The fixture's first north pick (a far-east bunker, heading ~96° off) wore fronts — the final fixture picks the straightest north road on the front (northness 1.00, bk-bh-1-15 → bk-bh-1-10).

## Gates

- **Typecheck:** `bun run typecheck` → **GUARD OK, exactly 78 diagnostics** (baseline met, 0 undefined identifiers).
- **Suite:** `bun test` → 6047 pass / 3 skip / **21 fail — zero NEW failing names** vs `~/workspace/tools/logs/fails-9c2866a.txt` (all 21 are baseline names; 10 baseline fails did not recur). Diff recorded in `~/workspace/warden-proof/myfails.txt` vs `basefails.txt`.

## Harness notes (for the next crew that forks the in-tree drive)

The in-tree `beachhead-figures-painted-check.mjs` cannot complete on the current build without four repairs, all applied in the fork and logged to the field log: (1) founding road 1 predates the survey placement screen ("Found my colony here — sec:X") — it declares the road missed while the screen stands open; (2) the first-visit **adjutant meet card** (`adjutant-meet`) stands full-screen over the shell and eats coordinate taps — `dismissCard` hunts "FIRST VISIT" text and never sees it; (3) the prologue intro re-presents on every /play load (SKIP INTRO); (4) the beachhead tab unmounts the whole shell nav (exit is the page's own "Return to the Cradle"), and the painter only paints marching figures the camera can see. Also: `performance.getEntriesByType('resource')` evicts early image fetches — never gate art proof on it; the frames are the proof.
