// LOCKED CRATES — the pins (owner 2026-11-08).
// A crate packs from stores, locks by combo (hash only — the combo
// itself is never persisted), opens for its owner BY RIGHT, and for a
// stranger only through the two ruled doors: crack it with Hacking
// research, or haul it home whole on a vehicle rack.
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import type { GameState } from "./types";
import {
  attemptHack,
  comboStrength,
  crateManifestFor,
  crateOf,
  ensureCrates,
  haulCrate,
  lockCrate,
  openCrate,
  packCrate,
  refreshCrate,
  unloadCrate,
  vaultCrate,
  vaultRemainingMs,
  VAULT_UNLOCK_MS,
  type Crate,
} from "./crates";
import { TURRET_PACK_KINDS, turretPackStateOf } from "./turret-packs";
import { applyPreset, fitOf } from "./vehicle-loadouts";

const T0 = 1_700_000_000_000;
const KIND = TURRET_PACK_KINDS[0];

function holder(name: string, gameId: string): GameState {
  const s = newGame(name, "draconians", T0);
  s.gameId = gameId;
  s.resources.supplies = 100;
  s.medpacks = 3;
  const tp = turretPackStateOf(s);
  tp.packs[KIND] = 2;
  s.turretPacks = tp;
  return s;
}
function packedCrate(s: GameState): Crate {
  const r = packCrate(s, [
    { type: "resource", id: "supplies", qty: 10 },
    { type: "pack", id: KIND, qty: 1 },
    { type: "medpack", id: "standard", qty: 1 },
  ], T0);
  expect(r.ok).toBe(true);
  return r.crate!;
}
/** Move a crate record from its owner's state into a finder's hands. */
function foundBy(owner: GameState, finder: GameState, crateId: string): Crate {
  const rec = ensureCrates(owner).find((c) => c.id === crateId)!;
  owner.crates = ensureCrates(owner).filter((c) => c.id !== crateId);
  finder.crates = [rec];
  return rec;
}

describe("packing a crate", () => {
  test("debits stores, packs and medpacks; the owner reads the manifest", () => {
    const s = holder("Owner", "world-a");
    const c = packedCrate(s);
    expect(s.resources.supplies).toBe(90);
    expect(turretPackStateOf(s).packs[KIND]).toBe(1);
    expect(s.medpacks).toBe(2);
    expect(c.location).toBe("stores");
    expect(crateManifestFor(s, c)).toHaveLength(3);
  });
  test("unknown contents and short stores refuse plainly, debiting nothing", () => {
    const s = holder("Owner", "world-a");
    expect(packCrate(s, [{ type: "resource", id: "unobtanium", qty: 1 }], T0).ok).toBe(false);
    const short = packCrate(s, [{ type: "resource", id: "supplies", qty: 500 }], T0);
    expect(short.ok).toBe(false);
    expect((short.error ?? '').includes("500")).toBe(true);
    expect(s.resources.supplies).toBe(100);
    expect(ensureCrates(s)).toHaveLength(0);
  });
});

describe("the combo lock", () => {
  test("strength follows combo length; the combo itself is never stored", () => {
    expect(comboStrength("1234")).toBe(1);
    expect(comboStrength("123456")).toBe(2);
    expect(comboStrength("12345678")).toBe(3);
    const s = holder("Owner", "world-a");
    const c = packedCrate(s);
    expect(lockCrate(s, c.id, "12", T0).ok).toBe(false); // too short to be a combo
    expect(lockCrate(s, c.id, "90210477", T0).ok).toBe(true);
    expect(crateOf(s, c.id)?.lock?.strength).toBe(3);
    expect(JSON.stringify(s.crates).includes('"90210477"')).toBe(false);
    expect(lockCrate(s, c.id, "5555", T0).ok).toBe(false); // already locked
  });
  test("the owner opens his own locked crate by right, contents home", () => {
    const s = holder("Owner", "world-a");
    const c = packedCrate(s);
    lockCrate(s, c.id, "4321", T0);
    const r = openCrate(s, c.id, T0);
    expect(r.ok).toBe(true);
    expect(s.resources.supplies).toBe(100);
    expect(s.medpacks).toBe(3);
    expect(ensureCrates(s)).toHaveLength(0);
  });
});

