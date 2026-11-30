# RALLY WINDOW — checkpoint

Crew: rally window crew, Sat Nov 21 2026.
Branch: `rally-window` from wave-line HEAD 86a5b3d, worktree ~/workspace/rally-window-wt.
Rig: bind 127.0.0.158, CDP 9788, own profile. Cleanup by PID, own bind/port/profile only.

## Hans's ruling (Nov 20 2026, 22:57 EST)
A window where a player sees "rallies being called, rallies going on,
things like that." Many rallies can run at once. When there are none,
the window says so plainly — no current rallies, no new rallies — and
invites starting one ("go ahead and start one, whatever I don't care"
— wording flexible, sense fixed).

## STEP 1 — SURVEY: what already existed (NOT built by this crew)

- **The rally record is real and shared.** `state.rallies`
  (Record<string, Rally>, game/war/rallies.ts): canonical record on
  the CALLER's account, mirrored to alliance members by versioned
  sync-rally fx. Fields carry everything the window needs: callerId /
  callerName, target, launchAt, state, pledges[] (colonyId,
  colonyName, troops, heroes, arrivedAt, jumpedAt), version.
- **Two rally families share the one record:**
  - MUSTER rallies (rally.muster present — game/war/rally-muster.ts):
    Hans's physical rally. phase mustering → transit (cross-planet,
    ruled 2-min crossing) → field. Capacity 2–5 standard, ≤50
    beachhead. Created by the server verb rallyMusterCreateFn
    (min lead 2 min; presets 2/5/10/15/30/60). Join / check-in /
    leave / rejoin / kick / disband / leader-close verbs all exist.
  - WAR rallies (no muster — the legacy coordinated fist): created by
    createRally (name ≥3, lead 15 min–24 h, chorus-site target),
    pledged / planned / launched from the RallyBoard on the Alliance
    page (rallyCreateFn / rallyPledgeFn / rallyLaunchFn …).
- **The Alliance page already hosts both boards**: RallyBoard (war)
  + RallyMusterPanel (muster, with the creation form — location list
  first, confirmed before start). requestRallyBoard()
  (game/rally-entry.ts) is the standing door: play.tsx consumes it
  and switches to the Alliance tab. A probe report's Rally door
  presets the muster form cross-planet (requestRallyPreset).
- **A per-rally DETAIL window exists**: window kind "rally"
  (windows/RallyWindowBody → RallyDetail) — one rally whole: roster,
  every member's forces, clock while mustering, join/check-in/leave
  controls. Opened from the muster board's "Rally window" button.
- **The open-rally directory exists**: game/war/rally-board-store.ts
  publishes the joinable mustering rallies each shell render for the
  chat JOIN card (ReinforceCallCard).
- **Rally notices exist** (rally-muster.ts): end notices only
  (leader-closed / disbanded / kicked / auto-cancelled) in the
  member's own save. There is NO "rally called" notice kind.
- **The window framework is complete**: game/windows/window-store.ts
  + WindowFrame/WindowHost give every kind drag, resize, opacity,
  minus-to-button tray parking, close, remembered size/pos for free.
- **The Battles hub is the exact precedent**: kind "battles" +
  game/battles-window.ts (pure rows) + BattlesWindowBody + the
  floating ⚔️ FAB in AppShell (right-column stack, battle-going skin
  + report-blink flash + live count badge, derived from the same
  state the tab lists) + a Battles door in GroundView's door column
  (host-passed battlesLive from 6 ground pages) + a Battles RailTab
  in BattleSideRail.
- **Operations already list rally transits** in the Battles window
  (operationRows via crossings) — the rallies window reads the rally
  records themselves; the two faces read one truth.

## What did NOT exist (this crew builds it)

