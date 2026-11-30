# RADAR-FIX CHECKPOINT — branch `radar-fix` (off `overland-pov` @ 5ea13116)

Crew: information-law fixes (Hans, Nov 26) + Phase 2 small radar. This branch
must land BEFORE the overland-pov merge pours (production pour train).

## Fix 1 — first fight: no reds on radar (Hans's defect report ~14:33 EST)
STATUS: BUILT — commit 5c5b518f
- Root cause (verified): ground-radar.ts `radarRead()` returned zero contacts
  without a held radar tower; GroundView's disc plotted troop contacts only
  when `gated.tower`. A first-fight player has no tower → the Chorus patrol
  fighting him never plotted red.
- Built: `radarFightContacts` + `memberEngaged` in ground-radar.ts (sight
  doctrine mirrored from ground-nameplates: dist ≤ SIGHT_RANGE_M (70) or
  sinceShot/sinceHit < ENGAGED_WINDOW_S (2.5 s)). radarRead returns the
  fight read when no tower stands; tower read unchanged. GroundView disc
  tick: troopContacts no longer ternary-gated on `gated.tower`; hero
  OBSERVATIONS stay tower-gated (presence law). Counting PANEL unchanged —
  it renders its list only in the tower branch.
- Tests: ground-radar.test.ts rewritten for the new doctrine (inside-sight
  plots / engaged-beyond-sight plots / unengaged-beyond-sight dark / no
  fight → none / dead never plot; tower tests untouched). Suites:
  ground-radar + ground-radar-disc + longeye-radar + ground-nameplates =
  51 pass / 0 fail. Parse checks clean.

## Fix 2 — probe-law leaks (Hans ~14:24 EST: players total / online / colony
totals are PROBE information, never public)
STATUS: BUILT — commit 06ef83d3
- vercel-entry.ts: `playerCount` removed from the /api/health up payload.
  INTERNAL CONSUMER NAMED: the count itself is still computed in the
  handler because the `accepting` verdict needs it (WORLD_MAX_PLAYERS
  cap) — it just never leaves the server now. The only other consumer of
  the published number was the portal UI (the leak itself). Bonus: the
  flow-check formation-load-drive.mjs already asserted health must NOT
  include playerCount — the server now agrees with the drive.
- portal-health.ts: playerCount dropped from ServerHealthPayload + the
  parser (a stale deployment still sending it parses with it DROPPED —
  pinned by a new probe-law test).
- StarMap.tsx: PlanetDatum.playerCount plumbing + the "{count}
  inhabitants" render removed. ServerSelect.tsx: HealthData.playerCount,
  its fetch parse, and both inhabitants renders removed.
- Sweep of other public surfaces (components/, routes/, registry):
  ReportDoors (probe report — legit), WorldIntelPanel (the player's own
  probe-charted intel book — legit), play.tsx "Your colonies (n/5)" (the
  player's OWN colonies on his account screen — not a world total,
  legit). Probe machinery untouched: worldmap probe reports,
  ProbeReportsShelf, PlanetSheet, ResearchViews, census, report-archive.
- The i18n key "servers.inhabitants" remains in the catalogues, now
  unreferenced (removing it would break catalogue parity for a dead key;
  flagged here rather than silently dropped).
- Tests: portal-health + health-contract = 24 pass, 1 fail — the failure
  is PRE-EXISTING on the clean base (portal-health.test.ts "soon servers
  start dark": no status:"soon" server exists in KNOWN_SERVERS anymore,
  fixture finds undefined). Verified by stash-and-rerun; FIELD-LOGGED
  2026-11-26 ~14:45 EST with suggested change. New pins added: parser
  drops playerCount; contract asserts no `playerCount,` in the payload.

## Fix 3 — public war/pacts feed for the server information page
STATUS: BUILT — commit 24660067
- `game/portal-relations.ts`: pure collector `relationsFromSaves(games)` —
  wars = enemy-stance pairs, pacts = aligned-stance pairs (both deduped,
  direction-collapsed, names sorted, capped 40), alliances = standing
  alliance names deduped by id (capped 24). Names only — no colony ids,
  no timestamps, no counts. Quiet world → null.
- vercel-entry.ts: healthAggregate scans the same saves, folds the feed
  in as `relations` (own try/catch — a relations failure leaves null and
  never sinks reverb/war); up payload carries `relations: agg.relations`.
- portal-health.ts: ServerHealthPayload.relations + defensive parser
  (caps enforced client-side too).
- Tests: portal-relations.test.ts 7/7 (pair collapse, neutral silence,
  alliance dedupe, junk tolerance, quiet → null, no-id pin); portal-health
  relations parse test; health-contract pin for `relations: agg.relations`.
  Combined run: 33 pass / 1 fail (the pre-existing SOON fixture, above).

## Phase 2 — small radar (Hans ~14:36 EST)
STATUS: in progress — survey next.

