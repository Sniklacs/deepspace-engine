// ============================================================================
// GROUND MODEL — the first-person beachhead, as pure data + math
// (design/fps-endgame.md: "you ARE the hero" — this slice is only feet on
// the ground: being there, and moving. No combat, no weapons, no orders).
//
// Everything here is DOM-free and deterministic, so the suite can pin the
// feel: scene build (the player's own bunker layout, read out of
// war/beachheads.ts), movement (accel / decel / run), collision (you
// cannot walk through concrete), and the procedural texture bakes (the
// Draconians world's own palette — game/world/terrain-field.ts
// terrainRGB, the same function that colors the globe: scorched umber →
// cracked ash → ember-veined black. The test world is the Ashen Wastes;
// the ground wears it.)
//
// COORDINATES — meters, one beachhead per scene.
//   x: east along the shore.   norm 0..1 → -FIELD_W/2 .. +FIELD_W/2
//   z: north toward the rear.  norm 0 (shore) .. 1 (rear) → -FIELD_D/2 ..
//      +FIELD_D/2. The shore — the landing edge — is SOUTH (-z).
//   yaw: radians; forward = (sin yaw, cos yaw) in (x, z). yaw 0 = north
//        (+z, the rear), yaw π = south (the shore). Compass heading
//        degrees = yaw in degrees: 0 N · 90 E · 180 S · 270 W.
//   pitch: radians, + looks up; clamped ±PITCH_MAX.
// ============================================================================
import {
  bunkerDefenses,
  bunkerSize,
  kitWrecked,
  type Beachhead,
  type Bunker,
  type BunkerSize,
  type ControllerRef,
} from "../war/beachheads";
import { terrainRGB } from "../world/terrain-field";
import {
  DEFAULT_WORLD_SIZE,
  worldRimBounds,
  wrapCoord,
  type WorldRimBounds,
} from "../world-grid";

export type { WorldRimBounds };

// ---- the field ---------------------------------------------------------------

export const FIELD_W = 520; // meters of frontage
export const FIELD_D = 320; // meters, shore → rear
export const EYE_HEIGHT = 1.7;
export const BODY_RADIUS = 0.45;
export const PITCH_MAX = 0.32;

/** Bunker footprints (meters) by the built size classes — capacity
 *  12 / 24 / 48 reads on the ground as outpost / bastion / fortress. */
export const BUNKER_DIMS: Record<BunkerSize, { w: number; d: number; h: number }> = {
  outpost: { w: 13, d: 9, h: 3.4 },
  bastion: { w: 19, d: 13, h: 4.4 },
  fortress: { w: 27, d: 17, h: 5.6 },
};

/** Normalized beachhead coords → ground meters. */
export function normToMeters(nx: number, ny: number): { x: number; z: number } {
  return { x: (nx - 0.5) * FIELD_W, z: (ny - 0.5) * FIELD_D };
}

// ---- deterministic hash (the beachheads.ts pattern, local copy) ------------

