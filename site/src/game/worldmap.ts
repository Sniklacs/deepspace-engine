// worldmap.ts — ABANDONED COLONIES & THE WORLD MAP (design/abandoned-colonies-world-map.md).
//
// Pure data model + logic. No UI. The server is authoritative for other players'
// colonies; the client only knows what scouts and visits reveal.
//
// How the pieces fit:
//   - Abandonment is per-colony, server-tracked from last authenticated activity.
//     30 days of silence → abandoned: frozen, lootable, troops become mercenaries.
//   - The world map shows colonies by owner name. Visibility is gated behind
//     planetary scout probes: researched, built, one-time use, hours-long flight.
//     A probe returns a REPORT (player count vs colony count) — odds, not loot
//     guarantees. Landing reveals per-colony detail.
//   - Gleaning is an expedition (no battle). Loot is first-come-first-served;
//     abandoned troops become a MercenaryBand hireable with supplies (same pool
//     as deserters — one system, two sources).
//   - Cross-server travel costs the jump charge (fuel/supplies, never real money).
//     Active colonies are lootable-only in v1, with defender warnings.

import type { RaceId } from "./types";
import type { MercenaryBand, MusterOrder, TroopRoster } from "./war/troops";
import type { PersonalShipyard } from "./shipyard";
import type { RaidParty, RaidWarning } from "./raids";
import type { ColonyDefenseSummary, WorldCensus } from "./census";
import { sanitizeShipJump, type ShipJumpPayload, type VisitingShipRecord } from "./ship-jump";

/** 30 days of silence → abandoned. Hans: the first month has no gleaning so
 *  everybody gets a fair chance to grow (30d ≈ 1/3 of a 12-week season). */
export const ABANDON_MS = 30 * 24 * 3600_000;

/** How long a scout probe takes to fly out, scan, and return.
 *  TEST VALUE: 30s for expedited testing (Hans Oct 2 2026).
 *  PRODUCTION: 6 hours — restore before launch. */
export const SCOUT_DURATION_MS = 30_000;

/** Research tech id that unlocks scout probes (lives in the research tree). */
export const SCOUT_TECH_ID = "scout-probes";

/** Supplies cost to BUILD one probe (one-time use). Tunable. */
export const SCOUT_PROBE_COST_SUPPLIES = 500;

/** How long a gleaning expedition takes (out and back). Tunable. */
export const GLEAN_DURATION_MS = 2 * 3600_000; // 2 hours

/** How long a gleaning PARTY works a husk on site (owner Nov 13 2026:
 *  gleaning rides the raid machinery — travel rides the raid clocks,
 *  this is the work between touchdown and the flight home). PENCIL —
 *  30 minutes of work reads honest next to the 5-minute legs. */
export const GLEAN_WORK_MS = 30 * 60_000;

/** Jump charge is fuel/supplies, never real money (forward-base.md §4). */
export const WORLD_JUMP_FUEL = 10;
export const WORLD_JUMP_SUPPLIES = 200;

export type ColonyStatus = "active" | "abandoned" | "husk" | "setting_up" | "sub_colony";

/** Lootable stores of an abandoned colony. First-come-first-served; partial
 *  takes allowed (take what the convoy carries, leave the rest). Artifacts
 *  are NEVER in here — they only change hands in real PvP. */
export interface ColonyLoot {
  supplies: number;
  embers: number;
  fuel: number; // gas — vehicle fuel
  battery: number; // battery packs
  medkit: number; // medical kits
  mechkit: number; // mechanics kits
  armorkit: number; // armor kits
  hazmat: number; // hazmat suits
  shots: number; // radiation shots
}

export const EMPTY_LOOT: ColonyLoot = {
  supplies: 0,
  embers: 0,
  fuel: 0,
  battery: 0,
  medkit: 0,
  mechkit: 0,
  armorkit: 0,
  hazmat: 0,
  shots: 0,
};

/** A colony the player knows about (via scout report or visit). Lives on the
 *  world map as a marker: "<ownerName>'s Colony". */
