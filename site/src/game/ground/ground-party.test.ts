import { describe, expect, test } from "bun:test";
import { buildGroundScene, type GroundScene } from "./ground-model";
import { createFight, squadTickCap, type FightState } from "./ground-fight";
import {
  createParty, stepParty, orderCoverMe, heroEnteredCommand, giveOrder, hail,
  damageSquad, squadWiped, squadHealth01, nearestOccupiable, setSquadPatrolRoute, type PartyState,
  followSlot, setSquadTactic, TACTIC_READ, CLOSE_BAND_M,
} from "./ground-party";
import type { Beachhead } from "../war/beachheads";

function scene(): GroundScene {
  const bh = { id: "gt2-test", bunkers: [] } as unknown as Beachhead;
  return buildGroundScene(bh, "me");
}
function run(p: PartyState, s: GroundScene, f: FightState | null, hero: { x: number; z: number; yaw: number; pitch: number }, secs: number) {
  for (let t = 0; t < secs; t += 0.05) stepParty(p, 0.05, hero, s, f);
}
const heroAt = (s: GroundScene) => ({ ...s.spawn });

describe("party on the ground", () => {
  test("two squads stand by the door with the hero", () => {
    const s = scene(); const p = createParty(s);
    expect(p.squads.length).toBe(2);
    expect(p.squads.every((q) => q.members.length === 3)).toBe(true);
  });
  test("OCCUPY: paths to a bunker, enters it, and STAYS in it", () => {
    const s = scene(); const p = createParty(s);
    const sq = p.squads[0];
    const target = nearestOccupiable(s, sq)!;
    const startD = Math.hypot(target.cx - sq.x, target.cz - sq.z);
    expect(startD).toBeGreaterThan(10);
    giveOrder(p, s, null, 1, "occupy");
    const hero = heroAt(s);
    let entered = false;
    for (let t = 0; t < 120 && !entered; t += 0.05) { stepParty(p, 0.05, hero, s, null); entered = sq.order === "in-bunker"; }
    expect(entered).toBe(true);
    expect(sq.insideBunkerId).toBe(target.bunkerId);
    const ix = sq.x, iz = sq.z;
    run(p, s, null, hero, 20); // elapsed time + a HOLD POSITION on top
    giveOrder(p, s, null, 1, "hold-position");
    run(p, s, null, hero, 5);
    expect(Math.hypot(sq.x - ix, sq.z - iz)).toBeLessThan(0.01);
    expect(sq.insideBunkerId).toBe(target.bunkerId); // hold-position froze it mid-bunker; still inside
  });
  test("no teleport: an occupying squad's speed never exceeds party speed", () => {
    const s = scene(); const p = createParty(s); const sq = p.squads[0];
    giveOrder(p, s, null, 1, "occupy"); const hero = heroAt(s);
    let px = sq.x, pz = sq.z;
    for (let i = 0; i < 200; i++) {
      stepParty(p, 0.05, hero, s, null);
      expect(Math.hypot(sq.x - px, sq.z - pz) <= 3.2 * 0.05 + 0.02).toBe(true);
      px = sq.x; pz = sq.z;
    }
  });
  test("COVER ME pulls a squad OUT of its bunker to the hero; the rest cover-fire", () => {
    const s = scene(); const p = createParty(s); const hero = heroAt(s);
    giveOrder(p, s, null, 1, "occupy");
    for (let t = 0; t < 120 && p.squads[0].order !== "in-bunker"; t += 0.05) stepParty(p, 0.05, hero, s, null);
    expect(p.squads[0].insideBunkerId).not.toBeNull();
    orderCoverMe(p, hero);
    expect(p.squads[0].insideBunkerId).toBeNull();
    expect(p.squads.map((q) => q.order).sort()).toEqual(["cover-fire", "cover-shield"]);
    run(p, s, null, hero, 8);
    const shield = p.squads.find((q) => q.order === "cover-shield")!;
    expect(Math.hypot(shield.x - hero.x, shield.z - hero.z)).toBeLessThan(5);
  });
  test("HOLD ON ENTRY: entering the command center freezes the covering squad in place", () => {
    const s = scene(); const p = createParty(s); const hero = heroAt(s);
    orderCoverMe(p, hero); run(p, s, null, hero, 3);
    heroEnteredCommand(p);
    const frozen = p.squads.map((q) => ({ x: q.x, z: q.z }));
    const movedHero = { ...hero, x: hero.x + 40 };
    run(p, s, null, movedHero, 6);
    p.squads.forEach((q, i) => expect(Math.hypot(q.x - frozen[i].x, q.z - frozen[i].z)).toBeLessThan(0.01));
  });
  test("PATROL walks its axis and reverses; contact announces BEFORE engaging, then holds defensive", () => {
    const s = scene(); const p = createParty(s); const hero = heroAt(s);
    giveOrder(p, s, null, 1, "patrol-ew");
    const x0 = p.squads[0].x;
    run(p, s, null, hero, 10);
    const f = createFight(s, "gt2-test");
    expect(Math.abs(p.squads[0].x - x0)).toBeGreaterThan(5);
    // teleport the patrol into sight of the Chorus: contact rule fires
    const sq = p.squads[0]; const m = f.members[0];
    sq.x = m.x + 20; sq.z = m.z; sq.order = "patrol"; sq.patrolAnnounced = false;
    const logBefore = p.log.length;
    stepParty(p, 0.05, hero, s, f);
    expect(sq.order).toBe("defensive");
    expect(sq.firing).toBe(false);
    expect(p.log.length).toBeGreaterThan(logBefore);
    // ENGAGE is the commander's word alone that releases it
    giveOrder(p, s, f, 1, "engage");
    expect(sq.order).toBe("engage"); expect(sq.firing).toBe(true);
    giveOrder(p, s, f, 1, "hold-fire");
    expect(sq.firing).toBe(false);
  });
  test("PATROL ROUTE: under two waypoints refuses honestly and stands no order", () => {
    const s = scene(); const p = createParty(s);
    const sq = p.squads[0];
    const before = sq.order;
    const r = setSquadPatrolRoute(p, 1, [{ x: sq.x + 10, z: sq.z }]);
    expect(r.kind).toBe("ack");
    expect(sq.order).toBe(before);
    expect(sq.patrolRoute).toBeNull();
    expect(p.log[p.log.length - 1].key).toBe("ground.comms.patrolNeedsTwo");
  });

  test("PATROL ROUTE: two waypoints stand the order — route, start, forward", () => {
    const s = scene(); const p = createParty(s);
    const sq = p.squads[0];
    const pts = [{ x: sq.x + 30, z: sq.z }, { x: sq.x + 30, z: sq.z + 30 }];
    const r = setSquadPatrolRoute(p, 1, pts);
    expect(r.kind).toBe("ack");
    expect(sq.order).toBe("patrol");
    expect(sq.patrolRoute).toEqual(pts);
    expect(sq.patrolWp).toBe(0);
    expect(sq.patrolDir).toBe(1);
    expect(sq.patrolAxis).toBeNull();
    expect(p.log[p.log.length - 1].key).toBe("ground.comms.ackPatrolRoute");
  });

  test("PATROL ROUTE: the walk runs FORWARD 1→2→3, then REVERSES 3→2→1, never jumping home", () => {
    const s = scene(); const p = createParty(s); const hero = heroAt(s);
    const sq = p.squads[0];
    const pts = [
      { x: sq.x + 40, z: sq.z },
      { x: sq.x + 40, z: sq.z + 40 },
      { x: sq.x, z: sq.z + 40 },
    ];
    setSquadPatrolRoute(p, 1, pts);
    const arrive = (i: number) => { sq.x = pts[i].x; sq.z = pts[i].z; stepParty(p, 0.05, hero, s, null); };
    // it walks TOWARD waypoint 1 first
    const d0 = Math.hypot(pts[0].x - sq.x, pts[0].z - sq.z);
    run(p, s, null, hero, 2);
    expect(Math.hypot(pts[0].x - sq.x, pts[0].z - sq.z)).toBeLessThan(d0);
    expect(sq.patrolWp).toBe(0);
    arrive(0); expect(sq.patrolWp).toBe(1); expect(sq.patrolDir).toBe(1);
    arrive(1); expect(sq.patrolWp).toBe(2); expect(sq.patrolDir).toBe(1);
    arrive(2); expect(sq.patrolWp).toBe(1); expect(sq.patrolDir).toBe(-1); // reversed at the far end
    arrive(1); expect(sq.patrolWp).toBe(0); expect(sq.patrolDir).toBe(-1);
    arrive(0); expect(sq.patrolWp).toBe(1); expect(sq.patrolDir).toBe(1); // and forward again at the start
  });

  test("PATROL ROUTE: a fresh order replaces the route; an axis patrol clears it too", () => {
    const s = scene(); const p = createParty(s);
    const sq = p.squads[0];
    const pts = [{ x: sq.x + 20, z: sq.z }, { x: sq.x, z: sq.z + 20 }];
    setSquadPatrolRoute(p, 1, pts);
    giveOrder(p, s, null, 1, "hold-position");
    expect(sq.patrolRoute).toBeNull();
    setSquadPatrolRoute(p, 1, pts);
    giveOrder(p, s, null, 1, "patrol-ew");
    expect(sq.patrolRoute).toBeNull();
    expect(sq.patrolAxis).toBe("EW");
    expect(sq.order).toBe("patrol");
  });

  test("PATROL ROUTE: a wiped squad answers silence and takes no route", () => {
    const s = scene(); const p = createParty(s);
    const sq = p.squads[0];
    for (const m of sq.members) m.hp01 = 0;
    expect(squadWiped(sq)).toBe(true);
    const r = setSquadPatrolRoute(p, 1, [{ x: 0, z: 0 }, { x: 10, z: 10 }]);
    expect(r.kind).toBe("silence");
    expect(sq.patrolRoute).toBeNull();
  });

  test("REPORT HOSTILE: sees nothing says exactly that; in sight it reports count/kinds", () => {
    const s = scene(); const p = createParty(s); const f = createFight(s, "gt2-test");
    const r1 = hail(p, s, f, heroAt(s), "Squad 2 — report hostile force");
    expect(r1.kind).toBe("ack");
    // squad 2 is >70m from the patrol spawn band? if it sees them, move it far:
    const sq = p.squads[1]; sq.x = -240; sq.z = 150;
    p.log.length = 0;
    hail(p, s, f, heroAt(s), "Squad 2 — report hostile force");
    expect(p.log.some((l) => l.key === "ground.comms.seeNothing")).toBe(true);
    sq.x = f.members[0].x + 15; sq.z = f.members[0].z;
    p.log.length = 0;
    hail(p, s, f, heroAt(s), "Squad 2 — report hostile force");
    const rep = p.log.find((l) => l.key === "ground.comms.spotReport");
    expect(!!rep).toBe(true); expect(Number(rep!.params!.count)).toBeGreaterThan(0);
  });
  test("REPORT STATUS reports the squad's own ledger", () => {
    const s = scene(); const p = createParty(s);
    damageSquad(p, 1, 1); // one member down
    hail(p, s, null, heroAt(s), "Squad 1 — report status");
    const rep = p.log.find((l) => l.key === "ground.comms.statusReport");
    expect(rep!.params!.standing).toBe(2); expect(rep!.params!.casualties).toBe(1);
  });
  test("THE WIPED SQUAD: hail returns silence and logs no voice for the dead", () => {
    const s = scene(); const p = createParty(s);
    damageSquad(p, 1, 1); damageSquad(p, 1, 1); damageSquad(p, 1, 1);
    expect(squadWiped(p.squads[0])).toBe(true);
    const before = p.log.length;
    const r = hail(p, s, null, heroAt(s), "Squad 1 — report status");
    expect(r.kind).toBe("silence");
    // only the commander's own hail line was added — no squad reply
    expect(p.log.slice(before).every((l) => l.from === "commander")).toBe(true);
  });
  test("CALL AND VERIFY: no squad named asks back, never guesses", () => {
    const s = scene(); const p = createParty(s);
    const r = hail(p, s, null, heroAt(s), "return to bunker");
    expect(r.kind).toBe("ambiguous");
  });
  test("FOLLOW ME: the squad falls in on its formation slot; HOLD POSITION brakes any order", () => {
    // Re-struck 2026-11-29 (THE FOLLOW FORMATION, owner's order): the
    // old shadow law — park at the hero's shoulder, trail his position —
    // is superseded. A squad at his shoulder now is OUT of formation:
    // it falls back to its assigned slot ~10 m behind him and holds it,
    // and when he moves, it re-forms on the moved slot.
    const s = OPEN; const p = createParty(s); const hero = heroAt(s);
    giveOrder(p, s, null, 2, "follow");
    p.squads[1].x = hero.x + 2; p.squads[1].z = hero.z; // at his shoulder — out of formation
    run(p, s, null, hero, 8);
    const slot = followSlot(hero, 1, p.squads.length);
    expect(Math.hypot(p.squads[1].x - slot.x, p.squads[1].z - slot.z)).toBeLessThan(0.6);
    const held = { x: p.squads[1].x, z: p.squads[1].z };
    run(p, s, null, hero, 3); // in its slot it HOLDS — no drift, no jitter
    expect(Math.hypot(p.squads[1].x - held.x, p.squads[1].z - held.z)).toBeLessThan(0.01);
    const moved = { ...hero, x: hero.x - 30, z: hero.z - 30 };
    run(p, s, null, moved, 20); // 42 m at real party speed — arrival takes the time it takes
    const slot2 = followSlot(moved, 1, p.squads.length);
    expect(Math.hypot(p.squads[1].x - slot2.x, p.squads[1].z - slot2.z)).toBeLessThan(0.6);
    giveOrder(p, s, null, 2, "hold-position");
    const frozen = { x: p.squads[1].x, z: p.squads[1].z };
    run(p, s, null, hero, 4);
    expect(Math.hypot(p.squads[1].x - frozen.x, p.squads[1].z - frozen.z)).toBeLessThan(0.01);
  });
  test("EXTRACT THE HERO: goes out, picks him up, brings him home through the door", () => {
    const s = scene(); const p = createParty(s); const f = createFight(s, "gt2-test");
    f.phase = "fallen"; f.fall = { x: 40, z: 20 };
    const hero = { x: 40, z: 20, yaw: 0, pitch: 0 };
    giveOrder(p, s, f, 1, "extract");
    run(p, s, f, hero, 90);
    expect(p.heroRecovered).toBe(true);
    expect(p.squads[0].extractPhase).toBe("done");
  });
  test("typed hail: 'cover me' and 'Squad # — occupy' parse", () => {
    const s = scene(); const p = createParty(s);
    hail(p, s, null, heroAt(s), "Cover me!");
    expect(p.squads.some((q) => q.order === "cover-shield")).toBe(true);
    hail(p, s, null, heroAt(s), "Squad 2 — occupy nearest bunker");
    expect(p.squads[1].order).toBe("occupy");
  });
});

