// ============================================================================
// THE WEAPONS CATALOGUE — one card for every weapon in the game
// (spec §2, approved whole Nov 21 2026; weapons & armor wave, Nov 22 2026).
//
// THE SHAPE (spec §2): families by role, built in SIZE CLASSES. Every
// weapon, on every card, reads DAMAGE / RATE / RANGE / ARC / KIND. This
// module is the single source for that card — the class, the kind word,
// the card numbers, the named counter, the production bill, the drop
// tier — keyed by the SAME ids the standing systems already use (the
// turret-pack kinds, the ship-mount ids, the beachhead array's kinds),
// so a ship gun and a ground gun of one family are one weapon in two
// seats, and nothing can drift.
//
// WHAT THIS MODULE DOES NOT DO: it does not re-derive the standing
// judges' numbers. Three verified number systems keep their own
// derivations, untouched: the beachhead array's power/prey (war/
// beachheads.ts — its rangeM is the section-grid coverage read, owner
// anchor Oct 27 2026, a different quantity from the card's tactical
// range below), the ground judges' normalized damage (ground/
// ship-flight.ts + ground/vehicles.ts derive off the array's power),
// and the armory's troop value curve (armory.ts). The catalogue is
// the join: class gates, kind-vs-kind armor reads, counters, bills,
// and every surface's card read come from HERE.
//
// EVERY STAT NUMBER IS A PENCIL (spec §5 item 7 — the owner's page).
// Bills ride §4: components underneath (frame W6 E2 · cell E4 C1 ·
// mount W3 C1 · sensor C3 P1 · coil W2 C2 P1), items on top; wave 3
// owns the parts layer and the making — this wave records the bills
// in the five materials only, so the line needs no redesign.
// ============================================================================

import type { ShipClass } from "./worldmap";

// ---- the vocabulary -----------------------------------------------------------

/** Size classes (spec §2): who may carry a weapon is decided by these. */
export type WeaponClass = "light" | "medium" | "heavy" | "support";

/** The damage words (spec §2 + the exotics shelf): armor kinds answer
 *  the first four; the exotic words carry their own named counters. */
export type DamageKind =
  | "kinetic"
  | "beam"
  | "explosive"
  | "pulse"
  | "sonic"
  | "energy"
  | "unspoken";

/** The five production materials (spec §4) — bills speak nothing else. */
export type MaterialId = "warplate" | "embers" | "chipsets" | "plasma" | "dust";
export type MaterialBill = Partial<Record<MaterialId, number>>;

/** Where a weapon may stand: a ship's gun slot, the buggy's mount,
 *  emplaced as a turret/pack, or in a hero's hands (troop scale). */
export type WeaponSeat = "ship" | "buggy" | "emplaced" | "personal";

export interface WeaponCounter {
  /** The counter in plain words — every exotic carries one (spec law:
   *  no unanswerable weapons). Standard families name their answer too. */
  note: string;
  /** The armor kind that answers it, when armor is the counter. */
  armorKind?: "plate" | "ablative" | "reactive";
  /** The modifier line that answers it, when a line is the counter. */
  modifierId?: string;
}

export interface WeaponDef {
  /** Stable id — the pack kind / mount id / array kind every standing
   *  system already keys on. Exotics and the hero gun are new ids. */
  id: string;
  /** Display name (the family's own name where seats share one). */
  name: string;
  /** The family (spec §2): one weapon, several seats. */
  family: string;
  cls: WeaponClass;
  kind: DamageKind;
  /** DAMAGE per hit, power units (PENCIL). 0 = no damage read. */
  damage: number;
  /** RATE, shots per minute (PENCIL). 0 with continuous = a held effect. */
  ratePerMin: number;
  /** A held/continuous weapon (the Sunlance's burn) — rate reads as
   *  a stream, not a cycle. */
  continuous?: boolean;
  /** RANGE, meters — the card's tactical reach (PENCIL). */
  rangeM: number;
  /** ARC, degrees it can bear (PENCIL). */
  arcDeg: number;
  /** Dead zone, meters — inside this it cannot bear (PENCIL). */
  deadZoneM: number;
  seats: readonly WeaponSeat[];
  /** Air targets only (flak's standing law). */
  airOnly?: boolean;
  /** The effect read, for weapons whose real read is not damage
   *  (EMP, Graviton, Eclipse, support pieces). Plain words. */
  effect?: string;
  /** The named counter (spec law for exotics; named for all). */
  counter: WeaponCounter;
  /** The production bill, five materials only (spec §4; PENCIL). */
  bill: MaterialBill;
  /** Exotic = the nasty shelf (spec §2): top of the tree. */
  exotic?: boolean;
  /** Drop home: the wormhole pocket's rarest tier (spec §2). Wave 3 /
   *  the pocket table consume this hook; nothing drops from here yet. */
  dropTier?: "pocket-rarest";
}

