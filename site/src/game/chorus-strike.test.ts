// CHORUS STRIKES — Stage 1 proof legs (brief §2, Stage 1, step 9).
//
// The legs run the module the way engine.advance runs it — Hook A
// (raise + land) → advanceBattles → resolveRosterCasualties → Hook B
// (settle) → after-action filing — over a real newGame state, so the
// journey proven here is the journey the live tick walks.

import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import {
  CHORUS_STRIKE_COOLDOWN_MS,
  CHORUS_STRIKE_GRADE,
  CHORUS_STRIKE_PRESSURE_MIN,
  CHORUS_STRIKE_WARNING_MS,
  advanceChorusStrikes,
  chorusStrikeByRaidId,
  ensureChorusStrikes,
  raiseChorusStrike,
  settleChorusStrikes,
  standingChorusStrike,
  strikePressure,
} from "./chorus-strike";
import { checkRaidAlarm, setSatelliteStage, sweepRaidAlarms, colonyNodeId } from "./satellites";
import { advanceBattles } from "./war/battle-engine";
import { resolveRosterCasualties } from "./war/roster-commit";
import { addCohort, availableWeight, emptyTroopHome, rosterCount } from "./war/troops";
import { processAfterActionReports } from "./after-action";
import { battleEarnFacts } from "./hero-earn";
import { dustForChorusGrade, ensureRelics, settleRelicBattles } from "./relics";
import { createAlliance, allianceOf } from "./war/alliances";
import { createRally, pledgeToRally, advanceRallies } from "./war/rallies";
import type { GameState } from "./types";

const T0 = 1_800_000_000_000;
const MIN = 60_000;

/** A founded colony with a real garrison and Chorus pressure standing
 *  at `pressure` (split across the two gauges). */
function colony(pressure = 130, garrison = 300): GameState {
  const s = newGame("Strike Vet", "watchers", T0 - 30 * 24 * 3600_000);
  if (!s.troops) s.troops = { home: emptyTroopHome(T0), bands: [], history: [] };
  s.gameId = "colony-strike-test";
  s.chorusAttention = Math.min(100, pressure);
  s.corruption = Math.max(0, pressure - s.chorusAttention);
  if (garrison > 0) addCohort(s.troops!.home.roster, "bulwark", garrison, T0 - 1000);
  s.resources.supplies = 10_000;
  s.resources.embers = 400;
  return s;
}

/** The advance-order pass sequence for a tick at `now`. */
function tick(s: GameState, now: number): void {
  advanceChorusStrikes(s, now);
  sweepRaidAlarms(s, now);
  advanceBattles(s, now);
  resolveRosterCasualties(s);
  settleChorusStrikes(s, now);
  advanceRallies(s, now);
}

