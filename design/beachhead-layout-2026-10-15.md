# Layout Spec — The Beachhead, Built Out (Oct 15 2026)

> **Status: BUILD-READY layout.** Written against ground truth:
> `design/beachhead.md` (owner doctrine, Oct 13 2026 — canon, not
> relitigated here) and `design/beachhead-state-audit-2026-10-15.md`
> (code audit of the Phase 1 build). Where this layout touches a §8 open
> question in `beachhead.md`, it says so and flags the build slice that
> depends on the ruling. The owner's Oct 15 2026 orders driving this
> document: **"lay that bitch out… we need bunkers we can fill and test"**
> and **presence at arena scale — never "just a little flag."**

---

## 0. Ground truth — what exists, what is kept

The Phase 1 mechanics core is real and faithful; this layout keeps it
whole and builds the field, the place, and the presence around it.

**Kept as-is (verified in the audit):**

- The model: `site/src/game/war/beachheads.ts` — `generateBeachheadLayout`
  (deterministic FNV-1a hash layout, no `Math.random`), `drawForce`
  (real bodies out of the home roster, newest-first, tier-exact),
  `garrisonBunker` / `assaultBunker` / `relieveBunker`,
  `advanceBeachhead` (conversion ticking), `beachheadSummary`
  (per-sector weak-spot counts — computed today, not yet rendered).
- The order surface: `beachheadOrderFn` (`site/src/game/api.ts:3021-3068`),
  one validated server fn, verbs `garrison | assault | relieve`.
- The rules already ruled and built: presence = control (empty bunker is
  taken by walking in), dedicated garrisons, relief as the release,
  capture = conversion with a ~30 min provisional timer
  (`BEACHHEAD_CONFIG.conversionMs`), defender re-entry **PAUSES** the
  clock (PROVISIONAL — §8 Q3), deterministic assault seam (see §6,
  Slice 6 for its disposition).
- The camera: pan / pinch / wheel / keyboard over normalized coordinates
  (`BeachheadView.tsx`) — the coordinate contract survives every slice.

**The four deficits this layout exists to close (audit §6):**

1. **Not a place.** The wide view is a 440px card inside the Battles tab
   (`BattlesTab.tsx:1364-1372`); the WorldGlobe beachhead marker's inspect
   sheet action returns `null` (`WorldGlobe.tsx:4224-4229`) — a dead end.
2. **Presence is a 6–30px colored square** (~11px at fit zoom,
   `BeachheadView.tsx:197`), identity by color only. The exact thing the
   owner banned.
3. **The live field is the floor, not the target:** 50 bunkers / 2 sectors;
   `designTargetBunkers: 1000` is dead config, referenced nowhere.
4. **No shared field:** `state.beachheads` lives inside one colony's
   `GameState` (`types.ts:495`); no cross-player sync path exists in the
   audited code (audit: COULD NOT DETERMINE any path outside it). Also:
   `ControllerRef` carries `{ colonyId, colonyName, worldId }` and nothing
   else — no alliance, hero, title, or radiance to render.

---

## 1. Field generation — the mile of shore

### 1.1 One field, full size, from the start

A beachhead instance is generated **at full design size** — the generator
already scales by formula, so this is config, not a rewrite:

- **Bunkers per beachhead: 1,000** (`BEACHHEAD_CONFIG.designTargetBunkers`
  becomes the live default for instance generation; `firstStripBunkers:
  50` remains the *opening* — see §1.3).
- **Sectors: 40 sectors × 25 bunkers** (`sectorSize: 25` kept). Sectors
  are the reading unit of the wide view and the addressing unit of orders
  ("reinforce Sector 12"), so they need **names, not numbers**:
  `beachhead-names.ts` already names beachheads (`freshSiteName`); extend
  it with a sector-name table (phonetic/coastal vocabulary, deterministic
  by index) so a sector is "Sector 12 — Gullwatch" everywhere it appears.
- **Depth: 3 rows kept** — shore / mid / rear at 50/30/20 share
  (`depthRows`, `depthShare`, `beachheads.ts` config). This is the §8 Q9
  geometry *seam*: the row structure is data. If Hans rules echelons or
  strongpoint chains later, the generator's shape changes, not its
  contract (normalized x 0..1 along the front, y 0 shore → 1 rear).
  Bunker spacing already lives inside siege-AoE thinking distance
  (design §3.3: falloff radii to 20m+); no spacing change is specified
  here — siege-vs-bunker is §8 Q5, unruled, untouched.

