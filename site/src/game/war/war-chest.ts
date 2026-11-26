// ============================================================================
// THE PLANET'S WAR CHEST (owner Nov 26 2026, ~15:04–15:07 EST) — the
// shared pool held by the planet's colonies, and the honest channel
// that pays BEACHHEAD DEFENDERS for their real losses (closing
// COMPENSATION-CHECKPOINT gap 1: the assault verb bills a snapshot in
// the caller's save, never the defender's real roster — the defense
// is judged where the defenders' real saves live, and the chest is
// world-level state).
//
// THE FILL — THE TRUE MATCH (struck ~15:06 + ~15:07 EST): whatever a
// colony GAINS on the world is matched 1:1 into the chest, ON TOP —
// the gainer keeps his full gain; nothing is taken from anyone.
// Mined goods, extractor output, site yields, reward goods, codices,
// embers, relic dust, deed/quest gains, finds — every earned gain.
// The chest holds the FULL goods set and mirrors the planet's total
// earnings. The match is computed as a holdings DIFF at the one
// funnel every gain passes through — store.saveAccountSaves (see
// WAR-CHEST-CHECKPOINT.md for the seam and the netting limit).
// THE KITTY TAKES EVERYTHING (struck ~15:11 EST, overruling the
// earlier purchase exclusion): purchases match too — "anything
// that's bought gets matched into the kitty... it's like taxes."
// Two seams stay PENCILS, default OUT, Hans's word pending:
// player-to-player transfers and compensation claims (a claim
// paying out of the kitty then matching back in would mint from
// the kitty itself). Excluded credit sites note their amounts
// into the state's unmatched book, drained at the funnel.
//
// THE KITTY IS THE PRIZE (struck ~15:11 EST, corrected ~15:15
// EST): when a beachhead FALLS, the defending planet's kitty is
// the prize — defenders' compensation OFF THE TOP first, then
// the split BY CONTRIBUTION ACROSS ALL RAIDING PLANETS (the
// correction supersedes the race / winner-takes-all line —
// there is no winning planet): every raiding colony draws a
// PERSONAL cut proportional to its judged contribution, and
// every raiding planet draws a PLANET cut proportional to its
// colonies' total contribution, spread over all its colonies.
// Contribution is recorded as earned and pays at the fall. The
// loser's kitty resets to zero. The war ledger below tracks
// contribution per raiding colony + planet from judged battle
// records, so the split resolves from records, not claims.
//
// THE DRAW — beachhead defenders only (war/compensation.ts's settle
// opens a pending claim in the defender's own save; the funnel
// registers it here as an obligation and allocates the war's split).
// The chest pays only what it HOLDS: per resource, a short chest
// splits pro-rata across the war's unissued obligations; issued
// letters are honored as sent; claimed obligations are debited and
// untouchable. Attackers draw nothing here — the war door's minted
// package remains the attacker's channel (compensation.ts).
//
// This module is PURE: the chest file, the per-state book, the diff,
// and the allocation math. Persistence lives in game/store.ts
// (loadWarChest / transactWarChest, the world-file family); the
// package + letter issuance lives in war/compensation.ts.
// ============================================================================

import type { GameState } from "../types";

// ---- THE GOODS SET -----------------------------------------------------------

/** The flat resource keys of GameState.resources (types.ts). */
export const WAR_CHEST_RESOURCE_KEYS = [
  "embers",
  "chipsets",
  "supplies",
  "hazmat",
  "shots",
  "alloys",
  "medkit",
  "mechkit",
  "armorkit",
  "skmech",
  "gas",
  "battery",
  "plasma",
  "warplate",
] as const;

/** Chest balance keys beyond the flat resources: top-level codices,
 *  the Vault's dust + cores, and per-race territory materials under
 *  `mats:<raceId>`. */
export const WAR_CHEST_EXTRA_KEYS = ["codices", "relicDust", "relicCores"] as const;

export function warChestMatsKey(raceId: string): string {
  return `mats:${raceId}`;
}

function cleanAmount(x: unknown): number {
  return typeof x === "number" && Number.isFinite(x) && x > 0 ? x : 0;
}

/** A state's full holdings in chest keys — the diff's read. Missing
 *  or malformed lines read as 0 (a pre-chest save is all baseline). */