// ---- the standard families (spec §2 stat blocks, all PENCIL) ------------------

const STD: readonly WeaponDef[] = [
  {
    id: "chaingun", name: "Chaingun", family: "chaingun", cls: "light", kind: "kinetic",
    damage: 6, ratePerMin: 120, rangeM: 600, arcDeg: 360, deadZoneM: 0,
    seats: ["ship", "buggy", "emplaced"],
    counter: { note: "Plate answers kinetic — the standard gun meets the standard skin.", armorKind: "plate" },
    bill: { warplate: 4, chipsets: 1 },
  },
  {
    id: "needle", name: "Needle", family: "needle", cls: "light", kind: "kinetic",
    damage: 14, ratePerMin: 30, rangeM: 1400, arcDeg: 180, deadZoneM: 0,
    seats: ["ship"],
    counter: { note: "Plate answers kinetic; a marksman is answered by not standing still.", armorKind: "plate" },
    bill: { warplate: 3, embers: 2, chipsets: 1 },
  },
  {
    // The ship-seat Needle (turrets.ts's standing mount, dmg mod 10):
    // one weapon, the ship seat of the needle family.
    id: "needle-battery", name: "Needle Battery", family: "needle", cls: "light", kind: "kinetic",
    damage: 14, ratePerMin: 30, rangeM: 1400, arcDeg: 180, deadZoneM: 0,
    seats: ["ship"],
    counter: { note: "Plate answers kinetic; a marksman is answered by not standing still.", armorKind: "plate" },
    bill: { warplate: 3, embers: 2, chipsets: 1 },
  },
  {
    // The ship seat of the chaingun family (turrets.ts, 40/30/20).
    id: "light-turret", name: "Light Turret", family: "chaingun", cls: "light", kind: "kinetic",
    damage: 6, ratePerMin: 120, rangeM: 600, arcDeg: 360, deadZoneM: 0,
    seats: ["ship"],
    counter: { note: "Plate answers kinetic — the standard gun meets the standard skin.", armorKind: "plate" },
    bill: { warplate: 4, chipsets: 1 },
  },
  {
    // The chaingun family's heavy fit (turrets.ts, 30/40/40) — still
    // LIGHT class: the fatcat (LIGHT only, spec §1 pencil) carries her.
    id: "chain-gun-battery", name: "Chain-Gun Battery", family: "chaingun", cls: "light", kind: "kinetic",
    damage: 6, ratePerMin: 120, rangeM: 600, arcDeg: 360, deadZoneM: 0,
    seats: ["ship"],
    counter: { note: "Plate answers kinetic — the standard gun meets the standard skin.", armorKind: "plate" },
    bill: { warplate: 6, chipsets: 1 },
  },
  {
    id: "rocket-turret", name: "Rocket Turret — the Thresher", family: "thresher", cls: "medium", kind: "explosive",
    damage: 40, ratePerMin: 12, rangeM: 900, arcDeg: 270, deadZoneM: 150,
    seats: ["ship", "buggy", "emplaced"],
    counter: { note: "Reactive answers explosive — plates that spend themselves against the burst.", armorKind: "reactive" },
    bill: { warplate: 4, embers: 2, chipsets: 1 },
  },
  {
    id: "plasma-lance", name: "Plasma Lance", family: "plasma-lance", cls: "medium", kind: "beam",
    damage: 55, ratePerMin: 10, rangeM: 1100, arcDeg: 120, deadZoneM: 0,
    seats: ["ship", "buggy", "emplaced"],
    counter: { note: "Ablative answers beam — she must be pointed, and the pool is finite.", armorKind: "ablative" },
    bill: { warplate: 3, embers: 4, chipsets: 2, plasma: 2 },
  },
  {
    // The Beam Turret's catalogue seat (kind written in Nov 23
    // 2026): the heavy emplaced ray — the Sunlance's ground sister.
    // CONTINUOUS, like her: no rate, a held burn that deepens
    // (war/beachheads.ts BEAM designations carry the numbers). Its
    // damage word is "beam", so damageKindOf prices the ablative
    // counter wherever this kind's fire lands. Emplaced only — she
    // is a Defense Systems kind, not a hull fit.
    id: "beam-turret", name: "Beam Turret", family: "beam-turret", cls: "heavy", kind: "beam",
    damage: 55, ratePerMin: 0, continuous: true, rangeM: 1609, arcDeg: 360, deadZoneM: 0,
    seats: ["emplaced"],
    effect: "A held ray of light from coils and a glowing lens; the longer she holds on one target, the deeper she burns.",
    counter: { note: "Ablative answers beam — the soak pool eats the burn first, and a held ray is how a pool gets spent.", armorKind: "ablative" },
    bill: { warplate: 3, embers: 4, chipsets: 2, plasma: 4 },
  },
  {
    id: "flak-turret", name: "Flak Turret", family: "flak", cls: "medium", kind: "explosive",
    damage: 18, ratePerMin: 40, rangeM: 800, arcDeg: 360, deadZoneM: 0,
    seats: ["emplaced"], airOnly: true,
    counter: { note: "Altitude and speed answer flak; she never shoots the ground (standing law).", armorKind: "reactive" },
    bill: { warplate: 5, chipsets: 1 },
  },
  {
    id: "emp-turret", name: "EMP Turret", family: "emp", cls: "medium", kind: "pulse",
    damage: 4, ratePerMin: 20, rangeM: 700, arcDeg: 360, deadZoneM: 0,
    seats: ["ship", "buggy", "emplaced"],
    effect: "Its real read is the effect: it slows and drains (the beachhead anchor: energy halved, slow frac 0.5).",
    counter: { note: "Distance answers the EMP — her circle is 700 m and no wider." },
    bill: { warplate: 3, embers: 4, chipsets: 2 },
  },
  {
    id: "thunder-turret", name: "Thunder Turret", family: "thunder", cls: "heavy", kind: "kinetic",
    damage: 120, ratePerMin: 4, rangeM: 2200, arcDeg: 90, deadZoneM: 400,
    seats: ["ship", "buggy", "emplaced"],
    counter: { note: "Her dead zone answers her: inside 400 m the siege king is blind.", armorKind: "plate" },
    bill: { warplate: 9, embers: 2, chipsets: 1 },
  },
  {
    // The ship seat of the thunder family (turrets.ts's Siege Cannon).
    id: "siege-cannon", name: "Siege Cannon", family: "thunder", cls: "heavy", kind: "kinetic",
    damage: 120, ratePerMin: 4, rangeM: 2200, arcDeg: 90, deadZoneM: 400,
    seats: ["ship"],
    counter: { note: "Her dead zone answers her: inside 400 m the siege gun is blind.", armorKind: "plate" },
    bill: { warplate: 9, embers: 2, chipsets: 1 },
  },
  {
    id: "trebuchet", name: "Trebuchet", family: "trebuchet", cls: "heavy", kind: "kinetic",
    damage: 260, ratePerMin: 1.5, rangeM: 4000, arcDeg: 60, deadZoneM: 800,
    seats: ["emplaced"],
    counter: { note: "Her dead zone answers her: inside 800 m the longest arm in the game cannot bear.", armorKind: "plate" },
    bill: { warplate: 11, embers: 2, chipsets: 3, plasma: 1 },
  },
  {
    id: "longeye-post", name: "Longeye Post", family: "longeye", cls: "light", kind: "kinetic",
    damage: 22, ratePerMin: 15, rangeM: 2600, arcDeg: 120, deadZoneM: 0,
    seats: ["emplaced"],
    counter: { note: "Plate answers kinetic; high ground is answered by taking it.", armorKind: "plate" },
    bill: { warplate: 3, chipsets: 4, plasma: 1 },
  },
];

