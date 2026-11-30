// Shared game types for Deepspace Engine MVP.

import type { Battle, BattleReport, WarReserve } from "./war/war-types";
import type { ArenaBout, ArenaChallenge } from "./war/arena";
import type { CasualtyRecord, MercenaryBand, TroopHome } from "./war/troops";
import type { ForwardBase } from "./war/forward-bases";
import type { PrologueBlock } from "./prologue/prologue-state";
import type { ForgeItem } from "./forge";
import type { TimeTokenLedgerEntry } from "./time-tokens";

export type RaceId =
  | "grays"
  | "nephilim"
  | "draconians"
  | "anunnaki"
  | "ashtar"
  | "watchers";

export type DomainId =
  | "weaponry"
  | "agriculture"
  | "economy"
  | "industry"
  | "logistics";

export interface Expedition {
  id: string;
  zoneId: string;
  label: string;
  assignedScientists: number;
  suppliesCost: number;
  startedAt: number; // epoch ms
  durationMs: number; // real-time duration
  // snapshot of the radiation risk locked in at launch (0 = no radiation risk).
  // Deep zones under-geared: 1-45; mild zones: 0. Used at resolve to roll loss.
  lossPct?: number;
  // resolved lazily when read
  status: "out" | "complete";
  completedAt?: number;
  // 0-1 protection index snapshotted at launch. The colony's guards & gear
  // (armor, medical, mechanics, hazmat, shots, numbers) that determine how a
  // wildcard surprise-encounter resolves at completion time. Never forecastable.
  protection?: number;
  // Silent track (V4): was the colony's corruption at absolute zero when this
  // team stepped out? Read at resolve for zeroCorruptionSurvivals. Optional so
  // old in-flight expeditions resolve cleanly (undefined = not pure).
  pureAtLaunch?: boolean;
  /** ESCORT (owner 2026-10-22): the exploration field's assigned hero,
   *  snapshotted at launch from the standing assignment — the run's
   *  experience seasons THAT hero's exploration line at resolve, even
   *  if the assignment changes while the team is out. Absent = the run
   *  seasons nobody. */
  heroId?: string;
  /** LIVING SITES (owner Oct 24 2026, design/living-sites.md): the
   *  site's richness at the moment this run launched — what the
   *  destination yield line quoted, and what resolve pays. Snapshotted
   *  so a run's terms are the terms it left under, even if the site
   *  thins (or retires) while the team is out. Absent (pre-build runs)
   *  resolves at neutral ×1. */
  richness?: number;
  /** LIVING SITES: this run's spend crossed its site's capacity to
   *  zero — it is THE finisher (exactly one per site, decided inside
   *  the world-sites transaction at launch). Resolve pays the
   *  guaranteed warplate prize and says so in the run's report line. */
  finisherPrize?: boolean;
  /** LIVING SITES: the destination's full definition, snapshotted at
   *  launch. Risen sites are generated ground — they exist in the
   *  world ecology, not the static catalog — so the run carries its
   *  own terms home. Absent for catalog sites (getZone resolves). */
  zoneDef?: Zone;
}

/** THE LANDING RECORD (Command Overview, Nov 23 2026): what one
 *  resolved expedition actually brought home, written by
 *  resolveExpedition at the run's single resolution point — the same
 *  numbers it credits, never a second reckoning. Before this record
 *  existed, a returning team simply vanished from every board and the
 *  only trace was one Chronicle line: the owner stood in his own
 *  colony unable to see what his team had brought him. The Command
 *  Overview's LANDED section reads these records. Capped (the writer
 *  keeps the newest EXPEDITION_LANDINGS_CAP); ships whole in
 *  publicState — the player's own haul, nothing secret. */
export interface ExpeditionLanding {
  /** The expedition's id (the run this landing settles). */
  id: string;
  /** The run's launch label (the name it left under). */
  label: string;
  /** The destination's name as the resolver read it ("" when the
   *  ground itself was lost — the label still names the run). */
  zoneName: string;
  /** When the run resolved (the expedition's completedAt). */
  landedAt: number;
  /** How the run ended, in the resolver's own branches:
   *  clean / bumped / mauled / lost (the wildcard ladder),
   *  radiation (a priced hit, no wildcard), lost-ground (the
   *  homecoming — no yields, the ground was in no record). */
  outcome: "clean" | "bumped" | "mauled" | "lost" | "radiation" | "lost-ground";
  /** The yields the resolver credited, field for field. Zero/absent
   *  lines are simply not rendered on the overview. */
  embers: number;
  suppliesScrap: number;
  chipset: boolean;
  plasma: number;
  warplate: number;
  relicDust: number;
  /** A whole raw relic rode home to the Vault. */
  relic: boolean;
  relicCore: number;
  codices: number;
  /** The territory material's race (+1), when the ground paid one. */
  materialRace?: RaceId;
  /** Mild-zone incidental salvage, when it dropped. */
  hazmat: number;
  shots: number;
  /** Scientists the run cost the colony. */
  sciLost: number;
  /** The run's destination id, stamped at resolution (Commit
   *  Supplies, Nov 24 2026): resolveExpedition consumes the run's own
   *  record, so the landing is the only place the run's shape
   *  survives — the Command Overview's Commit Supplies button reads
   *  the target from here. Absent on landings written before the
   *  stamp existed: those boxes carry no button (the record no
   *  longer remembers where the team went). */
  zoneId?: string;
  /** The force sent — scientists committed to the run, stamped at
   *  resolution beside sciLost: the attrition percentage's
   *  denominator (a read off this record, never a recompute), and
   *  the team size a Commit Supplies press fields again. Absent on
   *  pre-stamp landings (their attrition line shows the count
   *  without the percentage). */
  scientists?: number;
}

export interface StudyJob {
  id: string;
  kind: "ember" | "chipset";
  startedAt: number;
  durationMs: number;
  status: "studying" | "complete";
  /** LAB BATCH BURN (owner Nov 19 2026 — "Batch it: one study can burn up
   *  to 100 Embers"): how many Embers THIS study burns, chosen at start
   *  (the Lab tier's base burn … 100). The record carries its own burn so
   *  a reload mid-batch still completes for the full burn and yield.
   *  Absent on pre-batch saves: such a study completes at its tier burn,
   *  exactly as it always did. Chipset studies never carry it. */
  burn?: number;
}

export interface DomainLevel {
  weaponry: number;
  agriculture: number;
  economy: number;
  industry: number;
  logistics: number;
}

// The human layer. A Leader's specialty is her base boost — it maps to one
// domain line (economist → economy, horticulturist → agriculture, etc.).
export type Specialty = "tactician" | "horticulturist" | "economist" | "engineer" | "logistician";
// One-time Level-3 path choice (leader-xp.ts) — mutually exclusive per leader.
// Paths: Scholar / Marshal / Quartermaster. "Steward" is Kael's TITLE only
// (a generalist caretaker label), never a specialization. Purifier = the 4th
// path, deferred (lands with the corruption/Oracle layer).
export type Specialization = "scholar" | "marshal" | "quartermaster";

export interface Leader {
  id: string;
  name: string;
  /** Display title (V11 — the prologue's named Leaders carry owner-locked
   *  titles, e.g. Kael "the Steward"; optional so legacy saves stay valid). */
  title?: string;
  specialty: Specialty;
  attributes: { research: number; economy: number; combat: number; engineering: number };
  joinedAt: number;
  assignment: string | null; // techId currently researching, or null when free
  history: string[]; // breakthroughs, recoveries, wounds
  status: "active" | "wounded" | "lost";
  breakthroughs: number;
  codicesEarned: number; // Codices this leader has helped discover/bring home
  // ---- XP / leveling (earned through events; defaults for old saves) ----
  xp: number; // event-sourced running total (square-root curve, K=50, cap L10)
  unspentPoints: number; // 1 per level gained; allocated into ONE attribute
  xpPointsGranted: number; // total points ever granted (level-1, tracked so
  // allocation never double-grants and idle saves stay consistent)
  specialization: Specialization | null; // one-time L3 choice; null = pending
  // Rolling day-window for the +40 XP/day soft cap (key = UTC date, see xpDayKey).
  day: string;
  dayXp: number;
}

