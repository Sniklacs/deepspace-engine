// ============================================================================
// THE GROUND RADAR DISC (owner, Nov 2 2026 ~22:12 EST: "the only thing
// I'm missing is some kind of a radar or something so I can see where I
// am on a map overall").
//
// THE SHAPE: an always-on disc in the ground view. The HERO stands at
// its center with a heading cone on his facing; north is up, on the
// same compass truth the header chip reads (compassDeg). Around him,
// the whole war in one picture: his bunkers, enemy-held bunkers, empty
// bunkers, his standing turrets, his forward bases — and, while the
// Optics are up with a gun selected, that gun's RANGE RING around its
// own position with every enemy presence inside it lit.
//
// SCALE HONESTY: the disc is hero-centered and fits the WHOLE
// beachhead — the rim sits at the farthest beachhead corner from the
// hero, so the entire bunker line is always on the glass and the rim's
// distance is labeled in plain meters. The ring is drawn at that same
// scale in TRUE meters (TURRETS[kind].rangeM, the roster's one table);
// if it overflows the disc it clips at the rim — the world is never
// shrunk to flatter the gun.
//
// SATELLITE HONESTY binds, as it binds every read of this war:
// presence, never a headcount. Bunker blips carry a holder COLOR and
// nothing else — no troop counts, no garrison numbers, no depot
// figures. Fight contacts appear ONLY through the counting sense's own
// gate (ground-radar.ts: a Radar Tower standing on ground the viewer
// holds), and then as anonymous dots — the caller passes the gated set
// in; this module never widens it.
//
// COORDINATES: two spaces meet here and both are the game's own.
// Ground-scene meters (hero pose, turret boxes, fight bodies) live on
// the compressed field (ground-model FIELD_W × FIELD_D via
// normToMeters). True beachhead meters run sectors × 1,609.34 across
// and one section deep — bunkerDistanceM's grid. The disc plots TRUE
// meters, so a 4,828 m Trebuchet ring means the same thing on the
// glass as it does on the roster.
// ============================================================================

import { TURRETS, type Beachhead, type TurretKind } from "../war/beachheads";
import { FIELD_D, FIELD_W, compassDeg, type HolderKind } from "./ground-model";
import type { HeroPresenceReading } from "./ground-hero-presence";

/** One section's width in meters — the beachhead grid's own unit
 *  (bunkerDistanceM, war/beachheads.ts). */
export const SECTION_M = 1609.34;

/** A point on the disc: rim = 1.0, +x east, +y DOWN the glass (screen
 *  convention — north is −y). The hero is always (0, 0). */
export interface DiscPoint {
  x: number;
  y: number;
}

export interface DiscBlip {
  id: string;
  at: DiscPoint;
  /** Inside the selected gun's reach (only computed when a gun is
   *  selected; always false otherwise). */
  inRange: boolean;
  /** FULL-NAV RANGE READOUT (owner, Nov 9 2026 — the scope reads
   *  like a fighter jet's: how far away things are): the mark's
   *  distance from the hero in TRUE beachhead meters, present only
   *  when the caller asks for ranges AND the mark's place is one
   *  the radar lawfully knows exactly (his own assets, holder
   *  presence on public ground, tower-gated contacts, and his own
   *  waypoints). Enemy-hero PRESENCE never carries one — the field
   *  does not exist on its sector type, by law. */
  rangeM?: number;
}

/** One of the viewer's own WAYPOINTS on the glass (owner, Nov 9
 *  2026: player-set navigation marks): his mark, his place — exact
 *  like every asset of his. The active mark is flagged so the
 *  glass can crown the one he is navigating to. */
export interface DiscWaypointBlip extends DiscBlip {
  name: string;
  active: boolean;
}

export interface DiscBunkerBlip extends DiscBlip {
  holder: HolderKind;
}

/** One of the viewer's own machines on the glass (owner, Nov 6 2026:
 *  "I didn't know where my buggy is" — his own assets read EXACT:
 *  kind + true place. Enemies never get this treatment: they stay
 *  anonymous contacts below). */
