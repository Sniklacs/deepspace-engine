// SANCTUARY TAB — the Samitra Sanctuary page (owner 2026-10-22: the
// game's hospital gets its own module, its own page, its own door).
// The page is the house: the ward with its ledgered capacity, the
// admissions desk (the Ledger Rule served before any tap), the
// keeper's post, and the house's own four-line research tree with
// progress bars — the game's laws, kept: every action has a button,
// gated buttons explain in one line beside a Go button, and quantity
// inputs open empty.
import { useState } from "react";
import type { GameState } from "../game/types";
import {
  SANCTUARY_CONFIG,
  SANCTUARY_LINES,
  SANCTUARY_MAX_LEVEL,
  bendLevel,
  currentKeeperXp,
  healCostPerTroop,
  healTimeMs,
  keeperXpOf,
  nextResearchStep,
  patientsIn,
  sanctuaryCapacity,
  sanctuaryKeeperId,
  sanitizeSanctuary,
  type SanctuaryLineId,
} from "../game/war/sanctuary";
import { escortCandidates } from "../game/escort";
import { cohortWounded } from "../game/war/wounds";
import { cohortRank } from "../game/war/troop-xp";
import { rankName } from "../game/war/troop-ranks";
import { label as troopLabel } from "../game/war/troops";
import PageBanner from "./PageBanner";
import { BuildingTierCard } from "./BuildingTierCard";
import { useT } from "./i18n/I18n";

