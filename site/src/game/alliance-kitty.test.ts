// Tests for THE ALLIANCE KITTY (site/src/game/war/alliances.ts kitty block
// + the cross-account flow the api layer composes from transactColony):
// contribution math + ledger line, grant math + recipient credit, the
// leader-only gate, insufficient-funds rejections in both directions, and
// book completeness. The api fns themselves are thin compositions of
// canonicalAllianceTx (transactColony onto the founder) + these domain
// functions, so the seam test below replays that exact composition
// against an in-memory ColonyStore — the same harness as
// alliance-transact.test.ts.
// Run: bun test src/game/alliance-kitty.test.ts
import { beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  acceptMembership,
  allianceOf,
  applyToAlliance,
  contributeToKitty,
  createAlliance,
  ensureAlliances,
  grantFromKitty,
  inviteToAlliance,
  kittyBalance,
  kittyDistributionDue,
  kittyDistributionSettings,
  kittyLedger,
  runKittyDistribution,
  setKittyDistribution,
  memberContribution,
  promoteMember,
  returnKittyGrant,
  serviceOf,
  KITTY_LEDGER_CAP,
  type Alliance,
} from "./war/alliances";
import {
  clearColonyAccountCache,
  transactColony,
  type ColonyStore,
} from "./alliance-transact";
import { ensureMailbox, sendMail } from "./mailbox";
import type { AccountSaves } from "./store";
import type { GameState } from "./types";
import { emptyTroopHome } from "./war/troops";

const NOW = 1_800_000_000_000;

function fakeState(supplies = 5000): GameState {
  return {
    gameId: "col-a",
    playerName: "Alpha",
    race: "draconians",
    seasonId: "s1",
    resources: { supplies },
    troops: { home: emptyTroopHome(0), bands: [], history: [] },
    leaders: [],
    techsResearched: [],
    deployedDomains: { weaponry: 0, agriculture: 0, economy: 0, industry: 0, logistics: 0 },
    studies: [],
    expeditions: [],
    researchJobs: [],
    // transactColony advances with the real clock — a 1970 lastTick would
    // pay out decades of passive income inside the seam tests.
    lastTick: Date.now(),
    log: [],
    battles: [],
    mailbox: [],
  } as unknown as GameState;
}

/** Founder (col-a, leader) + Beta (col-b, member) + Gamma (col-c, officer). */
function withBand() {
  const st = fakeState();
  const r = createAlliance(st, { id: "col-a", name: "Alpha" }, 3, { name: "War Band" }, NOW);
  expect(r.ok).toBe(true);
  const aid = allianceOf(st, "col-a")!.id;
  expect(applyToAlliance(st, aid, { id: "col-b", name: "Beta" }, NOW).ok).toBe(true);
  expect(acceptMembership(st, aid, "col-a", "col-b", NOW).ok).toBe(true);
  expect(inviteToAlliance(st, aid, "col-a", { id: "col-c", name: "Gamma" }, NOW).ok).toBe(true);
  expect(acceptMembership(st, aid, "col-c", "col-c", NOW).ok).toBe(true);
  expect(promoteMember(st, aid, "col-a", "col-c").ok).toBe(true);
  const a = allianceOf(st, "col-a")!;
  return { st, aid, a };
}

