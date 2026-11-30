// ============================================================================
// ARMOR KINDS — a KIND × a TIER, not just thickness (spec §3, approved
// whole Nov 21 2026; weapons & armor wave, Nov 22 2026).
//
// Each kind answers one damage word and is weak to another. Mass is
// where armor is spent. SHIELD IS EQUIPMENT, NOT A KIND (spec §3):
// ship mounts and the Aegis carry shield soak on top of armor; this
// module never speaks for it.
//
// THE JUDGE SHAPE — one table, every path. The soak table below is
// the kind's EFFECTIVENESS e against each word: 1.0 = the kind's full
// answer, lower = it leaks (spec §3's own words). Each standing path
// spends e against the protection it already prices, so a plate fit
// under kinetic fire reads EXACTLY the standing numbers — kind only
// ever prices the mismatch:
//   · the buggy's soak fraction scales by e (buggyPlatingSoak's seam,
//     ground/vehicles.ts buggyTakeHit);
//   · the ship's hull points stand (her tier buys them); a hit's
//     price moves by armorKindTakenMult — e = 1 prices 1.0, a leak
//     prices up to +25% more taken (PENCIL swing);
//   · the ground fight's vehicle verdicts compose the same mult
//     (ground-fight.ts strikeVehicle).
// A REMNANT piece protects at half (standing salvage law): its e
// moves halfway to the bare line (the deviation from its answer
// halves) — the same half-bend shape modifiers.ts keeps.
//
// THE POOLS (spec §3): ablative carries a BEAM-soak pool, reactive
// an EXPLOSIVE-soak pool — tier × 150 points (PENCIL). Damage of the
// pool's word eats the pool first. The pool is restored by repair,
// never in flight: it refills when the plating is refit at base
// (the fit doors' standing at-rest rule), and a spent pool leaves
// the kind's answer at its table value against the hull beneath.
// Plate carries no pool — she is the standing thickness.
//
// Tier effects stand (spec §3, STANDING): ship hull ×(1 + 0.5 per
// tier), top speed ×(1 − 0.06 per tier); the buggy's own curve in
// ground/vehicles.ts. One kind per fit (mixing is spec §5 item 13,
// an open pencil — not built). Troop armor is the same kinds at
// troop scale (standing law): the table is scale-free.
// ============================================================================

import type { DamageKind, MaterialBill } from "./weapons";

export type ArmorKind = "plate" | "ablative" | "reactive";
export const ARMOR_KINDS: readonly ArmorKind[] = ["plate", "ablative", "reactive"];

export interface ArmorKindDef {
  kind: ArmorKind;
  name: string;
  /** The kind in one plain line — the fit window's answer line. */
  line: string;
  /** The word this kind answers (its e = 1.0 row). */
  answers: DamageKind;
  /** Effectiveness vs each standard word (spec §3 table, PENCIL —
   *  §5 item 10). 1.0 = the full answer; lower = it leaks. */
  soak: Record<"kinetic" | "beam" | "explosive" | "pulse", number>;
  /** Mass per tier, in the spine's plating-mass units (spec §3:
   *  plate +6 STANDING; ablative +4, reactive +5 PENCIL — §5 item 12). */
  massPerTier: number;
  /** The soak pool per tier, in hit points (spec §3 PENCIL: tier ×
   *  150 — §5 item 11). 0 = no pool (plate). */
  poolPerTier: number;
  /** The pool's word — the damage the pool eats first. Null = none. */
  poolKind: DamageKind | null;
  /** The production bill per tier (spec §4, PENCIL). Wave 3 prices
   *  the making; the fit itself keeps the standing armorkit cost. */
  billPerTier: MaterialBill;
}

export const ARMOR_KIND_DEFS: Record<ArmorKind, ArmorKindDef> = {
  plate: {
    kind: "plate",
    name: "Plate",
    line: "Warplate, layered thick. Answers kinetic. Never the wrong choice, rarely the best one.",
    answers: "kinetic",
    soak: { kinetic: 1.0, beam: 0.6, explosive: 0.7, pulse: 0.8 },
    massPerTier: 6,
    poolPerTier: 0,
    poolKind: null,
    billPerTier: { warplate: 4 },
  },
  ablative: {
    kind: "ablative",
    name: "Ablative",
    line: "She answers beam by burning away: a soak pool eats the burn first, and only repair refills it.",
    answers: "beam",
    soak: { kinetic: 0.5, beam: 1.0, explosive: 0.6, pulse: 0.7 },
    massPerTier: 4,
    poolPerTier: 150,
    poolKind: "beam",
    billPerTier: { warplate: 3, embers: 2 },
  },
  reactive: {
    kind: "reactive",
    name: "Reactive",
    line: "Plates that spend themselves against the burst: answers explosive, pool first, repair refills.",
    answers: "explosive",
    soak: { kinetic: 0.7, beam: 0.6, explosive: 1.0, pulse: 0.8 },
    massPerTier: 5,
    poolPerTier: 150,
    poolKind: "explosive",
    billPerTier: { warplate: 4, embers: 1 },
  },
};

