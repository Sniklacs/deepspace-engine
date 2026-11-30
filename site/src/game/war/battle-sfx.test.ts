// Unit tests for the battle-SFX pure mappings (no audio needed).

import { describe, expect, test } from "bun:test";
import {
  blastGain, blastCutoff, voiceCutoff, NEAR_CUTOFF_FLOOR, stingerForPhase, battleSfx,
  impactParams, fireDull,
  SFX_BASE, SFX_FILES, explosionFile,
  VOICE_FILES, voiceFile, plasmaGain, PLASMA_FLOOR, shotJitterMs, VOICE_TUNING,
} from "./battle-sfx";

describe("blastGain", () => {
  test("point-blank is near full", () => {
    expect(blastGain(0, false)).toBeGreaterThan(0.8);
  });
  test("falls off with distance", () => {
    const near = blastGain(0.1, false);
    const mid = blastGain(0.5, false);
    const far = blastGain(1.0, false);
    expect(near).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(far);
    expect(far).toBeLessThan(0.12);
  });
  test("ground cam hits harder at the same distance", () => {
    expect(blastGain(0.5, true)).toBeGreaterThan(blastGain(0.5, false));
  });
  test("clamps out-of-range inputs", () => {
    expect(blastGain(-1, false)).toBeCloseTo(blastGain(0, false), 5);
    expect(blastGain(5, false)).toBeCloseTo(blastGain(1.2, false), 5);
    expect(blastGain(1.2, true)).toBeLessThan(1.000001);
  });
});

describe("blastCutoff", () => {
  test("near blasts keep their top end, far blasts are muffled", () => {
    const near = blastCutoff(0);
    const far = blastCutoff(1);
    expect(near).toBeGreaterThan(7000);
    expect(far).toBeLessThan(500);
    expect(blastCutoff(0.5)).toBeGreaterThan(far);
    expect(blastCutoff(0.5)).toBeLessThan(near);
  });
  test("clamps out-of-range inputs", () => {
    expect(blastCutoff(-2)).toBe(blastCutoff(0));
    expect(blastCutoff(99)).toBe(blastCutoff(1.2));
  });
});

describe("voiceCutoff — the near floor (owner's design law, Nov 5 2026; sound-proof fix, Nov 6)", () => {
  // A produced file must be heard WHOLE up front: inside the near
  // zone the live lowpass never closes below the floor, so the near
  // take the owner picked is not double-darkened by a filter stacked
  // on top of it. Beyond the near/far split the Depth Rule's curve
  // runs untouched.
  test("the near zone is floored — the take's top end survives up front", () => {
    expect(voiceCutoff(0)).toBe(NEAR_CUTOFF_FLOOR);
    expect(voiceCutoff(0.2)).toBe(NEAR_CUTOFF_FLOOR);
    expect(voiceCutoff(0.44)).toBe(NEAR_CUTOFF_FLOOR);
    expect(NEAR_CUTOFF_FLOOR).toBeGreaterThan(blastCutoff(0));
  });
  test("beyond the split it IS blastCutoff — far still reads far", () => {
    expect(voiceCutoff(0.45)).toBe(blastCutoff(0.45));
    expect(voiceCutoff(0.9)).toBe(blastCutoff(0.9));
    expect(voiceCutoff(1.2)).toBe(blastCutoff(1.2));
    expect(voiceCutoff(1.0)).toBeLessThan(500);
  });
  test("clamps out-of-range inputs like the curve it wraps", () => {
    expect(voiceCutoff(-2)).toBe(voiceCutoff(0));
    expect(voiceCutoff(99)).toBe(voiceCutoff(1.2));
  });
});

describe("stingerForPhase", () => {
  test("maps each doctrine phase to its stinger", () => {
    expect(stingerForPhase("touchdown")).toBe("touchdown");
    expect(stingerForPhase("contact")).toBe("contact");
    expect(stingerForPhase("weapons-free")).toBe("weaponsFree");
  });
  test("approach earns no stinger (deployment is silent — nothing has touched down)", () => {
    expect(stingerForPhase("approach")).toBeNull();
  });
  test("resolved earns no stinger (victor() owns the ending)", () => {
    expect(stingerForPhase("resolved")).toBeNull();
  });
});

