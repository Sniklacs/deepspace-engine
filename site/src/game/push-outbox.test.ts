// PUSH OUTBOX — the composition + queue discipline legs.
//
// The composers are the disclosure law in code: a warning is built
// from the fired RaidAlarm and nothing else, so these legs pin the
// exact copy each satellite stage earns — and what must NEVER appear
// (the grade, the origin site) at any stage.
//
// NOTE: this repo's bun `Matchers` type stubs only declare a subset —
// these tests use only toBe / toEqual / toHaveLength / toContain is
// NOT among them; string checks go through .includes(...) === true.
//
// Run: bun test src/game/push-outbox.test.ts
import { describe, expect, test } from "bun:test";
import {
  drainPendingPushes,
  ensurePendingPushes,
  etaText,
  queuePush,
  strikeLandedPush,
  strikeSettledPush,
  strikeWarningPush,
  type PendingPush,
} from "./push-outbox";
import type { RaidAlarm } from "./raid-protocol";
import type { GameState } from "./types";

const T0 = 1_800_000_000_000;
const MIN = 60_000;

function alarm(intel: RaidAlarm["intel"], extra: Partial<RaidAlarm> = {}): RaidAlarm {
  return {
    raidId: "chorus-strike-123",
    nodeId: "rim-1",
    nodeName: "Kestrel Rim",
    intel,
    targetColonyId: "colony-1",
    targetOwnerName: "Strike Vet",
    landsAt: T0 + 30 * MIN,
    launchedAt: T0,
    triggeredAt: T0 + MIN,
    ...extra,
  };
}

describe("strikeWarningPush — the klaxon's disclosure, stage for stage", () => {
  test("stage 1 (presence): signature + node + ETA and NOTHING else", () => {
    const p = strikeWarningPush(alarm("presence"));
    expect(p.kind).toBe("strike-warning");
    expect(p.title).toBe("Unidentified signature");
    expect(p.body.includes("Kestrel Rim")).toBe(true);
    expect(p.body.includes("~29 min")).toBe(true);
    // No identity, no counts, no grade, no origin — the stage-1 row
    // of the audit's table, enforced as string absence.
    expect(p.body.includes("Chorus")).toBe(false);
    expect(p.title.includes("Chorus")).toBe(false);
    expect(p.body.includes("troop")).toBe(false);
    expect(p.body.includes("G3")).toBe(false);
    expect(p.body.includes("grade")).toBe(false);
    expect(p.tag).toBe("strike-warning:chorus-strike-123");
    expect(p.landsAt).toBe(T0 + 30 * MIN);
  });

  test("stage 2 (identity): + The Chorus, still no count, no grade", () => {
    const p = strikeWarningPush(alarm("identity", { attackerWorldName: "The Chorus", attackerNames: ["The Chorus"] }));
    expect(p.title).toBe("The Chorus");
    expect(p.body.includes("Kestrel Rim")).toBe(true);
    expect(p.body.includes("troop")).toBe(false);
    expect(p.body.includes("G3")).toBe(false);
  });

  test("stage 3 (full): + the troop count — the force that lands", () => {
    const p = strikeWarningPush(alarm("full", { attackerWorldName: "The Chorus", troopCount: 100, shipCount: 0 }));
    expect(p.title).toBe("The Chorus");
    expect(p.body.includes("~100 troops")).toBe(true);
    expect(p.body.includes("Kestrel Rim")).toBe(true);
    expect(p.body.includes("G3")).toBe(false);
  });

  test("the origin site is never named at any stage", () => {
    // The RaidAlarm carries no origin field at all — this leg pins
    // that the composer cannot invent one: with every field the type
    // allows populated, no zone name leaks into the copy.
    const p = strikeWarningPush(
      alarm("full", { attackerWorldName: "The Chorus", attackerNames: ["The Chorus"], troopCount: 100 }),
    );
    expect(p.body.includes("Shattered")).toBe(false);
    expect(p.title.includes("Shattered")).toBe(false);
  });
});

