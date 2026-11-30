# Beachhead Build — the Oct 22 cluster, staged (BUILD RECORD)

> Status: **BUILD IN PROGRESS** on branch `beachhead-build` (off
> `xsolla-paystation` tip `cd6d4de`). Owner's build order Oct 22 2026
> (~21:20 EDT): "put it all through in the next pour... and then I want to
> actually start writing the beach head and building tiers — let's go ahead
> and get that building."
>
> Doctrine source: `design/beachhead.md` (Oct 13/19/21 rulings) + the
> Oct 22 2026 ~15:56–16:03 cluster in `~/memory/2026-10-22.md`. Where this
> doc and beachhead.md disagree, beachhead.md's owner rulings win; numbers
> here are calibration in `BEACHHEAD_CONFIG`, never contracts.
>
> Proof discipline (house law): behavior is proven by DRIVING the journey
> at 390×844 on a local served build — never by source-string pins. Gates
> per slice: typecheck 0-new vs `cd6d4de`; suite failing set = exactly the
> known 11; i18n parity across all five languages with the guard test
> green. Every surface obeys the Exit Law, the Window Law, and the
> Button-Is-Always-There.

## The ruled cluster (Oct 22, ~15:56–16:03 EDT, Hans)

1. **Satellite read.** Satellites show a bunker OCCUPIED (and whose) and
   its OUTSIDE DEFENSES. The real garrison COUNT stays unknown — even
   while you attack it.
2. **Capacity by size.** Bunkers have SIZE; capacity follows the size;
   size is shown plainly so a player knows what his bunkers hold.
3. **Reinforcements in transit.** Seen in transit, ATTACKABLE on the
   approach; columns entering within SIEGE RANGE take casualties as they
   enter. (Builds on the Oct 19 law: reinforcements travel by XY
   distance — they never teleport.)
4. **Line-cutting.** Take the bunkers BEHIND a besieged bunker and its
   supply line is cut — no reinforcements reach it until the line is
   beaten back open.
5. **Supply = food; capture yields the depot.** A captured bunker yields
   its leftover supply depot to the taker.
6. **Starvation clocks.** Unfed 24h → starvation/malnutrition losses +
   morale collapse, and a starved garrison may TURN (surrender — fight
   for the besieger). Unfed 48h → desertion: whoever is left abandons
   the bunker and goes mercenary.

## What phase 1 already had (the ground we build on)

`war/beachheads.ts` at `cd6d4de`: bunkers with controller / garrison /
§4A conversion; verbs garrison / assault / relieve / withdraw (disband,
`b57628b`); conversions tick on `advanceBeachhead`; the wide view
(`BeachheadView`) with sector legibility. NOT present: bunker size or
capacity (Q1 was an open seam — the Oct 22 ruling closes it), transit
(garrison orders landed instantly — the Oct 19 travel law was unbuilt),
supply/depot/morale, emplaced kit (Oct 21 ruling, still unbuilt), and
any read discipline — the wide view rendered exact per-type counts and
headcount strength dots for EVERY holder's garrison, which ruling 1
forbids.

## Slice plan

### Slice 1 — Capacity by size + the satellite read (rulings 1 + 2)

**Size.** Each bunker carries a `size`: `"outpost" | "bastion" | "fortress"`
(small → large). Size is DERIVED, deterministically, from the bunker's
depth band (the Oct 21 ranked-bunkers law: the shell is the toughest)
plus the layout hash, so every client and the server agree and old saves
backfill identically:

- shore (the shell): fortress or bastion,
- mid: bastion or outpost,
- rear: outpost or bastion (rear strongpoints exist, shore never small).

`bunkerSize(b)` reads the stored field, deriving on the fly when absent
(pre-slice saves); layout generation and `ensureBeachheads` stamp it.

**Capacity.** `BEACHHEAD_CONFIG.capacityBySize` — provisional calibration:
outpost **12**, bastion **24**, fortress **48** troops (headcount). The
verbs enforce it against the force that will live inside:

