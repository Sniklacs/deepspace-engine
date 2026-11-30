# MERGE WAVE 2 CHECKPOINT — modifiers + ship-loadout + keyboard into wave-line (Nov 21 2026)

Crew: merge2 · Worktree ~/workspace/wave3-merge-wt · NO POUR (coordinator
pours after this report). Phase 2 = wormhole glass re-prove W2–W8 on the
final merged tree.

## Pre-merge state (verified ~20:11 UTC)

- wave3-merge-wt clean on wave-line, HEAD **412336d** ✓ (checkpoint
  commit on 4f115d8 wormhole merge → 73388ff scan-flight merge).
- modifiers tip **d09742d** ✓ · ship-loadout tip **830cc1f** ✓ ·
  keyboard tip **c43ec51** (final drive run 23: 41/41 PASS).
- Box: load ~0.75/2.06/2.60 falling; this crew is alone on the box.
- Gate bar (every merge + final tree): typecheck TYPECHECK-GUARD OK,
  78 diagnostics, 0 undefined · suite name-diff vs
  ~/workspace/tools/logs/fails-9c2866a.txt (prefixes + timing suffixes
  stripped) = ZERO new fail names · the merged branch's unit pins re-run.

## Convergence calls (coordinator's, executed not re-litigated)

1. MASS: game/ship-mass.ts is THE mass source. wormhole's shipMassOf
   (wormhole.ts) + SHIP_MASS (raids.ts) deleted; every read re-pointed.
   Verify: grep shipMassOf → none.
2. READ: game/ship-loadout-read.ts is THE as-fitted read. The modifier
   tree's ShipLoadoutReadPanel duplicate removed in favour of it +
   ship-mass.ts; bench fit/swap verbs + displays keep working through
   the one read.
3. SEAM: ship-modifier-seam.ts wired to the modifier system's real
   fitted lines if clean; else left and named. Never faked.
4. Keyboard's four drive-fixed defects + modifier ANTI judges must
   survive intact; pins re-run after each merge.

## Phase 1 — merges

### Merge 1 — modifiers (d09742d) → merge commit on 412336d
- [x] merge — CLEAN, zero conflicts. 34 files, +2847/−55.
- [x] typecheck — TYPECHECK-GUARD: OK, 78 diagnostics, 0 undefined.
- [x] pins — modifiers.test.ts 27/27 pass (ANTI judges intact:
  lock refused on scrambled carrier, standing lock breaks
  "scrambled", cloak drops the foreign contact read).
- [x] suite — 5,801 pass / 3 skip / 29 fail, 5,833 tests / 400 files
  (merge2-suite-after-modifiers.log). Name-diff: **ZERO new fail
  names** (29 firing, all in the 31-name baseline; 2 baseline
  names not firing this run).

### Merge 2 — ship-loadout (830cc1f) + convergence → 7cd04fa
- [x] merge — ONE conflict: LoadoutTab.tsx imports (both kept);
  auto-merge verified: ModifierBench mount (line ~396) AND the
  ship-loadout desk door (line ~641) both survive in the body.
- [x] MASS convergence — wormhole.ts `shipMassOf` + its constants
  and raids.ts `SHIP_MASS` DELETED. Re-pointed: api.ts pass debit,
  GroundView belt-mass read, AllianceShipyard + ShipyardGuides
  spec rows, wormhole.test.ts pins (same expected values).
  GREP PROOF: exactly one `export function shipMassOf` and one
  `export const SHIP_MASS` in the tree — game/ship-mass.ts; every
  import of shipMassOf resolves there; zero leftover
  CARGO_MASS_PER_UNIT / BUGGY_MASS / SHIP_GUN_MASS / ShipMassInput.
  Two behaviour reconciliations, named: (1) the debit + belt read
  now use the as-fitted read's truth — the gun masses only when
  her fitted kind stands BACKED and LAWFUL (mountBacked +
  scoutGunAllowed), where the wormhole build counted any named
  kind; (2) the modifier Lightening now bends the debit and the
  belt display through shipMassMult / hostEffectOfParts
  ({ship, command}) — the modifier checkpoint's named consumer
  ("the wormhole Mass stat") finally has its reader. Debit stays
  Math.round-ed, as shipped.
- [x] READ convergence — FINDING: no `ShipLoadoutReadPanel`
  exists in the modifier tree (grep across all three trees:
  zero hits). The bench's host rows are fit/swap VERB displays,
  not a competing as-fitted read; nothing duplicated the mass
  breakdown. Nothing removed; ship-loadout-read.ts +
  ShipLoadoutBody stand as the one read, the bench untouched.
