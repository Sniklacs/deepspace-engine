# STRANDED-RECOVERY FIX — checkpoint

**Defect (Hans, live in production, Nov 22 2026 ~10:03–10:06 EST):** Hans is
stranded beside/in his command ship (Ashen Eye) ~3,000 m from his Cradle,
tanks dry, ship INTACT. His words: "I can't tell myself if I'm out of gas" ·
"I can't get a tow because I am the tow ship" · "I can't get fuel because
there's nothing to bring fuel to me" · "I'm not a wreck so I can't get a tow
I guess" · and the sharpening: "How hard is it just to have call a fuel
refuel ship — I thought I had a logistics ship for that, isn't that what we
had logistics for, and now you're telling me I can't even get my own
logistics to answer for a refuel?"

**THE LAW BEING RESTORED:** the player is NEVER stuck. A stranded player
always has a working, findable way home — from where he stands, in plain
words, with a receipt.

**Branch:** `stranded-recovery` from wave-line HEAD b6ecdad, worktree
~/workspace/stranded-recovery-wt. Bind 127.0.0.177 / CDP 9807. NO merge,
NO pour — the coordinator's.

## SURVEY — what shipped (pilot-recovery 03429b2 + ships wave 1), judged cold

The standing record holds ONE ship (the command hull, `vehicleMachines.ship`;
her class reads from `shipyard.ships[0]`) and ONE buggy. The roster
(`shipyard.ships`, JumpShip[]) is paper: no roster hull besides the command
hull has tanks, a position, or any verb that moves her.

- **Refuel** (`machineRefuelFn` → `loadMachinePower`): loads whole packs
  from the colony stores (resources.gas / resources.battery) into a standing
  machine's tanks, where she stands, no range gate. The ONLY fuel path in
  the game. If the stores hold 0 of a source, nothing moves; if nothing
  moves at all the refusal is "Nothing loaded — the tanks are full or the
  stores are empty. Check the ledger…" — a dead end: no delivery
  alternative, no GO.
- **Call carrier** (`callCarrier`): moves THE COMMAND SHIP to the buggy /
  the pilot's stand. Gated by `shipGate` on the command ship's own tanks:
  dry → "She's dry where she stands — no fuel, no charge. Load her tanks
  first (Machines → Load packs), then call her." When the stranded ship IS
  the command ship, the verb is circular — she must be fueled to come to
  herself. It can never help the man standing with the dry ship.
- **Tow** (`callTow`): tows a DESTROYED BUGGY home, performed BY the
  command ship (same dry gate). There is no tow for a ship at all — intact
  or wreck: `shipGate` on a down ship reads "The command ship is down — a
  wreck can't answer a call. Her own recovery is a salvage crew's work
  (not yet in the game)", and recovery.ts's footer names a down ship's
  salvage NOT BUILT. With no buggy standing, Tow answers "No buggy stands
  in the record — nothing to tow"; with a whole buggy, "She isn't a wreck
  — a tow is for a destroyed machine." Hans's guess was exactly right.
- **His logistics (the Tender) never answers:** no verb reads the roster
  for an answering hull. Wave 1's SeatRecoveryBody "answering" line is
  cosmetic — it names ships[0] (the command hull herself) as the answerer.
  A ready Tender in his roster is never dispatched; if the command hull
  IS his Tender, she cannot answer herself. Defect #1 (Hans's headline).