export function readHoldings(state: GameState): Record<string, number> {
  const out: Record<string, number> = {};
  const res = (state.resources ?? {}) as unknown as Record<string, unknown>;
  for (const k of WAR_CHEST_RESOURCE_KEYS) out[k] = cleanAmount(res[k]);
  const mats = res.mats;
  if (mats && typeof mats === "object") {
    for (const [race, v] of Object.entries(mats as Record<string, unknown>)) {
      out[warChestMatsKey(race)] = cleanAmount(v);
    }
  }
  out.codices = cleanAmount((state as { codices?: unknown }).codices);
  const relics = (state as { relics?: { dust?: unknown; cores?: unknown } }).relics;
  out.relicDust = cleanAmount(relics?.dust);
  out.relicCores = cleanAmount(relics?.cores);
  return out;
}

/**
 * THE MATCH, pure: positive per-key deltas between the previously
 * persisted game (`before` — null means no prior save: the whole
 * holding is the starter baseline and NOTHING matches) and the game
 * being written, minus the state's unmatched-exclusions book.
 * Returns only the keys that gained, amounts > 0.
 */
export function diffWarChestGains(
  before: GameState | null,
  after: GameState,
  unmatched: Record<string, number> | undefined,
): Record<string, number> {
  if (!before) return {};
  const b = readHoldings(before);
  const a = readHoldings(after);
  const out: Record<string, number> = {};
  for (const k of Object.keys(a)) {
    const delta = a[k] - (b[k] ?? 0);
    if (delta <= 0) continue;
    const match = delta - cleanAmount(unmatched?.[k]);
    if (match > 0) out[k] = match;
  }
  return out;
}

// ---- THE PER-STATE BOOK --------------------------------------------------------

/** A beachhead-defense claim born in this colony's own save by the
 *  compensation judge: NEED is judged; the funnel registers it in
 *  the chest and, once issued, stamps the granted amounts + the
 *  package that carries them. */
export interface WarChestClaim {
  /** Obligation id — also the package id's root: `wc-<fightId>-<colonyId>`. */
  id: string;
  fightId: string;
  /** The war this defense belonged to: `beachhead:<rallyId>`. */
  warKey: string;
  fightLabel: string;
  colonyId: string;
  /** Real judged troops lost in the defense. */
  losses: number;
  needSupplies: number;
  needCodices: number;
  status: "pending" | "issued";
  createdAt: number;
  issuedAt?: number;
  grantedSupplies?: number;
  grantedCodices?: number;
  packageId?: string;
}

/** One raiding colony's judged contribution facts from ONE settled
 *  beachhead battle in a defender's save (the compensation judge's
 *  pro-rata walk, read from the other side): what it committed,
 *  the defender casualties it inflicted, and its own casualties.
 *  The funnel drains these into the chest's war ledger — the race
 *  and the raiders' split resolve from these records. */
export interface WarChestTally {
  warKey: string;
  colonyId: string;
  colonyName: string;
  /** The raiding colony's home world (its planet in the race). */
  serverId: string;
  committed: number;
  inflicted: number;
  suffered: number;
}

export interface WarChestBook {
  claims: WarChestClaim[];
  /** Excluded credits since the last save (transfers and
   *  compensation claims — the two pencil seams) — the funnel
   *  subtracts these from the diff and drains the book back to
   *  {} on every save. */
  unmatched: Record<string, number>;
  /** Raider contribution facts from beachhead battles settled in
   *  this save since the last funnel pass. Drained like the
   *  unmatched book. */
  tallies: WarChestTally[];
}