- [x] SEAM — WIRED clean: ship-modifier-seam.ts now delegates —
  shipModifierLinesOf reads the part on the command hull host
  { kind: "ship", ref: "command" } via partFittedOn + the
  catalogue (id/name/plain-words line); shipMassMultOf delegates
  to the modifier system's shipMassMult(state, "command"), which
  ShipLoadoutBody already feeds into the read's massMult. The
  cast lives at the seam door only (callers pass the full state).
- [x] pins — wormhole + ship-mass + ship-loadout-read +
  ship-tool-seam + modifiers: **63/63 pass, 0 fail** (ANTI pins
  and the re-pointed mass pins included).
- [x] typecheck — TYPECHECK-GUARD: OK, 78, 0 undefined.
- [x] suite — 5,816 pass / 3 skip / 29 fail, 5,848 tests / 403
  files (merge2-suite-after-shiploadout.log). Name-diff: **ZERO
  new fail names**.

### Merge 3 — keyboard (c43ec51) → 7485778
- [x] merge — ONE conflict: BattleScene.tsx signature — composed:
  keyboard's kbSceneClaim mount claim + HEAD's squadModifiers prop
  both stand. Auto-merge audit (grep): pressStandingPrompt (GV ×3),
  overlayDialogStands (keyboard.ts + use-shell-keys), V fallthrough
  to comms-window-mic (GV ~6977), veh-jump-out in the E stack
  (GV ~6959), veh-ship-loadout-open ×2, kbSceneClaim ×3,
  squadModifiers ×4, useShellKeys mounted in AppShell.
- [x] pins — keyboard.test.ts 16/16 pass.
- [x] typecheck — TYPECHECK-GUARD: OK, 78, 0 undefined.
- [x] suite — see final tree below.

### Final tree gates — ALL GREEN (HEAD 7485778)
- [x] typecheck — TYPECHECK-GUARD: OK, 78 diagnostics, 0 undefined.
- [x] suite — **5,832 pass / 3 skip / 29 fail, 5,864 tests / 404
  files** (merge2-suite-final.log). Name-diff: **ZERO new fail
  names** (29 firing, all inside the 31-name baseline; 2 baseline
  names not firing).
- [x] pins across the wave: modifiers 27/27 · keyboard 16/16 ·
  wormhole + ship-mass + ship-loadout-read + ship-tool-seam +
  modifiers combined run 63/63 after the convergence.
- Convergence grep proof stands (see Merge 2): one shipMassOf,
  one SHIP_MASS, both in game/ship-mass.ts.

## Phase 2 — wormhole re-prove W2–W8 (merged tree only)

Run: `FLOW_BIND_IP=127.0.0.164 FLOW_CDP_PORT=9794
FLOW_PROFILE=~/workspace/.flow-profile-wormhole-merge2 node
flow-check/wormhole-drive.mjs` from wave3-merge-wt/site, log at
merge2-wormhole-drive.log in this worktree. This crew is alone on
the box — no sibling drives.

DRIVE RECONCILIATION (3f2ff0f, drive only — game untouched): the
wormhole drive was written against the wormhole branch, whose belt
stand still carried the per-belt jump list. Scan-flight RETIRED
that list (belt-jump-0 does not exist on the merged tree), so
W3's road was re-routed through the merged game's actual road —
the orbit scan's rim contact + FLY THERE (scan-flight drive's
proven G1; belt 0's rim contact picked by bearing-0 geometry).
Every other leg (W2, W4–W8) rides surfaces the merges did not
move. This is the same composition family as phase 1's
scanFlyThere junction fix: two good builds, one stale road
between them — in the probe, not the product.

- [ ] legs run · verdicts + evidence below

### Re-prove run 1 — KILLED BY VM REBOOT (~20:36 UTC)
The box rebooted mid-W2 (uptime reset; fourth restart today).
Run 1's verdicts before the kill (merge2-wormhole-drive.log):
0.1 / 0.5 / 0.6 / F1 / F2 / F3 ALL PASS, **W1 PASS** on the merged
tree. W2 recorded NO verdict — it was inside its reload → walk →
board → climb budget (~5 min in, no waitFor timeouts logged).
All git commits verified intact after the reboot (HEAD 3f2ff0f);
no orphan processes; ports free. RECOVERY: full re-run (the drive
founds a fresh account and re-seeds W2 itself; run 1's save is
inert). W2's grade comes from the re-run, never salvaged.

