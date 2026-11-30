// LIVING SITES — the shared ecology of the Shatterlands
// (design/living-sites.md; BUILD CALLED by the owner Oct 24 2026).
//
// Doctrine, from the spec, that this module is the keeper of:
//   • Sites are SHARED world ground. Every player's runs on this world
//     spend the same site's CAPACITY — "all it can give."
//   • Each site carries a VELOCITY — how fast its cycle runs. A fast
//     site pays hot, thins quick, comes back quick; a slow site is the
//     long burn. Velocity here sets how fast feeding spends the site.
//   • A spent site RETIRES: no longer launchable, marked spent for a
//     short grace, then gone. NEW ground rises on its slot to replace
//     it, so the country's site count stays whole.
//   • THE IMPARTIALITY LAW: retirement and replacement are TOTALLY
//     RANDOM. No hand picks which site dies or where the new one
//     rises — not even the owner's. There is no admin surface here,
//     no directed closing, no override. A directed closure a player
//     cannot negotiate would be tampering with the game.
//   • NO CAMPING SPOTS: capacity only ever drains. There is NO regen,
//     no rest bonus, no fountain back to full — a replacement is a
//     NEW site with its own life, never the old one refilled.
//   • THE FINISHER'S PRIZE: the run whose spend crosses zero earns a
//     guaranteed warplate drop (paid by the engine at resolve, off the
//     flag this module's spend records — exactly one finisher, ever).
//   • THE STABILITY READ: players see WORDS (Sound / Thinning /
//     Fading / Critical / Spent), never a countdown, never the exact
//     capacity — see stabilityBand(). The exact numbers live only in
//     this file's state, server-side.
//
// This module is pure: it holds no I/O. The server persists
// WorldSitesFile through game/store.ts (one versioned document per
// world — a deployment IS one world, see world-config.ts) and applies
// spends inside a transaction, so two runs finishing in the same tick
// still produce exactly one finisher.
//
// CALIBRATION (owner's red pen — these are the starting numbers):
//   Capacity is denominated in nominal ember-units and sized in
//   "standard runs": one standard run = a 2-scientist crew
//   (scientistYieldFactor(2) = 1.5) at velocity 1 spending
//   emberYield × 1.5. A site holds CAPACITY_RUNS of those by depth
//   class before it retires:
//     near/backyard (mild, range < 60)  — 26 runs
//     mid (mild far, or warm radiation) — 20 runs
//     deep (radiation ≥ DEEP 35)       — 15 runs
//   With a handful of crews feeding one backyard site a few times a
//   day, that is DAYS of life — not minutes, not months. Deep sites
//   see fewer, slower runs (hours each, gear-gated), so fewer runs
//   still read as a long burn.
//   Velocity bands (drawn per site at birth): 0.7 slow (30%),
//   1.0 standard (45%), 1.4 swift (25%) — spend is multiplied by it.
//   Richness (what a run pays, and what the yield line quotes) slides
//   with remaining life: full ground pays ×1.20, the last dregs ×0.60.

import { ZONES } from "./zones";
import { scientistYieldFactor } from "./engine";
import type { RaceId, Zone } from "./types";

/** engine.ts DEEP — radiation at/above this is a deep (hangar) site. */
const DEEP_RAD = 35;

// ---------------------------------------------------------------------------
// Calibration constants (see the header — the owner's red pen owns these)
// ---------------------------------------------------------------------------

/** Standard runs of capacity by depth class. */
export const SITE_CAPACITY_RUNS = { near: 26, mid: 20, deep: 15 } as const;
/** The reference crew for one "standard run" of spend. */
export const SITE_REFERENCE_SCIENTISTS = 2;
/** Velocity bands and their birth weights: [velocity, weight]. */
export const SITE_VELOCITY_BANDS: readonly (readonly [number, number])[] = [
  [0.7, 0.3],
  [1.0, 0.45],
  [1.4, 0.25],
];
/** Richness at a full site / at the last dregs (linear in between). */
export const RICHNESS_CEILING = 1.2;
export const RICHNESS_FLOOR = 0.6;
/** Stability band edges, as remaining-capacity fractions. Words only —
 *  the read never shows these numbers to a player. */
