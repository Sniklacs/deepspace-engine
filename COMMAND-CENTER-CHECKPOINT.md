# COMMAND CENTER — CHECKPOINT (branch command-center-fix, tip b675b42)

Base: wave-line @ 12841fc. Pour HELD for the coordinator's release.
Drives at 412×915: scar drive 13/13 · journey drive 26/26 (twice).
Gate: typecheck EXACTLY 78 three ways at the tip (guard OK ·
`bun run typecheck` = the guard · direct tsc src-scope count 78;
the whole-tree count is 98 — the extra 20 live outside src/ and are
not the baseline's scope; an incremental-cache run once read 77,
proven a stale-tsbuildinfo artifact by the --incremental false run).
Suites: targeted 153/0 (command-center-scars, worldmap, globe-layers,
command-overview) · full suite zero new vs fails-9c2866a.txt ∪ the
known base extras (small-wires ×2, turret-slice-2 ×2, walkthrough ×1);
4 baseline fails now pass (flake family + merges since the baseline).

## THE NULLS — source by source, and what stands there now

1. **The literal NULL (the one Hans spelled out).** A known colony
   whose `ownerName` record is null printed as **"null's Colony"** —
   `colonyMarkerName` (game/worldmap.ts) interpolated the raw field.
   NOW: the print seam guards non-string/empty → **"Unknown colony"**,
   and `ensureWorldMap` heals an unreadable ownerName to "Unknown" at
   the source. Pin: command-center-scars.test.ts. On glass:
   scar-names leg — no label carries a raw null.
2. **The throw family (the surfaced error — see verdict below).**
   A null entry in `incomingRaids` made `buildGlobeMarkers` throw on
   `.resolved`; a raid with `attackerNames: null` would throw on
   `.join`. NOW: the ensure strikes non-record raid entries and
   coerces attackerNames to the string names the record carries; the
   derivation itself carries a second wall (record-guarded filter,
   Array.isArray → string-filter → "Unknown raiders"). On glass:
   scar-raw leg — injected RAW past the read path, the room stands,
   #root never empties.
3. **The ensure gap (why the scars lived forever).** `ensureWorldMap`
   repaired only container array-ness and the known-map's shape —
   never the ENTRIES — while already sanitizing shipArrivals /
   visitingShips whole in the same function. NOW: entries are healed
   (known-colony non-records struck, ownerName healed, raid entries
   struck/coerced). On glass: scar-healed leg — scars injected BEFORE
   advance() come out healed; derivation clean, 82 markers, room
   stands.
4. **The same raw walks, one derivation over.** Null known-colony
   entry (`.status` throws), `playerAlliance` member walks
   (`m.colonyId` on a null member), the alliance memberIds map — all
   record-guarded in game/globe-layers.ts. `commandOverview` counts
   were walked and proven safe (lengths only; waiting embers floored
   with ?? 0) — no change, recorded here so the acquittal is written.
5. **The district troops read.** The shipped room summed RAW cohort
   counts; the room now reads through `cohortCount` (the one
   defensive kind source in war/troops.ts).

NULLS ON THE DRIVEN PATHS: ZERO (scar drive asserts every marker
label + sublabel against /\bnull\b|\bundefined\b|NaN/ in all modes).
One false alarm checked and cleared: a globe tag reading "NULL" is
**The Null Engine**, a real Chorus site name in the game data —
verified against the marker records, not a leak.

## THE SURFACED ERROR — VERDICT: CONVICTED

The error Hans saw was `buildGlobeMarkers` throwing
"Cannot read properties of null (reading 'resolved')" during the
room's render. The room mounted bare (no boundary in the shipped
base — the StageBoundary lives on beachhead-fix, NOT in this base
and NOT depended on here), so the throw unmounted the whole app:
the ejection, reproduced on glass pre-fix (#root children = 0).
The fix stands at the owning ensure + the derivation's own guard
wall, so the room no longer needs a boundary to survive its data.
When beachhead-fix merges ahead of this branch, the boundary
becomes a third wall, not a load-bearing one.

## THE ROOM NOW (Lab-vs-shipped accounting)

The Lab original: `~/workspace/ts-spaces/the-lab-command-center`
(read-only; its room-skin.webp is byte-identical to the game's —
md5 c3076888… — the table + chair painting was always in the game;
the shipped live layer buried it).

CARRIED WHOLE:
- Opens on GLOBE mode. The Globe stands OVER the table on its
  projection beam; the sphere is drawn the Lab's way (basalt
  landmasses with ember seams turning with yaw, graticule, purple
  ground-glow under allied holdings, gold under home, pulse rings
  on inbound raids + site anomalies, blue limb + halo, warm sheen).
- Holdings are labelled DOM marks (pip + short tag) projected by
  the Lab's sitePos math; tags decluttered (62px) and prioritized;
  pip-only for satellites/memorials/husks, as the Lab's bench.