/** One enemy-hero presence warning in disc polar geometry:
 *  midDeg is the sector's center bearing (disc frame: 0 = up =
 *  north, clockwise — the frame every blip already plots in),
 *  rIn/rOut the band's radii in rim units. */
export interface DiscPresenceSector {
  id: string;
  firmness: number;
  midDeg: number;
  halfWidthDeg: number;
  rIn: number;
  rOut: number;
}

/** An avatar's relationship to the viewer (THE COLOR LAW). The
 *  enemy is absent BY TYPE: an enemy individual is a contact (a
 *  plain red dot), never an avatar — presence law, no exceptions. */
export type AvatarRelation = "mine" | "aligned" | "neutral";

export interface DiscVehicleBlip extends DiscBlip {
  kind: "buggy" | "ship";
  /** THE COMMAND SHIP (owner refinement, Nov 8 2026): a ship blip
   *  flagged commandShip is the command ship — she wears the
   *  pentagon CROWNED (a halo above it, or a small dot — the
   *  owner's tap-pick between the two crowns is pending). This
   *  flag is the crown's named slot: until the pick lands the
   *  glass draws the pentagon plain for her too, and no other
   *  drawing. Ordinary ships never carry the flag. */
  commandShip?: boolean;
}

export interface RadarDiscModel {
  /** True meters from the hero to the rim — the farthest beachhead
   *  corner. The caption under the glass reads this number. */
  rimM: number;
  /** THE DOOR (NO DEATH-DODGE, owner Nov 6 2026): the command
   *  center's door — the ONLY way off the ground — plotted on the
   *  glass like his own assets: exact place, always. The door stands
   *  on the beachhead itself, so the whole-front scale always holds
   *  it inside the rim; there is no range at which it honestly
   *  vanishes. Null only when the caller hands in no door (a ground
   *  without a command center — none exists today). */
  door: DiscPoint | null;
  /** The hero's facing as a compass bearing (0 N · 90 E · 180 S). */
  headingDeg: number;
  /** The hero's stand in normalized beachhead coords — the wide
   *  view's own grid, for the tap that centers the map on him. */
  heroNorm: { x: number; y: number };
  /** The beachhead's own rectangle on the glass — its four corners
   *  (shore-west, shore-east, rear-east, rear-west): the front's edge,
   *  drawn so the picture reads as a MAP, not a scatter. Each corner
   *  sits inside the rim by the rim's own construction. */
  frame: DiscPoint[];
  bunkers: DiscBunkerBlip[];
  /** The viewer's OWN standing turrets (small marks). */
  turrets: DiscBlip[];
  /** The viewer's OWN machines — exact kind, exact place (his
   *  assets are his to find). */
  vehicles: DiscVehicleBlip[];
  /** The viewer's OWN squads, one mark per squad at its stand —
   *  his troops are his; the mark is the squad's place, not a
   *  headcount of its members. */
  troops: DiscBlip[];
  /** AVATARS (owner, Nov 8 2026: "I want heroes on the radar,
   *  marked — avatars, player avatars"): individual people standing
   *  on the ground, one PERSON mark each, colored by the
   *  relationship law — his own in emerald, ALIGNED purple, NEUTRAL
   *  blue. There is NO enemy relation in this type, on purpose:
   *  enemy heroes stay plain red presence dots (the contacts
   *  below) under the standing presence law — no kind reveal, no
   *  exception built. Where a squad's members stand individually
   *  (the party's memberOffset stands), the caller hands the
   *  members in HERE and not as a squad unit — the finer truth
   *  replaces the coarser mark; a squad inside a bunker, whose
   *  members do not stand, keeps its unit mark in troops. */
  avatars: (DiscBlip & { relation: AvatarRelation })[];
  bases: DiscBlip[];
  /** Tower-gated fight contacts (anonymous presence dots). */
  contacts: DiscBlip[];
  /** The viewer's own waypoints — navigation marks, exact. */
  waypoints: DiscWaypointBlip[];
  /** ENEMY HERO PRESENCE (owner, Nov 8 2026 — presence, not
   *  precision): one warning sector per tracked enemy hero, in
   *  disc polar geometry — a bearing sector and a radius BAND on
   *  the glass's own compression. There is no point in this type:
   *  a hero's position exists on the glass only as firmly as his
   *  own actions have revealed it (ground-hero-presence). */
  heroPresence: DiscPresenceSector[];
  /** The selected optics gun's reach, drawn around the GUN (which
   *  stands on its bunker). r is in rim units and may exceed 1 — the
   *  glass clips it, the world does not shrink. Null = no gun seat
   *  selected (the God's Eye stands in orbit: it has no ground ring). */
  ring: { cx: number; cy: number; r: number; kind: TurretKind; rangeM: number } | null;
}

