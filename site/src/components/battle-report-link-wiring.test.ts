// battle-report-link-wiring.test.ts — wiring pins for the battle
// report ↔ battle design link (owner, Nov 29 2026). Source pins in
// the ReportDoors.test.ts precedent: they guard the WIRING (each
// report surface renders the door, the view carries the back path
// and the tribute rail) — the read ladder's behavior is pinned by
// game/battle-report-link.test.ts, and the driven journey by the
// flow drive, never by these strings.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (f: string) => readFileSync(join(HERE, f), "utf-8");
const readGame = (f: string) => readFileSync(join(HERE, "..", "game", f), "utf-8");

describe("the door stands on every battlefield report surface", () => {
  test("the shared door resolves the read and stands gated when no trace survives", () => {
    const src = read("BattleReportDoor.tsx");
    expect(src).toContain("resolveBattleRead");
    expect(src).toContain("-battle-door");
    expect(src).toContain("brbattle.door");
    expect(src).toContain("brbattle.noRecord");
  });

  test("the after-action shelf's battle reports carry the door, and the view stacks above it", () => {
    const src = read("AfterActionShelf.tsx");
    expect(src).toContain("<BattleReportDoor");
    expect(src).toContain('surface: "shelf"');
    expect(src).toContain("battleId={r.opId}");
    expect(src).toContain("<BattleReportBattleView");
    expect(src).toContain("onBack={() => setBattleOrigin(null)}");
  });

  test("the mail face carries the door for battle reports only (raid wires stand none)", () => {
    const src = read("BattleReportMail.tsx");
    expect(src).toContain("<BattleReportDoor");
    expect(src).toContain('surface: "mail"');
    expect(src).toContain("report.shapeSource != null");
    expect(src).toContain('tone="cream"');
    expect(src).toContain("<BattleReportBattleView");
  });

  test("the mailbox hands the mail face its state and the message id (the back path's memory)", () => {
    const src = read("Mailbox.tsx");
    expect(src).toContain("state={state} mailMessageId={openMsg.id}");
  });

  test("the Battles tab's log rows and resolved card both carry the door", () => {
    const src = read("BattlesTab.tsx");
    expect(src).toContain('surface: "battles-log"');
    expect(src).toContain('surface: "battles-resolved"');
    expect(src).toContain("<BattleReportDoor");
    expect(src).toContain("<BattleReportBattleView");
  });
});

describe("the battle view carries the fight and the way back", () => {
  test("the back button names its seat from the origin and fires onBack", () => {
    const src = read("BattleReportBattleView.tsx");
    expect(src).toContain('data-testid="brbattle-back"');
    expect(src).toContain("backKeyForOrigin(origin)");
    expect(src).toContain("onBack()");
  });

  test("the truest read stands: captured replay player, else the field view of the record", () => {
    const src = read("BattleReportBattleView.tsx");
    expect(src).toContain("BattleReplayViewer");
    expect(src).toContain("<BattleReplay battle={battle}");
    expect(src).toContain('data-testid="brbattle-watch-capture"');
  });

  test("the ledger's relic tributes stand beside the fight, grouped by side", () => {
    const src = read("BattleReportBattleView.tsx");
    expect(src).toContain("tributesBySide(ledger)");
    expect(src).toContain('data-testid="brbattle-tributes"');
    expect(src).toContain("brbattle.tributesTitle");
    expect(src).toContain("line.relicName");
  });

  test("the strings ride the i18n engine in every shipped language", () => {
    for (const lang of ["en", "es", "fa", "pt-BR", "ru"]) {
      const src = readGame(`i18n/langs/${lang}.ts`);
      expect(src).toContain('"brbattle.door"');
      expect(src).toContain('"brbattle.backToReport"');
      expect(src).toContain('"brbattle.tributesTitle"');
    }
  });
});