### 1.2 Seeding — per instance, by role

The generator is deterministic from the beachhead id
(`hash01(\`${beachheadId}:${n}:…\`)`, `beachheads.ts`), so **every client
and the server agree on the identical field from the id alone.** Instance
ids are the seed key:

| Instance | Id shape | Seeded by | Purpose |
|---|---|---|---|
| Proving Shore (per colony) | `bh-1` (as today) | `engine.ensureBeachheads` | The rehearsal field (§5). Chorus pickets + strongpoint on the first strip; rest empty. |
| World defense front (per world) | `bh-<worldId>-home` | World creation / first need | The front invaders land on. Chorus-held until players garrison it (§1.4). |
| Invasion front (per landing) | `bh-<worldId>-<seq>` | A cross-server landing event | The attacker's beachhead on the defender's world; multiple may exist (§8 Q10 — no cap is built until ruled). |

**Per world-pair note:** an invasion front's id encodes the *defending*
world (the ground truth lives there); the attacking worlds are identified
per-bunker by `ControllerRef.worldId` — the §5 threat model already in
the data. Three planets' troops on one field needs no schema change.

### 1.3 The opening — sectors open in rings

A fresh 1,000-bunker field with a young world's population would be a
ghost map. Canon resolves this without shrinking the field (§3.2 of the
design: most of the thousand standing empty *is* the design — open doors
both sides race for):

- The field **exists whole** on the map from day one — the full mile is
  visible, pannable, readable. That is the Wide Picture.
- **Garrisoning opens in rings:** Ring 1 = the first strip (sectors 1–2,
  50 bunkers — today's live field, exactly). Further sectors become
  garrisonable as the instance's war escalates: a sector unlocks when an
  adjacent sector holds a garrison, or when an invasion event opens the
  front. Implementation: a per-sector `open: boolean` on
  `BeachheadSector`, stamped by the seeding/escalation path; the
  `garrison` verb refuses closed sectors out loud ("Sector not yet open —
  the front hasn't reached it"). Unlock logic is config + a state flag,
  not a mechanic.
- Population math (§8 Q8) is **not** resolved by this layout and does not
  block it: garrisons are squad-forces, not single players — one commander
  already holds several bunkers with drawn forces, and empty doors are
  canon, not failure.

### 1.4 Who holds the field before players do

A defense front nobody has garrisoned yet is Chorus ground, per design
§6: seeded garrisons use the Chorus grade vocabulary (G3 Bulwark default
composition, `BEACHHEAD_CONFIG.seedChorusGarrison` — bulwark 6 / longeye
3 / thunder 2 / warden 2, T1). Seeding pattern on a full field: pickets
every 5th bunker + one contiguous strongpoint block per 10 sectors on
the opening rings; **deeper rings stand empty** — the Chorus holds like a
survivor, not a wallpaper. Grade-to-sector mapping beyond G3 default is
§6 design work, flagged, not blocking.

### 1.5 State size note (engineering, not a blocker)

1,000 bunker records ride in state. The canvas already culls off-screen
bunkers in paint (`BeachheadView.tsx:201`). Two rules for the slices
below: (a) the summary strip and sector reads must come from
`beachheadSummary` (one pass), never per-bunker client scans in render;
(b) Slice 5 (shared state) must evaluate shipping per-sector projections
to viewers instead of the full field. Neither changes the model.

---

## 2. Garrison flow — filling a bunker, exactly

### 2.1 The door

All garrison work happens on the beachhead's **own full-screen page**
(Slice 1) — reached from the nav (its own tab, the CircuitPage
precedent), from the WorldGlobe beachhead marker's inspect sheet (wired
at last), and from the Battles tab, which keeps a compact summary door
(held / empty / converting counts + Enter) instead of the embedded card.

### 2.2 The flow, tap by tap

1. On the page, the commander pans/zooms the front (§4) and taps a
   bunker. The bunker panel opens (today's panel, promoted): position
   (named sector + depth), state (§2.3), holder identity (§4.3), and the
   troop picker — per-type counts against the **home roster's real
   availability** (`rosterByType(state.troops.home.roster)`, as today).
2. The offered verbs are exactly the model's ruled cases, labeled in the
   fiction's verbs (today's labels kept): **Garrison** (empty),
   **Reinforce** (own garrison / own conversion crew), **Re-enter**
   (own converting bunker, defender), **Assault** (held by another /
   contested crew), **Relieve** (own held bunker). Refusals come back
   out loud with the model's reason — the verbs already return plain
   error strings; the page surfaces them as receipts (Click Law).
3. Confirming draws **real bodies** via `drawForce` — newest-first,
   tier-exact, double-spend-proof against battle commitments
   (`availableWeight`). There is no teleport fiction to add: troops
   committed to a beachhead are *there*; the order is the movement.
4. The panel stays pinned to the selected bunker; the canvas updates in
   place. Exit is the page's close (Exit Law — `onClose` returns to the
   colony view, CircuitPage pattern), and the panel has its own 44px ✕
   (already built).

