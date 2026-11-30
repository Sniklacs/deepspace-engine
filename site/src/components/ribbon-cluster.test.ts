// ribbon-cluster.test.ts — regression pins for the phone-fit fix
// (measured Oct 22 2026 by flow-check/oracle-check.mjs): the ribbon's
// pinned cluster (Learn / Game Hall / Oracle / Ledger / reports /
// mailbox) reached a natural width of 476px, crushed the resource row
// to 0px and put the mailbox's centre at x≈518 in a 390px viewport —
// rendered, but unreachable by any tap. The cluster now scrolls
// sideways on the War Room's .tabstrip-scroll pattern. Behavior is
// proven by the driven probe (oracle-check journeys 1.0 and 6.1, real
// aimed taps at 390 and 360); these pins keep the shape from drifting.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (p: string) => readFileSync(join(HERE, p), "utf-8");
const ribbon = read("shell/Ribbon.tsx");

describe("the ribbon's pinned cluster — reachable on a phone", () => {
  test("the cluster scrolls sideways instead of spilling off the screen", () => {
    expect(ribbon.includes("tabstrip-scroll ms-auto flex min-w-0 items-center gap-1.5 self-stretch")).toBe(true);
    // the old shape — an unshrinkable flex-none cluster — is what overflowed
    expect(ribbon.includes("flex flex-none items-center gap-1.5")).toBe(false);
  });

  test("the resource row keeps a floor so the pills never crush to nothing", () => {
    expect(ribbon.includes("resource-row flex min-w-[7rem] flex-1")).toBe(true);
  });

  test("no door was removed to make room — all six still ride the cluster", () => {
    for (const door of ["<LearnDoorButton", "<GameHallDoorButton", "<OracleHallDoorButton", "<LedgerButton", 'data-testid="ribbon-reports"', "<MailboxButton"]) {
      expect(ribbon.includes(door)).toBe(true);
    }
  });

  test("the badges still ride the reports and mailbox buttons (visible, not clipped away)", () => {
    expect(ribbon.includes('data-testid="ribbon-reports"')).toBe(true);
    const mailbox = read("Mailbox.tsx");
    expect(mailbox.includes('data-testid="mailbox-badge"')).toBe(true);
  });
});
