// ============================================================================
// AFTER-ACTION REPORTS (owner, Nov 14 2026 ~00:06 — "GO THERE —
// FULL": every operation gets three doors: REPORT + JOIN + GO
// THERE). This module is the REPORT door's filing cabinet.
//
// Every operation, when it RESOLVES, files one report:
//   · a raid or gleaning party — at homecoming (status "done"),
//     from the party's own record: the verdict, the losses, the
//     loot, the glean receipt's staleness truth.
//   · a rally — at field-phase end (a muster rally that launched
//     and then closed), or a legacy war rally at "resolved".
//   · a battle — at resolution, when the battle is HIS (the
//     hero-earn facts are the one derivation of that).
// Reports are kept BY WORLD (the readers group them so), re-
// openable any time from the World desk's shelf, and every report
// carries its doors (the shelf renders them: GO THERE back to the
// target colony's own section, Fly, Raid, Rally — the probe
// reports' precedent).
//
// FACTS, NOT WORDS: a report stores the operation's facts — names,
// counts, verdicts — and the shelf words them at render, so a
// filed report reads in the reader's language like every other
// report in the game. Nothing is computed twice: the filing reads
// the operation's own record once, at resolution.
//
// EXACTLY-ONCE: the battle-rewards discipline — a stamp book
// (state.afterActionFiled) stamped BEFORE the facts are read, so
// any number of advances or reloads can never file a report twice.
//
// THE FILING PASS runs in engine.advance() right after
// processBattleRewards: every resolver that can resolve an
// operation has already run by then.
// ============================================================================

import type { GameState } from "./types";
import type { RaidParty, RaidLoot } from "./raids";
import { battleEarnFacts } from "./hero-earn";
import { sendMail } from "./mailbox";
import { mailReportFromBattleReport } from "./battle-report-mail";
import { dustForChorusGrade } from "./relics";
import { planetDefById } from "./system-view";
import { WORLD_CONFIG } from "./world-config";

export type AfterActionKind = "raid" | "glean" | "rally" | "battle";

export type AfterActionOutcome =
  | "won"
  | "lost"
  | "stood-down"
  | "worked"
  | "picked-clean"
  | "closed"
  | "resolved"
  | "standoff";

export interface AfterActionLoot {
  supplies: number;
  embers: number;
  fuel: number;
  battery: number;
  medkit: number;
  mechkit: number;
  armorkit: number;
  hazmat: number;
  shots: number;
  /** Every field summed — the one number the shelf headlines. */
  total: number;
}

export interface AfterActionReport {
  /** `aar-<kind>-<opId>` — the stamp book keys on the op, the
   *  shelf keys on this. */
  id: string;
  kind: AfterActionKind;
  opId: string;
  /** When the report filed (the resolution tick). */
  filedAt: number;
  /** The world the operation was ABOUT — the shelf's grouping. */
  worldId: string;
  worldName: string;
  /** The target colony, where the operation named one — the GO
   *  THERE door on the report resolves from it. */
  targetColonyId?: string;
  /** Display label for the target (a colony's owner, a rally's
   *  landing label, a battle's zone rides zoneName instead). */
  targetLabel?: string;
  outcome: AfterActionOutcome;
  /** The verdict where the operation had one. */
  won?: boolean;
  // ---- raid / glean facts ---------------------------------------
  members?: string[];
  shipCount?: number;
  attackerLosses?: number;
  defenderLosses?: number;
  loot?: AfterActionLoot;
  glean?: {
    takenTotal: number;
    observedTotal: number;
    leftBehind: number;
    pickedClean: boolean;
    shortfall: boolean;
  };
  // ---- rally facts ----------------------------------------------
  rallyName?: string;
  /** Muster close reason: disbanded | leader | auto | cancelled. */
  endReason?: string;
  /** Legacy war rally: supplies looted, and this colony's share of
   *  the troop weight lost. */
  lootSupplies?: number;
  myLosses?: number;
  // ---- battle facts ---------------------------------------------
  zoneName?: string;
  attackerName?: string;
  defenderName?: string;
  mySide?: "attacker" | "defender";
  myCasualties?: number;
  foeCasualties?: number;
  arena?: boolean;
  /** Chorus fights: the garrison's grade (battleEarnFacts' grade —
   *  the same number relic dust prices off). */
  chorusGrade?: number;
  /** Chorus fights, won: the relic dust the wreckage paid (relics'
   *  dustForChorusGrade — the filing and the payment derive from the
   *  one function, so the report can never promise what the Vault
   *  didn't get). */
  relicDust?: number;
}

