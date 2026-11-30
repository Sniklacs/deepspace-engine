/**
 * TURRET PACKS — turrets are ARMORY work (Hans, Wave 2, Oct 26 2026).
 *
 * A player BUILDS a turret pack in the Armory: pick a kind unlocked at
 * their Defense Systems level, pay the pack cost (Ledger Rule — the UI
 * shows hold / cost / left before the tap), the pack builds on the
 * kind's standard clock, and it lands in inventory AS A PACK. A pack is
 * not a turret: building deploys nothing, and NOTHING is pre-deployed —
 * a player turret exists on the field only when a pack is deployed.
 * (The beachhead's baked bunker pedestals from slice 1 are BUNKER
 * defenses on the `Bunker.emplaced` seam — not player turrets, and this
 * module never touches them.)
 *
 * DEPLOYMENT runs from BOTH CHAIRS — the bench (beachhead view) and
 * boots on the ground (ground view) — at the same cost and ledger
 * either way: deployment itself is free of extra charge (the pack
 * already carries the build cost), and starts FIELD CONSTRUCTION —
 * thirty seconds flat, every kind (FIELD_TURRET_BUILD_MS, the raid
 * kit law — owner, Nov 12 2026). The turret is SILENT and
 * NON-FEEDING while it builds (it does not fire, and a Supply Turret
 * does not feed, until it stands live) — and it IS targetable: two
 * hits on the frame while it builds junk it (BUILD_JUNK_HITS; the
 * fight judge counts the hits, and a wrecked build never completes —
 * the wreck stands until cleared, like any wrecked turret). Builds
 * run while the owner is away: completion is resolved lazily from
 * wall-clock `readyAt` stamps, never from a tick loop.
 *
 * DEPLOY GATES (all enforced here, each refusal one plain line the UI
 * shows beside the still-present deploy button — Button-Is-Always-There):
 *   · the ground must be HELD by the player;
 *   · the kind must be unlocked at the player's Defense Systems level;
 *   · fielded player turrets (live + under construction) must be UNDER
 *     the caps of the 3C law (Wave 5, Nov 9 2026): per PLACE
 *     `placeTurretCapForLevel(level)` (ladder, max 7 at a place) and
 *     per PLAYER `TURRET_PLACE_CEILING` = 21 across the colony places
 *     + beachhead fieldings. Site sections keep their own ladder.
 * Caps and unlocks are read ONLY through the shared contract
 * (`defense-systems.ts`) — never hardcoded here.
 *
 * Build times are the turrets.md §0 ladder (owner-ruled cap: the
 * slowest build is 10 minutes, nothing takes longer):
 *   Chaingun 2m · Longeye 3m · Supply 3m · Plasma Lance 4m · Flak 5m ·
 *   EMP 5m · Thunder 7m · Rocket 7m · Targeting Array 8m · Aegis 9m ·
 *   Radar 10m · Graviton 10m · Trebuchet 10m (the cap).
 * The per-kind ladder governs the ARMORY PACK BUILD (fabrication).
 * FIELD CONSTRUCTION after deployment is NOT on this ladder: it is
 * thirty seconds flat for every kind (owner, Nov 12 2026 — "a pack
 * turret builds in 30 seconds"). Two chairs, two honest clocks:
 * fabrication makes the gun in minutes; bolting it down under fire
 * takes half a minute, and the half minute is the risk the raid law
 * prices (two hits while building junk it).
 */
import {
  placeTurretCapForLevel,
  siteTurretCapForLevel,
  turretKindUnlocked,
  unlockLevelForKind,
  placeKeyForSpot,
  placeFieldedCount,
  ceilingFieldedCount,
  TURRET_PLACE_CEILING,
} from "./defense-systems";
import { TURRETS } from "./war/beachheads";

export interface TurretPackCost {
  supplies: number;
  warplate: number;
  plasma: number;
}