## Merge wiring owed
- (Fix 3) SERVER-INFO PAGE relations line (branch `server-info`; the page
  component is NOT in this tree). Exact wiring at merge:
  1. The page already polls /api/health per world (server-info spec) —
     parse with `parseHealthPayload` from game/portal-health.ts; the
     parsed payload now carries `relations?: PortalRelations | null`
     (shape in game/portal-relations.ts: { wars: {a,b}[], pacts: {a,b}[],
     alliances: string[] }).
  2. Render, when `relations` is non-null: one line per war —
     "{a} at war with {b}"; one per pact — "{a} in pact with {b}"; the
     alliances as "Alliances standing: {names}". When `relations` is
     null or undefined (quiet world / older deployment), render NO
     relations block (never invent one).
  3. Freshness follows the portal rule the page already uses for war:
     paint relations only from a FRESH up payload, never stale.

## Discipline
- Light verification only (targeted bun suites + parse checks). NO typecheck
  guard, NO vite build — heavy steps await the main session's slot grant.
- Guard still owed for the whole branch before merge.

## PHASE 2 — THE SMALL RADAR (Hans, ~14:36 EST) — BUILT

Commits: 522e1302 (catalog) · f38aebd9 (radar grades) · 2e321e6f (Radar Room door).

- **Kind `small-radar` ("Small Radar")** — a 15th TurretKind. TURRETS spec:
  build {supplies 20, warplate 0, plasma 0}, feedPerFight 1 (per-shot feed 0 —
  a service kind), power 0 / no weapon, sight "field", cycleS 0, buildMinutes 3,
  minSize null (mounts anywhere the tower does).
- **Unlock: Defense Systems LEVEL 1** (DEFENSE_TYPE_UNLOCKS L1 = chaingun +
  small-radar). The radar-tower stays at L4, untouched.
- **Recipe (production.ts): one sensor-core, 3 min** — lighter than the tower's
  hull-frame + sensor-core / 10 min. Turret pack resolves from the spec
  (name "Small Radar", cost = the TURRETS build, 3-minute clock).
- **THE EYE — PENCIL: SMALL_RADAR_EYE_M = 4,024 m = RADAR_EYE_M / 2.** The
  fraction 1/2 is my pick of Hans's "~half" intent — his to re-strike. The
  number is hardcoded in both ground-radar.ts and the TURRETS rangeM, the same
  way the tower's 8,047 already lives in both places.
- **Grades:** `radarGrade(bh, viewer)` → "big" if any radar-tower stands on
  the viewer's held ground, else "small" if any small-radar stands, else null.
  radarRead returns { tower, grade, contacts }: tower = either grade held;
  contacts read at the grade's eye; BOTH held → the big eye governs. No radar
  → the Fix 1 fight read, unchanged. radarTowerHeld kept (big-only) for its
  existing callers.
- **Radar Room door:** the drop mode carries a kind — SMALL RADAR / RADAR
  TOWER levers (data-testid radar-drop-<kind>), defaulting to the small;
  onEmplaceRadar(beachheadId, bunkerId, kind) threads through play.tsx into
  the emplace verb (was hardcoded "radar-tower"). A bunker with either radar
  standing refuses a second drop. Semira's line + the rim facts read the held
  grade and its eye.
- **ART GAP (named, not invented):** the small radar wears the radar-tower
  family's art — its four files (painting, sprite, wreck painting, wreck
  sprite) COPIED to its own per-kind paths (turret-art.test.ts demands a
  per-kind path + a shipped file for every kind). Its OWN painting — a
  smaller post, one sensor-core on a stick — is owed to the art road.
- **NAMED SEAM (not built):** the assault judge's `radarUp` flag
  (beachheads.ts, in resolveAssault) keys on spec.kind === "radar-tower"
  only. Whether a standing small radar should feed the judge's wide read is
  a separate ruling — the ground disc grades are built; the judge is not
  touched.
- **Tests:** ground-radar grade suite (small inside/beyond, grade reads,
  foreign bunker ≠ my sense, both-held big, eye = half pin) · defense-systems
  L1/L4 anchors · turret-packs spec pin. Targeted sweep: 189 pass / 1 fail
  (the pre-existing portal-health SOON fixture, field-logged). Full war/ +
  ground/ failure sets are IDENTICAL to the clean base (12 names — the
  judge/conversion family + POV-wave texture pins; the ground-art TEX-count
  pin failing on the base is field-logged 2026-11-26 ~15:05 EST).
- **Test pins moved with the strike** (roster grew by Hans's order):
  TURRET_KINDS 14 → 15 (turret-art, beachheads-turrets3), zero-damage kinds
  8 → 9 + SERVICE_KINDS += small-radar (feed-factoring), turret-info class
  and SEES-OUT-TO label rules extended to both radar kinds.
