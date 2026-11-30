# RACE-FIT CREW — CHECKPOINT

Branch `race-fit` off wave-line df4a480 · worktree ~/workspace/race-fit-wt
Dev bind 127.0.0.179 · CDP 9809
Order (Hans, Nov 22 ~12:09 EST): "Make sure everything is fit tight to the fucking
race so that we don't have these issues and get the alliance halls all correct."

## Status
- [x] Worktree + branch, node_modules symlinked, routeTree.gen.ts copied.
- [ ] 1. RACE-FIT AUDIT (enumerate every player-facing art surface; classify
      RACE-FIT / SHARED-BY-DESIGN / GENERIC-WORN-AS-FINAL; fix where art exists;
      name art debt precisely where it doesn't).
- [ ] 2. ALLIANCE HALLS — six per-race panoramas (1920×1080 webp) generated,
      wired into AllianceHallScene by world race, hotspots re-seated, generic
      panorama kept as unknown-race fallback only. Glass: Draconian + Watchers.
- [ ] 3. Cheap wins: wire convicted surfaces whose per-race art already exists.
- [ ] Gates: typecheck GUARD OK 78 exact · suite zero NEW fail names vs
      ~/workspace/tools/logs/fails-9c2866a.txt · i18n ×5 for new copy.

## Audit table (surveyed Nov 22, branch race-fit @ df4a480)

Legend: **RACE-FIT** = varies by race where the race stands · **SHARED** =
shared-by-design (reason named) · **CONVICTED** = generic worn as final.

| Surface | Art on disk | Wiring | Verdict |
|---|---|---|---|
| Alliance hall scene | 1 generic panorama | SCENE_ART const, no race | **CONVICTED** → fixed this build (six halls) |
| Alliance founding header (AlliancePanel) | same panorama | bare PageBanner image | **CONVICTED** → wired to the hall resolver this build |
| Cradle scene | {race}-skin ×6 + {race}.webp ×6 + generic panorama + dome | CradleScene race-first, error→generic, per-art hotspots | RACE-FIT (unbound skin missing — debt) |
| Cradle page skin (CradleSkin) | /art/cradle/{race}-skin.webp | cradleSkinFor(raceId) | RACE-FIT |
| War room (battle board room) | /art/warroom/{race}-skin.webp ×7 | WarRoom race-keyed | RACE-FIT |
| Armory page banner | /art/armory/{race}-skin.webp ×7 | play.tsx PageBanner passes NO raceId/skinDir | **CONVICTED (cheap win)** → wired this build |
| Forge banner | /art/forge/{race}-skin.webp ×7 | skinDir="forge" ✓ | RACE-FIT |
| Formations banner | ×7 skins | skinDir="formations" ✓ | RACE-FIT |
| Sanctuary banner | ×7 skins | skinDir="sanctuary" ✓ | RACE-FIT |
| Exploration banner | ×7 skins | skinDir="exploration" ✓ | RACE-FIT |
| Barracks/Troops banner | /art/troops/{race}-skin.webp ×7 | skinDir="troops" ✓ | RACE-FIT |
| Storefront overlay banner | /art/store/{race}-skin.webp ×7 | skinDir="store" ✓ | RACE-FIT |
| Trading Post banner | store skins exist ×7 | raceId passed, NO skinDir → raceSrc null → always generic | **CONVICTED (cheap win)** → wired this build |
| Lab banner | pages/lab-banner.webp only; NO art/lab/ dir | bare image | **CONVICTED** — art debt (below); every sibling module has skins, the Lab does not |
| Oracle Hall banner | banners/oracles-blessing.webp | bare image | SHARED — the Hall serves all six Oracles; per-race Oracle portraits (art/oracles/oracle-{race}.webp ×6, oracle-art.ts) stand inside it |
| Circuit page banner + island map | exploration-banner; circuit-island.webp (Hans's island) | bare image | SHARED — the Circuit is one shared world geography for every race |
| Mailbox banner | pages/mailbox-banner.webp | bare image | SHARED — universal service, no race stands in it |
| Star map / world banner | pages/world-banner.webp | bare img | SHARED — deep space, pre-race geography |
| Landing (title/intro) | collage faces per race + fleet tiles | fixed rotation | SHARED — pre-race-choice; shows all races by design |
| Race portraits | art/races/{race}.webp ×7 (+svg) | race-keyed | RACE-FIT |
| Globes | art/globe/{race}-globe.webp ×7 | race-keyed | RACE-FIT |
| Ship card art (shipArtUrl) | ships/: annunaki ×6, ashtar ×6, watchers ×6, draconians via -v3 ×6 | worldmap.shipArtUrl | RACE-FIT for 4 races; **grays, nephilim, unbound → null** (debt); **tender → null all races** (debt, already named wave 1) |
| Buggy ground art | vehicles/buggy-{race}-{5 angles} ×6 races + generic set | buggy-skins resolver race-first | RACE-FIT (unbound set absent — debt) |
| Ground ship art | vehicles/ship-{class}-{angle} single set | groundShipArt | SHARED-BY-CLASS — the ground ship sprite set is class-keyed, not race-keyed; race hull identity rides shipArtUrl cards. Pencil for Hans (below) |
| Troop board bodies | battle/units/{race}/ ×7 races ×21 (7 kinds × front/back/side) | race-keyed | RACE-FIT |
| Troop ground bodies | troops/bodies/draconians only (5 kinds × front/back) | troop-skins TROOP_BODY_ART: only draconians populated; other races → procedural figure | **CONVICTED** — art debt (the standing "painted single-figure bodies" order) |
| Hero portraits | heroes/hero-*.webp ×30 (per named hero) | per-hero | RACE-FIT by identity |
| Hero ground bodies | heroes/bodies: 3 heroes only (mahaway, ohya, vesper-syllabus) | hero-skins; others procedural | **CONVICTED** — art debt: 27 heroes unpainted |
| Chorus bodies | chorus/bodies ×5 kinds front/back + grade art | chorus-skins | RACE-FIT (the Chorus is its own identity) |
| Chorus hulls | none (chorus-ships.ts has no art) | — | Debt (already named wave 1: Chorus hull art ×4) |
| Turret art | turrets/ by kind (portraits + sprites) | kind-keyed | SHARED — turrets are universal manufactured kinds (wave-2 catalogue); no race designs turret kinds |
| Loadout weapon art | loadout/weapons/{race}-{kind} ×6 races ×5 | race-keyed | RACE-FIT (unbound set absent — minor debt) |
| Site vistas | sites/: yield-kind art + material-{race} ×6 | kind/owner-keyed | RACE-FIT where a race owns the ground; SHARED for geology kinds (ember/chipset/plasma) |
| Satellite / ground terrain | satellite.webp + terrain-ash ×2 | single set | SHARED — the sealed system's ash terrain family; pencil for Hans (below) |
| Wormhole face | space/wormhole-face.webp (Hans-approved) | single | SHARED — one cosmic phenomenon |
| Battles art | battles/battle-{chorus,raid,siege} | kind-keyed | SHARED — keyed by battle kind, not race |
| Doctrine banners | banners/*.webp ×7 | doctrine-keyed | SHARED — alliance doctrines, chosen not born |
| Cosmetics | cosmetics/*.webp | player-chosen | SHARED — choice, not race |
| Machines/extractors | machines/*.webp ×4 | single set | SHARED — universal machines |
| Storefront panels | storefront/*.png ×3 | single set | SHARED — store marketing panels |
| Mend Array turret skin | none | — | Debt (already named wave 1 ×1) |

### Pencils for Hans (audit judgment calls, his strike)
- Ground ship sprites are class-keyed only — a Draconian frigate and a
  Watcher frigate wear the same ground sprite today; card art differs.
  Race-keying ground ship sprites = 6 races × 7 classes × angle sets of
  new art. Not convicted: named for his call.
- Ground terrain is one ash family for every world. Per-planet terrain
  families = large art program. Named, not convicted.

## Art debt (precise: piece · race · surface)
1. Lab page skin — art/lab/{race}-skin.webp — grays, nephilim, draconians,
   anunnaki, ashtar, watchers, unbound (×7) — Lab page banner (play.tsx).
   Wiring once art lands: PageBanner raceId + skinDir="lab" (one line).
2. Ground troop bodies — art/troops/bodies/{race}/{kind}-{front,back}.webp —
   anunnaki, ashtar, grays, nephilim, unbound, watchers × 5 kinds
   (bulwark, longeye, reaver, thunder, warden) × front/back = 60 pieces —
   GroundView troops (troop-skins.ts already resolves per race; art-only).
3. Hero bodies — art/heroes/bodies/hero-{name}-{body,front}.webp — 27 of 30
   heroes unpainted — GroundView hero figure (hero-skins.ts).
4. Ship card art — art/ships/{race}-{class}.webp — grays ×6 classes,
   nephilim ×6, unbound ×6 = 18 — shipArtUrl (worldmap.ts returns null).
5. Tender portraits — art/ships/{race}-tender.webp (or -v3 for draconians) —
   ×6 races (+unbound pencil) — shipArtUrl tender leg (null today by design).
6. Chorus hull art ×4 (Verse/Chant/Requiem/Cantor) — sector-scan/pocket
   faces (named wave 1, still owed).
7. Mend Array turret skin ×1 (named wave 1, still owed).
8. Cradle skin — art/cradle/unbound-skin.webp ×1 — CradleScene unbound leg.
9. Buggy angle set — art/vehicles/buggy-unbound-{5 angles} ×1 set —
   buggy-skins unbound leg.
10. Loadout weapon art — art/loadout/weapons/unbound-{5 kinds} — loadout.

## Fixes landed this build
- Alliance halls ×6 generated + wired by race (details below).
- AlliancePanel founding header rides the same hall resolver.
- Trading Post banner: skinDir="store" wired (art already existed).
- Armory page banner: raceId + skinDir="armory" wired (art already existed).

## Alliance halls — built (Nov 22 2026)
Six panoramas generated with the image tool against the shared panorama
as composition reference (same grammar: shipyard left · comms tower
left-center · arena low center · war hall right of arena · dwellings
right-center · depot bottom-right), graded by eye before wiring:
- scene-draconians.webp (218 KB) — black basalt + iron, dragon-rib
  arches around the arena, lava river, blood-red sky, crimson banners.
- scene-watchers.webp (300 KB) — white marble + gold, a winged comms
  spire, radiant dawn, gold-roofed hall and dwellings.
- scene-grays.webp (237 KB) — pale bio-tech shells, dome dwellings,
  organic comms spire, cyan light seams, cold silvery dawn.
- scene-ashtar.webp (316 KB) — blue-white bastion, shield domes over the
  far districts, shield medallions, water channels, calm morning.
- scene-annunaki.webp (261 KB) — black ziggurat with gold sun discs and
  statues behind the arena, sun-disc obelisk comms tower, gold braziers.
- scene-nephilim.webp (261 KB) — giant hammer-headed gantry cranes,
  colossal stone comms tower, brute masonry, iron-grey sky.
All 1920×1080 WebP (center-cropped from 2096×1184, q78) — lean, in
family with the shared panorama (273 KB), which stays as the fallback.

Wiring (the CradleScene discipline):
- `allianceSceneArtFor(raceId)` in AllianceHallScene.tsx — the six hall
  races resolve to their own panorama; anything else (unknown race, the
  Unbound) resolves to the shared panorama.
- AllianceHallScene takes `raceId` (AllianceTab passes state.race);
  race art first, onError falls back to the shared panorama, and only a
  shared-panorama failure removes the scene (standing behavior).
- `ALLIANCE_HOTSPOTS_BY_RACE` — hotspots re-seated per painting (the
  buildings moved a few percent in each); hotspots follow the art
  actually on screen. Destinations never change, only seats.
- AlliancePanel's founding header rides the same resolver — a player
  with no band yet already stands in front of his own race's hall.
- Tests: AllianceHallScene.test.ts 16/16 (4 new race-fit pins).

Cheap wins wired (art existed, selection didn't):
- TradingPostTab: skinDir="store" (the store skins stood unused; the
  StorefrontOverlay already wore them).
- Armory page (play.tsx): raceId + skinDir="armory".

## Halls proof — BOTH LEGS 14/14 ON GLASS (Nov 22 2026)
Drive: site/flow-check/race-fit-drive.mjs (RF_WORLD=draconians|watchers),
720×1640 device emulated (360×820 CSS @ DPR 2), fresh account → founding
→ alliance → hall, per run.

- Draconians (account RFDR747000): DONE 14/14 pass, exit 0.
  founding-header-art /art/alliance/scene-draconians.webp (natural 1920);
  hall art is the race's own (same src, 1920); six hotspots stand;
  seat audit — every door's center hits its own label (Ship Factory /
  Comms Center / Arena / War Room / Roster Hall / Logistics Depot);
  roster door scrolls (scrollY 0 → 2307); arena door walks to the Arena
  tab; back returns and the hall stands again; no JS exceptions.
- Watchers (account RFWA938655): DONE 14/14 pass, exit 0 — same checks,
  /art/alliance/scene-watchers.webp (natural 1920) on header and hall.
- Eye-grade (crew read the renders): Draconian arena hotspot sits on the
  iron arena's rim, war hall below-right, lava river through the
  dwellings; Watchers arena hotspot sits on the white-gold colosseum's
  rim, gold-roofed war hall below-right. Seats read true on both.
- Dials/engine note: the hall scene is DOM/img (engine-independent);
  the drive ran the default profile — no 0.3-dial seeding was done, so
  the dials-0.3 framing specifically is NOT separately proven. The
  scene is a pan-world: doors are reached by panning, as a player does.

Probe defects convicted and fixed in the drive (NOT product defects —
the audit-the-probe law; all field-logged or noted in the drive):
1. The tier1-era journey predates the first-run language sheet (fixed,
   z-90, full screen, standing OVER the auth form). Fixed: pick the
   language first, the player's road.
2. Raw-rect taps on a pan-world scene hit off-viewport points. Fixed:
   pan each door into view in clamped, finger-sized drag steps.
3. A touch drag ending outside the viewport killed the tab (empty
   document, no exception). Fixed by the same clamped steps.
Product observations (field-logged, suggested changes, Hans grades):
4. The first-visit walkthrough card covers the hall doors' centers on
   a 360px screen until closed by its ✕ (Exit Law holds; partial cover
   meant some doors answered, some didn't).
5. The adjutant watch opener pops over the scene too — dismissed by its
   own "I'm good" door. (The officer build in flight retires the
   unprompted pop; noted here only as observed on this branch.)

## Gates
- Typecheck: GUARD OK — 78 diagnostics exact, 0 undefined identifiers.
- Suite: 6027 tests, 21 fail names, ZERO new vs fails-9c2866a.txt
  (strict subset; 10 baseline names absent = known flaky families).
  (Strip bun's trailing [X.XXms] timings before diffing fail names.)

## NOT REACHED
- The other four halls (grays, ashtar, annunaki, nephilim) are wired by
  the same resolver and unit-pinned, and each painting was eye-graded
  against the composition grammar at generation — but they were NOT
  driven on glass. Only Draconians + Watchers were glass-proven, per
  the task's minimum.
- Unbound hall: no seventh panorama was in scope (six worlds, six
  races); unbound falls back to the shared panorama — named as art
  debt in the audit, not silently.
- Dials-0.3-specific framing of the hall: not separately proven (see
  the dials note under Halls proof).
- No merge, no pour — the coordinator's, per orders.