export function sanitizeWarChestBook(x: unknown): WarChestBook {
  const out: WarChestBook = { claims: [], unmatched: {}, tallies: [] };
  if (!x || typeof x !== "object") return out;
  const s = x as Partial<WarChestBook>;
  if (Array.isArray(s.claims)) {
    for (const c of s.claims) {
      if (!c || typeof c !== "object") continue;
      const cl = c as Partial<WarChestClaim>;
      if (typeof cl.id !== "string" || typeof cl.fightId !== "string" || typeof cl.warKey !== "string") continue;
      out.claims.push({
        id: cl.id,
        fightId: cl.fightId,
        warKey: cl.warKey,
        fightLabel: typeof cl.fightLabel === "string" ? cl.fightLabel : cl.fightId,
        colonyId: typeof cl.colonyId === "string" ? cl.colonyId : "",
        losses: Math.max(0, Math.floor(cl.losses ?? 0)),
        needSupplies: Math.max(0, Math.floor(cl.needSupplies ?? 0)),
        needCodices: Math.max(0, Math.floor(cl.needCodices ?? 0)),
        status: cl.status === "issued" ? "issued" : "pending",
        createdAt: typeof cl.createdAt === "number" ? cl.createdAt : 0,
        ...(typeof cl.issuedAt === "number" ? { issuedAt: cl.issuedAt } : {}),
        ...(typeof cl.grantedSupplies === "number" ? { grantedSupplies: Math.max(0, Math.floor(cl.grantedSupplies)) } : {}),
        ...(typeof cl.grantedCodices === "number" ? { grantedCodices: Math.max(0, Math.floor(cl.grantedCodices)) } : {}),
        ...(typeof cl.packageId === "string" ? { packageId: cl.packageId } : {}),
      });
    }
  }
  if (s.unmatched && typeof s.unmatched === "object") {
    for (const [k, v] of Object.entries(s.unmatched as Record<string, unknown>)) {
      const n = cleanAmount(v);
      if (n > 0) out.unmatched[k] = n;
    }
  }
  if (Array.isArray(s.tallies)) {
    for (const t of s.tallies) {
      if (!t || typeof t !== "object") continue;
      const tl = t as Partial<WarChestTally>;
      if (typeof tl.warKey !== "string" || typeof tl.colonyId !== "string" || typeof tl.serverId !== "string") continue;
      out.tallies.push({
        warKey: tl.warKey,
        colonyId: tl.colonyId,
        colonyName: typeof tl.colonyName === "string" ? tl.colonyName : "",
        serverId: tl.serverId,
        committed: Math.max(0, Math.floor(tl.committed ?? 0)),
        inflicted: Math.max(0, Math.floor(tl.inflicted ?? 0)),
        suffered: Math.max(0, Math.floor(tl.suffered ?? 0)),
      });
    }
  }
  return out;
}

export function ensureWarChestBook(state: GameState): WarChestBook {
  const clean = sanitizeWarChestBook(state.warChest);
  state.warChest = clean;
  return clean;
}

/**
 * Note an EXCLUDED credit (store purchase, trade/transfer credit,
 * raid spoils, compensation claim) so the save funnel's diff does
 * not match it. Called by the excluded credit sites themselves;
 * drained back to {} by the funnel on every save.
 */
export function noteWarChestUnmatched(state: GameState, key: string, amount: number): void {
  const n = cleanAmount(amount);
  if (n <= 0) return;
  const book = ensureWarChestBook(state);
  book.unmatched[key] = (book.unmatched[key] ?? 0) + n;
}

// ---- THE CHEST FILE --------------------------------------------------------------

export interface WarChestObligation {
  id: string;
  fightId: string;
  warKey: string;
  fightLabel: string;
  colonyId: string;
  colonyName: string;
  losses: number;
  needSupplies: number;
  needCodices: number;
  grantedSupplies: number;
  grantedCodices: number;
  /** The letter + package were issued into the defender's save:
   *  this grant is honored as sent and leaves the split pool. */
  issued: boolean;
  createdAt: number;
  issuedAt?: number;
  claimedAt?: number;
}

/** One raiding colony's standing in one beachhead war, tallied
 *  from judged battle records in the defenders' saves. */
export interface WarChestRaider {
  colonyId: string;
  colonyName: string;
  serverId: string;
  committed: number;
  inflicted: number;
  suffered: number;
}

/** The war ledger for one beachhead war (keyed by warKey): who
 *  raided, from which planets, with what judged contribution —
 *  and, once the beachhead falls, how the kitty settled. */
export interface WarChestWar {
  warKey: string;
  raiders: WarChestRaider[];
  capturedAt?: number;
}

