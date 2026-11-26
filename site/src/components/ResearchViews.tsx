// Research Tree + Leaders Roster views for the Lab tab (knowledge track).
// Leaders now carry the earned XP/leveling layer (V3): square-root curve, one
// attribute point per level, and the one-time Level-3 specialization choice —
// Scholar / Marshal / Quartermaster. All progression is earned through events, never
// purchasable. Mobile-first: modals use the `fixed inset-0 … flex items-start
// justify-center overflow-y-auto` pattern so nothing clips on short screens,
// and the Tooltip long-press/double-tap fix is untouched.
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { DOMAINS, domainText } from "../game/zones";
import { engineHelpers } from "../game/client-utils";
import { generateAtlas, nodeById } from "../game/map";
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import { coveredNodeIds, satelliteStage, satelliteIntelFor, satelliteIntelForStage, satelliteTechId, satelliteTechFor } from "../game/satellites";
import { SATELLITE_COLORS } from "../game/circuit-tokens";
import { useT } from "./i18n/I18n";
import { BTN_PRIMARY, BTN_RESEARCH, BTN_SECONDARY, BTN_CLOSE } from "./ui/button-classes";
import { ProgressBar, useSecondTick } from "./ProgressBar";
import { fmtDuration } from "../game/i18n/format";
import { Bdi } from "./ui/Bdi";
import { sound } from "../game/sound";
import { Tooltip } from "./Tooltip";
import { tipT, LAB_TIPS } from "../game/tooltips";
import type { GameState, Leader } from "../game/types";
import { TECH_TREE, SPECIALTY_LABEL, SPECIALTY_DOMAIN, DOMAIN_SPECIALTY, REVELATION_TREE, DEFENSE_SYSTEMS_TREE, defenseSystemsLevel, defenseKindsUnlockedAt, EXTRACTION_TREE, EXTRACTION_MAX_LEVEL, extractionLevel, SPY_TREE, HACKING_MAX_LEVEL, hackingLevel, SPACE_TRAINING_TREE, SPACE_TRAINING_WAKES_SEASON, spaceTrainingLevel, techText, specialtyLabel, leaderName, ORBITAL_TREE, ORBITAL_MAX_LEVEL, orbitalLevel, GRAVIMETRIC_TREE, GRAVIMETRIC_MAX_LEVEL, GRAVIMETRIC_WORMHOLE_LEVEL, gravimetricLevel, ARMORY_TREE, MUSTER_TIER_TREE, BUNKER_TREE, BUNKER_MAX_STEPS, bunkerStepsCompleted, sectionBunkerAllowanceFor } from "../game/research";
import { isQueueableResearch, researchQueueLedger } from "../game/queues";
import { techDisplayName } from "../game/officer-course";
import { SCAN_RANGE_TABLE } from "../game/ground/sector-scan";
import { hackingGainsAt } from "../game/hacking";
import { EXTRACTION_GAINS, extractorHopperUnits } from "../game/site-extractors";
import { ORBITAL_GAINS } from "../game/space-belts";
import { turretCapForLevel, turretKindsForLevel, DEFENSE_MAX_LEVEL } from "../game/defense-systems";
import { turretPackSpec } from "../game/turret-packs";
import { NowNextTable } from "./NowNext";
import type { NowNextRow } from "../game/now-next";
import { specText } from "../game/hero-xp";

// NO local duration formatter here (2026-09-27). This file used to carry a
// SECOND one — minutes-only, unkeyed — while `play.tsx` carried another, and
// under the re-time a research or deployment timer runs for hours to days: the
// old one rendered a week as `10080m 0s`. Both are now the ONE shared
// day-scale keyed formatter, `fmtDuration(t, ms)` in `game/i18n/format.ts`,
// rendered inside `<Bdi dir="ltr">` at every call site.

/* ---------------- research progress (owner 2026-10-16) ----------------
   THE DEAD-BUTTON BAR. Every research card in this file used to render its
   progress only when the job's Leader lookup ALSO succeeded — the progress
   block sat behind a three-way AND of in-progress, leader-found and job —
   so: start Agriculture, the leader record fails to resolve, and the node
   sits there looking dead while the job runs. The Scout Probe card was
   worse — it fell through to
   the "researched" management view entirely. Now a researching job ALWAYS
   renders this block; the leader line joins it only when a leader is
   found. The bar is h-2.5 (the old hairline h-1 barely read as alive) and
   carries percent + time remaining. The block keeps its OWN 1-second
   clock — the RaidAlarmOverlay / BattlesTab pattern — layered over the
   parent's `now`: it mounts only while its job is researching, so no
   interval ever runs when nothing is in progress. */
function ResearchProgress({ job, now, leaderLabel, barClass = "bg-purple-400" }: {
  job: GameState["researchJobs"][number]; now: number;
  leaderLabel?: ReactNode; barClass?: string;
}) {
  const t = useT();
  const liveNow = useSecondTick(now);
  const { pct, remainingMs } = engineHelpers.researchProgress(job, liveNow);
  return (
    <div data-testid="research-progress">
      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-gray-300">
        <span>{leaderLabel ?? t("rviews.researchingNow", "🔬 Researching…")}</span>
        <span className="flex items-center gap-1">
          <Bdi dir="ltr">{t("rviews.progressPct", "{pct}%", { pct })}</Bdi>
          <span aria-hidden="true">·</span>
          <Bdi dir="ltr">{fmtDuration(t, remainingMs)}</Bdi>
          {t("rviews.timeLeft", "left")}
        </span>
      </div>
      <div className="mt-1">
        <ProgressBar pct={pct} barClass={barClass} />
      </div>
    </div>
  );
}

/* A scout probe's flight bar (owner 2026-10-17): the in-flight row used to
   carry a bare countdown text and nothing filling. The probe record holds
   launchedAt + returnsAt, so the ONE research computation reads it as the
   job it is — same shared bar, percent + time left, own 1s tick (a flight
   is 30 s; the parent poll's 4 s beat would move in visible lurches). */
function ProbeProgress({ launchedAt, returnsAt, now }: { launchedAt: number; returnsAt: number; now: number }) {
  const t = useT();
  const liveNow = useSecondTick(now);
  const { pct, remainingMs } = engineHelpers.researchProgress(
    { startedAt: launchedAt, durationMs: Math.max(0, returnsAt - launchedAt) },
    liveNow,
  );
  return (
    <div data-testid="probe-progress" className="mt-1 flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <ProgressBar pct={pct} barClass="bg-cyan-400" />
      </div>
      <span className="shrink-0 text-[10px] text-gray-400">
        <Bdi dir="ltr">{t("rviews.progressPct", "{pct}%", { pct })}</Bdi>
        <span aria-hidden="true"> · </span>
        <Bdi dir="ltr">{fmtDuration(t, remainingMs)}</Bdi>
      </span>
    </div>
  );
}

/* ---------------- THE LEDGER RULE (owner 2026-10-16) ----------------
   Held → cost → after, stated at the action itself BEFORE any tap. The
   post-tap hints stay as the second word, but no player taps blind to
   learn what they hold: the Lab's header chips are no longer the only
   place a balance lives. */
function CodicesLedgerLine({ held, cost }: { held: number; cost: number }) {
  const t = useT();
  const l = engineHelpers.spendLedger(held, cost);
  return l.affordable ? (
    <p className="mt-1 text-[11px] text-gray-400">{t("rviews.ledgerCodices", "📜 You hold {have} · costs {cost} · {after} left after", { have: l.held, cost: l.cost, after: l.after })}</p>
  ) : (
    <p className="mt-1 text-[11px] font-medium text-amber-200">{t("rviews.ledgerCodicesShort", "📜 You hold {have} · costs {cost} — short {short}", { have: l.held, cost: l.cost, short: l.cost - l.held })}</p>
  );
}

function SuppliesLedgerLine({ held, cost }: { held: number; cost: number }) {
  const t = useT();
  const l = engineHelpers.spendLedger(held, cost);
  return l.affordable ? (
    <p className="mt-1 text-[11px] text-gray-400">{t("rviews.ledgerSupplies", "📦 You hold {have} · costs {cost} · {after} left after", { have: l.held, cost: l.cost, after: l.after })}</p>
  ) : (
    <p className="mt-1 text-[11px] font-medium text-amber-200">{t("rviews.ledgerSuppliesShort", "📦 You hold {have} · costs {cost} — short {short}", { have: l.held, cost: l.cost, short: l.cost - l.held })}</p>
  );
}

