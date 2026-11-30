import { describe, expect, test as it } from "bun:test";
import { ORBIT_ALTITUDE_M } from "./ground/ship-flight";
import { WORMHOLE_REACH_M } from "./wormhole";
import {
  JUMP_BELT_CLEAR_M,
  JUMP_CHARGE_S,
  jumpChargeLeftS,
  jumpChargeS,
  jumpDisableReason,
  jumpDriveIdle,
  spendJumpDrive,
  stepJumpDrive,
  type JumpSky,
} from "./jump-drive";

const CLEAR: JumpSky = {
  flying: true,
  altitudeM: ORBIT_ALTITUDE_M + 100,
  inBelt: false,
  inPocket: false,
  nearestBeltRimM: 5000,
  mouthDistM: null,
};

describe("jump drive — availability (near anything real, engines only)", () => {
  it("charge scales by hull: 2 s scout to 20 s fatcat", () => {
    expect(JUMP_CHARGE_S.scout).toBe(2);
    expect(JUMP_CHARGE_S.herald).toBe(5);
    expect(JUMP_CHARGE_S.frigate).toBe(7);
    expect(JUMP_CHARGE_S.vanguard).toBe(11);
    expect(JUMP_CHARGE_S.bulwark).toBe(15);
    expect(JUMP_CHARGE_S.fatcat).toBe(20);
    expect(jumpChargeS(null)).toBe(2);
  });

  it("clear sky at orbit: the drive may live", () => {
    expect(jumpDisableReason(CLEAR)).toBeNull();
  });

  it("below 400 m she is near the planet — disabled", () => {
    expect(jumpDisableReason({ ...CLEAR, altitudeM: ORBIT_ALTITUDE_M - 1 })).toBe("below-orbit");
    expect(jumpDisableReason({ ...CLEAR, altitudeM: ORBIT_ALTITUDE_M })).toBeNull();
  });

  it("parked / in a belt / in the pocket: disabled, each with its reason", () => {
    expect(jumpDisableReason({ ...CLEAR, flying: false })).toBe("not-flying");
    expect(jumpDisableReason({ ...CLEAR, inBelt: true })).toBe("belt");
    expect(jumpDisableReason({ ...CLEAR, inPocket: true })).toBe("pocket");
  });

  it("belt proximity: inside the clearance the drive is dead", () => {
    expect(jumpDisableReason({ ...CLEAR, nearestBeltRimM: -100 })).toBe("belt");
    expect(jumpDisableReason({ ...CLEAR, nearestBeltRimM: JUMP_BELT_CLEAR_M - 1 })).toBe("belt");
    expect(jumpDisableReason({ ...CLEAR, nearestBeltRimM: JUMP_BELT_CLEAR_M })).toBeNull();
  });

  it("the wormhole's mouth kills it at reach + clearance", () => {
    expect(jumpDisableReason({ ...CLEAR, mouthDistM: WORMHOLE_REACH_M })).toBe("wormhole");
    expect(jumpDisableReason({ ...CLEAR, mouthDistM: WORMHOLE_REACH_M + 500 })).toBeNull();
    expect(jumpDisableReason({ ...CLEAR, mouthDistM: null })).toBeNull();
  });
});

describe("jump drive — the charge is the re-enable price", () => {
  it("clearing a disable starts the hull's whole charge; it stands ready when done", () => {
    const t0 = 1_000_000;
    let s = jumpDriveIdle();
    let r = stepJumpDrive(s, CLEAR, "frigate", t0);
    expect(r.event).toBe("charging");
    expect(jumpChargeLeftS(r.state, t0)).toBeCloseTo(7, 6);
    r = stepJumpDrive(r.state, CLEAR, "frigate", t0 + 6999);
    expect(r.state.phase).toBe("charging");
    r = stepJumpDrive(r.state, CLEAR, "frigate", t0 + 7000);
    expect(r.event).toBe("ready");
    expect(r.state.phase).toBe("ready");
  });

  it("a new disable kills a ready drive and the charge restarts whole", () => {
    const t0 = 1_000_000;
    let s = stepJumpDrive(jumpDriveIdle(), CLEAR, "scout", t0).state;
    s = stepJumpDrive(s, CLEAR, "scout", t0 + 2000).state;
    expect(s.phase).toBe("ready");
    const killed = stepJumpDrive(s, { ...CLEAR, nearestBeltRimM: 0 }, "scout", t0 + 3000);
    expect(killed.event).toBe("disabled");
    expect(killed.state.reason).toBe("belt");
    const again = stepJumpDrive(killed.state, CLEAR, "scout", t0 + 4000);
    expect(again.event).toBe("charging");
    expect(jumpChargeLeftS(again.state, t0 + 4000)).toBeCloseTo(2, 6);
  });

  it("a spent jump charges again from zero", () => {
    const t0 = 5_000;
    const s = spendJumpDrive("fatcat", t0);
    expect(s.phase).toBe("charging");
    expect(jumpChargeLeftS(s, t0)).toBeCloseTo(20, 6);
  });

  it("staying disabled with the same reason is silent (no event spam)", () => {
    const s = jumpDriveIdle();
    const r = stepJumpDrive(s, { ...CLEAR, flying: false }, "scout", 100);
    expect(r.event).toBeNull();
    expect(r.state).toBe(s);
  });
});