export function hash01(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

// ---- scene -------------------------------------------------------------------

/** Who holds a bunker, as the glass reads it (THE COLOR LAW, owner
 *  Nov 8 2026): mine (emerald) · chorus (the enemy, red) · other (a
 *  NEUTRAL commander, blue) · none (unclaimed) — and, since the
 *  diplomacy build wired the pact states (Nov 9 2026): aligned (an
 *  alliance pact, PURPLE) and enemy (a declared war status, RED).
 *  holderOf resolves the plain kinds; a caller holding diplomacy
 *  state passes the relation resolver and "other" splits into
 *  neutral / aligned / enemy — this union is the seam the radar
 *  crew named for exactly that split. */
export type HolderKind = "mine" | "chorus" | "other" | "none" | "aligned" | "enemy";

export interface GroundBox {
  id: string;
  kind: "bunker" | "turret" | "rock" | "command";
  cx: number;
  cz: number;
  hw: number; // half width (x)
  hd: number; // half depth (z)
  height: number; // top of the box, meters above the ground plane
  /** Index into the ground texture set (ground-art.ts
   *  bakeGroundTextures resolves it to pixels). */
  tex: number;
  bunkerId?: string;
  size?: BunkerSize;
  holder?: HolderKind;
  kitKind?: string;
  /** TURRET DEATH (Nov 3 2026): the emplaced-kit index this box
   *  renders (kit boxes only) — the stamp seam: a turret killed in
   *  the ground fight is reported against this index on its bunker.
   *  Fielded pack boxes carry `fieldedId` instead. */
  kitIndex?: number;
  /** TURRET DEATH (Nov 3 2026): the fielded pack record id this box
   *  renders (pack boxes only — the view builds those). */
  fieldedId?: string;
  /** TURRET DEATH (Nov 3 2026): this turret stands WRECKED — the
   *  record's hp01 hit zero. It renders as its kind's ruin, seats no
   *  optics, and fires nothing. */
  wrecked?: boolean;
  /** Construction progress 0..1 for kit still being emplaced
   *  (undefined = standing). The render grows the finished machine
   *  up from its base and crowns the rest in scaffold. Data seam:
   *  war/beachheads' emplacement clock (readyAt on the build-times
   *  branch) maps onto this when the branches merge. */
  buildProgress?: number;
}

export interface Pose {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface GroundScene {
  boxes: GroundBox[];
  spawn: Pose;
  /** THE DOOR (owner's Ground Door Law, made true Oct 26 2026): the
   *  command center's one door face — the point every ground exit is
   *  measured against. The hero enters standing at it; he leaves
   *  through it; there is no other way out, for anybody. */
  door: { x: number; z: number };
  bunkerCount: number;
  turretCount: number;
  rockCount: number;
  /** True when the beachhead carried no bunkers and the layout was
   *  synthesized deterministically from its id (a representative ground,
   *  reported as such — never passed off as live data). */
  demo: boolean;
}

export function holderOf(
  b: Bunker,
  viewerColonyId: string,
  /** DIPLOMACY (Nov 9 2026): the viewer's relation to a foreign
   *  holder, from the stance book (game/diplomacy relationToward).
   *  Absent — every caller without the book — a foreign holder is
   *  the neutral "other", exactly as before. */
  relationOf?: (owner: ControllerRef) => "aligned" | "enemy" | "neutral" | undefined,
): HolderKind {
  const owner = b.garrison?.owner ?? b.conversion?.by ?? b.controller;
  if (!owner) return "none";
  if (owner.colonyId === viewerColonyId) return "mine";
  if (owner.colonyId === "chorus") return "chorus";
  const rel = relationOf?.(owner);
  if (rel === "aligned") return "aligned";
  if (rel === "enemy") return "enemy";
  return "other";
}

/** Texture slots (ground-art.ts bakeGroundTextures bakes exactly
 *  this set, in this order): bunker PLATING per holder, the DOOR face
 *  per holder (the shore face of a bunker renders its door slot),
 *  emplaced kit PER KIND — a Chaingun is not a Thunder — then rock,
 *  then the construction scaffold. */
export const TEX = {
  bunkerMine: 0,
  bunkerChorus: 1,
  bunkerOther: 2,
  bunkerNone: 3,
  doorMine: 4,
  doorChorus: 5,
  doorOther: 6,
  doorNone: 7,
  turret: 8, // chaingun — also the default for an unlisted kind
  turretPlasma: 9,
  turretThunder: 10,
  turretEmp: 11,
  turretFlak: 12,
  turretAegis: 13,
  turretLongeye: 14,
  turretSupply: 15,
  rock: 16,
  construction: 17,
  command: 18, // the command center's own plating
  commandDoor: 19, // …and its one door
  // Wave 2 roster kinds (appended — no existing slot moves).
  turretRocket: 20,
  turretArray: 21,
  turretRadar: 22,
  turretGraviton: 23,
  turretTrebuchet: 24,
  // TURRET DEATH (Nov 3 2026 — appended, no existing slot moves):
  // every kind's WRECK face gets its own slot beside the intact
  // ones, so a wrecked box samples its kind's ruin.
  turretWreck: 25, // chaingun wreck — also the default wreck
  turretPlasmaWreck: 26,
  turretThunderWreck: 27,
  turretEmpWreck: 28,
  turretFlakWreck: 29,
  turretAegisWreck: 30,
  turretLongeyeWreck: 31,
  turretSupplyWreck: 32,
  turretRocketWreck: 33,
  turretArrayWreck: 34,
  turretRadarWreck: 35,
  turretGravitonWreck: 36,
  turretTrebuchetWreck: 37,
  // DIPLOMACY (Nov 9 2026 — appended, no existing slot moves): the
  // pact + war-status bunker faces. Like the wreck slots these bake
  // no pixels in the positional set — GroundView assigns their real
  // bakes (bakePlatingTexture / bakeDoorTexture) at these indices.
  bunkerAligned: 38,
  doorAligned: 39,
  bunkerEnemy: 40,
  doorEnemy: 41,
  // THE BEAM TURRET (Nov 23 2026 — appended, no existing slot
  // moves): the kind written in so its stamped drawing has a slot;
  // its machinery + wreck faces take the next two indices.
  turretBeam: 42,
  turretBeamWreck: 43,
} as const;

/** Emplaced kind → its WRECK machinery texture slot (turret death). */
export const TEX_TURRET_WRECK_BY_KIND: Record<string, number> = {
  "chaingun": TEX.turretWreck,
  "plasma-lance": TEX.turretPlasmaWreck,
  "thunder-turret": TEX.turretThunderWreck,
  "emp-turret": TEX.turretEmpWreck,
  "flak-turret": TEX.turretFlakWreck,
  "aegis-interceptor": TEX.turretAegisWreck,
  "longeye-post": TEX.turretLongeyeWreck,
  "supply-turret": TEX.turretSupplyWreck,
  "rocket-turret": TEX.turretRocketWreck,
  "targeting-array": TEX.turretArrayWreck,
  "radar-tower": TEX.turretRadarWreck,
  "small-radar": TEX.turretRadarWreck,
  "graviton-turret": TEX.turretGravitonWreck,
  "trebuchet": TEX.turretTrebuchetWreck,
  "beam-turret": TEX.turretBeamWreck,
};

/** The texture slot a turret box samples: its kind's face, or its
 *  kind's RUIN when wrecked (turret death, Nov 3 2026). */
export function turretTexFor(kind: string, wrecked: boolean): number {
  return wrecked
    ? (TEX_TURRET_WRECK_BY_KIND[kind] ?? TEX.turretWreck)
    : (TEX_TURRET_BY_KIND[kind] ?? TEX.turret);
}

/** Emplaced kind → its own machinery texture slot. */
export const TEX_TURRET_BY_KIND: Record<string, number> = {
  "chaingun": TEX.turret,
  "plasma-lance": TEX.turretPlasma,
  "thunder-turret": TEX.turretThunder,
  "emp-turret": TEX.turretEmp,
  "flak-turret": TEX.turretFlak,
  "aegis-interceptor": TEX.turretAegis,
  "longeye-post": TEX.turretLongeye,
  "supply-turret": TEX.turretSupply,
  "rocket-turret": TEX.turretRocket,
  "targeting-array": TEX.turretArray,
  "radar-tower": TEX.turretRadar,
  "small-radar": TEX.turretRadar,
  "graviton-turret": TEX.turretGraviton,
  "trebuchet": TEX.turretTrebuchet,
  "beam-turret": TEX.turretBeam,
};

/** A bunker plating slot → its door-face slot. The original four
 *  ride the arithmetic (0..3 → 4..7); the diplomacy faces (38/40)
 *  stand outside that run, so the map is written out in full. */
const DOOR_TEX_BY_PLATING: Record<number, number> = {
  [TEX.bunkerMine]: TEX.doorMine,
  [TEX.bunkerChorus]: TEX.doorChorus,
  [TEX.bunkerOther]: TEX.doorOther,
  [TEX.bunkerNone]: TEX.doorNone,
  [TEX.bunkerAligned]: TEX.doorAligned,
  [TEX.bunkerEnemy]: TEX.doorEnemy,
};
export function doorTexFor(bunkerTex: number): number {
  return DOOR_TEX_BY_PLATING[bunkerTex] ?? TEX.doorMine + (bunkerTex - TEX.bunkerMine);
}

// ---- the command center and THE DOOR -----------------------------------
//
// The owner's Ground Door Law: you come out of the command center,
// and that door is the ONLY way back — "to keep it kosher for
// everybody" (one door for all = no exit advantage). The building
// stands at rear-center; its ONE door is on the shore face, threshold
// at z = +125. The rear field edge sits at z = +159, so the door
// stands 34 m (112 ft) inside the line — clear of the owner's 100-ft
// entrance rule by construction, on every beachhead, for every
// player: each commander's ground is his own instance of this same
// scene, so the door is never queued, blocked, or contested.

/** The door threshold plane (meters): the command center's shore face. */
export const DOOR_Z = 125;
/** How close to the door face an exit completes (meters). Raised
 *  3 → 7 by the owner's ruling (Nov 20 2026): "make the door's
 *  trigger radius BIGGER — so I don't have to be right on top of
 *  it." The step's tap margin rides on top of this (the verdict
 *  judges RANGE + MARGIN), and entering this radius is also what
 *  rings the door dinger (GroundView's loop). */
export const DOOR_RANGE_M = 7;
/** Half the door's width — the exit range is measured from the face segment. */
export const DOOR_HALF_W = 1.6;
/** The command center's footprint: 16 m wide, door face at DOOR_Z,
 *  10 m deep, 4.6 m tall (a headquarters, not a bunker). */
export const COMMAND_DIMS = { w: 16, d: 10, h: 4.6 } as const;

/** The door in the wide view's normalized coords — the satellite and
 *  radar marker (BeachheadView) reads the same truth the ground does. */
export const COMMAND_DOOR_NORM = { x: 0.5, y: DOOR_Z / FIELD_D + 0.5 };

/** Distance from a body to the door face segment — atDoor's own
 *  measure, unclamped (the door's width counts: the segment, not
 *  the point). 0 is the face itself. */
export function doorSegmentDistM(scene: GroundScene, x: number, z: number): number {
  const dx = Math.max(0, Math.abs(x - scene.door.x) - DOOR_HALF_W);
  const dz = Math.abs(z - scene.door.z);
  return Math.hypot(dx, dz);
}

/** Is a body within exit range of the door face? Distance to the
 *  face segment (the door's width counts — standing beside the door
 *  post is standing AT the door). */
export function atDoor(scene: GroundScene, x: number, z: number): boolean {
  return doorSegmentDistM(scene, x, z) <= DOOR_RANGE_M;
}

/** THE STEP'S WELCOME MAT (door-fix, Nov 19 2026): the completing
 *  tap is judged a pace WIDER than the prompt's standing radius.
 *  The loop offers the step on atDoor's strict radius; a man whose
 *  prompt is standing must not be flickered out of his own door by
 *  a boundary read between the frame that showed the prompt and
 *  the frame that takes the tap. The margin widens the TAP only —
 *  the offer still stands exactly at the door, and standing in the
 *  margin is still not being THROUGH it: the fight judges the walk
 *  on every frame until the tap lands. */
export const DOOR_STEP_MARGIN_M = 1.5;

/** Distance to the door point itself — the number the door guide's
 *  edge arrow reads, so the spoken answer and the arrow never
 *  disagree about how far the door is. */
export function doorDistM(scene: GroundScene, x: number, z: number): number {
  return Math.hypot(scene.door.x - x, scene.door.z - z);
}

export type DoorTapVerdict =
  | { kind: "step" }
  | { kind: "answer"; distM: number }
  | { kind: "silent" };

/** THE DOOR TAP ALWAYS ANSWERS (Click Law / Button Law — door-fix,
 *  Nov 19 2026, after Hans's standing prompt answered ten seconds
 *  of taps with silence). Judge ONE tap on the door's step:
 *   · step   — at the door, or within the step margin of it: the
 *              step completes.
 *   · answer — too far: NO step — but never silence. The tap is
 *              answered with the door's distance and the guide.
 *   · silent — the fallen: offered nothing, answered nothing. The
 *              Fall has already written his books; the door is not
 *              his road, and this judge opens no side door. */
export function doorTapVerdict(scene: GroundScene, x: number, z: number, fallen: boolean): DoorTapVerdict {
  if (fallen) return { kind: "silent" };
  if (doorSegmentDistM(scene, x, z) <= DOOR_RANGE_M + DOOR_STEP_MARGIN_M) return { kind: "step" };
  return { kind: "answer", distM: Math.round(doorDistM(scene, x, z)) };
}

const TEX_BY_HOLDER: Record<HolderKind, number> = {
  mine: TEX.bunkerMine,
  chorus: TEX.bunkerChorus,
  other: TEX.bunkerOther,
  none: TEX.bunkerNone,
  aligned: TEX.bunkerAligned,
  enemy: TEX.bunkerEnemy,
};

/** A representative layout for a beachhead that carries no bunkers yet —
 *  three loose rows on the real field, sizes hashed off the beachhead
 *  id. Deterministic: the same empty beachhead grows the same ground. */
function demoBunkers(bh: Beachhead): Bunker[] {
  const out: Bunker[] = [];
  const rows: Array<{ y: number; depth: Bunker["depth"] }> = [
    { y: 0.22, depth: "shore" },
    { y: 0.5, depth: "mid" },
    { y: 0.78, depth: "rear" },
  ];
  let n = 0;
  for (const row of rows) {
    for (let i = 0; i < 5; i++) {
      const x = 0.12 + i * 0.19 + (hash01(`${bh.id}:demo:${n}:j`) - 0.5) * 0.05;
      out.push({
        id: `bk-${bh.id}-demo${n}`,
        sectorId: `sec-${bh.id}-demo`,
        x,
        y: row.y + (hash01(`${bh.id}:demo:${n}:jy`) - 0.5) * 0.04,
        depth: row.depth,
        controller: null,
        garrison: null,
        conversion: null,
      });
      n++;
    }
  }
  return out;
}

/** Build the walkable scene from a beachhead's REAL layout: every bunker
 *  a box at its true normalized position with its true size, emplaced kit
 *  (bunkerDefenses — the slice-1 data seam) standing as turret pedestals
 *  on the bunker's shore-side front corners, plus deterministic basalt
 *  scatter for ground truth (set dressing — hashed off the beachhead id,
 *  kept clear of footprints and the spawn). */
export function buildGroundScene(
  bh: Beachhead,
  viewerColonyId: string,
  /** DIPLOMACY (Nov 9 2026): the stance resolver holderOf speaks —
   *  a foreign bunker wears its pact/war face when the book says so. */
  relationOf?: (owner: ControllerRef) => "aligned" | "enemy" | "neutral" | undefined,
): GroundScene {
  // BARE GROUND (The Site Build): a site's section record stands no
  // bunkers and invents none — the command post alone is the place.
  const source = bh.bunkers.length > 0 ? bh.bunkers : bh.bareGround ? [] : demoBunkers(bh);
  const demo = bh.bunkers.length === 0 && !bh.bareGround;
  const boxes: GroundBox[] = [];
  let turretCount = 0;

  for (const b of source) {
    const size = bunkerSize(b);
    const dims = BUNKER_DIMS[size];
    const { x, z } = normToMeters(b.x, b.y);
    const holder = demo ? "none" : holderOf(b, viewerColonyId, relationOf);
    boxes.push({
      id: `gb-${b.id}`,
      kind: "bunker",
      cx: x,
      cz: z,
      hw: dims.w / 2,
      hd: dims.d / 2,
      height: dims.h,
      tex: TEX_BY_HOLDER[holder],
      bunkerId: b.id,
      size,
      holder,
    });
    // Emplaced kit stands on the ground at the bunker's shore-side
    // front corners — the outside defenses a satellite reads, at boot
    // height. Two mounts per bunker at most in this slice.
    const kit = demo ? [] : bunkerDefenses(b);
    kit.slice(0, 2).forEach((k, i) => {
      const side = i === 0 ? -1 : 1;
      boxes.push({
        id: `gt-${b.id}-${i}`,
        kind: "turret",
        cx: x + side * Math.max(1.5, dims.w / 2 - 2.4),
        cz: z - dims.d / 2 - 2.1, // shore side: -z
        hw: 0.85,
        hd: 0.85,
        height: 2.0,
        tex: turretTexFor(k.kind, kitWrecked(k)),
        bunkerId: b.id,
        kitKind: k.kind,
        kitIndex: i,
        wrecked: kitWrecked(k),
      });
      turretCount++;
    });
  }

  // THE COMMAND CENTER — rear-center, its own structure (not a
  // bunker: no garrison, no conversion — the headquarters every
  // commander enters by). Its shore face carries the ONE door.
  const door = { x: 0, z: DOOR_Z };
  boxes.push({
    id: "gq-command",
    kind: "command",
    cx: door.x,
    cz: DOOR_Z + COMMAND_DIMS.d / 2,
    hw: COMMAND_DIMS.w / 2,
    hd: COMMAND_DIMS.d / 2,
    height: COMMAND_DIMS.h,
    tex: TEX.command,
  });

  // Spawn: THE DOOR THRESHOLD. The hero enters standing at his own
  // door, facing the shore — the whole layout ahead of him, the door
  // at his back, and 34 m of certified open ground behind it to the
  // field's edge. (findSpawn still nudges if concrete ever crowds
  // the apron; the patrol band keys off this anchor and follows.)
  const spawn = findSpawn(boxes, { x: door.x, z: DOOR_Z - 2.4 });

  // Basalt shards — the Ashen Wastes' broken ground. Deterministic
  // scatter; dressing, not data (reported as such).
  let rockCount = 0;
  for (let k = 0; k < 64 && rockCount < 40; k++) {
    const x = (hash01(`${bh.id}:rock:${k}:x`) - 0.5) * (FIELD_W - 24);
    const z = (hash01(`${bh.id}:rock:${k}:z`) - 0.5) * (FIELD_D - 24);
    if (Math.hypot(x - spawn.x, z - spawn.z) < 7) continue;
    // The door's apron stays clear too — entry always has open ground.
    if (Math.hypot(x - door.x, z - door.z) < 7) continue;
    const w = 0.9 + hash01(`${bh.id}:rock:${k}:w`) * 2.2;
    const h = 0.5 + hash01(`${bh.id}:rock:${k}:h`) * 1.1;
    const probe: GroundBox = {
      id: `gr-${k}`, kind: "rock", cx: x, cz: z, hw: w / 2, hd: w / 2, height: h, tex: TEX.rock,
    };
    if (boxes.some((b) => boxesOverlap(probe, b, 2.5))) continue;
    boxes.push(probe);
    rockCount++;
  }

  return {
    boxes,
    spawn,
    door,
    bunkerCount: source.length,
    turretCount,
    rockCount,
    demo,
  };
}

export function boxesOverlap(a: GroundBox, b: GroundBox, pad: number): boolean {
  return (
    Math.abs(a.cx - b.cx) < a.hw + b.hw + pad &&
    Math.abs(a.cz - b.cz) < a.hd + b.hd + pad
  );
}

/** The entry point, nudged until the body circle stands clear of
 *  concrete. Spiral search on a 2m lattice, outward from the anchor —
 *  the door threshold by default now (rear-center staging before the
 *  command center stood on the map). */
function findSpawn(boxes: GroundBox[], base: { x: number; z: number } = { x: 0, z: FIELD_D / 2 - 26 }): Pose {
  const clear = (x: number, z: number) =>
    !boxes.some(
      (b) =>
        Math.abs(x - b.cx) < b.hw + BODY_RADIUS + 0.4 &&
        Math.abs(z - b.cz) < b.hd + BODY_RADIUS + 0.4,
    );
  if (clear(base.x, base.z)) return { ...base, yaw: Math.PI, pitch: 0 };
  for (let r = 2; r < 60; r += 2) {
    for (let a = 0; a < 8; a++) {
      const x = base.x + Math.cos((a / 8) * Math.PI * 2) * r;
      const z = base.z + Math.sin((a / 8) * Math.PI * 2) * r;
      if (Math.abs(x) > FIELD_W / 2 - 4 || Math.abs(z) > FIELD_D / 2 - 4) continue;
      if (clear(x, z)) return { x, z, yaw: Math.PI, pitch: 0 };
    }
  }
  return { ...base, yaw: Math.PI, pitch: 0 };
}

// ---- movement ------------------------------------------------------------------
//
// THE FEEL (owner's order: "I want to start moving"). Ground under feet,
// not a camera on rails:
//   walk 3.4 m/s · run 7.0 m/s (joystick pushed past ~55% blends up to
//   run — the further the thumb, the faster the feet)
//   velocity approaches its target exponentially: λ 10/s up, 12/s down —
//   weight at the start of a step, a real stop at the end of one.
//   heading is the view: input is given in view space (fwd/strafe), the
//   body moves where the hero looks.

export const WALK_SPEED = 3.4;
export const RUN_SPEED = 7.0;
export const ACCEL_LAMBDA = 10;
export const DECEL_LAMBDA = 12;

// ---- BURST — the hero's top gear (owner's ruling, Oct 27 2026) --------
//
// The run is soldier-honest and stays (7.0 m/s, the 100 yards in
// 13.1 s). Above it sits the BURST: the hero goes to 10 m/s —
// sprinter class, the 100 in ~9.1 s of open burst. The COST is a
// stamina pool and nothing else: no war-energy, no supplies are
// taxed for sprinting (that fork was considered and not taken —
// the owner can move it). The pool buys ≈6 s of burst travel from
// full, refills at half the drain rate while the tank isn't being
// spent, and will not engage below a quarter — no stutter-bursting
// on fumes. ALL NUMBERS BELOW ARE PENCIL.
//
// THE TRIGGERS — TWO, FAILSAFE (owner's amendments, Oct 27 2026:
// the swipe at 04:04 EDT, then at 04:18 EDT — "I have the swipe;
// keep the whatever-rod [the stick rim] as well — that way it's a
// fail safe"). Burst intent arrives from the CONTROL LAYER as two
// distinct inputs, and this model only ever ORs them:
//
//   • THE LATCH (MoveInput.burst) — a COMMAND. On touch it is a
//     SWIPE: flick the movement thumb up to engage, down to ease
//     off (burst-gesture.ts holds the discriminator; "a swipe is a
//     lot easier than just pushing and holding"); on desktop a
//     Shift TAP toggles it. One command buys one burn: the control
//     layer CONSUMES the latch — drops it — the frame this model
//     reports the burst dead (pool dry, or a swipe the engage
//     floor refused), so a spent command never re-fires on refill.
//     The consumption is the layer's discipline, not the model's:
//     handed a held latch, the model answers it like any intent.
//
//   • THE RIM (MoveInput.rim) — a LIVE HOLD, not a command. The
//     control layer asserts it on every step the touch stick's
//     magnitude sits at or past BURST_MIN_MAG and stops the step
//     the thumb eases off. It asserts while physically held —
//     that is its whole nature — so there is nothing to consume
//     and no drop rule guards it: a rim held through a dry spell
//     re-engages the moment the pool climbs back over the floor,
//     because the thumb never stopped asking.
//
// The two OR, and neither can veto the other: rim release does NOT
// clear a latched swipe, and a swipe down does NOT silence a rim
// the thumb still holds. An empty pool kills both at once (the
// pool is the only arbiter).
//
// The model never derives either intent from the stick itself —
// it cannot tell the stick from the keys, and the keys must never
// assert the rim: desktop movement runs at magnitude 1 by
// contract, so a mag-derived rim would make every held movement
// key a burst hold and bury the Shift latch. Both intents arrive
// as inputs; this model owns only the pool's answer.
//
// The pool is a COMBAT resource (owner's note, same hour): the
// swipe is fired mid-fight — closing, disengaging, flanking — and
// the tank burned crossing the section is the tank missing in the
// fight. So the tank drains ONLY while the hero actually travels
// at burst pace: latched and standing (holding a corner, aiming)
// drains nothing, and the refill runs whenever the tank isn't
// being spent. No traversal-only assumptions live here.
//
// Only bodies that carry a pool can burst: the hero. Troops keep
// their formed pace and the Chorus keeps its own — the hero ranges
// ahead of both, which is the point of a hero.
export const BURST_SPEED = 10.0; // PENCIL — m/s at full burst
export const BURST_MIN_MAG = 0.98; // PENCIL — stick magnitude at/above this is the rim (the momentary failsafe trigger)
export const STAMINA_BURST_SECONDS = 6; // PENCIL — seconds of burst travel a full pool buys
export const STAMINA_REFILL_SECONDS = 12; // PENCIL — seconds to refill empty → full (half the drain rate)
export const STAMINA_ENGAGE_FLOOR = 0.25; // PENCIL — pool fraction required to engage burst

export interface BodyState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Burst pool, 0..1 — present only on bodies that carry one (the
   *  hero). Undefined = a legacy body: no burst, ever; movement is
   *  exactly what it was before the top gear existed. */
  stamina?: number;
  /** Burst live: set while burst intent (the latch OR the held
   *  rim) is asserted and the pool can pay, held until every
   *  intent clears or the pool runs dry. The state alone spends
   *  nothing — only travel at burst pace drains (see stepBody). */
  bursting?: boolean;
}

export interface MoveInput {
  /** -1..1, + = toward where the hero looks. */
  fwd: number;
  /** -1..1, + = to the hero's right. */
  strafe: number;
  /** The burst LATCH, asserted by the control layer — a swipe-up
   *  flick (touch) or a Shift tap (desktop) sets it, a swipe-down
   *  / second tap clears it, and the layer drops it when the model
   *  reports the burst dead, so one command buys one burn.
   *  Absent = the latch is off. */
  burst?: boolean;
  /** The stick held at its RIM — the momentary failsafe trigger.
   *  The control layer asserts it on every step the TOUCH stick's
   *  magnitude is at or past BURST_MIN_MAG and stops the step the
   *  thumb eases off: a live hold, not a command, so nothing
   *  consumes it and no drop rule guards it. The keys never assert
   *  it (desktop's burst is the Shift latch alone). Absent = the
   *  stick is off its rim. */
  rim?: boolean;
}

/** Joystick magnitude → speed. TRUE ANALOG (ground controls build,
 *  Nov 2 2026 — the audit's item-1 gap): the old curve was two-stage
 *  — ANY push past the dead zone paid out full walk, blending to run
 *  only past 55%, so the stick had no low gear: no creep for a quiet
 *  approach or a fine position. Now speed is PROPORTIONAL to travel
 *  from the dead zone's edge to the rim: a whisper of thumb is a
 *  creep, mid-travel passes through walk pace, the rim is the run.
 *  Keyboard input (magnitude 1) still runs. PENCIL — the owner's
 *  hands grade the shape. */
export function speedForMagnitude(mag: number): number {
  const m = Math.min(1, Math.max(0, mag));
  if (m < 0.08) return 0;
  const t = (m - 0.08) / 0.92;
  return RUN_SPEED * t;
}

// ---- the boundary-contact seam, at the WORLD'S RIM ------------------
//
// The field's edge used to be an invisible wall: the clamp stopped the
// body at the tile rectangle and said nothing (owner, Oct 26 2026: "I
// was running and it just stopped me"). The Oct 26 fix made the wall
// REPORT itself (this seam: ripple + ward-thud). OPEN BORDERS (owner,
// Nov 9 2026, executing his Q1 law of Nov 8 — no walls, free roam over
// real ground) moves the clamp itself: a body now roams its whole
// SECTION and across section lines, over the same seeded height truth,
// and the only line left is the WORLD'S RIM — the grid edge world-grid
// derives from the world's own size, thousands of metres out. The seam
// rides along: it speaks there, at the true end of the world, the one
// place "the end of the world" was ever an honest sentence.
// Nov 10 2026: the rim itself DIED by the owner's wrap ruling — the
// seam below now WRAPS (see clampToField): there is no end of the
// world, and the seam's voice (boundary contacts) never speaks again.

export type BodyKind = "hero" | "chorus";

export interface BoundaryContact {
  /** The point on the boundary rectangle where the body met the edge. */
  x: number;
  z: number;
  kind: BodyKind;
}

/** The settled tile's own inset rectangle (259 × 159): where the home
 *  works stand. Kept as the tile's measure — it is NO LONGER a movement
 *  bound (the rim below replaced it, Nov 9 2026). */
export const EDGE_X = FIELD_W / 2 - 1; // 259
export const EDGE_Z = FIELD_D / 2 - 1; // 159

/** Bodies travel 1 m inside the rim — the barrier inset convention
 *  the tile taught, kept at the rim. HISTORIC (pre-wrap): the wrap
 *  has no inset; the constant remains for the tile's own measure. */
export const ROAM_INSET_M = 1;

/** THE DEFAULT WRAP BOX: the working track's centre section
 *  (DEFAULT_WORLD_SIZE's own anchor) — the stand every ground takes
 *  until a caller states its own anchor. Span ≈ 206 km a side; the
 *  observable law is identical from any real anchor: no wall anywhere,
 *  cross the line and you stand on the world's other side. */
export const DEFAULT_ROAM_BOUNDS: WorldRimBounds = worldRimBounds(
  {
    col: Math.floor(DEFAULT_WORLD_SIZE.side / 2),
    row: Math.floor(DEFAULT_WORLD_SIZE.side / 2),
  },
  DEFAULT_WORLD_SIZE,
);

/** THE WRAP (owner ruling, Nov 10 2026 — "I don't want a boundary. I
 *  want to wrap, world wrap"): resolve a point into the world's box
 *  by WRAPPING, never by clamping. Crossing maxX lands at minX + the
 *  overshoot — the same world, continued. The historic name and
 *  signature stand (every movement judge — boots, buggy, squads,
 *  patrols — calls this one seam), and the BoundaryContact sink now
 *  NEVER receives a contact: there is no boundary left to touch, so
 *  the barrier's ripple/ward voice in the render falls silent on its
 *  own. Bounds default to the working track's box; a caller standing
 *  on a known section passes world-grid's worldRimBounds for its own
 *  anchor (the span is the world's size from every anchor). */
export function clampToField(
  x: number,
  z: number,
  kind: BodyKind,
  sink?: BoundaryContact[],
  bounds: WorldRimBounds = DEFAULT_ROAM_BOUNDS,
): { x: number; z: number } {
  void kind;
  void sink;
  return {
    x: wrapCoord(x, bounds.minX, bounds.maxX),
    z: wrapCoord(z, bounds.minZ, bounds.maxZ),
  };
}

/** A height read over the ground: height in meters at (x, z). The shape
 *  ground-height.ts's groundHeightFn returns; stepBody takes it as a
 *  callback so this module never imports the height module. */
export type HeightAtFn = (x: number, z: number) => number;

/** THE SLOPE LAW (owner, Nov 4 2026 — topography in everything, v1):
 *  climbing costs speed, descending pays a little back, and that is all.
 *  No sliding physics, no momentum, no damage terms — the control feel is
 *  the existing feel, taxed by the grade. `grade` is rise over run along
 *  the direction of travel (0.2 ≈ an 11° face). Uphill floors at 0.45× so
 *  no seeded hill is a wall; downhill caps at 1.12× so a descent is a
 *  hurry, never a launch. Shared by the hero's stepBody and the Chorus
 *  patrol's advance (ground-fight.ts) — one tax for every boot. */
export function slopeSpeedFactor(grade: number): number {
  if (grade >= 0) return Math.max(0.45, 1 - grade * 1.6);
  return Math.min(1.12, 1 - grade * 0.45);
}

/** One movement step: integrate velocity toward the input's wish, then
 *  move with circle-vs-AABB collision, axis-separated so the body SLIDES
 *  along a bunker wall instead of sticking to it. Pure — the pose's yaw
 *  is an input, the body has no heading of its own. When `heightAt` is
 *  given, the wish speed is taxed by the slope law (probe 1.6 m ahead);
 *  without it, movement is byte-for-byte the flat law. */
export function stepBody(
  body: BodyState,
  input: MoveInput,
  yaw: number,
  dt: number,
  boxes: GroundBox[],
  contacts?: BoundaryContact[],
  heightAt?: HeightAtFn,
  bounds?: WorldRimBounds,
): BodyState {
  // Never integrate a tab-switch leap — and never a NEGATIVE step:
  // a first-frame clock skew (RAF timestamp behind performance.now()
  // after the boot bake) once turned a restored body's 0.2 m/s drift
  // into a five-figure launch velocity through the exp blend below
  // (e^{+λ·|step|}). Zero is the floor; the blend only ever decays.
  const step = Math.max(0, Math.min(dt, 1 / 20));
  const mag = Math.hypot(input.fwd, input.strafe);
  const speed = speedForMagnitude(mag);
  // ---- BURST: the control layer's intent asks, the pool answers.
  // The latch and the pool advance on the same floored step as the
  // velocity, so a backwards clock can no more mint stamina than
  // launch a body. A body with no pool skips this entirely —
  // byte-for-byte the old movement, latch and all.
  // The tank is spent by TRAVEL, not by posture: the drain runs
  // only on steps where the wish is a real pace at burst speed.
  // Latched and standing — holding a corner mid-fight, aiming down
  // a lane — the hero spends nothing and the pool refills under
  // him; the moment he moves, he moves at BURST_SPEED and pays.
  const travelling = mag > 0.001 && speed > 0;
  let stamina = body.stamina;
  let bursting = false;
  if (stamina !== undefined) {
    bursting = body.bursting === true;
    // THE OR (owner's failsafe): the swipe latch and the held rim
    // assert together and neither vetoes — the latch being off
    // says nothing about the rim, the rim easing off says nothing
    // about the latch. Only the total absence of intent, or an
    // empty pool below, ends the burst.
    const intent = input.burst === true || input.rim === true;
    if (!bursting && intent && stamina >= STAMINA_ENGAGE_FLOOR) bursting = true;
    if (bursting && !intent) bursting = false;
    if (bursting && travelling) {
      stamina -= step / STAMINA_BURST_SECONDS;
      if (stamina <= 0) {
        stamina = 0;
        bursting = false;
      }
    } else {
      stamina = Math.min(1, stamina + step / STAMINA_REFILL_SECONDS);
    }
  }
  let targetSpeed = bursting ? BURST_SPEED : speed;
  let wishX = 0;
  let wishZ = 0;
  if (travelling) {
    const nf = input.fwd / Math.max(1, mag);
    const ns = input.strafe / Math.max(1, mag);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    // right of forward (x,z) is (fz, -fx) — yaw 0 (north) → right = +x.
    const dirX = fx * nf + fz * ns;
    const dirZ = fz * nf - fx * ns;
    if (heightAt) {
      // THE SLOPE TAX: probe the ground 1.6 m along the wish and tax the
      // target speed by the grade. Only the SPEED changes — the blend,
      // the slide and the edge law below are untouched.
      const dl = Math.hypot(dirX, dirZ);
      if (dl > 1e-6) {
        const PROBE_M = 1.6;
        const grade = (heightAt(body.x + (dirX / dl) * PROBE_M, body.z + (dirZ / dl) * PROBE_M)
          - heightAt(body.x, body.z)) / PROBE_M;
        targetSpeed *= slopeSpeedFactor(grade);
      }
    }
    wishX = dirX * targetSpeed;
    wishZ = dirZ * targetSpeed;
  }
  const lambda = targetSpeed > Math.hypot(body.vx, body.vz) ? ACCEL_LAMBDA : DECEL_LAMBDA;
  const blend = 1 - Math.exp(-lambda * step);
  let vx = body.vx + (wishX - body.vx) * blend;
  let vz = body.vz + (wishZ - body.vz) * blend;
  if (Math.hypot(vx, vz) < 0.02 && targetSpeed === 0) {
    vx = 0;
    vz = 0;
  }
  let x = body.x + vx * step;
  let z = body.z + vz * step;
  // Axis-separated collision: move x, resolve; move z, resolve. A wall
  // stops the axis that hit it and lets the other run — the slide.
  x = resolveAxis(x, body.z, boxes, "x");
  z = resolveAxis(z, x, boxes, "z");
  // The world's rim is the end of the world — and it speaks now:
  // every clamp engagement is reported through the contact seam.
  const c = clampToField(x, z, "hero", contacts, bounds);
  x = c.x;
  z = c.z;
  const out: BodyState = { x, z, vx, vz };
  if (stamina !== undefined) {
    out.stamina = stamina;
    out.bursting = bursting;
  }
  return out;
}

/** Rocks a body can STEP OVER (meters). The basalt scatter stands
 *  0.5–1.6 m tall; below this line a shard is knee-to-waist rubble on
 *  a 1.7 m eye — the hero strides over it. At and above it, the rock
 *  is a boulder and blocks like one. (Fixes the boundary hunt's
 *  second stopper: rubble blocking like fortresses because collision
 *  had no height term.) Bunkers, turrets and the command center are
 *  never stepped over — this term is for rocks only. Shots were
 *  never stopped by rocks at any height (LOS_BLOCK_HEIGHT in
 *  ground-fight) and stay that way. */
export const ROCK_STEP_OVER_M = 0.9;

/** Clamp one axis so the body circle never enters a box. `fixed` is the
 *  other axis' already-resolved position. */
function resolveAxis(
  pos: number,
  fixed: number,
  boxes: GroundBox[],
  axis: "x" | "z",
): number {
  let p = pos;
  for (const b of boxes) {
    // Height-aware blocking: low rock is rubble underfoot, not a wall.
    if (b.kind === "rock" && b.height < ROCK_STEP_OVER_M) continue;
    const cMain = axis === "x" ? b.cx : b.cz;
    const cOff = axis === "x" ? b.cz : b.cx;
    const hMain = axis === "x" ? b.hw : b.hd;
    const hOff = axis === "x" ? b.hd : b.hw;
    if (Math.abs(fixed - cOff) >= hOff + BODY_RADIUS) continue;
    const lo = cMain - hMain - BODY_RADIUS;
    const hi = cMain + hMain + BODY_RADIUS;
    if (p > lo && p < hi) {
      // Inside the slab: leave by the nearer face.
      p = p - lo < hi - p ? lo : hi;
    }
  }
  return p;
}

/** Move a body circle by a raw displacement under the SAME
 *  axis-separated collision stepBody resolves (slide along concrete,
 *  the world's rim is the end of the world) — for the OTHER bodies on
 *  this ground (the Chorus patrol of ground-fight.ts) that carry their
 *  own velocity instead of the hero's input easing. */
export function slideMove(
  x: number,
  z: number,
  dx: number,
  dz: number,
  boxes: GroundBox[],
  contacts?: BoundaryContact[],
  kind: BodyKind = "chorus",
  bounds?: WorldRimBounds,
): { x: number; z: number } {
  let nx = resolveAxis(x + dx, z, boxes, "x");
  let nz = resolveAxis(z + dz, nx, boxes, "z");
  const c = clampToField(nx, nz, kind, contacts, bounds);
  nx = c.x;
  nz = c.z;
  return { x: nx, z: nz };
}

/** Forward unit vector for a yaw (x, z). yaw π faces the shore. */
export function forwardVec(yaw: number): { x: number; z: number } {
  return { x: Math.sin(yaw), z: Math.cos(yaw) };
}

/** Compass heading in degrees: 0 N · 90 E · 180 S · 270 W. */
export function compassDeg(yaw: number): number {
  const d = (yaw * 180) / Math.PI;
  return ((d % 360) + 360) % 360;
}

// ---- cameras (owner amendment, Oct 24 2026 14:38 EDT: BOTH skins) ------------
//
// The ground serves three cameras over ONE body and ONE set of controls:
//   FIRST — in the hero's eyes (eye height, head-bob).
//   THIRD — behind/above the hero, who stands visible on the ground.
//   OVERLAND — the survey vantage (owner, Nov 26 2026): risen above
//   the hero's stand, pitched down over his own land (below).
// The joystick and the look-drag drive the same yaw in both; the switch
// is a view change, never a control change. These helpers stay pure so
// the seam the sequels build on (Chorus bodies on this ground, a weapon
// in the hero's hands, the first fight) is math, not component glue.

export type CameraMode = "first" | "third" | "overland";

export interface CameraPose {
  x: number;
  z: number;
  height: number;
  yaw: number;
  pitch: number;
}

export const BOOM_DIST = 6.5; // meters behind the hero
export const BOOM_UP = 2.6; // meters of rise over the boom
export const TARGET_UP = 1.5; // the point the third camera reads over
export const FIGURE_HEIGHT = 1.92; // the hero's standing height, meters

/** The first-person camera: the hero's own eyes (bob added by caller). */
export function firstPersonCamera(pose: Pose, bobY = 0): CameraPose {
  return { x: pose.x, z: pose.z, height: EYE_HEIGHT + bobY, yaw: pose.yaw, pitch: pose.pitch };
}

/** The third-person camera: behind and above the hero, the boom
 *  shortened by whatever concrete stands in its way (marched along the
 *  boom segment — the camera never sits inside a bunker). Pitch reads
 *  from the camera down to the hero's shoulder point, plus the player's
 *  own look pitch on top. */
export function thirdPersonCamera(pose: Pose, boxes: GroundBox[], boomScale = 1, boomLenM?: number): CameraPose {
  const fx = Math.sin(pose.yaw);
  const fz = Math.cos(pose.yaw);
  const targetY = TARGET_UP * boomScale;
  // THE PLAYER'S ZOOM (camera build, Nov 9 2026): when the caller
  // passes an absolute boom length it IS the length — the device
  // record's boomZoomM (game/ground/camera-boom.ts's band), with any
  // hull multiplier already priced in by the caller. boomScale keeps
  // its own job regardless: the shoulder the camera reads over
  // (TARGET_UP / BOOM_UP) scales with the hull beneath it.
  const boomLen =
    boomLenM !== undefined && Number.isFinite(boomLenM)
      ? Math.max(1, boomLenM)
      : BOOM_DIST * boomScale;
  // March the boom: hero shoulder → desired camera position. Every
  // length in the rig scales with boomScale (the orbit pull-back:
  // GroundView lengthens the boom for a ship in the climb, so the
  // hull reads whole instead of as a wall at the foot boom).
  let dist = boomLen;
  const steps = 26;
  for (let i = 1; i <= steps; i++) {
    const d = (i / steps) * boomLen;
    const x = pose.x - fx * d;
    const z = pose.z - fz * d;
    const y = targetY + BOOM_UP * boomScale * (d / boomLen) + 0.35 * boomScale;
    const inside = boxes.some(
      (b) =>
        Math.abs(x - b.cx) < b.hw + 0.3 &&
        Math.abs(z - b.cz) < b.hd + 0.3 &&
        y < b.height + 0.25,
    );
    if (inside) {
      dist = Math.max(1.2 * boomScale, ((i - 1) / steps) * boomLen);
      break;
    }
  }
  const cx = pose.x - fx * dist;
  const cz = pose.z - fz * dist;
  const cy = targetY + BOOM_UP * boomScale * (dist / boomLen) + 0.35 * boomScale;
  const lookPitch = Math.atan2(targetY - cy, Math.max(0.6, dist));
  return {
    x: cx,
    z: cz,
    height: cy,
    yaw: pose.yaw,
    pitch: Math.max(-PITCH_MAX, Math.min(PITCH_MAX, lookPitch + pose.pitch)),
  };
}

/** THE OVERLAND STAND (owner, Nov 26 2026): the third camera — a
 *  vantage over the hero's own stand. He stays where he stands; the
 *  camera rises OVERLAND_HEIGHT_M above him and pulls
 *  OVERLAND_BACK_M back along his facing, pitched down over the
 *  land: his section reads whole — plots, guns, the door, the shore
 *  — inside the renderer's own haze (FAR 300 m; the shore stands
 *  ~290 m from the rear-center vantage). His yaw is the survey:
 *  look-drag turns the stand a full 360°. His look pitch tilts
 *  inside the survey band only (OVERLAND_PITCH_MIN..MAX, both
 *  downward — an overland stand never reads sky): level pitch reads
 *  the band's heart, the full look range sweeps it end to end.
 *  Height comes back hero-relative like the third-person rig's —
 *  the view loop stands it on the hero's terrain, unchanged. No
 *  box march: at this height nothing on the field can swallow the
 *  camera, and a vantage that dodges behind concrete would lie
 *  about where it stands. */
export const OVERLAND_HEIGHT_M = 46;
export const OVERLAND_BACK_M = 18;
export const OVERLAND_PITCH_MIN = -1.15; // steepest read: ~66° down
export const OVERLAND_PITCH_MAX = -0.18; // shallowest read: ~10° down
export const OVERLAND_PITCH_BASE = -0.62; // the band's heart: ~36° down

export function overlandCamera(pose: Pose): CameraPose {
  const fx = Math.sin(pose.yaw);
  const fz = Math.cos(pose.yaw);
  // The hero's own look pitch (clamped ±PITCH_LIMIT by the look
  // controls, ±~1.4 rad) sweeps the survey band: normalise it to
  // 0..1 over ±PITCH_MAX*4 so ordinary look angles land mid-band
  // and only a deliberate full tilt reaches the ends.
  const sweep = Math.max(-1, Math.min(1, pose.pitch / (PITCH_MAX * 4)));
  const pitch =
    sweep >= 0
      ? OVERLAND_PITCH_BASE + sweep * (OVERLAND_PITCH_MAX - OVERLAND_PITCH_BASE)
      : OVERLAND_PITCH_BASE + sweep * (OVERLAND_PITCH_BASE - OVERLAND_PITCH_MIN);
  return {
    x: pose.x - fx * OVERLAND_BACK_M,
    z: pose.z - fz * OVERLAND_BACK_M,
    height: OVERLAND_HEIGHT_M,
    yaw: pose.yaw,
    pitch,
  };
}

// ---- texture bakes (pure pixels — the view wraps them in ImageData) ----------
//
// Every bake is seeded and periodic where it must tile. The palette is
// the game's own: terrainRGB from the world terrain field, so the ground
// under your boots is the same Ashen Wastes the globe wears.

type Noise = (x: number, y: number) => number;

/** Tileable value noise: lattice wraps at `period`, so a bake tiles
 *  seamlessly. Deterministic per seed string. */
function tileNoise(seed: string, period: number): Noise {
  return (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const w = (n: number) => ((n % period) + period) % period;
    const a = hash01(`${seed}:${w(ix)}:${w(iy)}`);
    const b = hash01(`${seed}:${w(ix + 1)}:${w(iy)}`);
    const c = hash01(`${seed}:${w(ix)}:${w(iy + 1)}`);
    const d = hash01(`${seed}:${w(ix + 1)}:${w(iy + 1)}`);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

export interface BakedPixels {
  size: number;
  data: Uint8ClampedArray;
}

function putPx(data: Uint8ClampedArray, size: number, x: number, y: number, r: number, g: number, b: number) {
  const i = (y * size + x) * 4;
  data[i] = r;
  data[i + 1] = g;
  data[i + 2] = b;
  data[i + 3] = 255;
}

/** THE GROUND TILE — 512px covering GROUND_TILE_METERS (256px until
 *  the graphics re-render, Nov 6 2026 — the painters below work in
 *  normalised UV, so the picture is identical at 4x the texels),
 *  baked from terrainRGB at Ashen-Wastes corruption (0.87 → 1.0
 *  across the tile's own weather): basalt, cracked ash, ember veins
 *  where the detail hash spikes — the exact rule the globe's blight
 *  ramp uses. */
export const GROUND_TILE_METERS = 24;
export function bakeGroundTile(): BakedPixels {
  const size = 512;
  const data = new Uint8ClampedArray(size * size * 4);
  const broad = tileNoise("ground:broad", 4);
  const mid = tileNoise("ground:mid", 16);
  const fine = tileNoise("ground:fine", 64);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Deep in the blight ramp (0.87 → 1.0): the Ashen Wastes read
      // scorched umber and black, never the olive of the healthy ramp.
      const corr = 0.87 + broad(u * 4, v * 4) * 0.13;
      const elev = 0.3 + mid(u * 16, v * 16) * 0.34 + (fine(u * 64, v * 64) - 0.5) * 0.08;
      const detail = fine(u * 64 + 31.7, v * 64 + 11.3);
      const [r, g, b] = terrainRGB(Math.min(1, Math.max(0, elev)), corr, detail);
      // Scorch blotches: the darkest weather sits in broad patches.
      const scorch = broad(u * 4 + 13.1, v * 4 + 7.7);
      const k = scorch > 0.72 ? 0.82 : 1;
      putPx(data, size, x, y, r * k, g * k, b * k);
    }
  }
  return { size, data };
}

const HOLDER_TRIM: Record<HolderKind, [number, number, number]> = {
  mine: [52, 211, 153], // emerald — yours
  chorus: [248, 113, 113], // chorus red
  other: [251, 191, 36], // amber — another holder
  none: [107, 114, 128], // unlit grey
  aligned: [192, 132, 252], // PURPLE — the pact (THE COLOR LAW)
  enemy: [239, 68, 68], // RED — a declared war status (THE COLOR LAW)
};

/** A bunker wall: basalt-concrete panels, grime and scorch, a holder
 *  light-strip along the top edge (the wide view's holder colors,
 *  brought down to boot level). 64×64, drawn stretched to any box. */
export function bakeBunkerTexture(holder: HolderKind): BakedPixels {
  const size = 64;
  const data = new Uint8ClampedArray(size * size * 4);
  const grain = tileNoise(`bunker:${holder}`, 8);
  const trim = HOLDER_TRIM[holder];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = grain((x / size) * 8, (y / size) * 8);
      let r = 52 + n * 16;
      let g = 48 + n * 13;
      let b = 50 + n * 12;
      // Panel seams: horizontal courses + staggered verticals.
      if (y % 16 === 0 || (x + Math.floor(y / 16) * 8) % 16 === 0) {
        r *= 0.55; g *= 0.55; b *= 0.55;
      }
      // Scorch streaks run down from the top.
      const streak = hash01(`bunker:streak:${x}`);
      if (streak > 0.8 && y < 26) {
        const k = 1 - (streak - 0.8) * 2.2 * (1 - y / 26);
        r *= k; g *= k; b *= k;
      }
      // The holder light-strip: rows 3..5, lit in the holder's color,
      // dimmed in segments (some segments are dead).
      if (y >= 3 && y <= 5) {
        const seg = Math.floor(x / 8);
        const lit = hash01(`bunker:seg:${holder}:${seg}`) > 0.22;
        const glow = lit ? 1 : 0.25;
        r = trim[0] * glow + r * 0.25;
        g = trim[1] * glow + g * 0.25;
        b = trim[2] * glow + b * 0.25;
      }
      putPx(data, size, x, y, r, g, b);
    }
  }
  return { size, data };
}

