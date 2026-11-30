# HUD / HOME-GROUND FIX — CHECKPOINT

Crew: hud-home-fix · Branch: `hud-home-fix` off wave-line **d7cb2ae** · Worktree: ~/workspace/hud-home-fix-wt
Scope: exactly Hans's seven confirmed items from his own screenshot (~/workspace/user/files/204_0_91ap.png,
home ground, dusk, Classic engine, production Watchers). STRUCK items untouched: radar size, joystick
size, the "17 m" nameplate label.

## STATUS — ALL SEVEN ITEMS FIXED + PROVEN ON GLASS (details per item below)

- [x] Survey complete (code-read + glass conviction per item)
- [x] 1. Black slab — convicted (hill-face flat fill), fixed, proven
- [x] 2. Radar contacts + on-plot range — fixed, proven
- [x] 3. Holographic laser — restyled, proven standing (see NOT REACHED for the beauty frame)
- [x] 4. Hero skin — hunt complete (verdict below), delivery defect fixed, skin proven front + back
- [x] 5. Right-rail pile-up — fixed, proven at dial 0.3 AND 0.5 (full centre audit, both rail states)
- [x] 6. Ground tiling — fixed, proven by frame comparison
- [x] 7. Sky — fixed, proven by frame comparison
- [x] Gates: `bun run typecheck` GUARD OK, **78 exact** · `bun test src` **ZERO new fail names** vs
      ~/workspace/tools/logs/fails-9c2866a.txt (29 unique fails, all inside the baseline's 31)
- [x] Final drive ALL PASS (10/10 legs, 0 exceptions) at dial 0.3 AND dial 0.5, Hans's own geometry
      (360×802 CSS @ DPR 2 = his 720×1604 shot), Classic engine. Logs: drive-final.log (0.3),
      drive-after-dial05.log (0.5) in this worktree root.
- NOT REACHED (named, not faked): a long-beam beauty frame for the laser (see item 3); enemy
  contact/presence readout on glass (no fight with enemy contacts stood in the rig — the readout's
  enemy branches are code-proven + unit-shaped by the same course the cockpit reads; the own-mark
  branch is glass-proven); Hans's own account/device (his grade closes every item, as always).

## THE DRIVE

site/flow-check/hud-home-drive.mjs — fresh account → found → settle → seed (helm escort = ohya, a
hero WITH painted body art; ship "Ashen Eye" + buggy parked by the spawn; far waypoint) → home
ground audits. Device record set pre-load: dials per run, radarScale 1.15 (his up-sized radar),
Classic. Frames: site/flow-check/shots-hud-home/ — after-*.png are the FINAL build at Hans geometry;
before-*.png are the pristine build in the rig (a wider viewport — the defects they show are the
same code); Hans's own screenshot is the reference "before" for items 1, 4, 5.

## ITEM 1 — THE BLACK SLAB

**What it is:** the rear-center HILL's face (bh-home hill at (−9, 94), peak 9.2 m — the same
deterministic hill stands dead ahead of EVERY player's home spawn, ~28 m out, behind the bastion
bunker). In Hans's frame: uniform (23,18,14) flat, thin gold line at its top (the lit crest).

**Why it rendered art-less (convicted in code):** the Classic renderer's terrain-silhouette pass
(GroundView.tsx) filled each hill-face column with ONE ash texel sampled at the crest point, flat
from crest to horizon — no texture variation down the face at all. A dark crest texel × shade =
a tall, flat, near-black rectangle with a hard top edge. The same mechanism in daylight reads as
the "slatted wall" visible in the rig's pristine frames.

**Fix:** the face now samples the land PER ROW — each row finds its own point on the marched
terrain profile (position/height/hillshade interpolated between profile samples), takes the ash
there (tile-varied like the floor), and where the face runs steep, the basalt rock sampled by
(distance, height) so strata ride the face instead of stretching down it. The crest-only fill
remains only as the degenerate fallback (crest raised by the first profile sample).

**Proof:** after-01-arrival.png + after-02-hillface.png — the hill face wears textured rock/ash,
continuous with the ground; no black rectangle anywhere in the sweep (arrival / hill-face /
behind frames). Before: Hans's shot (the slab itself) + before-01 (the slat wall).

