// PASSWORD POLICY tests (owner ruling, Oct 24 2026): 12+ characters with a
// capital, a number and a special — enforced at the server set door, every
// rejection naming exactly what is missing; sign-in never re-judged.
//
// Run: bun test site/src/game/password-policy.test.ts
import { describe, expect, test } from "bun:test";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  passwordIssues,
  passwordComplies,
  passwordPolicyError,
  PASSWORD_ISSUE_NAMES,
} from "./password-policy";

describe("the policy itself", () => {
  test("too short is rejected and named", () => {
    // compliant in every class except length
    expect(passwordIssues("Ab1!xyz")).toEqual(["short"]);
    expect(passwordPolicyError("Ab1!xyz")?.includes(PASSWORD_ISSUE_NAMES.short) ?? false).toBe(true);
  });

  test("no capital is rejected and named", () => {
    expect(passwordIssues("abcdefghij1!")).toEqual(["capital"]);
    expect(passwordPolicyError("abcdefghij1!")?.includes(PASSWORD_ISSUE_NAMES.capital) ?? false).toBe(true);
  });

  test("no number is rejected and named", () => {
    expect(passwordIssues("Abcdefghijk!")).toEqual(["number"]);
    expect(passwordPolicyError("Abcdefghijk!")?.includes(PASSWORD_ISSUE_NAMES.number) ?? false).toBe(true);
  });

  test("no special character is rejected and named", () => {
    expect(passwordIssues("Abcdefghijk1")).toEqual(["special"]);
    expect(passwordPolicyError("Abcdefghijk1")?.includes(PASSWORD_ISSUE_NAMES.special) ?? false).toBe(true);
  });

  test("an empty password names everything it is missing", () => {
    expect(passwordIssues("")).toEqual(["short", "capital", "number", "special"]);
    const err = passwordPolicyError("")!;
    for (const name of Object.values(PASSWORD_ISSUE_NAMES)) expect(err?.includes(name) ?? false).toBe(true);
  });

  test("a compliant password is accepted", () => {
    expect(passwordComplies("Str0ng!Passw")).toBe(true);
    expect(passwordPolicyError("Str0ng!Passw")).toBeNull();
    expect(passwordComplies("Abcdefghij1!")).toBe(true); // exactly 12
  });
});

// The server layer: auth.signup IS the function the signup endpoint calls
// (api.ts signupFn delegates to it verbatim), so a weak password failing here
// is a weak password failing at the API. The store runs on its filesystem
// fallback inside a temp cwd so the test never touches real data.
const pwDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-policy-"));
process.chdir(pwDir);
const auth = await import("./auth");
const store = await import("./store");

describe("server enforcement (auth.signup / auth.login)", () => {

  test("a direct signup attempt with a weak password fails, naming the gap", async () => {
    const cases: [string, string][] = [
      ["Ab1!xyz", PASSWORD_ISSUE_NAMES.short],
      ["abcdefghij1!", PASSWORD_ISSUE_NAMES.capital],
      ["Abcdefghijk!", PASSWORD_ISSUE_NAMES.number],
      ["Abcdefghijk1", PASSWORD_ISSUE_NAMES.special],
    ];
    for (const [i, [pw, named]] of cases.entries()) {
      const res = await auth.signup(`weakling${i}`, pw);
      expect(res.ok).toBe(false);
      expect(res.error?.includes(named) ?? false).toBe(true);
      // and nothing was created behind the rejection
      const accounts = await store.loadAccounts();
      expect(accounts[`weakling${i}`] === undefined).toBe(true);
    }
  });

  test("a compliant password signs up", async () => {
    const name = `compliant-${Date.now()}`;
    const res = await auth.signup(name, "Str0ng!Passw");
    expect(res.ok).toBe(true);
    expect(typeof res.token).toBe("string");
    const accounts = await store.loadAccounts();
    expect(accounts[name] !== undefined).toBe(true);
  });

  test("sign-in is NOT policy-checked: a pre-policy password still logs in", async () => {
    // A legacy account created under the old 4-character minimum, written
    // straight into the store the way the old signup would have written it.
    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = crypto.scryptSync("weak", salt, 64).toString("hex");
    const accounts = await store.loadAccounts();
    accounts["legacy"] = { passwordHash, salt, createdAt: Date.now() };
    await store.saveAccounts(accounts);

    const res = await auth.login("legacy", "weak");
    expect(res.ok).toBe(true); // no force-reset, no policy wall at the door
    const bad = await auth.login("legacy", "wrong");
    expect(bad.ok).toBe(false);
  });
});
