# SITE-BOX FIX — CHECKPOINT (crew de362291, Nov 25 2026)

Branch `site-box-fix`, base ee7911e (fleet-uniform). Worktree ~/workspace/site-box-fix-wt.
Hans's order: five pieces, pour to TEST only, TEST Neon DB suspended until Nov 30 2026 19:00 EST (pour lands, walk can't be served — flag in report).

## POUR-SEQUENCE UPDATE (Nov 25 ~02:52 EST, pour crew 698c5bb7)
Hans ordered EVERYTHING poured fleet-wide incl. PRODUCTION. ALL FIVE PIECES
ARE NOW WRITTEN IN CODE on this branch (tip 6a673ea):
- 85e27eb pieces 1+2 (picker locked rows; hangar HAVE/SHORT)
- d97c9ac piece 4 (warplate sign, both surfaces)
- 87f84ea piece 5a (CircuitPage NodeSheet onCraft)
- 8eb4ebd piece 5b (OperationsRoom face flow + onCraft)
- dad71c4 piece 5c (ExpeditionTab: handlers, pad flow, row/card/hangar buttons)
- 6a673ea piece 5d (CommandOverview LandedCommit + CradleScreen threading)
REMAINING: merge click-truth + this branch into wave-line → typecheck vs
baseline (three ways) → drive the journeys → pour fleet-wide, production
last. Piece 3 (re-lock notice) still owes its drive leg.

## The five pieces — STATUS (updated Nov 25 ~02:34 EST, PARKED at HEAD 24cd633, memory-critical)
1. Picker: locked deep rows — NOT YET WRITTEN. Helpers in (hazmatInRacks in vehicle-loadouts.ts, engine.deepSiteSuitNeed). Remaining: play.tsx ExpeditionsTab picker render — compute lockedDeep = deepZones not in accessibleDeep, render greyed rows (testid site-row-locked-{id}) with "NEED {n} · HAVE {stores} · SHORT {short}" + "{racks} more in vehicle racks" when hazmatInRacks(state) > 0; exclude a locked-deep selZone from the pickerZones head injection.
2. Hangar lock line HAVE/SHORT — NOT YET WRITTEN. Remaining: play.tsx hangar card locked <p> (~line 4559) gains HAVE {Math.floor(state.resources.hazmat)} · SHORT {need - have} + the racks clause; remedy tail kept.
3. Re-lock notice — DONE IN CODE (81f447b): engine.noteDeepRelocks + launchExpedition gear-burn call + api.ts applyVehicleFitFn call (hazmat-delta driven, covers preset applies). Drive verification still owed (resume step 2).
4. Warplate sign — HELPER DONE (forge.warplateOffering reads FORGE_CONFIG dropChanceByTier/dropQtyByTier, the same rows engine.ts:3870 rolls). Rendering edits NOT yet written: (a) components/rooms/OperationsRoom.tsx importance/profile paragraph (~line 936) append "· ⚔️ warplate {chancePct}% per run ({min}–{max})" when warplateOffering(selPadZone) non-null; (b) components/CircuitPage.tsx yields line (~line 1681) same clause from padZone.
5. Commit in every site box + pop-up — CORE WRITTEN, integrations PARTIAL:
   - DONE: game/commit-reminder.ts (session flag, gameId-keyed); engineHelpers.blockingBenchCrafts (client-utils.ts); expeditionReasonLine + EXPEDITION_BENCH_REASONS moved into client-utils.ts (SiteLaunchPad re-exports padReasonLine/PAD_BENCH_REASONS — CommandOverview + OperationsRoom imports untouched); components/commit-supplies.tsx (useCommitFlow + CommitShortageModal + CommitSuppliesButton, incl. RiskModal detour in the button).
   - DONE: SiteLaunchPad rewired — new onCraft prop, commit button tappable while short (disabled only while building), press routes through useCommitFlow with the pad's own commit() as proceed; modal rendered.
   - DONE: onCraft threaded play.tsx WorldMapView mount (onCraftSite adapter: act(craftFn, eventId `sitebox-${Date.now()}`)) → WorldMapView (onCraftSite) → WorldGlobe (onCraftSite, both component levels) → SiteLaunchPad onCraft.
   - DONE (partial): CircuitPage — onCraft added to CircuitPageProps + destructure ONLY.
   - REMAINING: (a) CircuitPage NodeSheet: destructure + props type + pass onCraft into the SiteLaunchPad mount (~line 1706), and the NodeSheet call site (~line 1072) gains onCraft={onCraft}; play.tsx CircuitPage mount (~line 2236) gains the onCraft adapter (same expression as onCraftSite). (b) OperationsRoom explore face: LAUNCH THE TEAM button — remove disabled, press routes elig.ok → commitLaunch (existing), short → useCommitFlow + CommitShortageModal rendered in the face; add optional onCraft prop to OperationsRoom + adapter at play.tsx mount (~line 2232); handlers: onLaunch=onLaunchExpedition wrapper (zoneId, sci), onBuySupplies=onOpenStore, onPrepare=(z, s) => onPrepareSite(z, s), onNote=setLaunchNote. (c) play.tsx ExpeditionsTab: pad Commit button press → flow (commit() stays as proceed; short press opens modal/build instead of the bespoke flashes); CommitSuppliesButton added on accessible picker rows (handlers: onLaunch, onCraft (tab prop, signature (k, n, eventId) — adapt (k, n) => onCraft(k, n, `sitebox-${Date.now()}`)), onPrepare=goPrepareAtBench-shaped (zone, sci) => goPrepareAtBench(zone.id, sci), onNote=onFlash) with scientists=sciN; same button under SiteNeeds in the mild-zone cards; hangar unlocked cards: replace the select button with CommitSuppliesButton (testid per zone). (d) CommandOverview LandedCommit: replace static supplies-short block + eligible button with CommitSuppliesButton (label override t("cmdov.commitSupplies")), keep retired/gone branches; thread onCraft into CommandOverview from its play.tsx mount (find mount; CommandOverview props gain onCraftExpedition?: (kind, count) => …).