function worldNameOf(worldId: string): string {
  return planetDefById(worldId, WORLD_CONFIG.worldId)?.name ?? worldId;
}

function lootFacts(loot: RaidLoot | undefined): AfterActionLoot | undefined {
  if (!loot) return undefined;
  const f = {
    supplies: Math.max(0, Math.floor(loot.supplies ?? 0)),
    embers: Math.max(0, Math.floor(loot.embers ?? 0)),
    fuel: Math.max(0, Math.floor(loot.fuel ?? 0)),
    battery: Math.max(0, Math.floor(loot.battery ?? 0)),
    medkit: Math.max(0, Math.floor(loot.medkit ?? 0)),
    mechkit: Math.max(0, Math.floor(loot.mechkit ?? 0)),
    armorkit: Math.max(0, Math.floor(loot.armorkit ?? 0)),
    hazmat: Math.max(0, Math.floor(loot.hazmat ?? 0)),
    shots: Math.max(0, Math.floor(loot.shots ?? 0)),
  };
  return { ...f, total: Object.values(f).reduce((s, n) => s + n, 0) };
}

function troopLossTotal(losses: Partial<Record<string, number>> | undefined): number {
  if (!losses) return 0;
  return Object.values(losses).reduce<number>((s, n) => s + Math.max(0, Math.floor(n ?? 0)), 0);
}

// ---------------------------------------------------------------------------
// The books — additive backfill, the battle-rewards grain.
// ---------------------------------------------------------------------------

export function ensureAfterActionFiled(st: GameState): Record<string, true> {
  const cur = st.afterActionFiled;
  if (!cur || typeof cur !== "object") st.afterActionFiled = {};
  return st.afterActionFiled as Record<string, true>;
}

export function ensureAfterActionReports(st: GameState): AfterActionReport[] {
  if (!Array.isArray(st.afterActionReports)) st.afterActionReports = [];
  return st.afterActionReports as AfterActionReport[];
}

// ---------------------------------------------------------------------------
// The filings — one per operation kind, from its own record.
// ---------------------------------------------------------------------------

function raidReport(raid: RaidParty, now: number): AfterActionReport {
  const glean = raid.purpose === "glean";
  const kind: AfterActionKind = glean ? "glean" : "raid";
  const outcome: AfterActionOutcome = glean
    ? raid.gleanReceipt?.pickedClean
      ? "picked-clean"
      : "worked"
    : raid.stoodDown
      ? "stood-down"
      : raid.won
        ? "won"
        : "lost";
  return {
    id: `aar-${kind}-${raid.id}`,
    kind,
    opId: raid.id,
    filedAt: now,
    worldId: raid.targetServerId,
    worldName: worldNameOf(raid.targetServerId),
    targetColonyId: raid.targetColonyId || undefined,
    targetLabel: raid.targetOwnerName || undefined,
    outcome,
    won: raid.won,
    members: [...(raid.memberNames ?? [])],
    shipCount: (raid.shipIds ?? []).length,
    attackerLosses: troopLossTotal(raid.attackerLosses),
    defenderLosses: Math.max(0, Math.floor(raid.defenderLosses ?? 0)),
    loot: lootFacts(raid.lootTaken),
    ...(glean && raid.gleanReceipt
      ? {
          glean: {
            takenTotal: raid.gleanReceipt.takenTotal,
            observedTotal: raid.gleanReceipt.observedTotal,
            leftBehind: raid.gleanReceipt.leftBehind,
            pickedClean: raid.gleanReceipt.pickedClean,
            shortfall: raid.gleanReceipt.shortfall,
          },
        }
      : {}),
  };
}

