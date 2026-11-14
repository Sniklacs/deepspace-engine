// Tests for MUSTER rallies (site/src/game/war/rally-muster.ts) — Hans's
// physical rally (Nov 11 2026): create/join/kick/capacity/auto-cancel,
// jump eligibility (arrived jumps, absent excluded, bonus pays ON THE
// JUMP), section slots, disband, field-phase leave + rejoin with new
// troops, and the alliance-leader override.
// Run: bun test src/game/war/rally-muster.test.ts
import { describe, expect, test } from "bun:test";
import {
  MUSTER_SECTION_MEMBER_CAP,
  RALLY_CONTRIBUTION_BONUS,
  RALLY_CROSS_WORLD_TRANSIT_MS,
  addMusterPledge,
  advanceMusterRallies,
  arriveMuster,
  createMusterRally,
  crossWorldColonyOptions,
  disbandMusterRally,
  kickMusterMember,
  leaderCloseMusterRally,
  leaveMuster,
  lockMusterRejoinLocal,
  carryMachinesWithJump,
  musterCheckInFor,
  musterManifestFor,
  musterPresetOptions,
  sanitizeMusterDeployment,
  musterSectionRefusal,
  rallyNoticesOf,
  rallyNoticeText,
  resolveCrossWorldTarget,
  validateMusterJoin,
  validateMusterRejoin,
  type MusterResult,
} from "./rally-muster";
import { colonyGlobePosition } from "../globe-layers";
import { DEFAULT_WORLD_SIZE, sectionOfPosition } from "../world-grid";
import { SECTION_M } from "../ground/ground-radar-disc";
import { lockPledgeLocal, rallyOf, type Rally, type RallyPoint } from "./rallies";
import { allianceOf, createAlliance, drainAllianceFx, memberContribution, queueAllianceFx, type AllianceFx } from "./alliances";
import { applyOneFx } from "../alliance-transact";
import { addCohort, availableWeight, emptyTroopHome } from "./troops";
import { rosterForCommit } from "./roster-commit";
import { recordStand, resolvePresence } from "../presence";
import { HOME_GROUND_ID } from "../home-ground";
import type { GameState } from "../types";

const NOW = Date.now();
const MIN = 60_000;

function must<T>(r: MusterResult<T>): T {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r.value as T;
}

function fakeState(gameId: string, supplies = 5000): GameState {
  return {
    gameId,
    seasonId: "s1",
    resources: { supplies },
    leaders: [],
    techsResearched: [],
    lastTick: Date.now(),
    log: [],
    allianceFx: [],
    battles: [],
    deployedDomains: {},
    studies: [],
    expeditions: [],
    researchJobs: [],
    troops: { home: emptyTroopHome(Date.now()), bands: [], history: [] },
  } as unknown as GameState;
}

/** Two accounts, one alliance: col-a leads, col-b + col-c are members.
 *  Each state carries its own alliance mirror + garrison, like production. */
function setup() {
  const stA = fakeState("col-a");
  createAlliance(stA, { id: "col-a", name: "Alpha" }, 3, { name: "War Band" }, NOW);
  const aid = allianceOf(stA, "col-a")!.id;
  const members = [
    { colonyId: "col-b", colonyName: "Beta", role: "member", joinedAt: NOW },
    { colonyId: "col-c", colonyName: "Gamma", role: "member", joinedAt: NOW },
  ];
  (stA.alliances![aid].members as unknown[]).push(...members);
  addCohort(stA.troops!.home.roster, "bulwark", 600, NOW);

  const mk = (gid: string) => {
    const st = fakeState(gid);
    st.alliances = { [aid]: JSON.parse(JSON.stringify(stA.alliances![aid])) };
    addCohort(st.troops!.home.roster, "bulwark", 600, NOW);
    return st;
  };
  return { stA, stB: mk("col-b"), stC: mk("col-c"), aid };
}

/** Route every queued fx to the account state it belongs to. */
function route(states: Record<string, GameState>, from: GameState): AllianceFx[] {
  const fx = drainAllianceFx(from);
  for (const f of fx) {
    const target = states[(f as { colonyId: string }).colonyId];
    if (target && target !== from) applyOneFx(target, f, Date.now());
    else if (target === from) applyOneFx(target, f, Date.now());
  }
  return fx;
}

const MUSTER: RallyPoint = { groundId: HOME_GROUND_ID, groundLabel: "Alpha", x: 0, z: 0, label: "Alpha" };
const TARGET: RallyPoint = { groundId: HOME_GROUND_ID, groundLabel: "Alpha", x: 500, z: 0, label: "East Field" };

function createOnA(stA: GameState, aid: string, over: Partial<Parameters<typeof createMusterRally>[3]> = {}): Rally {
  recordStand(stA, { groundId: HOME_GROUND_ID, groundLabel: "Alpha", x: 0, z: 0, yaw: 0 }, Date.now());
  return must(createMusterRally(stA, { id: "col-a", name: "Alpha" }, aid, {
    kind: "standard", side: "invader", muster: MUSTER, targetPoint: TARGET,
    launchAt: Date.now() + 5 * MIN, troops: 100, ...over,
  }, Date.now()));
}

/** The full join path, as the API runs it: validate + lock on the
 *  joiner's save, fx to the caller, canonical record, sync back. */