// ---- the party exchange (ground fix wave item 4: fire back + take fire) ----
// An open field with no concrete, so range and LOS are pure geometry.
const OPEN: GroundScene = {
  boxes: [],
  spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
  door: { x: 0, z: 125 },
  bunkerCount: 0,
  turretCount: 0,
  rockCount: 0,
  demo: true,
};
const WALL = { id: "bk-wall", kind: "bunker" as const, cx: 0, cz: 30, hw: 6, hd: 4, height: 4.4, tex: 0 };

/** One live Chorus rifle at (0, 40); the rest of the patrol is dead. */
function oneRifle(p: PartyState) {
  const f = createFight(OPEN, "gt2-party-exchange");
  f.members.forEach((q, i) => { if (i > 0) { q.hp01 = 0; q.state = "dead"; } });
  const m = f.members[0];
  m.x = 0; m.z = 40; m.state = "hold";
  // Squad 2 stands far off this fight; Squad 1 holds at (0, 60) —
  // 20 m from the rifle, while the hero at spawn is 60 m out of band.
  p.squads[1].x = -200; p.squads[1].z = 200;
  p.squads[0].x = 0; p.squads[0].z = 60;
  return { f, m };
}

describe("the party exchange — troops fire back and take fire", () => {
  test("SPAWN STANCE: squads take the ground on FOLLOW (the owner's picture)", () => {
    const p = createParty(OPEN);
    expect(p.squads.map((q) => q.order)).toEqual(["follow", "follow"]);
  });

  test("(a) a squad under fire RETURNS FIRE and wounds the hostile", () => {
    const p = createParty(OPEN);
    const { f, m } = oneRifle(p);
    giveOrder(p, OPEN, f, 1, "hold-position"); // static geometry: the gun math is on trial
    // Re-struck 2026-11-02 (party-fire rebuild): every member is now
    // a rifle, so three guns answer one — the hostile can be DEAD
    // before the 10 s mark and the flags settle with the fight. The
    // law this test pins is unchanged; the flags are sampled DURING
    // the exchange instead of read off the quiet field after it.
    const sq = p.squads[0];
    let sawDefensive = false; let sawFiring = false;
    for (let t = 0; t < 10; t += 0.05) {
      stepParty(p, 0.05, heroAt(OPEN), OPEN, f);
      sawDefensive = sawDefensive || sq.defensiveFire;
      sawFiring = sawFiring || sq.firing;
    }
    expect(squadHealth01(sq)).toBeLessThan(1); // the Chorus shot it…
    expect(m.hp01).toBeLessThan(1);            // …and it answered, on the judge's rifle line
    expect(sawDefensive).toBe(true);
    expect(sawFiring).toBe(true);
    expect(sq.shotsFired).toBeGreaterThan(0);
  });

  test("(b) HOLD FIRE is absolute: the squad takes its hits and stays silent", () => {
    const p = createParty(OPEN);
    const { f, m } = oneRifle(p);
    giveOrder(p, OPEN, f, 1, "hold-fire");
    run(p, OPEN, f, heroAt(OPEN), 10);
    expect(squadHealth01(p.squads[0])).toBeLessThan(1); // it WAS under fire…
    expect(m.hp01).toBe(1);                             // …and never fired back
    expect(p.squads[0].firing).toBe(false);
    expect(p.squads[0].defensiveFire).toBe(false);
  });

  test("(c) squads TAKE FIRE to the end: a wiped squad goes silent and stops shooting", () => {
    const p = createParty(OPEN);
    const f = createFight(OPEN, "gt2-party-exchange");
    // Three rifles bear on Squad 1; their deep health pool (the fight
    // tests' unkillable trick) means the squad's return fire cannot
    // end the fight first — the squad's own attrition is on trial.
    f.members.forEach((q, i) => {
      if (i < 3) { q.hp01 = 999; q.x = (i - 1) * 3; q.z = 40; q.state = "hold"; }
      else { q.hp01 = 0; q.state = "dead"; }
    });
    p.squads[1].x = -200; p.squads[1].z = 200;
    p.squads[0].x = 0; p.squads[0].z = 60;
    giveOrder(p, OPEN, f, 1, "hold-position");
    const hero = heroAt(OPEN);
    const evts: string[] = [];
    for (let t = 0; t < 90 && !squadWiped(p.squads[0]); t += 0.05) {
      evts.push(...stepParty(p, 0.05, hero, OPEN, f).map((e) => e.type));
    }
    expect(squadWiped(p.squads[0])).toBe(true);
    expect(evts).toContain("squad-wiped");
    expect(f.members[1].hp01).toBeLessThan(999); // it fought back (at its nearest rifle) while it lived
    // Silence: the hail draws no voice, and the dead squad fires no more.
    const r = hail(p, OPEN, f, hero, "Squad 1 — report status");
    expect(r.kind).toBe("silence");
    const hpAfter = f.members[1].hp01;
    run(p, OPEN, f, hero, 5);
    expect(f.members[1].hp01).toBe(hpAfter);
    expect(p.squads[0].firing).toBe(false);
  });

  test("(d) a hostile merely SEEN — in sight range, out of the band, engaging nobody — draws no fire", () => {
    const p = createParty(OPEN);
    const { f, m } = oneRifle(p);
    // Re-struck 2026-11-02 (Consistent Range table): the old staging
    // put the rifle 60 m out — past the dead flat 45 m band, but INSIDE
    // a Bulwark's ruled 100 m reach, so the fire was honest. The law
    // this test pins is unchanged; the distance now means it: past
    // 100 m from both the squad and the hero — beyond every reach
    // on the field, engaging nobody.
    m.z = -50; // squad at z 60 (110 m off), hero at z 100 (150 m off)
    giveOrder(p, OPEN, f, 1, "hold-position");
    run(p, OPEN, f, heroAt(OPEN), 5);
    expect(m.hp01).toBe(1);
    expect(squadHealth01(p.squads[0])).toBe(1);
    expect(p.squads[0].firing).toBe(false);
  });

  test("(d) concrete between the lines: no fire lands either way, nobody shoots", () => {
    const walled: GroundScene = { ...OPEN, boxes: [WALL] };
    const p = createParty(walled);
    const f = createFight(walled, "gt2-party-exchange");
    f.members.forEach((q, i) => { if (i > 0) { q.hp01 = 0; q.state = "dead"; } });
    const m = f.members[0];
    m.x = 0; m.z = 20; m.state = "hold"; // 20 m off, but the WALL (z 26..34) stands between
    p.squads[1].x = -200; p.squads[1].z = 200;
    p.squads[0].x = 0; p.squads[0].z = 40;
    giveOrder(p, walled, f, 1, "hold-position");
    run(p, walled, f, heroAt(walled), 5);
    expect(m.hp01).toBe(1);
    expect(squadHealth01(p.squads[0])).toBe(1);
    expect(p.squads[0].firing).toBe(false);
  });
});