describe("the kitty — contributions", () => {
  test("a fresh alliance starts with an empty purse and an empty book", () => {
    const { a } = withBand();
    expect(kittyBalance(a)).toBe(0);
    expect(kittyLedger(a)).toEqual([]);
  });

  test("contribution credits the purse and writes the full ledger line", () => {
    const { st, aid, a } = withBand();
    const r = contributeToKitty(st, aid, { colonyId: "col-b", colonyName: "Beta" }, 750, NOW + 1000);
    expect(r.ok).toBe(true);
    expect(kittyBalance(a)).toBe(750);
    const book = kittyLedger(a);
    expect(book.length).toBe(1);
    expect(book[0].kind).toBe("contribution");
    expect(book[0].colonyId).toBe("col-b");
    expect(book[0].colonyName).toBe("Beta");
    expect(book[0].amount).toBe(750);
    expect(book[0].at).toBe(NOW + 1000);
    // The reverb feed carries it too.
    expect((a.activity ?? []).some((e) => e.kind === "kitty-contributed")).toBe(true);
  });

  test("contributions stack and count on the giver's service record", () => {
    const { st, aid, a } = withBand();
    contributeToKitty(st, aid, { colonyId: "col-b", colonyName: "Beta" }, 200, NOW);
    contributeToKitty(st, aid, { colonyId: "col-a", colonyName: "Alpha" }, 300, NOW);
    expect(kittyBalance(a)).toBe(500);
    const beta = a.members.find((m) => m.colonyId === "col-b")!;
    expect(serviceOf(beta).donated).toBe(200);
    expect(memberContribution(beta)).toBe(200);
    expect(kittyLedger(a).length).toBe(2);
    // Newest first.
    expect(kittyLedger(a)[0].colonyId).toBe("col-a");
  });

  test("non-members cannot fill the kitty", () => {
    const { st, aid, a } = withBand();
    const r = contributeToKitty(st, aid, { colonyId: "col-x", colonyName: "Stranger" }, 100, NOW);
    expect(r.ok).toBe(false);
    expect(kittyBalance(a)).toBe(0);
    expect(kittyLedger(a).length).toBe(0);
  });

  test("zero, negative and fractional contributions are refused or floored", () => {
    const { st, aid, a } = withBand();
    expect(contributeToKitty(st, aid, { colonyId: "col-b", colonyName: "Beta" }, 0, NOW).ok).toBe(false);
    expect(contributeToKitty(st, aid, { colonyId: "col-b", colonyName: "Beta" }, -50, NOW).ok).toBe(false);
    const r = contributeToKitty(st, aid, { colonyId: "col-b", colonyName: "Beta" }, 99.9, NOW);
    expect(r.ok).toBe(true);
    expect(kittyBalance(a)).toBe(99);
  });
});

