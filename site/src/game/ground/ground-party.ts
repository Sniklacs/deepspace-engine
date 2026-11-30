// ============================================================================
// GROUND PARTY + THE GROUND COMMS ORDER BOOK — Ground-Truth Wave 2,
// Workstream 2 (Hans, ruled Oct 26 2026 — MEMORY "GROUND COMMS —
// COVER ME"). The hero no longer stands alone: his beachhead party
// stands on the ground with him (party-of-5 doctrine), as real bodies
// that path around concrete at real speed, can be hurt and wiped,
// enter bunkers and STAY in them, and answer the radio per CALL AND
// VERIFY — the radio never guesses, and a wiped squad answers with
// silence, which is itself the report.
//
// NUMBERING RECONCILIATION (the count this file implements):
//   MEMORY names COVER ME (the headline command) + seven numbered
//   items (1) HOLD ON ENTRY, (2) RETURN TO BUNKER / PATROL (two orders
//   in one item), (3) PATROL CONTACT RULE, (4) REPORT HOSTILE FORCE,
//   (5) REPORT STATUS, (6) THE WIPED SQUAD, (7) OCCUPY + the Gibbletits
//   Five (8) ENGAGE (9) HOLD FIRE (10) HOLD POSITION (11) FOLLOW ME
//   (12) EXTRACT THE HERO. Counted as ORDERS a commander can give:
//   13 — Cover Me, Hold-on-Entry (a standing behavior, triggered by
//   the hero entering, not a hail), Return to Bunker, Patrol, Report
//   Hostile, Report Status, Occupy, Engage, Hold Fire, Hold Position,
//   Follow Me, Extract — 12 hails + the entry behavior = 13 named
//   behaviors. The PATROL CONTACT RULE and the WIPED SQUAD SILENCE are
//   governing RULES over those orders, not orders themselves; both are
//   implemented as rules here (patrol never opens an offensive fight;
//   a wiped squad's hail returns null — no invented voice).
//   ATTACK (the designation) joined the book on the owner's word
//   Nov 2 2026 — "I want to be able to make them attack somebody
//   too": a 13th hail, carrying the hero's crosshair mark with it
//   (giveOrder's "attack" case + the fire step's designation rule).
//
// Pure + deterministic, DOM-free, like ground-model / ground-fight.
// Movement goes through ground-model's slideMove (the same collision
// the hero and the Chorus use) with a steering detour when concrete
// blocks the straight line — nobody teleports, ever.
// ============================================================================
import {
  slideMove,
  atDoor,
  type GroundBox,
  type GroundScene,
  type Pose,
  type WorldRimBounds,
} from "./ground-model";
import {
  EXCHANGE_TICK_S, ATTRITION_SCALE,
  rifleTickRoll, squadTickCap, aliveCount,
  memberEyeHeight, memberTargetHeight, sightClear,
  type ChorusMember, type FightState,
} from "./ground-fight";
import { STAND_TARGET_HEIGHT } from "./ground-posture";
import { tierPowerMult, troopRangeM, type TroopType } from "../war/troops";

export const PARTY_SPEED = 3.2; // m/s — formed troops, just under the hero's run
export const SQUAD_SIZE = 3;
export const SIGHT_RANGE_M = 70; // a squad reports only what it can see

export type OrderKind =
  | "idle" | "cover-shield" | "cover-fire" | "hold-entry" | "return-bunker"
  | "patrol" | "defensive" | "occupy" | "engage" | "hold-fire"
  | "hold-position" | "follow" | "extract" | "in-bunker" | "attack";

export interface SquadMember {
  hp01: number;
  /** Sim seconds since this member last fired (the view's muzzle-
   *  flash clock — mirrors ChorusMember.sinceShot in ground-fight). */
  sinceShot: number;
  /** His personal fire clock, seconds until his next shot. Every
   *  member carries his OWN clock, phase-staggered at formation and
   *  jitter-reset after every shot — battlefield fire is sporadic,
   *  never a volley (the owner's standing fire law). */
  nextShotIn: number;
}
export interface Squad {
  n: number; // Squad # — the number the radio answers to
  /** The squad's NAME (owner law, Nov 8 2026: "when we name these
   *  squads in the formations, that name will pop up underneath them
   *  — one click, not Squad 5, Squad 6 or whatever"). Given at
   *  forming or by the rename spoke on the squad's wheel; null = not
   *  named yet, and every surface falls back to "Squad N" — the
   *  number the radio still answers to. The name is the squad's
   *  field identity: it rides the marker and the plate. */
  name: string | null;
  /** The squad's troop kind — what its bodies ARE, and therefore what
   *  they wear on the ground (troop-skins.ts). Squad 1 is the shield
   *  squad (bulwark — the COVER ME shield is a squad standing in front
   *  of the hero); Squad 2 is the assault squad (reaver — rifles and
   *  covering fire). Set at formation in createParty. */
  kind: TroopType;
  x: number; z: number;
  members: SquadMember[];
  order: OrderKind;
  homeBunkerId: string | null;
  insideBunkerId: string | null;
  patrolAxis: "EW" | "NS" | null;
  patrolDir: number; // +1 / -1 along the axis — and along a route (below)
  patrolAnnounced: boolean;
  /** THE PLAYER'S ROUTE (owner, Nov 26 2026 — PATROLS in the POV):
   *  waypoints the commander placed on the radar, in the order he
   *  placed them (1 is the start). While it stands, the patrol
   *  walks HIS route — forward through the points, then REVERSES
   *  back down the same points — never the axis lines. Null = no
   *  route; the axis patrol (patrol-ew / patrol-ns) is the older
   *  quick door and clears this when it lands. */
  patrolRoute: { x: number; z: number }[] | null;
  /** The route point the squad is currently walking toward. */
  patrolWp: number;
  firing: boolean;
  /** True while the squad is firing on its own defense (the fire
   *  step sets it) — distinct from an ordered engage/cover-fire. */
  defensiveFire: boolean;
  /** The Chorus member this squad is engaging right now (the fire
   *  step sets it each frame; the view turns the bodies toward it
   *  and the probe reports it). Null = no live target. */
  targetId: string | null;
  /** Shots this squad has fired since formation (the probe/drive
   *  evidence counter — a squad that never shoots reads 0). */
  shotsFired: number;
  /** Party-time (p.t) when this squad last TOOK damage — a squad's
   *  short memory of being under fire. The shield squad answers only
   *  fire directed at itself, judged against this stamp. */
  hurtAt: number;
  /** THE DESIGNATED TARGET (owner, Nov 2 2026: "I want to be able to
   *  make them attack somebody too") — the Chorus member the hero
   *  marked with his crosshair and an ATTACK hail. While it stands,
   *  the squad focus-fires HIM alone (inside its own kind's reach,
   *  on the members' own clocks): the designation outranks reactive
   *  return fire and ordered nearest-hostile fire alike. It clears
   *  when he drops, when he stays out of reach past the lapse, or
   *  when any new order replaces it. */
  designatedId: string | null;
  /** Seconds the designated target has been continuously out of
   *  reach — the lapse clock (DESIGNATION_LOST_S). */
  designatedLostS: number;
  carryingHero: boolean;
  extractPhase: "to-hero" | "pickup" | "to-door" | "done" | null;
  pickupT: number;
  targetX: number; targetZ: number;
}
export interface PartyState {
  squads: Squad[];
  heroDown: boolean;
  heroRecovered: boolean;
  /** Radio log (newest last) — the view renders it; silence adds NOTHING. */
  log: RadioMsg[];
  events: PartyEvent[];
  t: number;
  /** Exchange-tick accumulator (the fight's 0.28 s cadence) for the
   *  party exchange — Chorus fire landing on the squads. */
  exchangeAcc: number;
  /** The governor's bucket for the PARTY's fire on the patrol: the
   *  damage the party has dealt inside the current exchange window,
   *  capped by the same squadTickCap the hero's shots answer to (see
   *  stepPartyFire) — outAcc is the window's clock. */
  outAcc: number;
  outWindow: number;
}
export interface RadioMsg { from: number | "commander"; key: string; params?: Record<string, string | number> }
export type PartyEvent =
  | { type: "spot-report"; squad: number }
  | { type: "entered-bunker"; squad: number; bunkerId: string }
  | { type: "hero-recovered"; squad: number }
  | { type: "squad-wiped"; squad: number }
  /** One party member fired one rifle: (x, z) is HIS body (the view
   *  draws the tracer and plays his kind's picked voice from there),
   *  (tx, tz) is the target body he shot at. A shot is reported
   *  because it was fired — the sound-truth law (no shot, no sound;
   *  no sound without a shot). */
  | { type: "squad-shot"; squad: number; member: number; kind: TroopType; x: number; z: number; tx: number; tz: number; targetId: string }
  /** One Chorus rifle fired ON a squad member: (x, z) is the shooter
   *  (kind = the shooter's kind), (tx, tz) the member it hit — the
   *  view draws the incoming tracer the hero's own shots already get,
   *  so fire landing on his troops is as visible as fire landing on
   *  him. */
  | { type: "squad-hit"; squad: number; member: number; kind: TroopType; x: number; z: number; tx: number; tz: number };

