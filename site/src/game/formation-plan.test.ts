// Tests for game/formation-plan.ts — the Formation Builder's pure brain:
// doctrine default plans, shape templates, the war judge's legality
// warnings (warn, never block), and the AUTO drive-preview's math.
//
// Run: bun test src/game/formation-plan.test.ts
import { describe, expect, test } from "bun:test";
import {
  createFormation,
  sanitizeFormationPlan,
  type Formation,
  type FormationPlanGroup,
} from "./formations";
import {
  PREVIEW_DURATION_S,
  applyFormationTemplate,
  defaultPlanForFormation,
  exposureAt,
  groupPositionAt,
  groupSoakRead,
  groupTrack,
  isScreened,
  isTimedGroup,
  planOverflow,
  planPlacedByType,
  planSuggestions,
  previewDeathS,
  previewEnterS,
  previewPhaseAt,
  previewPhasesFor,
} from "./formation-plan";
import { WORLD_H, WORLD_W } from "./war/battle-scene-model";

function formationWith(troops: Partial<Record<string, number>>, type: Formation["type"] = "raid"): Formation {
  const res = createFormation("Test Wing", type, "hero-1", "Hero One", 7, 1000);
  const f = res.formation!;
  f.ships = [{ shipId: "ship-1", class: "frigate" as Formation["ships"][number]["class"], troops: { ...troops } as Formation["ships"][number]["troops"] }];
  return f;
}

function group(partial: Partial<FormationPlanGroup>): FormationPlanGroup {
  return {
    id: "g1",
    type: "bulwark",
    count: 10,
    x: 0.75,
    y: 0.9,
    role: "MAIN",
    enterAtS: 30,
    ...partial,
  };
}

describe("defaultPlanForFormation — the doctrine layout", () => {
  test("places every loaded troop exactly once", () => {
    const f = formationWith({ bulwark: 50, reaver: 40, longeye: 12, thunder: 6, warden: 10 });
    const plan = defaultPlanForFormation(f, 5000);
    const placed = planPlacedByType(plan);
    expect(placed.bulwark).toBe(50);
    expect(placed.reaver).toBe(40);
    expect(placed.longeye).toBe(12);
    expect(placed.thunder).toBe(6);
    expect(placed.warden).toBe(10);
  });

  test("follows doctrine: bulwark MAIN, reaver flanks, siege deep REAR, ~20% reserve", () => {
    const f = formationWith({ bulwark: 50, reaver: 40, thunder: 6 });
    const plan = defaultPlanForFormation(f, 0);
    const main = plan.groups.find((g) => g.type === "bulwark" && g.role === "MAIN");
    expect(main?.count).toBe(40); // 50 − floor(50/5) reserve
    const reserve = plan.groups.filter((g) => g.role === "RESERVE");
    expect(reserve.reduce((n, g) => n + g.count, 0)).toBe(10 + 8);
    const thunder = plan.groups.find((g) => g.type === "thunder");
    expect(thunder?.role).toBe("REAR");
    expect(thunder?.enterAtS).toBe(300);
    for (const g of plan.groups) {
      expect(g.x >= 0.03).toBe(true);
      expect(g.x <= WORLD_W).toBe(true);
      expect(g.y >= 0.03).toBe(true);
      expect(g.y <= WORLD_H).toBe(true);
    }
  });

  test("is deterministic — same formation, same layout", () => {
    const f = formationWith({ bulwark: 33, reaver: 21, warden: 5 });
    expect(defaultPlanForFormation(f, 1)).toEqual(defaultPlanForFormation(f, 1));
  });

  test("an empty formation yields an empty plan", () => {
    const f = formationWith({});
    expect(defaultPlanForFormation(f, 0).groups).toEqual([]);
  });
});

