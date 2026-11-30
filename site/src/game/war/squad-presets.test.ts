// SQUAD PRESETS (owner Nov 26 2026) — a standing squad saves WITH
// its module: the preset records the part's LINES, never the part;
// apply is pre-flighted whole (roster + a loose matching part) and
// refuses with NEED / HAVE / SHORT, nothing moved.
import { describe, expect, test } from "bun:test";
import type { GameState } from "../types";
import {
  applySquadPresetChange,
  ensureSquadPresets,
  sanitizeSquadPresetBook,
  squadPresetModuleLabel,
  type SquadPresetBook,
} from "./squad-presets";
import { emptySquadBook, setSquadPicksInBook, squadOf, type SquadBook } from "./squads";
import { addCohort, emptyRoster, type TroopRoster } from "./troops";
import {
  fitModifierPart,
  grantModifierPart,
  looseParts,
  partFittedOn,
  unfitModifierPart,
} from "../modifiers";
import { PRESET_CAP, PRESET_NAME_MAX } from "../vehicle-loadouts";

function fakeState(): GameState {
  return {} as GameState;
}

function rosterWith(spec: [string, number, number][]): TroopRoster {
  const r = emptyRoster();
  for (const [type, tier, count] of spec) {
    addCohort(r, type as never, count, 1000, 0, tier as never);
  }
  return r;
}

const RICH = (): TroopRoster => rosterWith([["bulwark", 1, 40], ["reaver", 1, 40]]);

function bookWith(vector: "MAIN" | "FLANK_LEFT", picks: { type: string; tier: number; count: number }[], roster: TroopRoster): SquadBook {
  const r = setSquadPicksInBook(emptySquadBook(), vector, picks as never, roster);
  if (!r.ok) throw new Error(r.error);
  return r.book;
}

/** A state whose MAIN squad fields 5 bulwarks and wears Heavy Bolts,
 *  with the preset "Hammers" saved from it. */
function savedHammers() {
  const st = fakeState();
  const roster = RICH();
  let book = bookWith("MAIN", [{ type: "bulwark", tier: 1, count: 5 }], roster);
  const part = grantModifierPart(st, ["mod-heavy-bolts"])!;
  fitModifierPart(st, part.id, { kind: "squad", ref: "MAIN" });
  const saved = applySquadPresetChange(st, book, { type: "save-preset", vector: "MAIN", name: "Hammers" }, roster);
  expect(saved.ok).toBe(true);
  return { st, roster, book, part };
}

describe("save — the paper snapshot", () => {
  test("the preset records picks + the module's lines, never the part itself", () => {
    const { st, part } = savedHammers();
    const book: SquadPresetBook = ensureSquadPresets(st);
    const preset = book.presets["Hammers"];
    expect(preset.picks).toEqual([{ type: "bulwark", tier: 1, count: 5 }]);
    expect(preset.module).toEqual({ lines: ["mod-heavy-bolts"], remnant: false });
    expect(JSON.stringify(preset)).not.toContain(part.id);
    expect(squadPresetModuleLabel(preset.module!)).toBe("Heavy Bolts");
  });

  test("a bare squad saves with no module", () => {
    const st = fakeState();
    const roster = RICH();
    const book = bookWith("MAIN", [{ type: "reaver", tier: 1, count: 3 }], roster);
    expect(applySquadPresetChange(st, book, { type: "save-preset", vector: "MAIN", name: "Plain" }, roster).ok).toBe(true);
    expect(ensureSquadPresets(st).presets["Plain"].module).toBeNull();
  });
});