export interface KnownColony {
  id: string; // colony id on its server
  serverId: string; // which world/server
  ownerName: string;
  race: RaceId;
  status: ColonyStatus;
  lastScouted: number; // epoch ms this intel was gathered (stale after a while)
  /** Approximate troop strength — only from an in-person visit, never a probe. */
  approxTroops?: number;
  /** Observed remaining loot (abandoned only; may be stale — no guarantees). */
  lootObserved?: ColonyLoot;
  /** AUTHORITATIVE remaining loot (abandoned only). First-come-first-served;
   *  reduced by gleaning. When empty + no mercenaries, colony is a husk. */
  loot?: ColonyLoot;
  /** Mercenary band camped at an abandoned colony (troops that were there at
   *  abandonment). Hireable with supplies. Null when none/hired. */
  mercenaries?: MercenaryBand | null;
  /** Planetary reverb (overall strength signature) — only from a visit, never
   *  a probe. Reverb tells you HOW MUCH, not WHAT (design §14). */
  reverb?: number;
  /** Defenses as a probe last reported them (census.ts — public by owner
   *  law: fielded turrets + held bunkers). Refreshed by every probe of the
   *  colony's world; stale between probes like all intel. A probe NEVER
   *  sets approxTroops or reverb — those stay visit-only. */
  defenses?: ColonyDefenseSummary;
  /** Defense Systems LEVEL as a probe last reported it (census.ts —
   *  PUBLIC by the same owner law as the defenses: a level gates which
   *  defenses may stand; it is never a store or a headcount). Feeds
   *  hive template scaling for allied members (Q10A). Absent = no
   *  probe has ever reported this colony's level — readers must say
   *  "unknown", never guess. */
  defenseLevel?: number;
  /** SKIN SHOW (Nov 15 2026): the colony's equipped SHOWCASE as a
   *  probe last reported it (census.ts — cosmetic ids in the facade /
   *  banner / leader-garb slots; pure looks, public by the same law
   *  as the defenses). The colony card dresses the face from this.
   *  Absent = no probe has reported a showcase (or the colony shows
   *  nothing) — readers render the plain face, never a guessed one. */
  showcase?: import("./cosmetic-art").ColonyShowcase;
  /** Sub-colony claim (subcolonies.ts). Set when a husk is claimed; the
   *  colony's status moves husk → setting_up → sub_colony. */
  subClaim?: import("./subcolonies").SubColonyClaim | null;
  /** Troop garrison stationed at an active sub colony (subcolonies.ts).
   *  Built at the owner's research level, twice as fast as home muster. */
  subTroops?: TroopRoster | null;
  /** Muster queue for the sub colony garrison — 2x build speed. */
  subMusterQueue?: MusterOrder[] | null;
  /** THE KITTY (subcolony-kitty.ts, owner Nov 4 2026): the sub colony's
   *  own supply pool — shipments land here, upkeep and turret shots
   *  draw from here, NO CAP. The holder's alone: never read by any
   *  public or raid surface. */
  subKitty?: import("./subcolony-kitty").SubColonyKitty | null;
  /** DEFECTION LEDGER (owner, Nov 4 2026): every time this place's
   *  garrison went unfed past the grace and walked — date + headcount
   *  by kind, newest last (capped at 10). The defections themselves
   *  live as MercenaryBands in the server's deserter pool. */
  subDefections?: import("./subcolonies").SubColonyDefection[] | null;
  /** THE SECTION (subcolony-defense.ts, owner Nov 4 2026): the sub
   *  colony's own visitable ground — a Beachhead-shaped record keyed
   *  by this colony, rendered by GroundView. Lives and dies with the
   *  claim (starve/seize clears it with everything else stationed
   *  there). Never placed in `state.beachheads` — the war advance
   *  loop never touches a player's places. */
  subSection?: import("./war/beachheads").Beachhead | null;
}

/** A scout probe in flight. One-time use: launched → returns → consumed. */
export interface ScoutProbe {
  id: string; // `probe-<seq>`
  targetServerId: string;
  launchedAt: number;
  returnsAt: number; // launchedAt + SCOUT_DURATION_MS
  status: "inflight" | "returned";
}

/** What a probe brings back: the REAL census of the probed world, counted.
 *  playerCount = distinct holders with a founded colony there; colonyCount
 *  and abandonedCount count the actual colonies the probe charted (the same
 *  colonies discovery writes to the map — the counts hide nothing the list
 *  doesn't show). Odds, not promises — it never says whether colonies were
 *  already raided/gleaned, and it NEVER carries troop strength. */
export interface ScoutReport {
  id: string; // `report-<probeId>`
  serverId: string;
  playerCount: number;
  colonyCount: number;
  abandonedCount: number; // subset of colonyCount
  receivedAt: number;
  /** The sites the probe charted on that world (owner, Nov 13 2026:
   *  the probe carries the sites — a visitor flies for the Tier-1
   *  relic-dust ground). Copied whole from the world's own census
   *  answer; absent on reports filed before the census carried
   *  sites — every read defaults it to an empty list. */
  sites?: import("./census").CensusSite[];
}

/** A gleaning expedition to an abandoned colony. No battle — no defenders. */
export interface GleanRun {
  id: string; // `glean-<seq>`
  colonyId: string;
  serverId: string;
  startedAt: number;
  durationMs: number;
  status: "out" | "complete";
  /** Filled on resolve: what the convoy actually took. */
  lootTaken?: ColonyLoot;
  /** Troops hired from the abandoned colony's mercenary band (with supplies). */
  mercenariesHired?: number;
}

