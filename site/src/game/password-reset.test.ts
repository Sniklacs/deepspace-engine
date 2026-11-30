// ACCOUNT RECOVERY tests (Nov 6 2026): email on accounts, the
// forgot-password flow, and the owner's keyed recovery path.
//
// The flow tests compose the same calls the endpoints make, over the
// real store on its filesystem fallback in a temp cwd (the
// password-policy.test.ts pattern); source locks then pin that the
// endpoints, hosts and UI really are wired to those calls.
//
// Run: bun test site/src/game/password-reset.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SITE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const T0 = Date.UTC(2026, 10, 6, 12, 0, 0); // 2026-11-06 12:00 UTC

// Deterministic mail seam: the sandbox has no sender key, and the suite
// must never depend on one appearing.
delete process.env.RESEND_API_KEY;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "acct-recovery-"));
process.chdir(dir);
const auth = await import("./auth");
const store = await import("./store");
const reset = await import("./password-reset");
const mailer = await import("./mailer");
const resetRoute = await import("./reset-route");
const ownerRecovery = await import("./owner-recovery-route");

const GOOD = "Str0ng!Passw";
const BETTER = "New3r!Passw0rd";

/** A sendMail seam that captures links instead of sending. */
function captureMail() {
  const sent: { to: string; link: string }[] = [];
  const sendMail = async (input: { to: string; link: string }) => {
    sent.push(input);
    return { sent: true };
  };
  return { sent, sendMail };
}

function tokenFromLink(link: string): string {
  return new URL(link, "https://example.test").searchParams.get("token") ?? "";
}

describe("email on accounts", () => {
  test("signup stores a given email, normalized; a bad shape is refused and creates nothing", async () => {
    const ok = await auth.signup("mailbox-one", GOOD, "  Player@Example.COM ");
    expect(ok.ok).toBe(true);
    const accounts = await store.loadAccounts();
    expect(accounts["mailbox-one"].email).toBe("player@example.com");

    const bad = await auth.signup("mailbox-two", GOOD, "not-an-email");
    expect(bad.ok).toBe(false);
    expect((await store.loadAccounts())["mailbox-two"]).toBeUndefined();

    const none = await auth.signup("mailbox-three", GOOD);
    expect(none.ok).toBe(true);
    expect((await store.loadAccounts())["mailbox-three"].email).toBeUndefined();
  });

  test("attach/change requires the current password — a wrong one moves nothing", async () => {
    await auth.signup("changer", GOOD);
    const wrong = await auth.setAccountEmail("changer", "new@example.com", "Wr0ng!Passw0rd");
    expect(wrong.ok).toBe(false);
    expect(await auth.getAccountEmail("changer")).toBeNull();

    const badShape = await auth.setAccountEmail("changer", "nope", GOOD);
    expect(badShape.ok).toBe(false);

    const right = await auth.setAccountEmail("changer", "New@Example.com", GOOD);
    expect(right.ok).toBe(true);
    expect(right.email).toBe("new@example.com");
    expect(await auth.getAccountEmail("changer")).toBe("new@example.com");
  });
});

