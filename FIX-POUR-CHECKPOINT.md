# FIX-AND-POUR CHECKPOINT — Nov 29 2026

Hans's order (Nov 29 ~11:02 EST): "Pour the fucking shit and get it in." / "Fix it."
Follow-ups: guard gate REMOVED (no typecheck gate; vite build only, fix only
build-blocking errors). Memory gating LIFTED ("Don't even fucking wait for a
fucking box to have memory"). Pour: production fleet, TEST skipped,
stamp-verify /api/health per world, proof video owed.

Base: HEAD 5410bdde (production 64b7f5d6 + resupply/loadouts merge + 3
typecheck-fix commits). This pour carries BOTH the resupply+loadouts wave
(Hans ordered it poured Nov 28) and the four fixes below.

## THE FOUR DEFECTS — root causes (audited Nov 29)

1. BUGGY SKINS — BuggyCockpitRoom.tsx gates the 3D stand on
   race === "draconians" only. Other races' painted buggy GLBs exist in
   ~/workspace/vehicles-3d-real/out/ but were never copied in or wired.
   FIX: copy the five painted GLBs to site/public/art/vehicles/<race>-buggy-3d.glb;
   per-race model map in BuggyCockpitRoom (Cave pattern); per-race front cut
   as the fallback/loading face. Draconian unchanged.
2. CAMP ART WRONG RACE — CampStage.tsx hardcodes the Draconian Lab
   paintings as door figures for EVERY race: forge place =
   /art/rooms/forge/forge-skin.webp, shipyard place =
   /art/rooms/shipyard/shipyard-skin.webp, buggy place = shared
   doom-buggy cut (the Draconian buggy). The camp ground itself resolves
   per race correctly (cradle family — watchers-skin.webp exists).
   FIX: resolve those three door figures per race (forge → the race's
   forge family skin, shipyard → the race's cradle family skin, buggy →
   /art/vehicles/buggy-<race>-front.webp); Draconians keep the Lab art.
   GENUINELY MISSING (named, not fixed): no per-race Forge/Shipyard room
   paintings exist for any non-Draconian race — the races' own family
   skins stand in, labelled by the rooms themselves as holding skins.
3. GROUND SKINS MISSING — GroundView loads troop skins via
   troopBodySkin(raceLock, kind, facing); TROOP_BODY_ART registers ONLY
   draconians and /art/troops/bodies/ holds only draconians → every
   other race falls to the procedural cloaked figure. The races' painted
   battle unit art (front/back, all five kinds, all races) exists at
   /art/battle/units/<race>/<kind>-{front,back}.webp.
   FIX: troopBodySkin falls back to the race's own battle painting when
   the bodies registry has none (race-keyed path; a missing file still
   resolves null → procedural). Registry contract (troopBodyArtSrc)
   untouched. INTERIM NOTE: battle cuts are square-format; the true
   portrait body paintings for the five races are still owed art.
   Ground buggy skins already resolve per race (buggy-skins.ts) — the
   ground buggy miss was the cockpit gate (defect 1).
4. DOOR BLOCKED — HelpGuideHost's officer suggestion card is
   position:fixed; left:10; bottom:76; zIndex:45 — bottom-left, exactly
   over the Cradle scene's home-ground door stack (bottom-left,
   bottom:12). It eats the door's mouse clicks on every fresh load
   (the "Armory needs 6 codices" card — officer.suggest.researchGated).
   FIX: the suggestion stands down while the colony (Cradle) tab stands
   — hidden, not dismissed, standing state untouched (the FirstRunNudge
   story-veto discipline). AppShell passes doorStands={tab==="colony"}.

## STATUS
- [ ] Fix 1 wired + committed
- [ ] Fix 2 wired + committed
- [ ] Fix 3 wired + committed
- [ ] Fix 4 wired + committed
- [ ] Pour legs (vite-only build + vercel-deploy.py + health verify):
  the-unbound / grays / nephilim / anunnaki / ashtar
- [ ] Proof video — NEEDS a browser-capable agent (this crew cannot run
  a browser); hand to main session with the exact surfaces to film.