export interface TurretPackSpec {
  kind: string;
  name: string;
  /** Pack build cost — paid once, in the Armory, when the build starts. */
  cost: TurretPackCost;
  /** The kind's ARMORY FABRICATION clock (pack build). Field
   *  construction after deployment runs on FIELD_TURRET_BUILD_MS. */
  buildMs: number;
}

const MIN = 60_000;

/** FIELD CONSTRUCTION (owner, Nov 12 2026 — the raid kit law): a
 *  pack-fielded turret builds in THIRTY SECONDS FLAT, every kind.
 *  This is the clock `deployPack` stamps into `readyAt`; the
 *  per-kind ladder (spec.buildMs) is fabrication only. */
export const FIELD_TURRET_BUILD_MS = 30_000;

/** HITS THAT JUNK A BUILDING PACK TURRET (owner, Nov 12 2026): a
 *  turret still building is targetable, and the SECOND hit while
 *  building junks it — destroyed, the wreck stands. The fight judge
 *  (ground-fight.ts strikeTurret) counts hits against this number;
 *  hull (hp01) pricing does not apply to a frame still going up. */
export const BUILD_JUNK_HITS = 2;

/** Costs for the original eight read straight from the turret array's
 *  own spec table (war/beachheads.ts TURRETS.build) so the pack price
 *  and the array can never drift apart. The five kinds the ground model
 *  does not field yet carry pencil costs on the same rising curve. */
const EXTRA_COSTS: Record<string, TurretPackCost> = {
  "rocket-turret": { supplies: 90, warplate: 2, plasma: 0 },
  "targeting-array": { supplies: 110, warplate: 3, plasma: 2 },
  "radar-tower": { supplies: 120, warplate: 2, plasma: 2 },
  "graviton-turret": { supplies: 140, warplate: 4, plasma: 6 },
  trebuchet: { supplies: 160, warplate: 5, plasma: 4 },
};

const EXTRA_NAMES: Record<string, string> = {
  "rocket-turret": "Rocket Turret — The Thresher",
  "targeting-array": "Targeting Array",
  "radar-tower": "Radar Tower",
  "graviton-turret": "Graviton Turret",
  trebuchet: "Trebuchet",
};

/** The turrets.md §0 build ladder, minutes per kind (cap 10 — law). */
export const TURRET_BUILD_MINUTES: Record<string, number> = {
  chaingun: 2,
  // The Small Radar (Hans, Nov 26 2026): its pack cost reads from the
  // TURRETS spec (supplies 20) via turretPackSpec — only the clock
  // lives here, on the longeye-post's rung.
  "small-radar": 3,
  "longeye-post": 3,
  "supply-turret": 3,
  "plasma-lance": 4,
  "flak-turret": 5,
  "emp-turret": 5,
  "thunder-turret": 7,
  "rocket-turret": 7,
  "targeting-array": 8,
  "aegis-interceptor": 9,
  "radar-tower": 10,
  "graviton-turret": 10,
  trebuchet: 10,
  "beam-turret": 10,
};

/** Every kind a pack can be built for — the union of the array's kinds
 *  and the designed kinds the Defense Systems contract unlocks. */
export const TURRET_PACK_KINDS: readonly string[] = Object.keys(TURRET_BUILD_MINUTES);

// ---------------------------------------------------------------------------
// THE EXTRACTOR PACK (owner, Nov 12 2026) — the pack family's one
// non-turret member. Its spec lives HERE, with the family's other
// specs, so the rack (vehicle-loadouts) can resolve it without an
// import cycle; its build/carry/plant law lives in extractor-pack.ts.
// It is deliberately NOT in TURRET_BUILD_MINUTES / TURRET_PACK_KINDS:
// it is not a turret, no turret deploy path may field it, and no
// Defense Systems unlock gates it. Cost/clock are PENCILS on the
// family's own curve (a serious machine, priced between the supply
// turret and the thunder turret in weight).
// ---------------------------------------------------------------------------

/** The extractor pack's kind id — its inventory and rack key. */
export const EXTRACTOR_PACK_KIND = "extractor";