describe("the tolerant ear (owner grade 2026-11-02 — garbled transcripts)", () => {
  test("number WORDS name the squad: 'squad one, hold position' lands", () => {
    const s = scene(); const p = createParty(s);
    const r = hail(p, s, null, heroAt(s), "squad one hold position");
    expect(r.kind).toBe("ack");
    expect(p.squads[0].order).toBe("hold-position");
  });
  test("a homophone names the squad: 'squad won, engage' lands on squad 1", () => {
    const s = scene(); const p = createParty(s);
    const r = hail(p, s, null, heroAt(s), "squad won engage");
    expect(r.kind).toBe("ack");
    expect(p.squads[0].order).toBe("engage");
  });
  test("the drawl hearing of HOLD: 'squad 2, haul position' lands as hold position", () => {
    const s = scene(); const p = createParty(s);
    const r = hail(p, s, null, heroAt(s), "squad 2 haul position");
    expect(r.kind).toBe("ack");
    expect(p.squads[1].order).toBe("hold-position");
  });
  test("garbled order words still land: 'squad two patroll north' patrols north–south", () => {
    const s = scene(); const p = createParty(s);
    const r = hail(p, s, null, heroAt(s), "squad two patroll north");
    expect(r.kind).toBe("ack");
    expect(p.squads[1].order).toBe("patrol");
    expect(p.squads[1].patrolAxis).toBe("NS");
  });
  test("a spoken order lands the SAME state change as its canonical hail", () => {
    const s1 = scene(); const p1 = createParty(s1);
    hail(p1, s1, null, heroAt(s1), "squad one haul position");
    const s2 = scene(); const p2 = createParty(s2);
    hail(p2, s2, null, heroAt(s2), "Squad 1, hold position");
    expect(p1.squads[0].order).toBe(p2.squads[0].order);
    expect(p1.squads[0].firing).toBe(p2.squads[0].firing);
  });
  test("a near miss suggests, never executes: 'squad 1, hold' offers hold-fire + hold-position", () => {
    const s = scene(); const p = createParty(s);
    const before = p.squads[0].order;
    const r = hail(p, s, null, heroAt(s), "squad 1 hold");
    expect(r.kind).toBe("suggest");
    if (r.kind === "suggest") {
      expect(r.squad).toBe(1);
      expect(r.candidates.includes("hold-fire")).toBe(true);
      expect(r.candidates.includes("hold-position")).toBe(true);
      expect(r.candidates.length <= 3).toBe(true);
    }
    expect(p.squads[0].order).toBe(before); // nothing moved on a guess
    expect(p.log.some((m) => m.key === "ground.comms.didYouMean")).toBe(true);
  });
  test("a shared stem suggests both readings: 'squad 2, report' offers both reports", () => {
    const s = scene(); const p = createParty(s);
    const r = hail(p, s, null, heroAt(s), "squad 2 report");
    expect(r.kind).toBe("suggest");
    if (r.kind === "suggest") {
      expect(r.candidates.includes("report-hostile")).toBe(true);
      expect(r.candidates.includes("report-status")).toBe(true);
    }
  });
  test("the chip's canonical hail completes the order it suggested", () => {
    const s = scene(); const p = createParty(s);
    const r = hail(p, s, null, heroAt(s), "squad 1 hold");
    expect(r.kind).toBe("suggest");
    const done = hail(p, s, null, heroAt(s), "Squad 1, hold position");
    expect(done.kind).toBe("ack");
    expect(p.squads[0].order).toBe("hold-position");
  });
  test("total garbage still fails closed — ask-back, no suggestion, no movement", () => {
    const s = scene(); const p = createParty(s);
    const before = p.squads.map((q) => q.order);
    const r = hail(p, s, null, heroAt(s), "squad 1 banana hammock yesterday");
    expect(r.kind).toBe("ambiguous");
    expect(p.squads.map((q) => q.order)).toEqual(before);
  });
  test("clean hails keep their exact old behavior (no squad → ask which squad)", () => {
    const s = scene(); const p = createParty(s);
    const r = hail(p, s, null, heroAt(s), "return to bunker");
    expect(r.kind).toBe("ambiguous");
    if (r.kind === "ambiguous") expect(r.key).toBe("ground.comms.sayAgainSquad");
  });
});