- Touch-spin: yaw by drag, pitch clamp ±30, momentum on release,
  idle slow turn. Tap a holding → THE PLATE answers (kicker with
  the layer's name, the holding's name, its record) + OPERATION
  DOOR to the owning operation — the same doorFor truth (home →
  Cradle, satellite → Operations, beachhead → Beachhead, raid →
  Battles, else World), never a fork.
- TABLE face: the turntable — 9 districts on the painted ellipse
  (THE CRADLE at center r=0), SQUASH 0.46, drag-spin + idle turn,
  the district FACING THE CHAIR lights and reads on the same plate
  (name, desc, live read: troops via cohortCount, formations
  recorded, satellite eyes awake, beachheads standing, overview
  moving count, radar tower state, the world name at the Cradle).
  Tap a district = the real jump. CommandOverview's every-line-a-
  door readouts carved at the table's rim — the precedence defect
  in its first door expression rewritten cleanly.
- View chip names what the chair looks at (globe: Administration —
  Sealed System; table: the facing district's view).
- Boards sit SHUT (Lab): COMMS + NAV console screens on the right;
  tap head opens; a call/jump shuts the board. COMMS keys are
  labelled doors to the Formation field with the honest line on
  the board's face (named gap below). Keys single-column — at
  412px the console is ~105px wide; two columns overflowed twice
  (shipped room, then my first draft) before the lesson stuck.
- Radar: sweep scope + the REAL tower read + real inbound count;
  zoom 60/120/240 on the scope's rim.
- THE ADJUTANT: resolved per race via adjutantForRace (Vaskar on
  Draconian ground) with his own portrait; tap → voiceEngine.cue
  (speaker adjutant-vaskar, proven in the drive's recorded calls)
  + his line carved at his side + the ask window opens. His switch
  is the Settings adjutantPopups record drawn in the room.
- Doors row along the wall, deduped and keyed by district id
  (the shipped duplicate room-operations key defect is gone).
- Leave: the shell's Camp door.

DEFECTS FOUND IN THE RE-CARRY ITSELF, FIXED BEFORE THIS CHECKPOINT:
- **Globe taps were dead**: setPointerCapture on the spin wrap
  retargeted the click away from the holding buttons. Drag now
  rides window listeners. (Field-logged with an audit suggestion
  for every drag surface with tappable children.)
- Landmass scale, bare-"THE" tags, comms key overflow, adjutant
  line readability — all convicted from my own drive frames and
  fixed; frames re-graded after.

NOT CARRIED — named, not silent:
- Lab bench sounds (table hum / click / chirp recordings): game
  rooms don't wire Lab bench sounds; sound casting is its own
  owed pass under the sound law. The Lab's jumpTone is synthesized
  and was NOT carried (real recordings only).
- Lab toasts + COPY MY RESULTS: Lab tester furniture, not room
  furniture.
- COMMS squad-marker movement: the Lab's bench moves squad markers
  on ITS table; the game's table carries districts, not squads,
  and the game has no comms-call verb outside a live battle
  (war/voice-command.ts is scene-local). The keys remain labelled
  doors to the Formation field where calls are given — the
  standing named gap from the integration checkpoint, unchanged.
- Lab radar contacts: bench fiction. The scope carries the real
  tower verdict + real inbound count and says plainly when there
  is no tower to read with.
- Lab ask-bar (input + preset chips): the game's officer/ask seam
  is the help-guide window, which the adjutant's tap opens; his
  spoken + carved line now fires in the room itself (the shipped
  room fired neither).

## SURFACES ENUMERATED (Surface Coverage Law)

- Camp door entry into the room: NOT driven end-to-end — the room
  was mounted by the dev harness with the exact props play.tsx
  passes (state, now, raceId, onLeave/onNavigate/onOpenOfficer).
  Same named limit as the sibling room passes. Doors OUT are
  asserted via the harness's recorded calls (navigate/leave/
  officer/voiceCue), each leg green.
- The room itself, both faces: driven + screenshot-graded against
  the Lab audit (globe stands as a globe a man recognizes; the
  table reads; the plate answers).
- The Globe's reads: 80 real markers on the harness state; labels
  asserted clean in all four scar modes.
- Administration doors: globe door (battles, from the raid mark),
  district jumps (room-forge), NAV jumps (room-barracks), comms
  door (room-formation), leave — all recorded firing.
- Other races' Command Centers: the skin resolves per race via
  the shell (untouched seam); the adjutant resolves per race.
  Not driven per-race in this pass — the Draconian world is the
  drive world; the race-fit interim wiring crew owns the wider
  per-race proof.

## COMMITS

- 27a1cd1 — the nulls: ensure healing + derivation second wall + pins
- a81d39c — the room re-carried against the Lab original
- f18be76 — pointer-capture tap fix + readability fixes + drive fixes
- 18a986f — drive record (harness + shots)
- b675b42 — harness stripped at the tip (recoverable at 18a986f)

POUR: HELD for the coordinator's release.