// ---- the support family (spec §2: no damage read of their own) -----------------

const SUPPORT: readonly WeaponDef[] = [
  {
    id: "supply-turret", name: "Supply Turret", family: "supply", cls: "support", kind: "kinetic",
    damage: 0, ratePerMin: 0, rangeM: 0, arcDeg: 0, deadZoneM: 0,
    seats: ["emplaced"],
    effect: "Feeds friendly guns on the line. No gun of her own (standing).",
    counter: { note: "She is answered by killing her feed — a starved line goes silent." },
    bill: { warplate: 7, embers: 2 },
  },
  {
    id: "targeting-array", name: "Targeting Array", family: "targeting-array", cls: "support", kind: "kinetic",
    damage: 0, ratePerMin: 0, rangeM: 0, arcDeg: 0, deadZoneM: 0,
    seats: ["emplaced", "ship"],
    effect: "Nearby guns gain range: +20% (spec §2 PENCIL — TARGETING_ARRAY_RANGE_MULT below).",
    counter: { note: "Kill the array and the line's reach shrinks back to its own." },
    bill: { embers: 4, chipsets: 4, plasma: 1 },
  },
  {
    id: "radar-tower", name: "Radar Tower", family: "radar", cls: "support", kind: "kinetic",
    damage: 0, ratePerMin: 0, rangeM: 0, arcDeg: 0, deadZoneM: 0,
    seats: ["emplaced"],
    effect: "The sensor. Sees, so others can shoot.",
    counter: { note: "The Eclipse blinds her circle; a dead tower blinds the line honestly." },
    bill: { warplate: 6, embers: 2, chipsets: 3, plasma: 1 },
  },
  {
    id: "small-radar", name: "Small Radar", family: "radar", cls: "support", kind: "kinetic",
    damage: 0, ratePerMin: 0, rangeM: 0, arcDeg: 0, deadZoneM: 0,
    seats: ["emplaced"],
    effect: "The first sensor. Half the tower's eye — sees early, so a young colony is never blind.",
    counter: { note: "Short reach is its honesty: what stands beyond two and a half miles, it never claimed to see." },
    bill: { chipsets: 3, plasma: 1 },
  },
  {
    id: "aegis-interceptor", name: "Aegis Interceptor", family: "aegis", cls: "support", kind: "kinetic",
    damage: 0, ratePerMin: 0, rangeM: 0, arcDeg: 0, deadZoneM: 0,
    seats: ["emplaced"],
    effect: "Shoots down incoming siege fire: intercepts half (standing anchor, frac 0.5).",
    counter: { note: "Saturation answers her: she intercepts half, never all." },
    bill: { warplate: 6, embers: 6, chipsets: 1 },
  },
  {
    // The ship seat of the aegis family (turrets.ts's Aegis Grid).
    id: "aegis-grid", name: "Aegis Grid", family: "aegis", cls: "support", kind: "kinetic",
    damage: 0, ratePerMin: 0, rangeM: 0, arcDeg: 0, deadZoneM: 0,
    seats: ["ship"],
    effect: "Interlocking point-defense grid — the Aegis in a ship seat.",
    counter: { note: "Saturation answers her: she intercepts half, never all." },
    bill: { warplate: 6, embers: 6, chipsets: 1 },
  },
  {
    // The herald's command system (turrets.ts's War-Drum Array): a
    // support mount, never the gun slot (spec §2 size-class table).
    id: "war-drum-array", name: "War-Drum Array", family: "war-drum", cls: "support", kind: "kinetic",
    damage: 0, ratePerMin: 0, rangeM: 0, arcDeg: 0, deadZoneM: 0,
    seats: ["ship"],
    effect: "No guns of its own worth naming — it conducts the fleet's fire (herald only).",
    counter: { note: "Kill the voice and the fleet fires unconcerted." },
    bill: { embers: 4, chipsets: 4, plasma: 1 },
  },
  {
    // The tender's benches (turrets.ts's Mend Array): a system mount.
    id: "mend-array", name: "Mend Array", family: "mend-array", cls: "support", kind: "kinetic",
    damage: 0, ratePerMin: 0, rangeM: 0, arcDeg: 0, deadZoneM: 0,
    seats: ["ship"],
    effect: "Repair rigs, recovery winches and a stocked surgery — the Tender's benches (light guns only).",
    counter: { note: "She is answered the way all logistics is: kill her and the fleet walks home." },
    bill: { warplate: 6, embers: 6, chipsets: 1 },
  },
];

