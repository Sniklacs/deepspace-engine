// REPORT EVENTS — the client-side "something came home" signal (owner 2026-09-13).
//
// Drives the header Reports bell: it must blink ONLY on REAL state transitions
// (an item that was in-flight and is now done), never a fake loop or countdown.
// This pure module diffs two consecutive server states and returns the events
// that RESOLVED between them:
//   • expedition  "out"          → no longer "out"   (the server removes a
//                                 resolved run from state.expeditions)
//   • study       "studying"     → "complete"/gone
//   • research    "researching"  → "complete"/gone
//   • armory build present       → absent (the build record is consumed only
//                                 on completion; nothing else deletes it)
//   • battle      "active"       → resolved
// COMPLETION SWEEP (owner 2026-10-24 — "we need freaking notifications — BAD.
// We need ding ding ding ding ding"): every other asynchronous completion the
// engine resolves lazily in advance() joins the same diff, so NOTHING lands
// in silence anymore:
//   • building tier rise        builds record consumed, tier stands higher
//   • program deploy            programDeploy present → null, level landed
//   • sanctuary heal            healedTotal climbs (the house's own tally)
//   • sanctuary research        researchJob present → null
//   • muster                    a home muster-queue order is gone (it landed)
//   • ship ready                a ship appears in a yard (personal/alliance)
//   • probe returned            an inflight probe is gone (its reading waits)
//   • hero earned               earnedHeroes grows (a deed latched)
//   • forge transit             a forge item leaves "transit" (it arrived)
//   • devotion ready            the Cradle badge predicate flips on
//   • mail arrived              new unread mail (kind only — its flag is the
//                                 mailbox badge; it never enters this list)
// Text is built from the same state fields the engine uses, so a report reads
// consistently with the Chronicle without duplicating server-side phrasing.
// The announcement (sound) decision for a batch of these events lives in
// game/announce.ts; this module only names what happened.
import type { GameState } from "./types";
import { getZone, zoneName, DOMAIN_BY_ID } from "./zones";
import { TECH_TREE, ARMORY_TREE, REVELATION_TREE, techText, leaderName } from "./research";
import { familyFor, familyText } from "./armory";
import { BUILDING_NAMES, COLONY_BUILDINGS, tierRecord, type BuildingId } from "./building-tiers";
import { sanctuaryRecord, SANCTUARY_LINES } from "./war/sanctuary";
import { allianceOf } from "./war/alliances";
import { HERO_DEFS, heroText } from "./heroes-data";
import { devotionReady } from "./nav-badges";

import { FIRSTS, firstPaid } from "./firsts";

export type ReportKind =
  | "first"
  | "expedition"
  | "study"
  | "research"
  | "armory"
  | "battle"
  | "tier"
  | "deploy"
  | "sanctuary-heal"
  | "sanctuary-research"
  | "muster"
  | "ship"
  | "probe"
  | "hero"
  | "forge-transit"
  | "devotion"
  | "mail";

export interface ReportEvent {
  text: string;
  kind: ReportKind;
  /** false = the event's flag lives on its own surface (mail → the mailbox
   *  badge) and it must NOT be listed in the Reports sheet. Default true. */
  inReports?: boolean;
}

/** Resolve a research/armory/revelation job id to display text. */
function techNameFor(id: string): { icon: string; name: string } {
  const t = TECH_TREE.find((x) => x.id === id);
  if (t) return { icon: t.icon, name: t.name };
  const a = ARMORY_TREE.find((x) => x.id === id);
  if (a) return { icon: a.icon, name: a.name };
  const r = REVELATION_TREE.find((x) => x.id === id);
  if (r) return { icon: r.glyph, name: r.name };
  return { icon: "", name: id };
}

/** The per-family text builders. The English builder writes the literals;
 *  the T builder resolves every name through the catalogue helpers first.
 *  One diff core walks the families (below) so the gating can never drift
 *  between languages. */