### 2.3 What each bunker state shows

| State | Model source | Panel says | Canvas (§4) |
|---|---|---|---|
| **Empty** (never claimed) | no garrison, no conversion, no controller | "Empty. Whoever moves troops in, holds it." | Hollow hardpoint |
| **Claimed, empty** | controller set, no bodies | "Claimed by {name} — but nobody's home. An open door." | Hollow, owner's tint |
| **Held — yours** | garrison, owner = viewer | Holder + full composition + power; Reinforce / Relieve offered | Your standard, full presence |
| **Held — other** | garrison, owner ≠ viewer | Holder identity (§4.3) + composition + power; Assault offered | Their standard, full presence |
| **Held — Chorus** | garrison owner `chorus` | "The Chorus" + composition; Assault offered | Chorus standard (rose) |
| **Converting** | conversion, no defenderForce | Taker + defender named, progress %, ETA, "goes solid at {time}" | Split standard + progress ring (§4) |
| **Contested** | conversion + defenderForce | Both forces named; "clock PAUSED — defender back inside" | Split standard, ring frozen |

### 2.4 Dedication, rotation, unload — the honest ledger

- **Dedication is physical** (kept): garrisoned troops leave the home
  roster and are gone until released. The panel and the Troops module
  must both show them as committed — `roster-commit.ts` already tracks
  beachhead commitment; the Troops view wording names the beachhead and
  bunker so a commander can find his own men (follow-up polish, Slice 2).
- **Rotation = relief** (kept, §8 Q7 seam): a fresh drawn force swaps in,
  the old garrison's *same bodies* march home (`returnForce`). Relief is
  the rotation mechanism; there is no schedule system and none is
  specified.
- **Unload / voluntary emptying: NOT POSSIBLE today and NOT specified
  here.** Relief requires ≥1 fresh troop, so an owner cannot open their
  own door (audit §4). Free recall is §8 Q7 — **unruled**. This layout
  deliberately does not invent it; Slice ordering (§6) keeps every slice
  shippable without it. If Hans rules a recall (cost/timer), it lands as
  one more verb beside `relieveBunker` — the seam is clean.
- **Capacity: uncapped** (§8 Q1 — unruled). No slice enforces a cap. If
  ruled, it is one validation in `drawForce`'s callers + panel maxes.

---

## 3. Capture & conversion — the clock is the fight

Everything in this section is **already built to the provisional letter**
(audit §4); the layout's job is to make it *legible and testable*, and to
keep the open ruling visible as a seam, not bury it.

### 3.1 The model (as built, kept)

1. A won assault destroys the garrison as a force; the winner's
   survivors become the conversion **crew**; control flips on the map
   immediately; the bunker is **not solid**.
2. `ConversionState` runs: `progressMs` accumulates only while no
   defender force is inside; `durationMs` is stamped at start from
   `BEACHHEAD_CONFIG.conversionMs` (**30 min, PROVISIONAL — tune in
   play**, design §4A).
3. **Defender re-entry PAUSES the clock** — progress kept, clock frozen
   while defender bodies are inside (**PROVISIONAL** — §8 Q3; the model
   header records the flip to reset as a one-line change when ruled).
   Partial defender restocking neither adds nor subtracts progress
   (built behavior; the Q3 sub-question, flagged unruled in §6).
4. The defender can end a conversion outright by assaulting the crew
   (retake): conversion cancels, survivors re-garrison.
5. At `progressMs ≥ durationMs` the bunker **goes solid**: crew becomes
   garrison, a `solid` event lands in the colony log
   (`advanceBeachheads`, `engine.ts`) — whether or not anyone is
   watching (multitask doctrine).

