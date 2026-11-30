// ============================================================================
// MODIFIER LINES — parts that bend a thing's numbers (Hans's doctrine,
// Nov 6 2026: modifiers attach to THINGS, never to heroes; this build
// Nov 21 2026 on his blessing of the plan + the ANTI family + the full
// brainstorm catalogue).
//
// THE SHAPE:
//   · A modifier is ONE LINE on a thing — a gun, a squad, a ship, a
//     machine (the buggy / the command ship), an extractor. The line
//     reads in plain words on the thing's card, and it bends a number
//     the game ALREADY keeps (the governing rule, Hans Nov 21: no new
//     systems, no sprawl). A line with no real number to bend is NOT
//     in the drop tables — it is named UNHOOKED in the checkpoint.
//   · A modifier is a PART: a physical item. Loose, it sits in the
//     colony's cargo (and is lootable cargo, like anything loose in
//     the hold). Fitted, it is equipped on its thing (and equipped
//     things are NOT lootable — the locked loot rule, raids.ts).
//   · Fitting is the EVE pattern (vehicle loadouts): fit and swap at
//     the machine, the part travels with the thing, one slot per host.
//   · A two-line piece is one part carrying two lines (tier 3) — the
//     rare salvage brag. Extractors take single-line parts only: their
//     standing slot (site-extractors.ts) holds one line id.
//
// THE CATALOGUE below is the single source: every def carries its host
// kinds, its tier, and its effect in one record. The extractor four
// keep their ids and numbers from EXTRACTOR_MODIFIERS (site-extractors
// stays the extractor engine; its defs are re-read here, never copied).
//
// THE ANTI FAMILY (Hans, Nov 21 ~11:18): counter-lines — they negate
// an enemy system instead of boosting your own. Host scoping (Hans
// ~11:19, his pencil): CLOAK / ANTI-RADAR IS SHIP-ONLY; the SCRAMBLER
// is ship-primary. Their consumers are the game's real judges:
//   · Scrambler → ground/target-lock.ts: a lock stepped against a
//     scrambler carrier breaks with reason "scrambled"; a lock cannot
//     be acquired on one at all.
//   · Cloak → ground/sector-scan.ts berthedShipContacts: a cloaked
//     hull drops out of the contact read for any viewer who is not
//     its owner. (v1's berth book carries the reader's own hulls, so
//     the foreign-viewer read is proven at the function; cross-colony
//     delivery of hull records is the named gap — the ew.ts shape.)
// ============================================================================

import type { GameState } from "./types";

// ---- hosts, tiers, effects ---------------------------------------------------

export type ModifierHostKind = "gun" | "squad" | "ship" | "vehicle" | "extractor";

/** 1 common · 2 strong · 3 = a two-line piece (an item shape, not a def). */
export type ModifierTier = 1 | 2;

/** The effect vocabulary — every field bends a number the game keeps.
 *  Neutral = field absent. All multipliers are pencils. */
export interface ModifierEffect {
  /** Damage out. */
  damageMult?: number;
  /** Rate of fire. */
  rateOfFireMult?: number;
  /** Weapon range. */
  rangeMult?: number;
  /** Accuracy / grip (hit-factor scale on the tracking ladder). */
  accuracyMult?: number;
  /** Movement / top speed. */
  speedMult?: number;
  /** Health regen / repair rate added, hull-or-hp fraction per minute. */
  regenPerMin?: number;
  /** Damage taken (below 1 = tougher). */
  armorMult?: number;
  /** Cargo / rack capacity, flat units added. */
  capacityAdd?: number;
  /** Scan / sensor reach. */
  reachMult?: number;
  /** Power burn (fuel/battery per meter; below 1 = sipper). */
  burnMult?: number;
  /** Ship handling (turn/climb authority). */
  handlingMult?: number;
  /** Hull mass (below 1 = lightening) — consumer is the wormhole
   *  Mass stat (wormhole build); the read ships here, the debit
   *  there. NOT in the drop tables until that merge lands. */
  massMult?: number;
  /** Salvage quality: shifts drop tier rolls toward strong lines. */
  prospector?: boolean;
  /** ANTI: enemy target locks on the carrier break / fail to hold. */
  antiLock?: boolean;
  /** ANTI (ship only): the carrier is absent from enemy hull contacts. */
  cloak?: boolean;
  /** COUNTER (weapons wave, Nov 22 2026): damping — a Resonator's
   *  song dies on this carrier; her guns keep their rate (the
   *  resonatorRateMult judge, game/weapons.ts). */
  hush?: boolean;
  /** COUNTER (weapons wave): a hardened signal spine — an Eclipse
   *  cannot put this carrier's lights out (the eclipseBlinds judge,
   *  game/weapons.ts). Its reachMult stands in the read beside it;
   *  the sensor judges land with their waves (the race-hull pattern). */
  signal?: boolean;
  // The extractor slice (site-extractors.ts consumes these by id):
  emberYieldMult?: number;
  pullMult?: number;
  cellMult?: number;
  wearMult?: number;
}

