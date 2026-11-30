// ============================================================================
// THE TACTICAL GOGGLE + THE GOD'S EYE (owner, Nov 2 2026) — the optics
// layer of the ground fight. Pure model: no DOM, no audio. The view
// (components/GroundView.tsx) owns the toggle, the rail, the ring
// sweep and every pixel; this file owns the TRUTH the rail shows.
//
// THE OWNER'S DESIGN, as dictated:
//   • In hero mode on the ground, a TOGGLEABLE optic — "one goggle,
//     one retina". Toggling it on brings up a NEW RAIL holding
//     exactly FOUR seats (owner, Nov 2 2026): the Trebuchet, the
//     Thunder Turret, the Thresher (Rocket), and the GOD'S EYE.
//   • Every seat carries a COUNTDOWN CIRCLE sweeping down to ready
//     (the God's Eye's circle is its 90 s; the others are their real
//     roster cycle — TURRETS[kind].cycleS).
//   • The player SELECTS a turret, then CLICKS A TARGET in the world
//     through the optic: that turret fires its NEXT shot at that
//     target. Ready → it fires on the click. Still circling → the
//     shot is QUEUED and fires at the clicked target the moment the
//     circle completes. After the commanded shot, the seat's own
//     designation ends (the gun's AUTONOMOUS fire is a separate
//     layer with its own clocks — ground-turret-auto.ts, Nov 3
//     2026; this file owns only the commanded trigger).
//     One seat is selected at a time; the click IS the designation,
//     and designation exists only while the optics are on.
//   • THE GOD'S EYE is NOT a ground turret: an orbital satellite
//     defense system, a laser beam shot down from orbit. It fires
//     ONCE EVERY 90 SECONDS and is targeted ONLY through the optics —
//     no optics, no fire, ever. Under the same commanded-shot law as
//     every seat: select it, click a target, the strike lands there
//     (queued while its circle runs, like any other seat).
//
// THE FAMILIES (roster truth, war/beachheads.ts TURRETS):
//   • siege  — thunder-turret + trebuchet (sight "arcing", the siege guns).
//   • rocket — rocket-turret, the Thresher (the owner's own family for it).
//   • eye    — the God's Eye, orbital.
// THE RAIL IS FOUR (owner, Nov 2 2026 — overruling the first build,
// which also seated the energy family): "The rail only holds the
// four when the designator is in use. The plasma is a line-of-sight
// weapon, just like the Longeyes." The designator commands only the
// weapons that shoot PAST sight — lobbed, rocket, orbital. So:
//   • the PLASMA LANCE takes no seat: a line-of-sight weapon sees
//     and shoots for itself (its turret, its prey math and its LOS
//     law in ground-fight.ts are untouched — it simply is never
//     designated);
//   • the EMP and GRAVITON take no seat: radius weapons — an enemy
//     inside the radius is worked continuously, no aiming, no
//     trigger, no designation (their fields are untouched too).
//   The Chaingun (kinetic) and the Flak (a sky gun — prey 0 against
//   ground troops by the book's own law) were never on the rail.
//
// THE SUPPLY LAW binds here as it binds everywhere (ground-fight.ts's
// seam): a commanded shot passes fightTurretFire against the turret's
// OWN bunker's depot (a local ledger struck from bunkerDepot at entry
// — the ground fight is a live tactical layer and writes nothing back
// to the save, exactly like its hero damage). A depot that cannot pay
// the per-shot price (supply-runs TURRET_FEED_PER_SHOT) refuses the
// designation outright: no queue on a gun that cannot fire.
// ============================================================================
import {
  TURRETS,
  bunkerDepot,
  type Beachhead,
  type TurretKind,
} from "../war/beachheads";
import { createSupplyLedger, createTurretFeedBook, turretFeedPerShot } from "../supply-runs";
import { holderOf, type GroundScene } from "./ground-model";
import {
  fightTurretFire,
  godsEyeStrike,
  topUpFeedDepot,
  turretShoot,
  type FightState,
  type FightTurretSupply,
} from "./ground-fight";
import type { GroundBox } from "./ground-model";

// ---- the pencils ------------------------------------------------------------

/** The God's Eye cycle (owner, Nov 2 2026 — RULED, not a pencil):
 *  one strike every 90 seconds. */
export const GODS_EYE_CYCLE_S = 90;

/** The God's Eye's seat id — it stands on no ground and in no depot. */
export const GODS_EYE_SEAT_ID = "gods-eye";

// ---- the families -------------------------------------------------------------