export const STABILITY_EDGES = { sound: 0.55, thinning: 0.3, fading: 0.12 } as const;
/** How long a retired site stays visible as spent before it is gone. */
export const RETIRED_GRACE_MS = 24 * 60 * 60 * 1000;
/** The spend ledger is idempotency memory, not history: keep it small. */
export const SPEND_LEDGER_CAP = 400;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** SITE SECTIONS (owner Oct 27 2026): one party's seat on a section —
 *  claimed inside the launch transaction so five parties is a hard
 *  count, held until the run's own clock runs out (site-sections.ts
 *  owns the seat law: expiry, grace, the pencils). */
export interface SectionWorker {
  expeditionId: string;
  colonyId: string;
  /** Epoch ms after which the seat reads empty. */
  until: number;
  /** The owner's setup sequence (Oct 27 2026): travel first, then
   *  the command center goes up (≤ ~30 min, pencil) — the party is
   *  in SETUP until this moment and WORKING after it. The drain
   *  belongs to the working phase (P8: the run machine still spends
   *  at launch in v1; this timestamp is the seam it will read). */
  setupUntil: number;
}

export interface SiteLife {
  /** The site this life belongs to (a catalog id, or a risen id). */
  zoneId: string;
  /** SITE SECTIONS (owner Oct 27 2026): the parties working this
   *  site's section right now. Optional — ground that predates the
   *  section law carries none until the first party claims a seat. */
  section?: { workers: SectionWorker[] };
  /** The catalog slot this site holds — replacements keep the slot. */
  slotId: string;
  /** 0 = the catalog site itself; 1+ = risen replacements. */
  generation: number;
  capacityMax: number;
  capacityLeft: number;
  velocity: number;
  bornAt: number;
  /** Set when the site's capacity crossed zero. Null while it lives. */
  retiredAt: number | null;
  /** The expedition whose spend retired it (the finisher), if any. */
  finisherExpeditionId?: string;
}

export interface SpendRecord {
  finisher: boolean;
  /** The richness factor quoted to (and paid to) that run. */
  richness: number;
  at: number;
}

export interface WorldSitesFile {
  version: 1;
  /** Every site's life, keyed by zone id (currents and grace ghosts). */
  lives: Record<string, SiteLife>;
  /** Generated zone definitions for risen sites, keyed by zone id. */
  risen: Record<string, Zone>;
  /** expeditionId → the spend verdict it was given (idempotency). */
  spends: Record<string, SpendRecord>;
}

export interface SpendVerdict {
  finisher: boolean;
  richness: number;
  /** True when the site was already retired — the launch must refuse. */
  retired: boolean;
}

/** What the client is allowed to see: lives + risen definitions. The
 *  spend ledger (exact capacities per run) never leaves the server. */
export interface SiteEcologySnapshot {
  lives: Record<string, SiteLife>;
  risen: Record<string, Zone>;
}

export type StabilityBand = "sound" | "thinning" | "fading" | "critical" | "spent";

// ---------------------------------------------------------------------------
// Deterministic randomness (the game's own dice — seeded, reproducible;
// impartiality means the dice pick, and the dice are auditable)
// ---------------------------------------------------------------------------

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Site arithmetic
// ---------------------------------------------------------------------------

export type SiteDepthClass = "near" | "mid" | "deep";

export function depthClassOf(zone: Pick<Zone, "radiationLevel" | "range">): SiteDepthClass {
  if (zone.radiationLevel >= DEEP_RAD) return "deep";
  if (zone.range >= 60 || zone.radiationLevel >= 20) return "mid";
  return "near";
}

/** A site's whole capacity, in nominal ember-units. */
export function capacityFor(zone: Zone): number {
  const runs = SITE_CAPACITY_RUNS[depthClassOf(zone)];
  return Math.round(zone.emberYield * scientistYieldFactor(SITE_REFERENCE_SCIENTISTS) * runs);
}

function drawVelocity(rng: () => number): number {
  let roll = rng();
  for (const [velocity, weight] of SITE_VELOCITY_BANDS) {
    if (roll < weight) return velocity;
    roll -= weight;
  }
  return 1;
}

/** Remaining-life fraction 0..1 (0 for a retired or empty site). */
export function remainingFraction(life: SiteLife | null | undefined): number {
  if (!life || life.capacityMax <= 0) return 0;
  return Math.max(0, Math.min(1, life.capacityLeft / life.capacityMax));
}

/** What the ground pays right now, as a multiplier on the nominal
 *  tables: full ground is rich, dying ground is thin. A missing life
 *  (ecology not attached — tests, pre-build saves) reads as neutral. */
export function richnessFactor(life: SiteLife | null | undefined): number {
  if (!life) return 1;
  if (life.retiredAt) return RICHNESS_FLOOR;
  return RICHNESS_FLOOR + (RICHNESS_CEILING - RICHNESS_FLOOR) * remainingFraction(life);
}

