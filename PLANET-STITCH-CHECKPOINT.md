# PLANET STITCH — CHECKPOINT

Crew: planet-stitch · branch `planet-stitch` from wave-line 5dfd9c8 ·
worktree ~/workspace/planet-stitch-wt · bind 127.0.0.150 · CDP 9780 ·
DOES NOT POUR (coordinator merges + pours).

## THE ORDER (Hans, Nov 20 2026 ~20:14 EST)

"Go ahead and start stitching the whole planet together." Serving the
FREE-TRAVEL LAW (Nov 20): machines drive and fly ALL OVER THE PLANET,
no doors on machines; done looks like: board the command ship at your
colony, fly to another colony many sections away, ONE continuous trip,
no page change. The machines wave (live 5dfd9c8) made travel continuous
INSIDE one ground scene (longest proven run 268 m) and named the seam
this wave closes.

## PHASE 0 — SURVEY: THE MODEL AS FOUND

1. **The planet already exists as data.** `game/world-grid.ts`: a
   section is 1 mile × 1 mile = **SECTION_M 1609.34 m**; the working
   track world is a **128 × 128 section torus** (~206 km around, both
   axes wrap — NO WALLS / WORLD WRAP, Nov 10 2026). Sections address as
   `sec:<col>x<row>`, carry lat/lon centres, and every distance is the
   shortest way around. `worldRimBounds(anchor, size)` gives the wrap
   box in metres from any anchor section's centre; `wrapCoord` keeps
   in-range values bit-exact.
2. **Movement already roams the whole torus.** Since OPEN BORDERS
   (Nov 9) + THE WRAP (Nov 10), `ground-model.ts` `clampToField` WRAPS
   bodies into the world box (~±103 km) instead of clamping at the
   520 × 320 m tile. Boots, buggy, ship, squads all step in ONE scene
   frame: metres east/north of the scene's origin. GroundView wraps
   with `DEFAULT_ROAM_BOUNDS` (anchor = centre section 64,64) — the
   frame is shared; only the WINDOW differs per anchor, and for any
   position within a few km of origin both windows are the identity.
3. **But the scene's CONTENT is one beachhead at origin, forever.**
   `GroundView` builds ONE `GroundScene` per entry
   (`buildGroundScene(beachhead, …)`, sceneRef, ~line 4378): the
   beachhead's bunkers + emplaced kit + its command center (door at
   z = +125) + rocks hashed off the beachhead id, all inside the
   520 × 320 tile. Roam 3 sections east and the world is empty rolling
   ground — no other colony ever stands anywhere, and the section you
   stand in is never computed or shown.
4. **Terrain height is already planet-continuous.**
   `ground-height.ts`: `groundHeightAt(beachheadId, x, z)` = seeded
   value-noise undulation (±0.75 m, world lattice — defined at ANY
   x/z) + five hills seeded per beachhead id INSIDE its tile. The
   judge (`groundHeightFn(beachhead.id)`) and the roam sampler
   (a 544 × 344 m window that re-bakes around the body) both read it
   at any range. The floor texture tiles every 24 m planet-wide.
5. **Colonies know where they stand.** A colony's home section:
   `homeSectionOf(state)` (game/hive-relocation.ts) — the
   `worldMap.homeSection` stamp when present, else derived from its
   globe position (`sectionOfPosition`). The **world census**
   (`game/census.ts`, built server-side from ALL saves on the world)
   carries every colony's `position {lat, lon}`, public defense
   summary (fielded turrets by kind, bunkersHeld, bunker kit by
   kind), defense level, race, showcase. `api.ts`
   `censusPlacedColonies(st)` already turns it into placed colonies
   (id, name, section, own/allied) for the placement verbs — but NO
   client-facing read hands the ground the world's colonies today.
6. **Machines already persist in scene coordinates.**
   `vehicle-persistence.ts`: records are `{groundId, x, z, heading,
   hull, …}` on GameState, synced by one server verb, sanitized by
   WRAPPING into the world box (a machine parked two sections out
   stays two sections out — Nov 9/10 fixes). On the home ground
   (groundId `bh-home`) a record restores exactly where she was left,
   at any range the sanitizer accepts (~±104 km). The frame the home
   scene already uses IS the frame the stitch needs — no migration.
7. **Presence already resumes boots where they stood.**
   HomeGroundPage passes `resumePose` from `state.presence.stand`
   when the stand's groundId is `bh-home` — the whole planet scene is
   the one ground, so a stand 3 sections east resumes 3 sections
   east. GO THERE proved the pattern on sub-colony sections.
