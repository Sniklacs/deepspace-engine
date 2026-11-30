# SPIDER TOWERS — checkpoint (branch `spider-towers`, off wave-line @ dc8ae4d)

Hans's ruling (Nov 23 2026, ~17:33 EST): the black-slab structures get drawn
in — TALL SPIDERS, tower-like, spindly/spider-built, a MAGNETIC quality —
every structure set kept to ITS RACE'S theme (Race-Fit Law). Standing order
the same night: pour as you go, run centrally by the coordinator — THIS crew
builds + commits only, NO pour.

## THE SLAB, AS FOUND (evidence)

The game's standing structures are boxes in the ground scene
(`buildGroundScene`, ground-model.ts): bunkers + the command center. Their
faces are flat procedural plating bakes (128×128, ground-art.ts) — at dawn,
dusk, fog and distance the faces carry no light of their own and read as
bare black slabs. Field log, three times over:

- a big Chorus bunker rendering as "a huge pure-black slab — no texture,
  no light on the face at all";
- OWNER EXHIBIT 1376 (Nov 14): a tall BLACK SLAB center-frame on Home
  Ground (the Cradle/command door), "an untextured black box at dawn";
- "THE HOME DOOR RENDERS AS A BLACK SLAB — a tall pitch-black rectangle
  with a thin lit top edge… the DOOR still reads as an untextured monolith."

## SLOT ENUMERATION (structure kind × surface × format contract)

| # | Structure | Surface | Slot / seam | Format contract | Verdict |
|---|-----------|---------|-------------|-----------------|---------|
| 1 | Bunker (outpost/bastion/fortress, all holders) | Ground view — classic raycaster AND GPU path (one shared `wallTex` build, GroundView.tsx:5721) | TEX 0–3 (mine/chorus/other/none), 38 (aligned), 40 (enemy) | `BakedPixels` square, `bakePlatingTexture(holder)` 128²; GroundView override seam beside the diplomacy faces (5801–5804) | **SLAB → spider-tower facade** |
| 2 | Bunker door (shore face inset) | Ground view | TEX 4–7, 39, 41 | `bakeDoorTexture(holder)` 128² | Detailed door, unconvicted — KEPT (function must read) |
| 3 | Command center | Ground view (both paths) | TEX 18 | `bakeCommandTexture()` 128² | **SLAB → grand spider-tower facade** |
| 4 | Command door (THE door) | Ground view | TEX 19 | `bakeCommandDoorTexture()` 128² | Detailed door — KEPT, gains a race-tower frame (pilasters + crown light) so the whole command face reads as one tower |
| 5 | Bunker (top-down) | Beachhead wide view + beachhead satellite map | `bunkerSprite(size, state, color)` in beachhead-satellite.ts | canvas 384×312, pad 300×244, anchor (186,148); states roof/open/scaffold | Has art (dirt berm + flat roof plate) — roof state gains the tower CROWN from above (splayed leg pads + crown ring) so the tower reads on the map too (Reuse Law) |
| 6 | Emplaced turret pedestals | Ground view | turret TEX slots | — | EXCLUDED: the sweep crew's writ (Nov 3 field log: turret on a grey panel); turret faces themselves poured Nov 23 |
| 7 | Basalt rocks / far ridge | Ground view | TEX 16 | — | EXCLUDED: terrain dressing, not structures (the "trees with no skin" complaint; trees were planted over it Oct 27) |
| 8 | Battle-board structures | BattleScene | — | — | CHECKED: no standing structures on the board; turrets only, painted in the Nov 23 pour |
| 9 | Site extractors | Ground view | extractor-art.ts cutouts | approved art (Hans, Nov 6 2026) | Not slabs — stamped art stands |
| 10 | Colonies on world map / globe | WorldMapView / WorldGlobe | markers | — | CHECKED: colonies are markers; no structure boxes stand there |

## THE RACE SEAM

One race per scene: the world's `WORLD_CONFIG_PUBLIC.raceLock` — the same
read the buggy skins (GroundView.tsx:4272) and troop skins (4353) take.
Every player colony on a race-locked world shares that race, so the tower
BODY wears the world's race; the HOLDER light law (mine emerald / chorus
red / other amber / none grey / aligned purple / enemy red —
`HOLDER_TRIM_RGB`) stays as the trim, so whose tower it is still reads.
Chorus-held bunkers wear the Chorus body (near-black, red-lit, jagged)
whatever the world. Unlocked world (raceLock null): no override — the
standing plating bakes remain, exactly as the buggy fallback behaves.

Race families (build sheets: `public/art/alliance/scene-<race>.webp` +
canon accents, races.ts):

- **draconians** — black plate, deep-blue scale sheen, EMBER seams
  (255,106,28); their hall painting already stands a tall spined spider
  spire over the camp. Motif: scale shingles, spined crown.
- **watchers** — white marble + gold, violet race-light #b48cff; their
  spire carries a LEVITATING HALO — the magnetic read. Motif: wing fins,
  halo crown.
- **grays** — pale silver [168,178,186], cyan light #9ad7e6, clinical
  smooth plate. Motif: seamless panels, levitating lens orb.
- **nephilim** — rust + bone [110,72,50]/[196,178,152], burnt-orange
  light #c96f3f. Motif: massive banded legs, rivet rows — the Standing.
- **anunnaki** — aged bronze-gold [146,118,62], pale-gold light #e8d9b2.
  Motif: stepped tiers, glyph bands — the Architects.
