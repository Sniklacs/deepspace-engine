// officer-director.ts — THE HELM OFFICER'S JUDGMENT (owner,
// Nov 22 2026).
//
// Hans: "He has his opinions — he knows what I should be doing
// first to keep going forward. I don't want people getting
// overwhelmed with what they do next." And: his suggestions are
// PATHS, not tips — "You have X — you can do Y — it makes Z
// easier — or if you want to get into those, you need to research
// this — so that way — and here's the best path."
//
// Two pure readers over the colony's REAL state:
//
//  officerSuggestion(state) — the FIRST next step, one at a time.
//  Grounded in what the player actually holds (codices, packs,
//  pools, formations), routed through the real prerequisite graph
//  (officer-course.ts): when the goal sits behind a gate, the
//  suggestion names the gate and its GO door walks to the
//  prerequisite, not the locked door. A suggestion whose path is
//  wrong — a skipped gate, a resource he doesn't have — is a
//  defect of this build, so every rule below reads the same state
//  the surface itself reads.
//
//  completionReports(prev, next) — what finished between two state
//  reads, phrased as the officer's spoken lines: research done,
//  study done, a build landed, a tier rose, an expedition home, a
//  carrier arrived. Spoken in the generic voice (voice-chat/
//  officer.ts), never as pop-up cards.
//
// Both return i18n keys + params; the English line rides along as
// the fallback so no surface ever renders a raw key.

import { watchRaidTruth } from "./adjutant-watch";
import { courseLedger, researchChainTo, techCodicesCost, techDisplayName } from "./officer-course";
import {
  ARMORY_TREE,
  DEFENSE_SYSTEMS_TREE,
  EXTRACTION_TREE,
  GRAVIMETRIC_TREE,
  MUSTER_TIER_TREE,
  ORBITAL_TREE,
  REVELATION_TREE,
  SPACE_TRAINING_TREE,
  SPY_TREE,
  TECH_TREE,
} from "./research";
import { EXTRACTOR_PACK_KIND, EXTRACTOR_PACK_SPEC, TURRET_PACK_KINDS, defenseSystemsLevelOf, packCount, packLedger, turretPackSpec, turretPackStateOf } from "./turret-packs";
import { turretKindUnlocked } from "./defense-systems";
import { BOARD_SEED } from "./market";
import { extractorPackLedger, extractorPacksHeld } from "./extractor-pack";
import { BUILDING_NAMES } from "./building-tiers";
import type { BuildingId } from "./building-tiers";
import type { GameState } from "./types";

export interface OfficerSuggestion {
  /** Stable identity: wave-off and re-speak dedupe key on this. */
  key: string;
  lineKey: string;
  line: string;
  params?: Record<string, string | number>;
  /** The path behind the step — his reasoning, shown when asked
   *  (the suggestion line's "why" door), never dumped unasked. */
  why?: string;
  /** The GO door's destination: the CURRENT step's door — for a
   *  gated goal, the prerequisite's door, not the locked one. */
  goDest: string;
  /** When the suggestion is a research path, accepting it lays in
   *  this course goal (officer-course). Absent = no course to lay. */
  courseGoalTechId?: string;
}

/** The head of a chain the colony can actually start: affordable,
 *  bench-wise — codices are the research gate the engine enforces. */
function chainHead(chain: string[]): string | null {
  return chain[0] ?? null;
}

/** Best research goal, by the game's own shape (a pencil order,
 *  Hans's strike): finish a line already started before opening a
 *  new one; the Armory hub before its forges matter; Gravimetrics I
 *  early because the sector scan is the road to the belts. */
function bestResearchGoal(state: GameState): string | null {
  const done = new Set(state.techsResearched);
  // 1) Continue the domain line with the most progress.
  let bestDomain: { goal: string; progress: number } | null = null;
  for (const domain of ["weaponry", "agriculture", "economy", "industry", "logistics"] as const) {
    const line = TECH_TREE.filter((t) => t.domain === domain).sort((a, b) => a.index - b.index);
    const progress = line.filter((t) => done.has(t.id)).length;
    if (progress > 0 && progress < line.length) {
      const goal = line[line.length - 1].id;
      if (!bestDomain || progress > bestDomain.progress) bestDomain = { goal, progress };
    }
  }
  if (bestDomain) return bestDomain.goal;
  // 2) The Armory hub.
  if (!done.has("armory_hub")) return "armory_hub";
  // 3) Gravimetrics I — the scan opens.
  if (!done.has("gravimetric_1")) return "gravimetric_1";
  // 4) The first untouched domain line's end.
  for (const domain of ["weaponry", "agriculture", "economy", "industry", "logistics"] as const) {
    const line = TECH_TREE.filter((t) => t.domain === domain).sort((a, b) => a.index - b.index);
    if (line.length && !done.has(line[0].id)) return line[line.length - 1].id;
  }
  // 5) An Armory family unlock.
  const family = ARMORY_TREE.find((t) => t.id !== "armory_hub" && !done.has(t.id));
  return family?.id ?? null;
}