1. A LIST window over all standing rallies (Hans's Nov 20 ruling).
   The only rally window was the single-rally detail; the only list
   was the Alliance PAGE's boards — a player standing anywhere else
   had no rallies window at all.
2. A pure rows derivation for standing rallies (the battles-window
   pattern applied to rallies).
3. A findable door with the Battles FAB's standing: no Rallies FAB
   in the shell stack, no ground door, no battle-rail tab.
4. A "new rally called" flash: no signal existed. This build derives
   it from real state (a rally in its calling phase that the player
   has not joined — the comms-flash discipline: flash on a real
   signal, die by its own acknowledgement — here, joining or the
   calling phase ending).

## The build

- `src/game/rallies-window.ts` — pure model: standingRallies,
  ralliesWindowRows (CALLER / WHERE / STATE / JOINED per row),
  standingRallyCount, rallyBeingCalled. + unit tests.
- Window kind "rallies" (title ralliesWin.title / "Rallies").
- `src/components/windows/RalliesWindowBody.tsx` — rows (whole row
  tappable → muster: the existing detail window; war: the rally
  board door), empty state in Hans's sense, Start-a-rally door
  (BUTTON LAW gate line + GO when no alliance), end notices on top.
- Doors: AppShell FAB (📯, one band above Battles, flash + count);
  GroundView door column (host-passed counts, 6 ground pages);
  BattleSideRail tab (gated on the shell-host signal, like Settings).
- i18n: ralliesWin.* keys in en + es + pt-BR + ru + fa (real
  translations; i18n-completeness guard checks parity).

## Gates (run on this branch)
- Typecheck: GUARD OK — 78 diagnostics, exactly the baseline; 0
  undefined identifiers.
- Unit: rallies-window 11/11; i18n-completeness 18/18 (parity exact
  in es / pt-BR / ru / fa, tokens match, no English leftovers).
- Full suite: 5753 pass · 22–28 fail names run-to-run, name-diffed
  against fails-9c2866a.txt (31 names): exactly ONE new name, and it
  was this build's own doing — compact-buttons' FAB pin counted
  three .fab-dial FABs; the Rallies 📯 is the fourth, on the same
  standard (same class, next band priced from --fab-size). The pin
  was updated to the new truth (count 4 + the 88px + 3× band
  asserted) rather than the build bent to fit a stale pin; the
  targeted re-run (compact-buttons + rallies-window +
  battles-window + windows + i18n) is 74 pass · 0 fail.

## Built so far
- game/rallies-window.ts (+ tests) — pure rows + flash predicate.
- Window kind "rallies" + RalliesWindowBody (rows, notices, Start
  door with the no-alliance gate + GO, empty state in Hans's sense).
- Doors: AppShell FAB (📯, band above Battles, flash + count badge,
  world-tab lift like Battles) · GroundView door above the Battles
  door (6 hosts pass ralliesLive/rallyCalling) · BattleSideRail
  Rallies tab (host-gated like Settings). Folded tray chip flashes
  on the same predicate (WindowHost foldedUrgent).

## Surface enumeration (SURFACE COVERAGE LAW) — with verdicts
- Cradle shell / all shell tabs — AppShell FAB + WindowHost.
  PROVEN (drive W1–W12, W15: FAB stands on the shell, window opens
  from it on Cradle and Alliance tabs, rows read correctly).
- Home ground + every ground (site / beachhead / rock / sub-colony /
  arrival) — GroundView door (one component, six hosts). PROVEN on
  home ground (W13: door stands with the standing count 3, window
  opens over the ground with its rows; frame 09-ground-window.png).
  The door is the same component on all six hosts; the other five
  grounds are covered by that component identity, not separately
  driven.
- Battle board — BattleSideRail Rallies tab (shell-hosted battles).
  PROVEN (W14: guided battle stood, rail tab stands, window opens
  over the board with its rows; frame 10-battle-window.png).
- Module pages (Alliance, Battles, etc. — shell tabs) — covered by
  the shell FAB (it stands on every shell tab). The window also
  opens from the muster board's existing per-rally door (detail).
- Ship helm / cockpit — no separate rally surface exists there; the
  ship is driven from the ground/shell family, and the shell FAB +
  ground door are the doors a commander standing in a vehicle
  reaches (vehicles stand on the grounds). Named, not driven as a
  separate surface.
- NOT COVERED, named: the pre-account guided battle (DoorBattle) —
  no account, no alliance, no rallies exist there; the rail tab is
  host-gated off so it can never stand as a dead button, exactly
  like the Settings tab's gate.

## PROOF — the drive (site/flow-check/rally-window-drive.mjs)

720×1640, dials 0.3, locally built tree, health stamp == HEAD
(1af32bd). Final run (drive14): **44/45 legs PASS, 0 JS
exceptions.** Frames in site/flow-check/shots-rally-window/.

- W1–W2 shell: FAB stands (quiet, count 0); window opens — empty
  state verbatim: "No rallies are being called. / No rallies are
  going on. / Go ahead and start one." + the Start door standing.
- W3–W4 Start walks to the rally board; rally #1 "First Horn"
  called IN THE UI (colony muster → East Field, 10-min clock, 100
  troops).
- W5 the window lists it: BEING CALLED · Caller: Alpha · you ·
  Where: East Field · Muster: Alpha · 1/5 joined · 100 troops ·
  you're in · ⏱ Zero in 9:52. FAB badge = 1.
- W6–W7 minus folds the window ALL the way to its tray button; the
  button restores it whole; the frame ✕ closes it.
- W8–W9 second account B (own page, same rig): his FAB FLASHES
  (report-blink class, data-calling="yes") for A's call while he
  stands outside it. His window lists it; the row opens the
  per-rally DETAIL window; B joins (60 troops) and checks in THERE
  — the roster shows both members' forces.
- W10 a WAR rally ("War Horn") through the game's own createRally
  verb joins the same list (0 joined · 0 troops, Ash Choir).
- W11 rally #2 "Second Horn" called in the UI: THREE rows at once,
  both families, distinct counts, soonest zero first (First Horn
  2/5 · 160, War Horn, Second Horn 1/5 · 50). The war row's door
  lands on the board with War Horn standing on it.
  (Drive lesson, in the drive's comments: the game's one-hammer law
  refuses a second INVADING rally on a section already holding one
  — a section is a mile, so even the colony point is the same
  section as East Field. Second Horn answers as DEFENDER, the legal
  shape. The refusal is the game's law working, proven by the verb
  rejecting the first attempts server-side.)
- W13 home ground (see surfaces above).
- W12 the clock is shortened at module layer; the jump fires:
  First Horn reads IN THE FIELD with no clock; War + Second Horn
  still BEING CALLED with theirs — state changes reflect live.
- W14 battle board (see surfaces above).
- W15 account D, NO alliance: Start speaks the gate in one plain
  line ("Rallies are called inside an alliance — you are not in one
  yet.") with the GO button beside it; GO walks him to the Alliance
  hall where founding stands.
- W16 zero JS exceptions across all accounts.
- The one non-pass, named: "W13 exit" — leaving a ground means
  walking the hero to the door in the world (NO DEATH-DODGE; no HUD
  exit exists, by the owner's law). This rig does not walk heroes,
  so the ground exit is graded NOT REACHED. The window's ground
  proof (door + window over the ground) passed; the drive leaves
  the ground by reload, as W12 does.

## Rig lessons (paid for in runs 1–13, recorded so the next crew
## doesn't pay again — all are harness facts, none are product
## defects; each is also commented at its fix site in the drive)
- position:fixed elements report offsetParent === null — a tap
  helper that requires offsetParent silently refuses every FAB.
- CDP touch events dispatched to a BACKGROUND page target are
  silently dropped; reads still work, so the failure wears a
  product costume. Page.bringToFront before each account's legs.
- One browser per drive (the lib's CDP port is single; the Nov 21
  zombie guard refuses a second launch) — accounts are PAGES in
  one browser; localStorage is shared per origin, so re-seat the
  acting account's token before any reload of its page.
- The bottom nav scrolls: from the Alliance tab, Cradle sits
  off-screen left. Scroll the tab into view, settle, verify the
  center is inside the viewport, then tap.
- The AdjutantWatch offer card serves on dwell and stands over the
  FAB stack / nav / ground controls until put away (field-logged
  2026-11-21). Dismiss via adjutant-watch-close before tap legs.
- rally-check.mjs's seed is stale (createAlliance signature +
  founding supplies cost) — field-logged 2026-11-21; this drive's
  ops seed uses the current verb and asserts its result.