describe("apply — whole or not at all", () => {
  test("apply restamps the picks and fits the loose part carrying the lines", () => {
    const { st, roster, part } = savedHammers();
    // Drift the live squad away: different picks, part back in cargo.
    let book = bookWith("MAIN", [{ type: "reaver", tier: 1, count: 2 }], roster);
    unfitModifierPart(st, { kind: "squad", ref: "MAIN" });
    const r = applySquadPresetChange(st, book, { type: "apply-preset", vector: "MAIN", name: "Hammers" }, roster);
    expect(r.ok).toBe(true);
    book = r.book!;
    expect(squadOf(book, "MAIN").picks).toEqual([{ type: "bulwark", tier: 1, count: 5 }]);
    expect(partFittedOn(st, { kind: "squad", ref: "MAIN" })?.id).toBe(part.id);
  });

  test("apply swaps the standing part back to cargo in the same motion", () => {
    const { st, roster, part } = savedHammers();
    const other = grantModifierPart(st, ["mod-march-order"])!;
    unfitModifierPart(st, { kind: "squad", ref: "MAIN" });
    fitModifierPart(st, other.id, { kind: "squad", ref: "MAIN" });
    const book = bookWith("MAIN", [{ type: "reaver", tier: 1, count: 2 }], roster);
    const r = applySquadPresetChange(st, book, { type: "apply-preset", vector: "MAIN", name: "Hammers" }, roster);
    expect(r.ok).toBe(true);
    expect(partFittedOn(st, { kind: "squad", ref: "MAIN" })?.id).toBe(part.id);
    expect(looseParts(st).map((p) => p.id)).toContain(other.id);
  });

  test("a preset saved from MAIN stamps onto another vector", () => {
    const { st, roster } = savedHammers();
    unfitModifierPart(st, { kind: "squad", ref: "MAIN" });
    const book = emptySquadBook();
    const r = applySquadPresetChange(st, book, { type: "apply-preset", vector: "FLANK_LEFT", name: "Hammers" }, roster);
    expect(r.ok).toBe(true);
    expect(squadOf(r.book!, "FLANK_LEFT").picks).toEqual([{ type: "bulwark", tier: 1, count: 5 }]);
    expect(partFittedOn(st, { kind: "squad", ref: "FLANK_LEFT" })).not.toBeNull();
  });

  test("a bare preset stamps the squad bare — the standing part returns to cargo", () => {
    const st = fakeState();
    const roster = RICH();
    let book = bookWith("MAIN", [{ type: "reaver", tier: 1, count: 3 }], roster);
    expect(applySquadPresetChange(st, book, { type: "save-preset", vector: "MAIN", name: "Plain" }, roster).ok).toBe(true);
    const part = grantModifierPart(st, ["mod-heavy-bolts"])!;
    fitModifierPart(st, part.id, { kind: "squad", ref: "MAIN" });
    book = bookWith("MAIN", [{ type: "bulwark", tier: 1, count: 1 }], roster);
    const r = applySquadPresetChange(st, book, { type: "apply-preset", vector: "MAIN", name: "Plain" }, roster);
    expect(r.ok).toBe(true);
    expect(partFittedOn(st, { kind: "squad", ref: "MAIN" })).toBeNull();
    expect(looseParts(st).map((p) => p.id)).toContain(part.id);
    expect(squadOf(r.book!, "MAIN").picks).toEqual([{ type: "reaver", tier: 1, count: 3 }]);
  });

  test("no loose part carrying the lines: refused with the ledger, nothing moves", () => {
    const { st, roster, part } = savedHammers();
    // The only Heavy Bolts part is FITTED elsewhere — not loose.
    unfitModifierPart(st, { kind: "squad", ref: "MAIN" });
    fitModifierPart(st, part.id, { kind: "squad", ref: "RESERVE" });
    const book = bookWith("MAIN", [{ type: "reaver", tier: 1, count: 2 }], roster);
    const r = applySquadPresetChange(st, book, { type: "apply-preset", vector: "MAIN", name: "Hammers" }, roster);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.ledger).toEqual([{ label: "A loose part carrying Heavy Bolts", need: 1, have: 0, short: 1 }]);
    }
    expect(squadOf(book, "MAIN").picks).toEqual([{ type: "reaver", tier: 1, count: 2 }]);
    expect(partFittedOn(st, { kind: "squad", ref: "RESERVE" })?.id).toBe(part.id);
  });

  test("a roster too small for the picks: refused, the module never moves", () => {
    const { st, part } = savedHammers();
    unfitModifierPart(st, { kind: "squad", ref: "MAIN" });
    const poor = rosterWith([["bulwark", 1, 2]]);
    const r = applySquadPresetChange(st, emptySquadBook(), { type: "apply-preset", vector: "MAIN", name: "Hammers" }, poor);
    expect(r.ok).toBe(false);
    expect(looseParts(st).map((p) => p.id)).toContain(part.id);
  });

  test("a remnant's paper wants a remnant: a whole part with the same lines does not satisfy it", () => {
    const st = fakeState();
    const roster = RICH();
    const book = bookWith("MAIN", [{ type: "bulwark", tier: 1, count: 5 }], roster);
    const remnant = grantModifierPart(st, ["mod-heavy-bolts"], { remnant: true })!;
    fitModifierPart(st, remnant.id, { kind: "squad", ref: "MAIN" });
    expect(applySquadPresetChange(st, book, { type: "save-preset", vector: "MAIN", name: "Ashen" }, roster).ok).toBe(true);
    unfitModifierPart(st, { kind: "squad", ref: "MAIN" });
    // Swap the remnant out of reach (fitted on another squad) and
    // leave only a WHOLE Heavy Bolts loose: the paper refuses it.
    fitModifierPart(st, remnant.id, { kind: "squad", ref: "RESERVE" });
    grantModifierPart(st, ["mod-heavy-bolts"]);
    const refused = applySquadPresetChange(st, emptySquadBook(), { type: "apply-preset", vector: "MAIN", name: "Ashen" }, roster);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.ledger?.[0].label).toContain("(remnant)");
    // The remnant itself, loose again, satisfies its own paper.
    unfitModifierPart(st, { kind: "squad", ref: "RESERVE" });
    const ok = applySquadPresetChange(st, emptySquadBook(), { type: "apply-preset", vector: "MAIN", name: "Ashen" }, roster);
    expect(ok.ok).toBe(true);
    expect(partFittedOn(st, { kind: "squad", ref: "MAIN" })?.id).toBe(remnant.id);
  });
});