/** Per-colony world-map state. Optional on GameState for migration. */
export interface WorldMapState {
  /** Stamped once at world-map creation. NOT the activity clock by itself:
   *  a colony's true last activity is lastActivityOf(state) — the max of
   *  this stamp, engine.lastTick, and createdAt. (This field used to be the
   *  sole reader input, so active colonies read abandoned 30 days after
   *  their map was created; fixed 2026-11-03.) Kept as one input so old
   *  saves keep their creation-era stamp in the max. */
  lastActive: number;
  /** True once scout probe research completes (unlocks probe building). */
  scoutTechResearched: boolean;
  /** Built probes sitting in inventory, ready to launch. */
  probes: number;
  /** Probes currently flying. */
  inflight: ScoutProbe[];
  /** Latest report per serverId. */
  reports: Record<string, ScoutReport>;
  /** PROBE REPORT ARCHIVE (owner, Nov 13 2026 — "the report is the
   *  door, not just reading material"): every report ever collected,
   *  filed at collect time by fileReportInArchive and NEVER rewritten
   *  — `reports` above keeps only the latest word per world, but the
   *  archive keeps the whole file, so any report can be re-opened any
   *  time from the shelf (game/report-archive.ts reads this).
   *  Optional for migration: saves filed before the archive existed
   *  carry none, and ensureWorldMap defaults it to an empty file. */
  reportArchive?: ScoutReport[];
  /** Colonies revealed by scouts/visits. Key: `${serverId}:${colonyId}`. */
  known: Record<string, KnownColony>;
  /** Gleaning expeditions in flight. */
  gleanRuns: GleanRun[];
  /** ServerIds this colony has visited (travel history). */
  visited: string[];
  /** Personal shipyard for solo scout builds (warships need the alliance). */
  shipyard?: PersonalShipyard;
  /** Raiding parties (raids.ts): preparing → in_transit → landed → returning → done. */
  raids: RaidParty[];
  /** Defender warnings, filed the moment a raid touches down (raids.ts). */
  raidWarnings: RaidWarning[];
  /** Incoming raids from OTHER worlds (cross-server). Populated by the
   *  /api/raid-incoming endpoint. The defender sees these as warnings. */
  incomingRaids: import("./raid-protocol").IncomingRaidAlert[];
  /** PILOTED JUMPS INBOUND (space follow-ons F3): hulls other worlds
   *  delivered to THIS colony via /api/ship-jump, in flight until
   *  arrivesAt, then settled into visitingShips by the colony's own
   *  reads (ship-jump.ts settleShipArrivals). */
  shipArrivals?: ShipJumpPayload[];
  /** Hulls standing at this colony's berth after a piloted jump —
   *  the player's own ships, flown here from his colonies on other
   *  worlds. Listed at the belt stand with a Jump-home door. */
  visitingShips?: VisitingShipRecord[];
  /** HIVE RELOCATION (owner 2026-10-04, Globe Wave 2 WS-E): the player's
   *  chosen home position on the globe. Optional for migration — absent
   *  (or null) means the deterministic hash position
   *  (colonyGlobePosition("home:" + gameId)). buildGlobeMarkers reads it
   *  via currentHomeGlobePosition(). */
  homeGlobeOverride?: { lat: number; lon: number } | null;
  /** THE SECTION (Wave 5 — World + Hives, Q1 free placement): the grid
   *  section the home colony stands on, stamped by a founding
   *  placement or a relocation (hive-relocation.ts). Optional for
   *  migration — absent means DERIVED: the section containing the
   *  standing position (homeSectionOf). Existing colonies keep their
   *  ground by derivation; nobody is ever moved by the read. When
   *  stamped, homeGlobeOverride stands at the section's centre so
   *  every globe reader agrees with the grid. */
  homeSection?: { col: number; row: number } | null;
  /** HIVE RELOCATION: epoch ms of the last completed relocation. The hive
   *  kit needs 7 days to recharge (HIVE_MOVE_COOLDOWN_MS). Optional for
   *  migration — absent = never moved, no cooldown. */
  lastHiveMoveAt?: number;
  /** THE MOVE WINDOW (owner ruling, Nov 10 2026): epoch ms of the
   *  colony's explicit founding placement (applyFoundingPlacement).
   *  The free FIRST MOVE's 48 h runs from here when a placement was
   *  made, else from the founding itself. Optional — absent = the
   *  colony never made an explicit placement. */
  foundingPlacedAt?: number;
  /** THE MOVE WINDOW: epoch ms when the free first move was spent.
   *  Once set (or once any relocation stands in lastHiveMoveAt), no
   *  free move remains. The free move sets THIS stamp and deliberately
   *  NOT lastHiveMoveAt — it starts no cooldown. */
  firstMoveUsedAt?: number;
  /** Monotonic counters for id generation. */
  seq: number;
}

export function emptyWorldMap(now: number): WorldMapState {
  return {
    lastActive: now,
    scoutTechResearched: false,
    probes: 0,
    inflight: [],
    reports: {},
    reportArchive: [],
    known: {},
    gleanRuns: [],
    visited: [],
    raids: [],
    raidWarnings: [],
    incomingRaids: [],
    seq: 1,
  };
}