/** A prize owed OUT of a captured kitty: a raider colony's
 *  PERSONAL contribution cut, or a raiding planet's PLANET cut
 *  (one outbound line per planet — that planet's own world
 *  spreads it over all its colonies; cross-world delivery rides
 *  the portal/verdict channel, a named seam in
 *  WAR-CHEST-CHECKPOINT.md). Delivery stamps deliveredAt. */
export interface WarChestPrize {
  id: string;
  warKey: string;
  kind: "raider" | "planet-cut";
  colonyId?: string;
  serverId: string;
  amounts: Record<string, number>;
  createdAt: number;
  deliveredAt?: number;
}

export interface WarChestFile {
  version: 1;
  /** What the planet holds, in chest keys. */
  balances: Record<string, number>;
  /** Lifetime matched totals per key (information). */
  matched: Record<string, number>;
  /** Lifetime manual contributions per key (information). */
  contributed: Record<string, number>;
  obligations: WarChestObligation[];
  /** Beachhead wars by warKey — the race + prize ledger. */
  wars: Record<string, WarChestWar>;
  /** Outbound prize obligations recorded at captures. */
  prizes: WarChestPrize[];
  /** When the kitty last reset through a capture (information). */
  lastCaptureAt?: number;
}

function cleanRecord(x: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!x || typeof x !== "object") return out;
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    const n = typeof v === "number" && Number.isFinite(v) ? Math.max(0, v) : 0;
    if (n > 0) out[k] = n;
  }
  return out;
}

export function normalizeWarChestFile(raw: Partial<WarChestFile> | null | undefined): WarChestFile {
  const out: WarChestFile = {
    version: 1,
    balances: cleanRecord(raw?.balances),
    matched: cleanRecord(raw?.matched),
    contributed: cleanRecord(raw?.contributed),
    obligations: [],
    wars: {},
    prizes: [],
    ...(typeof raw?.lastCaptureAt === "number" ? { lastCaptureAt: raw.lastCaptureAt } : {}),
  };
  if (raw?.wars && typeof raw.wars === "object") {
    for (const [k, w] of Object.entries(raw.wars as Record<string, unknown>)) {
      if (!w || typeof w !== "object") continue;
      const war = w as Partial<WarChestWar>;
      const raiders: WarChestRaider[] = [];
      if (Array.isArray(war.raiders)) {
        for (const r of war.raiders) {
          if (!r || typeof r !== "object") continue;
          const rr = r as Partial<WarChestRaider>;
          if (typeof rr.colonyId !== "string" || typeof rr.serverId !== "string") continue;
          raiders.push({
            colonyId: rr.colonyId,
            colonyName: typeof rr.colonyName === "string" ? rr.colonyName : "",
            serverId: rr.serverId,
            committed: Math.max(0, Math.floor(rr.committed ?? 0)),
            inflicted: Math.max(0, Math.floor(rr.inflicted ?? 0)),
            suffered: Math.max(0, Math.floor(rr.suffered ?? 0)),
          });
        }
      }
      out.wars[k] = {
        warKey: typeof war.warKey === "string" ? war.warKey : k,
        raiders,
        ...(typeof war.capturedAt === "number" ? { capturedAt: war.capturedAt } : {}),
      };
    }
  }
  if (Array.isArray(raw?.prizes)) {
    for (const p of raw.prizes) {
      if (!p || typeof p !== "object") continue;
      const pr = p as Partial<WarChestPrize>;
      if (typeof pr.id !== "string" || typeof pr.warKey !== "string" || typeof pr.serverId !== "string") continue;
      if (pr.kind !== "raider" && pr.kind !== "planet-cut") continue;
      out.prizes.push({
        id: pr.id,
        warKey: pr.warKey,
        kind: pr.kind,
        ...(typeof pr.colonyId === "string" ? { colonyId: pr.colonyId } : {}),
        serverId: pr.serverId,
        amounts: cleanRecord(pr.amounts),
        createdAt: typeof pr.createdAt === "number" ? pr.createdAt : 0,
        ...(typeof pr.deliveredAt === "number" ? { deliveredAt: pr.deliveredAt } : {}),
      });
    }
  }
  if (Array.isArray(raw?.obligations)) {
    for (const o of raw.obligations) {
      if (!o || typeof o !== "object") continue;
      const ob = o as Partial<WarChestObligation>;
      if (typeof ob.id !== "string" || typeof ob.colonyId !== "string" || typeof ob.warKey !== "string") continue;
      out.obligations.push({
        id: ob.id,
        fightId: typeof ob.fightId === "string" ? ob.fightId : "",
        warKey: ob.warKey,
        fightLabel: typeof ob.fightLabel === "string" ? ob.fightLabel : "",
        colonyId: ob.colonyId,
        colonyName: typeof ob.colonyName === "string" ? ob.colonyName : "",
        losses: Math.max(0, Math.floor(ob.losses ?? 0)),
        needSupplies: Math.max(0, Math.floor(ob.needSupplies ?? 0)),
        needCodices: Math.max(0, Math.floor(ob.needCodices ?? 0)),
        grantedSupplies: Math.max(0, Math.floor(ob.grantedSupplies ?? 0)),
        grantedCodices: Math.max(0, Math.floor(ob.grantedCodices ?? 0)),
        issued: ob.issued === true,
        createdAt: typeof ob.createdAt === "number" ? ob.createdAt : 0,
        ...(typeof ob.issuedAt === "number" ? { issuedAt: ob.issuedAt } : {}),
        ...(typeof ob.claimedAt === "number" ? { claimedAt: ob.claimedAt } : {}),
      });
    }
  }
  return out;
}