### 3.2 What each side sees while it runs

- **Taker:** the bunker in their color at reduced alpha with the
  progress ring (§4.4), a live entry in the page's **Conversions strip**
  (today's converting list, kept and promoted to the page): bunker,
  sector, % complete, ETA, and — the moment it happens — **CONTESTED:
  defender back inside, clock paused**, with the **Clear the re-entry**
  verb one tap away.
- **Defender:** the same bunker flagged as *theirs being taken*: the
  Conversions strip shows it to the defender too (today it lists all
  conversions on the field; keep), progress draining against them, with
  **Re-enter** and **Retake** one tap away. The clock running against
  the attacker must *feel* like the defender's weapon: the strip copy
  says so ("Every minute he works, is a minute you can take back").
- **Third parties / other worlds:** the bunker reads **converting** —
  both names shown in the panel (taker converting *from* defender).
  No third party may interfere: the model's refusal ("the fight for it
  is between its taker and its defender") is kept verbatim.
- **On solid:** log event for both colonies (taker's triumph, defender's
  loss — the defender's log line is a Slice 3 addition; today only the
  advancing state's log receives it, which Slice 5's shared state makes
  moot).

### 3.3 Tuning hooks

- Duration stays one config line; the layout adds ONE more config value,
  `rehearsalConversionMs` (§5), applied **only** to the Proving Shore
  instance — the live-front duration is never shortened by the rehearsal
  lever.
- No other conversion tuning is specified. Q3's pause-vs-reset stays
  PROVISIONAL-PAUSE in every slice below.

---

## 4. Presence rendering — arena scale, or it isn't presence

The owner's ruling (Oct 15 2026): a player's presence on the beachhead
renders **BIG, lit, carrying their radiance/standing — never "just a
little flag."** Everybody on the front must be able to see it. The
codebase already speaks this language in one place: on the WorldGlobe,
the arena is drawn as **a full stadium sprite, not a dot-icon**
(`WorldGlobe.tsx`, WS-A note) — a *structure*, readable at globe scale.
That is the scale precedent. This section specifies the beachhead
equivalent in concrete, buildable terms.

### 4.1 The data first — `ControllerRef` grows a face

Rendering cannot invent what the model doesn't carry. `ControllerRef`
(`beachheads.ts`) gains display fields, **all stamped server-side** in
`beachheadOrderFn` from the actor's real state (never client-supplied —
the fn already builds the actor from the caller's colony):

```ts
export interface ControllerRef {
  colonyId: string;
  colonyName: string;
  worldId: string;
  // — presence fields (Oct 15 layout), stamped at order time —
  allianceId?: string | null;     // from war/alliances.ts membership
  allianceName?: string | null;
  allianceBanner?: string | null; // Alliance.banner (color/emblem key)
  heroId?: string | null;         // hero leading the force, if one is committed (heroes-data.ts)
  title?: string | null;          // earned title / Chronicle standing line
  radianceTier?: number;          // 0..3 — Gilt Chronicle radiance (Oct 15 design)
  standardId?: string | null;     // equipped banner/standard cosmetic (paid-permanent)
}
```

- Sources: alliance from `game/war/alliances.ts` (`Alliance { id, name,
  banner, … }`, member lookup by colony); hero from the committed
  force's hero assignment (heroes-data.ts defs, portraits at
  `/art/heroes/hero-<id>.webp`); radiance/standard from the Oct 15 Gilt
  Chronicle design (sets & radiance) — **until that system lands, the
  fields default `null`/`0` and rendering degrades gracefully to
  name + alliance banner color** (§4.5). The beachhead must not block on
  the Chronicle, and the Chronicle must find its hooks waiting.
- Snapshot semantics: presence fields are stamped when bodies are
  committed (garrison / crew / defenderForce creation) — a force flies
  the banner it marched under. Reinforcement re-stamps. This is display
  data only; `sameController` identity stays `(colonyId, worldId)`.

### 4.2 The three zoom bands

The camera already spans fit → 14× (`BeachheadView.tsx`). Presence is
specified per band. Reference frame for pixel figures: a full-screen
page canvas ≈1200×800 CSS px (desktop) — on smaller screens the *ratios*
hold; minimums are in CSS px and are floors, not targets.

**BAND 1 — THE FRONT (fit → 2×). The at-a-glance read. This is where the
ruling lives or dies.**

