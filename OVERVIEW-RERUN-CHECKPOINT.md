# OVERVIEW-RERUN CHECKPOINT — the Commit Supplies button + expedition attrition reckoning

Branch `overview-rerun` off wave-line's pre-pour tip 5ec3020 (build 6c56e2b).
Worktree ~/workspace/overview-rerun-wt. wave3-merge-wt was never edited, merged, or built in.
**POUR: HELD for the coordinator's release** (the pipe/ticker sequence was ahead of this branch).

Commits:
- `290771c` — the build
- `474fc45` — the tests
- `5afe212` — catalogue parity for the 9 new cmdov keys (es/fa/pt-BR/ru) + the glass rig
- `7fa1a38` — rig hardening (visibility-truth hunts, accrual-corrected charge proof)

The feature is named **the Commit Supplies button**. The words "run again" appear nowhere —
not on the button, not in this checkpoint's name for it (Hans's correction, Nov 24 ~11:55 EST).

## Where things live

- **Surface:** `site/src/components/CommandOverview.tsx`, mounted at the top of the colony's
  business column in `site/src/components/screens/CradleScreen.tsx` (the Great Hall), above
  CradleOverview. Derivation: `site/src/game/command-overview.ts` — landed entries come from
  raw `state.expeditionLandings`, newest first. This is the ONLY surface that renders landed
  exploration entries; no sibling list carries them (Surface Coverage: checked — the
  Exploration surface lists zones, not landings).
- **The verb:** `launchFn` in `site/src/game/api.ts` (createServerFn: token, zoneId,
  scientists 1..99) → `engine.launchExpedition`. The button calls the same verb the
  Exploration launch pad calls, wired `play.tsx → CradleScreen → CommandOverview` via the
  `onCommitSupplies` prop. No parallel launch path, no copied numbers.
- **The cost:** `expeditionBill(state, zone)` in `site/src/game/client-utils.ts` — the
  engine's own bill (operations + rung demand + ordnance supplies). The button's N is
  `bill.totalSupplies`, read live off the colony's current state.

## The button and its blocks (as built)

Each landed box (restructured from one whole-row button into a box: door button + attrition
line + commit area) carries, for a STAMPED landing:

- **COMMIT \<N\> SUPPLIES** — ember button, 44px floor, labelled from the live bill.
  Press discipline: per-row busy state + a 1.2s press lock (the SiteLaunchPad pattern)
  over play.tsx act()'s global busy guard. Hammering cannot double-commit (proven on glass).
- **Supplies short** → the ledger under the box, one fact per line, Hans's form:
  NEED \<bill\> SUPPLIES / HAVE \<floor(supplies)\> / SHORT \<need−have\>. No button.
- **Team/slots full** → the engine's own eligibility words (the client's `eligibility`
  mirror of launchExpedition's refusal order; non-supplies refusals reuse the launch pad's
  exact wording via `padReasonLine`): e.g. "All field teams are out (2/2 exploring).
  Deploy Logistics AI for more slots."
- **Target retired** → "{zone} is spent — that ground has retired. New ground has risen on
  its slot." (the engine's `isRetiredId` truth). **Target gone from the map** → "That ground
  is on no current map — it can't be committed to again." No launch either way.
- **Unstamped (legacy) landings** → no commit area at all (see below — the record no longer
  remembers where the team went; the box does not pretend otherwise).
- **Team size:** the press asks for the ORIGINAL run's stamped scientist count; launchFn
  validates 1..99 and the engine clamps to the colony's current pool (floor 1) — exactly a
  pad launch with that number dialed in. The button promises supplies only, never a headcount.
- **Design call, named:** deep/radiation runs re-commit in ONE press — no RiskModal detour.
  The player already accepted this exact run's terms once; the attrition line stands in
  front of him; every server gate still applies.

## The attrition reckoning

**What the record held before this build:** `ExpeditionLanding` carried id / label /
zoneName / landedAt / outcome / yields / `sciLost` — and NO zoneId and NO team size. The
run's own record (`state.expeditions` entry) is DELETED at resolution, so after a landing
there was no honest way to name the target or the force sent.

