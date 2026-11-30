# EXPLORE-EXIT CREW — checkpoint

Branch `explore-exit` off wave-line c2ea904 · worktree ~/workspace/explore-exit-wt
Bind 127.0.0.142 · CDP 9772 · drive: site/flow-check/explore-exit-drive.mjs
Shots: site/flow-check/shots-exit/<size>/

## Step 1 — hand-drive repro (390×844, build c2ea904, pre-fix)

Journey driven by touch the player's way: found colony → SKIP INTRO →
adjutant intro Skip → World → (first-visit cards cleared) → globe live
(canvas 415×723 backing, ALT · ORBIT badge, 21 markers).

- **3.2 RED: REPRODUCES — real product bug, but the back button is not
  the culprit.** On the Outer Ruins trip brief, `elementFromPoint` at
  the centre of "‹ Back to the globe" returns the assignment sheet's
  `.sheet-backdrop` (fixed inset-0, z-70). A touch tap there fires the
  backdrop's onClose (quietly deferring the assignment) and never
  reaches the button; 4 s later the brief still stands — exactly the
  flow red. A diagnostic DOM click on the same button worked instantly:
  brief dismissed, globe mounted, and the globe reopened the Outer
  Ruins sheet (Origin Law intact). Zero JS exceptions throughout.
- ROOT CAUSE (one sentence): on an Explore arrival, ExpeditionTab's
  first-entry effect auto-opens the field-assignment Sheet, whose
  modal backdrop covers the whole page — trip brief included — so the
  brief's exits are tap-dead until the sheet is dismissed, and the
  first tap is silently spent dismissing it. The FIRST VISIT
  walkthrough window also stacks over the brief's lower half (it is a
  Window-Law window, no modal backdrop; it does not cover the brief's
  top exits — proven by the elementFromPoint hit being the sheet
  backdrop, not the card).

## Suspects — hand verdicts (pre-fix drive)

- **2.8 site marker tap: NOT A BUG (probe artifact).** First aimed tap
  on the live `site:outer-ruins` marker — elementAt = the CANVAS
  itself, nothing covering — opened the Outer Ruins sheet at once.
  The flow probe failed it because its globe was never cleanly up
  during journey 2 (canvas absent for 2.1/2.5/2.6 in that run; by 3.1
  the same probe path opened the same sheet). Needs a live globe and
  cleared air; the product path works.
- **2.4 ALT switch: WORKS, with a fuller proof owed.** The badge
  "ALT · ORBIT ▾" answers a press: menu opens (aria-expanded=true)
  listing SYSTEM / ORBIT / HIGH ALT / LOW ALT / GROUND; picking a band
  changed the view (screenshot hash changed). The flow run found "no
  control" for the same reason as 2.8 — no live globe at that point.
  Proof drive will do the explicit ORBIT → GROUND → ORBIT round trip
  and read the badge label changing.

## The fix (step 2)

play.tsx, ExpeditionTab: the assignment pop-up's auto-open effect is
vetoed while an arrival brief stands (`arrivalZoneId` set) — the
arrival owns its landing, same doctrine as the first-visit
walkthrough's vetoes — and a vetoed opening is NOT consumed
(autoOpenedRef untouched), so dismissing the brief lets the
first-entry ask rise in the room as before. The standing strip's
manual door to the sheet is untouched.

## Proof — DONE (drive: 18/18 verdicts green at BOTH sizes)

390×844 (drive-390-fixed4.log) and 720×1640 (drive-720-fixed.log),
fresh colonies, all by touch:

- [x] brief stands uncovered — elementFromPoint at the back button IS
      the button (data-testid expedition-brief-back), no .sheet-backdrop
      in the DOM (assignSheet=false), both sites, both sizes
- [x] "‹ Back to the globe" by touch → globe, and the globe reopens
      the site's own sheet (Origin Law — no reset): Outer Ruins AND
      Quantum Research Facility (reached via globe search — at the
      flown-to camera position its marker is outside the live hit
      map, a camera fact, not a defect), both sizes
- [x] "← Back to World" by touch → globe (elementAt = the origin-back
      button itself)
- [x] brief ✕ → brief closes, player stays in the room; the vetoed
      assignment ask then rises (not consumed) and defers cleanly via
      its own "Not now" door
- [x] 2.4 round trip: badge press opens the band menu (5 bands,
      aria-expanded=true) → pick GROUND, badge follows to
      "ALT · GROUND ▾" and the view changes → pick ORBIT, badge returns
- [x] 2.8: first aimed tap on the live outer-ruins marker (elementAt =
      the canvas) opens its sheet — both sizes
- [x] zero JS code exceptions across both drives (one earlier run saw
      sandbox-server network aborts, "Failed to fetch" ×5, coinciding
      with Bun.serve idle-timeout warnings; the two final runs saw none)

## Gates

- Typecheck: TYPECHECK-GUARD OK (78 diagnostics, all baselined —
  identical count to the merged c2ea904 tree).
- Suite: 5,699 tests, 21 fails — name-diff vs fails-9c2866a.txt
  (timing stripped, sort -u): **ZERO NEW**.

## Commits on explore-exit

