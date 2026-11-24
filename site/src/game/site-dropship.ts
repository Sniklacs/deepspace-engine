// ============================================================================
// SITE DROPSHIP — troops fly to a site (The Site Build, Phase 4,
// Nov 7 2026).
//
// Hans's doctrine: troops arrive BY DROP SHIP for exploration and
// defense — the boots-on-ground loop is not just the hero's. Until
// now the drop ship existed only for raids (a party's own roster,
// committed to a battle). A site's garrison is a standing body: it
// flies out from the home roster, stands on the section (holding it
// like a working party does), and flies home again when recalled.
//
// THE SHAPE (the Oct 27 section law's own pattern):
//   • Cohorts move WHOLE or SPLIT — never as bare numbers. A lifted
//     part carries its parent's tier and per-member XP (uniform
//     across a cohort, so a split loses nothing); wounded split in
//     proportion. What lands is exactly what lifted, id for id.
//   • One lift at a time each way per site (the pad takes one ship —
//     PENCIL). The lift's clock is SITE_DROP_TRAVEL_MS — five
//     minutes flat, mirroring Hans's ruled cross-world raid clock
//     (PENCIL for the home-to-site hop, named for his grade).
//   • Landings are lazy and exact: settleSiteGarrison moves a lift
//     whose clock has run into its destination, whole, at the first
//     touch after arrivesAt — the same settle seam every site verb
//     already runs. Conservation is the law: heads across home +
//     inbound + garrison + outbound never change in a move.
//   • A garrison standing on a section HOLDS it (sectionHeldBy) —
//     the guns' ground stays the colony's while troops stand there.
//
// The drop is ordered from the site bench (the commander stands at
// the pickup point and calls the ship down); the ship lifts from the
// home roster the moment the order lands.
// ============================================================================

import type { GameState } from "./types";
import { cohortCount, cohortType, emptyTroopHome, type TroopCohort, type TroopType } from "./war/troops";
import { ensureSiteWorks, siteWorksOf, type SiteWorks } from "./site-works";

/** The home-to-site hop, in ms. PENCIL: five minutes flat — the
 *  ruled cross-world raid clock, read onto a same-world lift. */
export const SITE_DROP_TRAVEL_MS = 5 * 60_000;

export type DropResult = { ok: true } | { ok: false; error: string };

export function homeRoster(state: GameState): TroopCohort[] {
  if (!state.troops) state.troops = { home: emptyTroopHome(Date.now()), bands: [], history: [] };
  if (!state.troops.home) state.troops.home = emptyTroopHome(Date.now());
  if (!Array.isArray(state.troops.home.roster?.cohorts)) {
    state.troops.home.roster = { cohorts: [], committedWeight: 0, seq: 0 };
  }
  return state.troops.home.roster.cohorts;
}

export function countsByType(cohorts: readonly TroopCohort[]): Partial<Record<TroopType, number>> {
  const out: Partial<Record<TroopType, number>> = {};
  // Kinds/counts through the shared cohortType/cohortCount (FORMATION-
  // LOAD FIX, Nov 24 2026): one source with rosterByType — a scarred
  // record can no longer throw here or vanish its kind from the
  // dropship pickers.
  for (const c of cohorts ?? []) {
    const kind = cohortType(c);
    if (kind) out[kind] = (out[kind] ?? 0) + cohortCount(c);
  }
  return out;
}

export function totalHeads(cohorts: readonly TroopCohort[]): number {
  return (cohorts ?? []).reduce((n, c) => n + cohortCount(c), 0);
}

/**
 * Draw `want` heads of `type` out of a cohort list, newest cohorts
 * first (the roster's standing order — the freshest muster lifts
 * first, the veterans stay). Mutates the source list; returns the
 * lifted cohorts (whole cohorts keep their ids; a split part takes
 * a lift-stamped id and its proportional wounded).
 */
export function drawCohorts(source: TroopCohort[], type: TroopType, want: number, stamp: number): TroopCohort[] {
  const lifted: TroopCohort[] = [];
  let need = want;
  for (let i = source.length - 1; i >= 0 && need > 0; i--) {
    const c = source[i];
    if (c.type !== type || c.count <= 0) continue;
    if (c.count <= need) {
      lifted.push(c);
      source.splice(i, 1);
      need -= c.count;
    } else {
      const wounded = c.wounded ?? 0;
      const movedWounded = Math.floor((wounded * need) / c.count);
      lifted.push({
        ...c,
        id: `${c.id}~lift${stamp}`,
        count: need,
        wounded: movedWounded,
      });
      c.count -= need;
      if (c.wounded !== undefined) c.wounded = wounded - movedWounded;
      need = 0;
    }
  }
  return lifted;
}