- **No "call a refuel ship" verb exists** — no ship brings fuel anywhere.
- **Tank read at a glance:** the helm (CockpitDash) shows only the ACTIVE
  source's whole-pack count + a bar + "+N reserve"; no both-tanks ledger,
  no capacities, no EMPTY word. The ship's own fit window keeps the power
  ledger in the "keeper" tab (pilot-recovery strand 3). The seat Recovery
  window's ledger is the one plain read — one window deep. "Take her up"
  refused speaks MACHINE_DEAD_LINE ("She's dry — no fuel, no charge. Load
  packs from the stores, or walk.") — words that name neither the true
  gate (no fuel) as a door nor the recovery verb standing beside him.

## CONVICTED GATES (code-proven; glass repro below confirms the words)

1. Tow refuses every ship, wreck or intact, forever ("not yet in the
   game" for a down ship; no ship path at all for a dry intact one).
2. Call carrier is circular for the stranded command ship (dry gate on
   the very hull being rescued).
3. Refuel dead-ends on empty stores — no delivery verb exists.
4. A roster Tender (his logistics) is never dispatched by any verb.
5. No plain tank read on the helm or the ship's window face; the takeoff
   refusal names no door.

## THE FIX (extends game/recovery.ts + the seat Recovery window — no parallel system)

1. **CALL A REFUEL SHIP** — new recovery verb `call-refuel`, named in
   those words in the Recovery window. Target: the machine that cannot
   move (the window's seat machine; the verb carries `vehicle`).
   Answerer, judged in order: (i) target is the buggy → the command ship
   flies out with packs; (ii) target is the ship → his own ready roster
   Tender (not the stranded hull herself) flies out from the Cradle;
   (iii) neither can → THE COLONY'S LOGISTICS answers from the Cradle.
   The fuel carried is drawn from the colony stores when his own hull
   answers; the colony's run is priced in SUPPLIES (pencil), shown on
   the button BEFORE the tap, receipt after. On arrival the payload
   lands in her tanks (room-capped) and the log receipt names the
   answerer + what landed. If she is DOWN (a wreck), refuel speaks the
   true gate — fuel won't lift a wreck — and Tow stands beside it.
   If stores hold nothing AND supplies can't pay the colony's price,
   the verb still stands and speaks both truths with the fix named.
2. **TOW TAKES ANY SHIP THAT CANNOT FLY** — `callTow` gains the ship as
   a target (the verb carries `vehicle`): a dry OR down ship is fetched
   home to her door park, pilot's stand riding home with her (the buggy
   tow's own pattern). The fetcher: his own fleet cannot (she is the
   only standing hull) → the colony's logistics answers, priced in
   supplies (pencil), cost on the button before the tap. The buggy tow
   also gains the colony fallback: when the command ship can't move
   (dry/down), the colony fetches the wrecked buggy at the same price
   instead of the circular "load her tanks first, then call her".
3. **THE TANK READS WHERE HE STANDS** — a plain both-tanks line (Fuel:
   have X of Y · EMPTY at zero · Battery the same · which she's
   burning) on the helm's power block and at the head of the ship's fit
   window; the seat Recovery ledger gains the EMPTY word. The seated
   "Take her up" refusal names the true gate — no fuel / no charge —
   and points at the Recovery door standing beside him.
4. Kept whole: boarding never fuel-gated, wreck-buggy tow as-is, the
   Recovery window + receipts — extended, not replaced. i18n ×5.

## PENCILS (labelled, Hans's strike)

- REFUEL_RUN_COST_SUPPLIES = 25 — the colony's refuel run, supplies.
- COLONY_TOW_COST_SUPPLIES = 40 — the colony's tow (ship or buggy).
- REFUEL_LOAD_MS = 20_000 — the answerer's load time at her side.
- HOME_PARK_SHIP = { x: −9, z: DOOR_Z + 6 } — a towed ship's home park.
- His own hulls answer FREE (stores packs ride aboard); own-fleet
  buggy tow stays TOW_COST_SUPPLIES = 0, as shipped.
- Also convicted + fixed while proving (not in the original survey):
  the ground prompt judged PARKED ships only — a DOWN ship offered
  NO door at her side ("no wheel" for a wreck took the Recovery door
  down with it). The prompt now stands the Recovery door alone at a
  wreck (Board/Work stay off). GroundView, this branch.

## REPRO — glass, unmodified tree (head 0dd6230; 720×1640, dials 0.3, Classic)

Seed = Hans's shape: ONE Tender (the roster's only hull, and she is the
standing command hull), INTACT, tanks 0/0, parked 2,974 m from the Cradle
door, stores EMPTY of gas/battery, pilot's stand beside her. 9/16 PASS —
every PASS is a standing truth (boarding dry works; the ground Recovery
door stands; the ledger reads), every FAIL is a convicted gate with its
exact words:

- **Tow** (tapped beside the ship): "She isn't a wreck — a tow is for a
  destroyed machine. Drive her home, or call the ship and load her
  aboard." — the verb judged the BUGGY (the view's door-park spawn had
  synced a whole buggy home into the record) and never looked at the
  stranded ship at all. A tow for a ship does not exist.
