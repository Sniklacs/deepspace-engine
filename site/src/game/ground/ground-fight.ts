// ============================================================================
// GROUND FIGHT — the FIRST FIGHT (design/fps-endgame.md, build order
// step 2; owner, Oct 24 2026: "we'll add a weapon and we'll go to town
// fighting"). A hero, a weapon, and a squad of Chorus standing on the
// beachhead's real ground — resolved by the JUDGE's own numbers, never
// a second engine:
//
//   • RANGES — the hero's gun reaches 45 m (charge.ts WEAPONS_RANGE ×
//     battle-scene-model's METERS_PER_WORLD_UNIT 100); TROOP kinds reach
//     their own kind's number in the living TROOP_RANGE_M table
//     (troops.ts — owner 2026-11-02, Consistent Range doctrine: the same
//     meters in every scene). Inside a weapon's reach, fire lands;
//     outside it, that weapon simply does not reach.
//   • THE EXCHANGE TICK 0.28 s — the BattleScene firing loop's cadence.
//     Per tick, a rifle deals (0.015 + roll × 0.03) hp01, scaled by the
//     tier ratio (tierPowerMult, troops.ts) — the scene's rifle line,
//     verbatim.
//   • THE GOVERNOR — the scene's damage ledger multiplies every amount
//     by ATTRITION_SCALE 0.6 and caps each SQUAD's loss per tick at
//     max(0.05, 0.006 × alive). The hero is a squad of one; the Chorus
//     patrol is a squad of five. Both caps bind here exactly as they
//     bind there. No burst wipes — on the ground either.
//   • LINE OF SIGHT IS A WEAPON LAW (fps-endgame.md): direct fire must
//     SEE. A bunker or turret pedestal (≥2 m of concrete) between two
//     bodies breaks the shot, both ways. Stepping behind a bunker is
//     a real tactic on this ground, not a rendering trick.
//   • THE LAND ITSELF IS COVER (owner, Nov 4 2026 — topography in
//     everything): the same sight test ALSO walks the terrain
//     (ground-height.ts — the satellite's own hill seeds): a crest
//     between two bodies breaks the shot exactly like a wall, and
//     climbing to a standoff costs the patrol speed (the slope law,
//     ground-model.ts). Arcing fire keeps its arc exemption; the
//     God's Eye is orbital and never checks. NO damage terms ride
//     the height in v1 — height is sight and movement, nothing else.
//   • Health is the house pool: hp01, 1 = whole — the same normalized
//     health every SceneUnit carries (battle-scene-model.ts).
//
// PENCILS (calibration, flagged for the owner's red pen — the design
// book leaves the hero's gun unpriced: fps-endgame.md "Open"):
//   • HERO_GUN_MULT 4 — the hero's piece hits harder than a troop
//     rifle. It is a defined STARTER WEAPON: the colony's plainest
//     forged gun, an Assault-pattern piece (armory.ts WEAPON_TYPES
//     "assault", T1 base power 16 — the armory's stats are loadout
//     abstractions, so the seam is by reference: when hero gear lands
//     on the ground for real, this constant is where it plugs in).
//   • HERO_ARMOR_DIVISOR 2 — the hero wears armor (fps-endgame.md
//     "What the hero carries": armor is the thing between the hero
//     and the bullet); incoming judge damage divides by it. Tuned so
//     cover play wins and open ground kills: five rifles at full
//     bearing still take the hero in ~6 s of standing in the open —
//     the Fall is one bad decision away, as it should be.
//   • The squad: FIVE (the owner's "a squad"), mixed on the Chorus's
//     own doctrine — bulwark forward, reaver assault, longeye ranged
//     behind (chorus-doctrine.ts: layered defense — tanks forward,
//     ranged behind). All T1: a first fight, not a graded template.
//   • Standoff distances per kind (bulwark presses closest, longeye
//     hangs back) and the patrol's advance speed 2.4 m/s (troops move
//     slower than the hero's run — the commander can always break off).
//
// Pure and deterministic: one seeded stream per fight (mulberry32,
// audio/spatial.ts — the house dice), no Math.random, no DOM. The
// view (components/GroundView.tsx) drives it per frame and renders
// what it reports.
// ============================================================================
import { mulberry32, eventPan, type ListenerPose } from "../audio/spatial";
import {
  resolveTurretFire,
  type SupplyLedgerState,
  type TurretFeedBook,
  type TurretShotResult,
} from "../supply-runs";
import { tierPowerMult, troopRangeM, type TroopType } from "../war/troops";
import { WEAPONS_RANGE } from "../war/charge";
import { METERS_PER_WORLD_UNIT, SIEGE_BLAST_R_M, siegeFalloff } from "../war/battle-scene-model";
import {
  BEAM_BURN_PER_SEC,
  beamRampFactor,
  THRESHER_DAMAGE_PER_ROCKET,
  THRESHER_ROCKETS_PER_SALVO,
  THUNDER_TURRET_SHELL_DAMAGE,
  TREBUCHET_SHELL_DAMAGE,
  TURRETS,
  isTurretKind,
  turretMinRangeM,
  type TurretKind,
} from "../war/beachheads";
import {
  EYE_HEIGHT,
  FIELD_W,
  FIELD_D,
  hash01,
  slideMove,
  slopeSpeedFactor,
  type BoundaryContact,
  type GroundBox,
  type GroundScene,
  type HolderKind,
  type Pose,
  type WorldRimBounds,
} from "./ground-model";
import {
  empDealtMulForKind,
  fieldStateAt,
  inHostileField,
  tornDivisor,
  type FieldEmitter,
} from "../war/field-effects";
import { groundHeightAt } from "./ground-height";
import { STAND_TARGET_HEIGHT } from "./ground-posture";
import { BUILD_JUNK_HITS } from "../turret-packs";
import { armorKindTakenMult, armorPoolAbsorb, type ArmorKind } from "../armor";
import { damageKindOf, type DamageKind } from "../weapons";
import {
  trackingClassForKind,
  trackingDisplacedPos,
  trackingHitFactor,
  TRACKING_STILL_MPS,
} from "../war/tracking";

// ---- the judge's numbers, imported or mirrored with their sources -----------

/** The HERO's gun range in meters: 0.45 world units ≈ 45 m (turrets.md
 *  §5). This is the hero's own band (heroShoot) — troop kinds do NOT
 *  read it; they reach by TROOP_RANGE_M (troops.ts). The hero arsenal
 *  is a separate board; until it lands, the hero closes to 45 m. */
export const WEAPONS_RANGE_M = WEAPONS_RANGE * METERS_PER_WORLD_UNIT; // 45

/** The BattleScene exchange tick, seconds. */
export const EXCHANGE_TICK_S = 0.28;

/** The damage ledger's global scale (BattleScene ATTRITION_SCALE). */
export const ATTRITION_SCALE = 0.6;

/** The governor's per-squad per-tick cap (BattleScene SQUAD_DMG_CAP_*). */
export const SQUAD_DMG_CAP_FRAC = 0.006;
export const SQUAD_DMG_CAP_MIN = 0.05;
export function squadTickCap(alive: number): number {
  return Math.max(SQUAD_DMG_CAP_MIN, SQUAD_DMG_CAP_FRAC * alive);
}

/** One rifle's per-tick judge roll, before tier ratio and the ledger
 *  scale: (0.015 + roll × 0.03) hp01 — the BattleScene rifle line. */
export function rifleTickRoll(roll: number): number {
  return 0.015 + roll * 0.03;
}

// ---- pencils (see the header — calibration, owner's red pen) ----------------

export const HERO_GUN_MULT = 4;
export const HERO_ARMOR_DIVISOR = 2;
/** Hero trigger cadence: two shots per exchange tick, each carrying
 *  half a tick's judge amount (× HERO_GUN_MULT) — the trigger feels
 *  like a trigger; the damage per second stays the judge's. */
export const HERO_SHOT_INTERVAL_S = EXCHANGE_TICK_S / 2;
export const PATROL_ADVANCE_SPEED = 2.4; // m/s
/** Concrete this tall or taller breaks a rifle's line of sight. */
export const LOS_BLOCK_HEIGHT = 2.0;

/** The first fight's squad — five, on Chorus doctrine (tanks forward,
 *  ranged behind). Pencil composition; all T1. */
export const CHORUS_SQUAD: ReadonlyArray<{ kind: TroopType; standoff: number }> = [
  { kind: "bulwark", standoff: 17 },
  { kind: "bulwark", standoff: 19 },
  { kind: "reaver", standoff: 23 },
  { kind: "reaver", standoff: 26 },
  { kind: "longeye", standoff: 34 },
];

/** THE LADDER (owner Nov 26 2026): the First Fight button climbs —
 *  every level up, the Chorus fields ONE MORE member and grows
 *  stronger. PENCIL curve (the owner's pen): extra members cycle the
 *  doctrine kinds below with standoffs cycling the base squad's own
 *  band; member tier — the judge's strength knob, scaling both their
 *  damage and their toughness — rises one every four levels. Level 1
 *  is exactly CHORUS_SQUAD at tier 1: the first fight never changes. */
export const LADDER_EXTRA_CYCLE: ReadonlyArray<{ kind: TroopType; standoff: number }> = [
  { kind: "reaver", standoff: 21 },
  { kind: "bulwark", standoff: 17 },
  { kind: "longeye", standoff: 29 },
  { kind: "thunder", standoff: 25 },
  { kind: "warden", standoff: 33 },
];

/** The Chorus squad a ladder level fields: the base five plus one
 *  more member per level climbed. */
export function ladderSquadFor(level: number): { kind: TroopType; standoff: number }[] {
  const l = Math.max(1, Math.trunc(level) || 1);
  const specs = CHORUS_SQUAD.map((s) => ({ ...s }));
  for (let i = 0; i < l - 1; i++) {
    specs.push({ ...LADDER_EXTRA_CYCLE[i % LADDER_EXTRA_CYCLE.length] });
  }
  return specs;
}

/** The member tier a ladder level fields (PENCIL: +1 per four levels). */
export function ladderTierFor(level: number): number {
  const l = Math.max(1, Math.trunc(level) || 1);
  return 1 + Math.floor((l - 1) / 4);
}

/** Figure metrics per kind (meters) — the view draws bodies at these. */
export const FIGURE_METRICS: Record<string, { height: number; width: number }> = {
  bulwark: { height: 1.98, width: 0.86 },
  reaver: { height: 1.86, width: 0.66 },
  longeye: { height: 2.04, width: 0.6 },
  warden: { height: 1.9, width: 0.7 },
  thunder: { height: 1.94, width: 0.8 },
};

