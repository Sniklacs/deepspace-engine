# SPACE STITCH — checkpoint (branch `space-stitch`, off wave-line 76c84f4)

Crew: space-stitch. Bind 127.0.0.167 / CDP 9797. NO MERGE, NO POUR — coordinator's.

## PHASE 1 — SURVEY (done, Nov 21 2026 evening)

### How space works today (the honest picture)

- **The planet frame is already one continuous space.** The ship flies planet-frame
  x/z (home-anchored, +x east / +z north) over a wrapping world 128 sections ≈
  206 km around (`world-grid.ts`); sections stream (planet stitch, Nov 21). Altitude
  is a separate axis: surface ceiling 120 m, **orbit = altitude ≥ 400 m**
  (`ship-flight.ts` ORBIT_ALTITUDE_M) — an altitude band, not a mode.
- **The belt is NOT in that space.** A belt session (`veh.belt` in GroundView) is a
  separate ledger: its own x/z in the belt's local frame (heart at 0,0, radius
  2,600 m, `space-belts.ts`), advanced by heading×speed while the ship's
  planet-frame position ALSO steps (the render keeps flying over the planet).
  Rocks are never drawn in 3D — the belt's face is the sector-scan plot + the
  belt stand (Window-Law window). The belt frame is a numbers-space the scan reads.
- **Entry is a verb + a timer (THE thing being retired):** the scan's orbit read
  stands the three belts as RIM contacts (`orbitBeltContacts`, bearings
  0°/120°/240°); FLY THERE on one sets `transitRef` = a **300,000 ms (5-minute)
  timer**. While it runs the scan shows an "approach" read of the destination
  field from its heart. On expiry the belt session is created at (0,0). Exit is
  the stand's **Leave button**: instant — syncs rock lives home
  (`beltLivesSyncFn`), unloads the hold if it carries (`beltUnloadFn`), session
  deleted. There is no flying out.
- **The wormhole** (`wormhole.ts` + ledger + api): one per world, deterministic
  cycles. Her outside mouth stands in a belt frame (70% — beltIndex + local x/z)
  or the planet frame (30%). The pocket is a belt-shaped field
  (`pocketField`) entered ONLY by the scan read's ENTER (`runWormholePass`):
  pass-in swaps `veh.belt` to the pocket at her inside mouth; pass-out to a belt
  sets `veh.belt` to that belt at the mouth's local coords; pass-out to the
  planet sets the ship's planet x/z. **This ENTER survives the stitch** (the
  pocket is genuinely another space — the ruling's one exception).
- **The scan** (`ground/sector-scan.ts`): pure contacts per frame. Belt frame =
  the field's rocks (anomalies) + claims; planet frame = berthed visiting hulls
  (own account only, `berthedShipContacts` — with a cloak filter for foreign
  readers that nothing foreign yet feeds) + orbit rim belts (in orbit only) +
  the wormhole contact in whichever frame her mouth stands (Gravimetrics ≥3 +
  Engineer ≥3 legs). Reach is trained: SCAN_RANGE_TABLE (belt ≤2,600 m,
  planet ≤2,414 m at L5).
- **Autopilot** (`ground/autopilot.ts`): judges hand back stick inputs.
  Ship AP cruises at 60 m and LANDS at a planet waypoint; `beltApproachDrive`
  flies belt-local targets at a held altitude; FLY THERE (`scanFlyThere`)
  routes: rim belt → transit; belt anomaly → belt approach; ship/wormhole in
  planet frame → planet AP. Any stick input cancels.