// ---- party fire rebuilt (owner's grade walk, Nov 2 2026) -------------------
// "Why aren't the troops that are covering me firing back when I'm
// getting pummeled?" Every member a rifle, the shooter's own range
// table, the hero's attacker first, sporadic clocks, the governor's
// cap, and a reported shot for every round loosed.
describe("party fire — the troops fight back (Nov 2 2026 rebuild)", () => {
  /** A fight with only the Longeye alive, repositioned by the test. */
  function loneLongeye(p: PartyState) {
    const f = createFight(OPEN, "gt2-party-fire");
    f.members.forEach((q, i) => { if (i < 4) { q.hp01 = 0; q.state = "dead"; } });
    const m = f.members[4];
    m.state = "hold";
    p.squads[1].x = -200; p.squads[1].z = 200; // Squad 2 stands out of this
    p.squads[0].x = 0; p.squads[0].z = 60;
    giveOrder(p, OPEN, f, 1, "hold-position");
    return { f, m };
  }

  test("RANGE LAW reads the SHOOTER's table: a Bulwark squad cannot answer a Longeye at 300 m", () => {
    const p = createParty(OPEN);
    const { f, m } = loneLongeye(p);
    // The lane runs at x=60 (train marriage, Nov 4 2026): the
    // height truth for this fight's key crests the x=0 lane — the
    // land honestly hides the squad there. x=60 is the open lane:
    // same 300 m, pure geometry, no concrete and no crest.
    m.x = 60; m.z = -240; // 300 m from the squad — the Longeye (1000 m) reaches them; they cannot reach it
    p.squads[0].x = 60; p.squads[0].z = 60;
    run(p, OPEN, f, heroAt(OPEN), 5);
    expect(squadHealth01(p.squads[0])).toBeLessThan(1); // it WAS engaging them…
    expect(m.hp01).toBe(1);                             // …and they honestly could not answer
    expect(p.squads[0].shotsFired).toBe(0);
    // The same Longeye at 90 m is inside the Bulwark's ruled 100 m:
    m.z = -30; m.hp01 = 1;
    run(p, OPEN, f, heroAt(OPEN), 5);
    expect(p.squads[0].shotsFired).toBeGreaterThan(0);
    expect(m.hp01).toBeLessThan(1);
  });

  test("PRIORITY: the hero's attacker draws the fire, not the nearest bystander", () => {
    const p = createParty(OPEN);
    const f = createFight(OPEN, "gt2-party-fire");
    f.members.forEach((q, i) => { if (i > 1) { q.hp01 = 0; q.state = "dead"; } });
    const a = f.members[0]; // bulwark at (0, 40): 20 m from the squad, 60 m from the hero — shooting the HERO
    a.x = 0; a.z = 40; a.state = "hold";
    const b = f.members[1]; // bulwark at (95, 60): can reach the SQUAD (95 m) but not the hero (103 m)
    b.x = 95; b.z = 60; b.state = "hold";
    p.squads[1].x = -200; p.squads[1].z = 200;
    p.squads[0].x = 0; p.squads[0].z = 60;
    giveOrder(p, OPEN, f, 1, "hold-position");
    run(p, OPEN, f, heroAt(OPEN), 3);
    expect(p.squads[0].targetId).toBe(a.id);
    expect(a.hp01).toBeLessThan(1); // the hero's attacker took the fire…
    expect(b.hp01).toBe(1);         // …and the bystander none of it, while A lived
  });

  test("SPORADIC: a squad's first shots are staggered — never a volley", () => {
    const p = createParty(OPEN);
    const { f } = oneRifle(p);
    giveOrder(p, OPEN, f, 1, "hold-position");
    const shots: Array<{ member: number; t: number }> = [];
    for (let t = 0; t < 0.6; t += 0.01) {
      const evs = stepParty(p, 0.01, heroAt(OPEN), OPEN, f);
      for (const e of evs) if (e.type === "squad-shot") shots.push({ member: e.member, t });
    }
    expect(shots.length).toBeGreaterThan(2);
    // Inside the first 0.12 s only member 0's clock (phase 0.05) has
    // come due — members 1 and 2 (0.16 / 0.27) have not fired yet.
    const early = shots.filter((s) => s.t < 0.12);
    expect(early.length).toBe(1);
    expect(early[0].member).toBe(0);
    // And the three men's first shots land at three different times.
    const firsts = [0, 1, 2].map((mi) => shots.find((s) => s.member === mi)?.t);
    expect(firsts.every((t) => t !== undefined)).toBe(true);
    expect(new Set(firsts).size).toBe(3);
  });

  test("SHIELD DOCTRINE: COVER ME's shield does not lay fire — it answers only its own attacker", () => {
    const p = createParty(OPEN);
    const f = createFight(OPEN, "gt2-party-fire");
    f.members.forEach((q, i) => { if (i > 0) { q.hp01 = 0; q.state = "dead"; } });
    const m = f.members[0];
    m.x = 0; m.z = 40; m.state = "hold";
    const hero = heroAt(OPEN); // (0, 100)
    p.squads[0].x = 0; p.squads[0].z = 85; // nearest the hero → the shield
    p.squads[1].x = 0; p.squads[1].z = 60; // the covering-fire squad, 20 m from the rifle
    orderCoverMe(p, hero);
    expect(p.squads[0].order).toBe("cover-shield");
    expect(p.squads[1].order).toBe("cover-fire");
    run(p, OPEN, f, hero, 6);
    expect(p.squads[1].shotsFired).toBeGreaterThan(0); // covering fire lays fire…
    expect(p.squads[0].shotsFired).toBe(0);            // …the shield only stands (the rifle's fire lands on the nearer squad 2)
    // Now the rifle bears on the SHIELD itself (nearest body by far):
    const p2 = createParty(OPEN);
    const f2 = createFight(OPEN, "gt2-party-fire");
    f2.members.forEach((q, i) => { if (i > 0) { q.hp01 = 0; q.state = "dead"; } });
    const m2 = f2.members[0];
    m2.x = 0; m2.z = 70; m2.state = "hold";
    p2.squads[0].x = 0; p2.squads[0].z = 85; // 15 m from the rifle, 15 m from the hero
    p2.squads[1].x = 0; p2.squads[1].z = -100; // far out of it
    orderCoverMe(p2, hero);
    run(p2, OPEN, f2, hero, 6);
    expect(p2.squads[0].shotsFired).toBeGreaterThan(0); // shot at directly, the shield answers its own attacker
  });

  test("THE GOVERNOR CAPS PARTY FIRE: two squads together cannot beat squadTickCap per window", () => {
    const p = createParty(OPEN);
    const f = createFight(OPEN, "gt2-party-fire");
    f.members.forEach((q, i) => { if (i > 0) { q.hp01 = 0; q.state = "dead"; } });
    const m = f.members[0];
    m.hp01 = 999; m.x = 0; m.z = 40; m.state = "hold"; // the unkillable pool: only the total matters
    p.squads[0].x = 0; p.squads[0].z = 60;
    p.squads[1].x = 5; p.squads[1].z = 60;
    run(p, OPEN, f, heroAt(OPEN), 2.8); // exactly ten exchange windows
    const dealt = 999 - m.hp01;
    expect(dealt).toBeGreaterThan(0.2); // both squads really fired…
    expect(dealt <= 10 * squadTickCap(1) + 1e-9).toBe(true); // …inside the governor's cap, combined
  });

  test("NO ENEMY, NO FIRE: a field with nothing alive draws not one shot", () => {
    const p = createParty(OPEN);
    const f = createFight(OPEN, "gt2-party-fire");
    f.members.forEach((q) => { q.hp01 = 0; q.state = "dead"; });
    const evs = run2(p, OPEN, f, heroAt(OPEN), 3);
    expect(p.squads.every((s) => s.shotsFired === 0)).toBe(true);
    expect(p.squads.every((s) => !s.firing)).toBe(true);
    expect(evs.filter((e) => e === "squad-shot").length).toBe(0);
  });
});