function join(states: Record<string, GameState>, joinerSt: GameState, rallyId: string, troops: number) {
  const mirror = rallyOf(joinerSt, rallyId)!;
  const me = { id: joinerSt.gameId!, name: mirror.pledges[0]?.colonyName ?? "X" };
  const who = { id: joinerSt.gameId!, name: joinerSt.gameId === "col-b" ? "Beta" : "Gamma" };
  void me;
  const v = must(validateMusterJoin(joinerSt, rallyId, who, troops, []));
  const locked = must(lockPledgeLocal(joinerSt, mirror, who, v.weight, v.heroList, Date.now()));
  queueAllianceFx(joinerSt, {
    kind: "muster-pledge", colonyId: mirror.callerId, rallyId, pledge: locked,
    key: `muster-pledge:${rallyId}:${locked.id}`,
  });
  route(states, joinerSt);
  // canonical sync fans back out to every mirror
  route(states, states[mirror.callerId]);
  return locked;
}

describe("creation law", () => {
  test("defaults: capacity MAX 5, creator's troops lock, creator at his own muster arrives", () => {
    const { stA, aid } = setup();
    const before = availableWeight(rosterForCommit(stA, { kind: "home" })!);
    const r = createOnA(stA, aid);
    expect(r.muster!.capacity).toBe(5);
    expect(r.muster!.phase).toBe("mustering");
    expect(r.state).toBe("open");
    expect(r.pledges.length).toBe(1);
    expect(r.pledges[0].arrivedAt).toBeGreaterThan(0);
    expect(availableWeight(rosterForCommit(stA, { kind: "home" })!)).toBe(before - 100);
  });

  test("refusals: sub-2-minute clock, >48h, hero-alone creator, capacity 1", () => {
    const { stA, aid } = setup();
    const base = { kind: "standard" as const, side: "invader" as const, muster: MUSTER, targetPoint: TARGET, troops: 50 };
    expect(createMusterRally(stA, { id: "col-a", name: "Alpha" }, aid, { ...base, launchAt: Date.now() + 60_000 }, Date.now()).ok).toBe(false);
    expect(createMusterRally(stA, { id: "col-a", name: "Alpha" }, aid, { ...base, launchAt: Date.now() + 49 * 3600_000 }, Date.now()).ok).toBe(false);
    expect(createMusterRally(stA, { id: "col-a", name: "Alpha" }, aid, { ...base, troops: 0, launchAt: Date.now() + 5 * MIN }, Date.now()).ok).toBe(false);
    expect(createMusterRally(stA, { id: "col-a", name: "Alpha" }, aid, { ...base, capacity: 1, launchAt: Date.now() + 5 * MIN }, Date.now()).ok).toBe(false);
  });

  test("floor transit: a 2-minute pick judged seconds later stands, clamped to the floor from receipt", () => {
    const { stA, aid } = setup();
    const base = { kind: "standard" as const, side: "invader" as const, muster: MUSTER, targetPoint: TARGET, troops: 50 };
    const stampedAt = Date.now();
    const judgedAt = stampedAt + 2_000; // the request's age when the server takes it
    const res = createMusterRally(stA, { id: "col-a", name: "Alpha" }, aid, { ...base, launchAt: stampedAt + 2 * MIN }, judgedAt);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.launchAt).toBe(judgedAt + 2 * MIN);
    // a genuinely too-soon call (a full minute short) still refuses
    const soon = createMusterRally(stA, { id: "col-a", name: "Alpha" }, aid, { ...base, side: "defender", launchAt: Date.now() + 60_000 }, Date.now());
    expect(soon.ok).toBe(false);
  });

  test("section slots: one invader + one defender per section; the other side still stands", () => {
    const { stA, aid } = setup();
    createOnA(stA, aid);
    const again = createMusterRally(stA, { id: "col-a", name: "Alpha" }, aid, {
      kind: "standard", side: "invader", muster: MUSTER, targetPoint: TARGET, launchAt: Date.now() + 5 * MIN, troops: 50,
    }, Date.now());
    expect(again.ok).toBe(false);
    const def = createMusterRally(stA, { id: "col-a", name: "Alpha" }, aid, {
      kind: "standard", side: "defender", muster: MUSTER, targetPoint: TARGET, launchAt: Date.now() + 5 * MIN, troops: 50,
    }, Date.now());
    expect(def.ok).toBe(true);
  });

  test("section member cap judge: combined rally people in a section ≤ 10", () => {
    const { stA } = setup();
    const refusal = musterSectionRefusal(stA, { kind: "standard", side: "defender", targetPoint: TARGET, extraMembers: MUSTER_SECTION_MEMBER_CAP + 1 });
    expect(refusal).toContain("10");
    expect(musterSectionRefusal(stA, { kind: "beachhead", side: "defender", targetPoint: TARGET, extraMembers: 99 })).toBeNull();
  });
});

