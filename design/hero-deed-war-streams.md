# Hero Deed War-Streams — Wiring Map (prepared Oct 12 2026, proactivity research)

## Why this exists
The hero earn engine shipped live in `2d518eb` (Oct 13 2026 UTC). Four deed
counters sit at zero for every player because no live source calls the
receiver yet:

- `hero_haul_10` "The Supplier" — 10 supply hauls delivered → unlocks keeper-mend
- `hero_shield_15` "Fifteen Shields" — 15 shield assists → unlocks chained-syllabus
- `hero_escort_10` "Ten Escorts" — 10 escorts / supply-lane protections
- `hero_purify_5` "Five Purifies" — 5 completed purifies

(Also zero-fed: `climaxWindows`, `historyFirsts` in the same interface.)

## The receiver is ready — do not redesign it
`site/src/game/hero-earn.ts` → `noteWarEvent(state, eventId, counts, now, opts?)`

- Folds `WarEventCounts { hauls, shieldAssists, escorts, purifies, climaxWindows, historyFirsts }`
  into `state.heroDeedProgress`, then runs deed evaluation.
- Idempotent on `eventId` (`state.heroEventIds`) — a re-delivered event folds
  nothing twice. Emitters MUST pass a stable unique eventId per real event
  (battle id, raid id, action request id).
- Only callers today are its own tests. Every emitter below is a one-call add.

## Emitter map (verified against code Oct 13 2026 UTC)

### 1. Purifies — READY to wire today
- Source: `discipline(state, spend, now)` in `site/src/game/engine.ts`
  (the Ashtar-style purity action: burns supplies, reduces `state.corruption`).
- It already notes a daily event (`noteDailyEvent(state, "cleanse_taint", now)`)
  at exactly the right spot — add beside it:
  `noteWarEvent(state, <request/action id>, { purifies: 1 }, now)` on success only
  (after the supplies check passes).
- Open choice: count 1 per `discipline()` call regardless of `spend`, or scale
  with spend/corruption actually cleansed? Catalog condition says "5 completed
  purifies" — per-call is the literal reading. Hans's call only if he cares;
  per-call is the safe default.

### 2. Hauls — READY to wire today
- Source: raid resolution in `site/src/game/raids.ts` — raids end in state
  `"done"` = "delivered: loot in the attacker's stores"; loot is split by
  `lootShare` and the hauler ship class exists precisely to carry loot home.
- Emit at the delivery transition (attacker side only, once per raid):
  `noteWarEvent(state, raidId, { hauls: 1 }, now)`.
- Open choice: does a haul count only when loot actually lands (supplies > 0
  delivered), or any completed return trip? Literal catalog reading is
  "supply hauls delivered" — require delivered loot > 0.

### 3. Shield assists — NEEDS a one-line definition before wiring
- Shield mechanics exist (Warden shield bar → armor → hull; shields regenerate
  if Wardens survive), but there is no discrete "shield assist" event anywhere
  in the war layer yet.
- Proposed definition (needs Hans's nod or the builder's doctrine call):
  one shield assist = a battle in which a Warden-bearing squad's shield absorbs
  damage that would otherwise have hit a covered non-Warden squad, counted
  once per squad per battle at battle resolution, folded through the existing
  battle-earn path with the battle id as eventId.

### 4. Escorts — NEEDS a one-line definition before wiring
- Catalog: "10 escorts / supply-lane protections." No escort event exists yet.
- Existing hooks it could ride: REAR-entry Warden escort (≥20% Warden escort
  rule) and supply-lane/hauler protection in raids.
- Proposed definition: one escort = a resolved raid/return or rear-entry drop
  where the required Warden escort was present and the escorted force arrived,
  counted once per operation at resolution.

## Build order when Hans says go
1. Purify emitter (one call in `discipline()`) + test.
2. Haul emitter (one call at raid delivery) + test.
3. Shield-assist and escort definitions → emit at battle/raid resolution
   through the same `noteWarEvent` / battle-earn path.
4. `climaxWindows` / `historyFirsts` stay zero-fed until their war-layer
   sources exist — out of scope here.

## Verification notes for this map
- Receiver signature, idempotency, and thresholds read directly from
  `hero-earn.ts` and `heroes-data.ts` on Oct 13 2026 UTC.
- `discipline()` purify body and `raids.ts` delivery state read directly.
- Shield/escort: absence of an emitter is the finding — no file in
  `site/src/game` emits a shield-assist or escort count today.
