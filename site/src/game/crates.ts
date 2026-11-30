// CRATES — sealed containers, combo locks, and the two doors
// (Spy Research build, Hans Nov 8 2026).
//
// THE DOCTRINE, as ruled:
//   · A pack holds anything that fits — so a crate's contents are a
//     manifest of anything the colony holds: ledger resources, turret
//     packs, medpacks. On the ground, a crate's contents are UNKNOWN
//     until you're standing over it: no remote preview exists anywhere
//     in this module (crateManifestFor is holder-side only).
//   · A crate can carry a COMBO LOCK. Two doors at a locked crate:
//     (1) HACK it open in the field — gated by Hacking research (the
//     Spy tree's live root line); (2) HAUL the whole crate unopened —
//     load it on a buggy rack or into a ship and open it at leisure.
//   · THE THIRD DOOR, AT HOME (owner, Nov 8 2026 ~15:12 EST): a
//     hauled FOREIGN locked crate, once home in stores, can go into
//     the UNLOCK VAULT — 24 HOURS in the vault and the lock comes
//     off. The doors price honestly: hack (fast, skilled, exposed)
//     · haul + vault (safe, unskilled, a day) · own crates open by
//     right, never vaulted. (Pencil, NOT built: whether Hacking
//     skill shortens vault time.)
//   · The owner opens his own crates BY RIGHT. A found locked crate's
//     combo is never displayed and never accepted as input — the lock
//     record stores only a hash of the combo plus its strength, so the
//     answer exists nowhere in any save this module writes.
//
// THE RECORD: GameState.crates (types.ts), backfilled by ensureCrates.
// THE DEATH-SPILL (recovery build, Nov 9 2026; game/recovery.ts): a
// fallen hero's carried cargo mints into this same record with a
// GROUND location — it lies where it fell, in the open, contents
// unseen — and every verb here reads it: the owner hauls it back onto
// a rack or opens it in place; a stranger's hands go through the
// recovery door (snatchGroundCrate) under the same lock law.
//
// THE HACK: an attempt is timed work (hacking.ts is the one table).
// attemptHack stamps the attempt onto the crate; it resolves lazily —
// refreshCrate applies the outcome the next time anyone touches the
// crate after the timer lands, the same lazy shape the rest of the
// engine uses for offline progress.
//
// Pure module on a structural holder (the vehicle-loadouts pattern):
// this file never imports GameState.
import { hackingLevel } from "./research";
import { canAttemptHack, crackMs, crackSuccessChance } from "./hacking";
import { turretPackStateOf, turretPackSpec } from "./turret-packs";
import {
  fitOf,
  rackCapacityForHolder,
  rackItems,
  type VehicleId,
} from "./vehicle-loadouts";

// ---- the record ---------------------------------------------------------------

/** One line of a crate's manifest — the rack's own grammar. */
export interface CrateContentsEntry {
  type: "resource" | "pack" | "medpack";
  /** resource: a ledger resource key. pack: a turret pack kind.
   *  medpack: "standard" | "strong". */
  id: string;
  qty: number;
}

export interface CrateLock {
  /** Hash of the combo — never the combo. Set at lock time; no read
   *  path in the game returns it to a screen. */
  hash: string;
  /** 1..3, from the combo's length (comboStrength). */
  strength: 1 | 2 | 3;
  setAt: number;
}

export interface CrateHackAttempt {
  byId: string;
  /** When the crack's work lands (wall clock). */
  until: number;
  /** Rolled at attempt start (hacking.ts chances); applied lazily. */
  willOpen: boolean;
}

export type CrateLocation = "stores" | "rack-buggy" | "rack-ship" | "ground";

/** Where a ground crate lies: the ground's record id and the pose on
 *  it (ground-model coordinates). Present iff location is "ground". */
export interface CrateGround {
  groundId: string;
  x: number;
  z: number;
}

/** The UNLOCK VAULT's hold on a crate (owner, Nov 8 2026): a foreign
 *  locked crate sits in the vault from startedAt; at until (24h
 *  later) the lock comes off — refreshCrate applies it lazily, the
 *  engine's offline shape. */
export interface CrateVault {
  startedAt: number;
  until: number;
}

/** THE VAULT'S PRICE: 24 hours, flat (owner's ruling). */
export const VAULT_UNLOCK_MS = 24 * 60 * 60 * 1000;