// An in-progress (or just-completed) research-tree project, run by an appointed
// Leader. Resolves lazily in advance() like studies.
export interface ResearchJob {
  id: string;
  techId: string;
  leaderId: string;
  startedAt: number;
  durationMs: number;
  status: "researching" | "complete";
  /** TIME TOKENS (owner 2026-09-27): milliseconds earned tokens have taken off
   *  this run. `durationMs` stays the job's BASE duration, so the floor
   *  (`MIN_TIMER_FRACTION` of base) is always readable and never drifts. */
  timeTokenMs?: number;
}

/** Colony-side armory (weapons-system §6): one family's built tier.
 *  tier 0 = not built; 1–4 = built at that tier. everBuilt latches the first
 *  build (deed + cosmetic gates read it). */
export interface ArmoryFamilyState {
  tier: 0 | 1 | 2 | 3 | 4;
  everBuilt?: boolean;
}

/** An in-progress weapon build/upgrade, resolved lazily in advance() exactly
 *  like expeditions (offline-safe, idempotent): when `now >= doneAt` the
 *  family rises to `targetTier` and the record is consumed. One active build
 *  per family — no queuing (real commitment, weapons-system §6). */
export interface ArmoryBuild {
  targetTier: 1 | 2 | 3 | 4;
  startedAt: number;
  doneAt: number;
  /** TIME TOKENS (owner 2026-09-27): milliseconds earned tokens have taken off
   *  this build. `doneAt`/`startedAt` never move — the record keeps the finish it
   *  was created for, and the EFFECTIVE finish is `doneAt - timeTokenMs`, so the
   *  floor (`MIN_TIMER_FRACTION` of `doneAt - startedAt`) is always readable. */
  timeTokenMs?: number;
  /** BUILDING TIERS (design/building-tiers.md §8): at Armory T4+, the
   *  family's NEXT upgrade queued behind this build — charged at queue
   *  time, started by resolveArmoryBuilds the moment this build lands. */
  queuedTargetTier?: 1 | 2 | 3 | 4;
}

// ------- Daily to-do + Oracle Devotion (V7, daily-devotion-spec) -------
//
// A rotating, opt-in daily list of 4 small objectives drawn TODAY from the live
// beta systems, each granting a small Scrip reward (earned-only — the FIRST LIVE
// SCRIP FAUCET) plus Oracle Devotion (a per-colony monotonic ledger that is the
// soil Oracle favor later grows in). See design/daily-devotion-spec.md + the
// pure module src/game/daily.ts (config, pool, generator, funnel, reconcile,
// claim, favor formula live there — this file only declares the state shape).
//
// Owner-ratified (2026-09-12): TD1 (4 items/day, ≤1 launch, ≤2 expedition-
// family, ≥1 non-expedition, purity ~every other day, unlock-gated pool),
// TD2 (+30 Scrip/+1 Devotion per item, +80/+3 bonus, daily max 200/7),
// TD5 (Devotion total + streak PUBLIC — favor internals/Oracle thresholds
// SERVER-ONLY; api.ts strips `events`/`rolledAt`/`lastStreakDay`/`banked`).
export interface DailyState {
  /** UTC day key (utcDayKey) this list was generated for; "" = never rolled
   *  (fresh/migrated saves — the first advance rolls a fresh list). */
  dayKey: string;
  /** The day's item ids (daily.ts DAILY_ITEM_POOL), deterministic per day. */
  list: string[];
  /** SERVER-ONLY: per-day dedupe set (raw event markers, e.g. "daily_list"
   *  season-pass firing). Client never receives this (api.ts strips it). */
  events: string[];
  /** Item ids completed TODAY by real engine events (auto: visit_cradle's
   *  free tick at rollover). Completions are public — not secrets. */
  completed: string[];
  /** Item ids already claimed today (rewards granted; reset each rollover). */
  claimed: string[];
  /** The day's +80/+3 list-completion bonus claimed? (reset each rollover). */
  bonusClaimed: boolean;
  /** When the current list was generated (server-side; stripped from client). */
  rolledAt: number;
  /** UTC-day key the streak was last evaluated at — exactly-once bookkeeping,
   *  the ONLY streak field (growUntouchedStreak precedent). Server-only. */
  lastStreakDay?: string;
  /** SERVER-ONLY · TD3 "banked forever": unclaimed completions of PAST days
   *  survive the rollover here (dayKey → their unclaimed items + bonus), so
   *  work done but never claimed loses nothing. Stripped from every public
   *  payload (api.ts) — the client only ever sees the day's own list state. */
  banked?: Record<string, { items: string[]; bonus: boolean }>;
}

/** A player's chosen face (owner 2026-10-14): a preset sigil, or their own
 *  uploaded photo (the image itself is `GameState.avatarUpload`; this is the
 *  reference). Structurally the war band's MemberAvatar, kept personal here
 *  so it never depends on alliance membership. */
export type PlayerAvatarChoice =
  | { kind: "preset"; key: string }
  | { kind: "upload"; id: string };

export interface GameState {
  version: number;
  /** LIVING SITES (owner Oct 24 2026): the world's site ecology as the
   *  client may see it — site lives + risen-site definitions. This is a
   *  READ-MODEL SNAPSHOT the server attaches fresh to every state
   *  response (api.ts); it is never persisted in a player's save
   *  (stripped at save time) and the engine never reads it — engine
   *  code receives ecology only through launchExpedition's explicit
   *  parameter. Absent = ecology unknown (treat every site as its
   *  catalog self, full and Sound). */
  siteEcology?: import("./living-sites").SiteEcologySnapshot;
  // ---- THE RE-TIME (owner-ratified 2026-09-26) --------------------------
  /** Expedition energy, in charges. Regenerated continuously at
   *  `engine.energyCapacity(state)` charges/day and spent per run, so a shallow
   *  rung cannot be farmed without limit. Lazy like every other clock: the
   *  engine has no timer of its own, `energyAt` is the stamp the pool was last
   *  topped up at (a queued `advance()` tops it up again). */
  energy?: number;
  energyAt?: number;
  /** One-shot migration stamp: absent = the save predates the ladder and its
   *  running timers must be re-based once (spec §7). Set by the pass itself so
   *  a second deploy can never double-rebase. */
  timerRebase?: number;
  /** One-shot stamp for the 2026-10-14 run-time rescale (distance bands in
   *  zones.ts): absent = expeditions still out carry ladder-based timers
   *  and are re-based once, proportionally, onto the distance bands. */
  timerRebaseRunTime?: number;
  /** The in-flight domain deployment — `deployProgram` runs on a timer now
   *  (the L10 cap without one leaves the re-time arithmetic open). Null/absent =
   *  nothing deploying. Completion is derived from `startedAt + durationMs`;
   *  the level itself only moves in the resolver, so an offline world advances
   *  it exactly once. */
  programDeploy?: { domain: DomainId; startedAt: number; durationMs: number; timeTokenMs?: number } | null;
  // Unique id of this game within its account's save (set at creation; the
  // account save maps gameId -> GameState). Legacy single-save files get "0".
  gameId?: string;
  createdAt: number;
  lastTick: number; // last time the engine advanced (epoch ms)
  playerName: string;
  /** Member avatar upload (owner 2026-10-11): downscaled data URL (≤256px),
   *  served on demand to alliance mates. The alliance member record carries
   *  only the reference. */
  avatarUpload?: string;
  /** The player's OWN avatar choice (owner 2026-10-14): set in Settings,
   *  never alliance-gated. The war band member record mirrors it while the
   *  player is in an alliance. Absent = the race-emblem default. */
  avatarChoice?: PlayerAvatarChoice;
  /** THE CLICK LAW (owner 2026-10-14): the most recent workshop craft
   *  eventIds this colony has APPLIED, newest last, capped — a retried or
   *  double-fired craft carrying an already-applied eventId is answered
   *  with the current state and crafts nothing, so one tap can never be
   *  charged twice even if it reaches the server twice. */
  recentCraftEvents?: string[];
  race: RaceId | null;
  raceLocked: boolean;