// ---------------------------------------------------------------------------
// FLUCTUATION (Site Build Phase 5 — Hans's doctrine: sites FLUCTUATE
// over time). The remaining-life slide above is the site's long arc;
// this is its weather: a slow deterministic cycle on the richness,
// per site, on a clock. The same cycle must read identically
// everywhere (quote, spend, bench, machine), so it is a pure
// function of the site's id and the hour — no state, no storage.
//
// PENCILS (named for Hans's grade): the swing is ±25% around the
// life factor; the period is 6 hours; each site's phase is seeded
// from its id so neighbours are not in lockstep.
// ---------------------------------------------------------------------------

export const FLUCTUATION_AMP = 0.25;
export const FLUCTUATION_PERIOD_MS = 6 * 3_600_000;

function fluctuationPhase(seedKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    h ^= seedKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) / 4294967295) * Math.PI * 2;
}

/** The cycle multiplier at a moment: 1 ± AMP, smooth, deterministic. */
export function cycleFactor(seedKey: string, now: number): number {
  const t = (now / FLUCTUATION_PERIOD_MS) * Math.PI * 2 + fluctuationPhase(seedKey);
  return 1 + FLUCTUATION_AMP * Math.sin(t);
}

/** Which way the cycle is turning at a moment (words for the bench). */
export function cycleSlope(seedKey: string, now: number): "rising" | "falling" {
  const t = (now / FLUCTUATION_PERIOD_MS) * Math.PI * 2 + fluctuationPhase(seedKey);
  return Math.cos(t) >= 0 ? "rising" : "falling";
}

/** THE richness read, whole: the life factor riding its cycle.
 *  Every surface that quotes or pays richness reads this (the
 *  launch quote, both spends, the bench, the machines) — one
 *  number, everywhere, at any given moment. The legacy edge reads
 *  hold exactly: no life attached stays NEUTRAL 1 (no ground, no
 *  weather) and retired ground stays the bare FLOOR. */
export function richnessNow(life: SiteLife | null | undefined, seedKey: string, now: number): number {
  if (!life) return 1;
  if (life.retiredAt) return RICHNESS_FLOOR;
  return richnessFactor(life) * cycleFactor(seedKey, now);
}

/** The stability read — WORDS, never numbers (spec: no countdown, no
 *  exact expiry; a fading site begs to be finished, that's all a
 *  player is told). */
export function stabilityBand(life: SiteLife | null | undefined): StabilityBand {
  if (!life) return "sound";
  if (life.retiredAt) return "spent";
  const f = remainingFraction(life);
  if (f > STABILITY_EDGES.sound) return "sound";
  if (f > STABILITY_EDGES.thinning) return "thinning";
  if (f > STABILITY_EDGES.fading) return "fading";
  return "critical";
}

/** How much one run spends: the site's nominal yield for that crew,
 *  run through the site's velocity. The ground is worked whether or
 *  not the haul makes it home — spend is the working, not the keeping. */
export function spendUnits(zone: Zone, life: SiteLife, scientists: number): number {
  return zone.emberYield * scientistYieldFactor(Math.max(1, scientists)) * life.velocity;
}

// ---------------------------------------------------------------------------
// The file: birth, lookup, spend
// ---------------------------------------------------------------------------

export function emptyWorldSites(): WorldSitesFile {
  return { version: 1, lives: {}, risen: {}, spends: {} };
}

function birthLife(zone: Zone, slotId: string, generation: number, now: number, rng: () => number): SiteLife {
  return {
    zoneId: zone.id,
    slotId,
    generation,
    capacityMax: capacityFor(zone),
    capacityLeft: capacityFor(zone),
    velocity: drawVelocity(rng),
    bornAt: now,
    retiredAt: null,
  };
}

/** The catalog slot a zone id belongs to (risen ids are `<slot>~<gen>`;
 *  catalog ids never contain "~"). */
export function slotIdOf(zoneId: string): string {
  if (ZONES.some((z) => z.id === zoneId)) return zoneId;
  const cut = zoneId.lastIndexOf("~");
  return cut > 0 ? zoneId.slice(0, cut) : zoneId;
}

export function lifeFor(
  file: WorldSitesFile | SiteEcologySnapshot | null | undefined,
  zoneId: string,
): SiteLife | null {
  return file?.lives[zoneId] ?? null;
}

