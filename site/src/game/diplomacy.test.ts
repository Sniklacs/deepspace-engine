// Tests for diplomacy (site/src/game/diplomacy.ts) — the stance book:
// NEUTRAL / ALIGNED / ENEMY per world, the diplomat appointment, the
// leader-permissions gate, and THE PACT REFUSAL (aligned = cannot be
// engaged). Run: bun test src/game/diplomacy.test.ts
import { describe, expect, test } from "bun:test";
import {
  alignedRefusal,
  appointDiplomat,
  clearDiplomat,
  diplomacyAuthority,
  diplomatOf,
  ensureDiplomacy,
  explicitStance,
  pactRefusalLine,
  relationToward,
  setStance,
  sharesAlliance,
  stanceRows,
  stanceToward,
  DIPLOMACY_STANCE_CHANGE_COOLDOWN_MS,
  DIPLOMACY_STANCE_CHANGE_COST_SUPPLIES,
  DIPLOMACY_WORLDS,
} from "./diplomacy";
import { setMemberPermissions, type Alliance } from "./war/alliances";
import type { GameState, Leader } from "./types";

const NOW = 1_800_000_000_000;
const W1 = "grays-world";
const W2 = "nephilim-world";

function hero(id: string, status: Leader["status"] = "active"): Leader {
  return { id, name: `Hero ${id}`, status } as unknown as Leader;
}

function fakeState(leaders: Leader[] = [hero("h-1"), hero("h-2")]): GameState {
  return {
    gameId: "col-me",
    playerName: "Me",
    resources: { supplies: 1000 },
    leaders,
    log: [],
  } as unknown as GameState;
}

/** A war band record straight onto the save (the mirror shape other
 *  accounts' saves carry): me + one bandmate, roles as given. */
function withBand(st: GameState, myRole: "leader" | "officer" | "member", myPermissions?: string[]): void {
  const a = {
    id: "al-1",
    name: "War Band",
    banner: "⚔️",
    motto: "",
    members: [
      { colonyId: "col-me", colonyName: "Me", role: myRole, joinedAt: NOW, permissions: myPermissions },
      { colonyId: "col-bro", colonyName: "Brother", role: "member", joinedAt: NOW },
      { colonyId: "col-lead", colonyName: "Lead", role: "leader", joinedAt: NOW },
    ],
    applications: [],
    invites: [],
    foundedAt: NOW,
    founderId: "col-lead",
    homeServerId: "home",
    version: 1,
  } as unknown as Alliance;
  (st as unknown as { alliances: Record<string, Alliance> }).alliances = { "al-1": a };
}

describe("the book itself", () => {
  test("ensureDiplomacy is additive: an empty book, diplomat null", () => {
    const st = fakeState();
    const d = ensureDiplomacy(st);
    expect(d.diplomatHeroId).toBeNull();
    expect(d.stances).toEqual({});
    expect(stanceToward(st, W1, "col-x")).toBe("neutral");
    expect(relationToward(st, W1, "col-me")).toBe("mine");
  });

  test("the pencils stand at zero — free and instant until the owner prices them", () => {
    expect(DIPLOMACY_STANCE_CHANGE_COST_SUPPLIES).toBe(0);
    expect(DIPLOMACY_STANCE_CHANGE_COOLDOWN_MS).toBe(0);
    expect(DIPLOMACY_WORLDS.length).toBe(6);
  });
});

describe("the diplomat", () => {
  test("a solo colony is sovereign: authority without any alliance", () => {
    const st = fakeState();
    expect(diplomacyAuthority(st).can).toBe(true);
  });

  test("appointing names one of my own active heroes; a second appointment replaces", () => {
    const st = fakeState();
    expect(appointDiplomat(st, "h-1", NOW).ok).toBe(true);
    expect(diplomatOf(st)?.id).toBe("h-1");
    expect(appointDiplomat(st, "h-2", NOW).ok).toBe(true);
    expect(diplomatOf(st)?.id).toBe("h-2");
  });

  test("a stranger's hero and a wounded hero are both refused", () => {
    const st = fakeState([hero("h-1"), hero("h-9", "wounded")]);
    expect(appointDiplomat(st, "h-x", NOW).ok).toBe(false);
    const r = appointDiplomat(st, "h-9", NOW);
    expect(r.ok).toBe(false);
    expect(r.error?.includes("wounded")).toBe(true);
  });

  test("clearing the diplomat keeps the written book", () => {
    const st = fakeState();
    appointDiplomat(st, "h-1", NOW);
    setStance(st, { worldId: W1, colonyId: "col-x", colonyName: "Xenia", stance: "aligned" }, NOW);
    expect(clearDiplomat(st).ok).toBe(true);
    expect(diplomatOf(st)).toBeNull();
    expect(explicitStance(st, W1, "col-x")).toBe("aligned");
  });

  test("no stance can be written until a diplomat stands", () => {
    const st = fakeState();
    const r = setStance(st, { worldId: W1, colonyId: "col-x", stance: "enemy" }, NOW);
    expect(r.ok).toBe(false);
    expect(r.error?.includes("No diplomat stands appointed")).toBe(true);
  });

  test("a diplomat who falls can no longer conduct — the gate names it", () => {
    const st = fakeState();
    appointDiplomat(st, "h-1", NOW);
    (st.leaders[0] as Leader).status = "lost";
    const r = setStance(st, { worldId: W1, colonyId: "col-x", stance: "enemy" }, NOW);
    expect(r.ok).toBe(false);
    expect(r.error?.includes("cannot conduct relations")).toBe(true);
    // And a diplomat struck from the roster entirely reads differently.
    const st2 = fakeState();
    appointDiplomat(st2, "h-1", NOW);
    st2.leaders = st2.leaders.filter((l) => l.id !== "h-1");
    const r2 = setStance(st2, { worldId: W1, colonyId: "col-x", stance: "enemy" }, NOW);
    expect(r2.ok).toBe(false);
    expect(r2.error?.includes("no longer on your roster")).toBe(true);
  });
});