  resources: {
    embers: number;
    chipsets: number;
    supplies: number;
    // Radiation gear (crafted in the Workshop with Supplies):
    hazmat: number; // hazmat suits — let a team EXPLORE deep zones
    shots: number; // radiation support shots — attrition buffers
    alloys: number; // forged alloy-armed digging machines — let a team EXTRACT
    // Everyday logistics gear (Tier 0 — gates fielding any expedition):
    medkit: number; // medical kit — bandages, basic shots vs sickness
    mechkit: number; // basic mechanics kit — patch-up / basic vehicle repair
    armorkit: number; // armor/armature kit — crew + light vehicle protection
    // Tier 1 gear (outer/mild zones):
    skmech: number; // skilled mechanics — repair/maintain heavier machinery
    gas: number; // vehicle fuel — long-distance haul, consumed per run
    battery: number; // battery packs (electric) — quiet ops, consumed per run
    // Per-race territory materials (unique), gathered by raiding other races'
    // home regions. The forged alloy requires your OWN + 4 OTHER races' mats.
    mats: Record<RaceId, number>;
    // Condensed high-energy matter refined at the lab (25 embers → 1 plasma,
    // research-gated) and salvaged from deep chipset sites. The lifeblood of
    // high-tier weapons — rare, never cheap, earn-only (weapons-system §2).
    plasma: number;
    // THE FORGE's ingredient (owner 2026-09-26): torn off war wrecks, and only
    // the DEEP sites have it — a rare drop in the deeper Explorations. Earn-only
    // by construction: nothing purchasable can grant it (forge §earn-only).
    warplate: number;
  };

  scientists: number;
  totalScientists: number;

  // ---- BUILDING TIERS (design/building-tiers.md) ----
  // Per-house tier + the tier build rising on it, owned by
  // game/building-tiers.ts (ensureBuildingTiers seeds + sanitizes;
  // pre-tier saves read as T1 everywhere, the Cradle seeded from its
  // historical derivation so no colony ever drops). Optional for
  // migration. Alliance houses carry their tiers on the Alliance
  // record instead (war/alliances.ts).
  buildingTiers?: import("./building-tiers").BuildingTiersState;

  // Lab research: insight is the research currency generated by study.
  insight: number;
  // Cumulative knowledge — drives the colony's advancement tier.
  deployedDomains: DomainLevel;
  // Tracked unlock of "deployable AI programs" via study (count of unlocks).
  deployablePrograms: string[];

  // ---- Knowledge track: Codices + the research tree (owner 2026-09-01) ----
  // Codices are human knowledge — earned (recovery outcomes, deeds), NEVER looted.
  codices: number;
  totalCodicesEarned: number;
  // Researched tech ids (the research tree unlocks).
  techsResearched: string[];
  researchJobs: ResearchJob[];
  leaders: Leader[];
  deedsCompleted: string[];
  totalBreakthroughs: number;
  // ---- Orbital Watch (design/satellites.md) ----
  // Season identity the constellation rolls against (§0.4). Set at founding;
  // when the season system advances it, advance() re-rolls the sky.
  seasonId: string;
  // The constellation over this world: per-node satellite stages (0 dormant …
  // 3 full picture), rolled ~50% awake and re-randomized every season. Satellite
  // completions are tracked in `restored`, NOT techsResearched — the sky never
  // inflates research counts. Initialized/migrated by the engine; never null
  // after ensureSatellites runs in advance().
  satellites: {
    seasonId: string;
    stages: Record<string, 0 | 1 | 2 | 3>;
    restored: string[];
  };
  /** The map node this colony stands on (a covered rim/heart node). Raids
   *  head for the colony; satellites watch the node — this is the link the
   *  raid alarm checks. Assigned at founding, backfilled deterministically
   *  for older saves (satellites.colonyNodeId). */
  homeNodeId?: string;
  /** Live raid alarm (satellite klaxon, owner 2026-10-03). Set when a watched
   *  node's satellite spots an incoming raid; cleared on acknowledge or when
   *  the raid lands/resolves. The client renders the full-screen siren UI
   *  while this is non-null. */
  raidAlarm?: import("./raid-protocol").RaidAlarm | null;
  // ---- Leader XP day-cap ledger (shared colony-wide cap per UTC day) ----
  // dayKey -> XP already taken from the shared cap today, so back-to-back
  // research cannot grind past the daily budget. Persisted so offline runs
  // resolve against the SAME cap the online runs spent from.
  leaderXpCaps: Record<string, number>;

