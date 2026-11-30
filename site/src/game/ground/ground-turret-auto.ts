// ============================================================================
// GROUND TURRET AUTO-FIRE — THE GUNS SHOOT FOR THEMSELVES (owner,
// Nov 3 2026). The gap this closes: in the ground view the player's
// emplaced turrets stood as cutouts on pedestals and NEVER fired —
// the only fire they had was the goggle's commanded shot (ground-
// optics.ts), one click at a time, while the Chorus pummeled the
// hero in front of his own silent guns. Now the guns standing on
// the hero's ground engage the fight on their own clocks, by their
// designations:
//
//   • THE SET — the same standing turrets the optics seats read
//     (scene boxes: emplaced kit on bunkers the viewer holds + his
//     fielded packs), widened from the rail's four to every kind
//     that carries a real gun against ground troops (roster truth:
//     weapon && power > 0 && a prey share against some ground
//     kind — the Chaingun, Plasma Lance, Thunder, Thresher and
//     Trebuchet. The Flak's prey against ground troops is 0 by the
//     book's own law; the EMP / Gravitron are fields, not shots;
//     the service pieces carry no gun. God's Eye is orbital — NOT
//     a ground turret, excluded by name.)
//   • THE SHOT — ground-fight.ts's own turretShoot: the roster's
//     rangeM, the designated damage (Thunder 100 · Trebuchet 75 ·
//     Thresher 15 × 4), the prey pencil for the rest, direct fire
//     bound by line of sight from the gun, arcing fire splashing
//     on the locked falloff. No second judge: the commanded path
//     and this path resolve through the same function.
//   • THE RATE — the roster's cycleS, the ONE place the rate lives
//     (Trebuchet 60 s · Thunder 52 s · Thresher 45 s · Plasma 4 s).
//     The Chaingun's cycleS is 0 (continuous): its cadence is the
//     exchange tick, exactly as supply-runs' TURRET_CADENCE_PER_SEC
//     prices it (one firing event per tick).
//   • SPORADIC FIRE — no shared clock: each gun's first shot waits
//     a hashed fraction of its own cycle, and every cycle after is
//     jittered per gun per shot (hash-seeded, deterministic). Guns
//     never volley in unison from this layer; the one synchronized
//     moment in the ground fight stays what it was — a commanded
//     Thresher salvo is ONE event by designation (its 4 rockets
//     price as one splash in turretShoot).
//   • THE SUPPLY LAW — every shot passes ground-fight.ts's
//     fightTurretFire gate against its OWN bunker's depot (the
//     per-bunker ledger the optics layer strikes from bunkerDepot
//     at entry — shared here, so a commanded shot and an auto shot
//     draw from ONE book and can never double-spend the fiction).
//     A depot that cannot pay: the gun stands silent, says so ONCE,
//     and stays silent — no free fire, no retry spam.
//   • TARGETS — the judge's own picker (ground-fight.ts's
//     pickTurretTarget): ONE closest-thing judgement across the
//     fight's members AND its vehicle entities (owner, Nov 12
//     2026: "turrets target the closest thing to them"), inside
//     the gun's band — roster range out, the DEAD ZONE in (a
//     lobbed gun is never aimed at a target standing under its
//     arc). A painted target still outranks the read. The stance
//     gates live in the picker: aligned and neutral machines are
//     never engaged, wrecks never re-targeted.
//   • FLAK — THE SKY PASS (owner, Nov 12 2026): the one exception
//     to the line below. The auto set fields EVERY flak gun
//     standing in the fight, on whichever side — the sky has two
//     sides, and the hero's ship flies in it. A flak gun fires
//     ONLY at an aloft opposing ship, on the judge's flak law
//     (ground-fight.ts: 25 a burst, one burst per 3 s, no ladder
//     relief, the dead band and the zenith cone), through the
//     same Supply Law gate. It never fires at the ground — its
//     prey there is 0 by the book, and this layer gives it no
//     ground target to want.
//
// Enemy kit never auto-fires here: this layer is the hero's own
// ground defense in HIS fight (the beachhead judge already prices
// the holder's array against assaults on its own seam) — the flak
// pass above is the single named exception, and it reaches only
// the sky. Building kit stands silent until its build clock
// completes, exactly as the optics seats read it.
//
// Pure and deterministic: hashed streams only, no Math.random, no
// DOM. The view (components/GroundView.tsx) steps it per frame
// beside stepOptics and renders what it reports.
// ============================================================================
import { createSupplyLedger, createTurretFeedBook } from "../supply-runs";
import {
  TURRETS,
  bunkerDepot,
  turretMinRangeM,
  type Beachhead,
  type TurretKind,
} from "../war/beachheads";
import {
  EXCHANGE_TICK_S,
  FLAK_CYCLE_S,
  beamBurn,
  fightTurretFire,
  flakFire,
  flakTargetFor,
  losBoxesForShooter,
  losClear,
  pickTurretTarget,
  topUpFeedDepot,
  turretShoot,
  type ChorusMember,
  type FightState,
  type FightTurretSupply,
  type FightVehicle,
} from "./ground-fight";
import {
  hash01,
  holderOf,
  type GroundBox,
  type GroundScene,
  type HolderKind,
} from "./ground-model";
import { winningPaint, type PaintRecord } from "../target-paint";