function fmtLeft(ms: number): string {
  if (ms <= 0) return "now";
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

export default function SanctuaryTab({
  state,
  now,
  onAssignKeeper,
  onAdmit,
  onResearch,
  onBuildTier,
  onGoCradle,
}: {
  state: GameState;
  now: number;
  onAssignKeeper?: (heroId: string | null) => void;
  onAdmit?: (cohortId: string, count: number) => void;
  onResearch?: (lineId: SanctuaryLineId) => void;
  /** BUILDING TIERS: raise the Sanctuary's tier. */
  onBuildTier?: (id: import("../game/building-tiers").ColonyBuildingId) => void;
  onGoCradle?: () => void;
}) {
  const t = useT();
  const house = sanitizeSanctuary(state.sanctuary);
  const cap = sanctuaryCapacity(state);
  const inside = patientsIn(house);
  const roster = state.troops?.home?.roster;
  const woundedCohorts = (roster?.cohorts ?? [])
    .filter((c) => c.count > 0 && cohortWounded(c) > 0)
    .map((c) => ({ cohort: c, wounded: cohortWounded(c), rank: cohortRank(c) }));
  const supplies = Math.floor(state.resources.supplies);
  // The keeper post is the ONE assignment system's "sanctuary" field
  // (escort.ts) — the candidates are the escort roster, the holder is
  // the assignment; this page's own record only keeps his seasoning.
  const candidates = escortCandidates(state);
  const keeperId = sanctuaryKeeperId(state);
  const keeper = keeperId ? (candidates.find((h) => h.id === keeperId) ?? null) : null;
  const keeperXp = currentKeeperXp(state);
  const bends = bendLevel(state);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [gate, setGate] = useState<string | null>(null);

  const goToResearch = () => {
    document.getElementById("sanctuary-research")?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  return (
    <div className="space-y-4 pb-8" data-testid="sanctuary-tab">
      <PageBanner
        image="/art/pages/sanctuary-banner.webp"
        raceId={state.race}
        skinDir="sanctuary"
        focal="center 30%"
        title={t("sanctuary.title", "The Samitra Sanctuary")}
        sub={t("sanctuary.sub", "The hospital. The wounded come home here — and walk out whole.")}
      />

      {/* THE WARD — capacity, ledgered */}
      <section className="rounded-xl border border-zinc-700/60 bg-zinc-900/60 dial-plate" aria-label={t("sanctuary.ward", "The Ward")} data-testid="sanctuary-ward">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-bold text-teal-100">{t("sanctuary.ward", "The Ward")}</h2>
          <p className="text-sm text-zinc-300" data-testid="sanctuary-capacity">
            <span className="font-bold text-white">{inside}</span>
            {" / "}
            <span>{cap}</span>
            <span className="text-zinc-500"> {t("sanctuary.beds", "beds taken")}</span>
          </p>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-teal-400/80" style={{ width: `${cap > 0 ? Math.min(100, (inside / cap) * 100) : 0}%` }} />
        </div>
        {house.jobs.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500" data-testid="sanctuary-ward-empty">
            {t("sanctuary.wardEmpty", "The ward stands empty — nobody is hurt. That is the best report a hospital can give.")}
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {house.jobs.map((j) => {
              const span = Math.max(1, j.completesAt - j.startedAt);
              const pct = Math.max(0, Math.min(1, (now - j.startedAt) / span));
              return (
                <li key={j.id} className="rounded-lg bg-zinc-800/60 p-3" data-testid={`sanctuary-job-${j.id}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-bold text-white">
                      {j.count} {troopLabel(j.type)}{j.count === 1 ? "" : "s"} · {rankName(j.rank)}
                    </span>
                    <span className="text-xs text-zinc-400">{fmtLeft(j.completesAt - now)} {t("sanctuary.left", "left")}</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-700">
                    <div className="h-full rounded-full bg-teal-300/80" style={{ width: `${pct * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ADMISSIONS — the Ledger before the tap */}
      <section className="rounded-xl border border-zinc-700/60 bg-zinc-900/60 dial-plate" aria-label={t("sanctuary.admissions", "Admissions")} data-testid="sanctuary-admissions">
        <h2 className="text-lg font-bold text-teal-100">{t("sanctuary.admissions", "Admissions")}</h2>
        {woundedCohorts.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500" data-testid="sanctuary-no-wounded">
            {t("sanctuary.noWounded", "No wounded in the garrison. After a battle is resolved, a share of the survivors come home hurt — they mend here, priced in supplies, timed by their rank. Unadmitted wounded can still fight, at half health — the choice is yours.")}
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {woundedCohorts.map(({ cohort, wounded, rank }) => {
              const raw = counts[cohort.id] ?? "";
              const n = Math.max(0, Math.trunc(Number(raw) || 0));
              const per = healCostPerTroop(state, rank);
              const cost = per * n;
              const full = inside + n > cap;
              return (
                <li key={cohort.id} className="rounded-lg bg-zinc-800/60 p-3" data-testid={`sanctuary-cohort-${cohort.id}`}>
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-sm font-bold text-white">
                      {cohort.count} {troopLabel(cohort.type)}{cohort.count === 1 ? "" : "s"} (T{cohort.tier})
                    </span>
                    <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-xs font-bold text-rose-200">
                      {t("sanctuary.woundedCount", "{n} wounded", { n: wounded })}
                    </span>
                    <span className="text-xs text-zinc-400">{rankName(rank)}</span>
                    <span className="text-xs text-zinc-500">
                      {t("sanctuary.stayLine", "stay {time} · {per} supplies each", { time: fmtLeft(healTimeMs(state, rank)), per })}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-zinc-400">
                    {t("sanctuary.ledger", "You hold {hold} supplies · healing {n} costs {cost} · {left} left", {
                      hold: supplies,
                      n: n || 0,
                      cost,
                      left: supplies - cost,
                    })}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={wounded}
                      value={raw}
                      placeholder={t("sanctuary.howMany", "How many?")}
                      aria-label={t("sanctuary.howMany", "How many?")}
                      onChange={(e) => setCounts((c) => ({ ...c, [cohort.id]: e.target.value }))}
                      className="min-h-[44px] w-28 rounded-md border border-zinc-600 bg-zinc-900 px-3 text-white"
                      data-testid={`sanctuary-count-${cohort.id}`}
                    />
                    <button
                      type="button"
                      data-testid={`sanctuary-admit-${cohort.id}`}
                      className="min-h-[44px] rounded-md border border-teal-500/60 bg-teal-500/15 px-4 text-sm font-semibold text-teal-100"
                      onClick={() => {
                        if (n <= 0) {
                          setGate(t("sanctuary.gateCount", "Choose how many wounded to admit."));
                          return;
                        }
                        if (full) {
                          setGate(t("sanctuary.gateFull", "The Sanctuary is full — heal who is here, or grow the roof."));
                          return;
                        }
                        if (cost > supplies) {
                          setGate(t("sanctuary.gateSupplies", "Not enough supplies for that many — healing is priced in supplies."));
                          return;
                        }
                        setGate(null);
                        onAdmit?.(cohort.id, n);
                      }}
                    >
                      {t("sanctuary.admit", "Admit to the Sanctuary")}
                    </button>
                    {full && (
                      <button
                        type="button"
                        onClick={goToResearch}
                        className="min-h-[44px] rounded-md border border-sky-500/60 px-3 text-sm font-semibold text-sky-100"
                      >
                        {t("sanctuary.goResearch", "Go to More Beds research")}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {gate && (
          <p className="mt-3 text-sm font-semibold text-amber-200" data-testid="sanctuary-gate" role="status">
            {gate}
          </p>
        )}
      </section>

      {/* THE KEEPER — the house's hero */}
      <section className="rounded-xl border border-zinc-700/60 bg-zinc-900/60 dial-plate" aria-label={t("sanctuary.keeper", "The Keeper")} data-testid="sanctuary-keeper">
        <h2 className="text-lg font-bold text-teal-100">{t("sanctuary.keeper", "The Keeper")}</h2>
        <p className="mt-1 text-sm text-zinc-400">
          {t("sanctuary.keeperSub", "One of your heroes keeps this Hall. The healed season him, and as he advances he bends the Hall — shorter stays, more beds. His experience is locked in and his own.")}
        </p>
        {keeper ? (
          <div className="mt-3 rounded-lg bg-zinc-800/60 p-3" data-testid="sanctuary-keeper-current">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-sm font-bold text-white">{keeper.name}</span>
              <span className="rounded-full bg-teal-500/20 px-2 py-0.5 text-xs font-bold text-teal-200">
                {t("sanctuary.keepsChip", "🩺 {name} keeps the Sanctuary", { name: keeper.name })}
              </span>
              <span className="text-xs text-zinc-400">
                {t("sanctuary.keeperXpLine", "{xp} keeper experience · bends the Hall ×{bends}", { xp: keeperXp, bends })}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-700">
              <div className="h-full rounded-full bg-teal-400/80" style={{ width: `${((keeperXp % SANCTUARY_CONFIG.keeperXpPerBend) / SANCTUARY_CONFIG.keeperXpPerBend) * 100}%` }} />
            </div>
            <p className="mt-2 text-xs text-zinc-400">
              {t("sanctuary.keeperProgress", "{left} experience to his next bend. Every healed troop teaches him.", {
                left: SANCTUARY_CONFIG.keeperXpPerBend - (keeperXp % SANCTUARY_CONFIG.keeperXpPerBend),
              })}
            </p>
            <div className="mt-2">
              <button
                type="button"
                data-testid="sanctuary-keeper-unassign"
                className="min-h-[44px] rounded-md border border-zinc-600 px-3 text-sm text-zinc-300"
                onClick={() => onAssignKeeper?.(null)}
              >
                {t("sanctuary.standDown", "Stand down")}
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-zinc-500" data-testid="sanctuary-keeper-vacant">
            {t("sanctuary.keeperVacant", "The keeper's post stands empty — the Hall still heals, but nobody seasons, and the Hall bends for no one.")}
          </p>
        )}
        {candidates.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">{t("sanctuary.noHeroes", "No heroes yet — heroes are earned, never bought. Earn one and the Sanctuary is his.")}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {candidates.map((h) => {
              const hx = keeperXpOf(house, h.id);
              const isKeeper = keeperId === h.id;
              return (
                <li key={h.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-zinc-800/60 p-3" data-testid={`sanctuary-keeper-row-${h.id}`}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white">{h.name}</p>
                    <p className="text-xs text-zinc-500">
                      {hx > 0
                        ? t("sanctuary.heroXp", "{xp} keeper experience — locked in, his own", { xp: hx })
                        : t("sanctuary.heroNoXp", "No keeper experience yet")}
                    </p>
                  </div>
                  {isKeeper ? (
                    <span className="text-xs font-semibold text-teal-200">{t("sanctuary.keeping", "Keeping the Sanctuary")}</span>
                  ) : (
                    <button
                      type="button"
                      data-testid={`sanctuary-keeper-assign-${h.id}`}
                      className="min-h-[44px] rounded-md border border-teal-500/60 bg-teal-500/15 px-4 text-sm font-semibold text-teal-100"
                      onClick={() => onAssignKeeper?.(h.id)}
                    >
                      {t("sanctuary.assign", "Post as keeper")}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* THE HOUSE'S OWN RESEARCH */}
      <section id="sanctuary-research" className="rounded-xl border border-zinc-700/60 bg-zinc-900/60 dial-plate" aria-label={t("sanctuary.research", "The House's Studies")} data-testid="sanctuary-research">
        <h2 className="text-lg font-bold text-teal-100">{t("sanctuary.research", "The House's Studies")}</h2>
        <p className="mt-1 text-sm text-zinc-400">
          {t("sanctuary.researchSub", "The Sanctuary's own research tree — four lines, studied under this roof, one at a time.")}
        </p>
        <ul className="mt-3 space-y-2">
          {SANCTUARY_LINES.map((line) => {
            const level = house.research[line.id];
            const step = nextResearchStep(house, line.id);
            const job = house.researchJob;
            const runningHere = job?.lineId === line.id;
            const pct = runningHere && job ? Math.max(0, Math.min(1, (now - job.startedAt) / Math.max(1, job.durationMs))) : 0;
            return (
              <li key={line.id} className="rounded-lg bg-zinc-800/60 p-3" data-testid={`sanctuary-line-${line.id}`}>
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm font-bold text-white">{line.icon} {t(`sanctuary.line.${line.id}`, line.name)}</span>
                  <span className="text-xs text-zinc-400">
                    {t("sanctuary.levelLine", "Level {level} of {max}", { level, max: SANCTUARY_MAX_LEVEL })}
                  </span>
                  <span className="flex gap-1" aria-hidden="true">
                    {Array.from({ length: SANCTUARY_MAX_LEVEL }).map((_, i) => (
                      <span key={i} className={`inline-block h-2 w-2 rounded-full ${i < level ? "bg-teal-300" : "bg-zinc-700"}`} />
                    ))}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-400">{t(`sanctuary.line.${line.id}.effect`, line.effect)}</p>
                {runningHere && job ? (
                  <>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-700">
                      <div className="h-full rounded-full bg-teal-300/80" style={{ width: `${pct * 100}%` }} />
                    </div>
                    <p className="text-xs text-zinc-400">{fmtLeft(job.startedAt + job.durationMs - now)} {t("sanctuary.left", "left")}</p>
                  </>
                ) : step ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid={`sanctuary-study-${line.id}`}
                      className="min-h-[44px] rounded-md border border-teal-500/60 bg-teal-500/15 px-4 text-sm font-semibold text-teal-100"
                      onClick={() => {
                        if (job) {
                          setGate(t("sanctuary.gateBusy", "The Hall is already studying — one study at a time under this roof."));
                          return;
                        }
                        if (state.codices < step.codicesCost) {
                          setGate(t("sanctuary.gateCodices", "That study needs more Codices than you hold — earn them through clean recoveries and deeds."));
                          return;
                        }
                        setGate(null);
                        onResearch?.(line.id);
                      }}
                    >
                      {t("sanctuary.study", "Study level {level}", { level: step.toLevel })}
                    </button>
                    <span className="text-xs text-zinc-400">
                      {t("sanctuary.studyLedger", "You hold {hold} 📜 · costs {cost} · {left} left · {time}", {
                        hold: state.codices,
                        cost: step.codicesCost,
                        left: state.codices - step.codicesCost,
                        time: fmtLeft(step.durationMs),
                      })}
                    </span>
                  </div>
                ) : (
                  <p className="mt-2 text-xs font-semibold text-teal-200">{t("sanctuary.learned", "Fully learned — this line stands at its top.")}</p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* BUILDING TIERS (§11): the Sanctuary's own house card — the
          tier is the floor the research lines and the keeper's bend
          compose on (beds base, heal pace). */}
      {onBuildTier && (
        <BuildingTierCard state={state} now={now} buildingId="sanctuary" onRaise={() => onBuildTier("sanctuary")} onGoCradle={onGoCradle} />
      )}
    </div>
  );
}
