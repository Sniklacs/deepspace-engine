# MOUSE-FREE CHECKPOINT — pointer lock cut out of the ground view

- Branch: `mouse-free`, worktree `~/workspace/mouse-free-wt`, base `94dca8d` (wave3-merge-wt HEAD).
- Order: Hans, Nov 25 2026 ~18:51 EST — THE MOUSE IS A CLICKER. A click must never capture the mouse into camera control; the camera moves only on deliberate input.
- Pass type: CODE EDITS + COMMITS ONLY. No typecheck, no tests, no build, no drive run — verification is memory-gated (box at ~450 MB–1.4 GB available during the pass) and is OWED when memory clears.

## Commits

- `d89b87c` — core removal: the lock request, the document lock ears, the onMove stand-down, the unmount cleanup.
- `f8953b0` — seams: panel-yield effect, optics-rail exit, crosshair helper, header comment.
- (this checkpoint's own commit follows)

## What was found — every pointer-lock site (all in ONE file)

Full-src search (`requestPointerLock`, `pointerlockchange`, `PointerLockControls`, `movementX`) across `site/src` and `site/public`: pointer lock existed ONLY in `site/src/components/GroundView.tsx` — the ground / on-foot / buggy / ship-seat surface. No other component (battle board `BattleScene`, `CockpitDash`, play shell, rooms) requests or reads pointer lock. Sites at base 94dca8d:

| Site (base line) | What it was |
|---|---|
| GroundView.tsx:75 (header comment) | Documented "desktop takes POINTER LOCK on the first click in" |
| GroundView.tsx:3774–3783 | Panel-yield effect: exited lock when a panel/comms/turret window opened |
| GroundView.tsx:5496–5497 | toggleOptics exited lock when the optics rail opened |
| GroundView.tsx:6395–6398 | `designateAtCrosshair` — used only by the locked trigger ear |
| GroundView.tsx:7076–7121 | THE ENGAGEMENT: `onDown` requested the lock on a mouse press into the canvas; while locked, non-stick presses returned early |
| GroundView.tsx:7211–7215 | `onMove` stood the drag path down while the lock held |
| GroundView.tsx:7408–7467 | The lock's document ears: `onLockMove` (movementX → look), `onLockDown` (LMB → fire / optics designate-at-crosshair), `onLockUp`, `onLockChange` (retired the drag claim, zeroed look remainder, cleared fire on unlock) + 4 addEventListener lines |
| GroundView.tsx:13280–13284 | Unmount cleanup for those ears + exitPointerLock |

## What changed

- The lock is never requested, on any press, on any surface in the file. The whole `if (e.pointerType === "mouse") { … }` lock block in `onDown` is gone; a mouse press now flows straight into the optics tap tracking and the claim split, exactly as a touch press does.
- The document lock ears and their cleanup are gone. `designateAtCrosshair` went with its only caller.
- The panel-yield effect and the optics-rail exit are gone (they only exited a lock that no longer exists).
- Comments rewritten to state the clicker law where the lock used to be described (header, onDown, the ears' old home).

## Why no fallback camera input had to be added

The drag path underneath the lock was already complete — the lock was a layer on top of it, not the only road:

- **Look:** press-and-drag claims `lookPtr`; `onMove` prices the drag deltas through `pushLook` (same pipeline the lock fed).
- **Fire:** the frame loop's held-trigger term already includes a held mouse drag-look (`lookPtr.mouse`), with the optics stand-down; the fire pad, Space, and the cockpit FIRE core are untouched.
- **Stick:** a seated mouse press on the stick claims it in the claim split (`mouseStick`) — previously it had to escape the lock first; now it just claims.
- **Designate:** a clean tap (≤350 ms, ≤12 px travel) designates at the tap point on release (`onUp` → `designateAt`) — the standing touch path.
- **Zoom:** wheel (third person) and pinch were never lock-related.

Behavior change to grade knowingly (field-logged 2026-11-25 ~20:45 EST): mouse optics designation is now at the TAP POINT, not the crosshair. The keyboard T key still designates at the crosshair.

## Surfaces covered vs NOT covered (Surface Coverage Law)

- COVERED: the ground view whole — on foot, buggy seat, ship seat, first fight, optics/goggle mode — because all of it is the one GroundView surface and the lock lived nowhere else in `site/src` (proven by search, not assumed).
- NOTHING ELSE NEEDED THE CUT: battle board, cockpits-as-rooms, Cradle/rooms, play shell — searched; no pointer lock exists there to remove.
- NOT DONE in this pass (by scope): the "head for the door" choice-execution fix (clicking an offered choice steers the player) — separate fix-wave item, untouched. No control redesign. No settings changes.

## Verification OWED when memory clears

1. Typecheck guard on this branch — baseline is EXACTLY 78; must come back 78, zero new. (Worktree has node_modules symlinked from wave3-merge-wt and routeTree.gen.ts copied in, per fresh-worktree law.)
2. Unit tests touching GroundView / ground controls, if any.
3. A live drive: click around the ground, panels, doors, and HUD — the cursor must never vanish or capture; drag-look, held-drag fire, stick claim seated, optics tap designation, and the stranded-seat drive (its harness reads pointerLockElement after boarding — null is now the correct read; its log wording quotes the old law and should be updated, see the field-log entry).
4. Flow-check harnesses ground-controls-supp-check.mjs and ground-topography-drive.mjs also reference the lock — check their expectations in the same drive pass.