describe("a stranger's locked crate", () => {
  test("no manifest, no open — the refusal names both doors", () => {
    const owner = holder("Owner", "world-a");
    const finder = holder("Finder", "world-b");
    const c = packedCrate(owner);
    lockCrate(owner, c.id, "4321", T0);
    const rec = foundBy(owner, finder, c.id);
    expect(crateManifestFor(finder, rec)).toBeNull();
    const open = openCrate(finder, rec.id, T0);
    expect(open.ok).toBe(false);
    expect((open.error ?? '').includes("Hacking 1")).toBe(true);
    expect((open.error ?? '').includes("haul it home whole")).toBe(true);
  });
  test("the owner never cracks his own — by right instead", () => {
    const s = holder("Owner", "world-a");
    const c = packedCrate(s);
    lockCrate(s, c.id, "4321", T0);
    const r = attemptHack(s, c.id, T0);
    expect(r.ok).toBe(false);
    expect((r.error ?? '').includes("by right")).toBe(true);
  });
});

describe("hacking — the field door", () => {
  function lockedFound(strengthCombo: string) {
    const owner = holder("Owner", "world-a");
    const finder = holder("Finder", "world-b");
    const c = packedCrate(owner);
    lockCrate(owner, c.id, strengthCombo, T0);
    return { finder, rec: foundBy(owner, finder, c.id) };
  }
  test("unresearched refuses and names the research (Button Law)", () => {
    const { finder, rec } = lockedFound("4321");
    const r = attemptHack(finder, rec.id, T0);
    expect(r.ok).toBe(false);
    expect((r.error ?? '').includes("Hacking I")).toBe(true);
    expect((r.error ?? '').includes("Lab")).toBe(true);
  });
  test("under-tier refuses and names the tier needed", () => {
    const { finder, rec } = lockedFound("123456"); // Tier 2 lock
    finder.techsResearched = ["spy_1"];
    const r = attemptHack(finder, rec.id, T0);
    expect(r.ok).toBe(false);
    expect((r.error ?? '').includes("Hacking 2")).toBe(true);
  });
  test("an even-match crack that lands opens the crate for the finder", () => {
    const { finder, rec } = lockedFound("4321");
    finder.techsResearched = ["spy_1"];
    const orig = Math.random;
    Math.random = () => 0;
    try {
      const r = attemptHack(finder, rec.id, T0);
      expect(r.ok).toBe(true);
      // A second crack while one is working refuses — the time is real.
      expect(attemptHack(finder, rec.id, T0 + 1_000).ok).toBe(false);
      const open = openCrate(finder, rec.id, T0 + 31_000);
      expect(open.ok).toBe(true);
      expect(finder.resources.supplies).toBe(110); // his 100 + the crate's 10
    } finally {
      Math.random = orig;
    }
  });
  test("an even-match crack that misses leaves the lock standing", () => {
    const { finder, rec } = lockedFound("4321");
    finder.techsResearched = ["spy_1"];
    const orig = Math.random;
    Math.random = () => 0.99;
    try {
      expect(attemptHack(finder, rec.id, T0).ok).toBe(true);
      const cur = crateOf(finder, rec.id)!;
      expect(refreshCrate(finder, cur, T0 + 31_000)).toBe("failed");
      expect(cur.lock).not.toBeNull();
      expect(cur.hackAttempts).toBe(1);
      expect(openCrate(finder, rec.id, T0 + 31_000).ok).toBe(false);
    } finally {
      Math.random = orig;
    }
  });
  test("a tier of margin makes the crack certain, whatever the roll", () => {
    const { finder, rec } = lockedFound("4321");
    finder.techsResearched = ["spy_1", "spy_2"];
    const orig = Math.random;
    Math.random = () => 0.99;
    try {
      expect(attemptHack(finder, rec.id, T0).ok).toBe(true);
      const cur = crateOf(finder, rec.id)!;
      expect(refreshCrate(finder, cur, T0 + 61_000)).toBe("cracked");
      expect(cur.lock).toBeNull();
    } finally {
      Math.random = orig;
    }
  });
});

