// SUB-COLONY DEFENSE — every sub colony is a PLACE (owner, Nov 4 2026).
//
// Hans: "That means every sub colony is a place that you can go to and
// build turrets, just like in ten six." — "You have the right to
// defend it." This module is that ruling as code, generalizing the
// Cradle home section's pattern (a dedicated Beachhead record, never
// in state.beachheads) to every claimed husk:
//
//   THE PLACE   — `subSection` on the KnownColony: one true section,
//                 one hold bunker (the command post), rendered by the
//                 same GroundView/buildGroundScene as any beachhead,
//                 height from the shared truth keyed by its own id.
//   THE KITTY   — subcolony-kitty.ts: the place's supply pool. This
//                 module owns its FIRE book (per-shot debits, the
//                 per-gun Fed/Silent plan).
//   THE GARRISON — the record's existing subTroops, given GROUND:
//                 defensive positions read off the height truth, and
//                 the draw-out verb (the only way they leave short of
//                 death, starvation, or seizure).
//   THE GUNS    — turret packs FREE-PLACED on the terrain (ruling:
//                 packs, not slots), the record carrying its own
//                 ground position; cap 7 per sub colony, 7 at the
//                 colony section (the beachhead keeps its own law).
//
// THE RAID SEAM is at the bottom: a PUBLIC defense read (no kitty, at
// any depth) for the census, and the holder-side stocks read the
// defender card consumes. The live raid fight on this ground IS built
// on that seam (sub-colony assault, Nov 4 2026, raid-resolution.ts):
// the card draws the holder-side record; the verdict settles it.
import type { GameState } from "./types";
import { ensureWorldMap, type KnownColony } from "./worldmap";
import { WORLD_CONFIG_PUBLIC } from "./world-config";
import {
  isActiveSubColony,
  subColonyTroopsByType,
  SUBCOLONY_UPKEEP_PER_DAY,
} from "./subcolonies";
import { kittyBalance, kittyCanPay, kittyDebit } from "./subcolony-kitty";
import { groundHeightAt } from "./ground/ground-height";
import { siteDepositForm, siteStampHeightAt } from "./ground/site-terrain";
import { sectionDeposits } from "./site-sections";
import type { Zone } from "./types";
import type { Beachhead } from "./war/beachheads";
import {
  createTurretFeedBook,
  turretFeedPerShot,
  turretFeedState,
  type TurretFeedBook,
} from "./supply-runs";
import {
  deployPack,
  dismantleFieldedTurret,
  turretCanFire,
  type FieldedTurret,
  type PackResult,
  type TurretPackState,
} from "./turret-packs";
import {
  addCohort,
  removeTroopsNewestFirst,
  rosterCount,
  type TroopType,
} from "./war/troops";

// ============================================================================
// CONSTANTS — the caps were the owner's (Nov 4 2026), stated once, here.
// AMENDED (Wave 5, owner-approved Nov 9 2026 — hive answer 3C): the
// LIVE place cap is the Defense Systems ladder read per place
// (defense-systems.ts placeTurretCapForLevel: L1 2 · L2 3 · L3 5 ·
// L4 7 · L5 7), with the 21 per-player ceiling above it. These two
// constants remain as the ladder's TOP value (7) for reads and tests
// that name the mature cap — the gates no longer take them as inputs.
// ============================================================================

/** Turrets a sub colony may stand at the ladder's top (owner, Nov 4
 *  2026; per-place ladder since the 3C rework, Nov 9 2026). */
export const SUBCOLONY_TURRET_CAP = 7;
/** Turrets the colony's own section may stand at the ladder's top
 *  (owner, Nov 4 2026; per-place ladder since the 3C rework). */
export const COLONY_TURRET_CAP = 7;

/** The ground-tile frame every ground scene fights on (ground-model
 *  FIELD_W × FIELD_D) — free positions live inside it. */
export const GROUND_TILE_HALF_W = 260;
export const GROUND_TILE_HALF_D = 160;

/** Spot prefix for guns standing at a sub colony — the kitty's book.
 *  Place counts and feed reads key off the exact spot id. */
