// Diplomacy on the glass (ground-model holderOf + the texture slots):
// a foreign holder splits into NEUTRAL / ALIGNED / ENEMY only when the
// caller hands in the stance resolver — every older caller reads the
// plain kinds exactly as before. Run: bun test src/game/ground/diplomacy-holders.test.ts
import { describe, expect, test } from "bun:test";
import { TEX, buildGroundScene, doorTexFor, holderOf } from "./ground-model";
import { bakeDoorTexture, bakePlatingTexture } from "./ground-art";
import type { Beachhead, Bunker, ControllerRef } from "../war/beachheads";

const VIEWER = "colony-me";

function bunker(partial: Partial<Bunker> & { id: string }): Bunker {
  return {
    sectorId: "sec-bh-t-0",
    x: 0.5,
    y: 0.5,
    depth: "mid",
    controller: null,
    garrison: null,
    conversion: null,
    ...partial,
  } as Bunker;
}

function heldBy(colonyId: string) {
  return {
    owner: { colonyId, colonyName: colonyId, worldId: "draconians-world" },
    parts: [{ type: "bulwark" as const, tier: 1 as const, count: 4 }],
    committedAt: 0,
  };
}

function beachhead(bunkers: Bunker[]): Beachhead {
  return {
    id: "bh-t",
    name: "Test Reach",
    worldId: "draconians-world",
    sectors: [{ id: "sec-bh-t-0", index: 0, label: "Sector I", bunkerIds: bunkers.map((b) => b.id) }],
    bunkers,
    columns: [],
    columnSeq: 0,
    createdAt: 0,
    lastAdvanceAt: 0,
  } as Beachhead;
}

const relationOf = (owner: ControllerRef) =>
  owner.colonyId === "col-pact" ? "aligned" as const
  : owner.colonyId === "col-war" ? "enemy" as const
  : "neutral" as const;

describe("holderOf — the colour-law split", () => {
  test("without a resolver, every foreign holder is the neutral other (the old truth)", () => {
    expect(holderOf(bunker({ id: "a", garrison: heldBy("col-pact") as never }), VIEWER)).toBe("other");
    expect(holderOf(bunker({ id: "b", garrison: heldBy("col-war") as never }), VIEWER)).toBe("other");
  });

  test("with the book, aligned paints aligned and war paints enemy", () => {
    expect(holderOf(bunker({ id: "a", garrison: heldBy("col-pact") as never }), VIEWER, relationOf)).toBe("aligned");
    expect(holderOf(bunker({ id: "b", garrison: heldBy("col-war") as never }), VIEWER, relationOf)).toBe("enemy");
    expect(holderOf(bunker({ id: "c", garrison: heldBy("col-x") as never }), VIEWER, relationOf)).toBe("other");
    // The plain kinds never move: mine, chorus, none.
    expect(holderOf(bunker({ id: "d", garrison: heldBy(VIEWER) as never }), VIEWER, relationOf)).toBe("mine");
    expect(holderOf(bunker({ id: "e", garrison: heldBy("chorus") as never }), VIEWER, relationOf)).toBe("chorus");
    expect(holderOf(bunker({ id: "f" }), VIEWER, relationOf)).toBe("none");
  });

  test("the scene itself carries the split onto the boxes", () => {
    const bh = beachhead([
      bunker({ id: "bk-1", x: 0.3, garrison: heldBy("col-pact") as never }),
      bunker({ id: "bk-2", x: 0.7, garrison: heldBy("col-war") as never }),
    ]);
    const scene = buildGroundScene(bh, VIEWER, relationOf);
    const byId = new Map(scene.boxes.filter((b) => b.kind === "bunker").map((b) => [b.bunkerId, b]));
    expect(byId.get("bk-1")?.holder).toBe("aligned");
    expect(byId.get("bk-1")?.tex).toBe(TEX.bunkerAligned);
    expect(byId.get("bk-2")?.holder).toBe("enemy");
    expect(byId.get("bk-2")?.tex).toBe(TEX.bunkerEnemy);
  });
});

describe("the diplomacy texture slots", () => {
  test("doorTexFor keeps the old four and maps the new faces", () => {
    expect(doorTexFor(TEX.bunkerMine)).toBe(TEX.doorMine);
    expect(doorTexFor(TEX.bunkerChorus)).toBe(TEX.doorChorus);
    expect(doorTexFor(TEX.bunkerOther)).toBe(TEX.doorOther);
    expect(doorTexFor(TEX.bunkerNone)).toBe(TEX.doorNone);
    expect(doorTexFor(TEX.bunkerAligned)).toBe(TEX.doorAligned);
    expect(doorTexFor(TEX.bunkerEnemy)).toBe(TEX.doorEnemy);
  });

  test("the aligned and enemy faces bake distinct from neutral", () => {
    const sig = (b: { data: Uint8ClampedArray }) => {
      let h = 0;
      for (let i = 0; i < b.data.length; i += 97) h = (h * 31 + b.data[i]) >>> 0;
      return h;
    };
    expect(sig(bakePlatingTexture("aligned"))).not.toBe(sig(bakePlatingTexture("other")));
    expect(sig(bakePlatingTexture("enemy"))).not.toBe(sig(bakePlatingTexture("other")));
    expect(sig(bakePlatingTexture("aligned"))).not.toBe(sig(bakePlatingTexture("enemy")));
    expect(sig(bakeDoorTexture("aligned"))).not.toBe(sig(bakeDoorTexture("other")));
  });
});