  // ---- Hero earn engine (heroes-design-brief §3; hero-earn.ts) ----
  // The earn side of the Heroes Hall: an append-only deed ledger (every
  // completion and every grant, with its evidence ref), the colony's
  // live-earned hero instances (separate from the prologue's sealed height
  // records — the Hall joins both), the hero-XP day-cap ledger (the
  // colony-wide half of hero-xp.ts's grantHeroXpTo discipline), the
  // monotonic deed-progress counters, and the per-battle idempotency
  // stamps for battle-driven grants. All optional + backfilled by
  // ensureHeroEarn so legacy saves load clean. Heroes remain EARNED,
  // never bought: no field here is writable by a purchase path.
  heroDeeds?: import("./heroes-data").HeroDeedRecord[];
  earnedHeroes?: import("./hero-xp").HeroUnit[];
  // ---- Field assignments = ESCORTS (owner 2026-10-22, game/escort.ts) ----
  // ONE system: a field's assigned hero IS that field's Escort. The
  // assignment is STICKY — it stays until the player manually changes it
  // (the game never rotates on its own) — and the field's work seasons
  // the assigned hero's escort line. "helm" is the battle helm (the
  // Escort who drives under AUTO); "exploration" rides the exploration
  // teams. Managed at the desk (Loadout page) or caught by the field's
  // first-entry pop-up. Optional + lazily read: absent = nobody assigned.
  escortAssignments?: Partial<Record<"helm" | "exploration" | "barracks" | "sanctuary" | "lab" | "beachhead", string | null>>;
  /** SHIP SKILLS — the piloting line (owner Nov 5 2026, the PILOT
   *  CLAUSE): per-hero pilot XP records (game/pilot-skills.ts).
   *  Optional + lazily read: absent = the hero has never flown and
   *  flies at the L1 baseline. */
  pilotSkills?: Record<string, import("./pilot-skills").PilotSkillRecord>;
  /** MECHANICAL SKILL — the wrench line (owner Nov 6 2026, the
   *  field-refit ruling): per-hero mech XP records
   *  (game/mech-skills.ts). Optional + lazily read: absent = the hero
   *  has never done field work. */
  mechSkills?: Record<string, import("./mech-skills").MechSkillRecord>;
  /** The GUNNER line (gunner-skills.ts, crew-lines build Nov 9
   *  2026): per-hero gunnery XP + level for the command ship's
   *  GUNNER station. Pays standing only in v1 — its XP comes from
   *  the ship-kill split (the pool doubles when pilot and gunner
   *  both stand manned; half lands here). */
  gunnerSkills?: Record<string, import("./gunner-skills").GunnerSkillRecord>;
  /** The LOGISTICS line (logistics-skills.ts, crew-lines build
   *  Nov 9 2026): per-hero logistics XP + level for the command
   *  ship's LOGISTICS OFFICER station. Its level bends paint
   *  duration/reach and jam duration through logisticsBendsOf —
   *  the one read every logistics effect consumes. */
  logisticsSkills?: Record<string, import("./logistics-skills").LogisticsSkillRecord>;
  /** TARGET PAINTS (target-paint.ts, crew-lines build Nov 9 2026):
   *  paints this colony's commander has laid — his turrets read
   *  them locally — plus any friendly paints delivered into this
   *  book. One standing paint per painter; expiry judged at read. */
  targetPaints?: import("./target-paint").PaintRecord[];
  /** SHIPBOARD PAINTS (ship-fire-control.ts, Nov 26 2026): the
   *  gunner's painted list for THIS colony's command ship — plural
   *  marks laid from the logistics rundown, standing between the
   *  Logistics and Gunner stations. Same PaintRecord shape and word
   *  as targetPaints; that book keeps its one-mark turret
   *  designation law, this one is the ship's own fire control. */
  shipPaints?: import("./target-paint").PaintRecord[];
  /** JAMS (ew.ts, crew-lines build Nov 9 2026): marks standing on
   *  heroes this colony fields — a jammed hero's presence readings
   *  degrade through applyJamToReading wherever this book is the
   *  rendering view's book. */
  jamMarks?: import("./ew").JamRecord[];
  /** VEHICLE LOADOUTS (owner Nov 6 2026; game/vehicle-loadouts.ts):
   *  the Doom Buggy's and the ship's fits — mount/guns, plating/hull,
   *  the rack, the seated people, presets, and the Appointed Keeper's
   *  asks + draw ledger. Optional + backfilled by ensureVehicleFits. */
  vehicleFits?: import("./vehicle-loadouts").VehicleLoadoutsState;
  /** VEHICLE PERSISTENCE (Nov 6 2026; game/vehicle-persistence.ts):
   *  where the colony's machines STAND — the buggy's and the ship's
   *  parked records (ground, position, heading; the ship's hull,
   *  ground mode, last pilot, banked air minutes), so a machine is
   *  where the player left it across sessions. Written by the ground
   *  view's sync through vehicleMachinesSyncFn (sanitized at the
   *  verb); absent/corrupt = machines spawn at the door park, as
   *  they always did. Ships whole in publicState (the player's own
   *  machines, the vehicleFits precedent). */
  vehicleMachines?: import("./vehicle-persistence").VehicleMachinesState;
  /** THE WORMHOLE'S POCKET (Nov 21 2026; game/wormhole.ts): the
   *  player's ship standing INSIDE the wormhole's pocket — her
   *  class, her stand in the pocket frame, and the hold she
   *  carries — written on the pass in through wormholePocketSyncFn
   *  (sanitized at the verb and at every read), cleared on the
   *  pass out. While it stands, the ship is in the pocket:
   *  working while the wormhole is open, MAROONED when she is
   *  dark. Absent = no ship of his is inside. The player's own
   *  record, the vehicleFits precedent. */
  wormholePocketShip?: import("./wormhole").PocketShipRecord | null;
  /** PRESENCE (owner Nov 8 2026, built Nov 9 2026; game/presence.ts):
   *  where the colony's AVATAR stands in the field — the stand (ground
   *  + pose), the server-stamped liveness/leave times the 1-minute
   *  ghost is judged from, and the poke inbox. Written by the ground
   *  view's stand sync, the heartbeat, the logout verb and other
   *  players' pokes — always through presence.ts's sanitizers.
   *  Optional + backfilled by ensurePresence; absent = the avatar is
   *  not in the field. Ships whole in publicState: the player's own
   *  record, the vehicleFits precedent — other colonies only ever see
   *  the Hall's presence-grade summary (presencePublicSummary). */
  presence?: import("./presence").PresenceState;
  /** WAYPOINTS (owner, Nov 9 2026; game/waypoints.ts): the player's
   *  own navigation marks, one book per ground id. Written by ONE
   *  sanitizing server verb (api.ts waypointsSyncFn); every read
   *  resolves through waypoints.ts's sanitizers, so a corrupt book
   *  degrades to clean marks and never fails a load. Ships whole in
   *  publicState — the player's own marks, the presence precedent.
   *  Optional: absent = no marks set anywhere yet. */
  waypoints?: import("./waypoints").WaypointState;
  /** SQUAD LIBRARY (Hans, Nov 24 2026; game/squad-library.ts): the
   *  player's own saved squads — built in the Formation Room, kept,
   *  duplicated, placed into formations. Written by ONE sanitizing
   *  server verb (api.ts squadLibrarySyncFn), the waypoints posture.
   *  Ships whole in publicState — the player's own keeping. Optional:
   *  absent = no squad saved yet. */
  squadLibrary?: import("./squad-library").SavedSquad[];
  /** STAGING POSTS (owner, Nov 14 2026; game/staging-post.ts): the
   *  player's own light footholds — a supply cache + waypoint +
   *  arrival anchor planted where he stands on any ground, foreign
   *  ground first of all. Written by the staging-post server verbs
   *  (api.ts stagingPost*Fn); every read resolves through
   *  staging-post.ts's sanitizers. Ships whole in publicState — the
   *  player's own posts, the waypoints precedent. Optional: absent =
   *  no post planted anywhere yet. */
  stagingPosts?: import("./staging-post").StagingPostState;
  /** SOLO FLIGHT (owner, Nov 13 2026; game/solo-flight.ts): the one
   *  personal cross-world crossing in flight — the man himself, his
   *  ship, no rally. Written by the solo-flight server verb, landed
   *  by engine.advance's settle; absent/null = he is not crossing.
   *  Ships whole in publicState — his own flight, the presence
   *  precedent. */
  soloFlight?: import("./solo-flight").SoloFlightRecord | null;
  /** MUSTER RALLY NOTICES (owner, Nov 11 2026; game/war/rally-muster.ts):
   *  plain one-line notices delivered into the member's own save when a
   *  rally ends around him (leader-closed, disbanded, kicked,
   *  auto-cancelled). Written only by the muster-notice fx applier;
   *  cleared by the member's own read. Ships whole in publicState — his
   *  own notices, the presence precedent. */
  rallyNotices?: import("./war/rally-muster").RallyNotice[];
  /** CRATES (Spy Research build, Hans Nov 8 2026; game/crates.ts):
   *  sealed containers the colony holds — packed cargo, combo-locked or
   *  open, sitting in stores or riding a vehicle rack. A crate holds
   *  anything that fits (resources, turret packs, medpacks). Optional +
   *  backfilled by ensureCrates. The death-spill (recovery build)
   *  mints ground crates into this same record. Ships whole in
   *  publicState — the player's own holdings, the vehicleFits
   *  precedent — except a lock's combo, which is never stored in the
   *  clear at all (crates.ts keeps only its hash). */
  crates?: import("./crates").Crate[];
  /** MODIFIER LINES (Hans's doctrine Nov 6 2026, built Nov 21 2026;
   *  game/modifiers.ts): the colony's modifier PARTS — physical items
   *  that carry a line each (or two, the rare piece). Loose parts sit
   *  in cargo (lootable); fitted parts ride their thing — a gun, a
   *  squad, a ship, a machine, an extractor — and are equipped, never
   *  lootable (the locked loot rule). Optional + backfilled by
   *  ensureModifiers; absent = the colony holds no parts. Ships whole
   *  in publicState — the player's own holdings, the crates precedent. */
  modifiers?: import("./modifiers").ModifierState;
  /** SALVAGE (owner, Nov 21 2026; game/salvage.ts): the ship's
   *  salvage hold (worked wrecks/fields, not yet home) and the
   *  gear locker at home (fittable recovered instances). Optional
   *  + backfilled by ensureSalvage; absent = nothing salvaged. */
  salvage?: import("./salvage").SalvageState;
  /** PRODUCTION LINE (wave 3, Nov 22 2026; game/production.ts): the
   *  colony's component stock + the line's job queue (refine →
   *  components → build → repair). Optional + backfilled by
   *  ensureProduction; absent = the line has never run. */
  production?: import("./production").ProductionState;
  /** RECOVERY (owner doctrine Nov 6–8 2026, built Nov 9 2026;
   *  game/recovery.ts): the carrier/tow transit in flight, the
   *  standing extraction for a fallen hero, and the snapshot of a
   *  buggy riding aboard the command ship. The death-spill itself
   *  mints into `crates` above (ground location). Optional +
   *  backfilled by ensureRecovery; absent = nothing is rolling.
   *  Ships whole in publicState — the player's own operations
   *  record, the vehicleFits precedent. */
  recovery?: import("./recovery").RecoveryState;
  /** THE OFFICER'S COURSE (owner, Nov 22 2026; game/officer-course.ts):
   *  the helm officer's working queue over the research prerequisite
   *  graph — a goal the player picked (or accepted from his
   *  suggestion) plus its chain, worked in order by the engine's
   *  driver. Server-true like every real record: it survives reload.
   *  Absent/null = no course laid in. */
  officerCourse?: import("./officer-course").OfficerCourse | null;
  /** THE PLAYER'S QUEUES (Hans, Nov 26 2026; game/queues.ts): the
   *  troop build line, the research stack, and the exploration line —
   *  each holding at most a rolling 24 hours of work, worked by the
   *  advance loop's drivers in engine.ts. Server-true like every real
   *  record: it survives reload. Absent/null = nothing lined up. */
  queues?: import("./queues").ColonyQueues | null;
  /** Fields whose first-entry assignment pop-up the player deferred —
   *  the pop-up does not nag twice; the field's surface keeps its own
   *  standing assign door. Work done while deferred seasons nobody. */
  escortAssignDeferred?: Partial<Record<"helm" | "exploration" | "barracks" | "sanctuary" | "lab" | "beachhead", boolean>>;
  // ---- THE DAILY DEBRIEF (owner 2026-10-22, game/debrief.ts) ----
  // One record per colony, rolled inside advance() beside the daily
  // devotion roll, on the game's own UTC day. Holds the day's window
  // state (dismissed / taken / snoozed / checked-off messages) and the
  // bunker baseline the logistics report diffs against. Ships whole
  // in publicState — the player's own UI truth. Optional for
  // migration: pre-debrief saves initialize via ensureDebrief.
  debrief?: import("./debrief").DebriefState;
  heroXpCaps?: Record<string, number>;
  heroDeedProgress?: import("./heroes-data").HeroDeedProgress;
  heroBattleGrants?: Record<string, true>;
  /** Idempotency stamps for non-battle war events folded via noteWarEvent. */
  heroEventIds?: Record<string, true>;