export function subColonySpotId(key: string): string {
  return `sub:${key}`;
}

/** Spot id for guns standing on the colony's own home section — the
 *  id the banked home-ground build uses for its record. */
export const COLONY_SECTION_SPOT_ID = "place:bh-home";

/** The section record's Beachhead id for a sub colony key — the key
 *  the shared height truth is read under. */
export function subColonySectionId(key: string): string {
  return `subsec-${key}`;
}

// ============================================================================
// THE PLACE — the section record.
// ============================================================================

/**
 * Build a sub colony's section record: ONE sector, ONE hold bunker at
 * the rear-center (the command post — the ground's door and spawn
 * anchor, the Ground Door Law's furniture), controller = the claimer,
 * no garrison record (the garrison is subTroops, given positions by
 * the read below — never a second roster), depot 0 (a sub colony's
 * guns eat from the KITTY, never from a bunker depot).
 */
export function buildSubColonySection(
  state: GameState,
  key: string,
  colony: KnownColony,
  now: number,
): Beachhead {
  const sectionId = subColonySectionId(key);
  const claim = colony.subClaim;
  const bunkerId = `bk-${sectionId}-0`;
  const sectorId = `sec-${sectionId}-0`;
  return {
    id: sectionId,
    name: colony.ownerName || "Sub colony",
    layoutV: 2,
    worldId: colony.serverId,
    sectors: [{ id: sectorId, index: 0, label: "The Section", bunkerIds: [bunkerId] }],
    bunkers: [
      {
        id: bunkerId,
        sectorId,
        x: 0.5,
        y: 0.85,
        depth: "rear",
        size: "bastion",
        emplaced: [],
        depot: 0,
        controller: {
          colonyId: claim?.claimedBy ?? state.gameId ?? "",
          colonyName: claim?.claimedByName ?? state.playerName ?? "",
          worldId: WORLD_CONFIG_PUBLIC.worldId,
        },
        garrison: null,
        conversion: null,
      },
    ],
    columns: [],
    columnSeq: 0,
    createdAt: now,
    lastAdvanceAt: now,
  };
}

/**
 * The colony's section record, seeded on first need (additive +
 * idempotent, the home-ground pattern): only for an ACTIVE sub
 * colony; lives on the colony record, dies with the claim (starve
 * and seize clear it in subcolonies.ts).
 */
export function ensureSubColonySection(
  state: GameState,
  key: string,
  now: number = Date.now(),
): Beachhead | null {
  const wm = ensureWorldMap(state, now);
  const colony = wm.known[key];
  if (!colony || !isActiveSubColony(colony, now)) return null;
  if (!colony.subSection) {
    colony.subSection = buildSubColonySection(state, key, colony, now);
  }
  return colony.subSection;
}

/** Seed sections for all of my active sub colonies (advance path). */
export function ensureSubColonySections(state: GameState, now: number = Date.now()): number {
  const wm = ensureWorldMap(state, now);
  const me = state.gameId ?? "";
  let seeded = 0;
  for (const [key, colony] of Object.entries(wm.known)) {
    if (!colony || typeof colony !== "object") continue; // SCAR GUARD (Nov 23 2026): not a colony record
    if (colony.subClaim?.claimedBy !== me) continue;
    if (!isActiveSubColony(colony, now)) continue;
    if (!colony.subSection) {
      colony.subSection = buildSubColonySection(state, key, colony, now);
      seeded++;
    }
  }
  return seeded;
}

// ============================================================================
// THE GROUND ITSELF — height reads for a sub colony's fought tile.
// ============================================================================

/**
 * The height truth on a sub colony's ground tile: the shared
 * `groundHeightAt` keyed by the section id, with the husk's site
 * forms composed PER DEPOSIT PATCH (sites checkpoint seam S-T1: the
 * section's broad undulation is NOT stacked inside a fought tile).
 * A fought tile is a 520×320 m slice of the 1,609 m section, so the
 * tile's CENTER in the section frame (cx, cz) is an input — the
 * scene builder that stands on a deposit patch passes that patch's
 * center (the integrator note's "frames mapped once"); each deposit
 * within stamp reach of the tile stamps its form at its position
 * relative to that center. `zone` is the ground the husk stands on
 * (its pre-death zone character); null = bare shared truth.
 */
