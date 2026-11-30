// oracle-hall.test.ts — regression pins for the Oracle Hall (owner, Oct
// 22 2026, design/oracle-standing.md): the Oracles' own door, their own
// Hall, standing + improvement path, and the petition button that is
// ALWAYS there with its gate explained in one line (Button-Is-Always-
// There law). Source-pins follow the forge-ledger / warroom-laws
// precedent; behavior is proven by the driven probe (flow-check/
// oracle-check.mjs) and the engine suite (game/oracle-audience.test.ts).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (p: string) => readFileSync(join(HERE, p), "utf-8");
const hall = read("OracleHall.tsx");
const door = read("OracleHallDoorButton.tsx");
const ribbon = read("shell/Ribbon.tsx");
const play = read("../routes/play.tsx");
const api = read("../game/api.ts");

describe("the Oracle Hall — door, room, wiring", () => {
  test("the door rides the ribbon's pinned cluster beside the Game Hall door", () => {
    expect(ribbon.includes("OracleHallDoorButton")).toBe(true);
    expect(ribbon.includes("<OracleHallDoorButton onClick={onOracle} />")).toBe(true);
  });

  // RE-PINNED Nov 12 2026 (small-buttons pass, geometry only): the
  // door's fixed 44px became the compact standard's .btn-std (36px at
  // dial 1, dial-priced) by the owner's small-screen order. Labelled
  // and reads-as-a-door stand as pinned.
  test("the door meets the Button Law: labelled, the compact standard, reads as a door", () => {
    expect(door.includes('data-testid="oracle-hall-door"')).toBe(true);
    expect(door.includes("btn-std")).toBe(true);
    expect(door.includes('t("oracle.door"')).toBe(true);
    expect(door.includes('t("oracle.doorShort"')).toBe(true);
  });

  test("play mounts the Hall overlay behind its own door", () => {
    expect(play.includes("onOracle={() => { setOracleOpen(true); sound.click(); }}")).toBe(true);
    expect(play.includes("<OracleHallOverlay")).toBe(true);
  });

  test("the Hall wears its own skin — the Oracle's Blessing banner", () => {
    expect(hall.includes('image="/art/banners/oracles-blessing.webp"')).toBe(true);
    expect(hall.includes('data-testid="oracle-hall"')).toBe(true);
    expect(hall.includes("buildOracleStanding")).toBe(true);
  });
});

describe("the petition — always there, gate explained, ding in the open", () => {
  test("the petition button renders for every Oracle, locked or not", () => {
    expect(hall.includes("oracle-petition-")).toBe(true);
    expect(hall.includes("locked={petitionLocked}")).toBe(true);
    expect(hall.includes("reason={petitionReason}")).toBe(true);
  });

  test("the gates are one line each: unmet, and resting", () => {
    expect(hall.includes('t("oracle.audienceGateMet"')).toBe(true);
    expect(hall.includes('t("oracle.audienceGateRest"')).toBe(true);
  });

  test("the receipt shows acceptance, refusal, and the ding", () => {
    expect(hall.includes("oracle-receipt-")).toBe(true);
    expect(hall.includes('t("oracle.receiptAccepted"')).toBe(true);
    expect(hall.includes('t("oracle.receiptDeclined"')).toBe(true);
    expect(hall.includes('t("oracle.receiptDing"')).toBe(true);
  });

  test("the ding record is a standing section of the Hall", () => {
    expect(hall.includes('data-testid="oracle-ding-record"')).toBe(true);
    expect(hall.includes('t("oracle.dingLine"')).toBe(true);
  });

  test("the improvement doors are real: donate, cleanse, Go buttons", () => {
    expect(hall.includes("oracleDonateFn")).toBe(true);
    expect(hall.includes("oracleCleanseFn")).toBe(true);
    expect(hall.includes("oracle-go-heroes-")).toBe(true);
    expect(hall.includes("oracle-go-world-")).toBe(true);
    // Go buttons meet the 44px floor too.
    expect(hall.includes("min-h-[44px] flex-none items-center rounded-xl border border-line bg-surf-3")).toBe(true);
  });

  test("the server mails the ding — a ding the player cannot see never happened", () => {
    expect(api.includes("oracleAudienceFn")).toBe(true);
    expect(api.includes("res.dinged")).toBe(true);
    expect(api.includes("has marked your standing down")).toBe(true);
  });
});