function rallyReport(state: GameState, rally: NonNullable<GameState["rallies"]>[string], now: number): AfterActionReport | null {
  const cw = rally.muster?.crossWorld;
  const worldId = cw?.worldId ?? WORLD_CONFIG.worldId;
  if (rally.muster) {
    return {
      id: `aar-rally-${rally.id}`,
      kind: "rally",
      opId: rally.id,
      filedAt: now,
      worldId,
      worldName: cw?.worldName ?? worldNameOf(worldId),
      targetColonyId: cw?.colonyId,
      targetLabel: rally.muster.targetPoint.label,
      outcome: "closed",
      rallyName: rally.name || undefined,
      endReason: rally.muster.endReason ?? "cancelled",
    };
  }
  if (rally.outcome) {
    // The outcome record stores only a victory boolean — a STANDOFF
    // (the battle's own result) must not file as a defeat, so the
    // linked battle's result words it when it stands (Nov 23 2026,
    // the chorus-report conviction: standoffs filed as "Lost").
    const linked = rally.battleId
      ? (state.battles ?? []).find((b) => b && b.id === rally.battleId)
      : undefined;
    const standoff = linked?.result?.outcome === "standoff";
    return {
      id: `aar-rally-${rally.id}`,
      kind: "rally",
      opId: rally.id,
      filedAt: now,
      worldId,
      worldName: worldNameOf(worldId),
      targetLabel: rally.target?.label,
      outcome: standoff ? "standoff" : rally.outcome.victory ? "won" : "lost",
      won: rally.outcome.victory,
      rallyName: rally.name || undefined,
      lootSupplies: Math.max(0, Math.floor(rally.outcome.lootSupplies ?? 0)),
      myLosses: Math.max(0, Math.floor(rally.outcome.losses?.[state.gameId ?? ""] ?? 0)),
    };
  }
  return null;
}

function battleReport(state: GameState, battle: NonNullable<GameState["battles"]>[number], now: number): AfterActionReport | null {
  const facts = battleEarnFacts(state, battle);
  if (!facts) return null;
  const mine = facts.mySide === "attacker" ? battle.casualties.attacker : battle.casualties.defender;
  const foe = facts.mySide === "attacker" ? battle.casualties.defender : battle.casualties.attacker;
  // The verdict is the battle's OWN result: a standoff files as a
  // standoff, never flattened into a loss (Nov 23 2026 — the filed
  // report of a Chorus standoff read "You attacked — Lost" while the
  // game's own log said both sides broke off).
  const standoff = battle.result?.outcome === "standoff";
  // Chorus facts: the grade the garrison stood at, and — on a win —
  // the relic dust the wreckage paid, derived from the same function
  // settleRelicBattles pays by (relics.ts), so report and Vault agree.
  const chorusGrade = facts.kind === "chorus-raid" && facts.grade != null ? facts.grade : undefined;
  const relicDust =
    facts.kind === "chorus-raid" && facts.won ? dustForChorusGrade(facts.grade ?? 1) : undefined;
  // A rally-pooled battle's loot is the rally outcome's split — this
  // colony's share of it is the loot that actually came home.
  let lootSupplies: number | undefined;
  if (battle.attacker.colonyId.startsWith("rally:") || battle.defender.colonyId.startsWith("rally:")) {
    const rallies = state.rallies ?? {};
    const rally = Object.values(rallies).find((r) => r && r.battleId === battle.id);
    const share = rally?.outcome?.shares?.[state.gameId ?? ""];
    if (typeof share === "number" && share > 0) lootSupplies = Math.floor(share);
  }
  return {
    id: `aar-battle-${battle.id}`,
    kind: "battle",
    opId: battle.id,
    filedAt: now,
    worldId: WORLD_CONFIG.worldId,
    worldName: WORLD_CONFIG.worldName,
    outcome: standoff ? "standoff" : "resolved",
    won: facts.won,
    zoneName: battle.zoneName || battle.zoneId,
    attackerName: battle.attacker.colonyName,
    defenderName: battle.defender.colonyName,
    mySide: facts.mySide,
    myCasualties: Math.max(0, Math.floor(mine ?? 0)),
    foeCasualties: Math.max(0, Math.floor(foe ?? 0)),
    arena: battle.arena ? true : undefined,
    ...(chorusGrade != null ? { chorusGrade } : {}),
    ...(relicDust ? { relicDust } : {}),
    ...(lootSupplies ? { lootSupplies } : {}),
  };
}