export function subColonyTileHeightAt(
  sectionId: string,
  zone: Pick<Zone, "id"> | null,
  cx: number,
  cz: number,
  x: number,
  z: number,
): number {
  let h = groundHeightAt(sectionId, x, z);
  if (!zone) return h;
  const deposits = sectionDeposits(zone as Zone);
  for (let i = 0; i < deposits.length; i++) {
    const d = deposits[i];
    const dx = d.x - cx;
    const dz = d.z - cz;
    // Stamp reach is 130 m past full strength — a deposit further
    // than the tile's edge + its reach cannot touch this tile.
    if (Math.abs(dx) > GROUND_TILE_HALF_W + 130 || Math.abs(dz) > GROUND_TILE_HALF_D + 130) continue;
    h += siteStampHeightAt(`${zone.id}:dep:${i}`, siteDepositForm(d.kind), x - dx, z - dz);
  }
  return h;
}

export interface DefensivePosition {
  x: number;
  z: number;
  /** Ground height at the position, from the shared truth. */
  height: number;
  /** Plain name for the read: the rise, the shoulder, the crest… */
  name: string;
}

const POSITION_NAMES = [
  "the rise",
  "the crest",
  "the shoulder",
  "the high bank",
  "the ridge foot",
  "the overlook",
  "the back slope",
];

/**
 * DEFENSIVE POSITIONS (ruling: the garrison stands in defensive
 * positions BY DEFAULT) — read off the height truth, deterministically:
 * scan the tile, take the highest ground first, keep stands at least
 * 25 m apart. The same section always yields the same positions; the
 * hill the satellite draws is the hill the garrison stands on.
 */
export function subColonyDefensivePositions(
  sectionId: string,
  count: number,
  heightAt: (x: number, z: number) => number = (x, z) => groundHeightAt(sectionId, x, z),
): DefensivePosition[] {
  const want = Math.max(0, Math.trunc(count));
  if (want <= 0) return [];
  const candidates: { x: number; z: number; height: number }[] = [];
  for (let x = -240; x <= 240; x += 24) {
    for (let z = -140; z <= 140; z += 24) {
      candidates.push({ x, z, height: heightAt(x, z) });
    }
  }
  candidates.sort((a, b) => b.height - a.height || a.x - b.x || a.z - b.z);
  const picked: DefensivePosition[] = [];
  for (const c of candidates) {
    if (picked.length >= want) break;
    if (picked.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 25)) continue;
    picked.push({
      x: c.x,
      z: c.z,
      height: c.height,
      name: POSITION_NAMES[picked.length % POSITION_NAMES.length],
    });
  }
  return picked;
}

/**
 * The garrison's stands on its own ground: one stand per started
 * hundred troops (a stand is a squad-cluster, not a census), placed
 * on the defensive positions in order. Empty garrison = no stands.
 */
export function subColonyGarrisonStands(
  colony: KnownColony,
  sectionId: string,
): DefensivePosition[] {
  const total = colony.subTroops ? rosterCount(colony.subTroops) : 0;
  if (total <= 0) return [];
  const stands = Math.max(1, Math.ceil(total / 100));
  return subColonyDefensivePositions(sectionId, stands);
}

// ============================================================================
// FREE PLACEMENT — the place gate and the deploy/move verbs.
// ============================================================================

/** Turrets standing at one place (exact spot-id count). */
export function placeTurretCount(packState: TurretPackState, spotId: string): number {
  return packState.fielded.filter((f) => f.spotId === spotId).length;
}

/** A ground position is inside the place's fought tile. */
export function groundPosInTile(pos: { x: number; z: number }): boolean {
  return (
    Number.isFinite(pos.x) &&
    Number.isFinite(pos.z) &&
    Math.abs(pos.x) <= GROUND_TILE_HALF_W &&
    Math.abs(pos.z) <= GROUND_TILE_HALF_D
  );
}

