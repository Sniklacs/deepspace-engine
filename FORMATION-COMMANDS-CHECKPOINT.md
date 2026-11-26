# FORMATION COMMANDS CHECKPOINT — TARGET / PRESSURE / PUSH (parked mid-build)

- Order: Hans, Nov 25 2026 ~20:54 EST — "formations commands — we need to add Target and Pressure and Push — and they have to recognize troops: 'Target Wardens' — they should be shooting Wardens; 'Pressure the Bulwarks' — they should be pressuring the Bulwarks."
- Branch: `formation-commands`, worktree `~/workspace/formation-commands-wt`, base `94dca8d` (wave3-merge-wt HEAD).
- PARKED Nov 25 2026 under the memory gate (box ~0.9–1.2 GB available, host squeeze). Light code work only throughout: NO tests run, NO vite build, NO Chrome drive. Everything below is committed; the working tree is clean. Resume from "RESUME HERE".

## Commits

- `3de0012` — the vocabulary + the record: new `site/src/game/war/squad-commands.ts`; `formations.ts` (DUTY_ACTIONS +3 verbs, `dutyKinds` on the plan group, sanitizer healing, `dutyActionLabel`); `squad-library.ts` (SavedSquad carries `dutyKinds`, same healing).
- `38ecd8e` — the launch path: `formation-entry.ts` stamps each plan group's derived commands onto its units; `deploy-loadout.ts` (`PlacedUnit.commands`, `stageUnits` carries it); `battle-scene-model.ts` (`SceneUnit.commands`).
- `2f8f53c` — BattleScene wiring STARTED, scaffolding only: squad-commands imports, `advanceStampRef` + reset. The sim behavior itself is NOT in this commit (see RESUME HERE).

## Typecheck

- Typecheck guard result: **78 diagnostics, TYPECHECK-GUARD: OK** — exactly the standing baseline, zero new.
- Tree it ran on: the committed formation-commands tree at `3de0012` + `38ecd8e` (vocabulary, record, launch path). The BattleScene scaffolding commit `2f8f53c` landed AFTER that run and is NOT covered by it — the guard is owed again once the BattleScene sim wiring (RESUME HERE items 1–3) lands.

## The kind list wired

The sim's canonical roster (`TROOP_TYPES` in war/troops.ts), named the way players name them, in `TROOP_KIND_NAMES` (war/squad-commands.ts):

| kind key | singular | plural (the object as spoken) |
|---|---|---|
| bulwark | Bulwark | Bulwarks |
| reaver | Reaver | Reavers |
| longeye | Longeye | Longeyes |
| thunder | Thunder | Thunders |
| warden | Warden | Wardens |

`resolveTroopKind(words)` is the one resolver: singular or plural, case-normalized; exactly one kind named or it returns null (two kinds named = ambiguous = no object, fail closed).

## Per-verb behavior

### TARGET <kind> — designed; record + launch path IN; combat-tick pick OWED
- Record: duty `target` + `dutyKinds.target = <kind>` on the plan group; saved in the recorded formation tree; rides the squad library; sanitizer strikes the duty if the kind does not stand.
- Launch: `squadCommandsForGroup` derives `{ verb: "target", kind }`; `placedUnitsFromPlan` stamps it on every unit the group fields; `stageUnits` carries it onto `SceneUnit.commands`.
- Sim (OWED, resume item 1): in BattleScene's combat tick, `kindTargetFor(u)` — for an attacker unit under this command, the nearest living enemy OF THAT KIND inside `engagementRangeWorld(u.kind)`, chosen BEFORE the commander's focus target and before plain nearest-enemy (`kindTargetFor(u) ?? focusFor(u) ?? nearestEnemy(...)`), in both the direct-fire and siege branches (a placed siege aim point still outranks). The kind never extends a weapon's reach. The pure picker `nearestEnemyOfKind` is already written and committed in squad-commands.ts.

