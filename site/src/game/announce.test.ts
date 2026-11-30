// Announce tests — the collapse + dual-channel plan (owner 2026-10-24).
import { describe, expect, test } from "bun:test";
import { planAnnouncement } from "./announce";
import type { ReportEvent } from "./report-events";

const rep = (kind: ReportEvent["kind"]): ReportEvent => ({ kind, text: `${kind} done` });
const mail = (): ReportEvent => ({ kind: "mail", text: "", inReports: false });

describe("planAnnouncement", () => {
  test("nothing resolved → silence", () => {
    const p = planAnnouncement([]);
    expect(p.sound).toBe(null);
    expect(p.listed.length).toBe(0);
    expect(p.mailArrivals).toBe(0);
  });

  test("one completion → one ding", () => {
    const p = planAnnouncement([rep("expedition")]);
    expect(p.sound).toBe("ding");
    expect(p.listed.length).toBe(1);
  });

  test("a burst collapses to ONE sound, all events listed", () => {
    const burst = [rep("expedition"), rep("research"), rep("tier"), rep("sanctuary-heal"), rep("hero")];
    const p = planAnnouncement(burst);
    expect(p.sound).toBe("ding");
    expect(p.listed.length).toBe(5);
  });

  test("mail alone → the soft tick, nothing listed", () => {
    const p = planAnnouncement([mail(), mail()]);
    expect(p.sound).toBe("tick");
    expect(p.listed.length).toBe(0);
    expect(p.mailArrivals).toBe(2);
  });

  test("mail riding a completion batch adds no second sound", () => {
    const p = planAnnouncement([rep("study"), mail()]);
    expect(p.sound).toBe("ding");
    expect(p.listed.length).toBe(1);
    expect(p.mailArrivals).toBe(1);
  });

  test("watching the reports sheet suppresses the ding, not the list", () => {
    const p = planAnnouncement([rep("expedition")], { reportsOpen: true });
    expect(p.sound).toBe(null);
    expect(p.listed.length).toBe(1);
  });

  test("watching the mailbox suppresses the tick", () => {
    const p = planAnnouncement([mail()], { mailboxOpen: true });
    expect(p.sound).toBe(null);
    expect(p.mailArrivals).toBe(1);
  });
});
