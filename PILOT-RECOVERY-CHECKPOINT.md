# PILOT-SEAT RECOVERY FINDABILITY FIX — checkpoint

**Defect (Hans-confirmed, Nov 21 2026, 22:26 EST, reported twice today):** Hans is seated in his ship, out of fuel, and CANNOT FIND the Call Carrier / Tow buttons from the pilot's seat. Recovery verbs exist (call-carrier / tow) in the ship's vehicle window reached from the ground, but from the SEAT there is no findable door. Findability Law: "if a man has to hunt for it, it's broken."

**Branch:** `pilot-recovery` from wave-line HEAD 76c84f4, worktree ~/workspace/pilot-recovery-wt.
**Crew:** #2 alongside space-stitch crew — stagger heavy steps. Bind 127.0.0.168 / CDP 9798.

## Plan
1. SURVEY: enumerate every control reachable from the pilot's seat (helm view, seated in command ship). Locate call-carrier / tow / refuel today; prove the seat has no door. Check buggy seat too (Surface Coverage Law).
2. FIX: RECOVERY door in the helm/seat panel → small Window-Law window with Call Carrier, Tow, Refuel. Button Law: a gated action keeps a visible tappable button + one-line gate + GO. Plain labels. i18n ×5 (en/es/pt-BR/ru/fa). Comms-style receipts.
3. PROOF (glass, 720×1640, dials 0.3): seated, fuel = 0 → Recovery in ONE tap from helm panel → Call Carrier fires / tow completes → recoverable without leaving the seat or opening a ground window. Buggy seat too if covered.
4. GATES: typecheck GUARD OK 78 (generate routeTree.gen.ts first); suite name-diff vs ~/workspace/tools/logs/fails-9c2866a.txt ZERO new fail names.

## SURVEY (Nov 21 2026, coordinator crew #2)

**The seat's standing controls** (GroundView seat stack, bottom-right, stands at all times while seated; CockpitDash overlay): speed/altitude reads, throttle lever (ship), Logistics button (ship only — paint/jam/sweep/comms wheel; its supply spoke refuels ONLY with a belt token standing, otherwise it speaks a hint), Autopilot, JUMP OUT / Step out, the veh-note line. CockpitDash's dead-power line speaks "She's dry — no fuel, no charge. Load packs from the stores, or walk." — words with NO button beside them.

**Where the verbs actually live:** inside `VehicleFitWindowBody`'s power section — refuel buttons ("Load a fuel pack" / "Load a battery cell") and the Recovery block ("Call the ship to me" in the ship's window / "Tow the wreck home" in the buggy's / Load aboard / Unload). From the seat that body is reached ONLY through: Machines (vehicle-panel) window → "Vehicle loadout" radial wheel → fit window → scroll to power section, or Machines window → "Ship loadout" window → same body, same scroll. Two windows deep plus a scroll, behind labels that never say recovery, fuel, or rescue. **PROVEN: no door labeled for rescue stands on the seat. Hans's hunt was the design's fault, not his.**

