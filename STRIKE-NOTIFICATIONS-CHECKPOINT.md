# STRIKE NOTIFICATIONS PIPE — CHECKPOINT (Nov 24 2026)

Branch `strike-notifications` off wave-line @ 5ec3020, worktree
`~/workspace/strike-notifications-wt`. **POUR HELD** for the
coordinator's release. Map followed: `~/workspace/STRIKE-NOTIFICATIONS-AUDIT.md`.

## What was built, step by step (audit §5's order)

1. **VAPID** — one keypair per world generated with web-push's
   `generateVAPIDKeys`. Private keys were installed ONLY as Vercel
   project env vars (`VAPID_PRIVATE_KEY`, encrypted, production
   target) beside `VAPID_PUBLIC_KEY`; values were never printed,
   logged, committed, or carried in any report. Presence verified
   BY NAME in all six projects:
   - watchers-beta → `the-unbound`
   - draconians-world → `the-unbound-draconians`
   - grays-world → `the-unbound-grays`
   - nephilim-world → `the-unbound-nephilim`
   - anunnaki-world → `the-unbound-anunnaki` (ONE n)
   - ashtar-world → `the-unbound-ashtar`
   **Caveat:** Vercel env vars take effect on each world's NEXT
   deployment. No redeploy was done (pour held), so the live worlds
   do not carry the keys yet. The local rig used a separate throwaway
   pair in `site/.env.local` (gitignored — verified with
   `git check-ignore`; mode 0600).
2. **Package** — `web-push` ^4.0.0 added (commit 57392b7). v4 is ESM
   with no bundled types; `site/src/game/web-push.d.ts` declares
   narrowly only the three functions used.
3. **Service worker** (`site/public/sw.js`, purely additive — no
   caching behavior touched) — a `push` listener that renders exactly
   the server's payload (a malformed payload falls back to the title
   "The Unbound" with an empty body — the worker invents no words),
   and a `notificationclick` listener that closes the notification,
   focuses the game's own open window and navigates it to the
   carried URL, or opens a fresh window at that URL.
4. **Client** (`src/game/pwa/notifications.ts`) — `subscribePush`,
   `unsubscribePush`, `syncPushSubscription` riding the TWO existing
   ask doors: the play.tsx notification ask (subscribe fires after
   the player grants) and the Settings door (subscribe on grant;
   the granted block now carries the OFF SWITCH —
   `data-testid="settings-push-action"`, device-local opt-out in
   localStorage, honored by the per-visit sync). No new nag surfaces.
5. **Server** — `getPushConfigFn` (public key is config, not secret),
   `subscribePushFn`, `unsubscribePushFn` in api.ts, identity via
   `accountForToken` only. ONE new per-row table in store.ts
   `ensureTables()`: `push_subscriptions (endpoint TEXT PRIMARY KEY,
   account_id, p256dh, auth, created_at, last_seen_at)`; the
   filesystem fallback mirrors it in `data/push-subscriptions.json`.
   `purgeAccount` deletes an account's subscriptions beside its
   sessions.
6. **Sender** — an outbox slice on state (`state.pendingPushes`,
   `src/game/push-outbox.ts`, the queueAllianceFx pattern) drained by
   the persisting handlers in api.ts (getState, withColony,
   saveActiveState — the last drains before persisting and sends
   after the save lands). `src/game/push-send.ts`: 404/410 from the
   push service prunes the stored row; any other failure is counted
   and logged; the sender NEVER throws, so a failed push can never
   fail an advance. A warning whose touchdown has passed is dropped
   unsent; settlements always send.
7. **Hooks, settlement first, then warning** — inside
   `settleChorusStrike` (chorus-strike.ts), in the once-only region
   where the strike flips to settled BEFORE stakes move:
   `queuePush(state, strikeSettledPush(...))` — no gate; every
   outcome buzzes (P1). In engine.ts `advance`, immediately after
   `sweepRaidAlarms` + `broadcastRaidAlarm`: when the fired alarm
   belongs to a strike (`chorusStrikeByRaidId`), queue the warning.
   NO push at filing — detection is satellite-only, the klaxon's own
   law. Exactly-once rides the sweep's `alarmFired` stamp plus
   tag-dedupe in the queue.
   **Copy** composes server-side from the fired RaidAlarm's GATED
   fields only (`strikeWarningPush`): stage 1 → title "Unidentified
   signature", body = node + ETA, nothing else · stage 2 → title
   "The Chorus" · stage 3 → body adds the troop count. NEVER the
   grade, NEVER the origin site, NEVER the overlay's hardcoded
   headline string. Both kinds carry URL `/play` (the klaxon overlay
   and the mailbox both stand on /play; play.tsx has no tab
   deep-link params in this build).