describe("joining", () => {
  test("a hero alone cannot join; troops join and land on the canonical record", () => {
    const { stA, stB, aid } = setup();
    const states = { "col-a": stA, "col-b": stB };
    const r = createOnA(stA, aid);
    route(states, stA); // sync the mirror to B
    expect(validateMusterJoin(stB, r.id, { id: "col-b", name: "Beta" }, 0, []).ok).toBe(false);
    join(states, stB, r.id, 120);
    const canon = rallyOf(stA, r.id)!;
    expect(canon.pledges.map((p) => p.colonyId)).toEqual(["col-a", "col-b"]);
    expect(canon.pledges[1].troops).toBe(120);
  });

  test("capacity is judged canonically: a refused seat releases the joiner's troops", () => {
    const { stA, stB, stC, aid } = setup();
    const states = { "col-a": stA, "col-b": stB, "col-c": stC };
    const r = createOnA(stA, aid, { capacity: 2 });
    route(states, stA);
    join(states, stB, r.id, 50); // fills the rally (creator + B)
    route(states, stA);
    // C's mirror may lag; force C's view full-size anyway — canonical judge is the point.
    const before = availableWeight(rosterForCommit(stC, { kind: "home" })!);
    const locked = must(lockPledgeLocal(stC, rallyOf(stC, r.id)!, { id: "col-c", name: "Gamma" }, 60, [], Date.now()));
    const res = addMusterPledge(stA, r.id, locked, ["col-a", "col-b", "col-c"]);
    expect(res.ok).toBe(false);
    // the refusal queued a release straight back to C
    const fx = route(states, stA);
    expect(fx.some((f) => f.kind === "release-rally-pledge")).toBe(true);
    expect(availableWeight(rosterForCommit(stC, { kind: "home" })!)).toBe(before);
    expect(rallyOf(stA, r.id)!.pledges.length).toBe(2);
  });
});

describe("the jump", () => {
  test("arrived members jump together: stands land on target, bonus pays on the jump", () => {
    const { stA, stB, aid } = setup();
    const states = { "col-a": stA, "col-b": stB };
    const r = createOnA(stA, aid, { launchAt: Date.now() + 2 * MIN });
    route(states, stA);
    join(states, stB, r.id, 80);
    // B travels to the muster and checks in
    recordStand(stB, { groundId: HOME_GROUND_ID, groundLabel: "Alpha", x: 3, z: 4, yaw: 0 }, Date.now());
    must(arriveMuster(stB, r.id, { id: "col-b" }, Date.now()));
    route(states, stB); // arrival fx → canonical
    expect(rallyOf(stA, r.id)!.pledges.find((p) => p.colonyId === "col-b")!.arrivedAt).toBeGreaterThan(0);
    // zero
    advanceMusterRallies(stA, Date.now() + 3 * MIN);
    const canon = rallyOf(stA, r.id)!;
    expect(canon.state).toBe("launched");
    expect(canon.muster!.phase).toBe("field");
    expect(canon.pledges.every((p) => (p.jumpedAt ?? 0) > 0)).toBe(true);
    // the jump fx lands B at the target + pays the bonus on B's own save
    route(states, stA);
    expect(resolvePresence(stB, Date.now()).stand?.x).toBe(TARGET.x);
    const aB = allianceOf(stB, "col-b")!;
    const mB = aB.members.find((m) => m.colonyId === "col-b")!;
    expect(mB.service?.rallyBonus).toBe(RALLY_CONTRIBUTION_BONUS);
    expect(memberContribution(mB)).toBe(RALLY_CONTRIBUTION_BONUS);
    const mA = allianceOf(stA, "col-a")!.members.find((m) => m.colonyId === "col-a")!;
    expect(mA.service?.rallyBonus).toBe(RALLY_CONTRIBUTION_BONUS);
  });

  test("a member who never makes the muster is excluded and released; no bonus", () => {
    const { stA, stB, aid } = setup();
    const states = { "col-a": stA, "col-b": stB };
    const r = createOnA(stA, aid, { launchAt: Date.now() + 2 * MIN });
    route(states, stA);
    join(states, stB, r.id, 80);
    const lockedWeight = availableWeight(rosterForCommit(stB, { kind: "home" })!);
    expect(lockedWeight).toBe(520);
    advanceMusterRallies(stA, Date.now() + 3 * MIN);
    const canon = rallyOf(stA, r.id)!;
    expect(canon.state).toBe("launched");
    expect(canon.pledges.map((p) => p.colonyId)).toEqual(["col-a"]);
    route(states, stA);
    expect(availableWeight(rosterForCommit(stB, { kind: "home" })!)).toBe(600);
    const mB = allianceOf(stB, "col-b")!.members.find((m) => m.colonyId === "col-b")!;
    expect(mB.service?.rallyBonus ?? 0).toBe(0);
  });

  test("solo creator auto-cancels at zero and his troops march home", () => {
    const { stA, aid } = setup();
    const r = createOnA(stA, aid, { launchAt: Date.now() + 2 * MIN, troops: 70 });
    advanceMusterRallies(stA, Date.now() + 3 * MIN);
    const canon = rallyOf(stA, r.id)!;
    expect(canon.state).toBe("cancelled");
    expect(canon.muster!.endReason).toBe("auto");
    expect(availableWeight(rosterForCommit(stA, { kind: "home" })!)).toBe(600);
  });
});

