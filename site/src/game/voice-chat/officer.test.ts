// officer.test.ts — THE HELM-OFFICER SEAM: one voice, measured
// delivery, cancel-and-replace, and silence under mute. The voice
// PICK itself is Hans's pencil — this pins the seam he picks into:
// deterministic placeholder choice, the delivery constants on every
// utterance, and that a muted game never speaks.
import { afterEach, describe, expect, test } from "bun:test";
import { OFFICER_DELIVERY, pickOfficerVoice, setOfficerDeps, speakOfficer } from "./officer";

afterEach(() => setOfficerDeps(null));

function voice(lang: string, name = "v"): SpeechSynthesisVoice {
  return { lang, name } as SpeechSynthesisVoice;
}

describe("the placeholder pick (Hans's officer replaces it)", () => {
  test("prefers en-GB, then en-US, then any en, then the default", () => {
    expect(pickOfficerVoice([voice("fr-FR"), voice("en-US"), voice("en-GB")])?.lang).toBe("en-GB");
    expect(pickOfficerVoice([voice("fr-FR"), voice("en-US")])?.lang).toBe("en-US");
    expect(pickOfficerVoice([voice("en-AU")])?.lang).toBe("en-AU");
    expect(pickOfficerVoice([voice("fr-FR")])?.lang).toBe("fr-FR");
    expect(pickOfficerVoice([])).toBeNull();
  });
});

describe("speaking", () => {
  function rig(muted: boolean) {
    const spoken: Array<{ text: string; rate: number; pitch: number; lang: string }> = [];
    let cancels = 0;
    setOfficerDeps({
      isMuted: () => muted,
      synth: {
        getVoices: () => [voice("en-GB", "Officer Placeholder")],
        cancel: () => {
          cancels += 1;
        },
        speak: (u: SpeechSynthesisUtterance) => {
          spoken.push({ text: u.text, rate: u.rate, pitch: u.pitch, lang: u.lang });
        },
      },
      makeUtterance: (text: string) =>
        ({ text, rate: 1, pitch: 1, lang: "", voice: null }) as unknown as SpeechSynthesisUtterance,
    });
    return { spoken, cancels: () => cancels };
  }

  test("the verification line speaks, at the officer's measured delivery", () => {
    const r = rig(false);
    speakOfficer("en", "vchat.officerOpen");
    expect(r.spoken).toHaveLength(1);
    expect(r.spoken[0].text).toBe("Comms are open.");
    expect(r.spoken[0].rate).toBe(OFFICER_DELIVERY.rate);
    expect(r.spoken[0].pitch).toBe(OFFICER_DELIVERY.pitch);
    expect(r.cancels()).toBe(1); // cancel-and-replace, always
  });

  test("the closing line pairs the opening one", () => {
    const r = rig(false);
    speakOfficer("en", "vchat.officerClosed");
    expect(r.spoken[0].text).toBe("Comms closed.");
  });

  test("a muted game is never spoken over", () => {
    const r = rig(true);
    speakOfficer("en", "vchat.officerOpen");
    expect(r.spoken).toHaveLength(0);
  });

  test("no synthesis on the device = silence, never a throw", () => {
    setOfficerDeps({ isMuted: () => false, synth: null });
    expect(() => speakOfficer("en", "vchat.officerOpen")).not.toThrow();
  });
});