export interface ModifierDef {
  id: string;
  name: string;
  /** The line as it reads on the thing's card — plain words. */
  line: string;
  hosts: readonly ModifierHostKind[];
  tier: ModifierTier;
  effect: ModifierEffect;
}

// ---- the catalogue (single source; EVERY NUMBER A PENCIL) --------------------

/** The extractor four — the Nov 7 seed set. THIS table is the single
 *  source: site-extractors.ts derives its EXTRACTOR_MODIFIERS (the
 *  machine engine's shape) from these defs, so the numbers live in
 *  exactly one place. */
const EXTRACTOR_DEFS: readonly ModifierDef[] = [
  { id: "mod-sifter", name: "Ember Sifter", line: "Sifting screens in the hopper throat: ember deposits pay a quarter more.", hosts: ["extractor"], tier: 1, effect: { emberYieldMult: 1.25 } },
  { id: "mod-bore", name: "Deep Bore Head", line: "A heavier, hotter bit: pulls a fifth faster, wears a quarter faster.", hosts: ["extractor"], tier: 1, effect: { pullMult: 1.2, wearMult: 1.25 } },
  { id: "mod-cells", name: "Long-Life Cell Rack", line: "A rewired rack that sips: every pack carries a third further.", hosts: ["extractor"], tier: 1, effect: { cellMult: 1.33 } },
  { id: "mod-seal", name: "Dust Seal Kit", line: "Seals and scrapers at the ram: wear climbs a third slower.", hosts: ["extractor"], tier: 1, effect: { wearMult: 0.7 } },
];