- Every bunker keeps a hardpoint glyph, floor raised: **≥14px** at fit
  (from ~11px), hollow when empty.
- **Sector standards:** in each sector, each side holding ≥1 bunker
  raises a **standard** at its strongest held bunker (highest
  `forcePower`): a rendered structure — banner pole, flying banner in
  the holder's color/alliance banner, glow base — **56–88px tall** at
  fit, i.e. 5–8× the bunker glyph and the same visual family as the
  globe's arena stadium sprite. A sector with a standard reads, from
  across the whole mile, as *somebody's ground*.
- **Radiance halo:** a radial glow under/around each standard (and, at
  higher bands, each held bunker) whose radius and intensity scale with
  `radianceTier` (0 = none; 3 = a halo ~2.5× the standard's footprint,
  visibly the brightest thing on the front). Radiance is *light*, per
  the owner's 2D Plus doctrine — it must read in a screenshot, muted or
  not (visual channel complete alone, Click Law's dual-channel rule).
- **Nameplates at Band 1:** only standard-bearers get one — colony name
  (11–12px, high-contrast plate) under the standard; the viewer's own
  standards are always plated. Everyone else's identity is one zoom or
  one tap away — the front stays readable, not a label soup.
- **Sector read strip:** under the canvas, the per-sector summary the
  model already computes (`beachheadSummary.sectors`: held / empty /
  converting per sector) renders as a row of sector cells, tinted by
  dominant holder, converting cells pulsing. A commander reads the
  mile's weak spots from the strip without panning at all (§8 Q11 —
  this closes its "strength invisible at fit" half, with §4.3's pips).

**BAND 2 — THE SECTOR (2–6×). Identity for every holder.**

- Every held bunker flies its **standard** (24–40px), not just sector
  leaders; nameplate (colony name + alliance short name if any) under
  every non-empty bunker; the viewer's own bunkers get a persistent
  "YOU" tag in the plate.
- **Strength pips:** garrison strength becomes visible as a pip row /
  bar under the glyph scaled by `forceCount` bands (today's headcount
  number appears ≥16px glyph — keep it, and add the pips so relative
  strength reads without numerals).
- Converting bunkers: split standard (taker/defender banners) + the
  progress ring, ring thickness up (3px), frozen ring visibly *dimmed*
  while paused.

**BAND 3 — THE POSITION (6–14×). The ground itself.**

- Bunkers render as structures (32–48px hardpoint with depth-row
  dressing: shore positions get the surf line, rear positions the
  treeline tint — paint dressing only), full headcount, composition on
  the selected bunker in the panel (as today).
- Hero presence: if `heroId` is set, the hero's portrait medallion
  (28px round, from `/art/heroes/`) sits on the standard — a hero
  holding ground is *seen* holding it.

### 4.3 Identity rules (all bands)

- **Color is demoted from identity to allegiance:** viewer = emerald,
  Chorus = rose — kept. **Other players stop sharing one amber**: a
  holder's color derives deterministically from their alliance banner
  (or, unaffiliated, a hash of `colonyId` over a curated palette) — two
  enemy alliances on one front must never wear the same color. Amber
  remains only as the "unaffiliated other" default.
- **Weak-spot reading is the point:** empty = hollow and dark;
  thin-held (low power) = standard at low height + sparse pips; the eye
  should find the soft sector the way it finds a gap in a line —
  because the standard heights make strength *topography*.
- Equal access is untouched: the render is identical for every viewer
  except the mine/other color assignment and YOU tags. No rank gating,
  ever (§1 of the design, locked).

### 4.4 Conversion rendering

The progress ring stays (it is the one presence element the Phase 1
build got right), promoted: ring rides the *standard*, not the glyph;
contested state splits the standard's banner (half taker, half defender
— the canvas already splits contested fills; keep the language) and
stops the ring's sweep animation dead, so PAUSED is visible, not just
written.

### 4.5 Degradation & the flag ban

- With no Chronicle data (radiance 0, no standard cosmetic), presence
  still renders at full size in banner color: **size is not a cosmetic
  reward.** Cosmetics add light and ornament; they never buy legibility.
- The literal ban, for the builder: **no presence mark on the beachhead
  canvas may be a lone flag/banner icon under 24px at its band's working
  zoom.** If it reads as a map pin, it fails review.

---

## 5. Testability — fill it and rehearse before it matters

