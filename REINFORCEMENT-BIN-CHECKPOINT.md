# THE REINFORCEMENT BIN — checkpoint (branch `reinforcement-bin`, off 1b1119a)

Owner design Nov 26 2026 (~14:13 EST; Slice 8 spec recorded in
~/workspace/overland-pov-wt/OVERLAND-POV-CHECKPOINT.md). This branch
merges LAST in the pour train (resupply + saved-loadouts →
overland-pov → race-pick → server-info → queues → the bin) and the
wave pours to PRODUCTION. Standing ready for the guard + merge
sequence; no heavy step run (slot never granted).

## STATUS: BUILT — light tests green, guard + live drive OWED

Commits:
- `387d86d7` — record + staging/routing core + auto-fill judge
- `d3450bd9` — engine wiring (ensure on advance, muster routing)
- `24041e74` — tests 16/16 + stale-reference fix in routing
- `03c70af0` — API verb family + rally-door toggle threading
- `d88fd8a7` — bin.* i18n keys × 5 catalogues (parity suite green)
- `cb677636` — UI doors (Barracks panel, battle toggle, rally toggle)

## What stands

- **THE BIN** (`game/war/reinforcement-bin.ts`): `ReinforcementBin`
  on GameState (`reinforcementBin?`, types.ts), sanitizer +
  `ensureReinforcementBin` (ensureSquads pattern, called in
  engine.advance). A staged squad is REAL bodies: staging clamps
  its picks to the garrison's roster counts (never double-booking
  the bin's own holds), takes bodies in pick order under the
  roster's free weight, and LOCKS that weight via commitWeight.
  Pull-back releases the lock. Cap `BIN_SQUAD_CAP = 12` (PENCIL).
- **DEFAULT ROUTING**: `routeMusteredToBin` — engine.advance
  captures the muster orders due before `advanceTroopHome`, and
  after the tick routes only the orders the tick actually consumed
  (id check against the surviving queue):
  - destination **bin** → one squad per finished order, staged +
    locked, log line spoken;
  - destination **waypoint** → troops merge into `bin.gathered`
    (NO lock — a meeting place, not a fence); no waypoint marked →
    troops muster home as normal;
  - destination **garrison** → nothing routes.
  `moveGatheredToBin` forms the gathered pool into squads on the
  player's word (partial moves stay gathered, noted).
- **BATTLE TOGGLE**: `Battle.binSupply` — per-colony choices
  (`BinSupplyChoice { side, colonyId, enabled }`, war-types.ts).
  Creators stamp only their own entry (CreateBattleInput.binSupply;
  rally launch threads it: rallyLaunchFn → launchRally →
  launchRallyBattle). The battle-door verb (`battleToggle`)
  restamps my entry on any active battle where my troops fight.
  Unstamped reads the bin's `supplyByDefault` LIVE (standing
  orders semantics — an explicit stamp beats the default forever).
- **AUTO-FILL JUDGE**: `advanceBinReinforcements(state, battle,
  now)` in battle-engine.ts, called from advanceBattles after aid
  arrivals + maneuver entries, before the resolve check (a late
  fill can flip the outcome — the aid discipline). For each side:
  my ORIGINAL segments (initial/maneuver/rally; colonyId-stamped,
  or unstamped on a side I own outright) in stamped order; a squad
  reads dead when the ticking casualties — at my pro-rata share of
  the side's committed weight — consume its full weight
  (`squadsLost`). Each death beyond the fills already marched pops
  the bin's next squad: its staging lock TRANSFERS to a stamped
  `kind: "reinforcement"` roster segment (no double commit — the
  resolve bills/releases it like any detachment), force.troops
  grows, powers + casualties recompute, the foe gets its edge
  window. Fills ledger on the PUBLIC `battle.binFills` — the
  count per (side, colony) is the judge's idempotency book.
- **SHIPS SHORT**: fills march one-for-one while squads last, then
  stop — no refusal, no fabricated body. Same law at staging: a
  partly-spareable squad stages with what exists and the result
  says "Staged short".
- **OFFLINE**: the judge is pure state advance — it runs in
  advanceBattles on any read, player present or not. The 16-test
  suite exercises it exactly that way.
- **API**: `reinforcementBinFn` (verbs: stageSquad / stage / pull /
  settings / waypoint / gatherToBin / battleToggle), exported from
  api.ts, wired in play.tsx.
- **UI doors**:
  - Barracks (TroopsTab, under the SquadsPanel):
    `components/ReinforcementBinPanel.tsx` — held pool with
    pull-back, stage-a-standing-squad rows, supply-default toggle,
    destination segmented control, waypoint mark/clear + gathered
    pool + move-into-bin.
  - Battle door: BattlesTab's BattleDetail carries the supply
    toggle for my side on an active battle + the fills that
    marched (from battle.binFills).
  - Rally door: AlliancePanel's RallyBoard — a 🧺 checkbox beside
    Launch now (starts at my standing default), passed as
    `binSupply` to rallyLaunchFn.
  - i18n: 23 `bin.*` keys in all five catalogues, real
    translations; `i18n-completeness.test.ts` green.

