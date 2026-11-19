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

--- merged in battle-board checkpoint (Nov 19) ---

# BATTLE-BOARD CREW — CHECKPOINT

Worktree: ~/workspace/battle-board-wt · branch `battle-board` off wave-line bc60129
Dev bind 127.0.0.139 · CDP 9769 · Do NOT pour (coordinator merges + pours).

## Setup (done)
- Worktree created at bc60129; site/node_modules symlinked to portal-wt; routeTree.gen.ts copied from tools/preserved (gitignored, never commit).

## HANS RULING (Nov 19 ~03:38 EST) — scope adjustment
1. CAMERA GESTURES STAY. Two-finger scheme (drag up/down = tilt, twist = rotate, pinch = zoom) is APPROVED as designed — "a fresh look." Do NOT redesign/simplify/replace touch camera controls. Defect 2 narrows to: view fits screen width exactly + browser never page-zooms (pinch reaches the camera, not the page).
2. GRAPHICS ARE THE COMPLAINT — Defect 1 (background void/smear) is the heart of the job.
3. NEW SCOPE — MOUSE PARITY: every camera move two fingers make needs a mouse leg on desktop: wheel = zoom, drag = move, right-drag (or equally discoverable) = tilt + rotate. Audit current mouse offering, wire missing legs mirroring the touch scheme, prove at 1440×900. Report mapping leg by leg.
4. Defect 3 (after-action report → real Window-Law window) unchanged.

## Findings so far
- Window family: components/windows/WindowFrame.tsx (drag title bar, resize grip, minimize, close, win-body scrolls via CSS) + WindowHost.tsx + game/windows/window-store. Battles window uses this family.
- The in-battle "AFTER-ACTION REPORT" Hans photographed = the battle RESULT SHEET in BattleScene.tsx (~line 7224+): fixed bottom sheet `absolute inset-x-0 bottom-0 z-30`, card `max-w-[420px]`, views actions/report/save. NOT a window: no drag, no minimize, body doesn't scroll as a whole (only inner lists max-h-24), right edge slides under the side rail at phone widths (esp. with Defect 2's overflow).
- Viewport meta (__root.tsx): `width=device-width, initial-scale=1, viewport-fit=cover` — NO maximum-scale / user-scalable=no → browser can page-zoom. Part of Defect 2.
- Canvas sizing (BattleScene main loop ~line 1701): resize() reads wrap.getBoundingClientRect(); effDpr = renderScale(r.width, hCss, devicePixelRatio, 2.625) from game/graphics-quality.ts (0.30M pixel budget); canvas.width = r.width * effDpr etc.
- Background paint: ~line 3739 a `bake` drawImage; line ~3760 a SELF-drawImage stretch: `c.drawImage(c.canvas, 0, groundTopRow, w, 2, 0, hz, w, groundTopRow - hz)` with comment "to the sky: no void band, no seam" — prime suspect region for Defect 1, reading next.