describe("field phase", () => {
  function jumpedPair() {
    const ctx = setup();
    const states = { "col-a": ctx.stA, "col-b": ctx.stB, "col-c": ctx.stC };
    const r = createOnA(ctx.stA, ctx.aid, { launchAt: Date.now() + 2 * MIN });
    route(states, ctx.stA);
    join(states, ctx.stB, r.id, 80);
    recordStand(ctx.stB, { groundId: HOME_GROUND_ID, groundLabel: "Alpha", x: 0, z: 0, yaw: 0 }, Date.now());
    must(arriveMuster(ctx.stB, r.id, { id: "col-b" }, Date.now()));
    route(states, ctx.stB);
    advanceMusterRallies(ctx.stA, Date.now() + 3 * MIN);
    route(states, ctx.stA);
    return { ...ctx, states, r };
  }

  test("leave + rejoin with new troops; the rally stands without a timer", () => {
    const { stA, stB, states, r } = jumpedPair();
    must(leaveMuster(stB, r.id, "col-b", Date.now()));
    route(states, stB);
    expect(rallyOf(stA, r.id)!.pledges.map((p) => p.colonyId)).toEqual(["col-a"]);
    expect(rallyOf(stA, r.id)!.state).toBe("launched"); // still standing
    // B stands at the target (the jump put him there) and rejoins fresh
    must(validateMusterRejoin(stB, r.id, { id: "col-b", name: "Beta" }, 90));
    const locked = must(lockMusterRejoinLocal(stB, rallyOf(stB, r.id)!, { id: "col-b", name: "Beta" }, 90, Date.now()));
    queueAllianceFx(stB, { kind: "muster-pledge", colonyId: "col-a", rallyId: r.id, pledge: locked, key: `muster-pledge:${r.id}:${locked.id}` });
    route(states, stB);
    const canon = rallyOf(stA, r.id)!;
    const p = canon.pledges.find((x) => x.colonyId === "col-b")!;
    expect(p.troops).toBe(90);
    expect(p.jumpedAt).toBeGreaterThan(0);
  });

  test("disband ends it: members noticed, pledges released", () => {
    const { stA, stB, states, r } = jumpedPair();
    must(disbandMusterRally(stA, r.id, "col-a", Date.now()));
    const canon = rallyOf(stA, r.id)!;
    expect(canon.state).toBe("cancelled");
    expect(canon.muster!.endReason).toBe("disbanded");
    route(states, stA);
    const notices = rallyNoticesOf(stB);
    expect(notices.length).toBe(1);
    expect(rallyNoticeText(notices[0])).toContain("disbanded");
    expect(availableWeight(rosterForCommit(stB, { kind: "home" })!)).toBe(600);
  });

  test("kick: the member is out, released, and noticed — the rally stands", () => {
    const { stA, stB, states, r } = jumpedPair();
    must(kickMusterMember(stA, r.id, "col-a", "col-b", Date.now()));
    expect(rallyOf(stA, r.id)!.state).toBe("launched");
    expect(rallyOf(stA, r.id)!.pledges.map((p) => p.colonyId)).toEqual(["col-a"]);
    route(states, stA);
    expect(rallyNoticesOf(stB)[0]?.noticeKind).toBe("kicked");
    expect(availableWeight(rosterForCommit(stB, { kind: "home" })!)).toBe(600);
  });
});

describe("alliance leader override", () => {
  test("the leader force-closes another member's rally; members get the plain notice", () => {
    const { stA, stB, stC, aid } = setup();
    const states = { "col-a": stA, "col-b": stB, "col-c": stC };
    // B calls this rally (B's account is canonical for it)
    recordStand(stB, { groundId: HOME_GROUND_ID, groundLabel: "Beta", x: 0, z: 0, yaw: 0 }, Date.now());
    const r = must(createMusterRally(stB, { id: "col-b", name: "Beta" }, aid, {
      kind: "standard", side: "invader", muster: MUSTER, targetPoint: TARGET, launchAt: Date.now() + 5 * MIN, troops: 60,
    }, Date.now()));
    route(states, stB);
    join(states, stC, r.id, 40);
    // a plain member cannot close it
    expect(leaderCloseMusterRally(stB, r.id, "col-c", "Gamma", Date.now()).ok).toBe(false);
    // the alliance leader (col-a) closes it — judged on the canonical save
    must(leaderCloseMusterRally(stB, r.id, "col-a", "Alpha", Date.now()));
    const canon = rallyOf(stB, r.id)!;
    expect(canon.state).toBe("cancelled");
    expect(canon.muster!.endReason).toBe("leader");
    expect(canon.muster!.closedByName).toBe("Alpha");
    route(states, stB);
    const n = rallyNoticesOf(stC);
    expect(n.length).toBe(1);
    expect(n[0].noticeKind).toBe("leader-closed");
    expect(rallyNoticeText(n[0])).toContain("Alpha closed the rally");
    expect(rallyNoticeText(n[0])).toContain("comms channel is closed");
  });
});

// ---- cross-planet rallies (owner, Nov 12 2026) -----------------------------

const FAR_WORLD = "grays-world";
const FAR_COLONY = "col-x";

/** A's intel book holds one active colony on the Grays world. */
function withIntel(stA: GameState) {
  (stA as unknown as { worldMap: unknown }).worldMap = {
    known: {
      [`${FAR_WORLD}:${FAR_COLONY}`]: {
        id: FAR_COLONY, serverId: FAR_WORLD, ownerName: "Xavier",
        race: "grays", status: "active", lastScouted: Date.now(),
      },
    },
  };
  return stA;
}

