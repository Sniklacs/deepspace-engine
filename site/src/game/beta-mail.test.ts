// beta-mail.test.ts — the update channel's pins (Nov 29 2026).
//
// Four halves:
//   1. PARSE + LEDGER — the BACKLOG format is the content contract; the
//      ledger pick is what makes a pour re-run never double-send.
//   2. RENDER — the template carries the game's name, the entry, the
//      one game link, and a working unsubscribe line; player copy only.
//   3. SEND GATES — unconfigured means nothing is attempted and the
//      caller is told so; configured means one letter per subscriber,
//      each with its own unsubscribe token, and one refusal never
//      stops the rest.
//   4. DOORS — the welcome rides a first signup only, its failure never
//      changes the signup's answer; the unsubscribe door removes only
//      on a token that checks out; the path literal cannot drift
//      between the route module and the three hosts.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  betaEntryId,
  emptyBetaSentLedger,
  parseBacklogMarkdown,
  pickNextUnsentEntry,
  renderUpdateEmail,
  renderWelcomeEmail,
  unsubscribeToken,
  unsubscribeUrl,
  verifyUnsubscribeToken,
  type BetaUpdateEntry,
} from "./beta-mail";
import { BETA_BACKLOG_ENTRIES } from "./beta-mail-content";
import { betaMailConfigured, sendBetaUpdateToList, sendBetaWelcome } from "./beta-mailer";
import { handleBetaSignupRequest } from "./beta-signup-route";
import { BETA_UNSUBSCRIBE_PATH, handleBetaUnsubscribeRequest } from "./beta-unsubscribe-route";
import { sendEmail } from "./mailer";

delete process.env.RESEND_API_KEY;

const SITE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const SAMPLE_MD = `# SOME TITLE

Seed note that is not an entry.

<!-- INTERNAL — secret team note with the word BACKLOG in it -->

## November 29, 2026 — First Entry

An intro paragraph.

- **Bold lead** and the rest of the line.
- Second bullet.

---

## November 28, 2026 — Second Entry

- Only a bullet.
`;

const ENTRY: BetaUpdateEntry = {
  date: "November 30, 2026",
  title: "A Test Pour",
  blocks: [
    { kind: "p", text: "Something shipped." },
    { kind: "li", text: "**Big thing** landed." },
  ],
};

describe("the backlog parser", () => {
  test("entries parse newest-first; the INTERNAL comment never leaks", () => {
    const entries = parseBacklogMarkdown(SAMPLE_MD);
    expect(entries.length).toBe(2);
    expect(entries[0].date).toBe("November 29, 2026");
    expect(entries[0].title).toBe("First Entry");
    expect(entries[0].blocks).toEqual([
      { kind: "p", text: "An intro paragraph." },
      { kind: "li", text: "**Bold lead** and the rest of the line." },
      { kind: "li", text: "Second bullet." },
    ]);
    expect(entries[1].blocks).toEqual([{ kind: "li", text: "Only a bullet." }]);
    expect(JSON.stringify(entries)).not.toContain("secret team note");
  });

  test("the shipped backlog parses to the nine seed entries, matching the welcome digest", () => {
    const md = readFileSync(join(SITE_ROOT, "beta-updates", "BACKLOG.md"), "utf8");
    const parsed = parseBacklogMarkdown(md);
    expect(parsed.length).toBe(9);
    expect(BETA_BACKLOG_ENTRIES.length).toBe(9);
    expect(parsed.map(betaEntryId)).toEqual(BETA_BACKLOG_ENTRIES.map(betaEntryId));
  });

  test("entry ids are stable, and same-day entries still differ", () => {
    const a = BETA_BACKLOG_ENTRIES[0];
    const b = BETA_BACKLOG_ENTRIES[1];
    expect(a.date).toBe(b.date); // three pours share Nov 29
    expect(betaEntryId(a)).toBe(betaEntryId({ ...a }));
    expect(betaEntryId(a)).not.toBe(betaEntryId(b));
  });
});

describe("the sent ledger pick", () => {
  test("newest unsent wins; a recorded entry is never picked twice", () => {
    const entries = parseBacklogMarkdown(SAMPLE_MD);
    const ledger = emptyBetaSentLedger();
    const first = pickNextUnsentEntry(entries, ledger);
    expect(first?.title).toBe("First Entry");
    ledger.sent[betaEntryId(first!)] = { at: "2026-11-30T00:00:00.000Z", via: "pour", recipients: 3 };
    const second = pickNextUnsentEntry(entries, ledger);
    expect(second?.title).toBe("Second Entry");
    ledger.sent[betaEntryId(second!)] = { at: "2026-11-30T00:00:00.000Z", via: "pour", recipients: 3 };
    expect(pickNextUnsentEntry(entries, ledger)).toBeNull();
  });

  test("the shipped ledger already accounts for all nine seed entries", () => {
    const ledger = JSON.parse(
      readFileSync(join(SITE_ROOT, "beta-updates", "sent-ledger.json"), "utf8"),
    );
    expect(pickNextUnsentEntry(BETA_BACKLOG_ENTRIES, ledger)).toBeNull();
    for (const entry of BETA_BACKLOG_ENTRIES) {
      expect(ledger.sent[betaEntryId(entry)]?.via).toBe("welcome-digest");
    }
  });
});

