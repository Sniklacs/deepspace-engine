# SHIP FIRE CONTROL CHECKPOINT — branch `ship-fire-control` (off build tree 1b1119a)

Crew: ship fire control — target painting, logistics → gunner (Hans's direct
order Nov 26 ~15:44 EST: "if that's not in the build, build it in right now").

## THE DESIGN (Hans's words, the law of this build)
In the command ship, the player hits LOGISTICS before going to the gunner.
Logistics opens a RUNDOWN OF ALL THE RED TARGETS on the field — who's who
(identity/class/standing). The player PAINTS targets from that rundown. Then
the GUNNER station: painted targets stand as THE PRIORITY list; the gunner
clicks a painted target and THE GUN SWINGS RIGHT TO THAT TARGET AND LOCKS HIM.

## RECORD FOLLOWED (checked before building, per the Nov 26 rule)
- Target painting already exists on the battle board:
  site/src/components/BattleScene/BattleScene.tsx — `e.painted`, red-diamond
  marker, weapons-free engagement. ONE DESIGN DOCTRINE: reuse that painted
  language (red diamond, the term "painted") — no second targeting dialect.
- The ship journey is old-build (Hans's Nov 25 walk: cockpits on the old
  build, NO gunner station, can't exit, no joystick). Build the flow on the
  ship cockpit/station seams that actually exist (CockpitDash.tsx and kin);
  name every seam honestly below.
- The buggy gunner seat (branch `saved-loadouts`, unmerged) is the ground
  pattern for a manned gun that stays posted — read for shape only; this
  branch stands alone off 1b1119a.

## SETUP
- Worktree ~/workspace/ship-fire-control-wt, branch `ship-fire-control` @
  1b1119ae. routeTree.gen.ts copied from radar-fix-wt; site/node_modules
  symlinked to the wave3-merge-wt hub (standing recipe).
- BOX: memory host-starved (~330–1,240 MB available, swinging). LIGHT STEPS
  ONLY: no typecheck guard, no vite build, no chrome. Tests only if a fresh
  reading shows >1.2 GB available. Park line: <400 MB → commit + checkpoint
  + stand down.

## SCOPE
1. Target-painting state for the ship (painted set, who painted, persists
   between the logistics and gunner stations).
2. Logistics rundown surface: red targets in range/awareness with who's-who,
   paint/unpaint per target.
3. Gunner surface: painted targets as THE priority list; click one → gun
   swings to it and locks (state + swing/lock behavior in the ship's own
   combat read).
4. Tests for the state and the priority/lock logic.
- If the ship's live combat loop can't honestly take the lock yet, build the
  state + surfaces + lock order as a judged seam and NAME the gap — never
  fake a swing.

## STATUS
- Setup done; checkpoint committed first (ed75be08). Exploration DONE —
  the seam map below is verified in code, not assumed.

## SEAM MAP (verified Nov 26 ~15:50 EST)
WHAT ALREADY EXISTS (do not rebuild):
- `game/target-paint.ts` — the paint judge: PaintRecord (painter, target,
  pos, life), placePaint (reach PAINT_REACH_M 3,000 × the seated logistics
  officer's bends; life PAINT_DURATION_MS 30,000 × bends), livePaints,
  clearPaint, winningPaint (turret arbitration). Server verb paintTargetFn
  (api.ts) + GameState.targetPaints. Ground turrets already answer paints
  as PRIORITY (game/ground/ground-turret-auto.ts via winningPaint).
- THE ONE-PAINT LAW (Nov 9 2026, target-paint.ts header): ONE standing
  paint per painter — that mark is the TURRET designation. placePaint
  replaces. This build does NOT touch it: plural paints for the gunner
  would silently rewrite turret arbitration fleet-wide.
- `game/ground/target-lock.ts` — THE lock: VehicleLock, acquireLock /
  acquireLockOn (a SCRAMBLER carrier refuses whole), stepVehicleLock
  (strain, breaks: cover/range/down/lost/scrambled, spoken reasons),
  lockHitFactor. GroundView's frame step seeds vehLockRef from the
  standing RadarDesignation (line ~9685) and steps it every frame; the
  ship fire loop bears on the locked member FIRST (line ~9830,
  shipFireAtFigure with the lock's hit factor). A `designateMember(m)`
  helper (line ~7479) writes exactly that designation — its own comment:
  "the lock judge seeds off it exactly as it does for a tap."
- The logistics WHEEL (GroundView openLogisticsWheel + game/spoke-
  logistics.ts): designate ONE contact on the radar → paint / jam /
  sweep. The seated stack's Logistics button stands at vehMode==="ship".
- Crew seats: ship stations pilot/engineer/gunner/logistics
  (vehicle-loadouts SHIP_STATIONS, crew-seats.ts); the logistics
  officer's bends (logistics-skills.ts logisticsBendsOf) stretch paint
  reach + life; a landed paint pays his line (paintPlaced).
- publicState (api.ts) is a rest-passthrough — a new GameState field
  reaches the client with no whitelist edit.

WHAT DOES NOT EXIST (this build):
1. THE RUNDOWN: no surface lists ALL red targets with who's-who.
   Designation is one radar tap at a time; the wheel paints the one.
2. THE GUNNER'S PAINTED SET: paints are singular by law (above). Hans's
   flow paints SEVERAL and works a priority list — a shipboard book of
   PaintRecords (same record, same word, same red diamond) is the honest
   shape: the designation book keeps its turret law; the shipboard book
   is the gunner's list. Same dialect, second book — named, not hidden.
3. THE GUNNER SURFACE + SWING: no station surface lists painted targets;
   nothing orders the gun onto a picked painted target. The order's
   consumption seam IS real (designateMember → vehLockRef → fire loop),
   so the swing-and-lock is built as a judged ORDER, not a fake: the
   module refuses an unpainted/expired/gone target; GroundView applies
   the order through designateMember; the standing judge seeds, holds,
   breaks and speaks the lock exactly as for a radar tap.

## BUILD PLAN
1. `game/ship-fire-control.ts` (pure): RundownContact + rundownOf
   (reds only, living, nearest first, who's-who + dist/bearing +
   painted flag); paintShipTarget / unpaintShipTarget / liveShipPaints
   over a PaintRecord[] book (reach + life judged with the SAME
   constants + bends as placePaint; per-target marks, plural; who
   painted = colony + seated officer snapshot); gunnerPriority (live
   paints on standing targets, paint order); orderGunLock (refuses
   unpainted/expired/scrambled; returns the VehicleLock order);
   gunBearingTo + stepGunSwing (traverse law, PENCIL 180°/s — the
   swing as judged state the panel's needle reads).
2. types.ts: `shipPaints?: PaintRecord[]` beside targetPaints.
3. api.ts: shipPaintFn (paint/unpaint, mirrors paintTargetFn: ship pos
   off the machine record, bends, paintPlaced deed) + export.
   PENCIL FLAGGED: the deed pays per landed shipboard paint (the
   designation verb pays per placement — same deed, same rule; Hans's
   pen settles if plural paints should pay once).
4. Surfaces: components/ShipLogisticsRundown.tsx +
   components/ShipGunnerPanel.tsx — props-driven, the battle board's
   red diamond (rgba(248,113,113,0.9), rotated square) for painted.
5. GroundView wiring (additive only): Rundown + Gunner buttons in the
   seated ship stack beside Logistics; a local mirror of the book
   (verbs return publicState — the mirror refreshes off r.state, the
   wheel's own fire-and-note precedent); panels read the fight's live
   members via fightRef; the gunner lock click applies the order via
   designateMember. NAMED LIMITS: the mirror seeds empty on ground
   entry until the first shipPaintFn answer returns the book (the
   designation paint is view-blind the same way today); the panel's
   lock highlight is the ORDER — a judge break is spoken on the veh
   note line (the standing voice), the highlight does not poll the
   lock; Hans's one-button flow (Logistics opens the rundown itself,
   folding the wheel) is NOT built — the wheel stands untouched.
6. Tests: game/ship-fire-control.test.ts (rundown filter/order,
   paint plural/refresh/expiry/refusal words, priority order, lock
   order refusals + scrambled, swing traverse, bearing math).

## BUILT (Nov 26 ~16:10 EST — all committed, tree clean)
- 36bdd514 — STATE LAYER: game/ship-fire-control.ts (rundownOf,
  paintShipTarget/unpaintShipTarget/liveShipPaints, gunnerPriority,
  orderGunLock, gunBearingTo/stepGunSwing, GUN_TRAVERSE 180°/s pencil);
  PaintRecord.paintedByHeroId (additive, target-paint.ts);
  GameState.shipPaints (types.ts); shipPaintFn verb + export (api.ts,
  mirrors paintTargetFn: machine-record ship pos, bends, paintPlaced
  deed). NOTE: an output-redaction artifact briefly wrote a literal
  placeholder into the verb's token validator during the edit — caught
  by a byte check and fixed in the same pass (grep "redacted" = 0).
- 3bf00e33 — TESTS: game/ship-fire-control.test.ts, 17 pins (rundown
  filter/order/bearing, plural book + refresh + reach refusal words,
  priority in paint order, lock-order refusals incl. faded/gone/
  scrambled, swing traverse + shortest arc, malformed-book tolerance).
- e6ab5e9e — SURFACES: components/ShipLogisticsRundown.tsx +
  components/ShipGunnerPanel.tsx (red diamond = the battle board's
  rgba(248,113,113) rotated square; the gunner needle walks under
  stepGunSwing and reads SWINGING/LOCKED; testids shipfc-*).
- 9aae441b — GROUNDVIEW WIRING (additive only): state (panel, book
  mirror, lock mirror, 750 ms live tick while open) beside the
  designation state; handlers beside openLogisticsWheel (paint/
  unpaint via shipPaintFn with the wheel's note voice; lock = the
  judged order stood in vehLockRef + the standing designation
  construction copied from the radar-tap handler; unlock clears
  both); Rundown + Gunner buttons in the seated ship stack beside
  Logistics; panels mounted above the button row in the same stack.

## VERIFICATION STATE (honest)
- By eye: every seam read in code before use; name-collision greps
  clean; GameResult.state confirmed; compassDeg convention confirmed
  (0 N · 90 E) against the tests' bearings.
- NOT RUN: the test suite (box rule — memory held 650–750 MB, under
  the 1.2 GB test line all window; samples 511→1,236→~680 MB),
  typecheck guard, vite build, live drive. The GroundView mount is
  careful-but-unproven until the guard + a drive run.

## RESUME LIST
1. First >1.2 GB window: `bun test src/game/ship-fire-control.test.ts`
   from site/ — then the neighbor suites (target-paint, spoke-
   logistics) in the same window if it holds.
2. Typecheck guard (78/zero-new) + vite build, serialized per the
   standing heavy-step rule.
3. Live drive: seat the ship in a ground fight → Rundown lists the
   reds → paint two → Gunner → click one → lock forms, needle reads
   LOCKED, fire bears on the locked man; break spoken on the note.
4. Hans's pencils: plural-paint XP deed (per paint vs per session);
   traverse rate; Hans's one-button flow (Logistics opens the
   rundown itself, folding the wheel) if he wants it.
5. Field-logged Nov 26: no standing DROP LOCK verb (the lock ends
   only by breaking or re-designating) — suggested change filed;
   the Gunner Unlock covers the new surface only.

## OWED (not this crew's window)
- Typecheck guard, vite build, live drive — box-gated, all branches owe
  them; the GroundView mount is careful-but-unverified until they run.