function createCrossOnA(stA: GameState, aid: string, optionId: string, over: Partial<Parameters<typeof createMusterRally>[3]> = {}): Rally {
  recordStand(stA, { groundId: HOME_GROUND_ID, groundLabel: "Alpha", x: 0, z: 0, yaw: 0 }, Date.now());
  const resolved = resolveCrossWorldTarget(stA, optionId);
  if ("error" in resolved) throw new Error(`resolve failed: ${resolved.error}`);
  return must(createMusterRally(stA, { id: "col-a", name: "Alpha" }, aid, {
    kind: "standard", side: "invader", muster: MUSTER,
    targetPoint: resolved.targetPoint, crossWorld: resolved.crossWorld,
    launchAt: Date.now() + 2 * MIN, troops: 100, ...over,
  }, Date.now()));
}

describe("cross-planet targets", () => {
  test("blind jump: the descriptor is stored, the landing is the far world's arrival section", () => {
    const { stA, aid } = setup();
    const r = createCrossOnA(stA, aid, `xw-blind:${FAR_WORLD}`);
    expect(r.muster!.crossWorld).toEqual({ worldId: FAR_WORLD, worldName: "Grays world", kind: "blind" });
    expect(r.muster!.targetPoint.groundId).toBe(`xw:${FAR_WORLD}`);
    const mid = Math.floor(DEFAULT_WORLD_SIZE.side / 2);
    expect(r.muster!.targetPoint.x).toBe((mid + 0.5) * SECTION_M);
    expect(r.muster!.targetPoint.z).toBe((mid + 0.5) * SECTION_M);
    expect(r.muster!.capacity).toBe(5); // standard law: five seats
  });

  test("creation law still binds cross-planet: hero-alone refused, beachhead refused, same-world refused", () => {
    const { stA, aid } = setup();
    const resolved = resolveCrossWorldTarget(stA, `xw-blind:${FAR_WORLD}`);
    if ("error" in resolved) throw new Error(resolved.error);
    const base = {
      side: "invader" as const, muster: MUSTER,
      targetPoint: resolved.targetPoint, crossWorld: resolved.crossWorld,
      launchAt: Date.now() + 5 * MIN,
    };
    expect(createMusterRally(stA, { id: "col-a", name: "Alpha" }, aid, { ...base, kind: "standard", troops: 0 }, Date.now()).ok).toBe(false);
    expect(createMusterRally(stA, { id: "col-a", name: "Alpha" }, aid, { ...base, kind: "beachhead", troops: 50 }, Date.now()).ok).toBe(false);
    const home = resolveCrossWorldTarget(stA, "xw-blind:watchers-beta");
    expect("error" in home).toBe(true); // this world is not a crossing
  });

  test("intel colony: listed from the known book; the landing stages one section over, never inside", () => {
    const { stA } = setup();
    withIntel(stA);
    const opts = crossWorldColonyOptions(stA);
    expect(opts.map((o) => o.optionId)).toEqual([`xw-colony:${FAR_WORLD}:${FAR_COLONY}`]);
    const resolved = resolveCrossWorldTarget(stA, `xw-colony:${FAR_WORLD}:${FAR_COLONY}`);
    if ("error" in resolved) throw new Error(resolved.error);
    expect(resolved.crossWorld.kind).toBe("intel-colony");
    expect(resolved.targetPoint.groundId).toBe(`xw:${FAR_WORLD}:${FAR_COLONY}`);
    const home = sectionOfPosition(colonyGlobePosition(`${FAR_WORLD}:${FAR_COLONY}`), DEFAULT_WORLD_SIZE);
    const stagingCol = (home.col + 1) % DEFAULT_WORLD_SIZE.side;
    expect(resolved.targetPoint.x).toBe((stagingCol + 0.5) * SECTION_M);
    expect(resolved.targetPoint.z).toBe((home.row + 0.5) * SECTION_M);
    // never the colony's own section centre
    expect(resolved.targetPoint.x).not.toBe((home.col + 0.5) * SECTION_M);
  });

  test("intel honesty: an aligned pact is never a target; an unscouted colony does not resolve", () => {
    const { stA } = setup();
    withIntel(stA);
    (stA as unknown as { diplomacy: unknown }).diplomacy = {
      diplomatHeroId: "h1",
      stances: { [FAR_WORLD]: { [FAR_COLONY]: { stance: "aligned", name: "Xavier", setAt: Date.now() } } },
      lastChangeAt: Date.now(),
    };
    expect(crossWorldColonyOptions(stA)).toEqual([]);
    const resolved = resolveCrossWorldTarget(stA, `xw-colony:${FAR_WORLD}:${FAR_COLONY}`);
    expect("error" in resolved).toBe(true);
    const ghost = resolveCrossWorldTarget(stA, `xw-colony:${FAR_WORLD}:col-never-scouted`);
    expect("error" in ghost).toBe(true);
  });

  test("named section: the landing is that section's centre; off-grid sections refuse", () => {
    const { stA } = setup();
    const resolved = resolveCrossWorldTarget(stA, `xw-section:${FAR_WORLD}:10:12`);
    if ("error" in resolved) throw new Error(resolved.error);
    expect(resolved.crossWorld).toEqual({
      worldId: FAR_WORLD, worldName: "Grays world", kind: "named-section", section: { col: 10, row: 12 },
    });
    expect(resolved.targetPoint.x).toBe(10.5 * SECTION_M);
    expect(resolved.targetPoint.z).toBe(12.5 * SECTION_M);
    expect("error" in resolveCrossWorldTarget(stA, `xw-section:${FAR_WORLD}:9999:0`)).toBe(true);
  });
});

