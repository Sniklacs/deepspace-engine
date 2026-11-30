// NAV BADGES — the closed predicate list (game-ui-shell-spec §1.3/§5.4).
//
// A badge means "there is an action available here" — never a notification.
// Every predicate is a PURE function of state (no clock read, no randomness)
// except the live-fight count, which is inherently a state fact too (battles
// carry their own status). The list is closed: adding a badge means adding an
// entry here, and the harness asserts the purity of each one.
import type { GameState } from "./types";
import { engineHelpers } from "./client-utils";
import { raceFamilies, ARMORY_FAMILY_TECH } from "./armory";
import { allianceOf, memberRole } from "./war/alliances";
import type { Tab } from "./nav-slots";
import { isActComplete, type TutProgress } from "./tutorial/framework";
import { BATTLE_ACT } from "./tutorial/acts";
import { waitingRewardCount } from "./rewards";

export interface NavBadge {
  /** a real count (teams away, fights live) — never a decoration */
  count?: number;
  /** "there is an action available here" */
  lit?: boolean;
  live?: boolean;
  /** what awaits — used as the slot's accessible name */
  label?: string;
}

/** Devotion has something to bank (the Cradle's only daily action). */
export function devotionReady(state: GameState): boolean {
  const list = state.daily?.list ?? [];
  const completed = state.daily?.completed ?? [];
  const claimed = state.daily?.claimed ?? [];
  if (list.length === 0) return false;
  const pending = completed.filter((id) => !claimed.includes(id));
  const allDone = completed.length >= list.length;
  return pending.length > 0 || (allDone && !state.daily?.bonusClaimed);
}

/** Teams currently in the field. */
export function teamsAway(state: GameState): number {
  return state.expeditions.filter((e) => e.status === "out").length;
}

/** A recovered AI can be deployed (any domain affordable — §11.1 source). */
export function recoveryReady(state: GameState): boolean {
  return (["weaponry", "agriculture", "economy", "industry", "logistics"] as const).some(
    (d) => engineHelpers.domainAffordable(state, d),
  );
}

/** A war family can be forged or upgraded (§11.1 source). */
export function forgeReady(state: GameState): boolean {
  if (!state.race) return false;
  if (!engineHelpers.hasTech(state, "armory_hub")) return false;
  if (!raceFamilies(state.race).length) return false;
  return raceFamilies(state.race).some((f) => {
    const techId = ARMORY_FAMILY_TECH[f.id];
    if (!techId || !engineHelpers.hasTech(state, techId)) return false;
    if (state.armoryBuilds?.[f.id]) return false;
    return engineHelpers.armoryFamilyAffordable(state, f.id);
  });
}

/** Muster queues currently running at the barracks. */
export function mustersRunning(state: GameState): number {
  return state.troops?.home.musterQueue.length ?? 0;
}

/** Applications waiting on your officers' answer (officer+ only). */
export function allianceApplicationsPending(state: GameState): number {
  const me = state.gameId;
  if (!me) return 0;
  const a = allianceOf(state, me);
  if (!a) return 0;
  const role = memberRole(a, me);
  if (role !== "leader" && role !== "officer") return 0;
  return a.applications.length;
}

/** Fights running on your fronts. */
export function liveFights(state: GameState): number {
  return (state.battles ?? []).filter((b) => b.status === "active").length;
}

/** The war posture: the Fall's height, a live fight, or a public war phase. */
export function atWar(state: GameState, tab: Tab): boolean {
  return state.prologue?.stage === "height" || liveFights(state) > 0 || tab === "battles";
}

/**
 * THE DOOR (door spec D4): should the Battles slot render at all? It is
 * the war slot — shown while the war is on (the badge above) — and, for a
 * player who has not finished the guided battle act yet, it is also the
 * door to the "🎓 New to command?" offer on the Battles tab itself: the
 * flagship offer must be visible to the people it is for. Once the act is
 * complete the slot returns to the plain war rule. Pure, like every
 * predicate in this file — the caller hands in the tutorial progress.
 */
export function battlesSlotVisible(badges: Record<string, NavBadge>, progress: TutProgress): boolean {
  return !!badges.battles || !isActComplete(progress, BATTLE_ACT);
}

export function navBadges(state: GameState, tab: Tab): Record<string, NavBadge> {
  const out: Record<string, NavBadge> = {};
  if (devotionReady(state)) out.colony = { lit: true, label: "Cradle — Devotion awaits" };
  const away = teamsAway(state);
  if (away > 0) out.expeditions = { count: away, label: `Explorations — ${away} teams away` };
  if (recoveryReady(state)) out.lab = { lit: true, label: "Lab — a recovery can be deployed" };
  if (forgeReady(state)) out.armory = { lit: true, label: "Armory — a family can be forged" };
  const mustering = mustersRunning(state);
  if (mustering > 0) out.troops = { count: mustering, label: `Barracks — ${mustering} muster${mustering === 1 ? "" : "s"} training` };
  const apps = allianceApplicationsPending(state);
  if (apps > 0) out.alliance = { count: apps, label: `Alliance — ${apps} application${apps === 1 ? "" : "s"} awaiting review` };
  const live = liveFights(state);
  if (atWar(state, tab)) out.battles = { live: live > 0, count: live, label: live > 0 ? `Battles — ${live} fights live` : "Battles — the front" };
  // REWARD PRESENCE (owner, Nov 14 2026): rewards waiting at the
  // Trading Post light its door with the waiting count — the visual
  // half of the announcement (the ding is the other half; each
  // channel complete alone). The claim action lives at the Post and
  // nowhere else, so the badge is an action flag like every other.
  const waiting = waitingRewardCount(state);
  if (waiting > 0) out.market = { lit: true, count: waiting, label: `Trading Post — ${waiting} reward${waiting === 1 ? "" : "s"} waiting to claim` };
  return out;
}
