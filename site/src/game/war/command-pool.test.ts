// command-pool.test.ts — THE SHARED COMMS POOL (owner 2026-11-12):
// words-only sharing under a default-ON switch, promotion by many
// players + lopsided agreement, and the hard precedence
// personal > standard > community floor at the one dispatch door.
// The store composition runs the REAL store on its filesystem
// fallback in a subprocess seated in a temp cwd (module-registry
// isolation — see the describe block); source locks pin that the
// api verbs + panel really are wired.
// Run: bun test site/src/game/war/command-pool.test.ts

import { beforeAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  aggregatePool,
  computeFloor,
  decodeCommandFloor,
  floorVersion,
  loadSharePref,
  sanitizeFloor,
  sanitizePoolShare,
  shareOfCommand,
  templateSignature,
  POOL_PROMOTE_AGREEMENT,
  POOL_PROMOTE_PLAYERS,
  type PoolLedgerRow,
  type PoolShare,
} from "./command-pool";
import {
  emptyCommandBook,
  enrollCommand,
  normalizePhrase,
  parseCommandLine,
  type PersonalCommand,
} from "./command-book";
import type { VoiceSquadRef } from "./voice-command";

const ROSTER: VoiceSquadRef[] = [
  { id: "A0", name: "Squad 1 — Main" },
  { id: "A1", name: "Squad 2 — Flank L" },
  { id: "A2", name: "Squad 3 — Flank R" },
  { id: "A3", name: "Squad 4 — Rear" },
  { id: "A4", name: "Squad 5 — Reserve" },
];

function share(partial: Partial<PoolShare> & { phrase: string }): PoolShare {
  const s = sanitizePoolShare({
    templateId: "charge",
    addresseeKind: "all",
    ...partial,
  });
  if (!s) throw new Error("fixture share refused");
  return s;
}

function rowsFor(phrase: string, templateId: string, players: number, start = 0): PoolLedgerRow[] {
  return Array.from({ length: players }, (_, i) => ({
    accountId: `acct-${start + i}`,
    share: share({ phrase, templateId: templateId as PoolShare["templateId"] }),
  }));
}

describe("the share door (sanitizePoolShare)", () => {
  test("a real order template passes, normalized by the ear's own normalizer", () => {
    const s = share({ phrase: "  Git 'Em, BOYS!! ", templateId: "charge" });
    expect(s.phrase).toBe(normalizePhrase("  Git 'Em, BOYS!! "));
    expect(s.templateId).toBe("charge");
  });

  test("a phrase for a nonexistent template is refused", () => {
    expect(sanitizePoolShare({ phrase: "do a barrel roll", templateId: "barrelRoll", addresseeKind: "all" })).toBeNull();
    expect(sanitizePoolShare({ phrase: "do a barrel roll", templateId: "siegeUnavailable", addresseeKind: "all" })).toBeNull();
  });

  test("no phrase, no share", () => {
    expect(sanitizePoolShare({ phrase: "   ", templateId: "hold", addresseeKind: "all" })).toBeNull();
    expect(sanitizePoolShare({ phrase: 42, templateId: "hold", addresseeKind: "all" })).toBeNull();
    expect(sanitizePoolShare(null)).toBeNull();
  });

  test("a collective cover is refused, like the book refuses it", () => {
    expect(sanitizePoolShare({ phrase: "watch him", templateId: "cover", addresseeKind: "all", coverVector: "MAIN" })).toBeNull();
    expect(sanitizePoolShare({ phrase: "watch him", templateId: "cover", addresseeKind: "selected" })).toBeNull();
    expect(sanitizePoolShare({ phrase: "watch him", templateId: "cover", addresseeKind: "selected", coverVector: "MAIN" })).not.toBeNull();
  });

  test("shareOfCommand carries exactly the entry, minus its id", () => {
    const c: PersonalCommand = { id: "pc-1", phrase: "push up", kind: "move", addressee: "all", dir: "north", paces: 40 };
    const s = shareOfCommand(c);
    expect(s.templateId).toBe("move");
    expect(s.dir).toBe("north");
    expect(s.paces).toBe(40);
    expect(s.phrase).toBe(normalizePhrase("push up"));
  });

  test("the template signature separates different orders under one phrase", () => {
    const a = share({ phrase: "push up", templateId: "move", addresseeKind: "all", dir: "north", paces: 20 });
    const b = share({ phrase: "push up", templateId: "move", addresseeKind: "all", dir: "north", paces: 40 });
    expect(templateSignature(a)).not.toBe(templateSignature(b));
  });
});