export const MODIFIER_CATALOGUE: readonly ModifierDef[] = [
  ...EXTRACTOR_DEFS,

  // ---- GUN (the hero's personal gun — the line is on the gun) ----
  { id: "mod-hot-load", name: "Hot Load", line: "Rounds loaded hot: the gun hits a quarter harder.", hosts: ["gun"], tier: 1, effect: { damageMult: 1.25 } },
  { id: "mod-hair-trigger", name: "Hair Trigger", line: "A trigger with no patience: the gun fires a third faster.", hosts: ["gun"], tier: 1, effect: { rateOfFireMult: 1.3 } },
  { id: "mod-long-glass", name: "Long Glass", line: "A glass that reaches: the gun's shots carry a fifth further.", hosts: ["gun"], tier: 1, effect: { rangeMult: 1.2 } },
  { id: "mod-forge-load", name: "Forge Load", line: "Forge-pressed rounds: the gun hits two-fifths harder.", hosts: ["gun"], tier: 2, effect: { damageMult: 1.4 } },

  // ---- VEHICLE (the buggy + the command ship on the ground) ----
  { id: "mod-overdrive", name: "Overdrive Governor", line: "The governor lets go: she runs an eighth faster.", hosts: ["vehicle"], tier: 1, effect: { speedMult: 1.12 } },
  { id: "mod-plate-weave", name: "Plate Weave", line: "Woven plate under the skin: she takes a sixth less damage.", hosts: ["vehicle"], tier: 1, effect: { armorMult: 0.85 } },
  { id: "mod-lean-burn", name: "Lean Burn", line: "A lean mix in the tanks: she burns a quarter less per mile.", hosts: ["vehicle"], tier: 1, effect: { burnMult: 0.75 } },
  { id: "mod-deep-racks", name: "Deep Racks", line: "Racks rebuilt deep: four more units ride aboard.", hosts: ["vehicle"], tier: 1, effect: { capacityAdd: 4 } },
  { id: "mod-knitter", name: "Knitter Rig", line: "A rig that never sleeps: the hull knits itself, slow and steady.", hosts: ["vehicle"], tier: 2, effect: { regenPerMin: 0.01 } },

  // ---- SQUAD (the whole squad carries the line) ----
  { id: "mod-march-order", name: "March Order", line: "Drilled to the drum: the squad marches a seventh faster.", hosts: ["squad"], tier: 1, effect: { speedMult: 1.15 } },
  { id: "mod-heavy-bolts", name: "Heavy Bolts", line: "Heavy bolts all round: the squad hits a fifth harder.", hosts: ["squad"], tier: 1, effect: { damageMult: 1.2 } },
  { id: "mod-field-dressing", name: "Field Dressing Line", line: "Dressings at every belt: the squad's hurt mends as it stands.", hosts: ["squad"], tier: 2, effect: { regenPerMin: 0.008 } },

  // ---- SHIP (fleet hulls + the command ship's hull) ----
  { id: "mod-chaff-choir", name: "Chaff Choir", line: "SCRAMBLER — her choir sings locks apart: no enemy lock holds on this hull.", hosts: ["ship"], tier: 2, effect: { antiLock: true } },
  { id: "mod-quiet-hull", name: "Quiet Hull", line: "CLOAK — a hull that answers no radar: she does not appear on enemy contacts.", hosts: ["ship"], tier: 2, effect: { cloak: true } },
  { id: "mod-prospector", name: "Prospector Rig", line: "A nose for the good stuff: salvage comes up richer, never more.", hosts: ["ship"], tier: 2, effect: { prospector: true } },
  { id: "mod-fine-controls", name: "Fine Controls", line: "Controls tuned to a hair: she turns and climbs a fifth keener.", hosts: ["ship"], tier: 1, effect: { handlingMult: 1.2 } },
  { id: "mod-lightening", name: "Lightening", line: "Stripped and shaved: the hull masses a fifth less.", hosts: ["ship"], tier: 2, effect: { massMult: 0.8 } },

  // ---- COUNTERS (weapons wave, Nov 22 2026 — the exotics' named answers,
  // spec §2: every exotic carries a counter, and two of them are lines) ----
  { id: "mod-hush", name: "Hush", line: "A damping weave in her skin: a Resonator's song dies on it — her guns keep their rate.", hosts: ["ship", "vehicle"], tier: 2, effect: { hush: true } },
  { id: "mod-signal", name: "Signal", line: "A hardened signal spine: her reach runs a quarter further, and an Eclipse cannot put her lights out.", hosts: ["ship"], tier: 1, effect: { signal: true, reachMult: 1.25 } },
];

export function modifierDef(id: string): ModifierDef | null {
  return MODIFIER_CATALOGUE.find((d) => d.id === id) ?? null;
}

/** Defs that may actually drop / be granted in this build: a def whose
 *  effect has no live consumer in this tree (Lightening — its mass
 *  debit lands with the wormhole build) never drops, so no player is
 *  ever handed a line that does nothing. */
export const DROPPABLE_MODIFIER_IDS: readonly string[] = MODIFIER_CATALOGUE
  .filter((d) => d.id !== "mod-lightening")
  .map((d) => d.id);

// ---- parts: the inventory ------------------------------------------------------

/** Where a fitted part rides. `ref` names the thing: a vehicle id
 *  ("buggy" | "ship"), a squad vector ("MAIN"…), a fleet ship id,
 *  an extractor key ("<zoneId>:<extractorId>"), or "hero-gun". */
export interface ModifierHostRef {
  kind: ModifierHostKind;
  ref: string;
}