describe("applyFormationTemplate — starting layouts, not constraints", () => {
  const base = () =>
    defaultPlanForFormation(formationWith({ bulwark: 50, reaver: 40, longeye: 10, thunder: 6, warden: 10 }), 0).groups;

  test("templates preserve every group's class and count", () => {
    for (const id of ["standard", "hammer", "pincer", "hammer-and-anvil"] as const) {
      const before = base();
      const after = applyFormationTemplate(before, id);
      const sum = (gs: FormationPlanGroup[]) => gs.reduce((n, g) => n + g.count, 0);
      expect(sum(after)).toBe(sum(before));
      expect(after.map((g) => g.id).sort()).toEqual(before.map((g) => g.id).sort());
    }
  });

  test("hammer piles the striking mass on the right flank", () => {
    const after = applyFormationTemplate(base(), "hammer");
    const right = after.filter((g) => g.role === "FLANK_RIGHT");
    expect(right.some((g) => g.type === "reaver")).toBe(true);
    expect(right.some((g) => g.type === "bulwark")).toBe(true);
    expect(after.some((g) => g.role === "FLANK_LEFT")).toBe(false);
  });

  test("pincer mans both flanks", () => {
    const after = applyFormationTemplate(base(), "pincer");
    expect(after.some((g) => g.role === "FLANK_LEFT" && g.type === "reaver")).toBe(true);
    expect(after.some((g) => g.role === "FLANK_RIGHT" && g.type === "reaver")).toBe(true);
  });

  test("hammer-and-anvil sets the wall forward and delays the hammer", () => {
    const before = base();
    const after = applyFormationTemplate(before, "hammer-and-anvil");
    const mainBefore = before.find((g) => g.role === "MAIN")!;
    const mainAfter = after.find((g) => g.type === "bulwark" && g.role === "MAIN")!;
    expect(mainAfter.y).toBeLessThan(mainBefore.y); // forward = north = smaller y
    for (const g of after.filter((g) => g.type === "reaver")) {
      expect(g.enterAtS >= 120).toBe(true);
    }
  });

  test("no template ever puts siege on a flank", () => {
    for (const id of ["standard", "hammer", "pincer", "hammer-and-anvil"] as const) {
      const after = applyFormationTemplate(base(), id);
      for (const g of after.filter((g) => g.type === "thunder")) {
        expect(g.role).not.toBe("FLANK_LEFT");
        expect(g.role).not.toBe("FLANK_RIGHT");
      }
    }
  });
});

describe("groupSoakRead — survival % and time bought, side by side", () => {
  test("a forward suicide stack reads low survival but real seconds bought (the owner's archetype)", () => {
    const soakers = group({ type: "reaver", count: 45, x: 0.75, y: 0.22, role: "FLANK_LEFT", enterAtS: 34 });
    const plan = { groups: [soakers], updatedAt: 0 };
    const read = groupSoakRead(soakers, plan);
    expect(read.survivalPct <= 15).toBe(true);
    expect(read.secondsBought >= 60).toBe(true); // ~90s for a 45-strong stack
    expect(read.secondsBought <= 150).toBe(true);
  });

  test("the same stack screened by a wall survives longer and buys more", () => {
    const wall = group({ id: "wall", type: "bulwark", count: 50, x: 0.75, y: 0.6, role: "MAIN" });
    const siege = group({ id: "siege", type: "thunder", count: 6, x: 0.75, y: 0.95, role: "REAR", enterAtS: 300 });
    const bare = groupSoakRead(siege, { groups: [siege], updatedAt: 0 });
    const screenedPlan = { groups: [wall, siege], updatedAt: 0 };
    const covered = groupSoakRead(siege, screenedPlan);
    expect(isScreened(siege, screenedPlan)).toBe(true);
    expect(covered.screened).toBe(true);
    expect(covered.survival01).toBeGreaterThan(bare.survival01);
    expect(covered.secondsBought).toBeGreaterThan(bare.secondsBought);
  });

  test("a deep wall reads as a holder: high survival, minutes bought", () => {
    const wall = group({ type: "bulwark", count: 50, x: 0.75, y: 1.3, role: "RESERVE", enterAtS: 240 });
    const read = groupSoakRead(wall, { groups: [wall], updatedAt: 0 });
    expect(read.survivalPct).toBeGreaterThan(60);
    expect(read.secondsBought).toBeGreaterThan(200);
  });

  test("exposure grows toward the north and shrinks behind the line", () => {
    expect(exposureAt(0.2, "MAIN")).toBeGreaterThan(exposureAt(0.9, "MAIN"));
    expect(exposureAt(0.9, "REAR")).toBeLessThan(exposureAt(0.9, "MAIN"));
    expect(exposureAt(0.2, "MAIN") <= 1).toBe(true);
    expect(exposureAt(1.45, "MAIN") >= 0).toBe(true);
  });

  test("reads are deterministic and bounded", () => {
    const g = group({ type: "longeye", count: 12, x: 0.4, y: 0.5, role: "FLANK_LEFT" });
    const plan = { groups: [g], updatedAt: 0 };
    const a = groupSoakRead(g, plan);
    expect(groupSoakRead(g, plan)).toEqual(a);
    expect(a.survival01 >= 0.02).toBe(true);
    expect(a.survival01 <= 0.97).toBe(true);
    expect(a.secondsBought >= 5).toBe(true);
  });
});