describe("the aggregate — distinct players, counted once", () => {
  test("one player re-sending the same share counts ONCE", () => {
    const rows: PoolLedgerRow[] = [
      { accountId: "acct-1", share: share({ phrase: "git em", templateId: "charge" }) },
      { accountId: "acct-1", share: share({ phrase: "git em", templateId: "charge" }) },
      { accountId: "acct-1", share: share({ phrase: "git em", templateId: "charge" }) },
    ];
    const agg = aggregatePool(rows);
    expect(agg.length).toBe(1);
    expect(agg[0]!.totalPlayers).toBe(1);
    expect(agg[0]!.byTemplate[0]!.players).toBe(1);
  });

  test("the same player meaning two orders by one phrase counts in both, once each", () => {
    const rows: PoolLedgerRow[] = [
      { accountId: "acct-1", share: share({ phrase: "get them", templateId: "charge" }) },
      { accountId: "acct-1", share: share({ phrase: "get them", templateId: "follow" }) },
    ];
    const agg = aggregatePool(rows);
    expect(agg[0]!.totalPlayers).toBe(1);
    expect(agg[0]!.byTemplate.length).toBe(2);
  });
});

describe("promotion — many players, lopsided agreement", () => {
  test("below the player pencil, nothing promotes", () => {
    const floor = computeFloor(aggregatePool(rowsFor("git em", "charge", POOL_PROMOTE_PLAYERS - 1)));
    expect(floor).toEqual([]);
  });

  test("at the pencil, unanimous, the phrase joins the floor", () => {
    const floor = computeFloor(aggregatePool(rowsFor("git em", "charge", POOL_PROMOTE_PLAYERS)));
    expect(floor.length).toBe(1);
    expect(floor[0]!.kind).toBe("charge");
    expect(normalizePhrase(floor[0]!.phrase)).toBe(normalizePhrase("git em"));
  });

  test("a split crowd stays out — the same words, two orders, no lopsided winner", () => {
    const rows = [
      ...rowsFor("get them", "charge", 5, 0),
      ...rowsFor("get them", "follow", 5, 100),
    ];
    const agg = aggregatePool(rows);
    expect(agg[0]!.totalPlayers).toBe(10);
    expect(computeFloor(agg)).toEqual([]);
  });

  test("a lopsided crowd promotes the WINNER only — the loser never enters", () => {
    const rows = [
      ...rowsFor("get them", "charge", 9, 0),
      ...rowsFor("get them", "follow", 1, 100),
    ];
    const floor = computeFloor(aggregatePool(rows));
    expect(floor.length).toBe(1);
    expect(floor[0]!.kind).toBe("charge");
    // agreement boundary: 9/10 = 0.9 ≥ 0.8 pencil
    expect(POOL_PROMOTE_AGREEMENT).toBe(0.8);
  });

  test("exactly at the agreement pencil it promotes; one vote under, it does not", () => {
    const at = computeFloor(aggregatePool([
      ...rowsFor("go go", "charge", 8, 0),
      ...rowsFor("go go", "follow", 2, 100),
    ]));
    expect(at.length).toBe(1); // 8/10 = 0.8 exactly
    const under = computeFloor(aggregatePool([
      ...rowsFor("go go", "charge", 7, 0),
      ...rowsFor("go go", "follow", 3, 100),
    ]));
    expect(under).toEqual([]); // winner 7 ≥ 5 but 7/10 = 0.7 < 0.8
  });

  test("the floor version moves when the floor changes, and only then", () => {
    const a = computeFloor(aggregatePool(rowsFor("git em", "charge", 5)));
    const b = computeFloor(aggregatePool(rowsFor("git em", "charge", 5)));
    expect(floorVersion(a)).toBe(floorVersion(b));
    expect(floorVersion(a)).not.toBe(floorVersion([]));
  });
});

describe("the floor cache door", () => {
  test("garbage decodes to an empty cache, never a crash", () => {
    expect(decodeCommandFloor("not json").floor).toEqual([]);
    expect(decodeCommandFloor(null).floor).toEqual([]);
    expect(sanitizeFloor([{ phrase: "x", kind: "nope", addressee: "all" }])).toEqual([]);
    expect(sanitizeFloor("junk")).toEqual([]);
  });

  test("a served floor entry survives the cache sanitize, keyed normalized", () => {
    const out = sanitizeFloor([{ phrase: "Git Em", kind: "charge", addressee: "all" }]);
    expect(out.length).toBe(1);
    expect(out[0]!.phrase).toBe(normalizePhrase("Git Em"));
    expect(out[0]!.kind).toBe("charge");
  });
});