- **Call carrier** (run 2, isolated on glass): "She's dry where she
  stands — no fuel, no charge. Load her tanks first (Machines → Load
  packs), then call her." — circular: she must be fueled to come to
  herself, and the named fix is the store-load that the empty stores
  refuse two taps later.
- **No "Call a refuel ship" door stands** in the Recovery window.
- **The window's own answering line lies**: "The Ashen Tender answers —
  a Tender: recovery is her designed work." — while every verb refuses.
  The cosmetic wave-1 line names the stranded hull herself as the
  answerer; no verb dispatches any Tender, hers or the roster's.
- **Refuel with empty stores**: "Nothing loaded — the tanks are full or
  the stores are empty. Check the ledger: fuel and battery live in the
  colony stores." — a dead end; no ship brings fuel.
- **The ledger never says EMPTY**: "Fuel — have 0 of 8 · stores hold 0 /
  Battery — have 0 of 8 · stores hold 0" — a man cannot tell at a
  glance that he is out of gas.
- **Take her up, dry**: "She's dry — no fuel, no charge. Load packs
  from the stores, or walk." — names no door (and the stores are empty).
- The helm's power block read EMPTY text on first read in run 1 (the
  dash may mount a beat after boarding — run 2 waits for its text).

## HANS CONVICTION — folded in Nov 22 ~12:31 EST (his live screenshot)

Source: Hans's own screenshot, production, seated in the Ashen's
helm — the ON-FOOT stance cluster (Lean / Kneel / Jump / Prone /
Lean) rendered down the left side of the SHIP HELM, crossed out
with his big red X. Convicted: foot controls on a seated surface.
The cluster in GroundView rendered UNGATED — it stood on foot, in
the buggy, and at the ship helm alike. Fix (54360e8): the cluster
renders only when vehMode === "foot"; the posture MATH and the
keyboard edges (already mode-gated in the step) are untouched.
Proof legs added to the drive: posture-cluster-stands-on-foot
(beside her) and posture-cluster-absent-at-the-helm (seated, all
five testids read). The rest of his screenshot (black door slab,
bottom-right text pile-up, sky splats) is NOT this crew's — it is
field-logged separately by the coordinator.

## PROOF

Gates (FINAL, at head e3a0d2f): typecheck GUARD OK (78 exact,
baseline — log: ~/workspace/tools/logs/sr-typecheck-final.log) ·
suite 5,972 pass / 27 fail with ZERO new fail names vs
fails-9c2866a.txt (log: ~/workspace/tools/logs/sr-suite-final.log;
one apparent new name in an earlier run — a ground-art bake test —
was a load flake from running the suite beside a typecheck; it
passes solo and in the final run) · recovery judge tests 39/39
(16 new: Tender answers / colony answers in Hans's exact shape /
stores-bare fall-through / price gates / ship tow
dry+down+free-with-Tender / buggy-tow colony fallback / already-
home double-charge refusal).

Glass (720×1640, dials 0.3, Classic), per standing place:
- PROOF tender+empty (Hans's shape): FULL PASS — ledger "have 0 of 8
  · EMPTY" → "Call a refuel ship" (button: "The colony's logistics
  flies out and fills her tanks where she stands — 25 supplies") →
  transit "The refuel ship is coming" → tanks "have 8 of 8" →
  receipt "⛽ The colony's logistics answers the refuel call — 8 fuel
  packs and 8 battery cells in her tanks. She can fly." → she lifts.
  Helm: "Fuel 0 of 8 — EMPTY · Battery 0 of 8 — EMPTY" at a glance;
  takeoff refusal: "No fuel — she cannot lift. Recovery, in this
  panel, calls a refuel ship to her."
- PROOF fleet+stocked: his Tender answers — button names her
  ("Your logistics — the Ashen Tender — flies out…"), stores 50→42,
  receipt names the Tender, pilot flies home.
- TOW (intact dry ship): door speaks "The colony's logistics fetches
  her home — dry or wrecked, she doesn't have to fly — for 40
  supplies" → "The tow is rolling — your ship is home in 1m 14s" →
  receipt "🚁 The tow is home — she stands by the door, dry tanks
  and all." (First run's probe graded the ground view's LOCAL ship
  read, which cannot see a hull 2,974 m away — probe defect; the
  check now grades the receipt, as the down/buggytow legs do.)
