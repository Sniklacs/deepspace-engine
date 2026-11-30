# FOUNDING-HANG FIX — CHECKPOINT

Crew: founding-fix · Branch `founding-fix` off wave-line df4a480 · Worktree ~/workspace/founding-fix-wt
Hans authorized this crew himself (Nov 22, widget tap). Build only — coordinator merges + pours.

## THE DEFECT (twice observed)
Founding a colony can hang indefinitely with no door and no truth:
- Nov 22 flow rig, Journey 1.4: "Founding a colony" still standing 30 s after tapping Found The Cradle.
- Nov 21 run: founding front door wedged for minutes ("Still checking The Ashen Wastes" family) with no retry.

## STALL ANALYSIS (code evidence, df4a480)

### S1 — CONVICTED (product): the founding RPC has no bound, and the screen has no exit
- `routes/play.tsx` `doFound` → `doCreate` → `createGameFn({data})` (TanStack server fn).
  The promise is awaited with `.catch(() => null)` — a catch fires on rejection, NEVER on a
  promise that never settles. The server-fn transport takes no abort signal and no timeout
  exists anywhere on this path (contrast: `game/checkout-timeout.ts`, the bounded wait the
  buy path got on Nov 9 after the same conviction there).
- While it hangs: `busy=true` disables the ONLY button on the screen; the button's label
  never changes; no spinner copy, no state line. The player stares at "Founding a Colony".
- `RaceSelect` renders NO exit/back/sign-out in any state. The reset variant's copy
  literally tells the player to "close the browser to leave the slot empty" — the only
  exit offered is killing the app (Exit Law violation standing in the copy).
- Any stall in the chain produces it: dead connection (tunnel/elevator/signal drop),
  wedged proxy, hung server function, stalled DB write. Matches both rig sightings.

### S2 — INVESTIGATED, ACQUITTED as an infinite trap: the "Still checking" health hints
- ServerSelect.checkHealth and StarMap's portal ping both carry a 5 s AbortController;
  the portal reducer (game/portal-health.ts) marks a world down on a failed round and
  keeps polling ~10 s. "Still checking {name}" is a transient tap hint, not a trap state:
  a card/planet resolves up/down within one bounded round. Not reproduced as an
  infinite hang on this tree. (The Nov 21 wording sighting rode the same front-door
  wedge as S1 — every request in the journey was stalling, health included.)