/** The colony-log line a filing speaks — the receipt that names
 *  the shelf, so a filed report is findable the moment it lands. */
export function afterActionLogLine(r: AfterActionReport): string {
  const what =
    r.kind === "glean"
      ? `gleaning report — ${r.targetLabel ?? "a husk"} on ${r.worldName}`
      : r.kind === "raid"
        ? `raid report — ${r.targetLabel ?? "a colony"} on ${r.worldName}`
        : r.kind === "rally"
          ? `rally report — ${r.rallyName ?? "a rally"} (${r.worldName})`
          : `battle report — ${r.zoneName ?? "a battle"}`;
  return `📋 After-action filed: ${what}. It stands in the World desk, under ${r.worldName}.`;
}

/**
 * THE FILING PASS — called from engine.advance() after
 * processBattleRewards. Returns the colony-log lines for the
 * reports filed this pass. Lazy and idempotent like every other
 * resolver: the stamp lands BEFORE the facts are read, so a
 * report can never file twice, and a filing that finds nothing to
 * say still consumes its stamp.
 */
export function processAfterActionReports(state: GameState, now: number): string[] {
  const filed = ensureAfterActionFiled(state);
  const book = ensureAfterActionReports(state);
  const lines: string[] = [];
  const file = (key: string, report: AfterActionReport | null) => {
    if (filed[key]) return;
    filed[key] = true;
    if (!report) return;
    book.push(report);
    lines.push(afterActionLogLine(report));
  };
  // SETTLE ISOLATION (Nov 23 2026): a report whose source record cannot
  // be reckoned (scarred fields) files nothing — file() still stamps the
  // key, exactly as for a null report — and never aborts the advance.
  const build = (make: () => AfterActionReport | null): AfterActionReport | null => {
    try {
      return make();
    } catch (err) {
      console.error(`[advance] after-action report failed to build; filing nothing for it:`, (err as Error)?.message || err);
      return null;
    }
  };

  for (const raid of state.worldMap?.raids ?? []) {
    if (!raid || typeof raid.id !== "string") continue;
    if (raid.status !== "done") continue;
    file(`raid:${raid.id}`, build(() => raidReport(raid, now)));
  }

  const rallies = state.rallies ?? {};
  for (const id of Object.keys(rallies)) {
    const rally = rallies[id];
    if (!rally) continue;
    // A muster rally files when its FIELD PHASE has ended: it
    // launched (launchedAt stands) and the close set it cancelled.
    // A legacy war rally files at "resolved", from its outcome.
    const musterDone = !!rally.muster && rally.launchedAt != null && rally.state === "cancelled";
    const legacyDone = !rally.muster && rally.state === "resolved" && !!rally.outcome;
    if (!musterDone && !legacyDone) continue;
    file(`rally:${rally.id}`, build(() => rallyReport(state, rally, now)));
  }

  for (const battle of state.battles ?? []) {
    if (!battle || battle.status !== "resolved" || !battle.result) continue;
    const key = `battle:${battle.id}`;
    const alreadyFiled = !!filed[key];
    file(key, build(() => battleReport(state, battle, now)));
    // BATTLE REPORTS LIVE IN THE MAIL (Nov 23 2026): a local battle
    // that files its after-action report also delivers the Bulge
    // face's structured report into the mailbox — built from the
    // battle's own filed ledger entry (state.battleReports) plus its
    // public maneuver intel. Filed exactly once, on the same stamp
    // as the after-action report; a missing ledger entry files no
    // mail rather than an invented one.
    if (!alreadyFiled) {
      try {
        const ledger = (state.battleReports ?? []).find((r) => r && r.battleId === battle.id);
        if (ledger) {
          const mine =
            ledger.attacker.colonyId === state.gameId
              ? "attacker"
              : ledger.defender.colonyId === state.gameId
                ? "defender"
                : undefined;
          const report = mailReportFromBattleReport(ledger, battle.maneuverIntel, mine);
          const verdict = ledger.winnerColonyName
            ? `${ledger.winnerColonyName} held the ground.`
            : `The battle at ${ledger.zoneName || ledger.zoneId} ended in a standoff.`;
          sendMail(state, {
            from: "system",
            subject: `⚔️ Battle report: ${ledger.zoneName || ledger.zoneId}`,
            body: `${verdict} Your losses and theirs, squad by squad, stand in the report below — the report is the solution to the next fight.`,
            category: "battle",
            sentAt: now,
            report,
          });
        }
      } catch (err) {
        console.error(`[advance] battle report mail failed to file:`, (err as Error)?.message || err);
      }
    }
  }

  return lines;
}

