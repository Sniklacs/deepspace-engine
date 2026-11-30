# RACE PICK + UNBOUND PAGE — CHECKPOINT (Nov 26 2026)

Branch `race-pick` off merged build 1b1119a. Design: the owner-graded hub
(~/workspace/unbound-hub/: build_hub3.py → unbound-hub-v8.png "That's it";
build_pick.py; build_focus3.py → details v2 "Yep"). Built in 5 commits:
dbf4d3a data+art · eecf318 components · 8ade4fc wiring · b4dc868 i18n · f16107c art proof.

## What stands

**Data/logic — site/src/game/race-pick.ts** (tests: race-pick.test.ts 14/14)
- Leans (PENCILS, unstruck): Draconians Power · Grays Craft · Watchers Presence ·
  Nephilim Guard · Anunnaki Building · Ashtar Fleet. Per-race lines: what it IS /
  FEEDS / FIGHTS / WEAK + hub line + trust perk line.
- Pentagon with scores. Draconians row GRADED (POWER 95 · GUARD 70 · CRAFT 45 ·
  BUILD 40 · FLEET 30). The other five rows are pencils derived from races.ts
  lore/mods — Hans's red pen owns them.
- Trust-by-light table verbatim from the graded mock (trusted bright+gold glow ·
  earning 0.6 · unmet 0.32 desaturated). Trusted = the Oracle's own line:
  standing level 3 = 60 favor (oracles.ts ORACLE_LEVELS; Dawn's gate agrees).
- Live standing read `unboundStanding(state)`: per-race met/favor/level/trust +
  the colony's contribution from engine.contributionScore (expeditions ×2 +
  deeds ×10 + codices + research ×5) — the game's formula, no second one.
- Rotation math (frontRace / rotationForRace / stationDepth), unit-tested.

**Art — site/public/art/hub/ground-<race>.webp** (7 carpets incl. unbound)
Baked from the race paintings with the graded recipe (cover crop, y-bias per
mock, blur 1.3, baked 0.85 bright; alpha = ellipse inset 16% + Gaussian blur
11% of width, NO re-stretch). PIL-verified: corner alpha 0 (no border can
form), center ~243. Draconian Warden painted GLB copied in beside the Nephilim
(public/art/troops/draconian-warden-holo.glb, 5.8 MB).
Proof test: race-pick-art.test.ts 3/3 (existence, alpha chunks, GLB magic).

**Components — site/src/components/race-pick/**
- RaceFigure.tsx — the layered figure (carpet → gold glow → transparent
  cut-out) + SpinFigure (3D CaveHologram3D where a Warden model exists —
  draconians/nephilim; drawn front/side/back facings turning under the same
  drag elsewhere).
- RaceHub.tsx — THE HUB TURNS: slow auto-turn (~50 s/rev, pauses on
  interaction, honors prefers-reduced-motion), drag to turn, tap a race to
  bring it to the front, tap the front race to open it. The Unbound whole in
  the middle over the book's pentagon (fills with trustedCount/6 on the page).
  Front race's lines stand under the ring. NO borders anywhere.
- RaceDetails.tsx — BACK door to the hub (testid race-details-back), name +
  lean + canon home (races.ts homeRegion — the mock's "Ember Reach" was an
  illustrative coinage, NOT used), spin figure, pentagon WITH scores, the four
  plain blocks, flavor quote, THE BAND (7 unit cut-outs), RaceStats rows,
  caller footer.
- RacePickFlow.tsx — RacePickFlow (founding) + RacePickBrowse (pre-server).
- UnboundPage.tsx — UnboundPageOverlay (Sheet, the Oracle Hall's mount
  pattern) + UnboundDoorButton.tsx in the ribbon beside the Oracle door.

## Where the pick sits in the entry flow

Order (owner): pick hub → tap race → details → choose → server page.
- Fresh signup (doSignup, no landing-door claim): showPick → RacePickBrowse
  (all six) → CHOOSE → StarMap stand, with a banner naming the chosen race +
  a "Change race" door back to the hub. handleServerPick clears the pick.
- First founding (no colonies) and reset re-founding: RacePickFlow under the
  old RaceSelect's EXACT contract (busy / onStart(name, race) / founding wait
  panel with check + proven-safe retry / exit door, races-back testid kept).
  The hub respects worldAllowedRaces(); a one-race world opens straight onto
  that race's details (name + Found stand in the details footer).
- The old card-grid RaceSelect is DELETED from routes/play.tsx (one live
  version per surface); its orphaned imports (HeroCard, RaceStats,
  foundingWaitLine) were removed with it.
- In play: ribbon ⬟ Unbound door (AppShell/Ribbon plumbed, harness updated)
  → Unbound Page. Every station + the front block's button is a door to that
  race's Oracle page (opens the Oracle Hall overlay).

## Surfaces enumerated (Surface Coverage Law)

- ✅ Pick hub + details: pre-server signup path · first founding · reset
  re-founding (phone + wide — the hub is %-geometry, max-w 880px).
- ✅ Unbound Page: shell ribbon door, every shelled surface (AppShell).
- ✅ i18n: racepick.* + unbound.* (37 keys) in en/es/pt-BR/ru/fa —
  i18n-completeness parity gate green (18/18). "The Unbound" stays English
  per the catalogues' brand convention.
- NOT covered: GamesPanel/GamesModal "create another colony" keeps its own
  inline race choice (not a game-start surface; converting it is a follow-up,
  not silently dropped). Landing-page StarMap world claim (THE DOOR) is
  unchanged — a visitor who claimed a world on the landing still skips
  straight to founding on that world, where RacePickFlow stands.

## Proven

- bun test targeted sweep: race-pick 14/14 · race-pick-art 3/3 · races +
  oracles suites · founding-wait · world-config · oracle-standing(-wire) ·
  i18n-completeness 18/18 — 70/70 across the final sweep, 0 fail.
- Syntax: bun build transpile sweep over every touched file — clean (the
  'tls' notes are the bundler's browser-target artifact on the server-fn
  graph, present on the base tree too).
- Art: PIL pixel proof (above). Carpet/figure/GLB existence pinned by test.

## Owed / not proven

- **TYPECHECK GUARD — OWED, never run** (heavy steps suspended box-wide by
  the main session's order). Baseline to beat: exactly 78, zero new. The
  guard runs when the slot is granted; until then this branch is NOT
  certified. Same for vite build.
- **LIVE DRIVE — OWED.** No browser drive of the pick/details/Unbound Page
  was possible under the suspension. First drive should walk: fresh signup →
  pick → details → choose → StarMap banner → cross → founding hub on a
  locked world (one-race straight-to-details) → in play, ribbon ⬟ door →
  turn the hub → station door into the Oracle Hall. Screenshot-grade the
  hub against unbound-hub-v8.png at phone size before calling it done.
- Oracle Hall opens at its top, not focused on the tapped race's Oracle —
  OracleHall takes no focus prop today; per-Oracle focus is a follow-up.
- Pentagon rows for five races + all leans + the per-race prose lines are
  PENCILS awaiting Hans's strike (Draconians pentagon is graded).
- Field-logged: Draconian Warden has no side cut (warden-side.webp) — the
  art family's only hole; his page stands on the 3D model meanwhile.
