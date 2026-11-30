# ROOMS INTEGRATION — CHECKPOINT

**Order:** Hans, Nov 23 2026 19:14 EST — "Pour the mother fuckers in now."
The twelve operations + the battle-reports/mail face were built as Lab artifacts and
graded/passed by Hans as they were built (Nov 22–23). They were never integrated into
the game code. This pass carries them into the real game and pours them fleet-wide.
REUSE LAW: carry the made designs/skins/functions in — no rebuilds, no stand-ins.

## State at start (Nov 23 ~19:15 EST)
- Branch `rooms-integration`, worktree `~/workspace/rooms-wt`, off wave-line tip **50d24c2**
  (gate-fix commit; typecheck gate 84 → 78).
- Fleet stamps at start: production 1d41ded · TEST **50d24c2** (DB down — Neon fault, Hans's side) ·
  grays 1d41ded · nephilim 1d41ded · annunaki 1d41ded · ashtar 1d41ded.
  → The sweep/towers pour (crew 335e8072) is IN FLIGHT: TEST leg landed, other worlds pending.
  **wave3-merge-wt is FROZEN until that pour's DONE line lands. No merge/pour from this crew before then.**
- node_modules: rooms-wt/site/node_modules symlinked to portal-wt hub (same as wave3-merge-wt).
- Typecheck gate: baseline file totals **exactly 78** diagnostics. Guard FAILS OPEN — verify three ways.

## Sources (Lab artifacts, ~/workspace/ts-spaces/<slug>/)
| # | Operation | Source slug |
|---|-----------|-------------|
| 1 | Command Center (Globe = Administration; Turntable folded in) | the-lab-command-center (+ 3d-turntable-room, earlier form) |
| 2 | Barracks (Cave inside; Bulge Room inside under Formations; Armory inside) | the-lab-barracks-room |
| 3 | Forge | the-lab-forge-room |
| 4 | Shipyard | the-lab-shipyard-room |
| 5 | Buggy Cockpit | the-lab-buggy-cockpit-room |
| 6 | Ship Cockpit | the-lab-ship-cockpit-room |
| 7 | Proving Ground | the-lab-proving-ground |
| 8 | Formation | the-formation-room |
| 9 | Radar | the-radar-room |
| 10 | Satellite | the-satellite-room |
| 11 | Beachhead | the-beachhead |
| 12 | Operations (Circuit = ground arm, torn-globe) | the-operations-room |
| — | The Stringing (camp doors + Tour → in-game navigation) | the-stringing |
| — | Battle Reports face → in-game MAIL | the-bulge-room-battle-reports |

## THE INTEGRATION STANDARD (Hans, Nov 23 19:16 EST — binding)
"All you had to do is draw it and then work the buttons into the skins."
- The room's artwork IS the room: the Lab skin goes in as the surface itself.
- The game's real verbs get wired into the controls DRAWN IN the skin — wheels, turntables,
  dials, carved plates.
- NOT floating panels. NOT square chips laid over the art.
- The Lab's below-frame tester deck is a Lab-only exception — it does NOT cross into the game.
- Every drawn control maps to a live verb, or the gap is named in this checkpoint.
  Never a silent no-op button (Button Law).
- Per room, this checkpoint records how each drawn control maps to its live verb.

## NO SQUARES (Hans, Nov 23 19:17 EST — binding)
"If I see a damn square in a room instead of taking advantage of what the room has for
controls, that's what's got to go away — and you start making the room interactive."
- NO square chips, NO square holding-cards, NO boxed control panels in any room.
- Every control is one of the room's own drawn objects — wheel, turntable, dial, lever,
  carved plate, slide rule — worked by hand. The room itself is the interface;
  interactive scene first, always.
- On carry-in, hunt the squares: in the Lab room AND in the game's existing controls on
  that surface. Convert each to the room's own objects. Log each conversion per room.
- A room that still wears a square control is NOT integrated — it is named as a gap.

## Mapping (Lab room → game surfaces) — written BEFORE building, from the two inventories
Full inventories: `.inv/lab-inventory.md` (per-room controls, [SKIN]/[OVERLAY]/[DECK] split,
coded % positions, square hunts) and `.inv/game-surfaces.md` (existing surfaces, VERBS with
handler names, square hunts). Every integration crew reads both before touching code.

### Architecture (applies to all rooms)
- **Assets:** Lab art copies into `site/public/art/rooms/`; new registry `src/game/rooms-art.ts`
  following the `turret-art.ts` pattern. No base64, no CDN, fonts already self-hosted in game.
- **Room form:** each operation becomes a full-screen STAGE in `routes/play.tsx` tab state
  (the existing circuit/beachhead stage pattern), skin full-bleed as the surface, drawn-object
  controls as hotspots at the Lab's coded % positions, wired to the REAL game verbs named in
  the game-surfaces inventory. Tester decks do not cross. Square overlays convert to the
  skin's own carriers per the Lab square hunts; anything unconvertible is a named gap.
- **Navigation (the Stringing in-game):** a CAMP stage — the camp scene on the colony's own
  ground, the twelve places standing on it as doors to their operation stages; the Tour rides
  the tutorial framework's PLACES seam (new PlaceIds + `enterPlace()` steps). Bulge/Battle
  Reports rides under Barracks AND in the Mail (its ruled home).
- **Data:** every room reads REAL game state (troops, stores, sites, contacts, mail) — the
  Lab's mock arrays are the shape reference only, never the data.

### RACE-FIT — named up front
The Lab built **Draconian art only**; no other race's room paintings exist anywhere.
- Draconians world: the rooms wear their true Lab paintings.
- Other five worlds: the rooms land with the SAME stage, furniture and verbs, walled in that
  race's OWN existing in-game skin family (the game's per-race cradle/banner skins) — the
  Draconian paintings are NOT worn as another race's own (Race-Fit Law).
- **GAP (art owed):** room paintings for Watchers/Grays/Nephilim/Anunnaki/Ashtar were never
  drawn. They join the standing owed-art list; drawing them is not part of this pass.

### Per room
1. **Command Center** → new stage. Globe canvas fed by real holdings (WorldGlobe/site data);
   table face = colony districts; comms calls → real formation/comms verbs; nav board → real
   stage/tab jumps; officer post → the standing officer (HelpGuide seam); CommandOverview's
   every-line-a-door readouts carved into the table rim. Doors painted, not chips.
2. **Barracks** → new stage, two faces (Cave / Sleeping Quarters). Cave turntable = the real
   troop roster (TroopsTab data); touch-spin hologram with real troop cuts (backs where the
   game has them); stats carve + Bulge pentagon from real troop stats; Armory rack → ArmoryTab
   weapons data; Field Slate → FormationBuilder (`saveFormationPlanFn`); Posts → real hero
   appointments. Square panels (Armory/Appoint/Leave) convert to rack/tags, standing figures,
   the cave mouth.
3. **Forge** → new stage hosting ForgeViews verbs: needles on the painted gauges, five stock
   dials = real material stores with NEED/SHORT, jobs (REFINE/COMPONENTS/TEMPER) wired to the
   real production verbs; RESTOCK (a deck-trapped verb in the Lab) comes into the room.
4. **Shipyard** → new stage hosting AllianceShipyard verbs (build queue, costs, loadout fits)
   on the painted console: hull wheel, cost dials, BUILD lever. The window carries the selected
   hull's REAL game ship art with touch-spin (the standing inspection gesture).
   **GAP:** the Lab's live three.js cradle (procedural hulls assembling) is not re-implemented
   in this pass — the game's renderer has no three.js shipyard scene; the window is art+spin,
   not a live build animation. Named, not faked.
5. **Buggy Cockpit** → skin over the REAL drive: CockpitDash/GroundView seated view gets the
   Lab cockpit cut-out + wheel/stick/throttle cut-outs at their painted seats; all verbs are
   the game's real drive/fire/flare verbs (Fire Control law). The Lab's three.js mock world
   does not port — the real world stands behind the glass.
6. **Ship Cockpit** → skin over the REAL flight surfaces (ground/space flight + battle
   CockpitFrame theme): Green Halo painting, stick/throttle at painted seats, painted dash
   buttons wired to real ship verbs; crew posts wired to the real hero-post system.
   **GAPS named:** Logistics seat's PAINT→EXECUTE flow and Gunner hard-lock seat have no
   complete game verb set today (game-surfaces ⚠) — the seats land with the verbs that exist
   (scan picture presence-grade, formation presets, comms choices); paint/execute is named here
   as not-in-this-pass rather than faked.