/** The SYNTH tracer voice battle-sfx speaks for a kind whose seat the
 *  owner has not picked. The seated kinds never reach this map: the
 *  views route bulwark/reaver/longeye fire to the owner's picked file
 *  takes first (battleSfx.shot). The old kinetic → synth-chaingun
 *  mapping is DELETED with the pew itself (owner, Nov 2 2026: the
 *  hero's gun "pew-pew" comes out) — no caller can fall back into it.
 *  WEAPON-SOUND CREW (Nov 20 2026): the map's truth today — "crack" IS
 *  still a synth laser (sawtooth sweep in battle-sfx.tracer), and the
 *  only kind that should reach it is the WARDEN, an energy emitter by
 *  fiction, still unseated (no picked take exists). The THUNDER is a
 *  siege piece: it takes the siege synth voice ("snipe", the railgun
 *  crack BattleScene already gives it) on this surface too, never the
 *  laser. The longeye branch stands for callers that reach this map
 *  before the seat check. */
export function tracerVoiceFor(kind: TroopType): "crack" | "snipe" {
  if (kind === "longeye") return "snipe";
  if (kind === "thunder") return "snipe";
  return "crack";
}

// ---- line of sight ------------------------------------------------------------

/** Segment vs one AABB (slab test in 2D). True when the open segment
 *  a→b passes through the box's footprint. */