/** A kind's def (plate for an unknown word — a malformed record
 *  wears the default skin, never a crash). */
export function armorKindDef(kind: string | null | undefined): ArmorKindDef {
  return ARMOR_KIND_DEFS[(kind as ArmorKind) ?? "plate"] ?? ARMOR_KIND_DEFS.plate;
}

export function isArmorKind(v: unknown): v is ArmorKind {
  return v === "plate" || v === "ablative" || v === "reactive";
}

/** Sanitize a stored kind word (plate when it names nothing known). */
export function saneArmorKind(v: unknown): ArmorKind {
  return isArmorKind(v) ? v : "plate";
}

/** The kind's effectiveness against a damage word. The four standard
 *  words read the table; the exotic words read their named counters:
 *  sonic does not dent plate at all (spec §2: damage 0 vs plate —
 *  her read is the crew inside, priced by the Resonator judge);
 *  energy is answered by ablative (the Kiln's counter); unspoken
 *  (Shear) is answered by mass and bracing, not by kind — she reads
 *  the bare line here and the Shear judge prices the rest. */
export function armorEffectiveness(
  kind: ArmorKind,
  dmgKind: DamageKind,
  opts?: { remnant?: boolean },
): number {
  const def = ARMOR_KIND_DEFS[kind];
  let e: number;
  switch (dmgKind) {
    case "sonic":
      e = kind === "plate" ? 0 : def.soak.pulse;
      break;
    case "energy":
      e = def.soak.beam;
      break;
    case "unspoken":
      e = 0.5;
      break;
    default:
      e = def.soak[dmgKind];
  }
  // A remnant protects at half: its answer's deviation from the bare
  // line (0.5) halves — the salvage half-bend, on this table.
  if (opts?.remnant) e = 0.5 + (e - 0.5) / 2;
  return e;
}

/** THE TAKEN MULTIPLIER (PENCIL swing): how much of a hit's price
 *  lands on a points-priced hull, by kind vs word. The kind's full
 *  answer (e = 1) prices 1.0 — the standing number; the bare line
 *  (e = 0.5) prices 1.25; a perfect leak (e = 0) prices 1.5. Kind
 *  never makes a fit cheaper than its tier already bought — the
 *  tier buys the hull, the kind aims it. */
export const ARMOR_KIND_SWING = 0.5;
export function armorKindTakenMult(
  kind: ArmorKind,
  dmgKind: DamageKind,
  opts?: { remnant?: boolean },
): number {
  const e = armorEffectiveness(kind, dmgKind, opts);
  return 1 + (1 - e) * ARMOR_KIND_SWING;
}

/** The soak-pool size a fit carries: tier × the kind's pool line
 *  (0 for plate, and 0 at tier 0 — a bare hull has nothing to burn). */
export function armorPoolMax(kind: ArmorKind, tier: number): number {
  const t = Math.max(0, Math.min(3, Math.floor(tier) || 0));
  return ARMOR_KIND_DEFS[kind].poolPerTier * t;
}

/** Eat a hit through the pool: returns the points the pool absorbed
 *  and the points that pass to the hull beneath. Only the pool's own
 *  word feeds it; every other word walks past the pool whole. */
export function armorPoolAbsorb(
  kind: ArmorKind,
  poolPts: number,
  dmgKind: DamageKind,
  dmgPts: number,
): { absorbed: number; through: number } {
  const def = ARMOR_KIND_DEFS[kind];
  const pool = Math.max(0, poolPts || 0);
  const dmg = Math.max(0, dmgPts || 0);
  if (!def.poolKind || def.poolKind !== dmgKind || pool <= 0) {
    return { absorbed: 0, through: dmg };
  }
  const absorbed = Math.min(pool, dmg);
  return { absorbed, through: dmg - absorbed };
}

/** Repair of a spent pool: half the tier bill (spec §4 PENCIL) —
 *  recorded for wave 3's repair verb; the refill itself rides the
 *  standing at-base refit in this wave. */
export function armorPoolRepairBill(kind: ArmorKind, tier: number): MaterialBill {
  const t = Math.max(0, Math.min(3, Math.floor(tier) || 0));
  const out: MaterialBill = {};
  for (const [k, v] of Object.entries(ARMOR_KIND_DEFS[kind].billPerTier)) {
    out[k as keyof MaterialBill] = Math.ceil(((v ?? 0) * t) / 2);
  }
  return out;
}
