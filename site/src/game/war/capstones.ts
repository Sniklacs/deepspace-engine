// war/capstones.ts — THE WARMONGER CAPSTONES (owner Oct 22 2026).
// The ladder's last rung — WARMONGER — carries a bonus per kind, all
// five ruled in one sitting:
//
//   WARDEN  — FIELD REGEN: healing in the field and in the bunker —
//             basically regen for the troops around him while he stands.
//   REAVER  — SHIELD IGNORE: he doesn't hit shield, he hits armor — a
//             troop can die with his Aegis still unspent.
//   THUNDER — RADIUS INCINERATION: 100% damage across his whole
//             blast radius — no falloff inside it.
//   BULWARK — THE LIVING WALL: doubled armor; fire aimed at troops
//             behind him is intercepted by him; and he carries a real
//             DAMAGE ABSORB — a soak that takes damage on the covered
//             troops' behalf. "He's a fucking tank, make him the tank."
//   LONGEYE — THE ALL-SEEING EYE: his sector limit dies — whole-field
//             sight; enemy movements anywhere are reported live (the
//             scene seam is scene-orders.ts hasAllSeeingEye, beside
//             hasLongeyeCover; the report loop consults both).
//
// CHOKE-POINT DISCIPLINE (the ladder's rule): every number lives HERE
// as a named constant in one config block, every rule is a pure
// function the battle scene calls at its existing seams (the damage
// flush, the Warden umbrella tick, the shell detonation, the Longeye
// report loop) — and the tests compose these exact functions, so what
// is proven is what the scene runs. ALL RATES ARE PROVISIONAL TUNING
// for the owner's pen.
import { SIEGE_BLAST_R_M, siegeFalloff } from "./battle-scene-model";
import { WARMONGER_RANK } from "./troop-ranks";
import { levelOf } from "./troop-xp";

/** PROVISIONAL TUNING — the capstones' one block. */
export const CAPSTONE_CONFIG = {
  /** WARDEN REGEN — radius in world units (the umbrella's own reach,
   *  SHIELD_RADIUS in the scene, so his healing covers who he covers). */
  wardenRegenRadius: 0.2,
  /** WARDEN REGEN — hp01 restored per umbrella tick (~4Hz in the
   *  scene): ≈0.016 hp01/s — a half-health troop mends in ~30s of
   *  standing near him. Heals up to ENTRY health, never past it. */
  wardenRegenPerTick01: 0.004,
  /** BULWARK — doubled armor: incoming hp damage is divided by this. */
  bulwarkArmorMult: 2,
  /** BULWARK — the soak pool's size: this × his ENTRY health (hp01
   *  terms). A full-health Warmonger Bulwark walks in carrying a
   *  full second health bar that burns only for the troops he covers. */
  bulwarkSoakOfEntryHp: 1,
  /** BULWARK — cover radius in world units: troops within this of him
   *  are "behind him" — fire aimed at them is intercepted. */
  bulwarkCoverRadius: 0.12,
} as const;

/** The minimal unit shape the capstone math reads — the scene's
 *  SceneUnit satisfies it structurally. */
export interface CapstoneUnit {
  kind: string;
  rank?: number;
  side: string;
  state?: string;
  x: number;
  y: number;
  hp01: number;
  entryHp01?: number;
  aegis01?: number;
  soak01?: number;
}

/** At the ladder's top rung? (levelOf clamps labels/levels alike). */
export function isWarmonger(u: { rank?: number }): boolean {
  return levelOf(u.rank) >= WARMONGER_RANK;
}

// ---------------------------------------------------------------------------
// WARDEN — FIELD REGEN
// ---------------------------------------------------------------------------

/** Living, fielded Warmonger Wardens of one side. */
export function warmongerWardens(units: readonly CapstoneUnit[], side: string): CapstoneUnit[] {
  return units.filter(
    (w) => w.kind === "warden" && w.side === side && w.state !== "dead" && w.state !== "staging" && isWarmonger(w),
  );
}

/**
 * One regen tick: every living, fielded troop standing within a
 * Warmonger Warden's radius (same side) regains hp01, up to the
 * health he ENTERED with — regen closes wounds, it never overheals,
 * and it NEVER resurrects: the dead are skipped outright. A Warden
 * does not heal himself with his own aura (he is a troop around
 * ANOTHER Warmonger Warden, if one stands). Mutates hp01; returns
 * how many troops were mended this tick.
 */