/** Ensure state.worldMap exists (for migration compatibility). */
export function ensureWorldMap(state: { worldMap?: WorldMapState }, now: number = Date.now()): WorldMapState {
  if (!state.worldMap) state.worldMap = emptyWorldMap(now);
  const wm = state.worldMap;
  // The known-colonies map was never repaired here: a legacy save
  // whose worldMap predates it (or holds it null) threw in every
  // Object.values(wm.known) walk — resolveSubColonies first — and
  // killed the state read (timer re-hunt, Nov 23 2026).
  if (!wm.known || typeof wm.known !== "object" || Array.isArray(wm.known)) wm.known = {};
  if (!Array.isArray(wm.raids)) wm.raids = [];
  if (!Array.isArray(wm.raidWarnings)) wm.raidWarnings = [];
  if (!Array.isArray(wm.incomingRaids)) wm.incomingRaids = [];
  if (!Array.isArray(wm.reportArchive)) wm.reportArchive = [];
  // The ENTRIES were never repaired here (command-center null hunt,
  // Nov 24 2026): the array checks above let a scarred entry sail
  // through — a null known-colony entry threw in every Object.values
  // walk, a colony whose ownerName never landed printed "null's
  // Colony" on the globe, and an incoming raid holding a null entry
  // or a null attackerNames threw inside buildGlobeMarkers
  // (r.resolved / attackerNames.join) and unmounted the app on the
  // pre-boundary build. Heal at the owning ensure, the house pattern:
  // strike entries that are not records; a colony whose name is
  // unreadable is named Unknown until the census speaks again; a
  // raid's attacker names coerce to the string names it does carry.
  for (const key of Object.keys(wm.known)) {
    const c = wm.known[key] as KnownColony | null;
    if (!c || typeof c !== "object" || Array.isArray(c)) {
      delete wm.known[key];
      continue;
    }
    if (typeof c.ownerName !== "string" || !c.ownerName.trim()) {
      (c as { ownerName: string }).ownerName = "Unknown";
    }
  }
  wm.incomingRaids = wm.incomingRaids.filter(
    (r) => !!r && typeof r === "object" && !Array.isArray(r),
  );
  for (const r of wm.incomingRaids) {
    const names = (r as { attackerNames?: unknown }).attackerNames;
    (r as { attackerNames: string[] }).attackerNames = Array.isArray(names)
      ? names.filter((n): n is string => typeof n === "string" && !!n)
      : [];
  }
  // Piloted-jump records (follow-ons F3): re-sanitized whole on every
  // ensure — a malformed arrival reads as absent, never half-trusted.
  wm.shipArrivals = Array.isArray(wm.shipArrivals)
    ? wm.shipArrivals.map((a) => sanitizeShipJump(a)).filter((a): a is ShipJumpPayload => a !== null)
    : [];
  wm.visitingShips = Array.isArray(wm.visitingShips)
    ? wm.visitingShips
        .map((v) => {
          const clean = sanitizeShipJump(v);
          return clean && typeof v?.arrivedAt === "number" && Number.isFinite(v.arrivedAt)
            ? { ...clean, arrivedAt: v.arrivedAt }
            : null;
        })
        .filter((v): v is VisitingShipRecord => v !== null)
    : [];
  return wm;
}

/** The ONE activity clock for a colony's own save: the freshest activity
 *  stamp the save carries. worldMap.lastActive is stamped only at map
 *  creation and never advances; engine.lastTick advances on every engine
 *  advance (the owner's real play); createdAt floors brand-new saves.
 *  Every abandonment reader (WorldMapView here, the world census) must
 *  read activity through this helper — never worldMap.lastActive alone.
 *  Same formula the census adopted (census.ts lastActivityOf), kept in
 *  one place so all readers agree by construction. Structural parameter
 *  (not GameState) to keep worldmap.ts free of an import cycle. */
export function lastActivityOf(state: {
  worldMap?: { lastActive?: number } | null;
  lastTick?: number | null;
  createdAt?: number | null;
}): number {
  return Math.max(
    state.worldMap?.lastActive ?? 0,
    state.lastTick ?? 0,
    state.createdAt ?? 0,
  );
}

/** True when `now - lastActive` has crossed the 30-day abandonment threshold. */
export function isAbandoned(lastActive: number, now: number): boolean {
  return now - lastActive >= ABANDON_MS;
}

/** Ms until abandonment (0 when already abandoned). For "abandons in Xd" UI. */
export function abandonmentIn(lastActive: number, now: number): number {
  return Math.max(0, ABANDON_MS - (now - lastActive));
}

/** Key for the known-colonies map. */
export function colonyKey(serverId: string, colonyId: string): string {
  return `${serverId}:${colonyId}`;
}

/** Display name for a map marker: "Hans's Colony". An unreadable
 *  owner name (a scarred record whose name never landed) reads as an
 *  unknown colony — NEVER the raw value: this exact seam printed
 *  "null's Colony" on the Command Center's glass (null hunt,
 *  Nov 24 2026). */
export function colonyMarkerName(ownerName: string): string {
  if (typeof ownerName !== "string" || !ownerName.trim()) return "Unknown colony";
  return `${ownerName}'s Colony`;
}

/** True when a probe has finished its flight. */
export function probeReady(probe: ScoutProbe, now: number): boolean {
  return probe.status === "inflight" && now >= probe.returnsAt;
}