/** Any site's definition — catalog, risen current, or grace ghost. */
export function zoneDefFor(
  file: WorldSitesFile | SiteEcologySnapshot | null | undefined,
  zoneId: string,
): Zone | undefined {
  return ZONES.find((z) => z.id === zoneId) ?? file?.risen[zoneId];
}

export function isRetiredId(file: WorldSitesFile | SiteEcologySnapshot | null | undefined, zoneId: string): boolean {
  return !!file?.lives[zoneId]?.retiredAt;
}

/** The site currently holding a slot (every slot always holds one). */
export function currentLifeForSlot(file: WorldSitesFile | SiteEcologySnapshot, slotId: string): SiteLife | null {
  for (const life of Object.values(file.lives)) {
    if (life.slotId === slotId && !life.retiredAt) return life;
  }
  return null;
}

export function currentZoneForSlot(
  file: WorldSitesFile | SiteEcologySnapshot,
  slotId: string,
): Zone | undefined {
  const life = currentLifeForSlot(file, slotId);
  return life ? zoneDefFor(file, life.zoneId) : ZONES.find((z) => z.id === slotId);
}

/** Every slot's current site, in catalog order — the living catalog. */
export function currentZones(file: WorldSitesFile | SiteEcologySnapshot): Zone[] {
  return ZONES.map((z) => currentZoneForSlot(file, z.id)).filter((z): z is Zone => !!z);
}

/** Retired sites still inside their grace window, with their lives. */
export function ghostLives(file: WorldSitesFile | SiteEcologySnapshot, now: number): SiteLife[] {
  return Object.values(file.lives).filter(
    (l) => l.retiredAt !== null && now - l.retiredAt < RETIRED_GRACE_MS,
  );
}

/** Fill in any missing slot lives, retire any life found spent but
 *  unretired (a safety net — spends retire atomically; this only fires
 *  on a hand-touched or legacy file), and prune the spend ledger and
 *  long-gone ghosts. Idempotent; returns whether anything changed. */
export function ensureWorldSites(input: WorldSitesFile | null | undefined, now: number): { file: WorldSitesFile; changed: boolean } {
  const file: WorldSitesFile =
    input && input.version === 1 ? input : emptyWorldSites();
  let changed = !input || input.version !== 1;

  for (const zone of ZONES) {
    const current = currentLifeForSlot(file, zone.id);
    if (current && current.capacityLeft <= 0) {
      // Safety net: a life found spent but unretired still retires and
      // is replaced (spends retire atomically, so this only fires on a
      // hand-touched or legacy file).
      retireLife(file, current, now, `seed-${current.zoneId}`);
      changed = true;
    } else if (!current) {
      const rng = mulberry32(hashStr(`birth:${zone.id}`));
      file.lives[zone.id] = birthLife(zone, zone.id, 0, now, rng);
      changed = true;
    }
  }

  // Prune ghosts past their grace — the ground is simply gone.
  for (const [id, life] of Object.entries(file.lives)) {
    if (life.retiredAt !== null && now - life.retiredAt >= RETIRED_GRACE_MS) {
      delete file.lives[id];
      changed = true;
    }
  }
  // Prune the spend ledger to the newest SPEND_LEDGER_CAP records.
  const spendIds = Object.keys(file.spends);
  if (spendIds.length > SPEND_LEDGER_CAP) {
    spendIds
      .sort((a, b) => (file.spends[a].at ?? 0) - (file.spends[b].at ?? 0))
      .slice(0, spendIds.length - SPEND_LEDGER_CAP)
      .forEach((id) => delete file.spends[id]);
    changed = true;
  }
  return { file, changed };
}

// ---------------------------------------------------------------------------
// Replacement generation — the game raises new ground; no hand aims it
// ---------------------------------------------------------------------------

const NAME_A = [
  "Ashen", "Broken", "Cinder", "Drowned", "Ember", "Fallen", "Glass",
  "Hollow", "Iron", "Low", "Pale", "Quiet", "Rust", "Salt", "Scorched",
  "Silent", "Sunken", "Thorn", "Umbral", "Verdant", "Weeping", "Wild",
] as const;
const NAME_B = [
  "Altars", "Barrens", "Causeway", "Choir", "Cisterns", "Crossing",
  "Downs", "Ferry", "Fields", "Foundry", "Garden", "Hollows", "Kilns",
  "Lattice", "Marsh", "Mills", "Orchards", "Pits", "Reach", "Relays",
  "Roosts", "Shallows", "Spires", "Stairs", "Tiers", "Vaults",
  "Warrens", "Works", "Yards",
] as const;
const FLAVORS = [
  "New ground, risen where the old site gave out — barely scratched, and it pays like young country.",
  "Fresh country. Nobody's charts agree on what sleeps here yet.",
  "When the land finished with its last site, this pushed up in its place, full measure and unworked.",
  "Unworked ground — the pickings here are whatever the deep left near the surface.",
  "It rose out of the churn: same country, new face, seams still warm.",
  "Fresh seams and unlooted dark. Young ground, and it pays like it.",
] as const;
const RACE_IDS: readonly RaceId[] = ["grays", "nephilim", "draconians", "anunnaki", "ashtar", "watchers"];