export interface RadarDiscInput {
  beachhead: Beachhead;
  viewerColonyId: string;
  /** Hero pose in ground-scene meters (poseRef / scene.spawn). */
  hero: { x: number; z: number; yaw: number };
  /** Bunker stands in NORMALIZED coords with their holder verdict —
   *  the caller resolves these from the beachhead (or, on a demo
   *  beachhead, from the scene's boxes) so the glass and the ground
   *  never disagree about whose ground is whose. */
  bunkers: readonly { id: string; nx: number; ny: number; holder: HolderKind }[];
  /** The viewer's own standing turrets, ground-scene meters. */
  turrets: readonly { id: string; x: number; z: number }[];
  /** The viewer's own machines, ground-scene meters (optional —
   *  grounds without vehicles pass none). */
  vehicles?: readonly { id: string; kind: "buggy" | "ship"; x: number; z: number; commandShip?: boolean }[];
  /** The viewer's own squad stands, ground-scene meters. */
  troops?: readonly { id: string; x: number; z: number }[];
  /** Individual avatars standing on the ground, ground-scene
   *  meters, each with its relationship to the viewer. Enemy
   *  individuals are NEVER handed in here — they arrive, if the
   *  tower gate passes them, as anonymous contacts. */
  avatars?: readonly {
    id: string;
    x: number;
    z: number;
    relation: AvatarRelation;
    /** The vehicle this hero is SEATED in, if any (owner, Nov 8
     *  2026: "if we see a buggy or a ship on the radar, there's
     *  only one person commanding it really") — a seated hero
     *  draws NO avatar mark of his own: the machine's mark carries
     *  his presence, and presence counting treats one machine as
     *  one commander. The model drops a seated avatar whose
     *  machine stands in the same input. */
    seatedIn?: string;
  }[];
  /** Forward bases in normalized coords. */
  bases: readonly { id: string; nx: number; ny: number }[];
  /** Enemy-hero presence readings (ground-hero-presence), ALREADY
   *  tracked by the caller from tower-gated observations — scene
   *  meters + compass bearing, never a position. */
  heroPresence?: readonly HeroPresenceReading[];
  /** Fight contacts in ground-scene meters — ALREADY gated by the
   *  caller through the counting sense (radarRead). Pass [] when no
   *  tower stands; this module trusts the gate it is handed. */
  contacts: readonly { id: string; x: number; z: number }[];
  /** The viewer's own waypoints in ground-scene meters (optional —
   *  grounds without the nav wiring pass none). */
  waypoints?: readonly { id: string; name: string; x: number; z: number; active: boolean }[];
  /** FULL-NAV RANGES (owner, Nov 9 2026): when true, every mark
   *  whose place the radar lawfully knows carries its true-meter
   *  distance on the blip (rangeM), for the glass to read out.
   *  Absent/false = the minimal picture, no numbers. */
  ranges?: boolean;
  /** The selected optics gun (scene meters). Null when no seat is
   *  selected or the seat is the God's Eye. */
  gun: { kind: TurretKind; x: number; z: number } | null;
  /** The command center's door, ground-scene meters (scene.door).
   *  Optional only so older callers keep compiling — GroundView
   *  always hands it in. */
  door?: { x: number; z: number } | null;
}

/** Ground-scene meters → normalized beachhead coords (normToMeters
 *  run backwards — the one conversion, shared by every plot). */
export function sceneToNorm(x: number, z: number): { nx: number; ny: number } {
  return { nx: x / FIELD_W + 0.5, ny: z / FIELD_D + 0.5 };
}