8. **The scene's box list is a live, shared read.** `scene.boxes` is
   read fresh every frame by movement (stepBody/stepBuggy/stepShip),
   the fight (stepFight, LOS), BOTH renderers (GPU:
   `gpuNow.setBoxes(scene.boxes…)` per frame; classic: iterated per
   frame), and there is already a mid-session mutation pattern
   (wreck splice/push ~line 4479; pack-turret sync). Adding/removing
   boxes mid-session is an established, safe operation.
9. **The door is the home scene's door, and stays so.** Exit
   completes only at the player's own command-center door (DOOR_Z
   125, DOOR_RANGE_M 7, guide + dinger keyed to `scene.door`). Foreign
   command centers join as buildings (collision + render); their
   doors are NOT exits — NO DEATH-DODGE keeps exactly one exit.
10. **Speeds make the proof honest.** Ship top speed 42 m/s
    (SHIP_TOP_SPEED_MS) → a 3-section flight (4,828 m) is ~2–3 min
    of real drive. Buggy 16 m/s → ground legs stay short in proofs.

## THE DESIGN

**Planet frame.** Origin = the player's home section centre (the home
scene's existing origin — zero save migration). +x east (+col),
+z north (−row), metres. Pure module `game/ground/planet-frame.ts`:
`sectionAtPoint(anchor, x, z, size)` (the section a point stands in,
wrapped) and `sectionCentreOffsetM(anchor, section, size)` (the
section centre's position in the frame, by SHORTEST wrapped delta —
a colony across the wrap seam stands at its near representative).

**Streaming.** GroundView gains an optional `planetStitch` prop
(anchor section + colony list), passed ONLY by HomeGroundPage. Each
frame the loop resolves the hero's current section (cheap floor
math); when it CHANGES, the stitch reconciles `scene.boxes`: boxes
with ids prefixed `stitch:` are removed, and every colony standing
within ring ≤ 1 of the current section (3 × 3 sections — a colony's
field is 520 m wide, its centre at most ~2.4 km away) is built and
merged. The player's own colony is skipped (the home scene IS its
ground, at origin, from its real record). Rebuild only on section
change — no per-frame cost, no seam freeze (a build is ~15–45 boxes
of pure math, sub-millisecond).