// ---------------------------------------------------------------------------
// The readers — the shelf's shape (report-archive's grain: newest
// first, grouped by world, stored files never mutated by a read).
// ---------------------------------------------------------------------------

function cleanReport(raw: unknown): AfterActionReport | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<AfterActionReport>;
  if (typeof r.id !== "string" || typeof r.opId !== "string") return null;
  if (r.kind !== "raid" && r.kind !== "glean" && r.kind !== "rally" && r.kind !== "battle") return null;
  if (typeof r.worldId !== "string" || typeof r.worldName !== "string") return null;
  if (!Number.isFinite(r.filedAt)) return null;
  return r as AfterActionReport;
}

/** Every filed report, newest filed first. */
export function afterActionReportsOf(state: GameState): AfterActionReport[] {
  const book = Array.isArray(state.afterActionReports) ? state.afterActionReports : [];
  return book
    .map(cleanReport)
    .filter((r): r is AfterActionReport => r !== null)
    .sort((a, b) => b.filedAt - a.filedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** One world's drawer in the after-action shelf. */
export interface AfterActionWorldGroup {
  worldId: string;
  worldName: string;
  reports: AfterActionReport[];
  latestAt: number;
}

/** The shelf's shape: one group per world the operations were
 *  about, groups ordered by their freshest filing. */
export function afterActionReportsByWorld(state: GameState): AfterActionWorldGroup[] {
  const byWorld = new Map<string, AfterActionReport[]>();
  for (const r of afterActionReportsOf(state)) {
    const list = byWorld.get(r.worldId);
    if (list) list.push(r);
    else byWorld.set(r.worldId, [r]);
  }
  return [...byWorld.entries()]
    .map(([worldId, reports]) => ({
      worldId,
      worldName: reports[0]?.worldName ?? worldId,
      reports,
      latestAt: reports[0]?.filedAt ?? 0,
    }))
    .sort((a, b) => b.latestAt - a.latestAt || (a.worldId < b.worldId ? -1 : a.worldId > b.worldId ? 1 : 0));
}

/** One filed report by its id, or null. */
export function afterActionReportById(state: GameState, reportId: string): AfterActionReport | null {
  return afterActionReportsOf(state).find((r) => r.id === reportId) ?? null;
}