describe("the trigger — weakness, read off the real gauges", () => {
  test("a healthy, cleansed-pressure colony draws NO strike", () => {
    const s = colony(0);
    expect(raiseChorusStrike(s, T0)).toBeNull();
    expect(ensureChorusStrikes(s)).toHaveLength(0);
    expect(s.worldMap?.incomingRaids ?? []).toHaveLength(0);
  });

  test("pressure just under the line files nothing; at the line, one strike", () => {
    const under = colony(CHORUS_STRIKE_PRESSURE_MIN - 1);
    expect(strikePressure(under, T0).pressure).toBe(CHORUS_STRIKE_PRESSURE_MIN - 1);
    expect(raiseChorusStrike(under, T0)).toBeNull();
    const at = colony(CHORUS_STRIKE_PRESSURE_MIN);
    const strike = raiseChorusStrike(at, T0);
    expect(strike).not.toBeNull();
    expect(strike!.grade).toBe(CHORUS_STRIKE_GRADE);
    expect(strike!.status).toBe("inbound");
    expect(strike!.landsAt - strike!.filedAt).toBe(CHORUS_STRIKE_WARNING_MS);
    // Exactly one stands: a second raise while it stands files nothing.
    expect(raiseChorusStrike(at, T0 + MIN)).toBeNull();
    expect(ensureChorusStrikes(at)).toHaveLength(1);
  });

  test("the force snapshots at filing from a real grade-3 site — the alarm's count is the force that lands", () => {
    const s = colony();
    const strike = raiseChorusStrike(s, T0)!;
    // The absolute ladder, G3 (chorus-sites.ts pinned table).
    expect(strike.force.troops).toBe(100);
    expect(strike.force.fobStage).toBe(2);
    expect(strike.force.side).toBe("attacker");
    expect(strike.force.colonyId).toBe(`chorus-site-${strike.originZoneId}`);
    const alert = (s.worldMap?.incomingRaids ?? []).find((r) => r.raidId === strike.raidId);
    expect(!!alert).toBe(true);
    expect(alert!.troopCount).toBe(strike.force.troops);
    expect(alert!.shipCount).toBe(0);
    expect(alert!.shipClasses).toEqual([]);
    expect(alert!.attackerNames).toEqual(["The Chorus"]);
  });

  test("a recent loss feeds the bleed bonus; pressure is gauges, not dice", () => {
    const s = colony(100); // gauges alone: 100 < 120
    expect(raiseChorusStrike(s, T0)).toBeNull();
    // A battle this colony lost an hour ago (defender side).
    s.battles = [
      {
        id: "bat-old-loss",
        zoneId: "outer-ruins",
        zoneName: "Outer Ruins",
        attacker: { side: "attacker", colonyId: "someone-else", colonyName: "Raiders", heroSquad: [], weapons: [], troops: 10, fobStage: 0 },
        defender: { side: "defender", colonyId: s.gameId, colonyName: "Strike Vet", heroSquad: [], weapons: [], troops: 10, fobStage: 0 },
        forcePower: { attacker: 10, defender: 5 },
        durationMs: MIN,
        startedAt: T0 - 2 * 3600_000,
        status: "resolved",
        result: { outcome: "attacker_victory", endedAt: T0 - 3600_000 },
        bloodless: false,
        casualties: { attacker: 1, defender: 5 },
        windows: [],
        decisions: [],
        aidCalls: [],
        internal: { committedAt: T0 - 2 * 3600_000 },
      } as never,
    ];
    const p = strikePressure(s, T0);
    expect(p.bleed).toBe(true);
    expect(p.pressure).toBe(130);
    expect(raiseChorusStrike(s, T0)).not.toBeNull();
  });

  test("the cooldown holds after a strike settles — pressure standing is not a farm", () => {
    const s = colony();
    const strike = raiseChorusStrike(s, T0)!;
    // Land + resolve + settle it.
    tick(s, strike.landsAt + 1);
    const battle = s.battles.find((b) => b.id === strike.battleId)!;
    tick(s, battle.startedAt + battle.durationMs + 1);
    expect(chorusStrikeByRaidId(s, strike.raidId)!.status).toBe("settled");
    // Pressure still stands (filing never spent it) — but the cooldown rules.
    expect(strikePressure(s, T0).pressure >= CHORUS_STRIKE_PRESSURE_MIN).toBe(true);
    expect(raiseChorusStrike(s, strike.landsAt + 1000)).toBeNull();
    expect(raiseChorusStrike(s, strike.landsAt + CHORUS_STRIKE_COOLDOWN_MS + 1)).not.toBeNull();
  });
});