describe("the forgot-password flow", () => {
  test("unknown name and unknown email get the identical answer — and record nothing", async () => {
    const byName = await reset.requestPasswordReset({ identifier: "no-such-colony", baseUrl: "https://example.test", now: T0 });
    const byEmail = await reset.requestPasswordReset({ identifier: "ghost@example.com", baseUrl: "https://example.test", now: T0 });
    expect(byName).toEqual(byEmail);
    expect(byName.ok).toBe(true);
    expect(byName.delivered).toBe(false);
    const file = await store.loadPasswordResets();
    expect(Object.keys(file.tokens).length).toBe(0);
    expect(Object.keys(file.requests).length).toBe(0);
  });

  test("a known account: token recorded HASHED only, letter carries the raw token", async () => {
    await auth.signup("locked-out", GOOD, "locked@example.com");
    const { sent, sendMail } = captureMail();
    const res = await reset.requestPasswordReset({
      identifier: "LOCKED@example.com", // by email, case-insensitive
      baseUrl: "https://example.test",
      now: T0,
      sendMail,
    });
    expect(res.delivered).toBe(true);
    expect(sent.length).toBe(1);
    expect(sent[0].to).toBe("locked@example.com");
    const raw = tokenFromLink(sent[0].link);
    expect(raw.length).toBeGreaterThan(20);
    const file = await store.loadPasswordResets();
    const keys = Object.keys(file.tokens);
    expect(keys).toEqual([reset.hashResetToken(raw)]); // the hash, never the token
    expect(keys.includes(raw)).toBe(false);
    expect(file.tokens[keys[0]].accountId).toBe("locked-out");
    expect(file.tokens[keys[0]].expiresAt).toBe(T0 + reset.RESET_TOKEN_TTL_MS);
  });

  test("rate limit: the 4th request inside the window mints no token", async () => {
    await auth.signup("eager", GOOD, "eager@example.com");
    const { sendMail } = captureMail();
    for (let i = 0; i < reset.RESET_MAX_REQUESTS_PER_WINDOW; i++) {
      await reset.requestPasswordReset({ identifier: "eager", baseUrl: "https://example.test", now: T0 + i * 1000, sendMail });
    }
    const before = Object.keys((await store.loadPasswordResets()).tokens).length;
    const fourth = await reset.requestPasswordReset({ identifier: "eager", baseUrl: "https://example.test", now: T0 + 4000, sendMail });
    expect(fourth.ok).toBe(true); // outwardly identical — the limit is silent
    const after = Object.keys((await store.loadPasswordResets()).tokens).length;
    expect(after).toBe(before);
  });

  test("confirm: policy judged, token single-use, sessions revoked, old password dead", async () => {
    const su = await auth.signup("comeback", GOOD, "comeback@example.com");
    const sessionToken = su.token!;
    expect(await auth.accountForToken(sessionToken)).toBe("comeback");
    const { sent, sendMail } = captureMail();
    await reset.requestPasswordReset({ identifier: "comeback", baseUrl: "https://example.test", now: T0, sendMail });
    const raw = tokenFromLink(sent[0].link);

    // A weak candidate is refused and the token survives the refusal.
    const weak = await reset.confirmPasswordReset({ token: raw, newPassword: "weak", now: T0 + 1000 });
    expect(weak.ok).toBe(false);
    expect(weak.error?.includes("still missing")).toBe(true);

    const done = await reset.confirmPasswordReset({ token: raw, newPassword: BETTER, now: T0 + 2000 });
    expect(done.ok).toBe(true);
    expect(done.accountId).toBe("comeback");

    // Single use: the same link is dead now.
    const reuse = await reset.confirmPasswordReset({ token: raw, newPassword: "An0ther!Pass", now: T0 + 3000 });
    expect(reuse.ok).toBe(false);

    // Sessions revoked; old password dead; new password walks in.
    expect(await auth.accountForToken(sessionToken)).toBeNull();
    expect((await auth.login("comeback", GOOD)).ok).toBe(false);
    expect((await auth.login("comeback", BETTER)).ok).toBe(true);
  });

  test("an expired link is refused and its token burned", async () => {
    await auth.signup("slowpoke", GOOD, "slow@example.com");
    const { sent, sendMail } = captureMail();
    await reset.requestPasswordReset({ identifier: "slowpoke", baseUrl: "https://example.test", now: T0, sendMail });
    const raw = tokenFromLink(sent[0].link);
    const late = await reset.confirmPasswordReset({
      token: raw,
      newPassword: BETTER,
      now: T0 + reset.RESET_TOKEN_TTL_MS + 1,
    });
    expect(late.ok).toBe(false);
    expect(late.error?.includes("expired")).toBe(true);
    const file = await store.loadPasswordResets();
    expect(file.tokens[reset.hashResetToken(raw)]).toBeUndefined();
  });

  test("no mail key: request still records the token and reports not-configured honestly", async () => {
    await auth.signup("patient", GOOD, "patient@example.com");
    // No sendMail seam → the real mailer, which has no key in this env.
    const res = await reset.requestPasswordReset({ identifier: "patient", baseUrl: "https://example.test", now: T0 });
    expect(res.ok).toBe(true);
    expect(res.mailConfigured).toBe(false);
    expect(res.delivered).toBe(false);
    const file = await store.loadPasswordResets();
    const mine = Object.values(file.tokens).filter((r) => r.accountId === "patient");
    expect(mine.length).toBe(1); // recorded, never silently dropped
  });
});

