# PATCH 2026-11-23 — wham-bam patch (art + FOE report + officer/guide)

Hans's order, Nov 23 2026 ~07:00 EST: one fast patch so players downloading the
app see (1) the new ART, (2) the FOE — the true battle report presenting at
battle end, (3) the TUTORIAL direction — the officer standing in rooms and
directing players. Base: fleet uniform on 8d424ed. Poured build: THE COMMIT
THAT ADDS THIS FILE (git HEAD at pour time; stamps below).

## Merges landed (into wave3-merge-wt, in order)

| # | Branch | Tip | Merge | Notes |
|---|--------|-----|-------|-------|
| 1 | advance-isolation | 39f92d2 | 6404c25 | clean |
| 2 | stuck-timer | ec0183a | 6cfd27e | conflict in engine.ts at exactly the three predicted loop conditions; resolved keeping BOTH halves (scar guards + clockUnreadable due-conditions + settle-isolation fallback) |
| 3 | chat-channel-load | 3ffe105 | 1333a8a | clean |
| 4 | command-overview | 9c1b07c | fc30d6f | clean |
| 5 | chorus-report | e34c2b4 | 6261c8e | clean — the FOE piece |
| 6 | help-guide | 2c05934 | b881d93 | MERGE GATE DONE: fresh merge-base diff read first (base dc6896f, 37 files, +4856/−789, officer/guide scope only). Conflicts only in the five i18n catalogs (adjacent end-of-file additions); both blocks kept, verified cmdov.title ×1 + help.guideTitle ×1 per catalog |

## Composition fix (found by probe on the merged tree, commit d894628)

driveOfficerCourse runs INSIDE advance() and derefed scarred (null/non-object)
save entries — the exact freeze advance-isolation + stuck-timer exist to kill,
re-opened for course-holders with drifted saves. Guards added in the branches'
own scar-guard pattern (driveOfficerCourse jobs/leaders walks, officer-course
ledger filter, officer-director 134/376/381, techInProgress); a bench throw is
caught at the driver boundary — the course waits (waitingReason on its ledger),
advance completes. Regression test: officer-scar-composition.test.ts.
Residual: beginResearch's OWN internal leaders walk still throws on scarred
saves via the manual path — field-logged for the action-path sweep.
Plus a7506fa: adjutant-watch fallback strings trued to the officer catalogue
(byte-mirror test).

## Gates

- Typecheck after every merge and at final tree: exactly 78 (GUARD OK).
- Branch regression suites on the merged tree: advance-isolation + stuck-timer
  54/54 · command-overview 15/15 · chorus-report 5/5 · help-guide set 52/52 ·
  art paths (unit-sprites / buggy-skins / beachhead-figures) 78/78.
