# KEYBOARD CREW — CHECKPOINT

Branch `keyboard` from wave-line 63be621 · worktree ~/workspace/keyboard-wt
Hans approved the keymap as presented Sat Nov 21 2026 (~11:41 EST):
"Pass it through, put it in the build, definitely."

## §0 SURVEY — what already exists (build on it, never parallel it)

### Ground (GroundView.tsx — one giant effect owns keys + loop)
- A desktop key handler ALREADY exists (~line 6625): a `keys` Set read by the
  loop. On foot: W/S forward/back, A/D strafe, ArrowLeft/Right turn, ArrowUp/
  Down also forward/back (6798–6801). Buggy: throttle from `fwd` (W/S), steer
  from `strafe` (A/D) + arrow steer (7106). Ship (JET MODEL, Hans Nov 10):
  stick Y = pitch from `fwd` (W/S), stick X = roll/bank from `strafe` (A/D),
  nose follows the bank; R/F run the THROTTLE SETTING up/down (7260–7261);
  the panel's Climb/Descend buttons hold PITCH (vehClimbRef). Fire: held
  Space is a trigger term (8237); mouse hold also fires; the fire PAD's rule
  (14346–14364): a single press fires, a DOUBLE-TAP (two taps ≤ 500 ms,
  padTapRef) flips the auto-fire latch via flipAutoFire().
- The handler already focus-guards: returns when the event target is inside
  `input, textarea, select`.