describe("strikeLandedPush — the event, to everybody, no gate", () => {
  test("the landing fact + the node's name and NOTHING else", () => {
    const p = strikeLandedPush("strike-1", "Kestrel Rim", T0);
    expect(p.kind).toBe("strike-landed");
    expect(p.title).toBe("The Chorus has come");
    expect(p.body).toBe("Kestrel Rim — the strike has landed. The garrison stands.");
    expect(p.tag).toBe("strike-landed-strike-1");
    // An event, not intel: no count, no grade, no origin, no ETA in
    // the body — and no landsAt, so the flusher's past-due rule
    // (warnings only) can never kill it.
    expect(p.body.includes("troop")).toBe(false);
    expect(p.body.includes("G3")).toBe(false);
    expect(p.body.includes("Shattered")).toBe(false);
    expect(p.body.includes("~")).toBe(false);
    expect(p.landsAt).toBe(undefined);
  });

  test("the queue keeps a landing through the scar read, deduped by tag", () => {
    const s = {} as GameState;
    queuePush(s, strikeLandedPush("strike-1", "Kestrel Rim", T0));
    queuePush(s, strikeLandedPush("strike-1", "Kestrel Rim", T0));
    const kept = ensurePendingPushes(s);
    expect(kept).toHaveLength(1);
    expect(kept[0].kind).toBe("strike-landed");
  });
});

describe("strikeSettledPush — one pointer to the report, every outcome", () => {
  test("held / broke through / standoff each carry their own truth", () => {
    const held = strikeSettledPush("strike-1", "defender_victory", "Kestrel Rim", T0);
    expect(held.title).toBe("The defense held");
    expect(held.body.includes("turned back")).toBe(true);
    expect(held.body.includes("stands in your mail")).toBe(true);
    expect(held.tag).toBe("strike-settled:strike-1");

    const broke = strikeSettledPush("strike-1", "attacker_victory", "Kestrel Rim", T0);
    expect(broke.title).toBe("The Chorus broke through");
    expect(broke.body.includes("fell")).toBe(true);

    const stale = strikeSettledPush("strike-1", "standoff", "Kestrel Rim", T0);
    expect(stale.title).toBe("Standoff at the gates");
  });
});

describe("the queue — dedupe, drain, scar discipline", () => {
  function bareState(): GameState {
    return {} as GameState;
  }
  function push(tag: string): PendingPush {
    return { kind: "strike-warning", tag, title: "t", body: "b", url: "/play", queuedAt: T0 };
  }

  test("same tag queues once — a replayed tick cannot double-buzz", () => {
    const s = bareState();
    queuePush(s, push("strike-warning:r1"));
    queuePush(s, push("strike-warning:r1"));
    queuePush(s, push("strike-settled:s1"));
    expect(ensurePendingPushes(s)).toHaveLength(2);
  });

  test("drain returns and clears", () => {
    const s = bareState();
    queuePush(s, push("a"));
    const out = drainPendingPushes(s);
    expect(out).toHaveLength(1);
    expect(ensurePendingPushes(s)).toHaveLength(0);
    expect(drainPendingPushes(s)).toHaveLength(0);
  });

  test("scarred entries drop on the read, never throw", () => {
    const s = bareState();
    (s as { pendingPushes?: unknown }).pendingPushes = [
      "garbage",
      { kind: "strike-warning" },
      { kind: "nope", tag: "x", title: "t", body: "b", url: "/play", queuedAt: 1 },
      push("good"),
      null,
    ];
    const list = ensurePendingPushes(s);
    expect(list).toHaveLength(1);
    expect(list[0].tag).toBe("good");
  });
});

describe("etaText — the countdown said the way a buzz says it", () => {
  test("minutes under an hour, hours above", () => {
    expect(etaText(30 * MIN)).toBe("in ~30 min");
    expect(etaText(90 * MIN)).toBe("in ~1 h 30 min");
    expect(etaText(120 * MIN)).toBe("in ~2 h");
    expect(etaText(10_000)).toBe("in ~1 min");
  });
});
