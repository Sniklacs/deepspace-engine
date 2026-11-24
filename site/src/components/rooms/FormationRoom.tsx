// FORMATION — operation 8. THE QUICK FLICK FIELD, re-carried against
// the Lab original (Nov 24 2026, cleanup queue — Hans's conviction on
// the shipped room: "Not one thing here that lets me make a
// formation, not information about it, nothing — just another
// worthless skin").
//
// THE LAB ORIGINAL IS THE SPEC (ts-spaces/the-formation-room, graded
// by Hans Nov 23; formation-room-spec-2026-11-23.md). The shipped
// room could only MOVE the groups a doctrine default had placed, on
// a formation made elsewhere. What the Lab graded, and this room now
// carries, on the game's real records:
//
//   THE RAIL — the formation's own kinds stand ready at the field's
//     foot: bodies loaded in the formation but not yet arranged
//     (loaded − arranged, read off the formation record). Tap a kind
//     to take it in hand; flick it onto the field and a group of that
//     kind stands in the plan; flick a field figure down off the near
//     edge and its group goes back to the rail. Kinds the formation
//     doesn't carry stand at zero with their true home count read
//     through the ONE kind source (war/troops rosterByType — the
//     formation-load fix's source; no forked picker). A sixth stand
//     stands locked: the line is pre-planned for a sixth squad, its
//     banner not won (the squad book carries five vectors today).
//   THE HAND — flick: the figure SCUTTLES out kicking up dust
//     (~175 ms, the hand frees at launch); brush: he follows the
//     finger 1:1, the invisible 6×4 order only catches him when he
//     settles; tap: his comms plate rises; long-hold (~450 ms): he
//     rises in the hologram pop-up — name, job, life, supply, the
//     Bulge — and settles back when the finger lifts.
//   THE DROP — pick a carved shape, call back the filed plan, or
//     bring in a field code, and the command ship (the battle
//     dropship cut) comes in over the field, drops the troops into
//     their places, and hovers back to its station at the edge.
//   THE RIM — shapes carved in the rim rock (the Lab's six: THE LINE,
//     THE WEDGE, THE ANVIL, THE WALL, THE HORNS, SKIRMISH — pure
//     arrangements; they never touch a group's role) and the player's
//     recorded formations carved along the far rim: tap one and the
//     field stands on that formation; tap the standing formation's
//     own carving and the ship calls its FILED arrangement back.
//   MAKE — a formation can be MADE here: name it on the dashboard,
//     pick its leader and its kind (raid / exploration / response)
//     on the stones, CARVE NEW fires the real createFormationFn
//     through play.tsx. Loading her ships stays on the loading
//     surfaces (Formations tab — the formation-load fix's ground);
//     this room says so and doors there, it does not fork loading.
//   DASHBOARD — function lives at control scale in the frame, never
//     as text strips over the field: Azazel-3 at the controller post
//     (tap him for his line; the SPEAKER speaks it through the game's
//     voice engine, speaker-only — there is no mic here), the radar
//     instrument (the real tower verdict; the Lab's own steps —
//     400 m ×1, 200 m ×2, 100 m ×4), the formation-work tile
//     (RECORD / MAKE NEW / field codes), Enki's tile and bench.
//   FACTS ON THE FACE: squad name (the standing squad whose vector
//     the group rides; a second bus of the same vector reads its
//     kind), the green life mark, the formation's name. Cell names
//     and entry clocks live in the comms plate and the pop-up —
//     under-finger knowledge, never face paint. Life reads per kind
//     from the real records: roster wounded share over the bodies
//     home + loaded (loaded bodies carry no wounded record — they
//     stand whole).
//
// ONE FORMATION TRUTH: the plan on the formation record
// (saveFormationPlanFn). The Formations tab's Builder, the War
// Room's Builder, the Barracks Field Slate and this room are doors
// onto the same record — no fork. A recorded formation rides into
// battle on the deploy seam (engine copies formation.plan onto the
// raid; formation-entry.ts placedUnitsFromPlan stages it).
// The game's four shape TEMPLATES (formation-plan.ts) re-role as
// well as re-place; they stay on the Builder surfaces — the rim
// here carries the Lab's six arrangement shapes. QF1 field codes
// (positions) are this room's; DOCTRINE- codes (playbook loads)
// stay the War Room's.
//
// NAMED GAPS, NOT FAKED:
//   · Enki's paint: the Lab's squirter paints the squad holding the
//     Target order. The game's standing orders are vectors — the
//     plan record carries no target mark and no paint verb stands
//     for field squads (paintTargetFn is the seated ship's verb).
//     The bench names it; no fake squirter stands here.
//   · Per-race field art: the ground is the shared colony ground
//     (rooms-art seam) — race paintings for this room are owed art,
//     named in the race-fit audit, not improvised here.
import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import {
  defaultPlanForFormation, doctrineEnterAtS, groupSoakRead,
} from "../../game/formation-plan";
import {
  FORMATION_TYPES, PLAN_ROLES, formationTroopCapacity, formationTroopCount, formationTroopsByType,
  type Formation, type FormationPlan, type FormationPlanGroup, type FormationType,
} from "../../game/formations";
import {
  TROOP_JOBS, TROOP_RANGE_M, cohortCount, cohortType, isTroopType, label, rosterByType, supplyWeight,
  type TroopType,
} from "../../game/war/troops";
import { squadDisplayName, squadOf, type StandingSquad } from "../../game/war/squads";
import type { ManeuverVector } from "../../game/war/war-types";
import { radarTowerHeld } from "../../game/ground/ground-radar";
import { ROOM_SHARED_ART, ROOM_TROOP_CUTS, ROOM_TROOP_DISTANCE_CUT } from "../../game/rooms-art";
import { voiceEngine } from "../../game/voice/voice-engine";

// ---------------------------------------------------------------------------
// The invisible cells — ported from the Lab source (cellOf/snapToCell).
// 6 columns × 4 rows worked into the ground; nothing is ever drawn.
// Plan coords run 0..1.5 on each axis; the field works in % (0..100).
// ---------------------------------------------------------------------------
const GRID_COLS = 6, GRID_ROWS = 4;
const toPct = (v: number) => (v / 1.5) * 100;
const toPlan = (p: number) => (p / 100) * 1.5;
function cellOf(xPct: number, yPct: number): { c: number; r: number } {
  return {
    c: Math.max(0, Math.min(GRID_COLS - 1, Math.floor((xPct / 100) * GRID_COLS))),
    r: Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((yPct / 100) * GRID_ROWS))),
  };
}
function cellCode(xPct: number, yPct: number): string {
  const cell = cellOf(xPct, yPct);
  return "ABCDEF".charAt(cell.c) + (cell.r + 1);
}
function cellCenter(code: string): { x: number; y: number } | null {
  const c = "ABCDEF".indexOf(code.charAt(0));
  const r = Number(code.charAt(1)) - 1;
  if (c < 0 || !(r >= 0 && r < GRID_ROWS)) return null;
  return { x: ((c + 0.5) / GRID_COLS) * 100, y: ((r + 0.5) / GRID_ROWS) * 100 };
}
function snapToCell(xPct: number, yPct: number, selfId: string, groups: FormationPlanGroup[]): { x: number; y: number } {
  const cell = cellOf(xPct, yPct);
  const tries = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [-2, 1], [2, -1], [-2, -1]];
  for (const [dc, dr] of tries) {
    const c = cell.c + dc, r = cell.r + dr;
    if (c < 0 || c >= GRID_COLS || r < 0 || r >= GRID_ROWS) continue;
    const taken = groups.some((q) => {
      if (q.id === selfId) return false;
      const qc = cellOf(toPct(q.x), toPct(q.y));
      return qc.c === c && qc.r === r;
    });
    if (!taken) return { x: ((c + 0.5) / GRID_COLS) * 100, y: ((r + 0.5) / GRID_ROWS) * 100 };
  }
  return { x: ((cell.c + 0.5) / GRID_COLS) * 100, y: ((cell.r + 0.5) / GRID_ROWS) * 100 };
}

/** Plain zone words for a field position (the Lab's zoneOf, on %). */
function zoneOf(xPct: number, yPct: number): string {
  const col = xPct < 36 ? "left flank" : xPct > 64 ? "right flank" : "centre";
  const row = yPct < 36 ? "up on the far line" : yPct > 64 ? "back on the near line" : "in the midfield";
  return col + ", " + row;
}

// ---------------------------------------------------------------------------
// QF1 field codes — the Lab source's formationCode/parseFormationCode,
// over plan groups: QF1|<name>|<type>:<cell>,… in group order;
// "--" = that group stands off the field (back on the rail).
// Bring-in matches groups by kind in order; a kind the code names
// that stands on the rail with bodies ready takes the field at its
// cell; a kind with no bodies anywhere is reported, never conjured.
// ---------------------------------------------------------------------------
function fieldCode(name: string, groups: FormationPlanGroup[]): string {
  return "QF1|" + name + "|" + groups.map((g) => `${g.type}:${cellCode(toPct(g.x), toPct(g.y))}`).join(",");
}
function parseFieldCode(
  raw: string,
  base: FormationPlanGroup[],
  readyByType: Record<TroopType, number>,
): { name: string; groups: FormationPlanGroup[]; note: string } | null {
  const parts = (raw ?? "").trim().split("|");
  if (parts.length !== 3 || parts[0] !== "QF1") return null;
  const entries = parts[2].split(",").filter(Boolean);
  if (entries.length === 0) return null;
  const pool = new Map<TroopType, FormationPlanGroup[]>();
  for (const g of base) pool.set(g.type, [...(pool.get(g.type) ?? []), g]);
  const ready = { ...readyByType };
  const groups: FormationPlanGroup[] = [];
  const missing: string[] = [];
  let created = 0;
  for (const e of entries) {
    const [typeRaw, code] = e.split(":");
    if (!isTroopType(typeRaw ?? "") || !code) return null;
    const type = typeRaw as TroopType;
    const mine = pool.get(type) ?? [];
    if (code === "--") {
      if (mine.length > 0) mine.shift(); // stands off the field — back to the rail
      continue;
    }
    const ctr = cellCenter(code.toUpperCase());
    if (!ctr) return null;
    if (mine.length > 0) {
      const g = mine.shift()!;
      groups.push({ ...g, x: toPlan(ctr.x), y: toPlan(ctr.y) });
    } else if ((ready[type] ?? 0) > 0) {
      const role = freshRoleFor(type, groups);
      groups.push({
        id: `pg-code-${type}-${groups.length + 1}`,
        type, count: ready[type], x: toPlan(ctr.x), y: toPlan(ctr.y),
        role, enterAtS: doctrineEnterAtS(type, role),
      });
      ready[type] = 0;
      created++;
    } else {
      missing.push(label(type));
    }
  }
  // Groups the code never names keep their stands (a code is an
  // arrangement brought in, not a clearing of the field).
  for (const rest of pool.values()) groups.push(...rest);
  const bits: string[] = [];
  if (created > 0) bits.push(`${created} kind${created === 1 ? "" : "s"} took the field from the rail`);
  if (missing.length > 0) bits.push(`no ${missing.join(", ")} standing to place`);
  return {
    name: parts[1].slice(0, 48) || "Brought-in formation",
    groups,
    note: bits.length ? ` — ${bits.join("; ")}` : "",
  };
}