/** Launch a probe: consumes one from inventory, creates the in-flight record. */
export function launchProbe(
  wm: WorldMapState,
  targetServerId: string,
  now: number,
): { ok: boolean; probe?: ScoutProbe; error?: string } {
  if (wm.probes < 1) return { ok: false, error: "No scout probes built — forge one first." };
  const probe: ScoutProbe = {
    id: `probe-${wm.seq}`,
    targetServerId,
    launchedAt: now,
    returnsAt: now + SCOUT_DURATION_MS,
    status: "inflight",
  };
  wm.probes -= 1;
  wm.seq += 1;
  wm.inflight.push(probe);
  return { ok: true, probe };
}

/**
 * Collect a returned probe: the probe's sweep is the target world's REAL
 * census (census.ts), fetched by the server layer at collect time
 * (api.ts → raid-delivery.fetchWorldCensus, or built locally for the
 * prober's own world). Marks the probe returned, files the report built
 * from that answer, and writes every discovered colony into the map —
 * that write (learnColoniesFromCensus) is what makes a probed colony a
 * valid raid target. There is no local fallback report: if the world
 * doesn't answer, the server layer refuses the collect and the probe
 * stays uncollected (see api.ts collectProbeFn). A report is NEVER
 * invented from the server's name again.
 */
export function collectProbe(
  wm: WorldMapState,
  probeId: string,
  now: number,
  census: WorldCensus,
  excludeGameId?: string,
): { ok: boolean; report?: ScoutReport; discovered?: KnownColony[]; error?: string } {
  const probe = wm.inflight.find((p) => p.id === probeId);
  if (!probe) return { ok: false, error: "Probe not found." };
  if (!probeReady(probe, now)) return { ok: false, error: "Probe is still in flight." };
  if (!census || census.worldId !== probe.targetServerId) {
    return { ok: false, error: "That answer came from the wrong world — the probe's sweep is still aboard." };
  }
  probe.status = "returned";
  const report = scoutReportFromCensus(census, now, probe.id);
  wm.reports[probe.targetServerId] = report;
  fileReportInArchive(wm, report);
  const discovered = learnColoniesFromCensus(wm, census, now, excludeGameId);
  return { ok: true, report, discovered };
}

/**
 * FILE A REPORT IN THE ARCHIVE (owner, Nov 13 2026): collectProbe is
 * the one choke point every collect walks (planet sheet, Probe
 * Station, Lab card — all the same server fn), so the filing lives
 * here and no surface can collect a report without filing it. The
 * archived copy is a DEEP copy taken at filing time: `reports` keeps
 * only the latest word per world and later probes overwrite it, but
 * an archived copy never changes — re-probing a world files a NEW
 * entry beside the old ones, it never edits them. Filing the same
 * report id twice files it once (a retried collect is one report).
 */
export function fileReportInArchive(wm: WorldMapState, report: ScoutReport): void {
  if (!Array.isArray(wm.reportArchive)) wm.reportArchive = [];
  if (wm.reportArchive.some((r) => r.id === report.id)) return;
  wm.reportArchive.push({
    ...report,
    sites: report.sites ? report.sites.map((s) => ({ ...s })) : undefined,
  });
}

// ---------------------------------------------------------------------------
// Scout reports — built from the real census (census.ts), never invented
// ---------------------------------------------------------------------------

/** Count a world's census into a probe report. Every number is a count
 *  OF the answer the world actually gave — see ScoutReport's contract. */
export function scoutReportFromCensus(census: WorldCensus, now: number, probeId: string): ScoutReport {
  return {
    id: `report-${probeId}`,
    serverId: census.worldId,
    playerCount: census.holderCount,
    colonyCount: census.colonies.length,
    abandonedCount: census.colonies.filter((c) => c.status === "abandoned").length,
    receivedAt: now,
    sites: (census.sites ?? []).map((s) => ({ zoneId: s.zoneId, name: s.name, tier: s.tier })),
  };
}

/** True for the seed's invented colony ids (mock-active-N and kin). No
 *  real save ever carries one — a real gameId is an account/colony id. */
export function isMockColonyId(id: string): boolean {
  return id.startsWith("mock-");
}

/**
 * DISCOVERY: write a probed world's real colonies into the map. Each
 * census colony becomes (or refreshes) a KnownColony under its REAL
 * gameId — targetable by setRaidTarget the moment it lands.
 *
 * Intel discipline:
 *  - probe-grade fields are refreshed: ownerName, race, status,
 *    lastScouted, defenses (public).
 *  - visit-grade fields are NEVER touched by a probe: approxTroops,
 *    reverb, loot, lootObserved, mercenaries keep whatever a visit (or
 *    the abandonment pipeline) put there.
 *  - locally managed entries (the player's own sub-colonies: subClaim /
 *    setting_up / sub_colony) are left entirely alone.
 *  - the prober's own colony (excludeGameId) is never written — you
 *    don't discover yourself as a target.
 *  - invented seed entries for the probed world (mock-* ids) are
 *    DELETED: no fake target survives a real probe of its world.
 *
 * Returns the entries written/refreshed (the probe's discoveries).
 */