  // ---- Hidden Unbound revelation track (V4, entirely server-side) ----
  // Silent purity counters: incremented by player actions, NEVER sent to the
  // client (api.ts strips them from every payload). When silent thresholds
  // cross, a cryptic revelation research chain unlocks with no explanation.
  revelationCounters: {
    cleanRecoveries: number; // expeditions with ZERO radiation loss AND zero wildcard
    zeroCorruptionSurvivals: number; // clean recoveries launched while corruption sat at 0
    deepCleanLandings: number; // clean recoveries from the deep scientific sites (rad >= 60)
    codicesEarnedByDeeds: number; // Codices from deedsCompleted, NOT the expedition-clean stream
    maxDomainDepth: number; // max deployed-AI domain level ever reached
    untouchedDayStreak: number; // consecutive UTC days with ZERO corruption gain
    cleanStreak: number; // consecutive clean recoveries (resets on any tainted run)
    lastCorruptionDay?: string; // UTC-day key of the last corruption gain (streak bookkeeping)
    lastStreakDay?: string; // UTC-day key the untouched-day streak was last evaluated at
    oneTimeWildcardBiasUsed?: boolean; // rv2's one-shot benign-bias shield, consumed on use
  };
  revelations: string[]; // RESOLVED revelation ids (mirrors techsResearched; visibility is separate)
  revelationHunts: boolean; // Chorus hunts the pure: slower attention decay, hotter deep zones
  revelationFirstOpenAt?: number; // stage1 fired at this time: rv1 is visible (exactly-once Chronicle beat)
  // Owner amendment (2026-09-05): the world has acknowledged this colony ONCE
  // for its contribution (server-side only; contribution score crossing the
  // beta threshold). Required IN ADDITION to stage3 before rv3 opens. The
  // client never learns of this field — publicState (api.ts) strips it.
  acknowledgedOnce: boolean;
  // Owner order 2026-10-01: every colony starts out with 10,000 supplies
  // (new players were turtling on 60 and reading the early game as a money
  // trap). New colonies are born with it; pre-change saves get a one-time
  // top-up via ensureResources. Once granted, never again.
  startingSuppliesGranted?: boolean;
  // revelations[] ships as the VISIBLE set only (resolved + currently available
  // — exactly the glyphs the Lab may render). revelationsResolved ships the
  // resolved subset so the client can tell done from available. Raw counters,
  // the hunt flag, the choice, reward fields and the first-open timestamp
  // NEVER leave the server (see publicState in api.ts).
  revelationsResolved: string[];
  revelationAnswered?: boolean; // PUBLIC: true once the rv3 glimpse choice is recorded (hides the one-time modal)
  revelationChoice?: "sealed" | "open" | null; // rv3's one-per-game decision (null = pending)
  // ---- Revelation reward state (silent multipliers; defaults = no effect) ----
  revelationCorruptionGainMult?: number; // rv1: 0.85 purity discount on future corruption gains
  revelationDrainPerMin?: number; // rv1: +0.5/min passive corruption drain (additive to clearRate)
  revelationChorusMult?: number; // rv3 choice: 0.75 attention-gain preview of the anti-Chorus art

  expeditions: Expedition[];
  /** THE LANDING RECORDS (see ExpeditionLanding): what the most
   *  recent resolved runs brought home, newest last. Optional +
   *  lazily created by the resolver — pre-record saves simply have
   *  no landings to show until the next team comes home. */
  expeditionLandings?: ExpeditionLanding[];
  studies: StudyJob[];
  completedExpeditions: number;
  totalEmbersLooted: number;
  totalChipsetsLooted: number;

  corruption: number; // 0-100, high is bad
  chorusAttention: number; // 0-100, high = Chorus closes in

  // ---- Monetization (V5): currencies + entitlements (server-side seams) ----
  // Survey-only BY DESIGN (see design/monetization.md §7): the catalog, ledger,
  // entitlement hooks and payment-provider seam ship now; NO storefront exists
  // and NO real money moves. `storefrontEnabled` in MONETIZATION_CONFIG gates
  // every purchase path until the owner flips the switch. Nothing here can be
  // bought that touches power — the guardrails are asserted by tests.
  currency: CurrencyState; // Scrip (earned) + Votives (premium); ledger append-only
  entitlements: EntitlementsState; // owned cosmetics / packs / passes / vehicles / sigils
  battlePass: BattlePassState; // Season 0 "The Shattering" (PvE loop, 28 tiers)