describe("the warning — the satellite klaxon, stage-gated, never bypassed", () => {
  test("stage 0 (blind): the strike files, NO alarm fires, and it still lands", () => {
    const s = colony();
    const node = colonyNodeId(s);
    setSatelliteStage(s, node, 0);
    const strike = raiseChorusStrike(s, T0)!;
    expect(sweepRaidAlarms(s, T0 + MIN)).toBeNull();
    expect(s.raidAlarm ?? null).toBeNull();
    tick(s, strike.landsAt + 1);
    expect(s.battles.some((b) => b.id === strike.battleId)).toBe(true);
  });

  test("stage 1: presence only — no identity, no counts leak", () => {
    const s = colony();
    setSatelliteStage(s, colonyNodeId(s), 1);
    const strike = raiseChorusStrike(s, T0)!;
    const alarm = checkRaidAlarm(s, (s.worldMap!.incomingRaids ?? []).find((r) => r.raidId === strike.raidId)!, T0 + MIN);
    expect(alarm).not.toBeNull();
    expect(alarm!.intel).toBe("presence");
    expect(alarm!.attackerNames).toBeUndefined();
    expect(alarm!.troopCount).toBeUndefined();
  });

  test("stage 2: identity, no troop count. stage 3: full count, equal to the force that lands", () => {
    const s2 = colony();
    setSatelliteStage(s2, colonyNodeId(s2), 2);
    const st2 = raiseChorusStrike(s2, T0)!;
    const a2 = checkRaidAlarm(s2, (s2.worldMap!.incomingRaids ?? []).find((r) => r.raidId === st2.raidId)!, T0 + MIN);
    expect(a2!.intel).toBe("identity");
    expect(a2!.attackerNames).toEqual(["The Chorus"]);
    expect(a2!.troopCount).toBeUndefined();

    const s3 = colony();
    setSatelliteStage(s3, colonyNodeId(s3), 3);
    const st3 = raiseChorusStrike(s3, T0)!;
    const a3 = checkRaidAlarm(s3, (s3.worldMap!.incomingRaids ?? []).find((r) => r.raidId === st3.raidId)!, T0 + MIN);
    expect(a3!.intel).toBe("full");
    expect(a3!.troopCount).toBe(st3.force.troops);
  });
});

describe("touchdown — the garrison stands, casualties bill the real roster once", () => {
  test("the battle stands on the real garrison; billing bites once and locks release", () => {
    const s = colony(130, 300);
    const before = rosterCount(s.troops!.home.roster);
    const strike = raiseChorusStrike(s, T0)!;
    tick(s, strike.landsAt + 1);
    const battle = s.battles.find((b) => b.id === strike.battleId)!;
    expect(!!battle).toBe(true);
    expect(battle.attacker.colonyId).toBe(strike.force.colonyId);
    expect(battle.defender.colonyId).toBe(s.gameId);
    expect(battle.defender.troops).toBe(300); // the whole standing garrison (bulwark weight 1)
    expect(battle.startedAt).toBe(strike.landsAt);
    // While it fights, the garrison's weight is committed away.
    expect(availableWeight(s.troops!.home.roster)).toBe(0);
    // Resolve it and run the billing order.
    tick(s, battle.startedAt + battle.durationMs + 1);
    const after = rosterCount(s.troops!.home.roster);
    expect(after).toBeLessThan(before);
    expect(after).toBe(before - battle.casualties.defender);
    // Survivors' locks released: everything left is available again.
    expect(availableWeight(s.troops!.home.roster)).toBe(after);
    // Billing is exactly-once: another full pass changes nothing.
    tick(s, battle.startedAt + battle.durationMs + 5000);
    expect(rosterCount(s.troops!.home.roster)).toBe(after);
  });

  test("the report classifies as a Chorus fight, defender side, true grade", () => {
    const s = colony();
    const strike = raiseChorusStrike(s, T0)!;
    tick(s, strike.landsAt + 1);
    const battle = s.battles.find((b) => b.id === strike.battleId)!;
    tick(s, battle.startedAt + battle.durationMs + 1);
    const facts = battleEarnFacts(s, battle);
    expect(facts).not.toBeNull();
    expect(facts!.kind).toBe("chorus-raid");
    expect(facts!.mySide).toBe("defender");
    expect(facts!.grade).toBe(CHORUS_STRIKE_GRADE);
  });
});