### S3 — SERVER SETTLE: the "server settled, client lost the answer" case is real
- createGameFn handler (game/api.ts): `saveAccountSaves` precedes the response;
  `attachEcology` is try/caught and degrades to the static catalog. No unbounded await
  in the handler itself (fs store is synchronous; the DB path catches errors — a HUNG
  query would stall the response, which S1's missing bound turns into the freeze).
- So a response lost after the save (connection drop mid-flight) leaves a FOUNDED
  colony the client never heard about. The standing 4 s state poll (play.tsx refresh)
  finds it when the connection recovers — but gives the player no truth and no door
  in the meantime, and doFound's late "Failed to reach the server." flash can land
  AFTER the poll already walked the player in (a lying flash). The fix's re-check
  read + arc guard close both.

### S4 — IDEMPOTENCE HOLE (server): createGameFn is not replay-safe
- Two creates with the same intent (racing double-submit, or a re-found after a lost
  response) create TWO colonies, slots permitting. Only the reset/pending-slot path
  is naturally replay-safe. Founding charges no resources, so the harm is a stray
  colony + a consumed slot — still a breach of "re-checking must never double-found".

## THE FIX (Hans's approved shape)
1. `game/founding-wait.ts` — a pure, tested wait machine (reducer + copy-line judge +
   founding-key helpers). Thresholds (pencils, rationale below):
   - FOUNDING_SLOW_MS = 10_000 — a founding wait past this stands as "Taking a while".
   - FOUNDING_RECHECK_MS = 10_000 — a check-again read past this reports can't-reach.
2. Client (play.tsx): `doFound` runs as an ARC on the machine. Past the threshold the
   RaceSelect stands a panel: "Taking a while" + a ≥52px "Tap to check again" door.
   The check is a READ (getState) — it never calls createGameFn. Colony found → walk
   in exactly like a fresh load (+ founding placement step). Not found → truthful
   line, door stands. Create settling late-ok walks in; late-refused shows the true
   refusal; "unreachable" drops into the slow state instead of ending the arc on a
   guess. If the create is proven unreachable AND a check proves no colony stands,
   a same-key "Found The Cradle" retry stands (server key makes it single-found).
3. EXIT: RaceSelect gains a standing back door (≥52px, "Back to sign in" → sign out)
   in EVERY state — idle, waiting, slow, checking, both gates (fresh + reset).
   (A local setState(null) exit is unsafe: the 4 s poll would restore the slot and
   yank the player back. Sign-out is the exit that always tells the truth.)
4. Server (api.ts + store.ts): createGameFn accepts an optional `foundingKey`;
   AccountSaves records `foundingKeys` (key → gameId, capped). A replayed key
   returns the colony it already founded instead of founding a second one.
5. i18n ×5: all new strings under `founding.wait.*` (+ the back door label) in
   en/es/pt-BR/ru/fa.

### Threshold rationale (the pick: 10 s)
Health pings bound at 5 s; the buy path's bound is 20 s (a mint is heavier). A
healthy founding is a save write + ecology attach — well under 2 s even cold;
a cold serverless start + a bad connection can honestly take ~5 s. 10 s is ~2×
the healthy worst case: a healthy chain never flashes "Taking a while", and a
dead one answers in 10 s instead of forever. The re-check read is the same
weight class as the boot load, so it gets the same 10 s.

## PROOF PLAN (glass, 720×1640, dials 0.3, Classic)
- NORMAL: unthrottled founding end-to-end — no regression, no slow flash.
- FORCED-SLOW: CDP-intercept the createGameFn POST, delay ~25 s (server settles,
  client waits) → slow state stands at ~10 s → tap check → re-check finds the
  colony → player lands in it → release the create response → exactly ONE colony.
- UNREACHABLE + RETRY: abort the create POST at the client → slow state with the
  unreachable line → check finds no colony → same-key retry stands → retry founds
  → exactly ONE colony.
- DOUBLE-TAP: mash Found + check doors during the wait → one colony, one arc.
- Gates: typecheck GUARD OK 78 exact; suite fail-name diff vs fails-9c2866a.txt
  zero NEW names; new machine logic unit-tested.

## NOT REACHED / OUT OF SCOPE (named, not hidden)
- Signup/login RPCs share the no-bound shape (one step earlier in the journey) —
  field-logged with a suggested change; not fixed here (auth surface, another crew).
- The GamesPanel InlineFoundColony create (colony #2+) also awaits unbounded —
  that panel HAS an exit, so it is not the convicted trap; field-logged as a
  suggested follow-up (bounded wait à la checkout-timeout).

## LOG
- (pending entries as work lands)

---

## COMPLETION — Nov 22 2026, founding-fix crew

### What shipped on this branch (commits on `founding-fix` off df4a480)
1. Commits in order: 88fe291 (checkpoint/stall analysis) · 68fc01e (wait
   machine + 22 tests) · 70f5aa0 (server founding key) · d0fd902 (client
   arc + panel + i18n ×5) · 00ee082 → 7d84896 (the glass drive + its probe
   fixes) · this completion record.
2. **src/game/founding-wait.ts** — pure machine: FOUNDING_SLOW_MS =
   FOUNDING_RECHECK_MS = 10_000; reducer (start/tick/create-unreachable/
   check-start/check-empty/check-failed/retry-start/close); the line judge;
   retry allowed ONLY in the proven-safe state (createSettled=unreachable
   AND checkSettled=empty); the server key book (replay/record, cap 20).
3. **Server** — AccountSaves.foundingKeys (optional); createGameFn takes an
   optional foundingKey; a recorded key whose colony stands is answered
   with that colony (replay), and the key is recorded on BOTH success
   paths (fresh create + pending-slot re-found).
4. **Client** — play.tsx: attemptCreate/applyCreated outcome split (doCreate
   keeps its exact contract for GamesPanel); doFound runs the arc with an
   identity-guarded attempt ref; doCheckFounding is a getState READ that
   walks the player in exactly like refresh (placement step included);
   doRetryFound re-sends the SAME key; doExitFounding closes the arc and
   signs out. A 500 ms tick drives the machine and closes the arc if the
   standing 4 s poll already walked the player in. RaceSelect: standing
   "Back to sign in" exit (≥52px) in EVERY state on BOTH gates; the wait
   panel under the Found button (waiting line → "Taking a while" + truthful
   line + 52px "Tap to check again" + retry only when the machine allows).
5. **i18n ×5** — 10 keys `founding.wait.*` in en/es/pt-BR/ru/fa.

### Threshold rationale
10 s. Healthy founding on this stack measures ~1–4 s (signup's scrypt
round-trip is the slowest honest step nearby); the game's own health
pings bound at 5 s and the buy path at 20 s. 10 s ≈ 2× the healthy worst
case: a healthy chain never shows the panel (proven — NORMAL leg), a dead
one is named while the player still has patience and a door.

### Gates (personally run)
- Typecheck: GUARD OK at exactly **78** diagnostics.
- Suite: fail-name diff vs fails-9c2866a.txt — **ZERO new names** (27 after
  ⊆ 31 baseline; the delta is the known flaky family not firing).
- New tests: founding-wait 22/22; i18n parity incl. the new keys 68/68
  across the i18n + wait files.

### Glass proof (720×1640, local draconians-world dist build, CDP 9811)
Drive: site/flow-check/founding-fix-drive.mjs — every leg 0 page exceptions.
- **NORMAL 14/14** — no "Taking a while" on a healthy chain; one colony;
  one key on the book.
- **FORCED-SLOW 17/17** — create POST held at the wire: slow state stood
  at ~10 s; exit stood during the wait; check door 52px; a check during
  the hold truthfully read "No colony stands yet"; the released answer
  landed the player; exactly one colony.
- **UNREACHABLE + RETRY 17/17** — create POST failed at the wire: the
  unreachable line stood at ~1 s; check found no colony; the retry stood
  (52px) only in the proven-safe state; the retry founded; save file:
  1 game, 1 key → that game.
- **DOUBLE-TAP 14/14** — mashed check/Found during a held create: one
  arc, lands, exactly one colony.
- **EXIT 16/16** — left by "Back to sign in" mid-wait; the held founding
  landed server-side unseen; the next sign-in's boot load found the
  colony and walked the player in; exactly one colony.
Shots: site/flow-check/shots-founding-fix-*/ (01-slow-state.png shows the
standing panel).

### Probe defects found and fixed in the rig (product innocent each time)
1. First-run language sheet covers the auth form; its text never reaches
   body.innerText → clear the road by elementFromPoint coverage, never by
   copy. (Independently convicted the same morning by the race-fit crew —
   see the field log.)
2. The exit leg tapped the "Log In" mode TAB, not the submit — the frame
   showed the filled form standing. Fixed: tap the lowest "Log In" match.
3. Save-floor matcher used `name`; the colony name's field is `playerName`.

### Field-logged, NOT fixed (out of scope)
- Auth submit (signupFn/loginFn) shares the unbounded-await shape.
- GamesPanel's InlineFoundColony create awaits unbounded (exits stand
  there; suggested follow-up rides the same machine + key).

### NOT REACHED
- Nothing in the brief's proof list. Named non-goals that remain open by
  design: the reset-gate arc was not driven separately (same component,
  same handlers, both gates wired — the fresh gate carried all five
  legs); dials-0.3/Classic settings govern the shell HUD, not the
  founding surface, so the legs ran the brief's 720×1640 glass without
  shell dials to set.
