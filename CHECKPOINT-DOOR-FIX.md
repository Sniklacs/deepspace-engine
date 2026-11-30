# CHECKPOINT — door-fix (The Door Answers)

Branch `door-fix` off `wave-line` (9228160). Worktree ~/workspace/door-fix-wt.
(Named CHECKPOINT-DOOR-FIX.md because the root CHECKPOINT.md is the lab-batch
crew's tracked file on wave-line — not mine to overwrite.)
Dev bind 127.0.0.141, CDP 9771. Do NOT pour, do NOT merge.

## Defect (Hans's photos Nov 19 ~04:09 EST + field log 2026-11-19 ~04:09)
GroundView.tsx `stepThroughDoor` re-judges `atDoor(...)` at tap time and returns
SILENTLY when false, while the render loop shows the "Step through the door"
prompt on the same judge — boundary disagreement = a standing prompt that
answers nothing. Breaks Click Law / Button Law on the only exit off the ground.

## Code verification (Nov 19, this crew)
- GroundView.tsx:4578 `if (!pose || !atDoor(scene, pose.x, pose.z)) return;` — silent. CONFIRMED.
- Prompt driver loop :9785 `atDoor(...) && phase !== "fallen"` toggles doorPromptRef display. CONFIRMED.
- showDoorGuide :4571 raises doorGuideRef + setDoorGate(true) → loop draws pillar + edge arrow + distance. Exists.
- Transient bare-text pattern: navNote/speakNavNote (:3226), rendered :11063 (bare text, auto-fade 3 s). Mirror it for the door answer.
- sound.error() exists (game/sound.ts:295) — the refusal blip, used by other refused taps.
- ground-model.ts: DOOR_RANGE_M=3, DOOR_HALF_W=1.6; atDoor = segment distance ≤ 3. Door at scene.door {x:0, z:DOOR_Z=125}.

## Hysteresis shape chosen: TAP-JUDGE MARGIN (not a time latch)
New pure judge in ground-model.ts: `doorTapVerdict(scene, x, z, fallen)` →
- fallen → "silent" (offered nothing, answered nothing — doctrine unchanged)
- segmentDist ≤ DOOR_RANGE_M + DOOR_STEP_MARGIN_M (1.5) → "step"
- else → "answer" with distM = rounded center distance (same number the guide arrow reads)
Why margin over latch: deterministic, pure, unit-testable; a standing prompt's
tap lands within a frame or two — the hero cannot honestly move 1.5 m in that
gap, so the margin swallows exactly the flicker and nothing else. The OFFER
(loop) still uses strict atDoor; the margin widens only the completing tap.
No Death-Dodge unchanged: margin is not through; the fight judges until the tap.

## Sibling audit (checked, this crew)
- Forward-base door (ground-fb-door): LATCHED-REF pattern — the loop latches
  fbDoorSiteRef in the same pass that shows the prompt; the tap never re-judges
  geometry. Its `if (id && onForwardBaseDoor)` silent branch is unreachable
  while the prompt stands. NOT the same defect. Same for turret + vehicle
  prompts (latched refs). → field-log entry as an audit note + a warning not to
  copy the re-judge pattern.
- Site doors: game/site-door.ts is a navigation intent bus (SiteGroundPage →
  ArrivalPage), no tap-time position judge. Not the same pattern.

## Steps
- [x] Worktree + checkpoint.
- [x] Defect verified; siblings audited.
- [x] Model: doorSegmentDistM / doorDistM / DOOR_STEP_MARGIN_M / doorTapVerdict (commit 9dccc7e).
- [x] GroundView: stepThroughDoor answers; doorNote bare-text line; guide raised (9dccc7e).
- [x] i18n ×5: ground.door.tooFar (9dccc7e).
- [x] Tests: ground-model.test.ts tap-judge cases (9dccc7e).
- [x] Typecheck GUARD OK (78 baselined diagnostics, 0 new) + full suite ZERO NEW (27 unique fails, all in the 31-name baseline; ground-model.test.ts 60 pass incl. 5 new judge tests, 1 baseline fail).
- [ ] Drive 390×844 + 720×1640: taps at ~2.9 / ~3.1–4.4 / ~6 m.
- [ ] Field-log sibling audit entry + final report.

## Results (final)
- Typecheck: GUARD OK (78 baselined diagnostics, 0 new).
- Suite: ZERO NEW failures (27 unique failing names, all in the 31-name
  baseline fails-9c2866a.txt). ground-model.test.ts: 60 pass incl. 5 new
  judge tests; the 1 fail in that file is the baselined TEX.command pair test.
- Drive, distances = segment distance to the door face (probe pose ±0.01 m):
  - 390×844: touch tap @2.99 m STEPS (4 ms; button verified top element).
    Flicker tap begun @2.96, judged @3.57 m STEPS (browser cancelled the
    held-touch click; proven via the handler click at the same range —
    the margin itself is pinned by unit tests at 3.1/4.4/4.5).
    @6.08 m: prompt NOT standing; tap does NOT step; ANSWER line stands:
    "Not at the door — the door is 6 m this way"; guide gate block/1 +
    edge arrow with "6 m". Walk-home touch step @2.74 m after the answer.
  - 720×1640: touch tap @2.83 m STEPS (6 ms, probe-720; button top element
    at (360,1360)). @6.07 and @6.10 m: ANSWER with the same line (runs 3+5).
  - Harness flakes (not product): run 3/5 single touch taps undelivered;
    cold-vite 504 blank first load; adjutant card over the Cradle door
    after idle — all field-logged with the drive-hygiene suggestion.
  - Drive-premise note: "spawn at the door" held on first entry (2.40 m);
    a returning entry restores the hero's last stand (6.13 m) — presence
    by design, not a defect.
  - Cosmetic note: at 390×844 the answer line's first letter kisses the
    Prone button's right edge; the sentence reads whole (bare text +
    shadow). Flagged for Hans's grade, not fixed — out of this build's scope.
- Answer line (en): "Not at the door — the door is {dist} m this way"
  (key ground.door.tooFar; es/pt-BR/ru/fa carried).
- Commits: 9dccc7e (fix + tests + i18n), checkpoint commits. NOT poured, NOT merged.