/** The extractor pack's spec, on this family's own shape. */
export const EXTRACTOR_PACK_SPEC: TurretPackSpec = {
  kind: EXTRACTOR_PACK_KIND,
  name: "Extractor Pack",
  cost: { supplies: 120, warplate: 3, plasma: 0 },
  buildMs: 6 * MIN,
};

export function turretPackSpec(kind: string): TurretPackSpec | null {
  const minutes = TURRET_BUILD_MINUTES[kind];
  if (minutes === undefined) return null;
  const arraySpec = (TURRETS as Record<string, { name: string; build: TurretPackCost }>)[kind];
  const cost = arraySpec ? { ...arraySpec.build } : EXTRA_COSTS[kind];
  if (!cost) return null;
  return {
    kind,
    name: arraySpec ? arraySpec.name : (EXTRA_NAMES[kind] ?? kind),
    cost,
    buildMs: minutes * MIN,
  };
}

// ---------------------------------------------------------------------------
// THE LEVEL ADAPTER — the one seam the Defense Systems research plugs into.
// ---------------------------------------------------------------------------

/**
 * defenseSystemsLevelOf — read a colony/state's Defense Systems level.
 *
 * The research line (Wave 2 workstream 5) owns the level; until it lands
 * in state, this adapter is the ONLY reader, so integration is one edit
 * here. It reads, in order:
 *   1. an explicit `defenseSystemsLevel` number on the state, then
 *   2. the research line's own tech ids in `techsResearched` —
 *      `defense_<n>` (DEFENSE_SYSTEMS_TREE, research.ts) — plus the
 *      `defense_systems_<n>` / `defense-systems-<n>` spellings (the
 *      highest such n wins; the line researches in sequence, so the
 *      max IS the sequential prefix the research reader reports),
 * and defaults HONESTLY to 0 (no research, no turrets) when neither
 * exists — it never invents a level the player has not earned.
 */
export function defenseSystemsLevelOf(state: unknown): number {
  if (!state || typeof state !== "object") return 0;
  const s = state as { defenseSystemsLevel?: unknown; techsResearched?: unknown };
  if (typeof s.defenseSystemsLevel === "number" && Number.isFinite(s.defenseSystemsLevel)) {
    return Math.max(0, Math.floor(s.defenseSystemsLevel));
  }
  if (Array.isArray(s.techsResearched)) {
    let best = 0;
    for (const tech of s.techsResearched) {
      if (typeof tech !== "string") continue;
      const m = /^defense(?:[-_]systems)?[-_](\d+)$/.exec(tech);
      if (m) best = Math.max(best, Number.parseInt(m[1], 10));
    }
    return best;
  }
  return 0;
}

// ---------------------------------------------------------------------------
// State — packs in inventory, packs building, turrets on the field.
// ---------------------------------------------------------------------------

export interface PackBuildJob {
  kind: string;
  /** Wall-clock moment the pack lands in inventory. */
  readyAt: number;
}

