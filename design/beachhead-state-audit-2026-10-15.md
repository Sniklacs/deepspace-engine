# Beachhead — State Audit (2026-10-15)

**Scope:** read-only code audit of the beachhead system as built (Phase 1,
`site/src/game/war/beachheads.ts` + `site/src/components/BeachheadView.tsx`
and their wiring), measured against the owner's design in
`design/beachhead.md` and his Oct 15 2026 ruling: *a player's presence on the
beachhead must render BIG — arena-scale, visible to everyone — not "just a
little flag," with cosmetic radiance/standing readable across the wide view.*
No code was changed. Every claim below is cited to file + line; items that
could not be settled from code are marked **COULD NOT DETERMINE**.

Headline verdict: **the mechanics core is real and largely faithful to the
spec (presence = control, conversion, relief, pause-on-re-entry). The
PRESENTATION is the opposite of the owner's ruling: player presence on the
wide view is a rounded square between 6px and 30px, colored but nameless,
inside a 440px-tall card stacked in the Battles tab. Nothing about it is
big, arena-like, or visible "to everyone" at a glance.**

---

## 1. Surfaces — what exists and how a player reaches it

**Verified in code:**

- **The wide view is one React component, not a page/route:**
  `site/src/components/BeachheadView.tsx` (562 lines). There is no beachhead
  route in `site/src/routes/`; the component is mounted inside the Battles
  tab on the play route: `site/src/routes/play.tsx:884` renders
  `BattlesTab`, and `site/src/components/BattlesTab.tsx:1364-1372` renders
  `<BeachheadView … />` — only when `(state.beachheads ?? []).length > 0`,
  stacked in the tab's column below `AlliancePanel` and above
  `ActiveBattles`. It is a bordered card (`rounded-xl border … p-4`,
  BeachheadView.tsx:364) in a scrolling tab, not a full-screen stage.
- **The live game seeds exactly ONE beachhead per colony state:**
  `engine.ts:1000-1012` (`ensureBeachheads`) pushes a single
  `seedFirstStripBeachhead({ id: "bh-1", … })` when a founded colony's state
  first lacks the field. The view does contain a beachhead picker
  (BeachheadView.tsx:385-398) that would appear if more than one existed —
  nothing in the audited code ever creates a second one.
- **Orders surface:** one server function, `beachheadOrderFn`
  (`site/src/game/api.ts:3021-3068`), verbs `garrison | assault | relieve`,
  validated, drawing real troops from the caller's home roster.
- **Conversion ticking:** `engine.ts:1029-1037` (`advanceBeachheads`) runs
  on the engine's lazy advance; "gone SOLID" events land in the colony log.
