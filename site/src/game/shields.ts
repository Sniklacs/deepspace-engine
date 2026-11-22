// ============================================================================
// SHIELDS — fitted equipment, not a kind (loadout-stage build, Nov 22 2026).
//
// Hans, Nov 22 2026: "We're going to put shields on anything because
// we have not discussed Shields at all." He was right — the design
// was only ever a pencil: spec §3 named shield EQUIPMENT (armor.ts's
// header still says so: "SHIELD IS EQUIPMENT, NOT A KIND — ship
// mounts and the Aegis carry shield soak on top of armor"), and pools
// existed at other scales (the armor soak pools of wave 2; the war
// layer's warden/Aegis pools; the ground exchange's seated-hull
// pool). No fitted shield a player could bolt on existed. This
// module is that pencil made true — and EVERY number in it is a
// PENCIL for Hans's strike, labelled where it sits.
//
// THE SHAPE (the standing seams, followed):
//   · A shield GENERATOR is a gear-locker INSTANCE (salvage.ts kind
//     "shield") — produced on the line, salvaged off wrecks under
//     the 40/40/20 fates, fitted from the locker like a tool module.
//     It occupies its own fit seat on BOTH machines (vehicle-
//     loadouts.ts's shieldInstance on the shared fit core).
//   · Generators are sized by the catalogue's CLASS grammar
//     (weapons.ts): Veil LIGHT · Aegis MEDIUM · Bastion HEAVY, and
//     gated per hull exactly as guns are (the table below mirrors
//     GUN_CLASSES_BY_HULL — a hull that can power a gun class can
//     power a generator class; PENCIL).
//   · The generator raises a POOL that soaks damage BEFORE the
//     armor soak pool and BEFORE the hull, in every machine judge
//     (buggyTakeHit, shipTakeHit, the ground fight's strikeVehicle
//     and its seated exchange). Pool size = tier × the class's
//     poolPerTier; the Aegis line (150/tier) is armor's standing
//     soak scale (armor.ts poolPerTier), the Veil/Bastion steps
//     around it are PENCILS.
//   · A REMNANT generator raises HALF pool (the standing remnant
//     law — salvage.ts: remnants work at clean half by kind; the
//     production wave priced a remnant plating's pool at half, and
//     the shield reads the same).
//   · KIND TAX (PENCIL): a shield does not eat every word at the
//     same price. The tax is pool points spent per damage point,
//     read off the catalogue's own implications: the EMP's word
//     (pulse) taxes hardest — her effect already drains and slows;
//     beam and energy burn fast; kinetic is the standard; a shield
//     shrugs explosive best. The Shear (unspoken) is the named
//     exception: she tears at STRUCTURE — only half her damage can
//     be eaten by a bubble at all (her counter is mass and bracing,
//     weapons.ts — a shield is neither).
//   · RECHARGE (PENCILS, EVE's grammar in Unbound's words): out of
//     combat the pool refills on a clock — after 10 s without a hit,
//     at a rate that fills her in a minute. A pool driven to ZERO
//     is COLLAPSED: it soaks nothing until it has climbed back past
//     a quarter of its whole. Unlike the armor pools (repair-only),
//     a shield is a powered system: she comes back on her own, and
//     that is the whole difference between a shield and a plate.
// ============================================================================

import type { DamageKind, MaterialBill, WeaponClass } from "./weapons";
import type { ShipClass } from "./worldmap";

// ---- the generators -----------------------------------------------------------

export interface ShieldGeneratorDef {
  /** Stable id — the salvage item's ref, the recipe's key. */
  id: string;
  name: string;
  /** The catalogue's size grammar (weapons.ts WeaponClass). */
  cls: WeaponClass;
  /** Pool points per generator tier (PENCIL — see header). */
  poolPerTier: number;
  /** The generator in one plain line — the fit window's answer line. */
  line: string;
  /** The production bill, five materials only (PENCIL) — the line's
   *  recipe expands to exactly this (production.ts, test-pinned). */
  bill: MaterialBill;
}

export const SHIELD_GENERATORS: readonly ShieldGeneratorDef[] = [
  {
    id: "shield-veil",
    name: "Veil Generator",
    cls: "light",
    poolPerTier: 100,
    line: "A light bubble — the buggy's size, and a scout's. Thin, but she comes back fast and asks little.",
    bill: { warplate: 2, embers: 4, chipsets: 1 },
  },
  {
    id: "shield-aegis",
    name: "Aegis Generator",
    cls: "medium",
    poolPerTier: 150,
    line: "The standard shield: a real pool over the armor, priced on the soak scale the plating pools already speak.",
    bill: { warplate: 3, embers: 6, chipsets: 3, plasma: 1 },
  },
  {
    id: "shield-bastion",
    name: "Bastion Generator",
    cls: "heavy",
    poolPerTier: 250,
    line: "A wall of light for the heavy hulls — the deepest pool a generator raises, and the slowest iron to build.",
    bill: { warplate: 5, embers: 8, chipsets: 5, plasma: 2 },
  },
];

