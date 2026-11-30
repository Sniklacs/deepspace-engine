// THE SCAR SWEEP — advance() must never die on a scarred record
// (Nov 23 2026).
//
// Two crews convicted the same root shape in one night: a per-record
// resolver that THROWS on a malformed record and takes down a whole
// read. The expedition fix isolated expedition settling; the chat fix
// made covenantFor total — and its crew reproduced the sibling case
// headlessly: `allianceOf` (war/alliances.ts) walks alliance records
// unguarded (`.members.some(...)`), it is called from resolveShipBuilds
// inside engine.advance(), and getState advances unguarded — so one
// scarred alliance in the ACTIVE game took down the player's ENTIRE
// state load (the client fell back to the founding screen).
//
// The discipline pinned here, for every per-record resolver on the
// advance path: a scarred record is skipped, repaired, or settled to
// its honest fallback; the advance completes; healthy records resolve
// exactly as before; nothing pays or settles twice.
//
// The probe that convicted the sites (61 scar shapes across two waves)
// is summarized in ADVANCE-ISOLATION-CHECKPOINT.md; this file pins the
// representative shapes as regression tests.
// Run: bun test site/src/game/advance-isolation.test.ts
import { describe, expect, test } from "bun:test";
import { advance, beginResearch, newGame } from "./engine";
import { allianceOf, memberRole } from "./war/alliances";
import { publicState } from "./api";
import { loadAccountSaves, saveAccountSaves, removeAccountSave, type AccountSaves } from "./store";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;
const LATER = NOW + 40 * 24 * 3600_000;

function stocked(): GameState {
  const s = newGame("Scar Test", "watchers", NOW);
  s.resources.supplies = 1_000_000;
  s.resources.embers = 100_000;
  s.resources.gas = 100_000;
  s.resources.battery = 100_000;
  s.codices = 100;
  advance(s, NOW + 60_000);
  return JSON.parse(JSON.stringify(s)) as GameState;
}

const A = (s: GameState) => s as unknown as Record<string, any>;
const myId = (s: GameState): string => (A(s).colonyId as string) ?? s.gameId ?? "colony";

function healthyAlliance(s: GameState): Record<string, any> {
  return {
    id: "a1",
    founderId: s.gameId,
    name: "Band",
    members: [{ colonyId: myId(s), colonyName: "P", role: "leader" }],
    shipyard: { level: 1, queue: [], ships: [], seq: 1 },
  };
}

describe("allianceOf / memberRole are total", () => {
  const scarred: [string, unknown][] = [
    ["null record", null],
    ["string record", "junk"],
    ["members missing", { id: "a1" }],
    ["members null", { id: "a1", members: null }],
    ["members a string", { id: "a1", members: "junk" }],
    ["member entry null", { id: "a1", members: [null] }],
  ];
  for (const [name, rec] of scarred) {
    test(`scarred alliance (${name}) answers empty, never throws`, () => {
      const s = stocked();
      A(s).alliances = { a1: rec };
      expect(() => allianceOf(s, myId(s))).not.toThrow();
      expect(allianceOf(s, myId(s)) == null).toBe(true);
      expect(() => memberRole(rec as never, myId(s))).not.toThrow();
      expect(memberRole(rec as never, myId(s))).toBeNull();
    });
  }

  test("a healthy alliance still resolves exactly as before", () => {
    const s = stocked();
    A(s).alliances = { a1: healthyAlliance(s) };
    const alliance = allianceOf(s, myId(s));
    expect(alliance?.id).toBe("a1");
    expect(memberRole(alliance!, myId(s))).toBe("leader");
    expect(memberRole(alliance!, "someone-else")).toBeNull();
    expect(allianceOf(s, "someone-else") == null).toBe(true);
  });
});