/** Normalized coords → TRUE beachhead meters (bunkerDistanceM's grid:
 *  sectors × section across, one section deep). */
export function normToTrueM(
  nx: number,
  ny: number,
  sectorCount: number,
): { x: number; z: number } {
  const spanX = Math.max(1, sectorCount) * SECTION_M;
  return { x: nx * spanX, z: ny * SECTION_M };
}

export function buildRadarDisc(input: RadarDiscInput): RadarDiscModel {
  const sectors = input.beachhead.sectors?.length ?? 1;
  const spanX = Math.max(1, sectors) * SECTION_M;
  const spanY = SECTION_M;

  const heroNorm = sceneToNorm(input.hero.x, input.hero.z);
  const heroTrue = normToTrueM(heroNorm.nx, heroNorm.ny, sectors);

  // The rim: the farthest corner of the whole beachhead from where he
  // stands. Every bunker on the front is inside it by construction.
  let rimM = 1;
  for (const cx of [0, spanX]) {
    for (const cz of [0, spanY]) {
      rimM = Math.max(rimM, Math.hypot(cx - heroTrue.x, cz - heroTrue.z));
    }
  }
  // RANGE COMPRESSION (ground-art-fix, Nov 8 2026 — Leg E conviction):
  // on the linear glass, everything the player can walk to on his own
  // ground plotted inside the inner tenth of the disc — his squad at
  // 3 m sat half a percent from center, UNDER the hero dot, and "I
  // can't find my squad" was literally true. The glass now plots
  // radius as sqrt(distance / rim): bearings stay exact, distance
  // ORDER stays true, the rim stays the rim — and the near field,
  // where a commander actually fights, opens up. Every class rides
  // the one transform (bunkers, frame, contacts, the gun's ring), so
  // the picture never disagrees with itself; the in-range flags are
  // still computed in true meters, untouched.
  const project = (tx: number, tz: number): DiscPoint => {
    const dx = tx - heroTrue.x;
    const dz = tz - heroTrue.z;
    const d = Math.hypot(dx, dz);
    if (d < 1e-9) return { x: 0, y: 0 };
    const rho = Math.sqrt(d / rimM);
    return { x: (dx / d) * rho, y: -(dz / d) * rho };
  };
  const projectNorm = (nx: number, ny: number): DiscPoint => {
    const t = normToTrueM(nx, ny, sectors);
    return project(t.x, t.z);
  };
  const projectScene = (x: number, z: number): DiscPoint => {
    const n = sceneToNorm(x, z);
    return projectNorm(n.nx, n.ny);
  };
  // The full-nav range readout: TRUE meters from the hero, on the
  // same grid the plot uses — present only when the caller asked.
  const ranges = input.ranges === true;
  const rangeOf = (tx: number, tz: number): number | undefined =>
    ranges ? Math.round(Math.hypot(tx - heroTrue.x, tz - heroTrue.z)) : undefined;
  const rangeNorm = (nx: number, ny: number): number | undefined => {
    const t = normToTrueM(nx, ny, sectors);
    return rangeOf(t.x, t.z);
  };
  const rangeScene = (x: number, z: number): number | undefined => {
    const n = sceneToNorm(x, z);
    return rangeNorm(n.nx, n.ny);
  };

  // The selected gun: its true stand and its roster reach.
  let gunTrue: { x: number; z: number } | null = null;
  let rangeM = 0;
  if (input.gun) {
    const n = sceneToNorm(input.gun.x, input.gun.z);
    gunTrue = normToTrueM(n.nx, n.ny, sectors);
    rangeM = TURRETS[input.gun.kind]?.rangeM ?? 0;
  }
  const inReach = (tx: number, tz: number): boolean =>
    gunTrue !== null && rangeM > 0 && Math.hypot(tx - gunTrue.x, tz - gunTrue.z) <= rangeM;
  const inReachNorm = (nx: number, ny: number): boolean => {
    const t = normToTrueM(nx, ny, sectors);
    return inReach(t.x, t.z);
  };
  const inReachScene = (x: number, z: number): boolean => {
    const n = sceneToNorm(x, z);
    return inReachNorm(n.nx, n.ny);
  };

  return {
    rimM,
    door: input.door ? projectScene(input.door.x, input.door.z) : null,
    headingDeg: compassDeg(input.hero.yaw),
    heroNorm: { x: heroNorm.nx, y: heroNorm.ny },
    frame: [
      project(0, 0),
      project(spanX, 0),
      project(spanX, spanY),
      project(0, spanY),
    ],
    bunkers: input.bunkers.map((b) => ({
      id: b.id,
      holder: b.holder,
      at: projectNorm(b.nx, b.ny),
      inRange: b.holder !== "mine" && b.holder !== "none" && inReachNorm(b.nx, b.ny),
      rangeM: rangeNorm(b.nx, b.ny),
    })),
    turrets: input.turrets.map((t) => ({
      id: t.id,
      at: projectScene(t.x, t.z),
      inRange: false,
      rangeM: rangeScene(t.x, t.z),
    })),
    vehicles: (input.vehicles ?? []).map((v) => ({
      id: v.id,
      kind: v.kind,
      commandShip: v.commandShip === true,
      at: projectScene(v.x, v.z),
      inRange: false,
      rangeM: rangeScene(v.x, v.z),
    })),
    troops: (input.troops ?? []).map((s) => ({
      id: s.id,
      at: projectScene(s.x, s.z),
      inRange: false,
      rangeM: rangeScene(s.x, s.z),
    })),
    avatars: (input.avatars ?? [])
      // A seated hero is carried by his machine's mark — never a
      // stacked avatar at the same stand (the one-commander law).
      .filter((a) => !(a.seatedIn && (input.vehicles ?? []).some((v) => v.id === a.seatedIn)))
      .map((a) => ({
        id: a.id,
        relation: a.relation,
        at: projectScene(a.x, a.z),
        inRange: false,
        rangeM: rangeScene(a.x, a.z),
      })),
    bases: input.bases.map((s) => ({
      id: s.id,
      at: projectNorm(s.nx, s.ny),
      inRange: false,
      rangeM: rangeNorm(s.nx, s.ny),
    })),
    contacts: input.contacts.map((c) => ({
      id: c.id,
      at: projectScene(c.x, c.z),
      inRange: inReachScene(c.x, c.z),
      rangeM: rangeScene(c.x, c.z),
    })),
    waypoints: (input.waypoints ?? []).map((w) => ({
      id: w.id,
      name: w.name,
      active: w.active === true,
      at: projectScene(w.x, w.z),
      inRange: false,
      rangeM: rangeScene(w.x, w.z),
    })),
    // Presence sectors ride the same compression as every plot:
    // scene meters → true meters by the field's own scale, then
    // the sqrt radius. The band is [dist×(1−spread), dist×(1+spread)]
    // — a ZONE at every firmness, tightening as he reveals himself,
    // never collapsing to a point.
    heroPresence: (input.heroPresence ?? []).map((p) => {
      const scale = spanX / FIELD_W;
      const rho = (sceneM: number): number => Math.sqrt(Math.max(0, (sceneM * scale) / rimM));
      return {
        id: p.id,
        firmness: p.firmness,
        midDeg: p.bearingDeg,
        halfWidthDeg: p.halfWidthDeg,
        rIn: rho(p.distM * (1 - p.distSpread)),
        rOut: Math.min(1.2, rho(p.distM * (1 + p.distSpread))),
      };
    }),
    ring:
      input.gun && gunTrue && rangeM > 0
        ? {
            cx: project(gunTrue.x, gunTrue.z).x,
            cy: project(gunTrue.x, gunTrue.z).y,
            // The ring rides the same compression: its radius is the
            // compressed reach measured from the gun's own stand, so
            // the far edge of the ring stays on the truth the flags
            // compute (in-reach is exact, in true meters, above).
            r: Math.sqrt(
              (Math.hypot(gunTrue.x - heroTrue.x, gunTrue.z - heroTrue.z) + rangeM) / rimM,
            ) - Math.sqrt(Math.hypot(gunTrue.x - heroTrue.x, gunTrue.z - heroTrue.z) / rimM),
            kind: input.gun.kind,
            rangeM,
          }
        : null,
  };
}