export interface Crate {
  id: string;
  ownerId: string;
  ownerName: string;
  contents: CrateContentsEntry[];
  lock: CrateLock | null;
  location: CrateLocation;
  /** The spot a ground crate lies at; null everywhere else. */
  ground: CrateGround | null;
  createdAt: number;
  /** Crack attempts made against this lock, all comers. */
  hackAttempts: number;
  hack: CrateHackAttempt | null;
  /** In the unlock vault, or null. Foreign locked crates only. */
  vault: CrateVault | null;
}

/** The colony shape these verbs work on — structural, the
 *  vehicle-loadouts pattern. */
export interface CrateHolder {
  gameId?: string;
  playerName?: string;
  crates?: Crate[];
  techsResearched?: readonly string[];
  resources: Record<string, number | Record<string, number>>;
  turretPacks?: import("./turret-packs").TurretPackState | Partial<import("./turret-packs").TurretPackState> | null;
  medpacks?: number;
  medpacksStrong?: number;
  vehicleFits?: import("./vehicle-loadouts").VehicleLoadoutsState;
  /** The modifier parts ledger (modifiers.ts) — read for rack lines. */
  modifiers?: import("./modifiers").ModifierState | null;
  log?: string[];
}

export interface CrateResult {
  ok: boolean;
  /** One-line refusal, shown beside the still-present button. */
  error?: string;
  note?: string;
  crate?: Crate;
}

/** Ledger resource kinds a crate can hold (types.ts Resources, flat
 *  numeric keys — mats are per-race and stay out of crates in v1). */
export const CRATE_RESOURCE_IDS = [
  "embers", "chipsets", "supplies", "hazmat", "shots", "alloys",
  "medkit", "mechkit", "armorkit", "skmech", "gas", "battery",
  "plasma", "warplate",
] as const;

export const MEDPACK_IDS = ["standard", "strong"] as const;

// ---- backfill ------------------------------------------------------------------

/** Get-or-create the crate record, tolerantly sanitized (a corrupt
 *  entry is dropped, never resurrected — the ensureVehicleFits shape). */
export function ensureCrates(holder: CrateHolder): Crate[] {
  if (!Array.isArray(holder.crates)) {
    holder.crates = [];
    return holder.crates;
  }
  const clean: Crate[] = [];
  for (const raw of holder.crates) {
    if (!raw || typeof raw !== "object") continue;
    const c = raw as Partial<Crate>;
    if (typeof c.id !== "string" || typeof c.ownerId !== "string") continue;
    clean.push({
      id: c.id,
      ownerId: c.ownerId,
      ownerName: typeof c.ownerName === "string" ? c.ownerName : "",
      contents: Array.isArray(c.contents)
        ? c.contents
            .filter((e) => e && typeof e.id === "string" && typeof e.qty === "number" && e.qty > 0)
            .map((e) => ({ type: e.type, id: e.id, qty: Math.floor(e.qty) }))
        : [],
      lock:
        c.lock && typeof c.lock.hash === "string" && (c.lock.strength === 1 || c.lock.strength === 2 || c.lock.strength === 3)
          ? { hash: c.lock.hash, strength: c.lock.strength, setAt: typeof c.lock.setAt === "number" ? c.lock.setAt : 0 }
          : null,
      location:
        c.location === "rack-buggy" || c.location === "rack-ship"
          ? c.location
          : c.location === "ground" && c.ground && typeof c.ground.groundId === "string" && c.ground.groundId.length > 0
            ? "ground"
            : "stores",
      ground:
        c.location === "ground" && c.ground && typeof c.ground.groundId === "string" && c.ground.groundId.length > 0
          ? {
              groundId: c.ground.groundId,
              x: typeof c.ground.x === "number" && Number.isFinite(c.ground.x) ? c.ground.x : 0,
              z: typeof c.ground.z === "number" && Number.isFinite(c.ground.z) ? c.ground.z : 0,
            }
          : null,
      createdAt: typeof c.createdAt === "number" ? c.createdAt : 0,
      hackAttempts: typeof c.hackAttempts === "number" ? Math.max(0, Math.floor(c.hackAttempts)) : 0,
      hack:
        c.hack && typeof c.hack.until === "number" && typeof c.hack.willOpen === "boolean"
          ? { byId: typeof c.hack.byId === "string" ? c.hack.byId : "", until: c.hack.until, willOpen: c.hack.willOpen }
          : null,
      vault:
        c.vault && typeof c.vault.until === "number"
          ? { startedAt: typeof c.vault.startedAt === "number" ? c.vault.startedAt : 0, until: c.vault.until }
          : null,
    });
  }
  holder.crates = clean;
  return clean;
}