describe("unsubscribe tokens", () => {
  test("a token verifies for its own address and no other", () => {
    const token = unsubscribeToken("Foo@Bar.com", "s3cret");
    expect(verifyUnsubscribeToken("foo@bar.com", token, "s3cret")).toBe(true);
    expect(verifyUnsubscribeToken("other@bar.com", token, "s3cret")).toBe(false);
    expect(verifyUnsubscribeToken("foo@bar.com", token, "wrong-secret")).toBe(false);
    expect(verifyUnsubscribeToken("foo@bar.com", "deadbeef", "s3cret")).toBe(false);
    const url = unsubscribeUrl("https://theunboundgame.com/", "foo@bar.com", "s3cret");
    expect(url).toBe(
      `https://theunboundgame.com/api/beta-unsubscribe?e=foo%40bar.com&t=${token}`,
    );
  });
});

describe("the template", () => {
  test("an update letter carries name, headline, lines, game link, unsubscribe", () => {
    const unsub = "https://theunboundgame.com/api/beta-unsubscribe?e=a%40b.co&t=abc";
    const mail = renderUpdateEmail(ENTRY, { unsubscribeUrl: unsub });
    expect(mail.subject).toBe("The Unbound — A Test Pour");
    expect(mail.html).toContain("THE UNBOUND");
    expect(mail.html).toContain("November 30, 2026 — A Test Pour");
    expect(mail.html).toContain("Something shipped.");
    expect(mail.html).toContain("Big thing"); // bold markers stripped
    expect(mail.html).not.toContain("**");
    expect(mail.html).toContain('href="https://theunboundgame.com"');
    expect(mail.html).toContain(unsub.replace(/&/g, "&amp;"));
    expect(mail.text).toContain("• Big thing landed.");
    expect(mail.text).toContain(unsub);
  });

  test("headlines are escaped in HTML, never raw", () => {
    const evil: BetaUpdateEntry = { date: "D", title: "<script>x</script>", blocks: [{ kind: "p", text: "ok" }] };
    const mail = renderUpdateEmail(evil, { unsubscribeUrl: "https://x.test/u" });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("&lt;script&gt;");
  });

  test("the welcome letter digests the whole backlog", () => {
    const mail = renderWelcomeEmail(BETA_BACKLOG_ENTRIES, { unsubscribeUrl: "https://x.test/u" });
    expect(mail.subject).toContain("you're on the list");
    for (const entry of BETA_BACKLOG_ENTRIES) {
      expect(mail.html).toContain(entry.title);
      expect(mail.text).toContain(entry.title);
    }
  });
});

describe("the send gates", () => {
  const noFetch = (async () => {
    throw new Error("fetch must not be called when unconfigured");
  }) as typeof fetch;

  test("unconfigured: nothing attempted, caller told plainly", async () => {
    expect(betaMailConfigured({})).toBe(false);
    expect(await sendBetaWelcome({ to: "a@b.co", env: {}, fetchImpl: noFetch })).toEqual({
      sent: false,
      reason: "not_configured",
    });
    const summary = await sendBetaUpdateToList({ entry: ENTRY, env: {}, fetchImpl: noFetch });
    expect(summary).toEqual({ configured: false, recipients: 0, sent: 0, failed: 0 });
  });

  test("the mail adapter: a text-only send carries no html key", async () => {
    let seenBody = "";
    const okFetch = async (_url: string, init?: { body?: string }) => {
      seenBody = init?.body ?? "";
      return { ok: true, status: 200 } as Response;
    };
    const res = await sendEmail({
      to: "a@b.co",
      subject: "S",
      text: "T",
      env: { RESEND_API_KEY: "k" },
      fetchImpl: okFetch as typeof fetch,
    });
    expect(res).toEqual({ sent: true });
    const body = JSON.parse(seenBody);
    expect(body).not.toHaveProperty("html");
    expect(body).not.toHaveProperty("headers");
  });

  test("configured: one letter per subscriber, each with its own token", async () => {
    const bodies: Record<string, string>[] = [];
    const okFetch = async (_url: string, init?: { body?: string }) => {
      bodies.push(JSON.parse(init?.body ?? "{}"));
      return { ok: true, status: 200 } as Response;
    };
    const summary = await sendBetaUpdateToList({
      entry: ENTRY,
      env: { RESEND_API_KEY: "k" },
      fetchImpl: okFetch as typeof fetch,
      list: async () => [{ email: "one@x.co" }, { email: "two@x.co" }],
    });
    expect(summary).toEqual({ configured: true, recipients: 2, sent: 2, failed: 0 });
    expect(bodies.length).toBe(2);
    for (const body of bodies) {
      expect(body.from).toContain("updates@theunboundgame.com");
      expect(body.subject).toBe("The Unbound — A Test Pour");
      const token = unsubscribeToken(body.to as string, "k");
      expect(body.text as string).toContain(`t=${token}`);
      expect((body.headers as Record<string, string>)["List-Unsubscribe"]).toContain(`t=${token}`);
    }
    expect(bodies[0].to).not.toBe(bodies[1].to);
  });

  test("one refusal never stops the rest of the list", async () => {
    let calls = 0;
    const flakyFetch = async () => {
      calls++;
      return { ok: calls > 1, status: calls > 1 ? 200 : 500 } as Response;
    };
    const summary = await sendBetaUpdateToList({
      entry: ENTRY,
      env: { RESEND_API_KEY: "k" },
      fetchImpl: flakyFetch as typeof fetch,
      list: async () => [{ email: "one@x.co" }, { email: "two@x.co" }],
    });
    expect(summary).toEqual({ configured: true, recipients: 2, sent: 1, failed: 1 });
  });
});