export function learnColoniesFromCensus(
  wm: WorldMapState,
  census: WorldCensus,
  now: number,
  excludeGameId?: string,
): KnownColony[] {
  // Sweep the seed's invented colonies for this world first.
  for (const [key, col] of Object.entries(wm.known)) {
    if (col.serverId === census.worldId && isMockColonyId(col.id)) {
      delete wm.known[key];
    }
  }
  const written: KnownColony[] = [];
  for (const c of census.colonies) {
    if (excludeGameId && c.gameId === excludeGameId) continue;
    const key = colonyKey(census.worldId, c.gameId);
    const existing = wm.known[key];
    if (existing && (existing.subClaim || existing.status === "sub_colony" || existing.status === "setting_up")) {
      continue; // locally managed — not the census's business
    }
    const entry: KnownColony = {
      ...existing,
      id: c.gameId,
      serverId: census.worldId,
      ownerName: c.colonyName,
      race: c.race,
      // A husk stays a husk: gleaned-empty is local truth the census
      // (which never sees loot) must not resurrect into "abandoned".
      status: existing?.status === "husk" ? "husk" : c.status,
      lastScouted: now,
      defenses: c.defenses,
      // A census from an older build may carry no level — then the
      // level stays whatever a previous probe reported (possibly
      // still unknown), never a fabricated number.
      defenseLevel: typeof c.defenseLevel === "number" ? c.defenseLevel : existing?.defenseLevel,
      // SKIN SHOW: the showcase refreshes like the other probe-grade
      // fields — a colony that takes its banner down must stop
      // flying it on other players' maps, so a reported absence
      // (undefined) REPLACES, never keeps, the older dress.
      showcase: c.showcase,
    };
    wm.known[key] = entry;
    written.push(entry);
  }
  return written;
}

/** Loot left after gleaners took their share (never negative). */
export function lootAfterTake(loot: ColonyLoot, taken: ColonyLoot): ColonyLoot {
  const sub = (a: number, b: number) => Math.max(0, a - b);
  return {
    supplies: sub(loot.supplies, taken.supplies),
    embers: sub(loot.embers, taken.embers),
    fuel: sub(loot.fuel, taken.fuel),
    battery: sub(loot.battery, taken.battery),
    medkit: sub(loot.medkit, taken.medkit),
    mechkit: sub(loot.mechkit, taken.mechkit),
    armorkit: sub(loot.armorkit, taken.armorkit),
    hazmat: sub(loot.hazmat, taken.hazmat),
    shots: sub(loot.shots, taken.shots),
  };
}

/** Total loot value (for "fully gleaned?" checks). */
export function lootTotal(loot: ColonyLoot): number {
  return (
    loot.supplies +
    loot.embers +
    loot.fuel +
    loot.battery +
    loot.medkit +
    loot.mechkit +
    loot.armorkit +
    loot.hazmat +
    loot.shots
  );
}

/** True when nothing lootable remains (colony is a husk). */
export function isHusk(loot: ColonyLoot, mercenaries: MercenaryBand | null): boolean {
  return lootTotal(loot) === 0 && mercenaries === null;
}

/** The gleaning take: what a working party loads from a husk's CURRENT
 *  truth into `room` units of free hold, in the loot ledger's own
 *  field order (supplies first — the colony's main store — then
 *  embers, fuel, and the kits). Deterministic: the same husk, the
 *  same room, the same take. What doesn't fit stays in the husk
 *  (lootAfterTake is the caller's decrement). Cargo-class salvage
 *  only — ColonyLoot carries no equipped modules or artifacts, so
 *  none can ever be gleaned (LOOT RULE). */
export function gleanTakeFor(truth: ColonyLoot, room: number): ColonyLoot {
  let left = Math.max(0, Math.floor(room));
  const take = (n: number) => {
    const t = Math.max(0, Math.min(Math.floor(n), left));
    left -= t;
    return t;
  };
  return {
    supplies: take(truth.supplies),
    embers: take(truth.embers),
    fuel: take(truth.fuel),
    battery: take(truth.battery),
    medkit: take(truth.medkit),
    mechkit: take(truth.mechkit),
    armorkit: take(truth.armorkit),
    hazmat: take(truth.hazmat),
    shots: take(truth.shots),
  };
}

/** True if the tech ID is the scout probe research. */
export function isScoutProbeTech(techId: string): boolean {
  return techId === SCOUT_TECH_ID;
}

// ---------------------------------------------------------------------------
// Gleaning expeditions (pure functions — design/abandoned-colonies-world-map.md §3)
// ---------------------------------------------------------------------------