- Full suite: 32 failing names = 29 baseline (fails-9c2866a.txt, environment-
  sensitive set) + 3 branch-carried stale pins from help-guide, verified
  IDENTICAL on the help-guide tip itself — not merge damage, not re-pinned by
  this crew (another crew's pins). The three:
  1. small-wires: walkthrough float pin expects `settingsBeatOpen &&` — the
     Settings Beat was retired by design; the discipline survives verbatim at
     TutorialHost.tsx:191.
  2. small-wires: queue-discipline pin reads window-store storyOpen — the gate
     line survives verbatim at tutorial/ui-store.ts:401.
  3. walkthroughs: entries pin expects the auto-fire enterPlace in play.tsx —
     retired under the Nov 22 "help is summoned, never pushed" ruling
     (play.tsx:1387-1397); content survives via Learn doors + officer.
  Field-logged with suggested changes.

## Art wired (commit 654cb42 — Warden pipeline mirrored exactly)

- Bulwark: bodies/draconians/bulwark-front.webp (530×843) + bulwark-back.webp
  (489×775) — RGBA cutouts at the OLD files' heights; portrait
  troops/draconians-bulwark.webp 1120×2240 (RGB crop of the rework front).
- Longeye: longeye-front.webp (424×894) + longeye-back.webp (320×837);
  portrait draconians-longeye.webp 1600×1600.
- Doom Buggy: vehicles/buggy-draconians-frontside.webp (1977×1095) — the
  drawing is a front-left 3/4 = the frontside slot.
- Cutout method: border flood (seed dist ≤30, step ≤12) + deep-pocket punch
  (dist ≤2.5 components, ≥400px, erosion core ≥100) for enclosed backdrop
  voids (buggy cage, Longeye wing void); detached specks dropped; ~1px soft
  edge. QA-composited on bright sky, all five viewed clean.
- NOT integrated: Reaver + Thunder fronts (convicted on palette/silhouette,
  redraw pending). Known gaps, field-logged: battle/units sprites still wear
  pre-rework designs for all three kinds (the Warden pattern never included
  them); the buggy's other four angle files still wear the old red design
  (only one rework drawing exists).

## Pour stamps — FLEET DONE, uniform on 5619d38, fail=0

Poured build: 5619d38 (the commit that added this file). Every leg built with
`set -o pipefail` + `bash build-vercel.sh <world>` and deployed with
vercel-deploy.py (missing-files check in force — the script asks Vercel for
the missing shas and uploads only those). Verified by /api/health:

| World | Project | serverBuild | Verified |
|-------|---------|-------------|----------|
| TEST — draconians-world | the-unbound-draconians | 5619d38 | 2026-11-23T12:35Z (deployment URL + the-unbound-draconians.vercel.app) |
| Production — watchers-beta | the-unbound | 5619d38 | 12:40Z (the-unbound-chi.vercel.app) |
| Grays — grays-world | the-unbound-grays | 5619d38 | 12:44Z |
| Nephilim — nephilim-world | the-unbound-nephilim | 5619d38 | 12:48Z |
| Annunaki — anunnaki-world | the-unbound-anunnaki | 5619d38 | 12:53Z |
| Ashtar — ashtar-world | the-unbound-ashtar | 5619d38 | 12:57Z |

TEST leg ran the full proj.py discipline: neutralize (200, settings nulled,
outputDirectory kept) → build → deploy → restore (200) → GET verified
(rootDirectory "site", buildCommand restored).
Observed, pre-existing (not pour damage): draconians.theunboundgame.com and
test.theunboundgame.com answer DEPLOYMENT_NOT_FOUND; TEST serves from its
project domain, which is the URL the app shell and Hans's links use.

## APK

Rebuilt after the fleet landed, per DOWNLOADABLE-APP-CHECKPOINT.md
(`bash app-shell/build-apk.sh` — BUILD SUCCESSFUL). The shell is a remote-load
wrap whose inputs did not change, so the artifact is byte-identical to the
Nov 22 build — what changed for a downloader is the fleet behind it: every
world the app opens now serves 5619d38.
- Path: ~/workspace/your_files/the-unbound.apk — 3,491,741 bytes,
  sha256 b5d66353079108a30e648fc9ac9b0d62331ad13647cab74cc2c2d6aa42eb331f
- aapt: package com.theunboundgame.app, versionCode 1, versionName 1.0.0 ✔
- apksigner: Verifies — v1 scheme true, v2 scheme true ✔
- Fresh remote-storage upload: DECLINED at the approval prompt
  (2026-11-23 ~08:05 EST) — nothing was uploaded, no retry made. The Nov 22
  link covers these exact bytes (same sha256) until its expiry
  2026-11-25T06:07:29Z; a fresh link needs a new approval.

## NOT REACHED

- Hans's closing grades (all his): next finished Chorus fight filing +
  presenting its report; chat World tab; timers landing; Command Overview in
  the Cradle; officer standing in rooms; Bulwark/Longeye/Buggy stamps.
- The 3 stale help-guide pins (above) — re-pin belongs to the help-guide crew.
- beginResearch manual-path scar walk — action-path sweep (Release 2 list).