- **Cross-world travel** is the raid wire + the piloted ship jump
  (`ship-jump.ts`, the belt stand's "Jump — pilot her yourself" doors):
  server-to-server POST, berth at your own colony on the other world.
  **Not touched by this build** — planets on other servers keep it running
  invisibly under the flight (the Room Doctrine's one server seam).
- **Persistence patterns to reuse:** world files via store.ts
  (`loadWorldBelts`/`transactWorldBelts` — Postgres singleton + fs fallback);
  server fns in `game/api.ts` imported directly by GroundView with the colony
  `beltToken`; GroundView flushes (machines / presence / pilot XP) ride a
  4 Hz beat inside the frame loop.
- **Ship classes** (ship-mass.ts): scout 40 / herald 90 / frigate 120 /
  vanguard 180 / bulwark 260 / fatcat 320.

### Surfaces the stitch touches (Surface Coverage Law)

1. GroundView flight loop — belt session by POSITION, transit deleted.
2. Sector scan (orbit read, belt read, planet read, approach read DIES).
3. Belt stand window (orbit header / in-belt work / Leave door DIES as a
   teleport — see plan), scan window reads (FLY THERE re-routed, JUMP THERE added).
4. Orbit stand (gains the jump-drive line + door).
5. Wormhole pass (out-to-belt must also place the ship in the planet frame).
6. Autopilot (new space-approach judge for rim-belt FLY THERE).
7. api.ts + store.ts (ship-position record, Phase 4).
8. i18n ×5 (new keys; retired keys left in the tables, unreferenced).

NOT touched: battle board, ground/on-foot, buggy, Victor rock ground scenes,
the raid wire, the cross-world ship jump, the pocket's interior machinery.

### RETIREMENT LIST (explicit, per the ruling)

- The 5-minute belt **crossing verb / transit timer** (`transitRef`,
  `transitHud`, the scan's approach frame, `scan.gateTransit`).
- The rim contact's **door-verb FLY THERE** (FLY THERE itself stays — it
  becomes a real flight on the autopilot, not a door).
- The rim contact's **"Crossing: 5 minutes"** line.
- The belt stand's **Leave button as an instant home teleport** (flying out
  is the way out; the unload/lives sync ride the rim crossing instead).

## THE PLAN

### Phase 2 — THE STITCH (`game/space-stitch.ts`, new pure module)
- Belt hearts stand IN the planet frame: bearing index×120° (the scan rim's
  own bearings), distance **BELT_ORBIT_DIST_M = 7,200** (PENCIL) from the
  frame origin, discs of BELT_RADIUS_M. `beltAtPoint(worldId, x, z, alt)` —
  a belt holds you only in the orbit band (alt ≥ 400): belts are up there;
  below the band inside the footprint you are over the surface, in the same
  continuous space. Belt-local = planet − heart (and back).
- GroundView: a 4 Hz region judge replaces the transit. Entering a disc →
  the belt session stands at the translated local position (hold carried
  aboard the ship — see below), arrival note, scan opens (today's arrival
  behavior). Leaving (rim or descent below the band) → lives sync home,
  session dissolves, **the hold stays aboard** (it already reads as the
  ship's cargo mass); the unload home happens on the Leave door's
  replacement: landing/parking at home with a hold aboard offers the
  unload in the belt stand (belt stand at home shows the hold + Unload).
  SIMPLER, SHIPPED SHAPE: the hold moves to a ship-level `aboardHold`
  that the belt session references — one hold, aboard the hull, whichever
  frame she stands in; belt exit keeps it; the belt stand's home face
  unloads it. Pocket pass reads/writes the same aboard hold.
- Wormhole: her belt mouth gains a planet-frame position (heart + local) —
  the planet scan in orbit shows her contact there too (detection read);
  FLY THERE flies the planet AP to it; the pass still judges in the belt
  frame once the session stands. Pass-out to a belt also sets the ship's
  planet x/z to heart + local (position and session agree).
- FLY THERE on a rim belt = space approach: new AP engagement
  (`scan: "space"`) flying `spaceApproachDrive` (autopilot.ts: ship AP's
  hands priced for the orbit band — cruise at max(alt, 400), no landing;
  arrival = the disc engages / inside WAYPOINT_ARRIVAL of the heart).

### Phase 3 — JUMP DRIVES (`game/jump-drive.ts`, new pure module)
- Charge by hull (spec §5 pencils): scout 2 s / herald 5 / frigate 7 /
  vanguard 11 / bulwark 15 / fatcat 20. (Tender 9 s when she exists.)
- Availability judge: flying + altitude ≥ 400 m over a planet (planet
  frame, not in a belt, not in the pocket) + clear of belts (outside
  every disc + **JUMP_BELT_CLEAR_M = 300** PENCIL margin), clear of the
  wormhole's mouth (WORMHOLE_REACH_M + margin, either frame), not in the
  pocket (another space — the drive is this room's instrument).
  Stargates: the disable KIND exists in the judge's vocabulary; no
  stargate stands in Room One yet — named, not faked.
- State machine: ready → (jump) → charging(chargeS) → ready; entering a
  disabled zone kills a ready drive to "disabled — {reason}" and the
  charge restarts when she clears (re-enabling costs the charge, per
  the ruling). The helm speaks every transition (orbit stand line +
  note on disable with the reason).
- Targets: the active waypoint (Navigation book) + scan contacts with a
  planet-frame position (berthed/foreign ships, wormhole mouth, rim
  belts → their hearts). JUMP THERE stands in the scan read beside
  FLY THERE; the orbit stand carries the drive's state line and a
  JUMP door for the selected target. A jump moves the ship (planet
  frame), keeps altitude, spends the drive. **Bookmark slot: shaped
  in the target union (`{ kind: "bookmark", … }` reserved, no producer
  yet) and named here — bookmarks are their own queued build.**

### Phase 4 — SHIP-POSITION RECORD + SCAN INTEL
- `game/ship-positions.ts`: the world record (one live entry per
  colony: the hull she's flying NOW — frame, x, z, altitude, beltIndex,
  cloaked, updatedAt) + the presence-grade judge (pure).
- store.ts: `WorldShipsFile` on the belts pattern; api.ts:
  `shipPositionPostFn` (token-judged, writes own entry / clears on
  park/leave) and the foreign read folded into a `shipScanFn`:
  the caller posts her frame + position + range; **the server answers
  presence-grade only** — per foreign hull in range: bearing point
  (8-point compass), distance BAND (Close <500 m / Near <1,500 m /
  Far <range), nothing else. No coordinates, no name, no class, no
  count beyond the contacts themselves. Cloaked hulls are filtered
  SERVER-side — they never reach the wire. The law lives in the read.
- GroundView: posts her position on the presence cadence while flying
  (belt token aboard); the planet/belt scan mirrors gain foreign ship
  contacts standing on the plot at bearing × band radius (rim-style
  placement — honest to the grade of the truth). Own hulls exact as
  today. Visual range stays the renderer's business (eyes, not scanners).

## PROOF PLAN (glass, 720×1640, dials 0.3)
orbit→belt flight with NO transit/verb event · planet-to-planet =
cross-world seam NOT REACHED by design (other servers; the wire stands
untouched — graded NOT REACHED, never faked) · in-system long flight
(home → far belt → home) as the room's proof · jump: refused <400 m
spoken, charge timed by hull, jump to waypoint + to scan contact,
auto-disable on belt approach · foreign ship presence-grade (wire
payload carries no coordinates — asserted on the response body) ·
cloaked foreign ship absent.

## STATUS
- Phase 1: DONE.
- Phase 2: BUILT (see below). Phase 3: BUILT. Phase 4: BUILT.
- Gates after ALL phases: typecheck GUARD OK **78** (baseline
  exact, zero undefined); full suite 5,898 tests, name-diff vs
  fails-9c2866a.txt = **ZERO new fail names** (two baseline names
  absent this run — the standing flap). Unit pins green:
  space-stitch 5, jump-drive 10, ship-positions 6, autopilot 16,
  sector-scan updated pin (the "Crossing 5 minutes" pin now pins
  its ABSENCE + the Band line — the retirement made test-true).

## PHASE 4 — AS BUILT
- `game/ship-positions.ts`: WorldShipsFile (one live entry per
  colony), TTL 30 s (PENCIL), sanitize/normalize/prune, and
  `presenceGradeFor` — the ONLY foreign read: bearing point
  (8-point) + band (Close <500 / Near <1,500 / Far, PENCILS),
  shape pinned by test to carry exactly {band, bearingIdx,
  bearingPoint}. Cloaked filtered inside the read.
- store.ts: world_ships singleton (table + fs file) with the
  belts triple (load/save/transact).
- api.ts: `shipPositionPostFn` (own stand or null-strike; cloak
  judged server-side via shipCloaked(st, "command") from the
  REAL fit records) + `shipScanFn` (caller's stand in, grades
  out — coordinates of another ship are never a response).
- Client: GroundView posts her stand every 4 s while flying
  (frame-aware: planet / belt-local / pocket), strikes it on
  park; the foreign read refreshes every 5 s and merges into
  both scan mirrors by frame key. `foreignShipContacts` places
  grades at bearing × band-radius (fractions 0.25/0.55/0.85,
  PENCILS); contacts are `presenceOnly` — FLY THERE and JUMP
  THERE answer with the law's line (scan.presenceOnly ×5
  catalogues), and the orbit JUMP target never takes one.

## PROOF DRIVE — FINAL TALLY (flow-check/stitch-drive.mjs, 9 runs)
Game code frozen at fc99b0c for all runs (drive-only commits
after). Journey legs 0.1–F3 + W2 PASS in runs 3, 4, 5, 6
(720×1640, dials 0.3, Classic engine — the rig's default).
- S0 (planet-frame mouth seed): PASS ×4.
- S1 (orbit stand: jump line + door; rim read "Band — Orbit —
  fly the bearing, straight in"; no Crossing text): PASS ×3
  (runs 4, 5, 6).
- S2 (JUMP, no target): PASS ×2 — verbatim: "No jump target —
  tap a scan contact, or set a waypoint in Navigation."
- S6 (ship-position record + presence law): PASS ×4 — heartbeat
  fresh in world-ships.json; foreign hull reads bearing + band
  only ("Near — under 1.5 km", no point, no name); cloaked →
  contact gone. THE PHASE 4 LEG IS FULLY PROVEN ON GLASS.
- S7 (below-400 refusal + jump to the mouth): NOT REACHED —
  the mouth re-seed fix (run 7+) never got a healthy run
  (renderer wedges, runs 7–9). The altitude death line WAS seen
  standing on glass in runs 3/5 frames ("Jump drive is dead —
  too close to the planet. Climb past 400 m and let her
  charge."); the tap-refusal + mouth arrival are unit-pinned
  (jump-drive judge) but unflown.
- S3 (engine flight INTO a belt, no verb): NOT REACHED as a
  graded leg — the space approach ENGAGED on glass ×3 (flight
  book: scan "space", target the belt's name) and the region
  judge's engagement is proven by the jump arrivals below;
  the AP arrival itself was never observed inside the rig's
  clocks (run 6 trail: started 15,261 m out after drift).
- S4 (in-belt belt-shadow refusal): NOT REACHED as a leg —
  twice pre-empted when its JUMP tap fired a REAL jump into
  the tapped belt (Iron Reach, runs 4 + 6): jump-to-scan-
  contact + rim crossing + arrival line ("You've arrived —
  Iron Reach. The field is yours to work.") PROVEN ×2 by the
  accident. The refusal line is unit-pinned.
- S5 (fly out on engines; jump to belt 2; charge by hull):
  fly-out PROVEN (run 6 — the leg cleared the field with no
  door and stood in orbit); JUMP THERE belt 2 PROVEN (run 6 —
  arrival line "You've arrived — Thorn Scatter."); the
  charge-second SAMPLE failed on the drive's regex twice
  (the line is "Jump drive — charging · {s}s" on
  jump-drive-line; the sampler now reads it — never re-run
  clean). Charge-by-hull is unit-pinned (jump-drive.test).
- Planet-to-planet flight: NOT REACHED BY DESIGN (other
  planets are other servers; the cross-server wire is
  untouched — never faked).
- Runs 7–9 died on a rig wedge (CDP evaluate timeouts at
  ground entry on a contended box; field-logged). Page
  exceptions across all runs: one "Permissions check failed"
  (browser artifact) in run 6; zero in runs 3–5.

## PROOF DRIVE — HISTORY (flow-check/stitch-drive.mjs)
Reuses the wormhole drive's boot/journey/seed machinery verbatim
+ stitch legs S0–S7. Run 1 (fc99b0c): journey legs 0.1–F3 PASS;
the S legs failed on a DRIVE splice error — W2 (the module-layer
training seed) lived inside the wormhole W-section and was cut
with it, so the account flew untrained and the scan gate face
stood (correct game behaviour). Run 2 (W2 restored): S6's
heartbeat leg proved the record stands in world-ships.json
(the leg's ±3 m tolerance was the failure — a heartbeat on a
moving ship is stale by metres; tolerance now freshness ≤12 s
+ ≤150 m). S1/S2 still failed: climbToOrbit returns the instant
she touches 400 m and any sag drops her out of orbit (rim
contacts + the orbit stand both gate on shipInOrbit) — drive
now tops up to ~550 m (ensureOrbit) before the standing legs.
A standalone seed probe (stitch-seed-probe.mjs) proved the
module-layer save seed SURVIVES a live session + reload — the
seed mechanism is sound. Box restarted twice during the runs;
legs re-run whole each time.

## PHASE 2+3 — AS BUILT (deviations from the plan, honestly)

- `game/space-stitch.ts`: hearts at bearing index×120° (the scan
  rim's bearings), BELT_ORBIT_DIST_M 7,200 (PENCIL). `beltHeart`
  is WORLD-FREE (hearts are system geography; the rim is
  index-only for the same reason — the two must agree).
  `beltAtPoint` builds the full belt only for the field she
  stands in (the judge runs per-frame).
- GroundView region judge stands where the transit completion
  stood: per-frame, pocket exempt (integrates locally), entry
  syncs any outgoing session's lives home, exit syncs + speaks
  `stitch.leftBelt`. Belt-local position is DERIVED
  (planet − heart) every frame — one position, two readings.
- **The hold aboard**: `veh.aboardHold` — one hold object every
  belt/pocket session references (pass + pocket restore re-point
  it). The stand's Leave teleport is DELETED: in-belt it is a
  fly-out line; at rest the stand renders while carrying
  (render gate widened: orbit OR aboard units > 0) with the
  unload door (parked-only, gate spoken, beltUnloadFn as before).
- Wormhole: planet scan in orbit ALSO reads her belt mouth at
  heart+local (`space: true` on the contact) — detection from the
  one space; FLY THERE flies the space approach; pass-out to a
  belt now also sets the ship's planet x/z to heart+local.
- FLY THERE on a rim belt = `spaceApproachDrive` (autopilot.ts:
  band cruise 440 m, no landing; arrival = rim engagement or the
  heart's 25 m band).
- Jump drive: `game/jump-drive.ts` as planned (charge table from
  spec §5; stargate kind in the reason vocabulary, no producer).
  Stepped on the 4 Hz beat; a READY drive's death is spoken once
  with its reason. Doors: orbit stand line + JUMP (target =
  selected scan contact, else active waypoint), scan read's
  JUMP THERE (every contact translates to a planet point).
  Bookmark kind reserved in JumpTarget, no producer — named.
- i18n: 19 new keys × 5 catalogues (completeness pin holds).