/** Post a match (or a manual contribution) into the chest. */
export function applyToWarChest(
  file: WarChestFile,
  amounts: Record<string, number>,
  kind: "matched" | "contributed",
): void {
  for (const [k, v] of Object.entries(amounts)) {
    const n = cleanAmount(v);
    if (n <= 0) continue;
    file.balances[k] = (file.balances[k] ?? 0) + n;
    const book = kind === "matched" ? file.matched : file.contributed;
    book[k] = (book[k] ?? 0) + n;
  }
}

/** What the chest can still promise: balances minus the granted
 *  amounts reserved by unclaimed obligations. */
export function warChestFree(file: WarChestFile, key: string): number {
  let reserved = 0;
  for (const o of file.obligations) {
    if (o.claimedAt != null) continue;
    reserved += key === "supplies" ? o.grantedSupplies : key === "codices" ? o.grantedCodices : 0;
  }
  return Math.max(0, (file.balances[key] ?? 0) - reserved);
}

/**
 * Register a defender's claim as an obligation (idempotent on the
 * claim id) and (re)split the war: per resource, the pool — the
 * chest's free balance plus this war's UNISSUED reservations
 * released back — is split pro-rata across the war's unissued
 * unclaimed obligations by need. Issued obligations keep their
 * grants; claimed ones are untouchable. Returns the war's unissued
 * obligations whose grants changed or that are newly registered
 * (the caller issues their letters).
 */
export function registerWarChestObligation(
  file: WarChestFile,
  claim: {
    id: string;
    fightId: string;
    warKey: string;
    fightLabel: string;
    colonyId: string;
    colonyName: string;
    losses: number;
    needSupplies: number;
    needCodices: number;
    now: number;
  },
): WarChestObligation[] {
  let ob = file.obligations.find((o) => o.id === claim.id);
  if (!ob) {
    ob = {
      id: claim.id,
      fightId: claim.fightId,
      warKey: claim.warKey,
      fightLabel: claim.fightLabel,
      colonyId: claim.colonyId,
      colonyName: claim.colonyName,
      losses: Math.max(0, Math.floor(claim.losses)),
      needSupplies: Math.max(0, Math.floor(claim.needSupplies)),
      needCodices: Math.max(0, Math.floor(claim.needCodices)),
      grantedSupplies: 0,
      grantedCodices: 0,
      issued: false,
      createdAt: claim.now,
    };
    file.obligations.push(ob);
  }
  const pool = file.obligations.filter(
    (o) => o.warKey === claim.warKey && !o.issued && o.claimedAt == null,
  );
  const touched: WarChestObligation[] = [];
  for (const key of ["supplies", "codices"] as const) {
    const needOf = (o: WarChestObligation) => (key === "supplies" ? o.needSupplies : o.needCodices);
    const grantOf = (o: WarChestObligation) => (key === "supplies" ? o.grantedSupplies : o.grantedCodices);
    const totalNeed = pool.reduce((n, o) => n + needOf(o), 0);
    if (totalNeed <= 0) continue;
    const available = warChestFree(file, key) + pool.reduce((n, o) => n + grantOf(o), 0);
    const factor = Math.min(1, available / totalNeed);
    for (const o of pool) {
      const next = Math.floor(needOf(o) * factor);
      if (next !== grantOf(o)) {
        if (key === "supplies") o.grantedSupplies = next;
        else o.grantedCodices = next;
        if (!touched.includes(o)) touched.push(o);
      }
    }
  }
  if (!touched.includes(ob)) touched.push(ob);
  return touched;
}

