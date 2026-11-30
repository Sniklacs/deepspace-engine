import { describe, expect, test } from "bun:test";
import {
  applyPackKit,
  applyPackKitChange,
  deletePackKit,
  ensurePackKits,
  renamePackKit,
  sanitizePackKitBook,
  savePackKit,
} from "./pack-kits";
import { ensureFieldPack, packLoadGood, packLoadSupplies, packStowMedpack, packStowModule } from "./field-pack";
import { newGame } from "../engine";
import type { GameState } from "../types";
import type { ModuleItem } from "../modules";

const T0 = 1_700_000_000_000;

function freshState(): GameState {
  const st: GameState = newGame("Quartermaster", "draconians", T0);
  st.resources = { supplies: 500, embers: 40, gas: 25 } as GameState["resources"];
  st.medpacks = 3;
  st.medpacksStrong = 1;
  st.modules = [];
  return st;
}

function moduleItem(id: string, location: ModuleItem["location"] = "cradle"): ModuleItem {
  return {
    id,
    line: "sensor-core",
    tier: 1,
    name: `Module ${id}`,
    stats: {},
    power: 1,
    condition: 100,
    warplateSpent: 0,
    suppliesSpent: 0,
    embersSpent: 0,
    ownerId: "p1",
    ownerName: "Quartermaster",
    location,
    locationSince: T0,
  } as unknown as ModuleItem;
}