describe("the cross-planet crossing (ruled: 2 minutes, together)", () => {
  test("no landing before +2:00; at +2:00 everyone lands together and the field phase opens", () => {
    const { stA, stB, aid } = setup();
    const states = { "col-a": stA, "col-b": stB };
    const r = createCrossOnA(stA, aid, `xw-blind:${FAR_WORLD}`);
    const zero = r.launchAt;
    route(states, stA);
    join(states, stB, r.id, 80);
    recordStand(stB, { groundId: HOME_GROUND_ID, groundLabel: "Alpha", x: 3, z: 4, yaw: 0 }, Date.now());
    must(arriveMuster(stB, r.id, { id: "col-b" }, Date.now()));
    route(states, stB);

    // Zero: the party DEPARTS — nobody has landed anywhere.
    advanceMusterRallies(stA, zero);
    let canon = rallyOf(stA, r.id)!;
    expect(canon.state).toBe("open");
    expect(canon.muster!.phase).toBe("transit");
    expect(canon.muster!.touchdownAt).toBe(zero + RALLY_CROSS_WORLD_TRANSIT_MS);
    expect(RALLY_CROSS_WORLD_TRANSIT_MS).toBe(120_000);
    expect(canon.pledges.every((p) => !p.jumpedAt)).toBe(true);
    route(states, stA);
    // B still stands at the muster; no bonus has paid anywhere.
    expect(resolvePresence(stB, Date.now()).stand?.groundId).toBe(HOME_GROUND_ID);
    expect(allianceOf(stB, "col-b")!.members.find((m) => m.colonyId === "col-b")!.service?.rallyBonus ?? 0).toBe(0);
    expect(allianceOf(stA, "col-a")!.members.find((m) => m.colonyId === "col-a")!.service?.rallyBonus ?? 0).toBe(0);
    expect(resolvePresence(stA, Date.now()).stand?.groundId).toBe(HOME_GROUND_ID);

    // One millisecond before touchdown: still crossing.
    advanceMusterRallies(stA, zero + RALLY_CROSS_WORLD_TRANSIT_MS - 1);
    canon = rallyOf(stA, r.id)!;
    expect(canon.muster!.phase).toBe("transit");
    expect(canon.state).toBe("open");

    // Touchdown: everyone lands together, on the far side, at once.
    const touchdown = zero + RALLY_CROSS_WORLD_TRANSIT_MS;
    advanceMusterRallies(stA, touchdown);
    canon = rallyOf(stA, r.id)!;
    expect(canon.state).toBe("launched");
    expect(canon.muster!.phase).toBe("field");
    expect(canon.pledges.map((p) => p.jumpedAt)).toEqual([touchdown, touchdown]);
    const standA = resolvePresence(stA, Date.now()).stand!;
    expect(standA.groundId).toBe(`xw:${FAR_WORLD}`);
    expect(standA.x).toBe(r.muster!.targetPoint.x);
    // B's jump fx lands him on the far side and pays the bonus on landing.
    route(states, stA);
    const standB = resolvePresence(stB, Date.now()).stand!;
    expect(standB.groundId).toBe(`xw:${FAR_WORLD}`);
    expect(standB.x).toBe(r.muster!.targetPoint.x);
    expect(allianceOf(stB, "col-b")!.members.find((m) => m.colonyId === "col-b")!.service?.rallyBonus).toBe(RALLY_CONTRIBUTION_BONUS);
    expect(allianceOf(stA, "col-a")!.members.find((m) => m.colonyId === "col-a")!.service?.rallyBonus).toBe(RALLY_CONTRIBUTION_BONUS);
  });

  test("a cross-planet muster nobody makes stands down at zero — no empty crossing", () => {
    const { stA, stB, aid } = setup();
    const states = { "col-a": stA, "col-b": stB };
    // The creator is NOT at his own muster this time.
    const resolved = resolveCrossWorldTarget(stA, `xw-blind:${FAR_WORLD}`);
    if ("error" in resolved) throw new Error(resolved.error);
    const r = must(createMusterRally(stA, { id: "col-a", name: "Alpha" }, aid, {
      kind: "standard", side: "invader", muster: MUSTER,
      targetPoint: resolved.targetPoint, crossWorld: resolved.crossWorld,
      launchAt: Date.now() + 2 * MIN, troops: 50,
    }, Date.now()));
    route(states, stA);
    join(states, stB, r.id, 40); // B joins but never travels to the muster
    advanceMusterRallies(stA, r.launchAt + 1);
    const canon = rallyOf(stA, r.id)!;
    expect(canon.state).toBe("cancelled");
    expect(canon.muster!.endReason).toBe("auto");
    route(states, stA);
    expect(availableWeight(rosterForCommit(stB, { kind: "home" })!)).toBe(600);
  });
});

describe("the ground check-in chip judgement", () => {
  test("offered only when the member stands within reach of the muster, unarrived", () => {
    const { stA, stB, aid } = setup();
    const states = { "col-a": stA, "col-b": stB };
    const r = createOnA(stA, aid);
    route(states, stA);
    join(states, stB, r.id, 60);
    // B is home, far from the muster: no chip.
    recordStand(stB, { groundId: HOME_GROUND_ID, groundLabel: "Beta", x: 900, z: 900, yaw: 0 }, Date.now());
    expect(musterCheckInFor(stB, HOME_GROUND_ID, Date.now())).toBeNull();
    // B walks in: the chip offers this rally.
    recordStand(stB, { groundId: HOME_GROUND_ID, groundLabel: "Alpha", x: 5, z: 0, yaw: 0 }, Date.now());
    expect(musterCheckInFor(stB, HOME_GROUND_ID, Date.now())).toEqual({
      rallyId: r.id, rallyName: r.name, musterLabel: MUSTER.label,
    });
    // A different ground never offers it.
    expect(musterCheckInFor(stB, "beachhead-1", Date.now())).toBeNull();
    // Checked in: the chip stands down.
    must(arriveMuster(stB, r.id, { id: "col-b" }, Date.now()));
    expect(musterCheckInFor(stB, HOME_GROUND_ID, Date.now())).toBeNull();
  });
});