export function squadAlive(s: Squad): number { return s.members.filter((m) => m.hp01 > 0).length; }

/** A squad name's honest length — long enough for "Dream Squad" and
 *  its cousins, short enough to ride a marker on a phone. */
export const SQUAD_NAME_MAX = 24;

/** The name every surface shows for a squad: its given name, or the
 *  radio's own fallback while it stands unnamed. */
export function squadDisplayName(s: Squad): string {
  return s.name ?? `Squad ${s.n}`;
}

/** Name a squad (or clear the name back to its number with an empty
 *  string). Whitespace collapses; the cap holds. Returns false when
 *  no such squad stands in the party. */
export function renameSquad(p: PartyState, n: number, raw: string): boolean {
  const s = p.squads.find((q) => q.n === n);
  if (!s) return false;
  const clean = raw.replace(/\s+/g, " ").trim().slice(0, SQUAD_NAME_MAX).trim();
  s.name = clean.length > 0 ? clean : null;
  return true;
}
export function squadWiped(s: Squad): boolean { return squadAlive(s) === 0; }
export function squadHealth01(s: Squad): number {
  return s.members.reduce((a, m) => a + Math.max(0, m.hp01), 0) / Math.max(1, s.members.length);
}

function bunkerBoxes(scene: GroundScene): GroundBox[] { return scene.boxes.filter((b) => b.kind === "bunker"); }
function boxFor(scene: GroundScene, id: string | null): GroundBox | undefined {
  return id ? scene.boxes.find((b) => b.bunkerId === id && b.kind === "bunker") : undefined;
}

/** The party takes the ground: two squads of three, staged at the door
 *  apron beside the hero — Squad 1 west, Squad 2 east of the threshold.
 *  SPAWN STANCE IS FOLLOW (owner, Oct 27 2026 ground walk: "they really
 *  follow me around — that's the only movement" — follow was always the
 *  designed default; the squads used to spawn "idle", which read as
 *  statues. The defect was never the following — it was that following
 *  squads neither fired back nor could be shot. Defense is below.) */
/** Where a member stands inside his squad's footprint (meters off
 *  the squad anchor) — the SAME offsets the view draws the bodies at
 *  (GroundView's party render), so a shot's reported origin is the
 *  body the player sees firing. */
export function memberOffset(mi: number): { dx: number; dz: number } {
  return { dx: [0, -1.1, 1.1][mi] ?? 0, dz: mi === 0 ? 0 : -0.9 };
}
export function memberPos(s: Squad, mi: number): { x: number; z: number } {
  const o = memberOffset(mi);
  return { x: s.x + o.dx, z: s.z + o.dz };
}

/** Formation stagger for the members' fire clocks (seconds): no two
 *  men share a first-shot instant, so a squad's opening fire is
 *  sporadic by construction, not by luck. */
const MEMBER_PHASE_S = [0.05, 0.16, 0.27];

export function createParty(scene: GroundScene): PartyState {
  const mk = (n: number, dx: number): Squad => ({
    n, name: null, kind: n === 1 ? "bulwark" : "reaver",
    x: scene.spawn.x + dx, z: scene.spawn.z - 4,
    members: Array.from({ length: SQUAD_SIZE }, (_, mi) => ({
      hp01: 1, sinceShot: 99, nextShotIn: MEMBER_PHASE_S[mi] ?? 0.1,
    })),
    order: "follow", homeBunkerId: null, insideBunkerId: null,
    patrolAxis: null, patrolDir: 1, patrolAnnounced: false, firing: false,
    patrolRoute: null, patrolWp: 0,
    defensiveFire: false, targetId: null, shotsFired: 0, hurtAt: -99,
    designatedId: null, designatedLostS: 0,
    carryingHero: false, extractPhase: null, pickupT: 0,
    targetX: scene.spawn.x + dx, targetZ: scene.spawn.z - 4,
  });
  return {
    squads: [mk(1, -5), mk(2, 5)], heroDown: false, heroRecovered: false,
    log: [], events: [], t: 0, exchangeAcc: 0, outAcc: 0, outWindow: 0,
  };
}

// ---- movement: steer toward a target, detouring around concrete ----
function moveToward(s: Squad, tx: number, tz: number, dt: number, boxes: GroundBox[], bounds?: WorldRimBounds): boolean {
  const dx = tx - s.x, dz = tz - s.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.4) return true;
  const stepLen = Math.min(PARTY_SPEED * dt, dist);
  const ux = dx / dist, uz = dz / dist;
  const before = { x: s.x, z: s.z };
  let p = slideMove(s.x, s.z, ux * stepLen, uz * stepLen, boxes, undefined, "hero", bounds);
  s.x = p.x; s.z = p.z;
  const gained = Math.hypot(s.x - before.x, s.z - before.z);
  if (gained < stepLen * 0.3) {
    // Blocked: try the two perpendicular detours, keep the better one.
    for (const sgn of [1, -1]) {
      const px = -uz * sgn, pz = ux * sgn;
      const q = slideMove(before.x, before.z, px * stepLen, pz * stepLen, boxes, undefined, "hero", bounds);
      if (Math.hypot(q.x - before.x, q.z - before.z) > gained) { s.x = q.x; s.z = q.z; p = q; }
    }
  }
  return Math.hypot(tx - s.x, tz - s.z) < 0.6;
}