export interface FieldedTurret {
  id: string;
  kind: string;
  /** Where it stands — a bunker id or held-ground spot id, caller's seam. */
  spotId: string;
  /** Which chair ordered the deployment — same record either way. */
  chair: "bench" | "ground";
  status: "building" | "live";
  /** Wall-clock moment construction completes (builds run while away). */
  readyAt: number;
  /** Wall-clock moment construction STARTED (the raid kit build,
   *  Nov 12 2026) — the progress bar's anchor, so the field clock
   *  (FIELD_TURRET_BUILD_MS) never has to be re-derived from the
   *  fabrication ladder. Absent on pre-law records: the progress
   *  read falls back to readyAt − FIELD_TURRET_BUILD_MS. */
  deployedAt?: number;
  /** Hull, as a fraction — absent = whole (1.00, the shared turret
   *  HP truth). TURRET DEATH (owner, Nov 3 2026 — "guns have to
   *  die"): hp01 <= 0 IS the destroyed verdict; a wrecked LIVE pack
   *  turret fires nothing, feeds nothing, and stands on its spot as
   *  its kind's ruin until its owner clears it (clearFieldedWreck —
   *  which returns NO pack). A turret still BUILDING that a ground
   *  fight junks (two hits, the raid kit law Nov 12 2026) is wrecked
   *  the same way — hp01 0, never completes, the wreck stands.
   *  COMMANDED BOMBARDMENT (beachheads §1E) keeps its own seam: a
   *  building turret it kills is removed by the caller there — the
   *  placement is lost, no pack returns. */
  hp01?: number;
  /** FREE PLACEMENT (owner, Nov 4 2026): the turret's OWN ground
   *  position (x, z in meters, the place's ground-tile frame) when it
   *  was planted on open terrain rather than at a fixed spot. The
   *  judge and both renders read THIS position when it is present;
   *  spotId keeps its feed meaning (the bunker/place whose depot or
   *  kitty the gun eats from). Absent = the spot's fixed ground, the
   *  pre-free-placement read every older record carries. */
  groundPos?: { x: number; z: number };
  /** THE SUPPLY TURRET'S STORE (Nov 15 2026): supplies hauled into
   *  a fielded Supply Turret by hand (game/supply-feed.ts) — guns
   *  with no bunker feed planted in its reach eat from it in the
   *  ground fight. Only a supply-turret record carries a store;
   *  absent = empty. Read it through supplyStoreOf (clamped to the
   *  cap); it persists with the record and returns to the colony
   *  whole when the turret is dismantled. */
  store?: number;
}

/** THE DESTROYED VERDICT for a fielded pack turret — the same
 *  hp01 <= 0 the battle scene and the beachhead judge read. */
export function fieldedWrecked(t: FieldedTurret): boolean {
  return typeof t.hp01 === "number" && t.hp01 <= 0;
}

export interface TurretPackState {
  /** Built packs in inventory, by kind. A pack is not a turret. */
  packs: Record<string, number>;
  /** Packs under construction in the Armory. */
  building: PackBuildJob[];
  /** Player turrets on the field (building + live). Cap-counted. */
  fielded: FieldedTurret[];
}

export function emptyTurretPackState(): TurretPackState {
  return { packs: {}, building: [], fielded: [] };
}

/** Tolerantly read a possibly-absent/legacy pack state off a colony. */
export function turretPackStateOf(holder: { turretPacks?: Partial<TurretPackState> | null }): TurretPackState {
  const raw = holder.turretPacks;
  if (!raw || typeof raw !== "object") return emptyTurretPackState();
  return {
    packs: { ...(raw.packs ?? {}) },
    building: Array.isArray(raw.building) ? raw.building.map((j) => ({ ...j })) : [],
    fielded: Array.isArray(raw.fielded) ? raw.fielded.map((f) => ({ ...f })) : [],
  };
}

export type TurretStores = { supplies: number; warplate: number; plasma: number };

export interface PackResult {
  ok: boolean;
  /** One-line refusal, shown beside the still-present button. */
  error?: string;
  note?: string;
}

const STORE_KEYS = ["supplies", "warplate", "plasma"] as const;

/** Pack builds under construction at once — the Armory's two build slots. */
export const PACK_BUILD_SLOTS = 2;

/** Ledger line data for the UI: what you hold, what it costs, what's left. */
export function packLedger(stores: TurretStores, kind: string): { hold: TurretPackCost; cost: TurretPackCost; left: TurretPackCost } | null {
  const spec = turretPackSpec(kind);
  if (!spec) return null;
  const hold: TurretPackCost = { supplies: stores.supplies, warplate: stores.warplate, plasma: stores.plasma };
  const left: TurretPackCost = {
    supplies: stores.supplies - spec.cost.supplies,
    warplate: stores.warplate - spec.cost.warplate,
    plasma: stores.plasma - spec.cost.plasma,
  };
  return { hold, cost: { ...spec.cost }, left };
}