/** Mark an obligation issued (its letter + package are being
 *  written into the defender's save in the same funnel pass). */
export function markWarChestObligationIssued(file: WarChestFile, id: string, now: number): void {
  const ob = file.obligations.find((o) => o.id === id);
  if (ob && !ob.issued) {
    ob.issued = true;
    ob.issuedAt = now;
  }
}

/**
 * The claim draw against the chest: the obligation must exist, be
 * this colony's, and be unclaimed. Debits the balances by the
 * granted amounts (the reservation release cancels it, so the
 * chest's free balance is unchanged by a claim). An already-claimed
 * obligation for the SAME colony + fight reports `recovered` — the
 * debit already landed (a crash between the chest draw and the
 * colony's save), so the caller proceeds to credit exactly once.
 */
export function claimWarChestObligation(
  file: WarChestFile,
  id: string,
  colonyId: string,
  now: number,
): { ok: boolean; recovered?: boolean; error?: string; supplies?: number; codices?: number } {
  const ob = file.obligations.find((o) => o.id === id);
  if (!ob) return { ok: false, error: "No such war chest obligation." };
  if (ob.colonyId !== colonyId) return { ok: false, error: "That compensation belongs to another colony." };
  if (ob.claimedAt != null) {
    return { ok: true, recovered: true, supplies: ob.grantedSupplies, codices: ob.grantedCodices };
  }
  ob.claimedAt = now;
  file.balances.supplies = Math.max(0, (file.balances.supplies ?? 0) - ob.grantedSupplies);
  file.balances.codices = Math.max(0, (file.balances.codices ?? 0) - ob.grantedCodices);
  return { ok: true, supplies: ob.grantedSupplies, codices: ob.grantedCodices };
}

// ---- THE WAR LEDGER + THE CAPTURE (the kitty is the prize) -----------------

/** PENCIL — the prize split: this fraction of the captured pool
 *  pays PERSONAL cuts to raiding colonies by contribution; the
 *  rest pays PLANET cuts to the raiding planets by their totals.
 *  Hans's red pen (WAR-CHEST-CHECKPOINT). */
export const WAR_CHEST_PRIZE_RAIDER_SHARE = 0.6;

/** Drain judged tally facts into the war ledger (idempotent only
 *  by the caller's drain discipline — the funnel clears the state
 *  book's tallies in the same pass it posts them). */
export function applyWarChestTallies(file: WarChestFile, tallies: WarChestTally[]): void {
  for (const t of tallies) {
    const war = (file.wars[t.warKey] ??= { warKey: t.warKey, raiders: [] });
    let r = war.raiders.find((x) => x.colonyId === t.colonyId);
    if (!r) {
      r = { colonyId: t.colonyId, colonyName: t.colonyName, serverId: t.serverId, committed: 0, inflicted: 0, suffered: 0 };
      war.raiders.push(r);
    }
    if (t.colonyName) r.colonyName = t.colonyName;
    r.committed += t.committed;
    r.inflicted += t.inflicted;
    r.suffered += t.suffered;
  }
}

/** Per-planet standing in a war, from the ledger (information —
 *  the war board's read). A planet whose committed force was
 *  wiped out (suffered ≥ committed) has been beaten off. NOTE:
 *  since Hans's ~15:15 EST correction the split no longer gates
 *  on standing — contribution is recorded as earned and pays at
 *  the fall, beaten off or not. */