describe("the kitty — awards", () => {
  function funded() {
    const ctx = withBand();
    contributeToKitty(ctx.st, ctx.aid, { colonyId: "col-b", colonyName: "Beta" }, 1000, NOW);
    return ctx;
  }

  test("the leader awards from the purse: balance drops, the book names everyone", () => {
    const { st, aid, a } = funded();
    const r = grantFromKitty(st, aid, "col-a", "col-b", 400, NOW + 5000, "For the new forge");
    expect(r.ok).toBe(true);
    expect(kittyBalance(a)).toBe(600);
    const line = kittyLedger(a)[0];
    expect(line.kind).toBe("grant");
    expect(line.colonyId).toBe("col-b");
    expect(line.colonyName).toBe("Beta");
    expect(line.byColonyId).toBe("col-a");
    expect(line.byColonyName).toBe("Alpha");
    expect(line.amount).toBe(400);
    expect(line.note).toBe("For the new forge");
    expect((a.activity ?? []).some((e) => e.kind === "kitty-granted")).toBe(true);
  });

  test("LEADER-ONLY: members and even officers cannot award", () => {
    const { st, aid, a } = funded();
    const byMember = grantFromKitty(st, aid, "col-b", "col-b", 100, NOW);
    expect(byMember.ok).toBe(false);
    if (!byMember.ok) expect(byMember.error.includes("leader")).toBe(true);
    const byOfficer = grantFromKitty(st, aid, "col-c", "col-b", 100, NOW);
    expect(byOfficer.ok).toBe(false);
    const byStranger = grantFromKitty(st, aid, "col-x", "col-b", 100, NOW);
    expect(byStranger.ok).toBe(false);
    // Nothing moved, nothing was written.
    expect(kittyBalance(a)).toBe(1000);
    expect(kittyLedger(a).filter((e) => e.kind === "grant").length).toBe(0);
  });

  test("an award bigger than the purse is refused — the kitty can't go negative", () => {
    const { st, aid, a } = funded();
    const r = grantFromKitty(st, aid, "col-a", "col-b", 1001, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.includes("1,000")).toBe(true);
    expect(kittyBalance(a)).toBe(1000);
  });

  test("awards to non-members are refused", () => {
    const { st, aid, a } = funded();
    expect(grantFromKitty(st, aid, "col-a", "col-x", 10, NOW).ok).toBe(false);
    expect(kittyBalance(a)).toBe(1000);
  });

  test("zero and negative awards are refused", () => {
    const { st, aid, a } = funded();
    expect(grantFromKitty(st, aid, "col-a", "col-b", 0, NOW).ok).toBe(false);
    expect(grantFromKitty(st, aid, "col-a", "col-b", -5, NOW).ok).toBe(false);
    expect(kittyBalance(a)).toBe(1000);
  });

  test("a returned award re-credits the purse and the book says so", () => {
    const { st, aid, a } = funded();
    const g = grantFromKitty(st, aid, "col-a", "col-b", 250, NOW);
    expect(g.ok).toBe(true);
    if (!g.ok) return;
    expect(kittyBalance(a)).toBe(750);
    const back = returnKittyGrant(st, aid, g.value, NOW + 1000);
    expect(back.ok).toBe(true);
    expect(kittyBalance(a)).toBe(1000);
    const line = kittyLedger(a)[0];
    expect(line.kind).toBe("grant-returned");
    expect(line.amount).toBe(250);
    expect(line.colonyId).toBe("col-b");
  });

  test("the book is complete: every movement, in order, newest first", () => {
    const { st, aid, a } = withBand();
    contributeToKitty(st, aid, { colonyId: "col-b", colonyName: "Beta" }, 500, NOW + 1);
    contributeToKitty(st, aid, { colonyId: "col-c", colonyName: "Gamma" }, 300, NOW + 2);
    grantFromKitty(st, aid, "col-a", "col-c", 150, NOW + 3);
    const book = kittyLedger(a);
    expect(book.map((e) => e.kind)).toEqual(["grant", "contribution", "contribution"]);
    expect(book.map((e) => e.amount)).toEqual([150, 300, 500]);
    expect(kittyBalance(a)).toBe(650);
  });

  test("the ledger caps at KITTY_LEDGER_CAP, dropping the oldest lines", () => {
    const { st, aid, a } = withBand();
    for (let i = 0; i < KITTY_LEDGER_CAP + 5; i++) {
      contributeToKitty(st, aid, { colonyId: "col-b", colonyName: "Beta" }, 1, NOW + i);
    }
    expect(kittyLedger(a).length).toBe(KITTY_LEDGER_CAP);
    expect(kittyBalance(a)).toBe(KITTY_LEDGER_CAP + 5);
  });

  test("legacy records without a kitty backfill to an empty purse", () => {
    const st = fakeState();
    const r = createAlliance(st, { id: "col-a", name: "Alpha" }, 3, { name: "Old Band" }, NOW);
    expect(r.ok).toBe(true);
    const a = allianceOf(st, "col-a")! as unknown as Record<string, unknown>;
    delete a.kitty;
    ensureAlliances(st);
    const band = allianceOf(st, "col-a")!;
    expect(kittyBalance(band)).toBe(0);
    expect(kittyLedger(band)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// The cross-account flow the api layer composes: the purse moves on the
// FOUNDER's account via transactColony; the award then credits the
// recipient's own save (a separate account, offline) + mailbox note.
// ---------------------------------------------------------------------------

interface MemStore extends ColonyStore {
  data: Map<string, AccountSaves>;
}

function memStore(): MemStore {
  const data = new Map<string, AccountSaves>();
  return {
    data,
    async loadAccountSaves(accountId) {
      const s = data.get(accountId);
      return s ? (structuredClone(s) as AccountSaves) : null;
    },
    async saveAccountSaves(accountId, saves) {
      data.set(accountId, structuredClone(saves) as AccountSaves);
    },
    async loadAllSaves() {
      return [...data.entries()].map(([accountId, saves]) => ({ accountId, saves }));
    },
  };
}

function savesOf(st: GameState): AccountSaves {
  const games: Record<string, GameState> = {};
  games[st.gameId ?? ""] = st;
  return { version: 2, activeGameId: st.gameId, games } as unknown as AccountSaves;
}

beforeEach(() => {
  clearColonyAccountCache();
});

describe("the kitty — cross-account award (the api composition)", () => {
  test("grant debits the canonical purse on the founder's account and credits the offline member + mail", async () => {
    const store = memStore();
    // Founder's account holds the canonical record (built in-memory there).
    const founderSt = fakeState();
    founderSt.gameId = "col-a";
    const made = createAlliance(founderSt, { id: "col-a", name: "Alpha" }, 3, { name: "War Band" }, NOW);
    expect(made.ok).toBe(true);
    const aid = allianceOf(founderSt, "col-a")!.id;
    applyToAlliance(founderSt, aid, { id: "col-b", name: "Beta" }, NOW);
    acceptMembership(founderSt, aid, "col-a", "col-b", NOW);
    const seeded = contributeToKitty(founderSt, aid, { colonyId: "col-b", colonyName: "Beta" }, 900, NOW);
    expect(seeded.ok).toBe(true);
    store.data.set("acct-a", savesOf(founderSt));
    // Beta's own account: her own save, her own (mirror) view, 100 supplies.
    const betaSt = fakeState(100);
    betaSt.gameId = "col-b";
    betaSt.playerName = "Beta";
    store.data.set("acct-b", savesOf(betaSt));

    // 1. Canonical grant — transactColony onto the founder, exactly like
    //    canonicalAllianceTx does from the api handler.
    const grant = await transactColony(
      "col-a",
      (fst) => grantFromKitty(fst, aid, "col-a", "col-b", 350, NOW + 10, "Grow, Beta"),
      { store },
    );
    expect(grant.ok).toBe(true);
    // 2. Recipient credit + mailbox note on Beta's account.
    await transactColony(
      "col-b",
      (mst) => {
        mst.resources.supplies = (mst.resources.supplies ?? 0) + 350;
        sendMail(mst, {
          from: "alliance",
          fromName: "War Band",
          subject: "🎁 Kitty award from War Band",
          body: "Alpha awarded you 350 supplies from the War Band kitty.",
          category: "alliance",
          sentAt: NOW + 10,
        });
        return { ok: true as const, value: undefined };
      },
      { store },
    );

    const founderAfter = store.data.get("acct-a")!.games["col-a"];
    const bandAfter = allianceOf(founderAfter, "col-a")! as Alliance;
    expect(kittyBalance(bandAfter)).toBe(550);
    expect(kittyLedger(bandAfter)[0].kind).toBe("grant");
    expect(kittyLedger(bandAfter)[0].amount).toBe(350);

    const betaAfter = store.data.get("acct-b")!.games["col-b"];
    // 100 held + 350 awarded (+ a blink of passive income from advance()).
    expect(Math.floor(betaAfter.resources.supplies)).toBe(450);
    const box = ensureMailbox(betaAfter);
    // Exactly one KITTY note, unread. (The advance inside transactColony
    // may also deliver the Daily Word — the Oracles build's rite mail is
    // a second legitimate tenant of the same box.)
    const kittyMail = box.filter((m) => m.subject.includes("Kitty award"));
    expect(kittyMail.length).toBe(1);
    expect(kittyMail[0].read).toBe(false);
  });

  test("a non-leader grant attempt through the seam moves nothing", async () => {
    const store = memStore();
    const founderSt = fakeState();
    founderSt.gameId = "col-a";
    createAlliance(founderSt, { id: "col-a", name: "Alpha" }, 3, { name: "War Band" }, NOW);
    const aid = allianceOf(founderSt, "col-a")!.id;
    applyToAlliance(founderSt, aid, { id: "col-b", name: "Beta" }, NOW);
    acceptMembership(founderSt, aid, "col-a", "col-b", NOW);
    contributeToKitty(founderSt, aid, { colonyId: "col-a", colonyName: "Alpha" }, 500, NOW);
    store.data.set("acct-a", savesOf(founderSt));

    const attempt = await transactColony(
      "col-a",
      (fst) => grantFromKitty(fst, aid, "col-b", "col-b", 500, NOW + 10),
      { store },
    );
    expect(attempt.ok).toBe(false);
    const bandAfter = allianceOf(store.data.get("acct-a")!.games["col-a"], "col-a")!;
    expect(kittyBalance(bandAfter)).toBe(500);
  });
});

// ---------------------------------------------------------------------------
// UI source pins — the section exists, is mounted, obeys the Button Law
// dialect, prints the Ledger Rule lines, and posts through the server fns.
// ---------------------------------------------------------------------------

describe("the kitty — UI pins", () => {
  const HERE = dirname(fileURLToPath(import.meta.url));
  const kitty = readFileSync(join(HERE, "../components/AllianceKitty.tsx"), "utf-8");
  const panel = readFileSync(join(HERE, "../components/AlliancePanel.tsx"), "utf-8");

  test("the section is mounted on the alliance home", () => {
    expect(panel.includes("AllianceKittySection")).toBe(true);
    expect(kitty.includes('data-testid="alliance-kitty"')).toBe(true);
  });

  test("both flows post through the kitty server fns", () => {
    expect(kitty.includes("contributeKittyFn")).toBe(true);
    expect(kitty.includes("grantKittyFn")).toBe(true);
    expect(kitty.includes('data-testid="kitty-contribute"')).toBe(true);
    expect(kitty.includes('data-testid="kitty-grant"')).toBe(true);
  });

  test("buttons ride the shared Button Law dialect (44px+ raised buttons)", () => {
    expect(kitty.includes("BTN_PRIMARY")).toBe(true);
    expect(kitty.includes("BTN_SECONDARY")).toBe(true);
    expect(kitty.includes("min-h-tap")).toBe(true);
  });

  test("the Ledger Rule lines print before the taps (hold · cost · remains)", () => {
    expect(kitty.includes("kitty.givingLine")).toBe(true);
    expect(kitty.includes("kitty.awardLine")).toBe(true);
    expect(kitty.includes("kitty.youHold")).toBe(true);
  });

  test("the award form is leader-gated in the UI (server enforces it too)", () => {
    expect(kitty.includes('memberRole(alliance, me) === "leader"')).toBe(true);
    expect(kitty.includes("kitty.leaderOnly")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// AUTO-DISTRIBUTION (owner 2026-10-21): the leader sets a standing rule —
// daily / weekly / none / manual, a percentage of the purse, split
// equally — and the purse pays out on its own when a run is owed. The
// runs are evaluated lazily (the api layer calls runKittyDistribution on
// the advance path, under the canonical lock), so these tests pin the
// domain contract: defaults, due math, split math, the book, the gates.
// ---------------------------------------------------------------------------

describe("the kitty — auto-distribution", () => {
  const DAY = 86_400_000;

  function fundedBand() {
    const ctx = withBand();
    contributeToKitty(ctx.st, ctx.aid, { colonyId: "col-b", colonyName: "Beta" }, 1000, NOW);
    return ctx;
  }

  test("default rule is MANUAL — a load evaluation fires nothing, ever", () => {
    const { st, aid, a } = fundedBand();
    const d = kittyDistributionSettings(a);
    expect(d.mode).toBe("manual");
    expect(kittyDistributionDue(a, NOW + 40 * DAY)).toBe(false);
    const r = runKittyDistribution(st, aid, NOW + 40 * DAY);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toBe(null);
    expect(kittyBalance(a)).toBe(1000);
    expect(kittyLedger(a).filter((e) => e.kind === "grant").length).toBe(0);
  });

  test("only the leader can set the rule (server-side gate)", () => {
    const { st, aid, a } = fundedBand();
    const byMember = setKittyDistribution(st, aid, "col-b", { mode: "daily", percent: 50, scope: "all" }, NOW);
    expect(byMember.ok).toBe(false);
    if (!byMember.ok) expect(byMember.error.includes("leader")).toBe(true);
    const byOfficer = setKittyDistribution(st, aid, "col-c", { mode: "daily", percent: 50, scope: "all" }, NOW);
    expect(byOfficer.ok).toBe(false);
    expect(kittyDistributionSettings(a).mode).toBe("manual");
    const byLeader = setKittyDistribution(st, aid, "col-a", { mode: "daily", percent: 50, scope: "all" }, NOW);
    expect(byLeader.ok).toBe(true);
    expect(kittyDistributionSettings(a).mode).toBe("daily");
    expect(kittyDistributionSettings(a).percent).toBe(50);
  });

  test("the rule refuses nonsense: bad percentages and an empty picked list", () => {
    const { st, aid } = fundedBand();
    expect(setKittyDistribution(st, aid, "col-a", { mode: "daily", percent: 0, scope: "all" }, NOW).ok).toBe(false);
    expect(setKittyDistribution(st, aid, "col-a", { mode: "daily", percent: 101, scope: "all" }, NOW).ok).toBe(false);
    expect(setKittyDistribution(st, aid, "col-a", { mode: "daily", percent: 50, scope: "list", recipientIds: [] }, NOW).ok).toBe(false);
    expect(setKittyDistribution(st, aid, "col-a", { mode: "daily", percent: 50, scope: "list", recipientIds: ["col-x"] }, NOW).ok).toBe(false);
  });

  test("DAILY: pool is the percentage, split is equal, remainder stays in the purse", () => {
    const { st, aid, a } = fundedBand();
    setKittyDistribution(st, aid, "col-a", { mode: "daily", percent: 50, scope: "all" }, NOW);
    expect(kittyDistributionDue(a, NOW + 1000)).toBe(true);
    const r = runKittyDistribution(st, aid, NOW + 1000);
    expect(r.ok).toBe(true);
    if (!r.ok || !r.value) throw new Error("run should have fired");
    // Pool = 50% of 1000 = 500; 3 members → 166 each; 2 stays behind.
    expect(r.value.pool).toBe(500);
    expect(r.value.perShare).toBe(166);
    expect(r.value.totalPaid).toBe(498);
    expect(r.value.grants.length).toBe(3);
    expect(kittyBalance(a)).toBe(502);
    // The book: one summary line on top, then the three equal grants,
    // each marked as an auto-distribution with its mode.
    const book = kittyLedger(a);
    expect(book[0].kind).toBe("distribution");
    expect(book[0].amount).toBe(498);
    const grants = book.filter((e) => e.kind === "grant");
    expect(grants.length).toBe(3);
    expect(grants.every((g) => g.amount === 166)).toBe(true);
    expect(grants.every((g) => g.note === "Auto-distribution (daily)")).toBe(true);
    expect(grants.every((g) => g.byColonyId === "col-a")).toBe(true);
    expect((a.activity ?? []).some((e) => e.kind === "kitty-distributed")).toBe(true);
  });

  test("DAILY fires exactly once per UTC day, however many loads evaluate it", () => {
    const { st, aid, a } = fundedBand();
    setKittyDistribution(st, aid, "col-a", { mode: "daily", percent: 10, scope: "all" }, NOW);
    const first = runKittyDistribution(st, aid, NOW + 60_000);
    expect(first.ok && first.value !== null).toBe(true);
    // Repeated advance evaluations inside the same day: nothing more.
    for (const t of [NOW + 120_000, NOW + 3_600_000, NOW + 7 * 3_600_000]) {
      const again = runKittyDistribution(st, aid, t);
      expect(again.ok).toBe(true);
      if (again.ok) expect(again.value).toBe(null);
    }
    expect(kittyLedger(a).filter((e) => e.kind === "distribution").length).toBe(1);
    // The next UTC day owes a fresh run.
    expect(kittyDistributionDue(a, NOW + DAY)).toBe(true);
    const next = runKittyDistribution(st, aid, NOW + DAY);
    expect(next.ok && next.value !== null).toBe(true);
    expect(kittyLedger(a).filter((e) => e.kind === "distribution").length).toBe(2);
  });

  test("WEEKLY: fires, sleeps a full 7 days, fires again", () => {
    const { st, aid, a } = fundedBand();
    setKittyDistribution(st, aid, "col-a", { mode: "weekly", percent: 25, scope: "all" }, NOW);
    const first = runKittyDistribution(st, aid, NOW + 1000);
    expect(first.ok && first.value !== null).toBe(true);
    if (first.ok && first.value) {
      expect(first.value.pool).toBe(250);
      expect(first.value.perShare).toBe(83);
    }
    const mid = runKittyDistribution(st, aid, NOW + 3 * DAY);
    expect(mid.ok).toBe(true);
    if (mid.ok) expect(mid.value).toBe(null);
    const later = runKittyDistribution(st, aid, NOW + 7 * DAY + 1000);
    expect(later.ok && later.value !== null).toBe(true);
    expect(kittyLedger(a).filter((e) => e.kind === "distribution").length).toBe(2);
  });

  test("NONE never fires, even with a fat percentage set", () => {
    const { st, aid, a } = fundedBand();
    setKittyDistribution(st, aid, "col-a", { mode: "none", percent: 90, scope: "all" }, NOW);
    expect(kittyDistributionDue(a, NOW + 90 * DAY)).toBe(false);
    const r = runKittyDistribution(st, aid, NOW + 90 * DAY);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toBe(null);
    expect(kittyBalance(a)).toBe(1000);
  });

  test("scopes: officers only pays leader + officer; a picked list pays just the list", () => {
    const { st, aid, a } = fundedBand();
    setKittyDistribution(st, aid, "col-a", { mode: "daily", percent: 30, scope: "officers" }, NOW);
    const r = runKittyDistribution(st, aid, NOW + 1000);
    expect(r.ok && r.value !== null).toBe(true);
    if (r.ok && r.value) {
      expect(r.value.grants.map((g) => g.colonyId).sort()).toEqual(["col-a", "col-c"]);
      expect(r.value.perShare).toBe(150);
    }
    setKittyDistribution(st, aid, "col-a", { mode: "daily", percent: 10, scope: "list", recipientIds: ["col-b"] }, NOW + DAY);
    const r2 = runKittyDistribution(st, aid, NOW + DAY + 1000);
    expect(r2.ok && r2.value !== null).toBe(true);
    if (r2.ok && r2.value) {
      expect(r2.value.grants.length).toBe(1);
      expect(r2.value.grants[0].colonyId).toBe("col-b");
    }
    void a;
  });

  test("a run that would pay nothing stays armed — no stamp, no book line", () => {
    const { st, aid, a } = withBand();
    setKittyDistribution(st, aid, "col-a", { mode: "daily", percent: 50, scope: "all" }, NOW);
    // Empty purse: due, but there is nothing to pay.
    const r = runKittyDistribution(st, aid, NOW + 1000);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toBe(null);
    expect(kittyDistributionSettings(a).lastRunAt).toBe(undefined);
    expect(kittyLedger(a).length).toBe(0);
    // Fill it later the same day and the run still fires.
    contributeToKitty(st, aid, { colonyId: "col-b", colonyName: "Beta" }, 300, NOW + 2000);
    const r2 = runKittyDistribution(st, aid, NOW + 3000);
    expect(r2.ok && r2.value !== null).toBe(true);
  });

  test("percentage pool math: 33% of 999 floors the pool, then the split", () => {
    const { st, aid, a } = withBand();
    contributeToKitty(st, aid, { colonyId: "col-b", colonyName: "Beta" }, 999, NOW);
    setKittyDistribution(st, aid, "col-a", { mode: "daily", percent: 33, scope: "all" }, NOW);
    const r = runKittyDistribution(st, aid, NOW + 1000);
    expect(r.ok && r.value !== null).toBe(true);
    if (r.ok && r.value) {
      expect(r.value.pool).toBe(329); // floor(999 * 33 / 100)
      expect(r.value.perShare).toBe(109); // floor(329 / 3)
      expect(r.value.totalPaid).toBe(327);
    }
    expect(kittyBalance(a)).toBe(999 - 327);
  });
});

describe("the kitty — auto-distribution across accounts (the api composition)", () => {
  test("a fired run credits offline members + mailbox notes, exactly like awards", async () => {
    const store = memStore();
    const founderSt = fakeState();
    founderSt.gameId = "col-a";
    const made = createAlliance(founderSt, { id: "col-a", name: "Alpha" }, 3, { name: "War Band" }, NOW);
    expect(made.ok).toBe(true);
    const aid = allianceOf(founderSt, "col-a")!.id;
    applyToAlliance(founderSt, aid, { id: "col-b", name: "Beta" }, NOW);
    acceptMembership(founderSt, aid, "col-a", "col-b", NOW);
    contributeToKitty(founderSt, aid, { colonyId: "col-b", colonyName: "Beta" }, 900, NOW);
    setKittyDistribution(founderSt, aid, "col-a", { mode: "daily", percent: 50, scope: "all" }, NOW);
    store.data.set("acct-a", savesOf(founderSt));
    const betaSt = fakeState(100);
    betaSt.gameId = "col-b";
    betaSt.playerName = "Beta";
    store.data.set("acct-b", savesOf(betaSt));

    // 1. The run fires on the founder's canonical record (the lazy
    //    evaluation the api layer performs inside canonicalAllianceTx).
    const run = await transactColony("col-a", (fst) => runKittyDistribution(fst, aid, NOW + 5000), { store });
    expect(run.ok).toBe(true);
    if (!run.ok || !run.value) throw new Error("run should have fired");
    expect(run.value.grants.length).toBe(2);
    expect(run.value.perShare).toBe(225);

    // 2. Delivery: each grant credits its member + a mailbox note — the
    //    same composition as grantKittyFn's award delivery.
    for (const g of run.value.grants) {
      await transactColony(
        g.colonyId,
        (mst) => {
          mst.resources.supplies = (mst.resources.supplies ?? 0) + g.amount;
          sendMail(mst, {
            from: "alliance",
            fromName: "War Band",
            subject: "🐷 Kitty distribution from War Band",
            body: `Your war band's kitty paid out automatically (daily): you received ${g.amount} supplies as an equal share.`,
            category: "alliance",
            sentAt: NOW + 5000,
          });
          return { ok: true as const, value: undefined };
        },
        { store },
      );
    }

    const betaAfter = store.data.get("acct-b")!.games["col-b"];
    expect(Math.floor(betaAfter.resources.supplies)).toBe(100 + 225);
    const box = ensureMailbox(betaAfter);
    // Exactly one KITTY note (see the award test above — the Daily
    // Word may share the box after the Oracles build).
    const kittyMail = box.filter((m) => m.subject.includes("Kitty distribution"));
    expect(kittyMail.length).toBe(1);

    const bandAfter = allianceOf(store.data.get("acct-a")!.games["col-a"], "col-a")!;
    expect(kittyBalance(bandAfter)).toBe(900 - 450);
    expect(kittyLedger(bandAfter)[0].kind).toBe("distribution");
  });
});

describe("the kitty — auto-distribution UI pins", () => {
  const HERE = dirname(fileURLToPath(import.meta.url));
  const kitty = readFileSync(join(HERE, "../components/AllianceKitty.tsx"), "utf-8");
  const api = readFileSync(join(HERE, "api.ts"), "utf-8");

  test("the settings block posts through the distribution server fn", () => {
    expect(kitty.includes("setKittyDistributionFn")).toBe(true);
    expect(kitty.includes('data-testid="kitty-dist-save"')).toBe(true);
    expect(kitty.includes("kitty.dist.preview")).toBe(true);
    expect(kitty.includes("kitty.dist.memberLine")).toBe(true);
  });

  test("the api evaluates due runs on the advance path (withColony + getState)", () => {
    expect(api.includes("maybeRunKittyDistribution")).toBe(true);
    expect(api.includes("runKittyDistribution(fst, mirror.id, now)")).toBe(true);
  });
});