export interface ModifierPart {
  /** Instance id (stable, unique per part). */
  id: string;
  /** 1 line (common/strong) or 2 lines (a two-line piece, tier 3). */
  lines: string[];
  /** Null = loose in cargo (lootable). Set = fitted (equipped, safe). */
  fittedTo: ModifierHostRef | null;
  /** A REMNANT (salvage law, Nov 21 2026): the part came off a
   *  wreck damaged. It fits and works, but every numeric bend is
   *  at clean HALF strength (partEffect halves it); the boolean
   *  lines (cloak / anti-lock / prospector) cannot halve and stand
   *  whole — a pencil, named in the salvage checkpoint. Absent =
   *  a whole part (every pre-salvage record). */
  remnant?: boolean;
}

export interface ModifierState {
  parts: ModifierPart[];
  /** Monotonic instance counter (ids never reuse). */
  seq: number;
}

export function ensureModifiers(state: GameState): ModifierState {
  const raw = (state as unknown as { modifiers?: ModifierState }).modifiers;
  if (!raw || !Array.isArray(raw.parts)) {
    const fresh: ModifierState = { parts: [], seq: 1 };
    (state as unknown as { modifiers?: ModifierState }).modifiers = fresh;
    return fresh;
  }
  if (typeof raw.seq !== "number" || !(raw.seq >= 1)) raw.seq = raw.parts.length + 1;
  return raw;
}

export function modifierStateOf(state: GameState): ModifierState {
  return ensureModifiers(state);
}

/** Loose parts — the cargo list. These are lootable; fitted are not. */
export function looseParts(state: GameState): ModifierPart[] {
  return ensureModifiers(state).parts.filter((p) => p.fittedTo === null);
}

/** The part fitted on a host, if any (one slot per host). */
export function partFittedOn(state: GameState, host: ModifierHostRef): ModifierPart | null {
  return (
    ensureModifiers(state).parts.find(
      (p) => p.fittedTo !== null && p.fittedTo.kind === host.kind && p.fittedTo.ref === host.ref,
    ) ?? null
  );
}

/** Grant a part (a drop, a reward). Lines are validated against the
 *  catalogue; unknown lines are refused whole. */
export function grantModifierPart(
  state: GameState,
  lines: readonly string[],
  opts?: { remnant?: boolean },
): ModifierPart | null {
  const clean = lines.filter((id) => modifierDef(id) !== null);
  if (clean.length === 0 || clean.length > 2) return null;
  if (new Set(clean).size !== clean.length) return null;
  const ms = ensureModifiers(state);
  const part: ModifierPart = { id: `modpart-${ms.seq}`, lines: [...clean], fittedTo: null };
  if (opts?.remnant) part.remnant = true;
  ms.seq += 1;
  ms.parts.push(part);
  return part;
}

// ---- effect aggregation --------------------------------------------------------

const NEUTRAL: Required<ModifierEffect> = {
  damageMult: 1, rateOfFireMult: 1, rangeMult: 1, accuracyMult: 1, speedMult: 1,
  regenPerMin: 0, armorMult: 1, capacityAdd: 0, reachMult: 1, burnMult: 1,
  handlingMult: 1, massMult: 1, prospector: false, antiLock: false, cloak: false,
  hush: false, signal: false,
  emberYieldMult: 1, pullMult: 1, cellMult: 1, wearMult: 1,
};

/** A remnant weapon's rate of fire at clean half (the salvage
 *  law): the interval doubles, the damage is untouched. THE one
 *  definition — the ground judges consume it from here (a leaf
 *  module) so no import cycle forms around salvage.ts. */
export function remnantIntervalS(intervalS: number, remnant: boolean): number {
  return remnant ? intervalS * 2 : intervalS;
}

/** A remnant's bend at clean half (the salvage law): a multiplier
 *  moves halfway to neutral — 1.25 reads 1.125, 0.85 reads 0.925.
 *  THE one definition — salvage.ts consumes it too. */
export function halfBend(mult: number): number {
  return 1 + (mult - 1) / 2;
}

/** The summed effect of every line on a part (multipliers multiply,
 *  flats add, flags OR). A null part reads neutral. A REMNANT part
 *  bends at half: multipliers halfway to 1, flats halved, flags
 *  whole (they cannot halve — the salvage pencil). */