/** stepParty in slices, collecting every returned event's type. */
function run2(p: PartyState, s: GroundScene, f: FightState | null, hero: { x: number; z: number; yaw: number; pitch: number }, secs: number): string[] {
  const out: string[] = [];
  for (let t = 0; t < secs; t += 0.05) out.push(...stepParty(p, 0.05, hero, s, f).map((e) => e.type));
  return out;
}

// ---- THE DESIGNATION (owner, Nov 2 2026: "make them attack somebody") ------
// The hero aims, hails ATTACK, and the squad focus-fires THE MARK —
// outranking reactive return fire — until he drops, the mark lapses,
// or a new order replaces him.
describe("the designation — attack my target", () => {
  /** Two rifles: A the bulwark at (0, 40) shooting the hero; B the
   *  Longeye at (0, 10) behind him. Squad 1 holds at (0, 60). */
  function twoRifles() {
    const p = createParty(OPEN);
    const f = createFight(OPEN, "gt2-designation");
    f.members.forEach((q, i) => { if (i !== 0 && i !== 4) { q.hp01 = 0; q.state = "dead"; } });
    const a = f.members[0]; a.x = 0; a.z = 40; a.state = "hold";
    const b = f.members[4]; b.x = 0; b.z = 10; b.state = "hold";
    p.squads[1].x = -200; p.squads[1].z = 200;
    p.squads[0].x = 0; p.squads[0].z = 60;
    giveOrder(p, OPEN, f, 1, "hold-position");
    return { p, f, a, b };
  }

  test("CONVERGE: the squad focus-fires the MARK, ignoring the hero's nearer attacker", () => {
    const { p, f, a, b } = twoRifles();
    const r = hail(p, OPEN, f, heroAt(OPEN), "Squad 1, attack my target", b.id);
    expect(r.kind).toBe("ack");
    expect(p.squads[0].designatedId).toBe(b.id);
    expect(p.squads[0].order).toBe("attack");
    expect(p.log.some((l) => l.key === "ground.comms.ackAttack")).toBe(true);
    run(p, OPEN, f, heroAt(OPEN), 3);
    expect(p.squads[0].targetId).toBe(b.id);
    expect(b.hp01).toBeLessThan(1); // the mark takes the fire…
    expect(a.hp01).toBe(1);         // …the nearer hero-attacker is IGNORED while the mark stands
  });

  test("THE MARK DIES: designation clears, the squad rejoins the hero, reactive fire resumes", () => {
    const { p, f, a, b } = twoRifles();
    giveOrder(p, OPEN, f, 1, "attack", b.id);
    run(p, OPEN, f, heroAt(OPEN), 12);
    expect(b.state).toBe("dead");
    expect(p.squads[0].designatedId).toBe(null);
    expect(p.squads[0].order).toBe("follow");
    const aBefore = a.hp01;
    run(p, OPEN, f, heroAt(OPEN), 3);
    expect(a.hp01).toBeLessThan(aBefore); // reactive doctrine governs again — the hero's attacker answers for it
  });

  test("RE-DESIGNATION switches the squad's fire mid-fight", () => {
    const { p, f, a, b } = twoRifles();
    giveOrder(p, OPEN, f, 1, "attack", b.id);
    run(p, OPEN, f, heroAt(OPEN), 2);
    expect(b.hp01).toBeLessThan(1);
    const bAt = b.hp01;
    giveOrder(p, OPEN, f, 1, "attack", a.id);
    expect(p.squads[0].designatedId).toBe(a.id);
    run(p, OPEN, f, heroAt(OPEN), 2);
    expect(a.hp01).toBeLessThan(1);   // fire moved to the new mark…
    expect(b.hp01).toBe(bAt);        // …and the old mark takes nothing more
  });

  test("A HOLD-CLASS ORDER clears the designation", () => {
    const { p, f, b } = twoRifles();
    giveOrder(p, OPEN, f, 1, "attack", b.id);
    expect(p.squads[0].designatedId).toBe(b.id);
    giveOrder(p, OPEN, f, 1, "hold-fire");
    expect(p.squads[0].designatedId).toBe(null);
    const bAt = b.hp01;
    run(p, OPEN, f, heroAt(OPEN), 3);
    expect(b.hp01).toBe(bAt); // hold fire is absolute — the ex-mark is not shot
    // …and hold-position clears it the same way:
    giveOrder(p, OPEN, f, 1, "attack", b.id);
    expect(p.squads[0].designatedId).toBe(b.id);
    giveOrder(p, OPEN, f, 1, "hold-position");
    expect(p.squads[0].designatedId).toBe(null);
  });

  test("NO MARK, NO DESIGNATION: an attack hail on an empty crosshair is answered honestly", () => {
    const { p, f } = twoRifles();
    const before = p.squads[0].order;
    const r = hail(p, OPEN, f, heroAt(OPEN), "Squad 1, attack my target", null);
    expect(r.kind).toBe("ack");
    expect(p.log.some((l) => l.key === "ground.comms.noTarget")).toBe(true);
    expect(p.squads[0].designatedId).toBe(null);
    expect(p.squads[0].order).toBe(before); // the squad keeps its standing orders
  });

  test("OUT OF REACH FOR GOOD: the mark lapses and reactive rules resume", () => {
    const { p, f, a, b } = twoRifles();
    giveOrder(p, OPEN, f, 1, "attack", b.id);
    b.z = -300; // the mark breaks away — 360 m out, beyond the squad's 100 m forever
    run(p, OPEN, f, heroAt(OPEN), 3);
    expect(p.squads[0].designatedId).toBe(b.id); // still marked inside the lapse window…
    expect(a.hp01).toBe(1);                      // …and the squad HOLDS its fire (the others stay ignored)
    run(p, OPEN, f, heroAt(OPEN), 3);
    expect(p.squads[0].designatedId).toBe(null); // lapsed (DESIGNATION_LOST_S = 4 s)
    expect(p.squads[0].order).toBe("follow");
    expect(a.hp01).toBeLessThan(1);              // reactive fire has resumed on the hero's attacker
  });
});