- DOWN (wreck): 5/6 graded PASS (sr9, after the wreck-door fix):
  the ground Recovery door STANDS at a wreck (the fix on glass) ·
  wreck ledger reads EMPTY · tow fetches the wreck ("your ship is
  home in 1m 9s") · receipt "🚁 The tow is home — the wreck stands
  by the door, waiting on the repair question." The one ungraded
  line is a probe capture defect: the refuel-gate capture matched a
  coach hint containing "down" instead of the refusal toast; the
  gate's exact words are pinned by unit test ("She's down — a
  wreck. Fuel won't lift a wreck; call the tow and bring her home
  first."). The capture was re-aimed (/won't lift a wreck/); a
  clean-sheet re-run was NOT REACHED (rig wedges, below).
- BUGGYTOW (wrecked buggy, ship dry at home): door PASS · "The tow
  is rolling — home in 1m 13s" PASS (colony answers) · the settle
  PROVEN IN THE SERVER RECORD TWICE (sr18 + sr19 saves): buggy
  home at (6, 131) by the door, transit null, log "🚁 The colony's
  tow is home — the wreck stands by the door, waiting on the
  repair question." The drive's own receipt-wait line never graded
  green: its settle pokes RE-DISPATCHED the tow after she was home
  (see the double-charge fix, 1b9ecc7) and its save-truth first
  asserted the wrong park. With the product gate in, re-pokes are
  inert refusals; a third clean-sheet run wedged in ground entry
  (rig) and was not chased further.
- STANCE CLUSTER (Hans conviction, sr10): posture-cluster-stands-
  on-foot PASS · posture-cluster-absent-at-the-helm PASS.
- ALREADY-HOME DOUBLE CHARGE (found on glass, fixed 1b9ecc7):
  re-tapping Tow with the wreck already by the door re-dispatched
  the colony run and charged 40 again. The buggy tow now refuses
  "She already stands by the door — there is nowhere to tow her
  to." (unit-pinned, 39/39 judge tests).
- Probe defects convicted en route (rig, not game): byTestId text
  sliced at 90 chars (price tail invisible to checks — cap now 300);
  back-to-back runs sharing port/profile drove a stale world
  (fleet2's first run — serialized with gaps since); a lingering
  serve-dist/tls-front from this worktree holds 4887 with stale
  state (kill by explicit pid only — pkill -f self-matches); the
  browser profile's local session snapshot restores a stale world
  after a killed run (wipe the rig profile before a run); CDP
  Runtime.evaluate can wedge forever on a saturated renderer
  (12 s race guard added in the drive); the keyboard walk did not
  take as a run's first action (seed stand now hugs the buggy at
  2.83 m, inside her 4 m radius); settle waits must poke a verb
  (settles are lazy) but never the carrier (a post-settle carrier
  tap dispatches a real run whose log line overwrites the receipt).

## Status
- [x] Worktree + branch, node_modules symlinked, routeTree.gen.ts copied.
- [x] Survey + convictions (above).
- [x] Glass repro of Hans's shape on the unmodified tree (above).
- [x] Fix (judge + API + client + i18n ×5; commits through 1b9ecc7).
- [x] Hans conviction folded in: posture cluster on foot only (54360e8).
- [x] Gates at final head e3a0d2f: typecheck GUARD OK 78 exact;
  suite 5,972 pass / 27 fail, ZERO new fail names.
- [x] Glass proof of the whole chain (tender FULL PASS · fleet FULL
  PASS · tow PROVEN · down 5/6 with the gate unit-pinned · buggytow
  door + answer on glass, settle proven in the server record ×2 ·
  stance legs PASS). Unreached: one re-aimed down-mode capture and
  one buggytow receipt-wait line — both rig, both graded NOT
  REACHED in the report, never failed.
