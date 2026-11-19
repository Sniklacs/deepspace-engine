# GLOBE-TOGGLES VERDICT CREW — checkpoint

Branch `globe-toggles` off wave-line ce3483d · worktree ~/workspace/globe-toggles-wt
Bind 127.0.0.144 · CDP 9774 · drive: site/flow-check/globe-toggles-drive.mjs
Shots: site/flow-check/shots-toggles/<size>/

## The question

Flow-rig check 2.3 (repaired rig, final run on c2ea904): 6/8 legend
toggles respond; "World sites" (label read "World sites29" — count
badge rides the label) and "T1" unresponsive in three consecutive
runs. Probe defect or product defect?

## Code read (before driving)

- Legend lives in src/components/WorldGlobe.tsx (~line 4100): panel
  `absolute left-2 top-2 z-10 max-h-[70%] w-48 overflow-y-auto`.
  Layer rows are `button[aria-pressed=layersOn[id]]` →
  onClick toggleLayer(id) — plain useState flip + localStorage.
  Tier chips T1/T2/T3 render INSIDE the sites `<li>`, below the
  "World sites" button: `aria-pressed=filters.siteTiers[tier]` →
  toggleTier(tier) — same pattern. Grid toggle below the list.
- Handlers are ordinary; no dead binding visible in source. The
  render loop gates markers on layersOnRef / tiersOnRef, and the
  canvas `__markers` hit map only contains markers that pass the
  gates → __markers key counts are a true render witness.
- DOM order of aria-pressed buttons: [Your colony(excluded by rig),
  Incoming raids, Beachhead, Chorus sites, Arena, Colonies, Alliance
  holdings, World sites, T1, T2, T3, Husks, Memorials, Satellites,
  Coordinate grid]. The rig tests slice(0,8) after exclusion =
  raids…alliance (respond) + World sites + T1 (dead) — i.e. the
  LAST TWO rows the rig reaches, both in the panel's lower half.
- Rig aim facts (run.mjs 2.3): candidate centres captured ONCE, then
  tapped stale in sequence; rows re-found by textContent label match
  (first 30 chars) over ALL buttons; tap = lib.mjs real touch (same
  as this drive). Rig viewport: emulated phone, dpr 2.

## Method

1. Hand drive (player's path): found → globe → legend, per suspect
   row at 390×844 and 720×1640: elementFromPoint at the row centre
   BEFORE pressing, real-touch press, read aria-pressed + class,
   count __markers by prefix (site:* / chorus:*), screenshot
   before/after, press again to restore.
2. Controls the rig passes: "Chorus sites" row + "Coordinate grid".
3. RIG REPLICA: re-run the rig's exact 2.3 algorithm (stale coords,
   label re-find) on the same live globe — if the replica reproduces
   the two dead rows while fresh-coords presses work, the rig defect
   mechanism is named from evidence, not guessed.

## Verdicts — BOTH ROWS WORK. Rig aim defect, mechanism proven.

Drives on ce3483d, zero JS exceptions in either. Full logs: this
session's drive output; shots under shots-toggles/<size>/.

### "World sites" row — WORKS (rig defect)

- 390×844: elementFromPoint at centre (104,461) = the row's own label
  SPAN (inside the button) — nothing covers it. Touch press:
  aria-pressed true→false, class flips, `site:*` markers 7→0
  (satellites stay — their own layer). Second press restores.
- 720×1640: identical (site:* 7→0, restore clean).
- Panel geometry note: at 390×844 the panel shows 476px of 659px
  content (max-h 70%); the sites row + tier chips sit inside the
  visible box (panel bottom 540; sites centre 461, chips 505), but
  Husks (551) and everything below need a panel scroll. At 720×1640
  the whole panel fits (661px, no scroll).

### "T1" tier chip — WORKS (rig defect)

- 390×844: elementFromPoint at centre (67,505) = the BUTTON itself.
  Press: aria-pressed true→false, `site:*` 6→2 (T1 sites gated out,
  T2/T3 remain). Restore clean. lab-t1-after.png shows the chip
  visibly dimmed vs lit T2/T3.
- 720×1640: identical (site:* 7→3, restore clean).

### Controls

- "Chorus sites" flips + gates chorus:* (5→0 at 720) at both sizes.
- "Coordinate grid" flips + the globe redraws (screenshot hash
  changes) at 720; at 390 the row is below the panel fold (my lab's
  finder regex also missed its ⊞-prefixed label — drive artifact,
  fixed for the 720 run).

### The rig replica — the mechanism, caught in the act

run.mjs runs at 390×844 (its line 99: W=390, H=844) and 2.3 dismisses
the adjutant's cards only at step boundaries — never inside its
8-toggle loop. That loop's own burst (every toggle flipped off, then
on again) trips the proactive adjutant's stuck-detector — his card
literally opens "That button's giving you nothing back" — and the
card rises mid-loop over the Legend panel's LOWER rows. The rig's
remaining taps land on the card; the rows it was reaching for never
move, and the label re-find dutifully reports them dead.

- My verbatim replica at 390×844: 7/8 answered; T1 dead. The
  post-replica frame (shots-toggles/390x844/04-after-replica.png)
  shows Vaskar's ON WATCH card standing over the panel, top edge
  ~y492, across the T1 tap point (67,505); "World sites" (centre
  y461) escaped by ~30px this run. The rig's three runs read both
  rows dead — the card's height varies with the stuck message, so a
  slightly earlier/taller rise takes the sites row too.
- Replica at 720×1640: 8/8 answered — the same card rose (probe:
  standing after replica) but parks at the tall screen's bottom
  (top ~y1310), far below the Legend. Geometry + timing, not product.

### What the rig pass should change (for the next rig crew)

Inside run.mjs 2.3's candidate loop: call dismissAdjutantCards()
before each tap, and re-read the row's fresh centre rather than
tapping the one stale snapshot. Nothing in product code needs to
change for 2.3 to go honest — and no product code was changed by
this crew (no fix, so no typecheck/suite gate applies).

### Drive-witness lessons (own rig, logged honestly)

- __markers counts are view-dependent (globe rotation + declutter):
  site:* read 7 then 6 with every layer on. Restore is judged on
  aria-pressed; counts are a gate witness only for the press itself.
- Two drive artifacts in the 390 run (grid finder regex; the strict
  count-based restore check) were mine, fixed before the 720 run,
  which finished 0 failures.