export function officerSuggestion(state: GameState): OfficerSuggestion | null {
  if (!state.race) return null;

  // 1) A laid-in course outranks fresh advice — it is the player's
  //    own picked path. Running: he works quietly (no suggestion).
  //    Stalled: he says why, once, with the course window as the GO.
  const course = state.officerCourse;
  if (course && course.steps.length > 0) {
    const ledger = courseLedger(state);
    const allDone = ledger.every((s) => s.status === "done");
    if (allDone) return null;
    const running = ledger.some((s) => s.status === "running");
    if (!running && course.waitingReason) {
      return {
        key: `course-stalled:${course.goalTechId}:${course.waitingReason}`,
        lineKey: "officer.suggest.courseStalled",
        line: `The course waits — ${course.waitingReason}`,
        params: { reason: course.waitingReason, goal: techDisplayName(course.goalTechId) },
        goDest: "course",
      };
    }
    return null;
  }

  // 2) Research: the bench idle is the colony standing still. The
  //    suggestion is the PATH: have → head step → goal.
  const researching = state.researchJobs.some((j) => !!j && typeof j === "object" && j.status === "researching");
  if (!researching) {
    const goal = bestResearchGoal(state);
    if (goal) {
      const chain = researchChainTo(state, goal);
      const head = chainHead(chain);
      if (head) {
        const headName = techDisplayName(head);
        const goalName = techDisplayName(goal);
        const cost = techCodicesCost(head);
        const why = chain.map(techDisplayName).join(" → ");
        if (cost !== null && state.codices < cost) {
          return {
            key: `research-gated:${head}`,
            lineKey: "officer.suggest.researchGated",
            line: `${headName} needs ${cost} codices — you hold ${state.codices}. Deeds and clean recoveries earn them.`,
            params: { tech: headName, cost, have: state.codices },
            why,
            goDest: "lab",
          };
        }
        return {
          key: `research:${head}:${goal}`,
          lineKey: "officer.suggest.research",
          line:
            head === goal
              ? `You hold ${state.codices} codices. Research ${headName} next — ${goalName} keeps the colony moving.`
              : `You hold ${state.codices} codices. Research ${headName} — it opens the road to ${goalName}.`,
          params: { have: state.codices, tech: headName, goal: goalName },
          why,
          goDest: "lab",
          courseGoalTechId: goal,
        };
      }
    }
  }

  // 3) A raid half-formed stands still: walk its own steps, in the
  //    watch's proven order (target → ships → troops → launch).
  const raid = watchRaidTruth(state);
  if (raid?.preparing) {
    if (!raid.targetSet) {
      return {
        key: "raid:target",
        lineKey: "officer.suggest.raidTarget",
        line: "Your raid has no target yet. Pick one on the globe.",
        goDest: "world",
      };
    }
    if (raid.shipsAssigned <= 0) {
      return {
        key: "raid:ships",
        lineKey: "officer.suggest.raidShips",
        line: "Your raid has a target but no ships. Assign ships at the raid desk.",
        goDest: "world",
      };
    }
    if (raid.troopsLoaded <= 0) {
      return {
        key: "raid:troops",
        lineKey: "officer.suggest.raidTroops",
        line: "Your raid has ships but no troops aboard. Load troops before she flies.",
        goDest: "world",
      };
    }
    return {
      key: "raid:launch",
      lineKey: "officer.suggest.raidLaunch",
      line: "Your raid is loaded and ready. Launch when you are.",
      goDest: "world",
    };
  }

  // 4) Extractor work: a pack in hand and a site unworked — or no
  //    pack, and the bench can build one from what he holds.
  const packsHeld = extractorPacksHeld(state);
  const extractorLedger = extractorPackLedger(state.resources);
  const extractorCanBuild =
    extractorLedger.left.supplies >= 0 && extractorLedger.left.warplate >= 0 && extractorLedger.left.plasma >= 0;
  const works = Object.values(state.siteWorks ?? {});
  const unworkedSite = works.some((w) => (w.extractors?.length ?? 0) === 0);
  if (packsHeld > 0 && (works.length === 0 || unworkedSite)) {
    return {
      key: "extractor:plant",
      lineKey: "officer.suggest.extractorPlant",
      line: "You hold an extractor pack. Plant it on a site — it works while you are away.",
      goDest: "expeditions",
    };
  }
  // 5) Goods waiting in a site pool: haul them home.
  const poolWaiting = works.some((w) =>
    Object.values(w.pool?.balances ?? {}).some((n) => (n ?? 0) > 0),
  );
  if (poolWaiting) {
    return {
      key: "extractor:haul",
      lineKey: "officer.suggest.extractorHaul",
      line: "Your extractors have goods waiting at a site. Haul them home.",
      goDest: "expeditions",
    };
  }
  // 6) THE BENCH (Hans, Nov 22 ~11:45): an idle system is a
  //    suggestion waiting — if you're not building something, he
  //    suggests a build. The bench is idle when no pack is on the
  //    slots and no family forge build stands.
  const packState = turretPackStateOf(state);
  const benchIdle =
    packState.building.length === 0 && !Object.values(state.armoryBuilds ?? {}).some(Boolean);
  if (benchIdle && packsHeld === 0) {
    if (extractorCanBuild && works.length > 0) {
      return {
        key: "extractor:build",
        lineKey: "officer.suggest.extractorBuild",
        line: "You hold what an extractor pack costs. Build one — a planted pack earns while you sleep.",
        goDest: "production",
      };
    }
    if (!extractorCanBuild) {
      // MATERIALS SHORT: name the ledger — NEED / HAVE / SHORT —
      // then weigh the two roads to the missing material. The Post
      // sells every pack material for embers off the House Shelf:
      // when his embers cover the shelf price of the shortfall,
      // buying is the better road NOW and he says why in one line.
      // Otherwise the road is the ground that yields it.
      const shortMat = (["supplies", "warplate", "plasma"] as const).find(
        (r) => extractorLedger.left[r] < 0,
      );
      if (shortMat) {
        const need = extractorLedger.cost[shortMat];
        const have = Math.floor(extractorLedger.hold[shortMat]);
        const short = Math.ceil(need - extractorLedger.hold[shortMat]);
        const shelf = BOARD_SEED.find((e) => e.kind === shortMat);
        const shelfPrice = shelf ? Math.ceil((shelf.priceEmbers / shelf.amount) * short) : null;
        const embers = Math.floor(state.resources.embers ?? 0);
        if (shelfPrice !== null && embers >= shelfPrice) {
          return {
            key: `short:buy:${shortMat}`,
            lineKey: "officer.suggest.shortBuy",
            line: `Extractor Pack — NEED ${need} ${shortMat}, HAVE ${have}, SHORT ${short}. The Post sells ${shortMat} at about ${shelfPrice} embers and you hold ${embers} — buying beats digging this time.`,
            params: { need, mat: shortMat, have, short, price: shelfPrice, embers },
            goDest: "market",
          };
        }
        const gather = {
          supplies: {
            key: "officer.suggest.shortSupplies",
            line: `Extractor Pack — NEED ${need} supplies, HAVE ${have}, SHORT ${short}. Site runs pay supplies scrap on every trip.`,
          },
          warplate: {
            key: "officer.suggest.shortWarplate",
            line: `Extractor Pack — NEED ${need} warplate, HAVE ${have}, SHORT ${short}. Warplate comes off the deep forge sites.`,
          },
          plasma: {
            key: "officer.suggest.shortPlasma",
            line: `Extractor Pack — NEED ${need} plasma, HAVE ${have}, SHORT ${short}. Plasma rides the deep chipset sites.`,
          },
        }[shortMat];
        return {
          key: `short:gather:${shortMat}`,
          lineKey: gather.key,
          line: gather.line,
          params: { need, have, short },
          goDest: "expeditions",
        };
      }
    }
  }
  if (benchIdle) {
    // A turret pack the colony may field, can afford, and holds
    // none of: the bench builds her while the player does anything
    // else. First rung of the ladder he qualifies for — the
    // ladder's own order, cheapest first.
    const level = defenseSystemsLevelOf(state);
    for (const kind of TURRET_PACK_KINDS) {
      const spec = turretPackSpec(kind);
      if (!spec || !turretKindUnlocked(kind, level)) continue;
      if (packCount(packState, kind) > 0) continue;
      if (packState.fielded.some((f) => f.kind === kind)) continue;
      const ledger = packLedger(state.resources, kind);
      if (!ledger || ledger.left.supplies < 0 || ledger.left.warplate < 0 || ledger.left.plasma < 0) continue;
      return {
        key: `pack:build:${kind}`,
        lineKey: "officer.suggest.packBuild",
        line: `The bench stands idle. Build a ${spec.name} pack — she fields where you stand her.`,
        params: { name: spec.name },
        goDest: "production",
      };
    }
  }

  // 7) Salvage riding in the hold: it earns nothing until it is home.
  if ((state.salvage?.hold?.length ?? 0) > 0) {
    return {
      key: "salvage:unload",
      lineKey: "officer.suggest.salvageUnload",
      line: "Salvage rides in the ship's hold. Unload it at base — the locker is where it fits from.",
      goDest: "ship-loadout",
    };
  }

  return null;
}