export type OpticsFamily = "siege" | "rocket" | "eye";

/** Roster kind → its optics family. Absent = not on the rail. The
 *  rail holds exactly the four (owner, Nov 2 2026): the two siege
 *  guns, the Thresher, and — appended separately, standing on no
 *  ground — the God's Eye. Plasma (line-of-sight) and the EMP /
 *  Graviton (radius fields) take no seat and no designation. */
export const OPTICS_FAMILY_OF: Partial<Record<TurretKind, OpticsFamily>> = {
  "thunder-turret": "siege",
  trebuchet: "siege",
  "rocket-turret": "rocket",
};

/** The rail's standing-turret kinds, in rail order (siege, rocket);
 *  the Eye's seat is appended after these in createOpticsState. */
export const OPTICS_RAIL_KINDS: readonly TurretKind[] = [
  "thunder-turret",
  "trebuchet",
  "rocket-turret",
];

/** A kind the player can command a shot from: it carries a real gun
 *  with real power. Every kind that seats is commandable by
 *  construction now (the field pieces no longer seat at all); this
 *  stays as the roster-truth guard under the seat builder. */
export function isCommandableKind(kind: TurretKind): boolean {
  const spec = TURRETS[kind];
  return !!spec && spec.weapon && spec.power > 0;
}

// ---- state --------------------------------------------------------------------

export type OpticsSeatKind = TurretKind | "gods-eye";

export interface OpticsSeat {
  /** The scene box id (kit/fielded) — unique per standing turret.
   *  The God's Eye's seat carries GODS_EYE_SEAT_ID. */
  id: string;
  kind: OpticsSeatKind;
  family: OpticsFamily;
  /** Ground position (meters). The Eye's seat: 0,0 — never read
   *  (orbit has no ground position; range/line never apply to it). */
  x: number;
  z: number;
  /** The bunker whose depot feeds this gun. Null for the Eye. */
  bunkerId: string | null;
  commandable: boolean;
  /** Kit still on the build clock — it stands, but cannot fire. */
  building: boolean;
  /** TURRET DEATH (Nov 3 2026): this gun was wrecked in this fight
   *  — its seat is struck from the rail: not selectable, not
   *  commandable, its queued order dies with it. */
  wrecked?: boolean;
}

export interface QueuedShot {
  /** The designated member, when the click took a body (the shot
   *  tracks it while it lives; its last position is the point). */
  memberId: string | null;
  x: number;
  z: number;
}

export interface SeatCycle {
  /** Fight-clock second at which the seat is ready again. */
  readyAt: number;
  queued: QueuedShot | null;
}

export type OpticsEvent =
  | {
      type: "fired";
      seatId: string;
      kind: TurretKind;
      /** Muzzle (the turret) and impact (the designated point). */
      x1: number;
      z1: number;
      x2: number;
      z2: number;
      memberId: string | null;
      dmg: number;
    }
  | { type: "eye-fired"; x: number; z: number; dmg: number }
  | { type: "silent"; seatId: string; kind: TurretKind }
  | { type: "queued"; seatId: string }
  | { type: "refused"; seatId: string | null; reason: DesignateRefusal };

export type DesignateRefusal =
  | "optics-off"
  | "no-fight"
  | "no-selection"
  | "field-piece"
  | "building"
  | "wrecked"
  | "no-feed";

export interface OpticsState {
  on: boolean;
  /** The one selected seat — assignment exclusivity lives here. */
  selectedId: string | null;
  seats: OpticsSeat[];
  cycles: Map<string, SeatCycle>;
  /** Per-bunker feed ledgers (the Supply Law's local books). */
  supply: Map<string, FightTurretSupply>;
  events: OpticsEvent[];
  /** The last fight-clock second the view showed the model — the
   *  rail's rings read their sweep against it. */
  nowT: number;
}

/** Build the optics state for one ground entry: the player's OWN
 *  standing turrets of the rail kinds (emplaced kit on bunkers he
 *  holds + his fielded packs), each with its bunker's depot struck
 *  as a local feed ledger, plus the God's Eye's seat — always
 *  present, always last. Everything starts READY (these guns have
 *  fired nothing on this ground yet). */
/** The turret seats a scene carries, in rail order (WITHOUT the
 *  God's Eye — the caller appends it). The ONE derivation both the
 *  entry build and the mid-session sync read, so a turret that joins
 *  the scene late seats exactly as one that stood at entry. */