interface ReportText {
  expedition(zone: string): string;
  study(kind: "ember" | "chipset"): string;
  research(icon: string, name: string, leader?: string): string;
  armory(family: string): string;
  battle(zone: string, outcome: "attacker_victory" | "defender_victory" | "standoff"): string;
  tier(hall: string, tier: number): string;
  deploy(domain: string, level: number): string;
  sanctuaryHealed(count: number): string;
  sanctuaryResearch(name: string, level: number): string;
  muster(count: number, type: string): string;
  shipReady(ship: string, alliance: boolean): string;
  probeReturned(): string;
  heroEarned(hero: string): string;
  forgeArrived(item: string): string;
  devotionReady(): string;
  firstPaid(name: string, embers: number): string;
}

/** The name resolvers that differ per builder (raw data names vs localized). */
interface ReportNames {
  zone(zoneId: string, label: string): string;
  techName(id: string): { icon: string; name: string };
  leaderName(leaderId: string, state: GameState): string | undefined;
  family(race: NonNullable<GameState["race"]>, fam: string): string;
  building(id: BuildingId): string;
  domain(id: string): string;
  sanctuaryLine(id: string): string;
  troopType(type: string): string;
  hero(id: string): string;
}

const englishNames: ReportNames = {
  zone(zoneId, label) {
    const z = getZone(zoneId);
    return z ? z.name : label || zoneId;
  },
  techName: techNameFor,
  leaderName(leaderId, state) {
    return state.leaders.find((l) => l.id === leaderId)?.name;
  },
  family(race, fam) {
    const f = familyFor(race, fam);
    return f ? f.name : fam;
  },
  building(id) {
    return BUILDING_NAMES[id] ?? id;
  },
  domain(id) {
    return DOMAIN_BY_ID[id as keyof typeof DOMAIN_BY_ID]?.name ?? id;
  },
  sanctuaryLine(id) {
    return SANCTUARY_LINES.find((l) => l.id === id)?.name ?? id;
  },
  troopType(type) {
    return type.charAt(0).toUpperCase() + type.slice(1);
  },
  hero(id) {
    return HERO_DEFS.find((h) => h.id === id)?.name ?? id;
  },
};

/** Events that RESOLVED between two consecutive states of the SAME game.
 *  Returns [] when nothing in-flight finished. Callers guard the gameId. */