## HANS RULING 2 (Nov 19 ~03:41 EST) — TEACH THE CAMERA IN THE GUIDED BATTLE
- New lesson in the battle act's lesson flow, EARLY (touchdown window, before first contact): three moves one at a time — TILT (two-finger drag up/down), ROTATE (two-finger twist), ZOOM (pinch). Perform-to-advance: step completes only when the player actually does the gesture (camera delta detected). Device-aware: mouse devices learn wheel zoom / drag move / right-drag tilt+twist, same rule. Skip stays; exiting mid-lesson loses nothing; never a gate stalling the first fight. i18n ×5, planet's own adjutant.
- AMENDMENT (~03:42): the teaching ART is specified — animated drawn gesture diagrams on the card: two finger dots on a dark board; ROTATE = fingers twisting + curved arrows; TILT = fingers + straight arrows sliding up/down; ZOOM = fingers + arrows spreading/drawing together; art ANIMATES in a loop while the step is up. Mouse side drawn as a mouse (wheel + scroll arrow; body sliding for drag; right button lit + tilt/twist arrows). One short adjutant line per step — the picture carries it. Build as small reusable SVG components (game style: clean marks, glowing arrows, dark board), not stock icons/emoji. Proof bar: a stranger could copy the move from the picture alone, sound off, text covered. Screenshot each touch step + one mouse step at phone size.
- DESIGN DECISIONS (crew, from code):
  - Framework: steps gate on bus events via noteTutEvent + stepMatchesEvent (framework.ts). battle-observer.ts already emits {name:"zoom"} on zoomLevel change (pinch AND wheel both land there via zoomBy→setZoomLevel) and {name:"camera", orderKind: mode} on camera-MODE switch (not gestures).
  - Tilt/rotate live in povRef (az/el) inside BattleScene, invisible to the observer. BattleScene already fires noteTutEvent directly elsewhere (comms dismiss). Plan: in povOrbitBy, accumulate Δaz/Δel per gesture; crossing ~0.03 rad fires {name:"camera-rotate"} / {name:"camera-tilt"} once per axis. Lesson steps: done {kind:"event", event:"camera-tilt"|"camera-rotate"|"zoom"}.
  - TWIST GAP (must state plainly): today's two-pointer handler reads spread (zoom) + centroid travel (orbit) ONLY — pinchRef stores {d, cx, cy}, no pointer-axis angle. A pure in-place twist changes NOTHING today. Hans's scheme (and his lesson) names twist = rotate, so the crew ADDS a twist read on the same povOrbitBy path: track pointer-axis angle in pinchRef (gated d>40px), Δθ (screen coords, clockwise+) → povOrbitBy(Δθ / POV_ORBIT_AZ_PER_PX, 0). Addition, not redesign: existing reads untouched; centroid-horizontal drag still rotates too (same az delta detection).
  - Placement: battle act (acts.ts id "battle"), insert camera lesson as lesson 2 — after "Meet your five squads" (lesson 1), before "Tap and move". Battle still stands in MANUAL until the player's first order, so the lesson runs inside the touchdown window without stalling the fight.
  - Device-aware text: steps carry static body/doLabel; card renders from localized acts. Device variant seam TBD after reading localize.ts (likely step-level mouse variant fields picked by pointer-type in the card/host).
  - Art: new components/tutorial/GestureArt.tsx — animated SVG (CSS keyframes), variants: tilt / rotate / zoom / mouse-wheel / mouse-drag / mouse-right-drag. Card renders it on camera steps' action page (and speech pages if space allows on the strip).

## HANS RULING 3 (Nov 19 ~03:44 EST) — THE COMMS LESSON (same tutorial family)
- Extend the EXISTING comms act/lesson (battle-observer already hears "comms-open") — extend, don't rebuild.
- 1. AUDIO WAKES HERE: this scene is the new player's audio turn-on; adjutant's voice first; mic ask in-fiction in adjutant's voice, on a player tap (gesture+permission). Mic denied/unavailable → one line, continue on tap path, never a wall.
- 2. TUTOR USES COMMS FIRST: adjutant speaks an order over comms (audible voice line), a squad answers in its own voice and MOVES. Player watches order → ack → boots moving once before being asked anything.
- 3. THEN THE PLAYER SPEAKS: prompt the exact order "All squads — charge the line." Comms button flashes (standing law). Player presses comms, says it, closed-vocab ear catches it, ALL squads charge visibly/immediately, a squad voice answers. That charge completes the lesson.
- 4. AUDIO PRIORITY LAW in the mix during the lesson: comms outranks everything — music steps aside, battle noise sits UNDER voice while comms is live.
- 5. Safety valves: recognition misses twice → same order offered as a tap, no shame/stall; skippable; leaving mid-lesson loses nothing; battle never waits on the lesson.
- 6. Build against wave-line's current comms AS IT STANDS. If closed-vocab snapping lives only in unmerged answering-net (3f3c12f), do NOT merge — name it as a dependency gap for the coordinator.
- 7. i18n ×5, planet's own adjutant voice.
- PROOF HONESTY: the rig cannot literally speak into a mic — say so plainly; prove everything around it: audio-on flow, permission grant+deny paths, tutor demo order firing, prompt step rendering, tap fallback completing, spoken path driven as far as harness honestly can (injected recognition result) with the seam named. Screenshots per step at phone size, self-graded.
- EXISTING SEAMS (from framework read): VOICE GATE already exists — act "battle", lesson "comms" (VOICE_GATE_ACT_ID/LESSON_ID in framework.ts); skip is BLOCKED on that lesson until a {kind:"configure"} step completes ("the voice gate"); ui-store carries voiceGateNote; the card renders the gate note. StepDone kind "configure" exists for voice setup. Need to read the existing comms lesson in acts.ts + the voice/comms stack before designing deltas.