describe("settlement — stakes exactly once, read off the strike record", () => {
  test("a Chorus win draws capped cargo loot once, and the mail names it", () => {
    const s = colony(130, 50); // a thin garrison — the G3 force breaks through
    const supplies0 = s.resources.supplies;
    const embers0 = s.resources.embers;
    const strike = raiseChorusStrike(s, T0)!;
    tick(s, strike.landsAt + 1);
    const battle = s.battles.find((b) => b.id === strike.battleId)!;
    expect(battle.forcePower.attacker).toBeGreaterThan(battle.forcePower.defender);
    tick(s, battle.startedAt + battle.durationMs + 1);
    const settled = chorusStrikeByRaidId(s, strike.raidId)!;
    expect(settled.status).toBe("settled");
    expect(battle.result!.outcome).toBe("attacker_victory");
    expect(s.resources.supplies).toBe(supplies0 - Math.floor(supplies0 * 0.25));
    expect(s.resources.embers).toBe(embers0 - Math.floor(embers0 * 0.25));
    expect(settled.lootTaken!.supplies).toBe(Math.floor(supplies0 * 0.25));
    const lootMail = (s.mailbox ?? []).filter((m) => m.subject.includes("broke through"));
    expect(lootMail).toHaveLength(1);
    // Exactly once: further ticks take nothing more.
    tick(s, battle.startedAt + battle.durationMs + 9999);
    expect(s.resources.supplies).toBe(supplies0 - Math.floor(supplies0 * 0.25));
    expect((s.mailbox ?? []).filter((m) => m.subject.includes("broke through"))).toHaveLength(1);
  });

  test("a held defense pays dust by the strike's grade — and the relic path never pays it twice", () => {
    const s = colony();
    const strike = raiseChorusStrike(s, T0)!;
    tick(s, strike.landsAt + 1);
    const battle = s.battles.find((b) => b.id === strike.battleId)!;
    // Hand the defense its win at the battle record (the settle's seam
    // begins at a resolved battle; the strength-out legs above prove
    // how battles get there).
    battle.status = "resolved";
    battle.result = { outcome: "defender_victory", endedAt: battle.startedAt + battle.durationMs, winnerColonyId: s.gameId };
    const dust0 = ensureRelics(s).dust;
    settleChorusStrikes(s, battle.startedAt + battle.durationMs + 1);
    expect(ensureRelics(s).dust).toBe(dust0 + dustForChorusGrade(CHORUS_STRIKE_GRADE));
    // The zone-priced spoils path stands down for strike battles.
    settleRelicBattles(s, battle.startedAt + battle.durationMs + 2);
    expect(ensureRelics(s).dust).toBe(dust0 + dustForChorusGrade(CHORUS_STRIKE_GRADE));
  });
});

