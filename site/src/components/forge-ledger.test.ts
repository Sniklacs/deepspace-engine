// forge-ledger.test.ts — regression pin for the Ledger Rule on the Forge
// recipe card (owner, Oct 22 2026). The Oct 22 fix wave noted: when a
// roll is locked, the card's button showed ONLY the lock reason — the
// shared ActionButton renders reason INSTEAD OF sub when locked — so the
// cost numerals vanished exactly when a player was planning toward the
// unlock. The Ledger Rule: hold / cost / remains readable before any
// tap. The locked card now carries both lines: cost first, reason under
// it. Source-pins follow the warroom-laws.test.ts precedent.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const forge = readFileSync(join(HERE, "ForgeViews.tsx"), "utf-8");

describe("ledger rule — a locked Forge recipe card shows cost AND reason", () => {
  test("the cost line is hoisted once and feeds both states", () => {
    expect(forge.includes('const costSub = t("forge.rollSub", {')).toBe(true);
    expect(forge.includes("sub={costSub}")).toBe(true);
  });

  test("the locked reason composes the cost line above the lock reason", () => {
    expect(forge.includes("locked && reason ? (")).toBe(true);
    expect(forge.includes("{costSub}")).toBe(true);
    expect(forge.includes('<span className="block">{reason}</span>')).toBe(true);
  });

  test("the roll button receives the composed locked reason", () => {
    expect(forge.includes("reason={lockedReason}")).toBe(true);
    expect(forge.includes("reason={reason}")).toBe(false);
  });
});
