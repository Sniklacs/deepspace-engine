import { describe, expect, test } from "bun:test";
import {
  createFieldPack,
  ensureFieldPack,
  feedQuote,
  packCarriesModule,
  packDebitSupplies,
  packDrawModule,
  packLoadGood,
  packLoadSupplies,
  packStowMedpack,
  packStowModule,
  packTakeMedpack,
  packUnloadGood,
  packUnloadSupplies,
  restoreFieldPack,
  sanitizeFieldPack,
  snapshotFieldPack,
  PACK_GOOD_IDS,
} from "./field-pack";
import { CRATE_RESOURCE_IDS } from "../crates";
import { seedBuggyFromPack, usePackMedpack } from "./field-pack";
import { createBuggy, buggyFeedSupplies, GUN_FEED_CAP } from "./vehicles";
import { advance, newGame } from "../engine";
import type { GameState } from "../types";

describe("the field pack — the player's hands (Nov 26 2026)", () => {
  test("everything loadable: the pack's goods are the crate family minus supplies", () => {
    expect([...PACK_GOOD_IDS].sort()).toEqual(
      CRATE_RESOURCE_IDS.filter((id) => id !== "supplies").sort(),
    );
  });

  test("sanitize drops corruption, never resurrects it", () => {
    const p = sanitizeFieldPack({
      supplies: 12.9,
      goods: { embers: 3, bogus: 99, gas: -4 },
      medpacks: { standard: 2 },
      modules: ["md-1", "md-1", 7, "md-2"],
    });
    expect(p.supplies).toBe(12);
    expect(p.goods).toEqual({ embers: 3 });
    expect(p.medpacks).toEqual({ standard: 2, strong: 0 });
    expect(p.modules).toEqual(["md-1", "md-2"]);
    expect(sanitizeFieldPack(null)).toEqual(createFieldPack());
    expect(sanitizeFieldPack("junk")).toEqual(createFieldPack());
  });

  test("load moves stores → pack, never more than stores hold", () => {
    const pack = createFieldPack();
    const stores = { supplies: 30, embers: 5 };
    expect(packLoadSupplies(pack, stores, 50)).toBe(30);
    expect(pack.supplies).toBe(30);
    expect(stores.supplies).toBe(0);
    expect(packLoadGood(pack, stores, "embers", 3)).toBe(3);
    expect(pack.goods.embers).toBe(3);
    expect(stores.embers).toBe(2);
  });

  test("unload moves pack → stores and empties the pocket cleanly", () => {
    const pack = createFieldPack();
    const stores = { supplies: 0, embers: 0 };
    pack.supplies = 10;
    pack.goods.embers = 4;
    expect(packUnloadSupplies(pack, stores, 4)).toBe(4);
    expect(packUnloadGood(pack, stores, "embers", 99)).toBe(4);
    expect(pack.goods.embers).toBeUndefined();
    expect(stores).toEqual({ supplies: 4, embers: 4 });
  });

  test("feed quote states NEED / HAVE / SHORT", () => {
    expect(feedQuote(50, 30)).toEqual({ need: 50, have: 30, short: 20 });
    expect(feedQuote(50, 80)).toEqual({ need: 50, have: 80, short: 0 });
  });

  test("feed debit never takes more than the pack holds", () => {
    const pack = createFieldPack();
    pack.supplies = 7;
    expect(packDebitSupplies(pack, 20)).toBe(7);
    expect(pack.supplies).toBe(0);
  });

  test("medpacks ride in the pack and come out one at a time", () => {
    const pack = createFieldPack();
    expect(packTakeMedpack(pack, "standard")).toBe(false);
    packStowMedpack(pack, "standard", 2);
    expect(packTakeMedpack(pack, "standard")).toBe(true);
    expect(pack.medpacks.standard).toBe(1);
  });

  test("modules ride by identity — stow once, draw once", () => {
    const pack = createFieldPack();
    expect(packStowModule(pack, "md-9")).toBe(true);
    expect(packStowModule(pack, "md-9")).toBe(false);
    expect(packCarriesModule(pack, "md-9")).toBe(true);
    expect(packDrawModule(pack, "md-9")).toBe(true);
    expect(packDrawModule(pack, "md-9")).toBe(false);
  });

  test("THE SNAPSHOT SEAM: snapshot is detached; restore sanitizes", () => {
    const pack = createFieldPack();
    pack.supplies = 40;
    pack.goods.gas = 6;
    pack.modules.push("md-1");
    const snap = snapshotFieldPack(pack);
    pack.supplies = 0;
    pack.modules.length = 0;
    expect(snap.supplies).toBe(40);
    expect(snap.modules).toEqual(["md-1"]);
    expect(restoreFieldPack(snap)).toEqual(snap);
    expect(restoreFieldPack({ supplies: -3 })).toEqual(createFieldPack());
  });

  test("FEED SUPPLIES — pack → buggy seeds her gun feed, capped aboard", () => {
    const pack = createFieldPack();
    pack.supplies = 100;
    const buggy = createBuggy(0, 0, 0);
    buggy.feedSupplies = GUN_FEED_CAP - 30; // room for 30
    const r = seedBuggyFromPack(pack, buggy, 50);
    expect(r.moved).toBe(30);
    expect(buggyFeedSupplies(buggy)).toBe(GUN_FEED_CAP);
    expect(pack.supplies).toBe(70);
    // Full aboard: refuses plainly, moves nothing.
    const r2 = seedBuggyFromPack(pack, buggy, 10);
    expect(r2.moved).toBe(0);
    expect(r2.error).toContain("full");
    // Empty pack: NEED / HAVE / SHORT in the refusal.
    const dry = createFieldPack();
    buggy.feedSupplies = 0;
    const r3 = seedBuggyFromPack(dry, buggy, 40);
    expect(r3.moved).toBe(0);
    expect(r3.error).toContain("HAVE 0");
    expect(r3.error).toContain("SHORT 40");
    // A wreck eats nothing.
    buggy.destroyed = true;
    pack.supplies = 10;
    expect(seedBuggyFromPack(pack, buggy, 10).moved).toBe(0);
  });

  test("USE from the pack: a medpack heals where you stand; a refusal refunds the pack", () => {
    const T0 = 1_900_000_000_000;
    const st: GameState = newGame("Medic", "draconians", T0);
    advance(st, T0);
    const cohorts = st.troops!.home.roster.cohorts;
    cohorts.push({ id: "c-w", type: "bulwark", count: 10, wounded: 2 } as unknown as (typeof cohorts)[number]);
    const pack = createFieldPack();
    packStowMedpack(pack, "standard", 1);
    const res = usePackMedpack(st, pack, { cohortId: "c-w" }, "standard");
    expect(res.ok).toBe(true);
    expect(pack.medpacks.standard).toBe(0);
    expect(st.medpacks ?? 0).toBe(0); // the colony stack was only a pass-through
    expect(cohorts.find((c) => c.id === "c-w")!.wounded).toBe(1);
    // Nobody wounded in the named cohort → refusal, pack keeps its medpack.
    packStowMedpack(pack, "standard", 1);
    cohorts.length = 0;
    cohorts.push({ id: "c-h", type: "bulwark", count: 10, wounded: 0 } as unknown as (typeof cohorts)[number]);
    const res2 = usePackMedpack(st, pack, { cohortId: "c-h" }, "standard");
    expect(res2.ok).toBe(false);
    expect(pack.medpacks.standard).toBe(1);
    // An empty pack refuses before the judge is ever asked.
    const dry = createFieldPack();
    expect(usePackMedpack(st, dry, { cohortId: "c-w" }, "standard").ok).toBe(false);
  });

  test("ensureFieldPack get-or-creates on a state-shaped holder", () => {
    const holder: { fieldPack?: unknown } = {};
    const pack = ensureFieldPack(holder);
    expect(pack).toEqual(createFieldPack());
    expect(holder.fieldPack).toBe(pack);
  });
});