function segmentHitsBox(
  ax: number, az: number, bx: number, bz: number, box: GroundBox,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  let t0 = 0;
  let t1 = 1;
  if (Math.abs(dx) < 1e-9) {
    if (ax < box.cx - box.hw || ax > box.cx + box.hw) return false;
  } else {
    let ta = (box.cx - box.hw - ax) / dx;
    let tb = (box.cx + box.hw - ax) / dx;
    if (ta > tb) { const q = ta; ta = tb; tb = q; }
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  if (Math.abs(dz) < 1e-9) {
    if (az < box.cz - box.hd || az > box.cz + box.hd) return false;
  } else {
    let ta = (box.cz - box.hd - az) / dz;
    let tb = (box.cz + box.hd - az) / dz;
    if (ta > tb) { const q = ta; ta = tb; tb = q; }
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return t1 >= t0 && t1 > 0 && t0 < 1;
}

/** Direct fire must SEE: true when no LOS-blocking concrete (bunkers,
 *  turret pedestals — the ≥2 m solids) crosses the line between two
 *  bodies. Rocks are low scatter and never block a standing shot. */
export function losClear(
  ax: number, az: number, bx: number, bz: number, boxes: GroundBox[],
): boolean {
  for (const b of boxes) {
    if (b.height < LOS_BLOCK_HEIGHT) continue;
    if (segmentHitsBox(ax, az, bx, bz, b)) return false;
  }
  return true;
}

/** The solids a TURRET's line must price: every box except the
 *  shooter's own mount — the pedestal it stands on (any box
 *  containing the gun point) and, for a bunker-mounted gun, its own
 *  bunker's box. The muzzle sits on top of its mount, so the line
 *  starts above the solid the shooter stands on. The scene stands
 *  emplaced kit on the bunker's apron, a step OFF the bunker's
 *  footprint — a containment-only rule leaves the gun's own bunker
 *  standing in every lane over itself (measured live, Nov 4 2026:
 *  a face-mounted Double Chaingun silent for a whole fight, lanes
 *  to every target crossing its own 5.6 m bunker, while its
 *  bunkermate Plasma Lance fired around the corner). Enemy bunkers
 *  and every other solid still block, exactly as they price
 *  rifles. One helper, used by the judge (turretShoot) and by any
 *  layer picking targets for the same guns, so picker and judge
 *  can never disagree about what a gun can see. */
export function losBoxesForShooter(
  boxes: GroundBox[],
  x: number,
  z: number,
  bunkerId?: string | null,
): GroundBox[] {
  return boxes.filter(
    (b) =>
      !(Math.abs(x - b.cx) <= b.hw && Math.abs(z - b.cz) <= b.hd) &&
      !(bunkerId != null && b.kind === "bunker" && b.bunkerId === bunkerId),
  );
}

// ---- terrain sight: the land is cover too ------------------------------------
//
// The ground under a body is groundHeightAt (ground-height.ts — the
// satellite's hill seeds in meters, derived from (x, z), never stored).
// A shot line runs from the shooter's EYE (his ground + his eye height)
// to the target's center mass (its ground + its profile height); the
// terrain along the line is sampled at ≤1.5 m steps, and any ground that
// rises above the line — a crest — breaks the shot like a wall does.
// The endpoints' own ground never blocks (a man standing on a hill sees
// off it; a man below it is hidden BY it, which is the whole point).

/** Where a figure's eye sits, as a fraction of its standing height. */
const MEMBER_EYE_FRACTION = 0.9;
/** Where a shot line aims on a figure: center mass. */
const MEMBER_TARGET_FRACTION = 0.55;

function figureHeight(kind: string): number {
  return FIGURE_METRICS[kind]?.height ?? 1.9;
}
/** A troop's eye height above its own ground. */
export function memberEyeHeight(kind: string): number {
  return figureHeight(kind) * MEMBER_EYE_FRACTION;
}
/** A troop's center-mass height above its own ground. */
export function memberTargetHeight(kind: string): number {
  return figureHeight(kind) * MEMBER_TARGET_FRACTION;
}

/** True when the TERRAIN alone leaves the shot line open: no ground
 *  along the segment rises above the line between the two eye/target
 *  points (each given as a height above its own ground). */
export function terrainLosClear(
  beachheadId: string,
  ax: number, az: number, eyeLocalA: number,
  bx: number, bz: number, eyeLocalB: number,
): boolean {
  const dist = Math.hypot(bx - ax, bz - az);
  if (dist < 1e-6) return true;
  const aAbs = groundHeightAt(beachheadId, ax, az) + eyeLocalA;
  const bAbs = groundHeightAt(beachheadId, bx, bz) + eyeLocalB;
  const steps = Math.max(2, Math.ceil(dist / 1.5));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const ground = groundHeightAt(beachheadId, ax + (bx - ax) * t, az + (bz - az) * t);
    if (ground > aAbs + (bAbs - aAbs) * t + 0.05) return false;
  }
  return true;
}

/** The full direct-fire sight law: concrete (losClear) AND land
 *  (terrainLosClear) must both leave the line open. */
export function sightClear(
  beachheadId: string,
  ax: number, az: number, bx: number, bz: number,
  boxes: GroundBox[],
  eyeLocalA: number, eyeLocalB: number,
): boolean {
  return losClear(ax, az, bx, bz, boxes)
    && terrainLosClear(beachheadId, ax, az, eyeLocalA, bx, bz, eyeLocalB);
}

// ---- the fight state -----------------------------------------------------------

export type FightPhase = "fighting" | "won" | "fallen";

export interface ChorusMember {
  id: string;
  kind: TroopType;
  tier: 1;
  x: number;
  z: number;
  hp01: number;
  state: "advance" | "hold" | "dead";
  standoff: number;
  /** Sim seconds since this member last fired (view: muzzle flash). */
  sinceShot: number;
  /** Sim seconds since this member last took a hit (view: hit flash). */
  sinceHit: number;
  /** Sim seconds since death (view: the fall). */
  sinceDeath: number;
  /** Current velocity, meters per second (stamped by stepFight from
   *  the body's actual displacement; 0 while holding or dead). The
   *  TRACKING LADDER (war/tracking.ts) prices turret fire against
   *  movers through these — a judge that cannot see motion cannot
   *  price a dodge. */
  vx: number;
  vz: number;
}

export interface FightEvent {
  type: "enemy-shot" | "enemy-down" | "hero-hit" | "hero-fall" | "won" | "turret-down" | "vehicle-hit" | "vehicle-down";
  memberId?: string;
  /** VEHICLE HIT POINTS (Nov 12 2026): the seated vehicle's hull in
   *  designated judge units AFTER this hit priced it (vehicle-hit) —
   *  the verdict the view applies to its machine (the run-over
   *  pattern: the judge prices, the view applies). vehicle-down
   *  carries 0: the machine is a wreck, the driver is on foot. */
  vehicleHullUnits?: number;
  /** TURRETS vs VEHICLES (Nov 12 2026): the FightVehicle entity this
   *  vehicle-hit / vehicle-down verdict belongs to ("buggy" /
   *  "ship" — the view routes the verdict to that machine by id).
   *  Absent on the rifle exchange's verdicts, which are always the
   *  seated machine the view stamped — its standing read. */
  vehicleId?: string;
  /** TURRETS vs VEHICLES (Nov 12 2026): where the fire that priced
   *  a vehicle-hit CAME from — the firing gun's muzzle (a turret
   *  shot) or the strike's center (the God's Eye). Carried so the
   *  day the ground HUD grows its hit-direction read (the standing
   *  flashing-reds law), turret fire already speaks its language;
   *  no ground-HUD seam reads it yet. */
  sx?: number;
  sz?: number;
  /** TURRET DEATH: the scene box id of the turret that fell
   *  (turret-down events) — the view maps it back to its record. */
  turretId?: string;
  /** ARMOR KINDS (weapons & armor wave, Nov 22 2026): the soak-pool
   *  points this vehicle-hit ate, in judge units (vehicle-hit only)
   *  — the view spends the machine's live pool by it, the same
   *  judge-prices / view-applies pattern as vehicleHullUnits. */
  poolAbsorbedUnits?: number;
  kind?: TroopType;
  x?: number;
  z?: number;
  dmg?: number;
}

/** TURRET DEATH (Nov 3 2026): a turret standing in this fight — the
 *  scene box it renders from, its position, and its hull in the
 *  SHARED hp01 truth (the battle scene's unit; hp01 <= 0 is the
 *  destroyed verdict every surface reads). Built by the view from
 *  the scene's turret boxes (fightTurretsFromScene); a box already
 *  wrecked on entry starts wrecked and can neither fire nor be
 *  commanded. */
export interface FightTurret {
  /** The scene box id (gt-<bunker>-<i> / gp-<fieldedId>). */
  id: string;
  kind: TurretKind;
  x: number;
  z: number;
  hp01: number;
  /** STILL BUILDING (owner, Nov 12 2026 — the raid kit law): a PACK
   *  turret (gp- box) whose build progress has not completed. A
   *  building pack turret is targetable, but hp01 pricing does not
   *  apply to it: it counts HITS, and the second hit junks it (see
   *  strikeTurret). Emplaced kit (gt-) is never "building" in a
   *  fight — the law's scope is pack turrets. */
  building?: boolean;
  /** Hits taken while building (the two-hit junk count). */
  buildHits?: number;
  /** Whose gun this is, in the scene's holder words (stamped from
   *  its box at scene read). The target picker's stance gates read
   *  it (pickTurretTarget): only chorus / enemy steel is ever a
   *  target; aligned steel is refused by the pact, neutral and own
   *  steel are never engaged. Absent (hand-built entities in old
   *  tests) = unclaimed — never a target. */
  holder?: HolderKind;
}

/** The fight's turret entities from a built scene: every turret box
 *  with a known kind, hull read off the box's wrecked flag (the
 *  record's hp01 verdict, stamped into the scene at build time). */
export function fightTurretsFromScene(scene: GroundScene): FightTurret[] {
  const out: FightTurret[] = [];
  for (const box of scene.boxes) {
    if (box.kind !== "turret" || !box.kitKind) continue;
    if (!isTurretKind(box.kitKind)) continue;
    out.push({
      id: box.id,
      kind: box.kitKind,
      x: box.cx,
      z: box.cz,
      hp01: box.wrecked ? 0 : 1,
      holder: box.holder,
      // A pack turret still on its 30-second build is a building
      // target (the gp- row of the scene build carries its progress).
      building:
        box.id.startsWith("gp-") &&
        box.buildProgress !== undefined &&
        box.buildProgress < 1,
      buildHits: 0,
    });
  }
  return out;
}

/** TURRETS vs VEHICLES (owner, Nov 12 2026): a VEHICLE standing in
 *  this fight — the FightTurret treatment for machines. Until
 *  tonight, turret fire in this judge priced troop members and
 *  turret entities only; a vehicle was a shield pool the rifle
 *  exchange read (the seated hero's hull) and nothing else — no
 *  shell could land on the buggy itself. Now the machines stand in
 *  the fight as entities: siege splash and the God's Eye price
 *  them where they stand, direct guns can be resolved on them, and
 *  the target picker judges them in the same closest-thing read as
 *  troops and turrets.
 *
 *  THE HULL TRUTH stays the HP build's: hullUnits is the machine's
 *  hull in designated judge units (the buggy's whole is 3.00, the
 *  Scout's 5.00 — ground/vehicle-hp.ts's one scale), a COPY the
 *  view stamps fresh from its live machine (the run-over pattern,
 *  exactly as it stamps the exchange pool). The judge prices the
 *  copy and reports verdicts (vehicle-hit with the hull after,
 *  vehicle-down at zero); the view applies each verdict to the
 *  machine through the HP doors (buggySetJudgeHull /
 *  shipSetJudgeHull). For the SEATED machine the copy and the
 *  exchange pool are ONE pool (stepFight syncs them), so a volley
 *  and a shell in the same frame can never double-spend the hull.
 *  A machine at hullUnits <= 0 is a wreck: it stands as terrain
 *  and is never a target again. */
export interface FightVehicle {
  /** The view's machine id — "buggy" | "ship". Verdicts route by it. */
  id: string;
  kind: "buggy" | "ship";
  x: number;
  z: number;
  /** Current velocity, meters per second (stamped by the view from
   *  the machine's pace and heading). THE TRACKING LADDER prices
   *  turret fire against movers through these — a parked machine
   *  reads 0 and is priced standing. */
  vx: number;
  vz: number;
  /** Meters above the ground (ships only; absent / 0 = ON the
   *  ground). The air/ground split is read off this one number:
   *  ground fire — splash, the Eye, direct shots, the picker —
   *  prices only machines ON the ground, and FLAK prices only
   *  machines ABOVE it (see flakFire). The vertical truth of a
   *  blast against altitude is the air war's own seam, not this
   *  judge's: here altitude is a gate, not a gradient. */
  altitudeM?: number;
  /** Hull remaining, designated judge units (see the header). */
  hullUnits: number;
  /** MODIFIER LINE (Nov 21 2026, modifiers.ts): the damage-taken
   *  multiplier a fitted Plate Weave stamps on the player's own
   *  machines (the view reads the fit; absent = 1, unbent). Every
   *  strike against the machine — direct or splash — prices
   *  through it in strikeVehicle. */
  armorMult?: number;
  /** THE ARMOR'S KIND (weapons & armor wave — spec §3): the fitted
   *  plating's kind, stamped by the view from the machine's live
   *  state. Absent = no kind read (the strike prices as before).
   *  strikeVehicle prices the firing weapon's damage word against
   *  it: the soak pool eats its own word first, the remainder
   *  prices through armorKindTakenMult, composed with armorMult. */
  armorKind?: ArmorKind;
  /** The fitted plating is a REMNANT (salvage law): its kind
   *  answer bends at half in the strike's pricing. */
  armorRemnant?: boolean;
  /** THE SOAK POOL, in judge units (100 pool points = 1 unit, the
   *  machines' shared line): stamped by the view from the live
   *  state's armorPoolPts; spent here; the spend rides the
   *  vehicle-hit verdict home (poolAbsorbedUnits). */
  armorPoolUnits?: number;
  /** Whose machine this is, in holder words. The target picker's
   *  stance gates read it exactly as they read a turret's: only
   *  chorus / enemy machines are ever engaged; ALIGNED is a hard
   *  refusal (the pact law — diplomacy.ts's alignedRefusal is the
   *  same rule at the war doors), neutral ("other") and own
   *  ("mine") machines are never targeted, and unclaimed ("none")
   *  machinery is terrain, not a combatant. Splash is blunter: a
   *  shell prices whatever stands around its impact, friend or
   *  foe — the siege law, unchanged. */
  holder: HolderKind;
  /** The hero sits in this machine. Its hull is the exchange's
   *  shield pool (stepFight), and its vehicle-down is the view's
   *  standing wreck-eject: the driver comes out ALIVE on foot at
   *  the wreck — no turret kill of a machine is a kill of the man. */
  seated?: boolean;
}

/** Where a direct shot line aims on a vehicle: center mass, meters
 *  above its own ground. PENCILS — struck to the machines' real
 *  profiles (a buggy is a low cage; a parked ship is a hull with a
 *  tower). */
export const VEHICLE_TARGET_HEIGHT_M: Record<FightVehicle["kind"], number> = {
  buggy: 1.1,
  ship: 3.2,
};

export interface FightState {
  phase: FightPhase;
  /** The key this fight's ground is seeded by — the beachhead's id in
   *  play (createFight's seedKey). The height truth (ground-height.ts)
   *  is read through it, so the patrol fights on the same hills the
   *  satellite drew for THIS beachhead. */
  heightKey: string;
  /** Sim seconds since the fight began. */
  t: number;
  /** The seeded stream (one per fight — replays and tests agree). */
  rng: () => number;
  heroHp01: number;
  members: ChorusMember[];
  /** TURRET DEATH (Nov 3 2026): the turrets standing in this fight
   *  (empty when the caller fields none — every pre-death fight). */
  turrets: FightTurret[];
  /** TURRETS vs VEHICLES (Nov 12 2026): the vehicles standing in
   *  this fight (empty when the caller fields none — every fight
   *  before machines could be shot at). */
  vehicles: FightVehicle[];
  /** Where the hero fell (THE FALL: his gear lies here). */
  fall: { x: number; z: number } | null;
  /** Judge bookkeeping the drive reads: shots the hero fired, hits. */
  heroShots: number;
  heroHits: number;
  /** Damage the Chorus squad has taken inside the current tick window
   *  (the governor's cap is charged against this). */
  tickWindowDmg: number;
  tickAcc: number;
  events: FightEvent[];
  /** FIELD STATE (owner, Nov 3 2026 — war/field-effects.ts): the hero
   *  stands inside a hostile EMP / Graviton field, stamped each step
   *  from the ground's standing emplaced kit. The view reads these to
   *  sound the fields' continuous voices in the same moments. */
  heroFieldEmp: boolean;
  heroFieldGrav: boolean;
}

/** Spawn the patrol on the shore side of the hero's staging point,
 *  spread across the front, OUTSIDE weapons range — the player watches
 *  them come, exactly as a landing party would. Deterministic per
 *  beachhead (hashed), like the ground itself. */
export function createFight(
  scene: GroundScene,
  seedKey: string,
  fightIndex = 0,
  turrets: FightTurret[] = [],
  vehicles: FightVehicle[] = [],
  ladderLevel = 1,
): FightState {
  const hero = scene.spawn;
  const squad = ladderSquadFor(ladderLevel);
  const memberTier = ladderTierFor(ladderLevel);
  const members: ChorusMember[] = squad.map((spec, i) => {
    const spread = (i - (squad.length - 1) / 2) * 13;
    const jitterX = (hash01(`${seedKey}:fight${fightIndex}:${i}:x`) - 0.5) * 10;
    const depthJitter = hash01(`${seedKey}:fight${fightIndex}:${i}:d`) * 14;
    const x = Math.max(-FIELD_W / 2 + 8, Math.min(FIELD_W / 2 - 8, hero.x + spread + jitterX));
    // Shore side of the hero (spawn faces the shore at -z), far enough
    // out that no rifle reaches at the first frame.
    const z = Math.max(-FIELD_D / 2 + 6, hero.z - (62 + depthJitter));
    return {
      id: `chorus-${i}`,
      kind: spec.kind,
      tier: memberTier,
      x,
      z,
      hp01: 1,
      state: "advance" as const,
      standoff: spec.standoff,
      sinceShot: 99,
      sinceHit: 99,
      sinceDeath: 0,
      vx: 0,
      vz: 0,
    };
  });
  return {
    phase: "fighting",
    heightKey: seedKey,
    t: 0,
    rng: mulberry32(Math.floor(hash01(`${seedKey}:fight${fightIndex}:rng`) * 0x7fffffff) + 1),
    heroHp01: 1,
    members,
    turrets,
    vehicles,
    fall: null,
    heroShots: 0,
    heroHits: 0,
    tickWindowDmg: 0,
    tickAcc: 0,
    events: [],
    heroFieldEmp: false,
    heroFieldGrav: false,
  };
}

export function aliveCount(f: FightState): number {
  return f.members.filter((m) => m.state !== "dead").length;
}

function drainEvents(f: FightState): FightEvent[] {
  const out = f.events;
  f.events = [];
  return out;
}

/** One hero shot, resolved by the view's aim (the crosshair is the
 *  skill; the judge prices the hit). `target` = the member under the
 *  crosshair, or null for a miss (the round still flies — the caller
 *  renders its impact). Returns the damage dealt (0 for a miss, an
 *  out-of-range target, or a governor-capped window). LOS and range
 *  are re-checked here so the model never trusts the view's word. */
export function heroShoot(
  f: FightState,
  hero: Pose,
  target: ChorusMember | null,
  boxes: GroundBox[],
  opts?: {
    /** MODIFIER LINE (Nov 21 2026, modifiers.ts): the fitted gun
     *  line's bends, read by the view from the colony's parts —
     *  damage out and the gun's reach. Absent = unbent. */
    damageMult?: number;
    rangeMult?: number;
  },
): number {
  if (f.phase !== "fighting") return 0;
  f.heroShots++;
  if (!target || target.state === "dead") return 0;
  const dist = Math.hypot(target.x - hero.x, target.z - hero.z);
  if (dist > WEAPONS_RANGE_M * (opts?.rangeMult ?? 1)) return 0;
  if (!sightClear(f.heightKey, hero.x, hero.z, target.x, target.z, boxes,
    EYE_HEIGHT, memberTargetHeight(target.kind))) return 0;
  const roll = rifleTickRoll(f.rng());
  // THE GRAVITON'S TEAR (§2.12): a member standing in one of the hero's
  // own Graviton fields is shot at torn armor — its tier divisor is
  // compressed toward nothing while the field holds it. (At T1 the
  // divisor is 1 — nothing to tear; the seam prices higher tiers the
  // day they stand on this ground.)
  const targetDiv = tornDivisor(
    tierPowerMult(target.tier),
    inHostileField(groundFieldEmitters(boxes), "graviton-turret", target.x, target.z, "chorus"),
  );
  let dmg = ((roll * tierPowerMult(1)) / targetDiv) * HERO_GUN_MULT * ATTRITION_SCALE;
  dmg *= opts?.damageMult ?? 1; // the fitted gun line (modifiers.ts)
  dmg /= 2; // two shots per tick — half a tick's amount each
  // The governor: the squad's loss inside this tick window is capped.
  const cap = squadTickCap(aliveCount(f));
  const room = Math.max(0, cap - f.tickWindowDmg);
  dmg = Math.min(dmg, room);
  if (dmg <= 0) return 0;
  f.tickWindowDmg += dmg;
  f.heroHits++;
  target.hp01 = Math.max(0, target.hp01 - dmg);
  target.sinceHit = 0;
  if (target.hp01 <= 0) {
    target.state = "dead";
    target.sinceDeath = 0;
    f.events.push({ type: "enemy-down", memberId: target.id, kind: target.kind, x: target.x, z: target.z });
    if (aliveCount(f) === 0) {
      f.phase = "won";
      f.events.push({ type: "won" });
    }
  }
  return dmg;
}

// ---- THE FIELDS ON THE GROUND (owner, Nov 3 2026) ---------------------------
//
// The emplaced EMP + Graviton kit standing on this ground throws its
// field over the fight — the shared math is war/field-effects.ts (the
// judge's own constants; this module only reads the ground's boxes).
// An emitter is a STANDING turret pedestal (kit still going up throws
// nothing, a wreck throws nothing). Emplaced kit's side is its
// bunker's holder: the hero's own kit ("mine") works the patrol,
// Chorus and other holders' kit works the hero — and each other's,
// when both stand in it. A FIELDED PACK's side is its owner's — the
// hero's — wherever it stands (turret-fire, Nov 18 2026). The
// fields ignore the concrete entirely: losClear is a weapon law, and
// a field is not a weapon — a body behind a bunker inside the radius
// is worked exactly as hard as one in the open (the pins prove it).

/** The standing field emitters on this ground, in true meters. */
export function groundFieldEmitters(boxes: GroundBox[]): FieldEmitter[] {
  const holderByBunker = new Map<string, string>();
  for (const b of boxes) {
    if (b.kind === "bunker" && b.bunkerId) holderByBunker.set(b.bunkerId, b.holder ?? "none");
  }
  const out: FieldEmitter[] = [];
  for (const b of boxes) {
    if (b.kind !== "turret") continue;
    if (b.kitKind !== "emp-turret" && b.kitKind !== "graviton-turret") continue;
    if (b.buildProgress !== undefined && b.buildProgress < 1) continue; // still going up
    if (b.wrecked) continue; // a dead emitter throws no field (field-effects law)
    // A FIELDED PACK is its owner's own kit, wherever it stands: the
    // pack book is the player's, so its side is the hero's — read
    // straight off the box, never through a bunker. (Turret-fire,
    // Nov 18 2026: the free-placed box's bunkerId is its FEED key —
    // st:<id>, a staging post's key — which no bunker wears, so the
    // holder read below used to skip the emitter whole and a pack
    // planted on open ground threw no field at all; a spot-placed
    // pack on a foreign bunker read as the ENEMY's field. Hans's
    // Nov 15 arrival-ground fight stood on exactly that ground.)
    if (b.fieldedId) {
      out.push({ x: b.cx, y: b.cz, side: "hero", kind: b.kitKind, up: true });
      continue;
    }
    const holder = b.bunkerId ? (holderByBunker.get(b.bunkerId) ?? "none") : "none";
    if (holder === "none") continue; // unheld ground throws no field
    out.push({
      x: b.cx,
      y: b.cz,
      side: holder === "mine" ? "hero" : holder,
      kind: b.kitKind,
      up: true,
    });
  }
  return out;
}

// ---- COMMANDED TURRET FIRE — THE TACTICAL GOGGLE (owner, Nov 2 2026) -------
//
// The guns standing on this ground (emplaced kit, fielded packs)
// engage two ways on ONE seam: the goggle's commanded shot (the
// player selects one through the optics and clicks a target, and
// that gun fires its NEXT shot there — ground-optics.ts holds the
// selection / queue / cycle state; this is the judge's end of the
// shot) and their own autonomous fire (ground-turret-auto.ts,
// Nov 3 2026), which resolves through this same turretShoot and
// the same feed gate. Priced off the roster's own numbers (war/beachheads
// TURRETS): damage = power × GROUND_TURRET_DMG_PER_POWER × the gun's
// prey share against the target's kind — the counter web, per shot.
// Arcing guns (siege / rocket) land on a point and splash through the
// scene's LOCKED siege falloff ladder; a direct gun (the Plasma
// Lance) needs a standing body and a clear line from the GUN
// (losClear — concrete stops turret fire exactly as it stops
// rifles). Range is the roster's rangeM, checked honestly. The rifle
// exchange's per-tick governor does NOT price these shots: a
// trebuchet shell was never a rifle round, in this judge or the
// scene's.
//
// PENCILS (owner's red pen):
//   • GROUND_TURRET_DMG_PER_POWER 0.08 — struck so the roster reads
//     in one fight: the Lance (power 9) takes ~72% of a bulwark it
//     counters. (The Trebuchet, the Thunder Turret and the Thresher
//     no longer price through this pencil — their damage is
//     DESIGNATED, below.)
//
// DESIGNATED (owner, Nov 2 2026 — no longer pencils):
//   • The TREBUCHET's shell: TREBUCHET_SHELL_DAMAGE 0.75 at center,
//     splash 20 m on the siege falloff (war/beachheads.ts, where the
//     designation lives; the battle scene's detonation reads it too).
//   • The THRESHER's salvo: 4 rockets × 0.15 at center on the same
//     falloff (war/beachheads.ts THRESHER_DAMAGE_PER_ROCKET).
//   • The THUNDER TURRET's shell: 1.00 at center ("the thunder is
//     good for 100") on the same falloff (THUNDER_TURRET_SHELL_DAMAGE).
//   • GODS_EYE_DAMAGE 2.50 — "250 is good" (owner): beats the 1.75
//     fully-shielded troop ceiling, burns a Warmonger's 2.00 Aegis
//     and bites his hull, leaving him at half health. Anything
//     ordinary under the strike dies, shielded or not.
//   • GODS_EYE_SPLASH_M 40 — the strike's radius, with damage
//     stepping down inside it on the SAME siege falloff the shells
//     use, the curve stretched over the Eye's wider radius (each
//     ring at the same fraction of the radius).

export const GROUND_TURRET_DMG_PER_POWER = 0.08;
export const GODS_EYE_DAMAGE = 2.5;
export const GODS_EYE_SPLASH_M = 40;

/** Apply damage to one member with the fight's kill bookkeeping —
 *  the same ledger heroShoot keeps (hit flash, the fall, the win). */
function strikeMember(f: FightState, m: ChorusMember, dmg: number): number {
  if (dmg <= 0 || m.state === "dead") return 0;
  m.hp01 = Math.max(0, m.hp01 - dmg);
  m.sinceHit = 0;
  if (m.hp01 <= 0) {
    m.state = "dead";
    m.sinceDeath = 0;
    f.events.push({ type: "enemy-down", memberId: m.id, kind: m.kind, x: m.x, z: m.z });
    if (f.phase === "fighting" && aliveCount(f) === 0) {
      f.phase = "won";
      f.events.push({ type: "won" });
    }
  }
  return dmg;
}

/** TURRET DEATH (Nov 3 2026): strike one turret entity with siege
 *  damage in the shared hp01 units. At zero the turret is WRECKED:
 *  a turret-down event lands for the view (which renders the ruin
 *  and reports the kill so it persists), and the entity can neither
 *  be commanded nor struck again. Returns the damage applied.
 *
 *  THE BUILDING EXCEPTION (owner, Nov 12 2026 — the raid kit law): a
 *  PACK turret still building does not price hull at all — it counts
 *  HITS. The first hit is free warning; the SECOND hit junks it
 *  (hp01 0, the wreck stands, the same turret-down event carries the
 *  kill home to its record). Half-built steel has no armor story to
 *  price — it has a frame, and two solid hits fold a frame. */
function strikeTurret(f: FightState, t: FightTurret, dmg: number): number {
  if (dmg <= 0 || t.hp01 <= 0) return 0;
  if (t.building) {
    t.buildHits = (t.buildHits ?? 0) + 1;
    if (t.buildHits >= BUILD_JUNK_HITS) {
      t.hp01 = 0;
      f.events.push({ type: "turret-down", turretId: t.id, x: t.x, z: t.z });
    }
    return 0;
  }
  t.hp01 = Math.max(0, t.hp01 - dmg);
  if (t.hp01 <= 0) {
    f.events.push({ type: "turret-down", turretId: t.id, x: t.x, z: t.z });
  }
  return dmg;
}

/** Siege splash against the fight's turret ENTITIES around an
 *  impact point: designated damage priced through the locked
 *  falloff at each turret's distance — shells don't discriminate
 *  between the men and the machines they land among (the
 *  BattleScene detonation law, on this ground). */
function splashTurrets(f: FightState, px: number, pz: number, centerDmg: (fall: number) => number): void {
  for (const t of f.turrets ?? []) {
    if (t.hp01 <= 0) continue;
    const fall = siegeFalloff(Math.hypot(t.x - px, t.z - pz));
    if (fall <= 0) continue;
    strikeTurret(f, t, centerDmg(fall));
  }
}

/** TURRETS vs VEHICLES (Nov 12 2026): strike one vehicle entity
 *  with damage in designated judge units — the HP build's own
 *  ledger, so a Thunder shell means the same 1.00 to a buggy as to
 *  a man (100 hit points through the view's door). The verdict
 *  rides the fight's events (vehicle-hit with the hull AFTER the
 *  hit; vehicle-down at zero — the machine is a wreck, and where a
 *  driver sits in her the view's standing eject puts him on foot
 *  ALIVE at the wreck). Returns the damage applied. A wreck takes
 *  no further verdicts — it is terrain, not a combatant. */
function strikeVehicle(
  f: FightState,
  v: FightVehicle,
  dmg: number,
  sx?: number,
  sz?: number,
  dmgKind?: DamageKind,
): number {
  if (dmg <= 0 || v.hullUnits <= 0) return 0;
  // THE KIND READ (weapons & armor wave — spec §3): when the firing
  // weapon's damage word is named and the machine wears a kind, the
  // soak pool eats its own word first (priced in points at the
  // shared 100-points-per-unit line), and the remainder prices
  // through the kind's taken multiplier — a full answer (plate vs
  // kinetic) prices 1.0, so unkinded fire and answered fire both
  // read EXACTLY the standing line.
  let rest = dmg;
  let poolAbsorbedUnits = 0;
  if (dmgKind && v.armorKind) {
    const poolUnits = Math.max(0, v.armorPoolUnits ?? 0);
    const eat = armorPoolAbsorb(v.armorKind, poolUnits * 100, dmgKind, rest * 100);
    if (eat.absorbed > 0) {
      poolAbsorbedUnits = eat.absorbed / 100;
      v.armorPoolUnits = poolUnits - poolAbsorbedUnits;
      rest = eat.through / 100;
    }
    if (rest > 0) {
      rest = rest * armorKindTakenMult(v.armorKind, dmgKind, { remnant: v.armorRemnant === true });
    }
  }
  const taken = rest * (v.armorMult ?? 1);
  if (taken <= 0 && poolAbsorbedUnits <= 0) return 0;
  v.hullUnits = Math.max(0, v.hullUnits - taken);
  f.events.push({
    type: "vehicle-hit",
    vehicleId: v.id,
    vehicleHullUnits: v.hullUnits,
    x: v.x,
    z: v.z,
    dmg: taken,
    ...(poolAbsorbedUnits > 0 ? { poolAbsorbedUnits } : {}),
    sx,
    sz,
  });
  if (v.hullUnits <= 0) {
    f.events.push({
      type: "vehicle-down",
      vehicleId: v.id,
      vehicleHullUnits: 0,
      x: v.x,
      z: v.z,
      sx,
      sz,
    });
  }
  return taken;
}

/** Siege splash against the fight's VEHICLE entities around an
 *  impact point: the same designated damage through the same
 *  locked falloff the turrets take — and the TRACKING LADDER
 *  prices a MOVER first: his pricing position is displaced along
 *  his velocity by what his attacker's round class leaves
 *  uncorrected (a Thresher salvo seeks most of the walk-out away;
 *  a ballistic shell eats all of it), exactly as the member splash
 *  above him reads. (sx, sz) = the firing gun's muzzle, carried
 *  onto the verdicts as the fire's source. */
function splashVehicles(
  f: FightState,
  px: number,
  pz: number,
  centerDmg: (fall: number) => number,
  trackCls: ReturnType<typeof trackingClassForKind>,
  shotDistM: number,
  sx: number,
  sz: number,
  dmgKind?: DamageKind,
): number {
  let total = 0;
  for (const v of f.vehicles ?? []) {
    if (v.hullUnits <= 0) continue;
    if ((v.altitudeM ?? 0) > 0) continue; // aloft is flak's war, not the blast's
    const eff = trackCls
      ? trackingDisplacedPos(trackCls, shotDistM, v.x, v.z, v.vx, v.vz)
      : { x: v.x, z: v.z };
    const fall = siegeFalloff(Math.hypot(eff.x - px, eff.z - pz));
    if (fall <= 0) continue;
    total += strikeVehicle(f, v, centerDmg(fall), sx, sz, dmgKind);
  }
  return total;
}

/** One commanded turret shot, resolved by the judge. `target` = the
 *  designated member when it still stands (the caller resolves the
 *  live body); `vehicleTarget` = a designated vehicle entity
 *  (TURRETS vs VEHICLES, Nov 12 2026) — a direct gun resolves on
 *  the machine, an arcing gun aims at it and its splash prices it
 *  where it stands; (px, pz) = the designated point — an arcing gun
 *  fires on the point when its target has fallen, and splashes
 *  whoever stands around the impact. A direct gun with no standing
 *  target fires into the point and prices nothing. Returns total
 *  damage (men + machines; turret-entity splash is priced and
 *  evented but, as before, not summed into the return). */
export function turretShoot(
  f: FightState,
  shooter: { x: number; z: number; kind: TurretKind; bunkerId?: string | null; id?: string },
  target: ChorusMember | null,
  px: number,
  pz: number,
  boxes: GroundBox[],
  vehicleTarget?: FightVehicle | null,
): number {
  if (f.phase !== "fighting") return 0;
  const spec = TURRETS[shooter.kind];
  if (!spec || !spec.weapon) return 0;
  // TURRET DEATH: a WRECKED gun cannot be commanded — the shot is
  // refused here, at the judge, whatever the view believed.
  if (shooter.id) {
    const self = (f.turrets ?? []).find((t) => t.id === shooter.id);
    if (self && self.hp01 <= 0) return 0;
  }
  const live = target && target.state !== "dead" ? target : null;
  const vehLive = vehicleTarget && vehicleTarget.hullUnits > 0 ? vehicleTarget : null;
  const aimX = live ? live.x : vehLive ? vehLive.x : px;
  const aimZ = live ? live.z : vehLive ? vehLive.z : pz;
  const aimDist = Math.hypot(aimX - shooter.x, aimZ - shooter.z);
  if (aimDist > spec.rangeM) return 0;
  // THE DEAD ZONE (owner, Nov 12 2026): a lobbed gun cannot hit a
  // target standing in close under it — the round sails over its
  // head. Inside its minimum range the gun DOES NOT FIRE at that
  // target, whatever class it is (troop, hero, turret, vehicle);
  // beachheads' TURRET_MIN_RANGE_M carries the owner's numbers and
  // the picker reads the same table, so a gun is never aimed at a
  // target the judge would refuse.
  if (aimDist < turretMinRangeM(shooter.kind)) return 0;
  const price = (kind: TroopType) =>
    spec.power * GROUND_TURRET_DMG_PER_POWER * (spec.prey[kind] ?? 0);
  // THE TRACKING LADDER (owner, Nov 12 2026 — war/tracking.ts): the
  // round's class decides how a MOVER is priced. Arcing guns splash
  // where they were aimed while the target walks on — his pricing
  // position is displaced by the flight the class leaves
  // uncorrected (a Thresher salvo seeks the displacement away; a
  // ballistic shell eats all of it). Direct guns roll against the
  // class's hit factor. A still target is priced exactly as before
  // the ladder — no displacement, no roll consumed.
  const trackCls = trackingClassForKind(shooter.kind);
  const shotDistM = aimDist;
  if (spec.sight === "arcing") {
    let total = 0;
    for (const m of f.members) {
      if (m.state === "dead") continue;
      const eff = trackCls
        ? trackingDisplacedPos(trackCls, shotDistM, m.x, m.z, m.vx, m.vz)
        : { x: m.x, z: m.z };
      const fall = siegeFalloff(Math.hypot(eff.x - aimX, eff.z - aimZ));
      if (fall <= 0) continue;
      // DESIGNATED guns (owner, Nov 2 2026) price flat on the
      // falloff — shells don't discriminate, so no prey factor:
      // the Trebuchet's shell at its 0.75 center; the Thunder
      // Turret's shell at its designated 1.00; the Thresher's
      // salvo as its four rockets × 0.15. Every other arcing gun
      // still prices through power × the per-power pencil × prey.
      const dmg =
        shooter.kind === "trebuchet"
          ? TREBUCHET_SHELL_DAMAGE * fall
          : shooter.kind === "thunder-turret"
            ? THUNDER_TURRET_SHELL_DAMAGE * fall
            : shooter.kind === "rocket-turret"
              ? THRESHER_ROCKETS_PER_SALVO * THRESHER_DAMAGE_PER_ROCKET * fall
              : price(m.kind) * fall;
      total += strikeMember(f, m, dmg);
    }
    // TURRET DEATH: the same splash strikes the turret ENTITIES
    // standing around the impact — designated damage, no prey
    // factor (a shell does not ask what it lands on).
    const turretDmg =
      shooter.kind === "trebuchet"
        ? (fall: number) => TREBUCHET_SHELL_DAMAGE * fall
        : shooter.kind === "thunder-turret"
          ? (fall: number) => THUNDER_TURRET_SHELL_DAMAGE * fall
          : shooter.kind === "rocket-turret"
            ? (fall: number) => THRESHER_ROCKETS_PER_SALVO * THRESHER_DAMAGE_PER_ROCKET * fall
            : (fall: number) => spec.power * GROUND_TURRET_DMG_PER_POWER * fall;
    splashTurrets(f, aimX, aimZ, turretDmg);
    // TURRETS vs VEHICLES (Nov 12 2026): the same splash prices
    // the VEHICLE entities around the impact — the designated
    // center, the locked falloff, the ladder's displacement for a
    // mover. Shells never did discriminate; tonight the machines
    // finally stand where the shells land. The hero's OWN machines
    // are priced too: a blast is a blast.
    total += splashVehicles(f, aimX, aimZ, turretDmg, trackCls, shotDistM, shooter.x, shooter.z, damageKindOf(shooter.kind) ?? undefined);
    return total;
  }
  // Direct fire must SEE — from the gun, not from the hero. The
  // gun's own mount never blocks it (losBoxesForShooter: pedestal
  // and, for a bunker-mounted gun, its own bunker — the muzzle
  // sits on top of the mount). Every other solid prices exactly
  // as it prices rifles. The LAND prices too: the line runs from
  // the muzzle (the mount's top + its barrel height) over the
  // same crests a rifle reads.
  if (!live) {
    // TURRETS vs VEHICLES (Nov 12 2026): a direct gun resolved on
    // a VEHICLE entity — the same law as a shot at a man: the gun
    // must SEE the machine (concrete and crest, the muzzle height
    // read to the machine's own profile), and the LADDER prices
    // the mover (the Plasma Lance's fast round keeps its price on
    // a rolling buggy; the chaingun's slugs lose the most). No
    // prey factor: prey is the counter web between guns and troop
    // KINDS, and a machine is not a troop kind — it takes the
    // gun's full per-power price, the same no-questions read the
    // designated shells give structures. A sky gun (no ground
    // prey at all — the Flak) prices nothing down here, the auto
    // layer's own law.
    if (!vehLive) return 0;
    if ((vehLive.altitudeM ?? 0) > 0) return 0; // aloft is flak's war, not a ground gun's
    if (!Object.values(spec.prey).some((p) => (p ?? 0) > 0)) return 0;
    const vehBoxes = losBoxesForShooter(boxes, shooter.x, shooter.z, shooter.bunkerId);
    if (!losClear(shooter.x, shooter.z, vehLive.x, vehLive.z, vehBoxes)) return 0;
    const vehMount = boxes.find(
      (b) => Math.abs(shooter.x - b.cx) <= b.hw && Math.abs(shooter.z - b.cz) <= b.hd,
    );
    const vehMuzzleLocal = (vehMount ? vehMount.height : 2.0) + 0.4;
    if (!terrainLosClear(f.heightKey, shooter.x, shooter.z, vehMuzzleLocal,
      vehLive.x, vehLive.z, VEHICLE_TARGET_HEIGHT_M[vehLive.kind])) return 0;
    if (trackCls) {
      const speed = Math.hypot(vehLive.vx, vehLive.vz);
      if (speed > TRACKING_STILL_MPS) {
        const factor = trackingHitFactor(trackCls, shotDistM, speed, shooter.kind === "chaingun");
        if (f.rng() > factor) return 0;
      }
    }
    return strikeVehicle(f, vehLive, spec.power * GROUND_TURRET_DMG_PER_POWER, shooter.x, shooter.z, damageKindOf(shooter.kind) ?? undefined);
  }
  const losBoxes = losBoxesForShooter(boxes, shooter.x, shooter.z, shooter.bunkerId);
  if (!losClear(shooter.x, shooter.z, live.x, live.z, losBoxes)) return 0;
  const mount = boxes.find(
    (b) => Math.abs(shooter.x - b.cx) <= b.hw && Math.abs(shooter.z - b.cz) <= b.hd,
  );
  const muzzleLocal = (mount ? mount.height : 2.0) + 0.4;
  if (!terrainLosClear(f.heightKey, shooter.x, shooter.z, muzzleLocal,
    live.x, live.z, memberTargetHeight(live.kind))) return 0;
  // THE LADDER, DIRECT (owner, Nov 12 2026): a moving target beats a
  // direct round by the class's factor — the Plasma Lance's fast
  // round keeps almost all of its price; the chaingun's slugs lose
  // the most. The roll is the fight's own seeded stream, and it is
  // consumed only against a mover (standing fire is bit-identical).
  if (trackCls) {
    const speed = Math.hypot(live.vx, live.vz);
    if (speed > TRACKING_STILL_MPS) {
      const factor = trackingHitFactor(trackCls, shotDistM, speed, shooter.kind === "chaingun");
      if (f.rng() > factor) return 0;
    }
  }
  return strikeMember(f, live, price(live.kind));
}

/** THE BEAM BURN (Nov 23 2026 — the Beam Turret's one true shot):
 *  one tick of a HELD ray, `dtS` seconds of burn on ONE target at
 *  `holdS` seconds of unbroken hold. There is no projectile and no
 *  tracking roll — a beam does not fly, lead, or miss a mover; it
 *  HOLDS or it does not, and the hold is re-priced every tick by
 *  the same gates a direct shot answers to (range band, the dead
 *  zone, concrete line of sight, the land's own crest line). The
 *  burn deepens on beamRampFactor: BEAM_BURN_PER_SEC × the ramp ×
 *  dtS — against a man, priced through the roster's prey (the
 *  counter web: it melts what it can hold); against a machine, the
 *  full burn with the damage word "beam", so ABLATIVE armor's soak
 *  pool eats the burn first and the kind's taken multiplier prices
 *  the rest — the standing counter, priced by the standing seam
 *  (strikeVehicle). The caller (ground-turret-auto.ts) owns the
 *  hold: it starts at 0 on a fresh lock and dies with the lock —
 *  target dead, out of band, or the line broken — so a burn that
 *  arrives here with a tall holdS has EARNED it tick by tick. */
export function beamBurn(
  f: FightState,
  shooter: { x: number; z: number; kind: TurretKind; bunkerId?: string | null; id?: string },
  target: ChorusMember | null,
  boxes: GroundBox[],
  vehicleTarget: FightVehicle | null,
  holdS: number,
  dtS: number,
): number {
  if (f.phase !== "fighting") return 0;
  if (!(dtS > 0)) return 0;
  const spec = TURRETS[shooter.kind];
  if (!spec || !spec.weapon) return 0;
  // TURRET DEATH: a wrecked gun holds no ray (turretShoot's law).
  if (shooter.id) {
    const self = (f.turrets ?? []).find((t) => t.id === shooter.id);
    if (self && self.hp01 <= 0) return 0;
  }
  const live = target && target.state !== "dead" ? target : null;
  const vehLive = vehicleTarget && vehicleTarget.hullUnits > 0 ? vehicleTarget : null;
  if (!live && !vehLive) return 0;
  if (vehLive && (vehLive.altitudeM ?? 0) > 0) return 0; // aloft is flak's war
  const aim = live ?? vehLive!;
  const aimDist = Math.hypot(aim.x - shooter.x, aim.z - shooter.z);
  if (aimDist > spec.rangeM) return 0;
  if (aimDist < turretMinRangeM(shooter.kind)) return 0;
  // The ray must SEE, every tick it burns — concrete and crest,
  // from the gun, exactly as a direct shot reads them.
  const losBoxes = losBoxesForShooter(boxes, shooter.x, shooter.z, shooter.bunkerId);
  if (!losClear(shooter.x, shooter.z, aim.x, aim.z, losBoxes)) return 0;
  const mount = boxes.find(
    (b) => Math.abs(shooter.x - b.cx) <= b.hw && Math.abs(shooter.z - b.cz) <= b.hd,
  );
  const muzzleLocal = (mount ? mount.height : 2.0) + 0.4;
  const targetH = live ? memberTargetHeight(live.kind) : VEHICLE_TARGET_HEIGHT_M[vehLive!.kind];
  if (!terrainLosClear(f.heightKey, shooter.x, shooter.z, muzzleLocal, aim.x, aim.z, targetH)) return 0;
  const burn = BEAM_BURN_PER_SEC * beamRampFactor(holdS) * dtS;
  if (live) {
    return strikeMember(f, live, burn * (spec.prey[live.kind] ?? 0));
  }
  return strikeVehicle(f, vehLive!, burn, shooter.x, shooter.z, damageKindOf(shooter.kind) ?? undefined);
}

/** THE GOD'S EYE (owner, Nov 2 2026): an orbital satellite laser,
 *  targeted only through the optics. The strike lands on the
 *  designated point; damage inside its 40 m radius steps down on
 *  the siege falloff, the shells' own curve stretched over the
 *  Eye's radius (owner-ruled: "increments down with distance
 *  exactly like the other siege shells"). No range and no line to
 *  check — orbit sees the whole field; the only gates are the
 *  optics and the 90 s cycle, and both live in ground-optics.ts,
 *  its sole caller. */
export function godsEyeStrike(f: FightState, x: number, z: number): number {
  if (f.phase !== "fighting") return 0;
  let total = 0;
  for (const m of f.members) {
    if (m.state === "dead") continue;
    const dist = Math.hypot(m.x - x, m.z - z);
    if (dist > GODS_EYE_SPLASH_M) continue;
    const fall = siegeFalloff((dist * SIEGE_BLAST_R_M) / GODS_EYE_SPLASH_M);
    if (fall <= 0) continue;
    total += strikeMember(f, m, GODS_EYE_DAMAGE * fall);
  }
  // TURRET DEATH: Heaven's Hammer does not spare machines — a
  // turret inside the Eye's radius takes the same stretched-falloff
  // strike (its designated 2.50 center kills any turret outright,
  // exactly as the damage table reads in the battle scene).
  for (const t of f.turrets ?? []) {
    if (t.hp01 <= 0) continue;
    const dist = Math.hypot(t.x - x, t.z - z);
    if (dist > GODS_EYE_SPLASH_M) continue;
    const fall = siegeFalloff((dist * SIEGE_BLAST_R_M) / GODS_EYE_SPLASH_M);
    if (fall <= 0) continue;
    strikeTurret(f, t, GODS_EYE_DAMAGE * fall);
  }
  // TURRETS vs VEHICLES (Nov 12 2026): the strike prices the
  // fight's vehicle entities in its ring too, on the same
  // stretched falloff — the Eye carries no tracking class (it does
  // not chase; it lands), and its verdicts name the strike's own
  // center as the fire's source.
  for (const v of f.vehicles ?? []) {
    if (v.hullUnits <= 0) continue;
    if ((v.altitudeM ?? 0) > 0) continue; // the Eye strikes the ground; aloft is flak's war
    const dist = Math.hypot(v.x - x, v.z - z);
    if (dist > GODS_EYE_SPLASH_M) continue;
    const fall = siegeFalloff((dist * SIEGE_BLAST_R_M) / GODS_EYE_SPLASH_M);
    if (fall <= 0) continue;
    total += strikeVehicle(f, v, GODS_EYE_DAMAGE * fall, x, z);
  }
  return total;
}

// ---- FLAK — THE ANTI-AIR LAW (owner, Nov 12 2026) -------------------------
//
// The flak turret lays its guns UP. It NEVER engages a ground
// target — not troops, not buggies, not turrets, not a ship
// sitting on the ground (its roster prey is 0 against every ground
// kind, and every ground door in this judge reads that zero: the
// picker below refuses it a ground target, turretShoot's direct
// path refuses it a price). Its one prey is a ship ALOFT in the
// ground fight. The owner's package, struck whole:
//
//   · THE BURST: 25 hit points against the hull per burst, priced
//     through the vehicle doors like every other verdict — 0.25
//     designated judge units on vehicle-hp.ts's one scale, so a
//     500-point Scout dies on the 20th burst. A burst is a CLUSTER
//     that lands as ONE damage event (one vehicle-hit verdict).
//   · THE RATE: one burst every 3 s (the auto layer's clock — the
//     roster's 1 s cycle pencil is superseded by this ruling, per
//     its own §12 note that the Flak's numbers re-derive when the
//     air layer prices; the roster entry itself stands as struck).
//   · THE PROXIMITY CLOUD: a moving ship gets NO tracking-ladder
//     relief against flak — you cannot weave out of a burst cloud.
//     The hit factor against flak is FLAK_CLOUD_FACTOR = 1,
//     always: no displacement is computed, no roll is consumed.
//     What saves a flier is leaving flak's sky (its roster range,
//     read slant), the DEAD BAND, or the ZENITH CONE.
//   · THE DEAD BAND: inside 150 m (slant) the burst has not flown
//     far enough to arm — flak cannot engage.
//   · THE ZENITH CONE: flak cannot track a ship passing directly
//     overhead — inside FLAK_ZENITH_HALF_ANGLE_DEG of the vertical
//     above the gun, the mount cannot follow. The owner ruled the
//     cone; its WIDTH is a PENCIL (20°), his red pen.
export const FLAK_BURST_DAMAGE = 0.25;
export const FLAK_CYCLE_S = 3;
export const FLAK_MIN_RANGE_M = 150;
export const FLAK_ZENITH_HALF_ANGLE_DEG = 20; // PENCIL — the cone is ruled, its width is not
/** The proximity cloud's hit factor: 1 — full price, no dodge, ever. */
export const FLAK_CLOUD_FACTOR = 1;

/** Two holders are OPPOSING sides in this fight: the hero's side
 *  ("mine") against the hostile side ("chorus" / "enemy"). Every
 *  other pairing is not a war: ALIGNED is a hard refusal (the
 *  pact), neutrals ("other") are never engaged, unclaimed
 *  ("none") is not a combatant. */
function opposingSides(a?: HolderKind, b?: HolderKind): boolean {
  const side = (h?: HolderKind) => (h === "mine" ? 0 : h === "chorus" || h === "enemy" ? 1 : -1);
  const sa = side(a);
  const sb = side(b);
  return sa >= 0 && sb >= 0 && sa !== sb;
}

/** The ship a flak gun would engage: the NEAREST aloft ship on the
 *  opposing side, inside its sky and outside its dead band and
 *  its zenith cone — the closest-thing law, read in slant range.
 *  Null when the sky over the gun holds no lawful prey.
 *
 *  THE CEILING is not re-struck here: ship-flight's
 *  shipInGroundFight (altitude <= SHIP_EFFECTIVE_CEILING_M) is the
 *  one line that decides which ships stand in a ground fight at
 *  all — the view fields no entity above it, so in the live view
 *  a flier also escapes flak by climbing out of the fight. This
 *  judge prices the entities it is given; at the ceiling's low
 *  heights the dead band's shadow covers the zenith cone's whole
 *  band, and the cone gate stands for the air seams that field
 *  higher ships — where it is pinned, at module layer. */
export function flakTargetFor(
  f: FightState,
  gun: { x: number; z: number; holder?: HolderKind },
): FightVehicle | null {
  const spec = TURRETS["flak-turret"];
  let best: FightVehicle | null = null;
  let bestSlant = Infinity;
  for (const v of f.vehicles ?? []) {
    if (v.kind !== "ship" || v.hullUnits <= 0) continue;
    const alt = v.altitudeM ?? 0;
    if (alt <= 0) continue; // a ship ON the ground is ground war — never flak's
    if (!opposingSides(gun.holder, v.holder)) continue;
    const horiz = Math.hypot(v.x - gun.x, v.z - gun.z);
    const slant = Math.hypot(horiz, alt);
    if (slant > spec.rangeM || slant < FLAK_MIN_RANGE_M) continue;
    const zenithDeg = (Math.atan2(horiz, alt) * 180) / Math.PI;
    if (zenithDeg < FLAK_ZENITH_HALF_ANGLE_DEG) continue;
    if (slant < bestSlant) {
      best = v;
      bestSlant = slant;
    }
  }
  return best;
}

/** One flak burst, resolved by the judge: the cluster lands as ONE
 *  verdict of FLAK_BURST_DAMAGE × FLAK_CLOUD_FACTOR on the engaged
 *  ship's hull — no ladder, no roll, no displacement: the cloud
 *  does not miss a weaving ship, it only cannot reach the dead
 *  band, the cone, or a sky the ship has left. Returns the damage
 *  priced (0 when the sky holds no lawful prey). */
export function flakFire(
  f: FightState,
  gun: { x: number; z: number; kind: TurretKind; holder?: HolderKind; id?: string },
): number {
  if (f.phase !== "fighting") return 0;
  if (gun.kind !== "flak-turret") return 0;
  // A wrecked gun fires nothing, here as everywhere in this judge.
  if (gun.id) {
    const self = (f.turrets ?? []).find((t) => t.id === gun.id);
    if (self && self.hp01 <= 0) return 0;
  }
  const ship = flakTargetFor(f, gun);
  if (!ship) return 0;
  // Flak's word is explosive (the catalogue's card) — Reactive
  // answers her in the strike's kind pricing.
  return strikeVehicle(f, ship, FLAK_BURST_DAMAGE * FLAK_CLOUD_FACTOR, gun.x, gun.z, "explosive");
}

// ---- THE TARGET PICKER — "turrets target the closest thing" ----------------
//
// TARGETING LAW (owner, Nov 12 2026): "turrets target the closest
// thing to them." ONE judgement across every target class standing
// in this fight — troop members, vehicle entities, and (when the
// caller asks) turret entities — nearest first, no class priority:
// this is what makes the owner's suppression play real, a closer
// rolling buggy drawing a gun's cycles off a friendly turret still
// building behind it. The band is the gun's own: roster range on
// the outside, the DEAD ZONE on the inside (a gun is never aimed
// at a target the judge would refuse — picker and judge read the
// same two tables). A direct gun must also SEE its target
// (concrete; the judge re-checks the crest when the shot lands).
//
// THE STANCE GATES, stated whole (the diplomacy law as this judge
// can read it): the fight's members are the enemy BY CONSTRUCTION
// — always lawful targets. Vehicle and turret entities are lawful
// only under a hostile holder ("chorus" / "enemy"). ALIGNED
// ("aligned") is a HARD REFUSAL — the pact law (diplomacy.ts:
// "an aligned commander cannot be engaged"); neutral foreign
// ("other") and the gun side's own ("mine") steel are never
// engaged, and unclaimed ("none") is terrain, not a combatant.
// Wrecks and the dead are never targets; a BUILDING enemy turret
// IS one (the raid law — it can be junked where it stands). The
// picker judges from the defender's side, as this whole fight is
// the hero's ground; the sky's two-sided read lives in flakTargetFor.
export type TurretTarget =
  | { type: "member"; member: ChorusMember; x: number; z: number; dist: number }
  | { type: "vehicle"; vehicle: FightVehicle; x: number; z: number; dist: number }
  | { type: "turret"; turret: FightTurret; x: number; z: number; dist: number };

export function pickTurretTarget(
  f: FightState,
  gun: { x: number; z: number; kind: TurretKind; bunkerId?: string | null },
  boxes: GroundBox[],
  opts?: { includeTurrets?: boolean },
): TurretTarget | null {
  const spec = TURRETS[gun.kind];
  if (!spec || !spec.weapon) return null;
  // A gun with no ground prey at all never picks a ground target:
  // the Flak (anti-air only, owner Nov 12 2026) and the field
  // pieces stand down here exactly as they do in turretShoot.
  if (!Object.values(spec.prey).some((p) => (p ?? 0) > 0)) return null;
  const minR = turretMinRangeM(gun.kind);
  const losBoxes = spec.sight === "direct" ? losBoxesForShooter(boxes, gun.x, gun.z, gun.bunkerId) : null;
  const inBand = (d: number) => d >= minR && d <= spec.rangeM;
  const sees = (x: number, z: number) => !losBoxes || losClear(gun.x, gun.z, x, z, losBoxes);
  let best: TurretTarget | null = null;
  let bestDist = Infinity;
  for (const m of f.members) {
    if (m.state === "dead") continue;
    const dist = Math.hypot(m.x - gun.x, m.z - gun.z);
    if (!inBand(dist) || !sees(m.x, m.z) || dist >= bestDist) continue;
    best = { type: "member", member: m, x: m.x, z: m.z, dist };
    bestDist = dist;
  }
  for (const v of f.vehicles ?? []) {
    if (v.hullUnits <= 0 || (v.altitudeM ?? 0) > 0) continue; // a wreck, or aloft (flak's war)
    if (v.holder !== "chorus" && v.holder !== "enemy") continue; // the stance gates
    const dist = Math.hypot(v.x - gun.x, v.z - gun.z);
    if (!inBand(dist) || !sees(v.x, v.z) || dist >= bestDist) continue;
    best = { type: "vehicle", vehicle: v, x: v.x, z: v.z, dist };
    bestDist = dist;
  }
  if (opts?.includeTurrets) {
    for (const t of f.turrets ?? []) {
      if (t.hp01 <= 0) continue;
      if (t.holder !== "chorus" && t.holder !== "enemy") continue; // the stance gates
      const dist = Math.hypot(t.x - gun.x, t.z - gun.z);
      if (!inBand(dist) || !sees(t.x, t.z) || dist >= bestDist) continue;
      best = { type: "turret", turret: t, x: t.x, z: t.z, dist };
      bestDist = dist;
    }
  }
  return best;
}

/** Optional stepFight knobs — every field defaults to the fight's
 *  standing behaviour when the param (or the field) is absent. */
export interface StepFightOpts {
  /** Scale on INCOMING hero damage (the posture hit-math hook: the
   *  coordinator feeds targetProfile().dmgMult from ground-posture.ts
   *  — PRONE_DMG_MULT / KNEEL_DMG_MULT / LEAN_DMG_MULT — here). Applied
   *  to the damage actually taken, after the ledger scale and the governor's cap,
   *  so the multiplier scales the hero's loss exactly. Default 1. */
  heroDamageMult?: number;
  /** OPEN BORDERS (Nov 9 2026): the roam bounds the patrol's advance
   *  answers to (ground-model's rim). Absent = the default rim — the
   *  patrol follows the hero across section lines either way. */
  /** VEHICLE HIT POINTS (owner ruling, Nov 12 2026): the hull of the
   *  vehicle the hero is SEATED in, in designated judge units (the
   *  buggy's whole is 3.00, the Scout's 5.00 — ground/vehicle-hp.ts).
   *  The view stamps it fresh each step from its live machine. While
   *  it stands, Chorus fire priced on the hero lands on the HULL
   *  first — he is inside the machine; the exchange emits vehicle-hit
   *  verdicts (and vehicle-down at zero) instead of spending the man.
   *  Overflow past a dying hull reaches the hero in the same tick —
   *  the Aegis law's own shape (a pool spends first, the man takes
   *  what the pool could not). Absent/null/0 = on foot: the exchange
   *  prices exactly as it did before vehicles had hit points. */
  heroVehicleHullUnits?: number | null;
  bounds?: WorldRimBounds;
}

/** Advance the fight one frame: the patrol moves (through the same
 *  collision step the hero's body uses — concrete stops them too),
 *  and on each exchange tick the living, in-range, sighted members
 *  fire on the hero through the judge's rifle line, the armor
 *  divisor, and the squad-of-one governor cap. Returns the events
 *  since the last step (the view renders tracers and plays the mix
 *  from these — the model never touches audio or pixels). */
export function stepFight(
  f: FightState,
  dt: number,
  hero: Pose,
  boxes: GroundBox[],
  contacts?: BoundaryContact[],
  opts?: StepFightOpts,
): FightEvent[] {
  if (f.phase !== "fighting") return drainEvents(f);
  // Floored at zero like stepBody: a negative dt must never run the
  // fight's clock (or its movers) backwards.
  const step = Math.max(0, Math.min(dt, 0.1));
  f.t += step;

  // --- THE FIELDS (owner, Nov 3 2026): the ground's standing emitters,
  // read once per step (the boxes do not move). The hero's field state
  // is stamped on the fight for the view (its continuous voices sound
  // in these same moments); his armor divisor is torn while a hostile
  // Graviton holds him. The hero's own gun is a kinetic assault piece
  // (§2.4: kinetic walks through an EMP untouched), and he carries no
  // Warden shield on this ground — a hostile EMP has no prey in him
  // today; the patrol's energy kinds are its prey below.
  const emitters = groundFieldEmitters(boxes);
  const heroFields = fieldStateAt(emitters, hero.x, hero.z, "hero");
  f.heroFieldEmp = heroFields.emp;
  f.heroFieldGrav = heroFields.graviton;
  const heroArmorDivisor = tornDivisor(HERO_ARMOR_DIVISOR, heroFields.graviton);
  for (const m of f.members) {
    m.sinceShot += step;
    m.sinceHit += step;
    if (m.state === "dead") m.sinceDeath += step;
  }

  // --- movement: advance to the standoff, hold, resume when the hero
  // breaks contact (out of weapons range) — the survivor's patience.
  // The patrol's rings are its standing doctrine (a pressing patrol,
  // not posted guns) and are unchanged by the range table; what the
  // table changes here is FIRE: a member shoots from the moment the
  // hero is inside its kind's reach (TROOP_RANGE_M) — it no longer
  // has to close into the old flat 45 m band before its weapon bears.
  // (Stop-at-range as an order lives in the battle scene, and reads
  // the same table there — charge.ts engagementRangeWorld.)
  for (const m of f.members) {
    if (m.state === "dead") { m.vx = 0; m.vz = 0; continue; }
    const dx = hero.x - m.x;
    const dz = hero.z - m.z;
    const dist = Math.hypot(dx, dz);
    const shouldAdvance = dist > m.standoff + 0.5;
    m.state = shouldAdvance ? "advance" : "hold";
    if (!shouldAdvance) { m.vx = 0; m.vz = 0; continue; }
    // Cruise straight at the hero at patrol speed, stopped at the
    // standoff ring — through the ground's own collision slide, so
    // concrete stops a Chorus body exactly as it stops the hero's.
    // The land taxes the cruise like it taxes the hero (the slope
    // law): uphill costs, downhill pays a little back.
    const grade = (groundHeightAt(f.heightKey, m.x + (dx / dist) * 2, m.z + (dz / dist) * 2)
      - groundHeightAt(f.heightKey, m.x, m.z)) / 2;
    const want = Math.min(PATROL_ADVANCE_SPEED * slopeSpeedFactor(grade) * step, dist - m.standoff);
    const ox = m.x;
    const oz = m.z;
    const p = slideMove(m.x, m.z, (dx / dist) * want, (dz / dist) * want, boxes, contacts, "chorus", opts?.bounds);
    m.x = p.x;
    m.z = p.z;
    // The body's true velocity this step (the tracking ladder reads
    // it): displacement over the step, collision slide included —
    // a body shoved sideways by concrete IS moving sideways.
    if (step > 0) {
      m.vx = (m.x - ox) / step;
      m.vz = (m.z - oz) / step;
    }
  }

  // --- the exchange tick: Chorus fire on the hero.
  // The seated vehicle's hull pool for THIS step (designated units,
  // stamped by the view from its live machine): undefined = on foot
  // or the machine already a wreck — the exchange prices the man
  // exactly as it always has. A stamped pool threads the step's
  // ticks and empties at the wreck.
  let vehiclePool: number | undefined =
    typeof opts?.heroVehicleHullUnits === "number" && opts.heroVehicleHullUnits > 0
      ? opts.heroVehicleHullUnits
      : undefined;
  // TURRETS vs VEHICLES (Nov 12 2026): when the fight fields the
  // seated machine as an ENTITY, the pool and the entity are ONE
  // hull — the view's stamp (opts) refreshes the entity, the ticks
  // spend from the shared number, and the step writes the verdict
  // back into the entity, so a volley in the exchange and a shell
  // in the fire steps of the same frame price the same hull
  // exactly once. No entity fielded (every pre-vehicle fight): the
  // stamped pool behaves exactly as it did.
  const seatedVehicle = (f.vehicles ?? []).find((v) => v.seated) ?? null;
  // The pool is the GROUND shield (the HP build stamped it for the
  // parked machine only): a seated vehicle ALOFT never absorbs the
  // rifle exchange — its hull is priced by flak alone up there.
  const poolIsEntity =
    seatedVehicle !== null && seatedVehicle.hullUnits > 0 && (seatedVehicle.altitudeM ?? 0) <= 0;
  if (poolIsEntity) {
    if (vehiclePool === undefined) vehiclePool = seatedVehicle!.hullUnits;
    else seatedVehicle!.hullUnits = vehiclePool;
  }
  f.tickAcc += step;
  while (f.tickAcc >= EXCHANGE_TICK_S && f.phase === "fighting") {
    f.tickAcc -= EXCHANGE_TICK_S;
    f.tickWindowDmg = 0; // a new window — the governor's books reset
    let rawTotal = 0;
    for (const m of f.members) {
      if (m.state === "dead") continue;
      const dist = Math.hypot(hero.x - m.x, hero.z - m.z);
      if (dist > troopRangeM(m.kind)) continue;
      if (!sightClear(f.heightKey, m.x, m.z, hero.x, hero.z, boxes,
        memberEyeHeight(m.kind), STAND_TARGET_HEIGHT)) continue;
      const roll = rifleTickRoll(f.rng());
      // The member's own field state prices its shot: a hostile EMP
      // slows its energy cycles by the judge's cut (kinetic kinds deal
      // full — empDealtMulForKind carries the prey line), and the
      // hero's armor is the torn divisor while a Graviton holds him.
      const amt =
        (((roll * tierPowerMult(m.tier)) / tierPowerMult(1)) / heroArmorDivisor) *
        empDealtMulForKind(emitters, m.x, m.z, "chorus", m.kind);
      rawTotal += amt;
      m.sinceShot = 0;
      f.events.push({ type: "enemy-shot", memberId: m.id, kind: m.kind, x: m.x, z: m.z, dmg: amt });
    }
    if (rawTotal > 0) {
      const applied =
        Math.min(rawTotal * ATTRITION_SCALE, squadTickCap(1)) * (opts?.heroDamageMult ?? 1);
      // VEHICLE HIT POINTS (Nov 12 2026): a seated hero's hull takes
      // the volley first — the pool the view stamped this step, in
      // the same designated units. The verdict rides the event; the
      // view applies it to the machine. What the dying hull cannot
      // hold reaches the man in the same tick (the Aegis shape).
      let heroApplied = applied;
      let hullTookIt = false;
      if (vehiclePool !== undefined && applied > 0) {
        const absorbed = Math.min(applied, vehiclePool);
        vehiclePool -= absorbed;
        heroApplied = applied - absorbed;
        hullTookIt = absorbed > 0;
        f.events.push({
          type: "vehicle-hit",
          dmg: absorbed,
          vehicleHullUnits: vehiclePool,
          ...(poolIsEntity ? { vehicleId: seatedVehicle!.id } : {}),
        });
        if (vehiclePool <= 0) {
          f.events.push({
            type: "vehicle-down",
            vehicleHullUnits: 0,
            ...(poolIsEntity ? { vehicleId: seatedVehicle!.id } : {}),
          });
          vehiclePool = undefined;
        }
      }
      if (heroApplied > 0 || !hullTookIt) {
        f.heroHp01 = Math.max(0, f.heroHp01 - heroApplied);
        f.events.push({ type: "hero-hit", dmg: heroApplied });
        if (f.heroHp01 <= 0) {
          f.phase = "fallen";
          f.fall = { x: hero.x, z: hero.z };
          f.events.push({ type: "hero-fall", x: hero.x, z: hero.z });
        }
      }
    }
  }
  // The shared hull's write-back: what the exchange spent is spent
  // in the entity too (an emptied pool is a wrecked machine).
  if (poolIsEntity && seatedVehicle) {
    seatedVehicle.hullUnits = Math.max(0, vehiclePool ?? 0);
  }
  return drainEvents(f);
}

// ---- THE SUPPLY LAW seam (Ground-Truth Wave 2, Workstream 3) -----------------
//
// The gate every ground turret shot passes through: the front
// stockpile (filled by physical supply runs, game/supply-runs.ts)
// plus the per-turret feed book. A turret whose shot the stockpile
// cannot feed is SILENT — fightTurretFire returns fired=false and
// no damage may be applied from it. Both triggers on this ground
// pass here: the goggle's commanded shot (ground-optics.ts) and
// the guns' autonomous fire (ground-turret-auto.ts, Nov 3 2026).
//
// TURRET DEATH (owner, Nov 3 2026 — "guns have to die"): the fight
// DOES field turret entities now (FightTurret, built from the
// scene's turret boxes). They carry the battle scene's shared hull
// truth — hp01, hp01 <= 0 is the destroyed verdict — and the two
// siege paths that already resolve here (a commanded arcing gun's
// splash, the God's Eye) strike them exactly as they strike
// members: shells don't discriminate. Rifles and direct fire never
// write turret hull (battle law: siege kills structures). A wrecked
// turret cannot be commanded and stands as its kind's ruin; the
// view reports the kill (turret-down) so the death persists in the
// save — partial episode damage heals between entries, like troop
// damage in fights; only the wreck is durable.

/** The supply state a fight's turrets draw from. Views/crews attach it
 *  to the fight; absent = no stockpile on this ground, every turret
 *  silent. */
export interface FightTurretSupply {
  ledger: SupplyLedgerState;
  book: TurretFeedBook;
  /** FEED-STRIKE BASELINE (turret-fire, Nov 18 2026): for a depot
   *  struck from a hauled store (a supply turret's or staging post's
   *  extraFeed), the store count this ledger was last struck/topped
   *  to. Bunker depots leave it undefined — a bunker's depot is its
   *  own book, struck at entry, never topped. The strike used to be
   *  one-shot: a turret fielded and THEN stocked through its card
   *  (the natural order — plant, stock, fight) left the live depot
   *  standing at the pre-stock count, usually 0, while its card read
   *  FEEDING from the save — the gun stood silent in the fight it was
   *  stocked for. topUpFeedDepot carries the store's GROWTH into the
   *  live ledger; it never shrinks one (a fight may have spent from
   *  it, and the spent grain is the ledger's own). */
  feedStruck?: number;
}

/** Carry a hauled store's growth into a live feed ledger: adds only
 *  the delta above the last strike, so shots already spent are never
 *  refunded and a shrinking store never claws a live fight's book
 *  back. Returns true when the ledger moved. */
export function topUpFeedDepot(supply: FightTurretSupply, storeNow: number): boolean {
  if (supply.feedStruck === undefined) return false;
  if (storeNow <= supply.feedStruck) return false;
  supply.ledger.frontStockpile += storeNow - supply.feedStruck;
  supply.feedStruck = storeNow;
  return true;
}

/** Resolve one turret shot for this fight through the Supply Law gate. */
export function fightTurretFire(
  supply: FightTurretSupply | null | undefined,
  turretId: string,
  kind: string,
): TurretShotResult {
  if (!supply) return { fired: false, silent: true, feedDrawn: 0 };
  return resolveTurretFire(supply.book, supply.ledger, turretId, kind);
}

// ---- the ground listener (battle-sfx seam) ------------------------------------
//
// battle-sfx mixes from a ListenerPose in the battle scene's frame:
// x right, y DOWN-screen (spatial.ts) — heading = atan2(dy, dx).
// The ground's frame is x east, z NORTH (y-up on a north-up map), so
// the seam mirrors z: battle-y = -ground-z. The hero's facing in that
// frame: forward (sin yaw, cos yaw) in (x, z) reads (sin yaw, -cos yaw)
// in (x, y). These two helpers are the whole translation — unit tests
// pin them through spatial.ts's own eventPan: ahead pans center, the
// right hand pans right.

/** The ListenerPose for a hero standing at `pose` (meters in, meters
 *  out — battle-sfx only ever ratios distance against `radius`). */
export function groundListenerPose(pose: Pose): ListenerPose {
  return {
    x: pose.x,
    y: -pose.z,
    heading: Math.atan2(-Math.cos(pose.yaw), Math.sin(pose.yaw)),
    radius: 90,
    ground: true,
  };
}

/** An event's position in the listener's frame (mirror z, as above). */
export function groundEventXY(x: number, z: number): { x: number; y: number } {
  return { x, y: -z };
}

/** The pan the mix will give an event at ground (x, z) heard by the
 *  hero at `pose` — exposed for tests and the drive's proof. */
export function groundEventPan(pose: Pose, x: number, z: number): number {
  const l = groundListenerPose(pose);
  const e = groundEventXY(x, z);
  return eventPan(e.x, e.y, l, l.radius ?? 90);
}
