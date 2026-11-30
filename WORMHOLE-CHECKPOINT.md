# WORMHOLE — CHECKPOINT

Crew: wormhole · Branch `wormhole` from wave-line HEAD 63be621 ·
Worktree ~/workspace/wormhole-wt · Bind 127.0.0.160, CDP 9790 ·
NOT poured, NOT merged (coordinator's call).

## ⚠ SPEC CORRECTION (Hans, Nov 21 2026 ~11:02 EST) — OVERRIDES THE BRIEF

1. **NO NUMBERS, EVER.** The wormhole's scan read shows its CLASS
   ONLY (Light / Heavy / Great). No remaining-capacity readout, no
   time-left readout, no countdown, no ledger of either number on
   any player-facing surface. The numbers exist server-side only.
   Drives may read them from state for verification, never through
   a player surface. Class is a spawn-scale hint — how big she
   STARTED, never how much is left. ("That's for players to
   figure out.")
2. **NO TOO-HEAVY REFUSAL.** A pass is allowed whenever ANY
   capacity remains (remaining > 0). The pass debits the ship's
   FULL mass; if the remainder hits zero or below, the wormhole
   closes BEHIND that ship (the 12 h dark clock starts). A heavy
   ship burning a Light wormhole in one pass is intended. The
   brief's too-heavy Button-Law gate is DELETED — the wormhole is
   either there or gone; when gone there is no contact, no door.
3. Everything else in the brief stands (ship mass stat, 48 h life,
   12 h dark, new spot per world on server time, scan-only from
   both sides, marooning of assets — never the player, pocket
   shape, classes).

## ⚠ DESIGN NOTE (parent, Nov 21 2026) — CONTENTS HOLD → RULED ~12:22 EST

**CONTENTS DIRECTION: RULED (Hans, Nov 21 ~12:22 EST).** His words:
wormholes "carry the richest material, they carry the rarest drops
of modules and equipment, and therefore they should have the
strongest fucking Chorus — it's kind of like the devil's
playground — everything you could ever want and desire is in
wormhole." What stands in the build:
- **Tier flag**: `POCKET_SALVAGE_TIER = "rarest"` in wormhole.ts,
  carried on `POCKET_FIELD_SPEC.salvageTier` — the pocket's
  salvage tier is the TOP tier; the modifier crew's pocket
  drop-table hook plugs into this flag. The composition numbers
  stay placeholder (existing belt/salvage machinery, derelict
  fields in the current embers/alloys grain) until that table
  lands — the TIER is ruled, the table is the follow-on.
- **Pocket Chorus**: `POCKET_CHORUS_GRADE = 5` — the top of
  CHORUS_GRADES (war/chorus-sites.ts), single-sourced on the same
  spec. **NAMED GAP: this build spawns no pocket defenders** —
  the pocket today is a derelict field with no combat in it;
  Chorus defense of the pocket is a follow-on build that reads
  the constant. Not faked here.
- **Balance shape (the owner's)**: the riches are NOT thinned.
  The balance is the price: the strongest Chorus, the mass
  capacity, the 48 h close, and marooning. "Don't make the whole
  game about the wormhole" is satisfied by the price, not by
  poorer loot. "The devil's playground" is her character —
  flavor north star; UI copy stays plain per the laws.

## §0 — SURVEY (what stands today, and what this build reuses)

- **The scan** (game/ground/sector-scan.ts, pure model + the
  "sector-scan" window in GroundView): contacts are `{ id, cls:
  "anomaly" | "ship", name, classLine, x, z, standing, lines[] }`
  in the ship's frame — belt frame (the belt's rocks as anomalies)
  or planet frame (berthed hulls). The GroundView scan mirror
  rebuilds contacts at 4 Hz from `veh.belt` / transit / planet
  pose; the window plots glyphs (◆ amber anomalies, ▲ ships in
  radar-law colours), tap → spelled-out read under the plot.
  EXTEND, don't rebuild: a third contact class rides this model.
- **Belt flight is a session frame**: `veh.belt = { belt:
  SpaceBelt, x, z, hold: MiningHold, lives, cutting, lastCut }`.
  The frame loop flies her belt x/z by heading/speed, stepMining
  cuts workable rocks into the hold; the belt stand window is the
  work face (rock read, hold read, Cut, Land, Leave, jumps).
  Leaving unloads the hold (beltUnloadFn — client-reported hold,
  server credits real stores; the trust seam is NAMED there) and
  syncs lives (beltLivesSyncFn, monotonic merge). **The pocket
  rides this exact machinery**: the pocket is a synthetic
  SpaceBelt (`pocketField(worldId)`) flown as a belt session,
  discriminated by `isPocketBelt`.
- **Shared world truth** (game/belt-ledger.ts + store.ts):
  a versioned world document (Postgres singleton + fs fallback),
  `loadWorldBelts / saveWorldBelts / transactWorldBelts`. The
  wormhole cycle is a world object in the same shape:
  `game/wormhole-ledger.ts` + store's world_wormhole singleton +
  api verbs (createServerFn + withColony, the belt verbs'
  pattern). Passes by ANY player debit the same wormhole,
  judged inside the transaction.
- **Ships**: six classes (worldmap.ts ShipClass: scout / frigate /
  bulwark / vanguard / fatcat / herald). Spec tables live in
  raids.ts (SHIP_TROOP_CAP / SHIP_LOOT_CAP / SHIP_FIREPOWER /
  SHIP_HULL) and READ in AllianceShipyard + ShipyardGuides.
  The flown command ship's class = the colony's first shipyard
  hull (ArrivalPage passes `shipyard.ships[0].class`; GroundView
  defaults "scout"). Her fit rides GameState.vehicleFits
  (vehicle-loadouts.ts); her cargo while spacefaring is the belt
  hold (MiningHold) + the buggy when loaded aboard.
- **Persistence of presence**: machines stand where left
  (vehicle-persistence.ts, GameState.vehicleMachines, one sync
  verb, sanitized both ways). `veh.belt` itself is SESSION truth
  — a closed tab ends a belt run. A marooned ship must outlive
  sessions (the wormhole lives 48 h), so the pocket presence
  gets a GameState record in the machines pattern:
  `wormholePocketShip` (class, pocket x/z, hold), sanitized in
  wormhole.ts, written through one sync verb.
- **Server time**: withColony's ctx.now is the server clock
  (UTC law). Cycle settles lazily on read/pass (the
  settleShipArrivals pattern): timer-close → 12 h dark →
  respawn, looped until current, so an untouched world still
  cycles on schedule.
- **Deterministic geography**: belts derive from hash01(worldId
  + index). Wormhole spots/class/budget derive from
  hash01(worldId + cycleIndex) the same way — the file stores
  the cycle's mutable truth (capacityLeft, phase, timestamps);
  generation is reproducible from the cycle index.

## DESIGN (as built)

- **wormhole.ts** (pure): the cycle record + judge.
  `WormholeCycle { cycleIndex, phase: "open" | "dark", cls,
  capacityTotal, capacityLeft, spawnedAt, closesAt, darkUntil,
  outside: Spot, inside: { x, z } }`. Spot = `{ frame: "belt",
  beltIndex, x, z } | { frame: "planet", x, z }` (planet spots
  in home-anchored planet-frame coords, within ring 2 of the
  home section — findable by a scanning flight; PENCIL).
  `settleWormhole(file, now)` advances close/dark/respawn.
  `judgePass(file, mass, now)` → settles, then: open &&
  capacityLeft > 0 → debit full mass; capacityLeft ≤ 0 after →
  close behind (phase dark, darkUntil = now + 12 h); returns
  `{ passed, closedBehind }` — never the remaining number.
- **The read** (wormholeReadFn): settles, returns
  `{ open, cls, outside, inside, pocketLives, pocketShip }` —
  class + spots, NO capacity, NO timestamps that leak the
  clock (closesAt/darkUntil never leave the server).
  pocketShip is the caller's own record off his save.
- **The pass** (wormholePassFn): direction in/out + the
  client's hold units + buggy-aboard flag; the SERVER computes
  the mass from real records (class off the colony's shipyard,
  fit off vehicleFits, cargo = reported hold clamped to the
  class's hold capacity — the beltUnloadFn trust seam, named),
  judges inside transactWorldWormhole.
- **Ship mass** (raids.ts, beside the spec tables):
  `SHIP_MASS` hull table + `shipMassOf({ cls, fitGun, fitTier,
  holdUnits, buggyAboard })` in wormhole.ts (pure, tested).
  PENCIL numbers (mass units): hull — scout 40 · frigate 120 ·
  vanguard 180 · bulwark 260 · fatcat 320 · herald 90 (the
  roster's own size story: fatcat the heavy hauler, bulwark
  the wall, scout the eyes). Fitted gun +8; plating tier +6
  each. Cargo 0.02 / hold unit (a full fatcat hold = 500 —
  a loaded fatcat is the heaviest thing that flies). Buggy
  aboard +25. Mass READS in AllianceShipyard + ShipyardGuides
  spec rows and as "Her mass" in the belt stand.
- **Wormhole budgets** (PENCIL, rolled in-band per cycle):
  Light 120–200 (a few empty scouts — or ONE anything, burned
  whole) · Heavy 500–800 · Great 1,800–2,600 (a fleet event).
  Class roll weighted Light 45 / Heavy 35 / Great 20.
- **The pocket**: `pocketField(worldId)` — SpaceBelt-shaped,
  id `pocket-<worldId>`, 18 derelict rocks (kind "mining",
  embers/alloys by hash, yields 900–3,500 — the mining range),
  radius ≤ 2,400 m. CONTENTS: PENCIL — AWAITING HANS (above);
  composition lives ONLY in `POCKET_FIELD_SPEC`. Pocket lives
  are shared world truth in the wormhole file, merged
  monotonically (belt pattern) via the pocket-record sync.
  In the pocket: the belt stand's jump doors and Leave door
  are suppressed (the only way out is the mouth); the stand
  shows the pocket work face + a standing line naming the
  way out. The scan in the pocket = derelicts + the inside
  mouth contact (when open).
- **The contact** (sector-scan.ts): `wormholeContact(cycle,
  frame)` → cls "wormhole", glyph ◎ in violet (#a78bfa —
  no faction colour; she belongs to no faction), name
  "Wormhole", classLine "{Class} wormhole", ONE read line:
  Signature — "Negative mass — she pushes" (the science
  tell; no numbers). The scan mirror adds it in the frame
  the mouth stands in (its belt / the planet frame / the
  pocket). Radar and star map never hear of it.
- **ENTER door**: in the scan read when the wormhole contact
  is selected — standing always (belt-land pattern), live
  within WORMHOLE_REACH_M = 150 m (PENCIL), labelled with
  the honest reason when out of reach ("Too far — fly her
  to the mouth"). Click Law sound + press. On pass: the
  scene swaps frames instantly (the throat is not a journey;
  PENCIL) with a vehNote naming the crossing; pass-in writes
  the pocket record; pass-out clears it and syncs pocket
  lives home.
- **Marooning**: the pocket record stands while his ship is
  inside. If the wormhole closes (budget or timer) with the
  record standing, the ship is marooned: the record reads
  "In the pocket" in the belt stand (orbit face) with her
  hold; entering the ground restores the pocket session at
  the recorded stand (the ground she was left on — machines
  law) whether the wormhole is open or dark. The PLAYER is
  never held: leaving the view is always free; only the
  ship's transit waits. Recovery: respawn → re-enter the
  pocket stand → the pocket scan finds the new inside mouth
  → fly to it → pass out, debiting the NEW cycle's capacity.
- **i18n**: `wormhole.*` + `scan.*` additions in en + real
  translations es/pt-BR/ru/fa.

## SHARED-FILE TOUCHES (for the scan-flight merge reconciliation)

- game/ground/sector-scan.ts — cls union + wormhole contact
  builder (additive).
- components/GroundView.tsx — scan mirror contact injection
  (3 frame branches), plot glyph branch for cls "wormhole",
  scan-read ENTER door, belt-stand pocket suppressions +
  pocket lines, wormhole read fetch + refs, pass handler,
  pocket restore + record sync. (The sibling crew's FLY THERE
  work lands in the same read block — expect a kindred merge.)
- game/api.ts — 3 verbs + exports (additive, belt section).
- game/store.ts — world_wormhole singleton (additive).
- game/raids.ts — SHIP_MASS table (additive).
- components/AllianceShipyard.tsx, components/ShipyardGuides.tsx
  — one Mass spec row each.
- game/research.ts — GRAVIMETRIC_TREE + level reader (additive,
  appended before the i18n helpers).
- game/engine.ts — gravimetric begin/resolve twins + 2 dispatch
  lines (additive, beside Extraction's).
- components/ResearchViews.tsx — GravimetricSection + mount +
  imports (additive).
- components/HomeGroundPage.tsx — 2 props to GroundView
  (gravimetricLvl, scanEngineerLvl) + 2 imports (additive).
- game/i18n/langs/{en,es,pt-BR,ru,fa}.ts — 31 keys after scan.here.
- site/public/art/space/wormhole-face.webp — new asset.
- flow-check/wormhole-drive.mjs — the drive (new file).

## TRAINING GATE (Hans, Nov 21 ~11:28 EST — folded in)

- **Gravimetric Training research line** (research.ts, Extraction shape,
  ids `gravimetric_1..5`): L1 the sector scan OPENS (below 1: no scan at
  all); every level more scan DISTANCE off ONE table
  (`SCAN_RANGE_TABLE` in sector-scan.ts: belt 900/1400/1900/2300/2600 m,
  planet 800/1200/1600/2000/2414 m for L1..L5 — L5 = the reach the scan
  shipped with, so mastery loses nothing); L3 wormhole contacts readable
  AT ALL; L4–L5 more distance. Costs PENCIL on the house ladder:
  4/8/15/25/40 Codices at 40s/70s/120s/180s/300s. Engine twins
  (begin/resolve/dispatch) + Lab section (ResearchViews
  GravimetricSection, NowNext rows off the same table) built in this
  pass — the pattern made the line cheap, so it is BUILT, not just
  gated against.
- **Crew gate**: wormhole scanning also needs a **level 3 engineer
  riding the scanning ship** — read as `mechLevelOf(state,
  fits.ship.engineerId) ≥ 3` (mech-skills' line, the engineer's own
  levels). BOTH legs, BOTH sides (the pocket's inside scan obeys the
  same gate — the mirror adds the contact only when both legs stand).
  Ordinary contacts: research 1+, no engineer requirement.
- **Door rule**: the Scan rail tab stands for everyone in the ship
  seat. Below Gravimetric 1, tapping opens the scan window to a GATE
  FACE: one plain line naming the missing training + a GO button to
  the Lab. The GO door exits the ground (exitRef) to the Cradle shell
  where the Lab stands — no deeper ground→Lab link exists in the game
  today (named honestly). Gate text names TRAINING only — never her
  numbers.
- GroundView takes two new host props (HomeGroundPage passes them):
  `gravimetricLvl` (gravimetricLevel off techsResearched) and
  `scanEngineerLvl` (mechLevelOf off the seated engineer). Hosts that
  don't pass them read level 0 — the gate face, never a silent scan.

## STATE

- [x] Survey + design (this file)
- [x] wormhole.ts model + ledger + tests (20 pass)
- [x] SHIP_MASS table (raids.ts) + spec reads (AllianceShipyard ⚖ mass,
      ShipyardGuides strip, belt-stand mass read)
- [x] store singleton + api verbs
- [x] Gravimetric line: research.ts + engine + Lab + range table
- [x] sector-scan contact + GroundView wiring (gate face, mirror
      gating + injection, ENTER door, pass handler, pocket stand,
      pocket restore, face overlay)
- [x] Art: public/art/space/wormhole-face.webp (960w q66, 75 KB,
      from the approved 635 KB master) — pass-in face flash
- [x] i18n: 31 keys × en/es/pt-BR/ru/fa, real translations
- [x] Typecheck caught a real TDZ (SCAN_RANGE_TABLE above
      BELT_SCAN_RANGE_M) — fixed, table moved below the constants
- [x] Gates on final HEAD: typecheck GUARD OK (78 = baseline,
      0 undefined) · suite 5,774 pass / 21 fail, ZERO new fail
      names vs fails-9c2866a.txt (27 unique, all in the 31-name
      baseline) · wormhole tests 21/21
- [~] Drive proof (720×1640, dials 0.3) — flow-check/
      wormhole-drive.mjs, three runs, all against box load
      6–38 with 3–4 sibling drives running concurrently:
      · Run 3 (final): 0.1/0.5/0.6/F1/F2/F3 ALL PASS (found →
        ground → walk → board → climb to orbit, belt gate
        stands) and **W1 PASS** — the untrained gate face on
        glass: "The sector scan is dark — Gravimetrics I in the
        Lab opens it." + "Go to the Lab" GO door + scan mirror
        dark (shot: shots-wormhole/worm-gate.png, from run 1,
        same build family).
      · W2 onward (W3 find · W4/W5 exact-debit passes · W6
        budget close + marooning + pocket restore · W7 respawn
        + inside rescan + flight out · W8 timer close + 12 h
        dark + different spot): **NOT REACHED on glass** — every
        attempt died in flight physics/probe starvation under
        the concurrent load, never in a wormhole surface. The
        seeds those legs depend on ARE proven at the file layer
        (cycle A world file exact; gravimetric_1..3 + engineer
        adjutant-vaskar at mech XP 450 in the save), and the
        cycle/pass/maroon/respawn math is proven by the 21 unit
        tests over the real judges. The drive is committed and
        self-contained — ONE command re-runs it on a quiet box:
        cd site && FLOW_BIND_IP=127.0.0.160 FLOW_CDP_PORT=9790
        node flow-check/wormhole-drive.mjs
      · 0 JS exceptions across all runs.
