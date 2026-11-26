# SERVER INFORMATION PAGE + RETURNING LOGIN — CHECKPOINT (Nov 26 2026)

Branch `server-info` off `race-pick` (b2f6578) — stacks on race-pick in the
merge order Hans struck Nov 26 ~14:30 EST (resupply + saved-loadouts →
overland-pov → race-pick → server-info → queues → bin; production pour,
TEST skipped). Commits: 12c74559 pure read · a84d0979 worldSince wire ·
67e684b0 GameSummary sub-colonies · 39bb1f73 the page + i18n · a849b8ad
play wiring · ab85a71d ServerSelect retired · (this checkpoint).

## What stands

**The returning door (routes/play.tsx).** An explicit LOGIN (doLogin) by
an account with colonies stands the server planet pick first: StarMap →
tap a planet → ServerInfoPage → ENTER. Session RESTORE (reload with a
stored token) is not a login and keeps the straight-back-in road. The
gate falls by itself for an account with no colonies (founding takes the
road), waits on a waking screen while the account reads, and carries a
"Straight to your colonies →" skip door (convenience, never a fence).
ENTER on the home world clears the gate into the standing flow (shell if
a colony stands, GamesPanel if none is active — colony management is
unstranded); ENTER away crosses via buildDoorArrivalUrl, the road the
pick always took. Colony rows on the home page are doors (doSwitch,
gate clears only on success).

**The fresh path.** The signup star-map stand routes its tap through the
same page; ENTER makes exactly the crossing/dismissal the tap used to
make (handleServerPick unchanged). Founding (RacePickFlow) untouched.

**The page (components/ServerInfoPage.tsx)** — hub-family look: the
world's race figure on its carpet, lit by TRUST_LIGHT from the viewer's
standing with that world's Oracle (PICK_LIGHT where no standing read
stands), no borders, text over faded ground. One fetch of the world's
/api/health, timed — the same wire proves the standing and measures the
ping. Lines:
- PUBLIC: stability word · days online · taking players / closed ·
  reverb · season (currentSeason — one clock, all worlds) + phase ·
  day turnover countdown (nextDayTurnoverMs — the game's own 10:00 UTC
  reset) · viewer's ping · WAR & RELATIONS (below) · the world's Oracle
  (portrait via oraclePortraitSrc, edges mask-faded; name + epithet).
- PERSONAL: YOUR STANDING WITH {oracle} — the race-pick crew's
  unboundStanding read, reused whole (favor = her influence, level
  title, owed to Trusted 60, contributionScore). Unmet reads dark with
  the unmet line. If colonies exist but no colony state is the standing
  one, the block shows the honest "reads from your colony" note — never
  invented numbers. A fresh account's unmet is rendered from fact (no
  book exists yet).
- HOME ONLY: YOUR COLONIES HERE — GameSummary rows (name, race, summary,
  sub-colony names from the new GameSummary.subColonies, filled by
  summaryOf from mySubColonies — the Cradle page's own read). One
  account = one race (Hans's correction): the block is only ever passed
  for the deployment's own world (isHomeServer = WORLD_CONFIG.worldId).

**The totals law.** Total players / players online / total colonies
appear NOWHERE on the page — the component never reads the payload's
playerCount (source-pinned in server-info.test.ts). Taking-players
(Hans ~14:25) reads the payload's `accepting`.

**ServerSelect.tsx DELETED** — the unrendered second claim surface
(Wave-1 finding): it carried a "Claim Colony Here" door and a public
inhabitants count. No claim-framed door stands on either surface now.
RaceStats' provenance comment updated with it.

**i18n:** serverinfo.* — 47 keys × en/es/pt-BR/ru/fa; parity 18/18.

## Data truths & gaps (named, not papered)

- **DAYS ONLINE source:** NO world launch/start stamp exists in config
  or data (searched: world-config, seasons, store schema, env). The
  health endpoint now serves `worldSince` = MIN(accounts.created_at)
  — the world's first account, the truest online-since the record
  holds. Deployments on older builds carry no field until their next
  pour; the page then shows NO days line, never a guess.
- **STABILITY derivation (game/server-info.ts deriveStability):**
  down → Down · up+stale → Good · up+fresh but closed or under attack
  → Stable · up+fresh+open+peace → Excellent. Health fields only.
- **WAR:** the payload's war block (attackers by world name, raids
  inbound, next landing) — live cross-world war standing against the
  world, public diplomatic fact, rendered as struck.
- **DIPLOMATIC RELATIONS GAP:** declared wars and treaty pacts are
  recorded per-commander in private saves (game/diplomacy.ts stance
  books); NO public world-level aggregate exists in the game's data,
  and none was invented. The page states the live war truth only. A
  world-level wars/pacts line needs a server-side public feed (the
  healthAggregate pattern in vercel-entry.ts is the shape) — Hans's
  call whether to build it.
- **FIREBALLS ON THE PICK:** already standing, nothing built — StarMap
  paints burning fires + smoke on attacked planets from fresh health
  payloads (warStateFromPortal, portal-health.ts). Both entry paths use
  the same StarMap, so the pick shows the fighting today, fed by the
  same payload the page reads.
- **FIELD-LOGGED (Nov 26, for Hans to grade):** (1) StarMap still
  renders "{count} inhabitants" (total accounts) on the landing portal
  + pick — the totals law broken on the neighbouring surface; suggested
  strike of the line. (2) /api/health itself publishes playerCount to
  anyone (CORS-open) — suggested dropping the field from the payload
  (the accepting derivation keeps its server-side COUNT). Logged, not
  fixed — outside this build's scope by the task's own order.

## Proven

- bun test targeted sweeps: server-info 18/18 (incl. source pins) ·
  race-pick 14/14 · race-pick-art 3/3 · health-contract (incl. new
  worldSince pin) · i18n-completeness 18/18 · world-config ·
  session-restore · subcolonies · founding-wait · oracle-standing-wire ·
  races · oracles — 97/97 in the main sweep, 86/87 in the second.
- The 1 red is portal-health's SOON-fixture test — verified PRE-EXISTING
  by running it on the untouched race-pick base (identical failure: the
  fixture names a "soon" server the registry no longer carries).
- Transpile: bun build clean for ServerInfoPage (browser target) and
  play.tsx / api.ts (bun target; the browser-target 'tls' note on
  play.tsx is the base tree's own server-graph artifact, identical
  before this change).

## Owed / not proven

- **TYPECHECK GUARD — OWED, never run** (heavy steps serialized; no slot
  grant). Baseline to beat: exactly 78, zero new. Same for vite build.
  Branch is NOT certified until the guard runs in the merge sequence.
- **LIVE DRIVE — OWED.** First drive: (1) log in as a founder → gate
  stands → tap home world → page lines read true (days/stability/
  taking/ping/war) → ENTER → shell; colony row door → switches.
  (2) Tap an away world → its page (no colonies block; standing dark or
  true) → ENTER crosses. (3) Fresh signup → race pick → map → tap →
  page → ENTER → founding stands. (4) Reload mid-gate-path → restore
  road unchanged (no gate). Screenshot-grade the page at phone size
  against the hub family's look before calling it done.
- GamesPanel's "create another colony" inline race choice is untouched
  (not an entry surface; the race-pick checkpoint names it too).
- The landing portal's StarMap claim door (THE DOOR) is unchanged —
  Hans's order covered the login/server-select surfaces; the landing
  claim is a separate standing design.