describe("hauling it whole — the second door", () => {
  test("the crate rides the rack as one sealed entry and comes home sealed", () => {
    const s = holder("Owner", "world-a");
    const c = packedCrate(s);
    lockCrate(s, c.id, "4321", T0);
    expect(haulCrate(s, c.id, "buggy", T0).ok).toBe(true);
    const fit = fitOf(s, "buggy");
    expect(fit.rack).toEqual([{ type: "crate", id: c.id, qty: 1 }]);
    expect(crateOf(s, c.id)?.location).toBe("rack-buggy");
    expect(haulCrate(s, c.id, "ship", T0).ok).toBe(false); // already riding
    expect(unloadCrate(s, c.id, T0).ok).toBe(true);
    expect(fitOf(s, "buggy").rack).toHaveLength(0);
    expect(crateOf(s, c.id)?.location).toBe("stores");
    expect(crateOf(s, c.id)?.lock).not.toBeNull(); // still sealed
  });
  test("a full rack refuses with the count named", () => {
    const s = holder("Owner", "world-a");
    const c = packedCrate(s);
    const fit = fitOf(s, "buggy");
    for (let i = 0; i < 8; i++) fit.rack.push({ type: "pack", id: KIND, qty: 1 });
    const r = haulCrate(s, c.id, "buggy", T0);
    expect(r.ok).toBe(false);
    expect((r.error ?? '').includes("full")).toBe(true);
  });
  test("a preset swap refuses while a crate rides — it can never strand one", () => {
    const s = holder("Owner", "world-a");
    const c = packedCrate(s);
    haulCrate(s, c.id, "buggy", T0);
    const fit = fitOf(s, "buggy");
    fit.presets["Hauler"] = { gunKind: null, tier: 0, rack: [], hazardDuty: null, gunInstance: null, platingInstance: null, platingKind: "plate", armorPoolPts: 0, shieldInstance: null };
    const r = applyPreset(s, "buggy", "Hauler", { atBase: true });
    expect(r.ok).toBe(false);
    expect((r.error ?? '').includes("sealed crate")).toBe(true);
  });
  test("the rack sanitizer keeps a crate entry, one to a slot", () => {
    const s = holder("Owner", "world-a");
    s.vehicleFits = {
      buggy: { gunKind: null, tier: 0, rack: [{ type: "crate", id: "cr-x", qty: 5 }], hazardDuty: null, driverId: null, presets: {} },
      ship: { gunKind: null, tier: 0, rack: [], hazardDuty: null, pilotId: null, presets: {} },
      keeperAsks: { buggy: 0, ship: 0 },
    } as unknown as GameState["vehicleFits"];
    expect(fitOf(s, "buggy").rack).toEqual([{ type: "crate", id: "cr-x", qty: 1 }]);
  });
});

