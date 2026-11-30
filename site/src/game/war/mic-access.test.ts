// Tests for game/war/mic-access.ts — the microphone ASK (owner
// 2026-10-24: "I need microphone permissions — and I haven't seen any
// yet").
//
// NOTE: this repo's bun `Matchers` type stubs only declare a subset of
// matchers — `toContain` and friends are TYPE ERRORS here. These tests
// use only the declared ones (toBe / toEqual / toHaveLength / toBeNull).
//
// Run: bun test src/game/war/mic-access.test.ts
import { describe, test, expect } from "bun:test";
import { micErrorKind, micPermissionState, requestMicAccess } from "./mic-access";
import {
  createVoiceRecognizer,
  type SpeechRecognitionCtor,
  type SpeechRecognitionLike,
} from "./voice-recognizer";

describe("micErrorKind — the recognizer's error strings, mapped to explanations", () => {
  test("permission deaths are denials", () => {
    expect(micErrorKind("not-allowed")).toBe("denied");
    expect(micErrorKind("service-not-allowed")).toBe("denied");
  });

  test("hardware and network deaths keep their own kinds", () => {
    expect(micErrorKind("audio-capture")).toBe("no-device");
    expect(micErrorKind("network")).toBe("network");
  });

  test("anything else is 'other' — including a manual stop's 'aborted'", () => {
    expect(micErrorKind("aborted")).toBe("other");
    // Nov 10 2026: an empty listen is its own fact, not a generic failure.
    expect(micErrorKind("no-speech")).toBe("no-speech");
    expect(micErrorKind(undefined)).toBe("other");
  });
});

describe("micPermissionState — the standing answer, without asking", () => {
  const perms = (state: string) => ({
    query: async () => ({ state }),
  });

  test("granted / denied / prompt pass through untouched", async () => {
    expect(await micPermissionState({ permissions: perms("granted") })).toBe("granted");
    expect(await micPermissionState({ permissions: perms("denied") })).toBe("denied");
    expect(await micPermissionState({ permissions: perms("prompt") })).toBe("prompt");
  });

  test("no Permissions API → unknown (callers treat it as 'try the ask')", async () => {
    expect(await micPermissionState({ permissions: null, mediaDevices: null })).toBe("unknown");
    expect(await micPermissionState({})).toBe("unknown");
  });

  test("a throwing query (an unknown permission name) → unknown, never a crash", async () => {
    const bad = {
      query: async () => {
        throw new Error("microphone is not a permission name here");
      },
    };
    expect(await micPermissionState({ permissions: bad })).toBe("unknown");
  });
});

describe("requestMicAccess — the ask itself, on the player's gesture", () => {
  test("granted: a live stream answers — and every track is stopped (ask, never listen)", async () => {
    let stopped = 0;
    const track = () => ({
      stop: () => {
        stopped++;
      },
    });
    const mediaDevices = {
      getUserMedia: async () => ({ getTracks: () => [track(), track()] }),
    };
    expect(await requestMicAccess({ mediaDevices })).toBe("granted");
    expect(stopped).toBe(2);
  });

  test("the browser's refusal is a denial, named as one", async () => {
    const mediaDevices = {
      getUserMedia: async () => {
        const e = new Error("refused");
        e.name = "NotAllowedError";
        throw e;
      },
    };
    expect(await requestMicAccess({ mediaDevices })).toBe("denied");
  });

  test("no device / other failures are 'unavailable', not denials", async () => {
    const mediaDevices = {
      getUserMedia: async () => {
        const e = new Error("no mic here");
        e.name = "NotFoundError";
        throw e;
      },
    };
    expect(await requestMicAccess({ mediaDevices })).toBe("unavailable");
  });

  test("no getUserMedia seam at all → unavailable, never a throw", async () => {
    expect(await requestMicAccess({ mediaDevices: null })).toBe("unavailable");
    expect(await requestMicAccess({})).toBe("unavailable");
  });
});

describe("the recognizer reports WHY it died (owner 2026-10-24)", () => {
  class StubRec implements SpeechRecognitionLike {
    lang = "";
    interimResults = false;
    continuous = false;
    maxAlternatives = 0;
    onresult: SpeechRecognitionLike["onresult"] = null;
    onerror: SpeechRecognitionLike["onerror"] = null;
    onend: SpeechRecognitionLike["onend"] = null;
    start() {}
    stop() {}
    emitError(error: string) {
      this.onerror?.({ error });
    }
  }

  function makeStub() {
    let stub: StubRec | null = null;
    const Ctor = class extends StubRec {
      constructor() {
        super();
        stub = this;
      }
    } as unknown as SpeechRecognitionCtor;
    return { Ctor, get: () => stub! };
  }

  test("a 'not-allowed' death reaches onError as 'denied', and onDone still fires once", () => {
    const { Ctor, get } = makeStub();
    const kinds: string[] = [];
    let dones = 0;
    const rec = createVoiceRecognizer("en", () => {}, () => dones++, Ctor, (k) => kinds.push(k));
    expect(rec).not.toBeNull();
    rec!.start();
    get().emitError("not-allowed");
    expect(kinds).toEqual(["denied"]);
    expect(dones).toBe(1);
  });

  test("a manual stop is silent: a trailing 'aborted' never reaches onError", () => {
    const { Ctor, get } = makeStub();
    const kinds: string[] = [];
    const rec = createVoiceRecognizer("en", () => {}, () => {}, Ctor, (k) => kinds.push(k));
    rec!.start();
    rec!.stop();
    get().emitError("aborted");
    expect(kinds).toHaveLength(0);
  });

  test("without an onError listener the lane behaves exactly as before", () => {
    const { Ctor, get } = makeStub();
    let dones = 0;
    const rec = createVoiceRecognizer("en", () => {}, () => dones++, Ctor);
    rec!.start();
    get().emitError("network");
    expect(dones).toBe(1);
  });

  test("the wake ear's continuous mode is opt-in only (voice comms 2026-11-09)", () => {
    const a = makeStub();
    createVoiceRecognizer("en", () => {}, () => {}, a.Ctor);
    expect(a.get().continuous).toBe(false); // push-to-talk default, unchanged
    const b = makeStub();
    createVoiceRecognizer("en", () => {}, () => {}, b.Ctor, undefined, { continuous: true });
    expect(b.get().continuous).toBe(true);
  });
});