describe("backpack presets — pack kits (Nov 26 2026)", () => {
  test("save snapshots the standing pack; the snapshot is detached paper", () => {
    const st = freshState();
    const pack = ensureFieldPack(st);
    packLoadSupplies(pack, st.resources, 120);
    packLoadGood(pack, st.resources, "embers", 10);
    packStowMedpack(pack, "standard", 2);
    const res = savePackKit(st, "Field kit");
    expect(res.ok).toBe(true);
    const book = ensurePackKits(st);
    expect(book.presets["Field kit"].pack.supplies).toBe(120);
    expect(book.presets["Field kit"].pack.goods.embers).toBe(10);
    expect(book.presets["Field kit"].pack.medpacks.standard).toBe(2);
    // Mutating the standing pack never edits the paper.
    packLoadSupplies(pack, st.resources, 50);
    expect(ensurePackKits(st).presets["Field kit"].pack.supplies).toBe(120);
  });

  test("name + cap discipline rides the family law", () => {
    const st = freshState();
    expect(savePackKit(st, "   ").ok).toBe(false);
    expect(savePackKit(st, "x".repeat(41)).ok).toBe(false);
    expect(savePackKit(st, "x".repeat(40)).ok).toBe(true);
  });

  test("apply swaps whole: standing pack returns, kit loads, stores settle", () => {
    const st = freshState();
    // NOTE: every ensure returns the record's current object — the
    // tests re-ensure after each book verb, as the doors do.
    let pack = ensureFieldPack(st);
    // Save a kit: 100 supplies, 10 embers, 1 standard medpack.
    packLoadSupplies(pack, st.resources, 100);
    packLoadGood(pack, st.resources, "embers", 10);
    packStowMedpack(pack, "standard", 1);
    st.medpacks = (st.medpacks ?? 0) - 1;
    expect(savePackKit(st, "Patrol").ok).toBe(true);
    // Change the standing pack: everything back, then a different load.
    pack = ensureFieldPack(st);
    pack.supplies = 0;
    pack.goods = {};
    pack.medpacks = { standard: 0, strong: 0 };
    st.resources = { supplies: 500, embers: 40, gas: 25 } as GameState["resources"];
    st.medpacks = 3;
    packLoadGood(pack, st.resources, "gas", 20);
    // Apply: the 20 gas returns to stores; the kit's load comes out.
    const res = applyPackKit(st, "Patrol", T0 + 1000);
    expect(res.ok).toBe(true);
    pack = ensureFieldPack(st);
    expect(pack.supplies).toBe(100);
    expect(pack.goods).toEqual({ embers: 10 });
    expect(pack.medpacks.standard).toBe(1);
    expect((st.resources as unknown as Record<string, number>).gas).toBe(25);
    expect((st.resources as unknown as Record<string, number>).supplies).toBe(400);
    expect((st.resources as unknown as Record<string, number>).embers).toBe(30);
    expect(st.medpacks).toBe(2);
  });

  test("apply counts what the standing pack gives back — no false refusal", () => {
    const st = freshState();
    const pack = ensureFieldPack(st);
    packLoadSupplies(pack, st.resources, 200);
    expect(savePackKit(st, "Heavy").ok).toBe(true);
    // Stores now hold 300; the kit needs 200 — all of it is on the back.
    const res = applyPackKit(st, "Heavy", T0);
    expect(res.ok).toBe(true);
    expect(pack.supplies).toBe(200);
  });

  test("apply refuses whole with a NEED / HAVE / SHORT ledger when stores run short", () => {
    const st = freshState();
    let pack = ensureFieldPack(st);
    packLoadGood(pack, st.resources, "embers", 40);
    expect(savePackKit(st, "Ember run").ok).toBe(true);
    // Burn the embers out of the world entirely.
    pack = ensureFieldPack(st);
    pack.goods = {};
    st.resources = { supplies: 500, embers: 5, gas: 25 } as GameState["resources"];
    const res = applyPackKit(st, "Ember run", T0);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.ledger).toEqual([{ label: "Embers", need: 40, have: 5, short: 35 }]);
    }
    // Nothing moved.
    pack = ensureFieldPack(st);
    expect(pack.goods).toEqual({});
    expect(pack.supplies).toBe(0);
  });

  test("modules ride by identity: racks → pack on apply, pack → racks on swap-out", () => {
    const st = freshState();
    st.modules = [moduleItem("md-1"), moduleItem("md-2")];
    let pack = ensureFieldPack(st);
    packStowModule(pack, "md-1");
    st.modules[0].location = "field";
    expect(savePackKit(st, "Sensor").ok).toBe(true);
    // Swap the standing pack to md-2 only.
    pack = ensureFieldPack(st);
    pack.modules = ["md-2"];
    st.modules[0].location = "cradle";
    st.modules[1].location = "field";
    const res = applyPackKit(st, "Sensor", T0 + 5);
    expect(res.ok).toBe(true);
    pack = ensureFieldPack(st);
    expect(pack.modules).toEqual(["md-1"]);
    expect(st.modules[0].location).toBe("field");
    expect(st.modules[1].location).toBe("cradle");
  });

  test("a module gone, worn, listed or in transit refuses the whole swap", () => {
    const st = freshState();
    st.modules = [moduleItem("md-1")];
    let pack = ensureFieldPack(st);
    packStowModule(pack, "md-1");
    st.modules[0].location = "field";
    expect(savePackKit(st, "Sensor").ok).toBe(true);
    pack = ensureFieldPack(st);
    pack.modules = [];
    st.modules = [];
    expect(applyPackKit(st, "Sensor", T0).ok).toBe(false);
    st.modules = [moduleItem("md-1", "transit")];
    expect(applyPackKit(st, "Sensor", T0).ok).toBe(false);
    pack = ensureFieldPack(st);
    expect(pack.modules).toEqual([]);
  });

  test("rename + strike keep the family's order and words", () => {
    const st = freshState();
    savePackKit(st, "Alpha");
    savePackKit(st, "Beta");
    expect(renamePackKit(st, "Alpha", "Beta").ok).toBe(false);
    expect(renamePackKit(st, "Alpha", "Alpha Prime").ok).toBe(true);
    expect(Object.keys(ensurePackKits(st).presets)).toEqual(["Alpha Prime", "Beta"]);
    expect(deletePackKit(st, "Beta").ok).toBe(true);
    expect(deletePackKit(st, "Beta").ok).toBe(false);
    expect(Object.keys(ensurePackKits(st).presets)).toEqual(["Alpha Prime"]);
  });

  test("the change door dispatches all four verbs", () => {
    const st = freshState();
    expect(applyPackKitChange(st, { type: "save-kit", name: "Door" }, T0).ok).toBe(true);
    expect(applyPackKitChange(st, { type: "apply-kit", name: "Door" }, T0).ok).toBe(true);
    expect(applyPackKitChange(st, { type: "rename-kit", name: "Door", to: "Gate" }, T0).ok).toBe(true);
    expect(applyPackKitChange(st, { type: "delete-kit", name: "Gate" }, T0).ok).toBe(true);
  });

  test("sanitize drops corrupt kits, over-long names, and trims to the cap", () => {
    const book = sanitizePackKitBook({
      presets: {
        Good: { pack: { supplies: 7, goods: { embers: 2 }, modules: ["md-1"] } },
        ["x".repeat(41)]: { pack: { supplies: 1 } },
        Junk: "not a kit",
        Also: { pack: null },
      },
    });
    expect(Object.keys(book.presets)).toEqual(["Good", "Also"]);
    expect(book.presets["Good"].pack.supplies).toBe(7);
    expect(book.presets["Also"].pack.supplies).toBe(0);
    expect(sanitizePackKitBook(null)).toEqual({ presets: {} });
    expect(sanitizePackKitBook("junk")).toEqual({ presets: {} });
  });
});
