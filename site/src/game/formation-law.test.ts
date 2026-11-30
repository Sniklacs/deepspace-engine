// The formation law at the engine seam (Hans's corrections,
// Nov 24 2026): creation is a design — no leader, no troops needed;
// the leader gate stands at the field door only; troops never block
// the call. setFormationLeader is the design's leader verb.
import { describe, expect, test } from "bun:test";
import {
  createFormation,
  deployFormationAsRaid,
  newGame,
  setFormationLeader,
  setFormationLocked,
} from "./engine";
import type { GameState } from "./types";

const T0 = 1_700_000_000_000;

function stateWithLeader(now: number): { st: GameState; leaderId: string } {
  const st = newGame("TestCommander", "draconians", now);
  const leader = (st.leaders ?? []).find((l) => l.status === "active" && !l.assignment);
  if (!leader) throw new Error("newGame seeds no free leader");
  return { st, leaderId: leader.id };
}

describe("formation law — creation is a design", () => {
  test("a leaderless, troopless formation musters and stands saved", () => {
    const { st } = stateWithLeader(T0);
    const made = createFormation(st, "Paper Wing", "raid", "", T0 + 1);
    expect(made.ok).toBe(true);
    const f = st.formations!.formations.find((x) => x.id === made.formationId)!;
    expect(f.heroId).toBe("");
    expect(f.status).toBe("standby");
  });

  test("an unknown hero is refused; a busy hero is refused with the true reason", () => {
    const { st, leaderId } = stateWithLeader(T0);
    expect(createFormation(st, "X", "raid", "not-a-hero", T0 + 1).ok).toBe(false);
    expect(createFormation(st, "First", "raid", leaderId, T0 + 2).ok).toBe(true);
    const second = createFormation(st, "Second", "raid", leaderId, T0 + 3);
    expect(second.ok).toBe(false);
    expect(second.error).toMatch(/already leads/);
  });
});

describe("formation law — the leader verb and the field door", () => {
  test("set, clear, and the lock's guard over both", () => {
    const { st, leaderId } = stateWithLeader(T0);
    const made = createFormation(st, "Dream Wing", "raid", "", T0 + 1);
    const id = made.formationId!;
    expect(setFormationLeader(st, id, leaderId, T0 + 2).ok).toBe(true);
    expect(st.formations!.formations[0].heroName).not.toBe("");
    // The field door opens only at the leader: with a leader the
    // refusal is no longer the leader's (she still needs a ride).
    const door = deployFormationAsRaid(st, id, T0 + 3);
    expect(door.ok).toBe(false);
    expect(door.error).toMatch(/ship/i);
    // Clearing is the pick's undo.
    expect(setFormationLeader(st, id, "", T0 + 4).ok).toBe(true);
    const refused = deployFormationAsRaid(st, id, T0 + 5);
    expect(refused.ok).toBe(false);
    expect(refused.error).toMatch(/No leader/i);
    // Locked: the leader is part of the design — no changes.
    expect(setFormationLocked(st, id, true, T0 + 6).ok).toBe(true);
    expect(setFormationLeader(st, id, leaderId, T0 + 7).ok).toBe(false);
    expect(setFormationLocked(st, id, false, T0 + 8).ok).toBe(true);
    expect(setFormationLeader(st, id, leaderId, T0 + 9).ok).toBe(true);
  });
});