- eed8bb6 — the fix (play.tsx, ExpeditionTab arrival veto).
- (this checkpoint + drive script + shots commit)

## Notes for the coordinator

- The drive's own lessons (all probe-side, fixed in the drive, worth
  the flow crew's ear): a fresh colony's first minutes stack the
  prologue intro, the adjutant INTRODUCTION card (Skip/✕ — not the
  "I'm good" card), and first-visit walkthroughs; any probe that
  doesn't clear them in order judges overlays, not doors. The
  proactive adjutant also rises after repeated globe↔room circling
  and covers the site sheet's Explore — the drive dismisses him via
  "I'm good" before pressing on (field-logged as corroboration).
- Field log: 5 entries appended 2026-11-19 ~07:30 EST (the 3.2 root
  cause + fix record, walkthrough-over-brief stack, adjutant-over-
  sheet corroboration, marker hit spillover, star-map first-tap miss).
- NOT poured, NOT merged — coordinator's step. Hans's walk on TEST
  after the pour is the closing grade.

---

# DEAD-GLASS CREW (Nov 19 2026, evening) — branch dead-glass off wave-line 6b453cd
Bind 127.0.0.147 · CDP 9777 · dist port 4817. DOES NOT POUR.

## The law
EVERYTHING IS CLICKABLE (Hans, restated Nov 19 2026): everything in the
HUD vision, fullscreen, in the field, is clickable and ANSWERS.

## P1 — THE MISSING DRIVE BUTTON (Hans, tonight, production, returning path)
Claim: "I have no option to drive my fucking vehicles — where did the
drive button go?"

### Static findings (code, before driving)
- The ONLY drive doors live in the Machines window on the ground:
  door `veh-machines-open` (right edge, top-1/3) → window
  "vehicle-panel" → on foot: `veh-mount-buggy` ("Drive the Doom
  Buggy", refuses > 9 m with a note) + `veh-take-ship` ("Take {name}
  up", needs hasShip, refuses > 12 m). GroundView.tsx ~11398-11450.
- The whole block renders only when the host passes `enableVehicles`.
  Hosts: HomeGroundPage ✓ (hasShip = shipyard ships > 0),
  ArrivalPage ✓ (hasShip = !!vehicleMachines.ship). 
- **BeachheadView and SiteGroundPage do NOT pass enableVehicles** —
  on a beachhead or an exploration-site ground there is NO Machines
  door, NO buggy/ship spawn, NO drive option at all.
- Tapping the vehicle itself is NOT a drive door: the standing
  proximity prompt (`ground-vehicle-prompt`, ≤4 m buggy / ≤6 m ship)
  opens the FIT WHEEL (loadout), not the seat. Canvas taps on the
  vehicle sprite: no drive handler found.
- Every colony receives a starter Scout (ensureStarterScout), so a
  returning home ground should stand both machines at the door parks
  (buggy spawn+(6,6) ≈ 8.5 m; ship spawn+(−9,6) ≈ 10.8 m — both
  inside their mount gates from the spawn point).

### Drive plan (returning-player state, seeded day-60 veteran)
- flow-check/dead-glass-seed.mjs — account retvet/test1234, day-60
  colony, starter Scout granted, stocked. Run with cwd=site.
- flow-check/dead-glass-drive.mjs — login (door-fix recipe) → Cradle
  home-ground door → ground. Legs: Machines door audit (present /
  rect / elementFromPoint), tap door → window audit (mount + take-ship
  buttons, elementFromPoint), seat probe distances, tap mount →
  seat().mode === "buggy", dismount, tap take-ship → mode === "ship",
  step out. Passes: 390×844, 720×1640, 390×844 @ dials 0.3/0.3
  (localStorage dse.device.v1).
- Site-ground leg: enter an exploration site ground and audit for
  ANY vehicle door (expected: none — the P1 answer for that surface).

## P2 — dead-glass audit (after P1): surfaces as time allows.
## Gates: typecheck GUARD OK; suite ZERO NEW vs fails-9c2866a.txt.

## Drive findings (Nov 19 2026, later)

### A/C-pass ground-entry failures = PROBE PATH, product innocent
- The every-login PROLOGUE film (DoorPrologue) stands over the Cradle
  shell until skipped by ITS OWN skip (data-testid door-prologue-skip).
  Diag evidence at 390×844: door present in DOM at (12,684) 248×40,
  elementFromPoint at its centre = IMG (the film's shot layer),
  topIsSelf=false. "Skip to the Cradle" dismisses only the intro
  layer beneath the film. In the harness the narration autoplay is
  blocked, so the film never ends alone; a held session (pass B)
  doesn't re-serve it, which is why B entered and A/C didn't.
- Drive hardened: loginAs + dismissOverlays skip the film by testid
  and prove it gone. By design for players (skip stands the whole
  time; Exit Law holds) — NOT a product defect.

### P1 ROOT CAUSE (one sentence)
The vehicles' default door parks (buggy spawn+(6,6), ship
spawn+(-9,+6)) sit INSIDE the command center's collision rect (home
scene x ±9.19, z 123.8–136.2), so clearBuggySpot/clearShipSpot spiral
them to ~11.7 m / ~16.2 m from the hero's entry pose — beyond the
Machines window's own mount gates (buggy > 9 m, ship > 12 m) — so
from where the returning player stands, both drive buttons are
refusal buttons and the machines stand out of sight: no option to
drive. Proven by touch, drive 1 pass B (720×1640): door stands
uncovered, window opens, Drive → "The buggy is 12 m away — walk to
it.", Take up → "She's 16 m away — walk to her.", mode stayed foot.