**Foreign grounds.** `game/ground/planet-stitch.ts` synthesizes a
Beachhead record for a foreign colony from the census-grade read:
bunkers = its public bunkersHeld count (floored at a 5-plot home line,
capped at 15), placed deterministically (the home-plot pattern first,
then hash-scattered like demoBunkers), controller = the colony (so
`holderOf` + the diplomacy resolver paint mine/aligned/enemy/neutral
faces truthfully), emplaced kit distributed from its public bunkerKit
kinds. `buildGroundScene` then builds it exactly like any ground —
command center, rocks hashed off its id, kit on corners — and the
boxes are offset by the section-centre delta and id-prefixed
`stitch:<colonyId>:`. This is the game's own representative-ground
convention (demoBunkers: "a representative ground, reported as
such") fed with the colony's REAL public counts — never invented
strength: counts cross, positions are representative.

**The server read.** One new verb in api.ts, `groundColoniesFn`
(the censusPlacedColonies pattern): token → the caller's world
census → `GroundColonyRead[]` { id, ownerName, section, race, own,
allied, bunkersHeld, bunkerKit, fieldedTurrets, defenseLevel }.
HomeGroundPage fetches it on mount (fire-and-forget like the belt
ledger read beside it) and passes it down. A failed fetch = today's
game exactly (empty stitch, no error surface).

**Machines in planet coordinates.** No change to the record shape —
it already stores planet-frame positions on `bh-home`. Leaving the
ship at a neighbour's section, exiting, and re-entering restores her
there (the sanitizer wraps, never teleports). What the stitch adds:
she now STANDS IN A PLACE — the neighbour's buildings around her —
and the streamed scene includes the ground she was left on whenever
the hero comes within a section of it.

**Waypoints / autopilot.** Unchanged code, wider world: waypoints
are planet-frame already; autopilot steers in planet coords and now
meets streamed collision as it crosses. Within-section behaviour is
byte-identical (no boxes stream while the section doesn't change).

**Radar across lines.** The radar's own marks/machines plot by
wrapped distance already (world-grid's wrapped reads). Stitched
bunkers join `scene.boxes`, so every box-driven radar/structure read
sees them with holder colours (RADAR COLOR LAW rides holderOf).

**The section readout.** The ground gains a small HUD chip (and the
`__ground` probe gains `section` + `planet` reads): current section
address + the name of the colony holding it when one stands there —
wayfinding under the Findability Law, and the proof's per-section
readout. i18n keys `stitch.*` in all five catalogues, lockstep.

**Terrain choice (named).** Height truth is NOT re-keyed per section
this wave: the planet keeps ONE skin — the home ground's undulation
rolls continuously under every section (it is already defined and
judged planet-wide), and colony fields differ by their buildings,
kit and rock scatter. Per-section hill sets would have to be mirrored
in the GPU floor shader's GLSL floor math to stay one truth; that
mirror is a named follow-on, not a silent gap.

**The planet's edge.** There is none: the frame wraps by
world-grid's torus (movement already wraps; `sectionAtPoint` wraps;
a colony across the seam streams at its near representative).

## HONEST TARGET FOR THIS WAVE

Continuous travel across section boundaries on the home/planet
ground, in one seat, no page change: board at your colony, cross at
least 3 section boundaries, arrive at another colony's ground
standing in the world from its census record (buildings, kit,
command center, its rocks), with your machines persisting in planet
coordinates (leave her there → exit → return → she stands there).
Plus: your own sub-colony husks are NOT separately modelled (they
are not census colonies; a claimed husk's section gets the same
treatment the day the census carries it — named, not hidden).

**Beyond this wave, said plainly:** live same-scene presence of
another ONLINE player (their hero body moving on your ground) does
NOT exist and is not built here — colonies stand from their records;
their commanders do not walk beside you. Cross-world (other servers')
colonies likewise stay globe/probe business. War beachhead and site
ground PAGES keep their own local scenes (this wave stitches the
home/planet ground — the ground you live on).

## BUILD ORDER

1. `planet-frame.ts` + tests (pure section math).
2. `planet-stitch.ts` + tests (foreign record synthesis + box merge).
3. `groundColoniesFn` in api.ts (census pattern).
4. HomeGroundPage: fetch + `holderRelationOf` (mirrors BeachheadView)
   + pass `planetStitch` to GroundView.
5. GroundView: stitch reconcile in the frame loop, probe extension,
   HUD section chip.
6. Gates: typecheck GUARD OK · suite ZERO NEW (name-diff vs
   ~/workspace/tools/logs/fails-9c2866a.txt).
7. Proof drive (flow-check/planet-stitch-drive.mjs + seed): retvet +
   a seeded neighbour colony exactly 3 sections east; the defining
   flight; persistence round-trip read from the save file itself;
   390×844 + 720×1640 + dials 0.3 legs; vehicles-drive home leg as
   regression (VEH_LEGS=A).

## LOG

- Phase 0 survey + design committed (a399fee).
- `planet-frame.ts` + `planet-stitch.ts` built and unit-green
  (21 tests): section math (wrap-correct, seam colonies at near
  representatives), foreign record synthesis (five home plots +
  public kit dealt two-per-plot + fielded line, deterministic),
  stream selection (ring 1, own excluded). Committed 83b3a85.
- `groundColoniesFn` (api.ts) built on the censusPlacedColonies
  pattern: own colony reads its STAMPED section (homeSectionOf),
  others derive from census positions; allied from the caller's
  alliance roster; carries bunkersHeld/bunkerKit/fieldedTurrets/
  defenseLevel. Exported beside beltLedgerFn.
- HomeGroundPage: fetches the read on mount (fire-and-forget; a
  failed fetch = the pre-stitch game), passes `holderRelationOf`
  (mirrors BeachheadView — the home ground previously passed none,
  so foreign holders now paint by the stance book here too) and
  `planetStitch { anchorSection: homeSectionOf(state), colonies,
  worldId }`.
- GroundView: `planetStitch` prop; `stitchPropsRef` (vehPropsRef
  pattern); `stitchReconcile()` at the head of every frame —
  resolves the hero's section from pose, publishes the section chip
  on change (fbDoorName discipline), and on section change swaps
  the `stitch:` boxes in scene.boxes for the new ring's colonies.
  Probe gains `planet()` (anchor/section/holder/streamed/box count;
  seat() untouched). HUD gains the section chip
  (data-testid=ground-section-chip, top-right column, 11px).
  i18n `stitch.section` in en/es/fa/pt-BR/ru, lockstep.
- Gates so far: unit tests green (incl. i18n-completeness);
  **typecheck GUARD OK** (78 = baseline, 0 undefined). One lesson
  banked: new test files must use `test` (not `it`) and avoid
  undeclared matchers (toContainEqual/toBeLessThanOrEqual) — the
  guard counts diagnostics per CODE across the whole tree, so new
  test debt fails it even in brand-new files.
- WAYPOINT RANGE (found in build, fixed same wave): the waypoint
  book was FIELD-clamped end to end (sanitize ±520/±320, addWaypoint
  ±FIELD, typed-coords door clamped through the beachhead scale
  fiction) — a mark at a neighbour's section could not exist, so
  Hans's autopilot-by-waypoint ruling stopped at the field edge.
  Now: `WaypointSpan` threads through waypoints.ts (FIELD default
  everywhere; WORLD = the torus period for the home book) —
  sanitizeWaypointBook/State, addWaypoint, remove/clear/rename/
  setActive/judgeWaypointArrival, waypointBookFor — and through
  every caller that serves the home book: GroundView (book init/
  sync, add, judge, panel handlers), api.ts waypointsSyncFn (span
  by groundId === HOME_GROUND_ID), rally-muster's option read.
  The nav panel on a stitched ground speaks PLANET metres
  (planetFrame prop): coords read E/N of the home section centre,
  typed coords land anywhere on the torus (scenePointFromPlanet
  Coords, wrapped), courses read true (courseDirect, wrap-aware).
  GroundView's cockpit course for waypoints + the designation
  inversion follow the same dialect under stitch. Unit-pinned:
  planet mark survives WORLD sanitize at 4828, clamps to 520 at
  FIELD; coords helpers incl. rim wrap. Gates after this wave:
  typecheck GUARD OK; targeted tests 42/42.
- Suite gate on the stitch core (before the waypoint wave): 21
  fails, name-diff vs fails-9c2866a.txt = ZERO new. Re-run after
  the waypoint wave: 27 fails, name-diff vs baseline STILL ZERO
  new — the +6 are password-reset mail tests that flip under
  full-suite load (pass in isolation 16/17, the 1 fail being the
  known baseline one). Field-logged with a suggested change.
- SPEED LAW ALIGNED (Hans, Nov 20 22:35 EST: vehicle base speeds
  are LAW — command ship 300 mph base, buggy 80 mph base, bonuses
  stack on top): this branch carried 42 m/s / 16 m/s. Aligned at
  the single-source constants: SHIP_TOP_SPEED_MS 42 → 134.112
  (300 mph), BUGGY_TOP_SPEED_MS 16 → 35.7632 (80 mph). Every
  consumer already stacks multiplicatively on the base (pilot
  speed ×1.00–1.18, hull/plating factors, seat multipliers), and
  recovery's CARRIER_SPEED_MPS derives from the ship constant, so
  the law propagates from the two definitions. One test re-paced
  (vehicles wrap test: its 10 s drive was budgeted at the old
  pace; now 5 s, same geometry intent). Affected suites: 130
  tests, all green after the re-pace. NEW TRAVEL TIMES at base:
  one section ≈ 12 s by ship / ≈ 45 s by buggy; the drive's
  4,828 m home→neighbour leg ≈ 36 s of cruise in sim time (the
  rig's wall clock stays dilated, but ~3.2× shorter than at 42).
  WATCH ITEM for the verification drive: the AP's approach bands
  (throttle steps at 400/150/60 m, arrival radius 25 m) were
  tuned at 42 m/s — at 134 m/s the approach is ~3 s of glide;
  if she overshoots the mark the bands need speed-scaling, which
  the drive will show plainly (landing distance is asserted).
- COORDINATOR NOTE (Nov 20 21:50 EST): Hans cut the GPU pixel
  ceiling 1.4M → 0.5M on wave-line (gpu-cap ladder top 500_000,
  floor 350_000; GroundView GPU_CAP_PX 500_000), pouring fleet-
  wide tonight. This branch is based on 5dfd9c8 (1.4M) — checked:
  the stitch diff contains ZERO references to the cap (the stitch
  is section/colony math + scene.boxes + the waypoint span; it
  never touches gpu-cap.ts or GPU_CAP_PX), so wave-line's 0.5M
  wins at merge with no conflict expected. Proof drives here run
  on the branch's 1.4M build; post-merge the lower ceiling can
  only raise the rig's frame rate, so the flight budgets in the
  drive stay conservative.
- DRIVE RUN 3 (ef60f1d, ~50 min, 0 JS exceptions) — THE FLIGHT
  IS PROVEN: **P.5 PASS — one seat, no page change, path 4,820 m,
  biggest single-sample jump 43.4 m, sections 116,118 → 117,118 →
  118,118 → 119,118, landed 16.3 m from the neighbour-centre mark,
  318 samples.** P.10 PASS the same way home (path 4,857 m,
  sections reversed exactly, landed 15.9 m). P.4's course line
  reads 91° (courseDirect fix live). P.7 step-out at the
  neighbour PASS. Run-3's P.3/P.6/P.8/P.9 FAILs were the DRIVE's
  own assertion defects, each disproven by the run's own output:
  `holder` is the name STRING (P.8's readout: section 119,118 ·
  holder "Stitchpal Prime" · streamed [stitchpal] · 52 stitch
  boxes — every value correct); P.9 sampled planet() before the
  async census fetch re-landed after reload, and P.10's track
  starting in 119,118 proves presence held at the neighbour.
  Drive assertions fixed (string compare, polls, diagnostics).
  P-door: D1 guide PASS; D2/D3 NOT REACHED — doorLeg's creep
  staging starved at rig walking speed (the door code is
  untouched by this diff and stands proven by the machines
  wave's own drive on this lineage). Q.1 in run 3 failed on a
  transient mark miss after the door leg's leftover state;
  standalone Q (below) passes clean.
- DRIVE Q STANDALONE (ef60f1d): **Q.0/Q.1/Q.2 ALL PASS** —
  720×1640 at dials 0.3, one boundary east and back, one seat
  each way (sections 116,118 → 117,118 → 116,118).
- Final verification run (full P+Q, corrected drive) in flight.
- DRIVE RUN 1 (in flight at this writing): stamp PASS (2e858ca),
  login/entry PASS, planet mark by typed coords PASS — the book
  holds (4828, 0) whole and the course line reads it. Two finds:
  (1) courseDirect's wrappedDeltaM args were inverted (b−a
  semantics) — an east mark bore 271°; fixed + unit-pinned
  (east 90° / north 0° / rim-short-way). (2) P.3 sampled planet()
  = null seconds after entry — the groundColonies fetch is
  fire-and-forget and had not landed (or the prop had not
  flowed); the flight track's section samples will show whether
  the stitch engaged late or never. If it engaged late, the
  honest read: P.3 was a probe-timing miss, and the drive gains
  a wait-for-stitch step before P.3.
- **FINAL VERIFICATION at HEAD 4674e4d (Nov 21, drive-final4):
  THE DEFINING PROOF IS GREEN.** Stamp PASS (4674e4d == HEAD);
  P.1–P.11 ALL PASS — **P.5: one seat, no page change, path
  4,860 m, biggest jump 136.3 m, sections 116,118 → 117,118 →
  118,118 → 119,118, landed 14.8 m from the mark, 114 samples**;
  P.6 arrival (holder Stitchpal Prime, 52 stitch boxes); P.7/P.8
  on foot in the neighbour's section; P.9 persistence (ship
  unmoved at (4843, −0) across reload, re-entry standing in the
  neighbour's section); **P.10 home: path 5,064 m, sections
  exactly reversed, landed 13.5 m**; P.11 out at home. P-door
  D1 PASS (guide lit from 125 m). 0 JS exceptions.
  AUTOPILOT AT 134 m/s — THE WATCH ITEM CLOSED: landings 14.8 m
  (out) / 13.5 m (home) this run, 13.4 / 13.5 the run before —
  inside the 25 m arrival radius and TIGHTER than the 42 m/s
  era (16.3 / 15.9). The 42 m/s approach bands HOLD at the law's
  speed; NO speed-scaling needed.
  Remaining reds, both rig artifacts with the same signature in
  every run: P-door D2/D3 (on-foot approach staging starves at
  dilated rig walking pace — D3's creep covered 63 m and the
  budget died at 51.8 m out; the door code is untouched by this
  diff and stands proven by the machines wave's own drive on
  this lineage) and in-sequence Q.1 (boarding failed after the
  door leg left the hero mid-field; Q STANDALONE at this exact
  product code passed Q.0/Q.1/Q.2 clean — 720×1640, dials 0.3,
  boundary there and back, one seat each way).
  GATES AT FINAL HEAD: src/ is byte-identical from 4763638 to
  4674e4d (only this checkpoint + the drive script changed), so
  the closing gates carry exactly: typecheck GUARD OK (78 =
  baseline, 0 undefined), full suite ZERO NEW vs
  fails-9c2866a.txt (29 fails, all baseline names). READY FOR
  THE COORDINATOR'S MERGE.
- VERIFICATION DRIVE, SECOND ATTEMPT at 01ee7f9 (Nov 21 ~05:47–
  07:13 UTC, FLOW_SKIP_BUILD on the attempt-1 dist): stamp +
  P.1 PASS, then **P.2 ground entry FAILED** (door tapped round
  0, pose never published in 25 s; door gone from the DOM in
  later rounds) and everything cascaded; Q.0 again "page
  wedged". 0 JS exceptions. Save inspected after: presence.stand
  null (not wedged on a ground) — the failure is the page/
  renderer never standing the ground up, on a box that had just
  VM-restarted with other crews' builds running. Diagnosis
  path: STITCH_LEGS=D fast probe (D.1 = the same login+entry)
  on the now-idle box, chaining straight into the full P+Q if
  D.1 stands. Grade so far: NOT REACHED, twice — the stitch
  itself remains unindicted (attempt 1's track is the evidence).
- VERIFICATION DRIVE, FIRST ATTEMPT at 01ee7f9 (Nov 21 ~04:57–
  05:41 UTC): stamp PASS (01ee7f9 == HEAD), P.1–P.4 PASS (home
  reads home; planet mark at +4828 whole, course 91°E). P.5's
  track (66 samples, saved p-flight-track.json) shows a HEALTHY
  continuous flight: path 2,681 m, sections 116,118 → 117,118 →
  118,118 crossed cleanly, cruise alt 60 m, biggest segment
  125.2 m / 1.6 s (dilated rig pace, no teleport) — then the
  probe went dead mid-cruise at x=2,661 (55% of the leg) and
  every later probe read null; Q.0 died on a CDP timeout ("page
  wedged"). The VM itself then restarted (uptime 0 min at
  05:41) — the same box-restart family that ate three pours and
  two typechecks tonight. Verdict: RIG/PAGE DEATH, not a stitch
  failure — she crossed two section lines at the new 134 m/s
  law without a seam. Full P+Q re-run on the fresh box follows
  (dist already built + stamp-verified at HEAD; FLOW_SKIP_BUILD).
- CONTINUATION GATES (Nov 21): typecheck **GUARD OK** at c77cd6d
  (78 = baseline, 0 undefined; first attempt OOM-killed by box
  contention with the pour's own typecheck — re-run solo in a
  clear window). First full-suite run at c77cd6d: 29 fails, TWO
  NEW vs baseline — both in vehicle-loadouts.test.ts "the judges
  read the fit": the tests priced the OLD speed bases as literals
  (16 × 0.84 buggy pace; 42 × 0.88 ship band) while the judges
  themselves read the new constants correctly (received exactly
  35.7632 × 0.84 = 30.041 and 134.112 × 0.88 = 118.019 — the law
  propagates; the pins were stale). Re-paced from the constants
  (4763638); file 34/34 green. Suite + typecheck re-runs follow
  at the new HEAD 4763638.
- CONTINUATION CREW (final phase, Nov 21 ~04:05 UTC): prior run
  closed while holding for the pour; production is LIVE at
  7f11f1d (0.8M cap + clean prologue) — coordinator merges this
  branch. This run: (1) final verification at HEAD c77cd6d —
  full P+Q drive (defining flight out P.5 + home P.10, both
  autopilot legs to typed marks, landing assert ≤32 m) — the
  P.5/P.10 landing distances ARE the 134 m/s autopilot watch-item
  verdict; (2) closing gates: typecheck GUARD OK + suite ZERO
  NEW vs fails-9c2866a.txt; (3) final report. Heavy steps
  staggered behind the coordinator's 7f11f1d pour builds.
- NAMED LIMIT (found in build): the radar DISC's structure marks
  are built from the home beachhead's own bunker list (GroundView
  ~4007) — stitched colonies do not plot on the disc this wave.
  They stand on the ground, in the fight's LOS, and on the section
  chip; disc marks for foreign grounds are a follow-on.