/** A kind that shoots ground troops on its own: a real weapon, real
 *  power, and a prey share against at least one ground kind. The
 *  Flak fails the prey test (sky gun — the book's own law); the
 *  field and service pieces fail the weapon/power test. */
export function isAutoGunKind(kind: TurretKind): boolean {
  const spec = TURRETS[kind];
  if (!spec || !spec.weapon || spec.power <= 0) return false;
  return Object.values(spec.prey).some((p) => p > 0);
}

/** The kind's real cycle on this ground, seconds: the roster's
 *  cycleS where the roster prices one; the Chaingun (cycleS 0,
 *  continuous) reads the exchange tick — the cadence supply-runs
 *  already prices for it. 0 for a kind that never cycles a shot. */
export function autoTurretCycleS(kind: TurretKind): number {
  const cycle = TURRETS[kind]?.cycleS ?? 0;
  if (cycle > 0) return cycle;
  if (kind === "chaingun") return EXCHANGE_TICK_S;
  return 0;
}

export interface AutoTurret {
  /** The scene box id — the feed book's turret id (the same id the
   *  optics seat for this gun carries, so both layers' books agree
   *  about which gun ate). */
  id: string;
  kind: TurretKind;
  x: number;
  z: number;
  /** The bunker whose depot feeds this gun. */
  bunkerId: string;
  /** Kit still on the build clock — stands, cannot fire. */
  building: boolean;
  /** Effective cycle, seconds (autoTurretCycleS). */
  cycleS: number;
  /** Fight-clock second at which this gun may next fire. */
  nextShotAt: number;
  /** Shots this gun has fired this entry (the jitter stream's key). */
  shots: number;
  /** The depot refused this gun: it stands silent until reset. */
  dry: boolean;
  /** The silence has been surfaced (one event per dry spell). */
  silentTold: boolean;
}

export type TurretAutoEvent =
  | {
      type: "fired";
      turretId: string;
      kind: TurretKind;
      /** Muzzle (the turret) and aim point (the target's position). */
      x1: number;
      z1: number;
      x2: number;
      z2: number;
      memberId: string | null;
      /** TURRETS vs VEHICLES (Nov 12 2026): the vehicle entity the
       *  shot resolved on, when it resolved on one (a ground gun's
       *  picked machine, or the flak pass's aloft ship). */
      vehicleId?: string;
      dmg: number;
    }
  | {
      /** THE BEAM (Nov 23 2026): one tick of a held ray — emitted
       *  every step the beam burns, so the view's refreshed tracer
       *  reads as what it is: continuous. `holdS` is the hold's age
       *  at this tick (the ramp the burn priced); a holdS near 0 is
       *  a fresh lock (the view voices the lock once, there). */
      type: "beam";
      turretId: string;
      kind: TurretKind;
      x1: number;
      z1: number;
      x2: number;
      z2: number;
      memberId: string | null;
      vehicleId?: string;
      holdS: number;
      dmg: number;
    }
  | { type: "silent"; turretId: string; kind: TurretKind };

