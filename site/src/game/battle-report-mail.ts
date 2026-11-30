// BATTLE REPORTS IN THE MAIL — the structured report a battle mail
// carries (rooms integration, item 13; the Bulge Room battle-reports
// face, Hans Nov 23 2026).
//
// The Lab face (the-bulge-room-battle-reports) modelled the shape on one
// hardcoded battle: side-by-side totals, a pentagon drawn from the
// numbers, squads you can tap into, owner-only coaching, a facts-only
// SHARE copy, and the Bench (a rehearsal that re-works the filed
// numbers). This module is the DATA half of that face for the real
// game: it builds the structured report from the game's own filed
// records — war/battle-engine's BattleReport ledger entry and the
// raid-result payload — and derives every number it shows from those
// records. Nothing here invents a stat.
//
// WHAT THE REAL DATA SUPPORTS (and what it does not — named gaps):
//   · BattleReport carries per-SIDE facts: colony, heroes, weapons
//     (family/tier/count), troops, power, casualties — plus, since
//     the Nov 23 2026 additive stretch, the heroes' LEVELS copied
//     from the commit-time snapshots. There are still NO per-squad
//     casualties, NO Shield/Armor/Hull stacks, and NO
//     Kinetic/Beam/Pulse/Explosive/Chorus damage stats anywhere in
//     the filed record: those fields exist on BattleSideReport as
//     OPTIONAL, unfilled-by-design slots (see war-types.ts), never
//     synthesized from unrelated numbers.
//   · The pentagon here is drawn from five real derived side stats
//     (see BULGE_AXES): power share, numbers share, survivability,
//     kills per troop committed, hardware share. Each is a plain
//     function of the filed numbers, labelled by what it is. IF a
//     filing ever carries a complete damageByFamily cut on both
//     sides, the pentagon prefers those REAL_AXES instead — wired
//     now, dormant until the data exists.
//   · "Squads" in the mail face are the side's troop-KIND groups,
//     from the battle's public maneuver intel composition (the
//     scouts' report — symmetric, both sides see it). Per-kind
//     casualties are not recorded, so a kind's drill-down shows its
//     count, its share of the force, and its real troop-table facts
//     (job, weapon kind, range, supply weight) — never a made-up
//     per-kind survival figure.
//   · Coaching is computed from the derived axes exactly the way the
//     Lab computed it from its shapes (bulge/dent reading, few and
//     specific). It is OWNER-ONLY: it lives in the report record and
//     is explicitly excluded from the share copy.

import type {
  BattleDamageFamily,
  BattleDefenseStacks,
  BattleReport,
  ManeuverIntel,
} from "./war/war-types";
import type { RaidResultPayload } from "./raid-protocol";
import {
  TROOP_JOBS,
  TROOP_RANGE_M,
  isTroopType,
  label as troopLabel,
  supplyWeight,
  weaponKindFor,
  type TroopType,
} from "./war/troops";

/** The five pentagon axes — every one a plain derivation of filed
 *  numbers, 0–100, both sides on the same scale. */
export const BULGE_AXES = ["Power", "Numbers", "Stood", "Kills", "Hardware"] as const;
export type BulgeAxis = (typeof BULGE_AXES)[number];
/** The Lab's REAL pentagon axes (Nov 23 2026): damage dealt by family.
 *  Used ONLY when a filed report carries complete damageByFamily data
 *  on both sides (see the additive fields on BattleSideReport) — the
 *  current battle filing does not measure damage by family, so in
 *  practice every report today falls back to BULGE_AXES, labelled by
 *  what they are. The preference is wired so the day a filing carries
 *  the real cut, the mail face draws it without a shape change. */
export const REAL_AXES = ["Kinetic", "Beam", "Pulse", "Explosive", "Chorus"] as const;
export const REAL_AXIS_KEYS: BattleDamageFamily[] = ["kinetic", "beam", "pulse", "explosive", "chorus"];
/** Axis values in BULGE_AXES order. */
export type BulgeShape = [number, number, number, number, number];

export interface MailReportSquad {
  /** Troop kind id (bulwark/reaver/longeye/thunder/warden) when the
   *  group is a troop kind; the figure art keys off this. */
  kind: string;
  name: string;
  troops: number;
  /** Share of the side's committed troops, 0–100. */
  sharePct: number;
  /** Real troop-table facts (present for true troop kinds). */
  job?: string;
  weaponKind?: string;
  rangeM?: number;
  supplyWeight?: number;
  /** This kind's own casualties — ONLY when the filed report carries
   *  per-squad casualties (additive field; no current filing does, so
   *  this is absent in practice and never derived from side totals). */
  casualties?: number;
}