describe("RESPOND — the defense rally joins the ONE strike battle", () => {
  test("no phantom battle: pledges stamp as defender segments; the rally resolves defender-side", () => {
    const s = colony(130, 300);
    const me = { id: s.gameId!, name: "Strike Vet" };
    const a = createAlliance(s, me, { name: "Gate Watch" }, T0 - 1000);
    expect(a.ok).toBe(true);
    const aid = allianceOf(s, me.id)!.id;
    const strike = raiseChorusStrike(s, T0)!;
    // The klaxon's RESPOND door, verbatim shape (play.tsx): a
    // defense-point rally keyed by the raid id, launching at landsAt.
    const rallyRes = createRally(
      s,
      me,
      aid,
      {
        name: "Defense of the gates",
        target: { kind: "defense-point", label: "Home", zoneId: strike.raidId },
        launchAt: strike.landsAt,
      },
      T0 + MIN,
    );
    expect(rallyRes.ok).toBe(true);
    const rally = rallyRes.ok ? rallyRes.value : null;
    const pledge = pledgeToRally(s, rally!.id, me, 100, [], T0 + MIN);
    expect(pledge.ok).toBe(true);
    const battlesBefore = s.battles.length;
    // The rally's launch moment passes inside the tick order: the
    // pooled auto-launch must NOT fire (no phantom second battle).
    tick(s, strike.landsAt + 1);
    const strikeBattles = s.battles.filter((b) => b.id === strike.battleId);
    expect(strikeBattles).toHaveLength(1);
    expect(s.battles.length).toBe(battlesBefore + 1);
    const battle = strikeBattles[0];
    // The pledge fights IN this battle: defender = garrison remainder
    // (200 unpledged) + the pledge's 100.
    expect(battle.defender.troops).toBe(300);
    const segs = battle.internal.rosterCommits?.defender ?? [];
    expect(segs.some((x) => x.kind === "initial" && x.weight === 200)).toBe(true);
    expect(segs.some((x) => x.kind === "rally" && x.weight === 100 && x.colonyId === me.id)).toBe(true);
    // Resolve + settle: the rally resolves defender-side, once.
    tick(s, battle.startedAt + battle.durationMs + 1);
    const r = s.rallies![rally!.id];
    expect(r.state).toBe("resolved");
    expect(!!r.outcome).toBe(true);
    expect(r.outcome!.victory).toBe(battle.result!.outcome === "defender_victory");
    expect(s.battles.length).toBe(battlesBefore + 1); // still exactly one battle, ever
  });

  test("a solo colony with no alliance defends on its garrison alone", () => {
    const s = colony(130, 120);
    const strike = raiseChorusStrike(s, T0)!;
    tick(s, strike.landsAt + 1);
    const battle = s.battles.find((b) => b.id === strike.battleId)!;
    expect(battle.defender.troops).toBe(120);
    tick(s, battle.startedAt + battle.durationMs + 1);
    expect(chorusStrikeByRaidId(s, strike.raidId)!.status).toBe("settled");
  });
});

describe("the long while-away tick + the scar law", () => {
  test("one tick from before filing to after resolution: one battle, one settlement, one report, one mail", () => {
    const s = colony(130, 80);
    setSatelliteStage(s, colonyNodeId(s), 0); // blind the whole way
    const t1 = T0 + CHORUS_STRIKE_WARNING_MS + 6 * 3600_000; // hours past everything
    // First tick files (filedAt = T0 is in the past relative to t1's
    // advance — the strike is raised at the tick's own now, so walk
    // the two ticks the world would have taken).
    tick(s, T0);
    expect(standingChorusStrike(s)).not.toBeNull();
    tick(s, t1);
    const book = ensureChorusStrikes(s);
    expect(book).toHaveLength(1);
    expect(book[0].status).toBe("settled");
    expect(s.battles.filter((b) => b.id === book[0].battleId)).toHaveLength(1);
    // After-action filing runs after settlement in the real advance;
    // the tick helper stops at settlement, so file explicitly here.
    processAfterActionReports(s, t1);
    const aar = (s.afterActionReports ?? []).filter((r) => r.opId === book[0].battleId);
    expect(aar).toHaveLength(1);
    const battleMails = (s.mailbox ?? []).filter((m) => m.category === "battle" && (m as { report?: unknown }).report);
    expect(battleMails.length >= 1).toBe(true);
  });

  test("a scarred strike record files nothing, launches nothing, and never breaks the read", () => {
    const s = colony();
    (s as { chorusStrikes?: unknown }).chorusStrikes = [
      { id: 42, raidId: null, status: "inbound" },
      "garbage",
      { id: "strike-x", raidId: "chorus-strike-x", filedAt: T0, landsAt: T0 + 1000, grade: 3, originZoneId: "shattered-academies", nodeId: "rim-1", force: { colonyId: "not-chorus", troops: 5 }, status: "inbound" },
    ];
    expect(() => advanceChorusStrikes(s, T0 + 2000)).not.toThrow();
    expect(ensureChorusStrikes(s).filter((x) => x.id === "strike-x")).toHaveLength(0);
    expect(s.battles).toHaveLength(0);
  });
});