/** A FLAK gun standing in the fight (the sky pass): fielded from
 *  the scene for EVERY holder — the hero's own flak and the
 *  enemy's alike — because its only prey (an aloft ship) can fly
 *  for either side. Its clock is the owner's ruled burst rate
 *  (FLAK_CYCLE_S), its feed the same Supply Law book as any gun. */
export interface FlakAutoGun {
  id: string;
  x: number;
  z: number;
  /** The bunker whose depot feeds this gun (its book is ensured
   *  at state build; a gun with no bunker book never fires). */
  bunkerId: string;
  /** Whose gun this is — flakTargetFor engages only the opposing
   *  side's sky. */
  holder: HolderKind;
  /** Kit still on the build clock — stands, cannot fire. */
  building: boolean;
  /** Fight-clock second at which this gun may next burst. */
  nextShotAt: number;
  /** Bursts this gun has fired this entry (the jitter stream's key). */
  shots: number;
  /** The depot refused this gun: it stands silent until reset. */
  dry: boolean;
  /** The silence has been surfaced (one event per dry spell). */
  silentTold: boolean;
}

/** A BEAM TURRET standing in the fight (Nov 23 2026): the one gun
 *  in this layer with no cycle — it LOCKS and HOLDS. The lock is
 *  the firing event (the Supply Law debits once per lock, at the
 *  per-shot grain supply-runs prices for the kind); the burn then
 *  runs every step through ground-fight's beamBurn at the hold's
 *  age, deepening on the ramp until the hold breaks — the target
 *  dies, leaves the band, or breaks the line — and the next lock
 *  starts cold. */
export interface BeamAutoGun {
  id: string;
  kind: TurretKind;
  x: number;
  z: number;
  /** The bunker whose depot feeds this gun. */
  bunkerId: string;
  /** Kit still on the build clock — stands, cannot fire. */
  building: boolean;
  /** The held target, by class + id. Null = no lock. */
  lock: { type: "member" | "vehicle"; id: string } | null;
  /** Seconds the current lock has held (the ramp's input). */
  holdS: number;
  /** Fight-clock second of the last burn step (the tick's dt). */
  lastT: number;
  /** The depot refused this gun: it stands silent until reset. */
  dry: boolean;
  /** The silence has been surfaced (one event per dry spell). */
  silentTold: boolean;
}

export interface TurretAutoState {
  turrets: AutoTurret[];
  /** The sky pass's guns (empty where no flak stands). */
  flak: FlakAutoGun[];
  /** The beam pass's guns (empty where no beam turret stands). */
  beams: BeamAutoGun[];
  events: TurretAutoEvent[];
}

/** The gun's first-shot wait and per-cycle jitter, hashed off the
 *  gun's own id and shot count: no two guns share a clock, and the
 *  streams are deterministic (replays and tests agree). */
function shotClock(id: string, shots: number): number {
  return hash01(`auto:${id}:${shots}`);
}

/** Build the auto-fire state for one ground entry: the player's OWN
 *  standing gun turrets (emplaced kit on bunkers he holds + his
 *  fielded packs — the optics seats' own test, widened to every
 *  auto-gun kind). Ensures each gun's bunker has its feed ledger in
 *  the SHARED supply map (the optics layer's books): a bunker whose
 *  guns never seated on the rail (a Chaingun-only bunker) gets its
 *  ledger struck here, from the same bunkerDepot, so commanded and
 *  autonomous fire on one bunker always draw from one depot book. */
/** The auto layer's gun sets as a scene carries them — the ONE
 *  derivation both the entry build and the mid-session sync read. */
