// WEAPON-SOUND ROUTING PINS (weapon-sound crew, Nov 20 2026).
//
// The owner's ear report: "pew pew" laser where real weapons should
// be, chainguns not coming through, no real good explosions. These
// pins hold the routing half of the fix in place:
//   · the thunder (a siege piece) takes the siege voice on the ground
//     too — never the synth laser ("crack");
//   · the warden is the ONE kind still routed to "crack" — it is
//     unseated (no owner-picked take exists for it; see the crew's
//     clip shopping list). When a warden take is baked, this pin is
//     the thing that must change, loudly;
//   · the chaingun's shared spacing floor sits UNDER the gun's own
//     280 ms cycle (ground-turret-auto EXCHANGE_TICK_S), so starts
//     track muzzles instead of rationing ~2–3/s across the field;
//   · the big boom family is reachable by name: explosionFile(true)
//     is a boom-big file, (false) a boom-small file — GroundView now
//     passes big=true for turret/machine/Eye deaths, thunder-kind
//     deaths, and ordnance landings (the call sites are the fix; this
//     pins the file half they depend on).
import { describe, expect, test } from "bun:test";
import { tracerVoiceFor } from "../ground/ground-fight";
import { VOICE_TUNING, explosionFile } from "./battle-sfx";

describe("weapon-sound routing", () => {
  test("thunder takes the siege voice on the ground, never the laser", () => {
    expect(tracerVoiceFor("thunder")).toBe("snipe");
  });

  test("longeye takes the siege voice", () => {
    expect(tracerVoiceFor("longeye")).toBe("snipe");
  });

  test("the warden is the last unseated kind on the laser (documented remainder)", () => {
    expect(tracerVoiceFor("warden")).toBe("crack");
  });

  test("chaingun spacing floor sits under the gun's 280 ms cycle", () => {
    expect(VOICE_TUNING.turret.minGapMs).toBe(160);
    expect(VOICE_TUNING.turret.minGapMs).toBeLessThan(280);
    expect(VOICE_TUNING.turret.cap).toBe(3);
  });

  test("the big boom family is reachable by name", () => {
    expect(explosionFile(true, 0.1, 0)).toContain("boom-big");
    expect(explosionFile(true, 0.9, 0)).toContain("boom-big");
    expect(explosionFile(false, 0.1, 0)).toContain("boom-small");
  });
});