// ---- THE FOLLOW FORMATION (owner, Nov 29 2026) ------------------------------
// The standing default: strict slots ~10 m behind the commander,
// return fire from the slot, commanded engagements return here.

/** Settle the whole party onto its slots behind a standing hero. */
function settle(p: PartyState, hero: { x: number; z: number; yaw: number; pitch: number }, secs = 14) {
  run(p, OPEN, null, hero, secs);
}

describe("the follow formation — the standing default", () => {
  test("SLOTS: both squads take their stations behind the commander, in the wedge", () => {
    const p = createParty(OPEN); const hero = heroAt(OPEN);
    settle(p, hero);
    const fwd = { x: Math.sin(hero.yaw), z: Math.cos(hero.yaw) };
    p.squads.forEach((sq, i) => {
      const slot = followSlot(hero, i, p.squads.length);
      expect(Math.hypot(sq.x - slot.x, sq.z - slot.z)).toBeLessThan(0.6);
      const d = Math.hypot(sq.x - hero.x, sq.z - hero.z);
      expect(d).toBeGreaterThan(9.5); expect(d).toBeLessThan(12.5); // ~10 m back…
      const behind = (sq.x - hero.x) * fwd.x + (sq.z - hero.z) * fwd.z;
      expect(behind).toBeLessThan(0); // …and BEHIND his facing, never in front
    });
  });

  test("THE FORMATION TURNS WITH THE COMMANDER", () => {
    const p = createParty(OPEN); const hero = heroAt(OPEN);
    settle(p, hero);
    const turned = { ...hero, yaw: hero.yaw + Math.PI / 2 };
    settle(p, turned, 16);
    p.squads.forEach((sq, i) => {
      const slot = followSlot(turned, i, p.squads.length);
      expect(Math.hypot(sq.x - slot.x, sq.z - slot.z)).toBeLessThan(0.6);
    });
  });

  test("REGROUP: a displaced squad returns to its slot", () => {
    const p = createParty(OPEN); const hero = heroAt(OPEN);
    settle(p, hero);
    p.squads[0].x += 25; p.squads[0].z -= 18; // knocked / shoved out of formation
    settle(p, hero, 16);
    const slot = followSlot(hero, 0, p.squads.length);
    expect(Math.hypot(p.squads[0].x - slot.x, p.squads[0].z - slot.z)).toBeLessThan(0.6);
  });

  test("RETURN FIRE FROM THE SLOT: fire on the hero is answered; the squad does not chase", () => {
    const p = createParty(OPEN); const hero = heroAt(OPEN);
    settle(p, hero);
    const f = createFight(OPEN, "gt2-formation-fire");
    f.members.forEach((q, i) => { if (i > 0) { q.hp01 = 0; q.state = "dead"; } });
    const m = f.members[0];
    m.x = hero.x; m.z = hero.z - 15; m.state = "hold"; // in front of the hero, bearing on him
    const sq = p.squads[0];
    const slot = followSlot(hero, 0, p.squads.length);
    let sawDefensive = false;
    for (let t = 0; t < 10; t += 0.05) {
      stepParty(p, 0.05, hero, OPEN, f);
      sawDefensive = sawDefensive || sq.defensiveFire;
      // the squad answers from its station — never pulled off it
      expect(Math.hypot(sq.x - slot.x, sq.z - slot.z)).toBeLessThan(1.5);
    }
    expect(sq.order).toBe("follow");
    expect(sq.shotsFired).toBeGreaterThan(0);
    expect(sawDefensive).toBe(true);
    expect(m.hp01).toBeLessThan(1); // answered, on the judge's line
  });

  test("NO INITIATION: a hostile engaging nobody draws no fire", () => {
    const p = createParty(OPEN); const hero = heroAt(OPEN);
    settle(p, hero);
    const f = createFight(OPEN, "gt2-formation-quiet");
    f.members.forEach((q, i) => { if (i > 0) { q.hp01 = 0; q.state = "dead"; } });
    const m = f.members[0];
    m.kind = "bulwark"; // its reach is 100 m…
    m.x = hero.x; m.z = hero.z + 160; m.state = "hold"; // …the party stands 150+ m off, inside the LONGEYE squad's reach only
    p.squads[0].kind = "longeye";
    run(p, OPEN, f, hero, 5);
    expect(p.squads[0].shotsFired).toBe(0);
    expect(p.squads[0].targetId).toBeNull();
    expect(m.hp01).toBe(1);
  });

  test("AN ORDER SUSPENDS THE DEFAULT: under engage the squad does not walk to its slot", () => {
    const p = createParty(OPEN); const hero = heroAt(OPEN);
    const f = createFight(OPEN, "gt2-formation-suspend");
    f.members.forEach((q, i) => { if (i > 0) { q.hp01 = 0; q.state = "dead"; } });
    const m = f.members[0];
    m.x = hero.x; m.z = hero.z - 40; m.state = "hold"; m.hp01 = 50; // a dummy that outlasts the test
    const sq = p.squads[0];
    sq.x = hero.x; sq.z = hero.z; // standing on the hero — far from its slot
    giveOrder(p, OPEN, f, 1, "engage");
    run(p, OPEN, f, hero, 3);
    expect(sq.order).toBe("engage");
    const slot = followSlot(hero, 0, p.squads.length);
    expect(Math.hypot(sq.x - slot.x, sq.z - slot.z)).toBeGreaterThan(3); // it held its ground instead
  });

  test("ENGAGE COMPLETES: when the fight ends the squad stands down and re-forms", () => {
    const p = createParty(OPEN); const hero = heroAt(OPEN);
    const f = createFight(OPEN, "gt2-formation-complete");
    f.members.forEach((q, i) => { if (i > 0) { q.hp01 = 0; q.state = "dead"; } });
    const m = f.members[0];
    m.x = hero.x; m.z = hero.z - 40; m.state = "hold"; m.hp01 = 50;
    const sq = p.squads[0];
    sq.x = hero.x; sq.z = hero.z;
    giveOrder(p, OPEN, f, 1, "engage");
    run(p, OPEN, f, hero, 3);
    expect(sq.order).toBe("engage");
    f.phase = "won"; // the fight is over — the command has run its course
    run(p, OPEN, f, hero, 1);
    expect(sq.order).toBe("follow");
    settle(p, hero, 16);
    const slot = followSlot(hero, 0, p.squads.length);
    expect(Math.hypot(sq.x - slot.x, sq.z - slot.z)).toBeLessThan(0.6);
  });
});