// ---- spot reports (CALL AND VERIFY: only what the squad can see) ----
export interface SpotReport { count: number; kinds: TroopType[]; x: number; z: number; moving: boolean }
export function spotReport(s: Squad, fight: FightState | null, boxes: GroundBox[]): SpotReport | null {
  if (!fight) return null;
  const seen = fight.members.filter((m) => m.state !== "dead"
    && Math.hypot(m.x - s.x, m.z - s.z) <= SIGHT_RANGE_M
    && sightClear(fight.heightKey, s.x, s.z, m.x, m.z, boxes,
      memberEyeHeight(s.kind), memberTargetHeight(m.kind)));
  if (seen.length === 0) return null;
  return {
    count: seen.length,
    kinds: [...new Set(seen.map((m) => m.kind))],
    x: seen.reduce((a, m) => a + m.x, 0) / seen.length,
    z: seen.reduce((a, m) => a + m.z, 0) / seen.length,
    moving: seen.some((m) => m.state === "advance"),
  };
}

// ---- orders ---------------------------------------------------------------
function say(p: PartyState, from: number, key: string, params?: Record<string, string | number>) {
  p.log.push({ from, key, params });
}

/** COVER ME — BOTH (ruled): the nearest living squad shields the hero;
 *  every other living squad lays covering fire from where it stands.
 *  A squad in a bunker LEAVES it. Far squads travel — stepParty walks
 *  them at PARTY_SPEED; arrival is when it is. */
export function orderCoverMe(p: PartyState, hero: Pose): void {
  const living = p.squads.filter((s) => !squadWiped(s));
  if (living.length === 0) return;
  const nearest = living.reduce((a, b) =>
    Math.hypot(a.x - hero.x, a.z - hero.z) <= Math.hypot(b.x - hero.x, b.z - hero.z) ? a : b);
  for (const s of living) {
    s.insideBunkerId = null; // the order pulls them OUT of fortification
    s.designatedId = null; s.designatedLostS = 0; // COVER ME replaces any designation
    s.order = s === nearest ? "cover-shield" : "cover-fire";
    s.defensiveFire = false; // ordered fire supersedes defensive fire
    s.firing = s !== nearest;
    say(p, s.n, s === nearest ? "ground.comms.ackShield" : "ground.comms.ackCoverFire", { n: s.n });
  }
}

/** HOLD ON ENTRY (rule 1): the hero entered the command center — the
 *  covering squad stands exactly where it is until returned/re-directed. */
export function heroEnteredCommand(p: PartyState): void {
  for (const s of p.squads) {
    if (s.order === "cover-shield" || s.order === "cover-fire" || s.order === "follow") {
      s.order = "hold-entry"; s.firing = false; s.defensiveFire = false;
    }
  }
}

export type HailResult =
  | { kind: "ack"; squad: number }
  | { kind: "silence" } // wiped squad — no answer, ever
  | { kind: "ambiguous"; key: string }
  | { kind: "unknown"; key: string }
  /** No clean order, but near misses exist: the surface offers these
   *  as did-you-mean chips for the addressed squad (owner 2026-11-02). */
  | { kind: "suggest"; squad: number; candidates: GroundOrderName[] };

function setOrder(p: PartyState, s: Squad, order: OrderKind, ackKey: string): HailResult {
  s.order = order; s.defensiveFire = false; // a fresh order resets the defense
  s.designatedId = null; s.designatedLostS = 0; // …and replaces any designation (the ATTACK case re-marks after this)
  s.patrolAnnounced = order === "patrol" ? s.patrolAnnounced : false;
  if (order !== "patrol") s.patrolRoute = null; // a fresh order replaces the route too (the route verb re-sets it after this, below)
  if (order !== "patrol") s.patrolAxis = s.patrolAxis;
  s.firing = order === "engage" || order === "cover-fire";
  say(p, s.n, ackKey, { n: s.n });
  return { kind: "ack", squad: s.n };
}

/** Give one squad one order by name — the engine under the radio. */
export function giveOrder(
  p: PartyState, scene: GroundScene, fight: FightState | null, n: number,
  order: "return-bunker" | "patrol-ew" | "patrol-ns" | "occupy" | "engage"
    | "hold-fire" | "hold-position" | "follow" | "extract" | "report-hostile" | "report-status"
    | "attack",
  targetId?: string | null,
): HailResult {
  const s = p.squads.find((q) => q.n === n);
  if (!s) { say(p, 0, "ground.comms.noSuchSquad", { n }); return { kind: "unknown", key: "ground.comms.noSuchSquad" }; }
  if (squadWiped(s)) return { kind: "silence" }; // THE WIPED SQUAD: the channel stays empty
  switch (order) {
    case "report-hostile": {
      const r = spotReport(s, fight, scene.boxes);
      if (!r) say(p, s.n, "ground.comms.seeNothing", { n: s.n });
      else say(p, s.n, "ground.comms.spotReport", {
        n: s.n, count: r.count, kinds: r.kinds.join(", "),
        x: Math.round(r.x), z: Math.round(r.z),
        move: r.moving ? "advancing" : "holding",
      });
      return { kind: "ack", squad: s.n };
    }
    case "report-status": {
      const alive = squadAlive(s);
      say(p, s.n, "ground.comms.statusReport", {
        n: s.n, standing: alive, of: s.members.length,
        casualties: s.members.length - alive,
        health: Math.round(squadHealth01(s) * 100),
      });
      return { kind: "ack", squad: s.n };
    }
    case "return-bunker": {
      const b = boxFor(scene, s.homeBunkerId) ?? nearestOccupiable(scene, s);
      if (b?.bunkerId) { s.homeBunkerId = b.bunkerId; s.targetX = b.cx; s.targetZ = b.cz; }
      return setOrder(p, s, "return-bunker", "ground.comms.ackReturn");
    }
    case "patrol-ew": s.patrolAxis = "EW"; s.patrolRoute = null; return setOrder(p, s, "patrol", "ground.comms.ackPatrol");
    case "patrol-ns": s.patrolAxis = "NS"; s.patrolRoute = null; return setOrder(p, s, "patrol", "ground.comms.ackPatrol");
    case "occupy": {
      const b = nearestOccupiable(scene, s);
      if (!b?.bunkerId) { say(p, s.n, "ground.comms.noBunker", { n: s.n }); return { kind: "ack", squad: s.n }; }
      s.targetX = b.cx; s.targetZ = b.cz; s.homeBunkerId = b.bunkerId;
      return setOrder(p, s, "occupy", "ground.comms.ackOccupy");
    }
    case "engage": return setOrder(p, s, "engage", "ground.comms.ackEngage");
    case "attack": {
      // DESIGNATE (owner, Nov 2 2026): the hero's crosshair names the
      // victim; the radio carries only the order — the view passes
      // the marked member's id in. No mark (empty crosshair, no
      // fight, a corpse): the squad answers honestly and keeps its
      // current orders — the Button Law: the order stands, the hail
      // says what is missing.
      const m = targetId && fight ? fight.members.find((mm) => mm.id === targetId) : undefined;
      if (!m || m.state === "dead") {
        say(p, s.n, "ground.comms.noTarget", { n: s.n });
        return { kind: "ack", squad: s.n };
      }
      s.order = "attack"; s.defensiveFire = false; s.patrolAnnounced = false; s.patrolRoute = null;
      s.designatedId = m.id; s.designatedLostS = 0;
      s.firing = false; // until the first round actually leaves — the fire step owns the muzzle truth
      say(p, s.n, "ground.comms.ackAttack", { n: s.n, kind: m.kind });
      return { kind: "ack", squad: s.n };
    }
    case "hold-fire": return setOrder(p, s, "hold-fire", "ground.comms.ackHoldFire");
    case "hold-position": return setOrder(p, s, "hold-position", "ground.comms.ackHoldPosition");
    case "follow": return setOrder(p, s, "follow", "ground.comms.ackFollow");
    case "extract": s.extractPhase = "to-hero"; return setOrder(p, s, "extract", "ground.comms.ackExtract");
  }
}