function diffCore(prev: GameState, next: GameState, txt: ReportText, names: ReportNames): ReportEvent[] {
  const out: ReportEvent[] = [];

  // 1 · Expeditions — "out" that is no longer "out".
  for (const e of prev.expeditions) {
    if (e.status !== "out") continue;
    const nxt = next.expeditions.find((x) => x.id === e.id);
    if (!nxt || nxt.status !== "out") {
      out.push({ kind: "expedition", text: txt.expedition(names.zone(e.zoneId, e.label)) });
    }
  }

  // 2 · Studies — "studying" that is now complete/gone.
  for (const s of prev.studies) {
    if (s.status !== "studying") continue;
    const nxt = next.studies.find((x) => x.id === s.id);
    if (!nxt || nxt.status !== "studying") {
      out.push({ kind: "study", text: txt.study(s.kind) });
    }
  }

  // 3 · Research — "researching" that is now complete/gone.
  for (const j of prev.researchJobs) {
    if (j.status !== "researching") continue;
    const nxt = next.researchJobs.find((x) => x.id === j.id);
    if (!nxt || nxt.status !== "researching") {
      const { icon, name } = names.techName(j.techId);
      out.push({ kind: "research", text: txt.research(icon, name, names.leaderName(j.leaderId, next)) });
    }
  }

  // 4 · Armory builds — in-flight record consumed (only ever on completion).
  if (next.race) {
    for (const fam of Object.keys(prev.armoryBuilds)) {
      if (!next.armoryBuilds[fam]) {
        out.push({ kind: "armory", text: txt.armory(names.family(next.race, fam)) });
      }
    }
  }

  // 5 · Battles (V9, the real-time battle engine) — "active" in the previous
  //     state that is now resolved. The server flips status + appends the
  //     ledger report lazily in advance(); this diff rides the same 4 s poll.
  for (const b of prev.battles ?? []) {
    if (b.status !== "active") continue;
    const nxt = (next.battles ?? []).find((x) => x.id === b.id);
    if (!nxt || nxt.status === "resolved") {
      const outcome = nxt?.result?.outcome ?? b.result?.outcome ?? "standoff";
      out.push({ kind: "battle", text: txt.battle(b.zoneName || b.zoneId, outcome) });
    }
  }

  // 6 · Building tiers — a colony Hall stands higher than it did.
  {
    const before = tierRecord(prev);
    const after = tierRecord(next);
    for (const id of COLONY_BUILDINGS) {
      const was = before.tiers[id] ?? 1;
      const is = after.tiers[id] ?? 1;
      if (is > was) out.push({ kind: "tier", text: txt.tier(names.building(id), is) });
    }
  }

  // 7 · Program deploy — the in-flight deployment landed its level.
  if (prev.programDeploy && !next.programDeploy) {
    const d = prev.programDeploy.domain;
    out.push({ kind: "deploy", text: txt.deploy(names.domain(d), next.deployedDomains?.[d] ?? 0) });
  }

  // 8 · Sanctuary — patients healed (the house tally climbed) and the
  //     house's own study completing into its level.
  {
    const healedDelta = sanctuaryRecord(next).healedTotal - sanctuaryRecord(prev).healedTotal;
    if (healedDelta > 0) out.push({ kind: "sanctuary-heal", text: txt.sanctuaryHealed(healedDelta) });
    const job = sanctuaryRecord(prev).researchJob;
    if (job && !sanctuaryRecord(next).researchJob) {
      out.push({ kind: "sanctuary-research", text: txt.sanctuaryResearch(names.sanctuaryLine(job.lineId), job.toLevel) });
    }
  }

  // 9 · Musters — a home muster-queue order is gone: it landed in the garrison.
  {
    const nextIds = new Set((next.troops?.home.musterQueue ?? []).map((o) => o.id));
    for (const o of prev.troops?.home.musterQueue ?? []) {
      if (!nextIds.has(o.id)) out.push({ kind: "muster", text: txt.muster(o.count, names.troopType(o.type)) });
    }
  }

  // 10 · Ships — a hull appears in a yard that wasn't there before
  //      (personal scout yard, then the alliance factory).
  {
    const prevPersonal = new Set((prev.worldMap?.shipyard?.ships ?? []).map((s) => s.id));
    for (const s of next.worldMap?.shipyard?.ships ?? []) {
      if (!prevPersonal.has(s.id)) out.push({ kind: "ship", text: txt.shipReady(s.name, false) });
    }
    const me = next.gameId;
    const prevBand = me ? allianceOf(prev, me) : undefined;
    const nextBand = me ? allianceOf(next, me) : undefined;
    if (prevBand && nextBand) {
      const prevShips = new Set((prevBand.shipyard?.ships ?? []).map((s) => s.id));
      for (const s of nextBand.shipyard?.ships ?? []) {
        if (!prevShips.has(s.id)) out.push({ kind: "ship", text: txt.shipReady(s.name, true) });
      }
    }
  }

  // 11 · Scout probes — an inflight probe is gone: it came home, and its
  //      reading waits in the World page's intel.
  {
    const nextIds = new Set((next.worldMap?.inflight ?? []).map((p) => p.id));
    for (const p of prev.worldMap?.inflight ?? []) {
      if (!nextIds.has(p.id)) out.push({ kind: "probe", text: txt.probeReturned() });
    }
  }

  // 12 · Heroes earned — a deed latched and a hero stands claimable.
  {
    const prevEarned = new Set((prev.earnedHeroes ?? []).map((h) => h.id));
    for (const h of next.earnedHeroes ?? []) {
      if (!prevEarned.has(h.id)) out.push({ kind: "hero", text: txt.heroEarned(names.hero(h.id)) });
    }
  }

  // 13 · Forge transit — a piece that was on the road is in the racks.
  {
    const nextById = new Map((next.forgeItems ?? []).map((i) => [i.id, i]));
    for (const it of prev.forgeItems ?? []) {
      if (it.location !== "transit") continue;
      const nxt = nextById.get(it.id);
      if (nxt && nxt.location !== "transit") out.push({ kind: "forge-transit", text: txt.forgeArrived(it.name) });
    }
  }

  // 14 · Devotion — the day's list became bankable while the player watched
  //      something else (the Cradle badge lighting is the standing flag;
  //      this is its arrival announcement).
  if (!devotionReady(prev) && devotionReady(next)) {
    out.push({ kind: "devotion", text: txt.devotionReady() });
  }

  // 16 · FIRSTS — a jumpstart first paid between the two states (its
  //      stamp is new in `next`). The line names the deed and the
  //      Embers it paid; the amount rides the stamp, which records
  //      exactly what landed in the unclaimed balance.
  for (const def of FIRSTS) {
    if (!firstPaid(prev, def.id) && firstPaid(next, def.id)) {
      out.push({ kind: "first", text: txt.firstPaid(def.name, next.firstsPaid?.[def.id] ?? 0) });
    }
  }

  // 15 · Mail — new unread mail arrived. Kind only: the mailbox badge is
  //      its flag and the message itself is its text, so it never enters
  //      the Reports list (inReports false) — it only feeds the tick.
  {
    const prevIds = new Set((prev.mailbox ?? []).map((m) => m.id));
    const fresh = (next.mailbox ?? []).filter((m) => !prevIds.has(m.id) && !m.read);
    if (fresh.length > 0) out.push({ kind: "mail", text: "", inReports: false });
  }

  return out;
}