// ---- the exotics — the nasty shelf (spec §2; licensed Nov 21 2026) -------------
// Top of the production tree. Drop home: the wormhole pocket's rarest
// tier — the strongest Chorus carry them. Every exotic still reads
// DAMAGE / RATE / RANGE / ARC / KIND and carries a NAMED COUNTER.
// Classes for the shelf are PENCILS (the spec prices the tree, not
// the seats). Wave 3 makes them; this wave catalogues them, names
// their counters, and registers the pocket drop hook.

const EXOTICS: readonly WeaponDef[] = [
  {
    id: "graviton-turret", name: "Graviton Turret", family: "graviton", cls: "heavy", kind: "pulse",
    damage: 10, ratePerMin: 6, rangeM: 1000, arcDeg: 180, deadZoneM: 0,
    seats: ["ship", "emplaced"], exotic: true,
    effect: "Its real read is displacement: it pulls and shoves. Plasma-gated in production (spec §4).",
    counter: { note: "Mass answers her: heavy hulls are shoved least (the Shear judge's bracing read, below)." },
    bill: { warplate: 8, embers: 2, chipsets: 2, plasma: 5 },
    dropTier: "pocket-rarest",
  },
  {
    id: "resonator", name: "Resonator", family: "resonator", cls: "medium", kind: "sonic",
    damage: 0, ratePerMin: 30, rangeM: 900, arcDeg: 90, deadZoneM: 0,
    seats: ["ship", "emplaced"], exotic: true,
    effect: "She does not dent armor — she shakes the crew and the systems inside it: guns lose their rate while she sings (RESONATOR_RATE_MULT below).",
    counter: { note: "The Hush line (damping) and Reactive's damping weave.", armorKind: "reactive", modifierId: "mod-hush" },
    bill: { embers: 4, chipsets: 4, plasma: 3 },
    dropTier: "pocket-rarest",
  },
  {
    id: "sunlance", name: "Sunlance", family: "sunlance", cls: "heavy", kind: "beam",
    damage: 55, ratePerMin: 0, continuous: true, rangeM: 3200, arcDeg: 60, deadZoneM: 0,
    seats: ["ship", "emplaced"], exotic: true,
    effect: "A held lance of light; the longer she holds, the deeper she burns.",
    counter: { note: "Ablative — the standing answer: she eats the soak pool first, and the pool is finite.", armorKind: "ablative" },
    bill: { warplate: 3, embers: 4, chipsets: 2, plasma: 4 },
    dropTier: "pocket-rarest",
  },
  {
    id: "kiln", name: "Kiln", family: "kiln", cls: "medium", kind: "energy",
    damage: 18, ratePerMin: 60, rangeM: 500, arcDeg: 120, deadZoneM: 0,
    seats: ["ship", "emplaced"], exotic: true,
    effect: "Cooks systems and crew through plate at knife range. Short reach is her price.",
    counter: { note: "Ablative skin + shielding (the Aegis seat and shield equipment) — and 500 m is a short walk to be out of.", armorKind: "ablative" },
    bill: { warplate: 3, embers: 4, chipsets: 2, plasma: 2, dust: 1 },
    dropTier: "pocket-rarest",
  },
  {
    id: "shear", name: "Shear", family: "shear", cls: "heavy", kind: "unspoken",
    damage: 40, ratePerMin: 12, rangeM: 1800, arcDeg: 90, deadZoneM: 0,
    seats: ["ship", "emplaced"], exotic: true,
    effect: "Tears at structure itself; bends incoming fire off its line.",
    counter: { note: "Mass and bracing — Bulwark plating tiers shrug what light hulls cannot (the Shear judge, below)." },
    bill: { warplate: 8, embers: 2, chipsets: 2, plasma: 5 },
    dropTier: "pocket-rarest",
  },
  {
    id: "eclipse", name: "Eclipse", family: "eclipse", cls: "support", kind: "unspoken",
    damage: 0, ratePerMin: 6, rangeM: 2400, arcDeg: 360, deadZoneM: 0,
    seats: ["emplaced", "ship"], exotic: true,
    effect: "The lights go out: radar and comms die in her circle while she holds.",
    counter: { note: "The Signal line and hardened sensor cores (the §4 sensor core).", modifierId: "mod-signal" },
    bill: { chipsets: 6, plasma: 2, dust: 1 },
    dropTier: "pocket-rarest",
  },
];