describe("planSuggestions — advice, not law", () => {
  test("unscreened siege draws the wall suggestion; screened siege does not", () => {
    const siege = group({ id: "s", type: "thunder", count: 6, x: 0.75, y: 0.5, role: "MAIN", enterAtS: 30 });
    const bare = planSuggestions({ groups: [siege], updatedAt: 0 }, "raid");
    expect(bare.some((s) => s.id === "screen-s")).toBe(true);
    const wall = group({ id: "w", type: "bulwark", count: 40, x: 0.75, y: 0.3, role: "MAIN" });
    const covered = planSuggestions({ groups: [wall, siege], updatedAt: 0 }, "raid");
    expect(covered.some((s) => s.id === "screen-s")).toBe(false);
  });

  test("a soaker stack is named as the working play it is — with its seconds", () => {
    const soakers = group({ id: "soak", type: "reaver", count: 45, x: 0.75, y: 0.22, role: "FLANK_LEFT", enterAtS: 34 });
    const reserve = group({ id: "res", type: "bulwark", count: 10, x: 0.75, y: 1.23, role: "RESERVE", enterAtS: 240 });
    const suggestions = planSuggestions({ groups: [soakers, reserve], updatedAt: 0 }, "raid");
    const s = suggestions.find((x) => x.id === "soaker-soak");
    expect(s?.text?.includes("soakers")).toBe(true);
    expect(s?.text).toMatch(/~\d+s/);
  });

  test("an all-at-once plan hears about the reserve clock; an empty plan hears nothing", () => {
    const g = group({});
    expect(planSuggestions({ groups: [g], updatedAt: 0 }, "raid").some((s) => s.id === "no-timer")).toBe(true);
    expect(planSuggestions({ groups: [], updatedAt: 0 }, "raid")).toEqual([]);
  });

  test("overflow is reported as data, in a suggestion", () => {
    const plan = { groups: [group({ count: 60 })], updatedAt: 0 };
    const s = planSuggestions(plan, "raid", { bulwark: 50 }).find((x) => x.id === "overflow-bulwark");
    expect(s?.text?.includes("60")).toBe(true);
    expect(planOverflow(plan, { bulwark: 50 })).toEqual([{ type: "bulwark", placed: 60, available: 50 }]);
  });

  test("siege in front is legal here — it gets reads and suggestions, never a refusal", () => {
    // Owner ruling #3: "if somebody wants to put a bunch of siege in
    // front or put anything anywhere, THEY CAN." The plan module must
    // have no legality surface left: no warnings API, and a front-line
    // siege stack simply reads as what it is — fragile, brief, and
    // buying its seconds like any other soaker.
    const front = group({ id: "front", type: "thunder", count: 20, x: 0.75, y: 0.2, role: "MAIN", enterAtS: 30 });
    const plan = { groups: [front], updatedAt: 0 };
    const read = groupSoakRead(front, plan);
    expect(read.survivalPct <= 20).toBe(true);
    expect(read.secondsBought).toBeGreaterThan(0);
    for (const s of planSuggestions(plan, "raid")) {
      expect(s.text.toLowerCase().includes("judge")).toBe(false);
      expect(s.text.toLowerCase().includes("won't run")).toBe(false);
      expect(s.text.toLowerCase().includes("illegal")).toBe(false);
    }
  });
});