/** Begin a gleaning expedition: validates the colony, creates the run. */
export function beginGleanRun(
  wm: WorldMapState,
  key: string,
  now: number,
): { ok: boolean; run?: GleanRun; error?: string } {
  const colony = wm.known[key];
  if (!colony) return { ok: false, error: "That colony isn't on your map — scout it first." };
  if (colony.status !== "abandoned") {
    return {
      ok: false,
      error: colony.status === "active"
        ? "That colony is still active — gleaning is for abandoned colonies only."
        : "That colony is a husk — nothing left to glean.",
    };
  }
  const loot = colony.loot ?? EMPTY_LOOT;
  const mercs = colony.mercenaries ?? null;
  if (isHusk(loot, mercs)) {
    colony.status = "husk";
    return { ok: false, error: "That colony is a husk — already fully gleaned." };
  }
  const existing = wm.gleanRuns.find(
    (r) => r.colonyId === colony.id && r.serverId === colony.serverId && r.status === "out"
  );
  if (existing) return { ok: false, error: "A gleaning expedition is already out to that colony." };
  
  const run: GleanRun = {
    id: `glean-${wm.seq}`,
    colonyId: colony.id,
    serverId: colony.serverId,
    startedAt: now,
    durationMs: GLEAN_DURATION_MS,
    status: "out",
  };
  wm.seq += 1;
  wm.gleanRuns.push(run);
  return { ok: true, run };
}

/** True when a gleaning expedition has completed its run. */
export function gleanReady(run: GleanRun, now: number): boolean {
  return run.status === "out" && now >= run.startedAt + run.durationMs;
}

/** Resolve a gleaning expedition: returns the loot taken (caller transfers it). */
export function resolveGleanRun(
  wm: WorldMapState,
  runId: string,
  now: number,
): { ok: boolean; lootTaken?: ColonyLoot; colony?: KnownColony; error?: string } {
  const run = wm.gleanRuns.find((r) => r.id === runId);
  if (!run) return { ok: false, error: "Gleaning expedition not found." };
  if (run.status !== "out") return { ok: false, error: "That expedition already returned." };
  if (!gleanReady(run, now)) return { ok: false, error: "The expedition is still out." };
  
  const key = colonyKey(run.serverId, run.colonyId);
  const colony = wm.known[key];
  if (!colony) return { ok: false, error: "The target colony vanished from your map." };
  
  // Take all remaining loot (v1: full take; convoy capacity limits come later)
  const loot = colony.loot ?? EMPTY_LOOT;
  const taken = { ...loot };
  
  // Update colony loot
  colony.loot = lootAfterTake(loot, taken);
  colony.lootObserved = { ...colony.loot };
  
  run.status = "complete";
  run.lootTaken = taken;
  
  // Check if now a husk
  const mercs = colony.mercenaries ?? null;
  if (isHusk(colony.loot, mercs)) {
    colony.status = "husk";
  }
  
  return { ok: true, lootTaken: taken, colony };
}

/** Scout probe research cost (codices) and duration. Tunable. */
export const SCOUT_TECH_CODICES = 10;
export const SCOUT_TECH_DURATION_MS = 60_000;

/* ── Jump ships (design/abandoned-colonies-world-map.md §10) ── */

/** Seven ship classes. Each race builds their own variant with a unique name.
 *  The seventh — the Tender — joined the line Nov 21 2026 (owner ruling,
 *  spec addendum): the logistics hull that works the fleet. */
export type ShipClass = "scout" | "frigate" | "bulwark" | "vanguard" | "fatcat" | "herald" | "tender";

export const SHIP_CLASSES: ShipClass[] = ["scout", "frigate", "bulwark", "vanguard", "fatcat", "herald", "tender"];

/** Race-specific ship names. Key: `${raceId}:${shipClass}`. */
export const SHIP_RACE_NAMES: Record<string, string> = {
  // Scout (name TBD at class level — race names stand alone)
  "grays:scout": "Gray Scout", "draconians:scout": "Ashen Eye", "watchers:scout": "Threshold Eye",
  "ashtar:scout": "Accord Scout", "anunnaki:scout": "Gilded Eye", "nephilim:scout": "Stone Eye",
  "unbound:scout": "Dawn Scout",
  // Frigate (name TBD at class level)
  "grays:frigate": "Gray Frigate", "draconians:frigate": "Ashen Claw", "watchers:frigate": "Seraph Wing",
  "ashtar:frigate": "Accord Wing", "anunnaki:frigate": "Gilded Claw", "nephilim:frigate": "Stone Fist",
  "unbound:frigate": "Dawn Wing",
  // Bulwark
  "grays:bulwark": "Warden Lattice", "draconians:bulwark": "Ashen Bulwark", "watchers:bulwark": "Threshold Bastion",
  "ashtar:bulwark": "Accord Aegis", "anunnaki:bulwark": "Gilded Rampart", "nephilim:bulwark": "Stoneshield",
  "unbound:bulwark": "Radiant Bulwark",
  // Vanguard
  "grays:vanguard": "Calculus Vanguard", "draconians:vanguard": "Ashen Vanguard", "watchers:vanguard": "Seraph Vanguard",
  "ashtar:vanguard": "Accord Vanguard", "anunnaki:vanguard": "Gilded Vanguard", "nephilim:vanguard": "Stone Vanguard",
  "unbound:vanguard": "Radiant Vanguard",
  // Fat Cat (Hans named the class)
  "grays:fatcat": "Ledger Hauler", "draconians:fatcat": "Hoard Drake", "watchers:fatcat": "Tithe Bearer",
  "ashtar:fatcat": "Compact Hauler", "anunnaki:fatcat": "Golden Belly", "nephilim:fatcat": "Mountain's Maw",
  "unbound:fatcat": "Cornucopia",
  // Herald
  "grays:herald": "Array Herald", "draconians:herald": "War-Drum", "watchers:herald": "Trumpet Herald",
  "ashtar:herald": "Concord Herald", "anunnaki:herald": "Royal Signal", "nephilim:herald": "Thunder Call",
  "unbound:herald": "Dawn Herald",
  // Tender (the seventh hull — logistics; she answers call-carrier / tow)
  "grays:tender": "Triage Array", "draconians:tender": "Ashen Tender", "watchers:tender": "Seraph Mercy",
  "ashtar:tender": "Accord Mercy", "anunnaki:tender": "Golden Mercy", "nephilim:tender": "Stone Bearer",
  "unbound:tender": "Dawn Mercy",
};