/** Emplaced kit: dark gunmetal, vent slits, one amber lens. */
export function bakeTurretTexture(): BakedPixels {
  const size = 64;
  const data = new Uint8ClampedArray(size * size * 4);
  const grain = tileNoise("turret", 8);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = grain((x / size) * 8, (y / size) * 8);
      let r = 30 + n * 10;
      let g = 32 + n * 10;
      let b = 36 + n * 12;
      if (y > 40 && x % 10 < 2) { r *= 0.5; g *= 0.5; b *= 0.5; } // vents
      const dx = x - 32;
      const dy = y - 20;
      if (dx * dx + dy * dy < 16) { r = 251; g = 191; b = 36; } // the lens
      if (y === 8) { r = 216; g = 90; b = 40; } // ember sight-line
      putPx(data, size, x, y, r, g, b);
    }
  }
  return { size, data };
}

/** Basalt shard: near-black rock with ash in the cracks. */
export function bakeRockTexture(): BakedPixels {
  const size = 64;
  const data = new Uint8ClampedArray(size * size * 4);
  const grain = tileNoise("rock", 8);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = grain((x / size) * 8, (y / size) * 8);
      const crack = grain((x / size) * 8 + 40.2, (y / size) * 8 + 9.4);
      let v = 26 + n * 22;
      if (crack > 0.78) v += 26; // ash-filled crack
      putPx(data, size, x, y, v, v * 0.94, v * 0.98);
    }
  }
  return { size, data };
}

