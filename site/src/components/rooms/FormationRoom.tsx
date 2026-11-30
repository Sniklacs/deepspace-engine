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
//     through play.tsx. Loading her ships happens HERE (Nov 24
//     2026): the rail and Enki's bench fire the deck's own verbs —
//     loadFormationTroopsFn / unloadFormationTroopsFn, wired through
//     play.tsx exactly like the save/create verbs — the same verbs,
//     not a fork. The Formations tab's deck stands as the per-ship
//     stepper for partial counts. A formation with no ship reserved
//     hears the truth on the officer's line; reserving a ship
//     (assignFormationShipFn) still stands on the Formations tab —
//     a named gap, not a hidden one. (Hans, in the room: "this is
//     the formation's room — this is where I want to add my troops
//     to a formation." The refusal door that sent him to a "loading
//     deck" is gone.)
//   THE FREE POOL (Hans, Nov 24 2026): the rail and the bench offer
//     exactly the FREE troops — the home roster is that ledger (every
//     formation load, raid load, and field draw takes its bodies out
//     of it; relief returns them), narrowed only by the battle ledger
//     (availableWeight), which the engine verb reads too. A kind
//     with nobody free reads WHERE its men are — other formations,
//     the field — from the same records, never as a bare "none".
//   THE LIFECYCLE + THE LOCK (Hans, Nov 24 2026): break down
//     (BREAK HER DOWN on Enki's bench — the disband: ships ready,
//     troops and supplies home), rebuild (CARVE NEW), and modify
//     (load / stand down / arrange / record) all live in this room.
//     LOCK HER AS FILED stands on the dashboard: the lock lives on
//     the formation record and every engine verb reads it — while
//     locked, her stands can't be flicked, her troops can't be
//     pulled, she can't be broken down or deployed; the unlock
//     stands in the same place. His dream squad stays as left.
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
  DUTY_ACTIONS, SQUAD_CATEGORIES, autoSquadName, FORMATION_TYPES, PLAN_ROLES, formationShipTroopCount, formationShortages, formationTroopCapacity, formationTroopCount, formationTroopsByType,
  type DutyActionId, type Formation, type FormationPlan, type FormationPlanGroup, type FormationType, type SquadCategoryId,
} from "../../game/formations";
import {
  duplicateSavedSquad, removeSavedSquad, saveSquadToLibrary,
  type SavedSquad,
} from "../../game/squad-library";
import { SHIP_TROOP_CAP } from "../../game/raids";
import { allianceOf } from "../../game/war/alliances";
import { ensureShipyard } from "../../game/shipyard";
import {
  TROOP_JOBS, TROOP_RANGE_M, availableWeight, cohortCount, cohortType, isTroopType, label, rosterByType, supplyWeight,
  type TroopType,
} from "../../game/war/troops";
import { forceCounts } from "../../game/war/beachheads";
import { squadDisplayName, squadOf, type StandingSquad } from "../../game/war/squads";
import type { ManeuverVector } from "../../game/war/war-types";
import { radarTowerHeld } from "../../game/ground/ground-radar";
import { ROOM_SHARED_ART, ROOM_TROOP_DISTANCE_CUT } from "../../game/rooms-art";
import TroopFigure from "../TroopFigure";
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
  state, raceId, onLeave, onSaveFormationPlan, onOpenOfficer, onCreateFormation, onLoadTroops, onUnloadTroops, onDeleteFormation, onSetLocked, onSetLeader, onSquadLibrary,
}: {
  state: GameState;
  raceId?: string | null;
  onLeave: () => void;
  onSaveFormationPlan: (formationId: string, plan: FormationPlan) => void;
  onOpenOfficer: () => void;
  /** MAKE: fires createFormationFn in play.tsx; resolves the new
   *  formation's id (null when the server refused). */
  onCreateFormation?: (name: string, type: FormationType, heroId: string) => Promise<string | null>;
  /** LOAD: fires loadFormationTroopsFn in play.tsx — the deck's own
   *  per-ship verb; resolves true when the server took the load. */
  onLoadTroops?: (formationId: string, shipId: string, type: TroopType, count: number) => Promise<boolean>;
  /** STAND DOWN: fires unloadFormationTroopsFn — loading's undo,
   *  standing in the same room (the Undo Rule, Hans Nov 24 2026). */
  onUnloadTroops?: (formationId: string, shipId: string, type: TroopType, count: number) => Promise<boolean>;
  /** BREAK DOWN: fires deleteFormationFn — the disband: ships go
   *  ready, troops and supplies go home, the record is struck. */
  onDeleteFormation?: (formationId: string) => Promise<boolean>;
  /** LOCK / UNLOCK: fires setFormationLockedFn — the lock stands on
   *  the record; every verb in the game reads it (engine seam). */
  onSetLocked?: (formationId: string, locked: boolean) => Promise<boolean>;
  /** SET LEADER: fires setFormationLeaderFn — the leader is part of
   *  the design (Hans, Nov 24 2026): set or cleared ("") here; the
   *  field door reads the record. */
  onSetLeader?: (formationId: string, heroId: string) => Promise<boolean>;
  /** THE SQUAD LIBRARY (Hans, Nov 24 2026): the player's saved
   *  squads ride state.squadLibrary; every change posts the whole
   *  library back through play.tsx's squadLibrarySyncFn — the
   *  waypoint book's posture, one sync, no fork. */
  onSquadLibrary?: (library: SavedSquad[]) => void;
}) {
  const squadLibrary = useMemo(() => state.squadLibrary ?? [], [state.squadLibrary]);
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
  // THE FREE POOL (Hans, Nov 24 2026): the room offers exactly the
  // troops who are FREE — and the home roster is already that ledger:
  // loading into ANY formation, loading a raid party, and every field
  // draw (garrison, conversion crew, marching column — drawForce) all
  // take their bodies OUT of these cohorts, and relief puts them back.
  // What still narrows the pool is the battle ledger: weight a standing
  // battle has committed (availableWeight) — loadKind reads it, and
  // the engine verb now refuses to double-spend it. One source: the
  // roster itself. No second ledger stands in this room.
  const freeByType = useMemo(
    () => rosterByType(state.troops?.home.roster ?? { cohorts: [], committedWeight: 0, seq: 0 }),
    [state.troops],
  );
  // THE SPOKEN-FOR READ: when a kind has nobody free, the room says
  // WHERE its men are — read from the same records that hold them:
  // the other formations' ships, and the field (my garrisons, my
  // conversion crews, my columns on the road, my raid parties out).
  const spokenForByType = useMemo(() => {
    const inFormations = { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 } as Record<TroopType, number>;
    const inField = { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 } as Record<TroopType, number>;
    for (const f of formations) {
      if (formation && f.id === formation.id) continue;
      const bt = formationTroopsByType(f);
      for (const t of RAIL_ORDER) inFormations[t] += bt[t] ?? 0;
    }
    const me = state.gameId ?? "";
    for (const bh of state.beachheads ?? []) {
      for (const b of bh.bunkers ?? []) {
        if (b.garrison?.owner.colonyId === me) { const c = forceCounts(b.garrison); for (const t of RAIL_ORDER) inField[t] += c[t] ?? 0; }
        const conv = b.conversion;
        if (conv && conv.crew.owner.colonyId === me) { const c = forceCounts(conv.crew); for (const t of RAIL_ORDER) inField[t] += c[t] ?? 0; }
        if (conv && conv.defenderForce && conv.defenderForce.owner.colonyId === me) { const c = forceCounts(conv.defenderForce); for (const t of RAIL_ORDER) inField[t] += c[t] ?? 0; }
      }
      for (const col of bh.columns ?? []) {
        if (col.owner?.colonyId !== me) continue;
        for (const p of col.parts ?? []) if (isTroopType(p.type)) inField[p.type] += p.count ?? 0;
      }
    }
    for (const raid of state.worldMap?.raids ?? []) {
      const mine = (raid.troops as Record<string, Partial<Record<TroopType, number>>> | undefined)?.[me];
      if (mine) for (const t of RAIL_ORDER) inField[t] += mine[t] ?? 0;
    }
    return { inFormations, inField };
  }, [formations, formation, state.beachheads, state.worldMap, state.gameId]);
  /** THE LOCK, read off the record (engine verbs enforce it too). */
  const locked = !!formation?.locked;
  const lockLine = formation ? `"${formation.name}" is locked — unlock her to change her.` : "";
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
    g.name ?? (book && busIds.get(g.role) === g.id ? squadDisplayName(squadOf(book, g.role)) : label(g.type));

  const [held, setHeld] = useState<HeldState | null>(null);
  const [commsId, setCommsId] = useState<string | null>(null);
  const [popId, setPopId] = useState<string | null>(null);
  // The squad-building flow's working state (steps 3 + 5): the name
  // being carved, and the custom list being built (name + picks).
  const [squadNameText, setSquadNameText] = useState("");
  const [listNameText, setListNameText] = useState("");
  const [listPicks, setListPicks] = useState<DutyActionId[]>([]);
  // The library's duplicate-with-rename working state.
  const [dupFor, setDupFor] = useState<string | null>(null);
  const [dupText, setDupText] = useState("");
  useEffect(() => { setSquadNameText(""); setListNameText(""); setListPicks([]); }, [commsId]);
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
  // The leader cycle carries a NO LEADER stop (Hans's correction,
  // Nov 24 2026): a design may muster leaderless — the cycle starts
  // there when no leader is picked, and a tap walks the free leaders.
  const heroStops: ({ id: string; name: string } | null)[] = [null, ...freeLeaders];
  const chosenHero = heroStops[heroIdx % heroStops.length] ?? null;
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
    if (locked) { say(lockLine); return; }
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

  // --- loading, in the room (Nov 24 2026) -------------------------------
  // The verbs are the deck's own: play.tsx wires onLoadTroops /
  // onUnloadTroops to loadFormationTroopsFn / unloadFormationTroopsFn —
  // the same server verbs the Formations tab fires, per ship, per kind.
  // This room forks nothing; it stops sending the commander away.
  const shipNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of state.worldMap?.shipyard?.ships ?? []) map.set(s.id, s.name);
    const alliance = allianceOf(state, state.gameId ?? "");
    if (alliance) for (const s of ensureShipyard(alliance).ships ?? []) if (!map.has(s.id)) map.set(s.id, s.name);
    return map;
  }, [state.worldMap, state.gameId, state.alliances]);
  const [loadingKind, setLoadingKind] = useState<TroopType | null>(null);
  const [breakArmed, setBreakArmed] = useState(false);
  useEffect(() => { setBreakArmed(false); }, [formation?.id]);

  /** BREAK DOWN — the disband, in the room (deleteFormationFn through
   *  play.tsx): ships go ready, troops and supplies go home, the
   *  carving is struck. Two taps: the first arms it and says what it
   *  does; the second does it. A locked formation refuses here first
   *  (and at the engine besides). */
  const breakDown = async (): Promise<void> => {
    if (!formation || !onDeleteFormation) return;
    if (locked) { say(lockLine); return; }
    if (!breakArmed) {
      setBreakArmed(true);
      say(`Break ${formation.name} down? Her troops and supplies go home, her ships go ready, and the carving is struck. Tap BREAK HER DOWN again to do it.`);
      return;
    }
    setBreakArmed(false);
    const name = formation.name;
    const ok = await onDeleteFormation(formation.id);
    if (ok) {
      setDraft(null);
      setHeld(null);
      say(`${name} broken down — troops and supplies home, ships ready.`);
    }
  };

  /** LOCK / UNLOCK — the toggle stands on the dashboard; the lock
   *  itself stands on the record, and every verb in the game reads
   *  it. Unlocking is the undo, in the same place (the Undo Rule). */
  const toggleLock = async (): Promise<void> => {
    if (!formation || !onSetLocked) return;
    const was = locked;
    const ok = await onSetLocked(formation.id, !was);
    if (ok) say(was
      ? `${formation.name} unlocked — she can be changed again.`
      : `${formation.name} locked — she stands exactly as filed until you unlock her.`);
  };

  /** Put one kind standing at home aboard: fill the formation's ships
   *  in order, up to free capacity, one deck call per ship. */
  const loadKind = async (type: TroopType): Promise<void> => {
    if (!formation || loadingKind) return;
    if (locked) { say(lockLine); return; }
    if (!onLoadTroops) { say("Loading is not wired on this surface."); return; }
    if (formation.status !== "standby") { say(`${formation.name} has deployed — her load is fixed.`); return; }
    if (formation.ships.length === 0) {
      say(`${formation.name} has no ship reserved yet — her troops have no deck to board. Reserve a ship for her on the Formations tab, then load her here.`);
      return;
    }
    let home = freeByType[type] ?? 0;
    if (home <= 0) return;
    // The battle ledger caps the load: bodies whose weight a standing
    // battle committed are out in the field, not free (the engine verb
    // refuses the same double-spend — this read just says it first).
    const roster = state.troops?.home.roster;
    const budget = roster ? Math.floor(availableWeight(roster) / Math.max(1, supplyWeight(type))) : home;
    let cap = Math.min(home, budget);
    const seatsTotal = formation.ships.reduce((s, sh) => s + Math.max(0, (SHIP_TROOP_CAP[sh.class] ?? 0) - formationShipTroopCount(sh)), 0);
    setLoadingKind(type);
    let aboard = 0;
    try {
      for (const ship of formation.ships) {
        if (cap <= 0) break;
        const free = (SHIP_TROOP_CAP[ship.class] ?? 0) - formationShipTroopCount(ship);
        if (free <= 0) continue;
        const n = Math.min(cap, free);
        if (!(await onLoadTroops(formation.id, ship.shipId, type, n))) break;
        aboard += n;
        cap -= n;
        home -= n;
      }
    } finally {
      setLoadingKind(null);
    }
    if (aboard > 0) {
      if (home <= 0) say(`${aboard} ${label(type)} aboard ${formation.name} — flick them into their stands.`);
      else if (aboard >= seatsTotal) say(`${aboard} ${label(type)} aboard ${formation.name} — her ships are full, and ${home} still stand at home. Flick them into their stands.`);
      else say(`${aboard} ${label(type)} aboard ${formation.name} — the rest are committed to a battle; they can't be loaded until it settles.`);
    } else if (budget <= 0) {
      say(`No ${label(type)} could be put aboard — their weight is committed to a battle right now.`);
    } else {
      say(`No ${label(type)} could be put aboard — her ships have no free seats.`);
    }
  };

  /** STAND DOWN — loading's undo, in the same room: the kind's bodies
   *  that stand in no plan group go back home, ship by ship. Bodies
   *  standing IN the plan stay aboard until they are lifted off the
   *  field — the filed arrangement is never silently unmanned. */
  const unloadKind = async (type: TroopType): Promise<void> => {
    if (!formation || loadingKind) return;
    if (locked) { say(lockLine); return; }
    if (!onUnloadTroops) { say("Standing down is not wired on this surface."); return; }
    if (formation.status !== "standby") { say(`${formation.name} has deployed — her load is fixed.`); return; }
    let target = (loadedByType[type] ?? 0) - (arrangedByType[type] ?? 0);
    if (target <= 0) {
      say(`Every ${label(type)} aboard stands in the plan — lift them off the field before they can stand down.`);
      return;
    }
    setLoadingKind(type);
    let ashore = 0;
    try {
      for (const ship of formation.ships) {
        if (target <= 0) break;
        const n = Math.min(ship.troops[type] ?? 0, target);
        if (n <= 0) continue;
        if (!(await onUnloadTroops(formation.id, ship.shipId, type, n))) break;
        ashore += n;
        target -= n;
      }
    } finally {
      setLoadingKind(null);
    }
    if (ashore > 0) say(`${ashore} ${label(type)} stood down — back home from ${formation.name}.`);
  };

  const onRailTap = (type: TroopType) => {
    if (!formation) return;
    if (locked) { say(lockLine); return; }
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
      // A kind standing at home loads HERE — the rail tap is the load
      // (the deck's own verbs, ships filled in order). A second tap,
      // once they are aboard, takes them in hand as always.
      if ((freeByType[type] ?? 0) > 0) {
        void loadKind(type);
      } else {
        // Nobody free — the line names where the kind's men ARE, read
        // from the records that hold them. Never a bare "none".
        const sf = spokenForByType.inFormations[type] ?? 0;
        const fd = spokenForByType.inField[type] ?? 0;
        if (sf > 0 && fd > 0) say(`${label(type)} — every one is spoken for: ${sf} in other formations, ${fd} out in the field.`);
        else if (sf > 0) say(`${label(type)} — all ${sf} stand in other formations. A man can't march in two.`);
        else if (fd > 0) say(`${label(type)} — all ${fd} are out in the field. They load when they're home.`);
        else say(`${label(type)} — none standing. Muster them in the Barracks first.`);
      }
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
    if (locked) { say(lockLine); return; }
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
  // --- the squad-building flow (Hans, Nov 24 2026, his order) --------
  // DESIGN (the flick work) → CATEGORY → NAME → DUTIES → CUSTOM LISTS.
  // Every step edits the DRAFT and files through the one RECORD stone
  // — one filing path; the lock guards it at the record (engine) and
  // at the field (a locked formation opens no comms plate at all).
  const setCategory = (g: FormationPlanGroup, category: SquadCategoryId | null) => {
    setGroups(groups.map((x) => x.id === g.id
      ? { ...x, category: category ?? undefined }
      : category && x.category === category ? { ...x, category: undefined } : x));
    say(category
      ? `${figureName(g)} stands in the ${SQUAD_CATEGORIES[category].name.toUpperCase()} category now — her defaults stand with her. Record it to carve it in.`
      : `${figureName(g)}'s category is cleared — she fights as laid. Record it to carve it in.`);
  };
  const applySquadName = (g: FormationPlanGroup) => {
    const typed = squadNameText.trim().slice(0, 32);
    const name = typed || autoSquadName(groups, label(g.type), g.id);
    setGroups(groups.map((x) => (x.id === g.id ? { ...x, name } : x)));
    setSquadNameText("");
    say(typed
      ? `She's ${name} now. Record it to carve it in.`
      : `No name carved — she files as ${name}, so she never stands nameless. Record it to carve it in.`);
  };
  const toggleDuty = (g: FormationPlanGroup, action: DutyActionId) => {
    const has = (g.duties ?? []).includes(action);
    const duties = has ? (g.duties ?? []).filter((a) => a !== action) : [...(g.duties ?? []), action];
    setGroups(groups.map((x) => (x.id === g.id ? { ...x, duties: duties.length ? duties : undefined } : x)));
    say(has
      ? `${DUTY_ACTIONS.find((a) => a.id === action)?.label ?? action} struck from ${figureName(g)}'s duties. Record it to carve it in.`
      : `${DUTY_ACTIONS.find((a) => a.id === action)?.label ?? action} stands in ${figureName(g)}'s duties now. Record it to carve it in.`);
  };
  const carveCustomList = (g: FormationPlanGroup) => {
    const name = listNameText.trim().slice(0, 24);
    if (!name) { say("Name the list first — a list you can't call by name is a list you'll never find."); return; }
    if (!listPicks.length) { say("Pick at least one action for the list — an empty list orders nothing."); return; }
    const lists = [...(g.customLists ?? []), { name, actions: listPicks }];
    setGroups(groups.map((x) => (x.id === g.id ? { ...x, customLists: lists } : x)));
    setListNameText("");
    setListPicks([]);
    say(`"${name}" is carved for ${figureName(g)} — ${listPicks.length} ${listPicks.length === 1 ? "action" : "actions"} in it. Record it to file it.`);
  };
  const strikeCustomList = (g: FormationPlanGroup, idx: number) => {
    const lists = (g.customLists ?? []).filter((_, i) => i !== idx);
    setGroups(groups.map((x) => (x.id === g.id ? { ...x, customLists: lists.length ? lists : undefined } : x)));
    say("The list is struck. Record it to file the change.");
  };
  // --- the squad library (Hans, Nov 24 2026) ---------------------------
  // Saving a squad OUT of a formation is a copy, not a change — it
  // stands even while the formation is LOCKED (the copy is a new,
  // unlocked thing in the player's keeping; the locked original is
  // untouched). Placing and striking ride the same one sync.
  const saveSquadToLib = (g: FormationPlanGroup) => {
    if (!onSquadLibrary) return;
    const squad: SavedSquad = {
      id: `squad-${Date.now().toString(36)}`,
      name: g.name ?? autoSquadName(groups, label(g.type), g.id),
      type: g.type,
      count: g.count,
      role: g.role,
      ...(g.category ? { category: g.category } : {}),
      duties: [...(g.duties ?? [])],
      customLists: (g.customLists ?? []).map((l) => ({ ...l, actions: [...l.actions] })),
      savedAt: Date.now(),
    };
    onSquadLibrary(saveSquadToLibrary(squadLibrary, squad));
    say(`${squad.name} is saved in your keeping — she stands in the library below, ready to place in any formation.`);
  };
  const placeSavedSquad = (s: SavedSquad) => {
    if (!formation) return;
    if (locked) { say(lockLine); return; }
    const aboardByType: Partial<Record<string, number>> = formationTroopsByType(formation);
    const aboard = aboardByType[s.type] ?? 0;
    const placed = groups.filter((g) => g.type === s.type).reduce((n, g) => n + g.count, 0);
    if (aboard - placed < s.count) {
      void loadKind(s.type);
      say(`${s.name}'s men aren't all aboard yet — loading ${label(s.type)}s first. Place her again when they stand ready.`);
      return;
    }
    // A free stand: scan the field's stand grid for an open spot.
    let spot: { x: number; y: number } | null = null;
    outer: for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        const x = 0.3 + col * 0.28;
        const y = 0.3 + row * 0.28;
        if (!groups.some((g) => Math.abs(g.x - x) < 0.14 && Math.abs(g.y - y) < 0.14)) { spot = { x, y }; break outer; }
      }
    }
    if (!spot) { say("The field is full — lift a squad off before placing another."); return; }
    const taken = new Set(groups.map((g) => g.name).filter(Boolean));
    let name = s.name;
    if (taken.has(name)) { let n = 2; while (taken.has(`${s.name} ${n}`)) n += 1; name = `${s.name} ${n}`; }
    const g: FormationPlanGroup = {
      id: `g-place-${Date.now().toString(36)}`,
      type: s.type, count: s.count, x: spot.x, y: spot.y, role: s.role, enterAtS: 0,
      ...(s.category ? { category: s.category } : {}),
      name,
      ...(s.duties.length ? { duties: [...s.duties] } : {}),
      ...(s.customLists.length ? { customLists: s.customLists.map((l) => ({ ...l, actions: [...l.actions] })) } : {}),
    };
    setGroups([...groups, g]);
    say(`${name} takes her stand — category, duties and lists rode in with her. Record it to carve it in.`);
  };

  const record = () => {
    if (!formation) return;
    if (locked) { say(lockLine); return; }
    onSaveFormationPlan(formation.id, { groups, updatedAt: Date.now() });
    setDraft(null);
    setFwNote(`${formation.name} — carved in. It rides into battle with you.`);
    say(`${formation.name} carved in — the arrangement stands as you left it.`);
  };
  const makeNew = () => {
    if (!onCreateFormation) return;
    const name = nameText.trim().slice(0, 48);
    if (!name) { setFwNote("Name the formation first — the name goes on the carving."); return; }
    // A formation is a DESIGN (Hans's correction, Nov 24 2026): she
    // musters with the picked leader or with NONE — leaderless saves
    // fine; she just doesn't go out until a leader stands over her.
    void onCreateFormation(name, chosenType, chosenHero?.id ?? "").then((id) => {
      if (id) {
        setFormationId(id);
        setDraft(null);
        setHeld(null);
        setNameText("");
        setFwNote(chosenHero
          ? `${name} — made, under ${chosenHero.name}. Load her ships, then arrange her here.`
          : `${name} — made, no leader yet. She saves as designed; give her a leader before she goes out.`);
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
                <TroopFigure kind={g.type} raceId={raceId}
                  className="block w-full"
                  style={{ filter: brushing || commsId === g.id ? "drop-shadow(0 0 10px rgba(255,220,120,.9)) drop-shadow(0 5px 6px rgba(0,0,0,.65))" : "drop-shadow(0 5px 6px rgba(0,0,0,.65))" }} />
                <span className="block text-center text-[11px] font-bold leading-tight text-white/95" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                  {figureName(g)}
                </span>
                {g.category ? (
                  <span className="block text-center font-mono text-[9px] font-bold tracking-[.18em] text-[#ffe9a3]" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }} data-testid={`figure-category-${g.id}`}>
                    {SQUAD_CATEGORIES[g.category].name.toUpperCase()}
                  </span>
                ) : null}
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
            <FlyFigure key={f.key} fly={f} raceId={raceId} onDone={() => finishFly(f)} />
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
                <TroopFigure kind={popGroup.type} raceId={raceId}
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
              className="absolute inset-x-2 bottom-2 z-40 max-h-[78%] overflow-y-auto px-3 py-2.5"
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
                {commsGroup.category ? ` · Category: ${SQUAD_CATEGORIES[commsGroup.category].name} — ${SQUAD_CATEGORIES[commsGroup.category].defaults.map((d) => d.label.toLowerCase()).join(" · ")}` : ""}
                {(commsGroup.duties ?? []).length ? ` · Duties: ${commsGroup.duties!.map((a) => DUTY_ACTIONS.find((x) => x.id === a)?.label ?? a).join(" · ")}` : ""}
                {(commsGroup.customLists ?? []).length ? ` · Lists: ${commsGroup.customLists!.map((l) => l.name).join(" · ")}` : ""}
              </p>
              {/* THE SQUAD-BUILDING FLOW (Hans, Nov 24 2026, his order):
                  step 1 DESIGN stands above (the stands + role stones);
                  steps 2–5 stand here in order, each capability visible
                  at its step. Nothing is gated — a veteran walks past a
                  step; the RECORD stone files whatever stands. */}
              <div className="mt-2 border-t border-white/10 pt-2" data-testid="comms-flow">
                <p className="font-mono text-[10px] tracking-[.14em] text-[#ffb27d]">STEP 2 · CATEGORY — the category brings its duties with it</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <button type="button" data-testid="flow-category-reserve" aria-pressed={commsGroup.category === "reserve"}
                    onClick={() => setCategory(commsGroup, commsGroup.category === "reserve" ? null : "reserve")}
                    className="min-h-[38px] touch-manipulation px-2.5 text-[12px] font-bold uppercase tracking-wide"
                    style={{ clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)", background: commsGroup.category === "reserve" ? "linear-gradient(180deg,#8a5a24,#6e4517)" : "linear-gradient(180deg,#3a3e4a,#26282f)", color: commsGroup.category === "reserve" ? "#ffe9a3" : "#efe6bd", boxShadow: "0 3px 0 rgba(0,0,0,.4)" }}>
                    {commsGroup.category === "reserve" ? "✓ Reserve — tap to clear" : "Reserve"}
                  </button>
                  <span className="self-center text-[11.5px] text-[#c9c6ac]" data-testid="flow-category-defaults">
                    {commsGroup.category
                      ? `Her defaults: ${SQUAD_CATEGORIES[commsGroup.category].defaults.map((d) => d.label).join(" · ")}`
                      : "No category — she fights as laid, nothing more."}
                  </span>
                </div>
                <p className="mt-2.5 font-mono text-[10px] tracking-[.14em] text-[#ffb27d]">STEP 3 · NAME — she never stands nameless</p>
                <div className="mt-1 flex gap-1.5">
                  <input type="text" value={squadNameText} onChange={(e) => setSquadNameText(e.target.value)} maxLength={32}
                    placeholder={commsGroup.name ?? autoSquadName(groups, label(commsGroup.type), commsGroup.id)} aria-label="Name for this squad"
                    data-testid="flow-name-input"
                    className="min-h-[38px] min-w-0 flex-1 rounded bg-black/45 px-2 font-mono text-[12.5px] text-[#fff6d8] placeholder:text-white/35 focus:outline-none"
                    style={{ border: "1.5px solid #4a3a1c" }} />
                  <button type="button" data-testid="flow-name-apply" onClick={() => applySquadName(commsGroup)}
                    className="min-h-[38px] flex-none touch-manipulation px-3 text-[12px] font-bold uppercase tracking-wide text-[#fffbe8]"
                    style={{ clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)", background: "linear-gradient(180deg,#a35a18,#7a3c10)", boxShadow: "0 3px 0 rgba(0,0,0,.4)" }}>
                    Name her
                  </button>
                </div>
                <p className="mt-2.5 font-mono text-[10px] tracking-[.14em] text-[#ffb27d]">STEP 4 · DUTIES — pick what else she answers for</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {DUTY_ACTIONS.map((a) => {
                    const on = (commsGroup.duties ?? []).includes(a.id);
                    return (
                      <button key={a.id} type="button" data-testid={`flow-duty-${a.id}`} aria-pressed={on}
                        onClick={() => toggleDuty(commsGroup, a.id)}
                        className="min-h-[34px] touch-manipulation px-2 text-[11.5px] font-bold uppercase tracking-wide"
                        style={{ clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)", background: on ? "linear-gradient(180deg,#8a5a24,#6e4517)" : "linear-gradient(180deg,#3a3e4a,#26282f)", color: on ? "#ffe9a3" : "#efe6bd", boxShadow: "0 3px 0 rgba(0,0,0,.4)" }}>
                        {on ? `✓ ${a.label}` : a.label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2.5 font-mono text-[10px] tracking-[.14em] text-[#ffb27d]">STEP 5 · YOUR OWN LISTS — name a list, pick its actions, carve it</p>
                {(commsGroup.customLists ?? []).map((l, i) => (
                  <div key={`${l.name}-${i}`} className="mt-1 flex items-center gap-2" data-testid={`flow-list-${i}`}>
                    <span className="min-w-0 flex-1 truncate text-[12px] text-[#e6dec0]">
                      “{l.name}” — {l.actions.map((a) => DUTY_ACTIONS.find((x) => x.id === a)?.label ?? a).join(" · ")}
                    </span>
                    <button type="button" data-testid={`flow-list-strike-${i}`} onClick={() => strikeCustomList(commsGroup, i)}
                      className="min-h-[30px] flex-none touch-manipulation px-2 text-[11px] font-bold uppercase tracking-wide text-[#ffb27d]"
                      style={{ background: "linear-gradient(180deg,#3a3e4a,#26282f)", clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)" }}>
                      Strike
                    </button>
                  </div>
                ))}
                <div className="mt-1 flex gap-1.5">
                  <input type="text" value={listNameText} onChange={(e) => setListNameText(e.target.value)} maxLength={24}
                    placeholder="List name — e.g. Gate drill" aria-label="Name for a custom list"
                    data-testid="flow-list-name"
                    className="min-h-[38px] min-w-0 flex-1 rounded bg-black/45 px-2 font-mono text-[12.5px] text-[#fff6d8] placeholder:text-white/35 focus:outline-none"
                    style={{ border: "1.5px solid #4a3a1c" }} />
                  <button type="button" data-testid="flow-list-carve" onClick={() => carveCustomList(commsGroup)}
                    className="min-h-[38px] flex-none touch-manipulation px-3 text-[12px] font-bold uppercase tracking-wide text-[#fffbe8]"
                    style={{ clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)", background: "linear-gradient(180deg,#a35a18,#7a3c10)", boxShadow: "0 3px 0 rgba(0,0,0,.4)" }}>
                    Carve list
                  </button>
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {DUTY_ACTIONS.map((a) => {
                    const on = listPicks.includes(a.id);
                    return (
                      <button key={a.id} type="button" data-testid={`flow-list-pick-${a.id}`} aria-pressed={on}
                        onClick={() => setListPicks(on ? listPicks.filter((x) => x !== a.id) : [...listPicks, a.id])}
                        className="min-h-[30px] touch-manipulation px-2 text-[11px] font-bold uppercase tracking-wide"
                        style={{ clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)", background: on ? "linear-gradient(180deg,#8a5a24,#6e4517)" : "linear-gradient(180deg,#3a3e4a,#26282f)", color: on ? "#ffe9a3" : "#efe6bd" }}>
                        {on ? `✓ ${a.label}` : a.label}
                      </button>
                    );
                  })}
                </div>
                {onSquadLibrary && (
                  <button type="button" data-testid="flow-save-squad" onClick={() => saveSquadToLib(commsGroup)}
                    className="mt-2.5 min-h-[38px] w-full touch-manipulation px-3 text-[12px] font-bold uppercase tracking-wide text-[#efe6bd]"
                    style={{ clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)", background: "linear-gradient(180deg,#3a3e4a,#26282f)", boxShadow: "0 3px 0 rgba(0,0,0,.4)" }}>
                    Save this squad to my keeping
                  </button>
                )}
              </div>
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
                {RAIL_ORDER.some((t) => (freeByType[t] ?? 0) > 0)
                  ? "Tap a kind on the rail and the ones standing at home come aboard right here — then flick them into their stands."
                  : "Muster troops in the Barracks, and they can be put aboard right here from the rail."}
              </p>
            </div>
          ) : groups.length === 0 ? (
            <div className="absolute inset-x-[6%] top-[30%] z-[6] text-center" data-testid="formation-field-allrail">
              <p className="text-base text-white/90" style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
                Every kind stands on the rail — flick them out onto their ground.
              </p>
            </div>
          ) : null}

          {/* THE LOCK, read on the field itself */}
          {locked && formation ? (
            <div className="absolute inset-x-[6%] top-[15%] z-[6] text-center" data-testid="formation-locked-banner">
              <p className="text-sm font-bold text-amber-100" style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
                🔒 {formation.name} is locked — she stands exactly as filed.
              </p>
              <p className="mt-0.5 text-xs text-white/70" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                Unlock her on the dashboard below to change her.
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
              <button type="button" data-testid="formation-record" disabled={!formation || !dirty || locked} onClick={record}
                className="min-h-[38px] flex-none touch-manipulation px-3 text-[13.5px] font-bold uppercase tracking-wider text-[#fffbe8] disabled:opacity-40"
                style={{ background: "linear-gradient(180deg,#a35a18,#7a3c10)", border: "2px solid #14150f", borderRadius: 5, boxShadow: "0 3px 0 rgba(0,0,0,.4)" }}>
                {dirty ? "Record" : "As filed"}
              </button>
            </div>
            <div className="mt-1.5 flex gap-1.5">
              <button type="button" data-testid="formation-hero-stone" disabled={freeLeaders.length === 0 && heroIdx % heroStops.length === 0}
                onClick={() => setHeroIdx((i) => i + 1)}
                className="min-h-[34px] min-w-0 flex-1 touch-manipulation truncate px-2 text-left text-[12px] font-bold uppercase tracking-wide text-[#efe6bd] disabled:opacity-40"
                style={{ background: "linear-gradient(180deg,#3a3e4a,#26282f)", clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)" }}>
                {chosenHero ? `Led by ${chosenHero.name}` : "No leader — she waits"}
              </button>
              <button type="button" data-testid="formation-type-stone" onClick={() => setTypeIdx((i) => i + 1)}
                className="min-h-[34px] flex-none touch-manipulation px-2 text-[12px] font-bold uppercase tracking-wide text-[#efe6bd]"
                style={{ background: "linear-gradient(180deg,#3a3e4a,#26282f)", clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)" }}>
                {chosenType}
              </button>
              <button type="button" data-testid="formation-make" disabled={!onCreateFormation || !nameText.trim()}
                onClick={makeNew}
                className="min-h-[34px] flex-none touch-manipulation px-3 text-[12.5px] font-bold uppercase tracking-wider text-[#fffbe8] disabled:opacity-40"
                style={{ background: "linear-gradient(180deg,#a35a18,#7a3c10)", clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)", boxShadow: "0 3px 0 rgba(0,0,0,.4)" }}>
                Carve new
              </button>
            </div>
            {/* THE LOCK STONE — lock her as filed, or unlock her, here.
                The lock stands on the record; every verb in the game
                reads it. A dream squad locked here stays as left. */}
            <div className="mt-1.5 flex gap-1.5">
              <button type="button" data-testid="formation-lock" disabled={!formation || !onSetLocked}
                onClick={() => void toggleLock()}
                className="min-h-[34px] flex-1 touch-manipulation px-2 text-[12px] font-bold uppercase tracking-wide text-[#efe6bd] disabled:opacity-40"
                style={{ background: locked ? "linear-gradient(180deg,#6b5518,#4a3a10)" : "linear-gradient(180deg,#3a3e4a,#26282f)", clipPath: "polygon(4% 0, 96% 6%, 100% 88%, 94% 100%, 5% 96%, 0 14%)" }}>
                {!formation ? "🔓 Lock" : locked ? `🔒 ${formation.name} is locked — tap to unlock` : "🔓 Lock her as filed"}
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
                  : (freeByType[type] ?? 0) > 0 ? `AT HOME ${freeByType[type]}`
                  : "NONE STANDING";
                return (
                  <button key={type} type="button" data-testid={`rail-kind-${type}`} onClick={() => onRailTap(type)}
                    aria-label={`${label(type)} — ${sub.toLowerCase()}. Tap to take in hand or lift from the field.`}
                    className="touch-manipulation bg-transparent px-0.5 pb-0.5 pt-1 text-center"
                    style={{ transform: isHeld ? "translateY(-4px)" : undefined }}>
                    <span className="block" style={{ filter: isHeld ? "drop-shadow(0 0 8px rgba(255,220,120,.95))" : "drop-shadow(0 5px 4px rgba(0,0,0,.4))" }}>
                      <TroopFigure kind={type} raceId={raceId}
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
            {/* THE TREE (Hans, Nov 24 2026): the saved work stands as
                a tree in the room's skin — the formation is the root
                (the file), her squads branch from her, and each squad
                branches into its duties and lists. Every node is the
                door to its depth: a squad node opens its comms plate
                (the flow), a leaf opens the same plate at that squad.
                Branches are carved rails, never folder cards. */}
            <div className="mt-1" data-testid="formation-tree">
              <div className="flex flex-wrap items-baseline gap-x-2 py-[3px]" data-testid="tree-root">
                <span className="text-[13px] font-bold text-[#fff6d8]">🌳 {formation.name}</span>
                <span className="font-mono text-[11.5px] text-[#c9c6ac]">
                  {formation.heroId ? `under ${formation.heroName}` : "NO LEADER — she doesn't go out"}
                  {locked ? " · 🔒 locked" : ""}
                </span>
              </div>
              {/* THE LEADER PICK at the root: free leaders stand as
                  stones; a hero leading another formation reads
                  spoken for, with the true reason (the engine's own
                  truth: one hero, one standby formation). */}
              {!locked && formation.status === "standby" && onSetLeader ? (
                <div className="ml-3 flex flex-wrap gap-1.5 border-l border-[#e9e2c8]/25 py-1 pl-3" data-testid="tree-leader-pick">
                  {leaders.map((l) => {
                    const leadsOther = busyHeroIds.has(l.id) && formation.heroId !== l.id;
                    return leadsOther ? (
                      <span key={l.id} className="rounded-full border border-white/10 px-2.5 py-1 font-mono text-[10.5px] text-[#8f8b74]" data-testid={`tree-leader-busy-${l.id}`}>
                        {l.name} — leads {formations.find((f) => f.heroId === l.id && f.status === "standby")?.name ?? "another formation"}
                      </span>
                    ) : (
                      <button key={l.id} type="button" data-testid={`tree-leader-${l.id}`} disabled={formation.heroId === l.id}
                        onClick={() => void onSetLeader(formation.id, l.id).then((ok) => { if (ok) say(`${l.name} leads ${formation.name} now — the field door stands open to her.`); })}
                        className="rounded-full border border-amber-200/40 bg-amber-400/10 px-2.5 py-1 font-mono text-[10.5px] font-bold text-amber-100 disabled:opacity-60">
                        {formation.heroId === l.id ? `✓ ${l.name} leads her` : `Give her to ${l.name}`}
                      </button>
                    );
                  })}
                  {formation.heroId ? (
                    <button type="button" data-testid="tree-leader-clear"
                      onClick={() => void onSetLeader(formation.id, "").then((ok) => { if (ok) say(`${formation.name} stands leaderless — she saves, and doesn't go out.`); })}
                      className="rounded-full border border-white/25 bg-black/40 px-2.5 py-1 font-mono text-[10.5px] font-bold text-white/85">
                      No leader
                    </button>
                  ) : null}
                </div>
              ) : null}
              {/* THE FILL LEDGER at the root: NEED / HAVE / SHORT per
                  kind the design calls for — computed from the plan
                  and the ships, never refused for being short. */}
              {(() => {
                const short = formationShortages(formation).filter((s) => s.short > 0);
                return short.length ? (
                  <p className="ml-3 border-l border-[#e9e2c8]/25 py-0.5 pl-3 font-mono text-[11.5px] text-amber-200" data-testid="tree-shortages">
                    {short.map((s) => `SHORT ${s.short} ${label(s.type)} — NEED ${s.need} · HAVE ${s.have}`).join("  ·  ")}
                  </p>
                ) : null;
              })()}
              {groups.map((g) => (
                <div key={g.id} className="ml-3 border-l border-[#e9e2c8]/25 pl-3">
                  <div className="flex items-center gap-1.5 py-[3px]">
                    <span className="font-mono text-[11px] text-[#ffb27d]">├─</span>
                    <button type="button" data-testid={`tree-squad-${g.id}`}
                      onClick={() => { if (locked) { say(lockLine); } else { setCommsId(g.id); } }}
                      className="min-w-0 flex-1 touch-manipulation truncate py-0.5 text-left font-mono text-[12px]">
                      <span className="font-semibold text-[#fff6d8]">{figureName(g)}</span>
                      <span className="text-[#c9c6ac]"> — {g.count} {label(g.type)} · embark {cellCode(toPct(g.x), toPct(g.y))} · T+{g.enterAtS}{g.category ? ` · ${SQUAD_CATEGORIES[g.category].name.toUpperCase()}` : ""}</span>
                    </button>
                    {onSquadLibrary ? (
                      <button type="button" data-testid={`tree-squad-keep-${g.id}`} onClick={() => saveSquadToLib(g)}
                        className="flex-none touch-manipulation rounded-full border border-white/25 bg-black/40 px-2 py-0.5 font-mono text-[10px] font-bold text-white/85">
                        KEEP
                      </button>
                    ) : null}
                  </div>
                  <div className="ml-4 border-l border-dashed border-[#e9e2c8]/20 pl-3">
                    {(g.category ? SQUAD_CATEGORIES[g.category].defaults : []).map((d) => (
                      <button key={d.id} type="button" data-testid={`tree-leaf-default-${d.id}`}
                        onClick={() => { if (locked) { say(lockLine); } else { setCommsId(g.id); } }}
                        className="block w-full touch-manipulation py-[1px] text-left font-mono text-[11px] text-[#c9c6ac]">
                        <span className="text-[#ffb27d]">├─</span> duty · {d.label} <span className="text-[#8f8b74]">(the {SQUAD_CATEGORIES[g.category!].name}’s own)</span>
                      </button>
                    ))}
                    {(g.duties ?? []).map((a) => (
                      <button key={a} type="button" data-testid={`tree-leaf-duty-${a}`}
                        onClick={() => { if (locked) { say(lockLine); } else { setCommsId(g.id); } }}
                        className="block w-full touch-manipulation py-[1px] text-left font-mono text-[11px] text-[#c9c6ac]">
                        <span className="text-[#ffb27d]">├─</span> duty · {DUTY_ACTIONS.find((x) => x.id === a)?.label ?? a}
                      </button>
                    ))}
                    {(g.customLists ?? []).map((l) => (
                      <button key={l.name} type="button" data-testid={`tree-leaf-list-${l.name}`}
                        onClick={() => { if (locked) { say(lockLine); } else { setCommsId(g.id); } }}
                        className="block w-full touch-manipulation py-[1px] text-left font-mono text-[11px] text-[#c9c6ac]">
                        <span className="text-[#ffb27d]">└─</span> list · “{l.name}” — {l.actions.map((a) => DUTY_ACTIONS.find((x) => x.id === a)?.label ?? a).join(" · ")}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {/* THE LOAD LEDGER — loading stands on Enki's bench now:
                seats free per ship, a LOAD stone per kind standing at
                home, a STAND DOWN stone per kind aboard that stands
                in no plan group (the Undo Rule pairing). Stones, not
                squares — the bench's own carved controls. */}
            <div className="mt-1.5 border-t border-dashed border-[#e9e2c8]/20 pt-1.5" data-testid="bench-load-ledger">
              {formation.ships.length === 0 ? (
                <p className="font-mono text-[12px] text-[#c9c6ac]">
                  No ship reserved — her troops have no deck to board. Reserving a ship still stands on the Formations tab.
                </p>
              ) : (
                <p className="font-mono text-[12px] text-[#c9c6ac]">
                  {formation.ships.map((s) => `${shipNames.get(s.shipId) ?? s.class} · ${(SHIP_TROOP_CAP[s.class] ?? 0) - formationShipTroopCount(s)} seats free`).join("  ·  ")}
                </p>
              )}
              {/* the spoken-for rows: a kind with nobody free reads
                  WHERE its men are — never as if the player has none */}
              {RAIL_ORDER.filter((t) => (freeByType[t] ?? 0) === 0 && ((spokenForByType.inFormations[t] ?? 0) + (spokenForByType.inField[t] ?? 0)) > 0).map((t) => (
                <p key={`sf-${t}`} className="mt-0.5 font-mono text-[12px] text-[#c9c6ac]" data-testid={`bench-spokenfor-${t}`}>
                  {label(t)} — none free: {[
                    (spokenForByType.inFormations[t] ?? 0) > 0 ? `${spokenForByType.inFormations[t]} in other formations` : null,
                    (spokenForByType.inField[t] ?? 0) > 0 ? `${spokenForByType.inField[t]} out in the field` : null,
                  ].filter(Boolean).join(" · ")}
                </p>
              ))}
              {locked ? (
                <p className="mt-1.5 text-[12.5px] text-[#f1ead0]" data-testid="bench-locked-read">
                  🔒 {formation.name} is locked — no loads, no stand-downs, no break-down until she's unlocked on the dashboard.
                </p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {RAIL_ORDER.filter((t) => (freeByType[t] ?? 0) > 0).map((t) => (
                    <button key={`load-${t}`} type="button" data-testid={`bench-load-${t}`} disabled={loadingKind !== null}
                      onClick={() => void loadKind(t)}
                      className="rounded-full border border-amber-200/50 bg-amber-400/15 px-3 py-1 text-[11.5px] font-bold text-amber-100 disabled:opacity-50">
                      {loadingKind === t ? "LOADING…" : `LOAD ${freeByType[t]} ${label(t)}`}
                    </button>
                  ))}
                  {RAIL_ORDER.filter((t) => (loadedByType[t] ?? 0) > (arrangedByType[t] ?? 0)).map((t) => (
                    <button key={`standdown-${t}`} type="button" data-testid={`bench-standdown-${t}`} disabled={loadingKind !== null}
                      onClick={() => void unloadKind(t)}
                      className="rounded-full border border-white/30 bg-black/40 px-3 py-1 text-[11.5px] font-bold text-white/85 disabled:opacity-50">
                      STAND DOWN {label(t)}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="mt-1.5 text-[13.5px] font-bold tracking-wide text-[#ffe9a3]">
              EMBARKATION — {arrangedBodies} of {loadedBodies} bodies arranged · supply weight {groups.reduce((s, g) => s + supplyWeight(g.type) * g.count, 0)}
              {formationTroopCapacity(formation) > 0 ? ` · her ships carry ${formationTroopCount(formation)} of ${formationTroopCapacity(formation)}` : ""}
            </p>
            <p className="mt-0.5 text-[12.5px] text-[#f1ead0]">
              Paint: no paint verb stands in the game for field squads — Enki's squirter stays capped until the battle carries a target call. Named, not faked.
            </p>
            {/* BREAK DOWN — the lifecycle's end, on the bench: the
                disband (ships ready, troops and supplies home). Two
                taps, armed in the open. Locked refuses, here and at
                the engine. Rebuild = CARVE NEW on the dashboard. */}
            <div className="mt-1.5 border-t border-dashed border-[#e9e2c8]/20 pt-1.5">
              {locked ? (
                <p className="text-[12.5px] text-[#f1ead0]">🔒 Locked formations are never broken down — unlock {formation.name} first.</p>
              ) : (
                <button type="button" data-testid="bench-break-down" disabled={!onDeleteFormation}
                  onClick={() => void breakDown()}
                  className="rounded-full border border-rose-200/50 bg-rose-500/15 px-3 py-1 text-[11.5px] font-bold text-rose-100 disabled:opacity-50">
                  {breakArmed ? `Break ${formation.name} down — tap again to do it` : "Break her down"}
                </button>
              )}
            </div>
            {/* THE SQUAD LIBRARY (Hans, Nov 24 2026): squads saved in
                the player's keeping — placed into this formation,
                duplicated under a new name (the rename rides the
                duplication), struck. Saved work stays done. */}
            {onSquadLibrary ? (
              <div className="mt-1.5 border-t border-dashed border-[#e9e2c8]/20 pt-1.5" data-testid="squad-library">
                <p className="font-mono text-[10px] tracking-[.14em] text-[#ffb27d]">MY KEEPING — SAVED SQUADS</p>
                {squadLibrary.length === 0 ? (
                  <p className="mt-0.5 font-mono text-[12px] text-[#c9c6ac]">No squad saved yet — build one on the field, open her comms, and save her to your keeping.</p>
                ) : squadLibrary.map((s) => (
                  <div key={s.id} className="mt-1 border-l border-[#e9e2c8]/25 pl-3" data-testid={`library-squad-${s.id}`}>
                    <p className="font-mono text-[12px]">
                      <span className="font-semibold text-[#fff6d8]">{s.name}</span>
                      <span className="text-[#c9c6ac]"> — {s.count} {label(s.type)}{s.category ? ` · ${SQUAD_CATEGORIES[s.category].name.toUpperCase()}` : ""}</span>
                    </p>
                    {(s.duties.length > 0 || s.customLists.length > 0) ? (
                      <p className="font-mono text-[11px] text-[#8f8b74]">
                        {[
                          ...s.duties.map((a) => `duty · ${DUTY_ACTIONS.find((x) => x.id === a)?.label ?? a}`),
                          ...s.customLists.map((l) => `list · “${l.name}”`),
                        ].join("  ·  ")}
                      </p>
                    ) : null}
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 pb-1">
                      <button type="button" data-testid={`library-place-${s.id}`} onClick={() => placeSavedSquad(s)}
                        className="rounded-full border border-amber-200/50 bg-amber-400/15 px-2.5 py-1 font-mono text-[10.5px] font-bold text-amber-100">
                        PLACE HER HERE
                      </button>
                      {dupFor === s.id ? (
                        <>
                          <input type="text" value={dupText} onChange={(e) => setDupText(e.target.value)} maxLength={32}
                            placeholder={`${s.name} copy`} aria-label="Name for the duplicate"
                            data-testid={`library-dup-name-${s.id}`}
                            className="min-h-[30px] min-w-0 flex-1 rounded bg-black/45 px-2 font-mono text-[11.5px] text-[#fff6d8] placeholder:text-white/35 focus:outline-none"
                            style={{ border: "1.5px solid #4a3a1c" }} />
                          <button type="button" data-testid={`library-dup-go-${s.id}`}
                            onClick={() => { onSquadLibrary(duplicateSavedSquad(squadLibrary, s.id, dupText, `squad-${Date.now().toString(36)}`, Date.now())); setDupFor(null); setDupText(""); say(`A copy of ${s.name} stands in your keeping under its new name — the original is untouched.`); }}
                            className="rounded-full border border-amber-200/50 bg-amber-400/15 px-2.5 py-1 font-mono text-[10.5px] font-bold text-amber-100">
                            DUPLICATE
                          </button>
                        </>
                      ) : (
                        <button type="button" data-testid={`library-dup-${s.id}`} onClick={() => { setDupFor(s.id); setDupText(""); }}
                          className="rounded-full border border-white/30 bg-black/40 px-2.5 py-1 font-mono text-[10.5px] font-bold text-white/85">
                          DUPLICATE…
                        </button>
                      )}
                      <button type="button" data-testid={`library-strike-${s.id}`}
                        onClick={() => { onSquadLibrary(removeSavedSquad(squadLibrary, s.id)); say(`${s.name} is struck from your keeping.`); }}
                        className="rounded-full border border-rose-200/40 bg-rose-500/10 px-2.5 py-1 font-mono text-[10.5px] font-bold text-rose-100">
                        STRIKE
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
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
      {(group.category || (group.duties ?? []).length || (group.customLists ?? []).length) ? (
        <p className="mt-0.5 max-w-[104px] text-[10px] leading-tight text-[#ffe9a3]" data-testid="pop-duty-read">
          {[
            group.category ? `${SQUAD_CATEGORIES[group.category].name} — ${SQUAD_CATEGORIES[group.category].defaults.map((d) => d.label.toLowerCase()).join(" · ")}` : null,
            ...(group.duties ?? []).map((a) => DUTY_ACTIONS.find((x) => x.id === a)?.label ?? a),
            ...(group.customLists ?? []).map((l) => `“${l.name}”`),
          ].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      <p className="mt-0.5 max-w-[104px] text-[10px] leading-tight text-[#dceeff]">
        stands ~{read.survivalPct}% · buys ~{read.secondsBought}s
      </p>
    </div>
  );
}


/** One scuttling figure: rendered at its launch point, transitioned
 *  to its landing over 175 ms, and landed (done) on a 235 ms safety
 *  — the Lab's rule: an animation never holds the room hostage. */
function FlyFigure({ fly, raceId, onDone }: { fly: FlyState; raceId?: string | null; onDone: () => void }) {
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => doneRef.current(), 235);
    return () => clearTimeout(t);
  }, []);
  return (
    <TroopFigure kind={fly.type} raceId={raceId}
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