const BY_ID: ReadonlyMap<string, ShieldGeneratorDef> = new Map(SHIELD_GENERATORS.map((g) => [g.id, g]));

/** One generator's card, or null when the id names no generator. */
export function shieldGeneratorDef(id: string | null | undefined): ShieldGeneratorDef | null {
  if (!id) return null;
  return BY_ID.get(id) ?? null;
}

/** Generator tiers run 1..3, the plating ladder's own span. */
export const SHIELD_TIER_MAX = 3;

export function saneShieldTier(v: unknown): number {
  const t = typeof v === "number" && Number.isFinite(v) ? Math.floor(v) : 0;
  return Math.max(0, Math.min(SHIELD_TIER_MAX, t));
}

/** The pool a fitted generator raises: tier × its class line, at
 *  HALF for a remnant piece (the standing remnant law). 0 when no
 *  generator stands (or a tier-0 record — a generator with no tier
 *  is no generator). */
export function shieldPoolMax(genId: string | null | undefined, tier: number, remnant?: boolean): number {
  const def = shieldGeneratorDef(genId);
  if (!def) return 0;
  const t = saneShieldTier(tier);
  if (t < 1) return 0;
  const whole = def.poolPerTier * t;
  return remnant ? Math.floor(whole / 2) : whole;
}

// ---- who may carry one (PENCIL — the gun table's mirror) ------------------------

/** Generator classes each hull may fit in her shield seat. Mirrors
 *  GUN_CLASSES_BY_HULL (weapons.ts) line for line — PENCIL: the
 *  power story is the gun story until Hans rules otherwise. */
export const SHIELD_CLASSES_BY_HULL: Record<ShipClass, readonly WeaponClass[]> = {
  scout: ["light"],
  herald: ["light", "medium"],
  frigate: ["light", "medium"],
  vanguard: ["light", "medium", "heavy"],
  bulwark: ["light", "medium", "heavy"],
  fatcat: ["light"],
  tender: ["light"],
};

/** The buggy is a light machine: LIGHT generators only (PENCIL). */
export const BUGGY_SHIELD_CLASSES: readonly WeaponClass[] = ["light"];

/** May this hull fit this generator? An unknown generator never fits. */
export function shieldClassAllowed(cls: ShipClass, genId: string | null | undefined): boolean {
  const def = shieldGeneratorDef(genId);
  if (!def) return false;
  return (SHIELD_CLASSES_BY_HULL[cls] ?? ["light"]).includes(def.cls);
}

/** May the buggy fit this generator? LIGHT only (PENCIL). */
export function buggyShieldAllowed(genId: string | null | undefined): boolean {
  const def = shieldGeneratorDef(genId);
  if (!def) return false;
  return BUGGY_SHIELD_CLASSES.includes(def.cls);
}

/** The gate as the fitting door speaks it (the Button Law's one
 *  line), or null when the fit may proceed. */
export function shieldGateLine(vehicle: "buggy" | "ship", cls: ShipClass, genId: string | null | undefined): string | null {
  const def = shieldGeneratorDef(genId);
  if (!def) return "That is no shield generator the line knows.";
  if (vehicle === "buggy") {
    return buggyShieldAllowed(genId)
      ? null
      : `The ${def.name} is a ${def.cls.toUpperCase()} generator — the buggy's frame powers LIGHT shield gear only. Fit a Veil, or leave her unshielded.`;
  }
  if (shieldClassAllowed(cls, genId)) return null;
  const allowed = (SHIELD_CLASSES_BY_HULL[cls] ?? ["light"]).join("–").toUpperCase();
  return `The ${def.name} is a ${def.cls.toUpperCase()} generator — this hull's shield seat powers ${allowed} only.`;
}

// ---- the kind tax (PENCIL) -------------------------------------------------------

/** Pool points a shield spends per damage point of each word
 *  (PENCIL — the header carries the reasoning). */
export const SHIELD_KIND_TAX: Record<DamageKind, number> = {
  pulse: 1.5,
  beam: 1.25,
  energy: 1.25,
  kinetic: 1.0,
  sonic: 1.0,
  explosive: 0.75,
  unspoken: 1.0,
};

/** The fraction of a word's damage a shield may eat at all: the
 *  Shear (unspoken) tears structure — only half of her can be eaten
 *  (PENCIL); every other word can be eaten whole. */
export function shieldEatableFrac(dmgKind: DamageKind): number {
  return dmgKind === "unspoken" ? 0.5 : 1;
}

// ---- the live pool: the state every machine judge prices -------------------------

/** The shield fields a live machine state carries (vehicles.ts /
 *  ship-flight.ts stamp them from the fit; this module prices them).
 *  All optional — an unshielded machine carries none and prices
 *  exactly as it did before shields existed. */
