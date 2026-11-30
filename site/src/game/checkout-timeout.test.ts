// checkout-timeout.test.ts — THE CLIENT'S BOUNDED WAIT (Nov 9 2026).
//
// The other half of the storefront no-timeout fix: the overlay's buy
// handlers awaited the server with no bound, so a stall left the Buy
// button on "Opening checkout…" for the rest of the session. These pins
// hold the helper the handlers now share (game/checkout-timeout.ts):
// in-time answers pass through untouched, a stall becomes a distinct
// CheckoutTimeoutError at the bound, and a late answer changes nothing.
//
// NOTE: this repo's bun `Matchers` type stubs declare only a subset of
// matchers (see graphics-quality.test.ts) — range checks are written as
// boolean assertions on purpose.
import { describe, expect, test } from "bun:test";
import {
  CHECKOUT_OPEN_TIMEOUT_MS,
  CheckoutTimeoutError,
  isCheckoutTimeout,
  withCheckoutTimeout,
} from "./checkout-timeout";

describe("withCheckoutTimeout", () => {
  test("the shipped client bound is 20 seconds", () => {
    expect(CHECKOUT_OPEN_TIMEOUT_MS).toBe(20_000);
  });

  test("an in-time resolution passes through untouched", async () => {
    const value = await withCheckoutTimeout(Promise.resolve({ ok: true, url: "https://pay.example" }), 1_000);
    expect(value).toEqual({ ok: true, url: "https://pay.example" });
  });

  test("an in-time rejection passes through untouched (same error, not a timeout)", async () => {
    const boom = new Error("server exploded");
    let caught: unknown;
    try {
      await withCheckoutTimeout(Promise.reject(boom), 1_000);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBe(boom);
    expect(isCheckoutTimeout(caught)).toBe(false);
  });

  test("work that never settles rejects with CheckoutTimeoutError at the bound", async () => {
    const started = Date.now();
    let caught: unknown;
    try {
      await withCheckoutTimeout(new Promise<never>(() => {}), 50);
    } catch (e) {
      caught = e;
    }
    const elapsed = Date.now() - started;
    expect(caught).toBeInstanceOf(CheckoutTimeoutError);
    expect(isCheckoutTimeout(caught)).toBe(true);
    expect(elapsed >= 35).toBe(true);
    expect(elapsed).toBeLessThan(5_000);
  });

  test("a late resolution after the bound does not resurrect the wait", async () => {
    let settled = "";
    const slow = new Promise<string>((resolve) => setTimeout(() => resolve("late"), 120));
    try {
      await withCheckoutTimeout(slow, 40);
      settled = "resolved";
    } catch (e) {
      settled = isCheckoutTimeout(e) ? "timed-out" : "other-error";
    }
    expect(settled).toBe("timed-out");
    // Let the late answer land; nothing may throw or change the outcome.
    await new Promise((r) => setTimeout(r, 160));
    expect(settled).toBe("timed-out");
  });

  test("a late REJECTION after the bound stays handled (no unhandled rejection)", async () => {
    const slow = new Promise<string>((_, reject) => setTimeout(() => reject(new Error("too late")), 80));
    let caught: unknown;
    try {
      await withCheckoutTimeout(slow, 30);
    } catch (e) {
      caught = e;
    }
    expect(isCheckoutTimeout(caught)).toBe(true);
    // If the race had left the loser's rejection unhandled, bun would
    // report it and fail this file's run; surviving past it is the pin.
    await new Promise((r) => setTimeout(r, 120));
  });
});