function vary(rng: () => number, base: number, pct: number, min: number, max: number): number {
  const v = base * (1 + (rng() * 2 - 1) * pct);
  return Math.max(min, Math.min(max, v));
}

/** A replacement site for a slot: same depth-class ground (the slot's
 *  country), fresh name/owner/flavor, stats varied around the slot's.
 *  Every choice comes from `rng` — the game's dice, nobody's hand. */
export function generateReplacementDef(slotZone: Zone, newId: string, rng: () => number, takenNames: Set<string>): Zone {
  let name = "";
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = `${rng() < 0.55 ? "The " : ""}${NAME_A[Math.floor(rng() * NAME_A.length)]} ${NAME_B[Math.floor(rng() * NAME_B.length)]}`;
    if (!takenNames.has(candidate)) {
      name = candidate;
      break;
    }
    name = candidate;
  }
  let owner: Zone["owner"];
  if (slotZone.owner === "special") {
    owner = "special";
  } else if (slotZone.owner === "shared") {
    owner = rng() < 0.5 ? "shared" : RACE_IDS[Math.floor(rng() * RACE_IDS.length)];
  } else {
    const roll = rng();
    owner = roll < 0.5 ? slotZone.owner : roll < 0.8 ? RACE_IDS[Math.floor(rng() * RACE_IDS.length)] : "shared";
  }
  const deep = slotZone.radiationLevel >= DEEP_RAD;
  const radiationLevel = deep
    ? Math.round(vary(rng, Math.max(DEEP_RAD, slotZone.radiationLevel), 0.25, DEEP_RAD, 72))
    : slotZone.radiationLevel > 0
      ? Math.round(vary(rng, slotZone.radiationLevel, 0.4, 0, DEEP_RAD - 1))
      : Math.round(vary(rng, 6, 0.9, 0, 14));
  return {
    id: newId,
    name,
    owner,
    risk: Math.round(vary(rng, slotZone.risk, 0.18, 3, 97)),
    radiationLevel,
    range: Math.round(vary(rng, slotZone.range, 0.15, 5, 98)),
    quiet: Math.round(vary(rng, slotZone.quiet, 0.2, 0, 100)),
    baseDurationMs: slotZone.baseDurationMs,
    emberYield: Math.max(4, Math.round(vary(rng, slotZone.emberYield, 0.15, 4, 400))),
    chipsetChance: Math.round(vary(rng, slotZone.chipsetChance, 0.25, 0.02, 0.9) * 100) / 100,
    corruptionRisk: Math.round(vary(rng, slotZone.corruptionRisk, 0.25, 0, 0.9) * 100) / 100,
    chorusRisk: Math.round(vary(rng, slotZone.chorusRisk, 0.25, 0, 0.9) * 100) / 100,
    flavor: FLAVORS[Math.floor(rng() * FLAVORS.length)],
  };
}

/** Retire a life and raise its replacement on the same slot. The dice
 *  are seeded from the event itself (site + generation + moment), so
 *  no caller can steer what rises. */
function retireLife(file: WorldSitesFile, life: SiteLife, now: number, finisherExpeditionId?: string): SiteLife {
  life.retiredAt = now;
  if (finisherExpeditionId) life.finisherExpeditionId = finisherExpeditionId;
  const slotZone = ZONES.find((z) => z.id === life.slotId) ?? zoneDefFor(file, life.zoneId)!;
  const generation = life.generation + 1;
  const newId = `${life.slotId}~${generation}`;
  const rng = mulberry32(hashStr(`rise:${newId}:${now}:${life.zoneId}`));
  const taken = new Set<string>([
    ...ZONES.map((z) => z.name),
    ...Object.values(file.risen).map((z) => z.name),
  ]);
  const def = generateReplacementDef(slotZone, newId, rng, taken);
  file.risen[newId] = def;
  const born = birthLife(def, life.slotId, generation, now, rng);
  file.lives[newId] = born;
  return born;
}

