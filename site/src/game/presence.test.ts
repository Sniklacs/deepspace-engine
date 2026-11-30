// PRESENCE — the pins (owner doctrine Nov 8 2026, built Nov 9 2026).
// Exit anywhere; the avatar stands; the ghost is one server-judged
// minute; the spot persists; attention is its own record; a poke
// lands named and placed, only on the unattended.
import { describe, expect, test } from "bun:test";
import {
  GHOST_MS,
  POKE_COOLDOWN_MS,
  POKE_INBOX_MAX,
  PRESENCE_OFFLINE_JUDGE_MS,
  emptyPresence,
  ensurePresence,
  markLeft,
  markPokesSeen,
  presencePublicSummary,
  presenceStandLine,
  recordStand,
  resolvePresence,
  sanitizePresenceStand,
  stampSeen,
  tryPoke,
  type PresenceHolder,
} from "./presence";
import { makeT } from "./i18n/translate";

const t = makeT("en");

const T0 = 1_700_000_000_000;
const STAND = { groundId: "bh-home", groundLabel: "Home Ground", x: 12.5, z: -40, yaw: 1.25 };

function holder(): PresenceHolder {
  return { presence: emptyPresence() };
}

describe("the stand + attention", () => {
  test("no stand reads home", () => {
    expect(resolvePresence(holder(), T0).mode).toBe("home");
  });

  test("a fresh stand with a live session is field (attention on the ground)", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    expect(resolvePresence(h, T0 + 5_000).mode).toBe("field");
  });

  test("stand reports stop but the heartbeat lives: away — the avatar stands unattended", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    stampSeen(h, T0 + 30_000);
    const v = resolvePresence(h, T0 + 30_000);
    expect(v.mode).toBe("away");
    expect(v.unattendedMs).toBe(30_000);
    expect(v.stand?.groundId).toBe("bh-home");
  });

  test("stepping through the door clears the stand — the body is home", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    recordStand(h, null, T0 + 10_000);
    expect(resolvePresence(h, T0 + 10_000).mode).toBe("home");
  });
});

describe("the 1-minute ghost", () => {
  test("clean logout: ghost starts at the leave, judged on server stamps", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    markLeft(h, T0 + 5_000);
    const v = resolvePresence(h, T0 + 35_000);
    expect(v.mode).toBe("ghost");
    expect(v.ghostMsLeft).toBe(GHOST_MS - 30_000);
  });

  test("the window spent: gone from the field — but the return spot persists", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    markLeft(h, T0 + 5_000);
    const v = resolvePresence(h, T0 + 5_000 + GHOST_MS + 1);
    expect(v.mode).toBe("gone");
    expect(v.stand?.groundId).toBe("bh-home");
    expect(v.stand?.x).toBe(12.5);
  });

  test("yank/crash (no logout stamp): the ghost runs from the last sign of life", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    stampSeen(h, T0 + 10_000); // last heartbeat; then the tab dies
    // Inside judge window: still counted live.
    expect(resolvePresence(h, T0 + 10_000 + PRESENCE_OFFLINE_JUDGE_MS).mode).not.toBe("gone");
    // Past the judge window but inside the ghost hour from lastSeen:
    const mid = resolvePresence(h, T0 + 10_000 + PRESENCE_OFFLINE_JUDGE_MS + 1);
    expect(mid.mode).toBe("ghost");
    expect(mid.ghostMsLeft).toBeLessThan(GHOST_MS);
    // The ghost is spent 60 s after he VANISHED, not after the judge noticed.
    expect(resolvePresence(h, T0 + 10_000 + GHOST_MS + 1).mode).toBe("gone");
  });

  test("returning inside the window resumes the body: live session, stand intact", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    markLeft(h, T0 + 5_000);
    stampSeen(h, T0 + 20_000); // he logs back in 15 s later
    const v = resolvePresence(h, T0 + 20_000);
    expect(v.mode).toBe("away"); // session live; stand report is 20 s old
    expect(v.stand?.groundId).toBe("bh-home");
  });

  test("a logout with no stand starts no ghost", () => {
    const h = holder();
    markLeft(h, T0);
    expect(resolvePresence(h, T0 + 1_000).mode).toBe("home");
  });
});

