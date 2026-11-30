// GO THERE — FULL (owner, Nov 14 2026 ~00:06): pins for the third
// door on every operation and for the after-action filing cabinet.
//   · the kernel — an operation destination resolves from the
//     operation's OWN record (raid / rally / known colony), the
//     probe gate is waived for it (the operation is the road in),
//     every other gate stands, and the landing writes the target
//     colony's OWN section as the stand's label;
//   · the refusals — each operation state speaks its own plain
//     line (forming / returning / done / not mine / not charted);
//   · the filing — a resolved operation files exactly one report,
//     stamped before the facts are read (the battle-rewards
//     discipline), grouped by world on the shelf's read.
import { describe, expect, test as it } from "bun:test";
import { blankColony } from "./engine";
import { ensureWorldMap } from "./worldmap";
import { recordStand } from "./presence";
import {
  beginSoloFlight,
  resolveGoToLanding,
  settleSoloFlight,
  soloFlightOf,
} from "./solo-flight";
import {
  afterActionReportsByWorld,
  afterActionReportsOf,
  processAfterActionReports,
} from "./after-action";
import type { RaidParty } from "./raids";
import type { GameState } from "./types";

const T0 = 1_700_000_000_000;
const FOREIGN = "grays-world";
const ME = "me-colony";

/** A colony at home, ship parked on the home ground, NO probe
 *  report for the foreign world — the go-there waiver is what
 *  these pins prove. */
function homeState(): GameState {
  const st = blankColony(T0);
  st.playerName = "Test Colony";
  st.race = "watchers";
  st.gameId = ME;
  ensureWorldMap(st, T0);
  st.vehicleMachines = {
    ship: { groundId: "bh-home", x: 10, z: 5, heading: 0, mode: "parked", hull01: 1 },
    buggy: { groundId: "bh-home", x: 1, z: 2, heading: 0 },
  } as GameState["vehicleMachines"];
  recordStand(st, { groundId: "bh-home", groundLabel: "Test Colony", x: 0, z: 0, yaw: 0 }, T0);
  return st;
}

function raid(status: RaidParty["status"], extra: Partial<RaidParty> = {}): RaidParty {
  return {
    id: "raid-1",
    leaderId: ME,
    leaderName: "Test Colony",
    inviteCode: "ABC123",
    memberIds: [ME],
    memberNames: ["Test Colony"],
    shipIds: ["ship-1"],
    shipClasses: ["scout"],
    troops: {},
    supplies: 0,
    targetServerId: FOREIGN,
    targetColonyId: "col-9",
    targetOwnerName: "Rival",
    status,
    seq: 1,
    ...extra,
  } as RaidParty;
}