// ---- THE TACTICS SET (owner, Nov 29 2026) -----------------------------------
// Standing postures on their own axis: they color how a squad
// fights, persist across orders, and never lock a kind out.

describe("the tactics set — standing postures", () => {
  test("THE VERB STANDS A POSTURE; orders don't clear it; clearing restores neutral", () => {
    const s = scene(); const p = createParty(s);
    const r = hail(p, s, null, heroAt(s), "Squad 1, take evasive offense");
    expect(r.kind).toBe("ack");
    expect(p.squads[0].tactic).toBe("evasive-offense");
    expect(p.squads[0].order).toBe("follow"); // a posture replaces no order
    expect(p.log.some((l) => l.key === "ground.comms.ackTactic")).toBe(true);
    giveOrder(p, s, null, 1, "hold-position"); // an order comes…
    expect(p.squads[0].tactic).toBe("evasive-offense"); // …the posture stands
    giveOrder(p, s, null, 1, "follow");
    expect(p.squads[0].tactic).toBe("evasive-offense");
    const c = setSquadTactic(p, 1, null);
    expect(c.kind).toBe("ack");
    expect(p.squads[0].tactic).toBeNull();
  });

  test("ONE WORD IS NOT A READ: 'take evasive' alone stands nothing", () => {
    const s = scene(); const p = createParty(s);
    hail(p, s, null, heroAt(s), "Squad 1, take evasive");
    expect(p.squads[0].tactic).toBeNull(); // the radio never guesses the axis
    expect(p.log.some((l) => l.key === "ground.comms.ackTactic")).toBe(false);
  });

  test("THE WIPED SQUAD: a tactic hail returns silence", () => {
    const s = scene(); const p = createParty(s);
    damageSquad(p, 1, 1); damageSquad(p, 1, 1); damageSquad(p, 1, 1);
    expect(squadWiped(p.squads[0])).toBe(true);
    const r = setSquadTactic(p, 1, "aggressive-offense");
    expect(r.kind).toBe("silence");
    expect(p.squads[0].tactic).toBeNull();
  });

  test("FREEDOM: the shield kind holds the rush — no role-locking", () => {
    const s = scene(); const p = createParty(s);
    expect(p.squads[0].kind).toBe("bulwark");
    setSquadTactic(p, 1, "aggressive-offense");
    expect(p.squads[0].tactic).toBe("aggressive-offense");
    setSquadTactic(p, 2, "evasive-defense"); // …and the rifle kind holds the slippery guard
    expect(p.squads[1].tactic).toBe("evasive-defense");
  });

  test("THE READ SAYS THE TRADE PLAINLY, for all four", () => {
    const keys = Object.keys(TACTIC_READ).sort();
    expect(keys).toEqual(["aggressive-defense", "aggressive-offense", "evasive-defense", "evasive-offense"]);
    for (const k of keys as (keyof typeof TACTIC_READ)[]) {
      expect(TACTIC_READ[k].name.length).toBeGreaterThan(3);
      expect(TACTIC_READ[k].trade.length).toBeGreaterThan(30);
    }
  });

  test("EVASIVE DEFENSE TAKES LESS FIRE than the neutral posture, same fight", () => {
    const setup = (tactic: "evasive-defense" | null) => {
      const p = createParty(OPEN);
      const { f } = oneRifle(p); // squad 1 static in one rifle's band, hero out of it
      giveOrder(p, OPEN, f, 1, "hold-fire"); // hands off: the exchange's rolls are the only rng spent
      if (tactic) setSquadTactic(p, 1, tactic);
      run(p, OPEN, f, heroAt(OPEN), 10);
      return squadHealth01(p.squads[0]);
    };
    const neutral = setup(null);
    const evasive = setup("evasive-defense");
    expect(neutral).toBeLessThan(1); // the rifle did its work in both runs…
    expect(evasive).toBeLessThan(1);
    expect(evasive).toBeGreaterThan(neutral); // …and the slippery squad kept more of itself
  });

  test("AGGRESSIVE OFFENSE CLOSES under engage; the neutral posture plants", () => {
    const setup = (tactic: "aggressive-offense" | null) => {
      const p = createParty(OPEN);
      const f = createFight(OPEN, "gt2-tactic-rush");
      f.members.forEach((q, i) => { if (i > 0) { q.hp01 = 0; q.state = "dead"; } });
      const m = f.members[0];
      m.x = 0; m.z = 70; m.state = "hold"; m.hp01 = 50; // a dummy that outlasts the test
      p.squads[1].x = -200; p.squads[1].z = 200;
      p.squads[0].x = 0; p.squads[0].z = 110; // 40 m out
      if (tactic) setSquadTactic(p, 1, tactic);
      giveOrder(p, OPEN, f, 1, "engage");
      run(p, OPEN, f, { x: 0, z: 300, yaw: 0, pitch: 0 }, 12);
      return Math.hypot(m.x - p.squads[0].x, m.z - p.squads[0].z);
    };
    expect(setup("aggressive-offense")).toBeLessThanOrEqual(CLOSE_BAND_M + 1); // the rush arrived
    expect(setup(null)).toBeGreaterThan(35); // the neutral squad held its ground and fired
  });

  test("EVASIVE OFFENSE KITES: crowded, it backs off toward its band", () => {
    const p = createParty(OPEN);
    const f = createFight(OPEN, "gt2-tactic-kite");
    f.members.forEach((q, i) => { if (i > 0) { q.hp01 = 0; q.state = "dead"; } });
    const m = f.members[0];
    m.x = 0; m.z = 90; m.state = "hold"; m.hp01 = 50;
    p.squads[1].x = -200; p.squads[1].z = 200;
    p.squads[0].x = 0; p.squads[0].z = 110; // 20 m — inside the kite band's floor (45 m)
    setSquadTactic(p, 1, "evasive-offense");
    giveOrder(p, OPEN, f, 1, "engage");
    run(p, OPEN, f, { x: 0, z: 300, yaw: 0, pitch: 0 }, 10);
    const d = Math.hypot(m.x - p.squads[0].x, m.z - p.squads[0].z);
    expect(d).toBeGreaterThan(35); // it gave ground to its band…
    expect(d).toBeLessThan(95);    // …and stayed in its own fight, in reach
  });

  test("AGGRESSIVE OFFENSE FINISHES THE WEAKEST; neutral takes the nearest", () => {
    const setup = (tactic: "aggressive-offense" | null) => {
      const p = createParty(OPEN);
      const f = createFight(OPEN, "gt2-tactic-finish");
      f.members.forEach((q, i) => { if (i > 1) { q.hp01 = 0; q.state = "dead"; } });
      const near = f.members[0]; near.x = 0; near.z = 80; near.state = "hold"; near.kind = "reaver";
      const far = f.members[1]; far.x = 0; far.z = 50; far.state = "hold"; far.kind = "reaver"; far.hp01 = 0.3;
      p.squads[1].x = -200; p.squads[1].z = 200;
      p.squads[0].x = 0; p.squads[0].z = 110; // 30 m from near, 60 m from the wounded far
      if (tactic) setSquadTactic(p, 1, tactic);
      giveOrder(p, OPEN, f, 1, "engage");
      stepParty(p, 0.05, { x: 0, z: 300, yaw: 0, pitch: 0 }, OPEN, f);
      return { target: p.squads[0].targetId, near: near.id, far: far.id };
    };
    expect(setup(null).target).toBe(setup(null).near);
    const rush = setup("aggressive-offense");
    expect(rush.target).toBe(rush.far); // the wounded one takes the fire — kills close out
  });

  test("EVASIVE AT THE SLOT: under fire the squad strafes its station instead of standing as a mark", () => {
    const p = createParty(OPEN); const hero = heroAt(OPEN);
    settle(p, hero);
    setSquadTactic(p, 1, "evasive-defense");
    const f = createFight(OPEN, "gt2-tactic-strafe");
    f.members.forEach((q, i) => { if (i > 0) { q.hp01 = 0; q.state = "dead"; } });
    const m = f.members[0];
    const slot = followSlot(hero, 0, p.squads.length);
    m.x = slot.x; m.z = slot.z + 24; m.state = "hold"; // bearing on squad 1, nearer it than the hero
    const sq = p.squads[0];
    let maxDev = 0;
    for (let t = 0; t < 5; t += 0.05) {
      stepParty(p, 0.05, hero, OPEN, f);
      maxDev = Math.max(maxDev, Math.hypot(sq.x - slot.x, sq.z - slot.z));
    }
    expect(maxDev).toBeGreaterThan(0.5); // it moved — slippery, not a statue…
    expect(Math.hypot(sq.x - slot.x, sq.z - slot.z)).toBeLessThan(6); // …around its station, not gone
  });
});