/** All six wall textures, in TEX order — baked once, shared by every
 *  scene (they depend only on holder kind, never on the beachhead). */
export function bakeWallTextures(): BakedPixels[] {
  return [
    bakeBunkerTexture("mine"),
    bakeBunkerTexture("chorus"),
    bakeBunkerTexture("other"),
    bakeBunkerTexture("none"),
    bakeTurretTexture(),
    bakeRockTexture(),
  ];
}

/** THE HERO FIGURE — the fallback skin, baked pure (alpha-carrying).
 *  The primary skin is the game's own hero art (the founding legend's
 *  512×768 WebP, drawn as a billboard — the game's art language,
 *  standing on the ground). This bake is what stands there until that
 *  art loads, and forever if it can't: a back-view armored figure in
 *  Ashen Host colors — basalt plate, ember trim, the horned helm —
 *  readable at billboard size. The SKIN SEAM for what comes next
 *  (Chorus bodies, directional art) is this shape: one figure texture
 *  + FIGURE_HEIGHT, swapped at the source, never in the renderer. */
export function bakeHeroFigure(): BakedPixels & { w: number; h: number } {
  const w = 96;
  const h = 144;
  const data = new Uint8ClampedArray(w * h * 4);
  const set = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 4;
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a;
  };
  const cx = w / 2;
  const inEllipse = (x: number, y: number, ex: number, ey: number, rx: number, ry: number) =>
    ((x - ex) ** 2) / (rx * rx) + ((y - ey) ** 2) / (ry * ry) <= 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      // Legs: two armored columns, lower third.
      const legL = y > 104 && Math.abs(dx + 8) < 5.5;
      const legR = y > 104 && Math.abs(dx - 8) < 5.5;
      // Cloak: a trapezoid from the shoulders to the knees, ember hem.
      const cloakHalf = 13 + (y - 40) * 0.16;
      const cloak = y >= 40 && y <= 112 && Math.abs(dx) < cloakHalf;
      // Torso plate above the cloak's waist.
      const torso = y >= 34 && y < 62 && Math.abs(dx) < 15;
      // Pauldrons: wide shoulder ellipses.
      const pauldron = inEllipse(x, y, cx - 16, 38, 9, 7) || inEllipse(x, y, cx + 16, 38, 9, 7);
      // Helm: a dome with two horns sweeping up-out.
      const helm = inEllipse(x, y, cx, 20, 10, 12);
      const hornL = y >= 2 && y <= 14 && Math.abs(dx + 11 - (14 - y) * 0.55) < 2.2;
      const hornR = y >= 2 && y <= 14 && Math.abs(dx - 11 + (14 - y) * 0.55) < 2.2;
      let r = 0, g = 0, b = 0, a = 0;
      if (legL || legR) { r = 34; g = 31; b = 34; a = 255; }
      if (cloak) {
        r = 44; g = 34; b = 30; a = 255;
        if (y > 104) { r = 148; g = 62; b = 30; } // ember hem
        if (Math.abs(dx) < 1.6) { r = 96; g = 44; b = 26; } // center seam
      }
      if (torso) { r = 52; g = 48; b = 54; a = 255; }
      if (pauldron) { r = 62; g = 56; b = 60; a = 255; }
      if (helm) { r = 40; g = 37; b = 42; a = 255; }
      if (hornL || hornR) { r = 120; g = 108; b = 96; a = 255; }
      // The back sigil: an emerald race-light between the shoulders.
      if (inEllipse(x, y, cx, 48, 3.2, 5)) { r = 52; g = 211; b = 153; a = 255; }
      if (a) set(x, y, r, g, b, a);
    }
  }
  return { size: w, w, h, data };
}

/** The far ridge silhouette: skyline height (0..1 of the sky band) per
 *  azimuth sample — a full 360° ring of broken Draconian highlands,
 *  deterministic. The view samples it by view azimuth for parallax. */
export const RIDGE_SAMPLES = 1024;
export function bakeRidgeLine(): Float32Array {
  const out = new Float32Array(RIDGE_SAMPLES);
  const n = tileNoise("ridge", 64);
  for (let i = 0; i < RIDGE_SAMPLES; i++) {
    const a = (i / RIDGE_SAMPLES) * 64;
    out[i] = 0.25 + n(a, 3.3) * 0.55 + Math.max(0, n(a * 2, 8.8) - 0.62) * 0.5;
  }
  return out;
}