/**
 * THE PLACE GATE — the shared pack gate PLUS the place's own law:
 * the position must be real ground in the tile, and the place's cap
 * (the caller's number — since the 3C rework the engine passes the
 * per-place ladder cap, placeTurretCapForLevel; 7 at the top) is
 * enforced HERE with its own refusal line, so the button at cap says
 * the place's truth, not a global one (Button-Is-Always-There: the
 * deploy button stays, this line is what it answers with).
 */
export function placeDeployGate(
  packState: TurretPackState,
  spotId: string,
  cap: number,
  placeLabel: string,
  groundPos?: { x: number; z: number },
): PackResult {
  if (groundPos && !groundPosInTile(groundPos)) {
    return { ok: false, error: "That ground is beyond the section's fought tile — plant it where the ground scene stands." };
  }
  const standing = placeTurretCount(packState, spotId);
  if (standing >= cap) {
    return {
      ok: false,
      error: `${placeLabel} turret cap reached — ${standing}/${cap} standing. Dismantle one to make room.`,
    };
  }
  return { ok: true };
}

/**
 * PLANT A PACK ON OPEN GROUND at a place: the place gate first, then
 * the shared pack machine (unlock, pack in hand, global field
 * law) — the fielded record carries its own ground position.
 */
export function deployAtPlace(
  packState: TurretPackState,
  level: number,
  req: {
    kind: string;
    spotId: string;
    cap: number;
    placeLabel: string;
    groundPos: { x: number; z: number };
    chair: "bench" | "ground";
  },
  now: number,
): PackResult & { turret?: FieldedTurret } {
  const gate = placeDeployGate(packState, req.spotId, req.cap, req.placeLabel, req.groundPos);
  if (!gate.ok) return gate;
  return deployPack(
    packState,
    level,
    { kind: req.kind, spotId: req.spotId,  chair: req.chair, groundPos: req.groundPos },
    now,
  );
}

/**
 * MOVE A STANDING TURRET (the handling verb set as one call, for the
 * bench/command center; on the ground the same two acts are separate
 * taps — the card's dismantle, then the build panel's plant): the
 * turret comes down whole to its pack (Nov 1 ruling: the pack, and
 * nothing else, comes back) and the SAME pack is planted at the new
 * ground — same spotId, so a beachhead gun keeps feeding from its own
 * bunker's depot (section feed is LAW) and a sub colony gun keeps
 * eating from its kitty. The build clock restarts at the new ground:
 * it rebuilds, it does not teleport.
 */
export function moveFieldedTurret(
  packState: TurretPackState,
  level: number,
  turretId: string,
  groundPos: { x: number; z: number },
  cap: number,
  placeLabel: string,
  now: number,
): PackResult & { turret?: FieldedTurret } {
  const standing = packState.fielded.find((t) => t.id === turretId);
  if (!standing) return { ok: false, error: "That turret is no longer standing — it may already be down." };
  // The place gate at the destination (the moving gun frees its own
  // slot first, so the count is read after the dismantle below — but
  // the tile check can refuse before anything comes down).
  if (!groundPosInTile(groundPos)) {
    return { ok: false, error: "That ground is beyond the section's fought tile — plant it where the ground scene stands." };
  }
  const down = dismantleFieldedTurret(packState, turretId);
  if (!down.ok) return down;
  const gate = placeDeployGate(packState, standing.spotId, cap, placeLabel, groundPos);
  if (!gate.ok) return gate; // the pack stays in inventory — nothing is lost
  return deployPack(
    packState,
    level,
    { kind: standing.kind, spotId: standing.spotId,  chair: standing.chair, groundPos },
    now,
  );
}

// ============================================================================
// THE KITTY'S FIRE BOOK — per-shot debits and the Fed/Silent plan.
// ============================================================================