## COMMS LESSON — design (from code, Nov 19)
- Existing comms lesson (acts.ts commsLessonSteps): what-comms-is → demo-open-comms → open-comms-yours → the-sayable → the-unsayable → the-channel → your-own-words → demo-commands-config → configure-your-voice (VOICE GATE) → your-first-order (typed "Squad 1 hold", event order/orderKind "order").
- Voice stack IS in wave-line (no answering-net dependency found yet): game/war/voice-recognizer.ts, mic-access.ts, command-book.ts (kind "charge", addressee "all"), VoiceConsole.tsx, voice engine (speechSynthesis) in game/voice/. dispatchVoiceCommand → dispatchBattleOrders → applyVoiceOrders; charge case → issueChargeOrder per squad; accepted charge logs kind "order", dest "CHARGE THE LINE", reason "charge the line and break through".
- DISTINGUISHING the charge step from the hold step: extend TutEvent + event StepDone with optional `dest?: string` (leader precedent); observer includes entry.dest on order events; charge step = {event:"order", orderKind:"order", dest:"CHARGE THE LINE"}.
- Tutor demo: new DemoAction "comms-order" — DemoRunner performs via a NEW demo-driver method (driver is the house seam for scene-local doors): BattleScene registers dispatchVoiceCommand as driver.demoVoice(text) in guided scenes only. Tutor line goes through REAL comms dispatch (bubble + receipt + squad moves) but is filed as a demonstration in the log sense — CAREFUL: dispatch logs kind "order" entries; observer folds them only against the CURRENT step (the demo step doesn't match events), and the demo order must NOT be a charge (use a single-squad move/hold) so it can't satisfy the player's charge step. Wake: by comms-lesson time the battle is already awake (player's lesson-2 order), so a real comms demo order is safe.
- Player speak step: NEW final step "speak-charge" after your-first-order: event order/orderKind "order"/dest "CHARGE THE LINE". doLabel prompts Hans's exact words: "All squads — charge the line." Comms button flash: BattleCommsPanel/VoiceConsole — check for an existing flash seam; the tutorial focus system (step.focus = "comms-tab"/"comms-input") already pulses the target — verify the comms tab pulses under focus; if the flash law needs the comms BUTTON itself flashing while this step stands, wire focus → comms tab flash class.
- Mic ask / audio wake: NEW read step "audio-wakes" early (after what-comms-is): adjutant's line names the mic ask ("Your comms run on your voice — open your microphone"); the actual permission prompt fires from the mic button / recorder (mic-access.ts) when the player taps — the configure step's recorder is the in-lesson tap that asks. Deny path: mic-access surfaces which failure in plain words (per COMMS_UNSAYABLE #6) and the typed lane continues — verify in code + drive (CDP permission deny).
- Tap fallback after 2 misses: needs a miss signal — VoiceConsole refusal path (pushVoiceReceipt translate "voice.notHeard" at BattleScene 6242) is scene-local. SEAM DECISION pending VoiceConsole read: either (a) count order-rejected/not-heard via a small scene-UI-store counter the console writes, host shows the tap chip in GuidedBattle under the card (pattern: showConfigPanel) calling driver.demoVoice? NO — the fallback must be the PLAYER's order, not a demo: it must log as the player's own (kind "order") and complete the step. driver method name: `voiceOrder(text)` used by BOTH tutor demo (attributed to adjutant via postComms line before dispatch) and the fallback chip (player's tap = player's order). Attribution lives in the comms bubble text, not the log kind — acceptable: the log kind "demo" exclusion exists to protect the WAKE + the move step; the comms lesson is past both. State this in the report.
- Audio priority: probe exposes duck(); battleSfx ducking exists — verify the lesson-time behavior in drive (probe duck() while comms live) and report honestly what's already law vs what I add.

## DOOR FLOW (drive discovery, Nov 19)
- Fresh-device door on bc60129: claim → DoorBattle phases PROLOGUE (DoorPrologue, skip testid door-prologue-skip) → MEET (AdjutantMeet: adjutant-meet-next → adjutant-meet-done) → battle. The adjutant-drive predates the prologue merge; battle-board-drive.mjs now walks all three beats.
- First 720 run: battle never mounted because the drive waited at the prologue. NOT a product defect — a rig gap (same family as the Nov 18 flow-crew adjutant-card lesson). Drive fixed; field-log it.

## DEFECT 3 — conversion design
- New window kind "battle-report" (WindowKind union + WindowHost body switch + icon). Body: components/windows/BattleReportWindowBody.tsx — verdict header, Actions/Report/Save views (extracted sheet content), EXIT BATTLE button.
- Scene-local callbacks (retry/rechallenge/saveReplay/watchReplay/saveFormation/exit=onClose) + resolved data reach the body through a registry seam mirroring demo-driver: game/war/battle-report-host.ts (register/unregister/read by battleId). BattleScene registers when resolvedSide stands + openWindow("battle-report", {key: scene.id, props:{battleId}}); unregisters on unmount/scene change; the fixed sheet JSX (fullscreen branch only — embedded has none) is removed.
- WindowHost is mounted inside DoorBattle for the guided battle (ctx=null host renders battle kinds) — must confirm "battle-report" renders under ctx=null like its siblings.

## Build status
- `bun x vite build` (draconians env) exit 0, 22.97s — dist ready for the repro drive.

## TODO
- [ ] Read graphics-quality.ts renderScale + background paint region (~3550–3850)
- [ ] Find fullscreen root layout + the too-wide element (Defect 2)
- [ ] Audit mouse handlers (wheel/drag/right-drag) vs touch legs (mouse parity)
- [ ] Reproduce all defects in drive at 720×1640, 390×844, wider aspect, 1440×900 desktop
- [ ] Fix Defect 1 root cause
- [ ] Fix Defect 2 (fit width + page-zoom lock)
- [ ] Mouse parity wiring
- [ ] Defect 3: report → WindowFrame family window
- [ ] Before/after screenshots at Hans's two moments; typecheck GUARD OK; suite ZERO NEW vs fails-9c2866a.txt
- [ ] Field-log entries for oddities

## RESULTS (Nov 19, later — supersedes the open items above)

### DEFECT 1 — background void/smear: ROOT CAUSE + FIX (commits 6e6d0ad → 6d68ef4 → 6cec554)
- Proven numerically (Node replication with the game's own pov-projection at the driven seat): at phone aspects the far bands (28–29 of 29) hit det=0 — all bake anchors clamp to the rim row, bands skip, groundTopRow stalls at 33.8% of height while the horizon sits at 21.7%. The old horizon strip then (a) stretched 2 source rows over ~199px = the curtains, and (b) self-drew with a source rect in backing pixels but CSS-unit width — at effDpr 0.503 the source overran the canvas, clipping the smear to the left ~50% and leaving the right side unpainted = Hans's shape.
- FIX v3: the band loop is back at POV_MAX_DEPTH; the far field (horizon → deepest band) is ONE clipped affine draw of the bake's faced rim slice (320 bake px: edge melt + first true texture), axes transposing for east/west looks; unproject-failure fallback fills the bake surround tone (day/night variants).
- PROVEN: canvas profiles at 720×1640 contact — rows 22%→98% continuous textured luminance (63–91) with real variance, no void, no curtain band; screenshots graded by eye at 720 + 390 (night palette on the test world; the two killers were palette-independent code defects).

### DEFECT 2 — too wide / page zoom: TWO LAYERS, BOTH FIXED (6d68ef4 + header commit)
- Layer 1 (page): viewport had no maximum-scale/user-scalable=no → browser page-zoomed the game (the friend's "page zooming in and out"). FIXED: viewport lock in __root.tsx (GAME-WIDE surface — name it), gesturestart/gesturechange preventDefault in RootComponent (iOS), touchAction:"none" on the battle fullscreen root. Driven: layout wideCount 0 at 720/390/1180, visualViewport scale 1 before AND after a driven pinch (pinch reaches the camera only).
- Layer 2 (header under the frame): CockpitFrame (z-20) paints over the battle header (z-10); its brow (~3.1% of height at content x) and pillars (~5.6% of width) ate the header's first letters at phone widths — Hans's "uided first battle" / "hen Vanguard" / clock ":45" are THIS, not page shift. FIXED: header content row padded clear (6.5% sides, 3.2vh top; band background + frame art untouched), and the comms bubbles' fixed 6.75rem perch now rides the MEASURED header height (var(--win-top-reserve)) — the taller header had pushed the clock row onto the PHASE bubble. Driven at 390: title, badge, clock row all whole; PHASE bubble sits below the band.
- RESIDUAL NIT (named, not chased — exhibit-295 HUD-collision family, already before Hans): at 390 the "ASSAULT · GROUND" chip's left letters sit under a small HUD pill; the clock's NEXT column's last letter touches the pillar glow line. Both readable; neither is a screen-edge crop.

### DEFECT 3 — report window: BUILT (6d68ef4), drive proof in the comms720 leg
- game/war/battle-report-host.ts registry seam + components/windows/BattleReportWindowBody.tsx (same testids as the old sheet) + WindowKind "battle-report" (deliberately NOT in BATTLE_WINDOW_KINDS — the report is the one surface left standing at resolution; the scene closes its own window on unmount/retry/re-challenge). The 294-line fixed sheet is deleted from BattleScene.

### CAMERA LESSON + MOUSE PARITY (3c77fd7 + ears fix)
- Lesson "camera" = battle lesson 2 (after vectors, before tap-move): tilt / rotate / zoom / move, perform-to-advance, animated GestureArt SVG on every page of each step (touch + mouse variants, pointer:fine switches text AND art), Skip/Leave intact, i18n ×5 (32 new keys ×5 langs, gate test green).
- TWIST READ ADDED (stated plainly): the two-pointer handler never read the pointer-axis angle — a pure twist did nothing. pinchRef now tracks ang; Δθ feeds povOrbitBy. It reads ONLY on settled moves (centroid travel ≤6px AND spread change ≤6px in that event): pointer events arrive one finger at a time, so mid-drag the pair is briefly skewed and that transient is not a twist (proven by drive: a hard two-finger tilt drag no longer leaks rotate/zoom completions).
- Ears: povOrbitBy accumulates Δaz/Δel (gates 0.14/0.10 rad) → camera-rotate/camera-tilt; povPanDrag travel ≥0.03 → camera-move; zoomBy accumulates signed level travel ≥0.2 → camera-zoom (the observer's plain "zoom" event is untouched — the wide-picture lesson reads it).
- MOUSE AUDIT (code + drive): wheel → zoomBy ✓ existed; left-drag → povPanDrag/panBy ✓ existed; RIGHT-drag → povOrbitBy ✓ existed (command mode) but was UNDOCUMENTED — BattleControlsBody's Camera section now states the full mapping both devices. Desktop drive leg proves each leg's probe deltas + performs the camera lesson with mouse legs.
- DRIVE: cam720 leg 11/11 PASS — vectors walked, each camera step advanced ONLY on its own performed gesture, art mounted on every step (252×147), page-zoom locked.

### COMMS LESSON (3c77fd7 + GuidedBattle chip)
- Steps added into the existing comms lesson: audio-wakes (read, after what-comms-is), tutor-order (demo "comms-order": adjutant bubble in his voice → dispatchVoiceCommand through the scene's own comms door → squad receipt + boots move; DemoRunner performance), speak-charge (final step; done = order event with dest "CHARGE THE LINE" — observer now carries entry.dest; TutEvent/StepDone gained optional dest).
- Voice-miss seam: dispatchVoiceCommand fires noteTutEvent {name:"voice-miss"} when a line falls through unclaimed. GuidedBattle counts misses while speak-charge stands; at 2, a tap chip (tutorial-charge-fallback) offers the same order as a tap through the same comms door — completes the step as the player's own order.
- NO answering-net dependency: the closed-vocab ear, charge kind ("all squads charge" → kind charge, addressee all), receipts and the guided-drill commitment exemption all live in wave-line already.
- Mic paths: the ask is in-fiction in the audio-wakes step; the actual permission fires from the player's tap on the mic (browser gesture rule) — VoiceConsole's denied line (voice-mic-denied) is the one-line continuation, never a wall.
- PROOF HONESTY: the rig cannot speak into a microphone. The spoken path is proven up to the recognizer seam: prompt renders, mic tap renders grant/deny state, misses counted via the typed lane of the SAME dispatchVoiceCommand (typed and spoken share the door), fallback completes, charge fires. The literal microphone→transcript hop is the named seam.

### TYPECHECK / SUITE
- Typecheck: GUARD OK (78 diagnostics, all baselined; the crew's one new TS2366 — defaultTitle exhaustiveness over the new WindowKind — fixed by adding the battle-report case + windows.battleReportTitle key ×5).
- Suite: see final run below (judged ZERO NEW vs fails-9c2866a.txt).

### DRIVE HARNESS NOTES
- battle-board-drive.mjs (journey/contact/mouse-audit legs) + battle-board-proof.mjs (cam720 / comms720 / desk legs; BB_SEED=camera|comms parks progress via the game's own persistence key — a named harness seam).
- Rig lesson (field-logged): demo steps need their speech paged AND the "Show me" press (tutorial-demo-play) — a demo never fires from standing on the step.

## FINAL RESULTS (crew complete — ready for coordinator merge + pour)

- COMMITS (branch battle-board, off bc60129): 6e6d0ad, 6d68ef4, 6cec554, 3c77fd7, 2662aa7, 3eab6a9, 3da00ec, 5a6de2c, ac188c4, a5b99d4.
- TYPECHECK: GUARD OK (78 diagnostics, all baselined, 0 undefined).
- SUITE: ZERO NEW vs fails-9c2866a.txt (5633 pass / 27 fail, all 27 in the baseline list; name-diff empty). Seven initial new fails were pins on the OLD curriculum/sheet shape — updated honestly (see a5b99d4), never weakened: the exit pin still demands a full-size EXIT in every view, now read in the window body.
- DRIVES (all zero exceptions):
  - 720 journey/contact 4/4 · 390 4/4 · wide 4/4 · desktop audit 4/4 (wheel zoom 1.57→3.70; left-drag center −0.051; right-drag az +0.524/el +0.100).
  - cam720 11/11 — camera lesson performed step by step, touch + art on every step; page-zoom locked (visualViewport scale 1→1 under a driven pinch).
  - comms720 (final run d) — audio-wakes renders; tutor-order demo fired through the real comms door (receipt "Squad 1 — Main — moving north, 40 paces"; a squad displaced); configure auto-completed with the flag standing (fix 5a6de2c); typed first order accepted; speak-charge prompt rendered; mic tap rendered the DENY path (voice-mic-denied — the harness cannot grant a mic; the grant path is the same tap on a real device); two typed misses → fallback chip → tap → charge completed the lesson (advanced to free-rein).
  - desk 9/9 (×2, second with the named pointer:fine harness shim) — all four mouse legs perform-advance the camera lesson; mouse art mounted on every step.
  - report390 11/11 — window opens on honest resolution (both outcomes seen across runs), drags by the requested delta, Report view scrolls (sheetScrollTop 336 of 565), minimizes to the tray, reopens, closes. report720 run: opens/drags/minimizes/reopens/closes PASS (scroll there is vacuous — content fits the tall window; the 390 run carries the scroll proof).
- PROOF HONESTY (named seams): (1) the rig cannot speak into a microphone — the spoken order is proven up to the recognizer seam: prompt, mic tap paths, misses via the typed lane of the SAME dispatchVoiceCommand, tap fallback, charge completion; the literal mic→transcript hop is unproven in-harness. (2) The mic GRANT path (comms-countdown) was not rendered in-harness (headless denies); the DENY path was. (3) Far-field drives ran the test world's night/dusk palettes; the two Defect-1 killers were palette-independent code defects, and the day fallback tone ships in the same draw. (4) 390/dpr2 emulated drags were erratic across runs (frame rescue repositioning) while 720/dpr1 drags were exact twice — the 390 drag PASS in the final run used the same helper; graded harness-suspect, field-logged.
- SURFACE COVERAGE: driven — guided battle fullscreen (720/390/1180/1440), camera lesson (touch + mouse), comms lesson end-to-end, report window (720 + 390), battle header (720/390/1440), comms bubbles perch. Named gaps: embedded (non-fullscreen) battle variant — untouched by design (report sheet never existed there; header padding is fullscreen-branch only); ground-game cockpit frame — CockpitFrame itself unchanged, only the battle header's content padding moved; other planets' adjutants — the lessons are adjutant-agnostic (the framework seats the planet's own tutor; driven on Draconians/Vaskar).
- SHARED-SURFACE NOTE for the pour: the viewport zoom lock lives in routes/__root.tsx — it is GAME-WIDE (every route), which is the game's stated intent (pinch belongs to scenes, never the page). The comms-bubble perch change rides --win-top-reserve, set only by the fullscreen battle header; elsewhere the fallback (6.75rem) keeps old behavior.