function shortList(cost: TurretPackCost, stores: TurretStores): string {
  const parts: string[] = [];
  for (const r of STORE_KEYS) {
    const short = Math.ceil(cost[r] - stores[r]);
    if (cost[r] > 0 && short > 0) parts.push(`${short} ${r}`);
  }
  return parts.join(" + ");
}

/**
 * BUILD A PACK — Armory work. Gates: the kind exists, it is unlocked at
 * the player's Defense Systems level, a build slot is free, and the
 * stores cover the cost. On success the stores are debited and the pack
 * is under construction; it lands in inventory via resolvePackBuilds.
 * Building a pack deploys NOTHING.
 */
export function startPackBuild(
  packState: TurretPackState,
  stores: TurretStores,
  level: number,
  kind: string,
  now: number,
): PackResult {
  const spec = turretPackSpec(kind);
  if (!spec) return { ok: false, error: "No such turret in the array." };
  if (!turretKindUnlocked(kind, level)) {
    const unlock = unlockLevelForKind(kind);
    return {
      ok: false,
      error: unlock
        ? `The ${spec.name} pack is locked — it unlocks at Defense Systems level ${unlock}.`
        : `The ${spec.name} pack is locked.`,
    };
  }
  resolvePackBuilds(packState, now);
  if (packState.building.length >= PACK_BUILD_SLOTS) {
    return { ok: false, error: `The Armory's build slots are full (${PACK_BUILD_SLOTS} packs building) — wait for one to land.` };
  }
  const short = shortList(spec.cost, stores);
  if (short) return { ok: false, error: `${spec.name} pack — short ${short}.` };
  for (const r of STORE_KEYS) stores[r] -= spec.cost[r];
  packState.building.push({ kind, readyAt: now + spec.buildMs });
  return { ok: true, note: `${spec.name} pack building in the Armory — ready in ${Math.round(spec.buildMs / MIN)} minutes. Nothing is deployed by building.` };
}

/** Move finished pack builds into inventory. Idempotent; safe on any read. */
export function resolvePackBuilds(packState: TurretPackState, now: number): string[] {
  const landed: string[] = [];
  packState.building = packState.building.filter((job) => {
    if (job.readyAt <= now) {
      packState.packs[job.kind] = (packState.packs[job.kind] ?? 0) + 1;
      landed.push(job.kind);
      return false;
    }
    return true;
  });
  return landed;
}

/** Pack inventory as a list — (kind, count), kinds with packs only. */
export function packInventory(packState: TurretPackState): { kind: string; count: number }[] {
  return Object.entries(packState.packs)
    .filter(([, count]) => count > 0)
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => a.kind.localeCompare(b.kind));
}

export function packCount(packState: TurretPackState, kind: string): number {
  return packState.packs[kind] ?? 0;
}

/** Turrets counting against the field cap — live AND under construction. */
export function fieldedCount(packState: TurretPackState): number {
  return packState.fielded.length;
}

// ---------------------------------------------------------------------------
// Deploy — both chairs, one record, all gates.
// ---------------------------------------------------------------------------

export interface DeployRequest {
  kind: string;
  spotId: string;
  chair: "bench" | "ground";
  /** Free placement: the chosen ground position, stamped onto the
   *  fielded record (see FieldedTurret.groundPos). */
  groundPos?: { x: number; z: number };
}

/** The gate check WITHOUT consuming anything — the UI reads this to show
 *  the one-line refusal beside the (always present) deploy button. */