export function crateOf(holder: CrateHolder, crateId: string): Crate | null {
  return ensureCrates(holder).find((c) => c.id === crateId) ?? null;
}

/** The crates lying on the ground in this holder's record — the
 *  spill's leavings and anything set down in the field. In-person
 *  things: no read outside a holder's own record names them (the
 *  recovery checkpoint names the discovery seam). */
export function groundCratesOf(holder: CrateHolder): Crate[] {
  return ensureCrates(holder).filter((c) => c.location === "ground");
}

function holderId(holder: CrateHolder): string {
  return typeof holder.gameId === "string" ? holder.gameId : "";
}

function logLine(holder: CrateHolder, msg: string): void {
  if (Array.isArray(holder.log)) {
    holder.log.unshift(msg);
    holder.log = holder.log.slice(0, 60);
  }
}

// ---- combos ----------------------------------------------------------------------

/** A small non-cryptographic hash (FNV-1a). The lock record carries
 *  this and nothing else — the combo itself is never persisted. */
export function comboHash(combo: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < combo.length; i++) {
    h ^= combo.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Lock strength from combo length: ≤4 digits → Tier 1, ≤6 → Tier 2,
 *  7–8 → Tier 3. One rule, no extra choice at the bench. */
export function comboStrength(combo: string): 1 | 2 | 3 {
  if (combo.length <= 4) return 1;
  if (combo.length <= 6) return 2;
  return 3;
}

export function isValidCombo(combo: string): boolean {
  return /^\d{4,8}$/.test(combo);
}

// ---- the manifest read (holder-side only) -----------------------------------------

/** What the HOLDER may see of a crate's contents: his own crates in
 *  full (he packed them; he holds the combo), and any crate whose lock
 *  is gone. A locked crate that isn't his shows NOTHING — the manifest
 *  is the discovery, and discovery happens in person. */
export function crateManifestFor(holder: CrateHolder, crate: Crate): CrateContentsEntry[] | null {
  if (crate.ownerId === holderId(holder)) return crate.contents;
  if (!crate.lock) return crate.contents;
  return null;
}

// ---- pack a crate -------------------------------------------------------------------

function heldOf(holder: CrateHolder, e: CrateContentsEntry): number {
  if (e.type === "resource") {
    const v = holder.resources[e.id];
    return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  }
  if (e.type === "pack") {
    return turretPackStateOf(holder).packs[e.id] ?? 0;
  }
  const v = e.id === "strong" ? holder.medpacksStrong : holder.medpacks;
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

function debit(holder: CrateHolder, e: CrateContentsEntry): void {
  if (e.type === "resource") {
    holder.resources[e.id] = heldOf(holder, e) - e.qty;
    return;
  }
  if (e.type === "pack") {
    const packs = turretPackStateOf(holder);
    packs.packs[e.id] = (packs.packs[e.id] ?? 0) - e.qty;
    if (packs.packs[e.id] <= 0) delete packs.packs[e.id];
    holder.turretPacks = packs;
    return;
  }
  if (e.id === "strong") holder.medpacksStrong = heldOf(holder, e) - e.qty;
  else holder.medpacks = heldOf(holder, e) - e.qty;
}

function credit(holder: CrateHolder, e: CrateContentsEntry): void {
  if (e.type === "resource") {
    holder.resources[e.id] = heldOf(holder, e) + e.qty;
    return;
  }
  if (e.type === "pack") {
    const packs = turretPackStateOf(holder);
    packs.packs[e.id] = (packs.packs[e.id] ?? 0) + e.qty;
    holder.turretPacks = packs;
    return;
  }
  if (e.id === "strong") holder.medpacksStrong = heldOf(holder, e) + e.qty;
  else holder.medpacks = heldOf(holder, e) + e.qty;
}

function entryKnown(e: CrateContentsEntry): boolean {
  if (e.type === "resource") return (CRATE_RESOURCE_IDS as readonly string[]).includes(e.id);
  if (e.type === "pack") return turretPackSpec(e.id) !== null;
  if (e.type === "medpack") return (MEDPACK_IDS as readonly string[]).includes(e.id);
  return false;
}

/** Box held goods into a new crate in stores. The goods leave stores
 *  and packs; the crate IS the goods until it's opened. */
export function packCrate(holder: CrateHolder, entries: CrateContentsEntry[], now = Date.now()): CrateResult {
  const wanted = (entries ?? []).filter((e) => e && typeof e.qty === "number" && e.qty > 0);
  if (wanted.length === 0) return { ok: false, error: "Nothing to pack — a crate needs goods in it." };
  for (const e of wanted) {
    if (!entryKnown(e)) return { ok: false, error: "That doesn't go in a crate." };
    const have = heldOf(holder, e);
    if (have < e.qty) {
      return { ok: false, error: `Not enough to pack — need ${e.qty}, have ${have}.` };
    }
  }
  for (const e of wanted) debit(holder, e);
  const crate: Crate = {
    id: "cr-" + now + "-" + Math.floor(Math.random() * 100000),
    ownerId: holderId(holder),
    ownerName: typeof holder.playerName === "string" ? holder.playerName : "",
    contents: wanted.map((e) => ({ type: e.type, id: e.id, qty: Math.floor(e.qty) })),
    lock: null,
    location: "stores",
    ground: null,
    createdAt: now,
    hackAttempts: 0,
    hack: null,
    vault: null,
  };
  ensureCrates(holder).push(crate);
  logLine(holder, `📦 Packed a crate — ${crate.contents.map((e) => `${e.qty} ${e.id}`).join(", ")}.`);
  return { ok: true, crate, note: "Packed and sealed in stores." };
}

// ---- lock a crate ---------------------------------------------------------------------

/** The owner sets (or re-sets, while unlocked) a combo lock. The combo
 *  is hashed on the spot and never stored in the clear. */
export function lockCrate(holder: CrateHolder, crateId: string, combo: string, now = Date.now()): CrateResult {
  const crate = crateOf(holder, crateId);
  if (!crate) return { ok: false, error: "No crate by that mark." };
  if (crate.ownerId !== holderId(holder)) return { ok: false, error: "Not your crate to lock — its owner holds its combo." };
  if (crate.lock) return { ok: false, error: "Already locked — open it first to set a new combo." };
  if (crate.hack) return { ok: false, error: "A crack is working on that lock — wait it out." };
  if (!isValidCombo(combo)) return { ok: false, error: "A combo is 4 to 8 digits — nothing else spins the wheels." };
  const strength = comboStrength(combo);
  crate.lock = { hash: comboHash(combo), strength, setAt: now };
  logLine(holder, `🔒 Locked a crate — a Tier ${strength} combo lock (a ${combo.length}-digit combo).`);
  return { ok: true, crate, note: `Locked — Tier ${strength}. The combo lives in your head, nowhere else.` };
}

// ---- the hack ---------------------------------------------------------------------------

/** Milliseconds left on a crate's vault sentence (0 when not
 *  vaulted or done) — the bench's honest remaining-time read. */
export function vaultRemainingMs(crate: Crate, now = Date.now()): number {
  if (!crate.vault) return 0;
  return Math.max(0, crate.vault.until - now);
}

/** "23h 41m" / "41m" — the remaining-time words the refusals speak. */
export function vaultRemainingWords(crate: Crate, now = Date.now()): string {
  const ms = vaultRemainingMs(crate, now);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.ceil((ms - h * 3_600_000) / 60_000);
  return h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
}

/** Apply a matured crack attempt — or a matured vault sentence —
 *  lazily, the engine's offline shape. Returns what happened, for
 *  the caller's message. */
export function refreshCrate(holder: CrateHolder, crate: Crate, now = Date.now()): "cracked" | "failed" | "vaulted" | null {
  if (crate.vault && now >= crate.vault.until) {
    crate.vault = null;
    if (crate.lock) {
      crate.lock = null;
      logLine(holder, "🔓 The unlock vault gives up its crate — 24 hours done, the lock is off.");
      return "vaulted";
    }
    return null;
  }
  if (!crate.hack || now < crate.hack.until) return null;
  const attempt = crate.hack;
  crate.hack = null;
  if (!crate.lock) return null;
  if (attempt.willOpen) {
    crate.lock = null;
    logLine(holder, "🔓 A combo lock gives — cracked clean, no mark left on it.");
    return "cracked";
  }
  logLine(holder, "🔐 The lock holds — the crack burned its time and got nothing. It'll cost the same patience again.");
  return "failed";
}

/** Start a field crack on a locked crate that isn't yours. Gated by
 *  Hacking research: the refusal names the research, per the Button
 *  Law — the door is always there, and it says what it needs. */
export function attemptHack(holder: CrateHolder, crateId: string, now = Date.now()): CrateResult {
  const crate = crateOf(holder, crateId);
  if (!crate) return { ok: false, error: "No crate by that mark." };
  refreshCrate(holder, crate, now);
  if (!crate.lock) return { ok: false, error: "No lock on it — just open it." };
  if (crate.vault) {
    return { ok: false, error: `That crate is in the unlock vault — ${vaultRemainingWords(crate, now)} left of its 24 hours. The vault does the work now.` };
  }
  if (crate.ownerId === holderId(holder)) {
    return { ok: false, error: "Your own lock opens for you by right — no crack needed. Just open the crate." };
  }
  if (crate.hack) {
    const secs = Math.max(1, Math.ceil((crate.hack.until - now) / 1000));
    return { ok: false, error: `A crack is already working — ${secs}s left on it.` };
  }
  const tier = hackingLevel(holder.techsResearched ?? []);
  const strength = crate.lock.strength;
  if (tier < 1) {
    return { ok: false, error: "You don't know locks yet — research Hacking I (Spy Research, in the Lab) to crack a combo lock, or haul the crate home whole." };
  }
  if (!canAttemptHack(tier, strength)) {
    return { ok: false, error: `A Tier ${strength} lock is past your craft — research Hacking ${strength} in the Lab, or haul the crate home whole.` };
  }
  const ms = crackMs(tier, strength);
  crate.hackAttempts += 1;
  crate.hack = {
    byId: holderId(holder),
    until: now + ms,
    willOpen: Math.random() < crackSuccessChance(tier, strength),
  };
  logLine(holder, `🕵️ Working a Tier ${strength} combo lock — ${Math.round(ms / 1000)}s of quiet fingers.`);
  return { ok: true, crate, note: `Cracking — ${Math.round(ms / 1000)}s. Come back to the crate when the work lands.` };
}

// ---- open a crate ------------------------------------------------------------------------

/** Open a crate you're holding: the contents unpack into your stores
 *  and the crate is consumed. The owner opens his own by right; a
 *  locked stranger's crate refuses and names its two doors. */
export function openCrate(holder: CrateHolder, crateId: string, now = Date.now()): CrateResult {
  const crates = ensureCrates(holder);
  const crate = crates.find((c) => c.id === crateId) ?? null;
  if (!crate) return { ok: false, error: "No crate by that mark." };
  const settled = refreshCrate(holder, crate, now);
  if (crate.vault) {
    return { ok: false, error: `Still in the unlock vault — ${vaultRemainingWords(crate, now)} left of its 24 hours. It opens when the vault is done.` };
  }
  if (crate.lock) {
    if (crate.hack) {
      const secs = Math.max(1, Math.ceil((crate.hack.until - now) / 1000));
      return { ok: false, error: `Still locked — a crack is working on it, ${secs}s out. Or haul it home whole.` };
    }
    if (crate.ownerId === holderId(holder)) {
      // By right: the owner's own lock is no lock to him.
    } else {
      const tier = hackingLevel(holder.techsResearched ?? []);
      return {
        ok: false,
        error: tier >= crate.lock.strength && tier >= 1
          ? `Locked — a Tier ${crate.lock.strength} combo lock. Crack it where it stands, or haul it home whole.`
          : `Locked — a Tier ${crate.lock.strength} combo lock. Needs Hacking ${crate.lock.strength} to crack (Spy Research, in the Lab) — or haul it home whole.`,
      };
    }
  }
  for (const e of crate.contents) credit(holder, e);
  holder.crates = crates.filter((c) => c.id !== crate.id);
  const summary = crate.contents.map((e) => `${e.qty} ${e.id}`).join(", ");
  logLine(holder, `📦 Opened a crate — ${summary || "empty"} into stores.${settled === "cracked" ? " (The crack did its work.)" : settled === "vaulted" ? " (The vault did its work.)" : ""}`);
  return { ok: true, note: `Opened — ${summary || "it was empty"}.` };
}

// ---- haul it whole ---------------------------------------------------------------------------

/** Load a sealed crate onto a vehicle's rack, unopened. One rack slot,
 *  riding as a "crate" entry (vehicle-loadouts sanitizer keeps it;
 *  applyPreset refuses while one rides, so a swap can never strand it). */
export function haulCrate(holder: CrateHolder, crateId: string, vehicle: VehicleId, now = Date.now()): CrateResult {
  const crate = crateOf(holder, crateId);
  if (!crate) return { ok: false, error: "No crate by that mark." };
  refreshCrate(holder, crate, now);
  if (crate.vault) {
    return { ok: false, error: `That crate is in the unlock vault — ${vaultRemainingWords(crate, now)} left of its 24 hours. It doesn't ride until the vault is done.` };
  }
  if (crate.location !== "stores" && crate.location !== "ground") {
    return { ok: false, error: "That crate isn't in stores or on the ground — it's already riding." };
  }
  const fromGround = crate.location === "ground";
  const fit = fitOf(holder, vehicle);
  const room = rackCapacityForHolder(holder, vehicle) - rackItems(fit);
  if (room < 1) {
    return { ok: false, error: `The ${vehicle}'s rack is full — need 1 slot, have ${Math.max(0, room)}.` };
  }
  fit.rack.push({ type: "crate", id: crate.id, qty: 1 });
  crate.location = vehicle === "buggy" ? "rack-buggy" : "rack-ship";
  crate.ground = null;
  logLine(holder, fromGround
    ? `🚚 Picked a crate up off the ground onto the ${vehicle}'s rack — unopened.`
    : `🚚 Hauled a sealed crate onto the ${vehicle}'s rack — unopened.`);
  return { ok: true, crate, note: `Aboard the ${vehicle}, still sealed.` };
}

/** Take a hauled crate back off the rack into stores. */
export function unloadCrate(holder: CrateHolder, crateId: string, now = Date.now()): CrateResult {
  const crate = crateOf(holder, crateId);
  if (!crate) return { ok: false, error: "No crate by that mark." };
  refreshCrate(holder, crate, now);
  if (crate.location === "stores") return { ok: false, error: "That crate is already in stores." };
  const vehicle: VehicleId = crate.location === "rack-buggy" ? "buggy" : "ship";
  const fit = fitOf(holder, vehicle);
  const idx = fit.rack.findIndex((e) => e.type === "crate" && e.id === crate.id);
  if (idx < 0) {
    // The record and the rack disagree (a legacy save, a hand edit) —
    // trust the crate home rather than stranding it aboard nothing.
    crate.location = "stores";
    return { ok: true, crate, note: "Back in stores." };
  }
  fit.rack.splice(idx, 1);
  crate.location = "stores";
  logLine(holder, `🏠 A sealed crate comes off the ${vehicle}'s rack, back into stores — still unopened.`);
  return { ok: true, crate, note: "Back in stores, still sealed." };
}

// ---- the unlock vault (the third door, at home) ----------------------------------------

/** Put a hauled-home FOREIGN locked crate into the unlock vault
 *  (owner, Nov 8 2026): 24 hours in the vault and the lock comes
 *  off — no skill, no exposure, just the day. The gates price the
 *  doors honestly: your own crate never needs it (by right), an
 *  unlocked crate never needs it, a crate still riding hasn't come
 *  home yet, and a crack already working keeps its own road. */
export function vaultCrate(holder: CrateHolder, crateId: string, now = Date.now()): CrateResult {
  const crate = crateOf(holder, crateId);
  if (!crate) return { ok: false, error: "No crate by that mark." };
  refreshCrate(holder, crate, now);
  if (crate.vault) {
    return { ok: false, error: `Already in the unlock vault — ${vaultRemainingWords(crate, now)} left of its 24 hours.` };
  }
  if (crate.ownerId === holderId(holder)) {
    return { ok: false, error: "Your own crate opens for you by right — the vault is for strangers' locks." };
  }
  if (!crate.lock) return { ok: false, error: "No lock on it — the vault has nothing to work on. Just open it." };
  if (crate.location !== "stores") {
    return { ok: false, error: "The vault takes crates that are home — unload it into stores first." };
  }
  if (crate.hack) {
    const secs = Math.max(1, Math.ceil((crate.hack.until - now) / 1000));
    return { ok: false, error: `A crack is already working on that lock — ${secs}s out. The vault won't take it mid-crack.` };
  }
  crate.vault = { startedAt: now, until: now + VAULT_UNLOCK_MS };
  logLine(holder, "🗄️ A found locked crate goes into the unlock vault — 24 hours, and the lock comes off.");
  return { ok: true, crate, note: "In the unlock vault — 24 hours to open." };
}