export function partEffect(part: ModifierPart | null): Required<ModifierEffect> {
  const out = { ...NEUTRAL };
  if (!part) return out;
  const remnant = part.remnant === true;
  const bend = (m: number) => (remnant ? halfBend(m) : m);
  const flat = (n: number) => (remnant ? n / 2 : n);
  for (const id of part.lines) {
    const def = modifierDef(id);
    if (!def) continue;
    const e = def.effect;
    out.damageMult *= bend(e.damageMult ?? 1);
    out.rateOfFireMult *= bend(e.rateOfFireMult ?? 1);
    out.rangeMult *= bend(e.rangeMult ?? 1);
    out.accuracyMult *= bend(e.accuracyMult ?? 1);
    out.speedMult *= bend(e.speedMult ?? 1);
    out.regenPerMin += flat(e.regenPerMin ?? 0);
    out.armorMult *= bend(e.armorMult ?? 1);
    out.capacityAdd += flat(e.capacityAdd ?? 0);
    out.reachMult *= bend(e.reachMult ?? 1);
    out.burnMult *= bend(e.burnMult ?? 1);
    out.handlingMult *= bend(e.handlingMult ?? 1);
    out.massMult *= bend(e.massMult ?? 1);
    out.prospector = out.prospector || (e.prospector ?? false);
    out.antiLock = out.antiLock || (e.antiLock ?? false);
    out.cloak = out.cloak || (e.cloak ?? false);
    out.hush = out.hush || (e.hush ?? false);
    out.signal = out.signal || (e.signal ?? false);
    out.emberYieldMult *= bend(e.emberYieldMult ?? 1);
    out.pullMult *= bend(e.pullMult ?? 1);
    out.cellMult *= bend(e.cellMult ?? 1);
    out.wearMult *= bend(e.wearMult ?? 1);
  }
  return out;
}

/** The effect riding on one host right now (neutral when bare). */
export function hostEffect(state: GameState, host: ModifierHostRef): Required<ModifierEffect> {
  return partEffect(partFittedOn(state, host));
}

/** The same reads over a bare parts list — the ground view's seam:
 *  GroundView receives state slices, not the whole state, so its
 *  hosts hand it the parts list and it reads effects from that. */
export function partFittedOnParts(
  parts: readonly ModifierPart[] | null | undefined,
  host: ModifierHostRef,
): ModifierPart | null {
  return (
    (parts ?? []).find(
      (p) => p.fittedTo !== null && p.fittedTo.kind === host.kind && p.fittedTo.ref === host.ref,
    ) ?? null
  );
}

export function hostEffectOfParts(
  parts: readonly ModifierPart[] | null | undefined,
  host: ModifierHostRef,
): Required<ModifierEffect> {
  return partEffect(partFittedOnParts(parts, host));
}

/** The battle scene's squad table: per standing-squad vector, the
 *  fitted line's bends the scene sim prices (damage dealt, march
 *  speed, standing regen). Only fitted squads appear; the scene
 *  reads absent as unbent. Server-resolved battles price whole
 *  forces per side and keep no per-squad number — the scene is the
 *  squad consumer (the escort-bend seam's own v1 shape). */
export interface SquadModifierFx {
  damageMult: number;
  speedMult: number;
  regenPerMin: number;
}
export function squadModifierTable(state: GameState): Record<string, SquadModifierFx> {
  const out: Record<string, SquadModifierFx> = {};
  for (const part of ensureModifiers(state).parts) {
    if (part.fittedTo?.kind !== "squad") continue;
    const eff = partEffect(part);
    out[part.fittedTo.ref] = {
      damageMult: eff.damageMult,
      speedMult: eff.speedMult,
      regenPerMin: eff.regenPerMin,
    };
  }
  return out;
}

// ---- the ANTI reads --------------------------------------------------------------

/** Does this fleet hull carry a scrambler? (The lock judge's input.) */
export function shipScrambled(state: GameState, shipId: string): boolean {
  return hostEffect(state, { kind: "ship", ref: shipId }).antiLock;
}

/** Does this fleet hull carry a cloak? (The contact read's input.) */
export function shipCloaked(state: GameState, shipId: string): boolean {
  return hostEffect(state, { kind: "ship", ref: shipId }).cloak;
}

/** Does this carrier wear the Hush? (The Resonator judge's input —
 *  ships and machines both get sung at; the host decides the ref.) */