/** SET A PATROL ROUTE (owner, Nov 26 2026 — PATROLS in the POV):
 *  the wheel's PATROL clip commits through here. The waypoints are
 *  the commander's own, placed on the radar in his order — waypoint
 *  1 is the start. The squad walks them FORWARD (1→2→3→4), then
 *  REVERSES back down the same points (4→3→2→1), back and forth —
 *  the movement step owns the walk; this verb owns the standing
 *  order. A route needs at least two points (the clip's EXECUTE
 *  never stands below two; the verb judges it too, and answers
 *  honestly instead of half-standing an order). A wiped squad
 *  answers silence, like every order. Any later order replaces the
 *  route (setOrder clears it) — the route fences nothing. */
export function setSquadPatrolRoute(
  p: PartyState,
  n: number,
  waypoints: readonly { x: number; z: number }[],
): HailResult {
  const s = p.squads.find((q) => q.n === n);
  if (!s) { say(p, 0, "ground.comms.noSuchSquad", { n }); return { kind: "unknown", key: "ground.comms.noSuchSquad" }; }
  if (squadWiped(s)) return { kind: "silence" };
  const pts = waypoints
    .filter((w) => Number.isFinite(w.x) && Number.isFinite(w.z))
    .map((w) => ({ x: w.x, z: w.z }));
  if (pts.length < 2) {
    say(p, s.n, "ground.comms.patrolNeedsTwo", { n: s.n });
    return { kind: "ack", squad: s.n };
  }
  const r = setOrder(p, s, "patrol", "ground.comms.ackPatrolRoute");
  s.patrolRoute = pts;
  s.patrolWp = 0;
  s.patrolDir = 1;
  s.patrolAxis = null;
  return r;
}

/** Nearest friendly-held or EMPTY bunker — an enemy-held (Chorus/other)
 *  bunker is NEVER the OCCUPY target (ruled). */
export function nearestOccupiable(scene: GroundScene, s: Squad): GroundBox | undefined {
  return bunkerBoxes(scene)
    .filter((b) => b.holder === "mine" || b.holder === "none" || b.holder === undefined)
    .sort((a, b) => Math.hypot(a.cx - s.x, a.cz - s.z) - Math.hypot(b.cx - s.x, b.cz - s.z))[0];
}

// ---- the typed hail (the radio's ear; voice seam = same parser) ----
//
// THE TOLERANT EAR (owner grade 2026-11-02): the old ear was a rack of
// exact regexes — "squad" followed by DIGITS only, "hold position" as a
// literal string. A cleanly recognized "squad one" already failed it,
// and a drawl-garbled transcript ("haul position", "squad won") never
// stood a chance: the radio asked "say again" forever and no order ever
// landed. The ear now scores the twelve orders against the token stream
// with the shared fuzzy hearing (game/war/voice-ear.ts): number words
// count as numbers, known mishearings fold to the order words, and a
// clear winner gives the order. NO clear winner but near misses → the
// radio answers honestly ("didn't catch that") and hands back the 2–3
// NEAREST orders as candidates — the surface renders them as tappable
// chips, so one tap completes the order the commander spoke. A guess is
// still never executed: scoring ties fail closed, exactly as before.
import {
  tokenClose,
  NUMBER_WORD_VALUES,
  SQUAD_SLOT_HOMOPHONES,
} from "../war/voice-ear";

export type GroundOrderName =
  | "return-bunker" | "patrol-ew" | "patrol-ns" | "report-hostile" | "report-status"
  | "occupy" | "engage" | "hold-fire" | "hold-position" | "follow" | "extract" | "attack";

/** The canonical hail text for each order — what a did-you-mean chip
 *  speaks through the same radio when tapped. */
export const CANONICAL_HAIL: Record<GroundOrderName, string> = {
  "return-bunker": "return to bunker",
  "patrol-ew": "patrol east west",
  "patrol-ns": "patrol north south",
  "report-hostile": "report hostile",
  "report-status": "report status",
  "occupy": "occupy",
  "engage": "engage",
  "hold-fire": "hold fire",
  "hold-position": "hold position",
  "follow": "follow me",
  "extract": "extract",
  "attack": "attack",
};

interface OrderCues {
  /** Cue phrases (token lists) — a fuzzy contiguous hit is a strong read. */
  phrases: string[][];
  /** Single cue words, each worth partial credit when heard anywhere. */
  words: string[];
  /** Companion words that sharpen a shared stem (hold + fire, report +
   *  status): when a companion is heard, this order takes the stem. */
  companions?: string[];
}

const ORDER_CUES: Record<GroundOrderName, OrderCues> = {
  "return-bunker": { phrases: [["return", "to", "bunker"], ["back", "to", "bunker"]], words: ["bunker"], companions: ["return", "back"] },
  "patrol-ew": { phrases: [["patrol"]], words: ["patrol"], companions: ["east", "west"] },
  "patrol-ns": { phrases: [["patrol"]], words: ["patrol"], companions: ["north", "south"] },
  "report-hostile": { phrases: [["report", "hostile"], ["hostile", "force"], ["what", "do", "you", "see"]], words: ["hostile"], companions: ["report"] },
  "report-status": { phrases: [["report", "status"], ["status", "report"], ["your", "status"]], words: ["status"], companions: ["report"] },
  "occupy": { phrases: [["occupy"]], words: ["occupy"] },
  "engage": { phrases: [["engage"]], words: ["engage"] },
  "hold-fire": { phrases: [["hold", "fire"], ["hold", "your", "fire"]], words: ["fire"], companions: ["hold"] },
  "hold-position": { phrases: [["hold", "position"], ["hold", "fast"], ["stand", "fast"], ["stand", "ground"]], words: ["position"], companions: ["hold"] },
  "follow": { phrases: [["follow", "me"]], words: ["follow"] },
  "extract": { phrases: [["extract"]], words: ["extract"] },
  // ATTACK (the designation, owner's word Nov 2 2026): the old regex
  // ear's four phrasings ride as cue phrases — "attack", "focus fire",
  // "take him down", "shoot him". The mark itself travels separately
  // (hail's targetId, the view's crosshair), never in the words.
  "attack": { phrases: [["attack"], ["focus", "fire"], ["take", "him", "down"], ["shoot", "him"]], words: ["attack"] },
};

const ORDER_NAMES = Object.keys(ORDER_CUES) as GroundOrderName[];

function hailTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

/** Any token in the stream a plausible hearing of `word`? */
function heardWord(tokens: string[], word: string): boolean {
  return tokens.some((t) => tokenClose(t, word));
}