## The pencils — audit recommendations FOLLOWED (Hans strikes any he dislikes)

- **P1 — Settlement buzz scope.** Audit recommends: "settlement push
  on EVERY settlement (held, broke through, standoff) — the
  report-in-mail pointer is the colony's reckoning and the blind
  colony's only bell." **Built that way.**
- **P2 — Warning copy.** Audit recommends: "the push mirrors the
  klaxon's gated fields verbatim in shape (signature/identity/count
  + node + ETA) and adds nothing." **Built that way.**
- **P3 — One buzz or two at settlement.** Audit recommends: ONE push
  ("the report stands in your mail") — "two buzzes for one event is
  a nag." **Built that way.**
- **P4 — Quiet hours.** Audit recommends: "none in v1 (a strike
  warning is a klaxon; a klaxon that respects bedtime is a doctrine
  change). If he wants them, they gate the SETTLEMENT buzz only,
  never the warning." **Built that way — no quiet-hours code exists,
  and the warning is never gated.**
- **P5 — The away-warning (lazy clock).** Hans struck Nov 24 2026
  (~09:28 EST): **"Build the pipe now, ticker right behind it."**
  This pipe is v1 on the lazy clock; the ticker is a separate crew's
  build, audited in parallel.
- **P6 — The APK door.** v1 targets the installed PWA / mobile
  browser only. The Android APK (Capacitor) has no push plugin/FCM
  and a WebView cannot hold a Web Push subscription — APK push is a
  separate build, not attempted here.
- **P7 — Player raids.** NOT wired. Strikes only; player raids
  through the same pipe (raid-inbox.ts firing path) are the named
  follow-on.

## Proof — legs and their exact level

Unit + integration (bun test, all green):
- `push-outbox.test.ts` (9) — composer gating per stage (stage 1
  carries NO "Chorus", no count; stage 3 carries the count; no grade
  or origin at any stage), queue dedupe by tag, drain clears,
  scarred entries drop without throwing, ETA wording.
- `push-send.test.ts` (7) — `deliverToSubscriptions` with fake
  transport + the REAL store prune: 410 and 404 prune the row, 500
  prunes nothing, a status-less throw is counted and the call
  RESOLVES; `warningExpired` boundaries; flush with no keys drains
  silently; a broken endpoint leaves `sendPushToAccount` resolved —
  a sender throw never reaches the advance.
- `push-strike-hooks.test.ts` (3) — through the REAL `engine.advance`:
  - **WATCHED (stage 3):** exactly ONE warning (stage-3 copy) at
    detection, still one after a replayed tick, exactly ONE
    settlement after touchdown + settle, nothing more after.
  - **BLIND (stage 0) — THE CONSCIENCE LEG:** the strike files, and
    pendingPushes stays EMPTY at filing and at touchdown; exactly
    one settlement push after settle. **Passed.**
  - **STAGE 1:** signature + node + ETA only — no Chorus, no count,
    no grade, no origin.
- `pwa/notifications.test.ts` (18; 10 pre-existing + 8 new) — the
  subscribe doors against a fake PushManager + fake PushApi:
  granted → subscribed and the server received the endpoint/keys;
  existing subscription re-bound, not re-created; not granted →
  stands down without a config read; no PushManager → "unsupported";
  a keyless world → "down"; opt-out → the visit sync touches
  nothing; unsubscribe writes the opt-out, drops the browser sub,
  unbinds the server; a door tap turns it back on.
- `pwa/sw-push.test.ts` (5) — the REAL public/sw.js in a VM sandbox
  with synthetic events: a push renders the payload verbatim
  (title/body/tag/data.url); malformed or absent data renders the
  name-only minimum; a click focuses + navigates the open game
  window, or opens one when none exists.
- Targeted families: chorus-strike + satellites-alarm +
  account-deletion = 46/46.