function validateAsk(
  available: Partial<Record<TroopType, number>>,
  ask: Partial<Record<TroopType, number>>,
  where: string,
): string | null {
  let any = false;
  for (const [type, n] of Object.entries(ask)) {
    if (!n || n <= 0) continue;
    any = true;
    const have = available[type as TroopType] ?? 0;
    if (n > have) {
      return `Not enough ${type} ${where} — NEED ${n}, HAVE ${have}, SHORT ${n - have}.`;
    }
  }
  return any ? null : "Name at least one troop to move — an empty ship flies for nobody.";
}

/** ORDER A DROP: the named troops lift from the home roster now and
 *  land on the site at the pickup point one hop later. */
export function dropTroopsToSite(
  state: GameState,
  zoneId: string,
  ask: Partial<Record<TroopType, number>>,
  now: number,
): DropResult {
  const works = siteWorksOf(state, zoneId);
  if (!works) return { ok: false, error: "No works stand on that site yet — walk it first, then call the ship." };
  const g = works.garrison;
  if (g.inbound) return { ok: false, error: "A drop is already inbound to this site — the pad takes one ship at a time." };
  const home = homeRoster(state);
  const err = validateAsk(countsByType(home), ask, "at home");
  if (err) return { ok: false, error: err };
  const cohorts: TroopCohort[] = [];
  for (const [type, n] of Object.entries(ask)) {
    if (!n || n <= 0) continue;
    cohorts.push(...drawCohorts(home, type as TroopType, n, now));
  }
  g.inbound = { cohorts, departedAt: now, arrivesAt: now + SITE_DROP_TRAVEL_MS };
  return { ok: true };
}

/** RECALL: the named garrison troops lift for home; they rejoin the
 *  home roster when the hop lands. */
export function recallTroopsFromSite(
  state: GameState,
  zoneId: string,
  ask: Partial<Record<TroopType, number>>,
  now: number,
): DropResult {
  const works = siteWorksOf(state, zoneId);
  if (!works) return { ok: false, error: "No works stand on that site." };
  const g = works.garrison;
  if (g.outbound) return { ok: false, error: "A lift home is already flying from this site — one ship at a time." };
  const err = validateAsk(countsByType(g.troops), ask, "in the garrison");
  if (err) return { ok: false, error: err };
  const cohorts: TroopCohort[] = [];
  for (const [type, n] of Object.entries(ask)) {
    if (!n || n <= 0) continue;
    cohorts.push(...drawCohorts(g.troops, type as TroopType, n, now));
  }
  g.outbound = { cohorts, departedAt: now, arrivesAt: now + SITE_DROP_TRAVEL_MS };
  return { ok: true };
}

export interface GarrisonLandings {
  /** Heads that landed ON the site from an inbound drop. */
  landedAtSite: number;
  /** Heads that landed back HOME from a recall. */
  landedAtHome: number;
}

/** THE SETTLE: land any lift whose clock has run. Called by the api
 *  settle seam on every site touch, so a landing is never stranded
 *  waiting for a particular verb. */
export function settleSiteGarrison(state: GameState, zoneId: string, now: number): GarrisonLandings {
  const out: GarrisonLandings = { landedAtSite: 0, landedAtHome: 0 };
  const works = siteWorksOf(state, zoneId);
  if (!works) return out;
  const g = works.garrison;
  if (g.inbound && g.inbound.arrivesAt <= now) {
    out.landedAtSite = totalHeads(g.inbound.cohorts);
    g.troops.push(...g.inbound.cohorts);
    g.inbound = null;
  }
  if (g.outbound && g.outbound.arrivesAt <= now) {
    out.landedAtHome = totalHeads(g.outbound.cohorts);
    homeRoster(state).push(...g.outbound.cohorts);
    g.outbound = null;
  }
  return out;
}

/** The garrison's standing strength on one site (heads). */
export function garrisonHeads(works: SiteWorks | undefined): number {
  return works ? totalHeads(works.garrison.troops) : 0;
}

export { ensureSiteWorks };