Nobody can reach a live invasion front yet (colonies are young; the
cross-server landing does not exist), and the owner wants the system
*filled and tested now*. The design already contains the rehearsal
field — this section names it and arms it.

### 5.1 The Proving Shore (the rehearsal field)

The per-colony seeded instance (`bh-1`, `ensureBeachheads`) is reframed
in UI copy as **the Proving Shore — your rehearsal front**: a real
beachhead under the real rules against the seeded Chorus (18 held
bunkers: pickets + the #30–39 strongpoint; 32 empty doors). Everything a
player does there is the real verbs against the real model — no fake
troops, no sandbox fork. What is rehearsal-only is *framing and one
clock*:

- The page header names it a rehearsal front until a live front exists
  for the player (copy change only).
- **`rehearsalConversionMs` (PROVISIONAL test lever, default 60_000):**
  conversions on the Proving Shore stamp `durationMs` from this value,
  so one player can run the full cycle — take, convert, watch the ring,
  re-enter (as defender against his own… — no: re-entry needs the
  *defender's* bodies; on the Proving Shore the Chorus is the defender
  and does not yet drive re-entry (model header: the verb exists, the
  Chorus doesn't drive it). **The solo-testable loop is therefore:
  garrison → reinforce → assault a picket → conversion starts → clock
  runs → goes solid at rehearsal speed → relieve.** The pause half of
  the cycle needs two actors — see §5.2. The lever never touches live
  fronts (§3.3).
- The tutorial act that already exists (`tutorial/acts.ts:504`,
  "Beachheads — the wide war (a first look)") gains the hands-on steps
  once Slice 1 lands: garrison an empty door, assault the picket,
  watch a conversion go solid. Purpose-first copy already written
  there; steps hang on the page's testids.

### 5.2 Two-actor rehearsal (the pause test)

Pause-on-re-entry cannot be solo-tested against the Chorus. Until
Slice 5 (shared state), the honest route is the one the arena used:
**two accounts on the test server**, both seeded with Proving Shores —
noted as a MANUAL flow-check item, not automated, and the reason is
architectural (per-state fields), not effort. After Slice 5, the same
drill runs on a shared world front by two colonies of the same world
(defender + taker), and the flow crew automates it.

### 5.3 What the flow-check crew verifies (new journey, `site/flow-check/run.mjs`)

Deterministic layout = stable screenshots; existing testids
(`beachhead-view`, `beachhead-bunker-panel`) carry over; the page adds
`data-testid="beachhead-page"`. Crew steps, all on the test world:

1. Globe → beachhead marker → inspect sheet → **Enter** lands on the
   beachhead page (the dead-end test: fails today, passes Slice 1).
2. Nav tab → beachhead page renders full-screen; Exit returns to colony.
3. Garrison an empty bunker with the test roster → bunker reads HELD,
   home roster count drops by the drawn bodies (dedication proof).
4. Reinforce it → count rises. Relieve it → old bodies back in the home
   roster count.
5. Assault a Chorus picket with a superior force → conversion starts,
   ring + Conversions strip entry appear; wait out
   `rehearsalConversionMs` → SOLID log line + garrison present.
6. Assault a Chorus strongpoint bunker with a weak force → repelled,
   survivors home, note in log.
7. Presence read (Slice 4): at fit zoom, screenshot — standards visible
   for Chorus sectors and the player's held sector; sector strip matches
   `beachheadSummary` counts.
8. Refusal out loud: garrison a held Chorus bunker → refusal text shown
   (no silent failure).

Items 1–6 are today's systems + Slice 1/2; item 7 gates on Slice 4;
the two-actor pause drill (§5.2) stays MANUAL until Slice 5.

---

## 6. Build slices — ordered, independently shippable

Order logic: place first (nothing else can be *seen* without it), field
second (the owner fills bunkers on it), presence data before presence
rendering, test arming with the field, shared state as its own risk,
battle wiring last and explicitly gated on rulings. **Every slice pours
to TEST under the standing order; production needs the owner's fresh
word, as always.**

### Slice 1 — A place of its own (navigation & page)

- **What:** `BeachheadPage` — a full-screen page (CircuitPage pattern:
  full-stage skin scene, business behind the door, `onClose` → colony)
  hosting the wide view; a `beachhead` nav tab in `routes/play.tsx`;
  `WorldGlobe` gains `onEnterBeachhead` mirroring `onEnterArena`
  (`play.tsx:875` pattern) and the beachhead inspect sheet's action row
  returns the Enter button instead of `null`; `BattlesTab` replaces the
  embedded `<BeachheadView>` card with a compact summary door (counts +
  Enter). `BeachheadView`'s canvas/panel move into the page largely
  as-is (canvas height: full stage, not 440px).
- **Files:** `site/src/components/BeachheadPage.tsx` (new),
  `site/src/components/BeachheadView.tsx` (adapted),
  `site/src/components/BattlesTab.tsx`, `site/src/components/WorldGlobe.tsx`,
  `site/src/routes/play.tsx`, i18n strings.
- **§8 dependencies: NONE.** Pure architecture (owner's one-module-one-
  page rule). **Unblocks:** everything below; closes audit gap 3 and
  flow-check step 1–2.

### Slice 2 — The full field (generation & sector identity)

- **What:** instance generation defaults to 1,000 bunkers / 40 sectors
  (`designTargetBunkers` becomes live); sector naming via
  `beachhead-names.ts`; sector `open` rings (§1.3) with the garrison
  verb's out-loud refusal on closed sectors; Chorus seeding per §1.4;
  Troops-module wording for beachhead-committed bodies.
- **Files:** `site/src/game/war/beachheads.ts` (config + generator +
  seed), `site/src/game/war/beachhead-names.ts`,
  `site/src/game/engine.ts` (`ensureBeachheads`),
  `site/src/game/war/beachheads.test.ts` (scale + ring tests),
  `site/src/components/TroopsTab.tsx` (commitment wording).
- **§8 dependencies:** Q9 geometry — **uses the standing seam** (3-row
  formula) and is flagged as such; Q8 population — **not blocking** (open
  doors are canon; §1.3). State-size rule §1.5 applies.

### Slice 3 — Presence data (ControllerRef grows a face)

- **What:** §4.1's fields; server-side stamping in `beachheadOrderFn`
  (alliance lookup, hero, Chronicle defaults); defender-side solid/loss
  log lines where the state allows; `beachheads.test.ts` coverage for
  stamping + snapshot semantics.
- **Files:** `site/src/game/war/beachheads.ts`,
  `site/src/game/api.ts` (`beachheadOrderFn`), read-only use of
  `site/src/game/war/alliances.ts`, `site/src/game/heroes-data.ts`.
- **§8 dependencies: NONE.** (Radiance *values* await the Gilt Chronicle
  system; the fields and defaults ship now so rendering never blocks.)

### Slice 4 — Presence rendering (arena scale)

- **What:** §4 entire: sector standards + radiance halos + nameplates by
  band, per-holder colors, strength pips, sector read strip (from
  `beachheadSummary`), conversion ring promoted onto the standard,
  hero medallions at Band 3. The flag ban (§4.5) is the review gate.
- **Files:** `site/src/components/BeachheadView.tsx` (painter rework —
  the file's camera/picking/orders stay), i18n for strip labels.
- **§8 dependencies:** Q11 — this slice *is* the Q11 answer for control
  state + strength; it presents the built answer for the owner's
  verdict rather than waiting on a ruling, because the Oct 15 ruling
  (arena scale) supersedes the open question's "how big" half.

### Slice 5 — The shared field (cross-player beachhead state) ⚠ RISKIEST

- **What:** ESTABLISH the shared beachhead: a world-level beachhead
  record (keyed by defending world + instance id) that all colonies on
  the relevant worlds read and order against, replacing per-state copies
  for live fronts. The Proving Shore stays per-state (it is a rehearsal
  by design). Orders become validated writes against the shared record;
  conversion advance runs on the shared record's clock; viewers receive
  the field (per-sector projections per §1.5) as state, not by owning it.
- **Files (expected, spike confirms):** `site/src/game/war/beachheads.ts`
  (state extraction), `site/src/game/api.ts` (order fn retargeted;
  read path), `site/src/game/engine.ts` (per-state seeding narrows to
  the Proving Shore), `site/src/game/types.ts` (projection type),
  persistence layer beside the account-save store the api already uses.
- **§8 dependencies:** Q10 (simultaneous fronts) is *shaped* here (the
  keying supports many fronts; any cap remains unbuilt until ruled).
- **⚠ FLAG — the riskiest unknown in this layout.** The audit found NO
  existing cross-player sync path (COULD NOT DETERMINE outside the
  audited files; none inside them). Concurrency (two commanders ordering
  on the same bunker in the same tick), persistence shape, and read
  fan-out are undesigned territory. **This slice starts with a spike**
  (one shared instance, two test accounts, order contention) and a
  short design note back to the owner before full build. Nothing else
  in this layout depends on it; everything multiplayer-true waits on it.

### Slice 6 — Assault → real Battle — DEFERRED, seam named

- **Disposition: EXPLICITLY DEFERRED.** Today `assaultBunker` resolves
  by deterministic strength comparison (`forcePower` +
  `BATTLES_CONFIG` casualty curve) — the module header names it a SEAM
  toward real Battle entities (`site/src/game/war/battle-engine.ts`),
  and the seam is *kept and labeled*, not silently extended.
- **Why deferred:** wiring assaults into real Battles drags in §8 Q4
  (HOLD fire behavior), Q5 (siege vs bunkers), and Q6 (bunkers vs the
  breach rule) — all unruled — plus the battle-window pinning doctrine
  (windows keyed by battle id, dumped at battle end) and exit-anytime
  auto-finish, which an assault-as-Battle must obey. Building it
  pre-ruling would invent doctrine.
- **When unblocked:** the slice is: assault from the wide view spawns a
  real Battle (attacker force vs garrison) under the standard battle
  laws; battle outcome feeds the existing conversion start (win) or
  survivor return (loss) — the conversion machinery below the seam does
  not change.
- **Files (future):** `site/src/game/war/beachheads.ts`
  (`assaultBunker` seam), `site/src/game/api.ts`, battle layer.

### Slice 7 — Rehearsal arming (test levers & the crew journey)

- **What:** `rehearsalConversionMs` config + Proving Shore stamping;
  Proving Shore framing copy; tutorial hands-on steps
  (`tutorial/acts.ts` beachheads act); the flow-check journey of §5.3
  (steps 1–6, 8) in `site/flow-check/run.mjs` + step 7 once Slice 4
  lands.
- **Files:** `site/src/game/war/beachheads.ts` (config/stamp),
  `site/src/game/engine.ts` (seed stamp), `site/src/components/
  BeachheadPage.tsx` (framing), `site/src/game/tutorial/acts.ts`,
  `site/flow-check/run.mjs`, `design/flow-checklist.md`.
- **§8 dependencies: NONE.** Can ship any time after Slice 1; steps
  land beside Slices 2 and 4 as they arrive.

### Slice dependency map

```
1 (place) ──► 2 (field) ──► 4 (rendering) ──► 7 (rehearsal, full)
   │            │               ▲
   └────► 3 (presence data) ────┘
   └────► 7 (rehearsal, core)   5 (shared field — spike first, parallel-safe)
                                6 (battle wiring — DEFERRED on §8 Q4/Q5/Q6)
```

Slices 1–4 and 7 are buildable today against standing rulings. Slice 5
is buildable after its spike. Slice 6 waits on the owner.

---

## 7. What this layout deliberately does NOT do

- It does not rule §8 Q1 (capacity), Q2 (buildable positions), Q4–Q6
  (combat interactions), Q7 (free recall), Q10 (front cap), Q12
  (beachhead ↔ FOB win/loss — the two systems remain separate, as
  built, until Hans rules), or Q13 beyond what the build already does
  (attackers garrison what they take). Where the build had to stand
  somewhere, it stands on the existing provisional seams and labels
  them.
- It does not change conversion duration, pause behavior, or the
  assault seam's math.
- It does not design the Chorus's re-entry AI (§6 of the design):
  defender re-entry is a legal verb for any defender; the Chorus
  driving it is AI work under the Chorus doctrine, separate from this
  layout.

*Sources: design/beachhead.md (canon, Oct 13 2026);
design/beachhead-state-audit-2026-10-15.md (ground truth);
site/src/game/war/beachheads.ts; site/src/components/BeachheadView.tsx;
site/src/game/api.ts (beachheadOrderFn); site/src/game/engine.ts
(ensure/advance); site/src/components/WorldGlobe.tsx + game/globe-layers.ts
(marker, arena-sprite precedent); site/src/routes/play.tsx (tab/page
precedents — CircuitPage, onEnterArena); owner's rulings of Oct 15 2026
(arena-scale presence; fill-and-test order; Gilt Chronicle radiance).*