// ---- the personal scale ---------------------------------------------------------
// The hero's own gun (ground-fight.ts's fire control: the pack-fed
// personal gun). Troop weapons dress from these same families at
// troop scale (standing law) — the armory's per-race families map
// onto the catalogue's families as data (TROOP_FAMILY_MAP below);
// the armory keeps its own catalogue and value curve.

const PERSONAL: readonly WeaponDef[] = [
  {
    id: "hero-gun", name: "Personal Gun", family: "chaingun", cls: "light", kind: "kinetic",
    damage: 4, ratePerMin: 240, rangeM: 45, arcDeg: 360, deadZoneM: 0,
    seats: ["personal"],
    counter: { note: "Plate answers kinetic, at troop scale as at ship scale.", armorKind: "plate" },
    bill: { warplate: 1, embers: 1 },
  },
];

/** THE CATALOGUE — every weapon in the game, one card each. */
export const WEAPONS: readonly WeaponDef[] = [...STD, ...SUPPORT, ...EXOTICS, ...PERSONAL];

const BY_ID: ReadonlyMap<string, WeaponDef> = new Map(WEAPONS.map((w) => [w.id, w]));

/** One weapon's card, or null when the id names no weapon. */
export function weaponDef(id: string | null | undefined): WeaponDef | null {
  if (!id) return null;
  return BY_ID.get(id) ?? null;
}

