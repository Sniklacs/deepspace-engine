// Mailbox saved/purge law (Nov 23 2026 — Bulge Room mail ruling):
// cap 100, oldest UNSAVED purge first, saved never purge.
import { describe, expect, test } from "bun:test";
import {
  sendMail,
  setMailSaved,
  ensureMailbox,
  purgeMailbox,
  MAILBOX_CAP,
  type MailMessage,
} from "./mailbox";
import type { GameState } from "./types";

function blankState(): GameState {
  return {
    version: 1,
    createdAt: Date.now(),
    lastTick: Date.now(),
    playerName: "Test",
    race: null,
    raceLocked: false,
  } as unknown as GameState;
}

describe("mailbox saved law", () => {
  test("setMailSaved flips the flag; unknown id returns false", () => {
    const st = blankState();
    const m = sendMail(st, { subject: "A", body: "b", category: "battle" });
    expect(m.saved).toBeUndefined();
    expect(setMailSaved(st, "nope", true)).toBe(false);
    expect(setMailSaved(st, m.id, true)).toBe(true);
    expect(ensureMailbox(st)[0].saved).toBe(true);
    expect(setMailSaved(st, m.id, false)).toBe(true);
    expect(ensureMailbox(st)[0].saved).toBeUndefined();
  });

  test("cap purges the oldest UNSAVED first — a saved old message survives newer unsaved ones", () => {
    const st = blankState();
    const first = sendMail(st, { subject: "keep me", body: "b", category: "battle", sentAt: 1 });
    setMailSaved(st, first.id, true);
    for (let i = 0; i < MAILBOX_CAP + 5; i++) {
      sendMail(st, { subject: `M${i}`, body: "b", category: "alert", sentAt: 100 + i });
    }
    const box = ensureMailbox(st);
    expect(box.length).toBe(MAILBOX_CAP);
    expect(box.some((m) => m.id === first.id)).toBe(true);
    // 106 filed, cap 100: the six oldest unsaved (M0..M5) went.
    expect(box.some((m) => m.subject === "M0")).toBe(false);
    expect(box.some((m) => m.subject === "M5")).toBe(false);
    expect(box.some((m) => m.subject === "M6")).toBe(true);
  });

  test("saved never purge: an all-saved box stands over the cap rather than drop a saved message", () => {
    const box: MailMessage[] = [];
    for (let i = 0; i < MAILBOX_CAP + 3; i++) {
      box.push({
        id: `m${i}`,
        from: "system",
        fromName: "The Unbound",
        subject: `S${i}`,
        body: "b",
        category: "battle",
        sentAt: i,
        read: true,
        saved: true,
      });
    }
    purgeMailbox(box);
    expect(box.length).toBe(MAILBOX_CAP + 3);
  });

  test("sendMail carries a structured battle report when provided", () => {
    const st = blankState();
    const side = {
      colonyName: "A",
      heroNames: [],
      troops: 10,
      power: 5,
      casualties: 1,
      kills: 2,
      survivabilityPct: 90,
      weapons: [],
      hardwareWeight: 0,
      shape: [50, 50, 90, 20, 50] as [number, number, number, number, number],
      squads: [],
    };
    const m = sendMail(st, {
      subject: "Report",
      body: "b",
      category: "battle",
      report: {
        battleId: "b1",
        zoneName: "Flats",
        outcome: "attacker_victory",
        attacker: side,
        defender: { ...side, colonyName: "B" },
        coaching: [],
      },
    });
    expect(m.report?.battleId).toBe("b1");
    expect(ensureMailbox(st)[0].report?.zoneName).toBe("Flats");
  });
});