## RESUME ORDER (heavy steps — ONLY on the coordinator's word; box memory must recover first)
1. TYPECHECK vs the EXACTLY-78 baseline, verified three ways (the guard fails open — never trust one read).
2. DRIVE (flow-check rig pattern, seeded states): stand short on suits → picker shows the greyed Observatory row with the true NEED/HAVE/SHORT (+ racks line when suits are racked) → build suits → row unlocks → open the deep site's box → COMMIT SUPPLIES from inside the box, no scroll → force a shortage (convoy fuel) → pop-up BUILD SUPPLIES AND THEN COMMIT lands the run → check the toggle, re-press short: no pop-up, direct build; fresh session: pop-up returns. Prove the button on EVERY surface S1–S8 (see enumeration below). Also drive piece 3: launch a run that burns suits below a second deep site's need → re-lock line in the colony log; load suits onto a buggy rack past the line → same notice.
3. POUR TO TEST ONLY: from ~/workspace/site-box-fix-wt/site, `set -o pipefail; bash build-vercel.sh draconians-world`, TEST proj.py neutralize/restore (verify by GET), vercel-deploy.py WITH the missing-files check, verify /api/health serverBuild on the TEST domain matches the built commit. FLAG (state it plainly in the report): TEST's Neon DB is suspended (network-transfer quota) until Nov 30 2026, 7:00 PM EST — the pour can land while the walk can't be served.
4. Final report to parent: five pieces each driven/proven or not, surface enumeration, typecheck result, pour stamp, TEST-DB flag.

## Surface enumeration (Surface Coverage Law) — every place a site box / commit stands
- S1 play.tsx ExpeditionsTab launch pad (the top commit button) — commit exists; gains pop-up flow.
- S2 play.tsx destination picker rows — NO commit today → add (accessible rows); locked deep rows NEW (piece 1).
- S3 play.tsx mild-zone cards grid — NO commit today → add.
- S4 play.tsx Expedition Hangar deep cards — select-only today ("Commit Supplies above" = the convicted scroll) → add real commit; lock line gains HAVE/SHORT (piece 2).
- S5 SiteLaunchPad — mounted in WorldGlobe site sheet (WorldGlobe.tsx:4674) + CircuitPage NodeSheet (CircuitPage.tsx:1706). Commit exists (disabled when short) → tappable + pop-up flow.
- S6 OperationsRoom explore launch face (components/rooms/OperationsRoom.tsx) — own LAUNCH THE TEAM (disabled when short) → tappable + pop-up flow; offering line ~line 936 gains warplate (piece 4).
- S7 CircuitPage NodeSheet offering line (~1681) gains warplate (piece 4); its pad is S5.
- S8 CommandOverview LandedCommit — the Nov 24 COMMIT SUPPLIES home; shortage today is static text → gains the same pop-up flow (One-Design: same action, same behavior).

## Design decisions (from code truth)
- Supplies are NOT bench-made (passive income + store only; pad doctrine comment). "BUILD SUPPLIES AND THEN COMMIT" = build every BENCH-MADE blocker at the Workshop (step-out kits, convoy gas/battery/skmech — engineHelpers.benchShorts/blockingBenchCrafts), then commit through the SAME launch path. Non-buildable remainder (supplies/embers/energy/slots) is named in the pop-up with its remedy door — never silent, never a fake number.
- Flow runs across state refreshes: craft current first-refusal's bench items → state updates → re-derive → repeat (cap 6) → eligible → host's own proceed (deep zones still detour through the host RiskModal).
- Toggle: sessionStorage keyed by colony gameId ("this login"), resets next login; when set, a short press runs build-then-commit directly; if still blocked, the refusal line is spoken (flash/note) — never silent.
- Piece 3: engine.noteDeepRelocks(state, hazmatBefore, cause) → log() line; called in launchExpedition (gear burn) and in api applyVehicleFitFn (rack load of hazmat). hazmatInRacks helper in vehicle-loadouts.ts (fitOf over buggy+ship racks).
- Piece 4: forge.warplateOffering(zone) reads FORGE_CONFIG (dropChanceByTier/dropQtyByTier) — same table the drop rolls from (engine.ts:3870).

## Verify
Flow-check rig drive (seeded states): short-on-suits picker row + ledger → build suits → unlock → deep box commit in place → forced shortage → pop-up builds-then-commits → toggle suppresses for session only. Typecheck vs EXACTLY-78 baseline, three ways. Pour TEST, verify /api/health serverBuild.