// ---------------------------------------------------------------------------
// The spend — the ONLY way capacity moves. Called inside the store
// transaction (api.launchFn), so concurrent spends serialize and the
// finisher is exactly one run: the one whose spend crosses zero.
// ---------------------------------------------------------------------------

export function applySpend(
  file: WorldSitesFile,
  zoneId: string,
  expeditionId: string,
  scientists: number,
  now: number,
): SpendVerdict | null {
  const recorded = file.spends[expeditionId];
  if (recorded) return { finisher: recorded.finisher, richness: recorded.richness, retired: false };

  const life = file.lives[zoneId];
  const zone = zoneDefFor(file, zoneId);
  if (!life || !zone) return null;
  if (life.retiredAt) return { finisher: false, richness: RICHNESS_FLOOR, retired: true };

  const richness = richnessNow(life, zoneId, now);
  const units = spendUnits(zone, life, scientists);
  const before = life.capacityLeft;
  life.capacityLeft = Math.max(0, life.capacityLeft - units);
  const finisher = before > 0 && life.capacityLeft <= 0;
  file.spends[expeditionId] = { finisher, richness, at: now };
  if (finisher) retireLife(file, life, now, expeditionId);
  return { finisher, richness, retired: false };
}

// ---------------------------------------------------------------------------
// The extractor spend (Site Build Phase 2) — the continuous drain.
// Extractors pull RAW capacity units over hours (site-extractors'
// tick), not a launch's scientist-shaped spend, and a settle is not a
// discrete run — so this seam takes units directly and writes NO
// spends-ledger line (the colony's site-pool ledger is the audit
// trail). Same bookkeeping otherwise: richness read at the moment of
// the spend, and a settle CAN be the finisher that retires the site.
// Called inside the store transaction (api's settle helper), like
// applySpend. Returns null for an unknown zone; a retired life spends
// nothing and reports retired.
// ---------------------------------------------------------------------------

export function applyExtractorSpend(
  file: WorldSitesFile,
  zoneId: string,
  units: number,
  now: number,
): SpendVerdict | null {
  const life = file.lives[zoneId];
  const zone = zoneDefFor(file, zoneId);
  if (!life || !zone) return null;
  if (life.retiredAt) return { finisher: false, richness: RICHNESS_FLOOR, retired: true };
  const richness = richnessNow(life, zoneId, now);
  const spend = Math.min(life.capacityLeft, Math.max(0, units));
  const before = life.capacityLeft;
  life.capacityLeft = Math.max(0, life.capacityLeft - spend);
  const finisher = before > 0 && life.capacityLeft <= 0;
  if (finisher) retireLife(file, life, now);
  return { finisher, richness, retired: false };
}

/** The site's remaining capacity, read inside the transaction shadow
 *  (the extractor settle's budget). 0 for unknown or retired ground. */
export function capacityLeftOf(file: WorldSitesFile, zoneId: string): number {
  const life = file.lives[zoneId];
  if (!life || life.retiredAt) return 0;
  return Math.max(0, life.capacityLeft);
}

// ---------------------------------------------------------------------------
// Snapshot + client helpers (the client reads state.siteEcology, which
// the server attaches fresh on every state response — never persisted)
// ---------------------------------------------------------------------------

export function snapshotOf(file: WorldSitesFile): SiteEcologySnapshot {
  return { lives: file.lives, risen: file.risen };
}

export function snapshotLife(snap: SiteEcologySnapshot | null | undefined, zoneId: string): SiteLife | null {
  return snap?.lives[zoneId] ?? null;
}

export function snapshotCurrentZones(snap: SiteEcologySnapshot | null | undefined): Zone[] {
  if (!snap) return ZONES;
  return currentZones(snap);
}

export function snapshotGhosts(
  snap: SiteEcologySnapshot | null | undefined,
  now: number,
): { zone: Zone; life: SiteLife }[] {
  if (!snap) return [];
  return ghostLives(snap, now)
    .map((life) => ({ zone: zoneDefFor(snap, life.zoneId), life }))
    .filter((g): g is { zone: Zone; life: SiteLife } => !!g.zone);
}

export function snapshotZoneById(
  snap: SiteEcologySnapshot | null | undefined,
  zoneId: string,
): Zone | undefined {
  return zoneDefFor(snap ?? undefined, zoneId) ?? ZONES.find((z) => z.id === zoneId);
}