/** A fuzzy contiguous run of `phrase` anywhere in the stream? */
function heardPhrase(tokens: string[], phrase: string[]): boolean {
  outer: for (let i = 0; i + phrase.length <= tokens.length; i++) {
    for (let k = 0; k < phrase.length; k++) {
      if (!tokenClose(tokens[i + k], phrase[k])) continue outer;
    }
    return true;
  }
  return false;
}

function scoreOrder(tokens: string[], cues: OrderCues): number {
  let score = 0;
  for (const p of cues.phrases) if (heardPhrase(tokens, p)) score = Math.max(score, 10);
  for (const w of cues.words) if (heardWord(tokens, w)) score += 4;
  if (cues.companions && cues.companions.some((c) => heardWord(tokens, c))) score += 3;
  return score;
}

/** The squad a hail names: "squad" (or a fuzzy hearing of it) followed
 *  by a digit, a number word ("squad one"), or a squad-slot homophone
 *  ("squad won", "squad to"). Null when no squad is named. */
function hailSquad(tokens: string[]): number | null {
  for (let i = 0; i + 1 < tokens.length; i++) {
    if (!tokenClose(tokens[i], "squad")) continue;
    const next = tokens[i + 1];
    if (/^\d+$/.test(next)) return parseInt(next, 10);
    const byWord = NUMBER_WORD_VALUES[next];
    if (byWord !== undefined) return byWord;
    const byHomophone = SQUAD_SLOT_HOMOPHONES[next];
    if (byHomophone !== undefined) return byHomophone;
  }
  return null;
}

export interface HailParse {
  squad: number | null;
  order: string | null;
  coverMe: boolean;
  /** When no order cleared the bar: the 2–3 nearest orders (best
   *  first) for the did-you-mean chips. Empty when nothing was close. */
  candidates: GroundOrderName[];
}

export function parseHail(text: string): HailParse {
  const tokens = hailTokens(text);
  // COVER ME — the headline hail; its two words, fuzzily heard, are it.
  for (let i = 0; i + 1 < tokens.length; i++) {
    if (tokenClose(tokens[i], "cover") && tokenClose(tokens[i + 1], "me")) {
      return { squad: null, order: null, coverMe: true, candidates: [] };
    }
  }
  const squad = hailSquad(tokens);
  const scored = ORDER_NAMES
    .map((name) => ({ name, score: scoreOrder(tokens, ORDER_CUES[name]) }))
    .sort((a, b) => b.score - a.score);
  const best = scored[0];
  const runnerUp = scored[1];
  // Patrol's two axes share one stem and tie whenever no direction word
  // separates them: the direction words ARE the tiebreak, and no
  // direction heard → the standing default (east–west), as before.
  if (
    best && runnerUp && best.score >= 7 && best.score === runnerUp.score
    && [best.name, runnerUp.name].includes("patrol-ew")
    && [best.name, runnerUp.name].includes("patrol-ns")
  ) {
    const ew = heardWord(tokens, "east") || heardWord(tokens, "west");
    const ns = heardWord(tokens, "north") || heardWord(tokens, "south");
    const order = ns && !ew ? "patrol-ns" : "patrol-ew";
    return { squad, order, coverMe: false, candidates: [] };
  }
  if (best && best.score >= 7 && best.score > (runnerUp?.score ?? 0)) {
    return { squad, order: best.name, coverMe: false, candidates: [] };
  }
  // No clean winner: the near misses (partial credit only) are the
  // did-you-mean candidates — presented, never executed.
  const near = scored.filter((s) => s.score >= 3 && s.score < 10).slice(0, 3).map((s) => s.name);
  // A shared-stem tie (hold + ?, report + ?) surfaces BOTH readings.
  const tied = scored.filter((s) => s.score === best?.score && s.score >= 3).slice(0, 3).map((s) => s.name);
  const candidates = [...new Set([...tied, ...near])].slice(0, 3);
  return { squad, order: null, coverMe: false, candidates };
}

/** Route a typed hail. CALL AND VERIFY: no squad named, or an order the
 *  radio cannot name, asks back — it never guesses. A wiped squad's hail
 *  returns silence and logs NOTHING from that squad. A near-miss order
 *  returns the nearest candidates ("suggest") and the radio says plainly
 *  it didn't catch the order — the surface offers the chips. */
export function hail(
  p: PartyState, scene: GroundScene, fight: FightState | null, hero: Pose, text: string,
  targetId?: string | null,
): HailResult {
  p.log.push({ from: "commander", key: "ground.comms.hailRaw", params: { text } });
  const parsed = parseHail(text);
  if (parsed.coverMe) { orderCoverMe(p, hero); return { kind: "ack", squad: 0 }; }
  if (parsed.squad === null) { say(p, 0, "ground.comms.sayAgainSquad"); return { kind: "ambiguous", key: "ground.comms.sayAgainSquad" }; }
  if (!parsed.order) {
    if (parsed.candidates.length > 0) {
      say(p, parsed.squad, "ground.comms.didYouMean", { n: parsed.squad });
      return { kind: "suggest", squad: parsed.squad, candidates: parsed.candidates };
    }
    say(p, parsed.squad, "ground.comms.sayAgainOrder", { n: parsed.squad });
    return { kind: "ambiguous", key: "ground.comms.sayAgainOrder" };
  }
  return giveOrder(p, scene, fight, parsed.squad, parsed.order as never, targetId);
}

/** Hurt a squad (the Chorus can shoot back at bodies on the ground). */
export function damageSquad(p: PartyState, n: number, dmg: number): void {
  const s = p.squads.find((q) => q.n === n); if (!s) return;
  const was = squadWiped(s);
  const m = s.members.find((mm) => mm.hp01 > 0); if (m) m.hp01 = Math.max(0, m.hp01 - dmg);
  if (dmg > 0) s.hurtAt = p.t; // the squad remembers being under fire
  if (!was && squadWiped(s)) { s.firing = false; s.defensiveFire = false; p.events.push({ type: "squad-wiped", squad: n }); }
}

// ---- the party exchange (SQUADS TAKE FIRE) --------------------------------
//
// Ground fix wave, item 4 engine half (owner's ground walk, Oct 27
// 2026: "my troops DO NOT FIRE BACK or defend me — they only follow").
// Before this, damageSquad was called ONLY from tests: nothing in the
// live fight ever shot the party. Incoming fire runs on the fight's
// OWN exchange cadence (EXCHANGE_TICK_S 0.28) with the fight's OWN
// damage language (rifleTickRoll × tier ratio × ATTRITION_SCALE, the
// governor's per-squad tick cap) — no second damage economy.
//
// SEAM: stepFight knows nothing of the party, and ground-fight
// importing this file would be circular (this file imports the
// fight). stepParty already receives (party, hero, scene, fight) from
// the coordinator every frame, so the exchange resolves here, on the
// accumulator below. This function is exported so a future fight/
// coordinator seam can call the same resolution directly.

/** Can this Chorus body shoot at (x, z) right now — inside its own
 *  kind's reach (TROOP_RANGE_M, troops.ts — the Consistent Range table
 *  both sims read) with a clear line? The line is the judge's full
 *  sight law: concrete AND land (a crest hides a squad exactly as it
 *  hides the hero). `targetLocalHeight` is the target's center mass
 *  above its own ground (the hero's standing profile, or a troop's). */