export function deployGate(packState: TurretPackState, level: number, req: DeployRequest): PackResult {
  const spec = turretPackSpec(req.kind);
  if (!spec) return { ok: false, error: "No such turret in the array." };
  if (!turretKindUnlocked(req.kind, level)) {
    const unlock = unlockLevelForKind(req.kind);
    return {
      ok: false,
      error: unlock
        ? `The ${spec.name} is locked — it unlocks at Defense Systems level ${unlock}.`
        : `The ${spec.name} is locked.`,
    };
  }
  // THE OWNERSHIP GATE IS STRUCK (owner ruling, Nov 14 2026): a
  // player standing on ANY ground — home, a foreign arrival, ground
  // he holds nothing on — may deploy any pack he carries. There is
  // no held-ground check in this gate any more, by his word: "I
  // don't know if I necessarily need to own the ground — I just
  // build it, it's here, so I think I should just be able to build
  // it, and I should be able to build anything." What still governs
  // is below and unchanged: the unlock, the site ladder, the place
  // caps, the 21 ceiling, and a pack actually in inventory. SUPPLY
  // still governs FIRING, not building — a gun with no feed is
  // honest about it at the fire/inspect reads, never at this gate.
  // THE SITE SURFACE (Site Build, Nov 7 2026): a section spot answers
  // to the SITE ladder (3 at base → 7 by Defense Systems), counted per
  // section — not to the colony-wide field cap. The spot parse stays
  // inline (prefix + last colon) so this module never imports
  // site-sections (which imports this one). Bunker and free spots
  // keep the global count exactly as before.
  if (req.spotId.startsWith("section:")) {
    const cut = req.spotId.lastIndexOf(":");
    const zoneId = cut > "section:".length ? req.spotId.slice("section:".length, cut) : null;
    const standing = zoneId
      ? packState.fielded.filter(
          (t) => t.spotId.startsWith("section:") && t.spotId.slice("section:".length, t.spotId.lastIndexOf(":")) === zoneId,
        ).length
      : 0;
    const siteCap = siteTurretCapForLevel(level);
    if (standing >= siteCap) {
      const next = siteTurretCapForLevel(level + 1);
      return {
        ok: false,
        error:
          level >= 5 || next <= siteCap
            ? `Site turret cap reached — ${standing}/${siteCap} standing on this site, the ladder's top.`
            : `Site turret cap reached — ${standing}/${siteCap} standing on this site at Defense Systems level ${level}. The next level fields ${next} here.`,
      };
    }
    if (packCount(packState, req.kind) <= 0) {
      return { ok: false, error: `No ${spec.name} pack in inventory — build one in the Armory first.` };
    }
    return { ok: true };
  }
  // THE 3C LAW (Wave 5, owner-approved Nov 9 2026): the old per-player
  // TOTAL (the ladder, max 7 across everything) is retired. Two checks
  // stand now, both read through defense-systems.ts:
  //   (a) PER PLACE — a true place spot (home section `place:bh-home`,
  //       a sub-colony `sub:<key>`) answers to the ladder AS A PLACE
  //       CAP: placeTurretCapForLevel(level), max 7 standing there.
  //       The place doors (subcolony-defense.placeDeployGate) enforce
  //       the same number; enforcing it here too means the generic
  //       door can never smuggle a gun past a place cap by naming a
  //       place spot directly.
  //   (b) THE CEILING — every non-section fielding (colony places +
  //       beachhead bunker spots) counts toward TURRET_PLACE_CEILING
  //       = 21 per player. Bunker spots carry no per-place cap (the
  //       bunker's own mount law rules the bunker).
  // SURFACE INDEPENDENCE stands: section guns answer to the site
  // ladder above and never eat either colony number.
  const placeKey = placeKeyForSpot(req.spotId);
  if (placeKey && placeKey !== "field") {
    const placeCap = placeTurretCapForLevel(level);
    const standing = placeFieldedCount(packState.fielded, placeKey);
    if (standing >= placeCap) {
      return {
        ok: false,
        error:
          placeCap <= 0
            ? "No turrets may be fielded yet — research Defense Systems to raise the turret cap."
            : `This place is at its turret cap — ${standing}/${placeCap} standing here at Defense Systems level ${level}. Other places of yours still have room.`,
      };
    }
  }
  const ceilingCount = ceilingFieldedCount(packState.fielded);
  if (ceilingCount >= TURRET_PLACE_CEILING) {
    return {
      ok: false,
      error: `Your turret ceiling is reached — ${ceilingCount}/${TURRET_PLACE_CEILING} fielded across your colony places and beachheads. Dismantle one somewhere to field another.`,
    };
  }
  if (packCount(packState, req.kind) <= 0) {
    return { ok: false, error: `No ${spec.name} pack in inventory — build one in the Armory first.` };
  }
  return { ok: true };
}

