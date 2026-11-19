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