export interface MailReportSide {
  colonyName: string;
  heroNames: string[];
  troops: number;
  power: number;
  casualties: number;
  /** Confirmed kills = the other side's casualties. */
  kills: number;
  /** % of committed troops still standing at the end. */
  survivabilityPct: number;
  /** Weapon lines as filed: "Family ×count (T{tier})". */
  weapons: string[];
  hardwareWeight: number;
  shape: BulgeShape;
  squads: MailReportSquad[];
  /** Committed heroes' levels, in heroNames order — carried only
   *  when the filed report carries them (the current filing does). */
  heroLevels?: number[];
  /** Damage dealt by family, as filed (additive; absent today). */
  damageByFamily?: Partial<Record<BattleDamageFamily, number>>;
  /** Shield/Armor/Hull stacks, as filed (additive; absent today). */
  defenseStacks?: BattleDefenseStacks;
}

export interface MailBattleReport {
  battleId: string;
  zoneName: string;
  outcome: string;
  /** Colony name of the winner, when the fight had one. */
  winnerName?: string;
  /** The side the mail's owner fought on, when known. */
  mySide?: "attacker" | "defender";
  endedBy?: string;
  durationMs?: number;
  attacker: MailReportSide;
  defender: MailReportSide;
  /** Pentagon axis labels for THIS report: REAL_AXES when both sides
   *  filed complete damageByFamily data (shapeSource "real"), else
   *  the derived BULGE_AXES. Absent on raid-wire reports (no shape). */
  axisLabels?: readonly string[];
  shapeSource?: "real" | "derived";
  /** Owner-only coaching, computed from the shapes. NEVER shared. */
  coaching: string[];
  /** Loot lines (raid reports), as filed. */
  lootLines?: string[];
}

const clampPct = (n: number): number =>
  Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;

function hardwareWeight(weapons: BattleReport["attacker"]["weapons"]): number {
  return weapons.reduce((s, w) => s + Math.max(0, w.count) * Math.max(1, w.tier || 1), 0);
}

function shapeFor(
  mine: { power: number; troops: number; casualties: number; hardware: number },
  foe: { power: number; troops: number; casualties: number; hardware: number },
): BulgeShape {
  const share = (a: number, b: number) => (a + b > 0 ? (100 * a) / (a + b) : 50);
  return [
    clampPct(share(mine.power, foe.power)),
    clampPct(share(mine.troops, foe.troops)),
    clampPct(mine.troops > 0 ? (100 * (mine.troops - mine.casualties)) / mine.troops : 0),
    clampPct(mine.troops > 0 ? (100 * foe.casualties) / mine.troops : 0),
    clampPct(share(mine.hardware, foe.hardware)),
  ];
}

/** A side's REAL pentagon shape from its filed damageByFamily —
 *  each axis the side's share of that family's damage across both
 *  sides (the same share scale the derived shape uses). Returns null
 *  unless BOTH sides filed every family with a positive total: a
 *  partial cut is not a real pentagon, and the derived shape stands. */
function realShapeFor(
  mine: BattleReport["attacker"],
  foe: BattleReport["attacker"],
): BulgeShape | null {
  const fam = (s: BattleReport["attacker"], k: BattleDamageFamily): number | null => {
    const v = s.damageByFamily?.[k];
    return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
  };
  const out: number[] = [];
  let total = 0;
  for (const k of REAL_AXIS_KEYS) {
    const a = fam(mine, k);
    const b = fam(foe, k);
    if (a === null || b === null) return null;
    total += a + b;
    out.push(a + b > 0 ? clampPct((100 * a) / (a + b)) : 50);
  }
  if (total <= 0) return null;
  return out as unknown as BulgeShape;
}

function squadsFor(
  composition: Record<string, number> | undefined,
  sideTroops: number,
  squadCasualties?: Record<string, number>,
): MailReportSquad[] {
  if (!composition) return [];
  return Object.entries(composition)
    .filter(([, n]) => typeof n === "number" && n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([kind, n]) => {
      const base: MailReportSquad = {
        kind,
        name: isTroopType(kind) ? troopLabel(kind as TroopType) : kind,
        troops: Math.floor(n),
        sharePct: sideTroops > 0 ? clampPct((100 * n) / sideTroops) : 0,
        ...(typeof squadCasualties?.[kind] === "number"
          ? { casualties: Math.max(0, Math.floor(squadCasualties[kind])) }
          : {}),
      };
      if (isTroopType(kind)) {
        const t = kind as TroopType;
        base.job = TROOP_JOBS[t];
        base.weaponKind = weaponKindFor(t);
        base.rangeM = TROOP_RANGE_M[t];
        base.supplyWeight = supplyWeight(t);
      }
      return base;
    });
}