export interface ShieldLiveState {
  /** Pool points standing right now. */
  shieldPoolPts?: number;
  /** The pool's whole (the fitted generator's number). */
  shieldMaxPts?: number;
  /** Seconds of quiet left before the recharge starts (a hit
   *  re-arms it). Absent = the quiet is already running. */
  shieldRegenWaitS?: number;
  /** A collapsed pool soaks nothing until it climbs past the
   *  restart line (SHIELD_RESTART_FRAC of max). */
  shieldCollapsed?: boolean;
  /** The fit key the pool was stamped from (instance id + tier +
   *  remnant) — applyFit restores the pool when the key changes,
   *  the armor pool's refit rule in shield words. */
  shieldFitKey?: string;
}

/** The identity a fitted generator stamps on a live state: same
 *  piece, same tier, same crack = the same pool story. */
export function shieldFitKeyOf(item: { id: string; tier?: number; remnant: boolean } | null | undefined): string {
  if (!item) return "";
  return `${item.id}:${saneShieldTier(item.tier)}:${item.remnant ? "r" : "w"}`;
}

/** Eat a hit through the shield: returns the pool points SPENT and
 *  the damage points that PASS to the armor/hull beneath. Points
 *  are the machines' shared currency (100 = one judge unit, the
 *  armor pools' line) — callers convert at their own scale, exactly
 *  as armorPoolAbsorb is called. A collapsed or empty shield eats
 *  nothing. */
export function shieldAbsorb(
  st: ShieldLiveState,
  dmgKind: DamageKind,
  dmgPts: number,
): { spent: number; through: number } {
  const pool = Math.max(0, st.shieldPoolPts ?? 0);
  const dmg = Math.max(0, dmgPts || 0);
  if (dmg <= 0 || pool <= 0 || st.shieldCollapsed === true) return { spent: 0, through: dmg };
  const tax = SHIELD_KIND_TAX[dmgKind] ?? 1;
  const eatable = dmg * shieldEatableFrac(dmgKind);
  const spent = Math.min(pool, eatable * tax);
  const eaten = spent / tax;
  return { spent, through: dmg - eaten };
}

/** A hit LANDED on the shield (or past it): spend the pool, arm the
 *  recharge wait, and read the collapse. Callers pass the absorb
 *  verdict they already priced — this is the bookkeeping half, so
 *  every judge keeps the same pool story. */
export function shieldSpend(st: ShieldLiveState, spent: number): void {
  if (spent > 0) {
    st.shieldPoolPts = Math.max(0, (st.shieldPoolPts ?? 0) - spent);
  }
  if ((st.shieldMaxPts ?? 0) > 0) {
    st.shieldRegenWaitS = SHIELD_RECHARGE_DELAY_S;
    if ((st.shieldPoolPts ?? 0) <= 0) st.shieldCollapsed = true;
  }
}

/** RECHARGE (PENCILS): seconds without a hit before the pool starts
 *  refilling. */
export const SHIELD_RECHARGE_DELAY_S = 10;
/** Seconds a full recharge takes from empty (the rate is max/this
 *  per second). */
export const SHIELD_RECHARGE_FULL_S = 60;
/** A collapsed pool soaks again once it has climbed back past this
 *  fraction of its whole. */
export const SHIELD_RESTART_FRAC = 0.25;

/** Tick the recharge (stepBuggy / stepShip call this with their
 *  frame's dt): the wait burns down first; then the pool climbs at
 *  the ruled rate; a collapsed pool stands back up past the restart
 *  line. No generator (max 0) = no story. */
export function shieldStep(st: ShieldLiveState, dtS: number): void {
  const max = Math.max(0, st.shieldMaxPts ?? 0);
  if (max <= 0 || !(dtS > 0)) return;
  const pool = Math.max(0, Math.min(max, st.shieldPoolPts ?? 0));
  if (pool >= max) {
    st.shieldPoolPts = max;
    st.shieldCollapsed = false;
    st.shieldRegenWaitS = 0;
    return;
  }
  const wait = Math.max(0, st.shieldRegenWaitS ?? 0);
  if (wait > 0) {
    const burn = Math.min(wait, dtS);
    st.shieldRegenWaitS = wait - burn;
    if (burn >= dtS) return;
    dtS -= burn;
  }
  const next = Math.min(max, pool + (max / SHIELD_RECHARGE_FULL_S) * dtS);
  st.shieldPoolPts = next;
  if (st.shieldCollapsed === true && next >= max * SHIELD_RESTART_FRAC) {
    st.shieldCollapsed = false;
  }
}

/** THE ONE READ, in the ledger's words: "Shield — have X of Y".
 *  Every surface that names a machine's shield speaks this line's
 *  shape (the loadout read, the fit window, the stage). Null when
 *  no generator stands — an unshielded machine shows NO shield
 *  line, never a fake one. */
export function shieldLineOf(maxPts: number, nowPts?: number | null): { max: number; now: number | null } | null {
  const max = Math.max(0, Math.floor(maxPts) || 0);
  if (max <= 0) return null;
  const now =
    typeof nowPts === "number" && Number.isFinite(nowPts)
      ? Math.max(0, Math.min(max, Math.floor(nowPts)))
      : null;
  return { max, now };
}