- **The world globe has a beachhead MARKER, but it is a dead end:**
  `site/src/game/globe-layers.ts:632-651` places one fixed beachhead site
  (open geography, known to all, default-on layer, amber `#fbbf24`). Its
  inspect sheet shows two stats ("Beachhead: Open ground", "Known to:
  Everyone") and its action row **explicitly returns null** —
  `site/src/components/WorldGlobe.tsx:4224-4229`: *"INTEL ONLY: invasion
  planning lives in the raid/war flows once a cross-server invasion exists;
  the beachhead sheet is the marker's story, not a launcher."* Tapping the
  globe's beachhead banner does **not** take the player to the wide view.
  The only door to the wide view is scrolling the Battles tab.
- The globe marker glyph itself is drawn by the generic site-icon painter
  as — literally — **a banner on a pole** (`WorldGlobe.tsx:574-590`,
  `case "beachhead": // banner on a pole — the open invasion mark`). (Exact
  on-screen pixel size of the globe glyph: **COULD NOT DETERMINE** — the
  painter is parameterized by the site-render path.)

## 2. The wide view — how presence is actually drawn

**Verified in code** (all in `BeachheadView.tsx`, canvas 2D):

- **What is drawn:** a gradient ground strip (inland → shore → water,
  L161-169), alternating sector bands with 11px uppercase sector labels
  (L172-189), a "THE SHORE — LANDING STRIP" caption (L190-194), and the
  bunkers. **Colonies are not drawn at all. Forward bases are not drawn.
  Troop units are not drawn.** The only marks of any player's presence on
  the canvas are the bunker glyphs themselves.
- **The bunker glyph is a small rounded square.** Its size is computed at
  BeachheadView.tsx:197:

  ```ts
  const size = Math.min(30, Math.max(6, cam.scale * 0.011));
  ```

  i.e. **30px maximum, 6px minimum**. At the default fit-whole-front zoom
  (`cam.scale = W * 0.98`, L146) on a ~1000px-wide canvas, bunkers render
  at **≈11px**. Painted as a `roundRect` (L207): filled in the owner's
  color when held (alpha 0.9), hollow outline when empty, half-width split
  fill when contested (L217-225), plus a 2px progress ring while
  converting (L226-234) and a white selection ring (L235-241).
- **Strength readout:** a bold 10px headcount number under the glyph —
  **only when the glyph is ≥16px**, i.e. only when zoomed well in
  (BeachheadView.tsx:242-251). At the whole-front read, you cannot see how
  strong any position is.
- **Summary chips** above the canvas (L404-422) give counts only: held by
  you / held by others / empty doors / converting / "N bunkers · S
  sectors". Per-sector weak-spot counts exist in the model
  (`beachheadSummary`, beachheads.ts:727-759) but the view does not render
  the per-sector breakdown — only the canvas bands + totals.
- **Canvas size:** `className="block h-[440px] w-full"` (BeachheadView.tsx:
  ~L456) — a fixed 440px-tall strip inside the card.

**Assessment vs the owner's Oct 15 ruling:** FAIL, directly. Presence is
not big, not arena-scale, and not identity-bearing: it is a ≤30px colored
square (typically ~11px at the fit view the doctrine calls the primary
read). There are no banners, standards, structures, auras, glows, or
nameplates on the canvas at any zoom. The ruling's "everybody should see
that bitch" is currently served by a color legend of four 10px swatches
(BeachheadView.tsx:466-472).

## 3. Identity & standing on the beachhead

**Verified in code:**

- **Canvas identity = color only** (`ownerColor`, BeachheadView.tsx:41-48):
  emerald `#34d399` = the viewer; rose `#fb7185` = the Chorus; amber
  `#fbbf24` = **everyone else** — all other players and all other worlds
  share one color. No name, banner, emblem, or alliance mark is painted.
- **Names exist only in text panels, after a tap:** the selected-bunker
  panel shows holder colony name + home world + troop composition
  (BeachheadView.tsx:479-501), and the converting list shows the
  converter's colony name (L430-431). Nothing is readable "across the wide
  view" without selecting.
- **The data model has no standing to show:** `ControllerRef`
  (beachheads.ts:110-117) is exactly `{ colonyId, colonyName, worldId }`.
  There is **no alliance field, no hero field, no title/rank field**.
  Grep confirms: no occurrence of "hero" or "alliance" in
  `beachheads.ts` or `BeachheadView.tsx`, and **no cosmetic / radiance /
  skin hook of any kind** in either file (grep for `radiance|cosmetic`:
  zero hits). The Gilt Chronicle / set / radiance systems designed Oct 15
  have no beachhead surface to attach to yet.
- There is also **no "you are here" treatment**: the viewer's own garrisons
  differ from a stranger's only by the green-vs-amber color choice.

## 4. Bunkers — count, garrison, capture/conversion as built

**Count (verified):**

- Config: `BEACHHEAD_CONFIG` (beachheads.ts:93-119) —
  `firstStripBunkers: 50`, `designTargetBunkers: 1000`,
  `sectorSize: 25`, depth rows `["shore","mid","rear"]` with share
  `[0.5, 0.3, 0.2]`.
- The seeded live instance uses the default → **50 bunkers in 2 sectors**
  (25 each), sector labels literally "Sector 1" / "Sector 2"
  (`generateBeachheadLayout`, beachheads.ts:268-320). The
  `designTargetBunkers: 1000` constant is **referenced nowhere else in
  `site/src`** (grep) — the 1,000-bunker beachhead exists only as a config
  comment and the generator's ability to take a larger `totalBunkers`.
- **Chorus seeding:** every 5th bunker is a picket and bunkers #30-39 form
  a strongpoint (config L112-114) → **18 of the 50 bunkers** start
  Chorus-held, each with the G3-Bulwark-flavored garrison
  `{ bulwark: 6, longeye: 3, thunder: 2, warden: 2 }` = 13 T1 troops
  (config L118; seeding in `seedFirstStripBeachhead`, L324-358). The other
  32 stand empty.

**Garrison / hold mechanics (verified):**

- Presence = control, exactly as §2 of the spec: garrisoning an empty
  bunker (even over a stale claim) makes it yours the moment bodies arrive
  (`garrisonBunker`, beachheads.ts:486-536). Troops are **real bodies
  physically drawn out of the home roster** (`drawForce`, L379-423) —
  dedicated, gone from home until released.
- **Capacity: UNCAPPED.** The module header states it plainly (L40):
  "Q1 bunker capacity limits (garrisons are uncapped in phase 1)." A
  bunker can hold any number; the per-order validator caps each troop type
  at 100,000 per order (api.ts:3040-3046).
- **Release: relief only.** `relieveBunker` (L657-678): the owner swaps a
  fresh force in and the old garrison's bodies return home. **Free recall
  is not built** (header L44-45; §8 Q7 seam). Side effect worth naming: a
  garrison can never be voluntarily withdrawn to empty — relief requires
  drawing a fresh force of ≥1 troop, so an owner cannot deliberately open
  their own door.
- **Assault is NOT a real Battle.** Winning/losing is a deterministic
  strength comparison — `forcePower` (composition × tier × supply weight)
  against the defender, casualties from `BATTLES_CONFIG`'s published curve
  (`assaultBunker`, L555-647; `casualtyFracs`, L454-465). The module header
  (L45-49) marks this as a deliberate SEAM toward real Battle entities
  (`war/battle-engine.ts`) that has not been wired. There is no HOLD fire
  behavior (§8 Q4), no siege-vs-bunker interaction (Q5), no breach-rule
  interaction (Q6) — garrisons never fight except through the assault verb.

**Capture / conversion (verified) — design §4A:**

- Duration: **`conversionMs: 30 * 60_000` = 30 minutes**, stamped onto each
  conversion at start (beachheads.ts:96-98 config; L609 stamps
  `durationMs: BEACHHEAD_CONFIG.conversionMs`). Still the provisional
  figure; tunable in one config line.
- A won assault destroys the garrison, the winner's survivors become the
  conversion **crew**, control flips on the map immediately, and solidity
  waits for the timer (L600-622).
- **Defender re-entry: PAUSE is what's built** (the §8 Q3 open ruling).
  While defender bodies are inside, `advanceBeachhead` skips the bunker —
  progress freezes, nothing is lost (L691-696); `conversionProgress`
  (L240-248) likewise freezes the displayed progress. Re-entry itself is
  the `garrison` verb's defender case (L505-514) and restocking merges
  into the re-entered force. **Reset is not built** — the header (L34-38)
  records pause as the provisional seam, "flipping to reset is a one-line
  change when Hans rules."
- Partial defender restocking does **not** add conversion progress and
  does not subtract any; progress accrues only from uncontested elapsed
  time. The defender can also end a conversion outright by assaulting the
  crew (retake, L633-646), which cancels the conversion and re-garrisons
  the bunker with the defender's survivors.
- The wide view shows a converting bunker via the progress ring (canvas)
  and a per-bunker progress bar list with % and CONTESTED wording
  (BeachheadView.tsx:424-449) — §8 Q11 is partially answered by the build.

## 5. Scale — the Wide Picture as built

**Verified in code:**

- **Pan/zoom are real:** pointer drag pan, two-finger pinch, wheel zoom,
  zoom buttons, keyboard arrows/+/- (BeachheadView.tsx:254-355, 456-476).
  Zoom range is `W*0.5` to `W*14` (L269) — from half the front to 14×
  fit-width. Coordinates are normalized (x along the whole front 0..1, y
  depth 0..1, beachheads.ts:196-209) with a deliberate vertical squash so
  the shallow strip fits (BeachheadView.tsx:141-152). Off-screen bunkers
  are culled in paint (L201). The coordinate system itself imposes no size
  limit — the generator produces any count by formula.
- **But the played scale is the floor, not the target:** 1 beachhead × 50
  bunkers × 2 sectors, of which 18 start Chorus-held. The spec's "miles
  long" front (§3: ~1,000 bunkers ≈ 40 sectors at the built sector size)
  is not instantiated anywhere.
- **30v30 / 40v40:** that figure belongs to the Battle system's doctrine,
  not this module. The beachhead has **no squad concept and no
  player-count cap**: one `CommittedForce` (one owner) per bunker; a
  bunker force is raw per-type counts. How many distinct players can hold
  bunkers on one beachhead is bounded only by the shared-state question
  below. **COULD NOT DETERMINE** any beachhead-level unit cap beyond the
  100k-per-type order validator.
- **Shared-state caveat (verified absence):** `state.beachheads` lives
  inside a single colony's `GameState` (`types.ts:495`; seeded per-state
  at engine.ts:1000-1012). The data model supports multi-world holders
  (§5 threat model: `ControllerRef.worldId`, beachheads.ts:110-117), but
  **no code audited here syncs other players' garrisons into a viewer's
  beachhead** — no shared/world-level beachhead store appears in
  `beachheads.ts`, `api.ts`, `engine.ts`, or `forward-bases.ts`. Whether
  cross-player presence arrives through a path outside these files:
  **COULD NOT DETERMINE**; within the beachhead system itself, none exists.
