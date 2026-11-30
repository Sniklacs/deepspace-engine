// CROSSINGS — pins for the ONE shared read (owner, Nov 13 2026):
// a crossing in progress must be derivable from state alone, for
// every kind that flies — solo, raid out, raid home, rally jump —
// with the ruled legs where legs are ruled and none invented where
// they are not.
import { describe, expect, test as it } from "bun:test";
import { blankColony } from "./engine";
import { ensureWorldMap } from "./worldmap";
import { crossingsOf } from "./crossings";
import { WORLD_CONFIG } from "./world-config";
import { planetDefById } from "./system-view";
import type { GameState } from "./types";
import type { RaidParty } from "./raids";
import type { Rally } from "./war/rallies";

const T0 = 1_700_000_000_000;
const FOREIGN = "grays-world";
const FOREIGN_NAME = planetDefById(FOREIGN, WORLD_CONFIG.worldId)!.name;

function base(): GameState {
  const st = blankColony(T0);
  st.gameId = "me-colony";
  st.playerName = "Test Colony";
  st.race = "watchers";
  ensureWorldMap(st, T0);
  return st;
}

function soloRecord(st: GameState, departsAt: number): void {
  st.soloFlight = {
    kind: "out",
    fromWorldId: WORLD_CONFIG.worldId,
    fromWorldName: WORLD_CONFIG.worldName,
    toWorldId: FOREIGN,
    toWorldName: FOREIGN_NAME,
    fromStand: { groundId: "bh-home", groundLabel: "Test Colony", x: 0, z: 0, yaw: 0 },
    departsAt,
    arrivesAt: departsAt + 120_000,
  };
}

function raid(partial: Partial<RaidParty>): RaidParty {
  return {
    id: "raid-1",
    leaderId: "me",
    leaderName: "Test Colony",
    inviteCode: "ABC123",
    memberIds: ["me"],
    memberNames: ["Test Colony"],
    shipIds: [],
    shipClasses: [],
    troops: {},
    supplies: 0,
    targetServerId: FOREIGN,
    targetColonyId: "c-9",
    targetOwnerName: "Malice",
    status: "preparing",
    ...partial,
  } as RaidParty;
}

describe("crossingsOf — the shared read", () => {
  it("is empty when nothing flies", () => {
    expect(crossingsOf(base(), T0)).toEqual([]);
  });

  it("reads the solo crossing with its ruled legs", () => {
    const st = base();
    soloRecord(st, T0);
    const out = crossingsOf(st, T0 + 30_000);
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe("solo");
    expect(out[0].toWorldId).toBe(FOREIGN);
    expect(out[0].toName).toBe(FOREIGN_NAME);
    expect(out[0].leg).toBe("out");
    expect(out[0].msLeft).toBe(90_000);
    expect(out[0].progress).toBeCloseTo(0.25);
    const inbound = crossingsOf(st, T0 + 90_000);
    expect(inbound[0].leg).toBe("in");
    expect(inbound[0].msLeft).toBe(30_000);
  });

  it("reads a raid out (no leg invented for the flat 5:00)", () => {
    const st = base();
    st.worldMap!.raids = [
      raid({ status: "in_transit", departedAt: T0, landsAt: T0 + 300_000 }),
    ];
    const out = crossingsOf(st, T0 + 60_000);
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe("raid-out");
    expect(out[0].raidId).toBe("raid-1");
    expect(out[0].toWorldId).toBe(FOREIGN);
    expect(out[0].targetLabel).toBe("Malice");
    expect(out[0].leg).toBeNull();
    expect(out[0].msLeft).toBe(240_000);
  });

  it("reads a raid home — departure derived from the arrival stamp", () => {
    const st = base();
    st.worldMap!.raids = [raid({ status: "returning", returnedAt: T0 + 300_000 })];
    const out = crossingsOf(st, T0 + 120_000);
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe("raid-back");
    expect(out[0].departsAt).toBe(T0);
    expect(out[0].toWorldId).toBe(WORLD_CONFIG.worldId);
    expect(out[0].msLeft).toBe(180_000);
    expect(out[0].progress).toBeCloseTo(0.4);
  });

  it("skips raids without honest stamps", () => {
    const st = base();
    st.worldMap!.raids = [raid({ status: "in_transit" })];
    expect(crossingsOf(st, T0)).toEqual([]);
  });

  it("reads my rally's transit; another alliance's rally is not mine", () => {
    const st = base();
    const mk = (id: string, callerId: string): Rally =>
      ({
        id,
        callerId,
        name: `Rally ${id}`,
        state: "open",
        pledges: [],
        muster: {
          phase: "transit",
          touchdownAt: T0 + 120_000,
          crossWorld: { worldId: FOREIGN, worldName: FOREIGN_NAME, kind: "blind" },
        },
      }) as unknown as Rally;
    st.rallies = {
      mine: mk("mine", st.gameId!),
      theirs: mk("theirs", "someone-else"),
    };
    const out = crossingsOf(st, T0 + 30_000);
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe("rally");
    expect(out[0].rallyId).toBe("mine");
    expect(out[0].departsAt).toBe(T0);
    expect(out[0].leg).toBe("out");
    expect(out[0].msLeft).toBe(90_000);
  });

  it("reads a rally I joined as a pledge, not only ones I called", () => {
    const st = base();
    st.rallies = {
      joined: {
        id: "joined",
        callerId: "someone-else",
        name: "Joined",
        state: "open",
        pledges: [{ colonyId: st.gameId }],
        muster: {
          phase: "transit",
          touchdownAt: T0 + 120_000,
          crossWorld: { worldId: FOREIGN, worldName: FOREIGN_NAME, kind: "blind" },
        },
      } as unknown as Rally,
    };
    const out = crossingsOf(st, T0);
    expect(out).toHaveLength(1);
    expect(out[0].rallyId).toBe("joined");
  });

  it("sorts by touchdown, soonest first", () => {
    const st = base();
    soloRecord(st, T0); // lands T0+120s
    st.worldMap!.raids = [
      raid({ status: "in_transit", departedAt: T0, landsAt: T0 + 300_000 }),
    ];
    const out = crossingsOf(st, T0);
    expect(out.map((c) => c.kind)).toEqual(["solo", "raid-out"]);
  });
});