describe("the poke", () => {
  test("lands named and placed on an away avatar; the poked read carries it", () => {
    const target = holder();
    recordStand(target, STAND, T0);
    stampSeen(target, T0 + 30_000); // away
    const poker = holder();
    const res = tryPoke(target, poker, { fromGameId: "g-poker", fromName: "Vex", targetGameId: "g-target" }, T0 + 30_000);
    expect(res.ok).toBe(true);
    const v = resolvePresence(target, T0 + 30_000);
    expect(v.pokesUnseen).toBe(1);
    expect(v.pokes[0].fromName).toBe("Vex");
    expect(v.pokes[0].groundLabel).toBe("Home Ground");
    markPokesSeen(target);
    expect(resolvePresence(target, T0 + 30_000).pokesUnseen).toBe(0);
  });

  test("a ghost can be poked — that is the point of the poke", () => {
    const target = holder();
    recordStand(target, STAND, T0);
    markLeft(target, T0 + 5_000);
    const res = tryPoke(target, holder(), { fromGameId: "g-p", fromName: "Vex", targetGameId: "g-t" }, T0 + 20_000);
    expect(res.ok).toBe(true);
  });

  test("an attended avatar refuses the poke, in plain words", () => {
    const target = holder();
    recordStand(target, STAND, T0);
    const res = tryPoke(target, holder(), { fromGameId: "g-p", fromName: "Vex", targetGameId: "g-t" }, T0 + 2_000);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.includes("at his avatar")).toBe(true);
  });

  test("no stand, no poke", () => {
    const res = tryPoke(holder(), holder(), { fromGameId: "g-p", fromName: "Vex", targetGameId: "g-t" }, T0);
    expect(res.ok).toBe(false);
  });

  test("the cooldown rides the poker's own record", () => {
    const target = holder();
    recordStand(target, STAND, T0);
    stampSeen(target, T0 + 30_000);
    const poker = holder();
    const poke = { fromGameId: "g-p", fromName: "Vex", targetGameId: "g-t" };
    expect(tryPoke(target, poker, poke, T0 + 30_000).ok).toBe(true);
    expect(tryPoke(target, poker, poke, T0 + 30_000 + POKE_COOLDOWN_MS - 1).ok).toBe(false);
    expect(tryPoke(target, poker, poke, T0 + 30_000 + POKE_COOLDOWN_MS).ok).toBe(true);
  });

  test("the inbox is capped, newest kept", () => {
    const target = holder();
    recordStand(target, STAND, T0);
    stampSeen(target, T0 + 30_000);
    for (let i = 0; i < POKE_INBOX_MAX + 5; i++) {
      const poker = holder();
      tryPoke(target, poker, { fromGameId: `g-${i}`, fromName: `P${i}`, targetGameId: "g-t" }, T0 + 30_000 + i);
    }
    const v = resolvePresence(target, T0 + 40_000);
    expect(v.pokes.length).toBe(POKE_INBOX_MAX);
    expect(v.pokes[v.pokes.length - 1].fromName).toBe(`P${POKE_INBOX_MAX + 4}`);
  });
});

describe("sanitizer + whitelist", () => {
  test("a corrupt block degrades to no stand, never throws", () => {
    const h: PresenceHolder = { presence: { stand: { groundId: 7 }, pokes: "nope" } as never };
    const p = ensurePresence(h);
    expect(p.stand).toBeNull();
    expect(resolvePresence(h, T0).mode).toBe("home");
  });

  test("stand sanitize: unnamed ground refused, nonsense numbers refused, yaw wraps", () => {
    expect(sanitizePresenceStand({ groundId: "", x: 1, z: 2, yaw: 0 })).toBeNull();
    expect(sanitizePresenceStand({ groundId: "g", x: Number.NaN, z: 2, yaw: 0 })).toBeNull();
    const s = sanitizePresenceStand({ groundId: "g", groundLabel: "G", x: 1, z: 2, yaw: -Math.PI / 2 });
    expect(s?.yaw).toBeCloseTo(Math.PI * 1.5);
  });

  test("the public summary is presence-grade only: unattended + the ground's NAME", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    stampSeen(h, T0 + 30_000);
    const sum = presencePublicSummary(h, T0 + 30_000);
    expect(sum).toEqual({ unattended: true, groundLabel: "Home Ground" });
    expect(JSON.stringify(sum).includes("12.5")).toBe(false);
    // Attended: nothing shows at all.
    const h2 = holder();
    recordStand(h2, STAND, T0);
    expect(presencePublicSummary(h2, T0 + 1_000)).toEqual({ unattended: false, groundLabel: null });
  });

  test("the ghost-fall hook ships UNWRITTEN in v1 — no writer, fell reads false", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    markLeft(h, T0 + 1_000);
    expect(resolvePresence(h, T0 + 2_000).fell).toBe(false);
    expect(ensurePresence(h).fellAt).toBeNull();
  });
});

// THE STAND LINE (Nov 12 2026): one wording, two carriers — the
// shell's floating Return and a claiming scene's door slot
// (surface-door.ts) both read the line from presenceStandLine.
describe("the stand line", () => {
  test("no stand, no line", () => {
    expect(presenceStandLine(resolvePresence(holder(), T0), t)).toBeNull();
  });

  test("attended (field): the plain stands line", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    expect(presenceStandLine(resolvePresence(h, T0 + 5_000), t)).toBe("Your avatar stands on Home Ground");
  });

  test("away under a minute: just stepped away", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    stampSeen(h, T0 + 50_000);
    const v = resolvePresence(h, T0 + 50_000);
    expect(v.mode).toBe("away");
    expect(presenceStandLine(v, t)).toBe("Your avatar stands on Home Ground — you just stepped away");
  });

  test("away in minutes: the count rides the line (the owner's 688-minute shot)", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    stampSeen(h, T0 + 688 * 60_000);
    const v = resolvePresence(h, T0 + 688 * 60_000);
    expect(v.mode).toBe("away");
    expect(presenceStandLine(v, t)).toBe("Your avatar stands on Home Ground — away 688 min");
  });

  test("ghost: the countdown rides the line", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    markLeft(h, T0 + 5_000);
    const v = resolvePresence(h, T0 + 35_000);
    expect(v.mode).toBe("ghost");
    expect(presenceStandLine(v, t)).toBe("Your avatar stands on Home Ground — gone in 30s");
  });

  test("gone: the spot is kept", () => {
    const h = holder();
    recordStand(h, STAND, T0);
    markLeft(h, T0 + 5_000);
    const v = resolvePresence(h, T0 + 5_000 + GHOST_MS + 1);
    expect(v.mode).toBe("gone");
    expect(presenceStandLine(v, t)).toBe("Your avatar has left Home Ground — the spot is kept");
  });
});