describe("the mailer seam", () => {
  test("no key → not_configured; key + healthy provider → sent; provider refusal → send_failed", async () => {
    expect(mailer.mailConfigured({})).toBe(false);
    expect(mailer.mailConfigured({ RESEND_API_KEY: "k" })).toBe(true);
    expect(await mailer.sendPasswordResetEmail({ to: "a@b.co", link: "L", env: {} })).toEqual({
      sent: false,
      reason: "not_configured",
    });
    let seenBody = "";
    const okFetch = async (_url: string, init?: { body?: string }) => {
      seenBody = init?.body ?? "";
      return { ok: true, status: 200 } as Response;
    };
    const sentRes = await mailer.sendPasswordResetEmail({
      to: "a@b.co",
      link: "https://example.test/reset-password?token=abc",
      env: { RESEND_API_KEY: "k" },
      fetchImpl: okFetch as typeof fetch,
    });
    expect(sentRes.sent).toBe(true);
    expect(seenBody.includes("token=abc")).toBe(true);
    const badFetch = async () => ({ ok: false, status: 500 }) as Response;
    expect(
      await mailer.sendPasswordResetEmail({
        to: "a@b.co",
        link: "L",
        env: { RESEND_API_KEY: "k" },
        fetchImpl: badFetch as typeof fetch,
      })
    ).toEqual({ sent: false, reason: "send_failed" });
  });
});

describe("the reset page (raw route)", () => {
  test("the path is the mailed one, and the two modules agree on it", () => {
    expect(resetRoute.RESET_PASSWORD_PATH).toBe("/reset-password");
    expect(reset.RESET_PASSWORD_PATH).toBe("/reset-password");
  });

  test("GET renders the form with the token riding along; POST spends it", async () => {
    await auth.signup("pager", GOOD, "pager@example.com");
    const { sent, sendMail } = captureMail();
    await reset.requestPasswordReset({ identifier: "pager", baseUrl: "https://example.test", now: T0, sendMail });
    const raw = tokenFromLink(sent[0].link);

    const get = await resetRoute.handleResetPasswordRequest({ method: "GET", token: raw });
    expect(get.status).toBe(200);
    expect(get.html?.includes("Reset your password")).toBe(true);
    expect(get.html?.includes(raw)).toBe(true);

    const mismatch = await resetRoute.handleResetPasswordRequest({
      method: "POST",
      rawBody: new URLSearchParams({ token: raw, password: BETTER, confirm: "Different1!x" }).toString(),
    });
    expect(mismatch.html?.includes("type the new one twice")).toBe(true);

    const post = await resetRoute.handleResetPasswordRequest({
      method: "POST",
      rawBody: new URLSearchParams({ token: raw, password: BETTER, confirm: BETTER }).toString(),
    });
    expect(post.html?.includes("Password changed")).toBe(true);
    expect((await auth.login("pager", BETTER)).ok).toBe(true);
  });
});

