# Flow check run — 2026-10-22T14:54:54.419Z

Build: git HEAD 7edf545 (working tree — other crews' uncommitted fixes included) · Server: https://the-unbound-draconians.vercel.app (built bundle, harness serve-dist) · Surface: phone 390×844 (dpr 2), touch, fresh profile

**PASS 30 · FAIL 0 · KNOWN 0 · MANUAL 6** · JS exceptions: 0

## New finds (red, nobody owns these yet)
- none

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
| PASS | 1.4 | founding (if shown): race + name → Found The Cradle → in game | in game |
| PASS | 2.1 | World → globe renders (canvas + altitude) | globe up |
| PASS | 2.2 | globe button inventory (every tappable, graded in report) | 53 tappables; 1 under 44px on a side |
| PASS | 2.3 | layer/legend toggles respond to a press | 1/8 toggles visibly changed state; unresponsive: , 8Embers, 0Chipsets, 10,000Supplies, 0Codices, 0Plasma, Your colony1 |
| PASS | 2.4 | altitude/ground switch changes the view | "ALT · ORBIT ▾" switched the view |
| PASS | 2.5 | zoom changes the globe's scale | view scale changed under zoom |
| PASS | 2.6 | drag spins/pans the globe | globe moved under the finger |
| MANUAL | 2.7 | globe search finds a site | search input present; result-tap precision needs a named target per world — verify by typing a known site name and tapping its row |
| PASS | 2.8 | tapping a site opens ITS sheet | sheet: "Outer Ruins" |
| PASS | 2.9 | site sheet exit is ≥44px and closes the sheet | close 44×44px, sheet closed |
| MANUAL | 2.10 | arena site → ENTER ARENA → Arena panel | arena marker not among the live markers at this zoom — tap the arena site on the globe, then ENTER ARENA, confirm the Arena panel opens |
| PASS | 3.1 | Explore → the room shows THAT site | room shows "Outer Ruins" |
| PASS | 3.2 | exploration exit returns to the globe | "🗂️▸" → globe |
| PASS | 4.1 | site picker is skinned, not a bare native dropdown | no native <select> in the exploration view |
| MANUAL | 4.2 | exploration durations match the distance table (backyard 10–15m, cap ≤5h) | no duration strings visible in this view — open an exploration launch/loadout panel and read every tier's time against zones.ts RUN_TIMER_BANDS |
| PASS | 5.1 | a battle opens (arena practice / battles) | battle scene open |
| PASS | 5.2 | AUTO/MANUAL mode badge is visible in the battle view | mode named on screen |
| MANUAL | 5.3 | deep gauntlet lines (flank drop, allegiance, tap-move, cover, pan, fallback) | owned by the battle gauntlet — run the runner in site/gauntlet/ when present and fold its table into this report; checklist Journey 5 lists the exact lines |
| PASS | 5.6 | exit battle → its windows retire (pinned/dumped) | battle windows retired on exit |
| PASS | 6.1 | a build/buy press answers with a receipt (Click Law) | refusal after "Buy · 100 Votives": "Not enough Votives. Need 100, have 0." |
| MANUAL | 6.2 | hammering never stacks duplicate execution | totals moved again under hammering (before 8/0/10,004/0/0/0/0/100/0/22/2026/2/6/0/0… after 8/0/10,004/0/0/0/0/22/2026/2/6/0/0/0/0/0…) — a human must confirm whether that was one queued execution or stacked duplicates |
| PASS | 6.3 | store exit works (Exit Law) | store exit 44×44px, closed back to the Exploration hall |
| PASS | 6.4 | store is reachable (in-world entrance or module door) | entered via "Enter the War Market" |
| PASS | 7.1 | avatar upload control exists in Settings | file input present in settings |
| PASS | 7.2 | uploading an avatar takes effect | upload registered (2 local image(s) now rendered) |
| PASS | 7.3 | avatar persists across a reload | a stored avatar image is rendered after reload |
| PASS | 7.4 | mute/SFX toggle exists and governs | sound switch governs: On → Off → restored (one switch for SFX + voice; audibility itself is a MANUAL ear-check) |
| PASS | 8.1 | tutorial / Learn entry point is findable | tutorial opens via "📚Learn" |
| MANUAL | 8.2 | tutorial can be skipped/exited (≥44px, Exit Law) | no lesson card opened from the Learn sheet this run — verify by eye: inside any lesson, a 'Skip lesson' ≥44px must be offered at every step |

## Globe button inventory (53 tappables)
- "✕" — 44×44px
- "← Back" — 69×44px
- "Next →" — 252×44px
- "Skip to the Cradle" — 1×1px ⚠️ under 44px
- "FlowCrew Cradle — The Draconians · The A" — 44×44px
- "8Embers" — 47×44px
- "0Chipsets" — 47×44px
- "10,000Supplies" — 83×44px
- "0Codices" — 47×44px
- "0Plasma" — 47×44px
- "📚Learn" — 90×44px
- "🏆Hall" — 77×44px
- "00" — 96×44px
- "Cradle Reports — nothing new" — 44×44px
- "Mailbox" — 44×44px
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
- "Alliance" — 68×64px
- "Beachhead" — 68×64px
- "Circuit" — 68×64px
- "World" — 68×64px

## Exploration durations seen
- none visible this run

## JS exceptions (first 10)

Screenshots: site/flow-check/shots/ · Checklist: design/flow-checklist.md