export function deriveOpticsSeats(
  scene: GroundScene,
  beachhead: Beachhead,
  viewerColonyId: string,
): OpticsSeat[] {
  const ownBunkers = new Set(
    beachhead.bunkers.filter((b) => holderOf(b, viewerColonyId) === "mine").map((b) => b.id),
  );
  const seats: OpticsSeat[] = [];
  for (const box of scene.boxes) {
    if (box.kind !== "turret" || !box.kitKind) continue;
    // TURRET DEATH: a wrecked gun seats nothing — it stands on the
    // ground as a ruin, and the rail reads its kind as unseated
    // (missingRailKinds carries the honest unavailable seat).
    if (box.wrecked) continue;
    const kind = box.kitKind as TurretKind;
    const family = OPTICS_FAMILY_OF[kind];
    if (!family) continue;
    // Emplaced kit is the bunker's holder's; a fielded pack is the
    // viewer's own record by construction. Enemy kit never seats.
    const own = box.id.startsWith("gp-") || (box.bunkerId ? ownBunkers.has(box.bunkerId) : false);
    if (!own) continue;
    seats.push({
      id: box.id,
      kind,
      family,
      x: box.cx,
      z: box.cz,
      bunkerId: box.bunkerId ?? null,
      commandable: isCommandableKind(kind),
      building: box.buildProgress !== undefined && box.buildProgress < 1,
    });
  }
  const familyRank: Record<OpticsFamily, number> = { siege: 0, rocket: 1, eye: 2 };
  const kindRank = new Map(OPTICS_RAIL_KINDS.map((k, i) => [k, i] as const));
  seats.sort(
    (a, b) =>
      familyRank[a.family] - familyRank[b.family] ||
      (kindRank.get(a.kind as TurretKind) ?? 99) - (kindRank.get(b.kind as TurretKind) ?? 99) ||
      a.x - b.x,
  );
  return seats;
}

function godsEyeSeat(): OpticsSeat {
  return {
    id: GODS_EYE_SEAT_ID,
    kind: "gods-eye",
    family: "eye",
    x: 0,
    z: 0,
    bunkerId: null,
    commandable: true,
    building: false,
  };
}

/** Strike a depot ledger for every commandable seat's bunker that
 *  does not carry one yet (the entry build and the sync share it, so
 *  a late-joining gun's feed is struck the same way). STAGING POSTS
 *  (Nov 14 2026): a seat whose feed key names no bunker on this
 *  beachhead may name a staging post instead — `extraFeed` carries
 *  feed key → the post's store, and the ledger strikes from the
 *  post's store exactly as a bunker's strikes from its depot (the
 *  Supply Law's one grain: a fight-local book, never written back). */
function strikeOpticsSupply(
  supply: Map<string, FightTurretSupply>,
  seats: OpticsSeat[],
  beachhead: Beachhead,
  extraFeed?: ReadonlyMap<string, number>,
): void {
  for (const s of seats) {
    if (!s.commandable || s.kind === "gods-eye" || !s.bunkerId) continue;
    const existing = supply.get(s.bunkerId);
    if (existing) {
      // Already struck: a hauled store stocked AFTER the strike tops
      // its ledger up by the growth (turret-fire, Nov 18 2026) — the
      // card's stock must reach the live fight in the same session.
      const storeNow = extraFeed?.get(s.bunkerId);
      if (storeNow !== undefined) topUpFeedDepot(existing, storeNow);
      continue;
    }
    const bunker = beachhead.bunkers.find((b) => b.id === s.bunkerId);
    const fromStore = extraFeed?.get(s.bunkerId);
    const struck = fromStore ?? (bunker ? bunkerDepot(bunker) : 0);
    supply.set(s.bunkerId, {
      ledger: createSupplyLedger(0, struck),
      book: createTurretFeedBook(),
      ...(fromStore !== undefined ? { feedStruck: fromStore } : {}),
    });
  }
}

export function createOpticsState(
  scene: GroundScene,
  beachhead: Beachhead,
  viewerColonyId: string,
  extraFeed?: ReadonlyMap<string, number>,
): OpticsState {
  const seats: OpticsSeat[] = [...deriveOpticsSeats(scene, beachhead, viewerColonyId), godsEyeSeat()];
  const cycles = new Map<string, SeatCycle>();
  for (const s of seats) {
    if (s.commandable) cycles.set(s.id, { readyAt: 0, queued: null });
  }
  const supply = new Map<string, FightTurretSupply>();
  strikeOpticsSupply(supply, seats, beachhead, extraFeed);
  return { on: false, selectedId: null, seats, cycles, supply, events: [], nowT: 0 };
}

