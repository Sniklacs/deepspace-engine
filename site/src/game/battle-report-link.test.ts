// battle-report-link.test.ts — the report ↔ battle design link's
// data ladder (owner, Nov 29 2026). The rule under test: the door
// opens the TRUEST trace that stands — a captured replay over the
// battle's record over the filed ledger — and never invents a fight
// when no trace stands. Tributes group by their own side stamp.
import { describe, expect, test } from "bun:test";
import {
  backKeyForOrigin,
  battleReadFromTraces,
  tributesBySide,
  type BattleReportOrigin,
} from "./battle-report-link";
import type { Battle, BattleReport, RelicTributeLine } from "./war/war-types";
import type { BattleReplay } from "./war/battle-replays";

const capture = (battleId: string): BattleReplay =>
  ({
    id: `replay-${battleId}`,
    battleId,
    name: "The fight at the ridge",
    attackerName: "A",
    defenderName: "D",
    victor: "attacker",
    startedAt: 1_000,
    endedAt: 61_000,
    durationS: 60,
    pvp: false,
    retention: "manual",
    squads: [],
    kills: { attacker: 3, defender: 5 },
    orders: [],
    keyMoments: [],
    frames: [],
    events: [],
  }) as BattleReplay;

const battle = (id: string): Battle => ({ id, status: "resolved" }) as Battle;

const tribute = (side: "attacker" | "defender", relicName: string): RelicTributeLine => ({
  side,
  relicId: `relic-${relicName}`,
  relicName,
  lever: "damage",
  amount: 12,
  unit: "power",
  line: `${relicName} bent the fight by 12 power.`,
});

const ledger = (battleId: string, tributes?: RelicTributeLine[]): BattleReport =>
  ({
    battleId,
    zoneId: "zone-1",
    zoneName: "The Ridge",
    startedAt: 1_000,
    endedAt: 61_000,
    durationMs: 60_000,
    outcome: "attacker_victory",
    attacker: { colonyId: "a", colonyName: "A", heroNames: [], weapons: [], troops: 40, fobStage: 0, power: 900, casualties: 5 },
    defender: { colonyId: "d", colonyName: "D", heroNames: [], weapons: [], troops: 40, fobStage: 0, power: 800, casualties: 9 },
    resolvedAt: 61_000,
    decisions: [],
    ...(tributes ? { tributes } : {}),
  }) as BattleReport;

describe("the read ladder — truest trace first, never a fake", () => {
  test("a captured replay outranks the record and the ledger, and all three ride", () => {
    const read = battleReadFromTraces("b1", {
      captures: [capture("b1")],
      battles: [battle("b1")],
      ledgers: [ledger("b1")],
    });
    expect(read?.capture?.battleId).toBe("b1");
    expect(read?.battle?.id).toBe("b1");
    expect(read?.ledger?.battleId).toBe("b1");
  });

  test("with no capture, the battle's own record carries the read", () => {
    const read = battleReadFromTraces("b2", {
      captures: [capture("someone-else")],
      battles: [battle("b2")],
      ledgers: [ledger("b2")],
    });
    expect(read?.capture).toBeNull();
    expect(read?.battle?.id).toBe("b2");
    expect(read?.ledger?.battleId).toBe("b2");
  });

  test("with only the ledger standing, the filed record is the read", () => {
    const read = battleReadFromTraces("b3", {
      captures: [],
      battles: [],
      ledgers: [ledger("b3")],
    });
    expect(read?.capture).toBeNull();
    expect(read?.battle).toBeNull();
    expect(read?.ledger?.battleId).toBe("b3");
  });

  test("a capture alone (record and ledger gone) still opens — the replay is real", () => {
    const read = battleReadFromTraces("b4", {
      captures: [capture("b4")],
      battles: undefined,
      ledgers: undefined,
    });
    expect(read?.capture?.battleId).toBe("b4");
    expect(read?.battle).toBeNull();
    expect(read?.ledger).toBeNull();
  });

  test("no trace at all reads null — the door stands gated, nothing is invented", () => {
    expect(
      battleReadFromTraces("ghost", { captures: [], battles: [battle("b1")], ledgers: [ledger("b1")] }),
    ).toBeNull();
    expect(battleReadFromTraces("ghost", { captures: [], battles: undefined, ledgers: undefined })).toBeNull();
  });
});

describe("tributes read against the fight — grouped by their own side", () => {
  test("attacker and defender tributes part by the line's side stamp, in order", () => {
    const report = ledger("b1", [
      tribute("attacker", "The Keen Sigil"),
      tribute("defender", "The Mending Lens"),
      tribute("attacker", "The Kindled Veil"),
    ]);
    const bySide = tributesBySide(report);
    expect(bySide.attacker.map((x) => x.relicName)).toEqual(["The Keen Sigil", "The Kindled Veil"]);
    expect(bySide.defender.map((x) => x.relicName)).toEqual(["The Mending Lens"]);
  });

  test("a filing with no tributes reads as two empty hands", () => {
    expect(tributesBySide(ledger("b1"))).toEqual({ attacker: [], defender: [] });
    expect(tributesBySide(null)).toEqual({ attacker: [], defender: [] });
    expect(tributesBySide(undefined)).toEqual({ attacker: [], defender: [] });
  });

  test("a tribute keeps its measured line whole — name, lever, amount, sentence", () => {
    const bySide = tributesBySide(ledger("b1", [tribute("defender", "The Mending Lens")]));
    const line = bySide.defender[0];
    expect(line.relicName).toBe("The Mending Lens");
    expect(line.lever).toBe("damage");
    expect(line.amount).toBe(12);
    expect(line.unit).toBe("power");
    expect(line.line).toContain("The Mending Lens");
  });
});

describe("the back path names the seat it returns to", () => {
  const origin = (surface: BattleReportOrigin["surface"]): BattleReportOrigin => ({ surface, battleId: "b1" });
  test("report surfaces name the report; the battle log names the log", () => {
    expect(backKeyForOrigin(origin("shelf"))).toBe("brbattle.backToReport");
    expect(backKeyForOrigin(origin("mail"))).toBe("brbattle.backToReport");
    expect(backKeyForOrigin(origin("battles-resolved"))).toBe("brbattle.backToReport");
    expect(backKeyForOrigin(origin("battles-log"))).toBe("brbattle.backToLog");
  });
});