describe("trigger surface", () => {
  // Every scene event the battle wires must have a live trigger method.
  // (Owner 2026-10-05: a silent battle traced to trigger wiring, so the
  // surface itself is pinned here.)
  test("exposes a trigger for every scene event", () => {
    for (const m of [
      "attach", "detach", "reset", "setCamera", "setZoomAudioLevel",
      "phase", "explosion", "impact", "tracer", "dropship", "flankCrash",
      "orderAccepted", "orderRejected", "ping", "blip", "uiClick", "victor",
      "shot", "streakStart", "streakStop", "setEmitter", "setBoots",
    ] as const) {
      expect(typeof (battleSfx as any)[m]).toBe("function");
    }
  });
  test("triggers no-op safely when detached", () => {
    // Detached (no AudioContext in test env) — completing without throwing
    // is the assertion.
    battleSfx.impact(0.5, 0.5);
    battleSfx.impact(0.5, 0.5, false);
    battleSfx.tracer("snipe", 0.2, 0.8);
    battleSfx.tracer("crack");
    battleSfx.explosion(0.5, 0.5, true);
    battleSfx.shot("longeye", 0.3, 0.4);
    battleSfx.shot("bank", 0.3, 0.4);
    expect(battleSfx.streakStart(0.3, 0.4)).toBe(-1); // detached: no whistle
    battleSfx.streakStop(999);
    battleSfx.setEmitter("emp", true, 0.3, 0.4);
    battleSfx.setEmitter("gravitron", false);
    battleSfx.setBoots(true, 0.3, 0.4);
    expect(battleSfx.spatialEvents().length).toBe(0); // detached: nothing rendered, nothing logged
    expect(true).toBe(true);
  });
});

describe("THE BAKE — produced explosion files (sound round 3, landed)", () => {
  // Owner's fork, 2026-11-02: the explosions are PRODUCED FILES now,
  // not a live synth recipe — three rounds of recipe engineering each
  // missed his ear while the opening's produced boom never did. The
  // pins below are the file contract: the manifest is complete, and
  // the size/distance pick is the pinned mapping. The retired recipe
  // export (explosionParams) is gone on purpose.
  test("the manifest carries the explosion family — and nothing else", () => {
    const files = Object.values(SFX_FILES);
    expect(files.length).toBe(5);
    expect(new Set(files).size).toBe(5);
    for (const f of files) expect(f.endsWith(".m4a")).toBe(true);
    expect(SFX_BASE).toBe("/audio/sfx/");
    // the voice the game cannot be silent in — the reference recording
    expect(SFX_FILES.bigNear).toBe("boom-big-near.m4a");
    // NO bed file, NO comms files ship in this manifest: the bed is
    // dead (not replaced) and comms keeps its existing plumbing.
    expect((SFX_FILES as Record<string, string>).bedLoop).toBeUndefined();
    expect((SFX_FILES as Record<string, string>).distant).toBeUndefined();
  });
  test("near/far split at d = 0.45 for both sizes", () => {
    expect(explosionFile(true, 0.1, 0)).toBe(SFX_FILES.bigNear);
    expect(explosionFile(true, 0.44, 0)).not.toBe(SFX_FILES.bigFar);
    expect(explosionFile(true, 0.45, 0)).toBe(SFX_FILES.bigFar);
    expect(explosionFile(true, 1.0, 0)).toBe(SFX_FILES.bigFar);
    expect(explosionFile(false, 0.1, 0)).toBe(SFX_FILES.smallNear);
    expect(explosionFile(false, 0.9, 0)).toBe(SFX_FILES.smallFar);
  });
  test("big near blasts alternate takes; far and small never do", () => {
    expect(explosionFile(true, 0.2, 0)).toBe(SFX_FILES.bigNear);
    expect(explosionFile(true, 0.2, 1)).toBe(SFX_FILES.bigNearB);
    expect(explosionFile(true, 0.2, 2)).toBe(SFX_FILES.bigNear);
    expect(explosionFile(true, 0.8, 1)).toBe(SFX_FILES.bigFar);
    expect(explosionFile(false, 0.2, 1)).toBe(SFX_FILES.smallNear);
  });
  test("farther is still quieter and duller — the live curves ride the files", () => {
    // The files replaced the VOICE, not the distance model: playback
    // gain/cutoff remain blastGain/blastCutoff (pinned above), so a
    // far file at a mid distance still dulls continuously.
    expect(blastGain(0.9, false)).toBeLessThan(blastGain(0.1, false));
    expect(blastCutoff(0.9)).toBeLessThan(blastCutoff(0.1));
  });
});