describe("precedence at the one door — personal > standard > floor", () => {
  const floorCharge = sanitizeFloor([{ phrase: "git em boys", kind: "charge", addressee: "all" }]);

  test("a floor phrase is heard on a fresh profile with NO personal book", () => {
    const res = parseCommandLine("git em boys", "en", ROSTER, null, emptyCommandBook(), null, floorCharge);
    expect(res.heard).toBe(true);
    expect(res.community).toBe(true);
    expect(res.orders.length).toBe(ROSTER.length);
    expect(res.orders.every((o) => o.kind === "charge")).toBe(true);
  });

  test("without the floor layer, the same line is not heard (the game as it was)", () => {
    const res = parseCommandLine("git em boys", "en", ROSTER, null, emptyCommandBook());
    expect(res.heard).toBe(false);
  });

  test("the player's OWN phrase beats the crowd's meaning for the same words", () => {
    const r = enrollCommand(emptyCommandBook(), { phrase: "git em boys", kind: "hold", addressee: "all" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const res = parseCommandLine("git em boys", "en", ROSTER, null, r.book, null, floorCharge);
    expect(res.heard).toBe(true);
    expect(res.personal).toBe(true);
    expect(res.community).toBeUndefined();
    expect(res.orders.every((o) => o.kind === "hold")).toBe(true);
  });

  test("a STANDARD command beats the floor on a collision", () => {
    // The crowd says "squad 1 hold" means charge-everybody; the
    // standard grammar hears Squad 1 holding — the standard wins.
    const floor = sanitizeFloor([{ phrase: "squad 1 hold", kind: "charge", addressee: "all" }]);
    const res = parseCommandLine("Squad 1, hold", "en", ROSTER, null, emptyCommandBook(), null, floor);
    expect(res.heard).toBe(true);
    expect(res.community).toBeUndefined();
    expect(res.orders.length).toBe(1);
    expect(res.orders[0]!.kind).toBe("hold");
  });

  test("a floor phrase addressed to the selected squad rides the selection", () => {
    const floor = sanitizeFloor([{ phrase: "git em boys", kind: "charge", addressee: "selected" }]);
    const res = parseCommandLine("git em boys", "en", ROSTER, "A2", emptyCommandBook(), null, floor);
    expect(res.heard).toBe(true);
    expect(res.community).toBe(true);
    expect(res.orders.length).toBe(1);
    expect(res.orders.map((o) => ("squadId" in o ? o.squadId : ""))).toEqual(["A2"]);
  });
});

describe("the share switch — default ON (owner's amendment)", () => {
  test("with no stored pref (and no DOM), sharing reads ON", () => {
    expect(loadSharePref()).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// STORE COMPOSITION — the real store, filesystem fallback, temp cwd.
// The verbs in api.ts are thin compositions of accountForToken +
// sanitizePoolShare + these store calls; this suite replays exactly
// that composition, then source-locks the verbs' wiring below.
// ---------------------------------------------------------------------------

describe("the pool ledger in the store", () => {
  // ISOLATION: store.ts resolves its data dir from process.cwd() ONCE
  // at module load, and bun test shares one module registry across
  // files — an in-process chdir races whichever file imported the
  // store first. So the composition runs in a SUBPROCESS whose cwd
  // is the temp dir (the account-recovery-check harness pattern):
  // the real store, the real fallback file, zero shared state.
  let obs: {
    countAfterResends: number;
    hasGitEm: boolean;
    floorWith5: { phrase: string; kind: string }[];
    floorAfterOneLeaves: unknown[];
    countAfterUnshare: number;
    countAcct9: number;
    acct9KeepsHold: boolean;
  };

  beforeAll(() => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "comms-pool-store-"));
    const storeUrl = JSON.stringify(join(here, "..", "store.ts"));
    const poolUrl = JSON.stringify(join(here, "command-pool.ts"));
    const bookUrl = JSON.stringify(join(here, "command-book.ts"));
    const code = `
      const store = await import(${storeUrl});
      const pool = await import(${poolUrl});
      const { normalizePhrase } = await import(${bookUrl});
      const acct = (n) => "pooltest-" + n;
      const row = (accountId, phrase, templateId = "charge") => ({
        accountId, phrase: normalizePhrase(phrase), phraseDisplay: phrase,
        templateId, addresseeKind: "all", dir: null, paces: null,
        coverVector: null, createdAt: 1700000000000,
      });
      const floorOf = async () => {
        const rows = await store.loadPoolShares();
        const ledger = rows.flatMap((r) => {
          const s = pool.sanitizePoolShare({ phrase: r.phraseDisplay, templateId: r.templateId, addresseeKind: r.addresseeKind });
          return s ? [{ accountId: r.accountId, share: s }] : [];
        });
        return pool.computeFloor(pool.aggregatePool(ledger));
      };
      const obs = {};
      await store.upsertPoolShare(row(acct(1), "git em"));
      await store.upsertPoolShare(row(acct(1), "git em"));
      await store.upsertPoolShare(row(acct(1), "git em"));
      obs.countAfterResends = await store.countPoolShares(acct(1));
      obs.hasGitEm = await store.hasPoolShare(acct(1), normalizePhrase("git em"));
      for (let n = 2; n <= 5; n++) await store.upsertPoolShare(row(acct(n), "git em"));
      obs.floorWith5 = await floorOf();
      await store.deleteAllPoolShares(acct(5));
      obs.floorAfterOneLeaves = await floorOf();
      await store.deleteAllPoolShares(acct(1));
      obs.countAfterUnshare = await store.countPoolShares(acct(1));
      await store.upsertPoolShare(row(acct(9), "hold fast", "hold"));
      await store.upsertPoolShare(row(acct(9), "git em"));
      await store.deletePoolShare(acct(9), normalizePhrase("git em"));
      obs.countAcct9 = await store.countPoolShares(acct(9));
      obs.acct9KeepsHold = await store.hasPoolShare(acct(9), normalizePhrase("hold fast"));
      console.log(JSON.stringify(obs));
    `;
    const out = execFileSync("bun", ["-e", code], {
      cwd: tmp,
      env: { ...process.env, DATABASE_URL: "", POSTGRES_URL: "" },
      encoding: "utf8",
    });
    obs = JSON.parse(out.trim().split("\n").pop()!);
  });

  test("upsert is idempotent — re-sends never double-count a player", () => {
    expect(obs.countAfterResends).toBe(1);
    expect(obs.hasGitEm).toBe(true);
  });

  test("five players sharing one phrase for one order promote it, end to end", () => {
    expect(obs.floorWith5.length).toBe(1);
    expect(obs.floorWith5[0]!.kind).toBe("charge");
    expect(obs.floorWith5[0]!.phrase).toBe("git em");
  });

  test("un-share retracts EVERYTHING — the crowd's math forgets him", () => {
    // One player leaving drops the phrase below the pencil (5 → 4)…
    expect(obs.floorAfterOneLeaves).toEqual([]);
    // …and a full un-share empties the account's ledger rows.
    expect(obs.countAfterUnshare).toBe(0);
  });

  test("retracting one phrase leaves the account's other shares standing", () => {
    expect(obs.countAcct9).toBe(1);
    expect(obs.acct9KeepsHold).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// SOURCE LOCKS — the verbs and the panel are wired the way the suites
// above assume (the repo's standing pattern for thin server fns).
// ---------------------------------------------------------------------------

const here = dirname(fileURLToPath(import.meta.url));
const apiSrc = readFileSync(join(here, "..", "api.ts"), "utf8");
const panelSrc = readFileSync(join(here, "..", "..", "components", "YourCommandsPanel.tsx"), "utf8");

describe("source locks", () => {
  test("the four pool verbs exist, sanitize at the door, and retract on un-share", () => {
    expect(apiSrc).toContain("shareCommandPhraseFn");
    expect(apiSrc).toContain("retractCommandPhraseFn");
    expect(apiSrc).toContain("unshareCommandPoolFn");
    expect(apiSrc).toContain("getCommandFloorFn");
    expect(apiSrc).toContain("sanitizePoolShare(data)");
    expect(apiSrc).toContain("deleteAllPoolShares(accountId)");
    expect(apiSrc).toContain("computeFloor(aggregatePool(ledger))");
  });

  test("the panel carries the notice, the switch, and default-ON wiring", () => {
    expect(panelSrc).toContain('data-testid="cmd-pool-notice"');
    expect(panelSrc).toContain('data-testid="cmd-pool-switch"');
    expect(panelSrc).toContain("cmd.pool.notice");
    expect(panelSrc).toContain("useState<boolean>(() => loadSharePref())");
    expect(panelSrc).toContain("unshareEverything()");
    expect(panelSrc).toContain("shareCommand(r.entry)");
  });

  test("opt-out means zero uploads: every client upload gates on the pref", () => {
    const clientSrc = readFileSync(join(here, "command-pool-client.ts"), "utf8");
    // shareCommand + syncCommandBook both check the pref before any verb.
    expect(clientSrc).toContain("if (!loadSharePref()) return;");
    expect((clientSrc.match(/loadSharePref\(\)/g) ?? []).length).toBeGreaterThan(2);
  });
});
