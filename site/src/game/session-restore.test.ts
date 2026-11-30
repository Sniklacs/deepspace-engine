// session-restore.test.ts — pins the load-stability rule: SILENCE IS NOT
// A VERDICT. A transport failure (a rejected promise) must never read as
// a sign-out; only a resolved `{ signedOut: true }` may end a session.
import { describe, expect, test as it } from "bun:test";
import { restoreSession, RESTORE_DELAYS_MS } from "./session-restore";

type Me = { signedOut?: boolean; ok?: boolean };
type St = { signedOut?: boolean; marker: string };

const okMe: Me = { ok: true };
const okState: St = { marker: "state" };
const noSleep = async () => {};

/** A thunk that rejects `fails` times, then resolves `value`. */
function flaky<T>(fails: number, value: T) {
  let calls = 0;
  return {
    calls: () => calls,
    fn: async (): Promise<T> => {
      calls++;
      if (calls <= fails) throw new Error("transport: the signal did not carry");
      return value;
    },
  };
}
/** A thunk that always rejects — the world is down. */
function dead<T>() {
  let calls = 0;
  return {
    calls: () => calls,
    fn: async (): Promise<T> => { calls++; throw new Error("transport: aborted"); },
  };
}

describe("restoreSession — silence is not a verdict", () => {
  it("signs in on the first clean pass", async () => {
    const out = await restoreSession<St>({
      me: async () => okMe,
      state: async () => okState,
      stateSignedOut: (s) => !!s.signedOut,
      sleep: noSleep,
    });
    expect(out.kind).toBe("signed-in");
    if (out.kind === "signed-in") expect(out.state.marker).toBe("state");
    expect(out.attempts).toBe(1);
  });

  it("a resolved signedOut from me is a verdict — no retry, signed out", async () => {
    const me = flaky<Me>(0, { signedOut: true });
    const out = await restoreSession<St>({
      me: me.fn,
      state: async () => okState,
      stateSignedOut: (s) => !!s.signedOut,
      sleep: noSleep,
    });
    expect(out.kind).toBe("signed-out");
    expect(me.calls()).toBe(1);
  });

  it("a resolved signedOut from state is a verdict — signed out", async () => {
    const out = await restoreSession<St>({
      me: async () => okMe,
      state: async () => ({ signedOut: true, marker: "x" }),
      stateSignedOut: (s) => !!s.signedOut,
      sleep: noSleep,
    });
    expect(out.kind).toBe("signed-out");
  });

  it("transport failures retry and then sign in — never a logout on the way", async () => {
    const me = flaky<Me>(2, okMe);
    const out = await restoreSession<St>({
      me: me.fn,
      state: async () => okState,
      stateSignedOut: (s) => !!s.signedOut,
      sleep: noSleep,
    });
    expect(out.kind).toBe("signed-in");
    expect(out.attempts).toBe(3);
  });

  it("a state-call transport failure retries the pair, not the logout", async () => {
    const st = flaky<St>(1, okState);
    const out = await restoreSession<St>({
      me: async () => okMe,
      state: st.fn,
      stateSignedOut: (s) => !!s.signedOut,
      sleep: noSleep,
    });
    expect(out.kind).toBe("signed-in");
    expect(out.attempts).toBe(2);
  });

  it("a fully dead world ends UNREACHABLE after the ladder — not signed-out", async () => {
    const me = dead<Me>();
    const out = await restoreSession<St>({
      me: me.fn,
      state: async () => okState,
      stateSignedOut: (s) => !!s.signedOut,
      sleep: noSleep,
    });
    expect(out.kind).toBe("unreachable");
    expect(out.attempts).toBe(RESTORE_DELAYS_MS.length + 1);
    expect(me.calls()).toBe(RESTORE_DELAYS_MS.length + 1);
  });

  it("an empty (null) me answer is a broken answer, not a verdict", async () => {
    const out = await restoreSession<St>({
      me: async () => null,
      state: async () => okState,
      stateSignedOut: (s) => !!s.signedOut,
      sleep: noSleep,
      delaysMs: [0, 0],
    });
    expect(out.kind).toBe("unreachable");
    expect(out.attempts).toBe(3);
  });

  it("honours cancellation between attempts", async () => {
    let stopped = false;
    const out = await restoreSession<St>({
      me: async () => { throw new Error("transport"); },
      state: async () => okState,
      stateSignedOut: (s) => !!s.signedOut,
      sleep: async () => { stopped = true; },
      shouldStop: () => stopped,
    });
    expect(out.kind).toBe("stopped");
  });

  it("waits on the configured ladder between attempts", async () => {
    const waits: number[] = [];
    const me = flaky<Me>(2, okMe);
    await restoreSession<St>({
      me: me.fn,
      state: async () => okState,
      stateSignedOut: (s) => !!s.signedOut,
      sleep: async (ms) => { waits.push(ms); },
      delaysMs: [10, 20, 30],
    });
    expect(waits).toEqual([10, 20]);
  });
});
