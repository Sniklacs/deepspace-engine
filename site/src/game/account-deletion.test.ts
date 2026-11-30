// ACCOUNT DELETION SAFEGUARDS tests (owner Oct 24 2026, ruling 2):
// confirm-before-anything, a 24-hour cancellable cooldown, execution only
// after the lapse, and the nefarious-activity watch that flags a day with
// more than 10 deletion requests.
//
// The api endpoints are thin compositions of auth + store + this module
// (the repo's standing pattern — cf. alliance-kitty.test.ts), so the flow
// tests compose the same calls the handlers make, over the real store on
// its filesystem fallback in a temp cwd; source locks then pin that the
// handlers really are wired that way (no direct destruction path).
//
// Run: bun test site/src/game/account-deletion.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DELETION_COOLDOWN_MS,
  DELETION_FLAG_THRESHOLD,
  deletionDayKey,
  deletionDue,
  pendingDeletion,
  recordDeletionRequest,
  scheduleDeletion,
} from "./account-deletion";
import type { AccountRecord, DeletionWatchFile } from "./store";

const T0 = Date.UTC(2026, 9, 24, 12, 0, 0); // 2026-10-24 12:00 UTC
const rec = (extra: Partial<AccountRecord> = {}): AccountRecord => ({
  passwordHash: "x",
  salt: "y",
  createdAt: T0,
  ...extra,
});

describe("the cooldown stamps", () => {
  test("scheduling sets executeAt exactly 24h out", () => {
    const s = scheduleDeletion(T0);
    expect(s.requestedAt).toBe(T0);
    expect(s.executeAt).toBe(T0 + DELETION_COOLDOWN_MS);
    expect(DELETION_COOLDOWN_MS).toBe(24 * 60 * 60 * 1000);
  });

  test("no deletion executes before the window lapses — and does at it", () => {
    const s = scheduleDeletion(T0);
    const r = rec({ deletionRequestedAt: s.requestedAt, deletionExecuteAt: s.executeAt });
    expect(pendingDeletion(r)).toEqual(s);
    expect(deletionDue(r, s.executeAt - 1)).toBe(false);
    expect(deletionDue(r, s.executeAt)).toBe(true);
    expect(deletionDue(r, s.executeAt + 60_000)).toBe(true);
    expect(deletionDue(rec(), T0)).toBe(false); // nothing pending, never due
  });

  test("cancelling (clearing the stamps) restores a normal record", () => {
    const s = scheduleDeletion(T0);
    const r = rec({ deletionRequestedAt: s.requestedAt, deletionExecuteAt: s.executeAt });
    delete r.deletionRequestedAt;
    delete r.deletionExecuteAt;
    expect(pendingDeletion(r)).toBeNull();
    expect(deletionDue(r, s.executeAt + 1)).toBe(false);
  });
});

describe("the watch (nefarious-activity flag)", () => {
  const empty = (): DeletionWatchFile => ({ version: 1, days: {} });

  test("the flag trips on the 11th request of a day — not the 10th", () => {
    const w = empty();
    for (let i = 1; i <= DELETION_FLAG_THRESHOLD; i++) {
      const out = recordDeletionRequest(w, `acct-${i}`, T0);
      expect(out.count).toBe(i);
      expect(out.flagged).toBe(false);
      expect(out.newlyFlagged).toBe(false);
    }
    const eleventh = recordDeletionRequest(w, "acct-11", T0);
    expect(eleventh.count).toBe(11);
    expect(eleventh.flagged).toBe(true);
    expect(eleventh.newlyFlagged).toBe(true);
    const twelfth = recordDeletionRequest(w, "acct-12", T0);
    expect(twelfth.flagged).toBe(true);
    expect(twelfth.newlyFlagged).toBe(false); // the flag trips once
    expect(w.days[deletionDayKey(T0)].accounts.includes("acct-11")).toBe(true);
  });

  test("days are counted separately (UTC)", () => {
    const w = empty();
    for (let i = 0; i < 11; i++) recordDeletionRequest(w, `a-${i}`, T0);
    const nextDay = recordDeletionRequest(w, "b-0", T0 + 24 * 60 * 60 * 1000);
    expect(nextDay.count).toBe(1);
    expect(nextDay.flagged).toBe(false);
    expect(deletionDayKey(T0)).toBe("2026-10-24");
  });
});

const delDir = fs.mkdtempSync(path.join(os.tmpdir(), "acct-deletion-"));
const VICTIM = `victim-${Date.now()}`;
const DOOMED = `doomed-${Date.now()}`;
process.chdir(delDir);
const auth = await import("./auth");
const store = await import("./store");

