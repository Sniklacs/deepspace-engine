// SITE SECTIONS (owner ruling, Oct 27 2026 ~03:33–03:40 EDT):
// an exploration site's ground unit is A TRUE SECTION — the surveyor's
// unit: 1 mile × 1 mile, 640 acres (1,609.34 m a side, 2.59 km²).
// "Sections are actually a very good size — go with sections."
//
// What a section IS in the game's terms:
//   · Sites stay SEPARATE from the beachhead — but a section is
//     turreted held ground, "almost basically a bunker": the site's
//     deposits (embers and the rest) are spread around inside it, and
//     a party of up to FIVE works it at once.
//   · The Turret Pack machine (Armory packs → both-chairs deploy →
//     Defense Systems gates → build-time law) places guns on a section
//     exactly as it places them on a bunker; the pack's spotId carries
//     the section seam: `section:<zoneId>:<depositIdx>`.
//   · The SUPPLY LAW holds on sections: a gun eats its per-fight feed
//     — derived from the ONE per-shot grain by turretFeedPerFight
//     (game/supply-runs.ts), never a second table — from
//     the colony's stores when the Chorus comes; an unfed gun is
//     SILENT, and the run's report names it — the same law the
//     beachhead assault judge speaks.
//   · The guns have a REAL effect in the site resolution: when the
//     wildcard fires on a run whose colony holds guns on that section,
//     the Chorus meets the guns first (relief steps on the wildcard
//     severity + suppression of the team's losses). Not cosmetic.
//
// SCALE (owner scale input, Oct 27 2026 ~03:42 + sprint ruling ~03:46):
// the section is laid out against the hero's REAL clocks —
//   walk 3.4 m/s · run 7.0 m/s · party 3.2 m/s · Chorus patrol 2.4 m/s
//   (ground/ground-model.ts, ground-party.ts, ground-fight.ts), plus
//   the new SPRINT tier: burst 10.0 m/s on a ~6 s stamina pool.
//   · Run-only crossing of the mile: ~3:50. Burst-managed (burst/
//     refill cycles sustained, per the built sprint): ~3:20 — the
//     burst shaves half a minute off the mile, it never erases it:
//   · Deposit spacing targets the band where a move between dig points
//     reads as "burst out of the dig, settle into the run, arrive" —
//     never under a burst's length (that would read as teleporting),
//     never so far the burst is noise. DEPOSIT_MIN_SEP_M = 220 m:
//     a burst-managed hop ≈ 26 s; a run-only hop ≈ 31 s.
//   The sprint constants below are PENCILS mirroring the ground crew's
//   ruling (10.0 m/s, ~6 s pool) until ground-model.ts exports them —
//   when it does, import from there and delete the pencils.
//
// OWNER AMENDMENT (Oct 27 2026 ~03:49 EDT) — the presence law:
//   (1) DRAIN AFTER SETUP: a site's yield/stability drain starts ONLY
//       after the site is SET UP — travel + setup first (setup can
//       take up to ~30 minutes, pencil); arrival or first tap does
//       NOT start the drain.
//   (2) RIDE IT OUT: once diggers/harvesters run, the party works as
//       long as it can/wants — no fixed run timer forced by the
//       drain; the drain is the site's own depletion, the party's
//       presence is the default state.
//   (3) TURRETS PERSIST: when the party steps away, the section's
//       defenses stay UP — their job is to BUY TIME while the owner
//       comes back WITH TROOPS. Relief travels at real speeds; the
//       defense-vs-relief race is measured, never teleported.
//   What v1 of THIS module carries: (3) in full (standing guns are
//   the claim), the race as proven math (sectionHoldMinutes /
//   reliefEtaMinutes below), and the setup allowance inside the seat
//   clock. What waits: (1)+(2) reshape the RUN MACHINE itself
//   (capacity spends at launch today; runs end on a timer) — that
//   refactor is a named follow-up build, NOT smuggled into this
//   branch; the seat clock below is the honest bridge (P8).
//
// ⚠ PENCILS — flagged for the owner's grade, never silently ruled:
//   P1 PERSISTENCE — RESOLVED by the owner (Oct 27 ~03:49): section
//      turrets STAY when the party leaves; the standing guns ARE the
//      claim (what `held` reads between runs, what a later run's
//      defense is, what buys the relief column its time). Still
//      unwritten: a deliberate pack-out verb for sections (the
//      beachhead has one; sections get theirs when Hans asks).
//   P2 RETIREMENT + THE FALL: when the ground under a section
//      retires, the guns standing on it are LOST with the ground
//      (swept + named in the colony log; no pack refund — the
//      barrel's law for destroyed turrets). Retirement is NOT paused
//      by a held section in v1. PROPOSED (owner's pencil, Oct 27
//      ~03:49): when site warfare exists and a section's battery
//      FALLS to an attacker, its surviving emplaced guns PASS TO THE
//      TAKER (the bunker law). Not built — no taker exists for a
//      section yet; retirement is the only fall v1 knows, and spent
//      ground keeps nothing.
//   P3 EMPLACEMENT RIGHTS: the colony that holds the section emplaces
//      — its own team out on the ground, or its own guns already
//      standing. OTHER colonies' party members working the same
//      section cannot emplace on it in v1 (no shared-claim record);
//      their own held sections are theirs.
//   P4 SEATS: a party's seat is held until the run's scheduled clock
//      (ETA × 1.25 + 5 min grace), even if a time token brings the team
//      home early — a seat can only over-hold, never over-admit.
//   P5 FEED SOURCE: section guns eat from the colony's home stores at
//      the moment of the fight (the depot analog the abstract layer
//      has). A Supply Turret standing on the section does NOT feed
//      them in v1 — its feeding law lives in the ground layer. When
//      the site ground layer lands, feed should draw from the run's
//      carried supplies first.
//   P6 FIELDS OF FIRE — RE-BASED (owner anchor Oct 27 ~04:50, turrets
//      .md §12): ranges are struck on the grid now. POINT guns still
//      guard a dig point, not the mile (the Chaingun fields ≈19% of a
//      section); AREA guns cover their own section; SIEGE guns reach
//      across sections (the Trebuchet, RULED at 3 mi, fields a disc of
//      ≈28 sections). In the abstract resolution the battery fights
//      as one position at the run's dig; per-deposit coverage is
//      ground-layer truth, later. Cross-section fire and friendly
//      fire attach at the site-warfare seam — §12's note; v1
//      simulates neither and says so.
//   P7 POWER MATH: relief = 1 severity step per 8 fed gun-power
//      (the beachhead array's own power scale), capped at 2 steps;
//      any fed gun engaging also suppresses the team's wildcard
//      losses to 75%. Numbers are pencils on the array's scale.
//   P8 THE BRIDGE (amendment Oct 27 ~03:49): drain-after-setup and
//      ride-it-out are RULED for the run machine but NOT carried by
//      this branch — the shipped machine still spends capacity at
//      launch and ends runs on a timer. The section seat below is
//      the bridge: it covers travel + the setup allowance + the
//      run's clock, and expires as a backstop. When the run-machine
//      refactor lands (launch → travel → setup (≤30 min pencil, NO
//      drain) → open-ended work (drain runs) → recall), seats become
//      presence-ended: released at recall/resolve, expiry demoted to
//      a pure staleness backstop. Field-logged with the shape.
//   P9 THE RELIEF RACE: sectionHoldMinutes / reliefEtaMinutes are
//      the race as proven math (tested below-board numbers). The
//      LIVE loop — an attack event on an absent owner's section, a
//      relief column marching — waits on site warfare + the
//      presence layer. Nothing in v1 starts that clock; the numbers
//      are the contract it will run on.
//   P10 THE SECTION COMMAND CENTER (owner sequence, Oct 27 ~04:00):
//      setup at a section IS a sequence — (1) the party arrives;
//      (2) they set up a COMMAND CENTER on the section (the setup
//      phase, ≤ ~30 min pencil; the drain has NOT started); (3) the
//      player goes OUT ON THE GROUND — first or third person, the
//      player's choice — through the center's door (the GROUND DOOR
//      LAW: the center is the section's way back in); (4) boots in
//      the dirt, the player may set the turrets in person and sets
//      the diggers going; (5) setup complete → the drain starts.
//      The center is PENCIL-flagged as the MINI-CAMP class from the
//      forward-base design — temporary, tied to the site's life —
//      NOT a full forward base. v1 carries the sequence's TIMESTAMPS
//      in the state model (SectionWorker.setupUntil; sectionPhaseOf
//      reads setup vs working) and the both-chairs deploy door; the
//      camp as a built object, its Door, and the site ground view
//      wait on the ground layer. CORRECTION (owner Oct 27 ~04:01):
//      NO chair hierarchy — bench and boots are EQUAL ("or you can
//      do it from your command center, it doesn't matter"); the
//      sequence describes what's available, never what's required.
//
// THE 10SIX DOCTRINE (owner Oct 27 ~03:55, the section's ancestry):
//   · NO SHIELDS — no offline protection, no peace bubble, no safe
//     state. A section is hittable at all times. In the state model
//     this is structural: a section record NEVER gains a protected
//     flag — there is no field for one, and none may be added
//     without the owner's fresh ruling.
//   · OPEN TARGETING — any player's section is fair game to any
//     other player, at all times (the relief race is the defense).
//   · LEARN BY FIRE — a section's danger is DISCOVERED, not labeled:
//     no strength ratings, no danger scores on any surface. The
//     information doctrine stands: presence yes, headcount never —
//     which is why the section sheet reads worked / fully-worked and
//     never counts another colony's parties.
import { TURRETS } from "./war/beachheads";
import type { TurretSpec } from "./war/beachheads";
import { WALK_SPEED, RUN_SPEED } from "./ground/ground-model";
import { PARTY_SPEED } from "./ground/ground-party";
import { PATROL_ADVANCE_SPEED } from "./ground/ground-fight";
import { getZone, runTimerMs } from "./zones";
import {
  hashStr,
  mulberry32,
  isRetiredId,
  zoneDefFor,
  type SectionWorker,
  type SiteLife,
  type WorldSitesFile,
} from "./living-sites";
import {
  deployGate,
  turretCanFire,
  turretPackStateOf,
  type FieldedTurret,
  type PackResult,
  type TurretPackState,
} from "./turret-packs";
import { turretFeedPerFight } from "./supply-runs";
import type { GameState, Zone } from "./types";