## Tests (bun test, targeted)

- reinforcement-bin.test.ts — **16/16**: sanitizer scars, staging
  lock/release, short staging, no double-booking, preset seam,
  squadsLost walk, all three routings, waypoint gather + move,
  judge fill-in-order exactly-once, toggle off, default vs stamp,
  ships-short, defense-side fill (Chorus shape), forward-base
  seam, creation stamp.
- Neighbours green: roster-commit + squads (26), rallies +
  rally-entry (19), rally-muster (29), advance-isolation +
  i18n (70 across 3 files), arena/battle-replays/battles-window/
  battle-rewards (45), component suites (44).
- PRE-EXISTING RED (verified, not mine): battle-wave-1014's
  "wiring pins" test fails identically on untouched base 1b1119a
  (25 pass / 1 fail both trees) — the known judge-vs-pin family
  already field-logged by other crews.

## THE PRESET SEAM (exact — for the saved-loadouts merge)

The bin's preset layer is a DOOR, built and compiling on base:
`stagePresetInBin(state, presetName, preset: { picks }, now)` in
reinforcement-bin.ts → stages the preset's picks as a BinSquad
with `source: "preset"` and `presetName` recorded. At the merge,
`game/war/squad-presets.ts` (branch `saved-loadouts`) feeds it:
its `SquadPreset` is `{ picks: DeploymentPick[], module:
SquadPresetModule | null }` — the picks stage here; the module's
paper rides the preset family's own application path, exactly as
it does for a standing squad (the bin stages bodies, not modules).
Recorded formations feed the same door through their picks. Until
the merge, the fallback is honest and complete: manual staging
from standing-squad compositions + the ordered list — fills ship
`bin.squads` in order, first squad first.

## THE WAR BOARD HOOKUP (exact — for the overland-pov merge)

`binFillPostings(battle)` in reinforcement-bin.ts returns the
fills in war-board.ts's `ReinforcementPosting` shape
({ battleId, zoneName, responderName, troops, status: "arrived",
arrivalAt } + squadName). At the merge, war-board.ts's
`warBoardPostings` adds these beside the aid-derived
REINFORCEMENTS postings (dedupe: aid postings key on aid calls,
bin postings on battle.binFills — disjoint sources). The board's
Slice 5 note already expects this read.

## Named v1 seams (not faked)

- **FIGHTING HOME**: the bin draws on the Cradle garrison only. A
  side whose segments are base-homed (a beachhead's last stand)
  does not draw the bin — the judge skips it (test-pinned). A
  forward-base bin is a follow-up.
- **SPENT SQUADS**: a shipped bin squad becomes a normal battle
  segment; its survivors come home to the GARRISON at resolve —
  they do not re-form in the bin.
- **WAYPOINT GROUND SURFACE**: the record carries `bin.waypoint`
  (home-field meters, clamped to FIELD_W × FIELD_D) and
  `bin.gathered` — the data the ground plots. The Barracks door
  marks the waypoint at the Cradle gate (0, DOOR_Z); an on-ground
  placement door (tap-to-mark in the POV/ground) is the
  overland crew's surface to add — GroundView was not touched.
- **TROOPS-FINISHING PROMPT**: the Completion-Law prompt for
  finished troops gains its bin door through the destination
  default itself (built here — a set default runs without
  asking). The prompt component (completion-snapshot family)
  was not touched; surfacing the default inside that prompt is a
  follow-up line, not a missing mechanism.
- **CONVERGENCE**: fills stamp on the battle record in the
  owner's state — the same authority split the house already
  uses (resolveRosterCasualties bills my segments in my state;
  foreign billing rides the fx seam). Cross-copy sync of
  binFills rides the existing battle-record sync, like decisions.

## PENCILS flagged for Hans

- `BIN_SQUAD_CAP = 12` squads in the bin.
- Staging takes bodies in PICK ORDER when the garrison is short
  (first picks fill first) — the alternative is pro-rata trim.
- Mixed-side (rally) deaths read at the colony's pro-rata share
  of the side's committed weight — casualties are per-side
  totals; there is no per-squad death truth in the engine.
- The waypoint door marks at the Cradle gate in v1 (see seam).

## OWED

- **Typecheck guard** (baseline 78 / zero new) — needs the
  main session's heavy-step slot grant.
- **Vite build + live drive** — same slot; first drive: stage a
  squad in the Barracks → set destination to bin → muster →
  launch a rally with the toggle on → watch a fill march on the
  battle page; kill the app mid-battle and confirm the fill
  still landed on return (the offline law, proven live).