/** The role a kind takes when it first takes the field from the rail:
 *  its doctrine seat, preferring the seat with fewest of its kind. */
function freshRoleFor(type: TroopType, groups: FormationPlanGroup[]): ManeuverVector {
  const prefs: Record<TroopType, ManeuverVector[]> = {
    bulwark: ["MAIN", "RESERVE", "REAR"],
    reaver: ["FLANK_LEFT", "FLANK_RIGHT", "RESERVE", "MAIN"],
    longeye: ["REAR", "RESERVE"],
    warden: ["REAR", "RESERVE"],
    thunder: ["REAR", "RESERVE"],
  };
  let best = prefs[type][0];
  let bestN = Infinity;
  for (const role of prefs[type]) {
    const n = groups.filter((g) => g.type === type && g.role === role).length;
    if (n < bestN) { bestN = n; best = role; }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Rim carvings — the Lab's rock: dark basalt worn into the ground's
// edge, the shape's troops as ember pits burned into the stone, the
// name etched under the carving. The rock is the picture, and the
// picture is what you tap. (Seeded drawing ported from the Lab.)
// ---------------------------------------------------------------------------
function rockRnd(seed: number): () => number {
  let t = seed * 9301 + 49297;
  return () => { t = (t * 9301 + 49297) % 233280; return t / 233280; };
}
function carvingSVG(points: { x: number; y: number }[], seed: number, own: boolean): string {
  const rnd = rockRnd(seed || 3);
  const cx = 50, cy = 34, rx = 47, ry = 29;
  const outline: string[] = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const jr = 0.78 + rnd() * 0.42;
    outline.push((cx + rx * jr * Math.cos(a)).toFixed(1) + "," + (cy + ry * jr * Math.sin(a)).toFixed(1));
  }
  let speck = "";
  for (let k = 0; k < 16; k++) {
    const tone = rnd() > 0.5 ? "233,226,200" : "24,16,8";
    speck += `<circle cx="${(12 + rnd() * 76).toFixed(0)}" cy="${(9 + rnd() * 48).toFixed(0)}" r="${(0.8 + rnd() * 1.6).toFixed(1)}" fill="rgba(${tone},${(0.08 + rnd() * 0.14).toFixed(2)})"/>`;
  }
  let mottle = "";
  for (let q = 0; q < 4; q++) {
    mottle += `<ellipse cx="${(24 + rnd() * 52).toFixed(0)}" cy="${(16 + rnd() * 34).toFixed(0)}" rx="${(10 + rnd() * 14).toFixed(0)}" ry="${(5 + rnd() * 7).toFixed(0)}" fill="rgba(${rnd() > 0.5 ? "107,86,56" : "58,44,28"},${(0.16 + rnd() * 0.14).toFixed(2)})"/>`;
  }
  const crack =
    `<path d="M${(18 + rnd() * 14).toFixed(0)} ${(8 + rnd() * 8).toFixed(0)} l${(6 + rnd() * 8).toFixed(0)} ${(10 + rnd() * 8).toFixed(0)} l-${(3 + rnd() * 6).toFixed(0)} ${(9 + rnd() * 7).toFixed(0)}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="1.1"/>` +
    `<path d="M${(58 + rnd() * 16).toFixed(0)} ${(44 + rnd() * 10).toFixed(0)} l${(5 + rnd() * 7).toFixed(0)} -${(8 + rnd() * 7).toFixed(0)} l${(6 + rnd() * 6).toFixed(0)} -${(4 + rnd() * 6).toFixed(0)}" fill="none" stroke="rgba(255,122,46,.38)" stroke-width="1"/>`;
  const dots = points.map((pt, di) => {
    const x = (16 + pt.x * 0.68).toFixed(1), y = (12 + pt.y * 0.44).toFixed(1);
    if (own) {
      return `<circle cx="${x}" cy="${y}" r="6.4" fill="rgba(255,150,50,.16)"/>` +
        `<circle cx="${x}" cy="${y}" r="4.4" fill="#e8dfc0" stroke="rgba(10,8,4,.65)" stroke-width="1.2"/>` +
        `<circle class="fember" style="animation-delay:${(-di * 0.7).toFixed(1)}s" cx="${x}" cy="${y}" r="1.9" fill="#ff8a2e"/>`;
    }
    return `<circle cx="${x}" cy="${y}" r="6.6" fill="rgba(255,130,40,.20)"/>` +
      `<circle cx="${x}" cy="${y}" r="4.3" fill="#170f06"/>` +
      `<circle class="fember" style="animation-delay:${(-di * 0.7).toFixed(1)}s" cx="${x}" cy="${y}" r="3.1" fill="#ff9a2e"/>` +
      `<circle cx="${x}" cy="${y}" r="1.2" fill="#ffd34d"/>`;
  }).join("");
  return `<svg viewBox="0 0 100 68" aria-hidden="true" style="display:block;width:100%;height:auto">` +
    `<polygon points="${outline.join(" ")}" fill="#5a4630" stroke="rgba(20,14,8,.4)" stroke-width="1.4"/>` +
    `<polygon points="${outline.join(" ")}" fill="none" stroke="rgba(255,238,196,.10)" stroke-width="1" transform="translate(0,-1.4)"/>` +
    mottle + speck + crack + dots + `</svg>`;
}

// ---------------------------------------------------------------------------
// The Lab's six carved shapes — positions per kind (% of the field),
// the Lab's own numbers keyed by its squad order (Warden, Longeye,
// Bulwark, Reaver, Thunder). Pure arrangements: a shape moves the
// groups a formation already fields; roles and clocks are untouched.
// A kind fielding several groups fans them around its point.
// ---------------------------------------------------------------------------
const SHAPES: { id: string; name: string; pts: Record<TroopType, [number, number]>; spot: { left?: string; right?: string; top?: string; bottom?: string }; rot: string }[] = [
  { id: "line", name: "THE LINE", pts: { warden: [14, 40], longeye: [32, 40], bulwark: [50, 40], reaver: [68, 40], thunder: [86, 40] }, spot: { left: "23%", bottom: "8px" }, rot: "-3deg" },
  { id: "wedge", name: "THE WEDGE", pts: { warden: [50, 20], longeye: [30, 42], bulwark: [70, 42], reaver: [13, 64], thunder: [87, 64] }, spot: { left: "42%", bottom: "26px" }, rot: "2deg" },
  { id: "anvil", name: "THE ANVIL", pts: { warden: [62, 24], longeye: [22, 74], bulwark: [38, 24], reaver: [50, 48], thunder: [78, 74] }, spot: { left: "59%", bottom: "8px" }, rot: "-1.5deg" },
  { id: "wall", name: "THE WALL", pts: { warden: [16, 28], longeye: [80, 28], bulwark: [36, 28], reaver: [58, 28], thunder: [50, 60] }, spot: { left: "6px", top: "42%" }, rot: "-4deg" },
  { id: "horns", name: "THE HORNS", pts: { warden: [32, 46], longeye: [68, 46], bulwark: [88, 22], reaver: [12, 22], thunder: [50, 70] }, spot: { right: "10px", top: "27%" }, rot: "3.5deg" },
  { id: "skirmish", name: "SKIRMISH", pts: { warden: [16, 60], longeye: [34, 24], bulwark: [52, 68], reaver: [70, 28], thunder: [88, 62] }, spot: { right: "12px", bottom: "20%" }, rot: "-2.5deg" },
];
const FAN_OFFSETS: [number, number][] = [[0, 0], [-7, 5], [7, 5], [-13, -2], [13, -2], [0, 11]];

/** The rail's order — the Lab's squad order. */
const RAIL_ORDER: TroopType[] = ["warden", "longeye", "bulwark", "reaver", "thunder"];

/** Life of a kind, read off the real records: the roster's wounded
 *  share over every body of that kind — home cohorts carry the
 *  wounded count; bodies loaded in the formation carry no wounded
 *  record and stand whole. Null when no body of the kind stands. */
function kindLifePct(state: GameState, formation: Formation, type: TroopType): number | null {
  let total = 0, wounded = 0;
  for (const c of state.troops?.home.roster.cohorts ?? []) {
    if (cohortType(c) !== type) continue;
    const n = cohortCount(c);
    total += n;
    wounded += Math.max(0, Math.min(n, Math.trunc(c.wounded || 0)));
  }
  total += formationTroopsByType(formation)[type] ?? 0;
  if (total <= 0) return null;
  return Math.round((100 * (total - wounded)) / total);
}

/** Hero/leader roster available to lead a formation (the Formations
 *  tab's own read — one source, mirrored, not forked state). */
function leaderRoster(state: GameState): { id: string; name: string }[] {
  const out: { id: string; name: string }[] = [];
  for (const h of state.prologue?.heroes ?? []) out.push({ id: h.id, name: h.name });
  for (const l of state.leaders ?? []) out.push({ id: l.id, name: l.name });
  return out;
}

const RADAR_STEPS = [
  { range: 400, zoom: "×1" },
  { range: 200, zoom: "×2" },
  { range: 100, zoom: "×4" },
] as const;

/** The battle dropship cut — the ship that delivers a picked shape. */
const DROP_SHIP_ART = "/art/battle/units/dropship.webp";

type HeldState =
  | { kind: "new"; type: TroopType; count: number }
  | { kind: "group"; group: FormationPlanGroup };

interface TrackState {
  pointerId: number;
  groupId: string | null;
  samples: { x: number; y: number; t: number }[];
  moved: boolean;
  popped: boolean;
  holdTimer: ReturnType<typeof setTimeout> | null;
  grabDX: number;
  grabDY: number;
  lastDust: number;
}

interface DustP { key: number; x: number; y: number; size: number; kind: "scuttle" | "brush" | "puff" }

interface FlyState {
  key: number;
  type: TroopType;
  from: { x: number; y: number };
  to: { x: number; y: number };
  hideId?: string;
  done: () => void;
}

export default function FormationRoom({
  state, raceId, onLeave, onSaveFormationPlan, onOpenOfficer, onCreateFormation, onOpenLoadout,
}: {
  state: GameState;
  raceId?: string | null;
  onLeave: () => void;
  onSaveFormationPlan: (formationId: string, plan: FormationPlan) => void;
  onOpenOfficer: () => void;
  /** MAKE: fires createFormationFn in play.tsx; resolves the new
   *  formation's id (null when the server refused). */
  onCreateFormation?: (name: string, type: FormationType, heroId: string) => Promise<string | null>;
  /** The door to the loading surfaces (Formations tab). */
  onOpenLoadout?: () => void;
}) {
  const formations = useMemo(() => state.formations?.formations ?? [], [state.formations]);
  const [formationId, setFormationId] = useState<string | null>(null);
  const formation: Formation | null =
    formations.find((f) => f.id === formationId) ?? formations.find((f) => f.status === "standby") ?? formations[0] ?? null;

  const filedGroups = useMemo(
    () => (formation ? formation.plan?.groups ?? defaultPlanForFormation(formation, 0).groups : []),
    [formation],
  );
  const [draft, setDraft] = useState<{ forId: string; groups: FormationPlanGroup[] } | null>(null);
  const groups: FormationPlanGroup[] = formation
    ? draft && draft.forId === formation.id ? draft.groups : filedGroups
    : [];
  const setGroups = (gs: FormationPlanGroup[]) => { if (formation) setDraft({ forId: formation.id, groups: gs }); };
  const dirty = !!formation && !!draft && draft.forId === formation.id &&
    JSON.stringify(draft.groups) !== JSON.stringify(filedGroups);

  // The rail's truth: bodies loaded in the formation, minus the
  // bodies the plan already arranges, per kind.
  const loadedByType = useMemo(
    () => (formation ? formationTroopsByType(formation) : { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 }),
    [formation],
  );
  const arrangedByType = useMemo(() => {
    const out: Record<TroopType, number> = { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 };
    for (const g of groups) out[g.type] += g.count;
    return out;
  }, [groups]);
  const readyByType = useMemo(() => {
    const out = { ...loadedByType } as Record<TroopType, number>;
    for (const t of RAIL_ORDER) out[t] = Math.max(0, (loadedByType[t] ?? 0) - (arrangedByType[t] ?? 0));
    return out;
  }, [loadedByType, arrangedByType]);
  const homeByType = useMemo(
    () => rosterByType(state.troops?.home.roster ?? { cohorts: [], committedWeight: 0, seq: 0 }),
    [state.troops],
  );
  const lifeByType = useMemo(() => {
    const out = {} as Record<TroopType, number | null>;
    if (formation) for (const t of RAIL_ORDER) out[t] = kindLifePct(state, formation, t);
    return out;
  }, [state, formation]);

  const book = state.squads ?? null;
  /** The first group riding each vector is that squad's bus — it
   *  carries the squad's name on its face. */
  const busIds = useMemo(() => {
    const seen = new Map<ManeuverVector, string>();
    for (const g of groups) if (!seen.has(g.role)) seen.set(g.role, g.id);
    return seen;
  }, [groups]);
  const squadFor = (g: FormationPlanGroup): StandingSquad | null => (book ? squadOf(book, g.role) : null);
  const figureName = (g: FormationPlanGroup): string =>
    book && busIds.get(g.role) === g.id ? squadDisplayName(squadOf(book, g.role)) : label(g.type);

  const [held, setHeld] = useState<HeldState | null>(null);
  const [commsId, setCommsId] = useState<string | null>(null);
  const [popId, setPopId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [flies, setFlies] = useState<FlyState[]>([]);
  const flyingIds = useMemo(
    () => new Set(flies.map((f) => f.hideId).filter((id): id is string => !!id)),
    [flies],
  );
  const [dust, setDust] = useState<DustP[]>([]);
  const [dropOrder, setDropOrder] = useState<string[]>([]);
  const [dropActive, setDropActive] = useState(false);
  const [delivering, setDelivering] = useState(false);
  const [shipRun, setShipRun] = useState<{ key: number; legs: { x: number; y: number }[] } | null>(null);
  const [benchOpen, setBenchOpen] = useState(false);
  const [radarIdx, setRadarIdx] = useState(0);
  const [officerLine, setOfficerLine] = useState<string | null>(null);
  const [fwNote, setFwNote] = useState<string | null>(null);
  const [nameText, setNameText] = useState("");
  const [heroIdx, setHeroIdx] = useState(0);
  const [typeIdx, setTypeIdx] = useState(0);
  const [codeText, setCodeText] = useState("");
  const [copied, setCopied] = useState(false);

  const fieldRef = useRef<HTMLDivElement | null>(null);
  const shipRef = useRef<HTMLImageElement | null>(null);
  const trackRef = useRef<TrackState | null>(null);
  const dustKey = useRef(0);
  const flyKey = useRef(0);
  const groupSeq = useRef(0);
  // Flight landings land ~175 ms after the gesture that launched
  // them; a fast commander may already have moved the field again.
  // Landings therefore apply to the LATEST groups, never the
  // gesture-time copy.
  const groupsRef = useRef(groups);
  groupsRef.current = groups;
  const mapGroups = (fn: (gs: FormationPlanGroup[]) => FormationPlanGroup[]) => {
    if (formation) setDraft({ forId: formation.id, groups: fn(groupsRef.current) });
  };

  const towerHeld = useMemo(
    () => (state.beachheads ?? []).some((bh) => radarTowerHeld(bh, state.gameId ?? "")),
    [state.beachheads, state.gameId],
  );
  const leaders = useMemo(() => leaderRoster(state), [state]);
  const busyHeroIds = useMemo(
    () => new Set(formations.filter((f) => f.status === "standby").map((f) => f.heroId)),
    [formations],
  );
  const freeLeaders = leaders.filter((l) => !busyHeroIds.has(l.id));
  const chosenHero = freeLeaders.length ? freeLeaders[heroIdx % freeLeaders.length] : null;
  const chosenType = FORMATION_TYPES[typeIdx % FORMATION_TYPES.length];

  const commsGroup = groups.find((g) => g.id === commsId) ?? null;
  const popGroup = groups.find((g) => g.id === popId) ?? null;
  const exportCode = formation ? fieldCode(formation.name, groups) : "";

  const say = (line: string) => setOfficerLine(line);
  const speak = (line: string) => {
    try {
      voiceEngine.cue({ id: `formation-azazel-${line.length}-${line.slice(0, 12)}`, line, speaker: { id: "azazel-3" } });
    } catch { /* the carved line still reads — speech is the speaker's bonus */ }
  };
  const officerDefault = !formation
    ? "No formation has been made yet. Name one on the dashboard, pick its leader, and carve it in."
    : `${groups.length} group${groups.length === 1 ? "" : "s"} stand on ${formation.name}'s ground. ${dirty ? "The arrangement under your finger is not carved in yet." : "The field stands as filed."}`;
  const officerText = officerLine ?? officerDefault;

  // --- dust ---------------------------------------------------------------
  const spawnDust = (x: number, y: number, kind: DustP["kind"], size?: number) => {
    const key = ++dustKey.current;
    setDust((d) => [...d.slice(-26), { key, x, y, size: size ?? 13 + Math.random() * 15, kind }]);
    setTimeout(() => setDust((d) => d.filter((p) => p.key !== key)), kind === "puff" ? 580 : 540);
  };
  const dustTrail = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    for (let i = 1; i <= 5; i++) {
      const k = i;
      setTimeout(() => spawnDust(from.x + ((to.x - from.x) * k) / 5, from.y + ((to.y - from.y) * k) / 5, "scuttle"), k * 26);
    }
  };

  // --- the scuttle ----------------------------------------------------------
  // A figure flies from where it stands to where it lands, dust on
  // its way, ~175 ms — and the hand is already free at launch, so
  // flights run concurrently: a fast commander flicks the next man
  // while this one is still scuttling, and every flight lands.
  const startFly = (type: TroopType, from: { x: number; y: number }, to: { x: number; y: number }, done: () => void, hideId?: string) => {
    dustTrail(from, to);
    const key = ++flyKey.current;
    setFlies((fs) => [...fs, { key, type, from, to, hideId, done }]);
  };
  const finishFly = (f: FlyState) => {
    f.done();
    setFlies((fs) => fs.filter((q) => q.key !== f.key));
  };

  // --- the ship -------------------------------------------------------------
  useEffect(() => {
    if (!shipRun || !shipRef.current || !fieldRef.current) return;
    const el = shipRef.current;
    const rect = fieldRef.current.getBoundingClientRect();
    const homeCx = rect.width * 0.075, homeCy = rect.height * 0.13;
    const frames: Keyframe[] = [{ transform: "translate(0px, 0px) rotate(0deg)" }];
    for (const leg of shipRun.legs) {
      const dx = (rect.width * leg.x) / 100 - homeCx;
      const dy = Math.max(-homeCy + 8, (rect.height * leg.y) / 100 - 92 - homeCy);
      frames.push({ transform: `translate(${dx.toFixed(0)}px, ${dy.toFixed(0)}px) rotate(${dx > 4 ? 3 : dx < -4 ? -3 : 0}deg)` });
    }
    frames.push({ transform: "translate(0px, 0px) rotate(0deg)" });
    const anim = el.animate(frames, { duration: 480 + shipRun.legs.length * 300, easing: "cubic-bezier(.3,.7,.3,1)" });
    return () => { anim.cancel(); };
  }, [shipRun]);

  /** THE DROP: the ship comes in and the troops take their new
   *  stands — the draft lands at once, the falling figures and the
   *  ship's run are the room presenting the change it was ordered. */
  const deliver = (next: FormationPlanGroup[], note: string) => {
    if (!formation) return;
    setGroups(next);
    setCommsId(null);
    setPopId(null);
    const moved = next.filter((g) => {
      const was = groups.find((q) => q.id === g.id);
      return !was || was.x !== g.x || was.y !== g.y;
    });
    const order = [...moved].sort((a, b) => a.x - b.x);
    setDropOrder(order.map((g) => g.id));
    setDropActive(true);
    setDelivering(true);
    setShipRun({ key: Date.now(), legs: order.map((g) => ({ x: toPct(g.x), y: toPct(g.y) })) });
    const total = 560 + order.length * 300;
    setTimeout(() => { setDelivering(false); setDropActive(false); }, total);
    say(note);
  };

  // --- field verbs ------------------------------------------------------------
  const sendToRail = (g: FormationPlanGroup) => {
    setGroups(groups.filter((q) => q.id !== g.id));
    if (commsId === g.id) setCommsId(null);
    if (popId === g.id) setPopId(null);
    spawnDust(toPct(g.x), Math.min(97, toPct(g.y) + 4), "puff", 30);
    say(`${figureName(g)} back to the rail — ${g.count} ${label(g.type)} stand ready there.`);
  };
  const liftGroup = (g: FormationPlanGroup) => {
    setGroups(groups.filter((q) => q.id !== g.id));
    setCommsId(null);
    setHeld({ kind: "group", group: g });
    say(`${figureName(g)} in hand — flick them where they stand next.`);
  };
  const cancelHeld = () => {
    if (held?.kind === "group") setGroups([...groups, held.group]);
    setHeld(null);
  };
  const placeHeld = (landPct: { x: number; y: number }) => {
    if (!held || !formation) return;
    const h = held;
    setHeld(null);
    if (h.kind === "group") {
      const snapped = snapToCell(landPct.x, landPct.y, h.group.id, groups);
      startFly(h.group.type, { x: toPct(h.group.x), y: toPct(h.group.y) }, snapped, () => {
        mapGroups((gs) => [...gs, { ...h.group, x: toPlan(snapped.x), y: toPlan(snapped.y) }]);
        spawnDust(snapped.x, Math.min(97, snapped.y + 4), "puff", 26);
      });
    } else {
      const role = freshRoleFor(h.type, groups);
      const id = `pg-rail-${h.type}-${++groupSeq.current}`;
      const snapped = snapToCell(landPct.x, landPct.y, id, groups);
      const g: FormationPlanGroup = {
        id, type: h.type, count: h.count, x: toPlan(snapped.x), y: toPlan(snapped.y),
        role, enterAtS: doctrineEnterAtS(h.type, role),
      };
      startFly(h.type, { x: snapped.x, y: 104 }, snapped, () => {
        mapGroups((gs) => [...gs, g]);
        spawnDust(snapped.x, Math.min(97, snapped.y + 4), "puff", 26);
        say(`${label(h.type)} on the field — ${h.count} strong, ${role.replaceAll("_", " ").toLowerCase()}.`);
      });
    }
  };

  const onRailTap = (type: TroopType) => {
    if (!formation) return;
    if (held && ((held.kind === "new" && held.type === type) || (held.kind === "group" && held.group.type === type))) {
      cancelHeld();
      return;
    }
    if (held) cancelHeld();
    const ready = readyByType[type] ?? 0;
    if (ready > 0) {
      setHeld({ kind: "new", type, count: ready });
      say(`${label(type)} in hand — ${ready} ready. Flick them onto the ground.`);
      return;
    }
    const mine = groups.filter((g) => g.type === type);
    if (mine.length > 0) {
      liftGroup(mine[mine.length - 1]);
      return;
    }
    if ((loadedByType[type] ?? 0) === 0) {
      say((homeByType[type] ?? 0) > 0
        ? `${label(type)} — ${homeByType[type]} stand at home, none loaded in ${formation.name}. The loading deck puts them aboard.`
        : `${label(type)} — none standing. Muster them in the Barracks first.`);
    }
  };

  // --- gestures ---------------------------------------------------------------
  const fieldPct = (clientX: number, clientY: number) => {
    const rect = fieldRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)),
      rect,
    };
  };
  const onFieldDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (delivering) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, input, textarea, [data-comms-plate]")) return;
    const figEl = target.closest("[data-group-id]") as HTMLElement | null;
    const groupId = figEl?.dataset.groupId ?? null;
    const { x, y } = fieldPct(e.clientX, e.clientY);
    fieldRef.current?.setPointerCapture?.(e.pointerId);
    const tr: TrackState = {
      pointerId: e.pointerId, groupId,
      samples: [{ x: e.clientX, y: e.clientY, t: performance.now() }],
      moved: false, popped: false, holdTimer: null, grabDX: 0, grabDY: 0, lastDust: 0,
    };
    if (groupId) {
      const g = groups.find((q) => q.id === groupId);
      if (g) {
        tr.grabDX = x - toPct(g.x);
        tr.grabDY = y - toPct(g.y);
        tr.holdTimer = setTimeout(() => {
          if (trackRef.current === tr && !tr.moved) {
            tr.popped = true;
            setPopId(groupId);
            setCommsId(null);
          }
        }, 450);
      }
    }
    trackRef.current = tr;
  };
  const onFieldMove = (e: RPointerEvent<HTMLDivElement>) => {
    const tr = trackRef.current;
    if (!tr || e.pointerId !== tr.pointerId) return;
    tr.samples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (tr.samples.length > 6) tr.samples.shift();
    const first = tr.samples[0], last = tr.samples[tr.samples.length - 1];
    if (Math.abs(last.x - first.x) + Math.abs(last.y - first.y) > 6) {
      if (!tr.moved) {
        tr.moved = true;
        if (tr.holdTimer) clearTimeout(tr.holdTimer);
        if (tr.popped) { tr.popped = false; setPopId(null); }
      }
      if (tr.groupId) {
        const { x, y } = fieldPct(last.x, last.y);
        const nx = Math.max(3, Math.min(97, x - tr.grabDX));
        const ny = Math.max(5, Math.min(95, y - tr.grabDY));
        setDragPos({ id: tr.groupId, x: nx, y: ny });
        setCommsId(null);
        const now = performance.now();
        if (now - tr.lastDust > 85) {
          tr.lastDust = now;
          spawnDust(nx, Math.min(97, ny + 4), "brush");
        }
      }
    }
  };
  const onFieldUp = (e: RPointerEvent<HTMLDivElement>) => {
    const tr = trackRef.current;
    if (!tr || e.pointerId !== tr.pointerId) return;
    trackRef.current = null;
    if (tr.holdTimer) clearTimeout(tr.holdTimer);
    if (tr.popped) { setPopId(null); return; }
    const first = tr.samples[0], last = tr.samples[tr.samples.length - 1];
    const dt = Math.max(1, last.t - first.t);
    const vx = (last.x - first.x) / dt, vy = (last.y - first.y) / dt; // px per ms
    const speed = Math.hypot(vx, vy);
    const { rect } = fieldPct(last.x, last.y);
    const toPctPt = (cx: number, cy: number) => ({
      x: Math.max(2, Math.min(98, ((cx - rect.left) / rect.width) * 100)),
      y: Math.max(4, Math.min(96, ((cy - rect.top) / rect.height) * 100)),
    });
    if (tr.groupId) {
      const g = groups.find((q) => q.id === tr.groupId);
      setDragPos(null);
      if (!g) return;
      if (!tr.moved && dt < 400) {
        setCommsId((cur) => (cur === g.id ? null : g.id));
        return;
      }
      if (tr.moved) {
        const relY = ((last.y - rect.top) / rect.height) * 100;
        if ((vy > 0.55 && speed > 0.7) || relY > 97) { sendToRail(g); return; }
        if (speed > 0.35) {
          const land = toPctPt(last.x + vx * 120, last.y + vy * 120);
          const snapped = snapToCell(land.x, land.y, g.id, groups);
          startFly(g.type, { x: toPct(g.x), y: toPct(g.y) }, snapped, () => {
            mapGroups((gs) => gs.map((q) => (q.id === g.id ? { ...q, x: toPlan(snapped.x), y: toPlan(snapped.y) } : q)));
            setCommsId(g.id);
            spawnDust(snapped.x, Math.min(97, snapped.y + 4), "puff", 24);
          }, g.id);
        } else {
          const raw = toPctPt(last.x, last.y);
          const land = {
            x: Math.max(3, Math.min(97, raw.x - tr.grabDX)),
            y: Math.max(5, Math.min(95, raw.y - tr.grabDY)),
          };
          const snapped = snapToCell(land.x, land.y, g.id, groups);
          setGroups(groups.map((q) => (q.id === g.id ? { ...q, x: toPlan(snapped.x), y: toPlan(snapped.y) } : q)));
          setSettlingId(g.id);
          setTimeout(() => setSettlingId(null), 160);
          spawnDust(snapped.x, Math.min(97, snapped.y + 4), "brush");
        }
      }
      return;
    }
    // Bare ground: a held troop lands where the flick ends; a plain
    // tap with empty hands closes the comms.
    if (held) {
      const land = toPctPt(last.x + vx * 130, last.y + vy * 130);
      placeHeld(land);
    } else if (!tr.moved) {
      setCommsId(null);
      setPopId(null);
    }
  };
  const onFieldCancel = () => {
    const tr = trackRef.current;
    if (tr?.holdTimer) clearTimeout(tr.holdTimer);
    trackRef.current = null;
    setDragPos(null);
    setPopId(null);
  };

  // --- rim + formwork verbs ---------------------------------------------------
  const selectFormation = (f: Formation) => {
    setFormationId(f.id);
    setDraft(null);
    setHeld(null);
    setCommsId(null);
    setPopId(null);
    say(`${f.name} stands on the field — as filed.`);
  };
  const recallFiled = () => {
    if (!formation) return;
    if (!dirty) { say(`${formation.name} already stands as filed.`); return; }
    deliver(filedGroups.map((g) => ({ ...g })), `${formation.name} — the ship calls the filed arrangement back.`);
  };
  const applyShape = (shape: (typeof SHAPES)[number]) => {
    if (!formation || groups.length === 0) return;
    const perType = new Map<TroopType, number>();
    const targets = new Map<string, { x: number; y: number }>();
    for (const g of groups) {
      const idx = perType.get(g.type) ?? 0;
      perType.set(g.type, idx + 1);
      const [px, py] = shape.pts[g.type];
      const [ox, oy] = FAN_OFFSETS[idx % FAN_OFFSETS.length];
      targets.set(g.id, {
        x: Math.max(4, Math.min(96, px + ox)),
        y: Math.max(6, Math.min(94, py + oy)),
      });
    }
    deliver(groups.map((g) => ({ ...g, x: toPlan(targets.get(g.id)!.x), y: toPlan(targets.get(g.id)!.y) })),
      `${shape.name} — the ship is bringing them in.`);
  };
  const record = () => {
    if (!formation) return;
    onSaveFormationPlan(formation.id, { groups, updatedAt: Date.now() });
    setDraft(null);
    setFwNote(`${formation.name} — carved in. It rides into battle with you.`);
    say(`${formation.name} carved in — the arrangement stands as you left it.`);
  };
  const makeNew = () => {
    if (!onCreateFormation || !chosenHero) return;
    const name = nameText.trim().slice(0, 48);
    if (!name) { setFwNote("Name the formation first — the name goes on the carving."); return; }
    void onCreateFormation(name, chosenType, chosenHero.id).then((id) => {
      if (id) {
        setFormationId(id);
        setDraft(null);
        setHeld(null);
        setNameText("");
        setFwNote(`${name} — made, under ${chosenHero.name}. Load her ships, then arrange her here.`);
        say(`${name} made. She stands empty until her ships are loaded.`);
      } else {
        setFwNote("The carving didn't take — the server refused it. The name and leader stand as you set them.");
      }
    });
  };
  const importCode = () => {
    if (!formation) return;
    const parsed = parseFieldCode(codeText, groups, readyByType);
    if (!parsed) { setFwNote("That code doesn't read — QF1 codes carry this field's own kinds and cells."); return; }
    setCodeText("");
    deliver(parsed.groups, `${parsed.name} — brought in, the ship sets the field.`);
    setFwNote(`${parsed.name} stands on the field${parsed.note}. Record it to keep it in the rock.`);
  };


  const arrangedBodies = groups.reduce((s, g) => s + g.count, 0);
  const loadedBodies = RAIL_ORDER.reduce((s, t) => s + (loadedByType[t] ?? 0), 0);
  const commsSquad: StandingSquad | null = commsGroup ? squadFor(commsGroup) : null;
  const popSquad: StandingSquad | null = popGroup ? squadFor(popGroup) : null;
  const rimFormations = formation
    ? [formation, ...formations.filter((f) => f.id !== formation.id && f.status === "standby")].slice(0, 4)
    : [];
  const REC_SPOTS = [
    { top: "6px", left: "27%", rot: "-2.5deg" },
    { top: "20px", left: "44%", rot: "2deg" },
    { top: "4px", left: "57%", rot: "-3deg" },
    { top: "22px", left: "69%", rot: "2.5deg" },
  ];

  return (
    <OperationsRoomShell room="formation" raceId={raceId} title="Formation"
      sub={formation ? `The Quick Flick Field — ${formation.name}` : "The Quick Flick Field"} onLeave={onLeave}>
      <style>{`
        @keyframes formationDrop { 0% { transform: translate(-50%,-88%) translateY(-112px) scale(.94); opacity: 0; } 30% { opacity: 1; } 100% { transform: translate(-50%,-88%) translateY(0) scale(1); opacity: 1; } }
        @keyframes formationDust { 0% { transform: translate(-50%,-50%) scale(.45); opacity: .95; } 100% { transform: translate(-50%,-88%) scale(1.9); opacity: 0; } }
        @keyframes formationBrush { 0% { transform: translate(-50%,-50%) scale(.6); opacity: .8; } 100% { transform: translate(-50%,-50%) scale(1.6) translateY(-6px); opacity: 0; } }
        @keyframes formationPuff { 0% { transform: translate(-50%,-50%) scale(.3); opacity: .9; } 100% { transform: translate(-50%,-50%) scale(1.5); opacity: 0; } }
        @keyframes formationEmber { from { opacity: .72; } to { opacity: 1; } }
        .fember { animation: formationEmber 3.4s ease-in-out infinite alternate; }
      `}</style>
      <div className="absolute inset-0 flex flex-col">
        {/* ================= THE FIELD ================= */}
        <div ref={fieldRef} className="relative min-h-0 flex-1 touch-none overflow-hidden" data-testid="flick-field"
          onPointerDown={onFieldDown} onPointerMove={onFieldMove} onPointerUp={onFieldUp} onPointerCancel={onFieldCancel}>
          {/* parked buggies stand on the ground (Lab furniture, shared cut) */}
          <img src={ROOM_SHARED_ART.doomBuggy} alt="" aria-hidden="true" draggable={false}
            className="pointer-events-none absolute bottom-[16%] left-[3.5%] z-[3] w-[15%] max-w-36 opacity-90" />
          <img src={ROOM_SHARED_ART.doomBuggy} alt="" aria-hidden="true" draggable={false}
            className="pointer-events-none absolute right-[4%] top-[9%] z-[3] w-[11%] max-w-28 -scale-x-100 opacity-80" />
          <span className="pointer-events-none absolute left-[14px] top-[8px] z-[2] text-[11px] uppercase tracking-[.22em] text-amber-100/50" style={{ textShadow: "0 1px 2px rgba(0,0,0,.6)" }}>Far line · enemy side</span>
          <span className="pointer-events-none absolute bottom-[96px] right-[12px] z-[2] text-[11px] uppercase tracking-[.22em] text-amber-100/50" style={{ textShadow: "0 1px 2px rgba(0,0,0,.6)" }}>Near line · your edge</span>

          {/* RECORDED FORMATIONS — carved along the far rim. The
              carvings stand UNDER the figures (z 8 < figure z): a
              troop standing at the far line stays grabbable — the
              carving takes the tap only where no figure covers it. */}
          <div className="pointer-events-none absolute inset-0 z-[8]">
            {rimFormations.map((f, i) => {
              const pts = (f.plan?.groups ?? defaultPlanForFormation(f, 0).groups).map((g) => ({ x: toPct(g.x), y: toPct(g.y) }));
              const spot = REC_SPOTS[i % REC_SPOTS.length];
              const isStanding = formation?.id === f.id;
              return (
                <button key={f.id} type="button" data-testid={`rim-formation-${f.id}`}
                  aria-label={isStanding ? `${f.name} — the standing formation. Tap and the ship calls its filed arrangement back.` : `${f.name} — recorded formation. Tap and the field stands on it.`}
                  onClick={() => { if (isStanding) recallFiled(); else selectFormation(f); }}
                  className="pointer-events-auto absolute w-16 touch-manipulation bg-transparent p-0 text-center"
                  style={{ top: spot.top, left: spot.left, transform: `rotate(${spot.rot})`, filter: "drop-shadow(0 2px 3px rgba(0,0,0,.35))" }}>
                  <span dangerouslySetInnerHTML={{ __html: carvingSVG(pts, 40 + i * 7, true) }} />
                  <span className="block text-center text-[9px] font-bold uppercase tracking-[.18em]"
                    style={{ color: isStanding ? "#ffd9a0" : "rgba(28,19,9,.94)", textShadow: "0 1px 0 rgba(255,240,200,.55), 0 0 7px rgba(255,240,200,.25)" }}>
                    {f.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* THE SIX SHAPES — carved in the rim rock (under the
              figures, same rule as the recordings). */}
          <div className="pointer-events-none absolute inset-0 z-[8]">
            {SHAPES.map((shape, i) => {
              const pts = RAIL_ORDER.map((t) => ({ x: shape.pts[t][0], y: shape.pts[t][1] }));
              return (
                <button key={shape.id} type="button" data-testid={`rim-shape-${shape.id}`}
                  aria-label={`${shape.name} — carved in the rim rock. Tap and the command ship drops the troops into it.`}
                  onClick={() => applyShape(shape)}
                  className="pointer-events-auto absolute w-16 touch-manipulation bg-transparent p-0 text-center"
                  style={{ ...shape.spot, transform: `rotate(${shape.rot})`, filter: "drop-shadow(0 2px 3px rgba(0,0,0,.3))", opacity: formation && groups.length ? 1 : 0.45 }}>
                  <span dangerouslySetInnerHTML={{ __html: carvingSVG(pts, 11 + i * 13, false) }} />
                  <span className="block text-center text-[9px] font-bold uppercase tracking-[.18em]"
                    style={{ color: "rgba(28,19,9,.94)", textShadow: "0 1px 0 rgba(255,240,200,.55), 0 0 7px rgba(255,240,200,.25)" }}>
                    {shape.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* THE COMMAND SHIP — hovers at its station on the field's edge */}
          <img ref={shipRef} src={DROP_SHIP_ART} alt="" aria-hidden="true" draggable={false}
            className="pointer-events-none absolute left-[1%] top-[8%] z-[17] w-[13%] max-w-24"
            style={{ filter: delivering ? "drop-shadow(0 10px 9px rgba(0,0,0,.45)) drop-shadow(0 0 14px rgba(255,150,60,.55))" : "drop-shadow(0 10px 9px rgba(0,0,0,.45))" }} />

          {/* THE FIGURES — free on the colony's own ground */}
          {groups.map((g) => {
            const pos = dragPos && dragPos.id === g.id ? dragPos : { x: toPct(g.x), y: toPct(g.y) };
            const life = lifeByType[g.type];
            const dropIdx = dropActive ? dropOrder.indexOf(g.id) : -1;
            const brushing = dragPos?.id === g.id;
            return (
              <div key={g.id} role="button" tabIndex={0} data-group-id={g.id}
                aria-label={`${figureName(g)} — ${g.count} ${label(g.type)} on the field${life !== null && life !== undefined ? `, life ${life} percent` : ""}. Tap for comms, drag to brush, flick to move, hold to read.`}
                data-testid={`field-group-${g.id}`}
                className="absolute w-[13%] max-w-[76px] touch-none select-none"
                style={{
                  left: `${pos.x}%`, top: `${pos.y}%`,
                  zIndex: brushing ? 24 : 10 + Math.round(pos.y / 8),
                  display: flyingIds.has(g.id) ? "none" : undefined,
                  transform: "translate(-50%,-88%)",
                  transition: settlingId === g.id ? "left 130ms ease-out, top 130ms ease-out" : undefined,
                  animation: dropIdx >= 0 ? `formationDrop .45s ease-out ${(dropIdx * 0.26).toFixed(2)}s both` : undefined,
                }}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setCommsId((cur) => (cur === g.id ? null : g.id)); } }}>
                <img src={ROOM_TROOP_CUTS[g.type]} alt="" aria-hidden="true" draggable={false}
                  className="block w-full"
                  style={{ filter: brushing || commsId === g.id ? "drop-shadow(0 0 10px rgba(255,220,120,.9)) drop-shadow(0 5px 6px rgba(0,0,0,.65))" : "drop-shadow(0 5px 6px rgba(0,0,0,.65))" }} />
                <span className="block text-center text-[11px] font-bold leading-tight text-white/95" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                  {figureName(g)}
                </span>
                {life !== null && life !== undefined ? (
                  <span className="mx-auto mt-[2px] block h-[5px] w-[72%] overflow-hidden rounded-full bg-black/60">
                    <span className="block h-full rounded-full" style={{ width: `${life}%`, background: "linear-gradient(90deg,#22c94e,#39e75f)", boxShadow: "0 0 6px rgba(57,231,95,.8)" }} />
                  </span>
                ) : null}
              </div>
            );
          })}

          {/* the scuttling figures, mid-flight */}
          {flies.map((f) => (
            <FlyFigure key={f.key} fly={f} onDone={() => finishFly(f)} />
          ))}

          {/* dust */}
          {dust.map((d) => (
            <span key={d.key} aria-hidden="true" className="pointer-events-none absolute z-[5] rounded-full"
              style={{
                left: `${d.x}%`, top: `${d.y}%`, width: d.size, height: d.kind === "puff" ? d.size : d.size * 0.62,
                background: d.kind === "puff" ? "transparent" : "radial-gradient(circle, rgba(196,178,148,.75) 0%, rgba(150,135,110,.35) 55%, transparent 72%)",
                border: d.kind === "puff" ? "3px solid rgba(255,190,130,.75)" : undefined,
                animation: `${d.kind === "puff" ? "formationPuff" : d.kind === "brush" ? "formationBrush" : "formationDust"} .52s ease-out forwards`,
              }} />
          ))}

          {/* held banner — a cloth banner, not a chip */}
          {held ? (
            <p className="pointer-events-none absolute left-1/2 top-[3%] z-30 -translate-x-1/2 whitespace-nowrap bg-gradient-to-b from-[#efe6bd] to-[#ddd09a] px-3.5 py-1.5 text-center text-[13px] font-bold uppercase tracking-wider text-[#2c2410]"
              style={{ clipPath: "polygon(1% 8%, 5% 0, 95% 2%, 99% 10%, 100% 88%, 96% 100%, 4% 98%, 0 90%)", boxShadow: "0 4px 10px rgba(0,0,0,.4)" }}
              data-testid="formation-held-banner">
              {held.kind === "new" ? label(held.type) : figureName(held.group)} in hand
              <span className="block text-[10px] font-semibold normal-case tracking-normal text-[#5a4a1c]">flick onto the ground — or tap its rail stand to set it back</span>
            </p>
          ) : null}

          {/* LONG-HOLD POP-UP — he rises to be read, hologram family */}
          {popGroup ? (
            <div className="pointer-events-none absolute z-[35] w-[min(320px,92%)]" data-testid="formation-popup"
              style={{
                // Clamped in px so the whole panel — Bulge pentagon
                // included — always stands inside the field, wherever
                // the troop himself stands (a figure at the field's
                // edge used to push the pentagon off the screen).
                left: `clamp(170px, ${toPct(popGroup.x)}%, calc(100% - 170px))`,
                top: `${toPct(popGroup.y)}%`,
                transform: toPct(popGroup.y) < 50 ? "translate(-50%, 16px)" : "translate(-50%, calc(-100% - 8px))",
                filter: "drop-shadow(0 10px 22px rgba(0,0,0,.55))",
              }}>
              <div className="flex items-end gap-2.5 px-3 py-2.5"
                style={{
                  background: "linear-gradient(180deg, rgba(10,22,38,.9), rgba(6,12,22,.94))",
                  clipPath: "polygon(2% 0, 97% 2%, 100% 92%, 95% 100%, 3% 98%, 0 9%)",
                  boxShadow: "inset 0 0 0 2px rgba(110,180,255,.35), inset 0 0 34px rgba(60,140,255,.18)",
                }}>
                <img src={ROOM_TROOP_CUTS[popGroup.type]} alt="" aria-hidden="true" draggable={false}
                  className="h-32 w-auto flex-none" style={{ filter: "drop-shadow(0 0 14px rgba(90,170,255,.55))" }} />
                <div className="min-w-0 flex-1 text-[#dceeff]">
                  <p className="text-[19px] font-bold leading-tight text-[#fff6d8]" style={{ textShadow: "0 0 10px rgba(90,170,255,.6)" }}>
                    {(popSquad && busIds.get(popGroup.role) === popGroup.id ? squadDisplayName(popSquad) : label(popGroup.type)).toUpperCase()}
                  </p>
                  <p className="text-[10px] uppercase tracking-[.18em] text-[#9fc4e8]">{label(popGroup.type)} · {TROOP_JOBS[popGroup.type]}</p>
                  <p className="mt-1 text-[12px] leading-snug text-[#e6dec0]">
                    {popGroup.count} on the ground, {zoneOf(toPct(popGroup.x), toPct(popGroup.y))}.
                  </p>
                  <div className="mt-1.5 grid gap-[2px] font-mono text-[11px]">
                    <span className="flex justify-between gap-2 border-b border-dashed border-sky-200/25 py-[1px]"><span>LIFE</span><b className="text-[#ffe9a3]">{lifeByType[popGroup.type] !== null && lifeByType[popGroup.type] !== undefined ? `${lifeByType[popGroup.type]}%` : "—"}</b></span>
                    <span className="flex justify-between gap-2 border-b border-dashed border-sky-200/25 py-[1px]"><span>SUPPLY</span><b className="text-[#ffe9a3]">{supplyWeight(popGroup.type) * popGroup.count}</b></span>
                    <span className="flex justify-between gap-2 border-b border-dashed border-sky-200/25 py-[1px]"><span>RANGE</span><b className="text-[#ffe9a3]">{TROOP_RANGE_M[popGroup.type]} m</b></span>
                    <span className="flex justify-between gap-2 py-[1px]"><span>ENTERS</span><b className="text-[#ffe9a3]">T+{popGroup.enterAtS}</b></span>
                  </div>
                  <p className="mt-1.5 text-[11.5px] italic leading-snug text-[#ffe9a3]">Standing order: {ROLE_WORDS[popGroup.role]}.</p>
                </div>
                <BulgePop group={popGroup} groups={groups} />
              </div>
            </div>
          ) : null}

          {/* COMMS PLATE — rises when a squad is tapped */}
          {commsGroup ? (
            <div data-comms-plate data-testid="formation-comms"
              className="absolute inset-x-2 bottom-2 z-40 px-3 py-2.5"
              style={{
                background: "linear-gradient(180deg,#2e313c,#1e2027)",
                clipPath: "polygon(2% 6%, 6% 0, 94% 1%, 98% 5%, 100% 88%, 95% 100%, 4% 98%, 0 92%)",
                boxShadow: "0 -6px 22px rgba(0,0,0,.5), inset 0 0 0 2px rgba(233,226,200,.14)",
                transform: "translateY(0)",
              }}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-[19px] font-bold leading-tight text-[#fff6d8]" style={{ textShadow: "0 2px 0 rgba(0,0,0,.45)" }}>
                    COMMS — {figureName(commsGroup).toUpperCase()}
                  </h2>
                  <p className="text-[12.5px] leading-snug text-[#e6dec0]">
                    {commsSquad && commsSquad.picks.length > 0
                      ? commsSquad.picks.map((p) => `${label(p.type)} ×${p.count}`).join(" · ")
                      : `${commsGroup.count} ${label(commsGroup.type)} ride this bus`} · on the ground, {zoneOf(toPct(commsGroup.x), toPct(commsGroup.y))}.
                  </p>
                </div>
                <button type="button" data-testid="comms-speaker" aria-label="Speaker — hear the comms line"
                  onClick={() => speak(`${figureName(commsGroup)}. ${commsGroup.count} ${label(commsGroup.type)} on the field. Standing order: ${ROLE_WORDS[commsGroup.role]}.`)}
                  className="flex h-11 w-11 flex-none touch-manipulation items-center justify-center rounded-full text-lg text-amber-100"
                  style={{ boxShadow: "inset 0 0 16px rgba(0,0,0,.7), 0 0 10px rgba(255,150,60,.25)", border: "2px solid rgba(190,160,110,.55)", background: "radial-gradient(circle, #050505 1.6px, transparent 2.1px) 0 0/9px 9px, radial-gradient(circle at 38% 34%, #4a4438, #26221b 62%, #171410)" }}>
                  <span aria-hidden="true">🔊</span>
                </button>
              </div>
              {lifeByType[commsGroup.type] !== null && lifeByType[commsGroup.type] !== undefined ? (
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="h-[9px] flex-1 overflow-hidden rounded-full bg-black/60">
                    <span className="block h-full" style={{ width: `${lifeByType[commsGroup.type]}%`, background: "linear-gradient(90deg,#22c94e,#39e75f)" }} />
                  </span>
                  <span className="font-mono text-[12px] text-[#d9ffd9]">LIFE {lifeByType[commsGroup.type]}%</span>
                </div>
              ) : null}
              <div className="mt-2 flex gap-1.5" role="group" aria-label="Standing orders — the squad's vector">
                {PLAN_ROLES.map((r) => (
                  <button key={r} type="button" data-testid={`comms-role-${r}`} aria-pressed={commsGroup.role === r}
                    onClick={() => setGroups(groups.map((g) => (g.id === commsGroup.id ? { ...g, role: r } : g)))}
                    className="min-h-[42px] flex-1 touch-manipulation px-1 text-[12.5px] font-bold uppercase tracking-wide"
                    style={{
                      clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)",
                      background: commsGroup.role === r ? "linear-gradient(180deg,#8a5a24,#6e4517)" : "linear-gradient(180deg,#3a3e4a,#26282f)",
                      color: commsGroup.role === r ? "#ffe9a3" : "#efe6bd",
                      boxShadow: "0 3px 0 rgba(0,0,0,.4)",
                    }}>
                    {ROLE_WORDS[r]}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[12.5px] italic text-[#f1ead0]">
                Standing order: {ROLE_WORDS[commsGroup.role]} · enters T+{commsGroup.enterAtS} · {cellCode(toPct(commsGroup.x), toPct(commsGroup.y))}
              </p>
              <div className="mt-2 flex gap-1.5">
                <button type="button" data-testid="comms-lift" onClick={() => liftGroup(commsGroup)}
                  className="min-h-[42px] flex-1 touch-manipulation px-2 text-[13.5px] font-bold uppercase tracking-wide text-[#fffbe8]"
                  style={{ clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)", background: "linear-gradient(180deg,#a35a18,#7a3c10)", boxShadow: "0 3px 0 rgba(0,0,0,.4)" }}>
                  Lift — flick to move
                </button>
                <button type="button" data-testid="comms-rail" onClick={() => sendToRail(commsGroup)}
                  className="min-h-[42px] flex-1 touch-manipulation px-2 text-[13.5px] font-bold uppercase tracking-wide text-[#f3eede]"
                  style={{ clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)", background: "linear-gradient(180deg,#7a4a28,#5f3719)", boxShadow: "0 3px 0 rgba(0,0,0,.4)" }}>
                  Back to the rail
                </button>
                <button type="button" data-testid="comms-close" onClick={() => setCommsId(null)}
                  className="min-h-[42px] flex-1 touch-manipulation px-2 text-[13.5px] font-bold uppercase tracking-wide text-[#efe6bd]"
                  style={{ clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)", background: "linear-gradient(180deg,#3a3e4a,#26282f)", boxShadow: "0 3px 0 rgba(0,0,0,.4)" }}>
                  Close comms
                </button>
              </div>
            </div>
          ) : null}

          {/* FIELD STATES — the truth, standing on the ground */}
          {!formation ? (
            <div className="absolute inset-x-[6%] top-[26%] z-[6] text-center" data-testid="formation-field-empty">
              <p className="text-base text-white/90" style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
                The field stands empty — no formation has been made yet.
              </p>
              <p className="mt-1 text-sm text-white/70" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                Name one on the dashboard below, pick its leader, and carve it in — then load her ships and arrange her here.
              </p>
              <img src={ROOM_SHARED_ART.officer} alt="" aria-hidden="true" draggable={false}
                className="mx-auto mt-3 w-[16%] max-w-24 cursor-pointer" onClick={onOpenOfficer} />
            </div>
          ) : loadedBodies === 0 ? (
            <div className="absolute inset-x-[6%] top-[30%] z-[6] text-center" data-testid="formation-field-unloaded">
              <p className="text-base text-white/90" style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
                {formation.name} stands empty — her ships carry no troops yet.
              </p>
              <p className="mt-1 text-sm text-white/70" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                Loading is the loading deck's work. Put her troops aboard, then come back and flick them into their stands.
              </p>
              {onOpenLoadout ? (
                <button type="button" data-testid="formation-loadout-door" onClick={onOpenLoadout}
                  className="mt-2 touch-manipulation bg-transparent text-sm font-semibold text-amber-200 underline decoration-dotted underline-offset-4"
                  style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                  To the loading deck →
                </button>
              ) : null}
            </div>
          ) : groups.length === 0 ? (
            <div className="absolute inset-x-[6%] top-[30%] z-[6] text-center" data-testid="formation-field-allrail">
              <p className="text-base text-white/90" style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
                Every kind stands on the rail — flick them out onto their ground.
              </p>
            </div>
          ) : null}
        </div>

        {/* ================= THE DASHBOARD ================= */}
        <div className="relative z-30 flex shrink-0 flex-wrap items-stretch gap-2 border-t-[3px] border-black/70 px-2 py-2"
          style={{ background: "radial-gradient(ellipse 340px 90px at 88% 0%, rgba(255,110,30,.10), transparent 70%), linear-gradient(180deg,#26282f,#15171d)" }}>
          {/* the controller station — Azazel-3 at his post */}
          <div className="flex min-w-[218px] flex-1 items-stretch gap-2 px-2 py-1.5"
            style={{ background: "linear-gradient(180deg,#2e313c,#1e2027)", clipPath: "polygon(3% 0, 97% 3%, 100% 90%, 96% 100%, 4% 97%, 0 88%, 0.5% 10%)", boxShadow: "inset 0 0 0 2px rgba(233,226,200,.10)" }}>
            <button type="button" data-testid="formation-officer" aria-label="Azazel-3, at the controller — hear his line"
              onClick={() => { say(officerDefault); speak(officerDefault); }}
              className="flex-none touch-manipulation self-end bg-transparent p-0">
              <img src={ROOM_SHARED_ART.officer} alt="" aria-hidden="true" draggable={false}
                className="block h-[74px] w-auto" style={{ filter: "drop-shadow(0 4px 5px rgba(0,0,0,.55))" }} />
            </button>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="self-start bg-black/70 px-1.5 py-[2px] text-[11px] font-bold tracking-[.14em] text-[#ffe1bd]"
                style={{ transform: "rotate(-.6deg)" }}>AZAZEL-3</span>
              <p className="text-[12.5px] leading-snug text-[#f1ead0]" role="status" data-testid="formation-officer-line"
                style={{ textShadow: "0 1px 0 rgba(0,0,0,.4)" }}>{officerText}</p>
            </div>
            <div className="flex flex-none flex-col items-center gap-1 self-center">
              <button type="button" data-testid="formation-speaker" aria-label="Speaker — hear the officer's line"
                onClick={() => speak(officerText)}
                className="h-11 w-11 touch-manipulation rounded-full"
                style={{
                  border: "2.5px solid #060504",
                  background: "radial-gradient(circle at 50% 50%, rgba(0,0,0,.9) 0 26%, transparent 27%), radial-gradient(circle, #050505 1.6px, transparent 2.1px) 0 0/9px 9px, radial-gradient(circle, #050505 1.6px, transparent 2.1px) 4.5px 4.5px/9px 9px, radial-gradient(circle at 38% 34%, #4a4438, #26221b 62%, #171410)",
                  boxShadow: "inset 0 0 0 3px rgba(201,162,39,.28), inset 0 0 16px rgba(0,0,0,.85), 0 3px 0 rgba(0,0,0,.5)",
                }} />
              <span className="font-mono text-[8.5px] tracking-[.16em] text-[#c9b894]">SPEAKER</span>
            </div>
          </div>

          {/* the radar instrument */}
          <div className="flex flex-none items-center px-2 py-1.5"
            style={{ background: "linear-gradient(180deg,#2e313c,#1e2027)", clipPath: "polygon(3% 0, 97% 3%, 100% 90%, 96% 100%, 4% 97%, 0 88%, 0.5% 10%)", boxShadow: "inset 0 0 0 2px rgba(233,226,200,.10)" }}>
            <button type="button" data-testid="formation-radar"
              aria-label={towerHeld ? `Field radar — ${RADAR_STEPS[radarIdx].range} metres, tap to cycle the range` : "Field radar — no tower held"}
              onClick={() => setRadarIdx((i) => (i + 1) % RADAR_STEPS.length)}
              className="w-[70px] touch-manipulation bg-transparent p-0">
              <span className="relative block aspect-square overflow-hidden rounded-full"
                style={{ border: "2px solid #0c1410", background: "#0a141f", boxShadow: "inset 0 0 14px rgba(0,0,0,.6), 0 0 0 3px #17181d" }}>
                <span aria-hidden="true" className="absolute inset-0 animate-[spin_5s_linear_infinite] rounded-full" style={{ background: "conic-gradient(from 0deg, rgba(45,212,191,.35), transparent 22%)" }} />
                <span className="absolute inset-0 flex items-center justify-center text-[9.5px] font-bold text-teal-100/90" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
                  {towerHeld ? `${RADAR_STEPS[radarIdx].range} m` : "no tower"}
                </span>
              </span>
              <span className="mt-1 block text-center font-mono text-[9.5px] text-[#9fc4e8]">
                {towerHeld ? `${RADAR_STEPS[radarIdx].range}m · ${RADAR_STEPS[radarIdx].zoom}` : "RADAR"}
              </span>
            </button>
          </div>

          {/* the formation-work tile — RECORD / MAKE / codes, in the artwork */}
          <div className="min-w-[228px] flex-1 px-2.5 py-1.5"
            style={{ background: "linear-gradient(180deg,#2e313c,#1e2027)", clipPath: "polygon(3% 0, 97% 3%, 100% 90%, 96% 100%, 4% 97%, 0 88%, 0.5% 10%)", boxShadow: "inset 0 0 0 2px rgba(233,226,200,.10)" }}
            data-testid="formation-formwork">
            <div className="flex gap-1.5">
              <input type="text" value={nameText} onChange={(e) => setNameText(e.target.value)} maxLength={48}
                placeholder="Name — e.g. Iron Wedge" aria-label="Name for a new formation"
                className="min-h-[38px] min-w-0 flex-1 rounded bg-black/45 px-2 font-mono text-[12.5px] text-[#fff6d8] placeholder:text-white/35 focus:outline-none"
                style={{ border: "1.5px solid #4a3a1c" }} />
              <button type="button" data-testid="formation-record" disabled={!formation || !dirty} onClick={record}
                className="min-h-[38px] flex-none touch-manipulation px-3 text-[13.5px] font-bold uppercase tracking-wider text-[#fffbe8] disabled:opacity-40"
                style={{ background: "linear-gradient(180deg,#a35a18,#7a3c10)", border: "2px solid #14150f", borderRadius: 5, boxShadow: "0 3px 0 rgba(0,0,0,.4)" }}>
                {dirty ? "Record" : "As filed"}
              </button>
            </div>
            <div className="mt-1.5 flex gap-1.5">
              <button type="button" data-testid="formation-hero-stone" disabled={freeLeaders.length === 0}
                onClick={() => setHeroIdx((i) => i + 1)}
                className="min-h-[34px] min-w-0 flex-1 touch-manipulation truncate px-2 text-left text-[12px] font-bold uppercase tracking-wide text-[#efe6bd] disabled:opacity-40"
                style={{ background: "linear-gradient(180deg,#3a3e4a,#26282f)", clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)" }}>
                Led by {chosenHero ? chosenHero.name : "— none free"}
              </button>
              <button type="button" data-testid="formation-type-stone" onClick={() => setTypeIdx((i) => i + 1)}
                className="min-h-[34px] flex-none touch-manipulation px-2 text-[12px] font-bold uppercase tracking-wide text-[#efe6bd]"
                style={{ background: "linear-gradient(180deg,#3a3e4a,#26282f)", clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)" }}>
                {chosenType}
              </button>
              <button type="button" data-testid="formation-make" disabled={!onCreateFormation || !chosenHero || !nameText.trim()}
                onClick={makeNew}
                className="min-h-[34px] flex-none touch-manipulation px-3 text-[12.5px] font-bold uppercase tracking-wider text-[#fffbe8] disabled:opacity-40"
                style={{ background: "linear-gradient(180deg,#a35a18,#7a3c10)", clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)", boxShadow: "0 3px 0 rgba(0,0,0,.4)" }}>
                Carve new
              </button>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="font-mono text-[10px] tracking-[.14em] text-[#ffb27d]">KEPT IN THE ROCK · {formations.length}</span>
              <button type="button" data-testid="formation-code-copy" disabled={!formation}
                onClick={() => { void navigator.clipboard?.writeText(exportCode).then(() => setCopied(true)).catch(() => setCopied(false)); }}
                className="touch-manipulation bg-transparent text-[11.5px] font-semibold text-amber-200 underline decoration-dotted underline-offset-4 disabled:opacity-40">
                {copied ? "Copied" : "Copy the field code"}
              </button>
            </div>
            {formation ? <p className="mt-0.5 break-all text-[9.5px] leading-snug text-white/50">{exportCode}</p> : null}
            <div className="mt-1 flex gap-1.5">
              <input type="text" value={codeText} onChange={(e) => setCodeText(e.target.value)}
                placeholder="Formation code — QF1|…" aria-label="Formation code to bring in"
                className="min-h-[34px] min-w-0 flex-1 rounded bg-black/45 px-2 font-mono text-[12px] text-[#fff6d8] placeholder:text-white/35 focus:outline-none"
                style={{ border: "1.5px solid #4a3a1c" }} />
              <button type="button" data-testid="formation-code-import" disabled={!formation || !codeText.trim()} onClick={importCode}
                className="min-h-[34px] flex-none touch-manipulation px-3 text-[12.5px] font-bold uppercase tracking-wider text-[#efe6bd] disabled:opacity-40"
                style={{ background: "linear-gradient(180deg,#3a3e4a,#26282f)", clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)" }}>
                Bring in
              </button>
            </div>
            {fwNote ? <p className="mt-1 text-[11.5px] leading-snug text-[#ffe9a3]" role="status">{fwNote}</p> : null}
            {!formation && leaders.length === 0 ? (
              <p className="mt-1 text-[11.5px] leading-snug text-[#ffb27d]">No heroes or leaders yet — the story hasn't given you anyone to command.</p>
            ) : null}
          </div>

          {/* Enki's tile */}
          <button type="button" data-testid="enki-bench-toggle" aria-expanded={benchOpen}
            onClick={() => setBenchOpen((o) => !o)}
            className="flex min-w-[92px] flex-none touch-manipulation flex-col items-center justify-center gap-[1px] px-2 py-1.5 text-[#ffe9a3]"
            style={{ background: "linear-gradient(180deg,#2e313c,#1e2027)", clipPath: "polygon(3% 0, 97% 3%, 100% 90%, 96% 100%, 4% 97%, 0 88%, 0.5% 10%)", boxShadow: "inset 0 0 0 2px rgba(233,226,200,.10)" }}>
            <img src={ROOM_SHARED_ART.enki} alt="" aria-hidden="true" draggable={false} className="block h-9 w-auto" style={{ filter: "drop-shadow(0 3px 4px rgba(0,0,0,.6))" }} />
            <span className="text-[15px] font-bold tracking-[.16em]" style={{ textShadow: "0 1px 0 rgba(0,0,0,.5)" }}>ENKI</span>
            <span className="font-mono text-[8.5px] tracking-[.18em] text-[#d8cf9f]">LOGISTICS</span>
          </button>
        </div>

        {/* ================= THE RAIL ================= */}
        {formation ? (
          <div className="relative z-30 shrink-0 px-2 pb-2 pt-1"
            style={{ background: "linear-gradient(180deg,#1d1f27,#12141a)", clipPath: "polygon(0 6%, 14% 1%, 31% 5%, 49% 0.5%, 68% 5%, 85% 1%, 100% 4%, 100% 100%, 0 100%)" }}>
            <div className="flex items-baseline justify-between gap-2 px-1">
              <span className="text-[13px] font-bold tracking-[.2em] text-[#e9e2c8]">THE FIVE</span>
              <span className="rounded-full bg-black/50 px-2 py-[2px] font-mono text-[11px] text-[#c9ffc9]" data-testid="formation-field-count">
                ON FIELD {groups.length} GROUPS · {arrangedBodies} / {loadedBodies} BODIES
              </span>
            </div>
            <div className="mt-1 grid grid-cols-6 gap-1.5">
              {RAIL_ORDER.map((type) => {
                const ready = readyByType[type] ?? 0;
                const loaded = loadedByType[type] ?? 0;
                const life = lifeByType[type];
                const isHeld = held && ((held.kind === "new" && held.type === type) || (held.kind === "group" && held.group.type === type));
                const sub = isHeld ? "IN HAND"
                  : ready > 0 ? `READY ${ready}`
                  : loaded > 0 ? "ON FIELD"
                  : (homeByType[type] ?? 0) > 0 ? `AT HOME ${homeByType[type]}`
                  : "NONE STANDING";
                return (
                  <button key={type} type="button" data-testid={`rail-kind-${type}`} onClick={() => onRailTap(type)}
                    aria-label={`${label(type)} — ${sub.toLowerCase()}. Tap to take in hand or lift from the field.`}
                    className="touch-manipulation bg-transparent px-0.5 pb-0.5 pt-1 text-center"
                    style={{ transform: isHeld ? "translateY(-4px)" : undefined }}>
                    <span className="block" style={{ filter: isHeld ? "drop-shadow(0 0 8px rgba(255,220,120,.95))" : "drop-shadow(0 5px 4px rgba(0,0,0,.4))" }}>
                      <img src={ROOM_TROOP_CUTS[type]} alt="" aria-hidden="true" draggable={false}
                        className="mx-auto block h-14 w-auto max-w-full"
                        style={loaded === 0 && ready === 0 ? { opacity: 0.45, filter: "grayscale(.5) brightness(.75)" } : undefined} />
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] font-bold leading-tight text-[#fff6d8]" style={{ textShadow: "0 1px 2px rgba(0,0,0,.65)" }}>
                      {label(type)}
                    </span>
                    {life !== null && life !== undefined ? (
                      <span className="mx-[16%] mt-[3px] block h-[5px] overflow-hidden rounded-full bg-black/60">
                        <span className="block h-full" style={{ width: `${life}%`, background: "linear-gradient(90deg,#22c94e,#39e75f)" }} />
                      </span>
                    ) : null}
                    <span className="mt-[2px] block font-mono text-[9px] tracking-[.08em] text-[#ffe9a3]">{sub}</span>
                  </button>
                );
              })}
              {/* the sixth stand — pre-planned, its banner not won */}
              <button type="button" data-testid="rail-sixth"
                aria-label="Squad Six. Locked. Won with a banner."
                onClick={() => say("Squad Six — the slot stands pre-planned in the line. Its banner hasn't been won yet.")}
                className="touch-manipulation bg-transparent px-0.5 pb-0.5 pt-1 text-center">
                <span className="block" style={{ filter: "drop-shadow(0 5px 4px rgba(0,0,0,.4))" }}>
                  <img src={ROOM_TROOP_DISTANCE_CUT} alt="" aria-hidden="true" draggable={false}
                    className="mx-auto block h-14 w-auto max-w-full" style={{ opacity: 0.5, filter: "grayscale(.45) brightness(.72)" }} />
                </span>
                <span className="mt-0.5 block truncate text-[12px] font-bold leading-tight text-[#cfcdbb]" style={{ textShadow: "0 1px 2px rgba(0,0,0,.65)" }}>
                  Squad Six
                </span>
                <span className="mx-[16%] mt-[3px] block h-[5px] overflow-hidden rounded-full bg-black/60"><span className="block h-full" style={{ width: "0%" }} /></span>
                <span className="mt-[2px] block font-mono text-[9px] tracking-[.08em] text-[#c9c6ac]">BANNER NOT WON</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* ================= ENKI'S BENCH ================= */}
        {benchOpen && formation ? (
          <div className="relative z-30 max-h-[26%] shrink-0 overflow-y-auto px-3 py-2 text-[#f1ead0]"
            style={{ background: "radial-gradient(ellipse 260px 90px at 90% 0%, rgba(255,110,30,.12), transparent 70%), linear-gradient(172deg,#292019,#1c1712)", borderTop: "3px solid #14150f" }}
            data-testid="enki-bench">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-bold tracking-[.2em] text-[#d8cf9f]">LOGISTICS</span>
              <span className="text-[15px] font-bold tracking-[.1em] text-[#ffe9a3]">ENKI</span>
            </div>
            <div className="mt-1 grid gap-0">
              {groups.map((g) => (
                <p key={g.id} className="flex justify-between gap-2 border-b border-dashed border-[#e9e2c8]/20 py-[3px] font-mono text-[12px]">
                  <span className="font-semibold text-[#fff6d8]">{g.count} {label(g.type)}</span>
                  <span className="text-right text-[#c9c6ac]">embark {cellCode(toPct(g.x), toPct(g.y))} · T+{g.enterAtS}</span>
                </p>
              ))}
            </div>
            <p className="mt-1.5 text-[13.5px] font-bold tracking-wide text-[#ffe9a3]">
              EMBARKATION — {arrangedBodies} of {loadedBodies} bodies arranged · supply weight {groups.reduce((s, g) => s + supplyWeight(g.type) * g.count, 0)}
              {formationTroopCapacity(formation) > 0 ? ` · her ships carry ${formationTroopCount(formation)} of ${formationTroopCapacity(formation)}` : ""}
            </p>
            <p className="mt-0.5 text-[12.5px] text-[#f1ead0]">
              Paint: no paint verb stands in the game for field squads — Enki's squirter stays capped until the battle carries a target call. Named, not faked.
            </p>
          </div>
        ) : null}
      </div>
    </OperationsRoomShell>
  );
}

const ROLE_WORDS: Record<ManeuverVector, string> = {
  MAIN: "Main",
  FLANK_LEFT: "Left flank",
  FLANK_RIGHT: "Right flank",
  REAR: "Rear",
  RESERVE: "Reserve",
};

/** The Bulge for one group — formation-plan's own soak read plus the
 *  group's real numbers. Geometry carries the Barracks lesson: the
 *  frame (viewBox −28 −16 156 132) holds the shape AND its words;
 *  labels carry name and value in outlined amber. It lives only in
 *  the long-hold pop-up — never on the room's face. */
function BulgePop({ group, groups }: { group: FormationPlanGroup; groups: FormationPlanGroup[] }) {
  const read = groupSoakRead(group, { groups, updatedAt: 0 });
  const total = groups.reduce((s, g) => s + g.count, 0);
  const axes = [
    { name: "Stood", v: read.survival01 },
    { name: "Numbers", v: total > 0 ? group.count / total : 0 },
    { name: "Range", v: Math.min(1, TROOP_RANGE_M[group.type] / 1000) },
    { name: "Weight", v: Math.min(1, supplyWeight(group.type) / 2) },
    { name: "Clock", v: Math.min(1, group.enterAtS / 300) },
  ];
  const R = 40;
  const pt = (i: number, f: number) => {
    const ang = (i / 5) * Math.PI * 2 - Math.PI / 2;
    return `${(50 + Math.cos(ang) * f * R).toFixed(1)},${(50 + Math.sin(ang) * f * R).toFixed(1)}`;
  };
  return (
    <div className="flex-none text-center">
      <svg viewBox="-28 -16 156 132" style={{ width: "104px", filter: "drop-shadow(0 2px 8px rgba(0,0,0,.8))" }} aria-hidden="true" data-testid="popup-bulge">
        <polygon points={axes.map((_, i) => pt(i, 1)).join(" ")} fill="none" stroke="rgba(140,190,255,.35)" strokeWidth="0.8" />
        <polygon points={axes.map((_, i) => pt(i, 0.5)).join(" ")} fill="none" stroke="rgba(140,190,255,.18)" strokeWidth="0.6" />
        {axes.map((_, i) => (
          <line key={i} x1="50" y1="50" x2={pt(i, 1).split(",")[0]} y2={pt(i, 1).split(",")[1]} stroke="rgba(140,190,255,.22)" strokeWidth="0.6" />
        ))}
        <polygon points={axes.map((a, i) => pt(i, Math.max(0.02, a.v))).join(" ")} fill="rgba(255,154,46,.30)" stroke="#ffb02e" strokeWidth="1.4" />
        {axes.map((a, i) => {
          const [lx, ly] = pt(i, 1.3).split(",");
          return (
            <text key={a.name} x={lx} y={ly} fill="#ffd9a0" fontSize="8.5" fontWeight="700" textAnchor="middle" dominantBaseline="middle"
              style={{ paintOrder: "stroke", stroke: "rgba(0,0,0,.9)", strokeWidth: 2.6 }}>
              {a.name} {Math.round(a.v * 100)}
            </text>
          );
        })}
      </svg>
      <span className="block font-mono text-[8.5px] tracking-[.14em] text-[#9fc4e8]">HIS BULGE</span>
      <p className="mt-0.5 max-w-[104px] text-[10px] leading-tight text-[#dceeff]">
        stands ~{read.survivalPct}% · buys ~{read.secondsBought}s
      </p>
    </div>
  );
}


/** One scuttling figure: rendered at its launch point, transitioned
 *  to its landing over 175 ms, and landed (done) on a 235 ms safety
 *  — the Lab's rule: an animation never holds the room hostage. */
function FlyFigure({ fly, onDone }: { fly: FlyState; onDone: () => void }) {
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => doneRef.current(), 235);
    return () => clearTimeout(t);
  }, []);
  return (
    <img src={ROOM_TROOP_CUTS[fly.type]} alt="" aria-hidden="true" draggable={false}
      className="pointer-events-none absolute z-40 w-[13%] max-w-[76px]"
      style={{
        left: `${fly.from.x}%`, top: `${fly.from.y}%`,
        transform: "translate(-50%,-88%)",
        transition: "left 175ms cubic-bezier(.2,.7,.3,1), top 175ms cubic-bezier(.2,.7,.3,1)",
        filter: "drop-shadow(0 3px 3px rgba(0,0,0,.6))",
      }}
      ref={(el) => {
        if (el) requestAnimationFrame(() => { el.style.left = `${fly.to.x}%`; el.style.top = `${fly.to.y}%`; });
      }} />
  );
}