**Surface coverage:** every Classic-engine ground (the silhouette pass is shared: home, beachhead,
site, rock, sub-colony, flight grounds). The GPU engine renders terrain as a mesh (no flat-fill
slab exists there) — not touched, named here.

## ITEM 2 — RADAR CONTACTS CLICKABLE + RANGE ON THE PLOT

**What was wrong:** the glass had a tap field, but the answer died in GroundView: own marks set a
designation record NO surface read out (the spoke wheel opens only for contacts/presence), contacts
with no fight standing returned silently — most taps visibly answered NOTHING. The rim range stood
only in a 10px caption UNDER the glass. The door glyph stood on the glass but was not in the tap
field at all.

**Fix:**
- The rim's range now stands ON the glass at the rim ("1,675 m"), and the half-rim dashed ring
  carries its own ("837 m") — SVG text inside RadarDiscGlass, so EVERY surface wearing the glass
  gets it (floating disc full + mini, cockpit binnacle).
- The door mark joins the tap field (kind "door").
- A MARK READOUT stands as the disc caption stack's first line (data-testid
  ground-radar-markread), composed on the disc's own 250 ms tick from the standing designation +
  the cockpit course (one truth, two mouths): own marks = name + exact distance ("Ashen Eye ·
  76 m", waypoint name, "Buggy", "Turret", "Squad {n}", "Your troop", "Bunker", "Forward base",
  "The door — your way out"); enemies = presence-grade ONLY ("Enemy contact — {bearing},
  {band}" / "Enemy presence — …", bands close <150 m / mid <600 m / far) — an enemy's exact range
  is never composed, so it can never be shown (scan intel law). i18n ×5 (21 new keys per locale).

**Proof:** drive 2.5 PASS both dials — before: ship tap answered NOTHING (before run log);
after: "Ashen Eye · 76 m" + rim labels read off the glass; after-06-radar-tap.png; the readout
stays live as he walks (76 m → 90 m → 101 m across the final run's legs).

**Surface coverage:** the floating disc stands on every GroundView ground (home, beachhead, site,
rock, sub-colony) in full mode — readout + on-plot range + tappable marks there. The mini disc
(Hide-HUD survivor): on-plot range YES (shared glass), taps/readout NO by its standing design
(its tap is the way back — named, not faked). The cockpit dash's binnacle: on-plot range YES,
taps YES (designation wired), readout chip NO — the dash's own course line already speaks
bearing/distance for the same designation. Battle board: no disc stands there — NOT COVERED
(named).

## ITEM 3 — HOLOGRAPHIC LASER

**What was wrong:** the beam was two flat strokes (a 0.30α halo + a 0.9α core) + a dot — a chalk
line, not projected light.

**Fix (GroundView frame loop, the shared buffer both engines carry):** the beam now has a body —
a wide outer glow, a translucent mid, a bright core, each a linear gradient that breathes down the
beam's length (strong at the muzzle, softening toward the strike), a gentle shimmer, and a radial
bloom where it lands + the hard dot. Same state language (holo cyan bearing / warm red on a body),
same seam, reticle-matched palette.

**Proof:** after-08-laser.png — the reticle + rangefinder standing in a live fight, the beam
standing at the hero's gun (bright cyan segment + strike glow at the reticle). The old beam's
"before" is Hans's own grade ("is not a holographic laser") + the two-stroke code it replaces.

**NOT REACHED:** a long-beam beauty frame. In the rig's third-person geometry the beam's screen
segment is short (muzzle at the hero, aim at screen center — the hero's body covers much of it
when he fills the frame). The beam's standing state is proven; its long-range read (buggy/ship
seats, distant strikes) is Hans's walk to grade. Named, not faked.

**Surface coverage:** every seat the reticle stands in — foot in a fight, buggy cockpit, ship
helm — on BOTH engines (the beam paints in the shared post-figure buffer the GPU path also uses).
The top-down battle board carries no laser by standing design — not covered, by design.

## ITEM 4 — HERO SKIN MISSING — THE VERDICT

**Where it went (one plain paragraph):** The painted art never left — all six body WebPs (ohya /
vesper-syllabus / mahaway, front + back) stand in the build and load clean, and the render seam is
sound: given a posted hero who HAS art, the skin stands front and back, proven on glass below.
Two real defects stood between Hans and his skin. First, the fragile one: hero-skins.ts cached
each image load's promise FOREVER — one failed load (a 0.4 MB facing dropped during his
kick-out-era faltering launches is all it takes) poisoned that facing for the whole session, and
the seam's both-facings gate then dropped the WHOLE skin to the procedural figure, silently, until
a full relaunch. Second, the standing condition he may also be under: only THREE heroes have
painted bodies at all — if the hero posted to his helm is any other hero (a fresh account's helm
auto-posts adjutant-vaskar, who has none), the procedural figure is the only skin the game can
show him, and it was never going to arrive by waiting. The record side (which hero his production
helm names) cannot be read from the rig; his account's helm assignment is the one fact that
decides which of the two took his skin.