// ---------------------------------------------------------------------------
// The law — a true section.
// ---------------------------------------------------------------------------

/** One mile, in meters. The section's side is LAW, not a balance knob. */
export const SECTION_SIDE_M = 1609.34;
export const SECTION_ACRES = 640;
export const SECTION_AREA_M2 = SECTION_SIDE_M * SECTION_SIDE_M;

/** A party of up to five works one section at once (owner's ruling). */
export const SECTION_WORKER_CAP = 5;

/** P4/P8: a seat is held for travel + setup + the run's scheduled
 *  clock × this, + grace — the bridge clock until presence-ended
 *  seats land with the run-machine refactor. */
export const SECTION_SEAT_ETA_FACTOR = 1.25;
export const SECTION_SEAT_GRACE_MS = 5 * 60_000;

/** PENCIL (owner Oct 27 ~03:49): setup can take up to ~30 minutes —
 *  the ceiling of the setup phase (travel done, diggers not yet
 *  running, NO drain). The run machine's setup phase will read this. */
export const SECTION_SETUP_MAX_MS = 30 * 60_000;

/** Sprint constants — RULED Oct 27 ~03:46 and BUILT the same night
 *  (ground crew, branch hero-sprint): burst 10.0 m/s, 6 s stamina
 *  pool, 12 s refill, 25% engage floor. Mirrored here until the
 *  branches merge and ground-model exports them (then import, don't
 *  copy). One pool ≈ 60 m; a full cycle (burst + refill-at-run)
 *  covers ~144 m per 18 s — a sustained ~8.0 m/s. */