/** Get the race-specific name for a ship class. Falls back to class id. */
export function shipName(raceId: string, shipClass: ShipClass): string {
  return SHIP_RACE_NAMES[`${raceId}:${shipClass}`] ?? shipClass;
}

/** Ship art URL. Art sets: Draconians (v3, owner 2026-10-03 — Hans:
 *  scaly red hull, "make them look badass"), Annunaki (dark blue + gold
 *  hieroglyphic), Ashtar (light aqua ribbed), Watchers (white/gold
 *  celestial). Races without a set yet return null; callers render no
 *  image then. */
export function shipArtUrl(raceId: string, shipClass: ShipClass): string | null {
  // TENDER ART IS OWED for every race (ships-program wave 1, Nov 22 2026):
  // no tender portrait exists on disk yet, so the pattern paths below would
  // invent 404s. Null until the art lands — callers render no image then.
  // (Art debt named in SHIPS-PROGRAM-CHECKPOINT.md.)
  if (shipClass === "tender") return null;
  if (raceId === "draconians") return `/art/ships/${shipClass}-v3.webp`;
  if (raceId === "annunaki" || raceId === "ashtar" || raceId === "watchers")
    return `/art/ships/${raceId}-${shipClass}.webp`;
  return null;
}

/** Ship build time in ms (tunable). Hans: hours, not days. */
export const SHIP_BUILD_MS: Record<ShipClass, number> = {
  scout: 2 * 3600_000,      // 2 hours
  frigate: 4 * 3600_000,    // 4 hours
  bulwark: 8 * 3600_000,    // 8 hours
  vanguard: 6 * 3600_000,   // 6 hours (tunable — between frigate and bulwark)
  fatcat: 10 * 3600_000,   // 10 hours (big, heavy, slow to print)
  herald: 5 * 3600_000,    // 5 hours (complex systems, no weapons)
  tender: 5 * 3600_000,    // 5 hours (PENCIL — support systems, deep hold)
};

/** Ship build cost: supplies + race material + alloys (tunable). */
export interface ShipCost { supplies: number; raceMaterial: number; alloys: number; }
export const SHIP_COST: Record<ShipClass, ShipCost> = {
  scout: { supplies: 500, raceMaterial: 10, alloys: 0 },
  frigate: { supplies: 1000, raceMaterial: 20, alloys: 2 },
  bulwark: { supplies: 2000, raceMaterial: 40, alloys: 5 },
  vanguard: { supplies: 1500, raceMaterial: 30, alloys: 3 },
  fatcat: { supplies: 3000, raceMaterial: 50, alloys: 8 },
  herald: { supplies: 1200, raceMaterial: 25, alloys: 2 },
  // PENCIL (ships-program wave 1): between frigate and vanguard — the race
  // material line is KEPT (spec ruling: race material in hull costs stands).
  tender: { supplies: 1400, raceMaterial: 28, alloys: 3 },
};

/** True if the ship class requires alliance membership (all except scout). */
export function shipNeedsAlliance(shipClass: ShipClass): boolean {
  return shipClass !== "scout";
}

/** A built jump ship. */
export interface JumpShip {
  id: string;
  class: ShipClass;
  raceId: RaceId;
  /** Display name (race-specific). */
  name: string;
  /** "reserved" (owner 2026-10-04): held by a standby formation — not
   *  assignable to raids or other formations until released. */
  status: "building" | "ready" | "reserved" | "deployed" | "destroyed" | "stranded";
  /** When building completes (if status === "building"). */
  doneAt?: number;
  /** If stranded: beacon info (position only — no comms, §11). */
  beacon?: { serverId: string; at: number };
}

/** Stranded ship: beacon only, no comms. Rescue is a combat op (§11). */
export interface StrandedShip extends JumpShip {
  status: "stranded";
  beacon: { serverId: string; at: number };
}