describe("the family's discipline, mirrored", () => {
  test("names run to 40; the book holds 25; rename and delete ride the door", () => {
    const st = fakeState();
    const roster = RICH();
    const book = bookWith("MAIN", [{ type: "bulwark", tier: 1, count: 1 }], roster);
    expect(applySquadPresetChange(st, book, { type: "save-preset", vector: "MAIN", name: "x".repeat(PRESET_NAME_MAX + 1) }, roster).ok).toBe(false);
    for (let i = 1; i <= PRESET_CAP; i++) {
      expect(applySquadPresetChange(st, book, { type: "save-preset", vector: "MAIN", name: `Fit ${i}` }, roster).ok).toBe(true);
    }
    expect(applySquadPresetChange(st, book, { type: "save-preset", vector: "MAIN", name: "One Too Many" }, roster).ok).toBe(false);
    expect(applySquadPresetChange(st, book, { type: "save-preset", vector: "MAIN", name: "Fit 1" }, roster).ok).toBe(true); // re-save at cap
    expect(applySquadPresetChange(st, book, { type: "rename-preset", name: "Fit 1", to: "Fit 2" }, roster).ok).toBe(false); // clash
    expect(applySquadPresetChange(st, book, { type: "rename-preset", name: "Fit 1", to: "First" }, roster).ok).toBe(true);
    expect(Object.keys(ensureSquadPresets(st).presets)[0]).toBe("First"); // order stands
    expect(applySquadPresetChange(st, book, { type: "delete-preset", name: "First" }, roster).ok).toBe(true);
    expect(applySquadPresetChange(st, book, { type: "apply-preset", vector: "MAIN", name: "First" }, roster).ok).toBe(false);
  });

  test("the sanitizer sheds over-long names, unknown lines, and trims to the cap", () => {
    const raw = {
      presets: {
        ["z".repeat(PRESET_NAME_MAX + 5)]: { picks: [], module: null },
        Good: { picks: [{ type: "bulwark", tier: 1, count: 2 }], module: { lines: ["mod-heavy-bolts", "mod-nope"], remnant: false } },
        BadLines: { picks: [], module: { lines: ["mod-nope"], remnant: false } },
      },
    };
    const clean = sanitizeSquadPresetBook(raw);
    expect(clean.presets["z".repeat(PRESET_NAME_MAX + 5)]).toBeUndefined();
    expect(clean.presets["Good"].module).toEqual({ lines: ["mod-heavy-bolts"], remnant: false });
    expect(clean.presets["BadLines"].module).toBeNull();
    const big: Record<string, unknown> = {};
    for (let i = 1; i <= PRESET_CAP + 3; i++) big[`Fit ${i}`] = { picks: [], module: null };
    expect(Object.keys(sanitizeSquadPresetBook({ presets: big }).presets).length).toBe(PRESET_CAP);
  });
});