- **ashtar** — bright white-gold [226,214,178], purity gold #ffd166
  (disambiguated from Anunnaki by SHAPE per races.ts: sleek, not
  stepped). Motif: sleek fins, sun-disc crown.
- **chorus** (enemy-held only) — near-black [22,18,22], red light.
  Motif: jagged spines, no warmth.

## THE FACADE (skeleton first, then decoration)

One composition per bake, 256² (the wall sampler carries per-slot size;
turret slots already run 96 vs plating 128):

1. CROWN (top ~25%): a levitating crown — ring/finial floating ABOVE the
   body on visible magnetic arcs (bright curved strokes, race light),
   glow pips. The gap between crown and body is the magnetism.
2. BODY (~25–68%): the tower mass, race plating + motif, emissive race
   seams and lit window slits — faces that carry their own light, so
   dawn and fog cannot black them out (the slab's root cause).
3. LEGS (~68–100%): the spider stance — splayed leg columns angling out
   to feet, deep shadow bays between them; the body stands ON legs,
   never on a slab edge.
4. HOLDER LAW on top: holder light-strip + stencil ID bars, hazard wear,
   scorch — whose it is, and that it has lived.

Command variant: grander crown (halo + HQ chevron), amber command strip
blended with the race light, wider stance. Command door variant: the
existing door (panels, wheel, lit windows, seal light) preserved, framed
by tower pilasters + a crown-light header in the race's light.

## HONEST LIMIT (named, not hidden)

The structures' GEOMETRY stays the boxes the game already stands
(bunker 13–27 m wide × 3.4–5.6 m tall; command 16×10×4.6 m) — the towers
land as painted facades in the slots' own format, the same way the
Nov 23 pour landed turret paintings on turret boxes. Raising the boxes
into literal tall geometry would move cover and line-of-sight numbers —
a balance change that is Hans's strike, not this crew's.

## GATES

- `bun run typecheck` from site/: EXACTLY 78 (the standing baseline).
- New suite `spider-towers.test.ts`: per-race/per-holder signature
  spread, determinism, and the anti-slab pin (every facade carries a
  floor of lit pixels — a face that can go black fails).
- Squint test: bakes dumped to PNG, downscaled to ~110 px, viewed.
- Existing ground suites stay green (bakePlatingTexture /
  bakeGroundTextures untouched — towers arrive as NEW bakes wired
  through GroundView's override seam, the diplomacy pattern).

## RESULTS (Nov 23 2026, crew's own checks)

- **Built:** `bakeSpiderTowerTexture(holder, race)` (six races × six
  holders, Chorus body for chorus-held), `bakeSpiderCommandTexture`,
  `bakeSpiderCommandDoorTexture`, `towerPalette` — all in
  ground-art.ts; wired in GroundView's wallTex build keyed by
  `WORLD_CONFIG_PUBLIC.raceLock` (slots 0–3, 38, 40, 18, 19), and the
  top-down crown in `bunkerSprite` (beachhead-satellite.ts) with the
  race threaded at both BeachheadView call sites. Bunker door faces
  keep their standing detailed bakes (a door reads as a door first).
- **Eyes on the work (Double Gate, crew side):** all seven facades +
  command + door dumped to PNG and viewed at full size and at 110 px.
  First pass failed my own grade (scale motif read as eggs, crown
  disconnected, legs too thin, hazard band dominating) and was
  redrawn before wiring: thicker legs, shadow bays, an upper tier,
  tethers onto the tier, scale COURSES lapped bottom-to-top, gold
  fin blades for the pale races. Second pass: crown / body / legs
  read at 110 px for every race checked (draconians, watchers,
  grays, nephilim, anunnaki, ashtar, chorus).
- **Anti-slab measurements:** darkest facade (Chorus) lit 5.4% /
  near-black 20.7% / mean 32; Draconians lit 9.0% — the suite pins
  floors under these (lit > 3.5%, black < 30%, mean > 25).
- **Tests:** spider-towers.test.ts 9/9 green; ground folder 745 pass
  with ONLY the two pre-existing base reds (verified identical on a
  pristine dc8ae4d checkout; field-logged); component/beachhead
  suites touching the wired files 32/32 green; bunkerSprite strict-
  stub smoke 72/72 runs (all races × states × sizes, no throws).
  The crown sprite itself was not browser-rendered — no browser on
  this box; its code path is smoke-proven and the guard's fatal
  family (undefined identifiers) is 0.
- **Typecheck:** the frozen baseline totals 78, but wave-line HEAD
  (dc8ae4d) already carries 82 (the beam wave's +4: TS2459×1,
  TS2741 +2, TS6133 +1 — verified by guard runs on the pristine base
  and on this branch, both with routeTree.gen.ts planted per the
  sweep crew's field-log note). This branch: **82, per-code profile
  identical to base — delta zero.** One real catch along the way:
  my test file's `it` import from bun:test was itself a new TS2305
  in the guard's program; fixed to the house `test` style, which is
  what brought the branch back to profile-identical.
- **Cost note:** each 256² facade bake runs ~50–90 ms on this loaded
  box; a race-locked ground mount bakes 8 (≈0.5 s worst case,
  one-time per view mount, beside the existing 25-texture set and
  floor bake). Named for the coordinator's pour gate.
- **Commits:** d08cf87 (checkpoint) · ff59dd4 (facades + wiring) ·
  102dab6 (suite + chorus seed) · 2a99a3a (beachhead crown) ·
  34851d1 (test import style) · this update. NO POUR — the
  coordinator pours from the main tree.