describe("the composed flow over the real store", () => {

  test("deletion requires the confirm: a wrong password schedules nothing", async () => {
    const su = await auth.signup(VICTIM, "Str0ng!Passw");
    expect(su.ok).toBe(true);
    // the endpoint's gate: password verified on the server before anything
    expect(await auth.verifyPassword(VICTIM, "Wr0ng!Passw")).toBe(false);
    expect(await auth.verifyPassword(VICTIM, "Str0ng!Passw")).toBe(true);
    // gated off => the record carries no stamps (nothing was scheduled)
    const accounts = await store.loadAccounts();
    expect(pendingDeletion(accounts[VICTIM])).toBeNull();
  });

  test("schedule → persists → cancel inside the window restores normal", async () => {
    const stamp = scheduleDeletion(Date.now());
    const accounts = await store.loadAccounts();
    accounts[VICTIM].deletionRequestedAt = stamp.requestedAt;
    accounts[VICTIM].deletionExecuteAt = stamp.executeAt;
    await store.saveAccounts(accounts);

    const reloaded = await store.loadAccounts();
    expect(pendingDeletion(reloaded[VICTIM])).toEqual(stamp); // survives reload

    // cancel: clear the stamps, exactly as cancelAccountDeletionFn does
    delete reloaded[VICTIM].deletionRequestedAt;
    delete reloaded[VICTIM].deletionExecuteAt;
    await store.saveAccounts(reloaded);
    const after = await store.loadAccounts();
    expect(after[VICTIM] !== undefined).toBe(true); // the account itself is intact
    expect(pendingDeletion(after[VICTIM])).toBeNull();
  });

  test("the watch persists: a flagged day survives a save/load round trip", async () => {
    const watch: DeletionWatchFile = { version: 1, days: {} };
    let outcome;
    for (let i = 0; i < 11; i++) outcome = recordDeletionRequest(watch, `mass-${i}`, T0);
    expect(outcome!.newlyFlagged).toBe(true);
    await store.saveDeletionWatch(watch);
    const reloaded = await store.loadDeletionWatch();
    const day = reloaded.days[deletionDayKey(T0)];
    expect(day.count).toBe(11);
    expect(day.flagged).toBe(true);
    expect(day.accounts.includes("mass-10")).toBe(true);
  });

  test("a due account purges; a pending one does not", async () => {
    const accounts = await store.loadAccounts();
    accounts[DOOMED] = { passwordHash: "x", salt: "y", createdAt: 1, deletionRequestedAt: 1, deletionExecuteAt: 2 };
    await store.saveAccounts(accounts);
    const now = Date.now();
    const all = await store.loadAccounts();
    expect(deletionDue(all[DOOMED], now)).toBe(true);
    expect(deletionDue(all[VICTIM], now)).toBe(false);
    // the sweep's destruction calls, as purgeAccount composes them
    await store.deleteAccountRecord(DOOMED);
    const after = await store.loadAccounts();
    expect(after[DOOMED] === undefined).toBe(true);
    expect(after[VICTIM] !== undefined).toBe(true);
  });
});

describe("the handlers are wired as safeguarded (source locks on api.ts)", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const api = readFileSync(join(here, "api.ts"), "utf-8");
  const trash = api.slice(api.indexOf("const trashAccountFn"), api.indexOf("const cancelAccountDeletionFn"));

  test("the confirm door verifies the password BEFORE scheduling anything", () => {
    expect(trash.indexOf("authVerifyPassword")).toBeGreaterThan(-1);
    expect(trash.indexOf("authVerifyPassword")).toBeLessThan(trash.indexOf("scheduleDeletion"));
    expect(trash.includes("recordDeletionRequest")).toBe(true); // every request hits the watch
  });

  test("the confirm door never destroys: purge lives only behind the sweep", () => {
    expect(trash.includes("purgeAccount(")).toBe(false);
    expect(api.split("await purgeAccount(").length - 1).toBe(1); // the sweep's loop
    expect(api.includes("async function purgeAccount")).toBe(true);
  });

  test("the sweep runs on the ordinary touches: getState, login, the deletion doors", () => {
    expect(api.split("sweepDueAccountDeletions()").length - 1 > 4).toBe(true);
    const login = api.slice(api.indexOf("const loginFn"), api.indexOf("const logoutFn"));
    expect(login.includes("sweepDueAccountDeletions()")).toBe(true);
  });

  test("cancel + status doors exist and are exported", () => {
    expect(api.includes("const cancelAccountDeletionFn")).toBe(true);
    expect(api.includes("const accountDeletionStatusFn")).toBe(true);
    const exportsBlock = api.slice(api.indexOf("export {"));
    expect(exportsBlock.includes("cancelAccountDeletionFn,")).toBe(true);
    expect(exportsBlock.includes("accountDeletionStatusFn,")).toBe(true);
  });
});
