# BEACHHEAD — CHECKPOINT

Branch `beachhead-fix`, worktree ~/workspace/beachhead-wt, tip a3143f9 + this file.
Base: wave-line @ 96f6c92 (the formation-room merge).
Pour: HELD for the coordinator's release. Do not touch wave3-merge-wt.

## THE CONVICTION (Nov 23 walk, production/Nephilim)

The Beachhead "looks cool, then EJECTED me completely out of the game";
on re-entry a vehicle showed as "just a card," no information,
"beachhead doesn't do anything."

## THE EJECT — ROOT CAUSE, CONVICTED WITH EVIDENCE

**The scar family (same as the timers, same as the troop kinds):** the
beachhead records are long-lived and NO ensure ever repaired their
insides. An older build wrote entries wrong; every read sailed them
through and threw at the worst place:

1. `state.forwardBaseSites` holding a **null entry** — `ensureForwardBaseSites`
   threw ITSELF on it, on the read path (`src/game/engine.ts` preamble).
2. A beachhead's `sectors` holding a **null entry** — `beachheadSummary`
   threw at render.
3. Garrison / conversion force `parts` — a **null part**, a kind written
   capitalized in the old style (`"Warden"`), a **count stored as a string**
   (`"12"`), or the parts container **drifted off-array** — threw where the
   room iterates and reduces them (`forceCounts`; the room's column-part
   reduce in `BeachheadRoom.tsx`).
4. Bunker **emplaced kit** — a non-array container / a null kit entry.

**Why it took the WHOLE game:** there was **no error boundary anywhere in
src** (grep for ErrorBoundary/componentDidCatch pre-fix: zero hits). Any
render throw unmounted the entire React app — the player was not shown an
error, he was simply out of the game. On glass the scarred save mounted
bare leaves `#root` EMPTY (frame
`site/flow-check/shots-beachhead-room/01-scar-naked-eject.png` — a blank
frame, root children = 0, window errors captured by the drive).

**The fix (commit 14c5ce6)** — repair at the owning ensures, the house
pattern from the timer + troop hunts:

- `repairForceParts` / `repairCommittedForce` / `repairConversionState`
  in `src/game/war/beachheads.ts`, reading the ONE kind source
  (`cohortType`/`cohortCount`, the formation-load fix's): a part naming a
  recoverable kind keeps its bodies under the canonical kind with its
  count coerced to a number; a part naming no known kind, or no readable
  bodies, is struck; a non-array parts container reads as no bodies.
- `ensureBeachheads` now sweeps sector entries, ordnance entries, bunker
  emplaced kit, garrison + both conversion forces, column parts.
- `ensureForwardBaseSites` sweeps non-record entries instead of throwing.
- `advance()` calls it in its preamble, so the read path heals the sites
  list too.
- 9 unit pins (`src/game/beachhead-scars.test.ts`), **each reproduced red
  on the unfixed tree first** (crew's note; the pins name the throw:
  "beachheadSummary threw at render", "the ensure itself threw before
  any heal", "the room reduces them").

**The second wall (commit f9d0669)** — `src/components/StageBoundary.tsx`
wraps every full-stage branch of `play.tsx`'s stage chain: **Camp, the
eleven operation rooms, Circuit, and the Beachhead wide-war stage (14
branches)**. A throw inside any of them now shows the room's own face —
plain words ("This ground hit a record it couldn't read. Your game
stands — nothing was lost. The scar is on the record, and the save heals
on its next read; this room just couldn't stand on it yet."), a **Back**
door to the stage's own leave destination, and **Try Again** (the save
heals on its next read, so the retry is a real second chance, not a loop
trap). Frame
`site/flow-check/shots-beachhead-room/02-scar-bounded-fallback.png`.

**What the boundary does NOT wrap (named, not hidden):** the shell's TAB
WINDOWS — the AppShell else-branch (colony, expeditions, armory, the
other tab faces) renders outside any boundary. A render throw inside a
tab window still unmounts the whole app. Field-logged by this pass
(2026-11-24 ~04:28 EST): wrap the AppShell branch in the same
StageBoundary or give each tab window its own.
**(CLOSED the same morning — see the ADDENDUM at the end of this file:
the tab windows now stand behind the same boundary.)**

## WHAT THE ROOM DOES NOW (commit b2660d8 + wrap-up 3d04079)

- **The vehicle card dies.** The Doom Buggy stands in the room only when
  her parked record (vehicle-persistence) names this beachhead's ground —
  she is THE machine, rendered on the ground, her state carved under her
  (hull, fuel/battery in packs against the tank, gun feed aboard) and her
  **GET IN** door beside her firing `board-request` — the one machine door
  (the boarding fix's signal; no forked door).
- **Away case — no card pretends she is here.** When she stands elsewhere,
  a parking stone names her ground, her state, and her door (GO TO HER —
  GET IN fires board-request for HER ground, not this one). The apron
  says so plainly.
- **The ship standing on this ground** gets the same truth as a board
  stone with her door.
- **Load-by-hand stands where she stands** (drag a staged figure onto her
  — the drive boards a Warden ×1 and the Enki line updates); the apron
  says so when she doesn't.
- **Enki speaks through the engine** — `voiceEngine.cue` with speaker
  `enki`; the raw `speechSynthesis` bypass is struck. (Caveat below: the
  voice book carries no `enki` direction yet — he lands in the narrator's
  voice. Field-logged.)
- **Wrap-up commit 3d04079** (judged sound by the wrap-up crew, committed
  from the build crew's uncommitted edit — it was drive-found, not a
  guess): the board-stones row stood UNDER the inset-0 ground layer, so
  the ground ate every tap meant for it — the wide-war door, the front
  stones and the ship's door were dead under a transparent sheet
  (elementFromPoint at their centers returned the ground). The row now
  stands at `z-10`. A soft dark radial scrim stands behind the standing
  buggy and behind the away parking stone so their carved state reads
  against the bright ground instead of crossing it.

## THE DRIVE — WHAT WAS PROVEN ON GLASS

Script: `site/flow-check/beachhead-room-drive.mjs` (209 lines).
Frames: `site/flow-check/shots-beachhead-room/` — 6 frames, 412×915,
each read by the wrap-up crew's own eyes and matched against the
script's assertions one by one. Dev harness: introduced at 552a67b,
stripped at a3143f9 — **recoverable at 552a67b**; the script + frames
stay as the record.

| Leg | What the glass shows | Verdict |
|---|---|---|
| Eject repro, naked | `#root` EMPTY — frame 01 is blank; window errors captured; the scarred room never stands | PASS (the repro is real) |
| Eject repro, bounded | The fallback face stands where the room fell, names its stage (`harness-scar`); Try Again re-catches and the face stands again; the Back door fires the stage's own leave | PASS |
| Healthy room | Stands on the healed state; the board reads the one beachhead truth (50 mounds: HELD 0 · EMPTY 32 · TURNING 0) | PASS |
| Machine standing | The buggy stands on this ground — hull 82%, fuel 3.5 of 4 packs, battery 2.5 of 4, gun feed aboard: 33 (frame 03) | PASS |
| Ship stone | "Your ship stands on this ground — hull 90% · gun feed aboard: 12 · Get in" | PASS |
| Machine doors | Ship GET IN and buggy GET IN both fire board-request for this ground (`bh-1`) | PASS |
| Apron staging | A warden stages off the real roster (staged 1) | PASS |
| Load by hand | The dragged warden is aboard her — "Loaded: Warden ×1 — tap her to send"; Enki's line updates to "1 loaded by hand" (frame 04) | PASS |
| Orders + one truth | The chosen mound's orders stand (frame 05, "shore mound — empty · stands empty · holds 48 · depot 0"); the send fires a real garrison order on the board's own record (`beachheadId bh-1`, `verb garrison`, `troops.warden 1`) | PASS |
| Enki | His line is handed to the voice engine as speaker `enki` (cue id `beachhead-enki…`) | PASS (cue proven; heard speech unproven — the rig's headless Chrome carries zero speech voices) |
| Doors | The wide-war door fires (the second door, same truth); the leave door fires back to camp | PASS |
| Zero page errors | Across the whole healthy journey | PASS |
| Away case | The room stands; NO buggy card pretends she is here; the parking stone names her ground (Cradle's) and her state (hull 64%, fuel 0.5 of 4 packs, gun feed 7); her door fires board-request for HER ground (frame 06) | PASS |

**Where proof stops (named, not faked):**

- The room was driven through its harness mount, not entered from the
  Camp door in the live shell — the camp-door entry in the full game is
  NOT driven end-to-end here (the leave/wide-war verbs were asserted at
  the room; the camp-door tap is the CampStage door, owned by the
  race-fit camp pass).
- GET IN doors are asserted as board-request calls with the right
  groundId; the seating journey itself belongs to the boarding fix
  (already poured, proven there).
- Heard speech is unproven — the rig cannot hear (zero voices in
  headless Chrome); only the cue reaching the engine is proven.
- The wide-war stage itself is boundary-wrapped but its interior is not
  driven here (its door verb is asserted).

## SURFACES ENUMERATED

1. **Camp door → Beachhead room** — the door exists in CampStage; entry
   NOT driven end-to-end (see above).
2. **The room (Beachhead)** — driven whole, healthy + scarred + away.
3. **The ground doors at the site** — Operations' site doors hand the
   same beachhead record; the room reads one beachhead truth (the board
   count, the orders, the send all read the one record).
4. **The wide-war stage** — door verb asserted; stage boundary-wrapped;
   interior not driven.
5. **The boarding seam** — both GET IN doors fire board-request for the
   right ground; seating proven by the boarding pour, not here.

## GATES — RECORDED EXACTLY

- **Typecheck EXACTLY 78, three ways** at tip a3143f9 (routeTree.gen.ts
  present — no phantom +6): guard `TYPECHECK-GUARD: OK` (78 diagnostics,
  0 undefined identifiers, same baseline profile) · `bun run typecheck`
  OK (78, identical profile) · direct `tsc -p tsconfig.typecheck.json
  --noEmit` count = 78.
- **Targeted suites** — the beachhead family, 14 files:
  **248 pass / 9 fail**. All 9 pre-existing, none branch-attributable:
  7 verbatim in the recorded baseline `~/workspace/tools/logs/fails-9c2866a.txt`
  (arrival intent-ladder crew merge; assault-crew overflow; capacity
  enforcement; all 4 "turret slice 1 — the judge"); the 2 "turret slice
  2 — EMP field" names were recorded failing on the clean tree in the
  field log and reproduced on unmodified base trees by two earlier crews.
  The new `beachhead-scars.test.ts` contributes **0 fails — all 9 scar
  pins pass**.
- **Full suite** — beachhead-fix: **6274 pass / 26 fail** (6303 tests,
  441 files; the +9 tests vs control are the scar pins, all passing).
  Pristine control worktree at the branch's exact base (96f6c92, removed
  cleanly afterward): **6265 pass / 26 fail** (6294 tests). Failing-name
  sets: the control's 26 names ⊆ the branch's 32 unique names; the 6
  extra names are ALL in the account/password family (email on accounts
  ×2, forgot-password ×4) — the documented roll-sensitive suite: it
  flakes run-to-run under full-suite load, and `password-reset.test.ts`
  read **16 pass / 1 fail identically on BOTH trees in isolation**.
  **Zero new failures attributable to the branch.**

## COMMITS (branch beachhead-fix)

- 14c5ce6 — beachhead scars: heal the eject family at the owning ensures
- f9d0669 — stage boundary: one room's throw can never eject the player again
- b2660d8 — beachhead room: the vehicle card dies, Enki speaks through the engine
- 3d04079 — (wrap-up crew) board row stands above the ground layer; scrim behind the machines
- 552a67b — beachhead room drive: the eject hunt on glass (script + 6 frames + harness)
- a3143f9 — remove dev drive harness scaffold (recoverable at 552a67b)

## GAPS NAMED (field-logged unless noted)

1. **AppShell tab windows stand outside the boundary** — a render throw
   inside a tab window still unmounts the whole app (field-log entry,
   2026-11-24 ~04:28 EST; blocks-play class, rare). The one door the
   boundary doesn't cover.
2. **Enki has no voice-direction entry** — his cue lands in the
   narrator's voice (field-log entry, ~04:28 EST). One direction entry
   per post-holder when the tutorial-voice casting pass runs.
3. **Phone label density** — mound labels overlap across the field, the
   apron header crosses mound labels (frames 03, 06). Every word is
   present and the doors work; the room reads through three layers of
   text (field-log entry, ~04:28 EST; annoys).
4. **Camp-door entry not driven end-to-end** (see "where proof stops").
5. **Heard speech unproven** — rig limit, not a product claim.
6. **Race-fit**: the room's troop figures still wear the shared Draconian
   cuts on other races' worlds — the race-fit audit's standing finding,
   not this pass's scope (the interim wiring pass covers it).
7. **The boundary's sibling question** — other long-lived containers the
   timer re-hunt already healed (hero gear, deeds, battles view,
   worldMap, energy, studies, mailbox) are named in the field log; this
   pass healed every container the BeachheadRoom's derivations read.
   Anything a future room derives raw over an unhealed container is the
   boundary's job now — the boundary is the backstop, the ensures are
   the cure.

## FIELD LOG

4 entries from this pass (the wrap-up crew filed the missing eject
root-cause entry at ~04:30 EST): the eject itself (root cause, evidence,
suggested change — a standing pin over every ensure's containers), the
AppShell tab-window gap, Enki's missing voice direction, phone label
density. The earlier boarding entry (2026-11-24 ~00:20 EST) named the
lead pre-fix; the root-cause entry now stands as the conviction.

---

## ADDENDUM — THE APPSHELL TAB WINDOWS (follow-up, Nov 24 2026, ~04:50 EST)

Gap 1 from the list above is CLOSED. The eject story is now whole on
this branch: scarred records heal at their ensures, and every stage
AND every tab window stands behind the boundary. Tip after this
addendum: the commits below on `beachhead-fix`. Pour still HELD.

### The uncovered windows, inspected (play.tsx, the AppShell else-branch)

Fourteen tab faces rendered as AppShell children, outside any
boundary — a render throw in any one of them unmounted the whole app,
exactly the Beachhead mechanism one floor up:

colony (CradleScreen) · expeditions (ExpeditionTab) · armory
(ArmoryTab) · loadout (LoadoutTab) · formations (FormationsTab) ·
troops (TroopsTab) · heroes · arena · alliance · world
(WorldMapView) · market · sanctuary · battles (BattlesTab) · lab
(LabTab). (The small shell overlays sharing that children block —
FirstRunNudge, the toast, the notification ask — are not tab windows
and were left outside the wrap, named under "still uncovered".)

### The wrap (commit f5c734f)

The tab region in `play.tsx` now stands inside the SAME
`StageBoundary` component — no second boundary, no second face:

- `stage` = `tab-<tab>` — the fallback's log line and data attribute
  name the fallen window.
- `key={tab}` — each window mounts its own boundary instance, so a
  caught window resets when the player switches away and back (the
  stage pattern), and a stale fallback can never follow the player
  across tabs.
- Back wiring mirrors the stages: every tab's Back leaves for the
  Cradle (`switchTab("colony")`, backLabel "the Cradle"); the
  Cradle's own Back leaves for Camp — the same pairing the camp
  stage's boundary uses in reverse.
- Healthy path: the boundary renders its children bare — no wrapper
  node, no layout, chrome, or behavior change (proven on glass below,
  frame 04 against the room's known face).
- `StageBoundary.tsx`'s header scope comment updated to record the
  widened scope; the component's code and face are untouched.

### Proof — glass drive, 15/15 legs (412×915)

Script: `site/flow-check/appshell-tabs-drive.mjs`. Frames:
`site/flow-check/shots-appshell-tabs/` — 4 frames, each read by this
crew's own eyes. The harness mounted the REAL AppShell (state built
by newGame + advance) with the tab region wrapped exactly as play.tsx
now writes it. Dev harness: introduced at cb1adce, stripped at
ab60aba — **recoverable at cb1adce**; the script + frames stay as the
record.

| Leg | What the glass shows | Verdict |
|---|---|---|
| Tab throw | The troops window's child throws at render (rig stand-in for a scarred tab record): the boundary's fallback face stands INSIDE the shell — ribbon, FAB stack and bottom nav alive around it, the face naming `tab-troops` (frame 01) | PASS |
| No ejection | `#root` children = 1 throughout the fall — the app never unmounts | PASS |
| Try Again, still scarred | The face stands again — a real re-catch, not a loop out of the game | PASS |
| Try Again, healed | The flag drops (the healed read) and the tab stands back up in place (frame 02) | PASS |
| Back door | A fresh fall, then Back: the switch fires for `colony` and the Cradle stands with the shell whole (frame 03) | PASS |
| Healthy path | The REAL TroopsTab renders through the wrap (frame 04 — Barracks face, tier table, ledgers, War Room door, all as bare); a tap on the War Room door fires its real verb; the bottom nav switches to the Cradle and back with no fallback ever standing and no stale failure; zero page errors across the journey | PASS |

Honest limit, named: the throwing child is a rig stand-in, not a real
tab throwing on a real scar — by design the healed ensures leave no
known scar that reaches a tab's render today, which is the point of
the cure; the boundary is the backstop for the thrower nobody has met
yet, and the drive proves the backstop holds a real render throw
inside the real shell. The camp-door entry caveat from the main
checkpoint stands unchanged.

### Gates — recorded exactly

- **Typecheck EXACTLY 78**: guard (`bun run typecheck` →
  scripts/typecheck-guard.ts) `TYPECHECK-GUARD: OK` — 78 diagnostics,
  0 undefined identifiers, the baselined profile unchanged · direct
  `tsc -p tsconfig.typecheck.json --noEmit` count = 78.
  (routeTree.gen.ts present — no phantom +6.)
- **Targeted suites** — the shell/boundary-adjacent wiring files +
  the scar pins (comms-router-wiring, flow-reds,
  battles-window-wiring, window-priority-wiring, compact-buttons,
  MatsStoreRow, OriginBackBar, beachhead-scars): **74 pass / 0 fail**.
- **Full suite** — **6268 pass / 32 fail** (6303 tests, 441 files).
  Failing-name accounting against the recorded baseline
  (`fails-9c2866a.txt`, 31 names): every name in this run is either
  verbatim in that file, or one of the 5 names two earlier crews
  reproduced byte-identical on unmodified base trees (small-wires
  veto ×2, turret-slice-2 EMP ×2, walkthrough pins ×1); 4 baseline
  names (War Room tab bar, owner recovery, slot loads, one
  forgot-password leg) passed this run — the documented roll-sensitive
  families flapping the other way. **Zero new failures attributable
  to this branch** (the beachhead tip's own roll read 6274/26 with
  the same 32-name universe).

### Commits (this follow-up, on beachhead-fix)

- f5c734f — appshell tabs: the tab windows stand behind the StageBoundary
- cb1adce — appshell tabs drive: the last eject door on glass (script + 4 frames + harness)
- ab60aba — remove dev drive harness scaffold (recoverable at cb1adce)

### Still uncovered — named, not fixed (out of this task's scope)

1. **The play route's overlay layer** — the sheets, modals and
   overlays mounted in play.tsx outside both chains (SettingsSheet,
   CradleSheet, MailboxSheet, ReportsSheet, MaterialSheet, CodexModal,
   StorefrontOverlay, OracleHallOverlay, GamesModal, FeedbackModal,
   RaidAlarmOverlay, DebriefWindow, and the pre-chain
   AdjutantAppointment + ArrivalPage). A render throw there still
   unmounts the app.
2. **The WindowHost floating windows** — comms/battles/rallies window
   bodies mount in AppShell's frame, siblings of the tab region,
   outside the wrap.
3. **The shell chrome itself** — Ribbon, BottomNav, the FAB stack,
   ChatDock, HelpGuideHost: AppShell's own render body has no
   boundary above it on the play route.
4. **The small overlays inside the tab children block** —
   FirstRunNudge, the toast, the notification ask: left outside the
   wrap with the tabs (they are not tab windows).
   All four are field-logged with the suggested shape (per-layer
   wraps in the same boundary when those passes come; a face sized
   to the region it stands in). No known thrower stands on any of
   them today — the ensures are the cure, these are the last
   backstop-less floors.