export interface SubColonyShotResult {
  fired: boolean;
  /** True when the kitty silenced the shot: no feed, no fire. */
  silent: boolean;
  feedDrawn: number;
}

/**
 * ONE SHOT FROM A SUB COLONY GUN, through the kitty — the exact
 * mirror of supply-runs' resolveTurretFire (the ground fight's Supply
 * Law gate), with the kitty as the stockpile and the ledger line
 * written per shot, per gun. A kitty that cannot pay refuses whole:
 * the gun is SILENT and nothing is drawn.
 */
export function resolveSubColonyTurretShot(
  colony: KnownColony,
  book: TurretFeedBook,
  turretId: string,
  kind: string,
  now: number,
): SubColonyShotResult {
  const s = turretFeedState(book, turretId, kind);
  const cost = turretFeedPerShot(kind);
  if (!kittyDebit(colony, cost, "turret-shot", now, kind)) {
    s.shotsSilenced += 1;
    s.fed = false;
    return { fired: false, silent: true, feedDrawn: 0 };
  }
  s.shotsFired += 1;
  s.fed = kittyCanPay(colony, cost);
  return { fired: true, silent: false, feedDrawn: cost };
}

export interface SubColonyGunFeed {
  turret: FieldedTurret;
  /** Per-shot appetite of this gun (supply-runs' table). */
  cost: number;
  /** Fed = standing live AND the kitty, paying in deployment order,
   *  covers this gun's next shot after the guns before it. */
  fed: boolean;
}

/**
 * THE FED/SILENT PLAN for a sub colony's guns — the sheet's chips
 * and the fight's gate read this same plan (the turretFeedPlanFor
 * pattern): guns eat in deployment order from the kitty's live
 * balance; a gun whose shot the remaining balance cannot cover
 * reads Silent before it ever fires.
 */
export function subColonyFeedPlan(colony: KnownColony, packState: TurretPackState, key: string, now: number): SubColonyGunFeed[] {
  const spotId = subColonySpotId(key);
  let remaining = kittyBalance(colony);
  const out: SubColonyGunFeed[] = [];
  for (const turret of packState.fielded) {
    if (turret.spotId !== spotId) continue;
    const cost = turretFeedPerShot(turret.kind);
    const live = turretCanFire(turret, now);
    const fed = live && cost <= remaining;
    if (fed) remaining -= cost;
    out.push({ turret, cost, fed });
  }
  return out;
}

/** A fresh feed book for a staged fight on sub colony ground. */
export function subColonyFeedBook(): TurretFeedBook {
  return createTurretFeedBook();
}

// ============================================================================
// THE DRAW-OUT — the garrison leaves only when its owner orders it.
// ============================================================================

/**
 * DRAW OUT troops from a sub colony to the main base (ruling: troops
 * built at a sub colony STAY there until the owner draws them out).
 * Moves newest-first (the bleed order — the invested survive longest
 * at the place), landing as fresh cohorts in the home roster. The
 * muster queue never travels: what is still building stays building.
 */
export function drawOutSubColonyTroops(
  state: GameState,
  key: string,
  count: number,
  type: TroopType | undefined,
  now: number = Date.now(),
): { ok: boolean; error?: string; moved?: Record<TroopType, number> } {
  const wm = ensureWorldMap(state, now);
  const colony = wm.known[key];
  if (!colony) return { ok: false, error: "Colony not found." };
  if (colony.status !== "sub_colony" || !colony.subClaim) {
    return { ok: false, error: "Not an active sub colony." };
  }
  if (colony.subClaim.claimedBy !== (state.gameId ?? "")) {
    return { ok: false, error: "Not your sub colony." };
  }
  if (!colony.subTroops || rosterCount(colony.subTroops) <= 0) {
    return { ok: false, error: "No garrison stands there to draw out." };
  }
  if (!state.troops) {
    return { ok: false, error: "Your main base has no roster to receive them." };
  }
  const n = Math.trunc(count);
  if (!Number.isFinite(n) || n <= 0) {
    return { ok: false, error: "Say how many to draw out." };
  }
  const removed = removeTroopsNewestFirst(colony.subTroops, n, type);
  const movedTotal = Object.values(removed).reduce((s, v) => s + v, 0);
  if (movedTotal <= 0) {
    return { ok: false, error: "No troops of that kind stand there." };
  }
  for (const t of Object.keys(removed) as TroopType[]) {
    if (removed[t] > 0) addCohort(state.troops.home.roster, t, removed[t], now);
  }
  return { ok: true, moved: removed };
}