describe("the drive preview — phases and positions", () => {
  test("every type has a full phase arc ending at the preview duration", () => {
    for (const type of ["raid", "exploration", "response"] as const) {
      const phases = previewPhasesFor(type);
      expect(phases[0].fromS).toBe(0);
      expect(phases[phases.length - 1].toS).toBe(PREVIEW_DURATION_S);
      for (let i = 1; i < phases.length; i++) expect(phases[i].fromS).toBe(phases[i - 1].toS);
      expect(previewPhaseAt(type, 0).id).toBe(phases[0].id);
      expect(previewPhaseAt(type, PREVIEW_DURATION_S).id).toBe(phases[phases.length - 1].id);
    }
  });

  test("entry timers map into the plan-runs window, in order", () => {
    expect(previewEnterS(0, "raid")).toBe(40);
    expect(previewEnterS(240, "raid")).toBeGreaterThan(previewEnterS(120, "raid"));
    expect(previewEnterS(750, "raid") <= 66).toBe(true);
    expect(isTimedGroup(group({ enterAtS: 240 }))).toBe(true);
    expect(isTimedGroup(group({ enterAtS: 30 }))).toBe(false);
  });

  test("an on-time MAIN group musters south, advances to its post, then pushes at contact", () => {
    const g = group({ x: 0.75, y: 0.87 });
    const at0 = groupPositionAt(g, "raid", 0);
    expect(at0.y).toBeCloseTo(WORLD_H - 0.1, 5); // muster line
    const atApproach = groupPositionAt(g, "raid", 26);
    expect(atApproach.x).toBeCloseTo(0.75, 5);
    expect(atApproach.y).toBeCloseTo(0.87, 5); // the player's own post
    const atContact = groupPositionAt(g, "raid", 40);
    expect(atContact.y).toBeCloseTo(0.67, 5); // pushed north at contact
    const atFallback = groupPositionAt(g, "raid", 96);
    expect(atFallback.y).toBeGreaterThan(atContact.y); // fallback gives ground south
    const atEnd = groupPositionAt(g, "raid", PREVIEW_DURATION_S);
    expect(atEnd.y).toBeCloseTo(0.87, 5); // stands down at its post
  });

  test("a timed reserve waits ghosted at the muster line until its clock fires", () => {
    const g = group({ role: "RESERVE", type: "reaver", count: 8, x: 0.75, y: 1.23, enterAtS: 240 });
    const early = groupPositionAt(g, "raid", 20);
    expect(early.entered).toBe(false);
    expect(early.y).toBeCloseTo(WORLD_H - 0.1, 5);
    const late = groupPositionAt(g, "raid", 78);
    expect(late.entered).toBe(true);
    expect(late.y).toBeLessThan(1.0); // committed north by the end of the plan-runs window
  });

  test("a response formation starts ON POST — it is already home", () => {
    const g = group({ x: 0.75, y: 0.87 });
    const at0 = groupPositionAt(g, "response", 0);
    expect(at0.x).toBeCloseTo(0.75, 5);
    expect(at0.y).toBeCloseTo(0.87, 5);
  });

  test("soakers die on schedule in the preview while the timed force comes in behind them", () => {
    const soakers = group({ id: "soak", type: "reaver", count: 45, x: 0.75, y: 0.22, role: "FLANK_LEFT", enterAtS: 34 });
    const reserve = group({ id: "res", type: "bulwark", count: 10, x: 0.75, y: 1.23, role: "RESERVE", enterAtS: 240 });
    const plan = { groups: [soakers, reserve], updatedAt: 0 };
    const death = previewDeathS(soakers, plan, "raid");
    expect(death).not.toBeNull();
    expect(death!).toBeGreaterThan(30); // after the fighting reaches them
    expect(death!).toBeLessThan(96); // before the fallback completes
    const before = groupPositionAt(soakers, "raid", death! - 2, plan);
    expect(before.alive).toBe(true);
    const after = groupPositionAt(soakers, "raid", death! + 10, plan);
    expect(after.alive).toBe(false);
    // The dead stay where they fell — the position freezes at the death clock.
    const frozen = groupPositionAt(soakers, "raid", PREVIEW_DURATION_S, plan);
    expect(frozen.x).toBeCloseTo(after.x, 6);
    expect(frozen.y).toBeCloseTo(after.y, 6);
    // The wall behind them holds through the whole arc.
    expect(previewDeathS(reserve, plan, "raid")).toBeNull();
    // Without the plan context, nothing dies (edit-mode math stays simple).
    expect(groupPositionAt(soakers, "raid", PREVIEW_DURATION_S).alive).toBe(true);
  });

  test("an exploration force ends back at the muster line — home with the haul", () => {
    const g = group({ x: 0.75, y: 0.87 });
    const end = groupPositionAt(g, "exploration", PREVIEW_DURATION_S);
    expect(end.y).toBeCloseTo(WORLD_H - 0.1, 5);
  });

  test("tracks are well-formed: ordered, inside the field, deterministic", () => {
    const f = formationWith({ bulwark: 50, reaver: 40, longeye: 12, thunder: 6, warden: 10 });
    const plan = defaultPlanForFormation(f, 0);
    for (const type of ["raid", "exploration", "response"] as const) {
      for (const g of plan.groups) {
        const track = groupTrack(g, type);
        for (let i = 1; i < track.length; i++) expect(track[i].atS).toBeGreaterThan(track[i - 1].atS);
        for (let t = 0; t <= PREVIEW_DURATION_S; t += 7) {
          const p = groupPositionAt(g, type, t);
          expect(p.x >= 0.06).toBe(true);
          expect(p.x <= WORLD_W - 0.06).toBe(true);
          expect(p.y >= 0.06).toBe(true);
          expect(p.y <= WORLD_H - 0.06).toBe(true);
          expect(groupPositionAt(g, type, t)).toEqual(p);
        }
      }
    }
  });
});

