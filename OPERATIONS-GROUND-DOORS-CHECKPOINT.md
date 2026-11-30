I don't need so many rooms — I just need the Operations room.

# OPERATIONS FOLD — CHECKPOINT (Nov 23 2026, Hans's orders 21:10–21:18 EST)

Four orders, one pass, one pour:
1. (21:10) Ground doors standing in the Operations Room at the sites, taking the commander ON GROUND. ("Just put the ground doors in please and then it'll be done.")
2. (21:11) ALL Circuit information lives in Operations, parity proven item-by-item; then the Circuit RETIRES as a separate destination.
3. (21:14, corrected 21:16) The Satellite Room folds into Operations WHOLE and its standalone destination retires the same way. Hans's reason: "I've got room in there — why are we duplicating a page."
4. (21:18) Officer defect: the officer figure's tap did nothing; Hans expected to HEAR her. Fixed and proven below.

**Net effect: the camp stands at ELEVEN operations — Operations carries the Circuit and the Satellites inside it.**

Base: 2d71055 (rooms pour record) over c225dac. Build commits: dd66013 (the fold), a2374c0 (unused imports), 2cd8665 (en mirror + help-guide exemption), c3a5a49 (footprint tap-swallow fix).

## INSPECT-FIRST RECORD (what the room actually was before this pass)