### Re-prove run 2 — COMPLETE (exit 1; log merge2-wormhole-drive-run2.log)
Account WormholeCrew556678 · serverBuild 584db93 (same game code).
- PASS: 0.1 · 0.5 · 0.6 · F1 · F2 · F3 · **W1** · **W2** (trained,
  seeded, orbit) · **W3** (reconciled road; class-only read; FLY
  THERE over ENTER in the composed read) · **W8** (timer close
  settled dark, 12 h exact; respawned cycle 3, different spot,
  class Great — the full timer law on the merged tree).
- **W4 FAIL — probe-aim defect, evidence strong:** the ENTER tap
  never fired the pass handler. fail-W4.png: the note still reads
  the arrival line (every handler outcome — refusal / too-far /
  failed / through — speaks in that note; none stands); the save's
  wormholePocketShip is null; the scan window stands BEHIND the
  belt-stand window (its plot rim peeks out at the left edge), and
  W4 taps the contact + door via hitScrolled WITHOUT reading the
  `covered` flag hitScrolled returns — the taps landed on the
  covering window. The scan-flight drive's house pattern checks
  covered and falls back to .click(); the wormhole drive's W4–W7
  ENTER taps don't. (The screenshot also proves the converged
  belt mass read on glass: "Her mass — 40".)
- W5 FAIL + W6 FAIL — downstream of W4, premises void (the ship
  never entered the pocket; W5's "Leave door" is belt 0's own).
  NOT product verdicts.
- W7 NOT REACHED — premise void (drive's own honest grade).

### Drive repair 2 (probe aim, same family as repair 1)
W4–W7's contact + ENTER taps now go through a covered-aware
tapDoor(): hitScrolled → covered ? element .click() (the game's
own click path) : coordinate tap; the covered state is logged
into the step detail. Then a FULL re-run (run 3) grades W4–W7
with honest aim. Game code untouched.

### Re-prove run 3 — KILLED BY ME after W4 (foregone downstream)
W1/W2/W3 PASS again. W4 failed NEW: "the ENTER door does not
stand in her read". Root cause (code-verified): the scan contact
button TOGGLES — `selectScan(isSel ? null : c.id)`. W3 leaves her
selected on approach; the selection persists through arrival;
run 2's covered contact tap accidentally preserved it (hit the
covering window instead), but run 3's honest tapDoor click fired
the real toggle and DESELECTED her — the read (and its door)
vanished. Probe defect #3, same family: the probe's model of the
road drifted from the game's. Repair: door-first pattern in
W4–W7 (tap ENTER if it stands; select the contact only when the
door does not stand). Run 3's W5/W6 fails are downstream of W4,
premises void; W7/W8 not re-graded (W8 already PASS twice).

### Re-prove run 4 — COMPLETE (exit 1; log merge2-wormhole-drive-run4.log)
Account WormholeCrew603929 · serverBuild ec74ac9 (same game code).
- **W4 PASS** — "through on one tap · the Pocket stands · file
  100 → 60 (exactly her 40 mass, scout)": THE PASS WORKS ON THE
  MERGED TREE, and the converged debit (ship-mass.ts through
  wormholePassFn) takes exactly the one-source mass on glass.
  W1/W2/W3/W8 PASS again (W8's respawn spot identical hash-seeded
  values — deterministic settle confirmed across runs).
- W5 FAIL — NEW, product-correct: the pass-out tap DID fire; the
  handler refused on reach. fail-W5.png's note reads "Too far —
  fly her to the wormhole's mouth first." Her way stays on after
  a pass: while the probe screenshotted + scrolled (~5 s), she
  drifted off the inside mouth past the 150 m reach. The judge
  is honest; the probe must fly her back (the pocket's own stand
  says so: "scan for it, fly to it, pass"). The same frame proves
  W5's face checks truthful: THE POCKET stand, pocket line, "Her
  mass — 40", no Leave, no land door.
- W6 FAIL — downstream of W5 (its note check also read "" through
  the stale vehNoteText reader — probe defect #4: the note renders
  as veh-jump-note on the helm / veh-prompt-note on the ground /
  veh-note only inside the vehicle window; the drive read only
  the window one).
- W7 NOT REACHED — premise LIVE this time (ship marooned in the
  pocket, cycle B seeded): the drive's manual pocket flight
  closed 1900 → 1575 m in its 240 s timebox. The flight leg is
  the drive's known weakness (yaw/pulse hops ~20 m/s aimed well;
  it oscillates at range). Honest NOT REACHED, not a product fail:
  the mouth, the scan, and the pass all stand proven by W3/W4.