describe("stances — per world, written word wins", () => {
  function ready(): GameState {
    const st = fakeState();
    appointDiplomat(st, "h-1", NOW);
    return st;
  }

  test("aligned on one world, war on another, stranger on a third", () => {
    const st = ready();
    expect(setStance(st, { worldId: W1, colonyId: "col-x", colonyName: "Xenia", stance: "aligned" }, NOW).ok).toBe(true);
    expect(setStance(st, { worldId: W2, colonyId: "col-x", colonyName: "Xenia", stance: "enemy" }, NOW).ok).toBe(true);
    expect(stanceToward(st, W1, "col-x")).toBe("aligned");
    expect(stanceToward(st, W2, "col-x")).toBe("enemy");
    expect(stanceToward(st, "ashtar-world", "col-x")).toBe("neutral");
  });

  test("the book refuses nonsense: self, the Chorus, a seventh world", () => {
    const st = ready();
    expect(setStance(st, { worldId: W1, colonyId: "col-me", stance: "enemy" }, NOW).ok).toBe(false);
    expect(setStance(st, { worldId: W1, colonyId: "chorus", stance: "enemy" }, NOW).ok).toBe(false);
    expect(setStance(st, { worldId: "pluto-world", colonyId: "col-x", stance: "enemy" }, NOW).ok).toBe(false);
  });

  test("stanceRows flattens the book with names kept", () => {
    const st = ready();
    setStance(st, { worldId: W2, colonyId: "col-y", colonyName: "Yara", stance: "enemy" }, NOW);
    setStance(st, { worldId: W1, colonyId: "col-x", colonyName: "Xenia", stance: "aligned" }, NOW);
    const rows = stanceRows(st);
    expect(rows.length).toBe(2);
    expect(rows[0].worldId).toBe(W1);
    expect(rows[0].colonyId).toBe("col-x");
    expect(rows[0].name).toBe("Xenia");
    expect(rows[0].stance).toBe("aligned");
    expect(rows[1].worldId).toBe(W2);
    expect(rows[1].colonyId).toBe("col-y");
    expect(rows[1].name).toBe("Yara");
    expect(rows[1].stance).toBe("enemy");
  });
});

describe("the war band is a pact by fact", () => {
  test("a bandmate reads ALIGNED unwritten; the written word overrides", () => {
    const st = fakeState();
    withBand(st, "leader");
    expect(sharesAlliance(st, "col-bro")).toBe(true);
    expect(stanceToward(st, W1, "col-bro")).toBe("aligned");
    appointDiplomat(st, "h-1", NOW);
    setStance(st, { worldId: W1, colonyId: "col-bro", colonyName: "Brother", stance: "neutral" }, NOW);
    expect(stanceToward(st, W1, "col-bro")).toBe("neutral");
    expect(stanceToward(st, W2, "col-bro")).toBe("aligned");
  });
});

describe("leader permissions — the gate", () => {
  test("a plain member cannot work the book; the leader's grant opens it", () => {
    const st = fakeState();
    withBand(st, "member");
    expect(diplomacyAuthority(st).can).toBe(false);
    expect(appointDiplomat(st, "h-1", NOW).ok).toBe(false);
    // The leader (in this same record) grants the diplomacy flag.
    const a = (st as unknown as { alliances: Record<string, Alliance> }).alliances["al-1"];
    expect(setMemberPermissions(a, "col-lead", "col-me", ["diplomacy"]).ok).toBe(true);
    expect(diplomacyAuthority(st).can).toBe(true);
    expect(appointDiplomat(st, "h-1", NOW).ok).toBe(true);
  });

  test("officers hold the permission by right", () => {
    const st = fakeState();
    withBand(st, "officer");
    expect(diplomacyAuthority(st).can).toBe(true);
  });
});

describe("THE PACT REFUSAL — aligned cannot be engaged", () => {
  test("the refusal line names the pact and the way out", () => {
    const line = pactRefusalLine("Xenia");
    expect(line.includes("Xenia is ALIGNED with you")).toBe(true);
    expect(line.includes("a pact is not a target")).toBe(true);
    expect(line.includes("Diplomacy")).toBe(true);
  });

  test("alignedRefusal fires only for the aligned, on that world", () => {
    const st = fakeState();
    appointDiplomat(st, "h-1", NOW);
    setStance(st, { worldId: W1, colonyId: "col-x", colonyName: "Xenia", stance: "aligned" }, NOW);
    setStance(st, { worldId: W1, colonyId: "col-y", colonyName: "Yara", stance: "enemy" }, NOW);
    expect(alignedRefusal(st, W1, "col-x", "Xenia")).toBe(pactRefusalLine("Xenia"));
    expect(alignedRefusal(st, W2, "col-x", "Xenia")).toBeNull();
    expect(alignedRefusal(st, W1, "col-y", "Yara")).toBeNull();
    expect(alignedRefusal(st, W1, "col-z", "Zed")).toBeNull();
    expect(alignedRefusal(st, W1, "col-me", "Me")).toBeNull();
  });
});