export function carrierHushed(state: GameState, host: ModifierHostRef): boolean {
  return hostEffect(state, host).hush;
}

/** Does this fleet hull carry the Signal line? (The Eclipse judge's
 *  input: her lights stay on inside the circle.) */
export function shipSignalLined(state: GameState, shipId: string): boolean {
  return hostEffect(state, { kind: "ship", ref: shipId }).signal;
}

/** Hull mass multiplier for a ship (1 = unbent). The wormhole build's
 *  pass debit reads this when its Mass stat lands. */
export function shipMassMult(state: GameState, shipId: string): number {
  return hostEffect(state, { kind: "ship", ref: shipId }).massMult;
}

/** Is a Prospector Rig fitted on any hull? (Drop-quality read.) */
export function prospectorFitted(state: GameState): boolean {
  return ensureModifiers(state).parts.some(
    (p) => p.fittedTo?.kind === "ship" && partEffect(p).prospector,
  );
}

// ---- fitting verbs ---------------------------------------------------------------

export type ModifierFitResult = { ok: true; part: ModifierPart } | { ok: false; error: string };

function hostAccepts(part: ModifierPart, host: ModifierHostRef): string | null {
  for (const id of part.lines) {
    const def = modifierDef(id);
    if (!def) return "That part carries a line nobody knows.";
    if (!def.hosts.includes(host.kind)) {
      return `${def.name} does not fit ${hostNoun(host.kind)} — it belongs on ${def.hosts.map(hostNoun).join(" or ")}.`;
    }
  }
  if (host.kind === "extractor" && part.lines.length > 1) {
    return "An extractor's line holds one part-line only — a two-line piece does not fit her.";
  }
  return null;
}

export function hostNoun(kind: ModifierHostKind): string {
  switch (kind) {
    case "gun": return "a gun";
    case "squad": return "a squad";
    case "ship": return "a ship";
    case "vehicle": return "a machine";
    case "extractor": return "an extractor";
  }
}

/** Fit a loose part onto a host. One slot: a part already riding the
 *  host is swapped back to cargo in the same motion. */
export function fitModifierPart(
  state: GameState,
  partId: string,
  host: ModifierHostRef,
): ModifierFitResult {
  // Extractors fit standing at the machine (their slot lives on the
  // machine's own record) — one door for that host, never two.
  if (host.kind === "extractor") {
    return { ok: false, error: "An extractor is fitted standing at the machine — her own bench does it." };
  }
  const ms = ensureModifiers(state);
  const part = ms.parts.find((p) => p.id === partId);
  if (!part) return { ok: false, error: "No such part in the hold." };
  if (part.fittedTo) return { ok: false, error: "That part is already fitted — unfit it first." };
  const gate = hostAccepts(part, host);
  if (gate) return { ok: false, error: gate };
  const standing = partFittedOn(state, host);
  if (standing) standing.fittedTo = null;
  part.fittedTo = { kind: host.kind, ref: host.ref };
  return { ok: true, part };
}

/** Unfit the part riding a host — it returns to cargo, loose again. */
export function unfitModifierPart(
  state: GameState,
  host: ModifierHostRef,
): ModifierFitResult {
  if (host.kind === "extractor") {
    return { ok: false, error: "An extractor is fitted standing at the machine — her own bench does it." };
  }
  const part = partFittedOn(state, host);
  if (!part) return { ok: false, error: "Nothing is fitted there." };
  part.fittedTo = null;
  return { ok: true, part };
}

// ---- the extractor door lives in site-extractors.ts (fitExtractorFromHold):
// the machine's own verbs fit its lines; the hold is where the part waits.
// This module stays the catalogue + parts ledger, so nothing cycles.

/** The extractor host ref for a planted machine. */
export function extractorHostRef(zoneId: string, extractorId: string): ModifierHostRef {
  return { kind: "extractor", ref: `${zoneId}:${extractorId}` };
}

// ---- the card read -----------------------------------------------------------------

/** One host's card: the fitted part's lines in plain words, or the
 *  bare line. The UI renders this verbatim (dyslexia ledger shape). */
