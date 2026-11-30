# WEAPON-SOUND CREW — CHECKPOINT

## STATUS (Nov 21 ~00:40 EST): PHASE 2 COMPLETE — GATES + DRIVE DONE, COMMITTED
- TYPECHECK: GUARD OK — 78 diagnostics, exactly the baseline (after
  the routeTree.gen.ts copy; the fix adds zero type debt).
- SUITE: ZERO NEW fails by name-diff vs fails-9c2866a.txt (21 unique
  fail names, all inside the baseline's 31; 5716 tests). The routing
  pins added with the fix (weapon-sound-routing.test.ts) pass 5/5
  standalone; they are additive only.
- DRIVE (flow-check/weapon-sound-drive.mjs, bind .152/CDP 9782):
  · Leg B (real battle-sfx engine, capture page) — PASS in 5 straight
    runs: chaingun cadence 10 shots @200 ms → 9 admitted (old floor +
    cap dropped several); burst of 8 → exactly the cap, 3; explosion
    big=true logs big with the 1.35 gain lift, big=false logs small;
    0 JS exceptions.
  · Leg A (real game, this tree) — A.0/A.1 PASS (founded, ground,
    First fight: bulwark/bulwark/longeye/reaver/reaver). Harvest from
    the live fight: the hero's gun spoke voice-bulwark-near.m4a (the
    picked file take); ZERO crack (synth laser) events.
  · NOT REACHED (environment, not the fix): Chorus return-fire voices
    + a Chorus death boom in the live fight. The patrol closes ~12 m
    per 4 min of wall time in this loaded rig (sim starvation), and
    ground entry intermittently wedges the software renderer (2 of 4
    attempts) — the sound diff touches no render/sim code. The
    big/small member-death dispatch rests on B.4 + the unit pins +
    the diff-proven call sites.
- S1 follow-up: production serves every sampled sfx file (200s).
- NOT POURED (coordinator pours).

## STATUS (Nov 20 ~23:05 EST): PHASE 2 — GATES RUNNING
- S1 CLEARED: live production serves the sfx files (voice-turret-near,
  boom-big-near, boom-small-near, voice-bulwark-near all HTTP 200 with
  real sizes). The reported mix is NOT a file-serving failure.
- FIRST typecheck FAILED (84 diags: TS2307 ×2, TS2345 ×14) — NOT the
  fix. Cause: site/src/routeTree.gen.ts is git-ignored/untracked and
  was absent from this fresh worktree; router.tsx imports it; the
  failure cascaded into knock-on TS2345s. Copied the file from
  wave3-merge-wt (4187 B, 13 engine-compare hits); guard re-running.
  Field-logged with a suggested change.
- NEXT: guard OK → suite name-diff (ZERO NEW) → audio-event drive →
  commit → final report with the clip shopping list.

## STATUS (Nov 20 ~22:55 EST): HOLDING FOR COORDINATOR ALL-CLEAR
Coordinator pour window: box restarted 3× under load, 3 pours killed.
ALL heavy steps held (no typecheck/build/drive) until the 0.8M +
prologue production pour lands and the coordinator releases me.
My one in-flight heavy step (background typecheck, pid chain
4801–4804) was killed on the order's arrival — verified dead.
Light work done meanwhile: fix BUILT (below), field-log entries filed.

## FIX BUILT ON BRANCH weapon-sound (ungated — gates wait for all-clear)
1. battle-sfx.ts VOICE_TUNING.turret: minGapMs 320 → 160, cap 2 → 3
   (floor was above the chaingun's own 280 ms cycle, one state shared
   by every chaingun on the field — starts rationed ~2–3/s total).
2. ground-fight.ts tracerVoiceFor: thunder → "snipe" (siege voice,
   matches BattleScene); comment corrected — the "pew DELETED Nov 2"
   claim was false; "crack" (synth laser) now reaches only the
   unseated warden. Longeye branch kept.
3. GroundView.tsx explosions: turret-down, parked + seated machine
   cook-offs, Eye strike → big=true; member deaths (enemy-down,
   run-over applyDown, touchdown crush, vehicle-gun downMember) →
   big iff kind === "thunder" (BattleScene parity); ordnance shell
   landings (streakId !== null) → big, rocket-bank shells stay small.
   Hero-fall stays small.
4. GroundView.tsx auto-fire drain: NEW flak-turret branch — tracer
   ("turret") synth thump + straight tracer + impact; flak no longer
   speaks the trebuchet take / whistles / lands a lobbed shell.
REMAINING AFTER ALL-CLEAR: typecheck (GUARD OK), full suite name-diff
vs fails-9c2866a.txt (ZERO NEW), drive with audio-event log (chaingun
volleys + a destruction), commit. Shopping list for unseated kinds
(warden/thunder/flak/thunder-turret/longeye-post real takes) goes in
the final report — no synthesis.