describe("the unlock vault — the third door, at home (owner, Nov 8 2026)", () => {
  test("the vault's price is exactly 24 hours", () => {
    expect(VAULT_UNLOCK_MS).toBe(24 * 60 * 60 * 1000);
  });
  test("a foreign locked crate at home vaults, and opens only after the full 24h", () => {
    const owner = holder("Owner", "world-a");
    const finder = holder("Finder", "world-b");
    const c = packedCrate(owner);
    lockCrate(owner, c.id, "4321", T0);
    const rec = foundBy(owner, finder, c.id);
    const v = vaultCrate(finder, rec.id, T0);
    expect(v.ok).toBe(true);
    expect(crateOf(finder, rec.id)?.vault?.until).toBe(T0 + VAULT_UNLOCK_MS);
    // Not a minute early: still locked, still blind, open refuses.
    const early = openCrate(finder, rec.id, T0 + VAULT_UNLOCK_MS - 60_000);
    expect(early.ok).toBe(false);
    expect((early.error ?? "").includes("unlock vault")).toBe(true);
    expect(crateManifestFor(finder, crateOf(finder, rec.id)!)).toBeNull();
    // At the mark: the vault gives it up and the crate opens.
    const done = openCrate(finder, rec.id, T0 + VAULT_UNLOCK_MS);
    expect(done.ok).toBe(true);
    expect(finder.resources.supplies).toBe(110);
  });
  test("the remaining-time read ticks down honestly", () => {
    const owner = holder("Owner", "world-a");
    const finder = holder("Finder", "world-b");
    const c = packedCrate(owner);
    lockCrate(owner, c.id, "4321", T0);
    const rec = foundBy(owner, finder, c.id);
    vaultCrate(finder, rec.id, T0);
    const cur = crateOf(finder, rec.id)!;
    expect(vaultRemainingMs(cur, T0)).toBe(VAULT_UNLOCK_MS);
    expect(vaultRemainingMs(cur, T0 + 60_000)).toBe(VAULT_UNLOCK_MS - 60_000);
    expect(vaultRemainingMs(cur, T0 + VAULT_UNLOCK_MS)).toBe(0);
  });
  test("foreign-only: the owner's own crate refuses the vault (by right instead)", () => {
    const s = holder("Owner", "world-a");
    const c = packedCrate(s);
    lockCrate(s, c.id, "4321", T0);
    const r = vaultCrate(s, c.id, T0);
    expect(r.ok).toBe(false);
    expect((r.error ?? "").includes("by right")).toBe(true);
    expect(crateOf(s, c.id)?.vault).toBeNull();
  });
  test("an unlocked foreign crate refuses the vault — nothing to work on", () => {
    const owner = holder("Owner", "world-a");
    const finder = holder("Finder", "world-b");
    const c = packedCrate(owner);
    const rec = foundBy(owner, finder, c.id);
    expect(vaultCrate(finder, rec.id, T0).ok).toBe(false);
  });
  test("a crate still riding refuses the vault — it takes crates that are home", () => {
    const owner = holder("Owner", "world-a");
    const finder = holder("Finder", "world-b");
    const c = packedCrate(owner);
    lockCrate(owner, c.id, "4321", T0);
    const rec = foundBy(owner, finder, c.id);
    expect(haulCrate(finder, rec.id, "buggy", T0).ok).toBe(true);
    const r = vaultCrate(finder, rec.id, T0);
    expect(r.ok).toBe(false);
    expect((r.error ?? "").includes("home")).toBe(true);
    // Unload it home and the vault takes it.
    expect(unloadCrate(finder, rec.id, T0).ok).toBe(true);
    expect(vaultCrate(finder, rec.id, T0).ok).toBe(true);
  });
  test("while vaulted: no second vault, no crack, no haul out", () => {
    const owner = holder("Owner", "world-a");
    const finder = holder("Finder", "world-b");
    const c = packedCrate(owner);
    lockCrate(owner, c.id, "4321", T0);
    const rec = foundBy(owner, finder, c.id);
    vaultCrate(finder, rec.id, T0);
    expect(vaultCrate(finder, rec.id, T0).ok).toBe(false);
    finder.techsResearched = ["spy_1"];
    const hack = attemptHack(finder, rec.id, T0);
    expect(hack.ok).toBe(false);
    expect((hack.error ?? "").includes("unlock vault")).toBe(true);
    expect(haulCrate(finder, rec.id, "buggy", T0).ok).toBe(false);
  });
  test("a vaulted crate survives a save round-trip with its sentence intact", () => {
    const owner = holder("Owner", "world-a");
    const finder = holder("Finder", "world-b");
    const c = packedCrate(owner);
    lockCrate(owner, c.id, "4321", T0);
    const rec = foundBy(owner, finder, c.id);
    vaultCrate(finder, rec.id, T0);
    const back = JSON.parse(JSON.stringify(finder)) as GameState;
    const brec = ensureCrates(back)[0];
    expect(brec.vault?.until).toBe(T0 + VAULT_UNLOCK_MS);
    expect(refreshCrate(back, brec, T0 + VAULT_UNLOCK_MS)).toBe("vaulted");
    expect(brec.lock).toBeNull();
  });
});

describe("the record itself", () => {
  test("a locked crate survives a save round-trip, combo nowhere in it", () => {
    const s = holder("Owner", "world-a");
    const c = packedCrate(s);
    lockCrate(s, c.id, "90210477", T0);
    const back = JSON.parse(JSON.stringify(s)) as GameState;
    const rec = ensureCrates(back)[0];
    expect(rec.lock?.strength).toBe(3);
    expect(JSON.stringify(back.crates).includes('"90210477"')).toBe(false);
    // And the back-filled record still opens by right.
    expect(openCrate(back, rec.id, T0).ok).toBe(true);
  });
  test("corrupt entries fall out of the record instead of crashing it", () => {
    const s = holder("Owner", "world-a");
    s.crates = [{ bogus: true }, null] as unknown as Crate[];
    expect(ensureCrates(s)).toEqual([]);
  });
});