describe("owner recovery (the keyed support path)", () => {
  const KEY = "owner-sekret";
  const call = (key: string | null, body: unknown, expectedKey?: string) =>
    ownerRecovery.handleOwnerRecoveryRequest({
      key,
      rawBody: typeof body === "string" ? body : JSON.stringify(body),
      expectedKey: expectedKey ?? KEY,
    });

  test("the gate fails closed: no key, wrong key, unconfigured — all the same 404", async () => {
    expect((await call(null, { account: "x", newPassword: BETTER })).status).toBe(404);
    expect((await call("wrong", { account: "x", newPassword: BETTER })).status).toBe(404);
    expect((await call(KEY, { account: "x", newPassword: BETTER }, "")).status).toBe(404);
  });

  test("bad body is a 400; unknown account a 404; weak password a 400 naming the policy", async () => {
    expect((await call(KEY, "{not json")).status).toBe(400);
    expect((await call(KEY, { account: "ghost", newPassword: BETTER })).status).toBe(404);
    await auth.signup("rescue-me", GOOD);
    const weak = await call(KEY, { account: "rescue-me", newPassword: "weak" });
    expect(weak.status).toBe(400);
    expect(JSON.stringify(weak.body).includes("still missing")).toBe(true);
    expect((await auth.login("rescue-me", GOOD)).ok).toBe(true); // unmoved
  });

  test("behind the key: password set, sessions revoked, outstanding reset tokens burned", async () => {
    const su = await auth.signup("rescue-two", GOOD, "rescue2@example.com");
    const { sent, sendMail } = captureMail();
    await reset.requestPasswordReset({ identifier: "rescue-two", baseUrl: "https://example.test", now: T0, sendMail });
    const raw = tokenFromLink(sent[0].link);

    const res = await call(KEY, { account: "Rescue-Two", newPassword: BETTER });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, accountId: "rescue-two" });
    expect(await auth.accountForToken(su.token!)).toBeNull();
    expect((await auth.login("rescue-two", GOOD)).ok).toBe(false);
    expect((await auth.login("rescue-two", BETTER)).ok).toBe(true);
    // The mailed link that was floating around is dead after an owner reset.
    const spend = await reset.confirmPasswordReset({ token: raw, newPassword: "An0ther!Pass", now: T0 + 1000 });
    expect(spend.ok).toBe(false);
  });
});

describe("wiring (source locks)", () => {
  const read = (rel: string) => readFileSync(join(SITE_ROOT, rel), "utf8");

  test("all three hosts answer both recovery paths", () => {
    for (const host of ["serve.ts", "vercel-entry.ts"]) {
      const src = read(host);
      expect(src.includes("RESET_PASSWORD_PATH")).toBe(true);
      expect(src.includes("handleResetPasswordRequest")).toBe(true);
      expect(src.includes("OWNER_RECOVERY_PATH")).toBe(true);
      expect(src.includes("handleOwnerRecoveryRequest")).toBe(true);
    }
    const vite = read("vite.config.ts");
    // The config repeats the literals; pin them to the route modules' own.
    expect(vite.includes(`const RESET_PASSWORD_PATH = "${resetRoute.RESET_PASSWORD_PATH}"`)).toBe(true);
    expect(vite.includes(`const OWNER_RECOVERY_PATH = "${ownerRecovery.OWNER_RECOVERY_PATH}"`)).toBe(true);
    expect(vite.includes("resetPasswordDevRoute()")).toBe(true);
    expect(vite.includes("ownerRecoveryDevRoute()")).toBe(true);
  });

  test("the api delegates to the engine and exports the doors", () => {
    const api = read("src/game/api.ts");
    expect(api.includes("requestPasswordResetFn")).toBe(true);
    expect(api.includes("setAccountEmailFn")).toBe(true);
    expect(api.includes("accountEmailFn")).toBe(true);
    expect(api.includes('from "./password-reset"')).toBe(true);
    expect(api.includes("authSignup(data.username, data.password, data.email)")).toBe(true);
  });

  test("the UI carries the forgot door and the email section", () => {
    const play = read("src/routes/play.tsx");
    expect(play.includes('t("auth.forgotLink")')).toBe(true);
    expect(play.includes("requestPasswordResetFn")).toBe(true);
    expect(play.includes("setAccountEmailFn")).toBe(true);
    expect(play.includes("AccountEmailSection")).toBe(true);
  });
});