Task: diagnose why Hans hears "pew pew" (laser synth) instead of real weapons,
why chainguns "don't come through", and why explosions aren't "real good
explosions". Worktree ~/workspace/weapon-sound-wt, branch weapon-sound @ 7f11f1d.
Bind 127.0.0.152 / CDP 9782 (not yet used). NO pour.

## Asset inventory (site/public/audio/sfx/, complete)
- Booms (produced files, derived from intro-boom): boom-big-near (4.04s, peak
  −0.97 dB, RMS −15.0), boom-big-near-b, boom-big-far (4.53s),
  boom-small-near (2.42s, peak −1.56 dB, RMS −16.2), boom-small-far.
- Weapon "voices" (owner-picked real takes, baked Nov 2 2026):
  voice-turret-near/far (1.6s, peak −1.0 dB, RMS −7.2 — LOUD) = chaingun-b take
  for the Chaingun Turret; voice-bulwark-* (1.1s, peak −0.15) = chaingun-a
  "Vulcan" for Bulwark troops + hero's gun; voice-reaver-* (0.9s) = chaingun-d;
  voice-longeye-* (3.07s) = sniper-c .50; voice-plasma-* (3.15s) =
  plasma-recipe5; voice-bank-close/mid/far = rocketbank real distance ladder;
  voice-trebuchet-* = trebuchet-c; voice-streak-* whistles; voice-emp-loop
  (gravitron-recipe2, reassigned), voice-gravitron-loop (march-d);
  voice-boots-loop; voice-step-a/b (hero footsteps, separate step-voice.ts).
- NO flak file. NO thunder file. NO warden file. NO generic rifle file.
- The clips are mastered HOT. The takes are not the problem.

## The resolver (src/game/war/battle-sfx.ts)
- File voices + booms play via playFile() into sound.getBoomTap() — a unity
  gain hung on the master limiter node (skips EQ/comp/drive). Synth voices
  (tracer/impact/stingers) play into the battle bus (0.9 base → EQ → comp →
  master 2.0 → master chain).
- shot(voice, x, y): per-voice spacing+cap state is GLOBAL per voice name
  (all chaingun turrets + buggy gun + ship guns share the one "turret"
  state): VOICE_TUNING turret {gain 0.62, minGapMs 320, cap 2}, bulwark
  {0.55, 75, 4}, reaver {0.5, 75, 4}, longeye {0.72, 115, 4}, plasma
  {0.92, 950, 2}, trebuchet {0.8, 700, 2}, bank {0.8, 950, 2}.
  Gain = blastGain(d) × tune.gain × zoomGain. If the file hasn't decoded,
  the shot is SILENT (no fallback, by design). loadBuffers latches
  (loadStarted) — a failed fetch is never retried.
- tracer("crack") IS A SYNTH LASER: sawtooth 1450→310 Hz + HP noise snap.
  Comment in code: "Laser — a sawtooth throat sweeping down (the pew has
  a throat)". tracer("snipe") = synth railgun crack (noise + 2300 Hz
  square sweep). tracer("turret") = synth saw thump 290→85 Hz.
- explosion(x, y, big): file via explosionFile(); big only selects the
  big family. MAX_BOOM_VOICES 6; far (d>0.8) throttled 400 ms. Fallback
  when file missing = ONE sine 95→34 Hz (boomFallback) — a sub thud a
  phone speaker can barely play.
- Comms duck (audio/comms-duck.ts): any mic/room claim → bus AND boom
  tap × 0.25 (Audio Priority Law, by design).
- Zoom LOD: battleSfx.zoomGain multiplies EVERY event gain incl. file
  voices; band set by scene setZoomAudioLevel; default band 4 (gain 1).