  // ---- Colony-side Armory (V6, earn-only war hardware) ----
  // Built at the Cradle from expedition-gathered resources + refined plasma.
  // tier 0 = family not built; tiers 1–4 = built/upgraded. IN-FLIGHT builds
  // live in armoryBuilds and resolve lazily in advance() (offline-safe).
  armory: Record<string, ArmoryFamilyState>; // familyId (the 5 war roles) -> state
  armoryBuilds: Record<string, ArmoryBuild>; // familyId -> in-flight build (max 1)
  // ---- THE FORGE (owner 2026-09-26) ----
  // ONE roll, ONE item, never reproducible — no copies, no blueprint, no mass
  // production. `forgeItems` holds MATERIALIZED pieces (unique identity, owner,
  // location) so a refresh, a re-login or an offline advance can never reroll
  // one; `forgeRolls` maps a client request id to the item it produced, which
  // makes a double-submit a no-op instead of a second charge. Both ship to the
  // client unchanged (they are the player's own gear; nothing here is a secret).
  forgeItems: ForgeItem[]; // the racks — stored at the Cradle until deployed
  forgeRolls: Record<string, string>; // requestId -> item id (idempotent rolls)
  forgeSeq: number; // monotonic counter feeding each item's unique id
  forgeMelts: number; // melt-downs ever (the junk valve)
  // ---- HERO GEAR (design/hero-gear.md, owner 2026-10-17) ----
  // Signature armor + modifiers per hero (catalog: hero-gear.ts), forged
  // at the Forge from warplate/supplies/embers, worn on a hero's rack
  // (1 armor + 1 modifier; racks are NOT identity-locked — any hero may
  // wear any piece). Instances are MATERIALIZED like forge items: a
  // craft writes the complete piece in the same operation that consumes
  // the ingredients. All optional + backfilled by ensureHeroGear so
  // legacy saves load clean. Ships to the client whole (the player's
  // own gear — nothing secret), like forgeItems.
  heroGear?: import("./hero-gear").HeroGearItem[];
  // MODULES (design/modules-build.md): the commodity gear tier —
  // materialized instances on the racks, worn or stored. The field has
  // been read by engine/modules code since the system landed; it is
  // declared here so the Trading Post (and the typecheck guard) can see
  // it. Optional + backfilled by the modules system's own ensures.
  modules?: import("./modules").ModuleItem[];
  /** The modules system's own bookkeeping (same half-declared family,
   *  declared with it): the id sequence, the idempotent-craft map
   *  (requestId → module id), and the lifetime melt count. */
  moduleSeq?: number;
  moduleCrafts?: Record<string, string>;
  moduleMelts?: number;
  // RELICS (design/relic-forge.md + design/war-room-vault.md): the Vault's
  // whole holding — records, dust, the standing incubation. Backfilled
  // additively by relics.ensureRelics; ships to the client ONLY through
  // relicsPublicView (the hidden XP never rides a client view — api.ts).
  relics?: import("./relics").RelicsState;
  gearCrafts?: Record<string, string>; // requestId -> piece id (idempotent crafts)
  gearSeq?: number; // monotonic counter feeding each piece's unique id
  // ---- THE TRADING POST (game/market.ts; owner order Oct 27 2026) ----
  // medpacks: the field healing consumable stack (game/medpacks.ts) —
  // crafted from supplies, usable on wounded cohorts, tradable at the
  // Trading Post (market registry kind "medpack"), and sold at the store
  // (game/store-offers.ts). ONE canonical item id: "medpack".
  // marketSettled: ids of market deliveries/returns this colony has
  // already claimed (the settle sweep's idempotency record — a replayed
  // sweep is a no-op). marketEvents: recent market op eventIds (the
  // click-law discipline: a double-fired list/buy/cancel is answered,
  // never double-applied). Both optional + lazily created.
  medpacks?: number;
  /** The STRONG medpack stack (the 50% denomination, owner Oct 27 2026):
   *  same canonical item family, second strength — `medpacks` above is
   *  the standard (25%) stack. See game/medpacks.ts MEDPACK_STRENGTHS. */
  medpacksStrong?: number;
  /** THE FIELD PACK (game/ground/field-pack.ts; owner Nov 26 2026 —
   *  "the backpack is the player's hands"): the pack OF RECORD, the
   *  carried inventory that persists on the colony — supplies,
   *  goods, medpacks and module identities on the hero's back.
   *  Optional + lazily ensured (ensureFieldPack); the ground
   *  session's hero-pack is its session gun ledger, seeded from
   *  this record's supplies. Saved backpack presets snapshot THIS
   *  record (snapshotFieldPack). */
  fieldPack?: import("./ground/field-pack").FieldPack;
  /** BACKPACK PRESETS (owner 2026-11-26) — the preset family's pack
   *  book (ground/pack-kits.ts): the standing pack of record saved
   *  as named snapshots (snapshotFieldPack paper — counts + module
   *  ids, never the goods). On the ACCOUNT record beside fieldPack.
   *  Optional for migration: initialized by ensurePackKits. */
  packKits?: import("./ground/pack-kits").PackKitBook;
  marketSettled?: string[];
  marketEvents?: string[];
  // ---- REWARDS (game/rewards.ts; owner ruling Nov 5 2026) ----
  // unclaimedRewards: Ember rewards accrued by completing things,
  // waiting to be claimed AT the Trading Post (claiming is the only
  // payout path). lastCheckinDay: the UTC day key of the last daily
  // check-in accrual (exactly-once per day). rewardLog: the capped
  // paper trail awardReward appends to. All optional + lazily created.
  unclaimedRewards?: number;
  // unclaimedRewardCount: how many reward ACCRUALS are waiting inside
  // unclaimedRewards (the Trading Post nav badge's waiting count —
  // game/nav-badges.ts). Maintained at the one verb (awardReward
  // increments, claimRewards zeroes). Legacy saves carry no field:
  // waitingRewardCount (game/rewards.ts) reads them as 1 when a
  // balance waits, exact from their next accrual on.
  unclaimedRewardCount?: number;
  // battleRewardsPaid: the victory-reward exactly-once stamps
  // (game/battle-rewards.ts) — battle id → true once that resolved
  // battle has been scanned for its battle/arena reward, win or lose.
  battleRewardsPaid?: Record<string, true>;
  // afterActionReports / afterActionFiled: the AFTER-ACTION filing
  // cabinet (game/after-action.ts; GO THERE, Nov 14 2026) — every
  // resolved operation's filed report, kept by world on the World
  // desk's shelf, and the exactly-once stamps that filed them.
  afterActionReports?: import("./after-action").AfterActionReport[];
  afterActionFiled?: Record<string, true>;
  // chorusStrikes: the CHORUS STRIKE book (game/chorus-strike.ts) —
  // strikes the Chorus has filed against this colony: the force
  // snapshot, the warning record's id, the battle it stood up, and
  // the settled stamp. Optional + lazily ensured by its own module
  // in the timer scar discipline (a scarred record drops, never
  // throws on the read path).
  chorusStrikes?: import("./chorus-strike").ChorusStrike[];
  // pendingPushes: the PUSH OUTBOX (game/push-outbox.ts) — phone-push
  // payloads composed server-side by the strike hooks inside advance,
  // drained + sent by the api.ts handlers that own the account. Never
  // ships to the client (publicState strips it, like allianceFx).
  pendingPushes?: import("./push-outbox").PendingPush[];
  lastCheckinDay?: string;
  rewardLog?: import("./rewards").RewardEntry[];
  // totalCheckinDays / checkinStreakDays: the check-in's own lifetime
  // counters, stamped by rewards.accrueDailyCheckin at the same
  // exactly-once point that pays it (the milestone "Days in the Field"
  // ladder reads them). Legacy saves read as 0 until their next check-in.
  totalCheckinDays?: number;
  checkinStreakDays?: number;
  // ---- MILESTONE LADDERS (game/milestones.ts; owner Nov 6 2026) ----
  // claimed-rung stamps, EVENT counters for deeds with no lifetime
  // book, and the distinct visited-site set. All counts and stamps —
  // the Hall of Records publishes them (they ARE deeds); nothing here
  // is a store, a position, or a holding. Optional + lazily created.
  milestones?: import("./milestones").MilestoneState;
  // ---- FIRSTS (game/firsts.ts; owner Nov 9 2026) ----
  // firstId → the Ember amount that first paid (post-scale). The
  // exactly-once stamp for the small one-time deed rewards: a first
  // pays only when its id is absent here. Optional + lazily created.
  firstsPaid?: Record<string, number>;
  weaponsBuilt: number; // completed builds ever (war "might" surface — NOT the
  // contribution formula; the Unbound gate is untouched, see engine V6 note)

  // ---- Daily to-do + Oracle Devotion (V7) ----
  // The daily list (4 opt-in objectives/day, rotate on the UTC day-timer),
  // the monotonic Devotion ledger (accrued on CLAIM — the soil Oracle favor
  // later grows in), and the devotion streak (consecutive UTC days with ≥1
  // completed item from play — prestige-only, D6 Wheel-of-Years at 30 days).
  // Devotion + streak are PUBLIC per TD5; `daily` ships as a stripped view
  // (api.ts publicState); favor internals/thresholds never leave the server.
  daily: DailyState;
  devotion: number; // lifetime total, MONOTONIC (like totalCodicesEarned)
  devotionStreak: number; // consecutive UTC days with ≥1 completed item

  // ---- TIME TOKENS — the EARNED path (owner direction, 2026-09-27) ----
  // One 1-minute and one 5-minute token per Devotion reward claim, held here
  // until a player spends one on a single running timer (armory build, Lab
  // research, domain deploy — NEVER an exploration run: the ladder's timers ARE
  // its price). `timeTokens` is the player's own holding and ships to the client
  // (api.ts maps it through timeTokensPublicView); `timeTokenLedger` is the
  // server's append-only idempotency record (the grantCurrency discipline) and is
  // STRIPPED from every payload. Both are backfilled at zero by ensureTimeTokens.
  // NOTHING SELLS A TOKEN in this build: `storefrontEnabled` is false and the
  // sell-side ruling is unsigned. A token grants no resource, no strength, no
  // scored currency and no season tier.
  timeTokens?: Record<string, number>; // held counts, keyed by size id
  timeTokenLedger?: TimeTokenLedgerEntry[]; // append-only; server-only
  // THE TOKEN LOCK (owner ruling, Oct 24 2026): a player-set lock on the
  // speed-ups. While true, `applyTimeToken` refuses EVERY spend — chip,
  // comms rush, any caller of the one spend door — because the accident this
  // guards against is not one careless tap but repeated ones ("a dog stepping
  // on the button, tapping and tapping, burning his gold"). The lock is the
  // player's own setting, so it ships (api.ts publicState); grants still land
  // while locked — the lock governs spending, never earning. Backfilled false
  // by ensureTimeTokens; a legacy save is unlocked, exactly as it plays today.
  timeTokensLocked?: boolean;