// ---- the fade: what the colony's state proves the player did solo ----

/** Every tech id the Lab's benches can earn — the union of the
 *  research trees. A researched id in this set is bench work done;
 *  ids outside it (founding and tier grants) prove nothing about
 *  the player's own hand. */
const RESEARCH_TECH_IDS: ReadonlySet<string> = (() => {
  const trees: ReadonlyArray<ReadonlyArray<{ id: string }>> = [
    TECH_TREE,
    ARMORY_TREE,
    MUSTER_TIER_TREE,
    DEFENSE_SYSTEMS_TREE,
    EXTRACTION_TREE,
    SPY_TREE,
    SPACE_TRAINING_TREE,
    ORBITAL_TREE,
    GRAVIMETRIC_TREE,
    REVELATION_TREE,
  ];
  const ids = new Set<string>();
  for (const tree of trees) for (const t of tree) ids.add(t.id);
  return ids;
})();

/** THE ARC (Hans, Nov 22 ~11:43): by the hand → alongside → on your
 *  own. These are the destinations whose core verb the colony's REAL
 *  state already shows done — a bench tech landed or a study
 *  completed (the Lab), an expedition home or a site standing worked
 *  (Exploration), a pack on the bench / fielded / a forge build
 *  standing (Production). The host records each as solo-proven and
 *  the officer stops OFFERING to show those places — he still
 *  directs when asked, and an asked-for walk still runs. State
 *  cannot tell a course-driven landing from a solo one; the fade
 *  treats any landed completion as proven, because what retires is
 *  only the offer, never the help. */