// ---- everything jumps together + the manifest + the ladder -----------------

function machinesAtMuster() {
  return {
    buggy: { groundId: HOME_GROUND_ID, x: 2, z: 2, heading: 0 },
    ship: { groundId: HOME_GROUND_ID, x: 9, z: 0, heading: 0, mode: "parked" as const, hull01: 1, pilotHeroId: null, airMinutes: 0 },
  };
}

describe("everything jumps together (owner, Nov 12 2026)", () => {
  test("carriage judge: machines at the muster cross; wrecks and elsewhere machines do not", () => {
    const st = fakeState("col-z");
    (st as unknown as { vehicleMachines: unknown }).vehicleMachines = {
      buggy: { groundId: "g1", x: 0, z: 0, heading: 0, destroyed: true },
      ship: { groundId: "g1", x: 0, z: 0, heading: 0, mode: "down", hull01: 0, pilotHeroId: null, airMinutes: 0 },
    };
    const carried = carryMachinesWithJump(st, "g1", { groundId: "g2", x: 100, z: 50 });
    expect(carried).toEqual({ buggy: false, ship: false });
    const vm = (st as unknown as { vehicleMachines: { buggy: { groundId: string }; ship: { groundId: string } } }).vehicleMachines;
    expect(vm.buggy.groundId).toBe("g1");
    expect(vm.ship.groundId).toBe("g1");
  });

  test("the cross-planet landing carries the party's machines to the far side", () => {
    const { stA, stB, aid } = setup();
    const states = { "col-a": stA, "col-b": stB };
    (stA as unknown as { vehicleMachines: unknown }).vehicleMachines = machinesAtMuster();
    (stB as unknown as { vehicleMachines: unknown }).vehicleMachines = machinesAtMuster();
    const r = createCrossOnA(stA, aid, `xw-blind:${FAR_WORLD}`);
    route(states, stA);
    join(states, stB, r.id, 80);
    recordStand(stB, { groundId: HOME_GROUND_ID, groundLabel: "Alpha", x: 0, z: 0, yaw: 0 }, Date.now());
    must(arriveMuster(stB, r.id, { id: "col-b" }, Date.now()));
    route(states, stB);
    advanceMusterRallies(stA, r.launchAt);
    advanceMusterRallies(stA, r.launchAt + RALLY_CROSS_WORLD_TRANSIT_MS);
    // The caller's own machines crossed with him.
    const vmA = (stA as unknown as { vehicleMachines: { buggy: { groundId: string; x: number }; ship: { groundId: string; x: number } } }).vehicleMachines;
    expect(vmA.buggy.groundId).toBe(`xw:${FAR_WORLD}`);
    expect(vmA.ship.groundId).toBe(`xw:${FAR_WORLD}`);
    expect(vmA.buggy.x).toBe(r.muster!.targetPoint.x - 6);
    expect(vmA.ship.x).toBe(r.muster!.targetPoint.x + 14);
    // B's jump fx carries B's machines on B's own save.
    route(states, stA);
    const vmB = (stB as unknown as { vehicleMachines: { buggy: { groundId: string }; ship: { groundId: string } } }).vehicleMachines;
    expect(vmB.buggy.groundId).toBe(`xw:${FAR_WORLD}`);
    expect(vmB.ship.groundId).toBe(`xw:${FAR_WORLD}`);
  });
});

describe("the join manifest", () => {
  test("loaded and NOT loaded, in plain ledger lines, from the joiner's own save", () => {
    const { stA, stB, aid } = setup();
    const r = createOnA(stA, aid);
    (stB as unknown as { vehicleMachines: unknown }).vehicleMachines = machinesAtMuster();
    (stB as unknown as { turretPacks: unknown }).turretPacks = { packs: { chaingun: 2, extractor: 1 }, building: [], fielded: [] };
    const man = musterManifestFor(stB, r, { troops: 80, heroes: [] });
    const loadedText = man.loaded.map((l) => `${l.label} ${l.detail ?? ""}`).join(" | ");
    const notText = man.notLoaded.map((l) => `${l.label} ${l.detail ?? ""}`).join(" | ");
    expect(loadedText).toContain("Buggy");
    expect(loadedText).toContain("Cargo ship");
    expect(loadedText).toContain("chaingun ×2");
    expect(loadedText).toContain("Extractor pack");
    expect(notText).toContain("Heroes");
    expect(notText).toContain("Battle plan");
    expect(notText).toContain("Staying home");
    // A bare save: the machines read NOT loaded, plainly.
    const bare = musterManifestFor(stB, r, { troops: 10, heroes: [] });
    (stB as unknown as { vehicleMachines: unknown }).vehicleMachines = undefined;
    const bare2 = musterManifestFor(stB, r, { troops: 10, heroes: [] });
    expect(bare2.notLoaded.map((l) => l.label)).toContain("Buggy");
    expect(bare2.notLoaded.map((l) => l.label)).toContain("Cargo ship");
    void bare;
  });

  test("a picked plan breaks the troops down by group and says when the bring differs", () => {
    const { stA, stB, aid } = setup();
    const r = createOnA(stA, aid);
    const deployment = { source: "personal" as const, name: "Spearhead", groups: [{ type: "bulwark", count: 40, role: "MAIN" }, { type: "longeye", count: 10, role: "REAR" }] };
    const man = musterManifestFor(stB, r, { troops: 50, heroes: [], deployment });
    const loadedText = man.loaded.map((l) => `${l.label} ${l.detail ?? ""}`).join(" | ");
    expect(loadedText).toContain("Battle plan — Spearhead");
    expect(loadedText).toContain("bulwark");
    expect(loadedText).toContain("×40");
    const short = musterManifestFor(stB, r, { troops: 30, heroes: [], deployment });
    expect(short.loaded[0].detail).toContain("you bring ×30");
  });
});