## Dispatch map (who calls what)
### BattleScene.tsx (helm battles + beachhead-style scenes)
- Troop direct fire: bulwark/reaver/longeye → shot(kind) REAL TAKES.
  EVERY OTHER kind → tracer("crack") LASER. (Troop types are only
  bulwark/reaver/longeye/thunder/warden; thunder takes the siege branch
  → tracer("snipe"); so WARDEN = the laser. Warden is an energy emitter
  by fiction, but it's the only troop voice that is a raw synth pew.)
- Turret fire: chaingun → shot("turret") ✓; plasma-lance → shot("plasma");
  rocket-turret → shot("bank"); trebuchet → shot("trebuchet")+streak;
  ALL OTHER KINDS → tracer("turret") synth thump. Other kinds include
  thunder-turret, flak-turret, aegis-interceptor, longeye-post,
  emp/graviton (loops via setEmitter — quiet by design: emp gainScale
  0.34 "quietest seat", gravitron 0.55).
- Unit death: explosion(big = kind==="thunder"). Troop deaths otherwise
  small family.
### GroundView.tsx (home ground / sites — where Hans was Nov 20)
- Party + Chorus troop fire: bulwark/reaver/longeye → shot(); else
  tracer(tracerVoiceFor(kind)) = "crack" LASER for warden (longeye
  "snipe" unreachable — seated first). ev.kind undefined → "reaver"
  default in fight events → still tracer path? (line 7494: shot branch
  checks ev.kind explicitly; undefined kind falls to tracer("crack")).
- Hero gun → shot("bulwark") ✓ (Vulcan take). Buggy chaingun →
  shot("turret") ✓. Ship guns → shot("turret") ✓.
- Auto turrets + optics: chaingun → shot("turret") ✓; plasma-lance →
  shot("plasma"); rocket-turret → shot("bank"); EVERYTHING ELSE →
  shot("trebuchet") + streak whistle + shell arc — including
  thunder-turret, longeye-post, aegis-interceptor AND flak-turret
  "fired" events (flak has its own event stream in ground-turret-auto).
- ALL ground destruction → explosion(big=false): enemy-down, turret-down,
  vehicle cook-offs, shell landings, eye-fired. The BIG boom family
  NEVER plays on the ground.

## Suspects ranked (to verify)
S1. File-unavailable silence: if the 30 produced files fail to fetch/decode
    on the phone, every file voice is silent forever (latched), booms fall
    to the 95→34 Hz sine, and only synth pew/thump remains = EXACTLY the
    reported mix. CHECK: does the live deployment serve the files?
S2. Warden → laser by dispatch (both scenes). Real pew source #1.
S3. Ground explosions always small family; big family unreachable on the
    ground → "no real good explosions" even when files play.
S4. Turret voice global spacing: chaingun cycle 280 ms vs minGap 320 ms +
    jitter, one shared state for every chaingun on the field → late,
    dropped, sparse chaingun starts.
S5. Unseated turret kinds: BattleScene synth thump; ground trebuchet
    mis-voice for thunder/longeye-post/aegis/flak.

## CLIP SHOPPING LIST — unseated kinds (for the final report)
Every kind below has NO owner-picked take in the assets. Per Hans's
law nothing here gets synthesized: a crew gathers several REAL
recordings per slot (lightly cleaned, neutrally labeled), Hans picks
and assigns, mastering follows his pick. Each slot needs a NEAR + FAR
pair (the voice system walks a distance ladder per voice).
1. WARDEN (troop, energy emitter) — THE pew. Today: the synth laser
   ("crack", sawtooth sweep) on BOTH surfaces — the only troop voice
   that is a raw synth. Need: an energy-weapon take with body (not a
   toy laser) — near + far.
2. THUNDER (troop, siege piece) — today: synth railgun crack
   ("snipe") on both surfaces. Need: a siege cannon take — deep,
   single, rolling — near + far.
3. FLAK TURRET — today: synth turret thump (both surfaces, after this
   fix; before it, the ground spoke TREBUCHET + shell whistle). Need:
   an AA flak burst take — rapid, popping, airy — near + far.
4. THUNDER TURRET — today: synth thump at the helm; on the ground its
   launch borrows the trebuchet's take (its shell legitimately rides
   a streak). Need (if Hans wants it distinct from the trebuchet): a
   heavy siege-turret launch take — near + far.
5. LONGEYE POST (fixed sniper turret) — today: synth thump at the
   helm; on the ground it wrongly takes the ordnance branch
   (trebuchet take + falling-shell whistle for a hitscan rifle).
   Need: a fixed-post heavy rifle take — near + far (or Hans may
   rule the troop longeye take covers it — his call, it's a seat).
6. AEGIS INTERCEPTOR — today: synth thump at the helm, trebuchet
   take on the ground. Need: an interceptor cannon take — near + far.
Seated already (no shopping): chaingun turret + buggy + ship guns
(chaingun-b), Bulwark + hero gun (chaingun-a "Vulcan"), Reaver
(chaingun-d), Longeye troop (sniper-c .50), plasma (plasma-recipe5),
rocket bank (real ladder), trebuchet (trebuchet-c), EMP + Gravitron
loops, booms (big/small × near/far), footsteps.

## Still to check
- [ ] Live deployment serves /audio/sfx/*.m4a (curl).
- [ ] Ground-fight wave compositions — do wardens/thunders actually
      appear in ground fights? Arena dispatch. Beachhead dispatch.
- [ ] battle-sfx.test.ts pinned expectations.
- [ ] PICKS.md / bake provenance for chaingun takes (research dir?).