/** MID-SESSION SEAT SYNC (Nov 14 2026 — the turret-deploy fix): the
 *  ground scene is built once per entry, but a pack turret fielded
 *  WHILE the player stands on the ground joins the scene late (the
 *  view's scene sync pushes its box in). The rail must learn of it
 *  in the same session: seats are re-derived from the scene and
 *  reconciled BY ID — a standing seat keeps its object (its cycle,
 *  its queued order, its wreck flag all survive), a new box gains a
 *  fresh READY seat with its bunker's ledger struck, a vanished box
 *  loses its seat (and the selection, if it pointed there). The
 *  God's Eye never moves. Returns true when anything changed. */
export function syncOpticsSeats(
  state: OpticsState,
  scene: GroundScene,
  beachhead: Beachhead,
  viewerColonyId: string,
  extraFeed?: ReadonlyMap<string, number>,
): boolean {
  const desired = deriveOpticsSeats(scene, beachhead, viewerColonyId);
  const existing = new Map(state.seats.map((s) => [s.id, s] as const));
  let changed = false;
  const seats: OpticsSeat[] = [];
  for (const d of desired) {
    const ex = existing.get(d.id);
    if (ex) {
      if (ex.building !== d.building) {
        ex.building = d.building;
        changed = true;
      }
      seats.push(ex);
    } else {
      seats.push(d);
      changed = true;
    }
  }
  seats.push(existing.get(GODS_EYE_SEAT_ID) ?? godsEyeSeat());
  const keep = new Set(seats.map((s) => s.id));
  for (const s of state.seats) {
    if (!keep.has(s.id)) changed = true;
  }
  for (const id of [...state.cycles.keys()]) {
    if (!keep.has(id)) state.cycles.delete(id);
  }
  for (const s of seats) {
    if (s.commandable && !state.cycles.has(s.id)) {
      state.cycles.set(s.id, { readyAt: 0, queued: null });
    }
  }
  strikeOpticsSupply(state.supply, seats, beachhead, extraFeed);
  if (state.selectedId && !keep.has(state.selectedId)) {
    state.selectedId = null;
    changed = true;
  }
  state.seats = seats;
  return changed;
}

/** The rail kinds with NO standing seat of the player's on this
 *  ground — the view renders each as a present-but-unavailable seat
 *  with its reason (the Click Law: never a dead press, never a
 *  missing chair where the player expects one). */
export function missingRailKinds(state: OpticsState): TurretKind[] {
  const present = new Set(state.seats.map((s) => s.kind));
  return OPTICS_RAIL_KINDS.filter((k) => !present.has(k));
}

export function opticsSeat(state: OpticsState, seatId: string): OpticsSeat | null {
  return state.seats.find((s) => s.id === seatId) ?? null;
}

/** The seat's full cycle, seconds (the Eye: its ruled 90). */
export function seatCycleS(seat: OpticsSeat): number {
  if (seat.kind === "gods-eye") return GODS_EYE_CYCLE_S;
  return TURRETS[seat.kind].cycleS;
}

/** Seconds until the seat is ready at fight-clock `t` (0 = ready). */
export function seatReadyIn(state: OpticsState, seat: OpticsSeat, t: number): number {
  const c = state.cycles.get(seat.id);
  if (!c) return 0;
  return Math.max(0, c.readyAt - t);
}

/** The ring's ready fraction at `t`: 0 just fired, 1 = ready. */
export function seatReadyFraction(state: OpticsState, seat: OpticsSeat, t: number): number {
  const cycle = seatCycleS(seat);
  if (cycle <= 0) return 1;
  const c = state.cycles.get(seat.id);
  if (!c) return 1;
  return Math.min(1, Math.max(0, 1 - (c.readyAt - t) / cycle));
}

/** Can this seat's depot pay its next shot right now? The Eye is not
 *  depot-fed (orbit's own house); field seats never fire. */
export function seatCanAfford(state: OpticsState, seat: OpticsSeat): boolean {
  if (seat.kind === "gods-eye") return true;
  if (!seat.commandable || !seat.bunkerId) return false;
  const s = state.supply.get(seat.bunkerId);
  if (!s) return false;
  return s.ledger.frontStockpile >= turretFeedPerShot(seat.kind);
}

/** Select the one seat that takes designations (null = none). The
 *  previous selection simply ends — one gun holds the eye at a time.
 *  A WRECKED seat (turret death) can never be selected. */