### FIX (applied to source, PROOF PENDING)
GroundView.tsx spawn block: door parks move to the open ground in
FRONT of the spawn — buggy spawn+(5,-4) = 6.4 m (gate 9), ship
spawn+(-8,-7) = 10.6 m (gate 12), both clear of the CC rect under
each machine's own footprint read (ship crush radius 6 m: z-gap
14.4 > 6.2+6). Clear tests still run; spiral remains the fallback
where a spot is blocked. Saved parks (persistence law) untouched.
Surfaces covered: home ground + arrival ground (same spawn block).
NOT covered: beachhead/site grounds (no enableVehicles — separate
finding, field log), saved parks left far away (refusal + radar mark
is the current answer; machine guide suggested in field log).

## FINAL STATE (Nov 19 2026, ~23:50 EST) — P1 FIXED + PROVEN

### Proof (drive-proof.log in this worktree, run on HEAD 4e5bdf2)
Full drive, returning-veteran account, fresh-device profile per run:
**26/26 PASS · zero JS exceptions · EXIT=0.**
- A (390×844): entry ✓ · Machines door uncovered 44×44 · window
  "Drive the Doom Buggy — 6 m" / "Take Ashen Eye up — 7 m" · parks
  buggy 6.4 m / ship 6.7 m · buggy seat ✓ · ship seat (flying) ✓ ·
  land + step out ✓.
- B (720×1640): all ✓ (ship restored 2.4 m by persistence — the
  hero re-enters where he left her; both seats taken again).
- C (390×844 @ dials 0.3/0.3): all ✓ — door stands uncovered at
  low dials, both seats taken.
Screenshots: site/flow-check/shots-dead-glass/ (A/B/C ground,
window, seated-buggy, seated-ship).
Reproduction record (pre-fix): drives 1/3/4 — window read
"— 12 m" / "— 16 m", both mounts refused, mode stayed foot.
NOTE: /tmp was wiped mid-shift (drive 1–8 logs lost); drive 9 was
re-run with its log in this worktree (drive-proof.log) and the
field-log citations were written against the surviving record.

### Gates
- Typecheck: TYPECHECK-GUARD OK (twice — after each GroundView edit).
- Suite: see suite-run.log + the name-diff vs fails-9c2866a.txt
  recorded below this section when the run lands.
- JS exceptions in drives: 0 across every run.

### Commits (branch dead-glass, NOT poured, NOT merged)
- 6f7f3f9 — door parks to the front of the spawn; drive + diag scripts.
- 4e5bdf2 — ship park tightened to (-3,-6); drive hardening.
- (final) — drive audit-loop polish, drive-proof.log, this checkpoint.

### Surface coverage (Surface Coverage Law)
COVERED by the fix: home ground + arrival ground (the same
GroundView spawn block) — driven on the home ground at both phone
sizes + low dials.
NOT covered: beachhead ground, exploration-site ground (no
enableVehicles — field-logged for Hans's ruling); saved parks left
far from the door (persistence law — refusal + radar mark is the
current answer; machine guide suggested in the field log); the
ship→buggy dismount hop (~10.7 m vs the 9 m buggy gate — field-
logged with the gate-alignment suggestion).

### P2 — dead-glass audit (what was reached)
- Cradle shell: home-ground door covered in turn by the prologue
  film IMG (by design — its skip stands), the adjutant MEET card
  (z-50), the adjutant WATCH card + re-standing language gate at
  390/dial 0.3. All dismiss by their own doors. Field-logged as
  the standing-card family (ruling already Hans's, widget-f26df2b0).
- Ground HUD: Machines door audited by elementFromPoint at both
  sizes + low dials — stands uncovered, answers. Radar, Battles
  button, helm readouts seen live in the seated frames.
- Machines window: Drive/Take-up buttons audited (present,
  uncovered after coach-mark dismissal, working); the window's own
  first-open COACH MARK stands over the Drive button — field-logged.
  Fit/deploy/stow rows NOT individually audited.
- NOT REACHED by this crew: globe markers, battle board, star map
  — no dead elements proven or cleared there; listed for the next
  crew, not claimed.

### Suite result (recorded after the run landed)
bun test: 5699 tests, 21 fail / 3 skip. Name-diff vs
~/workspace/tools/logs/fails-9c2866a.txt (timing stripped, sort -u):
**ZERO NEW failures** — all 21 of this run's fails stand in the
31-name baseline. 10 baseline names do not reproduce on this tree
(War Room tab bar, email-on-accounts ×2, owner recovery,
slot loads, forgot-password ×5) — none are ground/vehicle tests;
the park change touches only GroundView spawn constants. Full log:
suite-run.log in this worktree.