/** Bulge = strongest axis, Dent = weakest (the Lab's reading). */
export function bulgeDent(shape: BulgeShape): { hi: number; lo: number } {
  let hi = 0;
  let lo = 0;
  shape.forEach((v, i) => {
    if (v > shape[hi]) hi = i;
    if (v < shape[lo]) lo = i;
  });
  return { hi, lo };
}

/** Owner-only coaching from the two shapes — the Lab's three lines,
 *  computed from the real axes. Empty when a side has no shape to
 *  read (e.g. a raid report with no filed troop counts). */
export function coachingFor(report: {
  attacker: MailReportSide;
  defender: MailReportSide;
  mySide?: "attacker" | "defender";
  axisLabels?: readonly string[];
}): string[] {
  if (!report.mySide) return [];
  const axes: readonly string[] = report.axisLabels ?? BULGE_AXES;
  const mine = report.mySide === "attacker" ? report.attacker : report.defender;
  const foe = report.mySide === "attacker" ? report.defender : report.attacker;
  if (mine.troops <= 0 || foe.troops <= 0) return [];
  const mb = bulgeDent(mine.shape);
  const fb = bulgeDent(foe.shape);
  const lines: string[] = [];
  lines.push(
    `${foe.colonyName} bulges on ${axes[fb.hi]} at ${foe.shape[fb.hi]}%. Your dent is ${axes[mb.lo]} at ${mine.shape[mb.lo]}% — do not meet their ${axes[fb.hi]} head-on next time.`,
  );
  lines.push(
    `Your edge is ${axes[mb.hi]} — ${mine.shape[mb.hi]}% against their ${foe.shape[mb.hi]}%. Feed that bulge first when you place the line.`,
  );
  if (mine.survivabilityPct + 10 < foe.survivabilityPct) {
    lines.push(
      `You stood ${mine.survivabilityPct}% of your force; they stood ${foe.survivabilityPct}%. The next fight needs a shorter exposure, not a bigger one.`,
    );
  } else if (foe.survivabilityPct + 10 < mine.survivabilityPct) {
    lines.push(
      `You stood ${mine.survivabilityPct}% of your force against their ${foe.survivabilityPct}%. Whatever held your line, field it again.`,
    );
  }
  return lines;
}

/** Build the mail report from the game's filed BattleReport ledger
 *  entry. `intel` is the battle's public maneuver intel (both sides),
 *  when the caller still holds the battle record. */