export function deriveAutoGuns(
  scene: GroundScene,
  beachhead: Beachhead,
  viewerColonyId: string,
): { turrets: AutoTurret[]; flak: FlakAutoGun[]; beams: BeamAutoGun[] } {
  const ownBunkers = new Set(
    beachhead.bunkers.filter((b) => holderOf(b, viewerColonyId) === "mine").map((b) => b.id),
  );
  const turrets: AutoTurret[] = [];
  const beams: BeamAutoGun[] = [];
  for (const box of scene.boxes) {
    if (box.kind !== "turret" || !box.kitKind) continue;
    const kind = box.kitKind as TurretKind;
    if (!isAutoGunKind(kind)) continue;
    // Emplaced kit is the bunker's holder's; a fielded pack is the
    // viewer's own record by construction. Enemy kit never stands
    // in this layer (the optics seats' rule, verbatim).
    const own = box.id.startsWith("gp-") || (box.bunkerId ? ownBunkers.has(box.bunkerId) : false);
    if (!own || !box.bunkerId) continue;
    // THE BEAM PASS: the beam turret has no cycle to step — it
    // stands in its own set and works by lock and hold.
    if (kind === "beam-turret") {
      beams.push({
        id: box.id,
        kind,
        x: box.cx,
        z: box.cz,
        bunkerId: box.bunkerId,
        building: box.buildProgress !== undefined && box.buildProgress < 1,
        lock: null,
        holdS: 0,
        lastT: 0,
        dry: false,
        silentTold: false,
      });
      continue;
    }
    const cycleS = autoTurretCycleS(kind);
    if (cycleS <= 0) continue;
    turrets.push({
      id: box.id,
      kind,
      x: box.cx,
      z: box.cz,
      bunkerId: box.bunkerId,
      building: box.buildProgress !== undefined && box.buildProgress < 1,
      cycleS,
      nextShotAt: cycleS * shotClock(box.id, 0),
      shots: 0,
      dry: false,
      silentTold: false,
    });
  }
  // THE SKY PASS's set: every flak gun standing in the fight, on
  // whichever side — emplaced kit reads its bunker's holder, a
  // fielded pack is the viewer's own. Unclaimed steel engages
  // nobody and is not fielded.
  const flak: FlakAutoGun[] = [];
  for (const box of scene.boxes) {
    if (box.kind !== "turret" || box.kitKind !== "flak-turret" || box.wrecked) continue;
    if (!box.bunkerId) continue; // no depot book, no fire — the Supply Law
    const bunker = beachhead.bunkers.find((b) => b.id === box.bunkerId);
    const holder: HolderKind = box.id.startsWith("gp-")
      ? "mine"
      : bunker
        ? holderOf(bunker, viewerColonyId)
        : (box.holder ?? "none");
    if (holder === "none") continue;
    flak.push({
      id: box.id,
      x: box.cx,
      z: box.cz,
      bunkerId: box.bunkerId,
      holder,
      building: box.buildProgress !== undefined && box.buildProgress < 1,
      nextShotAt: FLAK_CYCLE_S * shotClock(box.id, 0),
      shots: 0,
      dry: false,
      silentTold: false,
    });
  }
  return { turrets, flak, beams };
}

/** One depot book per bunker, shared with the commanded layer.
 *  STAGING POSTS (Nov 14 2026): a gun whose feed key names no bunker
 *  may name a staging post — `extraFeed` (feed key → store) strikes
 *  its ledger from the post's store, the optics layer's own grain. */
function strikeAutoSupply(
  supply: Map<string, FightTurretSupply>,
  guns: { bunkerId: string }[],
  beachhead: Beachhead,
  extraFeed?: ReadonlyMap<string, number>,
): void {
  for (const t of guns) {
    const existing = supply.get(t.bunkerId);
    if (existing) {
      // Same top-up as the optics strike (the two layers share this
      // map; the baseline on the entry makes it idempotent).
      const storeNow = extraFeed?.get(t.bunkerId);
      if (storeNow !== undefined) topUpFeedDepot(existing, storeNow);
      continue;
    }
    const bunker = beachhead.bunkers.find((b) => b.id === t.bunkerId);
    const fromStore = extraFeed?.get(t.bunkerId);
    const struck = fromStore ?? (bunker ? bunkerDepot(bunker) : 0);
    supply.set(t.bunkerId, {
      ledger: createSupplyLedger(0, struck),
      book: createTurretFeedBook(),
      ...(fromStore !== undefined ? { feedStruck: fromStore } : {}),
    });
  }
}