export function wardenRegenTick(units: CapstoneUnit[]): number {
  let mended = 0;
  const wardensBySide = new Map<string, CapstoneUnit[]>();
  for (const u of units) {
    if (u.kind !== "warden" || u.state === "dead" || u.state === "staging" || !isWarmonger(u)) continue;
    const list = wardensBySide.get(u.side) ?? [];
    list.push(u);
    wardensBySide.set(u.side, list);
  }
  if (wardensBySide.size === 0) return 0;
  for (const u of units) {
    if (u.state === "dead" || u.state === "staging") continue;
    const cap = u.entryHp01 ?? 1;
    if (u.hp01 >= cap) continue;
    const wardens = wardensBySide.get(u.side);
    if (!wardens) continue;
    const covered = wardens.some(
      (w) => w !== u && Math.hypot(w.x - u.x, w.y - u.y) <= CAPSTONE_CONFIG.wardenRegenRadius,
    );
    if (!covered) continue;
    u.hp01 = Math.min(cap, u.hp01 + CAPSTONE_CONFIG.wardenRegenPerTick01);
    mended += 1;
  }
  return mended;
}

// ---------------------------------------------------------------------------
// BULWARK — THE LIVING WALL
// ---------------------------------------------------------------------------

/** The soak pool a Bulwark carries into battle: only at Warmonger,
 *  sized off the health he enters with. 0 for everyone else. */
export function bulwarkSoakAtEntry(kind: string, rank: number | undefined, entryHp01: number): number {
  if (kind !== "bulwark" || !isWarmonger({ rank })) return 0;
  return Math.max(0, entryHp01) * CAPSTONE_CONFIG.bulwarkSoakOfEntryHp;
}

/** Doubled armor: the divisor applied to hp damage a Warmonger
 *  Bulwark takes (his own hits and intercepted hits alike). */
export function bulwarkArmorDivisor(u: { kind: string; rank?: number }): number {
  return u.kind === "bulwark" && isWarmonger(u) ? CAPSTONE_CONFIG.bulwarkArmorMult : 1;
}

/**
 * The Living Wall covering `target`: a living, fielded Warmonger
 * Bulwark of the target's own side within cover radius. The target
 * himself never covers himself; a Bulwark target is his own wall
 * (no intercept — he takes his hits at doubled armor). Nearest wall
 * wins when several stand. Pure read — the flush retargets through it.
 */
export function livingWallFor<T extends CapstoneUnit>(target: T, units: readonly T[]): T | null {
  if (target.kind === "bulwark") return null;
  let best: T | null = null;
  let bestD = Infinity;
  for (const w of units) {
    if (w === target) continue;
    if (w.kind !== "bulwark" || w.side !== target.side) continue;
    if (w.state === "dead" || w.state === "staging") continue;
    if (!isWarmonger(w)) continue;
    const d = Math.hypot(w.x - target.x, w.y - target.y);
    if (d <= CAPSTONE_CONFIG.bulwarkCoverRadius && d < bestD) {
      best = w;
      bestD = d;
    }
  }
  return best;
}

/**
 * Burn the wall's soak against hp damage taken on a covered troop's
 * behalf. Returns how much the soak absorbed; the rest passes on to
 * the wall's own Aegis and HP. Mutates the wall's soak01.
 */
export function applySoak(wall: CapstoneUnit, hpDmg: number): { soaked: number; rest: number } {
  const pool = Math.max(0, wall.soak01 ?? 0);
  const soaked = Math.min(pool, Math.max(0, hpDmg));
  wall.soak01 = pool - soaked;
  return { soaked, rest: Math.max(0, hpDmg) - soaked };
}

// ---------------------------------------------------------------------------
// REAVER — SHIELD IGNORE
// ---------------------------------------------------------------------------

/** A Warmonger Reaver's fire bypasses the target's Aegis entirely —
 *  it lands on armor/HP with the pool unspent. (The Warden umbrella
 *  is a projection, not the troop's own shield — it still absorbs.) */
export function reaverIgnoresAegis(srcKind: string | undefined, srcWarmonger: boolean | undefined): boolean {
  return srcKind === "reaver" && srcWarmonger === true;
}

// ---------------------------------------------------------------------------
// THUNDER — RADIUS INCINERATION
// ---------------------------------------------------------------------------

/** Blast falloff for one victim: a normal Thunder's shell falls off
 *  by ring (battle-scene-model siegeFalloff); a Warmonger Thunder's
 *  shell deals FULL damage everywhere inside the blast radius and
 *  nothing outside it — radius incineration. */
export function siegeFalloffFor(srcWarmonger: boolean, meters: number): number {
  if (!srcWarmonger) return siegeFalloff(meters);
  return meters <= SIEGE_BLAST_R_M ? 1 : 0;
}

/** Is this shooter a Warmonger (for stamping shells at the firing seam)? */
export function shooterIsWarmonger(u: { rank?: number }): boolean {
  return isWarmonger(u);
}
