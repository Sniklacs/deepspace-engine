// report-doors.test.ts — THE REPORT DOORS' pins (owner, Nov 13
// 2026): each door on a probe report is judged by the same rules the
// verb itself enforces — the fly gate names a standing crossing, the
// raid door offers only colonies the raid verb would accept, the
// rally door knows the board needs an alliance — and the rally
// preset store carries a report's world to the board exactly once.
import { describe, expect, test } from "bun:test";
import { blankColony } from "./engine";
import { ensureWorldMap, colonyKey, type KnownColony } from "./worldmap";
import { reportFlyGate, reportRaidTargets, reportRallyRead } from "./report-doors";
import {
  clearRallyPreset,
  rallyPresetSnapshot,
  requestRallyPreset,
  resetRallyPreset,
  takeRallyEntry,
} from "./rally-entry";
import type { GameState } from "./types";

const T0 = 1_700_000_000_000;
const WORLD = "grays-world";

function baseState(): GameState {
  const st = blankColony(T0);
  st.gameId = "me-1";
  st.playerName = "Door Tester";
  ensureWorldMap(st, T0);
  return st;
}

function knownColony(serverId: string, id: string, over: Partial<KnownColony> = {}): KnownColony {
  return {
    id,
    serverId,
    ownerName: `Holder ${id}`,
    race: "grays",
    status: "active",
    lastScouted: T0,
    ...over,
  } as KnownColony;
}

function know(st: GameState, c: KnownColony): void {
  st.worldMap!.known[colonyKey(c.serverId, c.id)] = c;
}

describe("the fly door's gate", () => {
  test("open water: no crossing standing, the door may fly", () => {
    expect(reportFlyGate(baseState())).toBe("ok");
  });
  test("mid-crossing, the door names the crossing instead of flying", () => {
    const st = baseState();
    st.soloFlight = {
      kind: "out",
      fromWorldId: "draconians-world",
      toWorldId: WORLD,
      fromStand: { groundId: "bh-home", groundLabel: "Door Tester", x: 0, z: 0, yaw: 0 },
      departsAt: T0,
      arrivesAt: T0 + 120_000,
    } as GameState["soloFlight"];
    expect(reportFlyGate(st)).toBe("crossing");
  });
});

describe("the raid door's targets", () => {
  test("an active rival colony on the report's world is a target", () => {
    const st = baseState();
    know(st, knownColony(WORLD, "rival-1"));
    expect(reportRaidTargets(st, WORLD).map((c) => c.id)).toEqual(["rival-1"]);
  });

  test("other worlds' colonies never leak into this report's door", () => {
    const st = baseState();
    know(st, knownColony("ashtar-world", "far-1"));
    expect(reportRaidTargets(st, WORLD)).toEqual([]);
  });

  test("abandoned husks are gleaned, not raided — the door offers none", () => {
    const st = baseState();
    know(st, knownColony(WORLD, "husk-1", { status: "abandoned" }));
    expect(reportRaidTargets(st, WORLD)).toEqual([]);
  });

  test("my own sub colony on that world is never a target; a rival's is", () => {
    const st = baseState();
    know(st, knownColony(WORLD, "mine-sub", {
      status: "sub_colony",
      subClaim: { claimedBy: "me-1" } as KnownColony["subClaim"],
    }));
    know(st, knownColony(WORLD, "rival-sub", {
      status: "sub_colony",
      subClaim: { claimedBy: "someone-else" } as KnownColony["subClaim"],
    }));
    expect(reportRaidTargets(st, WORLD).map((c) => c.id)).toEqual(["rival-sub"]);
  });

  test("an aligned pact partner is never a target", () => {
    const st = baseState();
    know(st, knownColony(WORLD, "ally-1"));
    (st as unknown as { diplomacy: unknown }).diplomacy = {
      diplomatHeroId: "h1",
      stances: { [WORLD]: { "ally-1": { stance: "aligned", name: "Ally", setAt: T0 } } },
      lastChangeAt: T0,
    };
    expect(reportRaidTargets(st, WORLD)).toEqual([]);
  });
});

describe("the rally door's read", () => {
  test("no alliance, no board — the read says so", () => {
    const st = baseState();
    expect(reportRallyRead(st, WORLD).hasAlliance).toBe(false);
  });

  test("with an alliance, the board stands and the world's colonies are offered", () => {
    const st = baseState();
    know(st, knownColony(WORLD, "rival-1"));
    (st as unknown as { alliances: unknown }).alliances = {
      a1: {
        id: "a1",
        name: "Door Band",
        banner: "",
        motto: "",
        members: [{ colonyId: "me-1", colonyName: "Door Tester", role: "leader", joinedAt: T0 }],
        applications: [],
        invites: [],
        foundedAt: T0,
        founderId: "me-1",
        homeServerId: "draconians-world",
      },
    };
    const read = reportRallyRead(st, WORLD);
    expect(read.hasAlliance).toBe(true);
    expect(read.colonies.map((o) => o.optionId)).toEqual([`xw-colony:${WORLD}:rival-1`]);
  });

  test("colony options stay on the report's own world", () => {
    const st = baseState();
    know(st, knownColony("ashtar-world", "far-1"));
    expect(reportRallyRead(st, WORLD).colonies).toEqual([]);
  });
});

describe("the rally preset store", () => {
  test("a preset request also raises the board request (the tab switch)", () => {
    resetRallyPreset();
    takeRallyEntry();
    requestRallyPreset(WORLD);
    expect(rallyPresetSnapshot()?.worldId).toBe(WORLD);
    expect(takeRallyEntry()).not.toBeNull();
  });

  test("clearing takes the exact request only — a newer preset survives an older ack", () => {
    resetRallyPreset();
    requestRallyPreset(WORLD);
    const first = rallyPresetSnapshot()!;
    requestRallyPreset("ashtar-world");
    clearRallyPreset(first.worldId, first.seq);
    expect(rallyPresetSnapshot()?.worldId).toBe("ashtar-world");
    const second = rallyPresetSnapshot()!;
    clearRallyPreset(second.worldId, second.seq);
    expect(rallyPresetSnapshot()).toBeNull();
  });
});