export function warChestPlanetStanding(
  file: WarChestFile,
  warKey: string,
): Array<{ serverId: string; committed: number; inflicted: number; suffered: number; standing: boolean }> {
  const war = file.wars[warKey];
  const byPlanet = new Map<string, { serverId: string; committed: number; inflicted: number; suffered: number; standing: boolean }>();
  if (war) {
    for (const r of war.raiders) {
      const p = byPlanet.get(r.serverId) ?? { serverId: r.serverId, committed: 0, inflicted: 0, suffered: 0, standing: true };
      p.committed += r.committed;
      p.inflicted += r.inflicted;
      p.suffered += r.suffered;
      byPlanet.set(r.serverId, p);
    }
  }
  for (const p of byPlanet.values()) p.standing = p.committed > 0 && p.suffered < p.committed;
  return [...byPlanet.values()];
}

/**
 * SETTLE A CAPTURE — the beachhead fell; the defending planet's
 * kitty is the prize. Runs on the DEFENDING planet's chest.
 * Payout order, strict (Hans ~15:11 EST, corrected ~15:15 EST):
 *   (a) THIS war's defenders' compensation OFF THE TOP — unclaimed
 *       obligations topped up toward full NEED from the balances
 *       (pro-rata on the shortfall if the chest can't cover it);
 *   (b) PERSONAL cuts — WAR_CHEST_PRIZE_RAIDER_SHARE of the
 *       remaining pool, divided among EVERY raiding colony (all
 *       planets) in proportion to its judged contribution;
 *   (c) PLANET cuts — the rest, divided among the raiding PLANETS
 *       in proportion to their colonies' total contribution, one
 *       outbound prize line per planet (its own world spreads it
 *       over all its colonies; cross-world delivery is a named
 *       seam). Flooring dust rides the largest planet's cut so
 *       the pool leaves whole.
 * NO winning planet (the ~15:15 correction supersedes the race /
 * winner-takes-all line): two or five races can beat on one
 * beachhead; a lone player from a third planet who jumps in
 * mid-raid earns contribution and draws both his personal cut
 * and his planet's cut. Contribution is recorded as earned and
 * pays at the fall — beaten off or not.
 * Then the kitty RESETS: balances fall to exactly the reserve of
 * unclaimed obligations (every war's answered letters stay payable
 * — paid off the top means paid); everything else has left as
 * prizes. Returns null when the war is already settled or the
 * ledger records no raider contribution at all (a fall with no
 * recorded raiders is the fall judge's anomaly to own — named
 * seam — not something to settle by inventing recipients).
 */