describe("the scar battery — advance completes, twice", () => {
  const dueBuild = { id: "b1", shipClass: "scout", raceId: "watchers", startedAt: 0, doneAt: 1, contributors: [] };
  const scars: [string, (s: GameState) => void][] = [
    ["alliances: null record", (s) => { A(s).alliances = { a1: null }; }],
    ["alliances: members null", (s) => { A(s).alliances = { a1: { id: "a1", members: null } }; }],
    ["alliances: member entry null", (s) => { A(s).alliances = { a1: { id: "a1", members: [null] } }; }],
    ["leaders: null entry", (s) => { A(s).leaders = [null, ...s.leaders]; }],
    ["leaders: null leaderGrants", (s) => { A(s).leaders = [null]; A(s).leaderGrants = [{ leaderId: "x", source: "deed", label: "t", xp: 5 }]; }],
    ["research queue: null job", (s) => { A(s).researchJobs = [null]; }],
    ["research queue: due job with no techId", (s) => { A(s).researchJobs = [{ id: "j1", leaderId: "nobody", startedAt: 0, durationMs: 1, status: "researching" }]; }],
    ["studies: null entry", (s) => { A(s).leaderStudies = [null]; }],
    ["expeditions: null entry", (s) => { A(s).expeditions = [null]; }],
    ["raids: null entry", (s) => { A(s).worldMap.raids = [null]; }],
    ["raids: due, memberNames null", (s) => { A(s).worldMap.raids = [{ id: "r1", status: "traveling", arrivesAt: 1, memberNames: null, shipIds: null, troopsByType: null }]; }],
    ["rallies: null record", (s) => { A(s).rallies = { r1: null }; }],
    ["battles: empty object", (s) => { A(s).battles = [{}]; }],
    ["battles: resolved, sides null", (s) => { A(s).battles = [{ id: "bb1", status: "resolved", result: { outcome: "attacker_victory", resolvedAt: LATER }, attacker: null, defender: null, internal: {} }]; }],
    ["battles: active, internal null, past end", (s) => { A(s).battles = [{ id: "bb2", status: "active", internal: null, startedAt: 0, endsAt: 1 }]; }],
    ["arena challenges: null entry", (s) => { A(s).arenaChallenges = [null]; }],
    ["duel challenges: null entry", (s) => { A(s).duelChallenges = [null]; }],
    ["known colonies: null entry", (s) => { A(s).worldMap.known = { k1: null }; }],
    ["forward bases: null record", (s) => { A(s).forwardBases = { b1: null }; }],
    ["muster queue: null entry", (s) => { A(s).troops.home.musterQueue = [null]; }],
    ["roster cohorts: null entry", (s) => { A(s).troops.home.roster.cohorts = [null]; }],
    ["guest mirrors: null entry", (s) => { A(s).reinforcements = [null]; }],
    ["personal yard: null queue entry", (s) => { A(s).worldMap.shipyard.queue = [null]; }],
    ["alliance yard: null queue entry", (s) => { const a = healthyAlliance(s); a.shipyard.queue = [null]; A(s).alliances = { a1: a }; }],
    ["alliance yard: classless due build", (s) => { const a = healthyAlliance(s); a.shipyard.queue = [{ id: "bad", doneAt: 1 }]; A(s).alliances = { a1: a }; }],
    ["personal yard: due healthy build survives", (s) => { A(s).worldMap.shipyard.queue = [{ ...dueBuild }]; }],
  ];
  for (const [name, scar] of scars) {
    test(name, () => {
      const s = stocked();
      scar(s);
      expect(() => advance(s, LATER)).not.toThrow();
      // A second advance (the next read) must be just as clean — a
      // scar that re-throws forever is the original bug wearing a coat.
      expect(() => advance(s, LATER + 60_000)).not.toThrow();
    });
  }
});

describe("healthy records are untouched beside the scars", () => {
  test("a healthy due ship build completes beside a classless scarred build", () => {
    const s = stocked();
    const a = healthyAlliance(s);
    a.shipyard.queue = [
      { id: "bad", doneAt: 1 },
      { id: "b1", shipClass: "scout", raceId: "watchers", startedAt: 0, doneAt: 1, contributors: [] },
    ];
    A(s).alliances = { a1: a };
    const out = advance(s, LATER);
    const alliance = allianceOf(out, myId(out));
    expect(alliance).toBeDefined();
    expect(alliance!.shipyard?.ships.length).toBe(1);
    expect(alliance!.shipyard?.queue.length).toBe(0); // both consumed, exactly once
    const again = advance(out, LATER + 60_000);
    expect(allianceOf(again, myId(again))?.shipyard?.ships.length).toBe(1); // never twice
  });

  test("a healthy research job completes beside a scarred due job", () => {
    const s = stocked();
    const leader = s.leaders.find((l) => l.status === "active" && !l.assignment);
    expect(leader).toBeDefined();
    const res = beginResearch(s, "defense_1", leader!.id, NOW + 60_000);
    expect(res.ok).toBe(true);
    A(s).researchJobs.push({ id: "scarred", leaderId: "nobody", startedAt: 0, durationMs: 1, status: "researching" });
    const out = advance(s, LATER);
    expect(out.techsResearched).toContain("defense_1");
    // Consumed exactly once: the resolver flips the job's status before
    // any step that can throw, so the scarred job lands "complete" (the
    // queue prunes on the next action) and can never be reprocessed.
    const scarred = out.researchJobs.find((j) => j && j.id === "scarred");
    expect(scarred?.status).toBe("complete");
    const paidAfterFirst = out.unclaimedRewards ?? 0;
    const again = advance(out, LATER + 60_000);
    expect(again.techsResearched.filter((t) => t === "defense_1").length).toBe(1);
    expect(again.unclaimedRewards ?? 0).toBe(paidAfterFirst); // never pays twice
  });
});

describe("the chat crew's repro — scarred alliance in the ACTIVE game", () => {
  const DB_BACKED = !!(process.env.DATABASE_URL || process.env.POSTGRES_URL);
  test("state loads cleanly through save → load → advance → publicState", async () => {
    if (DB_BACKED) return;
    const account = "advance-isolation-test-" + Math.floor(Math.random() * 1e9);
    try {
      const s = stocked();
      // The convicted shape: an alliance record whose members walk throws.
      A(s).alliances = { a1: { id: "a1", name: "Scarred", members: null } };
      const saves: AccountSaves = { version: 2, activeGameId: s.gameId!, games: { [s.gameId!]: s } };
      expect(await saveAccountSaves(account, saves)).toBe(true);

      const l1 = await loadAccountSaves(account);
      const g1 = l1!.games[l1!.activeGameId!];
      let shipped: ReturnType<typeof publicState> | undefined;
      expect(() => {
        shipped = publicState(advance(g1, LATER));
      }).not.toThrow();
      expect(shipped!.gameId).toBe(s.gameId);

      // And the next load is just as clean.
      await saveAccountSaves(account, l1!);
      const l2 = await loadAccountSaves(account);
      const g2 = l2!.games[l2!.activeGameId!];
      expect(() => publicState(advance(g2, LATER + 60_000))).not.toThrow();
    } finally {
      await removeAccountSave(account).catch(() => {});
    }
  });
});