- garrison (empty position): the drawn force must fit;
- garrison (reinforce own / re-enter / restock / reinforce crew): the
  MERGED force must fit;
- relieve: the relief force must fit;
- assault is NOT capped (a strike force doesn't live in the bunker; its
  survivors become the conversion crew — if survivors exceed capacity
  the excess marches home at the moment the bunker goes solid; see the
  advance tick).

Refusals are one plain line naming the bunker's size, its capacity, and
the number the order would put inside (Button-Is-Always-There: the order
buttons stay; the refusal explains). **Grandfathering:** a garrison
already over capacity when the law lands (phase-1 saves) keeps its
ground — it may be relieved by a force that fits and may shrink, but no
order may grow it further.

**The satellite read.** `satelliteReadBunker(bh, b, viewer)` and
`satelliteReadBeachhead(bh, viewer)` in `war/beachheads.ts` are THE
contract — the only bunker surface a view may render for another
holder's ground:

- ALWAYS visible (it is satellite truth): position, sector, depth,
  **size + capacity (plainly)**, view state (empty / held / converting /
  contested), the holder's identity (presence — name, banner, color),
  conversion progress (work seen from orbit is not a count), and
  **outside defenses**: the bunker's emplaced-kit list.
- NEVER for another holder's force: headcount, per-type counts, force
  power, or anything derived from them. Not in the read object at all —
  the fields do not exist, so no view can leak them. This holds mid-
  assault and mid-conversion (defenderForce and crew alike).
- The viewer's OWN forces read in full (`ownForce` counts + power):
  a commander knows his own garrisons; the blindness is about the
  other side's.

**Emplaced kit seam.** Ruling 1's "outside defenses" needs a thing to
show. The Oct 21 emplaced-kit ruling (tripod plasma gun; kit changes
hands with the bunker) is unbuilt and its sourcing/haul/emplace-time
questions are still open, so slice 1 lays the DATA seam only:
`Bunker.emplaced?: EmplacedKit[]` (`{ kind, name }`), empty everywhere
until the kit build lands, surfaced by the satellite read and the
bunker sheet as the defenses line. No verbs, no economy — the hook
waits, the same pattern as ControllerRef's presence fields.

**UI.** `BeachheadView` consumes the read for everything it draws about
a bunker: the sheet shows size + capacity plainly on every bunker
("Fortress bunker — holds 48"), own forces in full with an inside-count
("17 / 24 inside"), other holders' forces as held-by + defenses with NO
counts, and the high-zoom strength dot-count only over the viewer's own
garrisons. Sector splits keep counting BUNKERS by holder (occupancy
bookkeeping — sector legibility law), never troops.

### Slice 2 — Columns: transit visibility + the siege-range toll (ruling 3)

**The column.** Garrison-family orders no longer land instantly. The
force is drawn from the home roster at order time (real bodies, gone
from home — the dedication is unchanged) and becomes a
`BeachheadColumn` on the beachhead:

```
{ id, owner, parts, toBunkerId, intent, fromX, fromY,
  departAt, arriveAt, state: "marching" }
```

`intent` records which garrison path it fulfills on arrival: `occupy`
(empty position), `reinforce` (own garrison), `reenter` (defender into
own conversion), `restock` (defenderForce merge), `crew` (taker's crew
merge). Assault / relieve / withdraw keep phase-1 timing this slice
(recorded seam — assault travel is a later question, NOT silently
assumed).

**Origin + travel time.** A column marches from the owner's nearest
held bunker on this beachhead (his line feeds it), else from the rear
staging edge (the destination's x, y = 1.08 — off the field's rear).
Travel time = XY distance × `BEACHHEAD_CONFIG.columnMsPerUnit`
(provisional: 300 000 ms per 1.0 of normalized field distance, floor
30 s) — distance is the clock, the Oct 19 law.

**Arrival** resolves on the `advanceBeachhead` tick, in order:

1. **The siege-range toll (ruling 3).** If the destination stands
   within `siegeRange` (provisional 0.18 normalized units) of an
   enemy-held bunker whose garrison fields thunder (siege), the column
   takes `siegeEntryTollFrac` (provisional 0.15) casualties "as it
   enters" — deterministic `tollForce`, event noted. Its OWN side's
   siege never tolls it; an empty or converting neighbor doesn't fire.
2. **The ground may have changed.** If the destination no longer admits
   the column's intent (taken by an enemy, an enemy conversion running,
   a third party inside), the survivors **turn back**: bodies return to
   the home roster, event noted. No column ever fights on arrival —
   arrival is a garrison act, not an assault.
3. **Capacity re-checked** (slice 1 law): what fits, enters; the excess
   turns back home. Then the intent applies through the same merge
   paths the instant verb used.

**Visibility.** Columns are movement, and movement is satellite truth:
`satelliteReadBeachhead` carries every marching column (owner identity,
destination bunker, depart/arrive times, interpolated position) — but
NEVER a column's troop counts for another holder (ruling 1's blindness
covers forces in transit exactly as it covers forces dug in; the owner
reads his own column's counts in full). The wide view draws marching
columns as moving markers on the field and lists inbound columns in
the destination bunker's sheet ("relief inbound — about 4 min out",
counts only for your own).

