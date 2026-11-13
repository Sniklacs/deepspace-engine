// voice-window.test.ts — THE LISTENING WINDOW + RECEIPT-LENGTH
// ANSWERS (owner rulings, Nov 13 2026):
//   · "The mic time is way too short. Extend it to twenty seconds."
//     — MIC_LISTEN_WINDOW_MS is 20_000, the session runs windowed,
//     phrases land as spoken, and the WINDOW (not the browser) ends
//     it, with its own honest report.
//   · "Answer time is never charged" — the window clock pauses
//     whole while a net answer plays.
//   · "Answers stay receipt-length" — the spoken form of an answer
//     is its receipt (spokenAnswerReceipt); the text rail keeps the
//     whole line.

import { describe, expect, test } from "bun:test";
import {
  createVoiceRecognizer,
  MIC_LISTEN_WINDOW_MS,
  MIC_MAX_ALTERNATIVES,
  type SpeechRecognitionCtor,
  type SpeechResultEventLike,
} from "./voice-recognizer";
import { spokenAnswerReceipt, SPOKEN_RECEIPT_MAX_CHARS } from "../../components/comms-host";

class StubRec {
  lang = "";
  interimResults = false;
  continuous = false;
  maxAlternatives = 0;
  onresult: ((ev: SpeechResultEventLike) => void) | null = null;
  onerror: ((ev: { error?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  stopped = false;
  start() {
    this.started = true;
  }
  stop() {
    this.stopped = true;
  }
  emitFinal(transcript: string, alternatives: string[] = []) {
    const alt: Record<number, { transcript: string }> = { 0: { transcript } };
    alternatives.forEach((a, i) => {
      alt[i + 1] = { transcript: a };
    });
    const entry = {
      isFinal: true,
      length: 1 + alternatives.length,
      ...alt,
    } as unknown as SpeechResultEventLike["results"][number];
    this.onresult?.({ resultIndex: 0, results: [entry] as unknown as SpeechResultEventLike["results"] });
  }
}

const mkCtor = (box: { stub: StubRec | null }) =>
  class extends StubRec {
    constructor() {
      super();
      box.stub = this;
    }
  } as unknown as SpeechRecognitionCtor;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("THE WINDOW (owner ruling: twenty seconds)", () => {
  test("the ruled constant stands at 20 s, and the lane asks for alternatives", () => {
    expect(MIC_LISTEN_WINDOW_MS).toBe(20_000);
    expect(MIC_MAX_ALTERNATIVES).toBeGreaterThan(1);
    const box: { stub: StubRec | null } = { stub: null };
    createVoiceRecognizer("en", () => {}, () => {}, mkCtor(box), undefined, { windowed: true });
    expect(box.stub!.maxAlternatives).toBe(MIC_MAX_ALTERNATIVES);
    expect(box.stub!.continuous).toBe(true);
  });

  test("phrases land as spoken and the session stays open until the window runs out", async () => {
    const box: { stub: StubRec | null } = { stub: null };
    const heard: string[] = [];
    let dones = 0;
    let windowEnds = 0;
    const rec = createVoiceRecognizer(
      "en",
      (t) => heard.push(t),
      () => dones++,
      mkCtor(box),
      undefined,
      { windowed: true, windowMs: 350, onWindowEnd: () => windowEnds++ },
    );
    rec!.start();
    box.stub!.emitFinal("pilot");
    box.stub!.emitFinal("sariel");
    expect(heard).toEqual(["pilot", "sariel"]);
    expect(dones).toBe(0); // a landed phrase does NOT end the transmission
    await sleep(600);
    expect(windowEnds).toBe(1);
    expect(dones).toBe(1);
  });

  test("a silent window ends with the window's own report — no-result stays quiet", async () => {
    const box: { stub: StubRec | null } = { stub: null };
    let dones = 0;
    let windowEnds = 0;
    let noResults = 0;
    const rec = createVoiceRecognizer(
      "en",
      () => {},
      () => dones++,
      mkCtor(box),
      undefined,
      {
        windowed: true,
        windowMs: 300,
        onWindowEnd: () => windowEnds++,
        onNoResult: () => noResults++,
      },
    );
    rec!.start();
    await sleep(550);
    expect(windowEnds).toBe(1);
    expect(noResults).toBe(0);
    expect(dones).toBe(1);
  });

  test("ANSWER TIME IS NEVER CHARGED: the clock pauses while an answer plays", async () => {
    const box: { stub: StubRec | null } = { stub: null };
    let dones = 0;
    const t0 = Date.now();
    const rec = createVoiceRecognizer(
      "en",
      () => {},
      () => dones++,
      mkCtor(box),
      undefined,
      {
        windowed: true,
        windowMs: 300,
        // The answer plays for the first ~450 ms of wall time.
        answerPlaying: () => Date.now() - t0 < 450,
      },
    );
    rec!.start();
    await sleep(500);
    expect(dones).toBe(0); // 300 ms window, ~450 ms of it spent answering — still open
    await sleep(500);
    expect(dones).toBe(1); // his own 300 ms ran out after the answer finished
  });

  test("alternatives ride the transcript event (the snapper's input)", () => {
    const box: { stub: StubRec | null } = { stub: null };
    const events: { text: string; alternatives?: string[] }[] = [];
    const rec = createVoiceRecognizer(
      "en",
      (text, alternatives) => events.push({ text, alternatives }),
      () => {},
      mkCtor(box),
      undefined,
      { windowed: true, windowMs: 60_000 },
    );
    rec!.start();
    box.stub!.emitFinal("basket", ["vaskar", "faster"]);
    expect(events).toEqual([{ text: "basket", alternatives: ["vaskar", "faster"] }]);
    rec!.stop();
  });

  test("a manual stop inside the window reports nothing and ends at once", async () => {
    const box: { stub: StubRec | null } = { stub: null };
    let dones = 0;
    let windowEnds = 0;
    let noResults = 0;
    const rec = createVoiceRecognizer(
      "en",
      () => {},
      () => dones++,
      mkCtor(box),
      undefined,
      {
        windowed: true,
        windowMs: 60_000,
        onWindowEnd: () => windowEnds++,
        onNoResult: () => noResults++,
      },
    );
    rec!.start();
    rec!.stop();
    expect(dones).toBe(1);
    await sleep(50);
    expect(windowEnds).toBe(0);
    expect(noResults).toBe(0);
  });
});

describe("RECEIPT-LENGTH SPOKEN ANSWERS", () => {
  test("a short answer speaks whole", () => {
    expect(spokenAnswerReceipt("Sariel here, Commander — go ahead.")).toBe(
      "Sariel here, Commander — go ahead.",
    );
  });

  test("a long status read speaks only its first sentence — the receipt", () => {
    const full =
      "Research running: Gravitic Theory. Level 3 of 5 stands in the Lab now, Commander, and the next advance reads back at forty Codices with the leader posted through the whole stretch of the timer and beyond.";
    const spoken = spokenAnswerReceipt(full);
    expect(spoken).toBe("Research running: Gravitic Theory.");
    expect(spoken.length <= SPOKEN_RECEIPT_MAX_CHARS).toBe(true);
  });

  test("one long sentence is capped at the receipt length, at a word edge", () => {
    const full =
      "The barracks stands ready with twelve Bulwarks mustered and four more in the queue behind them waiting on supplies that the Cradle has not yet gathered from the fields";
    const spoken = spokenAnswerReceipt(full);
    expect(spoken.length <= SPOKEN_RECEIPT_MAX_CHARS + 1).toBe(true);
    expect(spoken.endsWith("…")).toBe(true);
    expect(spoken).not.toContain("fields");
  });
});