export function createTurretAutoState(
  scene: GroundScene,
  beachhead: Beachhead,
  viewerColonyId: string,
  supply: Map<string, FightTurretSupply>,
  extraFeed?: ReadonlyMap<string, number>,
): TurretAutoState {
  const { turrets, flak, beams } = deriveAutoGuns(scene, beachhead, viewerColonyId);
  strikeAutoSupply(supply, [...turrets, ...flak, ...beams], beachhead, extraFeed);
  return { turrets, flak, beams, events: [] };
}

/** MID-SESSION AUTO SYNC (Nov 14 2026 — the turret-deploy fix): a
 *  pack turret fielded while the player stands on the ground joins
 *  the scene late; the autonomous layer re-derives its gun sets from
 *  the scene and reconciles BY ID — a standing gun keeps its object
 *  (its clock, shot count and dry state survive), a new box gains a
 *  fresh gun with its bunker's ledger struck in the shared supply
 *  map, a vanished box's gun is struck. Returns true on change. */
export function syncTurretAuto(
  state: TurretAutoState,
  scene: GroundScene,
  beachhead: Beachhead,
  viewerColonyId: string,
  supply: Map<string, FightTurretSupply>,
  extraFeed?: ReadonlyMap<string, number>,
): boolean {
  const desired = deriveAutoGuns(scene, beachhead, viewerColonyId);
  let changed = false;
  const reconcile = <T extends { id: string; building: boolean }>(oldList: T[], newList: T[]): T[] => {
    const old = new Map(oldList.map((g) => [g.id, g] as const));
    const out: T[] = [];
    for (const d of newList) {
      const ex = old.get(d.id);
      if (ex) {
        if (ex.building !== d.building) {
          ex.building = d.building;
          changed = true;
        }
        out.push(ex);
      } else {
        out.push(d);
        changed = true;
      }
    }
    if (out.length !== oldList.length) changed = true;
    return out;
  };
  state.turrets = reconcile(state.turrets, desired.turrets);
  state.flak = reconcile(state.flak ?? [], desired.flak);
  state.beams = reconcile(state.beams ?? [], desired.beams);
  strikeAutoSupply(supply, [...state.turrets, ...state.flak, ...state.beams], beachhead, extraFeed);
  return changed;
}

/** A fresh fight on the same ground: every gun's clock re-staggers
 *  and a dry gun may speak again (the ledgers themselves persist —
 *  an empty depot stays empty, exactly as the optics books do). */
export function resetTurretAuto(state: TurretAutoState): void {
  for (const t of state.turrets) {
    t.shots = 0;
    t.nextShotAt = t.cycleS * shotClock(t.id, 0);
    t.dry = false;
    t.silentTold = false;
  }
  for (const g of state.flak ?? []) {
    g.shots = 0;
    g.nextShotAt = FLAK_CYCLE_S * shotClock(g.id, 0);
    g.dry = false;
    g.silentTold = false;
  }
  for (const b of state.beams ?? []) {
    b.lock = null;
    b.holdS = 0;
    b.lastT = 0;
    b.dry = false;
    b.silentTold = false;
  }
}

export function drainTurretAutoEvents(state: TurretAutoState): TurretAutoEvent[] {
  const out = state.events;
  state.events = [];
  return out;
}

/** The painted fire control's input to this judge (crew-lines
 *  build, Nov 9 2026 — game/target-paint.ts): the standing paint
 *  book, the moment, and the friendliness read (the painter is the
 *  turret owner's own colony, or ALIGNED to it in the diplomacy
 *  book — the caller wires stanceToward; this judge stays pure). */