function canShootAt(
  m: ChorusMember, x: number, z: number, boxes: GroundBox[],
  heightKey: string, targetLocalHeight: number,
): boolean {
  return Math.hypot(x - m.x, z - m.z) <= troopRangeM(m.kind)
    && sightClear(heightKey, m.x, m.z, x, z, boxes, memberEyeHeight(m.kind), targetLocalHeight);
}

/** Resolve ONE exchange tick of Chorus fire landing ON the party.
 *
 *  Each living Chorus rifle engages the nearest party body it can see
 *  inside its reach. The hero's share of that fire stays stepFight's
 *  line — a squad collects the shot only when it is the shooter's
 *  nearest bearing body (or the only one), which is what
 *  "distribution" means on real ground: the forward body draws the
 *  fire. Damage lands through damageSquad, summed per squad and
 *  capped by the governor's per-squad tick cap, so cover costs but
 *  no tick burst-wipes a squad. Every shot that lands is reported as
 *  a squad-hit event — fire on his troops is as visible as fire on
 *  him (the view draws the tracer; the shooter's voice sounds). */
export function resolvePartyExchange(
  p: PartyState, hero: Pose, scene: GroundScene, fight: FightState,
): void {
  const boxes = scene.boxes;
  const incoming = new Map<number, number>();
  for (const m of fight.members) {
    if (m.state === "dead") continue;
    const heroDist = canShootAt(m, hero.x, hero.z, boxes, fight.heightKey, STAND_TARGET_HEIGHT)
      ? Math.hypot(hero.x - m.x, hero.z - m.z) : Infinity;
    let best: Squad | null = null;
    let bestD = Infinity;
    for (const s of p.squads) {
      if (squadWiped(s)) continue;
      if (!canShootAt(m, s.x, s.z, boxes, fight.heightKey, memberTargetHeight(s.kind))) continue;
      const d = Math.hypot(s.x - m.x, s.z - m.z);
      if (d < bestD) { best = s; bestD = d; }
    }
    if (best && bestD < heroDist) {
      const amt = ((rifleTickRoll(fight.rng()) * tierPowerMult(m.tier)) / tierPowerMult(1)) * ATTRITION_SCALE;
      incoming.set(best.n, (incoming.get(best.n) ?? 0) + amt);
      const mi = best.members.findIndex((mm) => mm.hp01 > 0);
      if (mi >= 0) {
        const mp = memberPos(best, mi);
        p.events.push({ type: "squad-hit", squad: best.n, member: mi, kind: m.kind, x: m.x, z: m.z, tx: mp.x, tz: mp.z });
      }
    }
  }
  for (const [n, total] of incoming) {
    const s = p.squads.find((q) => q.n === n);
    if (!s) continue;
    damageSquad(p, n, Math.min(total, squadTickCap(squadAlive(s))));
  }
}

// ---- PARTY FIRE — the troops fight back (owner's grade walk, Nov 2 2026) ---
//
// Hans, on TEST 4bbbcdf, standing in the ground fight getting
// pummeled: "why aren't the troops that are covering me firing back?"
// The fix-wave exchange above DID answer on paper — one rifle roll
// per squad per tick, dealt in total darkness: no event, no tracer,
// no muzzle flash, no sound, and its target test read the ENEMY's
// range table instead of the squad's own (a 100 m squad could wound
// a Longeye standing 300 m away, because the Longeye could reach
// IT). On the owner's tablet the cover stood silent and still, and
// he graded it exactly as it looked. This is the rebuilt fire line:
//
//   • EVERY LIVING MEMBER IS A RIFLE — the battle scene's parity
//     (a squad of three fires three rifles, not one roll wearing a
//     squad's name), priced on the judge's own rifle line.
//   • THE RANGE LAW READS THE SHOOTER'S TABLE: a member fires only
//     at a target inside HIS squad's kind reach (TROOP_RANGE_M —
//     Bulwark/Reaver 100) with a clear line from the squad. The
//     enemy's reach decides whether the enemy may shoot, never
//     whether the squad may answer.
//   • PRIORITY (the owner's ask, verbatim shape): first, whatever is
//     SHOOTING THE HERO; then whatever is shooting his squads; a
//     hostile engaging nobody draws no defensive fire — the party
//     never opens a fight on its own (the patrol contact rule's
//     spirit, everywhere). ORDERED fire (engage / cover-fire) needs
//     no provocation: the nearest reachable hostile.
//   • SPORADIC, NEVER UNISON: each member fires on his own clock —
//     phase-staggered at formation, jitter-reset after every shot.
//   • THE GOVERNOR STILL GOVERNS: all party damage on the patrol in
//     one exchange window is capped at squadTickCap(alive) — the
//     same cap the hero's shots answer to. No burst wipes.
//   • EVERY SHOT IS REPORTED (squad-shot) — because it fired, it is
//     seen and heard (sound-truth law). HOLD FIRE stays absolute;
//     EXTRACT keeps its hands on the hero; a squad inside a bunker
//     is inside; the wiped are silent.
//   • THE SHIELD SQUAD (COVER ME's cover-shield) does not lay fire —
//     its job is its body between the threat and the hero. It answers
//     ONLY fire directed at itself (hurtAt, fresh), never the hero's
//     fight: cover that shoots is a firing line, cover that stands
//     is a shield — the ruling named them as two different jobs.

/** How long a squad remembers being under fire (seconds) — the
 *  shield squad's answer window and nothing else's. */
export const UNDER_FIRE_MEMORY_S = 1.6;

/** How long the designated target may stay out of the squad's reach
 *  before the mark lapses (seconds, pencil) — "leaves range for
 *  good": a victim who breaks away and STAYS away is released; one
 *  who ducks behind concrete for a breath is still marked when he
 *  shows again. */
export const DESIGNATION_LOST_S = 4;

/** Can THIS SQUAD shoot at m — inside the squad's OWN kind reach
 *  with a clear line from the squad's ground? (The range law reads
 *  the shooter's table — see the header above.) */
function shootableBy(s: Squad, m: ChorusMember, boxes: GroundBox[], heightKey: string): boolean {
  return Math.hypot(m.x - s.x, m.z - s.z) <= troopRangeM(s.kind)
    && sightClear(heightKey, s.x, s.z, m.x, m.z, boxes, memberEyeHeight(s.kind), memberTargetHeight(m.kind));
}

/** The squad's target this frame, by doctrine (see the header):
 *  ordered fire takes the nearest reachable hostile; defensive fire
 *  answers whoever is shooting the hero first, then whoever is
 *  shooting his squads; the shield squad answers only its own
 *  attackers, and only while their fire is fresh on it. */