- **Beachhead ↔ FOB (§8 Q12): no code relationship.** `beachheads.ts`
  never references forward bases; `forward-bases.ts` is a separate
  foreign-server planting system whose "beachhead" mentions are its own
  vocabulary (forward-bases.ts:1, 169, 260). Losing all bunkers does
  nothing to any FOB in the audited code; the FOB's fall does nothing to
  the beachhead.

## 6. GAP LIST vs the owner's stated design (design/beachhead.md + Oct 15 ruling)

1. **PRESENCE SCALE — the headline gap (Oct 15 ruling).** Design: big,
   arena-like, "everybody should see that bitch," radiance/standing
   readable across the wide view. Built: 6-30px rounded squares (~11px at
   fit), color-only identity, no banners/structures/names/radiance on the
   canvas. Direct contradiction of the newest ruling.
2. **BUNKER COUNT.** Design target ≈1,000 in sectors (spec §3.2); built
   and seeded: 50 in 2 sectors — the spec's *minimum first strip* shipped
   as the whole thing. The 1,000 constant is dead config (referenced
   nowhere). (§8 Q8 population math remains unruled.)
3. **NOT A PLACE.** The wide view is a 440px card inside the Battles tab,
   not a full-screen scene/stage; the globe's beachhead marker is
   intel-only with no door into it (WorldGlobe.tsx:4224-4229). Reaching
   the front requires scrolling a tab — contrary to the in-house
   navigation/module-as-place direction and to spec §1's "big scroll-over
   screen."
