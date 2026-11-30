# HELP GUIDE — checkpoint (branch help-guide, off wave-line dc6896f)

Hans's ruling (Nov 22 ~10:25 EST) + sharpenings (~10:28): the tutorial dude
stops popping up. He STANDS in every room, quiet, tappable. Tapped → a help
window (search bar / help menu) → he DIRECTS you to the spot (arrival
highlighted, Origin-Law back) → asks ONCE "want me to show you how to use
it?" → yes = short guided show-through; no = he steps back, never re-nags.
He is held to the architect's standard: the index is audited against the
game's REAL surfaces/verbs; where script and surface disagree, surface wins.
The Settings toggle `adjutantPopups` is re-pointed: ON = he stands in every
room, quiet, tappable. OFF = he does not stand in the rooms at all.

SHARPENINGS FOLDED IN (~10:32–10:35):
- GENERIC VOICE — verdict: the voice EXISTS as a seam and was never the
  problem. game/voice-chat/officer.ts (Nov 8 2026) is "ONE calm, measured,
  shipboard officer voice runs ALL comms/system speech" — a generic device
  voice (placeholder pick, rate/pitch constants), NOT a hero's voice. But
  its only wired caller is voice-chat room open/closed/lost lines. No
  completion announcer exists anywhere in the surviving tree, and git -S
  over speakOfficer shows no other caller in the history that survives
  (pre–Nov 12 history is the grafted recovery snapshot — the Oct 16–Nov 13
  loss). So: what Hans remembers speaking was this officer voice in comms;
  the "answering everything" half was the seam's stated design that was
  never wired to completions (or died in the lost history — unprovable
  either way, said plainly). RESTORE = wire completions + suggestions
  through the surviving seam: speakOfficerText() added beside
  speakOfficer(), same voice/delivery/mute law, plus officerLastSpoken()
  so the rig can audit the spoken words.
- HE REPORTS: game/officer-director.ts completionReports(prev, next) —
  research done, study done, pack builds landed, building tiers rose,
  expeditions home, carrier/tow arrived — spoken once each, in order,
  held while on the ground (never over a fight), flushed back in shell.
  SEAM: refuel-arrival reports ride the stranded crew's transit state
  when it lands; in this tree recovery transits are carrier|tow only.