export const SPRINT_BURST_SPEED_MS = 10.0;
export const SPRINT_POOL_SECONDS = 6;
export const SPRINT_REFILL_SECONDS = 12;
export const SPRINT_BURST_REACH_M = SPRINT_BURST_SPEED_MS * SPRINT_POOL_SECONDS;
/** Distance and time of one full burst+refill cycle at the run. */
export const SPRINT_CYCLE_M =
  SPRINT_BURST_REACH_M + RUN_SPEED * SPRINT_REFILL_SECONDS;
export const SPRINT_CYCLE_SECONDS = SPRINT_POOL_SECONDS + SPRINT_REFILL_SECONDS;

/** Deposit layout: clusters keep at least this far apart (meters), so
 *  a move between dig points is a burst + a settled run (~29 s),
 *  never a teleport hop and never a trek. PENCIL within the band the
 *  owner's clocks imply (220–380 m). */
export const DEPOSIT_MIN_SEP_M = 220;
/** GUN SEPARATION ON OPEN GROUND (owner, Nov 2 2026: "make sure the
 *  spacing is right — we are working with some room now"): two of the
 *  colony's guns on one section never stand closer than this, centre
 *  to centre. PENCIL, derived from the turret glyph at tactical
 *  scale: the ring law's centre spacing is 2·tw + 4 px (tw 22–30 px
 *  → 48–64 px), and the tactical frame lays 1,609.34 m across a
 *  phone-width canvas (~4.1 m/px at frame scale) — a gun's own
 *  footprint on that map is ~110–150 m of ground, so 150 m keeps two
 *  glyphs (and two blast/traverse circles) from touching. Deposits
 *  normally stand ≥ 220 m apart (DEPOSIT_MIN_SEP_M), so the rule
 *  only bites the degenerate spots: the same dig point twice, or a
 *  generation-fallback pair that landed close. */
export const MIN_GUN_SEPARATION_M = 150;
/** Clusters stand this far inside the section's edge at most. */
const DEPOSIT_EDGE_MARGIN_M = 90;

/** P7 (PENCIL): fed gun-power per wildcard relief step, and the cap. */
export const SECTION_POWER_PER_RELIEF_STEP = 8;
export const SECTION_MAX_RELIEF_STEPS = 2;
/** P7 (PENCIL): wildcard scientist losses × this when any fed gun
 *  engages — the guns break the attack up even when they can't turn it. */
export const SECTION_SUPPRESSION = 0.75;

// ---------------------------------------------------------------------------
// The clocks — the section measured against the hero's real speeds.
// ---------------------------------------------------------------------------

export interface SectionCrossings {
  /** Walk the mile: 1,609.34 m at 3.4 m/s ≈ 7:53. */
  heroWalkMs: number;
  /** Run the mile: at 7.0 m/s ≈ 3:50. */
  heroRunMs: number;
  /** Burst-managed: burst/refill cycles sustained ≈ 3:21 by this
   *  model (the ground crew's live measure: 3:20 — half a second of
   *  rounding over a mile; the model stands). */
  heroBurstManagedMs: number;
  /** A formed party crosses at 3.2 m/s ≈ 8:23. NOTE (sprint crew,
   *  Oct 27): PARTY_SPEED currently has no living caller — the party
   *  steps at formation speed in the ground build. This figure and
   *  the relief ETA ride the constant as a PENCIL until formation
   *  speed is re-measured live; field-logged. */
  partyMs: number;
  /** A Chorus patrol advances across at 2.4 m/s ≈ 11:11. */
  chorusPatrolMs: number;
}

/** Travel time over a distance at the burst-managed profile: burst
 *  while the pool lasts, refill while running, burst again — the
 *  sustained cycle the built sprint actually gives (measured on the
 *  ground crew's build: the mile at ~3:20, the 100 yd in ~10.2 s
 *  with a full-pool opener). */
export function burstManagedMs(distanceM: number): number {
  let d = Math.max(0, distanceM);
  let seconds = 0;
  const cycles = Math.floor(d / SPRINT_CYCLE_M);
  if (cycles > 0) {
    seconds += cycles * SPRINT_CYCLE_SECONDS;
    d -= cycles * SPRINT_CYCLE_M;
  }
  const burstLeg = Math.min(d, SPRINT_BURST_REACH_M);
  seconds += burstLeg / SPRINT_BURST_SPEED_MS + (d - burstLeg) / RUN_SPEED;
  return seconds * 1000;
}