function pickPartyTarget(
  s: Squad, p: PartyState, hero: Pose, fight: FightState, boxes: GroundBox[], ordered: boolean,
): ChorusMember | null {
  const reach = fight.members.filter((m) => m.state !== "dead" && shootableBy(s, m, boxes, fight.heightKey));
  if (reach.length === 0) return null;
  const nearest = (list: ChorusMember[]): ChorusMember | null =>
    list.reduce<ChorusMember | null>(
      (a, m) => (a === null || Math.hypot(m.x - s.x, m.z - s.z) < Math.hypot(a.x - s.x, a.z - s.z) ? m : a),
      null,
    );
  if (ordered) return nearest(reach);
  if (s.order === "cover-shield") {
    if (p.t - s.hurtAt > UNDER_FIRE_MEMORY_S) return null;
    return nearest(reach.filter((m) => canShootAt(m, s.x, s.z, boxes, fight.heightKey, memberTargetHeight(s.kind))));
  }
  const heroThreats = reach.filter((m) => canShootAt(m, hero.x, hero.z, boxes, fight.heightKey, STAND_TARGET_HEIGHT));
  if (heroThreats.length > 0) return nearest(heroThreats);
  const squadThreats = reach.filter((m) =>
    p.squads.some((q) => !squadWiped(q) && canShootAt(m, q.x, q.z, boxes, fight.heightKey, memberTargetHeight(q.kind))));
  if (squadThreats.length > 0) return nearest(squadThreats);
  return null;
}

/** Land one party rifle's damage on a Chorus member — the same kill
 *  bookkeeping heroShoot keeps (hit flash, the fall, the win),
 *  through the fight's own event ledger. */
function strikeTarget(fight: FightState, target: ChorusMember, dmg: number): void {
  if (dmg <= 0 || target.state === "dead") return;
  target.hp01 = Math.max(0, target.hp01 - dmg);
  target.sinceHit = 0;
  if (target.hp01 <= 0) {
    target.state = "dead";
    target.sinceDeath = 0;
    fight.events.push({ type: "enemy-down", memberId: target.id, kind: target.kind, x: target.x, z: target.z });
    if (fight.phase === "fighting" && aliveCount(fight) === 0) {
      fight.phase = "won";
      fight.events.push({ type: "won" });
    }
  }
}

/** Which fire doctrine governs this squad right now — ordered,
 *  defensive, or none (hold-fire absolute, extract hands-full,
 *  in-bunker inside, wiped silent). */
function fireMode(s: Squad): "ordered" | "defensive" | null {
  if (squadWiped(s) || s.insideBunkerId) return null;
  switch (s.order) {
    case "engage": case "cover-fire": case "attack": return "ordered";
    case "hold-fire": case "extract": case "in-bunker": return null;
    default: return "defensive";
  }
}

/** Advance the party's fire one frame: pick each squad's target by
 *  doctrine, run every living member's own fire clock, and land the
 *  shots that come due — each reported as a squad-shot event the
 *  view turns into a tracer, a flash, and the member's kind voice. */
export function stepPartyFire(
  p: PartyState, step: number, hero: Pose, scene: GroundScene, fight: FightState,
): void {
  const boxes = scene.boxes;
  // The governor's window for the party's fire, on the fight's own
  // exchange cadence: inside one window the patrol can lose at most
  // squadTickCap(alive) to ALL party rifles combined — the same cap
  // the hero's shots answer to in heroShoot.
  p.outAcc += step;
  while (p.outAcc >= EXCHANGE_TICK_S) { p.outAcc -= EXCHANGE_TICK_S; p.outWindow = 0; }
  for (const s of p.squads) {
    // THE DESIGNATION OUTRANKS EVERYTHING (owner, Nov 2 2026): while
    // the mark stands, he is the squad's ONLY target — inside reach
    // he takes the fire; out of reach the squad holds its fire (the
    // others stay ignored) until he has been out of reach for
    // DESIGNATION_LOST_S, when the mark lapses. A dead mark clears
    // at once. Either way an "attack" squad whose mark is gone
    // rejoins the hero on FOLLOW; the reactive doctrines below then
    // govern it again, untouched.
    let mode = fight.phase === "fighting" ? fireMode(s) : null;
    let target: ChorusMember | null = null;
    let designated = false;
    if (s.designatedId && fight.phase !== "fighting") {
      // The fight ended under the mark (member ids repeat across
      // fights — a stale mark must never re-mark a fresh patrol).
      s.designatedId = null; s.designatedLostS = 0;
      if (s.order === "attack") s.order = "follow";
    }
    if (s.designatedId && fight.phase === "fighting" && !squadWiped(s) && !s.insideBunkerId) {
      const dm = fight.members.find((mm) => mm.id === s.designatedId);
      if (!dm || dm.state === "dead") {
        s.designatedId = null; s.designatedLostS = 0;
        if (s.order === "attack") s.order = "follow";
        mode = fireMode(s);
      } else {
        designated = true;
        mode = "ordered"; // designation is ordered fire on one named body
        if (shootableBy(s, dm, boxes, fight.heightKey)) {
          s.designatedLostS = 0;
          target = dm;
        } else {
          s.designatedLostS += step;
          if (s.designatedLostS > DESIGNATION_LOST_S) {
            s.designatedId = null; s.designatedLostS = 0; designated = false;
            if (s.order === "attack") s.order = "follow";
            mode = fireMode(s);
          }
        }
      }
    }
    if (!designated) {
      target = mode ? pickPartyTarget(s, p, hero, fight, boxes, mode === "ordered") : null;
    }
    s.targetId = target?.id ?? null;
    if (!target) {
      // No target: the clocks decay only to each man's formation
      // stagger, so when a target steps into reach the squad's first
      // shots land spread across the stagger — never a volley.
      s.members.forEach((m, mi) => {
        if (m.hp01 > 0) m.nextShotIn = Math.max(m.nextShotIn - step, MEMBER_PHASE_S[mi] ?? 0.1);
      });
      // The muzzle truth still applies (a squad whose target just
      // fell reads "firing" for the beat its last rounds are in).
      s.firing = s.members.some((m) => m.hp01 > 0 && m.sinceShot < 0.35);
      s.defensiveFire = mode === "defensive" && s.firing;
      continue;
    }
    for (let mi = 0; mi < s.members.length; mi++) {
      if (target.state === "dead") break; // a later member does not shoot a corpse
      const m = s.members[mi];
      if (m.hp01 <= 0) continue;
      m.nextShotIn -= step;
      if (m.nextShotIn > 0) continue;
      // FIRE — one rifle, the judge's line, the governor's room.
      const roll = rifleTickRoll(fight.rng());
      const raw = ((roll * tierPowerMult(1)) / tierPowerMult(target.tier)) * ATTRITION_SCALE;
      const room = Math.max(0, squadTickCap(aliveCount(fight)) - p.outWindow);
      const dmg = Math.min(raw, room);
      p.outWindow += dmg;
      m.sinceShot = 0;
      m.nextShotIn = EXCHANGE_TICK_S * (0.7 + fight.rng() * 0.7); // his own timing, never the squad's
      s.shotsFired++;
      const mp = memberPos(s, mi);
      p.events.push({
        type: "squad-shot", squad: s.n, member: mi, kind: s.kind,
        x: mp.x, z: mp.z, tx: target.x, tz: target.z, targetId: target.id,
      });
      strikeTarget(fight, target, dmg);
    }
    // `firing` tells the truth about the muzzle, not the intention:
    // a squad is firing when one of its men has actually loosed a
    // round in the last beat (a patrol that has only just announced
    // contact is NOT firing yet — announce first, then engage).
    s.firing = s.members.some((m) => m.hp01 > 0 && m.sinceShot < 0.35);
    s.defensiveFire = mode === "defensive" && s.firing;
  }
}

