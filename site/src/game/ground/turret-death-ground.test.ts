// TURRET DEATH — THE GROUND FIGHT (owner, Nov 3 2026: "guns have
// to die"). Pins: the fight fields turret ENTITIES in the shared
// hp01 truth; a commanded arcing gun's splash and the God's Eye
// strike turrets exactly as they strike members (designated damage
// through the locked falloff — shells don't discriminate); at zero
// the turret is wrecked — a turret-down event lands, the gun cannot
// be commanded (the judge refuses a wrecked shooter), and its
// optics seat is struck from the rail; a turret that enters the
// fight already wrecked starts wrecked and seats nothing.
import { describe, expect, test } from "bun:test";
import type { Beachhead, Bunker } from "../war/beachheads";
import {
  createFight,
  fightTurretsFromScene,
  godsEyeStrike,
  turretShoot,
  type FightState,
} from "./ground-fight";
import type { GroundBox, GroundScene } from "./ground-model";
import {
  createOpticsState,
  designate,
  missingRailKinds,
  opticsSeat,
  selectOpticsSeat,
  wreckOpticsSeat,
} from "./ground-optics";

const ME = "me-colony";
const ctrl = (colonyId: string) => ({ colonyId, colonyName: colonyId, worldId: "w" });

function bunker(id: string, colonyId: string | null, depot: number): Bunker {
  return {
    id,
    sectorId: "sec",
    x: 0.5,
    y: 0.5,
    depth: "front",
    size: "bastion",
    controller: colonyId ? ctrl(colonyId) : null,
    emplaced: [],
    depot,
  } as unknown as Bunker;
}

function turretBox(
  id: string,
  kind: string,
  cx: number,
  cz: number,
  bunkerId: string,
  wrecked = false,
): GroundBox {
  return {
    id,
    kind: "turret",
    cx,
    cz,
    hw: 0.85,
    hd: 0.85,
    height: 2,
    tex: 0,
    bunkerId,
    kitKind: kind,
    ...(wrecked ? { wrecked: true } : {}),
  };
}

// My trebuchet at (-830,-20); an enemy Thunder Turret at (30,-20) —
// 860 m apart: inside trebuchet range, outside the Trebuchet's
// 800 m DEAD ZONE (owner, Nov 12 2026), far outside its own splash.
const MY_TREB = "gt-bk-mine-1-0";
const ENEMY_THUNDER = "gt-bk-chorus-0";
const BOXES: GroundBox[] = [
  turretBox(MY_TREB, "trebuchet", -830, -20, "bk-mine-1"),
  turretBox(ENEMY_THUNDER, "thunder-turret", 30, -20, "bk-chorus"),
];

const SCENE: GroundScene = {
  boxes: BOXES,
  spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
  door: { x: 0, z: 125 },
  bunkerCount: 2,
  turretCount: BOXES.length,
  rockCount: 0,
  demo: false,
} as unknown as GroundScene;

const BEACHHEAD = {
  id: "bh-test",
  name: "Test",
  worldId: "w",
  sectors: [],
  columns: [],
  columnSeq: 0,
  createdAt: 0,
  lastAdvanceAt: 0,
  bunkers: [bunker("bk-mine-1", ME, 50), bunker("bk-chorus", "chorus", 50)],
} as unknown as Beachhead;

function setup() {
  const fight = createFight(SCENE, "turret-death", 0, fightTurretsFromScene(SCENE));
  // Park every Chorus member far from both guns — this fight is
  // about the machines.
  for (const m of fight.members) {
    m.x = 240;
    m.z = 140;
  }
  return fight;
}

const turret = (f: FightState, id: string) => f.turrets.find((t) => t.id === id)!;