4. **NO IDENTITY/STANDING LAYER.** No alliance, hero, title, or cosmetic
   data on `ControllerRef`; no radiance hooks anywhere in the beachhead
   code. The Oct 15 Gilt Chronicle / sets / radiance design has nothing to
   render through on this surface.
5. **ASSAULT ≠ BATTLE.** Bunker combat is a deterministic power
   comparison seam, not the real battle engine — no vectors, no cover, no
   HOLD fire behavior (§8 Q4), no siege interaction (Q5), no breach
   interaction (Q6), no replays/film. Spec §1 expects commanding *from*
   the wide view into real battles; the wide view issues only the three
   garrison verbs.
6. **CONVERSION — built to the provisional letter, rulings still open.**
   30 min (provisional in spec too) ✓; re-entry pauses (built) — but §8 Q3
   (pause-vs-reset) is still **unruled by the owner**, and the spec's
   other Q3 sub-questions (partial restock counting) are answered by the
   build as "does not count" without a ruling.
7. **GARRISON RELEASE (§8 Q7 unruled).** Relief-only is built; free recall
   deliberately absent; an owner cannot voluntarily empty their own
   bunker at all (relief requires a fresh force). No rotation.
8. **CAPACITY (§8 Q1 unruled).** Garrisons uncapped — a bunker can hold a
   whole roster; no shore-strongpoint vs rear distinction.