const englishText: ReportText = {
  expedition: (zone) => `Exploration of ${zone} returned — the salvage is in the Cradle's stores.`,
  study: (kind) => `A scientist finished studying ${kind === "ember" ? "an Ember" : "a Chipset"} — insight distilled.`,
  research: (icon, name, leader) => `${icon} ${name} — research complete${leader ? ` (${leader})` : ""}.`,
  armory: (family) => `🏛️ The Armory finished ${family}.`,
  battle: (zone, outcome) =>
    `⚔️ The battle at ${zone} is decided — ${outcome === "attacker_victory" ? "the attacker breaks the line" : outcome === "defender_victory" ? "the defender holds the ground" : "both sides break off"}.`,
  tier: (hall, tier) => `🏛️ The ${hall} rises — Tier ${tier} stands.`,
  deploy: (domain, level) => `${domain} — recovered AI deployed, Level ${level} stands.`,
  sanctuaryHealed: (count) => `🩺 The Sanctuary sends ${count} home healed.`,
  sanctuaryResearch: (name, level) => `🩺 Sanctuary study complete — ${name} Level ${level}.`,
  muster: (count, type) => `⚔️ Muster complete — ${count} ${type} joined the garrison.`,
  shipReady: (ship, alliance) => (alliance ? `🚀 ${ship} is ready at the alliance ship factory.` : `🚀 Your ${ship} is ready.`),
  probeReturned: () => `🛰️ A scout probe came home — its reading waits on the World page.`,
  heroEarned: (hero) => `🌟 ${hero} is earned — claim them in the Heroes Hall.`,
  forgeArrived: (item) => `📦 A supply run arrived — ${item} is back in the racks.`,
  devotionReady: () => `🙏 Devotion is ready to bank at the Cradle.`,
  firstPaid: (name, embers) => `✦ ${name} — +${embers} Embers.`,
};

/** Events that RESOLVED between two consecutive states of the SAME game
 *  (English literals — the source of truth per the DATA-file convention). */
export function diffResolvedEvents(prev: GameState, next: GameState): ReportEvent[] {
  return diffCore(prev, next, englishText, englishNames);
}

// ============================================================================
// i18n helpers — render-time views of the report-event texts (no logic
// changes). Keys live in cfg.reports.*; the English literals above stay the
// source of truth per the DATA-file convention.
// ============================================================================
import type { T } from "./i18n/types";