  // ---- Real-time battle engine (V9, battle-side §15 — The Fall's engine) ----
  // Persistent battle entities (offline-safe, lazily resolved in advance())
  // and the append-only battle-report ledger (the §7 History Book's raw
  // material). Per-colony in v1 (the prologue is a solo story); the
  // world-level war ledger with every colony watching every front arrives
  // with war Phase 1 (battle-side §10.2). Engine internals per battle are
  // stripped by publicState via battlePublicView (api.ts).
  battles: Battle[];
  battleReports: BattleReport[];
  /** ARENA (arena-market.md Part I): challenges + recorded bouts. Ships in
   *  publicState (nothing secret — the ladder is public by design). */
  arenaChallenges?: ArenaChallenge[];
  arenaBouts?: ArenaBout[];
  /** The colony's deployable war reserve (B12/B11 server-verified seam) —
   *  supply-weighted troops + the §6 weekly energy pool + locked hero
   *  commitments + the co-op aid recognition ledger. Grows only from play;
   *  the prologue seeds the full-power state's numbers at Act I. The battle
   *  engine VALIDATES against it; the API handler (and prologue) deduct the
   *  recorded costs — never a purchasable path (battle-side §9/B4). */
  warReserve: WarReserve;
  /** THE MUSTER (design/muster-troops.md) — real troops, not ghost numbers.
   *  Optional for migration: pre-muster saves initialize empty on first
   *  advance (ensureTroops). `home` is the Cradle garrison + muster queues +
   *  hunger clock; `bands` are deserter mercenary bands in the wild on this
   *  server (hireable); `history` is the append-only casualty feed the
   *  memorial plaques read. Nothing here is secret — all three ride the
   *  public state to the client. */
  troops?: {
    home: TroopHome;
    bands: MercenaryBand[];
    history: CasualtyRecord[];
  };
  /** STORE OFFERS (game/store-offers.ts; owner 2026-10-12) — held extraction
   *  contracts + recovery expedites bought from the store, and the per-day
   *  record of claimed daily specials. Goods and contracts only: no hero, no
   *  leader and no troop is ever sold (owner doctrine). Optional for
   *  migration: initialized by ensureStoreOffers on first advance/purchase. */
  storeOffers?: import("./store-offers").StoreOffersState;
  /** FORWARD BASES (design/forward-base.md) — beachheads on foreign servers.
   *  Optional for migration: pre-beachhead saves initialize empty on first
   *  advance (ensureForwardBases). Keyed by foreign serverId — max one base
   *  per key, enforced by plantForwardBase. `serverBands` is the SHARED
   *  server-level mercenary pool: deserters from any starving base (or
   *  garrison) land in their server's list, hireable by anyone there —
   *  including the enemy. `lastJumpAt` gates the 24h jump cooldown. */
  forwardBases?: Record<string, ForwardBase>;
  serverBands?: Record<string, MercenaryBand[]>;
  lastJumpAt?: number | null;
  /** BEACHHEADS — PHASE 1 (design/beachhead.md, owner Oct 13 2026) — the
   *  wide-picture ground war: designed sectors of bunkers held by
   *  DEDICATED garrisons (presence = control), capture as conversion work
   *  on a provisional timer, ticking on advance() like battles do.
   *  Optional for migration: seeded by ensureBeachheads on first advance
   *  (phase 1: one 50-bunker first strip on the colony's own world,
   *  Chorus-held pickets + strongpoint, the rest standing empty). Ships
   *  whole in publicState — a beachhead is public ground truth: every
   *  player reads the same line (equal access, spec §1). */
  beachheads?: import("./war/beachheads").Beachhead[];
  /** THE HOME SECTION (owner Nov 3 2026; game/home-ground.ts) — the
   *  Cradle's OWN section-sized ground: a real Beachhead record (five
   *  held defense plots around the command center) in a DEDICATED field,
   *  never in `beachheads` above — the war advance, columns, raze and
   *  the season board-wipe iterate the war list and must never touch a
   *  player's home. Optional for migration: seeded by ensureHomeGround
   *  on first advance (additive, idempotent). */
  homeGround?: import("./war/beachheads").Beachhead;
  /** FORWARD BASES ON THE BEACHHEAD (game/forward-base.ts; Hans Oct 26
   *  2026) — the player's own physical bases along the beachhead's
   *  borders: real footprints, plural. Each carries a door, a held
   *  radius, a DEPOT the supply ships feed, and troops built + staged
   *  on-world. NOT the cross-server `forwardBases` above — different
   *  system, different doctrine. Optional for migration: initialized
   *  empty by ensureForwardBaseSites on first advance/action. */
  forwardBaseSites?: import("./forward-base").ForwardBaseSite[];
  /** TURRET PACKS (Wave 2, Hans Oct 26 2026): packs built in the Armory,
   *  packs building, and player turrets fielded by deploying a pack.
   *  Absent on pre-wave saves; the engine backfills it empty. The baked
   *  bunker pedestals (Bunker.emplaced) are NOT player turrets and are
   *  never counted here. */
  turretPacks?: import("./turret-packs").TurretPackState;
  /** DEFENSE SYSTEMS research level (Wave 2 workstream 5 owns the line;
   *  read ONLY through turret-packs' defenseSystemsLevelOf adapter). */
  defenseSystemsLevel?: number;
  /** SITE SECTIONS (owner Oct 27 2026): the RUINS this colony has come
   *  home to — sections whose guns went down (retired ground in v1;
   *  "overrun" is reserved for the live relief race). A visible
   *  aftermath the owner arrives at, never a silent deletion. */
  sectionRuins?: import("./site-sections").SectionRuin[];
  /** THE SITE BUILD (Nov 7 2026): what this colony has built and
   *  banked ON resource sites' ground, keyed by zoneId — extractors,
   *  the site pool, the dropped garrison (game/site-works.ts).
   *  Absent on pre-build saves; verbs backfill per site on first
   *  touch. */
  siteWorks?: Record<string, import("./site-works").SiteWorks>;
  /** THE SITE BUILD: the colony's ONE in-person site visit, open
   *  while the hero stands on a site's ground. Null/absent = home. */
  siteVisit?: import("./site-works").SiteVisit | null;
  /** WORLD MAP & ABANDONED COLONIES (design/abandoned-colonies-world-map.md) —
   *  scout probes, known colonies, gleaning runs. Optional for migration:
   *  pre-worldmap saves initialize via emptyWorldMap on first advance. */
  worldMap?: import("./worldmap").WorldMapState;
  /** FORMATIONS (owner 2026-10-04) — raid loadouts, exploration loadouts,
   *  response teams. Pre-built battle groups ready to roll: ships reserved,
   *  troops loaded, supplies staged, hero leader assigned. Optional for
   *  migration: initialized by ensureFormations on first advance. */
  formations?: import("./formations").FormationsState;
  /** WAR ROOM (owner 2026-10-06) — the commander's formation library:
   *  locked-down battle-playbook formations (play + slot loadouts), the only
   *  formations selectable on deploy. Optional for migration: initialized
   *  by ensureWarRoom on first write. */
  warRoom?: import("./war/playbook").WarRoomState;
  /** STANDING SQUADS (owner 2026-10-22) — the five buses' custom names
   *  and Barracks-assigned compositions (war/squads.ts). Optional for
   *  migration: initialized by ensureSquads on first advance. Troops
   *  are board — the book resets with the season like the roster it
   *  assigns from. */
  squads?: import("./war/squads").SquadBook;
  /** SQUAD PRESETS (owner 2026-11-26) — the preset family's squad
   *  book (war/squad-presets.ts): standing squads saved WITH their
   *  modules (picks + the part's lines on paper, never the part).
   *  Optional for migration: initialized by ensureSquadPresets. */
  squadPresets?: import("./war/squad-presets").SquadPresetBook;
  /** BUNKER PRESETS (owner 2026-11-26) — the preset family's bunker
   *  book (war/bunker-presets.ts): a bunker's turret setup saved as
   *  an ordered kind list. On the ACCOUNT record, never on the
   *  beachhead — contested ground changes hands, the book doesn't.
   *  Optional for migration: initialized by ensureBunkerPresets. */
  bunkerPresets?: import("./war/bunker-presets").BunkerPresetBook;
  /** THE REINFORCEMENT BIN (owner Nov 26 2026) — the held pool of
   *  squads earmarked as battle reinforcements, the finished-troop
   *  routing default, and the muster waypoint (war/reinforcement-
   *  bin.ts). Optional for migration: initialized by
   *  ensureReinforcementBin on first advance. */
  reinforcementBin?: import("./war/reinforcement-bin").ReinforcementBin;
  /** BATTLE / LOSS COMPENSATION (owner Nov 26 2026) — the package book
   *  + daily-cap ledger for war/compensation.ts's three-door judge.
   *  Optional for migration: initialized by ensureCompensation. */
  compensation?: import("./war/compensation").CompensationState;
  /** THE BARRACKS HERO (owner revision 2026-10-22) — the hero
   *  assigned to the Barracks: the military training arm, with
   *  per-hero locked-in training experience (war/barracks-hero.ts).
   *  Replaces the thrown-out standalone instructor system; a stored
   *  `instructors` key from that build is inert residue — nothing
   *  reads it. Optional for migration: initialized by
   *  ensureBarracksHero on first advance. */
  barracksHero?: import("./war/barracks-hero").BarracksHeroState;
  /** THE SAMITRA SANCTUARY (owner 2026-10-22) — the game's hospital:
   *  its keeper post, its own four-line research tree, and the heal
   *  jobs under its roof (war/sanctuary.ts). Optional for migration:
   *  initialized by ensureSanctuary on first advance. */
  sanctuary?: import("./war/sanctuary").SanctuaryState;
  /** ALLIANCES + RALLIES (design/alliances.md) — the war band. Server-shaped   *  records (keyed by id, members by colonyId) so a future multiplayer
   *  server migration is mechanical. Soul-level: membership PERSISTS across
   *  seasons — no reset path touches this store (alliances.md §9).
   *  Initialized by ensureAlliances/ensureRallies on first advance. */
  alliances?: Record<string, import("./war/alliances").Alliance>;
  /** DIPLOMACY (owner Nov 8 2026, built Nov 9 2026) — the stance book:
   *  per-world NEUTRAL / ALIGNED / ENEMY toward other colonies, plus
   *  the appointed diplomat hero. Server-held truth: written only
   *  through the diplomacy verb (game/diplomacy.ts). Optional for
   *  migration: old saves get an empty book via ensureDiplomacy. */
  diplomacy?: import("./diplomacy").DiplomacyState;
  rallies?: Record<string, import("./war/rallies").Rally>;
  reinforcements?: import("./war/alliances").Reinforcement[];
  /** Guest mirrors: foreign troops stationed AT this colony (their bodies
   *  live on the sender's save; this is the host's shadow copy). */
  guestMirrors?: import("./war/alliances").GuestMirror[];
  /** Outbound cross-account effect queue — drained by alliance-transact. */
  allianceFx?: import("./war/alliances").AllianceFx[];
  /** Idempotency ledger for applied effects (dedupe key → applied at). */
  allianceFxDone?: Record<string, number>;
  /** Help-tick daily budget (server day key + spent count). */
  helpDay?: string;
  helpUsed?: number;
  /** Help ledger: ticks this colony gave; who helped this colony this week. */
  helpLedger?: import("./war/alliances").HelpTick[];
  helpReceived?: import("./war/alliances").HelpTick[];
  /** MAILBOX (owner 2026-10-03) — the in-game inbox. Alerts, announcements,
   *  alliance activity, patch notes. Optional for migration: old saves get
   *  an empty box on first access via ensureMailbox. */
  mailbox?: import("./mailbox").MailMessage[];
  // ---- Prologue state spine (V11, opening-prologue-spec §4–§8 — The Fall) ----
  // The per-colony ledger for the voiced opening: stage, sealed height
  // records, the final stand, the History Book + ash echoes. The player's own
  // story — ships whole in publicState (api.ts). ensurePrologue (V11)
  // backfills pre-V11 saves additively (stage "rebuilt", completed false).
  prologue: PrologueBlock;
  log: string[];
}