describe("the doors", () => {
  function memoryStore() {
    const rows = new Map<string, number>();
    return {
      rows,
      add: async (email: string, createdAt: number) => {
        if (rows.has(email)) return { added: false };
        rows.set(email, createdAt);
        return { added: true };
      },
    };
  }

  test("the welcome rides a first signup only", async () => {
    const store = memoryStore();
    const welcomed: string[] = [];
    const sendWelcome = async (email: string) => {
      welcomed.push(email);
    };
    const first = await handleBetaSignupRequest({
      rawBody: JSON.stringify({ email: "  Foo@Bar.com " }),
      add: store.add,
      sendWelcome,
    });
    expect(first).toEqual({ status: 200, body: { ok: true } });
    expect(welcomed).toEqual(["foo@bar.com"]);
    const again = await handleBetaSignupRequest({
      rawBody: JSON.stringify({ email: "foo@bar.com" }),
      add: store.add,
      sendWelcome,
    });
    expect(again).toEqual({ status: 200, body: { ok: true, already: true } });
    expect(welcomed).toEqual(["foo@bar.com"]);
  });

  test("a welcome failure never changes the signup's answer", async () => {
    const store = memoryStore();
    const res = await handleBetaSignupRequest({
      rawBody: JSON.stringify({ email: "foo@bar.com" }),
      add: store.add,
      sendWelcome: async () => {
        throw new Error("mail is down");
      },
    });
    expect(res).toEqual({ status: 200, body: { ok: true } });
    expect(store.rows.has("foo@bar.com")).toBe(true);
  });

  test("the unsubscribe door removes only on a token that checks out", async () => {
    const removed: string[] = [];
    const remove = async (email: string) => {
      removed.push(email);
      return { removed: true };
    };
    const env = { BETA_MAIL_SECRET: "s3cret" };
    const good = await handleBetaUnsubscribeRequest({
      search: `e=foo%40bar.com&t=${unsubscribeToken("foo@bar.com", "s3cret")}`,
      env,
      remove,
    });
    expect(good.status).toBe(200);
    expect(good.html).toContain("off the list");
    expect(removed).toEqual(["foo@bar.com"]);
    const bad = await handleBetaUnsubscribeRequest({
      search: "e=foo%40bar.com&t=deadbeef",
      env,
      remove,
    });
    expect(bad.status).toBe(400);
    expect(removed).toEqual(["foo@bar.com"]); // unchanged
  });

  test("the path is the mailed one, and the three hosts agree", () => {
    expect(BETA_UNSUBSCRIBE_PATH).toBe("/api/beta-unsubscribe");
    const serve = readFileSync(join(SITE_ROOT, "serve.ts"), "utf8");
    const vercel = readFileSync(join(SITE_ROOT, "vercel-entry.ts"), "utf8");
    const vite = readFileSync(join(SITE_ROOT, "vite.config.ts"), "utf8");
    expect(serve).toContain("BETA_UNSUBSCRIBE_PATH");
    expect(vercel).toContain("BETA_UNSUBSCRIBE_PATH");
    expect(vite).toContain('BETA_UNSUBSCRIBE_PATH = "/api/beta-unsubscribe"');
  });
});