/** A weapon's size class, or null when the id names no weapon. */
export function weaponClassOf(id: string | null | undefined): WeaponClass | null {
  return weaponDef(id)?.cls ?? null;
}

/** A weapon's damage word, or null when the id names no weapon. */
export function damageKindOf(id: string | null | undefined): DamageKind | null {
  return weaponDef(id)?.kind ?? null;
}

/** Every weapon of one family (a family is one weapon in several seats). */
export function weaponsOfFamily(family: string): WeaponDef[] {
  return WEAPONS.filter((w) => w.family === family);
}

/** The exotics shelf. */
export function exoticWeapons(): WeaponDef[] {
  return WEAPONS.filter((w) => w.exotic === true);
}

/** THE POCKET DROP HOOK (spec §2): the rarest tier's pool — the
 *  exotics, whose drop home is the wormhole pocket. The pocket table
 *  (wormhole build) and wave 3's line consume this list; the roller
 *  itself is theirs. Ids only, catalogue order. */
export function pocketDropPool(): string[] {
  return WEAPONS.filter((w) => w.dropTier === "pocket-rarest").map((w) => w.id);
}

// ---- size classes and who carries them (spec §1 fit shape + §2) ------------------

/** Gun classes each hull may fit in her gun slot (spec §1 fit shape).
 *  SUPPORT never rides the gun slot (spec §2: emplaced, or a ship
 *  MOUNT — the signature mounts are part of the hull, not fittings).
 *  PENCILS: fatcat LIGHT only (spec §5 item 4), herald L–M (§1 table);
 *  the tender is LIGHT only (her addendum: "light guns only"). */
export const GUN_CLASSES_BY_HULL: Record<ShipClass, readonly WeaponClass[]> = {
  scout: ["light"],
  herald: ["light", "medium"],
  frigate: ["light", "medium"],
  vanguard: ["light", "medium", "heavy"],
  bulwark: ["light", "medium", "heavy"],
  fatcat: ["light"],
  tender: ["light"],
};

/** May this hull fit this weapon in her gun slot? The hull's own gun
 *  (null kind) always stands. A weapon with no catalogue card never
 *  fits (the fitting judges refuse unknown kinds on their own). */
