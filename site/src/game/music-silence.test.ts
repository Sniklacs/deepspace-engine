// THE MUSIC SILENCE CLAIM — the contract (owner order, Nov 8 2026):
// "When the prologue plays or is showing, stop the music." While the
// film stands, the landing/intro music is STOPPED; when it leaves,
// the music returns to exactly the state it would have had — music
// that was not on is never turned on. The registry's behavior is
// audited here directly; the wiring seams (the film claims at its own
// mount; the music system obeys transitions and gates its starters)
// are source-pinned, the house style.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  claimMusicSilence,
  musicSilenceClaimCount,
  musicSilenceClaimed,
  onMusicSilenceChange,
} from "./music-silence";

const here = dirname(fileURLToPath(import.meta.url));
const readSrc = (rel: string) => readFileSync(join(here, rel), "utf8");

describe("music silence claim registry", () => {
  test("unclaimed by default; one claim stands until its release", () => {
    expect(musicSilenceClaimed()).toBe(false);
    expect(musicSilenceClaimCount()).toBe(0);
    const release = claimMusicSilence();
    expect(musicSilenceClaimed()).toBe(true);
    expect(musicSilenceClaimCount()).toBe(1);
    release();
    expect(musicSilenceClaimed()).toBe(false);
    expect(musicSilenceClaimCount()).toBe(0);
  });

  test("nested claims: listeners hear transitions only, never double-fire", () => {
    const seen: boolean[] = [];
    const off = onMusicSilenceChange((claimed) => seen.push(claimed));
    const releaseA = claimMusicSilence();
    const releaseB = claimMusicSilence();
    expect(musicSilenceClaimCount()).toBe(2);
    releaseA();
    // One claim still stands: still silenced, no release transition.
    expect(musicSilenceClaimed()).toBe(true);
    expect(seen).toEqual([true]);
    releaseB();
    expect(musicSilenceClaimed()).toBe(false);
    expect(seen).toEqual([true, false]);
    off();
  });

  test("a release is idempotent — a double release cannot unclaim another holder", () => {
    const releaseA = claimMusicSilence();
    const releaseB = claimMusicSilence();
    releaseA();
    releaseA();
    expect(musicSilenceClaimCount()).toBe(1);
    expect(musicSilenceClaimed()).toBe(true);
    releaseB();
    expect(musicSilenceClaimCount()).toBe(0);
    expect(musicSilenceClaimed()).toBe(false);
  });

  test("an unsubscribed listener hears nothing further", () => {
    const seen: boolean[] = [];
    const off = onMusicSilenceChange((claimed) => seen.push(claimed));
    off();
    const release = claimMusicSilence();
    release();
    expect(seen).toEqual([]);
  });

  test("a throwing listener never breaks the claim itself", () => {
    const off = onMusicSilenceChange(() => {
      throw new Error("listener boom");
    });
    const release = claimMusicSilence();
    expect(musicSilenceClaimed()).toBe(true);
    release();
    expect(musicSilenceClaimed()).toBe(false);
    off();
  });
});

describe("music silence wiring (source pins)", () => {
  const prologue = readSrc("../components/tutorial/DoorPrologue.tsx");
  const intro = readSrc("../components/IntroSequence.tsx");

  test("the film claims the audio at its own mount seam and releases on unmount", () => {
    expect(prologue.includes('from "../../game/music-silence"')).toBe(true);
    expect(prologue.includes("useEffect(() => claimMusicSilence(), [])")).toBe(true);
  });

  test("the intro music obeys claim transitions: suspend on claim, resume on release", () => {
    expect(intro.includes("onMusicSilenceChange")).toBe(true);
    expect(intro.includes("suspendIntroMusic()")).toBe(true);
    expect(intro.includes("resumeIntroMusic()")).toBe(true);
  });

  test("the music starters are gated while a claim stands", () => {
    // The chain never advances under a film, and a start requested
    // under a film is deferred, not dropped and not played.
    expect(intro.includes("if (musicSilenceClaimed()) return;")).toBe(true);
    expect(intro.includes("deferredMusicStart = true;")).toBe(true);
  });

  test("the film's own narration is never the claim's business", () => {
    // The narration stays the graded LOUD master at its own volume,
    // exactly as produced — the claim touches the landing music only.
    expect(prologue.includes("a.volume = 1.0")).toBe(true);
    expect(prologue.includes("music-silence")).toBe(true);
    const claimLine = prologue
      .split("\n")
      .find((line) => line.includes("claimMusicSilence()"));
    expect(claimLine).toBeDefined();
    expect(claimLine!.includes("audio")).toBe(false);
  });
});