export function provenDestinations(state: GameState): string[] {
  const proven: string[] = [];
  if (
    (state.techsResearched ?? []).some((id) => RESEARCH_TECH_IDS.has(id)) ||
    (state.studies ?? []).some((s) => !!s && typeof s === "object" && s.status === "complete")
  ) {
    proven.push("lab");
  }
  if (
    (state.expeditions ?? []).some((e) => !!e && typeof e === "object" && e.status === "complete") ||
    Object.keys(state.siteWorks ?? {}).length > 0
  ) {
    proven.push("expeditions");
  }
  const packState = turretPackStateOf(state);
  if (
    packState.building.length > 0 ||
    packState.fielded.length > 0 ||
    Object.values(state.armoryBuilds ?? {}).some(Boolean)
  ) {
    proven.push("production");
  }
  return proven;
}

/** Which destination a completion report proves, when it lands with
 *  no show-through running for that place (the report seam of the
 *  fade — a pack build landing is the one proof state alone cannot
 *  keep, since a landed pack can be spent the same hour). */
export function reportDestination(lineKey: string): string | null {
  if (
    lineKey === "officer.report.researchDone" ||
    lineKey === "officer.report.courseStep" ||
    lineKey === "officer.report.courseDone" ||
    lineKey === "officer.report.studyDoneEmber" ||
    lineKey === "officer.report.studyDoneChipset"
  ) {
    return "lab";
  }
  if (lineKey === "officer.report.buildDone") return "production";
  if (lineKey === "officer.report.expeditionHome") return "expeditions";
  return null;
}

// ---- completion reports ----

export interface OfficerReport {
  lineKey: string;
  line: string;
  params?: Record<string, string | number>;
}

/** What finished between two reads of the colony's state, as the
 *  officer's spoken lines. Pure: the host speaks each line once, in
 *  order, through the generic voice. */