/**
 * DEPLOY A PACK — consumes one pack and starts field construction:
 * THIRTY SECONDS FLAT (FIELD_TURRET_BUILD_MS, the raid kit law —
 * owner, Nov 12 2026), whatever the kind's fabrication clock was.
 * The turret is silent and non-feeding while `status: "building"`,
 * and targetable — two hits while building junk it (the fight judge
 * counts; the wreck never completes). resolveFieldedTurrets stands
 * it live at readyAt, including while the owner is away (lazy
 * wall-clock resolution).
 */
export function deployPack(packState: TurretPackState, level: number, req: DeployRequest, now: number): PackResult & { turret?: FieldedTurret } {
  resolveFieldedTurrets(packState, now);
  const gate = deployGate(packState, level, req);
  if (!gate.ok) return gate;
  const spec = turretPackSpec(req.kind)!;
  packState.packs[req.kind] = packCount(packState, req.kind) - 1;
  if (packState.packs[req.kind] <= 0) delete packState.packs[req.kind];
  const turret: FieldedTurret = {
    id: `pt-${req.kind}-${now}-${packState.fielded.length}`,
    kind: req.kind,
    spotId: req.spotId,
    chair: req.chair,
    status: "building",
    readyAt: now + FIELD_TURRET_BUILD_MS,
    deployedAt: now,
    ...(req.groundPos ? { groundPos: { x: req.groundPos.x, z: req.groundPos.z } } : {}),
  };
  packState.fielded.push(turret);
  return {
    ok: true,
    turret,
    note: `${spec.name} deploying on ${req.spotId} — under construction for 30 seconds; silent and unfed until it stands, and two hits while it builds will junk it.`,
  };
}

/** Stand finished constructions live. Idempotent; safe on any read.
 *  A WRECKED build never stands (the raid kit law, Nov 12 2026): a
 *  frame junked by its two hits stays a wreck on its spot — hp01 is
 *  the verdict and this resolution honors it. */
export function resolveFieldedTurrets(packState: TurretPackState, now: number): FieldedTurret[] {
  const stood: FieldedTurret[] = [];
  for (const t of packState.fielded) {
    if (t.status === "building" && t.readyAt <= now && !fieldedWrecked(t)) {
      t.status = "live";
      stood.push(t);
    }
  }
  return stood;
}

/** A turret fires only when LIVE — under construction it is silent;
 *  WRECKED (turret death, Nov 3 2026) it is silent forever, until
 *  cleared. */
export function turretCanFire(t: FieldedTurret, now: number): boolean {
  return t.status === "live" && t.readyAt <= now && !fieldedWrecked(t);
}

/** A turret feeds (Supply Turret) only when LIVE — under construction
 *  it does not feed. Non-supply kinds never feed. */
export function turretFeeds(t: FieldedTurret, now: number): boolean {
  return t.kind === "supply-turret" && turretCanFire(t, now);
}

/** Construction progress 0..1 for the progress bar (1 once live).
 *  On the FIELD clock (thirty seconds flat): anchored on deployedAt
 *  when the record carries it, else derived from readyAt against
 *  the same field clock (pre-law records keep an honest bar). */
export function turretBuildProgress(t: FieldedTurret, now: number): number {
  if (t.status === "live") return 1;
  const started = t.deployedAt ?? t.readyAt - FIELD_TURRET_BUILD_MS;
  return Math.max(0, Math.min(1, (now - started) / FIELD_TURRET_BUILD_MS));
}

/**
 * A destroyed fielded turret frees its cap space — and does NOT refund
 * the pack. Returns true when a turret was removed.
 */
export function destroyFieldedTurret(packState: TurretPackState, turretId: string): boolean {
  const before = packState.fielded.length;
  packState.fielded = packState.fielded.filter((t) => t.id !== turretId);
  return packState.fielded.length < before;
}