7. **Proving Ground** → **NOT INTEGRATED in this pass — named gap.** Reason: there is no
   artwork to carry (the Lab piece is a three.js capacity instrument whose turrets/troops are
   procedural stand-ins — carrying it in would ship stand-ins as the room, breaking the Reuse
   Law and Hans's draw-it-first standard). Its camp place stands in the hub with its door
   carrying an honest not-in-yet plate. The game's own live-fire proof surface today is the
   ground/battle itself. Drawing a Proving Ground skin is art owed, Hans's call.
8. **Formation** → new stage (Quick Flick Field): the colony's own ground as the field
   (game ground art), standing squad figures (real troop cuts), flick/brush with the invisible
   cell snap, presets + record/import on `saveFormationPlanFn` + the formation library and the
   existing share-code format; comms plate as a carved stone; long-hold squad figure shows his
   stats carved at his feet. Square troop tiles in the existing builders convert to figures.
9. **Radar** → new stage: holo of the colony ground (game's beachhead-satellite/ground art),
   posts + ring on real ground-radar state (Radar Tower counting), contacts presence-grade
   only (Scan Intel Law), waypoint + GO on the real go-there verbs.
   **GAP named:** JUMP THERE has no true game verb (nearest: designate → set course); the
   room wires designate/course honestly and names the instant-jump as not existing — no fake jump.
10. **Satellite** → new stage: real satellites (`game/satellites.ts`), orbit drag recomputes
    coverage from real coverage state (Circuit rings + satellite passes); covered/dark per site
    read from the footprints themselves; Vesper's post = the Satellite hero post.
    **GAP named:** satellite glyphs in the Lab are CSS programmer shapes; the port uses the
    game's satellite art where it exists (public/art satellite = 3 files) and names drawn
    satellite art as owed if coverage is thin.
11. **Beachhead** → the existing BeachheadPage/BeachheadView re-skinned as the Lab face:
    ground as the surface, drag/stage/load-by-hand on the real `beachheadOrderFn` + load-by-hand
    verbs, destination stones = real named ground, GO THERE on the real go-there verb; board
    lines carved on stones at the pad's edge; Enki standing at his post (his real cut).
12. **Operations** → new stage (torn globe): sites from the real Circuit (CircuitPage nodes +
    OperationsBoard counts), sat coverage overhead, launch doors (GROUND SITE / EXPLORATION /
    RAID) wired to the real world/raid verbs, RALLY on the real rally verb.
    **GAP named:** JOIN (float down into a watched fight) has no in-view verb on the Circuit
    today (game-surfaces ⚠); JOIN wires to the existing battle-join path (Battles window /
    `battleIssueFn`) as the crossing that exists, and the float-down camera crossing is named
    as not-in-this-pass.
13. **Battle Reports → MAIL** → Mailbox gains the Bulge face: structured battle reports
    delivered into mail (from `after-action.ts` + `state.battleReports` data — side-by-side
    totals, per-squad Bulge pentagons both ways, owner-only coaching where the after-action
    data supports it); **mark-saved verb added** (saved never purge), cap stays 100 but purge
    becomes saved-exempt, count shown ("N of 100"); SHARE = facts-only copy (coaching excluded),
    as the Lab models it. The cream mail palette stays — it is a mail surface, not a camp room.
    Also reachable under Barracks (Bulge door) per the Stringing.

## Per-room integration record

### FOUNDATION (foundation crew, Nov 23 2026 — build only, NO pour)
- **A. Assets — DONE.** 34 WebP files, 15,739,748 bytes total, copied verbatim (webp as-is; no sounds, no three.min.js, no audits) into `site/public/art/rooms/`: command-center/room-skin (712,082) · barracks/{barracks-skin 828,020 · barracks-sleep 932,034 · cave-lair 512,806 · formations 725,936 · warden-front 1,258,740 · warden-back 1,291,208 · bulwark 1,125,136 · longeye 902,658 · reaver 644,574 · thunder 1,215,078} · forge/forge-skin (839,364) · shipyard/shipyard-skin (818,534) · buggy-cockpit/{cockpit-skin 224,158 · cockpit-wheel 121,030 · cockpit-stick 4,924 · cockpit-throttle 3,146} · ship-cockpit/{ship-skin 182,944 · ship-stick 33,690 · ship-throttle 33,792} · shared/{colony-ground 485,912 · colony-ground-dark 737,276 · planet-orbit 595,312 · troop-warden 85,466 · troop-bulwark 97,940 · troop-longeye 68,944 · troop-reaver 72,022 · troop-thunder 104,738 · troop-distance 32,192 · doom-buggy 74,914 · officer 122,956 · enki 606,310 · vesper 122,956 · semira 122,956}. Commit 9ae0ee0.
- **B. Registry — DONE.** `site/src/game/rooms-art.ts` (turret-art pattern): `RoomId`, `ROOM_LAB_SKINS`, `BARRACKS_SKINS` (3 faces + formations), `BARRACKS_TROOP_CUTS`, `BUGGY_COCKPIT_CUTS`, `SHIP_COCKPIT_CUTS`, `ROOM_SHARED_ART`, `ROOM_TROOP_CUTS`, and the race seam `roomSkinResolution(room, raceId)` → `{url, source}` where source is named in code as `lab-painting` (Draconians only) vs `race-family` (`/art/{dir}/{race}-skin.webp`, PageBanner/CradleSkin convention: cradle for Command/Camp, forge for Forge, formations for Formation, warroom for Operations) vs `shared-ground`. Rooms with no per-race family resolve null/shared-ground honestly — the Draconian painting is never served as another race's own.
- **C. Room stage shell — DONE.** `site/src/components/OperationsRoomShell.tsx`: 100dvh stage on the circuit/beachhead pattern, skin full-bleed from the registry, `RoomHotspot` layer (transparent % targets over drawn objects, pressed = settle + ember radial glow in the skin's palette, organic/round shapes — no square chips), leave door (rounded door, returns to Camp), `children` slot for the room's live layer. The shell renders no panel of its own.
- **D. Camp hub — DONE.** `site/src/components/CampStage.tsx`: full-screen stage on the shared colony ground; the twelve places at the Stringing's coded desktop % positions with its mobile re-grid (≤680px, 3-across via CSS vars); collages from the rooms' own cut-outs (planet-orbit roundel, troop cuts, Enki, officer-family cuts, doom-buggy, forge/shipyard skin roundels). Real status lines only where a cheap honest read exists: Command = world name (`WORLD_CONFIG_PUBLIC`), Barracks = troops at home (roster cohorts), Satellite = eyes awake (satellite stages), Beachhead = beachheads standing, Barracks sub-door = unread mail count; every other place shows its name only. Bulge · Battle Reports sub-door under Barracks → opens the existing Mailbox (the mail crew's face lands there). Proving Ground's door opens the honest not-in-yet plate (says so, tap to close) — it does NOT navigate to a fake room. The officer stands at Command (60.5%/12.5%) and walks the Tour.
- **E. Routing — DONE.** `routes/play.tsx`: `camp` + twelve room tabs (`room-command` … `room-operations`, `ROOM_TAB_IDS` in `game/nav-slots.ts`) render as full-screen stages in the circuit/beachhead position of the tab ternary, each room stage a named stub at `src/components/rooms/<Room>Room.tsx` (shell + skin + leave door only; NO buttons in stubs, Button Law). `camp` added to `NAV`/`NAV_IDS` (label "Camp") so BottomNav reaches it; BottomNav gives it `nav-tab-camp` for focus restore like circuit/beachhead. NOTE: `room-beachhead` is the Lab-face stage, distinct from the standing `beachhead` wide-war tab — the room crew must decide how the two doors meet (see gaps).
- **F. Tour — DONE with one named limit.** `game/tutorial/walkthroughs.ts`: new `PlaceId`s `camp` + the twelve `room-*` places, a `PLACES` entry each (purpose first, mined from the Stringing's Tour lines), and `PLACE_FOR_TAB` rows for camp + every room tab — so `enterPlace()` / Learn-home replay / `placeById` all resolve the camp stops, and the officer's destination index (`game/help-guide.ts`) gained a destination per new tab (required: its completeness test pins every NAV_ID to a destination). The in-camp Tour itself is worked by the officer figure in CampStage (Stringing order, Stringing officer anchors incl. mobile, lit ring on the current place, Back / Go through the door / Next / Leave, Return resumes where parked). LIMIT (named, not faked): play.tsx does NOT auto-fire `enterPlace` on camp/room entry — Hans retired auto-fired walkthroughs Nov 22 2026 ("help is summoned, never pushed"); re-adding auto-fire would break that ruling, so the camp places ride the Learn replay + officer show-through doors exactly like every other place now does.
- **Commits:** 9ae0ee0 (assets), 738a4c4 (foundation code). COORDINATION NOTE: 738a4c4 was staged with a broad `git add site/src` and swept in the mail crew's in-progress files that had appeared in the working tree during this session (BattleReportMail.tsx, Mailbox.tsx, mailbox.ts, after-action.ts, raid-inbox.ts, battle-report-mail.ts + its test, mailbox-saved.test.ts). Their content is preserved intact in that commit — no mail work was altered by the foundation crew — but the mail crew should know their WIP is committed under the foundation message.

### 13. Battle Reports → MAIL (mail crew, Nov 23 2026 — build only, NO pour)
- **Files touched (owned only):** `site/src/game/mailbox.ts`, `site/src/game/battle-report-mail.ts` (new), `site/src/game/raid-inbox.ts`, `site/src/game/after-action.ts`, `site/src/components/Mailbox.tsx`, `site/src/components/BattleReportMail.tsx` (new), tests `site/src/game/mailbox-saved.test.ts` + `site/src/game/battle-report-mail.test.ts` (new). No shared files edited.
- **Mail semantics — DONE.** Cap stays 100 but the blunt truncation is gone: `purgeMailbox()` purges the OLDEST UNSAVED first; saved never purge (an all-saved over-cap box stands over the cap rather than break the law). `MailMessage.saved?: boolean` + `setMailSaved(state,id,saved)` verb, persisted on the record in mailbox.ts's own storage pattern. The sheet shows the honest count "N of 100 — saved mail never purges" (`mailbox-count`) and a 🔖 seal on saved rows.
- **Structured reports — DONE, from real records.** `battle-report-mail.ts` builds `MailBattleReport` from the game's filed `BattleReport` ledger entry (`mailReportFromBattleReport`) and from the raid wire (`mailReportFromRaidResult`). Filing paths wired: (a) LOCAL BATTLES — `after-action.ts`'s filing pass now also delivers the structured report into the mailbox on the same exactly-once stamp as the after-action report (local battles previously got NO mail at all); (b) CROSS-SERVER RAIDS — `raid-inbox.ts fileRaidResult()` attaches the payload's own facts. (`raid-resolution.ts`'s two defender-side mail sites carry the same payload class but that file is outside this crew's ownership — its mails remain plain text until that crew/foundation wires the same one-line `report:` field.)
- **The Bulge face — DONE in the mail's cream palette** (`BattleReportMail.tsx`, rendered inside the opened battle mail): side-by-side totals (troops/power/lost/kills/stood %, heroes, bulge/dent per side), pentagon-vs-pentagon SVG, squads as STANDING FIGURES (real `/art/troops/{kind}.webp` cuts) in a line — tap a figure → drill-down (count, share of force, real troop-table job/weapon-kind/range/supply-weight, matchup line). No square tiles.
- **Pentagon axes — honest derivation, named deviation.** The Lab's axes (Kinetic/Beam/Pulse/Explosive/Chorus + Shield/Armor/Hull stacks) DO NOT EXIST in the game's filed data (BattleReport is per-side only). The pentagon is drawn from five real derived stats, labelled by what they are: **Power** (power share), **Numbers** (troops share), **Stood** (survivability %), **Kills** (foe casualties per troop committed), **Hardware** (weapon count×tier share). Raid-wire reports carry no troop counts/power, so the face renders their totals and states plainly why no pentagon is drawn.
- **Squads = troop-KIND groups** from the battle's public maneuver-intel composition (the only per-kind breakdown the game files). Per-kind casualties/survivability are NOT recorded anywhere — the drill-down shows real troop-table facts instead of invented per-kind survival.
- **Coaching — DONE, owner-only.** Computed from the real shapes (bulge/dent reading, the Lab's three line patterns incl. the survivability line) in `coachingFor()`; stored on the report; **explicitly excluded from the share copy** (test-pinned).
- **SHARE — DONE.** Facts-only copy via the game's existing clipboard pattern (War Room / Alliance Doctrines `navigator.clipboard.writeText` + copied/failed feedback states). No coaching, no bench state.
- **THE BENCH — DONE.** Condition on a notched slide-rule lever (Worn ×0.82 / Fresh ×1 / Upgraded ×1.15 — the Lab's bench numbers) + hero-level round dial (−3..+3, +3/level/line, the Lab's dial formula), recomputing lines-won (filed vs rehearsed) over the real filed shapes; labelled "REHEARSAL — NOT THE FILED RESULT" in the header and again under the projection line. Hero levels are not in filed data — the dial is a delta, exactly as the Lab modelled it.
- **Oracle daily message — VERIFIED, left as-is.** The game's Oracle daily word ALREADY lands in the mail: `oracle-rite.ts` sends "The Daily Word — {Oracle}" (category announcement, blessing line included) via sendMail. No second copy routed; no duplication.
- **Square conversions:** squad grid tiles → standing troop figures; bench steppers → notched slide-rule lever + round hero dial; save/share rect buttons → seal on the report / ink block on the cream face. Mail rows stay Panel rows — they belong to the mail face's own skin (per mapping item 13).
- **Tests:** mailbox.test + mailbox-saved.test + battle-report-mail.test + chorus-report + raid-resolution + go-there + oracle-rite = **75 pass / 0 fail**. None of the 31 known-baseline fails (fails-9c2866a.txt) are in these suites; no new failures. Full typecheck NOT run (central gate owns it, per brief); components transpiled clean via bun build. Type spots to watch at the gate: the test file's weapon `family`/`fobStage` casts (`as never`), and `benchShape`'s tuple cast.
- **GAPS (named, not faked):**
  1. **Saved toggle has no server fn.** The flag, the purge law and the verb live in mailbox.ts and the sheet's toggle writes through to the client state copy + session state — but persisting it across a server reload needs an `engine.setMailSaved` wrapper + a `toggleMailSavedFn` in api.ts (shared files, outside this crew's ownership). Until then a save toggle does not survive a reload that refetches state.
  2. **Lab pentagon axes / defense stacks / hero levels / per-squad casualties do not exist in filed battle data** (see above). Drawing the Lab's exact pentagon needs the battle engine to file per-kind casualties + weapon-axis + Shield/Armor/Hull stats at resolution — a battle-engine change, not a mail change.
  3. **raid-resolution.ts defender mails remain plain text** (ownership, above).
- **GAP CLOSURES (mail finish crew, Nov 23 2026 — build only, NO pour):**
  1. **Gap 1 — CLOSED by bbbf2c7.** `engine.toggleMailSaved` wrapper (advance + `setMailSaved`, "Message not found." on a miss) + zod POST `toggleMailSavedFn` in api.ts on the exact markMailRead/deleteMail pattern, exported with the other mail fns; the Mailbox sheet toggle fires it via `onAction` when a token is present and keeps its optimistic local override. Verified by read + the mail suites below: the flag now persists server-side and survives a state refetch. Purge law untouched.
  3. **Gap 3 — CLOSED by 7c69bce.** Both defender battle mails in `raid-resolution.ts` (main colony + sub colony) now attach `mailReportFromRaidResult` built from the APPLIED truth (loot actually deducted, garrison losses actually bled — not the attacker's claimed payload); the sub-colony report names its place as the zone. Stood-down mails stay plain — no fight, no invented report. (Note: 7c69bce's commit message calls this "Gap 2"; it is this gap 3 — the checkpoint numbering governs.)
  2. **Gap 2 — CLOSED IN PART by the additive stretch (541698d + 59b7020); the remainder stays named, with the reason.** What closed: (a) `BattleSideReport` gained OPTIONAL additive slots only — `heroLevels`, `squadCasualties`, `damageByFamily`, `defenseStacks` (+ `BattleDamageFamily`/`BattleDefenseStacks` types); existing report consumers unaffected. (b) Hero levels are now FILED at battle resolution: `buildReport` copies them by value from the commit-time hero snapshots (the snapshot is the lock — a later level-up cannot rewrite a filed report; no live references in the filed record). (c) The mail face is wired end-to-end for all four: it PREFERS the real pentagon (Kinetic/Beam/Pulse/Explosive/Chorus family shares, `shapeSource: "real"`) when BOTH sides filed a complete `damageByFamily` cut, falls back to the derived axes (labelled by what they are) on any partial/absent cut, and renders filed hero levels, per-squad casualties, and Shield/Armor/Hull stacks in the face + share copy only when present. Four new tests in battle-report-mail.test.ts pin the preference, the fallback, and the by-value copies. **What remains open, and why:** `squadCasualties`, `damageByFamily`, and `defenseStacks` are defined and consumed but NOT populated by the current filing — the battle record holds no such data (casualties are per-side totals only, damage is never split by family, no Shield/Armor/Hull stacks are tracked anywhere in the engine). Filing them for real needs battle-engine instrumentation that measures damage-by-family / per-kind losses / defense stacks during resolution — a battle-engine build, not a mail change — and deriving them from unrelated numbers would break this item's nothing-invented law. The slots stand dormant so that build files them with no shape change.
  - **Suites (final, committed tree):** mailbox + mailbox-saved + battle-report-mail + raid-resolution + chorus-report = **43 pass / 0 fail** (battle-report-mail now 11, incl. the 4 stretch tests). War/battle sweep (src/game/war/ + battle-entry/rewards, battles-window, after-action, raid-inbox, raid-resolution, mail suites) = **1364 pass / 10 fail**; all 10 fails are pre-existing: 8 sit verbatim in the known-baseline file (fails-9c2866a.txt) and the 2 "turret slice 2 — EMP field" fails were proven present on this branch's clean tree with the stretch stashed (they are not in the 9c2866a baseline file, which was recorded on a different tree — field-logged). No new failures from bbbf2c7 / 7c69bce / 541698d / 59b7020. Full typecheck NOT run (central gate owns it); touched files transpile clean via bun build. Scratch `site/diag-run.ts` deleted, never committed.

### 1. Command Center (rooms 1+2 crew, Nov 23 2026 — build only, NO pour)
- **Files touched (owned only):** `site/src/components/rooms/CommandCenterRoom.tsx`, `site/src/routes/play.tsx` (the two room invocation lines + `saveFormationPlanFn` import). Commit 3335830 (shared with Barracks, below).
- **Controls → verbs (all real):**
  | Drawn control | Real verb / data |
  |---|---|
  | Globe canvas (drag/touch-spin, idle auto-rotate) | `buildGlobeMarkers(state, now)` — the World globe's own derivation (colonies/sites/chorus/satellites/raids/beachheads); Lab colour law applied by layer (alliance purple, chorus/raids red, sites/husks amber, rest blue) |
  | Tap a holding | Record read on the table's rim (label + sublabel, carved text — no plate) + door: satellite→`room-satellite`, beachhead→`beachhead`, raid→`battles`, else→`world` (all `switchTab`) |
  | Table face district lights (drag-spin, facing lights) | Real jumps (`switchTab` to the room/world/battles tabs); facing district shows its real read (troops at home, eyes awake, moving count…) |
  | CommandOverview lines under the rim | `commandOverview(state, now)` rows; each line fires its own `CoDoor` (tab doors direct; scroll doors land on the Cradle, their home surface) |
  | NAV board keys (right console) | Same real district jumps |
  | Radar scope + rim −/+ (60/120/240 m) | Tower read is REAL: `radarTowerHeld` over the player's beachheads; zoom steps are the scope's own rim steps |
  | Officer figure (left, at his Lab post) | `openWindow("help-guide")` — the officer/ask seam |
  | Officer ON/OFF switch | The REAL Settings toggle: `setDeviceAdjutantPopups` (device record); OFF = the figure does not stand (gone, not muted) |
  | Doors along the wall | Camp doors = real `switchTab` navigation (replaces the Lab's decorative chips) |
- **Square conversions:** focus/globe plate → record read on the table's rim as carved text · COMMS/NAV rectangular boards → keys worked into the painted right console · officer chip → the standing figure himself is the tap target · doors row chips → wall door words · leave card → the shell's leave door (foundation).
- **GAPS (named, not faked):**
  1. **COMMS formation calls have no standalone verb.** Wedge/Line/Column/Echelon/Dispersed/Turtle exist only as battle-scene voice commands (scene-local, `war/voice-command.ts`) and playbook plays; nothing callable stands outside a live battle. The console keys are therefore DOORS to the Formation field where calls are given, labelled "calls are given on the field" — they never pretend to fire a squad. A colony-level comms-call verb is game work not in this pass.
  2. **No contact feed stands on this surface.** Ground radar contacts exist only inside a live ground fight (`ground-radar.ts radarContacts` needs the fight's member set + hero pose). The scope shows the real tower-held verdict and says plainly where contacts read, instead of spawning the Lab's random contacts.
  3. Globe rendering is a flat-shaded canvas sphere with the real markers — the game's textured globe skin (`globeSkinFor`) is not reused here; the markers, positions and colours are the real ones.

### 2. Barracks (rooms 1+2 crew, Nov 23 2026 — build only, NO pour)
- **Files touched (owned only):** `site/src/components/rooms/BarracksRoom.tsx`, `site/src/routes/play.tsx` (shared commit 3335830 with Command Center).
- **Controls → verbs (all real):**
  | Drawn control | Real verb / data |
  |---|---|
  | Iron-ring dial (drag turns, tap steps) + edge ghost figures + claw-mark names | The REAL roster band (`war/troops` over `state.troops.home.roster`): selection cycles Warden/Bulwark/Longeye/Reaver/Thunder |
  | Hologram (drag the figure himself) | Real cuts (`BARRACKS_TROOP_CUTS`); facing from drag; Warden swaps to his true back cut at the rear arc |
  | Wall carve | Real numbers: `TROOP_JOBS`, at-home count + tier spread (`rosterByType/rosterByTier`), `TROOP_RANGE_M`, `supplyWeight`, OFF/DEF = `weaponStats` of the kind's weapon family at the colony's BUILT tier (`state.armory`) |
  | Bulge pentagon (tap cycles SMALL→FULL→LARGE) | SVG from five real derived axes: Power (weight × tier-power at the roster's average tier), Range (/1000 m), Numbers (share of roster), Weight (/2), Tier (average /4) — labelled by what they are |
  | DISTANCE stone | Cycles figure scale NEAR·FULL → FIELD·220 → FAR·110 (the Lab's squint steps) |
  | Radar set in the rock (tap cycles ×1/×2/×4) | Real `radarTowerHeld` verdict; no tower = says so |
  | SLEEPING QUARTERS door / THE CAVE door | Face swap; quarters face wears the real `barracks-sleep.webp` painting (Draconian; other races keep the resolved family skin — no fake painting) |
  | ARMORY rack tags + ‹ › knobs | `raceFamilies(state.race)` + `state.armory` built tiers; the selected weapon's tag reads `modelName` + OFF/DEF/precision/logistics from `weaponStats` at its built tier |
  | OFFICER'S FIELD SLATE (on the table's surface) | First standby formation's real plan (`formation.plan` or `defaultPlanForFormation`); figures drag on the table; the SAVE stone fires `saveFormationPlanFn` via play.tsx `act()` |
  | POST stones + bench name stones | The game's real posts: `ESCORT_FIELDS` via `assignedEscortId`; bench = `state.earnedHeroes` sorted best-first by `hero-placement` rank for the chosen post; tap appoints / stands down through `assignFieldHeroFn` (one hero, one post — enforced by the game's own verb) |
  | Bulge sub-door | Opens the Mailbox (Battle Reports' ruled home) |
  | Wall doors (quarters) | Camp doors = real `switchTab` navigation |
- **Square conversions:** Armory panel → weapons hanging as tags on the rack itself, read on the tag · appointment panel → post stones at the quarters' foot + bench as standing name stones beside the post · posts bar chips → the post stones · Field-slate panel → the flick-field played on the table's own surface · leave panel → the cave mouth (shell door) + the Cave door in the quarters · stats carve box → carved text directly on the cave wall.
- **GAPS (named, not faked):**
  1. **No back cuts for Bulwark/Longeye/Reaver/Thunder** (the Lab's own named art gap, carried in): their holograms carry the front cut around the spin, and the cave says so under the figure. Warden alone turns front-to-back truly.
  2. **The Lab's OFFICER / DRILL / QUARTERMASTER posts do not exist in the game.** The quarters' posts are the game's six real appointable fields (Helm/Exploration/Barracks/Sanctuary/Lab/Beachhead) — real appointments with real rules, not the Lab's three invented chairs.
  3. **Cave radar has no contact feed on this surface** (same ground-fight-only limit as Command's scope): it reads the tower verdict + range steps honestly.
  4. The Field Slate edits the FIRST standby formation only; choosing among formations lives in the Formation room. MUSTER is not in the Cave — mustering stays on the Troops tab (the Cave is the roster's home, not a second muster desk; no duplicate verb surface).
- **Tests (both rooms):** troops + troops-tab + barracks-hero + escort + formation-plan + formations + formation-entry + hero-placement + command-overview + command-overview-wiring = **172 pass / 0 fail**; globe-layers + help-guide = **107 pass / 0 fail**. None of the 31 known-baseline fails (fails-9c2866a.txt) are in these suites; no new failures. Full typecheck NOT run (central gate owns it); both room components + play.tsx transpile clean via bun build.
- **FOUNDATION REPAIR (this crew, commit a6300e8):** foundation commit 738a4c4 shipped `walkthroughs.ts` with a duplicated `];` — the tree did not parse at HEAD. One duplicated line removed; field-logged with a suggested parse gate.

### 3. Forge (rooms 3+4 crew, Nov 23 2026 — build only, NO pour)
- **Files touched (owned only):** `site/src/components/rooms/ForgeRoom.tsx`, `site/src/routes/play.tsx` (Forge/Shipyard hunks only). Commit 0ff5c28.
- **Controls → verbs (all real):**
  | Drawn control | Real verb / data |
  |---|---|
  | TEMP needle (painted centre 44.3%/58.7%) / PRESS needle (67%/62%) | Driven by the REAL production state (`ensureProduction`): a running job heats TEMP by its progress; PRESS reads job/pump state; idle = BANKED |
  | Canvas fire over the painted furnace mouth + state word | Flame intensity = the running job's heat/progress; word = BURNING + job name + % / BANKED |
  | Five stock dials (console seats) | `production.materialCount` over the player's real stores (embers/warplate/plasma/chipsets/dust); needle + count on the dial; picked job raises a teal NEED tick on each dial it consumes; SHORT flagged on the dial itself |
  | Bench job faces REFINE / COMPONENTS / TEMPER + coal lever (START THE BURN) | REFINE → `productionRefineFn` (alloys→warplate, batch stepper) · COMPONENTS → `productionStartFn("component", picked)` with the five component kinds as tools on the bench (bill + held count read) · TEMPER → `refinePlasmaFn` (25 embers→1 plasma, Plasma Refinement research gate stands) |
  | Forge roll ingots on the bench | `FORGE_RECIPES` → `forgeRollFn` (ForgeViews verb); newest piece's melt tag → `forgeMeltFn` at `meltRefund` |
  | Worn pieces on the bench | Remnant repair → `productionRepairFn` at 40% of the build bill (ProductionBench verb) |
  | RESTOCK crate (drawn carrier at the bench's right) | `productionSyncFn` — lands the line's finished jobs into stores/parts; also fired once on room entry (ProductionBench discipline) |
  | Bellows handle (PUMP, press-and-hold) | The Lab's tending gesture: flares the fire + flutters PRESS while held; presentation only, spends nothing |
  | Side arches | Barracks (left) / Shipyard (right) = real camp navigation |
- **Conversions (game numbers win):** the Lab's bench economy (REFINE 24s→8 warplate for embers+dust, COMPONENTS 36s→chipsets, TEMPER 18s→plasma) did NOT cross — the game's bills/clocks govern and the bench face states them (2 alloys→1 warplate instant refine; component bills + minutes from `COMPONENT_DEFS`; temper = the standing 25-embers plasma refinement). Lab stock-bank box → dials seated over the painted console · console strip → bellows handle / coal lever / bench tools · bench panel → jobs laid on the bench surface · state plate → the furnace's own state word over its mouth · vertical door rects → the painted arches.
- **GAPS (named, not faked):**
  1. **No STOP/cancel verb for a production job exists in the game** — a started job runs to its readyAt and lands via RESTOCK/sync; no STOP control is faked on the furnace.
  2. **RESTOCK's Lab form (free top-up of stores) has no game verb** and none was invented: the in-room RESTOCK is the game's real stock-landing verb (sync). Stores rise by work landing, never free.
  3. PUMP/STOKE heat is a read of job state, not a second tending economy — the game's jobs are server-timed and do not slow when "heat falls"; the Lab's teal-band pace law does not cross.

### 4. Shipyard (rooms 3+4 crew, Nov 23 2026 — build only, NO pour)
- **Files touched (owned only):** `site/src/components/rooms/ShipyardRoom.tsx`, `site/src/routes/play.tsx` (Forge/Shipyard hunks only). Commit 0ff5c28.
- **Controls → verbs (all real):**
  | Drawn control | Real verb / data |
  |---|---|
  | HULL WHEEL (console slide) | The game's real catalogue `SHIP_CLASSES` (7 classes — the game governs; the Lab wheel carried 6 bench classes, Herald is the game's seventh); tap/slide picks the hull on the cradle |
  | Cost dials + build clock | `SHIP_COST` + `shipBuildDurationMs` at the factory's real level (`ensureShipyard(alliance).level`, else personal Lv 1); needle = have/need from the player's real stores; SHORT spelled on the dial |
  | BUILD lever | `orderShipFn` — solo scout on the personal yard, warships on the alliance factory (`allianceOf(state, gameId)`); blocker hints read `shipCostBlocker` before firing |
  | BUILD BOARD (standing board, cradle's right) | Its face IS the list: class lines with spine build times (tap = wheel to that class) + the real queue (alliance + personal) with progress; Join-build-crew line → `contributeShipFn` |
  | LOADOUT BENCH (cradle's left) | The gear locker's real pieces (`ensureSalvage`) laid on the bench as objects; tap fits to the command ship via `applyVehicleFitFn` (`fit-gear-gun` / `fit-gear-plating` / `fit-tool`, at base); fitted read from `shipLoadoutRead`; empty locker = an honest empty bench |
  | The window | Selected hull's REAL game ship art (`shipArtUrl`) on the cradle, touch-spin by dragging the hull herself (drag turns her; past edge-on the single-view art carries around mirrored, the Barracks carry-around) |
  | Yard plate under the glass | Real cradle/queue state: head build name + % + time left + book size, or cradle-empty line + fleet count |
  | Side arches | Forge (left) / Command Center (right) = real camp navigation |
- **Square conversions:** console box → wheel/dials/lever worked as the painted console's own parts over the skin · build-board panel → the standing board's face is the list · loadout panel → fits as objects laid on the bench · yard plate → text seated under the window glass · vertical door rects → the painted arches.
- **GAPS (named, not faked):**
  1. **The Lab's live three.js assembling-hull cradle is NOT re-implemented** (checkpoint mapping gap, stands): no welding animation, no procedural hulls — the window is real ship art + touch-spin.
  2. **No cancel/refund verb for a ship build exists in the game** — a queued build runs to doneAt; no cancel lever is faked (the brief's "cancel-refund per the game's rules" resolves to: the game has no such rule today).
  3. **Tender art is owed for every race** (`shipArtUrl` returns null): a Tender on the cradle reads by name + race-hull specs, no invented art.
  4. The Lab's abstract fit toggles (beam turret / armor skirts / cargo pods) have no game verb as toggles; the bench carries the game's real fitting path (locker pieces) instead.
- **Tests (both rooms):** production + shipyard + forge suites = **67 pass / 0 fail**; click-law = **7 pass / 0 fail**. None of the known-baseline fails (fails-9c2866a.txt) are in these suites; no new failures. Full typecheck NOT run (central gate owns it); both room components transpile clean via bun build. Type spots to watch at the gate: ShipyardRoom's `state.resources.mats[race as keyof …]` cast and ForgeRoom's `ProdCost` bill literals.

### 5. Buggy Cockpit (rooms 5+6 crew, Nov 23 2026 — build only, NO pour)
- **Files touched (owned only):** `site/src/components/CockpitDash.tsx` (skin layer), `site/src/components/GroundView.tsx` (seat wiring), `site/src/game/ground/cockpit-dash.ts` (+ tests), `site/src/game/i18n/device.ts` (snapback switch, shared with Ship), `site/src/components/rooms/BuggyCockpitRoom.tsx`, `site/src/routes/play.tsx` (room-buggy invocation line). Commits e7144e9 (model+device), fae6646 (GroundView), cc7cfbb (dash), d87f543 (rooms, shared with Ship).
- **LAYER 1 — the skin on the real seat.** Where the Lab painting exists (Draconians), `CockpitDash` wears `cockpit-skin.webp` full-bleed over the real GroundView canvas — its glass is transparent (alpha verified), so the REAL world stands behind it; the Lab's mock three.js world did not cross. Furniture seats are % of the painting's object-cover box, tracked live (ResizeObserver), so cuts/needles track the painting at any screen size. Other races keep the standing plate dash untouched (no painting borrowed — Race-Fit).
  | Drawn control | Real verb / data |
  |---|---|
  | Wheel cut (painted seat, bottom centre) | TURNS with the real steer (frame record = the judges' steerIn, follow law unchanged) AND drag-steers: its channel (`dashSteerRef`) sums into the very steerIn `stepBuggy`/`stepShip` consume; release = hands off (0) |
  | Throttle cut (painted quadrant, right of dash) | Rides the real drive input — `CockpitFrame.throttle` published per frame (the signed buggyThrottle the judge steps on); display-only because the buggy's throttle IS the drive stick (no latch setting exists to set) |
  | Aim stick cut (right seat) | Tilts with the real aim (`aimRelDeg` = look yaw − buggy heading, clamped to the stick's ±30° travel); drag feeds the loop's own `pushLook` pipeline — it aims the real gun |
  | FIRE on the stick head | `firePressCore`/`fireReleaseCore` — the fire pad's press logic lifted verbatim into GroundView body level (seated refusal at idle, hold to fire, 500 ms double-tap auto latch, pack gate spoken on the press; Fire Control law: the gun eats the real pack through the standing vehicle-fire path). The pad itself now calls the same core and keeps its capture + firing-thumb steering |
  | Painted gauge faces SPEED / FUEL / HULL (Lab hubs 30.2/64.6 · 46.8/64.9 · 62.6/64.8) | Live needles from the frame record: speed (pegged at the 80 mph law base), active tank fraction (`cockpitPowerRead`), hull fraction |
  | Radar binnacle | The ONE shared `RadarDiscGlass` on the standing disc model, re-seated onto the painting's radar hub (top-left); tap glass expands in place, tap mark designates + sets course (unchanged seams) |
- **LAYER 2 — the camp stage.** The room stands on the shell skin with the wheel/stick/throttle cuts at their painted seats and her shared doom-buggy cut at the room's edge. Read = her REAL parked record (`state.vehicleMachines.buggy`: ground, hull %, gun feed aboard, wreck word). **GET IN** is worked into the wheel → navigates to the beachhead (her real ground door; Take-the-ground stands the player beside her) + a Cradle home-ground door. No fake drive in the room.
- **Square conversions:** the dash's riveted plate slab stands down under the painting (the painted dash replaces it; the text gauge row stands down with it — painted faces + needles carry the reads) · the floating FIRE pad gains its on-stick seat in the buggy (the pad itself still stands as the seat's standing trigger — one press core, two handles, named here so the duplication is visible and deliberate) · radar chips → the glass seated in the painted binnacle.
- **GAPS (named, not faked):**
  1. **FLARE has no verb anywhere in the ground system** (grep-proven: no flare/countermeasure handler in GroundView, CockpitDash, or the ground model — only art/help/sound mentions). The painting's FLARE button carries NO hotspot and no dash button was built. Flares are ruled (Nov 22) but unbuilt in the game; building the flare system is game work, not a skin wiring.
  2. **No programmatic seat-in exists** — boarding is walk-up proximity only, by law (Free-Travel). GET IN therefore navigates to the machine's real door (beachhead ground / Cradle home ground) and the room says so in carved words; the last metres are walked, as everywhere.
  3. **GEAR gate / SILENT toggle (Lab) have no game verb** — the buggy has no reverse-gear state (signed throttle IS reverse) and no silent-run switch (battery running is already the silent mode, read on the dash). Not faked.
  4. The Lab's step-out RACK panel (gun swap + loading on foot) is not duplicated in the room — gun fitting lives in the game's real vehicle-fit window / keeper paths; the room's one verb is GET IN, per the brief.
  5. Needle/cut seats are % of the cover box (exact on the painting); on extreme aspect ratios object-cover crops the painting's edges and the outer seats crop with it — the painting's own law, not a misalignment.

### 6. Ship Cockpit (rooms 5+6 crew, Nov 23 2026 — build only, NO pour)
- **Files touched (owned only):** same shared set as Buggy (CockpitDash / GroundView / cockpit-dash / device.ts) + `site/src/components/rooms/ShipCockpitRoom.tsx` + play.tsx room-ship line. Commits e7144e9 · fae6646 · cc7cfbb · d87f543.
- **Battle CockpitFrame — READ, NOT EDITED.** The battle canopy (`BattleScene/CockpitFrame.tsx` + `war/cockpit-theme.ts`) is a different seat (the hovering command ship over a battle, pointer-transparent frame, its instrument deck struck by Hans Nov 2 2026). The Green Halo skin's application is the FLIGHT seat (CockpitDash in GroundView), which is where it landed; the battle frame already defaults to the halo-green theme. No edit was required, so none was made.
- **LAYER 1 — the skin on the real seat** (Draconians; other races keep the plate dash + yoke):
  | Drawn control | Real verb / data |
  |---|---|
  | Jet stick cut (painted seat, lower-left console) | Rolls with the real BANK and rides push/pull with the real PITCH (the standing yoke follow law, now turning the cut instead of the SVG yoke) — the attitude the jet stick actually produced |
  | Thrust lever cut (THRUST quadrant) | DRAG sets the real throttle (`shipThrottleRef` via `onThrottleSet`, autopilot cancelled by hand, same as the seat's standing lever); the cut rides the setting when R/F keys or autopilot move it |
  | Painted dash buttons COMMS / NAV / SYS / WEAP (top-right, painted seats) | COMMS → `openWindow("comms")` · NAV → the seat's real nav book (`setNavOpen`) · SYS → `openSeatRecovery("ship")` (the seat's systems/rescue door) · WEAP → `openLogisticsWheel()` (the seated ship's real paint/jam/sweep wheel) |
  | Painted bottom LCDs (Lab seats 20.1 / 42.6 / 64.2 / 85.6 % at 95.35 %) | Real values in green mono over the painted screens: ALT (m) · SPD (km/h) · HULL % · PWR % (tank frac) — conversions named below |
  | Painted gauges TEMP / PWR (Lab hubs 62.5/84.3 · 78.5/84.6) | Needles: TEMP's seat carries engine LOAD (the throttle setting), PWR carries the active tank's fraction |
  | Radar (painted binnacle, top-left) | The shared glass on the standing model, seated on the painted hub; tap expands (sizable/zoomable per the cockpit ruling — the disc's own rim/range law is unchanged) |
  | FIRE (standalone) | The pad's press core (hold / double-tap auto / pack gate), PLAYER-MOVABLE: press-and-drag re-seats it, the seat persists per device (`unbound-ship-fire-pos`) — the Lab's deliberate exception kept |
  | SNAPBACK switch (drawn, at the Lab's seat) | REAL: writes the new device setting `stickSnapback` (device.ts, default ON = the standing camera law); GroundView's snapback step reads it every frame — OFF stands the machine down and the look holds its course |
- **LAYER 2 — the camp stage.** Stick/throttle cuts at their painted seats; GET IN worked into the stick → her real ground door (beachhead; Cradle home-ground door beside it). Read = her REAL parked record (`state.vehicleMachines.ship`: ground, hull %, feed, mode DOWN word, last pilot by name).
- **CREW POSTS — DONE on the Barracks pattern (reused, not reinvented).** The four painted stations on the console edge are tap targets for the game's real escort fields — PILOT→helm · GUNNER→barracks · ENGINEER→lab · LOGISTICS→beachhead (Enki's post) — with the bench standing as name stones beside the chosen station, best-first by `hero-placement` ranks; appoint/stand-down fire `assignFieldHeroFn` through play.tsx's `act()` (one hero, one post, the game's own enforcement).
- **LOGISTICS seat — the verbs that exist:** its station opens the seat's standing reads in the room: presence-grade picture truth (radar tower held over the player's beachheads — bearing/band-only law stated, no invented contacts), the real formation preset shelf (the player's filed formations by name) with its door to the Formation field, and the comms door (`openWindow("comms")`).
- **Square conversions:** yoke SVG → the stick cut at its painted seat · the seat stack's compact throttle slider gains its painted lever handle in the dash (the slider itself still stands in the seat stack — one setting, two handles, the standing pattern) · painted dash buttons are hotspots over the painting, not chips · LCD readouts sit ON the painted screens, not in a plate.
- **GAPS (named, not faked):**
  1. **PAINT→EXECUTE (Logistics) and Gunner hard-lock stay gaps** (checkpoint mapping, stands): the seated paint/jam verbs exist only inside the live seat's logistics wheel (wired to WEAP above); there is no planning-seat paint queue that executes on the officer's word, and no hard-lock verb anywhere. The room/stations land with the verbs that exist; nothing is faked.
  2. **FLARE and STEALTH painted buttons carry NO hotspot** — no flare system and no own-ship cloak verb exist in the game today (same flare gap as the Buggy). BOOST/BRAKE/STAB/DEPLOY/COUNTER/ARM painted toggles likewise: no corresponding ship verbs exist (brake = throttle to zero, which the lever does); no dead toggles were wired.
  3. **SHIELD / HEAT have no real ship state** — the flight model tracks hull + power only. The painting's SHIELD LCD seat therefore carries HULL % and its HEAT seat carries PWR %, each labelled by what it is under the value; the TEMP gauge seat carries engine load (throttle). Inventing shield/heat numbers was refused.
  4. **No programmatic seat-in** (same as Buggy): GET IN navigates to her real ground door; boarding is walked.
  5. Gunner seat as a separate full-screen turret room (Lab) is not built — the gunner's verbs in the game are the seat's fire + the logistics wheel; the station appoints the real post (above).
- **Tests (both cockpits):** ground sweep + escort + hero-placement + vehicle-power/persistence/loadouts + CockpitDash markup + device = **879 pass / 2 fail** — both fails (`machinery textures — bakes the full TEX set in order`, `the command center and THE DOOR — command pair at TEX.command`) are verbatim in the known-baseline file (fails-9c2866a.txt, lines 9 + 20); no new failures. Full typecheck NOT run (central gate owns it); CockpitDash / GroundView / both rooms / play.tsx transpile clean via bun build. Type spots to watch at the gate: CockpitDash's `rotorRef`/`leverRef` (HTMLElement vs img element refs), the seatRect style objects, and GroundView's `firePressCore` referencing `startFight` (declared later in the component body — closure-called only, the standing JSX-handler pattern).

### 8. Formation (rooms 8+11 crew, Nov 23 2026 — build only, NO pour)
- **Files touched (owned only):** `site/src/components/rooms/FormationRoom.tsx`, `site/src/routes/play.tsx` (the room-formation invocation line + the beachhead fns import, shared with Beachhead below).
- **Controls → verbs (all real):**
  | Drawn control | Real verb / data |
  |---|---|
  | The field (colony ground) + standing figures | The selected formation's real plan groups (`formation.plan`, else `defaultPlanForFormation` over its real loaded troops); figures are the shared troop cuts — never tiles |
  | Flick / drag a figure | Pointer drag; on release the Lab's invisible 6×4 cell snap (`cellOf`/`snapToCell` ported verbatim in shape) settles it — no visible grid, ever. Local until recorded |
  | RECORD carving (rim) | `saveFormationPlanFn` via play.tsx `act()` — carves the arrangement into the formation's filed plan |
  | Rim carvings (recorded formations) | Every formation stands as a carving; tap → the field sets to it; "KEPT IN THE ROCK" counts formations with filed plans. The game's four shape templates (`applyFormationTemplate`) stand as carvings beside them |
  | RESET FORMATION carving | The Lab's deck-trapped verb, now in the room: drops the draft, the field returns to the filed/doctrine arrangement |
  | Field code (carving's mouth) | Export/import on the room's own QF1 format (the Lab source's `formationCode`/`parseFormationCode`, ported to plan groups: type + invisible cell). Copy rides the game's clipboard pattern |
  | Long-hold a figure | His carve at his feet: real job/range/supply weight/count/entry clock, role stones (PLAN_ROLES — re-role, saved with the plan), Bulge pentagon from `groupSoakRead` + real numbers, axes labelled by what they are |
  | Comms stone (field's edge) | The standing squad (`war/squads` book) whose vector matches the selected group's role: name (`squadDisplayName`), composition, on-field order; SPEAKER speaks the line (device speech) — speaker-only, no mic |
  | Enki's bench (rim) | His figure (shared/enki.webp) + embarkation rows derived from the real group positions (cell + entry clock per group) |
  | Officer figure (Azazel-3) | Stands at the field's edge; tap → his line read from the real field state (groups standing / draft uncarved). In the empty state his figure is the door to the officer (help-guide) |
  | Radar unit (rim) | Real `radarTowerHeld` verdict over the player's beachheads; tap cycles the Lab's 400 m ×1/×2/×4 steps |
- **Square conversions:** squad pop-up card → stats carved in the ground at the figure's feet · comms plate card → carved comms stone at the field's edge · record/import input row → the rim carvings + the code carved at the field's mouth (one plain input line, no panel) · logistics bench panel → Enki's bench object with his figure standing by it · held banner kept as a cloth banner (the Lab hunt's own verdict) · the existing builders' square troop tiles are NOT touched (FormationsTab/FormationBuilder are other surfaces; this room's figures are cuts from the first line — named here so the conversion debt on those surfaces stays visible).
- **GAPS (named, not faked):**
  1. **PAINT has no verb for field squads.** The game's only paint verb (`paintTargetFn`) is the seated ship Logistics verb (ship position, feed, line of sight) — it cannot paint a squad on this field. Enki's bench names the gap in the room; no fake squirter was built.
  2. **Share-code split (field-logged).** The game's DOCTRINE- codes (`war/formation-share.ts`) carry playbook loads, not plan positions, so they cannot express this field; the room rides the Lab's QF1 format for positions. One unified code is proposed in the field log.
  3. **No per-squad life record exists** for standing squads — the comms stone reads name/composition/order truthfully and does not invent a life %.
  4. Comms speaker uses device speech synthesis (the game's standing tutorial-voice seam) until the cast real voice lands — the line is the squad's real data either way.

### 11. Beachhead (rooms 8+11 crew, Nov 23 2026 — build only, NO pour)
- **Files touched (owned only):** `site/src/components/rooms/BeachheadRoom.tsx`, `site/src/routes/play.tsx` (the room-beachhead invocation line, shared commit with Formation's wiring).
- **THE DOOR DECISION (this crew's, per the foundation's open item):** `room-beachhead` is the beachhead's FACE — the Lab ground skin hosting the standing beachhead's real verbs. The standing `beachhead` tab (BeachheadPage/BeachheadView) keeps working untouched. **One beachhead, two doors, no fork:** both doors read the same `state.beachheads` and fire the same `beachheadOrderFn` / `forwardBaseShipFn` / `forwardBaseLaunchFn` through play.tsx's one `act()` plumbing; nothing is duplicated or cached room-side. The Camp door lands here; the BottomNav door lands on the wide war; a stone in this room ("The wide war — the standing face") walks to the other door.
- **Controls → verbs (all real):**
  | Drawn control | Real verb / data |
  |---|---|
  | Mounds on the ground (real bunker x/y, depth, view state) | Tap selects; garrisons stand as troop figures (largest real garrison kind); board stones at the pad's edge read `beachheadSummary` counts + the last real column event |
  | Apron figures (home roster kinds) | Tap +1 stages a body against the real at-home roster (`rosterByType`); drag a staged figure onto the buggy loads her by hand, one body per drag |
  | The loaded buggy herself | The send control (Lab square hunt): tap with a mound chosen → `beachheadOrderFn` garrison/assault with the loaded counts (the game's column launch) |
  | Order stones on the chosen mound | garrison/reinforce/assault (staged force), relieve (fresh staged force), withdraw / withdraw-crew (free, zero counts), stock (depot amount stone 10/25/50), emplace (real turret-pack inventory kinds, `turretPackStateOf`/`packInventory`), dismantle / clear wreck per real emplaced kit (`bunkerDefenses`/`kitWrecked`) — all `beachheadOrderFn` |
  | Destination stones (forward bases) | Real `state.forwardBaseSites` on this front, named; chosen base: `forwardBaseShipFn` load (25/50/100 stone) + `forwardBaseLaunchFn` launch — the GO THERE of this room |
  | Columns on the road | The real `BeachheadColumn`s drawn at `columnPositionAt(now)` — arrivals come from the game, never a generator |
  | Enki at his post | His figure (shared/enki.webp), his line from real state (held counts, staged/loaded, last event; the post's keeper named from the real escort assignment), SPEAKER speaks it |
- **Square conversions:** board-lines plates → carved stones at the pad's edge · Enki plate → Enki standing at his post · GO THERE button → the loaded buggy herself (and the forward-base launch stone) · bunker action panels → order stones at the ground's edge · pad/apron dashed CSS → the apron is a worked area of the ground itself (staged figures stand on it), pad markings are the mounds' own ground.
- **GAPS (named, not faked):**
  1. **No load-amount dial on the buggy** — loading is one body per drag (by hand, literally); bulk loading stays on the wide war's panels. The hand law is honoured; speed is the cost, named.
  2. **Reposition / bombard verbs are not on this face** — `beachheadOrderFn` carries them, but the Lab room has no drawn carrier for cross-mound fire or men-moving-between-mounds; they stay on the wide war rather than be faked onto a stone. Named, not hidden.
  3. Turret-pack DEPLOY from the bench chair (`turretPackDeployFn`) is not duplicated here — emplace covers the mound's own kit from real pack inventory; the bench/ground pack chairs stay on their standing surfaces.
- **Tests (both rooms):** formations + formation-plan + formation-entry + formation-share + squads + go-there + turret-packs = **126 pass / 0 fail**; beachheads + slice1 + gt2 + figures + pack-wiring = **97 pass / 2 fail** — both fails (`capacity enforcement — conversion crew reinforce`, `assault crew overflow — crew under capacity`) are verbatim in the known-baseline file (fails-9c2866a.txt); no new failures. Full typecheck NOT run (central gate owns it); both room components + play.tsx transpile clean via bun build.

### 9. Radar (rooms 9+10 crew, Nov 23 2026 — build only, NO pour)
- **Files touched (owned only):** `site/src/components/rooms/RadarRoom.tsx`, `site/src/routes/play.tsx` (Radar/Satellite invocation lines + `waypointsSyncFn` import). Commit a74076a (shared with Satellite, below).
- **Controls → verbs (all real):**
  | Drawn control | Real verb / data |
  |---|---|
  | The holo (tilted shared colony ground) | Real posts stand at their bunkers' true normalized positions: held bunkers carrying an emplaced `radar-tower` (`bunkerDefenses` + `RADAR_TOWER_KIND`) filled, held seats hollow (Longeye watch cut); hero marker = his real presence stand when it is on the home ground (`HOME_GROUND_ID`) |
  | Mode levers on the emitter base — WATCH / DROP RADAR / DRAW RING | WATCH: tap ground plants a waypoint, tap post/mark reads + designates · DROP RADAR: tap a held bunker → `beachheadOrderFn` verb `emplace`, turret `radar-tower` (the bench's own verb, ZERO troop counts) · DRAW RING: six handles drag the ring radii by hand |
  | Range dial ×1/×2/×3 (emitter rim) | Steps the rim's eye read off the tower's REAL eye (`RADAR_EYE_M` 8,047 m × step) and the ring's scale |
  | SET WAYPOINT (tap ground in WATCH) / tap a mark | `addWaypoint` into the ground's real book (home book at `WORLD_WAYPOINT_SPAN`), persisted via `waypointsSyncFn`; tapping a mark seats it active (`setActiveWaypoint`) |
  | SET COURSE stone (on a selected post) | Designate → set course: a mark named for the post planted + seated active in THAT beachhead's own waypoint book — the verb that exists, per the mapping's JUMP gap |
  | GO › lever | Seats the home book's course, then opens the Cradle — the home ground's door, where the hero walks the ground to the mark |
  | Semira figure + speaker stone | Her line is computed from the real watch state (tower held? how many?); speaker fires `voiceEngine.cue` with speaker `semira` (the game's voice seam) |
  | Emitter rim (carved facts) | `radarTowerHeld` verdict + tower count over the player's beachheads; the no-feed honesty line (below) |
- **Square conversions:** mode lever row → levers standing on the emitter base · readout plate → facts carved on the emitter rim · action button row (JUMP/SET WP/GO/CLEAR) → the holo itself (tap ground = set mark), the GO lever on the base, the SET COURSE stone under the holo · Semira plate → Semira standing at the table, her line beside her · jump view → NOT carried: no such view exists in the game (see gap 1).
- **GAPS (named, not faked):**
  1. **JUMP THERE has no game verb** (mapping gap, stands): the room wires designate → set course (real waypoint books, per-ground) and names the instant jump on the rim itself. No fake jump, no jump view.
  2. **No live contact feed stands on this surface** — consistent with the rooms 1–2 crew's record: ground contacts exist only inside a live ground fight (`ground-radar.ts radarContacts` needs the fight's member set + hero pose). The rim says so plainly; NO deck-spawned traffic crossed. Consequently **knocks cannot be counted here** — a knock needs a contact crossing a line, and there is no contact stream outside a fight to cross one. Both arrive when a world-level contact feed exists.
  3. **The watch ring + post positions have no persistence in the game.** No perimeter-ring record exists anywhere; posts are emplaced kit on bunkers and move only by emplace/dismantle on the Beachhead. The ring is a session read (dragging its handles changes nothing in game state) and the rim names this. Wiring a ring record is game work, not a room port.
  4. DROP RADAR plants only on a HELD BUNKER (the emplace verb's own law) — tapping bare dirt answers with that law in words, never a silent no-op.

### 10. Satellite (rooms 9+10 crew, Nov 23 2026 — build only, NO pour)
- **Files touched (owned only):** `site/src/components/rooms/SatelliteRoom.tsx`, `site/src/routes/play.tsx` (shared commit a74076a with Radar, above).
- **Controls → verbs (all real):**
  | Drawn control | Real verb / data |
  |---|---|
  | The eyes on their SVG tracks | The REAL constellation (`game/satellites.ts`): one eye per covered node (`coveredNodeIds` — atlas rim + heart), stage from `satelliteStage(state, node)`; bodies wear the game's own satellite art `/art/satellite/satellite.webp` (the SatelliteResearchBody's art) — NOT the Lab's CSS glyphs |
  | Sites on the planet surface (the tap targets themselves) | Atlas nodes at their atlas positions; footprint glow radius/colour from the site's real stage — stage ≥ 1 covered, stage 0 DARK (dark read off the footprint, per the brief); numeral = stage, hollow `·` = dormant |
  | Drag an eye / its track | Nudges that eye's track phase (session read) + selects it — see gap 1: coverage does NOT move, and the rim says so |
  | CALL EYE TO GROUND stone | Selects the colony's own eye (`colonyNodeId(state)`) and centres its footprint ring on the colony site; the read states that node's true stage + reveal (`satelliteIntelForStage`) — dormant colony eye reads dark, honestly |
  | RAISE THE EYE stone | The REAL research verb: `satelliteTechFor(node, stage+1)` begun via `beginResearchFn` with a free active leader — the Circuit sheet's exact firing pattern; codices/job-already-running/no-free-leader gates answer in words on the rim (Button Law). Never accelerable, per satellites.ts law |
  | The alarm line (top of sky) | `state.raidAlarm` exactly as `checkRaidAlarm` built it — node name + stage-gated intel wording (presence/identity/full); nothing added |
  | Vesper figure + speaker stone | Her line reads the real coverage count, the colony node's stage, and the live alarm; speaker fires `voiceEngine.cue` with speaker `vesper` |
- **Square conversions:** coverage list (rect) → the footprints themselves on the planet (covered/dark read in place) · sat row chips → the eyes in the sky are the selectors · ground chips → the sites marked on the planet surface are the tap targets · readout/Vesper plates → the selected eye's read carved at the scope's rim + Vesper standing by the scope · CALL EYE button → a stone at the rim.
- **GAPS (named, not faked):**
  1. **Coverage is per-node STAGE, not orbital geometry.** `satellites.ts` keeps no pass positions, phases, or windows — an eye's place in the sky cannot change what it covers, in this room or anywhere in the game. Drag therefore moves the READ (which eye you look through) only; the rim names it. Real pass-based coverage is a satellites-system build, not a room port.
  2. **CALL EYE TO GROUND moves the read, not the sky** — for the same reason: no verb exists to re-task an eye's coverage to another node. The stone centres the colony eye's footprint and reads its true coverage; it does not pretend coverage moved.
  3. Satellite art: the game carries ONE satellite painting (`/art/satellite/satellite.webp`, + 2 terrain plates) — every eye wears it. Per-stage/per-node drawn satellite art is owed if Hans wants the eyes to differ; the Lab's CSS glyphs were NOT shipped as a substitute.

- **Tests (both rooms):** satellites-alarm + ground-radar + ground-radar-disc + longeye-radar + waypoints + sector-scan = **95 pass / 0 fail**; click-law = **7 pass / 0 fail**; circuit-signpost = **15 pass / 0 fail**. None of the known-baseline fails (fails-9c2866a.txt) are in these suites; no new failures. Full typecheck NOT run (central gate owns it); both room components + play.tsx transpile clean via bun build. Type spots to watch at the gate: RadarRoom's `TURRET_SPRITES[RADAR_TOWER_KIND as TurretKind]` cast and SatelliteRoom's `state.seasonId` read.

### 12. Operations (room 12 crew, Nov 23 2026 — build only, NO pour)
- **Files touched (owned only):** `site/src/components/rooms/OperationsRoom.tsx`, `site/src/routes/play.tsx` (the room-operations invocation line only). Commit ab2ba7b.
- **The scene:** the shell's planet-orbit skin torn open — peeled planet slabs at the rip's corners, `colony-ground-dark` inside the tear (organic clip-path, never a rectangle), a slow satellite-coverage wash sweeping the rip, one satellite glyph overhead per covered node, Azazel-3 standing at the rip's edge (tap → his line carved on the basalt, read from the real board count).
- **Controls → verbs (all real):**
  | Drawn control | Real verb / data |
  |---|---|
  | Sites standing in the tear (real troop cuts by node kind + doom-buggy at the Cradle) | The ONE Circuit: `generateAtlas` seeded exactly as CircuitPage builds it; positions from `circuit-island-map.ts islandPos` (the Circuit stage's own geography) normalised into the rip. Covered = `satellites.ts coveredNodeIds` + `satelliteStage` (cyan wash + lit mark); dark sites stand dimmed — dark is information |
  | Tap a site | Facts carved on the basalt strip under the planet (no plate): kind/zone, coverage + eye stage, skins on site (expeditions out at the zone with return clocks; battle forces both ways from `activeBattles`), quiet line when nothing stands there |
  | JOIN door IN the tear at a fighting site (⚔ roundel, rendered last/above the site figure — the Lab's render-order defect named and not re-created) + JOIN on the strip readout + JOIN on every basalt board battle row | The battle-join crossing that exists: `requestBattleEntry(battleId)` + Battles tab (battle-entry.ts), wired in play.tsx exactly as the Battles window / OperationsBoard host wire it |
  | LAUNCH gates at the rip's edge (GROUND SITE / EXPLORATION / RAID — arched gates in the scene, not rect buttons) | Open the launch face worked into the rip: destination named by tapping a site in the tear, coverage at destination read live |
  | EXPLORATION face: scientist stones (1…`state.scientists`) + LAUNCH THE TEAM | `launchFn` via play.tsx `act()` — the same verb CircuitPage's SiteLaunchPad fires |
  | GROUND SITE face: TO THE SITE ON THE CIRCUIT | `openCircuitForSite(zoneId)` — the Circuit stage focused on that site, where its full sheet + ground door stand (no second ground entry faked here) |
  | RAID face: party lines + LAUNCH stone + FORM A RAID PARTY + THE RAID DESK — WORLD | Real parties from `state.worldMap.raids` (status/ships/troops/target/landing clock); LAUNCH → `launchRaidFn` (shown only for a preparing party whose target is set); FORM → `createRaidFn`; the desk gate → World tab, where targets (colonies on other worlds) are picked on the globe |
  | ⚑ PLANT THE FLAG on the selected site (flag reads back on the site + strip) | `rallyCreateFn` via play.tsx (chorus-site for the heart, defense-point otherwise, launchAt +30 min); readback from `openRallies` — the same book the Rally surfaces read |
  | The basalt board (right column) | `opsBoard(state, now)` — the Operations Board's own derivation: YOU line first (`presenceStandLine`), count ("counted, never capped"), crossings with landing clocks (`CrossingRead.msLeft`), boots abroad, battles with JOIN, incoming raids with RESPOND → play.tsx's `respondToIncomingRaid` (the klaxon's own flow); every expedition out with its return clock carved under the readout |
  | Officer figure (Azazel-3) | His line from the real board (counts by crossings/fights/battles, or the quiet-tear line) carved on the basalt |
- **Information-parity check vs CircuitPage / OperationsBoard:** launches ✓ (expedition launch verb + scientists, the pad's own path) · expirations ✓ (expedition return clocks per site + full teams-out line; crossing landing clocks; raid lands-in) · raid facts ✓ (parties, incoming raids + respond, battles, boots abroad, crossings — all from opsBoard/battles-window/raids state, the same derivations) · site facts ✓ (coverage, zone, teams, battles per node). The Circuit stage keeps its node sheets / Who's-Here directory / contribution records — those are the map's desk faces and stay on the Circuit stage; this room links there per site rather than duplicating them. The standing circuit tab is untouched and reads/fires the same state (no fork).
- **Square conversions:** launch face (boxed panel) → a face worked into the rip itself, destination named by tapping ground · launch doors (rect buttons) → arched gates at the rip's edge · JOIN/RALLY rect buttons → JOIN as the site's own door in the tear, RALLY as a flag planted on the site · readout plates → facts carved on the basalt strip under the planet · formation/troop chips → the skins themselves standing in the tear.
- **GAPS (named, not faked):**
  1. **JOIN float-down camera crossing does not exist** (mapping gap, stands): JOIN rides the existing battle-entry crossing (Battles tab → scene). The room never stages a fake descent.
  2. **Fights abroad have no JOIN door here** — cross-world raid fights are entered from the raid desk/World, not battle-entry (their battles are not `activeBattles` on this world). The board lists them as facts; no door is faked onto them.
  3. **Raid targeting is not in this room** — targets are colonies on other worlds picked on the World globe; the RAID face forms/launches parties and walks to the desk. Naming a Circuit site as a raid target would invent a verb.
  4. **Rally lead time is fixed at +30 min** on the flag (the muster surfaces offer lead choices; the flag plants the standard call — changing the hour lives on the Rally surfaces).
  5. Site figures are kind-family cuts (Warden/Bulwark near, Reaver/Longeye rim, Thunder heart, buggy at the Cradle) — the skins that stand for a site's class, not a portrait of the exact force there; the exact forces read on the basalt.
- **Tests:** ops-board + battles-window + crossings + crossing-manifest + raid-targeting + raid-load + raids + war/rallies + rally-entry + rallies-window = **116 pass / 0 fail**; satellites-alarm + circuit-signpost = **32 pass / 0 fail**. None of the known-baseline fails (fails-9c2866a.txt) are in these suites; no new failures. Full typecheck NOT run (central gate owns it); the room component + play.tsx transpile clean via bun build. Type spots to watch at the gate: `state.worldMap?.raids` troop-sum reduce typing, and the `useT` translator passed to `presenceStandLine`.

## Gates
- [x] typecheck exactly 78 — guard + `bun run typecheck` + direct tsc read — **DONE Nov 23 2026 (gate-repair crew, commit 8e06a04):** the central gate read 95 (+17 over baseline); fixed per the classified list A–G (generated `routeTree.gen.ts` copied in uncommitted/git-ignored; Barracks `state.race` null resolved at source via `state.race ?? WORLD_CONFIG_PUBLIC.raceLock ?? "watchers"`; Beachhead `fb.ship.status` → the real `fb.ship.phase`; unused bindings/imports removed in Barracks/CommandCenter/Formation/Radar; battle-report-mail `toBeTruthy` rewritten in the 50d24c2 house boolean form). Verbatim results: `bun run typecheck` → "78 diagnostics … TYPECHECK-GUARD: OK"; direct `./node_modules/.bin/tsc -p tsconfig.typecheck.json --noEmit` → **78** `error TS` lines.
- [x] affected suites vs ~/workspace/tools/logs/fails-9c2866a.txt — no new failures — **DONE Nov 23 2026 (same crew):** mail/formations/squads set (battle-report-mail, mailbox, mailbox-saved, formations, formation-plan, formation-entry, formation-share, squads) = **109 pass / 0 fail**; barracks/beachhead set (escort, troops-tab, beachheads, beachheads-slice1, beachheads-gt2, beachhead-figures, beachheads-pack-wiring, supply-runs, forward-base) = **158 pass / 2 fail** — both fails (`capacity enforcement — conversion crew reinforce`, `assault crew overflow — crew under capacity`) are verbatim in fails-9c2866a.txt; no new failures.
- [x] sweep/towers pour DONE line landed + fleet verified on the 50d24c2 tree — **DONE:** pour record d62ea53 ("fleet 50d24c2 DONE fail=0"); fleet then advanced to 9bc0ab1 (timer-zero pour) before this merge — rooms-integration was merged up to wave-line tip 9bc0ab1 first (merge c225dac, clean, engine.ts auto-merged; timer-zero + mail seam suites 31 pass / 0 fail).
- [x] merge rooms-integration → wave-line in wave3-merge-wt; gate re-verified on merged tree — **DONE:** wave-line fast-forwarded to c225dac; guard on the merged tree in wave3-merge-wt: **78 diagnostics, TYPECHECK-GUARD: OK** (also 78 on the merged rooms-wt tree).
- [x] fleet pour (pipefail builds, missing-files check every leg, proj.py neutralize/restore TEST only) — **DONE, see pour record below.**
- [x] per-world /api/health serverBuild verified; pour record committed — **DONE, see below.**

## POUR RECORD — ROOMS INTEGRATION (Nov 23–24 2026)
Poured build: **c225dac** (merge of rooms-integration into wave-line; wave-line tip at pour time).
Every leg: `set -o pipefail` + `bash build-vercel.sh <world>` (exit 0) → `vercel-deploy.py`
(missing-files check in force on every leg) → /api/health stamp verified.
- TEST — the-unbound-draconians (draconians-world): proj.py neutralize → build → deploy → restore,
  restore verified by GET (rootDirectory "site", buildCommand back, outputDirectory ".vercel/output").
  Stamp **c225dac** (health status down/database = the standing Neon fault, Hans's side — not the pour).
- Production — the-unbound (watchers-beta): stamp **c225dac**, up, 7 players.
- Grays — the-unbound-grays (grays-world): stamp **c225dac**.
- Nephilim — the-unbound-nephilim (nephilim-world): stamp **c225dac**.
- Annunaki — the-unbound-anunnaki (anunnaki-world, ONE n): stamp **c225dac**.
- Ashtar — the-unbound-ashtar (ashtar-world): stamp **c225dac**.
Final sweep (all six hosts, 2026-11-24T01:58:05Z): every serverBuild = c225dac.
**=== FLEET c225dac DONE fail=0 Tue Nov 24 01:58:05 UTC 2026 ===**

What poured: the Camp hub (the Stringing in-game, twelve places + officer Tour), all twelve
operation rooms wired to real verbs on their Lab skins, and the battle-reports face in the
in-game mail (structured reports, saved-never-purge cap law, share, the Bench). Proving Ground
is the one room NOT integrated (named gap — no artwork exists to carry; see mapping item 7 and
Named gaps). All other gaps stand as named in the per-room records — none were faked past.

## Named gaps
- **FOUNDATION — officer cuts are one file (Nov 23, foundation crew):** in the Lab sources, the Formation/Operations/Stringing `officer.webp` (Azazel-3), the Satellite room's `vesper.webp` (Vesper), and the Radar room's `officer.webp` (Semira) are **byte-identical** (md5 15a1efa092ceb0e76e0f313f3b0710a1, 122,956 bytes). The registry copies them under their true names (`shared/officer|vesper|semira.webp`) and documents the identity in code, but Vesper and Semira have no distinct cut of their own in the Lab set — distinct officer art for those two posts is owed. Field-logged.
- **FOUNDATION — race-family fallback is thin (Nov 23):** only Command/Camp (cradle), Forge (forge), Formation (formations), and Operations (warroom) have an existing per-race `-skin.webp` family to fall back to. Barracks, Shipyard, both Cockpits, Radar, Satellite, and Beachhead resolve to shared ground/planet art or null on non-Draconian worlds until the owed race paintings (already named in RACE-FIT above) are drawn. The stages, furniture positions, and verbs are race-true; the walls are not yet.
- **FOUNDATION — two Beachhead doors (Nov 23):** the camp's Beachhead place opens the new Lab-face stage (`room-beachhead` stub), while the standing BottomNav Beachhead tab still opens the wide-war page. Both are real, but a player now has two Beachhead doors with different faces; the Beachhead room crew must unify them (the checkpoint's per-room mapping says the existing page is re-skinned as the Lab face — that crew owns the merge).
- **FOUNDATION — camp collage art (Nov 23):** the Stringing drew no dedicated place art; the camp's collages reuse room cut-outs, and Forge/Shipyard places use their room skins as roundels. If Hans wants painted place vignettes, that is new art, not a port.
- Plus the per-room gaps already named in the Mapping section (Shipyard live three.js cradle, Ship Cockpit paint→execute + hard-lock seats, Radar JUMP THERE, Operations JOIN float-down, Proving Ground not integrated).
