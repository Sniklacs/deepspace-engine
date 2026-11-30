// operations-worlds-notice.test.ts — pins for the WORLD RANKINGS inside
// Operations (restored Nov 30 2026, window-watch batch): the Nov 23–25
// Operations fold MOVED the CircuitPage Top-10 leaderboard ("The World's
// Notice", engine.contributionRanking) and the Hall of Records into the
// Operations Room — the fold moves the board, it never deletes the
// records. These pins fail if the board is ever unwired from Operations
// again. Assertions use .includes() only — never toContain-family.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const ops = read("OperationsRoom.tsx");
const circuit = read("../CircuitPage.tsx");
const api = read("../../game/api.ts");
const engine = read("../../game/engine.ts");

describe("the records themselves still exist", () => {
  test("engine.contributionRanking is the ranking source", () => {
    expect(engine.includes("export function contributionRanking")).toBe(true);
  });
  test("the API serves the ranking and the full record directory from it", () => {
    expect(api.includes("engine.contributionRanking(states)")).toBe(true);
    expect(api.includes("recordDirectoryFromRanking(engine.contributionRanking(colonies))")).toBe(true);
  });
  test("CircuitPage's own Top-10 leaderboard still stands (the source the fold moved)", () => {
    expect(circuit.includes('{/* Top-10 leaderboard */}')).toBe(true);
    expect(circuit.includes('t("circuit.top10", "— top 10 colonies")')).toBe(true);
  });
});

describe("Operations renders the board", () => {
  test("WorldsNotice is mounted inside OperationsRoom", () => {
    expect(ops.includes("<WorldsNotice state={state} token={token} />")).toBe(true);
    expect(ops.includes('data-testid="ops-worlds-notice"')).toBe(true);
  });
  test("it reads the ranking and the directory through the API", () => {
    expect(ops.includes("getContributionFn({ data: { token } })")).toBe(true);
    expect(ops.includes("getRecordDirectoryFn({ data: { token } })")).toBe(true);
  });
  test("it renders your rank, the top-10 rows, and member facts", () => {
    expect(ops.includes('t("circuit.yourRank", "Your rank")')).toBe(true);
    expect(ops.includes("view?.leaders ?? []")).toBe(true);
    expect(ops.includes('data-testid="ops-member-facts"')).toBe(true);
    expect(ops.includes('data-testid="ops-full-record"')).toBe(true);
  });
  test("the Hall of Records renders inside Operations with search and My record", () => {
    expect(ops.includes('t("record.hallTitle", "The Hall of Records")')).toBe(true);
    expect(ops.includes('data-testid="ops-my-record"')).toBe(true);
    expect(ops.includes("<PlayerRecordSheet")).toBe(true);
  });
});