export function selectOpticsSeat(state: OpticsState, seatId: string | null): void {
  const seat = seatId ? opticsSeat(state, seatId) : null;
  state.selectedId = seat && !seat.wrecked ? seatId : null;
}

/** TURRET DEATH (Nov 3 2026): strike a seat whose gun was wrecked
 *  in this fight — it leaves the rail's working set: unselectable,
 *  its queued order dies with it, and designations refuse it. The
 *  view calls this on the fight's turret-down event. */
export function wreckOpticsSeat(state: OpticsState, seatId: string): void {
  const seat = opticsSeat(state, seatId);
  if (!seat) return;
  seat.wrecked = true;
  const cycle = state.cycles.get(seatId);
  if (cycle) cycle.queued = null;
  if (state.selectedId === seatId) state.selectedId = null;
}

/** A fresh fight on the same ground: every circle starts full and
 *  every queue dies with the fight that held it. */
export function resetOpticsCycles(state: OpticsState): void {
  for (const c of state.cycles.values()) {
    c.readyAt = 0;
    c.queued = null;
  }
}

export function drainOpticsEvents(state: OpticsState): OpticsEvent[] {
  const out = state.events;
  state.events = [];
  return out;
}

// ---- the commanded shot -------------------------------------------------------

function fireSeat(
  state: OpticsState,
  seat: OpticsSeat,
  fight: FightState,
  boxes: GroundBox[],
  shot: QueuedShot,
): void {
  const cycle = state.cycles.get(seat.id);
  if (!cycle) return;
  cycle.queued = null;
  if (seat.wrecked) return; // a ruin fires nothing — its order died with it
  const member =
    shot.memberId != null
      ? (fight.members.find((m) => m.id === shot.memberId && m.state !== "dead") ?? null)
      : null;
  const px = member ? member.x : shot.x;
  const pz = member ? member.z : shot.z;
  if (seat.kind === "gods-eye") {
    const dmg = godsEyeStrike(fight, px, pz);
    cycle.readyAt = fight.t + GODS_EYE_CYCLE_S;
    state.events.push({ type: "eye-fired", x: px, z: pz, dmg });
    return;
  }
  const kind = seat.kind;
  // THE SUPPLY LAW: the shot passes the feed gate of its own
  // bunker's depot, or it does not happen — a silent gun keeps its
  // circle (it never fired) and the command is spent.
  const gate = fightTurretFire(
    seat.bunkerId ? state.supply.get(seat.bunkerId) : undefined,
    seat.id,
    kind,
  );
  if (!gate.fired) {
    state.events.push({ type: "silent", seatId: seat.id, kind });
    return;
  }
  const dmg = turretShoot(fight, { x: seat.x, z: seat.z, kind, bunkerId: seat.bunkerId, id: seat.id }, member, px, pz, boxes);
  cycle.readyAt = fight.t + seatCycleS(seat);
  state.events.push({
    type: "fired",
    seatId: seat.id,
    kind,
    x1: seat.x,
    z1: seat.z,
    x2: px,
    z2: pz,
    memberId: member ? member.id : null,
    dmg,
  });
}

export type DesignateResult =
  | { status: "fired" }
  | { status: "queued" }
  | { status: "refused"; reason: DesignateRefusal };

/** THE BEARING READ (radar keystone, owner, Nov 8 2026): one seat's
 *  honest answer to "can you bear on a designated target right
 *  now?" — the SAME gates designate() walks, read WITHOUT firing:
 *  this is the data the target spoke wheel stands on. canBear
 *  counts a circling gun as bearing (its shot queues and fires
 *  when the circle completes, exactly as designate() treats it);
 *  readyNow separates "fires at once" from "queued". A seat that
 *  cannot bear names its reason in designate()'s own words — the
 *  Button Law: the spoke stands anyway and says what's missing. */
export interface SeatBearing {
  seatId: string;
  kind: OpticsSeatKind;
  canBear: boolean;
  readyNow: boolean;
  reason: DesignateRefusal | null;
}

export function seatBearing(state: OpticsState, fight: FightState, seat: OpticsSeat): SeatBearing {
  const base = { seatId: seat.id, kind: seat.kind };
  if (!state.on) return { ...base, canBear: false, readyNow: false, reason: "optics-off" };
  if (fight.phase !== "fighting") return { ...base, canBear: false, readyNow: false, reason: "no-fight" };
  if (seat.wrecked) return { ...base, canBear: false, readyNow: false, reason: "wrecked" };
  if (seat.building) return { ...base, canBear: false, readyNow: false, reason: "building" };
  if (!seat.commandable) return { ...base, canBear: false, readyNow: false, reason: "field-piece" };
  if (!seatCanAfford(state, seat)) return { ...base, canBear: false, readyNow: false, reason: "no-feed" };
  const cycle = state.cycles.get(seat.id);
  if (!cycle) return { ...base, canBear: false, readyNow: false, reason: "field-piece" };
  return { ...base, canBear: true, readyNow: fight.t >= cycle.readyAt, reason: null };
}

