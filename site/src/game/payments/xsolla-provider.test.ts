// xsolla-provider.test.ts — THE MINT'S BOUND (Nov 9 2026).
//
// The convicted defect (store diagnostic, Nov 8 2026): the token mint
// awaited Xsolla with no timeout anywhere, so a stalled upstream hung
// the server function — and the player's Buy button on "Opening
// checkout…" — forever. These pins hold the bound:
//   · a fetch that never resolves (and ignores the abort signal, the
//     pathological case) still yields a MintFailure within the bound;
//   · a fetch that honours the abort gets the same truthful failure;
//   · the failure is the MintFailure shape, with the honest words;
//   · a slow-but-inside-the-bound mint, and an ordinary refusal, are
//     exactly what they were before the bound existed.
//
// NOTE: this repo's bun `Matchers` type stubs declare only a subset of
// matchers (see graphics-quality.test.ts) — string containment and
// range checks are written as boolean assertions on purpose.
import { describe, expect, test } from "bun:test";
import {
  mintXsollaPaymentToken,
  XSOLLA_TIMEOUT_ERROR,
  XSOLLA_TOKEN_REQUEST_TIMEOUT_MS,
} from "./xsolla-provider";

const BASE = {
  projectId: "316904",
  apiKey: "test-key",
  accountId: "sniklacs",
  skuId: "Votive-small",
};

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/** A fetch that never settles and never looks at the abort signal. */
const neverFetch = (() => new Promise<Response>(() => {})) as unknown as typeof fetch;

describe("the mint's bound", () => {
  test("the shipped bound is 15 seconds", () => {
    expect(XSOLLA_TOKEN_REQUEST_TIMEOUT_MS).toBe(15_000);
  });

  test("a fetch that never resolves yields a MintFailure within the bound", async () => {
    const started = Date.now();
    const res = await mintXsollaPaymentToken({ ...BASE, fetchImpl: neverFetch, timeoutMs: 60 });
    const elapsed = Date.now() - started;
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe(XSOLLA_TIMEOUT_ERROR);
    // It waited for the bound (not an instant refusal) and came back
    // promptly after it (not at the 15s production bound, not never).
    expect(elapsed >= 40).toBe(true);
    expect(elapsed).toBeLessThan(5_000);
  });

  test("a fetch that honours the abort signal gets the same failure", async () => {
    const abortingFetch = ((_url: unknown, init?: { signal?: AbortSignal }) =>
      new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("The operation was aborted.", "AbortError")),
        );
      })) as unknown as typeof fetch;
    const res = await mintXsollaPaymentToken({ ...BASE, fetchImpl: abortingFetch, timeoutMs: 60 });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe(XSOLLA_TIMEOUT_ERROR);
  });

  test("the request carries the abort signal to the fetch", async () => {
    let sawSignal = false;
    const fastFetch = ((_url: unknown, init?: { signal?: AbortSignal }) => {
      sawSignal = init?.signal instanceof AbortSignal;
      return Promise.resolve(jsonResponse(200, { token: "tok-123", order_id: 42 }));
    }) as unknown as typeof fetch;
    const res = await mintXsollaPaymentToken({ ...BASE, fetchImpl: fastFetch, timeoutMs: 1_000 });
    expect(sawSignal).toBe(true);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.token).toBe("tok-123");
      expect(res.orderId).toBe(42);
      expect(res.payUrl.includes("tok-123")).toBe(true);
    }
  });

  test("a slow mint inside the bound still succeeds", async () => {
    const slowFetch = (() =>
      new Promise<Response>((resolve) =>
        setTimeout(() => resolve(jsonResponse(200, { token: "tok-slow", order_id: 7 })), 40),
      )) as unknown as typeof fetch;
    const res = await mintXsollaPaymentToken({ ...BASE, fetchImpl: slowFetch, timeoutMs: 2_000 });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.token).toBe("tok-slow");
  });

  test("an ordinary refusal is unchanged (not mistaken for a timeout)", async () => {
    const refuseFetch = (() =>
      Promise.resolve(jsonResponse(422, { message: "bad sku" }))) as unknown as typeof fetch;
    const res = await mintXsollaPaymentToken({ ...BASE, fetchImpl: refuseFetch, timeoutMs: 2_000 });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.includes("Xsolla refused the checkout (HTTP 422")).toBe(true);
      expect(res.error.includes("bad sku")).toBe(true);
      expect(res.error).not.toBe(XSOLLA_TIMEOUT_ERROR);
    }
  });

  test("a network error is still 'could not reach', not a timeout", async () => {
    const downFetch = (() => Promise.reject(new Error("ECONNRESET"))) as unknown as typeof fetch;
    const res = await mintXsollaPaymentToken({ ...BASE, fetchImpl: downFetch, timeoutMs: 2_000 });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.includes("Could not reach Xsolla")).toBe(true);
  });
});