export function gunClassAllowed(cls: ShipClass, weaponId: string | null | undefined): boolean {
  if (!weaponId) return true;
  const wc = weaponClassOf(weaponId);
  if (!wc) return false;
  return (GUN_CLASSES_BY_HULL[cls] ?? ["light"]).includes(wc);
}

/** The gate as the fitting door speaks it: null when the fit may
 *  proceed, else the one-line refusal naming what she may carry
 *  (the Button Law's gate line). The scout's refusal keeps her
 *  standing words — she is the law the rest of the table extends. */
export function gunClassGateLine(cls: ShipClass, weaponId: string | null | undefined): string | null {
  if (gunClassAllowed(cls, weaponId)) return null;
  const def = weaponDef(weaponId);
  const name = def?.name ?? String(weaponId);
  const wc = def?.cls ?? "support";
  if (cls === "scout") {
    return `The ${name} can't ride the Scout — she carries ONE gun, chaingun class, and nothing heavier. She's a paper bag with eyes: her radar is her weapon. Fit the Chaingun, or keep her own hull gun.`;
  }
  const allowed = (GUN_CLASSES_BY_HULL[cls] ?? ["light"]).join("–").toUpperCase();
  return `The ${name} is a ${wc.toUpperCase()} weapon — this hull's gun slot takes ${allowed} only. Fit a weapon she may carry, or keep her own hull gun.`;
}

// ---- standing gifts and exotic reads (the judges' pencils) ------------------------

/** The Targeting Array's gift to nearby guns (spec §2 PENCIL:
 *  +20% range). The array's consumers read it from here. */
export const TARGETING_ARRAY_RANGE_MULT = 1.2;

/** The Resonator's read on a gun she sings at (spec §2): the target's
 *  guns lose rate while she holds. PENCIL: rate × 0.6. */
export const RESONATOR_RATE_MULT = 0.6;

/** A gun's rate under the Resonator's song: the Hush line (damping)
 *  answers her whole; Reactive's damping weave answers her in part
 *  (PENCIL: the weave restores half the loss). The judge the future
 *  space-combat build calls; unit-pinned here, as the salvage seam
 *  was pinned before its fight existed. */
export function resonatorRateMult(opts: { hush: boolean; armorKind?: string | null }): number {
  if (opts.hush) return 1;
  if (opts.armorKind === "reactive") return RESONATOR_RATE_MULT + (1 - RESONATOR_RATE_MULT) / 2;
  return RESONATOR_RATE_MULT;
}

/** The Shear's read against structure (spec §2): she tears at
 *  structure itself — but mass and bracing shrug her. The fraction
 *  of her damage that lands falls with the target's plating tier
 *  and hull mass (PENCIL curve): a bare light hull takes her whole;
 *  a braced Bulwark (tier 3, mass ≥ 260) takes a quarter. */
export function shearLandedFrac(opts: { platingTier: number; hullMass: number }): number {
  const tier = Math.max(0, Math.min(3, Math.floor(opts.platingTier) || 0));
  const mass = Math.max(0, opts.hullMass || 0);
  const brace = tier * 0.15 + Math.min(0.3, mass / 800);
  return Math.max(0.25, 1 - brace);
}

/** The Eclipse's read (spec §2): inside her circle, radar and comms
 *  die — unless the hull carries the Signal line, whose hardened
 *  reach holds the lights on (PENCIL: the line answers her whole;
 *  the §4 sensor core's hardened variant is wave 3's part). */
export function eclipseBlinds(opts: { signalLine: boolean }): boolean {
  return !opts.signalLine;
}

// ---- troop scale: the armory family map (data, PENCIL) ------------------------------

/** Troop weapons dress from these same families at troop scale
 *  (standing law). The armory's five role types (armory.ts) read
 *  onto the catalogue's families — a map, not a merger: the armory
 *  keeps its per-race catalogue and its verified value curve. */
export const TROOP_FAMILY_MAP: Record<string, string> = {
  frontline: "chaingun",
  assault: "thresher",
  precision: "needle",
  siege: "thunder",
  engine: "targeting-array",
};