export interface ModifierCardLine {
  name: string;
  line: string;
}
export function modifierCardLines(state: GameState, host: ModifierHostRef): ModifierCardLine[] {
  const part = partFittedOn(state, host);
  if (!part) return [];
  return part.lines
    .map((id) => modifierDef(id))
    .filter((d): d is ModifierDef => d !== null)
    .map((d) => ({ name: d.name, line: d.line }));
}

// ---- drop tables -------------------------------------------------------------------

/** Tier weights for a fresh roll (PENCILS — see checkpoint §1):
 *  80% tier 1 · 18% tier 2 · 2% a two-line piece. A fitted Prospector
 *  Rig shifts quality (never quantity): tier 2 doubles, two-line
 *  pieces triple, tier 1 gives up the difference. */
export interface ModifierTierWeights { tier1: number; tier2: number; twoLine: number }
export const MODIFIER_TIER_WEIGHTS: ModifierTierWeights = { tier1: 0.8, tier2: 0.18, twoLine: 0.02 };
export const PROSPECTOR_TIER_WEIGHTS: ModifierTierWeights = { tier1: 0.56, tier2: 0.36, twoLine: 0.08 };

/** Drop chances per source (PENCILS): a player should be glad, not
 *  flooded. */
export const MODIFIER_DROP_CHANCE = {
  /** Chorus-site salvage, per completed expedition. */
  chorusSite: 0.06,
  /** A belt rock worked to its end, per rock. */
  beltRock: 0.03,
} as const;

/** THE POCKET HOOK — the wormhole build plugs its pocket table into
 *  this shape: richer weights, same roller. No pocket content here. */
export interface ModifierDropTable {
  chance: number;
  weights: ModifierTierWeights;
  /** Restrict the pool to these def ids (null = every droppable def). */
  pool: readonly string[] | null;
}
export const POCKET_MODIFIER_TABLE: ModifierDropTable = {
  chance: 0.25,
  weights: { tier1: 0.4, tier2: 0.45, twoLine: 0.15 },
  pool: null,
};

function pick<T>(rng: () => number, list: readonly T[]): T | null {
  if (list.length === 0) return null;
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

/** Roll a drop from a table. Returns the granted part, or null (no
 *  drop, or an empty pool). `rng` is the caller's own stream — the
 *  roller invents no second one. Prospector shifts the weights when
 *  the caller says the colony runs one (belt/expedition callers read
 *  prospectorFitted themselves so the roll stays pure). */
export function rollModifierDrop(
  state: GameState,
  table: ModifierDropTable,
  rng: () => number,
  opts?: { prospector?: boolean },
): ModifierPart | null {
  if (rng() >= table.chance) return null;
  const weights = opts?.prospector ? PROSPECTOR_TIER_WEIGHTS : table.weights;
  const pool = (table.pool ?? DROPPABLE_MODIFIER_IDS)
    .map((id) => modifierDef(id))
    .filter((d): d is ModifierDef => d !== null);
  const t1 = pool.filter((d) => d.tier === 1);
  const t2 = pool.filter((d) => d.tier === 2);
  const roll = rng();
  if (roll < weights.twoLine) {
    const a = pick(rng, pool);
    const rest = pool.filter((d) => d.id !== a?.id);
    const b = pick(rng, rest);
    if (a && b) return grantModifierPart(state, [a.id, b.id]);
    if (a) return grantModifierPart(state, [a.id]);
    return null;
  }
  const strong = roll < weights.twoLine + weights.tier2;
  const def = pick(rng, strong ? (t2.length > 0 ? t2 : pool) : (t1.length > 0 ? t1 : pool));
  return def ? grantModifierPart(state, [def.id]) : null;
}

/** The wide-game tables (thin, per Hans's shape). */
export const CHORUS_SITE_MODIFIER_TABLE: ModifierDropTable = {
  chance: MODIFIER_DROP_CHANCE.chorusSite,
  weights: MODIFIER_TIER_WEIGHTS,
  pool: null,
};
export const BELT_ROCK_MODIFIER_TABLE: ModifierDropTable = {
  chance: MODIFIER_DROP_CHANCE.beltRock,
  weights: MODIFIER_TIER_WEIGHTS,
  pool: null,
};