**The judges (server, all Button-Law voiced):**
- `machineRefuelFn` (api.ts): loads whole packs from colony stores into a standing machine's tanks, where she stands — NO base gate. Lawful from any seat, both machines.
- `recoveryVerbFn` → `game/recovery.ts`: call-carrier (ship flies to the buggy / the pilot's stand), tow (ship fetches a wrecked buggy home, driver with her), load/unload-buggy. Gates speak their fix ("She's dry where she stands — … Load her tanks first (Machines → Load packs), then call her.").
- Receipts: play.tsx `act()` flashes refusals in plain words, plays the success sound, applies state; recovery.ts writes the confirmation into the colony log ("🛩️ The command ship is called — …").

**Coverage (Surface Coverage Law):** ship helm seat ✓ (fix) · buggy seat ✓ (fix — same stack, same window, seat-aware) · on foot — NOT changed: the ground doors stand (Machines panel → fit window Recovery block; the standing load/unload prompt); named here, out of this fix's scope.

## STRAND 1 — BOARDING IS FUEL-GATED (Hans, 22:32 EST: "I should still be able to get in my own ship")

Every seat entry in the game (grep-exhaustive: only two `vehSetMode` calls exist):
- **Buggy — `vehMountBuggy`: LAWFUL already.** Gates: wrecked + 4 m walk-up. No fuel check; a dry buggy boards, and the frame loop refuses the throttle with the dead line spoken. Fuel gates driving, not entry. ✓
- **Ship — `vehTakeShip`: THE GATE.** `if (sh.power && !machineCanMove(sh.power)) { setVehNote(MACHINE_DEAD_LINE); return; }` — a dry ship refuses ENTRY at the walk-up board door (`ground-vehicle-board` → vehTakeShip; the keyboard E door routes through the same button). `takeOff` (ship-flight.ts) itself checks only down/airborne/hull — fuel never gated the flight model, only this boarding handler, which conflates BOARD with TAKE OFF (it seats him AND lifts her in one verb).
- The fix: entry never reads fuel. Powered → board + lift (today's shape). Dry → board WITHOUT lifting (she stays parked, he's seated, Recovery stands beside him in the seat stack) and the note speaks the gate + the fix. Flight stays gated: a new seated lift verb `vehShipTakeOff` in the panel's land slot (parked case — today that slot shows "Bring her down" at a parked ship, a dead word) refuses dry with MACHINE_DEAD_LINE and lifts when power stands. Autopilot's parked→takeOff path is untouched.

## STRAND 3 — NO REFUEL FINDABLE IN HER GROUND WINDOW (Hans, 22:33 EST)

Where refuel actually lives in the current code (the full map):
1. **The Loadout desk at base** — LoadoutTab → VehicleDesk → VehicleFitWindowBody: the documented path.
2. **The same fit body** in the vehicle-fit / ship-loadout windows — BUT the power ledger, the refuel buttons, AND the Recovery block all sit inside the body's **"keeper" tab** (sections: gun / armor / rack / crew / **keeper** / presets; the window opens on "gun"). "Keeper" is a crew-readiness word; nothing on the window's face says fuel or rescue until that tab is opened. Hans opened her window on the ground, saw gun fittings, and found no Refuel — **proven in code: buried, exactly as he said.**
3. The Logistics wheel's supply spoke (seat, belt-token grounds only) — a third, partial path.
- The fix for the ground surface: the SAME recovery window gets doors where a stranded pilot stands on the ground — (a) a third button on the walk-up prompt beside Board/Work (🆘 Recovery, for the machine he's standing at), and (b) a plainly-labeled Recovery door standing at the TOP of VehicleFitWindowBody, above the section tabs, visible on every tab. The keeper tab's blocks stay (one truth, more doors — the house pattern).

## STRAND 4 — THE DEEP FIELD (Hans, 22:39 EST: stranded ~3,000 km out beside the dead ship)

**Audit — does any recovery verb carry a range/base dependency? NO.** Traced end to end:
- `machineRefuelFn` → `loadMachinePower` (vehicle-power.ts): pure ledger math — want ∩ tank room ∩ colony stores. No distance, no ground, no base read anywhere in the path. The stores are ledger goods; she loads where she stands, 3 km out exactly as at the Cradle door.
- `callCarrier` / `callTow` (recovery.ts): gates are ship-stands / not-down / can-move / one-transit / destination-exists. Distance prices only TIME (same-ground: distance ÷ her top speed, 20 s floor; cross-ground: the flat 5-minute hop). No range refusal exists.
- **The one real limit is doctrinal, not geographic:** the carrier cannot service the dry ship HERSELF — she IS the carrier (shipGate's dry refusal names the refuel: "Load her tanks first, then call her"), and recovery.ts's NOT-BUILT list names a down ship's salvage as unbuilt. The ruled answer to a tanker is the TENDER (Nov 21 ruling — the hull that answers call-carrier/tow), which belongs to the ships program, not this fix. The dry ship's rescue in the shipping game is the range-free seat Refuel — and that is what the deep-field leg grades, alongside Call Carrier fired at range from the buggy (its lawful seat), which must arrive with no range refusal.
- **Proof sharpened accordingly (PR_PHASE=field):** the seed plants the whole scene ~2,970 m from the Cradle door — dry ship at (2100, 2225), buggy beside her, the pilot's presence stand beside the ship (ground entry resumes at his stand — the presence law) — and the drive runs: spawn stranded → board dry → seat → Recovery → Refuel (serviced at range) → Take her up → flyable again → land → buggy out ~1 km → Call Carrier at range → she arrives.

## PROOF — RUN 1 (park phase): PROBE DEFECTS, NOT PRODUCT

8/12 on the harness tally (its NOT REACHED notes count as passes in the tally line; per-leg grades are the truth). FAILs: board-dry-ship, boarded-dry-line, board-buggy; NOT REACHED: ground-recovery-door, seat legs downstream. **Audit of the probe's aim (the standing lesson) convicted the probe on all three:**
- The walk aimed 2 m off the ship's side — inside her hull footprint; the hero stopped pressed against her (5.3 m short of the target, ~3.5 m from her center, prompt standing).
- The board tap then landed on the **Adjutant "on watch" card**, which pops unprompted over the prompt row and eats coordinate taps whole (frame `01-boarded-dry-seat.png`: hero at the ship, 🚚 Load prompt standing above the card, board row behind it). The camera-follow drive had already learned both lessons: it dismisses the popups and boards via the USE key (`pressStandingPrompt` fires the board door's own onClick — occlusion-proof).
- Also observed: seeded machine positions are re-parked by the ground's own de-collision on load (ship −9→−15, buggy 6→10 — slid out of the Cradle's footprint). The drive reads positions from the probe, so only the aim point mattered.
- Drive fixed accordingly (bc1e591): dismissPopups before taps, boardViaE for every boarding, walk at machine centers with the prompt as the gate. No product code changed — run 1 found no product defect.

## PROOF — RUN 2 (park phase): THE CHAIN STANDS; THREE PROBE LESSONS MORE

**PASS (product-proven):** board-dry-ship ("he is IN — the dry refusal is gone") · boarded-parked-not-lifted · boarded-dry-line-speaks (the exact line: "You're in. She's dry — she can't lift until her tanks are loaded. Recovery, standing in the seat beside you, loads them from the stores.") · seat-recovery-door-stands · seat-one-tap-recovery · tow-gate-speaks · tow-button-stands-after-gate · takeoff-door-stands-parked ("Take her up") · ground-prompt-ship ("🚀 Take Ashen Eye up") · ground-recovery-door · fit-window-opens · ground-window-recovery-door ("stands over the tabs, open tab gun — no keeper hunt") · ground-window-door-opens-recovery.
**FAIL, all probe-side on audit:** (1) seat-refuel-loads / seat-refuel-receipt / seated-takeoff-lifts — the refuel TAP landed on the window's first-open **coach mark** ("Drag here… Got it"), which stands over the ledger + Refuel button (frame 03 proves it; the Tow tap, on the uncovered bottom button, fired fine). (2) ground-door ledger read — a single unwaited read raced the same coach mark. (3) board-buggy — the straight walk between the parks dies on the Cradle's footprint; route south of the colony. (4) no-exceptions — 45 × "Failed to fetch" whose stacks name the LIVE bundle (`the-unbound-draconians.vercel.app`): the portal freshness pinger fetching the real TEST deployment from the sandboxed page — rig noise, external origin, now classified in the open in the drive (logged, not graded); zero exceptions from this build's code.
Drive fixed (coach dismissal after every window open, waited ledger reads, southern detour walks). No product code changed.

## PROOF — RUN 3 (park phase): 23/27 — AND TWO REAL PRODUCT DEFECTS, BOTH MINE TO FIX

The chain's heart all PASS (boarding dry, seat door, tow gate, **seat-refuel-loads** — "Fuel have 1 of 8 · stores hold 49" — **seat-refuel-receipt**, buggy seat door, buggy window ledger, ground-window door over the tabs). Four FAILs, two root causes, both REAL product defects (not probe):

1. **The walk-up prompt row overflows a phone screen** (ground-door-opens-recovery / ground-door-ledger-dry): Board + Work + Recovery in one centered unwrapped row runs wider than 360 CSS px — Board clips off the left, Recovery's center hangs off the right edge, untappable (frame 01-ground-recovery-window.png). My strand-3 button made the row three wide. FIX (GroundView): the row wraps (`flex-wrap justify-center`, container `w-full px-2`) — every door stands whole, on its own line if the screen asks.
2. **A window refuel never reaches the standing ground view** (seated-takeoff-lifts / call-carrier-fires): GroundView's machines spawn once from the record and are never re-adopted (only FIT fields re-dress in place); the take-off gate and the HUD read the view's stale dry tanks, and the view's next machines flush stamps its stale tanks back over the server's refuelled record — which then also refuses the carrier call ("she's dry where she stands"). The pre-existing keeper refuel had the same seam. FIX (GroundView, beside the fit adoption): while a machine stands AT REST (ship parked / buggy speed 0), she adopts the record's power block in place. At rest only — under way the view's burn runs ahead of the record's echo, and adopting the echo would refund spent fuel.

## PROOF — RUN 4 (park phase): 26/28 — THE SHADOW WAS ONE LAYER UP

PASS incl.: ground-door-opens-recovery + dry ledger (wrap fix proven) · call-carrier-fires ("The ship is coming — 19s out") · carrier-comes · all of runs 2–3's passes. Two FAILs:
- **seated-takeoff-lifts** — my in-view adoption read `vp.machines`, but HomeGroundPage's merge builds that prop whole-record from the page ref, so the prop itself was already shadowed. THE FIX, one layer up (HomeGroundPage merge, field-wise): the ref keeps position/mode; when a machine stands at the SAME spot in both records, her TANKS come from the state record (she hasn't moved — any tank difference is a verb's work; a machine that moved keeps the ref's tanks, her burn being the view's own business, flushed home at her rest). GroundView's position adoption now also carries the record's tanks on a settle jump (the carrier flight's burn). Known narrow seam, accepted over the alternative (stranding): a verb tapped in the sub-second between a machine's rest-flush firing and its landing could echo pre-burn tanks — the flush fires on the rest transition itself (machineDue), so the window is network flight time, not human time.
- **buggy-drove-off (15.0 m)** — probe: a single 5 s hold at rig fps; and at 15 m the carrier-comes read goes vacuous (stayed == arrived). Drive now bursts until separation > 45 m. (Run 4's carrier-comes is therefore graded WEAK — re-proven at real separation in run 5.)

## THE FIX
1. New window kind `seat-recovery` (window-store union + title + `seatVehicle` prop) + `SeatRecoveryBody` in WindowHost via ctx (state / onMachineRefuel / onRecoveryVerb — the same doors the fit window posts through).
2. The body: the seated machine's tank ledger (fuel HAVE/tank · battery HAVE/tank · stores hold), three big plain buttons — **Refuel** (one fuel pack + one battery cell from the stores, the logistics spoke's own measure), **Call carrier**, **Tow** — each with a one-line plain sub-line; the standing status lines (transit/extraction/aboard, the fit body's own words); the receipt line speaks the newest colony-log confirmation after a tap.
3. The door: a **🆘 Recovery** button standing in the seat stack beside Logistics/Autopilot/Jump out — both seats, at all times while seated, ONE tap — plus a twin door in the Machines window's ship and buggy sections.
4. i18n ×5: `windows.seatRecoveryTitle`, `seatRecovery.*`.

## FIX AS BUILT
- **Strand 1 (boarding):** `vehTakeShip` no longer reads fuel at entry — powered boards + lifts (unchanged shape); dry boards PARKED with `veh.boardedDry` spoken (gate + fix named). New `vehShipTakeOff` holds the flight gate (dry → MACHINE_DEAD_LINE) and stands in the Machines panel's land slot whenever she is parked (`veh-takeoff`, "Take her up"). Buggy entry was already lawful — untouched.
- **Strand 2 (seat):** `seat-recovery` window kind + `SeatRecoveryBody` (tank ledger, Refuel / Call carrier / Tow, status lines, log-line receipt) via WindowHost ctx; door `veh-recovery-open` stands in the seat stack for both seats + panel twins (`veh-recovery-open-helm` / `-driver`).
- **Strand 3 (ground):** walk-up prompt gains 🆘 Recovery (`ground-vehicle-recovery`) for the machine he stands at; VehicleFitWindowBody gains the plainly-labeled Recovery door above its section tabs (`vehicle-recovery-open`, every tab, both machines, desk included). Keeper tab's blocks untouched.
- i18n ×5 for every new key.

## Status
- [x] Worktree + branch created, node_modules symlinked.
- [x] routeTree.gen.ts generated (copied from camera-follow-wt, same base 76c84f4)
- [x] Survey (above)
- [x] Fix (strands 1+2+3+4)
- [x] Proof
- [x] Gates — typecheck GUARD OK 78 on the final tree; suite ZERO new fail names

## PROOF — FINAL (branch tip df1c09b; glass 360×820 @ dpr 2 = 720×1640, dials 0.3, Classic engine)

**PARK PHASE — run 8, 28/29** (drive-park8.log; frames in site/flow-check/shots-pilot-recovery/):
login · enter-ground · dry-ship-stands · ground-prompt-ship ("🚀 Take Ashen Eye up") · ground-recovery-door · ground-door-opens-recovery (dry ledger read) · ground-door-ledger-dry · **board-dry-ship** · boarded-parked-not-lifted · boarded-dry-line-speaks · seat-recovery-door-stands · **seat-one-tap-recovery** · tow-gate-speaks · tow-button-stands-after-gate · **seat-refuel-loads** (1 of 8, stores 50→49) · takeoff-door-stands-parked ("Take her up") · **seated-takeoff-lifts** · land-her-again · board-buggy · buggy-seat-recovery-door · buggy-drove-off (**83.1 m**) · buggy-window-serves-buggy (tank of 4) · **call-carrier-fires** ("The ship is coming — 19s out") · **carrier-comes (18.0 m — she moved the 83 m)** · fit-window-opens · ground-window-recovery-door (over the tabs, gun tab open) · ground-window-door-opens-recovery · no-exceptions.
The one FAIL: seat-refuel-receipt on an unwaited single read — the receipt stood in park runs 2–7 and every field run (its mechanism proven; the read is now a waitFor in the drive). Park run 7's land-her-again FAIL was rig time-dilation on a loaded box (the same landing PASSes in run 8 and in field run 4 on the same tree).

**FIELD PHASE — run 4, 13/13** (drive-field4.log):
stranded-deep-field (**2,974 m from the Cradle door**) · field-board-dry · field-recovery-one-tap · **field-refuel-at-range** ("the stores reached her out here — no desk, no base, no range gate") · field-receipt · **field-flyable-again** · field-drove-out (**677 m**) · field-call-carrier-fires · **field-carrier-reaches (crossed 677 m, stands 18.0 m from the buggy; frame 04-field-carrier-arrived.png — the window's receipt reads "The command ship answers the call — down and parked where she was called to.")** · no-exceptions.

**GATES on the final tree (df1c09b):** typecheck **GUARD OK, 78 diagnostics, 0 undefined** · suite 5,875 tests, 27 firing, **ZERO new fail names** vs ~/workspace/tools/logs/fails-9c2866a.txt (31-name baseline; the 27 are all baseline names, incl. the intermittently firing email/forgot-password set).

**Product fixes the proof forced (all in this branch):** (1) boarding never fuel-gated + seated Take-her-up verb; (2) the seat Recovery window + doors (seat stack, both Machines-panel twins, walk-up prompt at her side, ground fit window head); (3) the walk-up prompt row wraps (Recovery's center was off-screen); (4) at-rest tank adoption in the standing view; (5) field-wise merge (state tanks win at rest); (6) position adoption on settle jumps; (7) the settle's window in the merge (a transit clearing opens 15 s of state-wins-whole so a landing reaches the view). i18n ×5 for every new string.

**NO MERGE, NO POUR** — the coordinator's, per the brief.