- HE DIRECTS: officerSuggestion() — ONE next step, priority: stalled
  course → idle research bench (path-shaped: have → head step → goal,
  gate named when codices short, GO to the Lab, course goal attached
  when affordable) → half-formed raid (target/ships/troops/launch, the
  watch's own truth reader) → extractor plant/haul/build → salvage
  unload. Standing strip: face + line + Why (the chain, when asked) +
  Lay in course + GO + wave-off (keyed — he waits). Spoken once per key.
- PATHS ARE QUEUES: game/officer-course.ts — OfficerCourse record on
  GameState (server-true, survives reload), chain computed over the real
  graph (domain index lines, Armory hub→family, the ladders by order).
  engine.driveOfficerCourse runs inside advance() right after research
  resolution: bench free → next step starts with a free leader
  (specialty-aligned first — PENCIL); engine refusals recorded verbatim
  as waitingReason. officerCourseFn (set/drop/clear) is the one door.
  Course window: goal at top, DONE/RUNNING/NEXT/WAITING ledger, drop +
  clear. SEAM (named in officer-course.ts): production builds ride the
  same course law when the production wave lands — not built here.
- GLASS LEGS now (a)–(k): original five + (f) spoken completion,
  (g) one suggestion + GO + recompute, (h) toggle OFF silences all /
  mute silences voice, (i) course stands in window in order,
  (j) step completes → voice + ledger advances + next starts,
  (k) clear → queue empties, reports stop.

## CONVICTED POP-UPS (unprompted help offers — they STOP)
1. **AdjutantWatch** (components/tutorial/AdjutantWatch.tsx, mounted in
   AppShell) — dwell 45s / 3 futile taps / door-circling → unprompted
   "do you need help" card. THE offender, verbatim Hans's complaint.
   Fix: unmount from AppShell; the trigger machine never runs.
2. **First-visit walkthroughs** — play.tsx effects call enterPlace() on
   tab entry + storefront open; a place "introduces itself" unbidden
   (WalkthroughCard). Fix: remove the auto-fire calls. The walkthrough
   CONTENT stays, player-asked only (Learn home replay — replayWalkthrough).
3. **The Settings beat** — TutorialHost gate raises a once-per-player card
   unbidden on the Cradle. Fix: remove the opening gate + render. Settings
   becomes a help destination instead (the dude directs you there).
4. **The old HelpModal** (play.tsx, behind the Cradle sheet's Help door) —
   a static MVP text wall; it "helps" with nothing current. Fix: the
   Cradle sheet's Help door opens the dude's help window; modal retired.

## LEFT STANDING (flagged judgment calls — NOT help offers)
- **Guided first battle** (DoorBattle/GuidedBattle/TutorialCueLayer) —
  Hans's Nov 19 Teaching-Law lessons. Untouched, per brief.
- **Prologue story serve + AdjutantMeet** — Hans's own every-login ruling
  (Nov 8), just repaired by the prologue crew. Story, not help. Untouched.
- **AdjutantAppointment** — a one-time DUTY summons (appoint him to the
  Helm; a real game verb with a permanent defer + a standing door in the
  Heroes Hall). It does stand unbidden once. Judgment: it is a game-duty
  card, not a help offer — left standing, flagged for Hans; making it
  summoned-only is a one-line follow-up if he strikes it.
- **CoachMarks** — window-chrome hints inside a window the player opened,
  once per control, pointer-events-none. Contextual, not a pop-up offer.
  Left standing, flagged.
- **Daily Debrief offer** — a game system (daily report), not the adjutant.
  Untouched.

## THE NEW SHAPE
- `game/help-guide.ts` — the destination registry (DATA): id, name (i18n
  key + fallback), search terms, go-target, arrival anchor (audited
  testid), show-through steps (one short line each; a step may carry a
  gate: gate line + GO destination — never a faked step). New systems
  register here as they ship.
- `game/help-guide-store.ts` — session store + nav bus: requestHelpGo /
  requestHelpBack consumed by play.tsx (the rally-entry pattern);
  arrival state; the once-ask offer; refusal record (per destination,
  per session — PENCIL: session-scoped, in-memory).
- Window kind `help-guide` — the help window (Window Law: drag, fold,
  close; survives tab switches). Body: search field + destination list.
- Standing button (his face, fab size): AppShell right stack (above
  Rallies) · GroundView rail (ground-help-open) · BattleScene header
  (battle-help-open). Reads the device toggle: OFF = renders nothing,
  anywhere.
- Arrival: play.tsx performs the go (switchTab records the Origin trail,
  so the offer card's Back rides the real Origin Law via goBack), the
  HelpGuideHost rings the anchor (.adjutant-point), then asks once.

## COVERAGE ENUMERATION (surfaces he stands on)
Shell tabs (16): colony, expeditions, lab, armory, troops, heroes,
loadout, formations, arena, market, alliance, battles, beachhead,
circuit, world, sanctuary — via the AppShell FAB (hidden in ground mode,
where the ground button stands instead).
Ground (home/site/belt grounds, buggy + ship helm) — GroundView rail.
Battle board (BattleScene) — header button.
Founding screens / signed-out door — NO (no adjutant stands pre-account;
the guided battle there is the school's own, untouched).

## DESTINATION INDEX (audited against real surfaces)
Tabs: cradle(colony, anchor status-strip), world(world-desk), exploration,
lab, armory(+production benches), barracks(troops-tab), heroes(heroes-hall),
loadout, formations, arena(arena-showroom), trading post(market-tab),
alliance(alliance-roster), battles tab, beachhead(beachhead-page),
circuit, sanctuary.
Windows/tools: ship loadout (window, atBase desk), recovery — "Call a
refuel ship" (seat-recovery window, ship seat), vehicle fit (window),
salvage (ship loadout tool seat + scan note), sector scan (see GAP),
comms (window), battles hub (window), rallies (window), commands (window).
Doors: store (StorefrontOverlay via ledger), settings (settings-door),
learn (Learn overlay — the school's lessons).

## NAMED GAPS
- **Sector scan** has NO shell-reachable door: its window is
  GroundView-hosted (the Scan rail tab while seated in the ship). The
  destination directs to the Cradle (home ground, where the ship stands)
  and its show-through says the scan lives in her seat. A programmatic
  ground-entry door for the guide does not exist in this build.
- **Production line**: the dedicated production-line surface is being
  built by a parallel crew and is NOT in dc6896f. In this build,
  production = the Armory benches (weapon builds, turret packs,
  extractor packs, plasma refining — all real server verbs there). The
  destination points at the Armory; when the production-line build
  lands, its destination re-points (one data line — the registry is
  built for exactly that).

## PENCILS (Hans's strike)
- Refusal memory is per-session (in-memory): a new session may be
  asked again after a directed arrival. Offers NEVER fire unprompted.
- The arrival ring reuses .adjutant-point (amber pulse, ~4s).
- Destination list order: places first (nav order), then tools/windows,
  then doors (store, settings, learn).

## PROOF (glass, 720×1640, dials 0.3, Classic, bind .178 / CDP 9808)
(a) dude stands, silent, on 3 surfaces (shell tab, ground, battle board)
(b) ask 3 destinations (one cross-page) → arrival ring + working back
(c) one show-through end-to-end
(d) refuse an offer → no re-nag (incl. re-arrival same session)
(e) no unprompted pop-up across a normal play stretch (dwell >45s idle,
    repeated dead taps, door-circling, first entries, Cradle stand)
(f) toggle OFF removes him mid-room; ON restores; no pop-ups either way

## GATES
typecheck GUARD OK 78 exact · suite zero NEW fail names vs
fails-9c2866a.txt. Baseline typecheck: RUNNING (/tmp/hg-typecheck-base.log)

## HANS ADDENDUM (Nov 22 ~11:43 EST, for the finisher)
Players have already told Hans the game is "too much for me." His answer is this officer: he "takes you by the hand and gets you involved... walks you through and does things for you so that you can understand and start to get to the point where you can actually start doing things for yourself." THE ARC: by the hand → alongside → on your own. Finisher: make his help FADE per destination/verb as the player demonstrates doing it unaided — once a player has done a thing solo, the officer stops offering to show that thing (he still directs when asked). Never re-teach what's been done alone. This is a ruling, not a pencil.

## HANS ADDENDUM 2 (Nov 22 ~11:45 EST, for the finisher)
The officer LEADS the player into the game across every verb: suggesting the research, suggesting the explorations that yield the materials, suggesting the marketplace / Trading Post when the player is stuck short, suggesting a build. His words: "If you're not building something he should be suggesting a build; if you're not researching something he should be suggesting a research." RULE: an idle system is a suggestion waiting — lab idle → a research; build queue idle → a build; materials short → the exploration/site that yields them, or the Trading Post when buying is the better road for this player now (he weighs gather vs buy and says why in one line). The director reads idle states colony-wide, still ONE next step at a time.