/** Translated twin of diffResolvedEvents: identical gating, every user-facing
 *  name resolved through the render helpers (zoneName/techText/leaderName/
 *  familyText) before it reaches the report helpers. */
export function diffResolvedEventsT(t: T, prev: GameState, next: GameState): ReportEvent[] {
  const names: ReportNames = {
    zone(zoneId, label) {
      const z = getZone(zoneId);
      return z ? zoneName(t, z) : label || zoneId;
    },
    techName(id) {
      const { icon, name } = techNameFor(id);
      return { icon, name: techText(t, id, "name", name) };
    },
    leaderName(leaderId, state) {
      const l = state.leaders.find((x) => x.id === leaderId);
      return l ? leaderName(t, l) : undefined;
    },
    family(race, fam) {
      const f = familyFor(race, fam);
      return f ? familyText(t, race, f, "name", f.name) : fam;
    },
    building(id) {
      return t(`tiers.name.${id}`, BUILDING_NAMES[id] ?? id);
    },
    domain(id) {
      return t(`domain.${id}.name`, englishNames.domain(id));
    },
    sanctuaryLine(id) {
      return t(`sanctuary.line.${id}`, englishNames.sanctuaryLine(id));
    },
    troopType(type) {
      return t(`comms.kind.${type}`, englishNames.troopType(type));
    },
    hero(id) {
      const def = HERO_DEFS.find((h) => h.id === id);
      return def ? heroText(t, def, "name", def.name) : id;
    },
  };
  const txt: ReportText = {
    expedition: (zone) => t("cfg.reports.expeditionReturned", englishText.expedition(zone), { zone }),
    study: (kind) =>
      kind === "ember"
        ? t("cfg.reports.studyEmber", englishText.study(kind))
        : t("cfg.reports.studyChipset", englishText.study(kind)),
    research: (icon, name, leader) =>
      leader
        ? t("cfg.reports.researchCompleteLeader", englishText.research(icon, name, leader), { icon, name, leader })
        : t("cfg.reports.researchComplete", englishText.research(icon, name), { icon, name }),
    armory: (family) => t("cfg.reports.armoryComplete", englishText.armory(family), { family }),
    battle: (zone, outcome) => {
      const key =
        outcome === "attacker_victory" ? "cfg.reports.battleAttacker"
        : outcome === "defender_victory" ? "cfg.reports.battleDefender"
        : "cfg.reports.battleStandoff";
      return t(key, englishText.battle(zone, outcome), { zone });
    },
    tier: (hall, tier) => t("cfg.reports.tierRise", englishText.tier(hall, tier), { hall, tier }),
    deploy: (domain, level) => t("cfg.reports.deployComplete", englishText.deploy(domain, level), { domain, level }),
    sanctuaryHealed: (count) => t("cfg.reports.sanctuaryHealed", englishText.sanctuaryHealed(count), { count }),
    sanctuaryResearch: (name, level) => t("cfg.reports.sanctuaryResearch", englishText.sanctuaryResearch(name, level), { name, level }),
    muster: (count, type) => t("cfg.reports.musterComplete", englishText.muster(count, type), { count, type }),
    shipReady: (ship, alliance) =>
      alliance
        ? t("cfg.reports.shipReadyAlliance", englishText.shipReady(ship, true), { ship })
        : t("cfg.reports.shipReadyYours", englishText.shipReady(ship, false), { ship }),
    probeReturned: () => t("cfg.reports.probeReturned", englishText.probeReturned()),
    heroEarned: (hero) => t("cfg.reports.heroEarned", englishText.heroEarned(hero), { hero }),
    forgeArrived: (item) => t("cfg.reports.forgeArrived", englishText.forgeArrived(item), { item }),
    devotionReady: () => t("cfg.reports.devotionReady", englishText.devotionReady()),
    firstPaid: (name, embers) => {
      const def = FIRSTS.find((f) => f.name === name);
      const localized = def ? t(`first.name.${def.id}`, def.name) : name;
      return t("first.paidLine", englishText.firstPaid(name, embers), { name: localized, embers });
    },
  };
  return diffCore(prev, next, txt, names);
}