- Sites stood in the tear as troop-cut skins; JOIN roundel at fighting sites; RALLY flag in the readout; three launch gates (GROUND SITE / EXPLORATION / RAID) at the rip's edge opened a launch face.
- GROUND SITE's face button walked OUT of the room to the Circuit stage (`onOpenCircuitSite`). **No door stood at any site.**
- EXPLORATION's face carried scientists + a coverage line only — NO eligibility check, NO bill, NO RiskModal, NO yield line, NO remedies (all of which the Circuit's SiteLaunchPad carries).
- Board crossings/fights/battles were plain carved lines — no manifest, no GO THERE doors, no battle clocks.
- The officer button (`ops-officer`, bottom-left, ~37px wide at phone width, z-[7] under the gates' z-[8] and face z-[9]) only set a text line. **No voice was wired anywhere in the room.** Hans's 21:18 report was exact.
- The real go-on-ground verb already existed: CircuitPage's NodeSheet door → `SiteGroundPage`, via the cross-surface bridge `game/presence-return.ts` (`requestReturnToAvatar(siteGroundId(zoneId))`, `site:<zoneId>`), routed by play.tsx to the circuit tab, whose CircuitPage is the ground HOST. The fold rides this verb unchanged — one ground truth, no fork.

## THE GROUND DOORS (order 1)

- A stone arch stands at every site whose ground resolves (`padZone` — CircuitPage's exact expression: `currentZoneForSlot(state.siteEcology, node.zoneId)` with ecology, else the ZONES catalog): ↓ + "GROUND", testid `ops-ground-door-<nodeId>`, at the site's left (JOIN keeps the right).
- The Cradle carries a home door (same testid shape) when `homeGroundOf(state)` exists, firing `onEnterHomeGround`.
- Each door fires the real verb: `onEnterSiteGround(zone)` → play.tsx `requestReturnToAvatar(siteGroundId(zone.id))` → the circuit ground host opens `SiteGroundPage` for that zone.
- The GROUND SITE gate face button (testid `ops-ground-door`) now reads "WALK THIS SITE — STEP ONTO ITS GROUND ↓" and fires the same verb; the site readout carries a WALK THIS SITE stone (testid `ops-walk-selected`).
- RALLY and JOIN are untouched, exactly as Hans praised them.

## CIRCUIT PARITY — ITEM BY ITEM (order 2)

Carried into the room (all facts read from the same state/functions CircuitPage, OperationsBoard, and SiteLaunchPad read):

- Site kind line + kind description; zoneFlavor text + heart note; spent-site ghost note (`ops-spent-note`); section ruin line (`ops-ruin-note`).
- Terrain form (siteFormForZone / glyph); satellite coverage line (see satellite fold).
- Tier block: Tier word, score, Richness / Position / Chorus, yields-per-day — from `node.importance` / `node.profile`, the pad's own numbers.
- Traces in the rip: atlas edges drawn (road solid / ruinPass dashed / severed broken), islandPos-normalized — the Circuit map's roads.
- Tier pips + 🔥 heart / 🔰 cradle sigils on sites; threatened home node (colony node + incoming raids) glows red with "🚨 inbound".
- `SiteStabilityRead` and `SectionSheet` (testid `ops-section`) in the readout; under-attack DEFEND stone.
- Exploration at pad parity: `engineHelpers.eligibility`, refusal wording via the pad's own exported `padReasonLine` (one wording, two surfaces — SiteLaunchPad now exports it + `PAD_BENCH_REASONS`), Risk line, THE BILL as carved NEED/HAVE lines, `SiteYieldLine`, remedies (supplies short → BUY SUPPLIES → store; bench reasons → GO TO THE BENCH → bench), 1200 ms commit lock, deep zones detour through `RiskModal` (same props the pad uses).
- Board: YOU line + HOME stone (`ops-home` → colony); `CrossingStack` manifest (cardBelow, idPrefix "opsroom", rootTestId `ops-crossings`); fights with GO TO THE PARTY (`requestCrossingReturn({kind:"raid", raidId})`) + `GoThereDoor`; glean ETA line; battles with side chip + `fmtClock` elapsed/left + JOIN; incoming raids RESPOND (unchanged).
- The World's Notice (testid `ops-worlds-notice`): contribution rank/score/earned-by; top-10 carved rows opening member facts in place (`ops-member-facts`: race, rank, score, cradle level, founded, breakdown, formula) + FULL RECORD stone opening `PlayerRecordSheet`; Hall of Records (count, carved search, away lines, POKE stones, MY RECORD, poke note, honest empty line) — from OperationsBoard's ContributionTab wiring, same API functions.
- Legend block (`ops-legend`): tier bands, ground kinds, traces, war states, satellite rules incl. season reset, earn-only line — the Circuit map's legend, carved.

**Named gaps (not faked):**
- War states in the legend are canon text; no per-node war-state data exists to wire (the Circuit map didn't carry any either).
- The float-down camera crossing (JOIN's cinematic) does not exist as a mechanism; JOIN fires the same battle entry it always did (play.tsx pin preserved byte-exact: `onEnterBattle` → `requestBattleEntry` + `switchTab("battles")`).
- WhosHereCard's honest empty state is carried by the Hall's empty-directory line; no separate card stands.

## SATELLITE FOLD — ITEM BY ITEM (order 3)

Facts and verbs carried (one truth — `game/satellites.ts` read and worked, never forked):

- Eyes for ALL covered nodes riding ellipse tracks over the tear (testid `ops-eye-*`, real satellite art, opacity by stage). Dragging an eye nudges the READ only.
- Footprints on sites: stage ≥ 1 cyan glow / stage 0 dark — dark = information.
- Raid alarm banner (`ops-alarm`) from `state.raidAlarm` with stage-gated intel wording.
- Per-site sky block (`ops-satellite-block`): STAGE_WORD (DORMANT / ONLINE / TRACKING / FULL PICTURE), "reveals {intel}" (`satelliteIntelForStage`), next climb with cost + duration from `satelliteTechFor` (stage 1 = 4 codices/3h, stage 2 = 8/12h, stage 3 = 15/24h) and the standing line "no token can hasten the sky" (climbs are never accelerable), job in flight (leader name + time left), codices/no-leader hints.
- RAISE THE EYE stone (`ops-raise-eye`) with SatelliteRoom's FULL guard set (job already researching → note; codices short → note with numbers; no free leader → note) — wired to the same `beginResearchFn` the Satellite Room used. CALL EYE TO GROUND stone (`ops-call-eye`) selects the covered site.
- Vesper's line (`ops-vesper-line`) + speaker stone (`ops-vesper-speaker`) firing `voiceEngine.cue` with speaker "vesper" — the Satellite Room's own speech pattern.
- Rim facts: awake count, season, and the honesty line that stage is not place.

**Named gap:** satellites.ts keeps no orbital pass positions — the eyes' track positions are the room's read of coverage, not simulated orbits. No satellite verb exists beyond RAISE THE EYE; none was simulated.

## RETIREMENTS — EVERY INBOUND ROUTE, DISPOSITION (orders 2 + 3)

- `switchTab` aliases `room-satellite` → `room-operations` as its first statement (context preserved; the origin stack records Operations, never a dead room). The `room-satellite` render branch is removed; `SatelliteRoom.tsx` is deleted (recoverable from git history).
- CircuitDetailsButton (en) now reads "More details in Operations" (i18n key `play.zones.circuitDetails` unchanged; es/fa/pt-BR/ru catalogues still carry the old translation — named translation debt, not silently rewritten).
- Nav slots: the circuit entry is removed (a comment stands in its place; "circuit" remains in NAV_IDS as the ground HOST id, not a browsing destination).
- Help guide: circuit entry → Operations (anchor `[data-testid='ops-rip']`, entry id kept as a search alias); room-satellite entry → Operations (anchor `ops-satellite-block`, id kept).
- Tutorial act "the-road-out": purpose + steps "the-circuit" / "walk-in" rewritten to route through Operations and its ground doors (step ids and `focus: "site-door"` kept — loadout-lesson.test.ts pins them; en catalogue mirrored byte-exact).
- Walkthroughs: room-satellite place renamed/rewritten; tab map `"room-satellite": "room-operations"`.
- CampStage satellite post → Operations (tourLine updated). CommandCenterRoom: satellite door → `{ tab: "room-operations", label: "Operations — the sky" }`; posts entry → room-operations.
- `openCircuitForSite` repointed: sets `opsFocusZoneId` + remembered return, opens Operations; the room consumes the focus (selects + pulses the site, `ops-focus-ring`).
- **Kept by design:** the `site:` presence-return routing to the circuit tab — that tab is the ground HOST (SiteGroundPage's home), not a browsing destination; and the "circuit" / "room-satellite" tab ids remain routable so no deep link dies.

## OFFICER FIX (order 4)

- The exact voice call on tap: **`voiceEngine.cue({ id: "ops-officer-…", line: <spoken line>, speaker: { id: "azazel-3" } })`**, fired in `officerSpeak()` in `src/components/rooms/OperationsRoom.tsx`; the engine is `src/game/voice/voice-engine.ts`. The spoken line is the carved line minus its "Azazel-3: " prefix — voice + text together, the spoken line is the caption, per the game's pattern.
- The officer rides the game's CURRENT speech path (speechSynthesis via the voice engine) until Hans's real-voice casting pick lands. No recorded voice was invented.
- Tap target: the button is now `min-h-[56px] min-w-[56px]`, z-[10] above the gates, with a 🔊 mark. Drive-measured target: 56×69px at phone width.

## THE TAP-SWALLOW DEFECT (found by the drive, fixed in this pass)

The first full drive's leg 5 failed: a verified touch on a ground door produced no crossing, while `el.click()` on the same door crossed cleanly. An event recorder in the drive named the cause: the touch landed on the satellite FOOTPRINT ellipse — a decorative aria-hidden div I had shipped **without `pointer-events-none`**; a neighbour site's footprint spilled over the door and swallowed the touch. Same defect class as Hans's dead officer tap. Fix (c3a5a49): footprint + focus ring are `pointer-events-none`. After the fix the recorder shows the touch landing on the door's own span and the crossing firing on a real touch. Field-logged with a suggested standing rule.

## RENDER PROOF (drive: site/flow-check/ops-ground-doors-drive.mjs)

Final run: **all 6 legs PASS** (fresh rig OpsRig007237, phone 390×844, local serve of the fleet build):
- Leg 2: 30 ground doors standing, 17 eyes overhead.
- Leg 3: site tap carves the full readout + satellite block + walk stone.
- Leg 4: officer tap carves "Azazel-3: …" (voice call above; audio cannot be screenshot — the call is named here as the proof).
- Leg 5: a real touch on `ops-ground-door-boneyard` crossed into `site-ground-page`.

Screenshots (site/flow-check/shots-ops-doors/), read with the crew's own eyes:
- `ops-1-room-doors.png` — the room: a GROUND arch at every site, traces, eyes overhead, launch gates, the board, the World's Notice.
- `ops-2-site-readout.png` — Boneyard Ranges selected: kind line, flavor, coverage line ("Covered — an eye is awake over it (satellite stage 1)"), tier block, yields.
- `ops-3-officer.png` — the officer's carved line in the readout after the tap.
- `ops-4-ground.png` — ON GROUND at Boneyard: site pool, deposits, extractors, site battery, the commander and squads standing on the ground.

Watch item, named honestly: at phone width the tear is crowded — 30 sites at atlas density, names truncate. The placement math is the stamped room's own; the doors and eyes add to the top strip. No layout change was made to what Hans stamped.

## GATES

- Typecheck **exactly 78, three ways** at 2cd8665: guard printed "78 diagnostics · undefined identifiers 0 · TYPECHECK-GUARD: OK"; `bun run typecheck` exit 0; direct `node node_modules/typescript/bin/tsc -p tsconfig.typecheck.json --noEmit | grep -c "error TS"` = 78. Re-verified at final HEAD c3a5a49 (guard OK, 78; direct count 78).
- Suites: full run 6256 tests. Targeted (circuit-signpost + ops-board-wiring + loadout-lesson): 35 pass / 0 fail. Two regressions from this change, both fixed in 2cd8665 (help-guide destination index — the test now exempts exactly {"circuit", "room-satellite"} by name with the Nov 23 ruling written in it; tutorial-i18n en byte-mirror — 7 keys mirrored). `src/game/` sweep: 26 unique fails in BOTH this tree and base 2d71055 — **zero new failures attributable to this change**. (The ground-model bake fail is flaky in both trees; the 9c2866a baseline file is two pours stale — field-logged.)

## POUR — FLEET UNIFORM ON 7021e01

Poured fleet-wide under pour-as-you-go, TEST leg first (proj.py neutralize/restore, GET-verified), every leg `build-vercel.sh <world>` under pipefail (BUILD_RC=0 on all six) + vercel-deploy.py with the missing-files check, /api/health stamp verified per world before the next leg. The tree was frozen from the first build to this record. One incident: the Nephilim build's exec session died in a service restart mid-build (partial local output, no process, Nephilim still serving c225dac) — the leg was re-built clean and then deployed; no world was ever half-poured.

| World | Project | serverBuild | Status |
|---|---|---|---|
| draconians-world (TEST) | the-unbound-draconians | 7021e01 | stamp landed; health "down / database" — the known Neon-side fault (unresolved, Hans's step); TEST logins/saves blocked, NOT a pour defect |
| watchers-beta (production) | the-unbound | 7021e01 | up |
| grays-world | the-unbound-grays | 7021e01 | up |
| nephilim-world | the-unbound-nephilim | 7021e01 | up |
| anunnaki-world | the-unbound-anunnaki | 7021e01 | up |
| ashtar-world | the-unbound-ashtar | 7021e01 | up |

**DONE — Operations fold poured fleet-wide, uniform on 7021e01, fail=0 — 2026-11-24T03:36:08Z.**
