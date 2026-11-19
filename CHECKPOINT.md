# LAB BATCH BURN — CHECKPOINT

Task: Hans ruled Nov 19 ~03:49 EST — "Batch it — one study can burn up to 100 embers."
Build + prove only. DO NOT pour, DO NOT merge.

## Setup (done)
- Worktree ~/workspace/lab-batch-wt, branch `lab-batch` off wave-line bc60129.
- site/node_modules → symlink to ~/workspace/portal-wt/site/node_modules.
- site/src/routeTree.gen.ts copied from ~/workspace/tools/preserved/ (gitignored, never commit).
- Dev server: vite dev on 127.0.0.140:8941 (world env draconians-world), CDP 9770. Seeded via flow-check/seed-local.mjs into site/data (gitignored): testwarlord1/2, draconians, 5000 embers, scientists 2, Lab T1.

## Facts (from task brief, verified in parent context)
- studyEmberCost(state) = labEmberBurn(state); LAB_TIERS.emberBurn tiers 1–5 = [2,4,6,10,14].
- Ember study CONSUMES the burn; chipset study does not (leave chipset alone).
- Benches LAB_TIERS.benches = [1,1,2,2,2] — unchanged. A batch occupies ONE bench.
- Yield already scales with burn (engine.ts ~2344). Duration via studySecs / researchTimeMult.

## Code map (read Nov 19)
- types.ts:73 StudyJob {id, kind, startedAt, durationMs, status} — add optional `burn?: number`.
- engine.ts: beginStudy ~3930 (capacity = state.scientists; deducts studyEmberCost; duration studyDurationMs);
  studyEmberCost 2344; studyInsightGranted 2353 (throughput = burn/2 — extend with optional burn param);
  studyDurationMs 2389 (ember base 40_000 × race studySpeed × TIME_SCALE=1);
  advance() completion ~2810 calls studyInsightGranted(state, s.kind) — must read s.burn.
  NOTE: researchTimeMult bends research jobs (studySpeedMult 1930), NOT studies — studies ride
  studyDurationMs. Brief said "researchTimeMult path"; real path is studyDurationMs. Named in report.
- client-utils.ts: studyLedger 168 (ember cost = studyEmberCost); engineHelpers.studySecs 396.
- api.ts: studyFn 2262 — validator {token, kind}; add optional burn, pass for ember only.
- routes/play.tsx: LabTab study card ~4261-4310 (ember card hardcodes "2" in header/desc/button gate —
  in-scope fix); StudyProgress 4095 (add batch line); onStudy wiring line 2124.
  act() flashes server errors → Button-Law explain path works via engine refusal.
- i18n: game/i18n/langs/{en,es,pt-BR,ru,fa}.ts — new keys in all five, placeholders matched (test-enforced).
- Debrief labReport (debrief.ts ~748): counts STUDYING STUDIES (count of records) — a batch is one
  record on one bench, so the line stays TRUE. No touch. Named in report.
- Tests model: game/lab-ledger.test.ts (fixture: newGame watchers; setTier via ensureBuildingTiers).

## Steps
- [x] Worktree + symlink + routeTree copy
- [x] Read study code (map above)
- [x] Engine: study record carries burn; start accepts batch (base..min(100,held)); duration = N/base × base duration; yield reads study burn; old saves (no burn field) complete at tier burn
- [x] UI: batch picker (Base / ×5 / ×10 / MAX presets + steppers + number), ledger lines BURN/HAVE/TIME/YIELD, SHORT state (button stays tappable, engine refusal flashes), bench row shows batch + remaining time
- [x] i18n: 12 new keys ×5 languages, placeholders matched
- [x] Debrief bench line check — counts studying STUDIES; a batch is one record on one bench, line stays true. NO TOUCH.
- [x] Unit tests: lab-batch.test.ts (19 tests) + lab-ledger pins updated; 72/72 across the three lab suites
- [x] typecheck GUARD OK (78 baselined diagnostics, 0 new)
- [x] Full suite ZERO NEW vs fails-9c2866a.txt (5694 tests; 27 unique failing names, ALL in baseline set; comm -13 empty)
- [x] Drive at 390×844 + 720×1640 — run 3: 24/24 legs PASS (~/workspace/lab-batch-drive/run3.log).
  Base card BURN 2 · TIME ~40s · YIELD ~18 → MAX: BURN 100 · HAVE 5000 · 4900 left ·
  TIME ~33m 20s · YIELD ~900 → Begin: bench row "burning 100", 33m 20s left, purse −100 →
  RELOAD: still burning, 32m 48s left → save file burn=100, durationMs=2,000,000 →
  720×1640: card re-proven + second bench started (two batches, one per bench).
  Shots in ~/workspace/lab-batch-drive/shots/ (out of tree), graded by eye.
  Runs 1–2 failed on PROBE defects only (first-visit card + adjutant card eat
  taps; a bottom-edge tap lands on the fixed nav) — taught the probe to
  dismiss cards and tap only uncovered, centered buttons; the game was
  never the failure. Both covers field-logged (adjutant entry Nov 19 ~09:15).
- [x] Field-log any oddities — two entries: (1) silent founding +5 embers
  (Draconians first advance, no Chronicle line; Watchers +0); (2) adjutant
  duty card covers the Lab study card's ledger + Begin button (720 frame).
- [x] Final report: formulas, tests, drive, surfaces, gaps

## Notes
- Facts correction vs the brief: study duration does NOT ride
  LAB_TIERS.researchTimeMult — that bends research jobs (studySpeedMult,
  engine.ts ~1930). Studies ride studyDurationMs (base × race studySpeed ×
  TIME_SCALE). The batch scales through studyDurationMs, the real path.
- Capacity is state.scientists in code (the tier card's "Benches" line is
  LAB_TIERS.benches — a display ladder). Untouched either way; a batch
  occupies exactly one capacity slot, proven live (two batches, 2 cap).
- Completion Chronicle line now names the burn ("finished studying 100
  Embers") — was "an Ember" for every study; begin line already did.
- Dev server stopped; seeded site/data left in the worktree (gitignored).
