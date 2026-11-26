// squad-commands.ts — TARGET / PRESSURE / PUSH (Hans, Nov 25 2026).
//
// Hans's order, in his words: "formations commands — we need to add
// Target and Pressure and Push — and they have to recognize troops:
// 'Target Wardens' — they should be shooting Wardens; 'Pressure the
// Bulwarks' — they should be pressuring the Bulwarks."
//
// These are SQUAD COMMANDS in the formation duty vocabulary
// (formations.ts DUTY_ACTIONS): a player designs them onto a squad in
// the Formation Room, they save in the recorded formation tree
// (FormationPlanGroup duties + dutyKinds), they ride the launch path
// (formation-entry placedUnitsFromPlan → PlacedUnit → SceneUnit), and
// the battle scene EXECUTES them at its own decision points:
//
//   · TARGET <kind> — the squad's fire prefers enemy units of that
//     kind: in the scene's combat tick, a unit under this command
//     shoots the nearest living enemy OF THAT KIND inside its weapon
//     range before the commander's focus target and before the plain
//     nearest enemy. The kind never extends a weapon's reach.
//   · PRESSURE <kind> — the squad advances on the nearest enemy of
//     that kind and keeps them engaged: the scene's standing-advance
//     block walks the squad to its shortest weapon range of the quarry
//     and re-stamps as the quarry moves — advance-and-engage, the
//     follow block's mechanics aimed at a KIND instead of a unit.
//   · PUSH — the general drive forward: the squad advances on the
//     nearest enemy (any kind), or toward the enemy line when no
//     enemy stands, and keeps driving. No object.
//
// The OBJECT of TARGET/PRESSURE is a TROOP KIND, named the way players
// name it ("Wardens", "Bulwarks") — TROOP_KIND_NAMES is the canonical
// name table and resolveTroopKind is the one resolver every door
// (Formation Room chips, the voice parser, the command book) reads.
//
// The strategy boundary stands (Hans, Nov 24 2026): the system never
// assigns these on its own. A squad carries exactly the commands the
// player designed onto it — or orders the commander gives live, which
// stamp the same record on the squad's units.

import type { DutyActionId, DutyKinds } from "../formations";
import { TROOP_TYPES, type TroopType } from "./troops";

export type SquadCommandVerb = "target" | "pressure" | "push";

/** One standing squad command. `kind` stands only on the two
 *  object verbs (target / pressure); push never carries one. */
export interface SquadCommand {
  verb: SquadCommandVerb;
  kind?: TroopType;
}

/** The verbs that take a troop-kind object. */
export const OBJECT_VERBS: readonly SquadCommandVerb[] = ["target", "pressure"];

/** Player-facing names for every troop kind the sim fields — the
 *  names Hans speaks ("Target Wardens", "Pressure the Bulwarks").
 *  TROOP_TYPES is the roster; this is its voice. */
export const TROOP_KIND_NAMES: Record<TroopType, { singular: string; plural: string }> = {
  bulwark: { singular: "Bulwark", plural: "Bulwarks" },
  reaver: { singular: "Reaver", plural: "Reavers" },
  longeye: { singular: "Longeye", plural: "Longeyes" },
  thunder: { singular: "Thunder", plural: "Thunders" },
  warden: { singular: "Warden", plural: "Wardens" },
};

export function troopKindLabel(kind: TroopType, plural = false): string {
  const n = TROOP_KIND_NAMES[kind];
  return plural ? n.plural : n.singular;
}

/** The full spoken line for one command: "Target Wardens",
 *  "Pressure the Bulwarks", "Push". */
export function squadCommandLabel(cmd: SquadCommand): string {
  if (cmd.verb === "push") return "Push";
  const verb = cmd.verb === "target" ? "Target" : "Pressure";
  return cmd.kind ? `${verb} ${troopKindLabel(cmd.kind, true)}` : verb;
}

/**
 * Resolve a troop kind from spoken/typed words (already normalized —
 * lowercase, punctuation stripped, the voice parser's token shape).
 * Singular and plural both stand ("warden", "wardens"). Returns the
 * kind when EXACTLY ONE kind is named; null when none is named or two
 * different kinds are — an ambiguous object is no object (the parser
 * fails closed on it, cover's law).
 */
export function resolveTroopKind(words: readonly string[]): TroopType | null {
  let found: TroopType | null = null;
  for (const w of words) {
    for (const t of TROOP_TYPES) {
      const names = TROOP_KIND_NAMES[t];
      if (w === names.singular.toLowerCase() || w === names.plural.toLowerCase()) {
        if (found !== null && found !== t) return null;
        found = t;
      }
    }
  }
  return found;
}

/** Is this raw value a real troop kind? (Sanitizers read this.) */
export function isTroopKind(x: unknown): x is TroopType {
  return typeof x === "string" && (TROOP_TYPES as readonly string[]).includes(x);
}

/**
 * The standing commands a designed squad carries, derived from its
 * recorded duties + dutyKinds (formations.ts). A target/pressure duty
 * whose kind does not stand contributes NOTHING — the verb without
 * its object is not an order (the sanitizer strikes such duties at
 * the record door; this derivation stays honest if one slips past).
 */
export function squadCommandsForGroup(g: {
  duties?: readonly DutyActionId[];
  dutyKinds?: DutyKinds;
}): SquadCommand[] {
  const out: SquadCommand[] = [];
  for (const d of g.duties ?? []) {
    if (d === "target" || d === "pressure") {
      const kind = g.dutyKinds?.[d];
      if (isTroopKind(kind)) out.push({ verb: d, kind });
    } else if (d === "push") {
      out.push({ verb: "push" });
    }
  }
  return out;
}

/** The first living carrier's command of one verb among a squad's
 *  units — the squad reads its standing orders off its own bodies,
 *  the way buildSquads reads a squad's name off its members. */
export function squadCommandOf(
  units: readonly { state: string; commands?: readonly SquadCommand[] }[],
  verb: SquadCommandVerb,
): SquadCommand | null {
  for (const u of units) {
    if (u.state === "dead") continue;
    const cmd = (u.commands ?? []).find((c) => c.verb === verb);
    if (cmd) return cmd;
  }
  return null;
}

/** A structural slice of a scene unit for the pure pickers below. */
export interface CommandPickUnit {
  side: string;
  kind: string;
  state: string;
  x: number;
  y: number;
}

/**
 * The nearest living enemy OF ONE KIND to a point, inside maxDist
 * (the shooter's weapon range — the kind priority never extends a
 * weapon's reach). Staging enemies are not on the field and are never
 * picked. Null when no enemy of the kind stands in reach.
 */
export function nearestEnemyOfKind<T extends CommandPickUnit>(
  units: readonly T[],
  from: { x: number; y: number },
  side: string,
  kind: TroopType,
  maxDist: number,
): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const u of units) {
    if (u.side === side || u.kind !== kind) continue;
    if (u.state === "dead" || u.state === "staging") continue;
    const d = Math.hypot(u.x - from.x, u.y - from.y);
    if (d <= maxDist && d < bestD) {
      bestD = d;
      best = u;
    }
  }
  return best;
}