export interface TurretPaintInput {
  records: readonly PaintRecord[];
  now: number;
  friendlyPainter: (painterColonyId: string) => boolean;
}

/** What a gun resolved on: a member (the standing read) or a
 *  vehicle entity (TURRETS vs VEHICLES, Nov 12 2026) — the shot
 *  resolves through turretShoot's matching door either way. */
interface PickedTarget {
  member: ChorusMember | null;
  vehicle: FightVehicle | null;
}

/** The gun's next target: A PAINTED TARGET FIRST (painted fire
 *  control — a friendly paint this turret can reach, arbitrated to
 *  its nearest painter, outranks the nearest-enemy read), then the
 *  judge's own closest-thing read (pickTurretTarget — members and
 *  vehicle entities in ONE nearest-first judgement, the stance
 *  gates and the dead zone read from the same tables the judge
 *  fires by, so picker and judge can never disagree). A paint
 *  whose line is blocked — or that stands inside the gun's dead
 *  zone, where the judge would refuse the shot outright — falls
 *  back to the closest-thing read: the gun does not spend feed
 *  shooting concrete, paint or no paint. Null = no honest shot
 *  this frame; the gun holds its cycle and looks again. */
function pickTarget(
  t: { kind: TurretKind; x: number; z: number; bunkerId: string },
  fight: FightState,
  boxes: GroundBox[],
  paints?: TurretPaintInput,
): PickedTarget | null {
  const spec = TURRETS[t.kind];
  // The judge's own LOS book for this gun (ground-fight's
  // losBoxesForShooter): pedestal and own bunker spared, every
  // other solid priced — picker and judge always agree.
  const losBoxes =
    spec.sight === "direct"
      ? losBoxesForShooter(boxes, t.x, t.z, t.bunkerId)
      : boxes;
  const losOk = (m: ChorusMember): boolean => spec.sight !== "direct" || losClear(t.x, t.z, m.x, m.z, losBoxes);
  if (paints && paints.records.length > 0) {
    const friendly = paints.records.filter((p) => paints.friendlyPainter(p.painterColonyId));
    const win = winningPaint(
      friendly,
      { x: t.x, z: t.z, rangeM: spec.rangeM },
      (targetId) => {
        const m = fight.members.find((mm) => mm.id === targetId && mm.state !== "dead");
        return m ? { x: m.x, z: m.z } : null;
      },
      paints.now,
    );
    if (win) {
      const m = fight.members.find((mm) => mm.id === win.paint.targetId && mm.state !== "dead");
      if (m && losOk(m) && Math.hypot(m.x - t.x, m.z - t.z) >= turretMinRangeM(t.kind)) {
        return { member: m, vehicle: null };
      }
    }
  }
  const pick = pickTurretTarget(fight, { x: t.x, z: t.z, kind: t.kind, bunkerId: t.bunkerId }, boxes);
  if (!pick) return null;
  if (pick.type === "member") return { member: pick.member, vehicle: null };
  if (pick.type === "vehicle") return { member: null, vehicle: pick.vehicle };
  return null; // turret entities are the commanded fire's business, not the auto set's
}

/** Advance the ground's own guns one frame: every gun whose clock
 *  has run out and that has an honest target fires ONE shot through
 *  the Supply Law gate and the fight's own turretShoot — or learns
 *  its depot is dry and stands silent. Runs only while the fight
 *  lives; the guns hold no opinion about a finished fight. */