- TARGET LOCK (Nov 12): seated only (buggy/ship, fight live). A designation
  (game/ground/ground-optics RadarDesignation, set by the radar/spoke tap —
  construction at 4942) seeds vehLockRef via acquireLock; stepVehicleLock
  holds/breaks it. ON FOOT THERE IS NO LOCK by design ("troops are ordered,
  not driven, and the hero's own gun stays hand-aimed"). The member under
  the crosshair each frame = resolveTarget() → frameAim.m (8114).
- Ground comms: mic button `ground-comms-mic` → useVoiceMic().toggle();
  text field `ground-comms-input`. NO selected-squad state exists on the
  ground (squads are addressed through comms collectively) — see §0.5.
- Prompt buttons the loop stands/hides (containers toggled by ref):
  ground-door-step (stepThroughDoor), ground-vehicle-board (vehMountBuggy /
  vehTakeShip), ground-site-plant, ground-turret-prompt, ground-fb-door,
  veh-dismount, veh-stepout-ship; belt frame: belt-cut / belt-land
  (BeltPanel). All are plain buttons whose onClick IS the action.

### Shell (components/shell/AppShell.tsx — mounted over every /play surface)
- Battles FAB = `sound.click(); openWindow("battles")`; Rallies FAB = same
  with "rallies" (also GroundView's own doors at 12965/13002 — identical).
- Atlas FAB = `onSwitch("world")`, standing rule: hidden when
  tab === "world" OR groundMode. The "star map" IS the world tab.
- Window store (game/windows/window-store.ts): openWindow / closeWindow(id),
  instances carry a monotonic `z`. WindowHost has NO Esc handling today.
- Comms window input: `comms-window-input`; its mic: `comms-window-mic`
  (useVoiceMic toggle). Chat dock renders nothing in v1 — the comms typed
  lane is the Enter door.
- Existing Esc handlers are per-component (Sheet.tsx, three modals in
  play.tsx, WorldMapView's desk, AlliancePanel, MaterialSheet) — bubble
  phase, each closing only its own thing.

### Battle (components/BattleScene/BattleScene.tsx)
- Camera: panBy(dxCss, dyCss) is the drag's own path (5869); zoomBy(factor,
  fx, fy) with a wheel handler already wired (1786) — wheel zoom EXISTS.
  Orbit/turn = povOrbitBy(dAz, dEl) (5950), COMMAND camera mode only (its
  own guard); tactical/ground rigs are maps and do not rotate.
- Targeting: the tap's room is resolveTap (6941): gunner seat → nearest
  living enemy to the tap → setGunTarget(id); command mode hit-tests the
  projected troop pictures (povHitsRef) — the one nearest the crosshair
  center IS "the target under the crosshair". Outside the gunner seat
  there is NO lock verb: setFocusTarget exists in the ui-store with ZERO
  callers (a dead field). Squads: sceneUISnapshot().squads +
  setSelectedSquad(id) — the quick-pick's own setter.
- Voice: VoiceConsole mic button `voice-mic` (useVoiceMic toggle); the
  console can be stashed (setCommsStashed in battle-scene-ui-store).
- Fullscreen scene stands at z-60 over the shell stack; its header owns
  the ✕ Exit (onClose = leave the VIEW; the fight lives on — two-exits law).

### PTT (components/use-voice-mic.ts)
- ONE lane behind every mic button: toggle() — press starts (with the
  permission ask), press again / final transcript / error stops. "Hold"
  on a key = keydown toggles on, keyup toggles off, through the same lane.

## §0.5 CONFLICTS WITH THE APPROVED MAP — named, with resolutions

1. **E was lean-right** (Q/E lean, X kneel, Z prone, J jump — an older
   desktop posture cluster; its own comment calls touch primary).
   RESOLUTION: the approved map wins — E = USE. Q keeps lean-left on the
   ground only (the map's Q is battle-scoped); lean-right's key is
   retired (touch lean arrows stand). C (camera), X/Z/J unchanged.
2. **H was the ground HUD hot-switch** (Nov 6 owner ruling).
   RESOLUTION: approved map wins — H = Rallies window (shell level).
   The HUD switch keeps its touch doors (rail Hide HUD tab, mini radar).
   The H key binding in GroundView is removed.
3. **Space tap flipped the auto-fire latch** on desktop. The approved map
   mirrors the PAD's rule: hold = fire, DOUBLE-TAP = toggle auto.
   RESOLUTION: Space's edge now runs the pad's own double-tap rule
   (≤ 500 ms between presses, repeats ignored); hold-to-fire unchanged.
4. **R/F named "climbs/descends"** on the map; in the jet model R/F run
   the throttle setting (the climb axis was retired BY the jet model,
   Nov 10 — R/F "no longer touch altitude directly"). RESOLUTION: R/F
   keep their shipped throttle role — in the jet model power IS the
   climb/descend control (R runs her up and she climbs; F runs her down
   and she settles). NOT remapped to the panel's pitch-hold buttons:
   W/S already own pitch, and a desktop pilot would lose power control
   entirely (no takeoff). Named here, per the brief's no-silent-remap rule.
5. **A/D named "yaw"** on the map; the jet model banks (roll) and the
   nose follows the bank. That bank-turn IS the ship's yaw. No change.
6. **Shift** on the map = run/boost; shipped desktop Shift is a TAP that
   toggles burst (burstIntent — on foot it gates autoRun, in the buggy it
   is the boost term; held Shift used to mean run and was retired by the
   owner). RESOLUTION: keep the shipped tap-toggle — while held after the
   tap the burst stands on, so "hold Shift = run" reads true at the press;
   the toggle is the game's own owner-amended semantics. No change.
7. **Arrows**: on the ground they already move/turn (shipped); on the
   battle board they pan (the map's context). Surface-scoped, both stand.
8. **T / Tab have no room outside a seat with a crosshair.** On foot
   there is no lock (by the game's Nov 12 design); on the tactical board
   there is no lock verb (setFocusTarget is dead). RESOLUTION: T/Tab act
   where a lock exists — the ground's vehicle lock (via the designation,
   the spoke tap's own construction) and the battle gunner seat's gun
   target. Elsewhere they stand ready and do nothing. Named, not faked.
9. **1–9 on the ground**: no squad-selection model exists there.
   RESOLUTION: 1–9 lives on the battle board (setSelectedSquad — the
   quick-pick's own setter). On the ground the keys stand ready and do
   nothing. Named, not faked.

## §1 DESIGN

- `src/game/keyboard.ts` (pure + thin DOM helpers, unit-tested):
  isTypingTarget (the focus guard: input/textarea/select/contentEditable/
  role=textbox), pressTestId (clicks the standing button — literally the
  same onClick a tap runs), focusByTestId, DOUBLE_TAP_MS = 500 (the pad's
  own window), a double-tap tracker, and KEYMAP_READ (the Settings read's
  single source).
- `src/components/use-shell-keys.ts`, mounted in AppShell (capture phase):
  focus guard → Esc closes the topmost window-store window (and stops the
  event so no second door answers); B/H = the FABs' exact bodies;
  M = the Atlas's exact standing rule; Enter focuses the standing comms
  text field (ground-comms-input / comms-window-input), opening the comms
  window when none stands; V hold-talks the comms window mic when no
  ground/battle surface owns the mic (groundMode / voice-console probes).
- GroundView: extend its own handler (E via the standing prompt buttons
  in stack order; T via the designation; Tab cycles the designation;
  V via ground-comms-mic; Space double-tap rule; E/H bindings resolved
  per §0.5). Movement/driving/flying keys already exist — untouched.
- BattleScene: its own handler (Tab/T in the gunner seat via setGunTarget;
  1–9 via setSelectedSquad + double-tap camera jump to the squad's
  centroid; arrows via panBy / the POV pan state; Q via povOrbitBy;
  wheel already exists; V via voice-mic; Esc leaves the view through
  onClose when no window stands above it).
- Settings: a Keys section in SettingsSheet rendering KEYMAP_READ —
  one line per key, plain words, i18n labels in all five catalogues
  (key names themselves are not translated).

## §2 SURFACE COVERAGE — VERDICTS (proof: flow-check/keyboard-drive.mjs, desktop 1280×800, CDP 9792, bind 127.0.0.162; final tally run 23 — see STATE)

- **shell (Cradle + modules): PROVEN.** B opens Battles, H opens Rallies, Esc closes the topmost window (proven with two windows standing: Esc took Battles, left the vehicle panel), M opens the Atlas/World Globe from the shell and defers on the ground (its own gate), Enter focuses the comms field. Esc closes windows one at a time, topmost first — the Window Law's own order.
- **ground on foot: PROVEN.** WASD walks (steered spawn → buggy side, 6.7–6.9 m per run; a blind W hold from spawn meets the CC wall at ~0.5 m — geometry, not a key defect). E boards/steps out/works doors via pressStandingPrompt. V talks (ground panel mic → comms-window mic → raise the window). Space mirrors the fire pad's double-tap rule (code-level; the pad's own tracker is shared — the drive does not fire the gun on a fresh colony's home ground, no fight stands there).
- **buggy: PROVEN.** E boards at the prompt (mode=buggy), WASD drives (20.8–21.3 m per run, peak ~19–20 m/s), E steps out (veh-jump-out — the seated exit that stands).
- **ship helm (home ground): PROVEN.** E boards (mode=ship), R raises the throttle (56–63%), S/WASD flies her (alt 2.7 m, travel 22.5–27.8 m), F settles, land by her own verb, E steps out (veh-stepout-ship). **Belt/orbit frames: NOT DRIVEN** — the same GroundView handler serves them (belt-land/belt-cut are in the E stack), but this drive never stood on a belt ground; named gap, code-shared not drive-proven.
- **battle board: PROVEN (command rig).** The guided battle seats the player as commander: arrows pan (pov Δ=0.951), wheel zooms (1.567 → 3.6+), Digit2 picks squad A1, double-tap Digit2 jumps the camera to the squad (target-to-squad 1.15 → 0.00), Q turns the camera (az 0 → 0.349), Esc leaves the view (the fight lives on). **Gunner seat (T/Tab lock): NOT REACHED in the drive** — the guided battle never seats a gunner (gunnerId=null in every run); T/Tab are wired through setGunTarget, the tap's own setter, and stand ready in that seat. Tactical-rig arrows/digit-jump: code paths share panBy/the anchor write; the drive's battle stood in command mode, so the tactical variants are code-proven only. Named.
- **sector scan window: covered by the shell keys** (it is a window-store window: B/H/Esc/Enter all act on it as on any window — proven as a class by the Battles/Rallies legs; the scan window itself was not opened in the drive). Named as class-proven, not individually driven.
- **Cradle modules: covered by the shell keys** (same window/door system; Settings → Keys read renders there — the read itself is unit- and catalogue-proven, not drive-opened). Named.
- **touch with no keyboard: PROVEN UNAFFECTED.** Phone-size pass (390×844): shell stands, the Battles FAB answers a tap and opens the window exactly as before. Every handler is key-event driven; nothing renders or defaults differently without a keyboard.
- **THE FOCUS GUARD: PROVEN EXPLICITLY.** With the comms field focused, typing "wasdebh" landed in the field and the hero's pose drift was 0.000 m — letter keys type letters, nothing moved, nothing fired, nothing closed. Esc in the field follows the field's own rules (observed: focus stays — field-logged as a suggested two-stage exit).

## §3 DRIVE-DISCOVERED DEFECTS — found by the proof, fixed in this build

1. **E took the exit door instead of boarding** (runs 15): at the machines' park, ground-door-step and ground-vehicle-board stand uncovered at once; a fixed stack order pressed the door. FIX: pressStandingPrompt — a key presses the prompt a tap would hit (uncovered-first), board before door in the tie-break stack. Proven run 16+.
2. **Esc/H/V dead behind any open window** (runs 15–18): WindowFrame renders role="dialog", so the modal-defer guard treated every floating window as a modal. FIX: overlayDialogStands excludes [data-window-id] frames and requires a layout box. Proven run 19+ (Esc closes Battles with the vehicle panel still standing).
3. **V dead on the ground while the comms panel stood closed** (runs 15–19): the ground's V only knew the panel's mic. FIX: fall through to the comms window's mic, raising the window if needed; keyup stops only the talk V started. Proven run 20+.
4. **veh-jump-out missing from the E stack** (run 16): the seated exit that actually stands in the buggy is veh-jump-out; veh-dismount lives in a closed panel. Added. Proven run 18+.

## STATE

- [x] §0 survey + §0.5 conflicts + §1 design (this file)
- [x] game/keyboard.ts (83804f5) — tests written, run pending (box stagger)
- [x] shell keys — use-shell-keys.ts in AppShell (83804f5)
- [x] GroundView keys — E/V/T/Tab + Space double-tap; H + KeyE-lean retired (76cd8ff)
- [x] BattleScene keys — T/Tab/1–9/arrows/Q/Esc/V (5eadca6)
- [x] Settings Keys read + i18n ×5 (d1763c3)
- [x] gates: typecheck **GUARD OK** (78 diagnostics = baseline, 0 undefined — first run caught my own missing `setCommsStashed` import, fixed) · suite name-diff: 21 fail names, **zero new** vs fails-9c2866a.txt (10 baseline names unreproduced are server-side tests this invocation doesn't run) · keyboard.test.ts 16/16 pass
- [x] drive proof (desktop 1280×800 + phone sanity) — **run 23: 41/41 PASS, 0 JS exceptions** (drive-run23.log; runs 1–22 were the debugging road: language gate, 2× canvas backing on planet points, founding settle step, E prompt semantics, the role=dialog window trap). Suite re-run after all fixes: zero new fail names vs baseline. NOT REACHED, named: battle T/Tab lock (the guided battle seats no gunner), belt-frame E (code-shared, not driven), tactical-rig battle keys (drive's battle stood in command mode).