// ---- the step ---------------------------------------------------------------
export function stepParty(
  p: PartyState, dt: number, hero: Pose, scene: GroundScene, fight: FightState | null,
  bounds?: WorldRimBounds,
): PartyEvent[] {
  const step = Math.max(0, Math.min(dt, 0.1));
  p.t += step;
  if (fight && fight.phase === "fallen") p.heroDown = true;
  for (const s of p.squads) {
    if (squadWiped(s)) { s.firing = false; continue; }
    for (const m of s.members) m.sinceShot += step; // the view's muzzle-flash clock
    switch (s.order) {
      case "cover-shield": {
        // Shield: stand between the hero and the nearest seen threat,
        // else at his shoulder — and travel there at real speed.
        const threat = fight?.members.find((m) => m.state !== "dead");
        let tx = hero.x - Math.sin(hero.yaw) * -2.2, tz = hero.z - Math.cos(hero.yaw) * -2.2;
        if (threat) {
          const d = Math.hypot(threat.x - hero.x, threat.z - hero.z) || 1;
          tx = hero.x + ((threat.x - hero.x) / d) * 2.2; tz = hero.z + ((threat.z - hero.z) / d) * 2.2;
        }
        moveToward(s, tx, tz, step, scene.boxes, bounds);
        break;
      }
      case "cover-fire": s.firing = true; break;
      case "hold-entry": case "hold-position": case "hold-fire": case "defensive":
        // Held squads stand where they are. Whether they SHOOT is
        // the fire step's word (stepPartyFire below owns `firing` and
        // `defensiveFire` each frame) — not this case's to erase.
        break;
      case "return-bunker": case "occupy": {
        // Entering IS the order: the target bunker's own box is the
        // doorway, not a wall, for the squad ordered inside it (every
        // OTHER box still blocks — the path around the field is real).
        const doorBoxes = scene.boxes.filter((b) => b.bunkerId !== s.homeBunkerId);
        if (moveToward(s, s.targetX, s.targetZ, step, doorBoxes, bounds)) {
          const b = boxFor(scene, s.homeBunkerId);
          if (b && Math.abs(s.x - b.cx) <= b.hw && Math.abs(s.z - b.cz) <= b.hd) {
            s.insideBunkerId = b.bunkerId ?? null; s.order = "in-bunker"; s.firing = false;
            p.events.push({ type: "entered-bunker", squad: s.n, bunkerId: b.bunkerId ?? "" });
          }
        }
        break;
      }
      case "in-bunker": break; // STAYS — the whole point of the order
      case "patrol": {
        if (s.patrolRoute && s.patrolRoute.length >= 2) {
          // THE ROUTE WALK (owner, Nov 26 2026): forward through
          // his points in the order he placed them (1→2→3→4),
          // then REVERSE back down the same points (4→3→2→1) —
          // a back-and-forth patrol along his route, never a
          // jump back to the start, never an axis line.
          const last = s.patrolRoute.length - 1;
          const wpi = Math.max(0, Math.min(last, s.patrolWp));
          const wp = s.patrolRoute[wpi];
          if (moveToward(s, wp.x, wp.z, step, scene.boxes, bounds)) {
            let next = wpi + s.patrolDir;
            if (next > last) { s.patrolDir = -1; next = last - 1; }
            else if (next < 0) { s.patrolDir = 1; next = 1; }
            s.patrolWp = Math.max(0, Math.min(last, next));
          }
        } else {
          const axis = s.patrolAxis ?? "EW";
          const range = 60;
          const anchor = axis === "EW" ? s.z : s.x;
          const cur = axis === "EW" ? s.x : s.z;
          let target = cur + s.patrolDir * 10;
          if (cur > range - 1) s.patrolDir = -1;
          if (cur < -range + 1) s.patrolDir = 1;
          target = cur + s.patrolDir * 10; void anchor;
          if (axis === "EW") moveToward(s, target, s.z, step, scene.boxes, bounds);
          else moveToward(s, s.x, target, step, scene.boxes, bounds);
        }
        // PATROL CONTACT RULE: spot → announce FIRST → defensive, never offensive.
        const r = spotReport(s, fight, scene.boxes);
        if (r && !s.patrolAnnounced) {
          s.patrolAnnounced = true; s.order = "defensive"; s.firing = false;
          // ANNOUNCE FIRST, made mechanical: the report goes out
          // before the squad's first defensive round — every man's
          // fire clock waits at least one exchange tick behind it.
          for (const m of s.members) m.nextShotIn = Math.max(m.nextShotIn, EXCHANGE_TICK_S);
          say(p, s.n, "ground.comms.spotReport", { n: s.n, count: r.count, kinds: r.kinds.join(", "), x: Math.round(r.x), z: Math.round(r.z), move: r.moving ? "advancing" : "holding" });
          p.events.push({ type: "spot-report", squad: s.n });
        }
        break;
      }
      case "engage": s.firing = true; break;
      case "attack": break; // stands its ground and shoots the mark — the fire step owns the rest
      case "follow": {
        const d = Math.hypot(hero.x - s.x, hero.z - s.z);
        if (d > 3.5) moveToward(s, hero.x, hero.z, step, scene.boxes, bounds); // his shadow: moves when he moves
        break;
      }
      case "extract": {
        const fall = fight?.fall ?? { x: hero.x, z: hero.z };
        if (s.extractPhase === "to-hero") {
          if (moveToward(s, fall.x, fall.z, step, scene.boxes, bounds)) s.extractPhase = "pickup";
        } else if (s.extractPhase === "pickup") {
          s.pickupT += step;
          if (s.pickupT > 1.2) { s.extractPhase = "to-door"; s.carryingHero = true; }
        } else if (s.extractPhase === "to-door") {
          if (moveToward(s, scene.door.x, scene.door.z - 1, step, scene.boxes, bounds) || atDoor(scene, s.x, s.z)) {
            s.extractPhase = "done"; s.carryingHero = false; s.order = "idle";
            p.heroRecovered = true; p.heroDown = false;
            say(p, s.n, "ground.comms.heroHome", { n: s.n });
            p.events.push({ type: "hero-recovered", squad: s.n });
          }
        }
        break;
      }
      case "idle": break;
    }
  }
  // The party exchange, on the fight's own tick: Chorus fire lands on
  // the squads. Runs after the movement/orders step so a squad that
  // stepped into the band this frame is honestly in it.
  if (fight && fight.phase === "fighting") {
    p.exchangeAcc += step;
    while (p.exchangeAcc >= EXCHANGE_TICK_S && fight.phase === "fighting") {
      p.exchangeAcc -= EXCHANGE_TICK_S;
      resolvePartyExchange(p, hero, scene, fight);
    }
  }
  // The party's OWN fire — every member a rifle on his own clock,
  // answered under the doctrines in stepPartyFire (ordered fire needs
  // no provocation; defensive fire answers whoever is shooting the
  // hero or his squads; the old silent 0.11×dt drip that "landed"
  // covering fire with no shot, no sound, and no event is GONE —
  // fire that cannot be seen or heard is not fire, per the owner's
  // Nov 2 grade). After the exchange, so a squad hit this tick has
  // its hurtAt fresh when the shield doctrine reads it.
  if (fight) stepPartyFire(p, step, hero, scene, fight);
  const out = p.events; p.events = []; return out;
}