// ------- Monetization state (monetization.ts owns the rules) -------

export type CurrencyId = "scrip" | "votives";
export type CurrencyLedgerKind = "earn" | "spend" | "grant" | "purchase";

/** Append-only ledger entry (spec §1.4): eventId-keyed so every grant/spend is
 *  idempotent — a retried purchase can never double-credit. Server truth only;
 *  the client renders balances, never the ledger itself. */
export interface CurrencyLedgerEntry {
  eventId: string;
  kind: CurrencyLedgerKind;
  currency: CurrencyId;
  amount: number; // signed: + earned/granted/purchased, − spent
  reason: string;
  ts: number;
}

export interface CurrencyState {
  scrip: number; // earned currency (Cradle Scrip)
  votives: number; // premium currency (Votives)
  ledger: CurrencyLedgerEntry[];
}

export type CosmeticSlot =
  | "cradleFacade"
  | "banner"
  | "vehicleTrim"
  | "shrineMotif"
  | "leaderGarb"
  | "sigilFrame"
  | "palette";

/** Owned items. All grant paths are idempotent: cosmetics/packs/passes/vehicles
 *  are membership sets, and `consumed` records every eventId/purchaseId already
 *  processed so retries can never double-grant. */
export interface EntitlementsState {
  cosmetics: string[]; // owned cosmetic item ids (equippable via `equips`)
  packs: string[]; // claimed head-start pack ids
  passes: string[]; // owned premium season-pass ids (never expire — §4.1)
  vehicles: string[]; // vehicle grants (Long-Haul Cart etc.; model arrives later)
  conveniences: string[]; // preset slots / palettes / display stands
  sigils: number; // Season Sigils (deed-currency balance — Deed Exchange later)
  scripFromPacks: number; // lifetime Scrip granted by packs (hard cap §3.3)
  consumed: string[]; // processed eventIds / purchaseIds (idempotency set)
  equips: Partial<Record<CosmeticSlot, string>>; // equipped cosmetic per slot
}

/** Battle-pass state machine (spec §7.5). Rolling day/week windows behave like
 *  the Leader-XP day cap: a stale window simply reads as "nothing today". */
export interface BattlePassState {
  seasonId: string;
  xp: number; // Season XP from play (server-verified; objectives grant on completion)
  premium: boolean; // premium track purchased (Votives / payment-provider pass)
  claimed: string[]; // claimed reward keys: `${tier}-free` | `${tier}-premium`
  day: string; // UTC day-key the daily objectives currently roll against
  dayObjectives: string[]; // daily objective ids completed today (each grants XP once)
  week: string; // UTC week-key the weekly counters roll against
  weekCounts: Record<string, number>; // objective id -> progress toward its target
  weekCompleted: string[]; // weekly objective ids completed this week
}

export interface Zone {
  id: string;
  name: string;
  owner: RaceId | "shared" | "special";
  risk: number; // 0-100 base danger
  radiationLevel: number; // 0-100; DEEP=35 threshold needs gear + risk pop-up
  range: number; // 0-100 how far the site sits (long-haul fuel/gas need — discovery)
  quiet: number; // 0-100 how silent you must be near the Chorus (battery need — discovery)
  baseDurationMs: number;
  emberYield: number; // base ember range midpoint
  chipsetChance: number; // 0-1
  corruptionRisk: number; // 0-1 chance
  chorusRisk: number; // 0-1 chance
  flavor: string;
}

export interface Race {
  id: RaceId;
  name: string;
  title: string;
  blurb: string;
  lore: string;
  homeRegion: string;
  flavorQuote: string;
  attributes: { label: string; kind: "strength" | "weakness" | "cost" | "future" }[];
  // gameplay modifiers affecting the MVP loop (multiplicative / additive)
  mods: {
    studySpeed: number; // multiplier on study duration (lower = faster)
    emberGain: number; // multiplier on embers looted
    chipsetChance: number; // multiplier on chipset chance
    suppliesEfficiency: number; // multiplier on supplies used (lower = cheaper)
    corruptionResist: number; // multiplier applied to corruption gains (lower = more resistant)
    chorusResist: number; // multiplier applied to chorus attention (lower = more resistant)
    yieldSupply: number; // supplies earned from agriculture/economy (number per minute baseline)
  };
  accent: string; // canon fill/tint hex (spec A.3) — append "22"/"55" for alpha fills
  accentText: string; // accent text color, ≥4.5:1 on surf-3 (spec A.3 text column)
}

// ------- Beta feedback channel (First Run) -------
export type FeedbackCategory = "bug" | "flow_issue" | "feature_suggestion";
export type FeedbackSeverity = "low" | "medium" | "high" | "critical";
export type FeedbackStatus = "new" | "read" | "triaged" | "done";
export interface FeedbackRecord {
  id: string;
  accountId: string;
  createdAt: number;
  category: FeedbackCategory;
  title: string;
  description: string;
  playerName?: string;
  severity?: FeedbackSeverity;
  status: FeedbackStatus;
}