describe("turret death — the ground fight", () => {
  test("the fight fields turret entities from the scene, in the shared hp01 truth", () => {
    const fight = setup();
    expect(fight.turrets.length).toBe(2);
    expect(turret(fight, MY_TREB).hp01).toBe(1);
    expect(turret(fight, ENEMY_THUNDER).kind).toBe("thunder-turret");
  });

  test("a trebuchet's splash tolls an enemy turret at designated damage; the second shell wrecks it", () => {
    const fight = setup();
    const treb = turret(fight, MY_TREB);
    const enemy = turret(fight, ENEMY_THUNDER);
    // Aim ON the enemy gun: falloff at 0 m is full — the Trebuchet's
    // designated 0.75 lands whole.
    turretShoot(fight, { x: treb.x, z: treb.z, kind: "trebuchet", id: treb.id }, null, enemy.x, enemy.z, BOXES);
    expect(enemy.hp01).toBeCloseTo(0.25, 5);
    expect(fight.events.some((e) => e.type === "turret-down")).toBe(false);
    turretShoot(fight, { x: treb.x, z: treb.z, kind: "trebuchet", id: treb.id }, null, enemy.x, enemy.z, BOXES);
    expect(enemy.hp01).toBe(0);
    const down = fight.events.find((e) => e.type === "turret-down");
    expect(down?.turretId).toBe(ENEMY_THUNDER);
  });

  test("a wrecked turret cannot be commanded: the judge refuses its shot", () => {
    const fight = setup();
    const enemy = turret(fight, ENEMY_THUNDER);
    enemy.hp01 = 0;
    const member = fight.members[0];
    member.x = enemy.x + 500; // a lawful Thunder shot's range — only the wreck refuses it
    member.z = enemy.z;
    const dmg = turretShoot(
      fight,
      { x: enemy.x, z: enemy.z, kind: "thunder-turret", id: enemy.id },
      member,
      member.x,
      member.z,
      BOXES,
    );
    expect(dmg).toBe(0);
    expect(member.hp01).toBe(1);
  });

  test("the God's Eye wrecks a turret outright at the center of its strike", () => {
    const fight = setup();
    const enemy = turret(fight, ENEMY_THUNDER);
    godsEyeStrike(fight, enemy.x, enemy.z);
    expect(enemy.hp01).toBe(0); // designated 2.50 through the falloff at 0 m
    expect(fight.events.some((e) => e.type === "turret-down" && e.turretId === ENEMY_THUNDER)).toBe(true);
  });

  test("distance defends: a turret outside the blast is untouched", () => {
    const fight = setup();
    const mine = turret(fight, MY_TREB);
    const enemy = turret(fight, ENEMY_THUNDER);
    // Strike the enemy gun; my own trebuchet stands 38 m away —
    // beyond the 20 m siege blast entirely.
    turretShoot(fight, { x: mine.x, z: mine.z, kind: "trebuchet", id: mine.id }, null, enemy.x, enemy.z, BOXES);
    expect(mine.hp01).toBe(1);
  });
});

describe("turret death — the optics rail", () => {
  test("a wrecked seat leaves the rail's working set: unselectable, designations refuse it", () => {
    const state = createOpticsState(SCENE, BEACHHEAD, ME);
    state.on = true;
    const fight = setup();
    const seat = state.seats.find((s) => s.id === MY_TREB)!;
    selectOpticsSeat(state, seat.id);
    expect(state.selectedId).toBe(MY_TREB);
    wreckOpticsSeat(state, MY_TREB);
    expect(opticsSeat(state, MY_TREB)?.wrecked).toBe(true);
    expect(state.selectedId).toBeNull();
    selectOpticsSeat(state, MY_TREB);
    expect(state.selectedId).toBeNull(); // a ruin takes no selection
    // And if a wreck flag lands while a seat is somehow still
    // selected, the designation itself refuses with the reason.
    state.selectedId = MY_TREB;
    const res = designate(state, fight, BOXES, { memberId: null, x: 30, z: -20 });
    expect(res).toEqual({ status: "refused", reason: "wrecked" });
  });

  test("a turret that enters already wrecked seats nothing — the rail reads its kind as missing", () => {
    const wreckedScene: GroundScene = {
      ...SCENE,
      boxes: [turretBox(MY_TREB, "trebuchet", -8, -20, "bk-mine-1", true), BOXES[1]],
    } as unknown as GroundScene;
    const state = createOpticsState(wreckedScene, BEACHHEAD, ME);
    expect(state.seats.some((s) => s.id === MY_TREB)).toBe(false);
    expect(missingRailKinds(state).includes("trebuchet")).toBe(true);
    const entities = fightTurretsFromScene(wreckedScene);
    expect(entities.find((t) => t.id === MY_TREB)?.hp01).toBe(0);
  });
});