Glass (phone frame 412×915, frames read with the crew's own eyes;
`site/flow-check/push-notifications-drive.mjs` + `-seed.mjs`,
frames in `site/flow-check/shots-push/`): **6/7 PASS + 1 rig limit.**
- PASS: built `dist/client/sw.js` carries both listeners · the shell
  stands on /play with the seeded session · the Settings door stands
  · Settings shows the Notifications section · the push off-switch
  row stands ("Turn off phone call-outs on this device") · tapping
  OFF flips the row to "Turn on phone call-outs" and writes the
  opt-out (frame 04-push-off.png shows the section in that state).
- **RIG LIMIT (not a product verdict):** the ON tap's real
  `pushManager.subscribe`. In-page `Notification.permission` reads
  **granted**, but a RAW `pushManager.subscribe` probe wedged the
  renderer (CDP evaluate timeout): this sandbox's egress cannot
  reach Chrome's push service, so the browser's own registration
  step never answers here and the app's subscribe hangs at that
  step. The seam is unit-proven with a fake PushManager (above);
  real registration on a real device is the closing proof (below).
  (serve-dist also answers /sw.js with a deliberate no-op — the
  worker is gated by the pwa suites + the built-artifact check, per
  serve-dist.mjs's own header.)

## Gates

- Typecheck: the guard (`bun run typecheck`) reads **EXACTLY 78**
  baselined, **0 undefined identifiers**, TYPECHECK-GUARD: OK — the
  same 78 the branch read before any change (the guard is the
  baseline-diffing gate; it would move if any new error appeared).
  A raw `tsc --noEmit` count on this tree reads 96 errors, all in
  pre-existing files; for the two touched files that appear in that
  list (engine.ts ×5, api.ts ×2) each error was read individually —
  DailyState shape, moduleBattleTicks, ensureDuels, a return-type
  mismatch — none at the warning hook, the push functions, or any
  line this build wrote.
- Full suite: 6328 pass / 26 fail / 3 skip (6357 tests). Fail-set
  diff vs `~/workspace/tools/logs/fails-9c2866a.txt`: **zero new** —
  the only names beyond the baseline file are the five known
  reproduced-on-base extras (small-wires ×2, turret-slice-2 ×2,
  walkthrough ×1).

## Gaps — named unprompted

- **Real delivery to a real phone is NOT proven and cannot be
  proven in this rig.** The closing proof is Hans's phone: a real
  subscription, the game closed, a strike lands, the buzz arrives.
  Nothing in this checkpoint claims it.
- **The lazy-clock limit stands** until the ticker lands: the game
  advances only when a save is touched, so v1 warnings reach
  players whose saves are touched inside the 30-minute window; a
  fully-away player's strike files, lands, and settles in the
  catch-up advance on return, and their settlement push fires then
  as a receipt. P5 as struck: pipe now, ticker right behind it.
- **VAPID env vars take effect on each world's NEXT deployment.**
  They are installed and verified by name in all six projects, but
  no live world serves the public key until the pour.
- **APK / desktop-app shells cannot receive v1 push** (P6) — Web
  Push reaches the installed PWA and mobile browsers only.
- The klaxon overlay's hardcoded "UNIDENTIFIED SIGNATURE" headline
  at every stage remains as previously field-logged (field-log.md
  line 6113) — out of this build's scope; the push copy does NOT
  repeat the defect (it composes from the alarm data).

## Field log

- One entry added Nov 24 ~15:23 EST: the Settings Notifications
  section now carries two call-out kinds with two different off
  switches (local landings → browser site settings; phone call-outs
  → the new in-game switch), with a suggested single switch covering
  both. For Hans to grade.

## Commits on the branch

57392b7 web-push dep + narrow types · 6b20f89 outbox + hooks ·
63f661f store table + accessors · eaee252 sender + api wiring ·
75e7ed2 sw.js + client doors + Settings switch · c90fe58 unit +
integration legs · ffe07a1 SW handler legs · 4f06605 glass drive.

---

## ADDENDUM — THE TOUCHDOWN WARNING (Nov 24 2026, ~11:14 EST strike)

Hans struck, verbatim: **"I want a warning going out regardless if
the guy was playing just five minutes ago and I want two warnings
— I want the warning when the klaxon goes off and I want a warning
when they hit — and it doesn't matter if they were playing now, I
want the warnings going out to everybody, that way it doesn't get
missed, nobody complains."**

What that ruled, and what was built on it:

- **NO active-session suppression — anywhere, for any kind.** This
  supersedes the A/B suppression pencil entirely (it was never
  built; verified by reading the pipe: the sender's only skip is
  the past-due WARNING rule, and no activity/recency check exists
  in push-send.ts, push-outbox.ts, api.ts's drains, or either
  hook). Nothing had to be removed; the strike is recorded in the
  push-outbox.ts header so no future crew builds it.
- **A SECOND warning at TOUCHDOWN.** The call-out set per strike
  is now THREE: (a) the klaxon warning at detection (satellite-
  gated, UNTOUCHED — gate, hook, and copy exactly as built), (b)
  the LANDING warning at touchdown — NEW, (c) the settlement buzz
  (untouched).
- **The landing warning carries NO satellite gate.** Doctrine: the
  klaxon warning is INTEL (what the satellites can see coming —
  gated); the landing is an EVENT ON THE COLONY'S OWN GROUND —
  landChorusStrike's colony-log line already speaks it to
  everyone, blind or not, exactly as the settlement reckoning
  does. It goes to EVERYBODY, blind colonies included.

**The hook** — inside `landChorusStrike` (chorus-strike.ts),
queued at the flip itself, immediately after
`strike.status = "landed"` lands (post-openBattle):
`queuePush(state, strikeLandedPush(strike.id, battle.zoneName, now))`.
Exactly-once rides the flip: a landed strike never re-enters the
landing path (the function's own guard), and the tag dedupes any
replay. The drain, sender discipline (never throws, 404/410
prune), and past-due rules are exactly as built — a landing push
carries no `landsAt`, so the past-due rule (warnings only) can
never kill it: drained late, it still sends, like the settlement.

**The composer** — `strikeLandedPush(strikeId, zoneName, now)` in
push-outbox.ts, kind `strike-landed`, tag `strike-landed-<strikeId>`.
**Copy** — title: "The Chorus has come" · body: "<zoneName> — the
strike has landed. The garrison stands." The landing fact + the
node's name ONLY: no grade, no origin site, no troop count, no
ETA — the landing is an event, not intel; the copy adds nothing
the event itself doesn't say. (The title names the Chorus because
the EVENT is the Chorus at the gates — the in-game landing line
names them too; the stage gate governs the WARNING's intel, not
the event. The stage-1 leg pins that the BODY leaks nothing
beyond the title's own words.)

**Proof** (real engine.advance, the pipe's own rig):
- **WATCHED (stage 3):** exactly ONE warning + exactly ONE
  landing + exactly ONE settlement across the strike's life;
  replayed advances at filing, past touchdown, and past
  settlement add none. Total outbox = 3.
- **BLIND (stage 0) — the conscience leg, EXTENDED:** zero at
  filing, ZERO warning ever, exactly ONE landing at touchdown,
  exactly one settlement. The blind colony hears the hit and the
  reckoning, never the approach. **Passed.**
- **STAGE 1:** warning copy unchanged (signature + node + ETA,
  nothing else); landing body is exactly the node sentence — no
  "Chorus" in the body, no count, no grade, no origin.
- Composer legs (push-outbox.test.ts): exact copy, tag, kind, no
  `landsAt`; the queue keeps a landing through the scar read,
  deduped by tag. Sender leg (push-send.test.ts): a landing never
  expires, even a year out. Sender-throw and 404/410 prune legs
  untouched and green.
- Counts: push files 22/22 · chorus-strike + satellites-alarm
  33/33.

**Gates (this branch):** typecheck guard EXACTLY 78,
TYPECHECK-GUARD: OK. Raw `tsc --noEmit` still reads 96 — every
diagnostic pre-existing, ZERO in push-outbox.ts / chorus-strike.ts
or at any line this addendum wrote (grep-verified).

**Untouched, by the brief:** the warning hook, its gate, its copy;
the settlement hook; sw.js; the client doors; the store.

**NOT PROVEN (unchanged):** real delivery to a real phone — the
closing proof is Hans's phone after the pours. **POUR STILL HELD**
for the coordinator's release.