export function sectionCrossings(): SectionCrossings {
  return {
    heroWalkMs: (SECTION_SIDE_M / WALK_SPEED) * 1000,
    heroRunMs: (SECTION_SIDE_M / RUN_SPEED) * 1000,
    heroBurstManagedMs: burstManagedMs(SECTION_SIDE_M),
    partyMs: (SECTION_SIDE_M / PARTY_SPEED) * 1000,
    chorusPatrolMs: (SECTION_SIDE_M / PATROL_ADVANCE_SPEED) * 1000,
  };
}

/** "3:50" — the sheet's clock format. */
export function fmtSectionClock(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Deposits — what's in the ground, spread around inside the section.
// The layout is world truth (deterministic per site id): the same
// section shows every visitor the same dig points. WHAT a run is paid
// stays the resolver's business — this is where the yield SITS.
// ---------------------------------------------------------------------------

export type SectionDepositKind = "embers" | "chipsets" | "warplate" | "relic-dust" | "relic-core";

export interface SectionDeposit {
  kind: SectionDepositKind;
  /** Meters east of the section's center (−side/2..+side/2). */
  x: number;
  /** Meters north of the section's center. */
  z: number;
  /** Straight-line distance from the section's center, meters. */
  fromCenterM: number;
}

/** Depth tier for layout only — mirrors forge.forgeDepthTier's bands
 *  (kept local so this module never imports the forge's chain). */
function sectionDepthTier(zone: Pick<Zone, "radiationLevel" | "risk">): number {
  if (zone.radiationLevel >= 75) return 3;
  if (zone.radiationLevel >= 60) return 2;
  if (zone.radiationLevel >= 35 || zone.risk >= 50) return 1;
  return 0;
}

/** The deposit families a section of this ground holds. Embers are
 *  everywhere (two seams); chipsets where the ground carries them;
 *  dust seams on shallow ground (the Dust Lands' sift) and in the
 *  deep; warplate seams past the shallows; a core seam only in the
 *  deep heart country (tier ≥ 2). */
export function sectionDepositKinds(zone: Zone): SectionDepositKind[] {
  const tier = sectionDepthTier(zone);
  const kinds: SectionDepositKind[] = ["embers", "embers", "relic-dust"];
  if (zone.chipsetChance > 0) kinds.push("chipsets");
  if (tier > 0) kinds.push("warplate", "relic-dust");
  if (tier >= 2) kinds.push("relic-core");
  return kinds;
}

export function sectionDeposits(zone: Zone): SectionDeposit[] {
  const kinds = sectionDepositKinds(zone);
  const rand = mulberry32(hashStr(`section:${zone.id}:deposits`));
  const half = SECTION_SIDE_M / 2 - DEPOSIT_EDGE_MARGIN_M;
  const placed: SectionDeposit[] = [];
  for (const kind of kinds) {
    let x = 0;
    let z = 0;
    for (let attempt = 0; attempt < 40; attempt++) {
      x = (rand() * 2 - 1) * half;
      z = (rand() * 2 - 1) * half;
      if (placed.every((p) => Math.hypot(p.x - x, p.z - z) >= DEPOSIT_MIN_SEP_M)) break;
    }
    placed.push({ kind, x, z, fromCenterM: Math.hypot(x, z) });
  }
  return placed;
}

export interface SectionLayout {
  deposits: SectionDeposit[];
  /** Closest pair of dig points, meters — the shortest working move. */
  minHopM: number;
  /** Mean nearest-neighbour distance, meters — the typical move. */
  meanHopM: number;
}

export function sectionLayout(zone: Zone): SectionLayout {
  const deposits = sectionDeposits(zone);
  const hops: number[] = [];
  for (const d of deposits) {
    let best = Infinity;
    for (const o of deposits) {
      if (o === d) continue;
      best = Math.min(best, Math.hypot(d.x - o.x, d.z - o.z));
    }
    if (Number.isFinite(best)) hops.push(best);
  }
  return {
    deposits,
    minHopM: hops.length ? Math.min(...hops) : 0,
    meanHopM: hops.length ? hops.reduce((a, b) => a + b, 0) / hops.length : 0,
  };
}

// ---------------------------------------------------------------------------
// Spots — where a section turret stands. The spotId rides the pack
// machine's caller seam: `section:<zoneId>:<depositIdx>`.
// ---------------------------------------------------------------------------

export const SECTION_SPOT_PREFIX = "section:";

export function sectionSpotId(zoneId: string, depositIdx: number): string {
  return `${SECTION_SPOT_PREFIX}${zoneId}:${depositIdx}`;
}

export function isSectionSpot(spotId: string): boolean {
  return typeof spotId === "string" && spotId.startsWith(SECTION_SPOT_PREFIX);
}

/** The zone a section spot belongs to (null for non-section spots). */
export function sectionZoneOfSpot(spotId: string): string | null {
  if (!isSectionSpot(spotId)) return null;
  const rest = spotId.slice(SECTION_SPOT_PREFIX.length);
  const cut = rest.lastIndexOf(":");
  if (cut < 0) return null;
  return rest.slice(0, cut) || null;
}

/** The deposit index a section spot stands at (null when unreadable). */
export function sectionDepositOfSpot(spotId: string): number | null {
  if (!isSectionSpot(spotId)) return null;
  const rest = spotId.slice(SECTION_SPOT_PREFIX.length);
  const cut = rest.lastIndexOf(":");
  if (cut < 0) return null;
  const n = Number(rest.slice(cut + 1));
  return Number.isInteger(n) && n >= 0 ? n : null;
}

// ---------------------------------------------------------------------------
// Seats — five parties on one section, counted in the world file.
// Claimed inside the launch transaction (api.ts), so the cap is a
// hard count under concurrency, never a hope.
// ---------------------------------------------------------------------------

/** The workers whose seats still hold at `now`. */
export function activeSectionWorkers(life: SiteLife | undefined | null, now: number): SectionWorker[] {
  if (!life?.section?.workers) return [];
  return life.section.workers.filter((w) => w.until > now);
}

export function sectionWorkersNow(file: WorldSitesFile, zoneId: string, now: number): SectionWorker[] {
  return activeSectionWorkers(file.lives[zoneId], now);
}

/** How long a seat holds from launch: travel + the setup allowance
 *  + the run's scheduled clock, padded (the P8 bridge) — P4: a
 *  sped-up run frees its team, not its seat. */
export function sectionSeatUntil(zone: Zone, now: number): number {
  return (
    now +
    SECTION_SETUP_MAX_MS +
    Math.round(runTimerMs(zone) * SECTION_SEAT_ETA_FACTOR) +
    SECTION_SEAT_GRACE_MS
  );
}

/** When this party's SETUP completes (owner's sequence, P10):
 *  travel (the run's own clock) + the setup phase at its pencil
 *  ceiling. Before it: the party is raising its command center and
 *  the drain has not started. After it: diggers run, drain runs. */
export function sectionSetupUntil(zone: Zone, now: number): number {
  return now + runTimerMs(zone) + SECTION_SETUP_MAX_MS;
}

/** The party's phase in the owner's sequence, read off its seat. */
export function sectionPhaseOf(worker: SectionWorker, now: number): "setup" | "working" {
  return now < worker.setupUntil ? "setup" : "working";
}

/**
 * Claim a seat on the section for one expedition. Refuses when the
 * ground is retired/unknown, or when five parties are already working
 * it. Re-claiming the same expedition's seat is idempotent. Stale
 * seats are pruned on every claim. Returns true when the seat holds.
 */
export function claimSectionSeat(
  file: WorldSitesFile,
  zoneId: string,
  expeditionId: string,
  colonyId: string,
  until: number,
  setupUntil: number,
  now: number,
): boolean {
  const life = file.lives[zoneId];
  if (!life || life.retiredAt) return false;
  const active = activeSectionWorkers(life, now);
  if (active.some((w) => w.expeditionId === expeditionId)) {
    life.section = { workers: active };
    return true;
  }
  if (active.length >= SECTION_WORKER_CAP) {
    life.section = { workers: active };
    return false;
  }
  active.push({ expeditionId, colonyId, until, setupUntil });
  life.section = { workers: active };
  return true;
}

/** Give a seat back early (a cancelled/refused launch). */
export function releaseSectionSeat(file: WorldSitesFile, zoneId: string, expeditionId: string): boolean {
  const life = file.lives[zoneId];
  if (!life?.section?.workers) return false;
  const before = life.section.workers.length;
  life.section.workers = life.section.workers.filter((w) => w.expeditionId !== expeditionId);
  return life.section.workers.length < before;
}

// ---------------------------------------------------------------------------
// Held ground + emplacement. A colony holds a section while its team
// works it, or while its own guns stand on it (P1/P3).
// ---------------------------------------------------------------------------

/** The colony's fielded turrets standing on this section. */
export function sectionTurretsOf(packState: TurretPackState, zoneId: string): FieldedTurret[] {
  return packState.fielded.filter((t) => sectionZoneOfSpot(t.spotId) === zoneId);
}

/** Does this colony hold the section right now? */
export function sectionHeldBy(state: GameState, zoneId: string): boolean {
  if (state.expeditions.some((e) => e.status === "out" && e.zoneId === zoneId)) return true;
  // THE VISIT (Site Build, Nov 7 2026): a party standing on the site
  // in person holds it while the visit stands (the record carries no
  // lease — presence is the hold; leaving closes the record) — read
  // off the state directly (site-works imports this module; no cycle).
  const visit = state.siteVisit;
  if (visit && visit.zoneId === zoneId) return true;
  // THE GARRISON (Site Build Phase 4): troops dropped on the section
  // hold it while they stand — read structurally (site-works imports
  // this module; both record shapes read, pre- and post-migration).
  const gTroops = state.siteWorks?.[zoneId]?.garrison?.troops as unknown;
  if (Array.isArray(gTroops) && gTroops.some((c) => ((c as { count?: number }).count ?? 0) > 0)) return true;
  if (gTroops && typeof gTroops === "object" && Object.values(gTroops as Record<string, number>).some((n) => n > 0)) return true;
  const packs = turretPackStateOf(state);
  return packs.fielded.some(
    (t) => sectionZoneOfSpot(t.spotId) === zoneId && t.status === "live",
  );
}

/** Resolve a zone id to its definition: catalog first, then the risen
 *  ground on the colony's ecology snapshot. */
export function sectionZoneFor(state: GameState, zoneId: string): Zone | null {
  return zoneDefFor(state.siteEcology, zoneId) ?? getZone(zoneId) ?? null;
}

export interface SectionDeployRequest {
  kind: string;
  zoneId: string;
  depositIdx: number;
  chair: "bench" | "ground";
}

/**
 * THE SPACING VERDICT for one prospective section gun: the plain
 * refusal line when a gun of the colony's already stands within
 * MIN_GUN_SEPARATION_M of the target deposit, else null. Pure read —
 * the deploy gate speaks it before anything is spent, and any
 * surface that previews a spot can speak the same line.
 */
export function sectionSeparationRefusal(
  state: GameState,
  zone: Zone,
  depositIdx: number,
): string | null {
  const deposits = sectionDeposits(zone);
  const target = deposits[depositIdx];
  if (!target) return null;
  const packs = turretPackStateOf(state);
  for (const t of sectionTurretsOf(packs, zone.id)) {
    const otherIdx = sectionDepositOfSpot(t.spotId);
    if (otherIdx === null) continue;
    const other = deposits[otherIdx];
    if (!other) continue;
    const d = Math.hypot(other.x - target.x, other.z - target.z);
    if (d < MIN_GUN_SEPARATION_M) {
      const name = sectionTurretSpec(t.kind)?.name ?? t.kind;
      return d < 1
        ? `Your ${name} already stands on that dig point — one gun to a spot; the ground will not take two.`
        : `Too close to your ${name} — it stands ${Math.round(d)} m off, and guns need ${MIN_GUN_SEPARATION_M} m between them for blast and traverse room. Pick a spot further along the section.`;
    }
  }
  return null;
}

/**
 * The section deploy gate — every refusal the player can hit, checked
 * WITHOUT consuming anything (the engine's verb re-checks through the
 * pack gate before it spends the pack). On success, `spotId` is the
 * exact spot the pack machine should deploy to.
 */
export function sectionDeployGate(
  state: GameState,
  level: number,
  req: SectionDeployRequest,
): PackResult & { spotId?: string } {
  const packs = turretPackStateOf(state);
  const zone = sectionZoneFor(state, req.zoneId);
  if (!zone) return { ok: false, error: "No such site — the section can't be found." };
  if (state.siteEcology && isRetiredId(state.siteEcology, req.zoneId)) {
    return { ok: false, error: `${zone.name} is spent — its section is gone with the ground. New ground rises on the slot.` };
  }
  const deposits = sectionDeposits(zone);
  if (!Number.isInteger(req.depositIdx) || req.depositIdx < 0 || req.depositIdx >= deposits.length) {
    return { ok: false, error: "That dig point isn't on this section — the guns stand at a deposit, where the work is." };
  }
  if (!sectionHeldBy(state, req.zoneId)) {
    return {
      ok: false,
      error: "Your party isn't holding that section. Turrets go up under a working party's guard — or beside guns of yours already standing there.",
    };
  }
  // THE SPACING LAW (owner, Nov 2 2026): open ground is worked with
  // room now — a new gun never crowds one already standing.
  const separation = sectionSeparationRefusal(state, zone, req.depositIdx);
  if (separation) return { ok: false, error: separation };
  const spotId = sectionSpotId(req.zoneId, req.depositIdx);
  const gate = deployGate(packs, level, { kind: req.kind, spotId, held: true, chair: req.chair });
  if (!gate.ok) return gate;
  return { ok: true, spotId };
}

// ---------------------------------------------------------------------------
// The defense — the Chorus meets the guns first.
// Called by engine.resolveExpedition when the wildcard fires on a run
// whose colony holds guns on that run's section. PAYS THE FEED at the
// moment of the fight (P5), in fielded order, until the stores run
// dry; a gun it cannot feed is SILENT and NAMED (the Supply Law).
// ---------------------------------------------------------------------------

export type SectionSeverity = "lost" | "mauled" | "bumped";

const SEVERITY_LADDER: readonly SectionSeverity[] = ["bumped", "mauled", "lost"];

export function shiftSeverity(wc: SectionSeverity, steps: number): SectionSeverity | null {
  const idx = SEVERITY_LADDER.indexOf(wc);
  const next = idx - Math.max(0, steps);
  return next < 0 ? null : SEVERITY_LADDER[next];
}

export interface SectionDefenseResult {
  /** At least one fed gun fired. */
  engaged: boolean;
  /** Σ power of the guns that were fed and fired. */
  fedPower: number;
  /** Relief steps the battery bought (0..SECTION_MAX_RELIEF_STEPS). */
  steps: number;
  /** The severity the Chorus brought, before the guns spoke. */
  shiftedFrom: SectionSeverity;
  /** The severity after the guns (null = driven off entirely). */
  shiftedTo: SectionSeverity | null;
  /** Weapon guns that stood LIVE but went unfed — named silences. */
  silentNames: string[];
  /** Guns that fired, by their stamped names. */
  fedNames: string[];
  /** Supplies eaten as feed for this fight. */
  feedPaid: number;
}

/** The array spec for a fielded kind (null for a kind off the roster). */
export function sectionTurretSpec(kind: string): TurretSpec | null {
  return (TURRETS as Record<string, TurretSpec>)[kind] ?? null;
}

/** A kind's reach in meters off the roster (0 for service pieces
 *  and kinds off the roster) — the one number every range fact
 *  below derives from (turrets.md §12). */
export function turretRangeM(kind: string): number {
  return sectionTurretSpec(kind)?.rangeM ?? 0;
}

/** A gun's disc measured in SECTIONS of ground — π r² against the
 *  section's own area, UNCAPPED. Two facts live here and the sheet
 *  keeps them separate (§12): a share below 1 is coverage OF its
 *  section; a count above 1 is a disc that spills across its
 *  neighbours. The Trebuchet's disc is ≈28 sections. */
export function turretDiscSections(kind: string): number {
  const r = turretRangeM(kind);
  if (r <= 0) return 0;
  return (Math.PI * r * r) / SECTION_AREA_M2;
}

/** A gun's reach in section-widths — how many sections across its
 *  fire can fall (the Trebuchet: 3). The neighbour's fact (§12's
 *  transparency ruling): not how much ground the disc covers,
 *  but how far from its mount the shells can land. */
export function turretReachSections(kind: string): number {
  const r = turretRangeM(kind);
  if (r <= 0) return 0;
  return r / SECTION_SIDE_M;
}

/** Reach in plain miles for the sheet — the section IS a mile, so
 *  this is the same number as turretReachSections read as miles:
 *  "3", "1.5", "0.25". Neighbours read miles, not meters (§12). */
export function fmtReachMiles(rangeM: number): string {
  if (rangeM <= 0) return "0";
  const mi = rangeM / SECTION_SIDE_M;
  return String(Math.round(mi * 100) / 100);
}

/** A section gun's field of fire as a share of ITS OWN section —
 *  the capped half of the geometry of P6: coverage of the home
 *  section only. What reaches past it is turretDiscSections /
 *  turretReachSections, and the sheet says both (§12). */
export function turretCoverageFrac(kind: string): number {
  return Math.min(1, turretDiscSections(kind));
}

export function sectionDefense(
  state: GameState,
  zoneId: string,
  wc: SectionSeverity,
  now: number,
  /**
   * THE FEED SOURCE (Site Build, Nov 7 2026 — the brief's pencil,
   * named): when the colony works this site in person (a site-works
   * record stands), the caller passes a payer that draws the gun's
   * feed from the SITE POOL — the kitty pattern on the ground where
   * the gun stands. Absent: the classic read, feed from the colony's
   * home stores, byte-for-byte the behavior this judge always had.
   * Either way the debit is all-or-nothing per gun: a gun the source
   * cannot feed is SILENT and NAMED (the Supply Law). The payer also
   * hears the gun's name, so its ledger can name what it fed.
   */
  feedSource?: (feed: number, gunName: string) => boolean,
): SectionDefenseResult {
  const packs = turretPackStateOf(state);
  const guns = sectionTurretsOf(packs, zoneId).filter((t) => {
    const spec = sectionTurretSpec(t.kind);
    return !!spec && spec.weapon && spec.power > 0 && turretCanFire(t, now);
  });
  const result: SectionDefenseResult = {
    engaged: false,
    fedPower: 0,
    steps: 0,
    shiftedFrom: wc,
    shiftedTo: wc,
    silentNames: [],
    fedNames: [],
    feedPaid: 0,
  };
  const payFeed = (feed: number, gunName: string): boolean => {
    if (feedSource) return feedSource(feed, gunName);
    if (state.resources.supplies < feed) return false;
    state.resources.supplies -= feed;
    return true;
  };
  for (const gun of guns) {
    const spec = sectionTurretSpec(gun.kind)!;
    const feed = turretFeedPerFight(gun.kind);
    if (payFeed(feed, spec.name)) {
      result.feedPaid += feed;
      result.fedPower += spec.power;
      result.fedNames.push(spec.name);
    } else {
      result.silentNames.push(spec.name);
    }
  }
  if (result.fedNames.length > 0) {
    result.engaged = true;
    result.steps = Math.min(
      SECTION_MAX_RELIEF_STEPS,
      Math.floor(result.fedPower / SECTION_POWER_PER_RELIEF_STEP),
    );
    result.shiftedTo = shiftSeverity(wc, result.steps);
  }
  if (result.fedPower > 0 || result.silentNames.length > 0 || result.feedPaid > 0) {
    state.turretPacks = packs;
  }
  return result;
}

// ---------------------------------------------------------------------------
// RUINS + P2 — the retirement sweep. Ground that retires takes its
// section guns with it: removed from the fielded array, named for
// the log, no pack refunded (the destroyed-turret law). And the fall
// leaves RUINS (owner Oct 27 ~03:51): "the returning owner arrives
// to see the results — or I should say, the RUINS." A ruin is a
// recorded aftermath on the colony's state — kin to husks — that
// surfaces where the owner looks at the slot again; the guns are
// never just silently deleted. Cause "overrun" is RESERVED for the
// live relief race (a battery that falls to an attacker while
// relief is on the road) — v1's only fall is retired ground.
// Reads the colony's attached ecology snapshot — no snapshot, no
// sweep (never invent).
// ---------------------------------------------------------------------------

export interface SectionRuin {
  zoneId: string;
  /** The site's name as the owner knew it. */
  zoneName: string;
  /** Epoch ms the ruin was recorded (when the sweep found it). */
  at: number;
  /** The guns that went down, by their stamped names. */
  lostGuns: string[];
  /** "retired" in v1; "overrun" reserved for the relief race. */
  cause: "retired" | "overrun";
}

/** The most recent ruin this colony carries for a zone, if any. */
export function sectionRuinFor(state: GameState, zoneId: string): SectionRuin | null {
  const ruins = state.sectionRuins ?? [];
  for (let i = ruins.length - 1; i >= 0; i--) {
    if (ruins[i].zoneId === zoneId) return ruins[i];
  }
  return null;
}

const SECTION_RUIN_KEEP = 20;

export function sweepSectionTurrets(state: GameState, now: number = Date.now()): { kind: string; zoneId: string }[] {
  const snap = state.siteEcology;
  if (!snap) return [];
  const packs = turretPackStateOf(state);
  const lost: { kind: string; zoneId: string }[] = [];
  packs.fielded = packs.fielded.filter((t) => {
    const zoneId = sectionZoneOfSpot(t.spotId);
    if (!zoneId) return true;
    if (snap.lives[zoneId]?.retiredAt) {
      lost.push({ kind: t.kind, zoneId });
      return false;
    }
    return true;
  });
  if (lost.length > 0) {
    state.turretPacks = packs;
    // Record the ruins — grouped by zone, one aftermath per fall.
    const byZone = new Map<string, string[]>();
    for (const l of lost) {
      const name = sectionTurretSpec(l.kind)?.name ?? l.kind;
      byZone.set(l.zoneId, [...(byZone.get(l.zoneId) ?? []), name]);
    }
    const ruins = [...(state.sectionRuins ?? [])];
    for (const [zoneId, guns] of byZone) {
      ruins.push({
        zoneId,
        zoneName: snap.risen[zoneId]?.name ?? zoneId,
        at: now,
        lostGuns: guns,
        cause: "retired",
      });
    }
    state.sectionRuins = ruins.slice(-SECTION_RUIN_KEEP);
  }
  return lost;
}

// ---------------------------------------------------------------------------
// THE RELIEF RACE (owner amendment Oct 27 ~03:49) — the section's
// guns buy time; the relief column spends it travelling. Both sides
// measured in the same honest units: the attacker's advance speed
// across a true mile of ground, the column's formed-troop speed over
// a stated distance. NO TELEPORT, on either side. P9: this is the
// contract the live attack loop will run on — v1 proves the math.
// ---------------------------------------------------------------------------

/** Minutes an unopposed attacker needs just to CROSS the section at
 *  patrol advance: 1,609.34 m ÷ 2.4 m/s ≈ 11.2 min. The floor of any
 *  hold — the guns start with the ground itself. */
export function sectionCrossingMinutes(): number {
  return SECTION_SIDE_M / PATROL_ADVANCE_SPEED / 60;
}

export interface SectionHold {
  /** Minutes the battery holds the section (Infinity when it holds). */
  minutes: number;
  /** True when the battery meets the force on even-or-better terms
   *  (battery ≥ 2× the force) — the section does not fall to this
   *  force; the race is not run. PENCIL threshold. */
  holds: boolean;
}

/**
 * How long a section battery holds against an attacking force.
 * PENCIL model, on the array's own power scale: hold time is the
 * crossing time stretched by the battery's weight against the force
 * — hold = crossing × (1 + battery/force). NOT a fixed grace timer
 * (owner Oct 27 ~03:51): the ATTACKER's strength compresses it. A
 * battery equal to the force doubles the crossing (~22 min); half
 * the force buys ~17 min; a heavy hitter (10× the battery) squeezes
 * the hold to ~12 min — the guns are finished barely past the bare
 * crossing, long before any relief column can arrive. No guns at
 * all still costs the attacker the crossing itself. Feed is the
 * live constraint underneath this: an unfed battery's real hold is
 * the crossing alone (sectionDefense owns that truth run by run;
 * this estimate assumes the guns are fed).
 */
export function sectionHoldMinutes(batteryPower: number, forcePower: number): SectionHold {
  const crossing = sectionCrossingMinutes();
  const battery = Math.max(0, batteryPower);
  const force = Math.max(0, forcePower);
  if (force <= 0) return { minutes: Infinity, holds: true };
  if (battery >= force * 2) return { minutes: Infinity, holds: true };
  return { minutes: crossing * (1 + battery / force), holds: false };
}

/** Minutes for a relief column to cover a stated distance at formed
 *  party speed (3.2 m/s): 1 km ≈ 5.2 min, 5 km ≈ 26 min, 10 km ≈ 52
 *  min. Distance is the caller's truth — the abstract layer carries
 *  no inter-site geometry yet, so no distance is invented here.
 *  SPEED SEAM (flagged, not hidden): PARTY_SPEED has no living
 *  caller in the ground build today (the party steps at formation
 *  speed) — the speed is a parameter precisely so the re-measured
 *  formation speed drops in without touching the race. */
export function reliefEtaMinutes(distanceM: number, speedMs: number = PARTY_SPEED): number {
  if (distanceM <= 0) return 0;
  return distanceM / Math.max(0.1, speedMs) / 60;
}

export interface ReliefRace {
  hold: SectionHold;
  reliefMinutes: number;
  /** The column arrives while the guns still stand. */
  reliefInTime: boolean;
  /** Minutes of slack (negative = how late the column is). */
  slackMinutes: number;
}

/** The race, judged: the battery's hold against the column's road. */
export function reliefRace(batteryPower: number, forcePower: number, distanceM: number): ReliefRace {
  const hold = sectionHoldMinutes(batteryPower, forcePower);
  const reliefMinutes = reliefEtaMinutes(distanceM);
  return {
    hold,
    reliefMinutes,
    reliefInTime: reliefMinutes <= hold.minutes,
    slackMinutes: hold.minutes - reliefMinutes,
  };
}