export function mailReportFromBattleReport(
  r: BattleReport,
  intel?: ManeuverIntel | ManeuverIntel[],
  mySide?: "attacker" | "defender",
): MailBattleReport {
  const aHw = hardwareWeight(r.attacker.weapons);
  const dHw = hardwareWeight(r.defender.weapons);
  // A battle carries at most one public intel record (its plan side);
  // accept one or a list and match by side.
  const intelList = intel ? (Array.isArray(intel) ? intel : [intel]) : [];
  const comp = (side: "attacker" | "defender") =>
    intelList.find((i) => i.side === side)?.composition;
  const side = (
    s: BattleReport["attacker"],
    foeCasualties: number,
    hw: number,
    foeHw: number,
    foe: BattleReport["attacker"],
    composition: Record<string, number> | undefined,
  ): MailReportSide => ({
    colonyName: s.colonyName,
    heroNames: [...(s.heroNames ?? [])],
    troops: Math.max(0, Math.floor(s.troops ?? 0)),
    power: Math.max(0, Math.floor(s.power ?? 0)),
    casualties: Math.max(0, Math.floor(s.casualties ?? 0)),
    kills: Math.max(0, Math.floor(foeCasualties ?? 0)),
    survivabilityPct:
      s.troops > 0 ? clampPct((100 * (s.troops - s.casualties)) / s.troops) : 0,
    weapons: (s.weapons ?? []).map((w) => `${w.family} ×${w.count} (T${w.tier})`),
    hardwareWeight: hw,
    // Prefer the REAL pentagon when the filing carries a complete
    // damage-by-family cut on both sides; otherwise the derived
    // shape, labelled by what it is (see REAL_AXES).
    shape:
      realShapeFor(s, foe) ??
      shapeFor(
        { power: s.power, troops: s.troops, casualties: s.casualties, hardware: hw },
        { power: foe.power, troops: foe.troops, casualties: foe.casualties, hardware: foeHw },
      ),
    squads: squadsFor(composition, s.troops, s.squadCasualties),
    ...(s.heroLevels?.length
      ? { heroLevels: s.heroLevels.map((n) => Math.max(0, Math.floor(n) || 0)) }
      : {}),
    ...(s.damageByFamily ? { damageByFamily: { ...s.damageByFamily } } : {}),
    ...(s.defenseStacks ? { defenseStacks: { ...s.defenseStacks } } : {}),
  });
  const attacker = side(r.attacker, r.defender.casualties, aHw, dHw, r.defender, comp("attacker"));
  const defender = side(r.defender, r.attacker.casualties, dHw, aHw, r.attacker, comp("defender"));
  const report: MailBattleReport = {
    battleId: r.battleId,
    zoneName: r.zoneName || r.zoneId,
    outcome: r.outcome,
    ...(r.winnerColonyName ? { winnerName: r.winnerColonyName } : {}),
    ...(mySide ? { mySide } : {}),
    ...(r.endedBy ? { endedBy: r.endedBy } : {}),
    durationMs: r.durationMs,
    attacker,
    defender,
    axisLabels: realShapeFor(r.attacker, r.defender) ? REAL_AXES : BULGE_AXES,
    shapeSource: realShapeFor(r.attacker, r.defender) ? ("real" as const) : ("derived" as const),
    coaching: [],
  };
  report.coaching = coachingFor(report);
  return report;
}

/** Build the mail report from a cross-server raid result (the
 *  raid-inbox path). The payload carries names, losses and loot —
 *  no troop counts or power — so the shapes stay at zero and the
 *  face renders the totals it honestly has. The mail's owner is
 *  always the defender on this path. */
export function mailReportFromRaidResult(result: RaidResultPayload): MailBattleReport {
  const loot = result.lootTaken || ({} as RaidResultPayload["lootTaken"]);
  const lootLines: string[] = [];
  if ((loot.supplies ?? 0) > 0) lootLines.push(`${loot.supplies} supplies taken`);
  if ((loot.embers ?? 0) > 0) lootLines.push(`${loot.embers} embers taken`);
  if ((loot.fuel ?? 0) > 0) lootLines.push(`${loot.fuel} fuel taken`);
  const blank = (colonyName: string, casualties: number, kills: number): MailReportSide => ({
    colonyName,
    heroNames: [],
    troops: 0,
    power: 0,
    casualties: Math.max(0, Math.floor(casualties ?? 0)),
    kills: Math.max(0, Math.floor(kills ?? 0)),
    survivabilityPct: 0,
    weapons: [],
    hardwareWeight: 0,
    shape: [0, 0, 0, 0, 0],
    squads: [],
  });
  const attackerNames = (result.attackerNames || []).join(", ") || "Raiders";
  return {
    battleId: result.raidId,
    zoneName: "Your colony",
    outcome: result.won ? "attacker_victory" : "defender_victory",
    winnerName: result.won ? attackerNames : "Your colony",
    mySide: "defender",
    attacker: blank(attackerNames, result.attackerLosses ?? 0, result.defenderLosses ?? 0),
    defender: blank("Your colony", result.defenderLosses ?? 0, result.attackerLosses ?? 0),
    coaching: [],
    ...(lootLines.length ? { lootLines } : {}),
  };
}

/** True when both shapes carry real numbers (a pentagon is honest). */
export function reportHasShapes(r: MailBattleReport): boolean {
  return r.attacker.troops > 0 && r.defender.troops > 0;
}

// ---------------------------------------------------------------------------
// SHARE — facts only. Coaching is NEVER in here (the Lab's model,
// stated on its face). Bench rehearsal state is not a fact either:
// the share speaks the filed result.
// ---------------------------------------------------------------------------