export function ResearchTreeView({ state, now, onBeginResearch, onBuildProbe, onLaunchProbe, onCollectProbe, onQueueResearch, onDropQueuedResearch, onClearResearchQueue }: { state: GameState; now: number; onBeginResearch: (techId: string, leaderId: string) => void; onBuildProbe: () => void; onLaunchProbe: (serverId: string) => void; onCollectProbe: (probeId: string) => void; onQueueResearch?: (techId: string) => void; onDropQueuedResearch?: (techId: string) => void; onClearResearchQueue?: () => void }) {
  const t = useT();
  const freeLeaders = state.leaders.filter((l) => l.status === "active" && !l.assignment);
  return (
    <>
      <div id="lab-research-tree" className="mt-5 rounded-2xl border border-white/10 bg-black/40 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tooltip content={tipT(t, "lab", "research", LAB_TIPS.research)}>
            <h3 className="font-semibold text-white">{t("rviews.treeTitle", "🌳 The Research Tree")} <span className="text-xs font-normal text-gray-400">{t("rviews.treeSub", "— human knowledge, 5 domains × 4 named techs")}</span></h3>
          </Tooltip>
          <span className="text-xs text-purple-200">{t("rviews.codicesEarned", "📜 Codices: {n} earned", { n: state.codices })}</span>
        </div>
        {onQueueResearch && (
          <ResearchQueueSection state={state} now={now} onQueueResearch={onQueueResearch} onDropQueuedResearch={onDropQueuedResearch} onClearResearchQueue={onClearResearchQueue} />
        )}
        <p className="mt-1 text-xs text-gray-400">{t("rviews.introA", "Research costs 📜 Codices + real time, run by an appointed Leader. A Leader whose ")}<b className="text-purple-300">{t("rviews.introSpecialty", "specialty")}</b>{t("rviews.introB", " matches the line works faster and can trigger a ")}<b className="text-amber-300">{t("rviews.introBreakthrough", "surprise breakthrough")}</b>{t("rviews.introC", " at completion. A ")}<b className="text-purple-300">{t("rviews.introScholar", "Scholar")}</b>{t("rviews.introD", " runs their projects 15% faster and breaks through 5% more often.")}</p>

        <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          {DOMAINS.map((d) => {
            const techs = TECH_TREE.filter((t) => t.domain === d.id).sort((a, b) => a.index - b.index);
            return (
              <div key={d.id} className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-lg">{d.icon}</span>
                  <span className="font-semibold text-white">{domainText(t, d.id, "name", d.name)}</span>
                  <span className="ms-auto text-[11px] text-purple-300">{specialtyLabel(t, DOMAIN_SPECIALTY[d.id], DOMAIN_SPECIALTY[d.id])}</span>
                </div>
                <div className="space-y-2">
                  {techs.map((t) => {
                    const done = engineHelpers.hasTech(state, t.id);
                    const inProg = engineHelpers.techInProgress(state, t.id);
                    const available = engineHelpers.techAvailable(state, t.id);
                    const job = inProg ? state.researchJobs.find((j) => j.techId === t.id && j.status === "researching") ?? null : null;
                    const leaderOnIt = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;
                    return <TechNode key={t.id} tech={t} done={done} inProg={inProg} available={available} now={now} job={job} leader={leaderOnIt} codices={state.codices} freeLeaders={freeLeaders} onBeginResearch={onBeginResearch} />;
                  })}
                </div>
              </div>
            );
          })}
        </div>
{engineHelpers.armoryTree.length > 0 && (
          <div id="lab-armory-research" className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-amber-200">{t("rviews.armoryTitle", "🏛️ The Armory")} <span className="text-xs font-normal text-gray-400">{t("rviews.armorySub", "— war hardware, built at the Cradle")}</span></h4>
              <span className="text-[11px] text-text-3">{t("rviews.armoryNote", "Unlocks weapon families · every family needs the 🏛️ Armory hub first")}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {engineHelpers.armoryTree.map((node) => {
                const done = engineHelpers.hasTech(state, node.id);
                const inProg = engineHelpers.armoryInProgress(state, node.id);
                const available = engineHelpers.armoryAvailable(state, node.id);
                const job = inProg ? state.researchJobs.find((j) => j.techId === node.id && j.status === "researching") ?? null : null;
                const leaderOnIt = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;
                return (
                  <div key={node.id} className={`w-56 rounded-lg border p-2.5 ${done ? "border-amber-400/50 bg-amber-400/10" : inProg ? "border-purple-400/40 bg-purple-400/10" : available ? "border-amber-400/40 bg-amber-400/5" : "border-white/10 bg-black/30 opacity-80"}`}>
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-sm font-semibold ${done ? "text-amber-300" : "text-white"}`}>{node.icon} {techText(t, node.id, "name", node.name)}</span>
                      {done ? <span className="text-xs text-amber-300">✓</span> : <span className="text-xs text-purple-300">{t("rviews.codicesCost", "{n} 📜", { n: node.codicesCost })}</span>}
                    </div>
                    <p className="mt-1 text-[11px] text-gray-400">{techText(t, node.id, "description", node.description)}</p>
                    <p className="mt-1 text-[11px] font-medium text-amber-200">{t("rviews.effectLine", "Effect: {v}", { v: techText(t, node.id, "effect", node.effect) })}</p>
                    {job && (
                      <ResearchProgress job={job} now={now} leaderLabel={leaderOnIt ? <>🫂 {leaderName(t, leaderOnIt)}</> : undefined} />
                    )}
                    {done && <p className="mt-1 text-xs text-amber-400/80">{t("rviews.researched", "Researched")}</p>}
                    {!done && !inProg && available && (
                      <div className="mt-2">
                        <CodicesLedgerLine held={state.codices} cost={node.codicesCost} />
                        {state.codices < node.codicesCost ? (
                          <button disabled className={`${BTN_SECONDARY} w-full border-white/15 bg-white/5 text-gray-400`}>{t("rviews.needCodices", "Need {n} 📜", { n: node.codicesCost })}</button>
                        ) : freeLeaders.length === 0 ? (
                          <button disabled className={`${BTN_SECONDARY} w-full border-white/15 bg-white/5 text-gray-400`}>{t("rviews.noFreeLeader", "No free Leader")}</button>
                        ) : (
                          <button onClick={() => { sound.click(); onBeginResearch(node.id, freeLeaders[0].id); }} className={`${BTN_SECONDARY} w-full border-amber-300/60 bg-amber-400/20 text-amber-100 hover:bg-amber-400/30`}>
                            {t("rviews.appointLeader", "Appoint {name}", { name: freeLeaders[0].name })}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {/* MUSTER TIERS (owner 2026-10-05) — the troop-tier line. T2/T3/T4 troops
            muster only after their node is researched, in order. Routes through
            onBeginResearch with the muster tech id; the engine's
            beginMusterResearch handles it. */}
        {engineHelpers.musterTree.length > 0 && (
          <div id="lab-muster-research" className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-emerald-200">🎖️ Troop Tiers <span className="text-xs font-normal text-gray-400">— stronger soldiers, mustered in the Barracks</span></h4>
              <span className="text-[11px] text-text-3">T1 is always available · unlock T2, T3, T4 in order</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {engineHelpers.musterTree.map((node) => {
                const done = engineHelpers.hasTech(state, node.id);
                const inProg = engineHelpers.musterInProgress(state, node.id);
                const available = engineHelpers.musterAvailable(state, node.id);
                const job = inProg ? state.researchJobs.find((j) => j.techId === node.id && j.status === "researching") ?? null : null;
                const leaderOnIt = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;
                return (
                  <div key={node.id} className={`w-56 rounded-lg border p-2.5 ${done ? "border-emerald-400/50 bg-emerald-400/10" : inProg ? "border-purple-400/40 bg-purple-400/10" : available ? "border-emerald-400/40 bg-emerald-400/5" : "border-white/10 bg-black/30 opacity-80"}`}>
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-sm font-semibold ${done ? "text-emerald-300" : "text-white"}`}>{node.icon} {node.name}</span>
                      {done ? <span className="text-xs text-emerald-300">✓</span> : <span className="text-xs text-purple-300">{node.codicesCost} 📜</span>}
                    </div>
                    <p className="mt-1 text-[11px] text-gray-400">{node.description}</p>
                    <p className="mt-1 text-[11px] font-medium text-emerald-200">Effect: {node.effect}</p>
                    {!done && !inProg && !available && (
                      <p className="mt-1 text-[11px] text-text-3">🔒 Research the previous tier's drills first.</p>
                    )}
                    {job && (
                      <ResearchProgress job={job} now={now} leaderLabel={leaderOnIt ? <>🫂 {leaderName(t, leaderOnIt)}</> : undefined} />
                    )}
                    {done && <p className="mt-1 text-xs text-emerald-400/80">{t("rviews.researched", "Researched")}</p>}
                    {!done && !inProg && available && (
                      <div className="mt-2">
                        <CodicesLedgerLine held={state.codices} cost={node.codicesCost} />
                        {state.codices < node.codicesCost ? (
                          <button disabled className={`${BTN_SECONDARY} w-full border-white/15 bg-white/5 text-gray-400`}>{t("rviews.needCodices", "Need {n} 📜", { n: node.codicesCost })}</button>
                        ) : freeLeaders.length === 0 ? (
                          <button disabled className={`${BTN_SECONDARY} w-full border-white/15 bg-white/5 text-gray-400`}>{t("rviews.noFreeLeader", "No free Leader")}</button>
                        ) : (
                          <button onClick={() => { sound.click(); onBeginResearch(node.id, freeLeaders[0].id); }} className={`${BTN_SECONDARY} w-full border-emerald-300/60 bg-emerald-400/20 text-emerald-100 hover:bg-emerald-400/30`}>
                            {t("rviews.appointLeader", "Appoint {name}", { name: freeLeaders[0].name })}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {/* DEFENSE SYSTEMS (Ground-Truth Wave 2) — the turret line as a
            Now→Next ladder. The line always existed in the engine and
            the pack bench read its level, but no surface rendered it:
            a player could not see or start the research anywhere.
            This section is that surface — the level's numbers read
            straight off the shared contract (defense-systems.ts). */}
        <DefenseSystemsSection state={state} now={now} freeLeaders={freeLeaders} onBeginResearch={onBeginResearch} />
        {/* BUNKER WORKS (Hans Nov 26 2026) — the section-capacity line:
            five steps, +2 bunkers per section each, 10 → 20. Bunkers
            are a defense; the line stands with the Defense Systems. */}
        <BunkerWorksSection state={state} now={now} freeLeaders={freeLeaders} onBeginResearch={onBeginResearch} />
        {/* EXTRACTION (Site Build) — the extractor line as a Now→Next
            ladder: efficiency, pull rate, hopper capacity — Hans's
            three gains, read off site-extractors' one gains table. */}
        <ExtractionSection state={state} now={now} freeLeaders={freeLeaders} onBeginResearch={onBeginResearch} />
        {/* SPY RESEARCH (owner 2026-11-08) — the quiet craft. Hacking is
            LIVE (it gates combo-lock crates); the upper branches bank
            for Version 2 and their copy says so. */}
        <SpySection state={state} now={now} freeLeaders={freeLeaders} onBeginResearch={onBeginResearch} />
        {/* SPACE TRAINING (owner 2026-11-08) — the teaser line. Researchable
            now, banks across seasons, wakes in Season 4 among the rocks. */}
        <SpaceTrainingSection state={state} now={now} freeLeaders={freeLeaders} onBeginResearch={onBeginResearch} />
        {/* ORBITAL (Space Chapter) — the belt line as a Now→Next
            ladder: cutting pull and hold bracing, read off
            space-belts' one gains table — the same table the cutting
            judge obeys in the belt. */}
        <OrbitalSection state={state} now={now} freeLeaders={freeLeaders} onBeginResearch={onBeginResearch} />
        {/* GRAVIMETRICS (Wormhole build, owner Nov 21 2026) — the
            scan's training line: level 1 opens the sector scan,
            every level buys reach off sector-scan's one table, and
            level 3 teaches the negative read — wormholes, with a
            level 3 engineer riding. */}
        <GravimetricSection state={state} now={now} freeLeaders={freeLeaders} onBeginResearch={onBeginResearch} />
        {/* ORBITAL WATCH (design/satellites.md) — the restoration line. Satellites
            wake ONE BY ONE through the same research-job shape as the tree, but
            the climbs are NEVER accelerable and never count toward research
            completions. */}
        <SatelliteSection state={state} now={now} freeLeaders={freeLeaders} onBeginResearch={onBeginResearch} />
        {/* SCOUT PROBES (design/abandoned-colonies-world-map.md §8) — one-time
            eyes on distant worlds. Research once, build probes, launch at planets. */}
        <div className="mt-4">
          <h3 className="font-semibold text-white">
            {t("rviews.scoutProbeTitle", "🔭 Scout Probes")}
            <span className="text-xs font-normal text-gray-400">{t("rviews.scoutProbeSub", " — eyes on distant worlds")}</span>
          </h3>
          <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
            {t("rviews.scoutProbeIntro", "Research once to unlock. Then build probes (500 supplies each, one-time use) and launch them at planets. After 6 hours they return with a report: player count vs colony count — odds, not guarantees.")}
          </p>
          <div className="mt-2 grid gap-2 md:grid-cols-2 lg:grid-cols-3">
            <div id="lab-scout-probes">
              <ScoutProbeCard state={state} now={now} freeLeaders={freeLeaders} onBeginResearch={onBeginResearch} onBuildProbe={onBuildProbe} onLaunchProbe={onLaunchProbe} onCollectProbe={onCollectProbe} />
            </div>
          </div>
        </div>
        {state.revelations.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {REVELATION_TREE.filter((n) => state.revelations.includes(n.id)).map((n) => {
              const done = engineHelpers.hasRevelation(state, n.id);
              const inProg = engineHelpers.revelationInProgress(state, n.id);
              const available = engineHelpers.revelationAvailable(state, n.id);
              const job = inProg ? state.researchJobs.find((j) => j.techId === n.id && j.status === "researching") ?? null : null;
              const leaderOnIt = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;
              return <RevelationNode key={n.id} node={n} done={done} inProg={inProg} available={available} now={now} job={job} leader={leaderOnIt} codices={state.codices} freeLeaders={freeLeaders} onBeginResearch={onBeginResearch} />;
            })}
          </div>
        )}
      </div>

      <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 p-5">
        <h3 className="font-semibold text-white">{t("rviews.codicesHowTitle", "📜 How Codices are earned")}</h3>
        <ul className="mt-2 space-y-1 text-xs text-gray-400 list-disc list-inside">
          <li>{t("rviews.codicesHowA1", "A ")}<b className="text-gray-200">{t("rviews.codicesHowB1", "clean recovery")}</b>{t("rviews.codicesHowC1", " — an exploration returns with no radiation loss and no surprise encounter — recovers a surviving archive whole (deeper sites hide more).")}</li>
          <li><b className="text-gray-200">{t("rviews.codicesHowB2", "Deeds & merit")}</b>{t("rviews.codicesHowC2", " — first clean return, first Deploy, fifth exploration, and a deep clean recovery all award Codices.")}</li>
          <li>{t("rviews.codicesHowA3", "Rare ")}<b className="text-gray-200">{t("rviews.codicesHowB3", "discovery")}</b>{t("rviews.codicesHowC3", " on exploration as a bonus. Embers you salvage, chipsets you raid for, Codices you ")}<b className="text-purple-300">{t("rviews.codicesHowD3", "earn.")}</b></li>
        </ul>
      </div>
    </>
  );
}

/* ============================================================================
   THE RESEARCH QUEUE (Hans, Nov 26 2026) — the player's own stack.
   "Set up a bunch of research all in one shot" — pick projects here
   and the bench works them in order, offline included, each starting
   as the last lands. The stack holds at most a rolling 24 hours of
   work (the queue clock, game/queues.ts); when the head can't run it
   HOLDS and the bench's own refusal stands on the card, in its words.
   ========================================================================== */
function ResearchQueueSection({ state, now, onQueueResearch, onDropQueuedResearch, onClearResearchQueue }: {
  state: GameState; now: number;
  onQueueResearch: (techId: string) => void;
  onDropQueuedResearch?: (techId: string) => void;
  onClearResearchQueue?: () => void;
}) {
  const t = useT();
  const [pick, setPick] = useState("");
  const ledger = researchQueueLedger(state, now);
  const stacked = new Set(ledger.items.map((i) => i.techId));
  const options = [...TECH_TREE, ...ARMORY_TREE, ...MUSTER_TIER_TREE, ...DEFENSE_SYSTEMS_TREE, ...BUNKER_TREE, ...EXTRACTION_TREE, ...SPY_TREE, ...SPACE_TRAINING_TREE, ...ORBITAL_TREE, ...GRAVIMETRIC_TREE]
    .filter((n) => isQueueableResearch(n.id) && !(state.techsResearched ?? []).includes(n.id) && !stacked.has(n.id));
  return (
    <div id="lab-research-queue" className="mt-4 rounded-xl border border-purple-400/25 bg-purple-400/5 p-3" data-testid="research-queue-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-purple-200">{t("rqueue.title", "📚 Research Queue")} <span className="text-xs font-normal text-gray-400">{t("rqueue.sub", "— stack it once; the bench works it in order")}</span></h4>
        <span className="text-[11px] text-purple-200" data-testid="research-queue-clock">{t("rqueue.clock", "Lined up {work} · room for {room} more (24h clock)", { work: ledger.workSpan, room: ledger.roomSpan })}</span>
      </div>
      {ledger.items.length > 0 ? (
        <ol className="mt-2 space-y-1">
          {ledger.items.map((item, idx) => (
            <li key={item.techId} className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-xs text-gray-200">
              <span className="text-purple-300">{idx + 1}.</span>
              <span className="font-medium text-white">{techDisplayName(item.techId)}</span>
              <span className="text-gray-400">{item.span}</span>
              {item.running && <span className="text-amber-300">{t("rqueue.running", "on the bench")}</span>}
              {onDropQueuedResearch && (
                <button type="button" aria-label={t("rqueue.drop", "Drop from queue")} onClick={() => { sound.click(); onDropQueuedResearch(item.techId); }} className="ms-auto rounded border border-white/15 px-1.5 py-0.5 text-gray-300 hover:bg-white/10">✕</button>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-1 text-[11px] text-gray-400">{t("rqueue.empty", "Nothing stacked. Lay in the whole path now and stop feeding the bench by hand.")}</p>
      )}
      {ledger.waitingReason && (
        <p className="mt-2 text-[11px] font-medium text-amber-200" data-testid="research-queue-waiting">⏸ {ledger.waitingReason}</p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select value={pick} onChange={(e) => setPick(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2 py-1.5 text-xs text-gray-100" data-testid="research-queue-pick">
          <option value="">{t("rqueue.pick", "Pick a project to stack…")}</option>
          {options.map((n) => (
            <option key={n.id} value={n.id}>{n.icon} {n.name}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={!pick}
          data-testid="research-queue-add"
          onClick={() => { if (!pick) return; sound.click(); onQueueResearch(pick); setPick(""); }}
          className={`${BTN_SECONDARY} border-purple-300/60 bg-purple-400/20 text-purple-100 hover:bg-purple-400/30 disabled:opacity-40`}
        >
          {t("rqueue.add", "＋ Stack it")}
        </button>
        {ledger.items.length > 0 && onClearResearchQueue && (
          <button type="button" onClick={() => { sound.click(); onClearResearchQueue(); }} className={`${BTN_SECONDARY} border-white/15 bg-white/5 text-gray-300`}>
            {t("rqueue.clear", "Clear")}
          </button>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   BUNKER WORKS — the section-capacity line as a Now→Next ladder
   (Hans, Nov 26 2026). Five steps, +2 bunkers per section each:
   allowance 10 → 20. The numbers read off research.ts's one reader
   (sectionBunkerAllowanceFor) — the same number beachhead placement
   obeys at merge. Cost/duration are pencils on the Defense ladder.
   ========================================================================== */
function BunkerWorksSection({ state, now, freeLeaders, onBeginResearch }: {
  state: GameState; now: number; freeLeaders: Leader[]; onBeginResearch: (techId: string, leaderId: string) => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<"codices" | "leaders" | null>(null);
  const steps = bunkerStepsCompleted(state.techsResearched ?? []);
  const nextNode = BUNKER_TREE.find((n) => n.unlocksStep === steps + 1) ?? null;
  const job = nextNode ? state.researchJobs.find((j) => j.techId === nextNode.id && j.status === "researching") ?? null : null;
  const leaderOnIt = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;
  const allowance = sectionBunkerAllowanceFor(state.techsResearched ?? []);
  const rows: NowNextRow[] = [
    { labelKey: "bunkerworks.attr.allowance", label: "Bunkers per section", format: "count", tone: "up", now: allowance, next: nextNode ? allowance + 2 : null },
  ];
  return (
    <div id="lab-bunker-research" className="mt-4 rounded-xl border border-sky-400/20 bg-sky-400/5 p-3" data-testid="bunker-works-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-sky-200">{t("bunkerworks.title", "🏰 Bunker Works")} <span className="text-xs font-normal text-gray-400">{t("bunkerworks.sub", "— the section grows: more ground that can hold a bunker")}</span></h4>
        <span className="text-[11px] font-semibold text-sky-100" data-testid="bunker-works-level">{t("bunkerworks.level", "Step {n} of {max}", { n: steps, max: BUNKER_MAX_STEPS })}</span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-gray-400">{t("bunkerworks.intro", "Every section starts with room for ten bunkers. Each Bunker Works step surveys and founds ground for two more — twenty at the top. Researched like any Lab line: Codices + a Leader's time.")}</p>
      <NowNextTable rows={rows} maxed={!nextNode} testId="nownext-bunkerworks" />
      {nextNode && (
        <p className="mt-1.5 text-[11px] font-medium text-sky-100">{nextNode.icon} {nextNode.name} — {nextNode.description}</p>
      )}
      {job ? (
        <div className="mt-2">
          <ResearchProgress job={job} now={now} leaderLabel={leaderOnIt ? <>🫂 {leaderName(t, leaderOnIt)}</> : undefined} />
        </div>
      ) : nextNode ? (
        <div className="mt-2">
          <CodicesLedgerLine held={state.codices} cost={nextNode.codicesCost} />
          <button
            type="button"
            data-testid="bunkerworks-appoint"
            onClick={() => {
              sound.click();
              if (state.codices < nextNode.codicesCost) {
                setHint("codices");
              } else if (freeLeaders.length === 0) {
                setHint("leaders");
              } else {
                setHint(null);
                onBeginResearch(nextNode.id, freeLeaders[0].id);
              }
            }}
            className={`${BTN_SECONDARY} w-full border-sky-300/60 bg-sky-400/20 text-sky-100 hover:bg-sky-400/30`}
          >
            {t("bunkerworks.appoint", "Appoint {name} — research Step {n} ({cost} 📜)", { name: freeLeaders[0]?.name ?? t("rviews.satALeader", "a Leader"), n: steps + 1, cost: nextNode.codicesCost })}
          </button>
          {hint === "codices" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintCodices", "Out of Codices — you need {cost} 📜 but have {have}. Earn more through clean recoveries and deeds.", { cost: nextNode.codicesCost, have: state.codices })}
            </p>
          )}
          {hint === "leaders" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintLeaders", "No free Leader right now — free one up in the Lab, then appoint them here.")}
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 text-[11px] font-medium text-sky-100">{t("bunkerworks.maxed", "The section stands at its full twenty — every yard of it working.")}</p>
      )}
    </div>
  );
}

/* ============================================================================
   DEFENSE SYSTEMS — the turret research line as a Now→Next ladder.
   defense-systems.ts is the shared contract (turret cap + kind unlocks
   per level); research.ts's DEFENSE_SYSTEMS_TREE carries each level's
   cost and time, and the engine's beginResearch already routes these
   ids. NOW (cap, kinds at your level) → NEXT (cap, kinds, and the
   newly unlocked kinds by name) with the Codices ledger and the
   appoint button, in the tree's tap-and-hint discipline. At the top
   the card says so plainly and shows the final numbers.
   ========================================================================== */
function DefenseSystemsSection({ state, now, freeLeaders, onBeginResearch }: {
  state: GameState; now: number; freeLeaders: Leader[]; onBeginResearch: (techId: string, leaderId: string) => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<"codices" | "leaders" | null>(null);
  const level = defenseSystemsLevel(state.techsResearched ?? []);
  const nextNode = DEFENSE_SYSTEMS_TREE.find((n) => n.unlocksLevel === level + 1) ?? null;
  const job = nextNode ? state.researchJobs.find((j) => j.techId === nextNode.id && j.status === "researching") ?? null : null;
  const leaderOnIt = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;
  const rows: NowNextRow[] = [
    { labelKey: "defsys.attr.cap", label: "Turrets you may field", format: "count", tone: "up", now: turretCapForLevel(level), next: nextNode ? turretCapForLevel(level + 1) : null },
    { labelKey: "defsys.attr.kinds", label: "Turret kinds unlocked", format: "count", tone: "up", now: turretKindsForLevel(level).length, next: nextNode ? turretKindsForLevel(level + 1).length : null },
  ];
  const newKinds = nextNode ? defenseKindsUnlockedAt(level + 1) : [];
  const kindName = (kind: string) => t(`beachhead.turret.${kind}`, turretPackSpec(kind)?.name ?? kind);
  return (
    <div id="lab-defense-research" className="mt-4 rounded-xl border border-rose-400/20 bg-rose-400/5 p-3" data-testid="defense-systems-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-rose-200">{t("defsys.title", "🛡️ Defense Systems")} <span className="text-xs font-normal text-gray-400">{t("defsys.sub", "— the turret line")}</span></h4>
        <span className="text-[11px] font-semibold text-rose-100" data-testid="defense-level">{t("defsys.level", "Level {n} of {max}", { n: level, max: DEFENSE_MAX_LEVEL })}</span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-gray-400">{t("defsys.intro", "Each level raises how many turrets you may field, and unlocks new kinds. Researched like any Lab line: Codices + a Leader's time.")}</p>
      <NowNextTable rows={rows} maxed={!nextNode} testId="nownext-defense" />
      {nextNode && newKinds.length > 0 && (
        <p className="mt-1.5 text-[11px] font-medium text-rose-100" data-testid="defense-unlocks">
          {t("defsys.unlocks", "Unlocks at Level {n}: {names}", { n: level + 1, names: newKinds.map(kindName).join(" · ") })}
        </p>
      )}
      {job ? (
        <div className="mt-2">
          <ResearchProgress job={job} now={now} leaderLabel={leaderOnIt ? <>🫂 {leaderName(t, leaderOnIt)}</> : undefined} />
        </div>
      ) : nextNode ? (
        <div className="mt-2">
          <CodicesLedgerLine held={state.codices} cost={nextNode.codicesCost} />
          <button
            type="button"
            data-testid="defense-appoint"
            onClick={() => {
              sound.click();
              if (state.codices < nextNode.codicesCost) {
                setHint("codices");
              } else if (freeLeaders.length === 0) {
                setHint("leaders");
              } else {
                setHint(null);
                onBeginResearch(nextNode.id, freeLeaders[0].id);
              }
            }}
            className={`${BTN_SECONDARY} w-full border-rose-300/60 bg-rose-400/20 text-rose-100 hover:bg-rose-400/30`}
          >
            {t("defsys.appoint", "Appoint {name} — research Level {n} ({cost} 📜)", { name: freeLeaders[0]?.name ?? t("rviews.satALeader", "a Leader"), n: level + 1, cost: nextNode.codicesCost })}
          </button>
          {hint === "codices" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintCodices", "Out of Codices — you need {cost} 📜 but have {have}. Earn more through clean recoveries and deeds.", { cost: nextNode.codicesCost, have: state.codices })}
            </p>
          )}
          {hint === "leaders" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintLeaders", "No free Leader right now — free one up in the Lab, then appoint them here.")}
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 text-[11px] font-medium text-rose-100">{t("defsys.maxed", "Defense Systems stands at its highest level — the full array is yours.")}</p>
      )}
    </div>
  );
}

/* ============================================================================
   EXTRACTION — the Lab's extractor line (Site Build, Hans Nov 6 2026).
   Hans's three gains as a Now→Next ladder: efficiency (hours per
   battery pack), pull rate, hopper capacity. The numbers read off
   site-extractors' one gains table — the same table the tick obeys.
   ============================================================================ */
function ExtractionSection({ state, now, freeLeaders, onBeginResearch }: {
  state: GameState; now: number; freeLeaders: Leader[]; onBeginResearch: (techId: string, leaderId: string) => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<"codices" | "leaders" | null>(null);
  const level = extractionLevel(state.techsResearched ?? []);
  const nextNode = EXTRACTION_TREE.find((n) => n.unlocksLevel === level + 1) ?? null;
  const job = nextNode ? state.researchJobs.find((j) => j.techId === nextNode.id && j.status === "researching") ?? null : null;
  const leaderOnIt = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;
  const nowG = EXTRACTION_GAINS[level];
  const nextG = nextNode ? EXTRACTION_GAINS[level + 1] : null;
  const rows: NowNextRow[] = [
    { labelKey: "extr.attr.hours", label: "Hours per battery pack", format: "count", tone: "up", now: nowG.hoursPerPack, next: nextG ? nextG.hoursPerPack : null },
    { labelKey: "extr.attr.pull", label: "Pull rate", format: "mult", tone: "up", now: nowG.pullMult, next: nextG ? nextG.pullMult : null },
    { labelKey: "extr.attr.hopper", label: "Hopper size (units)", format: "count", tone: "up", now: extractorHopperUnits(level), next: nextNode ? extractorHopperUnits(level + 1) : null },
  ];
  return (
    <div id="lab-extraction-research" className="mt-4 rounded-xl border border-orange-400/20 bg-orange-400/5 p-3" data-testid="extraction-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-orange-200">{t("extr.title", "⛏️ Extraction")} <span className="text-xs font-normal text-gray-400">{t("extr.sub", "— the extractor line")}</span></h4>
        <span className="text-[11px] font-semibold text-orange-100" data-testid="extraction-level">{t("extr.level", "Level {n} of {max}", { n: level, max: EXTRACTION_MAX_LEVEL })}</span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-gray-400">{t("extr.intro", "Each level makes the site extractor better three ways: it runs longer on a pack, pulls faster, and holds more of the dig. Researched like any Lab line: Codices + a Leader's time.")}</p>
      <NowNextTable rows={rows} maxed={!nextNode} testId="nownext-extraction" />
      {job ? (
        <div className="mt-2">
          <ResearchProgress job={job} now={now} leaderLabel={leaderOnIt ? <>🫂 {leaderName(t, leaderOnIt)}</> : undefined} />
        </div>
      ) : nextNode ? (
        <div className="mt-2">
          <CodicesLedgerLine held={state.codices} cost={nextNode.codicesCost} />
          <button
            type="button"
            data-testid="extraction-appoint"
            onClick={() => {
              sound.click();
              if (state.codices < nextNode.codicesCost) {
                setHint("codices");
              } else if (freeLeaders.length === 0) {
                setHint("leaders");
              } else {
                setHint(null);
                onBeginResearch(nextNode.id, freeLeaders[0].id);
              }
            }}
            className={`${BTN_SECONDARY} w-full border-orange-300/60 bg-orange-400/20 text-orange-100 hover:bg-orange-400/30`}
          >
            {t("extr.appoint", "Appoint {name} — research Level {n} ({cost} 📜)", { name: freeLeaders[0]?.name ?? t("rviews.satALeader", "a Leader"), n: level + 1, cost: nextNode.codicesCost })}
          </button>
          {hint === "codices" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintCodices", "Out of Codices — you need {cost} 📜 but have {have}. Earn more through clean recoveries and deeds.", { cost: nextNode.codicesCost, have: state.codices })}
            </p>
          )}
          {hint === "leaders" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintLeaders", "No free Leader right now — free one up in the Lab, then appoint them here.")}
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 text-[11px] font-medium text-orange-100">{t("extr.maxed", "Extraction stands at its highest level — tuned cells, deep bores, and hoppers built like holds.")}</p>
      )}
    </div>
  );
}

/* ============================================================================
   GRAVIMETRICS — the Lab's scan line (owner, Nov 21 2026). The sector
   scan is a trained instrument: Level 1 opens it, every level buys
   reach (read off sector-scan's ONE table — the same table the scan
   obeys), and Level 3 teaches the negative read: wormholes, with a
   level 3 engineer riding the scanning ship. The numbers a player
   may know are all here — the wormhole's own numbers are never
   among them.
   ============================================================================ */
function GravimetricSection({ state, now, freeLeaders, onBeginResearch }: {
  state: GameState; now: number; freeLeaders: Leader[]; onBeginResearch: (techId: string, leaderId: string) => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<"codices" | "leaders" | null>(null);
  const level = gravimetricLevel(state.techsResearched ?? []);
  const nextNode = GRAVIMETRIC_TREE.find((n) => n.unlocksLevel === level + 1) ?? null;
  const job = nextNode ? state.researchJobs.find((j) => j.techId === nextNode.id && j.status === "researching") ?? null : null;
  const leaderOnIt = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;
  const rows: NowNextRow[] = [
    { labelKey: "grav.attr.scan", label: "Sector scan", format: "bool", tone: "up", now: level >= 1, next: nextNode ? true : null },
    { labelKey: "grav.attr.beltReach", label: "Scan reach — the belts (m)", format: "count", tone: "up", now: SCAN_RANGE_TABLE.belt[level], next: nextNode ? SCAN_RANGE_TABLE.belt[level + 1] : null },
    { labelKey: "grav.attr.planetReach", label: "Scan reach — the planet (m)", format: "count", tone: "up", now: Math.round(SCAN_RANGE_TABLE.planet[level]), next: nextNode ? Math.round(SCAN_RANGE_TABLE.planet[level + 1]) : null },
    { labelKey: "grav.attr.wormholes", label: "Reads wormholes (with a level 3 engineer riding)", format: "bool", tone: "up", now: level >= GRAVIMETRIC_WORMHOLE_LEVEL, next: nextNode ? level + 1 >= GRAVIMETRIC_WORMHOLE_LEVEL : null },
  ];
  return (
    <div id="lab-gravimetric-research" className="mt-4 rounded-xl border border-violet-400/20 bg-violet-400/5 p-3" data-testid="gravimetric-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-violet-200">{t("grav.title", "🌀 Gravimetrics")} <span className="text-xs font-normal text-gray-400">{t("grav.sub", "— the scan's training")}</span></h4>
        <span className="text-[11px] font-semibold text-violet-100" data-testid="gravimetric-level">{t("grav.level", "Level {n} of {max}", { n: level, max: GRAVIMETRIC_MAX_LEVEL })}</span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-gray-400">{t("grav.intro", "The sector scan reads mass and gravity — and it is a trained instrument. Level 1 opens it. Every level reaches further. Level 3 teaches the negative read: the things that push instead of pull. Researched like any Lab line: Codices + a Leader's time.")}</p>
      <NowNextTable rows={rows} maxed={!nextNode} testId="nownext-gravimetric" />
      {job ? (
        <div className="mt-2">
          <ResearchProgress job={job} now={now} leaderLabel={leaderOnIt ? <>🫂 {leaderName(t, leaderOnIt)}</> : undefined} />
        </div>
      ) : nextNode ? (
        <div className="mt-2">
          <CodicesLedgerLine held={state.codices} cost={nextNode.codicesCost} />
          <button
            type="button"
            data-testid="gravimetric-appoint"
            onClick={() => {
              sound.click();
              if (state.codices < nextNode.codicesCost) {
                setHint("codices");
              } else if (freeLeaders.length === 0) {
                setHint("leaders");
              } else {
                setHint(null);
                onBeginResearch(nextNode.id, freeLeaders[0].id);
              }
            }}
            className={`${BTN_SECONDARY} w-full border-violet-300/60 bg-violet-400/20 text-violet-100 hover:bg-violet-400/30`}
          >
            {t("grav.appoint", "Appoint {name} — research Level {n} ({cost} 📜)", { name: freeLeaders[0]?.name ?? t("rviews.satALeader", "a Leader"), n: level + 1, cost: nextNode.codicesCost })}
          </button>
          {hint === "codices" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintCodices", "Out of Codices — you need {cost} 📜 but have {have}. Earn more through clean recoveries and deeds.", { cost: nextNode.codicesCost, have: state.codices })}
            </p>
          )}
          {hint === "leaders" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintLeaders", "No free Leader right now — free one up in the Lab, then appoint them here.")}
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 text-[11px] font-medium text-violet-100">{t("grav.maxed", "Gravimetrics stands at its highest level — the whole field on one read.")}</p>
      )}
    </div>
  );
}

/* ============================================================================
   SPY RESEARCH — the Lab's quiet craft (owner 2026-11-08). The root line
   is LIVE: Hacking tiers crack combo-lock crates in the field (the gains
   read off hacking.ts, the one table the crack obeys). The upper
   branches bank for Version 2 — their effect copy says so plainly, and
   each carries the Version 2 chip so no player mistakes a banked study
   for a working tool.
   ============================================================================ */
function SpySection({ state, now, freeLeaders, onBeginResearch }: {
  state: GameState; now: number; freeLeaders: Leader[]; onBeginResearch: (techId: string, leaderId: string) => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<"codices" | "leaders" | null>(null);
  const researched = new Set(state.techsResearched ?? []);
  const tier = hackingLevel(state.techsResearched ?? []);
  const nextNode = SPY_TREE.find((n) => !researched.has(n.id)) ?? null;
  const job = nextNode ? state.researchJobs.find((j) => j.techId === nextNode.id && j.status === "researching") ?? null : null;
  const leaderOnIt = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;
  const gains = hackingGainsAt(tier);
  const nextGains = nextNode && nextNode.hackingTier > tier ? hackingGainsAt(nextNode.hackingTier) : null;
  const rows: NowNextRow[] = [
    { labelKey: "spy.attr.crack", label: "Crack combo locks in the field", format: "bool", tone: "up", now: tier >= 1, next: nextGains ? true : null },
    { labelKey: "spy.attr.strongest", label: "Strongest lock you can crack (Tier)", format: "count", tone: "up", now: gains.strongestLock, next: nextGains ? nextGains.strongestLock : null },
    { labelKey: "spy.attr.evenFail", label: "Failure risk on an even match", format: "pct", tone: "down", now: gains.evenMatchFailPct, next: nextGains ? nextGains.evenMatchFailPct : null },
  ];
  return (
    <div id="lab-spy-research" className="mt-4 rounded-xl border border-violet-400/20 bg-violet-400/5 p-3" data-testid="spy-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-violet-200">{t("spy.title", "🕵️ Spy Research")} <span className="text-xs font-normal text-gray-400">{t("spy.sub", "— the quiet craft")}</span></h4>
        <span className="text-[11px] font-semibold text-violet-100" data-testid="spy-level">{t("spy.level", "Hacking Level {n} of {max}", { n: tier, max: HACKING_MAX_LEVEL })}</span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-gray-400">{t("spy.intro", "Hacking is live craft: it cracks the combo locks on crates in the field. The deeper branches are Version 2 work — research them now and the study banks, ready the season the craft wakes.")}</p>
      <NowNextTable rows={rows} maxed={!nextGains} testId="nownext-spy" />
      <ul className="mt-2 space-y-1.5">
        {SPY_TREE.map((node) => {
          const done = researched.has(node.id);
          const isNext = nextNode?.id === node.id;
          const inJob = state.researchJobs.some((j) => j.techId === node.id && j.status === "researching");
          return (
            <li key={node.id} className={`rounded-lg border px-2 py-1.5 ${done ? "border-violet-300/30 bg-violet-400/10" : isNext ? "border-violet-300/50 bg-black/20" : "border-white/10 bg-black/10 opacity-70"}`}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-xs font-semibold text-violet-100">{node.icon} {techText(t, node.id, "name", node.name)}</span>
                {node.bankedForV2 && <span className="rounded-full border border-sky-300/40 bg-sky-400/10 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-sky-200">{t("spy.v2chip", "Version 2")}</span>}
                <span className="ml-auto text-[10px] font-medium text-gray-400">
                  {done ? t("spy.statusDone", "Researched") : inJob ? t("spy.statusWorking", "In progress") : isNext ? t("spy.statusNext", "Next") : t("spy.statusQueued", "Queued")}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-gray-400">{techText(t, node.id, "description", node.description)}</p>
              <p className="mt-0.5 text-[11px] font-medium text-violet-200/90">{t("rviews.effectLine", "Effect: {v}", { v: techText(t, node.id, "effect", node.effect) })}</p>
            </li>
          );
        })}
      </ul>
      {job ? (
        <div className="mt-2">
          <ResearchProgress job={job} now={now} leaderLabel={leaderOnIt ? <>🫂 {leaderName(t, leaderOnIt)}</> : undefined} />
        </div>
      ) : nextNode ? (
        <div className="mt-2">
          <CodicesLedgerLine held={state.codices} cost={nextNode.codicesCost} />
          <button
            type="button"
            data-testid="spy-appoint"
            onClick={() => {
              sound.click();
              if (state.codices < nextNode.codicesCost) {
                setHint("codices");
              } else if (freeLeaders.length === 0) {
                setHint("leaders");
              } else {
                setHint(null);
                onBeginResearch(nextNode.id, freeLeaders[0].id);
              }
            }}
            className={`${BTN_SECONDARY} w-full border-violet-300/60 bg-violet-400/20 text-violet-100 hover:bg-violet-400/30`}
          >
            {t("spy.appoint", "Appoint {name} — research {tech} ({cost} 📜)", { name: freeLeaders[0]?.name ?? t("rviews.satALeader", "a Leader"), tech: techText(t, nextNode.id, "name", nextNode.name), cost: nextNode.codicesCost })}
          </button>
          {hint === "codices" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintCodices", "Out of Codices — you need {cost} 📜 but have {have}. Earn more through clean recoveries and deeds.", { cost: nextNode.codicesCost, have: state.codices })}
            </p>
          )}
          {hint === "leaders" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintLeaders", "No free Leader right now — free one up in the Lab, then appoint them here.")}
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 text-[11px] font-medium text-violet-100">{t("spy.maxed", "The quiet craft stands complete — every lock in the field is yours to try, and the network sleeps ready for Version 2.")}</p>
      )}
    </div>
  );
}

/* ============================================================================
   SPACE TRAINING — the Lab's teaser line (owner 2026-11-08). "We want
   people to ask questions about what's coming next." Every step is
   researchable NOW and banks in the same persistent store; nothing on
   the line pretends to a present effect — it all wakes in Season 4,
   when the war reaches the asteroids. The first two names are the
   owner's own, verbatim.
   ============================================================================ */
function SpaceTrainingSection({ state, now, freeLeaders, onBeginResearch }: {
  state: GameState; now: number; freeLeaders: Leader[]; onBeginResearch: (techId: string, leaderId: string) => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<"codices" | "leaders" | null>(null);
  const researched = new Set(state.techsResearched ?? []);
  const level = spaceTrainingLevel(state.techsResearched ?? []);
  const nextNode = SPACE_TRAINING_TREE.find((n) => !researched.has(n.id)) ?? null;
  const job = nextNode ? state.researchJobs.find((j) => j.techId === nextNode.id && j.status === "researching") ?? null : null;
  const leaderOnIt = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;
  const rows: NowNextRow[] = [
    { labelKey: "space.attr.banked", label: "Training steps banked", format: "count", tone: "up", now: level, next: nextNode ? level + 1 : null },
  ];
  return (
    <div id="lab-space-training" className="mt-4 rounded-xl border border-sky-400/20 bg-sky-400/5 p-3" data-testid="space-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-sky-200">{t("space.title", "🚀 Space Training")} <span className="text-xs font-normal text-gray-400">{t("space.sub", "— the road to the rocks")}</span></h4>
        <span className="text-[11px] font-semibold text-sky-100" data-testid="space-level">{t("space.level", "{n} of {max} steps banked", { n: level, max: SPACE_TRAINING_TREE.length })}</span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-gray-400">{t("space.intro", "A war is coming among the asteroids. This training can be studied NOW — every step banks and waits. It wakes in Season {season}, when the fighting reaches the rocks.", { season: SPACE_TRAINING_WAKES_SEASON })}</p>
      <NowNextTable rows={rows} maxed={!nextNode} testId="nownext-space" />
      <ul className="mt-2 space-y-1.5">
        {SPACE_TRAINING_TREE.map((node) => {
          const done = researched.has(node.id);
          const isNext = nextNode?.id === node.id;
          const inJob = state.researchJobs.some((j) => j.techId === node.id && j.status === "researching");
          return (
            <li key={node.id} className={`rounded-lg border px-2 py-1.5 ${done ? "border-sky-300/30 bg-sky-400/10" : isNext ? "border-sky-300/50 bg-black/20" : "border-white/10 bg-black/10 opacity-70"}`}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-xs font-semibold text-sky-100">{node.icon} {techText(t, node.id, "name", node.name)}</span>
                <span className="rounded-full border border-amber-300/40 bg-amber-400/10 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-amber-200">{t("space.s4chip", "Season {season}", { season: node.wakesSeason })}</span>
                <span className="ml-auto text-[10px] font-medium text-gray-400">
                  {done ? t("space.statusBanked", "Banked") : inJob ? t("spy.statusWorking", "In progress") : isNext ? t("spy.statusNext", "Next") : t("spy.statusQueued", "Queued")}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-gray-400">{techText(t, node.id, "description", node.description)}</p>
              <p className="mt-0.5 text-[11px] font-medium text-sky-200/90">{t("rviews.effectLine", "Effect: {v}", { v: techText(t, node.id, "effect", node.effect) })}</p>
            </li>
          );
        })}
      </ul>
      {job ? (
        <div className="mt-2">
          <ResearchProgress job={job} now={now} leaderLabel={leaderOnIt ? <>🫂 {leaderName(t, leaderOnIt)}</> : undefined} />
        </div>
      ) : nextNode ? (
        <div className="mt-2">
          <CodicesLedgerLine held={state.codices} cost={nextNode.codicesCost} />
          <button
            type="button"
            data-testid="space-appoint"
            onClick={() => {
              sound.click();
              if (state.codices < nextNode.codicesCost) {
                setHint("codices");
              } else if (freeLeaders.length === 0) {
                setHint("leaders");
              } else {
                setHint(null);
                onBeginResearch(nextNode.id, freeLeaders[0].id);
              }
            }}
            className={`${BTN_SECONDARY} w-full border-sky-300/60 bg-sky-400/20 text-sky-100 hover:bg-sky-400/30`}
          >
            {t("space.appoint", "Appoint {name} — train {tech} ({cost} 📜)", { name: freeLeaders[0]?.name ?? t("rviews.satALeader", "a Leader"), tech: techText(t, nextNode.id, "name", nextNode.name), cost: nextNode.codicesCost })}
          </button>
          {hint === "codices" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintCodices", "Out of Codices — you need {cost} 📜 but have {have}. Earn more through clean recoveries and deeds.", { cost: nextNode.codicesCost, have: state.codices })}
            </p>
          )}
          {hint === "leaders" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintLeaders", "No free Leader right now — free one up in the Lab, then appoint them here.")}
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 text-[11px] font-medium text-sky-100">{t("space.maxed", "The whole line stands banked — your crews are ready for the rocks the day Season {season} opens.", { season: SPACE_TRAINING_WAKES_SEASON })}</p>
      )}
    </div>
  );
}

/* ============================================================================
   ORBITAL — the Lab's belt line (Space Chapter, Hans Nov 8 2026).
   The Extraction section's twin under another sky: cutting pull and
   hold bracing as a Now→Next ladder, numbers off space-belts' one
   gains table — the table the cutting judge reads in the belt.
   ============================================================================ */
function OrbitalSection({ state, now, freeLeaders, onBeginResearch }: {
  state: GameState; now: number; freeLeaders: Leader[]; onBeginResearch: (techId: string, leaderId: string) => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<"codices" | "leaders" | null>(null);
  const level = orbitalLevel(state.techsResearched ?? []);
  const nextNode = ORBITAL_TREE.find((n) => n.unlocksLevel === level + 1) ?? null;
  const job = nextNode ? state.researchJobs.find((j) => j.techId === nextNode.id && j.status === "researching") ?? null : null;
  const leaderOnIt = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;
  const nowG = ORBITAL_GAINS[level];
  const nextG = nextNode ? ORBITAL_GAINS[level + 1] : null;
  const rows: NowNextRow[] = [
    { labelKey: "orbital.attr.pull", label: "Belt cutting rate", format: "mult", tone: "up", now: nowG.pullMult, next: nextG ? nextG.pullMult : null },
    { labelKey: "orbital.attr.hold", label: "Hold size on belt runs", format: "mult", tone: "up", now: nowG.holdMult, next: nextG ? nextG.holdMult : null },
  ];
  return (
    <div id="lab-orbital-research" className="mt-4 rounded-xl border border-sky-400/20 bg-sky-400/5 p-3" data-testid="orbital-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-sky-200">{t("orbital.title", "🛰️ Orbital")} <span className="text-xs font-normal text-gray-400">{t("orbital.sub", "— the belt line")}</span></h4>
        <span className="text-[11px] font-semibold text-sky-100" data-testid="orbital-level">{t("orbital.level", "Level {n} of {max}", { n: level, max: ORBITAL_MAX_LEVEL })}</span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-gray-400">{t("orbital.intro", "Each level makes a ship working the asteroid belts better two ways: her cutters pull faster, and her hold carries more of the dig. Researched like any Lab line: Codices + a Leader's time.")}</p>
      <NowNextTable rows={rows} maxed={!nextNode} testId="nownext-orbital" />
      {job ? (
        <div className="mt-2">
          <ResearchProgress job={job} now={now} leaderLabel={leaderOnIt ? <>🫂 {leaderName(t, leaderOnIt)}</> : undefined} />
        </div>
      ) : nextNode ? (
        <div className="mt-2">
          <CodicesLedgerLine held={state.codices} cost={nextNode.codicesCost} />
          <button
            type="button"
            data-testid="orbital-appoint"
            onClick={() => {
              sound.click();
              if (state.codices < nextNode.codicesCost) {
                setHint("codices");
              } else if (freeLeaders.length === 0) {
                setHint("leaders");
              } else {
                setHint(null);
                onBeginResearch(nextNode.id, freeLeaders[0].id);
              }
            }}
            className={`${BTN_SECONDARY} w-full border-sky-300/60 bg-sky-400/20 text-sky-100 hover:bg-sky-400/30`}
          >
            {t("orbital.appoint", "Appoint {name} — research Level {n} ({cost} 📜)", { name: freeLeaders[0]?.name ?? t("rviews.satALeader", "a Leader"), n: level + 1, cost: nextNode.codicesCost })}
          </button>
          {hint === "codices" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintCodices", "Out of Codices — you need {cost} 📜 but have {have}. Earn more through clean recoveries and deeds.", { cost: nextNode.codicesCost, have: state.codices })}
            </p>
          )}
          {hint === "leaders" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintLeaders", "No free Leader right now — free one up in the Lab, then appoint them here.")}
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 text-[11px] font-medium text-sky-100">{t("orbital.maxed", "Orbital stands at its highest level — still hands, deep cuts, and holds packed like vaults.")}</p>
      )}
    </div>
  );
}

/* ============================================================================
   ORBITAL WATCH — the Lab's satellite restoration line (design/satellites.md).
   One card per covered node (rim + Chorus heart — geography, never authored):
   dish status, what the sky over that ground reveals today, and the next
   climb. Climbs flow through onBeginResearch with the satellite tech id; the
   engine routes them to the no-acceleration, no-count research path.
   ========================================================================== */
function SatelliteSection({ state, now, freeLeaders, onBeginResearch }: {
  state: GameState; now: number; freeLeaders: Leader[]; onBeginResearch: (techId: string, leaderId: string) => void;
}) {
  const t = useT();
  const circuit = useMemo(
    () => generateAtlas({ worldId: WORLD_CONFIG_PUBLIC.worldId, raceId: WORLD_CONFIG_PUBLIC.raceLock }),
    [],
  );
  const ids = useMemo(() => coveredNodeIds(WORLD_CONFIG_PUBLIC.worldId), []);
  const awake = ids.filter((id) => satelliteStage(state, id) > 0).length;
  return (
    <div className="mt-4 rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-cyan-200">
          {t("rviews.satTitle", "🛰️ Orbital Watch")}{" "}
          <span className="text-xs font-normal text-gray-400">{t("rviews.satSub", "— restore the sky, one satellite at a time")}</span>
        </h4>
        <span className="text-[11px] text-cyan-200/70">{t("rviews.satAwake", "{n}/{total} awake", { n: awake, total: ids.length })}</span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
        {t("rviews.satIntro", "Every season the constellation resets to ~50% functional. Bring a satellite online, then climb it through stages 1–3: Online sounds the alarm on arrivals · Tracking names who and roughly how many · Full picture reveals amounts and troop types. A climb costs 📜 Codices + research time — no time token can hasten the sky.")}
      </p>
      <div className="mt-2 grid gap-2 md:grid-cols-2 lg:grid-cols-3">
        {ids.map((id) => {
          const node = nodeById(circuit, id);
          return (
            <SatelliteResearchCard
              key={id}
              state={state}
              now={now}
              nodeId={id}
              nodeName={node?.name ?? id}
              freeLeaders={freeLeaders}
              onBeginResearch={onBeginResearch}
            />
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   SATELLITE RESEARCH CARD — one satellite's full research surface, exported
   for the window framework (owner 2026-10-01: tap a satellite on the circuit
   map → research window opens right there). The SAME card the Lab's
   SatelliteSection renders — one component, two homes, zero drift.
   ========================================================================== */
export function SatelliteResearchCard({ state, now, nodeId, nodeName, freeLeaders, onBeginResearch }: {
  state: GameState; now: number; nodeId: string; nodeName: string;
  freeLeaders: Leader[]; onBeginResearch: (techId: string, leaderId: string) => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<"codices" | "leaders" | null>(null);
  const stage = satelliteStage(state, nodeId);
  const intel = satelliteIntelFor(state, nodeId);
  const nextStage = stage < 3 ? ((stage + 1) as 1 | 2 | 3) : null;
  const techId = nextStage ? satelliteTechId(nodeId, nextStage) : null;
  const next = nextStage ? satelliteTechFor(nodeId, nextStage) : null;
  const job = techId ? state.researchJobs.find((j) => j.techId === techId && j.status === "researching") ?? null : null;
  const leaderOnIt = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;
  const revealFor = (i: "none" | "presence" | "identity" | "full") =>
    i === "none"
      ? t("circuit.satRevealNone", "Nothing — arrivals are fully invisible: no alarm, no ping.")
      : i === "presence"
        ? t("circuit.satRevealPresence", "An alarm when someone arrives here — but not who.")
        : i === "identity"
          ? t("circuit.satRevealIdentity", "An alarm that names who arrived, and roughly how many — but not what they bring.")
          : t("circuit.satRevealFull", "The full picture: amounts and troop types on every arrival.");
  return (
    <div className="rounded-lg border border-white/10 bg-black/30 p-2.5">
      <div className="flex items-center justify-between gap-1">
        <span className="text-sm font-semibold text-white">
          <span
            className="me-1.5 inline-block h-2.5 w-2.5 rounded-full"
            style={{ background: stage > 0 ? SATELLITE_COLORS.activeFill : SATELLITE_COLORS.dormantFill }}
          />
          {nodeName}
        </span>
        <span className="flex gap-0.5" role="img" aria-label={t("rviews.satStageAria", "Stage {stage} of 3", { stage })}>
          {[1, 2, 3].map((s) => (
            <span
              key={s}
              className="flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold"
              style={s <= stage
                ? { background: SATELLITE_COLORS.activeFill, color: SATELLITE_COLORS.activeInk }
                : { background: "rgba(255,255,255,0.08)", color: "#9ca3af" }}
            >
              {s}
            </span>
          ))}
        </span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
        <b className="text-gray-200">{t("rviews.satReveals", "Reveals:")}</b> {revealFor(intel)}
      </p>
      {nextStage !== null && (
        <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
          <b className="text-cyan-100">{t("rviews.satNextReveals", "Next stage reveals:")}</b> {revealFor(satelliteIntelForStage(nextStage))}
        </p>
      )}
      {job && (
        <>
          <ResearchProgress job={job} now={now} barClass="bg-cyan-400" leaderLabel={leaderOnIt ? <>🫂 {leaderName(t, leaderOnIt)}</> : undefined} />
          <p className="mt-1 text-[10px] text-cyan-200/60">{t("rviews.satNoHasten", "The sky opens on research time alone — no token hastens it.")}</p>
        </>
      )}
      {next && !job && (
        <div className="mt-2">
          <CodicesLedgerLine held={state.codices} cost={next.codicesCost} />
          <button
            onClick={() => {
              sound.click();
              if (state.codices < next.codicesCost) {
                setHint("codices");
              } else if (freeLeaders.length === 0) {
                setHint("leaders");
              } else {
                setHint(null);
                onBeginResearch(techId!, freeLeaders[0].id);
              }
            }}
            className={`${BTN_SECONDARY} w-full border-cyan-300/60 bg-cyan-400/20 text-cyan-100 hover:bg-cyan-400/30`}
          >
            {stage === 0
              ? t("rviews.satAppoint", "Appoint {name} — bring it online ({cost} 📜)", { name: freeLeaders[0]?.name ?? t("rviews.satALeader", "a Leader"), cost: next.codicesCost })
              : t("rviews.satAppointStage", "Appoint {name} — climb to stage {stage} ({cost} 📜)", { name: freeLeaders[0]?.name ?? t("rviews.satALeader", "a Leader"), stage: nextStage ?? 3, cost: next.codicesCost })}
          </button>
          {hint === "codices" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintCodices", "Out of Codices — you need {cost} 📜 but have {have}. Earn more through clean recoveries and deeds.", { cost: next.codicesCost, have: state.codices })}
            </p>
          )}
          {hint === "leaders" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintLeaders", "No free Leader right now — free one up in the Lab, then appoint them here.")}
            </p>
          )}
        </div>
      )}
      {stage === 3 && <p className="mt-1 text-[11px] text-cyan-200/80">{t("rviews.satComplete", "Full picture — this sky is yours.")}</p>}
    </div>
  );
}

function TechNode({ tech, done, inProg, available, now, job, leader, codices, freeLeaders, onBeginResearch }: {
  tech: (typeof TECH_TREE)[number]; done: boolean; inProg: boolean; available: boolean; now: number;
  job: GameState["researchJobs"][number] | null; leader: Leader | null; codices: number;
  freeLeaders: Leader[]; onBeginResearch: (techId: string, leaderId: string) => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<"codices" | "leaders" | null>(null);
  const canAfford = codices >= tech.codicesCost;
  const hasLeader = freeLeaders.length > 0;
  const prv = TECH_TREE.filter((t) => t.domain === tech.domain).find((n) => n.index === tech.index - 1);
  const alignedFree = freeLeaders.find((l) => engineHelpers.aligns(l, tech.id));
  return (
    <div className={`rounded-lg border p-2.5 ${done ? "border-ember/40 bg-ember/10" : inProg ? "border-purple-400/40 bg-purple-400/10" : available ? "border-amber-400/40 bg-amber-400/5" : "border-white/10 bg-black/30 opacity-80"}`}>
      <div className="flex items-center justify-between gap-1">
        <span className={`text-sm font-semibold ${done ? "text-ember-soft" : "text-white"}`}>{tech.icon} {techText(t, tech.id, "name", tech.name)}</span>
        {done ? <span className="text-xs text-ember-soft">✓</span> : <span className="text-xs text-purple-300">{t("rviews.codicesCost", "{n} 📜", { n: tech.codicesCost })}</span>}
      </div>
      <p className="mt-1 text-[11px] text-gray-400">{techText(t, tech.id, "description", tech.description)}</p>
      <p className="mt-1 text-[11px] font-medium text-amber-200">{t("rviews.effectLine", "Effect: {v}", { v: techText(t, tech.id, "effect", tech.effect) })}</p>
      {job && (
        <ResearchProgress
          job={job}
          now={now}
          leaderLabel={leader ? <>🫂 {leaderName(t, leader)} <span className="text-purple-300">({specialtyLabel(t, leader.specialty, engineHelpers.specialtyLabel(leader))})</span></> : undefined}
        />
      )}
      {done && <p className="mt-1 text-xs text-ember-soft/80">{t("rviews.researched", "Researched")}</p>}
      {!done && !inProg && available && (
        <div className="mt-2">
          <CodicesLedgerLine held={codices} cost={tech.codicesCost} />
          <button
            onClick={() => {
              sound.click();
              if (!canAfford) {
                setHint("codices");
              } else if (!hasLeader) {
                setHint("leaders");
              } else {
                setHint(null);
                onBeginResearch(tech.id, (alignedFree ?? freeLeaders[0]).id);
              }
            }}
            className={BTN_RESEARCH}
          >
            {t("rviews.appointLeader", "Appoint {name}", { name: alignedFree ? `✨ ${alignedFree.name}` : (freeLeaders[0]?.name ?? t("rviews.satALeader", "a Leader")) })}
          </button>
          {hint === "codices" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintCodices", "Out of Codices — you need {cost} 📜 but have {have}. Earn more through clean recoveries and deeds.", { cost: tech.codicesCost, have: codices })}
            </p>
          )}
          {hint === "leaders" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintLeaders", "No free Leader right now — free one up in the Lab, then appoint them here.")}
            </p>
          )}
          {alignedFree && <p className="mt-1 text-xs text-purple-300">{t("rviews.alignedMatch", "✨ {name} matches — faster + breakthrough", { name: alignedFree.name })}</p>}
        </div>
      )}
      {!done && !inProg && !available && (
        <p className="mt-1 text-xs text-text-3">{tech.index === 0 ? t("rviews.earnToBegin", "Earn 📜 Codices to begin") : t("rviews.unlockFirst", "Unlock {name} first", { name: prv ? prv.name : t("rviews.prevTech", "the previous tech") })}</p>
      )}
    </div>
  );
}

/* ---------------- the hidden glyph row (no header, no tooltip, no hint) ---------------- */
// A revelation node renders ONLY once the server made it visible. Before that
// moment nothing exists here — no grayed node, no lock, no copy. In progress
// it shows the glyph + a quiet "… ✍️" with the standard progress bar, still
// nameless. No Tooltip anywhere on this branch, by design.
function RevelationNode({ node, done, inProg, available, now, job, leader, codices, freeLeaders, onBeginResearch }: {
  node: (typeof REVELATION_TREE)[number]; done: boolean; inProg: boolean; available: boolean; now: number;
  job: GameState["researchJobs"][number] | null; leader: Leader | null; codices: number;
  freeLeaders: Leader[]; onBeginResearch: (techId: string, leaderId: string) => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<"codices" | "leaders" | null>(null);
  const canAfford = codices >= node.codicesCost;
  const hasLeader = freeLeaders.length > 0;
  return (
    <div className={`rounded-lg border p-2.5 ${done ? "border-white/10 bg-white/5" : inProg ? "border-white/15 bg-white/5" : "border-white/10 bg-black/30"}`}>
      <div className="flex items-center justify-between gap-1">
        <span className="text-sm font-semibold text-white">{node.glyph}{inProg ? " … ✍️" : done ? ` ${techText(t, node.id, "name", node.name)}` : available ? ` ${techText(t, node.id, "name", node.name)}` : ""}</span>
        {done ? <span className="text-xs text-text-3">✓</span> : <span className="text-xs text-text-3">{t("rviews.codicesCost", "{n} 📜", { n: node.codicesCost })}</span>}
      </div>
      {(done || available || inProg) && <p className="mt-1 text-[11px] text-gray-400">{techText(t, node.id, "description", node.description)}</p>}
      {job && (
        <ResearchProgress
          job={job}
          now={now}
          barClass="bg-white/40"
          leaderLabel={leader ? <>🫂 {leaderName(t, leader)}</> : <span aria-hidden="true">✍️</span>}
        />
      )}
      {!done && !inProg && available && (
        <div className="mt-2">
          <CodicesLedgerLine held={codices} cost={node.codicesCost} />
          <button
            onClick={() => {
              sound.click();
              if (!canAfford) {
                setHint("codices");
              } else if (!hasLeader) {
                setHint("leaders");
              } else {
                setHint(null);
                onBeginResearch(node.id, freeLeaders[0].id);
              }
            }}
            className={`${BTN_SECONDARY} w-full border-white/30 bg-white/10 text-gray-100 hover:bg-white/20`}
          >
            {t("rviews.appointLeader", "Appoint {name}", { name: freeLeaders[0]?.name ?? t("rviews.satALeader", "a Leader") })}
          </button>
          {hint === "codices" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintCodices", "Out of Codices — you need {cost} 📜 but have {have}. Earn more through clean recoveries and deeds.", { cost: node.codicesCost, have: codices })}
            </p>
          )}
          {hint === "leaders" && (
            <p className="mt-1 text-[11px] text-amber-200">
              {t("rviews.hintLeaders", "No free Leader right now — free one up in the Lab, then appoint them here.")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- Leaders roster (XP / leveling / specialization) ---------------- */

// Per-session record of L3-specialization modals the player has dismissed, so
// the milestone modal "appears once" (and the card button re-opens it). Lives
// at module scope so switching Lab sub-views doesn't re-pop a dismissed offer.
const dismissedSpecModals = new Set<string>();

const ATTRS: { id: "research" | "economy" | "combat" | "engineering"; label: string; icon: string; does: string }[] = [
  { id: "research", label: "research", icon: "🔬", does: "Speeds this Leader's research projects (4% per point)." },
  { id: "economy", label: "economy", icon: "💰", does: "Tends the colony's yield — embers and supplies (1% per point, colony-wide)." },
  { id: "combat", label: "combat", icon: "⚔️", does: "Sharper field leadership — survivors fight harder (1% per point, colony-wide)." },
  { id: "engineering", label: "engineering", icon: "🔧", does: "Makes the Workshop's work go further (crafting −0.5% per point, colony-wide)." },
];

export function LeadersView({ state, now, onAllocatePoint, onChooseSpec }: {
  state: GameState; now: number;
  onAllocatePoint: (leaderId: string, attr: "research" | "economy" | "combat" | "engineering") => void;
  onChooseSpec: (leaderId: string, path: "scholar" | "marshal" | "quartermaster") => void;
}) {
  const t = useT();
  const slots = engineHelpers.leaderSlots(state);
  const active = state.leaders.filter((l) => l.status !== "lost");
  // ---- Level-3 specialization modal state ----
  const [specId, setSpecId] = useState<string | null>(null);
  const [allocFor, setAllocFor] = useState<Leader | null>(null);

  // Auto-open the ONE-TIME specialization modal the first time any Leader hits
  // Level 3 with the choice still pending. Dismissing it once keeps it closed
  // this session; the card's Specialization button re-opens it.
  useEffect(() => {
    if (specId) {
      const l = state.leaders.find((x) => x.id === specId);
      if (!l) setSpecId(null);
      return;
    }
    const eligible = state.leaders.find(
      (l) => engineHelpers.leaderLevel(l) >= engineHelpers.milestone && !l.specialization && !dismissedSpecModals.has(l.id) && l.status !== "lost",
    );
    if (eligible) setSpecId(eligible.id);
  }, [state, specId]);

  const specLeader = specId ? state.leaders.find((l) => l.id === specId) ?? null : null;

  return (
    <div className="mt-5 rounded-2xl border border-white/10 bg-black/40 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tooltip content={tipT(t, "lab", "leaders", LAB_TIPS.leaders)}>
          <h3 className="font-semibold text-white">{t("rviews.councilTitle", "🫂 The Council")} <span className="text-xs font-normal text-gray-400">{t("rviews.councilSub", "— your named Leaders")}</span></h3>
        </Tooltip>
        <span className="text-xs text-gray-400">{t("rviews.slotsLabel", "Slots:")} <b className="text-white">{active.length}/{slots}</b></span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
        <Tooltip content={tipT(t, "lab", "leaderXp", LAB_TIPS.leaderXp)}>
          <span className="rounded-lg bg-white/5 border border-white/10 px-2 py-1 text-gray-300">{t("rviews.xpChip", "⭐ XP")} <b className="text-amber-200">{t("rviews.xpDaily", "{n}/day", { n: engineHelpers.dailyCap })}</b> {t("rviews.xpSharedCap", "shared cap")}</span>
        </Tooltip>
        {engineHelpers.leaderSlots(state) > 0 && (
          <span className="text-[11px] text-text-3">{t("rviews.leadersEarnNote", "Leaders earn XP from research, breakthroughs, surviving surprises & deep runs — then choose a path at Level 3.")}</span>
        )}
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {state.leaders.map((l) => {
          const job = l.assignment ? state.researchJobs.find((j) => j.techId === l.assignment && j.status === "researching") : null;
          return (
            <LeaderCard key={l.id} leader={l} job={job} now={now} onAllocate={() => setAllocFor(l)} onOpenSpec={() => setSpecId(l.id)} />
          );
        })}
        {active.length < slots && (
          <div className="rounded-xl border border-dashed border-white/15 dial-plate text-center text-xs text-text-3">
            <div className="text-2xl">🕊️</div>
            {t("rviews.emptySeatA", "An empty seat. ")}<span className="text-purple-300">{t("rviews.emptySeatB", "Earn it")}</span>{t("rviews.emptySeatC", " — a deep clean recovery rescues a scholar into the Council.")}
          </div>
        )}
      </div>

      {specLeader && (
        <SpecializationModal
          leader={specLeader}
          onPick={(path) => { onChooseSpec(specLeader.id, path); }}
          onClose={() => { dismissedSpecModals.add(specLeader.id); setSpecId(null); sound.click(); }}
        />
      )}
      {allocFor && (
        <AllocateModal leader={allocFor} onPick={(attr) => { onAllocatePoint(allocFor.id, attr); setAllocFor(null); }} onClose={() => { setAllocFor(null); sound.click(); }} />
      )}
    </div>
  );
}

/* ---------------- one Leader card ---------------- */

function LeaderCard({ leader, job, now, onAllocate, onOpenSpec }: {
  leader: Leader; job: GameState["researchJobs"][number] | null; now: number;
  onAllocate: () => void; onOpenSpec: () => void;
}) {
  const t = useT();
  const level = engineHelpers.leaderLevel(leader);
  const xpToNext = engineHelpers.xpToNext(leader);
  const progress = engineHelpers.xpProgress(leader);
  const todayXp = engineHelpers.todayXp(leader);
  const pendingSpec = level >= engineHelpers.milestone && !leader.specialization;
  const spec = leader.specialization ? engineHelpers.specs.find((s) => s.id === leader.specialization) : null;
  const lost = leader.status === "lost";
  return (
    <div className={`rounded-xl border dial-plate ${lost ? "border-red-400/40 bg-red-400/5 opacity-60" : "border-white/10 bg-white/5"}`}>
      <div className="flex items-center justify-between gap-2">
        <Tooltip content={tipT(t, "lab", "leaderLevel", LAB_TIPS.leaderLevel)}>
          <span className="font-semibold text-white">{leaderName(t, leader)}</span>
        </Tooltip>
        <span className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${leader.status === "active" ? "bg-ember/15 text-ember-soft" : leader.status === "wounded" ? "bg-amber-400/15 text-amber-300" : "bg-red-400/15 text-red-300"}`}>{t(`rviews.status.${leader.status}`, leader.status)}</span>
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-2 text-xs">
        <span className="text-purple-300">{SPECIALTY_LABEL[leader.specialty]} <span className="text-text-3">{t("rviews.specialtyDomainLine", "→ {domain} line", { domain: SPECIALTY_DOMAIN[leader.specialty] })}</span></span>
        <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-bold text-amber-200">{t("rviews.levelShort", "Lv {n}", { n: level })}</span>
      </div>

      {/* XP bar */}
      <Tooltip content={tipT(t, "lab", "leaderXp", LAB_TIPS.leaderXp)}>
        <div className="mt-2">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>{t("rviews.xpTotal", "⭐ {n} XP", { n: Math.round(leader.xp) })}{leader.specialization ? t("rviews.xpBound", " · bound") : ""}</span>
            <span>{level >= 10 ? t("rviews.maxLevel", "MAX Lv 10") : xpToNext !== null ? t("rviews.xpToNext", "{n} XP → Lv {lvl}", { n: xpToNext, lvl: level + 1 }) : ""}</span>
          </div>
          <div className="mt-0.5 h-1.5 rounded bg-white/10">
            <div className="h-1.5 rounded bg-ember" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <div className="mt-0.5 text-end text-xs text-text-3">{t("rviews.todayXp", "today {a}/{b} XP", { a: todayXp, b: engineHelpers.dailyCap })}</div>
        </div>
      </Tooltip>

      {/* NOW → NEXT: what the next level grants, stated before it is
          earned (progression transparency) — +1 attribute point at
          every level; at the milestone the one-time path choice. */}
      {level < 10 && (
        <p className="mt-1 text-[11px] text-text-3" data-testid={`leader-next-${leader.id}`}>
          {level + 1 >= engineHelpers.milestone && !leader.specialization
            ? t("nownext.leaderNextSpec", "Level {n} grants: +1 attribute point · the path choice opens", { n: level + 1 })
            : t("nownext.leaderNext", "Level {n} grants: +1 attribute point", { n: level + 1 })}
        </p>
      )}

      {/* Specialization badge / pending button */}
      {spec ? (
        <Tooltip content={tipT(t, "lab", "specialization", LAB_TIPS.specialization)}>
          <div className={`mt-2 rounded-lg border px-2 py-1 text-[11px] font-semibold ${spec.accent}`}>
            {spec.icon} {spec.mandate} <span className="text-xs font-normal opacity-80">{t("rviews.boundPermanent", "— bound, permanent")}</span>
          </div>
        </Tooltip>
      ) : pendingSpec ? (
        <button onClick={() => { sound.click(); onOpenSpec(); }} className={`${BTN_SECONDARY} mt-2 w-full border-amber-300/60 bg-amber-400/15 text-amber-100 hover:bg-amber-400/25`}>
          {t("rviews.choosePath", "🧭 Level 3 — choose a path (Scholar · Marshal · Quartermaster)")}
        </button>
      ) : null}

      {/* Attributes + allocate */}
      <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] text-gray-400">
        <span>{t("rviews.attrResearch", "🔬 research {n}", { n: leader.attributes.research })}</span>
        <span>{t("rviews.attrEconomy", "💰 economy {n}", { n: leader.attributes.economy })}</span>
        <span>{t("rviews.attrCombat", "⚔️ combat {n}", { n: leader.attributes.combat })}</span>
        <span>{t("rviews.attrEngineering", "🔧 engineering {n}", { n: leader.attributes.engineering })}</span>
      </div>
      {leader.unspentPoints > 0 && (
        <button onClick={() => { sound.click(); onAllocate(); }} className={`${BTN_PRIMARY} mt-2 w-full`}>
          {t("rviews.allocatePoints", "● +{n} {unit} to allocate", { n: leader.unspentPoints, unit: leader.unspentPoints > 1 ? t("rviews.points", "points") : t("rviews.point", "point") })}
        </button>
      )}

      <div className="mt-2 text-[11px]">
        {job && leader.assignment ? (
          <span className="text-purple-200">{t("rviews.researching", "📚 Researching:")} {engineHelpers.techName(leader.assignment)} · <Bdi dir="ltr">{fmtDuration(t, Math.max(0, job.startedAt + job.durationMs - now))}</Bdi> {t("rviews.timeLeft", "left")}</span>
        ) : (
          <span className="text-text-3">{t("rviews.freeToAppoint", "Free to appoint")}</span>
        )}
      </div>
      <div className="mt-1 text-[11px] text-text-3">{t("rviews.leaderStats", "✨ {a} breakthroughs · 📜 {b} codices", { a: leader.breakthroughs, b: leader.codicesEarned })}</div>
      {leader.history.length > 0 && (
        <div className="mt-2 max-h-20 overflow-y-auto space-y-0.5 border-t border-white/10 pt-1.5 text-xs text-text-3">
          {leader.history.slice(-4).map((h, i) => <div key={i}>• {h}</div>)}
        </div>
      )}
    </div>
  );
}

/* ---------------- Level-3 specialization modal (one-time choice) ---------------- */

function SpecializationModal({ leader, onPick, onClose }: {
  leader: Leader; onPick: (path: "scholar" | "marshal" | "quartermaster") => void; onClose: () => void;
}) {
  const t = useT();
  const chosen = leader.specialization ? engineHelpers.specs.find((s) => s.id === leader.specialization) : null;
  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-black/70 p-4" onClick={onClose}>
      <div className="my-auto max-w-lg rounded-2xl border border-amber-400/30 bg-[#0b0e16] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">{t("rviews.specTitle", "🧭 {name} — Level {lvl}", { name: leaderName(t, leader), lvl: engineHelpers.leaderLevel(leader) })}</h3>
          <button onClick={onClose} className={BTN_CLOSE}>{t("rviews.close", "Close")}</button>
        </div>
        {chosen ? (
          <div className="mt-3">
            <p className="text-sm text-gray-300">{t("rviews.alreadyWalksA", "This Leader already walks the ")}<b className={chosen.accent.split(" ")[2] || "text-amber-200"}>{chosen.icon} {specText(t, chosen.id, "mandate", chosen.mandate)}</b>{t("rviews.alreadyWalksB", ".")}</p>
            <div className={`mt-2 rounded-xl border p-3 ${chosen.accent}`}>
              <p className="text-xs">{specText(t, chosen.id, "blurb", chosen.blurb)}</p>
              <ul className="mt-2 space-y-1 text-xs">{chosen.effects.map((e, i) => <li key={e}>• {specText(t, chosen.id, `effect${i + 1}`, e)}</li>)}</ul>
            </div>
            <p className="mt-3 text-xs text-text-3">{t("rviews.oneTimeChoice", "A one-time choice — permanent, and the other two paths are closed for this Leader.")}</p>
          </div>
        ) : (
          <>
            <p className="mt-2 text-sm text-gray-300">{t("rviews.pickMandate", "One choice, made permanent. Pick the mandate this Leader will carry — the other two close forever.")}</p>
            <div className="mt-3 space-y-2">
              {engineHelpers.specs.map((s) => (
                <button key={s.id} onClick={() => { sound.click(); onPick(s.id); }} className="min-h-tap w-full rounded-xl border border-white/15 bg-white/5 p-3 text-start transition-all hover:border-amber-400/50 hover:bg-white/10 active:scale-[0.99] active:brightness-90">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{s.icon}</span>
                    <span className="font-semibold text-white">{specText(t, s.id, "mandate", s.mandate)}</span>
                  </div>
                  <p className="mt-1 text-xs text-gray-400">{specText(t, s.id, "blurb", s.blurb)}</p>
                  <ul className="mt-1.5 space-y-0.5 text-xs">{s.effects.map((e, i) => <li key={e} className="text-amber-200/90">• {specText(t, s.id, `effect${i + 1}`, e)}</li>)}</ul>
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-text-3">{t("rviews.earnedByPlay", "Earned entirely by play — XP, then the choice. This is progression, never something to buy.")}</p>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------- attribute allocation modal ---------------- */

function AllocateModal({ leader, onPick, onClose }: {
  leader: Leader; onPick: (attr: "research" | "economy" | "combat" | "engineering") => void; onClose: () => void;
}) {
  const t = useT();
  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-black/70 p-4" onClick={onClose}>
      <div className="my-auto max-w-md rounded-2xl border border-amber-400/30 bg-[#0b0e16] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">{t("rviews.allocateTitle", "🎖️ Allocate {name}'s point", { name: leader.name })}</h3>
          <button onClick={onClose} className={BTN_CLOSE}>{t("rviews.close", "Close")}</button>
        </div>
        <p className="mt-2 text-sm text-gray-300">{t("rviews.allocYouHave", "You have ")}<b className="text-amber-200">{leader.unspentPoints}</b>{t("rviews.allocUnspent", " unspent ")}{leader.unspentPoints > 1 ? t("rviews.points", "points") : t("rviews.point", "point")}{t("rviews.allocRest", " from leveling. Put one into the craft YOU want to grow.")}</p>
        <div className="mt-3 space-y-2">
          {ATTRS.map((a) => (
            <button key={a.id} onClick={() => { sound.click(); onPick(a.id); }} className="min-h-tap w-full rounded-xl border border-white/15 bg-white/5 p-3 text-start transition-all hover:border-amber-400/50 hover:bg-white/10 active:scale-[0.99] active:brightness-90">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">{a.icon} {t(`rviews.attrLabel.${a.id}`, a.label)}</span>
                <span className="text-sm text-amber-200">{leader.attributes[a.id]} <span className="text-text-3">→ {leader.attributes[a.id] + 1}</span></span>
              </div>
              <p className="mt-1 text-xs text-gray-400">{t(`rviews.attrDoes.${a.id}`, a.does)}</p>
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-text-3">{t("rviews.allocFooter", "Every level grants exactly 1 point. No purchase, no shortcut — growth is earned through play.")}</p>
      </div>
    </div>
  );
}

export type { ReactNode };
/** Scout probe research + building + launch UI (owner 2026-10-02).
 *  Follows the tap-to-explain pattern: every button always tappable, tap shows
 *  inline hint naming the missing requirement. */
export function ScoutProbeCard({ state, now, freeLeaders, onBeginResearch, onBuildProbe, onLaunchProbe, onCollectProbe }: {
  state: GameState; now: number;
  freeLeaders: Leader[]; onBeginResearch: (techId: string, leaderId: string) => void;
  onBuildProbe: () => void; onLaunchProbe: (serverId: string) => void; onCollectProbe: (probeId: string) => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<string | null>(null);
  const [serverId, setServerId] = useState("");
  const wm = state.worldMap;
  const researched = wm?.scoutTechResearched ?? false;
  const techId = "scout-probes";
  const job = state.researchJobs.find((j) => j.techId === techId && j.status === "researching") ?? null;
  const leaderOnIt = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;

  if (!researched && !job) {
    return (
      <div className="rounded-lg border border-white/10 bg-black/30 p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-white">🔭 {t("rviews.scoutProbe", "Scout Probes")}</span>
          <span className="text-[10px] text-gray-400">10 📜</span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-gray-400">
          {t("rviews.scoutProbeDesc", "One-time eyes on distant worlds. Research once, then build probes (500 supplies each) to scan planets for colony counts.")}
        </p>
        <div className="mt-2">
          <CodicesLedgerLine held={state.codices} cost={10} />
          <button
            onClick={() => {
              sound.click();
              if (state.codices < 10) {
                setHint("codices");
              } else if (freeLeaders.length === 0) {
                setHint("leaders");
              } else {
                setHint(null);
                onBeginResearch(techId, freeLeaders[0].id);
              }
            }}
            className={`${BTN_SECONDARY} w-full border-cyan-300/60 bg-cyan-400/20 text-cyan-100 hover:bg-cyan-400/30`}
          >
            {t("rviews.appointLeader", "Appoint Leader")}
          </button>
          {hint === "codices" && (
            <p className="mt-1 text-[10px] text-amber-200">
              {t("rviews.needCodices", "Needs 10 📜 Codices. You have {n} — earn more through clean recoveries and deeds.", { n: state.codices })}
            </p>
          )}
          {hint === "leaders" && (
            <p className="mt-1 text-[10px] text-amber-200">
              {t("rviews.needLeader", "Needs a free Leader. All your Leaders are busy or recovering.")}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (job) {
    return (
      <div className="rounded-lg border border-white/10 bg-black/30 p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-white">🔭 {t("rviews.scoutProbe", "Scout Probes")}</span>
          <span className="text-[10px] text-cyan-200">{t("rviews.researching", "Researching")}</span>
        </div>
        <ResearchProgress job={job} now={now} barClass="bg-cyan-400" leaderLabel={leaderOnIt ? <>🫂 {leaderName(t, leaderOnIt)}</> : undefined} />
      </div>
    );
  }

  // Researched — full probe management: build, launch, in-flight, reports
  const probes = wm?.probes ?? 0;
  const inflight = wm?.inflight ?? [];
  const reports = wm ? Object.values(wm.reports) : [];
  const canBuild = state.resources.supplies >= 500;
  return (
    <div className="rounded-lg border border-white/10 bg-black/30 p-2.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-white">🔭 {t("rviews.scoutProbe", "Scout Probes")}</span>
        <span className="text-[10px] text-emerald-200">{t("rviews.researched", "Researched")}</span>
      </div>

      {/* Inventory + build */}
      <SuppliesLedgerLine held={Math.floor(state.resources.supplies)} cost={500} />
      <div className="mt-2 flex items-center justify-between">
        <p className="text-[11px] text-gray-400">
          {t("rviews.probesHave", "Probes ready:")} <b className="text-white">{probes}</b>
        </p>
        <button
          onClick={() => {
            sound.click();
            if (!canBuild) {
              setHint("supplies");
            } else {
              setHint(null);
              onBuildProbe();
            }
          }}
          className={`${BTN_SECONDARY} shrink-0 border-cyan-300/60 bg-cyan-400/20 text-cyan-100 hover:bg-cyan-400/30`}
        >
          {t("rviews.buildProbe", "Build probe (500 supplies)")}
        </button>
      </div>
      {hint === "supplies" && (
        <p className="mt-1 text-[10px] text-amber-200">
          {t("rviews.needSupplies", "Needs 500 supplies. You have {n}.", { n: Math.floor(state.resources.supplies) })}
        </p>
      )}

      {/* Launch */}
      <div className="mt-2">
        <p className="text-[11px] font-semibold text-gray-300">{t("rviews.launchProbe", "Launch probe")}</p>
        <div className="mt-1 flex gap-1">
          <input
            value={serverId}
            onChange={(e) => setServerId(e.target.value)}
            placeholder={t("rviews.serverIdPlaceholder", "Target planet / server")}
            className="min-h-tap min-w-0 flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-gray-500"
          />
          <button
            onClick={() => {
              sound.click();
              if (probes < 1) {
                setHint("noprobe");
              } else if (!serverId.trim()) {
                setHint("noserver");
              } else {
                setHint(null);
                onLaunchProbe(serverId.trim());
                setServerId("");
              }
            }}
            className={`${BTN_SECONDARY} shrink-0 border-cyan-300/60 bg-cyan-400/20 text-cyan-100 hover:bg-cyan-400/30`}
          >
            {t("rviews.launch", "Launch")}
          </button>
        </div>
        {hint === "noprobe" && (
          <p className="mt-1 text-[10px] text-amber-200">{t("rviews.needProbe", "Build a probe first.")}</p>
        )}
        {hint === "noserver" && (
          <p className="mt-1 text-[10px] text-amber-200">{t("rviews.needServer", "Name the target planet first.")}</p>
        )}
      </div>

      {/* In-flight */}
      {inflight.length > 0 && (
        <div className="mt-2">
          <p className="text-[11px] font-semibold text-gray-300">{t("rviews.inflight", "In flight ({n})", { n: inflight.length })}</p>
          <div className="mt-1 space-y-1">
            {inflight.map((p) => {
              const ready = p.status === "returned" || now >= p.returnsAt;
              const msLeft = Math.max(0, p.returnsAt - now);
              return (
                <div key={p.id} className="rounded bg-white/5 px-2 py-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-gray-300">
                      {p.targetServerId} · {ready ? (
                        <span className="text-emerald-300">{t("rviews.probeReady", "Ready")}</span>
                      ) : (
                        <Bdi dir="ltr">{fmtDuration(t, msLeft)}</Bdi>
                      )}
                    </span>
                    {ready && p.status === "inflight" && (
                      <button
                        onClick={() => { sound.click(); onCollectProbe(p.id); }}
                        className={`${BTN_SECONDARY} border-emerald-300/60 bg-emerald-400/20 px-3 text-emerald-100 hover:bg-emerald-400/30`}
                      >
                        {t("rviews.collect", "Collect")}
                      </button>
                    )}
                  </div>
                  {!ready && <ProbeProgress launchedAt={p.launchedAt} returnsAt={p.returnsAt} now={now} />}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Reports */}
      {reports.length > 0 && (
        <div className="mt-2">
          <p className="text-[11px] font-semibold text-gray-300">{t("rviews.reports", "Reports ({n})", { n: reports.length })}</p>
          <div className="mt-1 space-y-1">
            {reports.map((r) => (
              <div key={r.id} className="rounded bg-white/5 px-2 py-1 text-[11px] text-gray-300">
                <b className="text-white">{r.serverId}</b>
                {": "}
                {t("rviews.reportLine", "{players} players, {colonies} colonies ({abandoned} abandoned)", {
                  players: r.playerCount, colonies: r.colonyCount, abandoned: r.abandonedCount,
                })}
              </div>
            ))}
          </div>
          <p className="mt-1 text-[10px] text-gray-500">{t("rviews.reportDisclaimer", "Odds, not guarantees — a probe never says whether loot remains.")}</p>
        </div>
      )}
    </div>
  );
}