**What resolution can lose (read from `resolveExpedition`):** scientists only — the
radiation layer (the run's `lossPct` snapshot, coin-rolled) plus the wildcard ladder
(mauled +25%, lost +60%, scaled), capped at `sciLost ≤ sent − 1`; `state.scientists` is
floored at 1. No troops ride expeditions; no supplies are lost at resolution.

**What is stamped now:** the resolver stamps `zoneId` + `scientists` (the force sent) onto
the landing at the single writer every resolution path passes through
(`recordExpeditionLanding`, incl. the lost-ground and settle-isolation paths). Percentage
is a read, never a recompute: round(lost / sent × 100).

**ONE source, three readers** — new leaf `site/src/game/expedition-attrition.ts`
(`expeditionAttrition` / `expeditionAttritionSentence` / `expeditionReportBody`):
1. **The overview entry** — a compact line in the box (red when anyone was lost):
   "Attrition — 2 of 5 scientists lost · 40%" / "Attrition — none · the whole team came
   home" / legacy records (no stamp): count without a percentage. It supersedes the old
   standalone "{n} scientists lost" line, which was removed.
2. **The report mail** — NO expedition mail existed before this build (checked
   exhaustively; after-action mail covered raids/gleans/rallies/battles only).
   `recordExpeditionLanding` now sends ONE mail per landing (try/catch-wrapped — the
   record stands even if mail fails): subject "🚚 Expedition report — {label}", category
   `expedition` (new MailCategory + Mailbox meta, icon "march"), body from
   `expeditionReportBody` — outcome words + haul + the same attrition sentence.
3. **The Chronicle line** — the resolver appends the same sentence to its log message.
The three can never disagree; the unit tests bind them to each other and to the
`state.scientists` delta, never to a guessed total.

## The engine's parallel-run truth

The engine has NO per-site cap for the same colony. The gates are: total field slots
`maxConcurrentExpeditionsState` = 1 + deployed Logistics domains + (l4 tech ? 1) + tier
slot bonus (default 1 — the "team away" block is this slots refusal), and launchFn's
world-sites section seat (five parties per section across ALL players, claimed inside the
transaction; a full section refuses server-side and act() flashes it). If a slot is free,
a second run to the same site may stand — the button stands with it. Proven on glass:
after one commit launch (1/2 slots), the button still stood; a second press launched a
second parallel run and only then did the slots block appear. No cap invented.

## Gates

- **Typecheck EXACTLY 78, three ways** (this worktree, routeTree.gen.ts copied in):
  guard `bun run typecheck` → "78 diagnostics, 0 undefined identifiers, TYPECHECK-GUARD: OK"
  (per-code table identical to baseline) · direct `tsc -p tsconfig.typecheck.json` → 78 ·
  raw `tsc -p tsconfig.json` → 98, with every extra proven pre-existing: the ONLY touched
  file carrying any diagnostic is engine.ts (5: lines 215, 8089–8091), and my engine hunks
  sit at lines 302, 3594–3636, 4083–4121 — zero overlap; the other 93 sit in files never
  touched (tests, serve.ts, scripts, flow-check, war/*).
- **Targeted suites on the final tree: 134 pass / 0 fail** — expedition-attrition (6),
  expedition-landings (8), command-overview (6), command-overview-wiring (13, in
  src/components), i18n-completeness (18), mailbox + mailbox-saved + battle-report-mail,
  expedition-settle, expedition-bill, debrief.
- **Full suite: 6308 pass / 32 fail — ZERO NEW.** Set-diff (uniform prefix/duration strip)
  vs baseline ~/workspace/tools/logs/fails-9c2866a.txt: beyond the baseline, only the 5
  known extras (small-wires ×2, turret-slice-2 ×2, walkthrough ×1). 4 baseline names pass
  now (flake side). NOTE: the full-suite run BEFORE the locale fix caught 4 real i18n
  parity failures from my new en keys — fixed in 5afe212 (9 keys × 4 catalogues, honest
  translations), parity suite 18/18 since.

## Glass drive (412×915, frames read with my own eyes)

Rig: `site/flow-check/overview-commit-seed.mjs` + `overview-commit-drive.mjs`
(account ovrerun; serve-dist + tls-front on loopback, build stamp = HEAD).
**Run 7: 18/18 checks passed, 0 page exceptions.** Log:
`site/flow-check/shots-overview-commit/logs/drive-run7.log`; frames in the same folder.

- build-stamp / login / prologue — PASS
- **1-attrition-line** — the box reads "Attrition — 2 of 5 scientists lost · 40%" — PASS
- **1-commit-button** — "COMMIT 734 SUPPLIES", the 734 computed by the seed from
  `expeditionBill` on the same state — PASS (frame 01-landed-box.png, read: the red
  attrition line stands directly over the ember button inside the box)
- **2-hammer-single-launch** — 6 rapid taps → exactly 1 run out — PASS
- **2-exact-charge** — supplies 500003.9 → 499269.9; raw drop 733.98, accrual-corrected
  734.07 vs bill 734 (the colony's stores accrue on their own; the correction is measured
  in a quiet control window before the hammer; the charge is the verb's single atomic
  deduction) — PASS
- **2-run-stands-out** — OUT carries "Observatories of the Still Dark — 5 scientists ·
  back in 44m 19s" (the original team size, its own clock) — PASS
- **2-button-stands-parallel** — button stands at 1/2 slots — PASS
- **2-second-press-second-charge** — second press → 2 runs out, second charge 733.87
  corrected vs 734 — PASS
- **2-slots-block-after** — "All field teams are out (2/2 exploring). Deploy Logistics AI
  for more slots." — PASS (frame 02-after-commit.png, read: both runs OUT with clocks,
  the block in the landed box)
- **3-persists-no-double-charge** — after reload both runs stand, balance only grew by
  accrual — PASS
- **4-record-stamped / 4-mail-carries-attrition / 4-board-matches-record** — a due team
  landed in view through the real resolver: its record carries zoneId + scientists=2 +
  sciLost=0; exactly ONE expedition mail exists and its body carries "Attrition: none —
  all 2 scientists came home."; the board's line for that landing reads the same — PASS ×3
  (this leg also passed in runs 4–5; the with-losses agreement is proven by the unit legs
  that bind mail body, chronicle, and board line to the resolver's own numbers on a
  deterministic 50%-loss run — the glass loss case is the seeded fixture of leg 1, whose
  numbers the record, not the resolver, authored)
- **5-short-ledger** — "NEED 734 SUPPLIES / HAVE 11 / SHORT 723", arithmetic exact at
  read time (the seeded 10 grew +1 by accrual), no button — PASS
  (frame 04-short-ledger.png, read: the three ledger lines stand in the box)
- **5-nothing-launched** — 0 runs out on the short variant — PASS

### Rig lessons from runs 1–6 (kept, so the next crew doesn't re-pay them)
- Presence in the DOM is not standing on glass: the Great Hall (z-30) can mount BENEATH
  the Home Ground page (z-40); runs 4–5 "passed" board-open on presence while the player
  visibly stood on the ground, and the hammer taps went into the ground view. The drive
  now hit-tests (`elementFromPoint` at the element's own center) for every standing claim.
- Leaving the Home Ground takes its own road (NO DEATH-DODGE): "Step through the door"
  first, then Return — the Return arrow alone only summons the door guide.
- The research coach card stands over the Cradle scene's doors and eats their taps —
  logged to ~/workspace/field-log.md (2026-11-24 ~13:28 EST) with a suggested change.
- One VM restart (17:29) killed run 1 mid-build; logs now live in the workspace, not /tmp.

## Gaps, unprompted
- **Team-away block on glass: NOT REACHED as a standalone leg** — the slots-full face was
  proven on glass (2-slots-block-after, same eligibility refusal family), and the
  pad-wording refusals are covered by unit render legs; a dedicated glass frame of the
  slots block BEFORE any launch (colony seeded with a team already out) was not driven.
- **The with-losses MAIL on glass:** the due-phase landing rolled lossless in all three
  runs that reached it (sciLost 0 — the honest zero, proven in both surfaces). The
  with-losses mail/board/record agreement rests on the deterministic unit legs.
- **Retired/gone-target blocks:** unit-proven (hand-built siteEcology), not driven on glass.
- The Exploration surface itself is untouched, per scope.