**Fix:** a failed load is no longer cached (evicted, so the next mount retries the wire), the
loader retries once after a breath, and the GroundView seam makes one delayed second attempt when
the hero HAS both facings' art but a facing failed to arrive. The both-facings gate itself is
untouched (the Front Law is Hans's own: half a skin never pretends to be whole).

**Proof:** drive 2.3 PASS both dials — ohya's art fetched from the rig client (back 498×1024,
front 524×1024); after-04-hero.png (BACK: braids + fur + spear standing on the home ground);
after-04b-hero-front.png (FRONT: braids over the chest, plated front — the front painting, not
the back worn forward). Hans's before: his screenshot's dark speckled figure.

**Surface coverage:** the figure seam is shared by every ground the hero stands on (home,
beachhead, site, rock, sub-colony) and both engines (the GPU path draws figures from the same
skin canvases).

## ITEM 5 — RIGHT-RAIL PILE-UP

**What was wrong (three stacked defects):**
(a) The floating Rallies/Battles/Machines column (anchored at 33% height) and the OPEN rail
(centered, ~640px tall at phone heights) occupy the same right strip — the stack paints over the
doors: Battles behind Comms, exactly Hans's frame.
(b) The rail column was 40px wide; its long words (Machines, Command, Step away — 38–45px at the
label floor) clipped ("Machine", "omman"), and two-word labels' second lines clipped at the 40px
floor.
(c) The rail's de-collision (the Nov 8 machinery that keeps it off the camera toggle) never
covered the FIRE PAD, and its obstacle measurement read VIEWPORT rects — the ground root can sit
scrolled (any scrollIntoView shifts it), which put the pad's measured stand 65px off its layout
stand, so the de-collision saw no hit and the open stack's tail (Close — its own exit) stood on
the pad.

**Fix:**
- The three doors FOLD INTO the open rail as its head (same testids, skins, badges, windows);
  the floating column stands only while the rail is closed. One home per state, never both.
- The rail column widens to 52px; label leading tightened (1.05) so two-line labels fit whole.
- The fire pad joins the de-collision set; the DEFAULT home now passes the same clamp as a saved
  home; obstacle positions are measured in LAYOUT coordinates (offsetLeft walks — scroll-immune);
  the measurement polls (600 ms, equality-guarded) because the furniture moves without the rail
  changing (the pad re-seats when a fight starts; the root's height shifts with shell banners).

**Proof:** drive 2.4 PASS at dial 0.3 AND 0.5 — every open-rail door (13) + every closed-state
door (3) whole, on-screen, and centre-hit-true (elementFromPoint at each centre returns the door
itself). The audit's road here was itself the lesson: four earlier runs failed on covers that
turned out to be (i) transient furniture (comms window, adjutant card — cleared before auditing;
field-logged), then (ii) the fire-pad cover, convicted through three rounds of instrumentation.
after-05-rail-open.png: the stack stands clear of the pad, every word whole.

**Surface coverage:** the rail stands on every GroundView ground; the fix is in the shared rail +
its clamp, so all grounds inherit it. The shell's own floating Battles/Rallies buttons (outside
GroundView) are a different citizen — not touched.

## ITEM 6 — GROUND TILING

**What was wrong:** the Classic floor samples three wrap-seamless material tiles (ash 8 m, basalt
10 m, scorch 8 m) identically forever — the same crack figure every tile span, a visible grid.