### PRESSURE <kind> — designed; record + launch path IN; standing-advance block OWED
- Record/launch: as TARGET, with duty `pressure` + `dutyKinds.pressure`.
- Sim (OWED, resume item 2): a standing-advance block in BattleScene modeled on the FOLLOW block — per attacker squad, `squadCommandOf(members, "pressure")`; quarry = nearest living enemy of that kind (`nearestEnemyOfKind`, unbounded); the squad stamps orders toward a stop at its SHORTEST member weapon range × 0.9 from the quarry (every gun can engage; nobody stacks onto the enemy's square), re-stamped only when the quarry has genuinely moved on (`advanceStampRef`, already committed). Guards mirror follow: every member on-field (holding/advancing), none plotting (`moveAtS`), hold-position stance skips (siege never sweeps — pressure included), a live FOLLOW outranks it, an engaged squad is in contact and left to its guns. No quarry of that kind standing = the squad waits; it does not wander.

### PUSH — designed; record + launch path IN; standing-advance block OWED
- Record: duty `push`, no object (`squadCommandsForGroup` emits `{ verb: "push" }`).
- Sim (OWED, resume item 2, same block): quarry = nearest living enemy of ANY kind; same stop discipline. When no enemy stands, drive north to the enemy line (`enemyLineY` + 0.05 margin, already imported in BattleScene); when no line exists either, wait. PRESSURE outranks PUSH on the same squad (the named kind is the more deliberate order).

## Surfaces covered vs NOT covered

COVERED (code written + committed):
- Duty/command vocabulary (DUTY_ACTIONS) — the three verbs stand beside the existing nine.
- The recorded formation tree (FormationPlanGroup duties + dutyKinds, sanitizer) — a recorded formation carrying "Target Wardens" reloads with it.
- The squad library record (SavedSquad dutyKinds + sanitizer).
- The launch path (plan → PlacedUnit → SceneUnit).
- BattleScene scaffolding (imports, advanceStampRef).

NOT COVERED (owed — see RESUME HERE):
- BattleScene sim behavior: TARGET's combat-tick pick; the PRESSURE/PUSH standing-advance block; the live-order dispatch cases.
- Formation Room UI: the duty grid reads DUTY_ACTIONS so the three verbs will APPEAR as toggles, but the kind chips (picking the object for target/pressure), the toggleDuty default-kind handling, `dutyActionLabel` rendering at the read sites, and the library save/place dutyKinds carry in FormationRoom.tsx are NOT written — until they are, a target/pressure duty toggled in the room has no way to name its kind and the sanitizer will strike it on save.
- Voice parser (voice-command.ts): VoiceOrder kinds target/pressure/push, grammar lists (en keys `voice.kw.target` / `voice.kw.pressure`), kind-span resolution with fail-closed on a missing/ambiguous object — NOT written. Note: spoken "push" already lives in `voice.kw.advance` (a one-shot move); the standing PUSH verb was deliberately NOT added as a competing parser hit.
- Command book (command-book.ts): PersonalOrderKind + `targetKind` on PersonalCommand, sanitize/enroll guard (target/pressure refuse enrollment without a kind, cover's law), personalOrders emission — NOT written.
- i18n: `voice.kw.target`, `voice.kw.pressure`, `voice.receiptTarget/Pressure/Push` in en.ts — NOT written (other locales fall back to no-hear for the new verbs until translated; phraseList returns [] for a missing key by design).
- Field log: two entries are OWED and not yet filed — (1) the pre-existing nine duties (move/hold/cover/fireFree/…) are recorded in the plan but NOTHING in the sim consumes group.duties at battle start: they are design records only, while the new three verbs DO execute from the record — the gap predates this build and is now more visible; (2) the spoken-"push" naming overlap above. Log both, don't fix, when work resumes.

## RESUME HERE (in order)

1. BattleScene combat tick: add `kindTargetFor` beside `focusFor`; wire into direct-fire and siege target choice.
2. BattleScene: the PRESSURE/PUSH standing-advance block after the follow block (design above; `advanceStampRef` and imports already stand).
3. BattleScene `applyVoiceOrders`: dispatch cases for target/pressure/push — stamp/replace the command on the squad's living units (`stampSquadCommand` helper), release hold-position for pressure/push (follow's law), logOrder + receipts.
4. voice-command.ts + command-book.ts + en.ts: parser kinds, grammar, kind resolution, book kinds (design in the crew brief / this file's NOT COVERED list).
5. FormationRoom.tsx: kind chips under the duty grid for active target/pressure duties; toggleDuty sets a default kind on switch-on ("warden" — Hans's lead example) and clears it on switch-off; render duties via `dutyActionLabel` at the comms summary + figure read sites; saveSquadToLib / placeSavedSquad carry dutyKinds.
6. File the two owed field-log entries.
7. Verification (all owed, memory-gated): typecheck guard again (exactly 78 / zero new, now covering the BattleScene wiring), the affected test suites, and a live drive proving: a recorded formation with "Target Wardens" shoots Wardens first; a PRESSURE squad advances on its kind and engages; a PUSH squad drives forward.

## Unverified

- No test suite was run for this build (memory gate). Existing suites that touch the changed records (formations / formation-entry / squad-library / deploy-loadout) are owed a run.
- No live drive: the sim behavior is not yet written, so nothing about TARGET/PRESSURE/PUSH execution has been observed in a battle.
- The typecheck guard above covers only commits `3de0012` + `38ecd8e`, per the Typecheck section.