export function completionReports(prev: GameState, next: GameState): OfficerReport[] {
  const reports: OfficerReport[] = [];

  // Research: a job that was researching now reads complete (or has
  // been pruned with the tech landed).
  const nextJobs = new Map(next.researchJobs.map((j) => [j.id, j]));
  for (const j of prev.researchJobs) {
    if (j.status !== "researching") continue;
    const after = nextJobs.get(j.id);
    const landed = after?.status === "complete" || (!after && next.techsResearched.includes(j.techId));
    if (!landed) continue;
    const name = techDisplayName(j.techId);
    const course = next.officerCourse;
    if (course && course.steps.includes(j.techId)) {
      const ledger = courseLedger(next);
      const nextStep = ledger.find((s) => s.status === "running" || s.status === "next");
      const goalName = techDisplayName(course.goalTechId);
      if (ledger.every((s) => s.status === "done")) {
        reports.push({
          lineKey: "officer.report.courseDone",
          line: `Research on ${name} is done. The course is complete — ${goalName} is yours.`,
          params: { name, goal: goalName },
        });
      } else if (nextStep) {
        const nextName = techDisplayName(nextStep.techId);
        reports.push({
          lineKey: "officer.report.courseStep",
          line: `Research on ${name} is done. ${nextName} is next — course: ${goalName}.`,
          params: { name, next: nextName, goal: goalName },
        });
      } else {
        reports.push({
          lineKey: "officer.report.researchDone",
          line: `Research complete: ${name}.`,
          params: { name },
        });
      }
    } else {
      reports.push({
        lineKey: "officer.report.researchDone",
        line: `Research complete: ${name}.`,
        params: { name },
      });
    }
  }

  // Study: a burn that was studying now reads complete.
  const nextStudies = new Map((next.studies ?? []).map((s) => [s.id, s]));
  for (const s of prev.studies ?? []) {
    if (s.status !== "studying") continue;
    const after = nextStudies.get(s.id);
    if (after?.status === "complete" || !after) {
      reports.push({
        lineKey: s.kind === "ember" ? "officer.report.studyDoneEmber" : "officer.report.studyDoneChipset",
        line: s.kind === "ember" ? "Study complete: embers distilled into insight." : "Study complete: a chipset's knowledge is ours.",
        params: { kind: s.kind },
      });
    }
  }

  // Pack builds: the held count of a kind rose.
  const prevPackState = turretPackStateOf(prev);
  const nextPackState = turretPackStateOf(next);
  for (const kind of [...TURRET_PACK_KINDS, EXTRACTOR_PACK_KIND]) {
    const before = packCount(prevPackState, kind);
    const afterN = packCount(nextPackState, kind);
    if (afterN > before) {
      const name =
        kind === EXTRACTOR_PACK_KIND ? EXTRACTOR_PACK_SPEC.name : (turretPackSpec(kind)?.name ?? kind);
      reports.push({
        lineKey: "officer.report.buildDone",
        line: `Build complete: ${name}.`,
        params: { name },
      });
    }
  }

  // Building tiers: a house rose.
  for (const [id, tier] of Object.entries(next.buildingTiers ?? {})) {
    const before = (prev.buildingTiers as Record<string, number> | undefined)?.[id] ?? 0;
    if ((tier ?? 0) > before) {
      const name = BUILDING_NAMES[id as BuildingId] ?? id;
      reports.push({
        lineKey: "officer.report.tierDone",
        line: `The ${name} rises — tier ${tier} stands.`,
        params: { name, tier: tier ?? 0 },
      });
    }
  }

  // Expeditions home.
  const nextExp = new Map((next.expeditions ?? []).map((e) => [e.id, e]));
  for (const e of prev.expeditions ?? []) {
    if (e.status !== "out") continue;
    const after = nextExp.get(e.id);
    if (after?.status === "complete" || !after) {
      reports.push({
        lineKey: "officer.report.expeditionHome",
        line: `Expedition home: ${e.label}.`,
        params: { name: e.label },
      });
    }
  }

  // Recovery transit landed (carrier home / tow settled).
  const prevTransit = prev.recovery?.transit ?? null;
  const nextTransit = next.recovery?.transit ?? null;
  if (prevTransit && !nextTransit) {
    reports.push({
      lineKey: prevTransit.kind === "tow" ? "officer.report.towArrived" : "officer.report.carrierArrived",
      line: prevTransit.kind === "tow" ? "The tow has settled her at the home park." : "The carrier has arrived.",
      params: { kind: prevTransit.kind },
    });
  }

  return reports;
}
