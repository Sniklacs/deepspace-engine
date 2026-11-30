// officer-speech.test.ts — THE GENERIC VOICE, PINNED (Nov 22 2026):
// the officer's composed lines (completion reports, suggestions)
// ride the same seam as his keyed lines — the device's generic
// voice, his delivery, and the mute law: muted means silent AND
// unrecorded; unmuted means spoken and auditable.

import { describe, expect, test } from "bun:test";
import { officerLastSpoken, setOfficerDeps, speakOfficerText } from "./officer";

function fakeSynth() {
  const spoken: string[] = [];
  return {
    spoken,
    synth: {
      getVoices: () => [],
      speak: (u: SpeechSynthesisUtterance) => {
        spoken.push(u.text);
      },
      cancel: () => {},
    },
  };
}

describe("speakOfficerText", () => {
  test("speaks the composed line and records it", () => {
    const { spoken, synth } = fakeSynth();
    setOfficerDeps({
      synth,
      makeUtterance: (text) => ({ text }) as SpeechSynthesisUtterance,
      isMuted: () => false,
    });
    speakOfficerText("en", "Research complete: Chorus-Sig Jammers.");
    expect(spoken).toEqual(["Research complete: Chorus-Sig Jammers."]);
    expect(officerLastSpoken()?.text).toBe("Research complete: Chorus-Sig Jammers.");
    setOfficerDeps(null);
  });

  test("muted: silent, and no trace is recorded", () => {
    const { spoken, synth } = fakeSynth();
    const before = officerLastSpoken();
    setOfficerDeps({
      synth,
      makeUtterance: (text) => ({ text }) as SpeechSynthesisUtterance,
      isMuted: () => true,
    });
    speakOfficerText("en", "This must never be heard.");
    expect(spoken).toEqual([]);
    expect(officerLastSpoken()).toBe(before);
    setOfficerDeps(null);
  });

  test("empty lines are never spoken", () => {
    const { spoken, synth } = fakeSynth();
    setOfficerDeps({
      synth,
      makeUtterance: (text) => ({ text }) as SpeechSynthesisUtterance,
      isMuted: () => false,
    });
    speakOfficerText("en", "   ");
    expect(spoken).toEqual([]);
    setOfficerDeps(null);
  });
});