/** Every seat's bearing read at once — the wheel's whole rim in
 *  one call, in rail order. */
export function bearingWeapons(state: OpticsState, fight: FightState): SeatBearing[] {
  return state.seats.map((seat) => seatBearing(state, fight, seat));
}

/** A DESIGNATION made from the radar (owner, Nov 8 2026 — the
 *  keystone): the target a mark tap named, plus the bearing-
 *  weapons read taken at the same moment. THE TARGET SPOKE WHEEL
 *  (follow-on build) hangs off this record: tap a spoke → the
 *  seat's designate() with { memberId, x, z }. For an enemy-hero
 *  PRESENCE designation, memberId is null and presenceId carries
 *  the mark: presence is designated as a mark ONLY — weapons is
 *  empty BY LAW, because no gun may take a firing solution on an
 *  unrevealed hero (his position firms only by his own action). */
export interface RadarDesignation {
  /** The clicked entity, whatever class it is — a radar mark today,
   *  a field object when the spoke framework lands (THE SPOKE LAW,
   *  owner, Nov 8 2026: the wheel opens on EVERYTHING, and every
   *  wheel carries a comms spoke addressing the clicked entity).
   *  This record is the wheel's one read: identity + verb set. */
  entityKind: string;
  entityId: string;
  memberId: string | null;
  presenceId: string | null;
  x: number;
  z: number;
  weapons: SeatBearing[];
}

/** THE CLICK (owner's model): the selected seat takes this target as
 *  its next shot. Ready → fires now. Circling → queued, and
 *  stepOptics fires it at this target the moment the circle
 *  completes. A second click replaces the seat's standing order. */
export function designate(
  state: OpticsState,
  fight: FightState,
  boxes: GroundBox[],
  target: QueuedShot,
): DesignateResult {
  const refuse = (reason: DesignateRefusal): DesignateResult => {
    state.events.push({ type: "refused", seatId: state.selectedId, reason });
    return { status: "refused", reason };
  };
  if (!state.on) return refuse("optics-off");
  if (fight.phase !== "fighting") return refuse("no-fight");
  const seat = state.selectedId ? opticsSeat(state, state.selectedId) : null;
  if (!seat) return refuse("no-selection");
  if (seat.wrecked) return refuse("wrecked");
  if (seat.building) return refuse("building");
  if (!seat.commandable) return refuse("field-piece");
  if (!seatCanAfford(state, seat)) return refuse("no-feed");
  const cycle = state.cycles.get(seat.id);
  if (!cycle) return refuse("field-piece");
  state.nowT = fight.t;
  if (fight.t >= cycle.readyAt) {
    fireSeat(state, seat, fight, boxes, target);
    return { status: "fired" };
  }
  cycle.queued = { ...target };
  state.events.push({ type: "queued", seatId: seat.id });
  return { status: "queued" };
}

/** Advance the optics one frame: queued shots whose circle has
 *  completed fire at their designated targets (the shot tracks its
 *  body while the body lives). Ordinary time does nothing else to
 *  these guns — no designation, no fire (the Truth Law). */
export function stepOptics(state: OpticsState, fight: FightState, boxes: GroundBox[]): void {
  state.nowT = fight.t;
  if (fight.phase !== "fighting") return;
  // NO OPTICS, NO FIRE — the Eye's absolute law, read uniformly: a
  // queued order stands while the goggle is off (it is not spent),
  // and it executes on the first frame the optic is back on the eye.
  // Designation and execution both live behind the lens.
  if (!state.on) return;
  for (const seat of state.seats) {
    const cycle = state.cycles.get(seat.id);
    if (!cycle || !cycle.queued) continue;
    if (fight.t < cycle.readyAt) {
      // Track the designated body while it stands.
      if (cycle.queued.memberId != null) {
        const m = fight.members.find((x) => x.id === cycle.queued!.memberId && x.state !== "dead");
        if (m) {
          cycle.queued.x = m.x;
          cycle.queued.z = m.z;
        }
      }
      continue;
    }
    fireSeat(state, seat, fight, boxes, cycle.queued);
  }
}