describe("NO BED — the wash is removed, not replaced (2026-11-02)", () => {
  // Owner, stranger run #2: the synthesized bed was "wave after wave
  // of static… taking up the whole thing." The bed machinery is
  // DELETED — there is no startBed to call, no bed gain to ride, no
  // intensity surface feeding it. Between events, battle is quiet.
  test("the bed machinery is gone from the engine surface", () => {
    expect((battleSfx as any).startBed).toBeUndefined();
    expect((battleSfx as any).stopBed).toBeUndefined();
    expect((battleSfx as any).setIntensity).toBeUndefined();
    expect((battleSfx as any).boomAtDist).toBeUndefined();
  });
  test("detach is a safe no-op and attached reads the context", () => {
    battleSfx.detach(); // nothing to stop — completing is the assertion
    expect(battleSfx.attached).toBe(false); // no context in the test env
  });
});

describe("EXIT TEARDOWN — the scene's sounds end with the scene (2026-11-03)", () => {
  // Owner, deployment-screen grade: "the sound of the way after you exit
  // that screen." One-shots used to play out their tails in the shell.
  // detach() now fades BOTH final gains — the battle bus AND the boom
  // tap (explosions and file voices bypass the bus, so fading the bus
  // alone would leave them ringing) — and the next battle wakes them.
  test("detach fades bus and boom tap to zero; reset wakes them", () => {
    const sfx = battleSfx as any;
    const mkGain = () => ({
      value: 1,
      cancelScheduledValues() { /* fake */ },
      setTargetAtTime(v: number) { this.value = v; },
    });
    const busGain = mkGain();
    const tapGain = mkGain();
    sfx.ctx = { currentTime: 0 };
    sfx.bus = { gain: busGain };
    sfx.boomTap = { gain: tapGain };
    sfx.busBaseGain = 0.9; // zoomGain defaults to 1 (band 4)
    try {
      battleSfx.detach();
      expect(busGain.value).toBe(0.0001);
      expect(tapGain.value).toBe(0.0001);
      battleSfx.reset(); // a new battle starts — outputs wake pre-gesture
      expect(tapGain.value).toBe(1);
      expect(busGain.value).toBe(0.9);
    } finally {
      // Restore the detached singleton the other suites expect.
      sfx.ctx = null;
      sfx.bus = null;
      sfx.boomTap = null;
      sfx.silenced = false;
    }
  });
});

describe("depth pass — fireDull and impactParams", () => {
  test("fire loses its top end with distance, never inverts", () => {
    expect(fireDull(0)).toBe(1);
    expect(fireDull(1)).toBeCloseTo(0.35, 5);
    expect(fireDull(0.5)).toBeGreaterThan(fireDull(1));
    expect(fireDull(-1)).toBe(1);
    expect(fireDull(9)).toBeCloseTo(0.35, 5);
  });
  test("impacts ride the distance curve and vary by seed", () => {
    const near = impactParams(0.1, false, 1);
    const far = impactParams(0.9, false, 1);
    expect(near.gain).toBeCloseTo(blastGain(0.1, false), 5);
    expect(far.gain).toBeLessThan(near.gain);
    expect(far.cutoff).toBeLessThan(near.cutoff);
    expect(far.cutoff > 499.9).toBe(true);
    expect(near.detune.length).toBe(4);
    const a = impactParams(0.3, false, 3);
    const b = impactParams(0.3, false, 4);
    expect(a.detune.join(",") === b.detune.join(",")).toBe(false);
    for (const m of a.detune) {
      expect(m > 0.969).toBe(true);
      expect(m < 1.031).toBe(true);
    }
  });
});