/**
 * DISMANTLE A FIELDED TURRET (owner's walk, Oct 31 2026: "when I build
 * a turret he needs to be shown and I need to be able to then dismantle
 * it and rebuild it in a different spot as we gain ground"). The
 * deliberate opposite of destruction: the crew takes the machine down
 * whole and it returns to inventory AS ITS PACK — ready to deploy on
 * other ground through the same deploy verb. Nothing else is refunded
 * (the pack already carries the build cost; dismantling is free and
 * instant — it is a commander's repositioning, not a salvage roll).
 * Works on a turret still under construction too: the half-built
 * machine comes down and the pack comes back whole (the build clock
 * restarts at the next deployment — the pack is the item, not the
 * progress). design/turrets.md names no recovery rule; this default
 * is flagged to the owner as a proposal.
 */
export function dismantleFieldedTurret(
  packState: TurretPackState,
  turretId: string,
): PackResult & { kind?: string } {
  const turret = packState.fielded.find((t) => t.id === turretId);
  if (!turret) return { ok: false, error: "That turret is no longer standing — it may already be down." };
  // TURRET DEATH (Nov 3 2026): a WRECK comes down as nothing — there
  // is no pack in a ruin. Dismantle refuses it, pointed at clear.
  if (fieldedWrecked(turret)) {
    const spec0 = turretPackSpec(turret.kind);
    return {
      ok: false,
      error: `The ${spec0?.name ?? turret.kind} is a wreck — there's no pack in a ruin. Clear the wreck to free the spot.`,
    };
  }
  packState.fielded = packState.fielded.filter((t) => t.id !== turretId);
  packState.packs[turret.kind] = packCount(packState, turret.kind) + 1;
  const spec = turretPackSpec(turret.kind);
  return {
    ok: true,
    kind: turret.kind,
    note: `${spec?.name ?? turret.kind} dismantled on ${turret.spotId} — the pack is back in inventory, ready to deploy on other ground.`,
  };
}

/**
 * CLEAR A FIELDED WRECK (owner, Nov 3 2026): haul one wrecked pack
 * turret's ruin off its spot. The record leaves the field, the spot
 * (and its field-cap slot) is free again — and NOTHING comes back:
 * no pack, no salvage. The deliberate mirror of dismantle: a
 * standing gun comes down whole as a pack; a wreck is a wreck.
 * Only a wreck clears — a standing turret refuses here, pointed at
 * dismantle. The pack record is the owner's own, so this verb is
 * the owner's hand by construction (an enemy's ruin is never in
 * your pack state at all).
 */
export function clearFieldedWreck(
  packState: TurretPackState,
  turretId: string,
): PackResult {
  const turret = packState.fielded.find((t) => t.id === turretId);
  if (!turret) return { ok: false, error: "That turret is no longer standing — it may already be down." };
  if (!fieldedWrecked(turret)) {
    const spec = turretPackSpec(turret.kind);
    return {
      ok: false,
      error: `The ${spec?.name ?? turret.kind} still stands — dismantle it if you want the spot (a standing gun comes down whole, as a pack).`,
    };
  }
  packState.fielded = packState.fielded.filter((t) => t.id !== turretId);
  const spec = turretPackSpec(turret.kind);
  return {
    ok: true,
    note: `${spec?.name ?? turret.kind} wreck cleared on ${turret.spotId} — the ruin is hauled away and the spot stands empty. Nothing came back from it.`,
  };
}

/**
 * STAMP A FIELDED WRECK (owner, Nov 3 2026): a pack turret killed
 * in a live ground fight is reported by the view; this stamps its
 * record wrecked (hp01 = 0) so the death persists. The fight is
 * the judge — this only records its verdict. Idempotent.
 */
export function wreckFieldedTurret(packState: TurretPackState, turretId: string): boolean {
  const turret = packState.fielded.find((t) => t.id === turretId);
  if (!turret) return false;
  turret.hp01 = 0;
  return true;
}