9. **LAYOUT GEOMETRY (§8 Q9 unruled).** Built geometry is a formula
   default: 3 depth rows at 50/30/20 share with hash jitter — sectors are
   equal 25-bunker x-bands labeled "Sector N", not designed strongpoint
   chains/echelons. Named-sector identity (beachhead-names.ts names the
   beachhead, not sectors) is placeholder-grade.
10. **MULTI-FRONT (§8 Q10 unruled, §5 threat model).** Nothing creates a
    second beachhead on a world; one state seeds exactly one. "Three
    planets invading at once" is representable in `ControllerRef` data
    but not instantiated — and no cross-player sync path was found in the
    audited code (§5 above).
11. **FOB RELATIONSHIP (§8 Q12 unruled).** Two systems, zero interaction
    in code.
12. **STRENGTH INVISIBLE AT THE READ THAT MATTERS.** Garrison headcounts
    render only at glyph ≥16px (zoomed in); at the whole-front fit view
    the commander cannot read weak spots by strength — spec §1/§8 Q11's
    core purpose — only by color and emptiness.

### §8 open-ruling ledger (design/beachhead.md §8), as the build stands

| Q | Subject | Owner ruling | Built |
|---|---------|--------------|-------|
| Q1 | Bunker capacity | OPEN | Uncapped |
| Q2 | Build/upgrade positions | OPEN | Not built (fixed layout) |
| Q3 | Re-entry: pause vs reset | OPEN (duration provisional 30 min) | **PAUSE**; 30 min |
| Q4 | HOLD fire behavior | OPEN | Not built (no inter-garrison combat) |
| Q5 | Siege vs bunkers | OPEN | Not built |
| Q6 | Bunkers vs breach rule | OPEN | Not built |
| Q7 | Garrison release | OPEN | Relief only; no free recall; no voluntary emptying |
| Q8 | Population math (50 vs ~1,000) | OPEN | 50 seeded; 1,000 is dead config |
| Q9 | Layout geometry | OPEN | Formula default (3 rows, 50/30/20) |
| Q10 | Simultaneous fronts cap | OPEN | 1 beachhead per state; no cap logic |
| Q11 | Wide-view state representation | OPEN | 4 states + progress ring built; strength hidden at fit zoom |
| Q12 | Beachhead ↔ FOB win/loss | OPEN | No interaction in code |
| Q13 | Attacker-side bunkers | OPEN | Attackers garrison what they take; no dig-in/build |

*Audit method: full reads of `site/src/components/BeachheadView.tsx` and
`site/src/game/war/beachheads.ts`; targeted reads/greps of `engine.ts`
(seeding + advance), `api.ts` (`beachheadOrderFn`), `BattlesTab.tsx` /
`routes/play.tsx` (mounting), `globe-layers.ts` / `WorldGlobe.tsx` (globe
marker + sheet), `types.ts` (state shape), and `design/beachhead.md` (the
design baseline). No files were modified; this report is the only new
file.*