export function stepTurretAuto(
  state: TurretAutoState,
  supply: Map<string, FightTurretSupply>,
  fight: FightState,
  boxes: GroundBox[],
  paints?: TurretPaintInput,
): void {
  if (fight.phase !== "fighting") return;
  for (const t of state.turrets) {
    if (t.building || t.dry) continue;
    if (fight.t < t.nextShotAt) continue;
    const target = pickTarget(t, fight, boxes, paints);
    if (!target) continue; // no honest shot — hold the cycle, look again next frame
    // THE SUPPLY LAW: the shot passes the feed gate of its own
    // bunker's depot, or it does not happen.
    const gate = fightTurretFire(supply.get(t.bunkerId), t.id, t.kind);
    if (!gate.fired) {
      t.dry = true;
      if (!t.silentTold) {
        t.silentTold = true;
        state.events.push({ type: "silent", turretId: t.id, kind: t.kind });
      }
      continue;
    }
    // The shot resolves on whichever class the closest-thing read
    // picked — a member through the standing door, a vehicle
    // entity through turretShoot's vehicle door (an arcing gun
    // aims at the machine and its splash prices it standing there).
    const aim = target.member ?? target.vehicle!;
    const dmg = target.member
      ? turretShoot(fight, { x: t.x, z: t.z, kind: t.kind, bunkerId: t.bunkerId }, target.member, aim.x, aim.z, boxes)
      : turretShoot(fight, { x: t.x, z: t.z, kind: t.kind, bunkerId: t.bunkerId }, null, aim.x, aim.z, boxes, target.vehicle);
    t.shots += 1;
    // The next cycle, jittered on this gun's own stream (0.92–1.08
    // of the roster cycle): sporadic by construction, never a
    // shared volley clock.
    t.nextShotAt = fight.t + t.cycleS * (0.92 + 0.16 * shotClock(t.id, t.shots));
    state.events.push({
      type: "fired",
      turretId: t.id,
      kind: t.kind,
      x1: t.x,
      z1: t.z,
      x2: aim.x,
      z2: aim.z,
      memberId: target.member ? target.member.id : null,
      ...(target.vehicle ? { vehicleId: target.vehicle.id } : {}),
      dmg,
    });
  }
  stepBeamAuto(state, supply, fight, boxes, paints);
  stepFlakAuto(state, supply, fight);
}

/** THE BEAM PASS (Nov 23 2026): every beam turret standing in the
 *  fight works by LOCK and HOLD — no cycle, no volley. Each step:
 *  the held target is re-proven (alive, in the band, the line
 *  clear); a hold that fails is dropped and the next lock starts
 *  cold. A fresh lock passes the Supply Law gate ONCE (the lock is
 *  the firing event — a depot that cannot pay leaves the lens
 *  dark, told once, like any gun on this ground). A held lock
 *  burns through ground-fight's beamBurn at the hold's age: the
 *  ramp deepens while the hold stands, and a tick the judge
 *  refuses (the line broke inside the tick) ends the hold. */