describe("the doctrine ladder at the join door", () => {
  function withFormation(st: GameState) {
    (st as unknown as { formations: unknown }).formations = {
      formations: [{
        id: "formation-1", name: "Spearhead", type: "raid", heroId: "h1", heroName: "Vex",
        ships: [{ shipId: "s1", class: "scout", troops: { bulwark: 40 } }],
        supplies: 0, status: "standby", createdAt: NOW, seq: 1,
        plan: { groups: [{ id: "g1", type: "bulwark", count: 40, x: 0, y: 0, role: "MAIN", enterAtS: 0 }], updatedAt: NOW },
      }],
      seq: 1,
    };
  }
  function withDoctrine(st: GameState, aid: string) {
    (st.alliances![aid] as unknown as { doctrines: unknown[] }).doctrines = [{
      id: "doc-1", name: "Iron Wall", authorId: "col-a", authorName: "Alpha", createdAt: NOW,
      playId: "p1", loads: { main: [{ type: "bulwark", tier: 1, count: 30 }] },
      battleName: "First Stand", victor: "attacker", durationS: 60, killsAttacker: 1, killsDefender: 2,
    }];
  }

  test("rung 1: a personal formation is pickable, with its plan composition", () => {
    const { stB, aid } = setup();
    withFormation(stB);
    const opts = musterPresetOptions(stB, allianceOf(stB, "col-b")!, "col-b");
    expect(opts.length).toBe(1);
    expect(opts[0].source).toBe("personal");
    expect(opts[0].total).toBe(40);
    expect(opts[0].heroName).toBe("Vex");
    expect(opts[0].deployment.groups).toEqual([{ type: "bulwark", count: 40, role: "MAIN" }]);
    void aid;
  });

  test("rung 2: the doctrine shelf shows only with the doctrines permission", () => {
    const { stB, aid } = setup();
    withDoctrine(stB, aid);
    // A plain member (default permissions: doctrines OFF) sees no shelf.
    expect(musterPresetOptions(stB, allianceOf(stB, "col-b")!, "col-b")).toEqual([]);
    // An officer holds every permission by role — the shelf stands.
    const a = allianceOf(stB, "col-b")!;
    a.members.find((m) => m.colonyId === "col-b")!.role = "officer";
    const opts = musterPresetOptions(stB, a, "col-b");
    expect(opts.length).toBe(1);
    expect(opts[0].source).toBe("doctrine");
    expect(opts[0].name).toBe("Iron Wall");
    expect(opts[0].total).toBe(30);
  });

  test("rung 3: the pick rides the pledge to the canonical record, sanitized", () => {
    const { stA, stB, aid } = setup();
    const states = { "col-a": stA, "col-b": stB };
    const r = createOnA(stA, aid);
    route(states, stA);
    // The API path, by hand: validate, lock, stamp the pick (as the
    // handler does), fx to the caller, canonical record.
    const mirror = rallyOf(stB, r.id)!;
    const v = must(validateMusterJoin(stB, r.id, { id: "col-b", name: "Beta" }, 40, []));
    const locked = must(lockPledgeLocal(stB, mirror, { id: "col-b", name: "Beta" }, v.weight, v.heroList, Date.now()));
    locked.deployment = sanitizeMusterDeployment({ source: "personal", name: "Spearhead", groups: [{ type: "bulwark", count: 40, role: "MAIN" }] }) ?? undefined;
    queueAllianceFx(stB, { kind: "muster-pledge", colonyId: mirror.callerId, rallyId: r.id, pledge: locked, key: `muster-pledge:${r.id}:${locked.id}` });
    route(states, stB);
    const canon = rallyOf(stA, r.id)!.pledges.find((p) => p.colonyId === "col-b")!;
    expect(canon.deployment).toEqual({ source: "personal", name: "Spearhead", groups: [{ type: "bulwark", count: 40, role: "MAIN" }] });
    // A forged pick does not survive the sanitizer.
    expect(sanitizeMusterDeployment({ source: "public", name: "X", groups: [] })).toBeNull();
    expect(sanitizeMusterDeployment({ source: "doctrine", name: "Y", groups: [{ type: "bulwark", count: -5 }] })).toEqual({ source: "doctrine", name: "Y", groups: [] });
  });
});