**Attacking a column** (ruling 3's other half) is specified, not built,
this slice — see §"Later slices".

### Slice 3 (SPEC ONLY this run) — Supply, the cut line, starvation, surrender

Precise spec; the build lands in a later slice on this branch or its
successor. Nothing below is built in slices 1–2.

**Depot.** `Bunker.depot` — food units stored at the position
(provisional: 1 unit feeds 1 troop for 6 hours; a full garrison of 24
eats 4/hour). A garrison order may attach food drawn from home supplies
(the column carries it — slice 2's column gains `food`); conversions
stock the depot from the crew's carried food when the bunker goes
solid. **Capture yields the depot (ruling 5):** when a conversion
completes, whatever food the beaten garrison had stored stays in the
bunker and belongs to the taker. The satellite NEVER reads a depot
level; the holder reads his own depots; a besieger reads only that the
line is cut and the clock is running (below).

**The line (ruling 4).** Supply flows over friendly ground. Graph:
nodes = bunkers; two bunkers are linked when their XY distance ≤
`supplyLinkRange` (provisional 0.22 — inside a sector and across its
seams). A controller's SUPPLY SOURCES are (a) the rear staging edge —
any of his bunkers in the rearmost depth band counts as fed from
behind the line, and (b) any forward base he holds on this world. A
held bunker is SUPPLIED when a path of his own held bunkers links it
to a source; otherwise it is CUT OFF. Taking the bunkers behind a
besieged bunker breaks exactly these paths — the ruling's geometry —
and retaking any link re-opens it. Recomputed deterministically on
every advance tick from current control; no stored path state.

**Feeding.** On each tick a supplied garrison eats from its depot;
a cut-off garrison eats from its depot too (stored food is stored
food) — the clock below runs on the DEPOT, not on the path: a cut-off
bunker with a full depot eats for days; a supplied bunker still needs
its depot stocked (the path is what lets resupply columns matter —
feeding runs are garrison-intent columns carrying food; a supplied
bunker's depot refills from the path at `depotRefillPerHour` up to
`depotCapBySize` — provisional caps: outpost 48, bastion 96, fortress
192 units). Unfed time accrues only while depot = 0 AND bodies are
inside: `Bunker.unfedSince` (stamped when the depot empties, cleared
the moment food arrives).

**The clocks (rulings 5 + 6).** Deterministic, no rolls:

- **24h unfed — malnutrition:** the garrison starts dropping:
  `starveTollFracPerDay` (provisional 0.10 of current bodies per 24h,
  booked pro-rata per tick, at least 1/day while bodies remain).
  Morale (holder-only read, `garrisonMorale` 0–100, starts 100)
  falls `moraleLossPerUnfedDay` (provisional 35/day) while unfed and
  recovers 10/day while fed.
- **Surrender (ruling 5's TURN):** when morale reaches 0 at or after
  24h unfed, the garrison TURNS: its owner becomes the besieger — the
  enemy controller whose held bunkers form the cut (if several, the
  one holding the most bunkers adjacent to the victim; ties break by
  controller id for determinism) — and it fights for him from that
  tick (it is his garrison: reinforced, relieved, and fed by his line
  if his path reaches it; if not, its own clock keeps running under
  new management). If NO enemy holds the cut (the line broke by
  abandonment, not siege), a zero-morale garrison does not turn — it
  deserts on the 48h clock instead. The turn is an event in the log
  and the Books-facing beachhead event feed; the satellite shows the
  holder change (presence is public) but never the reason's numbers.
- **48h unfed — desertion (ruling 6):** if the garrison has not
  turned, whoever is left DESERTS: the force dissolves out of the
  bunker, the bunker stands empty (controller cleared, depot lost),
  and the deserters leave the war economy as mercenaries (a future
  mercenary pool hooks here — out of scope; the bodies do not return
  to any roster: desertion is a loss, not a recall).

**Reads.** Owner: depot, unfed clock, morale, supplied/cut state per
bunker. Besieger (any non-holder): cut state + "unfed since" only when
his own held ground forms the cut. Satellite: none of it.

### Later slices (named, not built)

- **Attacking a column (ruling 3, second half).** Open questions for
  the owner or a later spec: who may strike a marching column (a
  garrison sallying? a strike force from home, itself a column?), the
  strike's own travel, and whether the battle resolves by the assault
  seam or a real Battle entity. Do not invent.
- **Emplaced kit build** (Oct 21 ruling): sourcing, hauling (columns
  carry kit?), emplace time vs the §4A conversion clock, kit in the
  assault math. Slice 1 lays only the data/read seam.
- **Assault/relieve travel:** whether strike forces and reliefs also
  march as columns (consistency argues yes; phase-1 timing kept until
  ruled/specced).
- **FOB/beachhead formal win-loss** (§8 Q12) and breakthrough/raze
  (Oct 21) remain their own builds.

## Proof log

- **Slice 1 (ENGINE)** — built + gated on `beachhead-build`: size
  derivation in depth bands (shore never outpost), `capacityBySize`
  12/24/48 enforced on every garrison-family path with grandfathering,
  assault crew capped at conversion start (overflow marches home, the
  advance tick stays pure), the emplaced-kit data seam, and the
  satellite read (non-viewer reads carry no counts anywhere — proven by
  deep key/number scans against the seeded 13-troop Chorus garrison).
  Gates: typecheck diagnostic set identical to the `cd6d4de` baseline
  (142, modulo line shifts); beachheads + slice-1 + i18n suites green
  (66 tests); full suite 2471 pass with the failing set exactly the
  known 11. UI consumption of the read lands with the UI slice — its
  390×844 driven proof goes here when it lands.
- **Slice 1 (UI)** — built + gated on `beachhead-build`: `BeachheadView`
  consumes `satelliteReadBeachhead` for every force decision — the sheet
  shows size + capacity on every bunker, own forces in full with an
  "{n} / {cap} inside" line, other holders as held-by + outside
  defenses with NO counts; the canvas headcount renders only for the
  viewer's own forces; sector leaders stay power-ranked for the
  viewer's own side and go largest-size-then-lowest-id for every other
  holder. 11 new i18n keys × 5 catalogues, guard green. Driven proof
  (`flow-check/beachhead-slice1-check.mjs`, 390×844, fresh account,
  20 troops mustered): 6/7 legs PASS — the Chorus sheet reads
  "Bastion bunker — holds 24 / Held by The Chorus (…) — garrison
  strength unknown to satellites. / Outside defenses: none visible"
  with none of the seeded 6/3/2/2 counts nor a 13 figure; the own
  garrison sheet reads its troop line + "2 / 48 inside"; 0 JS
  exceptions. The over-capacity leg FAILS on the LINE, not the law:
  a UI-verified 14-order into a 12-cap outpost changed nothing
  (server refused — a legal 12-order then landed in the same panel,
  "12 / 12 inside"), but the refusal text never rendered: the
  full-screen beachhead branch in `play.tsx` renders no toast
  element (the toast div exists only in the AppShell branch), so
  `act()` flashes refusals into a void on this page. Pre-existing
  shell gap, outside the slice's file scope — flagged for a ruling.
  **Resolution (coordinator's call, same run):** the refusal surface IS
  the slice's own law made visible, so the gap was fixed in-slice —
  commit `069cc15` adds the toast as a true sibling overlay in
  `play.tsx`, gated to the two full-screen tabs (`circuit`,
  `beachhead`); the shell tabs' in-fragment toast is untouched. The
  slice-1 probe now runs **7/7 PASS**: leg 3.1 renders "That outpost
  bunker holds 12 — this order would put 14 inside." in the page.
  Note the gap also hid CIRCUIT-page action feedback; the same line
  cures it. Suite still 2471 pass / exactly the known 11; typecheck
  guard OK.
  Gates: full suite TZ=UTC 2471 pass / failing set exactly the known
  11; typecheck 156 normalized lines, no diagnostics in touched files.
  Coordinator's notes on the engine slice: (a) capacity is enforced per
  inside-force — in a contested bunker the crew and the defenderForce
  are each capped at the bunker's capacity independently, so a
  contested bunker can transiently hold up to 2× capacity across both
  forces (spec-literal reading of "the force that will live inside";
  flagged for the owner's eye, not silently "fixed"). (b) Three seeded
  Chorus pickets derive as outposts (cap 12) while holding the standard
  13-troop phase-1 seed — seeds are not verbs, so they stand as
  grandfathered over-capacity garrisons under the same law a player's
  phase-1 garrisons get.
- **Slice 2 (ENGINE)** — built + gated on `beachhead-build`: garrison-family
  orders are LAUNCHES, not landings — `garrisonBunker` keeps its exact
  phase-1/slice-1 validations and capacity-at-launch refusals, draws the
  force as before, and pushes a `BeachheadColumn` (intent captured from
  the same branch: occupy / reinforce / reenter / restock / crew).
  Origin = the owner's nearest held bunker excluding the destination
  (garrisons only — a held conversion does not feed the line), else the
  rear staging point (destination.x, 1.08); travel = distance ×
  `columnMsPerUnit` 300 000 floored at `columnMinMs` 30 000; the launch
  note reads "Column marching to {bunkerId} — about {N} min on the
  road." Arrivals resolve in `advanceBeachhead` in departAt order
  BEFORE conversion ticks (a re-entry arriving this tick pauses the
  clock this tick): (a) the siege toll — any OTHER bunker within
  `siegeRange` 0.18, enemy-held with thunder > 0, takes
  `siegeEntryTollFrac` 0.15 via tollForce, one toll however many guns
  bear, `column-tolled` event with the loss in the note; (b) the intent
  ladder — merge into the owner's own seat at the destination (garrison
  / crew / defenderForce), else become the defenderForce of a running
  conversion the owner defends, else occupy a truly empty bunker, else
  TURN BACK; (c) capacity at arrival per seat via splitForceAt — what
  fits enters, the excess (or the whole turned-back force) rides the
  event home as `returnedForce`. The engine wrapper returns an event's
  force to the home roster ONLY when its owner is the state's own
  colony (sameController against the API-shaped ref); foreign returns
  are logged only — the documented seam. `satelliteReadBeachhead` now
  returns `{ bunkers, columns }`: every column's movement is public
  (owner copy, destination, endpoints, depart/arrive), counts only in
  the owner's own `ownForce`. Assault / relieve / withdraw keep
  phase-1 timing, untouched. Gates: beachhead suites 79 green (the
  garrison-path tests in both older files rewritten to launch → march
  → arrival; capacity REFUSALS unchanged, at launch); full suite
  TZ=UTC 2494 pass with the failing set exactly the known 11;
  typecheck guard OK (137 baselined, 0 new; raw normalized error set
  identical to baseline, none in touched files). Interpretation calls:
  (1) the satellite read's shape change required a one-line adaptation
  in `BeachheadView` (`.bunkers`) — the columns' UI rendering is the
  UI slice's work, as with slice 1; (2) ladder step (i) reads the
  owner's seats generically, not intent-bound, so a crew column
  arriving after its conversion went solid merges into the garrison
  it became rather than turning back from its own ground; (3) the
  siege-toll wipe branch: at the shipped 0.15, tollForce's per-part
  rounding can never reduce a positive force to zero (a part of ≤3
  loses nobody), so the branch is defensive for harder calibrations
  and is proven in tests by driving the toll at frac 1; (4) the
  slice-1 crew-capacity test now clears the approach guns in setup —
  its destination sits inside Chorus siege range, and the arriving
  crew column is correctly tolled there (15% of 10 = 2 lost) when the
  guns stand; toll math itself is pinned in the slice-2 suite.
- **Slice 2 (UI)** — built + gated on `beachhead-build`: the wide view
  now renders marching columns the way the satellite law demands —
  movement public, counts private. The canvas painter interpolates
  each column in `satelliteReadBeachhead`'s `columns` from
  (fromX, fromY) → (toX, toY) by clamp((now − departAt)/(arriveAt −
  departAt), 0..1) and draws a convoy diamond (~11px glyph over a
  halo dot, elongated toward the destination, with a short direction
  tick) in the owner's holder color — the bunkers' one color logic,
  factored into `colorForOwner` (mine emerald, Chorus rose, others
  per-holder). A thin line back along the route is drawn for the
  viewer's OWN columns only; no other holder's road is ever traced
  and no column count is ever painted. The bunker sheet lists every
  inbound column for the selected bunker — "{owner} column inbound —
  about {n} min out" (n = ceil of remaining minutes, min 1) — with
  the troop line appended only when the read carries the viewer's
  own `ownForce` for that column. An empty bunker with a column
  inbound still reads empty: the inbound line carries the news, the
  status line never fakes "held". 2 new i18n keys
  (`beachhead.columnInbound`, `beachhead.columnInboundOwn`) × 5
  catalogues, tokens matching en, guard green. Driven proof
  (`flow-check/beachhead-slice2-check.mjs`, 390×844, fresh account,
  20 troops mustered, rear-first tap-scan): **6/6 legs PASS** — an
  empty rear Bastion (holds 24) took a real 2-bulwark garrison order
  through the orders UI; immediately after, the sheet still read
  "Empty. Whoever moves troops in, holds it." (no Held-by, no
  inside-count) and showed "BhCrew Cradle column inbound — about
  1 min out — 2 bulwark"; a panel text scan found exactly one inbound
  line and it alone carried counts, with none of the seeded Chorus
  6/3/2/2 figures anywhere in the panel; polling the sheet through
  the game's own refresh, the column arrived after a measured
  **53.3s** march wait (rear staging → rear bunker, ≈0.18 field
  units at the shipped 300 000 ms/unit) and the sheet then read the
  garrison + "2 / 24 inside" with the inbound line gone; 0 JS
  exceptions. (First probe run failed leg 1.2 on the PROBE's own
  predicate — it demanded the literal "rear Bastion" while the
  panel's concatenated text reads "· rear—✕Bastion"; the predicate
  was loosened to the header's depth token and the run went green —
  probe defect, not product.) Gates: full suite TZ=UTC 2494 pass
  with the failing set exactly the known 11; typecheck guard OK
  (137 baselined, 0 new, none in touched files); i18n guard green
  (11 tests).
