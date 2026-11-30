# STRANDED-SEAT-DOORS CHECKPOINT — Nov 23 2026

Branch `stranded-seat-doors` from wave-line tip a04df63. **NOT POURED** — the coordinator verifies and pours.
The owner was stranded in his own ship in the production browser build (laptop + mouse) at ~00:27 EST:
in the seat, altitude 0 m, throttle 0 — and every door in the seat failed him at once.

## Commits (on top of a04df63)

- `79f51d2` — the four seat fixes (GroundView.tsx)
- `c99eb03` — Controls listing for the ship's doors, ×5 languages (SettingsSheet + langs)
- `ad50735` — settle gate widened to a creep (2 m/s) on drive run-1 evidence
- `1320f92` — pointer lock: the real root of the dead mouse stick
- `91c1be2` — drive-probe lessons only (no src change)

## Diagnosis (verified in code, then on glass)

1. **The trap state.** The flight judge (`ship-flight.ts stepShip`) parks a ship only when a flown
   descent reaches altitude 0 still sinking (`vertical < 0`), or when the landing verb's procedure
   touches down. A pilot who rolls to a stop — or settles to a hover a hair over the plane — sits
   forever in mode `"flying"` at altitude 0. `vehShipStepOut` refused that state: *"Set her down
   first — land, then step out."* The only Land button (`veh-land`) lived inside the Machines window.
2. **The silent Recovery.** The ground Recovery button (`ground-vehicle-recovery`) read only
   `vehNearRef` — the on-foot proximity machine, always null while seated — and did nothing at all
   when null. A seated pilot's tap died in silence (Button Law break, on the rescue door).
   The seat stack's own `veh-recovery-open` was already correct but is not the button he hit.
3. **The dead mouse stick — two layers.** (a) The pointer claim split refused the mouse the stick
   by design ("desktop moves on keys" — pre-laptop ruling). (b) THE REAL ROOT, found on glass:
   the pointer-lock ask fired on **any** mouse press in the ground view — the board door's own
   click included — and while locked, `onMove` stands the drag path down, so the stick was dead
   for the whole session from the first click. Drive proof (run 2): throttle slider answered,
   ship rolled to 107 m/s, **pitch read 0.00** under held stick drags. Touch never sees this —
   which is why every phone-first pass missed it and only a laptop player could find it.

## The fixes (all in `site/src/components/GroundView.tsx` unless noted)

1. **Ground exit is never refused.** `vehShipStepOut`: if the ship is `"flying"`/`"landing"` but
   already on the ground — altitude ≤ 0.05 m and |speed| ≤ 2 m/s (stopped, or creeping on her gear
   at walking pace; run 1 proved a hand-settled ship still rolling at 1.12 m/s) — the tap settles
   her where she sits (mode → `"parked"`, landingT/speed/pitch/bank zeroed — the judge's own
   gentle set-down numbers, no telegraph, no crush) and steps out in the same tap, with the receipt
   `veh.settleOut`. Genuinely aloft, or rolling faster than a creep, the land-first answer stands —
   and the seat's own Land button now stands beside that word.
2. **One Recovery word, always answering.** `ground-vehicle-recovery`: seated → opens
   `openSeatRecovery` for the SEATED vehicle; on foot → the machine at his side (unchanged);
   neither → it SPEAKS why (`veh.recoveryNone`, rendered at the machine prompt `veh-prompt-note`).
   Honest note: in ordinary play the button only stands beside a machine or in the seat, so the
   speak branch is defensive — for a button standing with no machine at hand (e.g. a stale
   proximity frame) — and is not reachable in the driven journey; the reachable behaviours are
   the two opens, both driven below.
3. **The seat carries its own verbs.** New `veh-land-seat` ("▼ Bring her down") stands in the seat
   stack whenever the ship flies; while the descent runs it swaps to `veh-abort-seat` — the same
   `vehShipLand`/`vehShipAbort` verbs the Machines window calls. One law, two handles; the
   Machines-window twins are untouched and work identically.
4. **Mouse flight.** (a) A mouse press that lands on the stick **while seated** claims it
   (`mouseStick`) and the drag flies her on the unified pointer path; on foot the mouse law is
   untouched. (b) The pointer-lock ask now belongs only to a press into the ground itself
   (target = canvas or container) — HUD control presses never ask. (c) A seated stick press
   **outranks an engaged lock**: it exits the lock and claims the stick in the same press.
   (d) Controls listing: R/F were already listed (KEYMAP_READ "Ship power up / down" +
   `settings.ctlShip`); added `settings.ctlShipDoors` to the Settings control list naming Land /
   Step out / Recovery in the seat and the mouse's equal standing. New keys `veh.settleOut`,
   `veh.recoveryNone`, `settings.ctlShipDoors` carry genuine translations in es, fa, pt-BR, ru
   (exact-parity catalogue; i18n-completeness tests pass).