export function settleBeachheadCapture(
  file: WarChestFile,
  warKey: string,
  now: number,
): { prizes: WarChestPrize[]; toppedUp: WarChestObligation[] } | null {
  const war = file.wars[warKey];
  if (!war || war.capturedAt != null) return null;
  const totalInflicted = war.raiders.reduce((n, r) => n + r.inflicted, 0);
  const totalCommitted = war.raiders.reduce((n, r) => n + r.committed, 0);
  if (totalInflicted <= 0 && totalCommitted <= 0) return null;
  const weightOf = (inflicted: number, committed: number) => (totalInflicted > 0 ? inflicted : committed);
  const denom = totalInflicted > 0 ? totalInflicted : totalCommitted;

  // (a) Defenders off the top.
  const mine = file.obligations.filter((o) => o.warKey === warKey && o.claimedAt == null);
  const reserveOf = (key: "supplies" | "codices", exceptWar: boolean) =>
    file.obligations.reduce(
      (n, o) => n + (o.claimedAt == null && (!exceptWar || o.warKey !== warKey) ? (key === "supplies" ? o.grantedSupplies : o.grantedCodices) : 0),
      0,
    );
  const toppedUp: WarChestObligation[] = [];
  for (const key of ["supplies", "codices"] as const) {
    const needOf = (o: WarChestObligation) => (key === "supplies" ? o.needSupplies : o.needCodices);
    const grantOf = (o: WarChestObligation) => (key === "supplies" ? o.grantedSupplies : o.grantedCodices);
    const shortfall = mine.reduce((n, o) => n + Math.max(0, needOf(o) - grantOf(o)), 0);
    if (shortfall <= 0) continue;
    const avail = Math.max(0, (file.balances[key] ?? 0) - reserveOf(key, true) - mine.reduce((n, o) => n + grantOf(o), 0));
    const factor = Math.min(1, avail / shortfall);
    for (const o of mine) {
      const short = Math.max(0, needOf(o) - grantOf(o));
      if (short <= 0) continue;
      const add = Math.floor(short * factor);
      if (add <= 0) continue;
      if (key === "supplies") o.grantedSupplies += add;
      else o.grantedCodices += add;
      if (!toppedUp.includes(o)) toppedUp.push(o);
    }
  }

  // The prize pool: everything above the total unclaimed reserve.
  const reserveTotal = (key: string) =>
    key === "supplies" || key === "codices" ? reserveOf(key as "supplies" | "codices", false) : 0;
  // Planet weights (each planet's colonies' total contribution).
  const planetWeight = new Map<string, number>();
  for (const r of war.raiders) {
    planetWeight.set(r.serverId, (planetWeight.get(r.serverId) ?? 0) + weightOf(r.inflicted, r.committed));
  }
  const dustPlanet = [...planetWeight.entries()].sort(
    (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1),
  )[0]?.[0];
  const prizes: WarChestPrize[] = [];
  const prizeFor = (id: string, kind: "raider" | "planet-cut", serverId: string, colonyId?: string): WarChestPrize => {
    let p = prizes.find((x) => x.id === id);
    if (!p) {
      p = { id, warKey, kind, serverId, ...(colonyId ? { colonyId } : {}), amounts: {}, createdAt: now };
      prizes.push(p);
    }
    return p;
  };
  for (const key of Object.keys(file.balances)) {
    const pool = Math.max(0, (file.balances[key] ?? 0) - reserveTotal(key));
    if (pool <= 0) continue;
    const personalPool = Math.floor(pool * WAR_CHEST_PRIZE_RAIDER_SHARE);
    const planetPool = pool - personalPool;
    let paid = 0;
    // (b) Personal cuts — every raiding colony, by contribution.
    for (const r of war.raiders) {
      const w = weightOf(r.inflicted, r.committed);
      if (w <= 0) continue;
      const amt = Math.floor((personalPool * w) / denom);
      if (amt <= 0) continue;
      paid += amt;
      prizeFor(`prize-${warKey}-${r.colonyId}`, "raider", r.serverId, r.colonyId).amounts[key] = amt;
    }
    // (c) Planet cuts — every raiding planet, by its total.
    for (const [serverId, w] of planetWeight) {
      if (w <= 0) continue;
      const amt = Math.floor((planetPool * w) / denom);
      if (amt <= 0) continue;
      paid += amt;
      prizeFor(`prize-${warKey}-planet-${serverId}`, "planet-cut", serverId).amounts[key] = amt;
    }
    // Flooring dust rides the largest planet's cut, so the pool
    // leaves whole.
    const dust = pool - paid;
    if (dust > 0 && dustPlanet) {
      const line = prizeFor(`prize-${warKey}-planet-${dustPlanet}`, "planet-cut", dustPlanet);
      line.amounts[key] = (line.amounts[key] ?? 0) + dust;
    }
  }
  file.prizes.push(...prizes);

  // The reset: balances fall to the unclaimed-obligations reserve.
  const reset: Record<string, number> = {};
  for (const key of ["supplies", "codices"] as const) {
    const r = reserveTotal(key);
    if (r > 0) reset[key] = r;
  }
  file.balances = reset;
  war.capturedAt = now;
  file.lastCaptureAt = now;
  return { prizes, toppedUp };
}

/** The public read — the chest's totals are planet information. */
export function warChestPublicView(file: WarChestFile): {
  balances: Record<string, number>;
  matched: Record<string, number>;
  contributed: Record<string, number>;
  freeSupplies: number;
  freeCodices: number;
  obligationsAnswered: number;
  obligationsOpen: number;
} {
  let answered = 0;
  let open = 0;
  for (const o of file.obligations) {
    if (o.claimedAt != null) answered++;
    else open++;
  }
  return {
    balances: { ...file.balances },
    matched: { ...file.matched },
    contributed: { ...file.contributed },
    freeSupplies: warChestFree(file, "supplies"),
    freeCodices: warChestFree(file, "codices"),
    obligationsAnswered: answered,
    obligationsOpen: open,
  };
}
