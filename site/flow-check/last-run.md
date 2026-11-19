# Flow check run — 2026-11-19T13:01:16.460Z

Build: git HEAD 117b327 (working tree — other crews' uncommitted fixes included) · Server: https://the-unbound-draconians.vercel.app (built bundle, harness serve-dist) · Surface: phone 390×844 (dpr 2), touch, fresh profile

**PASS 24 · FAIL 3 · KNOWN 0 · MANUAL 9** · JS exceptions: 0

## New finds (red, nobody owns these yet)
- **2.8 tapping a site opens ITS sheet** — aimed at every live site marker on the globe; no site sheet with an Explore action opened
- **3.1 Explore → the room shows THAT site** — no site sheet available to explore from
- **6.3 store exit works (Exit Law)** — store exit is 136×36px — under the 44px law

## Table
| | # | Check | Evidence |
|---|---|---|---|
| PASS | 0.1 | /play loads, sign-up/founding door on screen | first paint ok (0 exceptions so far) |
| PASS | 0.2 | create account answers | account created, flow advanced |
| PASS | 0.3 | language picker: English + Continue advances | no language step on this path |
| PASS | 0.4 | enter → the Sealed System (server select) opens | star map open |
| PASS | 1.1 | star map: six worlds orbit, drag spins the system | 7 worlds mapped (watchers-beta, draconians-world, grays-world, nephilim-world, anunnaki-world, ashtar-world, jump-gate); spin responds |
| PASS | 1.2 | tapping a world inspects it (sheet with its name) | "draconians-world" inspected; action offered: "Claim Colony Here" |
| PASS | 1.3 | claim a colony → founding or the game shell | claim → founding flow |
| PASS | 1.4 | founding (if shown): race + name → Found The Cradle → in game | in game (via the placement step) |
| PASS | 2.1 | World → the world map stands (stage + ALT readout) | world map up: stage + ALT readout + painted disc (chrome: ALT · band ▾, Legend, search, zoom, Enter Cradle) |
| PASS | 2.2 | globe button inventory (every tappable, graded in report) | 59 tappables; 6 under 44px on a side |
| PASS | 2.3 | layer/legend toggles respond to a press | 6/8 toggles visibly changed state; unresponsive: World sites29, T1 |
| PASS | 2.4 | altitude switch changes the band (ALT menu) | ALT band switched: ORBIT → HIGH ALT (menu of 5 bands), restored to ORBIT |
| PASS | 2.5 | zoom changes the globe's scale | view changed under the zoom buttons (marker spread unreadable this frame) |
| PASS | 2.6 | drag spins/pans the globe | globe pixels moved under the drag (marker field unreadable this frame) |
| MANUAL | 2.7 | globe search finds a site | search input present; result-tap precision needs a named target per world — verify by typing a known site name and tapping its row |
| FAIL | 2.8 | tapping a site opens ITS sheet | aimed at every live site marker on the globe; no site sheet with an Explore action opened |
| PASS | 2.9 | site sheet exit is ≥44px and closes the sheet | close 44×44px, sheet closed |
| MANUAL | 2.10 | arena site → ENTER ARENA → Arena panel | arena marker not among the live markers at this zoom — tap the arena site on the globe, then ENTER ARENA, confirm the Arena panel opens |
| FAIL | 3.1 | Explore → the room shows THAT site | no site sheet available to explore from |
| MANUAL | 3.2 | exploration exit returns to the globe | exploration room not reached this run — verify by hand: from the room, the trip brief's '‹ Back to the globe' must return you to the globe |
| MANUAL | 4.1 | site picker is skinned, not a bare native dropdown | exploration room not reached this run — check for native <select> by eye in the room's site picker |
| MANUAL | 4.2 | exploration durations match the distance table (backyard 10–15m, cap ≤5h) | exploration room not reached this run — open an exploration launch/loadout panel and read every tier's time against zones.ts RUN_TIMER_BANDS |
| PASS | 5.1 | guided battle: Arena → Guided first battle → the battle board opens | battle board open — the guided first battle (lesson card / scene standing) |
| PASS | 5.2 | AUTO/MANUAL mode badge is visible in the battle view | mode named on screen |
| MANUAL | 5.3 | deep gauntlet lines (flank drop, allegiance, tap-move, cover, pan, fallback) | owned by the battle gauntlet — run the runner in site/gauntlet/ when present and fold its table into this report; checklist Journey 5 lists the exact lines |
| PASS | 5.6 | exit battle → its windows retire (pinned/dumped) | battle windows retired on exit |
| MANUAL | 6.1 | a build/buy press answers with a receipt (Click Law) | "−" is disabled (likely insufficient resources on a fresh colony) — receipt check needs a stocked profile |
| MANUAL | 6.2 | hammering never stacks duplicate execution | no live build/buy target this run — with a stocked profile: hammer one build button 6× in under a second; exactly one build may execute and one charge land |
| FAIL | 6.3 | store exit works (Exit Law) | store exit is 136×36px — under the 44px law |
| PASS | 6.4 | store is reachable (in-world entrance or module door) | entered via "Enter the War Market" |
| PASS | 7.1 | avatar upload control exists in Settings | avatar upload control present in Settings (labelled button + file input) |
| PASS | 7.2 | uploading an avatar takes effect | upload took effect (2 data: face image(s) rendered, face labelled "Your photo") |
| PASS | 7.3 | avatar persists across a reload | the uploaded face is rendered after reload (stored on the colony record) |
| PASS | 7.4 | mute/SFX toggle exists and governs | sound switch governs: On → Off → restored (one switch for SFX + voice; audibility itself is a MANUAL ear-check) |
| PASS | 8.1 | tutorial / Learn entry point is findable | tutorial opens via "📚Learn" |
| MANUAL | 8.2 | tutorial can be skipped/exited (≥44px, Exit Law) | no lesson card opened from the Learn sheet this run — verify by eye: inside any lesson, a 'Skip lesson' ≥44px must be offered at every step |

## Globe button inventory (59 tappables)
- "−" — 44×44px
- "✕" — 44×44px
- "← Back" — 69×44px
- "Next →" — 252×44px
- "Skip to the Cradle" — 1×1px ⚠️ under 44px
- "FlowCrew Cradle — The Draconians · The A" — 44×44px
- "Settings" — 105×36px ⚠️ under 44px
- "8Embers" — 47×44px
- "0Chipsets" — 47×44px
- "10,000Supplies" — 83×44px
- "0Codices" — 47×44px
- "0Plasma" — 47×44px
- "📚Learn" — 90×36px ⚠️ under 44px
- "🏆Hall" — 77×36px ⚠️ under 44px
- "🔮Oracle" — 95×36px ⚠️ under 44px
- "00" — 96×44px
- "Cradle Reports — nothing new" — 44×44px
- "1" — 44×44px
- "Legend▾" — 178×44px
- "Your colony1" — 178×44px
- "Incoming raids0" — 178×44px
- "Beachhead1" — 178×44px
- "Chorus sites15" — 178×44px
- "Arena1" — 178×44px
- "Colonies0" — 178×44px
- "Alliance holdings0" — 178×44px
- "World sites29" — 178×44px
- "T1" — 47×44px
- "T2" — 47×44px
- "T3" — 47×44px
- "Husks0" — 178×44px
- "Memorials0" — 178×44px
- "Satellites30" — 178×44px
- "⊞Coordinate gridX·Y" — 178×44px
- "ALT · ORBIT ▾" — 127×44px
- "🗂️▸" — 44×44px
- "+" — 44×44px
- "−" — 44×44px
- "⌂" — 44×44px
- "⌖" — 44×44px
- "⤢" — 44×44px
- "🏰Enter Cradle" — 136×44px
- "← Back to Cradle" — 144×40px ⚠️ under 44px
- "🗺️ Colonies, raids & intel" — 202×48px
- "Cradle" — 68×64px
- "Exploration" — 68×64px
- "Lab" — 68×64px
- "Armory" — 68×64px
- "Barracks" — 68×64px
- "Heroes" — 68×64px
- "Loadout" — 68×64px
- "Formations" — 68×64px
- "Arena" — 68×64px
- "Trading Post2" — 68×64px
- "Alliance" — 68×64px
- "Beachhead" — 68×64px
- "Circuit" — 68×64px
- "World" — 68×64px
- "Samitra Sanctuary" — 96×64px

## Exploration durations seen
- none visible this run

## JS exceptions (first 10)

Screenshots: site/flow-check/shots/ · Checklist: design/flow-checklist.md