export function shareTextForReport(r: MailBattleReport): string {
  const side = (s: MailReportSide): string[] => {
    const lines = [
      `${s.colonyName}: ${s.troops} troops · power ${s.power} · lost ${s.casualties} · kills ${s.kills} · stood ${s.survivabilityPct}%`,
    ];
    if (s.heroNames.length) lines.push(`  Heroes: ${s.heroNames.join(", ")}`);
    if (s.weapons.length) lines.push(`  Weapons: ${s.weapons.join(" · ")}`);
    for (const sq of s.squads)
      lines.push(
        `  ${sq.name}: ${sq.troops} troops (${sq.sharePct}% of the force)${typeof sq.casualties === "number" ? ` · lost ${sq.casualties}` : ""}`,
      );
    if (reportHasShapes(r)) {
      const axes: readonly string[] = r.axisLabels ?? BULGE_AXES;
      const bd = bulgeDent(s.shape);
      lines.push(`  Bulge: ${axes[bd.hi]} ${s.shape[bd.hi]}% · Dent: ${axes[bd.lo]} ${s.shape[bd.lo]}%`);
    }
    return lines;
  };
  return [
    `THE UNBOUND — BATTLE REPORT`,
    `Fight: ${r.zoneName}. ${r.winnerName ? `${r.winnerName} held the ground.` : `Outcome: ${r.outcome}.`}`,
    ...side(r.attacker),
    ...side(r.defender),
    ...(r.lootLines?.length ? [`Loot: ${r.lootLines.join(" · ")}`] : []),
  ].join("\n");
}

// ---------------------------------------------------------------------------
// THE BENCH — rehearsal maths. The Lab's bench numbers, applied to
// the filed shapes: condition scales the selected side's lines,
// a hero-level step adds +3 per level per line (the Lab's dial).
// A projection is a REHEARSAL — never the filed result.
// ---------------------------------------------------------------------------

export type BenchCondition = "worn" | "fresh" | "upgraded";
export const BENCH_CONDITIONS: Record<BenchCondition, { label: string; mult: number }> = {
  worn: { label: "Worn", mult: 0.82 },
  fresh: { label: "Fresh", mult: 1.0 },
  upgraded: { label: "Upgraded", mult: 1.15 },
};
export const BENCH_CONDITION_ORDER: BenchCondition[] = ["worn", "fresh", "upgraded"];

const clampBench = (v: number): number => Math.max(2, Math.min(100, Math.round(v)));

/** Project one side's shape under bench settings (the Lab's formula:
 *  value × condition multiplier + hero-level steps × 3, clamped). */
export function benchShape(shape: BulgeShape, condition: BenchCondition, heroDelta: number): BulgeShape {
  const mult = BENCH_CONDITIONS[condition].mult;
  return shape.map((v) => clampBench(v * mult + heroDelta * 3)) as unknown as BulgeShape;
}

/** How many of the five lines a shape wins against a rival shape. */
export function benchLinesWon(shape: BulgeShape, rival: BulgeShape): number {
  return shape.reduce((n, v, i) => n + (v > rival[i] ? 1 : 0), 0);
}

export interface BenchProjection {
  projected: BulgeShape;
  filedLines: number;
  projectedLines: number;
  changed: boolean;
  line: string;
}

/** The projected-outcome line for the selected side vs its rival,
 *  worded the Lab's way: filed lines vs rehearsed lines. */
export function benchProjection(
  mineName: string,
  mine: BulgeShape,
  rivalName: string,
  rival: BulgeShape,
  condition: BenchCondition,
  heroDelta: number,
): BenchProjection {
  const projected = benchShape(mine, condition, heroDelta);
  const filedLines = benchLinesWon(mine, rival);
  const projectedLines = benchLinesWon(projected, rival);
  const changed = condition !== "fresh" || heroDelta !== 0;
  const line = !changed
    ? `As filed, ${mineName} beats ${rivalName} on ${filedLines} of 5 lines. Work the bench — condition, hero level — and watch this line move.`
    : `As filed, ${mineName} beats ${rivalName} on ${filedLines} of 5 lines. Rehearsed this way — ${BENCH_CONDITIONS[condition].label.toLowerCase()} kit, hero level ${heroDelta >= 0 ? `+${heroDelta}` : heroDelta} — ${mineName} beats ${rivalName} on ${projectedLines} of 5 lines. ${
        projectedLines > filedLines
          ? "The rehearsal turns lines your way."
          : projectedLines < filedLines
            ? "The rehearsal gives lines back. Undo it or rethink it."
            : "No line changes hands yet. Push the dent, not the bulge."
      }`;
  return { projected, filedLines, projectedLines, changed, line };
}