describe("PHASE 2 — the owner's board, wired (2026-11-02)", () => {
  // The owner picked every seat by ear (PICKS.md is the ledger) and
  // the files are baked from THOSE takes only. The pins below are the
  // take manifest + the distance laws he ruled: the bank's ladder is
  // real takes, plasma obeys the presence floor, and there is NO
  // growl voice anywhere (owner: "take it completely out").
  test("the voice manifest carries exactly the picked takes", () => {
    const files = Object.values(VOICE_FILES);
    expect(files.length).toBe(23);
    expect(new Set(files).size).toBe(23);
    for (const f of files) expect(f.endsWith(".m4a")).toBe(true);
    expect(VOICE_FILES.longeyeNear).toBe("voice-longeye-near.m4a");   // sniper-c
    expect(VOICE_FILES.empLoop).toBe("voice-emp-loop.m4a");           // gravitron-recipe2, reassigned
    expect(VOICE_FILES.gravitronLoop).toBe("voice-gravitron-loop.m4a"); // march-d
    expect(VOICE_FILES.bootsLoop).toBe("voice-boots-loop.m4a");       // boots-c
    expect((VOICE_FILES as Record<string, string>).growlLoop).toBeUndefined();
    expect((VOICE_FILES as Record<string, string>).growl).toBeUndefined();
  });
  test("one-shots split near/far at d = 0.45, like the booms", () => {
    expect(voiceFile("turret", 0.1)).toBe(VOICE_FILES.turretNear);
    expect(voiceFile("turret", 0.45)).toBe(VOICE_FILES.turretFar);
    expect(voiceFile("bulwark", 0.2)).toBe(VOICE_FILES.bulwarkNear);
    expect(voiceFile("reaver", 0.9)).toBe(VOICE_FILES.reaverFar);
    expect(voiceFile("longeye", 0.2)).toBe(VOICE_FILES.longeyeNear);
    expect(voiceFile("longeye", 0.9)).toBe(VOICE_FILES.longeyeFar);
    expect(voiceFile("plasma", 0.2)).toBe(VOICE_FILES.plasmaNear);
    expect(voiceFile("trebuchet", 0.9)).toBe(VOICE_FILES.trebuchetFar);
  });
  test("the bank walks its REAL ladder in thirds — no synthetic far", () => {
    expect(voiceFile("bank", 0.1)).toBe(VOICE_FILES.bankClose);
    expect(voiceFile("bank", 0.32)).toBe(VOICE_FILES.bankClose);
    expect(voiceFile("bank", 0.33)).toBe(VOICE_FILES.bankMid);
    expect(voiceFile("bank", 0.5)).toBe(VOICE_FILES.bankMid);
    expect(voiceFile("bank", 0.66)).toBe(VOICE_FILES.bankFar);
    expect(voiceFile("bank", 1.0)).toBe(VOICE_FILES.bankFar);
  });
  test("plasma's presence floor: known at any range, never full-loud far", () => {
    // near plasma is the full curve — threat at your face reads at you
    expect(plasmaGain(0.05, false)).toBeCloseTo(blastGain(0.05, false), 5);
    // at the view edge the gain stops at the floor instead of dying
    expect(plasmaGain(1.0, false)).toBeCloseTo(PLASMA_FLOOR, 5);
    expect(plasmaGain(1.2, false)).toBeCloseTo(PLASMA_FLOOR, 5);
    // …and the floor is far under a near blast — distance still reads
    expect(plasmaGain(1.0, false)).toBeLessThan(plasmaGain(0.1, false) * 0.35);
  });
  test("sporadic jitter is seeded, bounded, and varies by seed", () => {
    for (let s = 1; s < 40; s++) {
      const j = shotJitterMs(s);
      expect(j >= 0).toBe(true);
      expect(j).toBeLessThan(150);
    }
    expect(shotJitterMs(7)).toBe(shotJitterMs(7)); // deterministic
    const spread = new Set(Array.from({ length: 24 }, (_, i) => shotJitterMs(i + 1)));
    expect(spread.size).toBeGreaterThan(12); // genuinely irregular
  });
  test("hierarchy: every shot voice sits under the boom's scale", () => {
    for (const t of Object.values(VOICE_TUNING)) {
      expect(t.gain).toBeLessThan(1.0);
      expect(t.cap).toBeGreaterThan(0);
      expect(t.minGapMs).toBeGreaterThan(0);
    }
    // the EMP's loop scale lives in setEmitter (0.34) — the quietest seat;
    // shots never dip that low at point blank except by distance itself.
    expect(VOICE_TUNING.longeye.gain).toBeGreaterThan(VOICE_TUNING.reaver.gain);
  });
});

describe("depth pass — listener seam (detached safety)", () => {
  test("the ground-layer surface exists and no-ops detached", () => {
    expect(typeof battleSfx.setListenerPose).toBe("function");
    expect(typeof battleSfx.spatialEvents).toBe("function");
    expect(typeof battleSfx.debugListener).toBe("function");
    battleSfx.setListenerPose(() => ({ x: 0.2, y: 0.3, heading: 0.5 }));
    const l = battleSfx.debugListener();
    expect(l.x).toBeCloseTo(0.2, 5);
    expect(l.heading).toBeCloseTo(0.5, 5);
    expect(l.ground).toBe(true); // heading implies the dirt
    expect(battleSfx.spatialEvents().length).toBe(0); // detached: nothing rendered, nothing logged
    battleSfx.setListenerPose(null);
    expect(battleSfx.debugListener().heading).toBeNull();
  });
});
