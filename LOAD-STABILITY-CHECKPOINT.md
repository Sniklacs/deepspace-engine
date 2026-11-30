# LOAD-STABILITY — checkpoint

Branch `load-stability` off wave-line 01de61a · worktree ~/workspace/load-stability-wt
Bind 127.0.0.169 · CDP 9799 · dev/dist server port 4799 (FLOW_PORT).
Rig: flow-check/lib.mjs (Chrome 152 headless) + serve-dist.mjs + tls-front.mjs,
world host the-unbound-draconians.vercel.app mapped to the local build —
the same harness the stitch/pilot-recovery crews proved on.

## The report being chased
Hans, Nov 21 22:42, moto g play 2026 (720×1640, DPR ~2.6): loading the game
kicks him out ~the first 10 times before it stabilizes; constant reloads.
He runs the Classic engine (device record; also the code default —
src/game/i18n/device.ts:227 `groundEngine: "classic"`).

## Static survey (before any drive)
- public/ = 214 MB (art 172 MB, audio 32 MB, 717 files) — all of it copied
  into dist/client; the Nov 21 pour log's "747 files (255.6 MB)" is this tree
  plus the JS. What a cold load actually pulls is a drive question, not a
  disk question.
- SW (public/sw.js): navigations network-first; /assets/* cache-first in a
  per-build cache (`dse-assets-<sha>`); activate DELETES every older cache.
  Consequence: after every deploy, the first launch re-downloads every asset
  it touches — nothing carries over. Nov 21 alone shipped ~5 fleet builds.
- Update flow is user-tap (UpdateBanner → applyUpdate → location.reload);
  build token on Vercel = git short sha (build-vercel.sh sed) — stable per
  deploy, so no self-triggering SW loop found in code. NOT convicted.
- Only location.reload in the app is register.ts applyUpdate (user tap).

## Reproduction
- Baseline campaign (12 launches, CPU 6×, 1.6 Mbps/150 ms, warm profile):
  12/12 STABLE, loads-to-stable = 1, ~6.5 s each, 1 navigation each, JS heap
  ~19 MB. Throttle alone does NOT reproduce it.
- Memory-capped campaign (same, whole browser under systemd MemoryMax=
  1200M): 8/8 STABLE. The standing page is light; no renderer death.
- Every launch re-downloads ~1.25 MB even warm: 688 KB cradle skin
  (/art/cradle/{race}-skin.webp), 118 KB prologue first shot, ~390 KB of
  serverFn fetches (one 64 KB state fetch fires TWICE per launch), and the
  first ~84 KB of the 7.3 MB prologue narration (DoorPrologue mounts
  <audio preload="auto"> at every login). /assets JS serves from the SW
  at 0 wire bytes — that part of the shell works as designed.
- THE REPRO (flow-check/load-repro-drive.mjs): a returning launch where
  ONLY the API path is failed in transport (CDP Fetch.failRequest on
  *_serverFn*; document, bundle and art all load; the server never says
  "signed out" — it says nothing). Result on the unfixed build, first
  probe at t=3 s: **auth surface standing, session token DELETED from
  localStorage**. Heal the API + reload: still auth, token still gone —
  the player must log in by hand. **VERDICT: KICK-OUT REPRODUCED.**
- The same defect fired organically during this investigation: an early
  probe run launched without the egress-forwarder bypass (art requests
  died with ERR_TUNNEL_CONNECTION_FAILED); the campaign profile's token,
  good for 20 signed-in launches, was wiped by the app itself and every
  later launch landed on "Create an account".

## Diagnosis
**CONVICTED — the boot session-restore in src/routes/play.tsx (~L687):**
```ts
const me = await meFn({ data: { token } }).catch(() => null);
if (!me || me.signedOut) { localLogout(); return; }
const s = await getState({ data: { token } }).catch(() => null);
if (!s || s.signedOut) { localLogout(); return; }
```
`.catch(() => null)` collapses a TRANSPORT failure (timeout, tunnel
hiccup, cold-function abort, dropped connection — a rejected promise)
into the same `null` as "no answer", and `!me` then runs localLogout(),
which DELETES the stored token (storeToken(null)) and drops the player
at the auth surface. Two sequential calls per launch — either one's
transient failure is fatal, and the damage is permanent: the next
launch has no token to restore, so the player logs in by hand, and the
next launch rolls the same dice. On a weak phone on a real link, that
IS "kicked out the first ~10 times before it stabilizes": it stabilizes
on the first launch where both calls happen to land.
The server's real verdict is a well-formed `{ signedOut: true }`
(src/game/api.ts: a token the server doesn't know returns signedOut and
touches nothing) — a different signal the code already distinguishes
everywhere else: the refresh poll (play.tsx ~L704) and the action
wrappers (~L981, L1012) only log out on a resolved signedOut, and
src/routes/the-fall.tsx treats a null response as "The signal did not
carry. Try again in a moment." — token kept. The /play boot restore is
the one path that breaks the house rule.
NOT convicted: SW update loop (update is a user-tap banner; build token
is the git sha, stable per deploy); auth bounce by design (TTL 90 days,
sessions persist server-side); renderer OOM (19 MB heap, stable under a
1.2 GB browser cap); GPU-before-Classic fallback (Classic is the code
default and the device record's value).
BOOT WEIGHT — EXAMINED, mostly NOT convicted: the 7.3 MB prologue
narration begins fetching only when the every-login film mounts (after
the restore, foreground by design); the partial fetches in the rig logs
were attempt-teardown artifacts, and DoorPrologue's own 20 s stall
watchdog already carries the film if the fetch hangs. ~800 KB of art
(the cradle skin + the prologue's first shot) re-crosses the wire on
launches more than an hour apart — serve.ts deliberately gives /art a
1-hour HTTP cache (unfingerprinted paths, art must be able to change);
named here as an observation, not changed. A 64 KB state fetch appears
twice per launch (the restore's getState + the shell's first refresh) —
benign. One amplifier stands: after a deploy, SW activate evicts the
old asset cache wholesale, so the first launch on a new build re-pulls
the full bundle while the restore dice roll — Nov 21 shipped ~5 fleet
builds, compounding the odds that one of the day's launches met a sick
network moment at boot.
DOES A WEAK PHONE EVER FINISH LOADING? In the rig, yes — once a launch
survives the restore, everything lands (skin included, 688 KB received;
no failed art in 20 campaign launches). The incompleteness Hans sees
(a skin that "was there and is gone") is consistent with launches that
die or dump at the restore before the ground's own art finishes — the
skin hunt crew gets this as evidence: the cradle skin is re-fetched
from the network on effectively every launch, so any launch that
falters mid-boot stands the Cradle on the fallback (no skin) — and a
restore-killed launch never reaches it at all.

## Fixes
One convicted cause, one fix — the smallest honest change, in three parts:
1. **src/game/session-restore.ts (new)** — the restore as a pure verdict
   machine. It runs meFn → getState through thunks; a REJECTED promise
   (transport) retries on a ladder (1.5 s, 3 s, 6 s, 12 s, 20 s — 6
   attempts over ~42 s); a RESOLVED signedOut from either call is the
   only "signed-out" ending; exhausting the ladder in silence ends
   "unreachable". 9 unit tests pin the rule (session-restore.test.ts),
   including "a fully dead world ends UNREACHABLE — not signed-out".
2. **src/routes/play.tsx** — the boot restore effect now runs through
   the machine. On "unreachable": the token STAYS, signedIn stays in
   the checking state, and the waking surface shows "Can't reach the
   world right now." + one line ("Your session is safe on this device —
   this is a connection problem, not a sign-out…") + a ≥52 px **Try
   again** door (data-testid=restore-retry). The restore also re-runs
   itself on the `online` event and on return to the foreground while
   unreachable. The refresh poll and every other signedOut consumer
   were already verdict-only and are untouched.
3. **i18n ×5** — play.app.unreachable / .unreachableHint / .retry added
   to en, es, fa, pt-BR, ru beside play.app.waking.
NOT changed (examined, not convicted): the SW, the narration preload,
the /art cache lifetime, the refresh poll. The art re-buy and the
duplicated state fetch are field-logged as suggestions for Hans.

## Proof
All numbers are rig numbers (headless Chrome 152 on this box, CPU 6×,
1.6 Mbps down / 150 ms RTT, 720×1640 @ DPR 2.625) — comparative, never
a claim about Hans's exact phone.
- **Repro, before the fix:** API path failed in transport only →
  t=3 s: auth surface, token deleted; heal + reload → still locked out.
  VERDICT: KICK-OUT REPRODUCED.
- **Repro, after the fix:** same failure → token intact (64 chars) for
  the whole 45 s; "Waking the Cradle…" while the ladder retries; the
  unreachable surface + Try again door stand at ~45 s; heal → tap the
  door (no reload) → shell stands, token intact. VERDICT: SURVIVED +
  RECOVERED. (flow-check/load-repro-drive.mjs; frames
  shots-load-stability/repro-api-down.png, repro-after-heal.png.)
- **Proof campaign (fixed build):** 12/12 STABLE, loads-to-stable = 1,
  6.3–7.8 s per launch, 1 navigation each, 0 auth bounces, 0 crashes.
- **Journey (fixed build, throttled):** ALL-PASS — shell stands →
  prologue skipped by its own door → adjutant/first-visit cards
  dismissed by their own controls → "Step onto the home ground" →
  ground canvas stands → hero moves under W (frame witness) → zero
  failed asset requests on the road in. (Two earlier journey FAILs were
  probe aim — the adjutant cards cover the ground door; the drive now
  dismisses them the rig's standing way.)
- **Deploy flip:** 5 launches on SW build A, then build B (new worker):
  caches turned over wholesale as designed (dse-*-loadstab1 evicted,
  loadstab2 precached), 5/5 STABLE, first post-flip launch 8.4 s vs
  ~6.5 s steady — the immutable HTTP cache backstops the eviction, so
  a deploy costs a couple of seconds, not a re-download storm.
- **Live comparison (production theunboundgame.com, no account):**
  cold profile → auth surface stable in 14.6 s / 2.50 MB / 0 failures;
  warm → 6.3–7.8 s, ~0 wire bytes, 0 failures, 1 navigation each. The
  live boot's shape matches the local build's.
- **Completeness answer:** once a launch survives its restore, the weak
  profile loads EVERYTHING it asks for — 20 campaign launches + the
  journey leg show zero failed art/state requests, and the Cradle skin
  lands in full (688 KB received; the journey's Cradle frame wears it).
  Nothing stabilizes "degraded" in the rig; the degradation Hans saw
  is what a restore-killed launch looks like from the player's chair.
- **Gates:** typecheck GUARD OK, 78 exact · `bun test src` 5,907 tests
  (5,898 baseline + 9 new), ZERO new fail names vs fails-9c2866a.txt.

## NOT REACHED, named plainly
- The live IN-GAME leg (production, signed in): not driven — no live
  account was used; live measurement stops at the auth surface.
- Hans's literal device behaviour (Android Chrome / installed PWA on
  the moto g play, his carrier's network): the rig emulates its shape
  (throttle, memory cap, transport failure) but cannot BE his phone;
  his first launches on the poured build close this line.
- A renderer tab-kill under true Android memory pressure: not produced
  in the rig (the page is ~19 MB JS heap; a 1.2 GB browser cap never
  killed it). If his phone kills tabs for other reasons (OS pressure
  from other apps), the fixed restore now survives the relaunch that
  follows — which is the part that was product.
