# PROLOGUE-REPEAT FIX — CHECKPOINT

Crew: prologue-repeat fix · Branch: `prologue-repeat-fix` off wave-line b6ecdad
Worktree: ~/workspace/prologue-fix-wt · Bind 127.0.0.176 · CDP 9806
Order: Hans, Nov 22 2026 ~09:56 EST — "take care of the repeat on the opening
screens — go in and click the planet and it starts the opening screens again."

## The invariant (from the brief)
Within one session the opening serves AT MOST ONCE. Every later arrival at
`/` in the same session goes STRAIGHT to the StarMap (done phase — no gate,
no dark screen, no voice replay). Planet clicks never restart the opening.
Skip path keeps working. Memory is session-scoped (sessionStorage) — a fresh
login in a new session still serves the prologue (standing design, Nov 20).

## Arrival paths at `/` (surveyed in code, b6ecdad)
1. Fresh page load of `/` (typed URL / bookmark) — routes/index.tsx mounts IntroSequence fresh.
2. Reload at `/` — same mount, from "gate". (Repo's own beta-window drive leg 5 already records the film playing again on a return visit.)
3. SPA back-nav from /play (browser back) — IntroSequence remounts, phase "gate".
4. PortalPlayGate "← Back to Solar System" — plain href="/" (full load). Used by routes/play.tsx (portal/wrong-world gate).
5. __root notFoundComponent "Back to the game" — plain href="/" (full load, deliberate: stale-bundle escape).
6. Cross-world planet pick — window.location.href to ANOTHER origin's `/`. Different origin = different sessionStorage scope; that world's own first serve is by design. NOT a repeat within a session.

## Root cause (code, pre-drive)
IntroSequence initialises phase with useState("gate") and carries NO
seen/served memory (the comment at line ~284 even states the old rule:
"the intro plays EVERY time the game opens. No session skip."). Every
mount of `/` therefore replays gate → voice → dark → reveal → done.

## Fix shape (planned)
- New tiny module game/intro-served.ts in the door-stash.ts idiom:
  sessionStorage key "unbound-intro-served" = "1", try/catch, storage is a
  courtesy never a gate.
- IntroSequence: initial phase = served ? "done" : "gate"; fadedIn initial
  = served (the map stands immediately, no fade-from-black); a mount
  effect marks served. Marking at MOUNT (not at completion) is what makes
  the invariant hold across reload-mid-film and back-nav alike.
- The old "plays EVERY time" comment is replaced — Hans's Nov 22 order
  supersedes it for repeats within a session; first serve per session
  stands untouched. routes/index.tsx beacon untouched (one hit per load).

## Proof plan (glass, 360×820 @ DPR 2 = 720×1640 device px, dials 0.3, Classic)
Drive: site/flow-check/prologue-drive.mjs (seed: prologue-seed.mjs,
account commandermax / test1234, maxed Draconian save).
- A1 fresh session: gate stands (first serve).
- A2 TAP TO ENTER → film → Skip → StarMap stands.
- A3 planet (Ashen Wastes, local) → Claim Colony Here → /play reached, game stands.
- B1 browser-back to `/` → StarMap directly, NO gate, NO film. [the fix's claim]
- B2 reload at `/` → StarMap directly. [the fix's claim]
- B3 notFound door: bogus path → "Back to the game" href="/" → StarMap directly. [the fix's claim]
- B4 PortalPlayGate door — CONFIRMED portal-only in code (routes/play.tsx line 236: `if (IS_PORTAL_BUILD) return <PortalPlayGate />`). On the TEST world build /play is the game, so this door is NOT REACHED on this build. Its "Back to Solar System" is a plain full-load href="/" anchor — the same anchor class as B3's notFound door, whose post-fix landing B3 proves. On the portal build itself the same session memory will stand (the flag lives in IntroSequence's mount, which the portal's `/` also renders).
- C1 new browser/profile (new session): gate stands again — the prologue still serves once per session.
- 0 JS exceptions across the drive.

## Status — COMPLETE (Nov 22 2026)
- [x] BEFORE drive (b6ecdad): **11/14 — the repeat PROVEN on glass.**
  A1 gate · A2 film→Skip→map · A3 planet→claim→/play all PASS, then every
  re-arrival repeated the opening: **B1b back-nav settled gate→gate ·
  B2 reload settled gate→gate · B3c notFound-door arrival settled
  gate→gate.** C1 new session served (by design). 0 exceptions.
  Probe audit inside the BEFORE runs: my first planet taps missed by
  ~54px — the probe divided `__planets` by devicePixelRatio while the
  canvas is sized by the pixel budget (ratio canvas.width/rect.width);
  the founding drive's formula fixed the aim. Probe defect, not product
  (field-logged with a suggested shared helper).
- [x] Fix implemented — commit d14641d (see "Fix shape"; built exactly
  as planned: game/intro-served.ts + the mount layout-effect in
  IntroSequence + pins in game/intro-served.test.ts).
- [x] AFTER drive (d14641d): **14/14 PASS, 0 exceptions.** First serve
  intact (gate → film → Skip → map; skip path proven), flag reads "1"
  after the first serve, planet claim → /play, and B1b/B2/B3c all settle
  **map→map**. C1: a new session serves the gate again.
- [x] Gates: typecheck GUARD OK, **78 exact** · suite **zero new fail
  names** vs fails-9c2866a.txt (21 failing, all baseline) · new pin
  file 4/4 pass.
- NOT REACHED: B4 PortalPlayGate's own door on glass (portal-build
  only — routes/play.tsx:236; not rendered on the TEST world build).
  Its anchor class (plain full-load href="/") is the one B3 proved.
  Cross-world picks (path 6) are another origin's own first serve by
  design. The natural (unskipped) film completion was not re-driven —
  the skip path was Hans's complaint path and is proven; the phase
  machine past Skip is untouched code.
- Shots: site/flow-check/shots-prologue/ (a1-gate, a2-map, a3-play,
  b1-back, b2-reload, b3-notfound-door, c1-new-session-gate).