export function stepBeamAuto(
  state: TurretAutoState,
  supply: Map<string, FightTurretSupply>,
  fight: FightState,
  boxes: GroundBox[],
  paints?: TurretPaintInput,
): void {
  if (fight.phase !== "fighting") return;
  for (const b of state.beams ?? []) {
    // The tick's grain: real seconds since this gun's last step,
    // capped so a stalled frame never lands as one giant burn.
    const dt = Math.min(Math.max(fight.t - b.lastT, 0), 0.1);
    b.lastT = fight.t;
    if (b.building || b.dry || dt <= 0) continue;
    const spec = TURRETS[b.kind];
    // Re-prove the hold: the locked body, still standing, still
    // in the band, still on a clear line.
    let member: ChorusMember | null = null;
    let vehicle: FightVehicle | null = null;
    if (b.lock?.type === "member") {
      member = fight.members.find((m) => m.id === b.lock!.id && m.state !== "dead") ?? null;
    } else if (b.lock?.type === "vehicle") {
      vehicle = (fight.vehicles ?? []).find((v) => v.id === b.lock!.id && v.hullUnits > 0 && (v.altitudeM ?? 0) <= 0) ?? null;
    }
    const held = member ?? vehicle;
    if (b.lock && !held) {
      b.lock = null; // the target fell — the hold dies with it
      b.holdS = 0;
    } else if (held) {
      const dist = Math.hypot(held.x - b.x, held.z - b.z);
      const losBoxes = losBoxesForShooter(boxes, b.x, b.z, b.bunkerId);
      if (dist > spec.rangeM || dist < turretMinRangeM(b.kind) || !losClear(b.x, b.z, held.x, held.z, losBoxes)) {
        b.lock = null; // out of the band or the line broke — cold
        b.holdS = 0;
        member = null;
        vehicle = null;
      }
    }
    // No lock standing: acquire — a painted target first, then the
    // closest-thing read (the cycle guns' own picker), and the
    // Supply Law gate prices the lock before the lens lights.
    if (!b.lock) {
      const pick = pickTarget(b, fight, boxes, paints);
      if (!pick) continue; // no honest target — the lens stays dark
      const gate = fightTurretFire(supply.get(b.bunkerId), b.id, b.kind);
      if (!gate.fired) {
        b.dry = true;
        if (!b.silentTold) {
          b.silentTold = true;
          state.events.push({ type: "silent", turretId: b.id, kind: b.kind });
        }
        continue;
      }
      if (pick.member) {
        b.lock = { type: "member", id: pick.member.id };
        member = pick.member;
        vehicle = null;
      } else if (pick.vehicle) {
        b.lock = { type: "vehicle", id: pick.vehicle.id };
        vehicle = pick.vehicle;
        member = null;
      } else {
        continue;
      }
      b.holdS = 0;
    }
    const target = member ?? vehicle;
    if (!target) continue;
    const holdAtTick = b.holdS;
    const dmg = beamBurn(fight, { x: b.x, z: b.z, kind: b.kind, bunkerId: b.bunkerId, id: b.id }, member, boxes, vehicle, holdAtTick, dt);
    if (dmg <= 0) {
      // The judge refused the tick (the crest line broke inside
      // it, or the burn priced nothing): the hold is broken.
      b.lock = null;
      b.holdS = 0;
      continue;
    }
    b.holdS = holdAtTick + dt;
    state.events.push({
      type: "beam",
      turretId: b.id,
      kind: b.kind,
      x1: b.x,
      z1: b.z,
      x2: target.x,
      z2: target.z,
      memberId: member ? member.id : null,
      ...(vehicle ? { vehicleId: vehicle.id } : {}),
      holdS: holdAtTick,
      dmg,
    });
  }
}

/** THE SKY PASS (owner, Nov 12 2026): every flak gun standing in
 *  the fight works its own 3 s burst clock against the sky — the
 *  judge's flakTargetFor picks its prey (an aloft opposing ship,
 *  outside the dead band and the zenith cone), the Supply Law gate
 *  feeds the burst from its own bunker's book, and flakFire prices
 *  it. No lawful sky = the gun holds its clock and looks again; a
 *  dry depot silences it, once told, like any gun on this ground. */
export function stepFlakAuto(
  state: TurretAutoState,
  supply: Map<string, FightTurretSupply>,
  fight: FightState,
): void {
  if (fight.phase !== "fighting") return;
  for (const g of state.flak ?? []) {
    if (g.building || g.dry) continue;
    if (fight.t < g.nextShotAt) continue;
    const ship = flakTargetFor(fight, { x: g.x, z: g.z, holder: g.holder });
    if (!ship) continue; // no lawful sky — hold the cycle, look again next frame
    const gate = fightTurretFire(supply.get(g.bunkerId), g.id, "flak-turret");
    if (!gate.fired) {
      g.dry = true;
      if (!g.silentTold) {
        g.silentTold = true;
        state.events.push({ type: "silent", turretId: g.id, kind: "flak-turret" });
      }
      continue;
    }
    const dmg = flakFire(fight, { x: g.x, z: g.z, kind: "flak-turret", holder: g.holder, id: g.id });
    g.shots += 1;
    g.nextShotAt = fight.t + FLAK_CYCLE_S * (0.92 + 0.16 * shotClock(g.id, g.shots));
    state.events.push({
      type: "fired",
      turretId: g.id,
      kind: "flak-turret",
      x1: g.x,
      z1: g.z,
      x2: ship.x,
      z2: ship.z,
      memberId: null,
      vehicleId: ship.id,
      dmg,
    });
  }
}