describe("sanitizeFormationPlan — the server's clamp", () => {
  test("drops unknown classes/roles and bounds every number", () => {
    const plan = sanitizeFormationPlan(
      {
        groups: [
          { id: "a", type: "thunder", count: 4.9, x: 99, y: -5, role: "REAR", enterAtS: 99999 },
          { id: "b", type: "dragon", count: 3, x: 0.5, y: 0.5, role: "MAIN", enterAtS: 0 },
          { id: "c", type: "reaver", count: 3, x: 0.5, y: 0.5, role: "SIDEWAYS", enterAtS: 0 },
        ],
      },
      42,
    );
    expect(plan.updatedAt).toBe(42);
    expect(plan.groups).toHaveLength(1);
    expect(plan.groups[0].type).toBe("thunder");
    expect(plan.groups[0].count).toBe(4);
    expect(plan.groups[0].role).toBe("REAR");
    expect(plan.groups[0].x <= 1.47).toBe(true);
    expect(plan.groups[0].y >= 0.03).toBe(true);
    expect(plan.groups[0].enterAtS <= 3600).toBe(true);
  });

  test("garbage in, empty plan out", () => {
    expect(sanitizeFormationPlan(null, 1).groups).toEqual([]);
    expect(sanitizeFormationPlan({ groups: "nope" }, 1).groups).toEqual([]);
  });
});