**Fix:** per-cell variation in the floor pass (GroundView): each tile cell wears one of the eight
dihedral symmetries of its tile (rotations/reflections of a seamless tile keep its edges
seamless) plus a per-cell shade jitter (0.95–1.04) — varyTile(), applied to ash, basalt and
scorch in both the near (bilinear) and far (nearest) paths; the scorch ember-vein mask reads the
same varied texel, so veins and color never part. Cost: one hash + a few branches per material
per pixel, inside the standing 0.30M Classic budget (buffer measured 380×788 ≈ 0.30M in the rig).

**Proof:** after-01-arrival.png foreground vs before-01 (pristine): the vein/crack figures no
longer repeat in lockstep rows; the ground reads as one land. The variation is deterministic
(same cell, same figure — no swimming between frames).

**Surface coverage:** every Classic ground (the floor pass is shared). The GPU engine's floor
samples its own shader path — its tiling is NOT varied by this fix (named; Hans's engine is
Classic, and the GPU default flip is still gated on his walk).

## ITEM 7 — SKY

**What was wrong (convicted in code):** bakeSkyBand painted a star by filling a whole lattice
CELL (512×90 cells over the 1024×160 bake → ~2×1.8px flat rectangles), stretched again by the
panorama into white boxes and dashes. bakeSpaceBand shared the defect (1px grain cells + bright
cells).

**Fix:** stars are POINTS now — a bucketed splat field (ground-art.ts): at most one star per
jittered cell, each with its own brightness (most dim, few bright), size (gaussian sigma), and
warm/cool tint; two densities per band (dim scatter + sparse bright set); stars bake-squashed
vertically (syK 0.62) to cancel the panorama's vertical stretch, so they land ROUND on the glass;
the dusk stars stay veiled by the cloud decks exactly as before. Both bands (dusk + orbit space).

**Proof:** after-07-sky.png + after-01-arrival.png vs before-01 + Hans's shot: varied soft points
of light, natural scatter, no boxes, no dashes. The sister world, cloud decks, shore glow and
nebula are untouched.

**Surface coverage:** the sky band is shared by every ground and both engines (the GPU path
samples the same baked bands; orbit's space band included).

## FIELD LOG (standing order)

One entry added 2026-11-22 ~03:35 EST (hud-home-fix crew): (1) a hard vertical shading seam at
the view's center column (sky + ground tone step, texture uninterrupted — pre-existing, visible
faintly in Hans's own shot too); (2) standing furniture (the adjutant's ON WATCH card; the guided
fight's comms window) can cover rail buttons at phone geometry — the rail's own layout is clean
underneath (proven), but the player-facing effect is the same; suggested change attached (never
let a card cover a door — fresh phone-geometry evidence for the open Nov 15 adjutant-card
question). NOT fixed here (out of scope).

## COMMITS (branch hud-home-fix, off d7cb2ae)

9ac72ae sky · bcdbe92 laser · ec69579 hero skin · 10b59b6 radar · 5d55051 rail fold-in ·
a04da20 slab + tiling · 55573e2 rail width + sky roundness · b159787 fire-pad de-collision ·
6fcf9d7 obstacle hunt root · d66d477 measurement poll · 6f78ca8 layout-coordinate measurement ·
5e34a09 label leading (tip, plus drive commits between). No merge, no pour — the coordinator
merges and pours.

## FOR THE COORDINATOR

- Files touched: src/components/GroundView.tsx (laser, rail, floor, silhouette, radar readout),
  src/components/GroundRadarDisc.tsx (rim labels, door tap, readout chip), src/game/ground/
  ground-art.ts (star fields), src/game/ground/hero-skins.ts (load cache), src/game/i18n/langs/
  {en,es,fa,pt-BR,ru}.ts (21 readout keys each), site/flow-check/hud-home-drive.mjs (new).
- The rail measurement now polls every 600 ms inside the existing measure effect (equality
  guard intact — no render churn when nothing changed; glass-verified across 6 drive runs).
- Hans's grades still close every item; item 4's open fact (which hero his production helm
  names) is his to read in one look at his own escort assignments.