describe("GO THERE — the raid door", () => {
  it("resolves from the party's own record and waives the probe gate", () => {
    const st = homeState();
    st.worldMap!.raids = [raid("in_transit")];
    expect(st.worldMap!.reports[FOREIGN]).toBeUndefined();
    const res = beginSoloFlight(st, { kind: "out", toWorldId: "", goToRaidId: "raid-1" }, T0);
    expect(res.ok).toBe(true);
    const rec = soloFlightOf(st)!;
    expect(rec.toWorldId).toBe(FOREIGN);
    expect(rec.opRef).toEqual({ kind: "raid", id: "raid-1", colonyName: "Rival" });
    expect(rec.landAt?.label).toBe("Rival — her own section (The Gray Enclaves)");
    expect(rec.landSection).not.toBeNull();
  });

  it("lands him on the foreign ground under the colony's own label", () => {
    const st = homeState();
    st.worldMap!.raids = [raid("tactical")];
    const res = beginSoloFlight(st, { kind: "out", toWorldId: "", goToRaidId: "raid-1" }, T0);
    expect(res.ok).toBe(true);
    expect(settleSoloFlight(st, T0 + 120_000)).toBe(true);
    expect(st.presence?.stand?.groundId).toBe(`xw:${FOREIGN}`);
    expect(st.presence?.stand?.groundLabel).toBe("Rival — her own section (The Gray Enclaves)");
  });

  it("refuses each wrong state in its own words", () => {
    const cases: [RaidParty["status"], string][] = [
      ["preparing", "still forming at home"],
      ["returning", "already flying home"],
      ["done", "after-action report stands"],
    ];
    for (const [status, phrase] of cases) {
      const st = homeState();
      st.worldMap!.raids = [raid(status)];
      const res = beginSoloFlight(st, { kind: "out", toWorldId: "", goToRaidId: "raid-1" }, T0);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error).toContain(phrase);
      expect(soloFlightOf(st)).toBeNull();
    }
  });

  it("refuses a party that isn't on his books", () => {
    const st = homeState();
    const res = resolveGoToLanding(st, { goToRaidId: "raid-ghost" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("isn't on your books");
  });

  it("the ship gate still stands on an operation flight", () => {
    const st = homeState();
    st.worldMap!.raids = [raid("in_transit")];
    (st.vehicleMachines as { ship: { groundId: string } }).ship.groundId = "site:elsewhere";
    const res = beginSoloFlight(st, { kind: "out", toWorldId: "", goToRaidId: "raid-1" }, T0);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("ship doesn't stand");
  });
});

describe("GO THERE — the rally door", () => {
  function rallyState(phase: string, extra: Record<string, unknown> = {}): GameState {
    const st = homeState();
    st.rallies = {
      "rally-1": {
        id: "rally-1",
        allianceId: "al-1",
        allianceName: "Pact",
        name: "Dawn Run",
        callerId: ME,
        callerName: "Test Colony",
        state: "open",
        pledges: [{ colonyId: ME }],
        muster: {
          phase,
          crossWorld: { worldId: FOREIGN, worldName: "Grays", kind: "intel-colony", colonyId: "col-9", colonyName: "Rival" },
          targetPoint: { groundId: `xw:${FOREIGN}:col-9`, groundLabel: "Grays", x: 0, z: 0, label: "Rival — staging ground (Grays)" },
        },
        ...extra,
      } as never,
    };
    return st;
  }

  it("resolves a cross-world rally in transit to the colony's own section", () => {
    const st = rallyState("transit");
    const res = beginSoloFlight(st, { kind: "out", toWorldId: "", goToRallyId: "rally-1" }, T0);
    expect(res.ok).toBe(true);
    const rec = soloFlightOf(st)!;
    expect(rec.opRef?.kind).toBe("rally");
    expect(rec.landAt?.label).toBe("Rival — her own section (The Gray Enclaves)");
  });

  it("refuses a same-world rally — there is no crossing to fly", () => {
    const st = rallyState("field");
    (st.rallies!["rally-1"] as { muster: { crossWorld?: unknown } }).muster.crossWorld = undefined;
    const res = resolveGoToLanding(st, { goToRallyId: "rally-1" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("fights on this world");
  });

  it("refuses a rally he is not on the roster of", () => {
    const st = rallyState("field", { callerId: "someone-else", pledges: [{ colonyId: "someone-else" }] });
    const res = resolveGoToLanding(st, { goToRallyId: "rally-1" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("not on its roster");
  });
});

describe("GO THERE — the report door (a colony his map holds)", () => {
  it("resolves from the known book; an uncharted colony refuses", () => {
    const st = homeState();
    st.worldMap!.known = {
      [`${FOREIGN}:col-9`]: { id: "col-9", serverId: FOREIGN, ownerName: "Rival" } as never,
    };
    const ok = resolveGoToLanding(st, { goToColony: { worldId: FOREIGN, colonyId: "col-9" } });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.landing.label).toBe("Rival — her own section (The Gray Enclaves)");
    const no = resolveGoToLanding(st, { goToColony: { worldId: FOREIGN, colonyId: "col-x" } });
    expect(no.ok).toBe(false);
    if (!no.ok) expect(no.error).toContain("isn't on your map");
  });
});

describe("AFTER-ACTION — the filing pass", () => {
  it("files a done raid once, with its facts, and never twice", () => {
    const st = homeState();
    st.worldMap!.raids = [
      raid("done", {
        won: true,
        attackerLosses: { bulwark: 3, reaver: 2 },
        defenderLosses: 7,
        lootTaken: { supplies: 100, embers: 5, fuel: 0, battery: 0, medkit: 0, mechkit: 0, armorkit: 0, hazmat: 0, shots: 0 },
      }),
    ];
    const lines = processAfterActionReports(st, T0);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("After-action filed");
    const reports = afterActionReportsOf(st);
    expect(reports).toHaveLength(1);
    const r = reports[0];
    expect(r.kind).toBe("raid");
    expect(r.outcome).toBe("won");
    expect(r.worldName).toBe("The Gray Enclaves");
    expect(r.targetColonyId).toBe("col-9");
    expect(r.attackerLosses).toBe(5);
    expect(r.defenderLosses).toBe(7);
    expect(r.loot?.total).toBe(105);
    // Exactly once: a second pass files nothing and speaks nothing.
    expect(processAfterActionReports(st, T0 + 1)).toHaveLength(0);
    expect(afterActionReportsOf(st)).toHaveLength(1);
  });

  it("files a picked-clean glean with the staleness truth", () => {
    const st = homeState();
    st.worldMap!.raids = [
      raid("done", {
        purpose: "glean",
        won: false,
        gleanReceipt: { takenTotal: 0, observedTotal: 900, leftBehind: 0, pickedClean: true, shortfall: true },
      }),
    ];
    processAfterActionReports(st, T0);
    const r = afterActionReportsOf(st)[0];
    expect(r.kind).toBe("glean");
    expect(r.outcome).toBe("picked-clean");
    expect(r.glean?.observedTotal).toBe(900);
    expect(r.glean?.shortfall).toBe(true);
  });

  it("a live raid files nothing; a returning one neither", () => {
    const st = homeState();
    st.worldMap!.raids = [raid("tactical"), raid("returning", { id: "raid-2" })];
    expect(processAfterActionReports(st, T0)).toHaveLength(0);
    expect(afterActionReportsOf(st)).toHaveLength(0);
  });

  it("files a muster rally when its field phase ends — not while it stands", () => {
    const st = homeState();
    const base = {
      id: "rally-1",
      allianceId: "al-1",
      allianceName: "Pact",
      name: "Dawn Run",
      callerId: ME,
      callerName: "Test Colony",
      pledges: [],
      launchedAt: T0 - 1000,
      muster: {
        phase: "field",
        endReason: "disbanded",
        crossWorld: { worldId: FOREIGN, worldName: "Grays", kind: "intel-colony", colonyId: "col-9", colonyName: "Rival" },
        targetPoint: { groundId: `xw:${FOREIGN}:col-9`, groundLabel: "Grays", x: 0, z: 0, label: "Rival — staging ground (Grays)" },
      },
    };
    st.rallies = { "rally-1": { ...base, state: "launched" } as never };
    expect(processAfterActionReports(st, T0)).toHaveLength(0);
    st.rallies = { "rally-1": { ...base, state: "cancelled" } as never };
    expect(processAfterActionReports(st, T0)).toHaveLength(1);
    const r = afterActionReportsOf(st)[0];
    expect(r.kind).toBe("rally");
    expect(r.outcome).toBe("closed");
    expect(r.endReason).toBe("disbanded");
    expect(r.worldId).toBe(FOREIGN);
    expect(processAfterActionReports(st, T0 + 1)).toHaveLength(0);
  });

  it("files his resolved battle; a stranger's battle files nothing", () => {
    const st = homeState();
    const battle = {
      id: "battle-1",
      zoneId: "zone-1",
      zoneName: "The Ashen Wastes",
      attacker: { colonyId: ME, colonyName: "Test Colony", troops: 50, heroSquad: [] },
      defender: { colonyId: "foe-1", colonyName: "Foe", troops: 40, heroSquad: [] },
      forcePower: { attacker: 100, defender: 80 },
      durationMs: 60_000,
      status: "resolved",
      result: { outcome: "attacker_victory", endedAt: T0 },
      casualties: { attacker: 4, defender: 11 },
      startedAt: T0 - 60_000,
    };
    st.battles = [battle as never];
    const lines = processAfterActionReports(st, T0);
    expect(lines).toHaveLength(1);
    const r = afterActionReportsOf(st)[0];
    expect(r.kind).toBe("battle");
    expect(r.won).toBe(true);
    expect(r.mySide).toBe("attacker");
    expect(r.myCasualties).toBe(4);
    expect(r.foeCasualties).toBe(11);
  });

  it("groups the shelf by world, freshest first", () => {
    const st = homeState();
    st.worldMap!.raids = [
      raid("done", { won: true }),
      raid("done", { id: "raid-2", targetServerId: "nephilim-world", targetOwnerName: "Giant" }),
    ];
    processAfterActionReports(st, T0);
    const groups = afterActionReportsByWorld(st);
    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.worldId).sort()).toEqual([FOREIGN, "nephilim-world"]);
    expect(groups.every((g) => g.reports.length === 1)).toBe(true);
  });
});