## Proof — the drive (desktop 1280×800, MOUSE ONLY, local build, seeded retvet)

`site/flow-check/stranded-seat-drive.mjs` — every journey verb is a mouse click/drag; the only
keyboard use is the disclosed rig walk that positions the avatar beside the ship before the first
boarding. Four runs; runs 1–3 each convicted the probe or found a deeper layer (adjutant card
parked over the stick home → dismissed between holds; the 0.5 m/s gate vs a 1.12 m/s creep →
widened; pointer lock → fixed in product code; the stick's own hold-still carry shifting its home
~38 px under the loaded rig → the probe now reads the live home from the device record).

**Run 4 (head 91c1be2): 16/16 checks passed, 0 live exceptions.**
Shots in `site/flow-check/shots-stranded-seat/`.

1. login + enter ground (mouse) — PASS
2. board door stands ("🚀 Take Ashen Eye up"), board by mouse click — PASS (01, 02)
3. **trap state is real**: after boarding, mode=flying, altitude 0, speed 0 — the owner's exact state — PASS
4. **veh-land-seat stands in the seat stack** while she flies — PASS (02 shows "▼ Bring her down" in the stack)
5. **mouse-stick-flies-her**: throttle slider by mouse drag (readback 80%), stick pull by mouse drag —
   climb polls pitch 0 → 0.54, peak altitude 10.5 m — PASS (03). `pointerLockElement` after boarding: **null**
6. descend by hand (mouse stick pushes + throttle cuts) → the judge's own set-down parked her;
   drive re-boarded into the trap state — PASS (04)
7. **step-out-from-seat-stack**: one click in the trap state → ship parked, pilot on foot, receipt on
   the glass: *"She was already on the ground — she settles where she sits, and you step out."* — PASS (05)
8. re-board by mouse — PASS
9. **recovery-from-seat-stack**: the seat stack's Recovery opens the recovery window
   (`seat-recovery-body` stands) for the seated ship — PASS (06)
10. **lift-by-mouse-again**: second mouse-only lift, peak 12.3 m — PASS
11. **land-from-seat-stack**: Land clicked from the air → she comes down and parks; **no Machines
    window was opened at any point in the drive** — PASS (07)
12. **recovery-on-foot-beside-ship**: on foot beside her, the ground Recovery still opens the
    window for the ship at his side — PASS (08)

## Gates

- `bun run typecheck` (site/): **TYPECHECK-GUARD OK — exactly 78 diagnostics**, baseline matched,
  zero fatal. (Environment note: a fresh worktree lacks the generated `src/routeTree.gen.ts`
  (gitignored) and needs `node_modules` — symlinked from wave3-merge-wt per the standing
  convention; with the generated file copied in, counts match the baseline exactly. My edited
  files carry zero diagnostics.)
- Targeted: `bun test src/game/i18n-completeness.test.ts src/game/ground/ship-flight.test.ts` —
  **54 pass / 0 fail**.
- Full suite on the final tree: **6041 pass / 27 fail / 3 skip (6071 tests, 418 files)** —
  **zero NEW failing names** vs `~/workspace/tools/logs/fails-9c2866a.txt` (names normalized for
  timing suffixes and de-duplicated). 10 baseline names (server mail/recovery tests + 2 UI) did
  not recur in this environment — not claimed as fixes.

## Field log (~/workspace/field-log.md, Nov 23 ~01:00–01:45 EST)

Four entries: (1) the bricked seat / trap state, with a suggested state-machine door audit;
(2) the silent Recovery handler, with a suggested silent-handler audit for the bug sweep;
(3) the mouse/stick exclusion + (follow-up) the pointer-lock root, with the standing rule that
session-level mouse state must be audited against every drag control; (4) the adjutant's idle
card opening **over the flight stick while seated** (drive run-1 screenshot) — suggested: no
popup may ever cover a live control.

## Named leftovers (honest)

- The buggy seat: the mouse stick claim and lock fixes apply to the buggy identically (same
  handler, same seat stack) but were not separately driven — the ship was the stranding.
- On-foot mouse: canvas press still asks for the lock and the lock still owns look/fire, as
  designed; only HUD-control presses stopped asking.
- The settle gate's numbers (altitude 0.05 m, speed 2 m/s) are crew picks on the brief's
  "altitude 0, speed ~0" — Hans's to strike.
- The `veh.recoveryNone` speak branch is defensive/unreachable in ordinary play (see fix 2).
- NOT POURED. The coordinator verifies and pours; Hans's own retry of the laptop seat is the
  closing grade.