// ============================================================================
// THE RAID SEAM — public read (no kitty) + holder-side stocks.
// ============================================================================

export interface SubColonyDefenseRead {
  colonyId: string;
  /** The section record's id (its ground exists; its height key). */
  sectionId: string;
  garrisonTotal: number;
  garrisonByType: Record<TroopType, number>;
  /** TRUE when the place's garrison DEFECTED (kitty-starved past
   *  grace — the defection is ledgered on the place) and no
   *  garrison stands now: the read says so truthfully — a raid
   *  meets the turrets alone, if fed. False once troops stand
   *  again (a re-mustered garrison is a garrison). */
  garrisonDefected: boolean;
  /** The garrison's stands on its own ground (defensive positions). */
  stands: DefensivePosition[];
  /** Standing guns: kind, build state, and — for free-placed guns —
   *  the ground position they hold. Defenses are public. */
  turrets: { kind: string; status: "building" | "live"; x?: number; z?: number }[];
}

/**
 * THE PUBLIC DEFENSE READ — what the raid census may say about a sub
 * colony (satellite honesty: defenses are public). Garrison strength
 * and standing guns, with their ground. THE KITTY IS NOT HERE — not
 * the balance, not a hint of it, at any depth: a depot is the
 * holder's alone. (Pinned by a deep key scan in the tests.)
 */
export function subColonyDefenseRead(state: GameState, key: string): SubColonyDefenseRead | null {
  const wm = ensureWorldMap(state, Date.now());
  const colony = wm.known[key];
  if (!colony || colony.status !== "sub_colony") return null;
  const sectionId = subColonySectionId(key);
  const spotId = subColonySpotId(key);
  const turrets = (state.turretPacks?.fielded ?? [])
    .filter((f) => f.spotId === spotId)
    .map((f) => ({
      kind: f.kind,
      status: f.status,
      ...(f.groundPos ? { x: f.groundPos.x, z: f.groundPos.z } : {}),
    }));
  const garrisonTotal = colony.subTroops ? rosterCount(colony.subTroops) : 0;
  return {
    colonyId: colony.id,
    sectionId,
    garrisonTotal,
    garrisonByType: subColonyTroopsByType(colony),
    garrisonDefected: (colony.subDefections?.length ?? 0) > 0 && garrisonTotal === 0,
    stands: subColonyGarrisonStands(colony, sectionId),
    turrets,
  };
}

export interface SubColonyDefenderStocks extends SubColonyDefenseRead {
  /** THE LOOTABLE STOCK AT THE PLACE — the kitty's balance (supplies
   *  held at the place are cargo under the LOOT RULE). HOLDER-SIDE
   *  ONLY: this read is for the defender card the NEXT build writes;
   *  it must never ride a census or scout surface. */
  kittyBalance: number;
  /** The daily obligation the place carries (its upkeep line). */
  upkeepPerDay: number;
}

/**
 * THE DEFENDER-CARD READ (holder-side) — everything the next build's
 * sub-colony branch of buildDefenderCard needs from the real record:
 * the real garrison, the real guns on their real ground, and the real
 * stock at the place. Nothing invented, nothing approximated.
 */
export function subColonyDefenderStocks(state: GameState, key: string): SubColonyDefenderStocks | null {
  const read = subColonyDefenseRead(state, key);
  if (!read) return null;
  const wm = ensureWorldMap(state, Date.now());
  const colony = wm.known[key];
  return {
    ...read,
    kittyBalance: kittyBalance(colony),
    upkeepPerDay: SUBCOLONY_UPKEEP_PER_DAY,
  };
}