### Drive repair 4 (run 5)
vehNoteText reads all three note testids. W5/W6 pass attempts:
on a "Too far" refusal, fly back to the contact (flyToWormhole —
W7's yaw/pulse loop shared) and pass again, trail logged in the
verdict. Game code still untouched.

### Re-prove run 5 — COMPLETE (exit 1; log merge2-wormhole-drive-run5.log)
Account WormholeCrew302114 · serverBuild 33ecf4c (same game code).
W4 PASS again, receipt now read into the record ("Through.
You're in the pocket — a salvage field that is yours to work.").
W5: first pass refused Too far again; the fly-back closed only
to 1071 m in 150 s. W6: its closing pass (attempted from inside
the pocket, premise never established) refused Too far as well.
W7 NOT REACHED: this time the yaw calibration itself found no
turn (Δheading 0.000 in 700 ms) — the drive's pocket flight is
fragile in aim, in closure, and in calibration.

## PHASE 2 — FINAL VERDICTS (merged tree, five runs)
- **W1 PASS** (every run) — untrained gate face + GO, mirror dark.
- **W2 PASS** (runs 2–5) — Gravimetrics 3 + Engineer 3 seeded,
  cycle A seeded, re-board, orbit.
- **W3 PASS** (runs 2–5) — reconciled road (rim contact + FLY
  THERE); approach contact; class-only read, no numbers; FLY
  THERE stacked over ENTER in the composed read.
- **W4 PASS** (runs 4–5) — ONE ENTER tap → the Pocket stands →
  the world file debits EXACTLY her converged mass (100 → 60,
  scout 40, ship-mass.ts through wormholePassFn) → receipt note
  stands. The pass is proven end-to-end on the merged tree.
- **W5 — face PROVEN, pass-out completion NOT REACHED.** Every
  product surface in the leg behaved as designed on the merged
  tree (runs 4–5): THE POCKET stand + pocket line stand, no
  Leave door, no land door, "Her mass — 40", the inside mouth
  stands on the pocket's own scan inside reach at arrival, the
  ENTER door stands, and the reach judge honestly refused the
  drifted ship with the gate spoken ("Too far — fly her to the
  wormhole's mouth first", caught on fail-W5.png and in run 5's
  record). What never landed is the pass-out's completion: her
  way stays on after a pass, she drifts off the inside mouth
  during the probe's checks, and the drive's manual pocket
  flight (yaw + throttle-pulse hops) cannot recover her — it
  closed 1900→1575 m (run 4 W7), ~1100→1071 m (run 5 W5), and
  once could not yaw her at all (run 5 W7). The drive printed
  FAIL; the honest grade is NOT REACHED on a probe-flight
  blocker. No product defect found in this leg.
- **W6 — NOT REACHED** (drive printed FAIL, downstream both
  runs). Its premise (ship back in belt 0 with 20 left) was
  never established because W5's pass-out never completed; its
  own pass attempts hit the same drift/reach wall from inside
  the pocket. The close-behind, marooning, player-exit, and
  pocket-restore legs remain ungraded on glass; their machinery
  is unit-pinned (63/63 combined pins) and file-proven in W8's
  settle path.
- **W7 — NOT REACHED** (the drive's own grade, three runs): the
  respawn seed + inside rescan worked (run 4: new mouth found,
  class Heavy read); the flight to it is the same probe-flight
  blocker as W5.
- **W8 PASS** (runs 2, 4, 5) — timer close settles dark, dark
  window exactly 12 h, respawn as cycle 3 at a different spot,
  class Great; identical hash-seeded values across runs
  (deterministic settle).

### The one named Phase-2 gap
W5's pass-out completion, W6 whole, W7's flight: blocked by the
DRIVE's manual flight in the pocket frame — not by the product.
Follow-up for the drive backlog (not a game fix): continuous-
throttle pocket flight with the seat's own autopilot/waypoint
machinery, or pass out within ~2 s of the pass-in before drift
accrues. Everything the wormhole build promised is otherwise
proven on the merged tree: gate, training, scan secrecy, the
pass, the exact converged debit, the pocket face, the reach
judge, the timer law.

## FINAL STATE
- Branch HEAD: 33ecf4c (checkpoints + drive repairs on top of
  the game-code tip 7485778; the app bundle is unchanged since
  7485778 — every later commit touches only flow-check/ or this
  checkpoint).
- Game-code tip: 7485778 (keyboard merge). Merges: modifiers
  (→ c6505cb line), ship-loadout 7cd04fa, keyboard 7485778.
- Final gates on the merged tree: typecheck GUARD OK / 78 / 0
  undefined; suite 5,832 pass / 3 skip / 29 fail / 5,864 tests,
  ZERO new fail names vs the 9c2866a baseline.
- NO POUR performed (coordinator pours).
