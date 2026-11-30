// BUILDING TIER CARD (design/building-tiers.md) — one card per house,
// mounted on the house's own page. It reads the same pure helpers the
// engine charges by (building-tiers.ts), so what the card prints is
// what the tap pays — the Ledger Rule: hold / cost / remains for
// supplies, Warplate and codices, the build time, and a progress bar
// while the tier rises (house law: bars on everything). The raise
// button is ALWAYS there (the Button Is Always There law): when a
// gate closes it, the button stays, the one-line reason prints, and a
// Go button beside it walks to the fix. Exit/Window laws: the card is
// a section of its page — nothing here opens a trap surface.
import type { GameState } from "../game/types";
import type { Alliance } from "../game/war/alliances";
import { memberRole } from "../game/war/alliances";
import {
  TIER_CONFIG,
  allianceTierLedger,
  buildingTier,
  buildingTierJob,
  hallTierNow,
  nextTierLedger,
  shipFactoryTierNow,
  tierGate,
  type AllianceBuildingId,
  type ColonyBuildingId,
  type TierBuildJob,
} from "../game/building-tiers";
import { buildingNowNext } from "../game/building-attrs";
import { researchProgress } from "../game/client-utils";
import { NowNextTable } from "./NowNext";
import { ProgressBar, useSecondTick } from "./ProgressBar";
import { useT } from "./i18n/I18n";

type T = ReturnType<typeof useT>;

function fmtDur(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

/** The house's own numbers at a tier — NOW → NEXT, one attribute per
 *  row with the delta spelled out (progression transparency, owner
 *  Nov 5 2026). The rows are read by game/building-attrs.ts from the
 *  same engine tables the old prose fx line printed, so the card can
 *  never promise what the house doesn't do. (The tiers.fx.* prose
 *  templates remain in the catalogues for any surface that still
 *  wants the one-line form.) */

function TierPips({ tier }: { tier: number }) {
  return (
    <span className="flex items-center gap-1" aria-label={`Tier ${tier} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={`h-2 w-2 rounded-full ${n <= tier ? "bg-amber-300" : "bg-white/15"}`} />
      ))}
    </span>
  );
}

function LedgerRows({ held, cost, remains, t }: {
  held: { supplies: number; warplate: number; codices: number };
  cost: { supplies: number; warplate: number; codices: number };
  remains: { supplies: number; warplate: number; codices: number };
  t: T;
}) {
  const rows: { label: string; h: number; c: number; r: number }[] = [
    { label: t("resource.supplies", "Supplies"), h: held.supplies, c: cost.supplies, r: remains.supplies },
    { label: t("forge.warplate", "Warplate"), h: held.warplate, c: cost.warplate, r: remains.warplate },
    { label: t("resource.codices", "Codices"), h: held.codices, c: cost.codices, r: remains.codices },
  ];
  return (
    <div className="mt-2 overflow-hidden rounded-lg border border-white/10">
      <table className="w-full text-[11px]">
        <thead>
          <tr className="bg-white/5 text-left text-zinc-400">
            <th className="px-2 py-1 font-semibold" />
            <th className="px-2 py-1 text-right font-semibold">{t("tiers.hold", "You hold")}</th>
            <th className="px-2 py-1 text-right font-semibold">{t("tiers.cost", "Cost")}</th>
            <th className="px-2 py-1 text-right font-semibold">{t("tiers.left", "Left")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-white/5 text-zinc-300">
              <td className="px-2 py-1 font-semibold text-zinc-200">{row.label}</td>
              <td className="px-2 py-1 text-right tabular-nums">{row.h.toLocaleString()}</td>
              <td className="px-2 py-1 text-right tabular-nums">{row.c.toLocaleString()}</td>
              <td className={`px-2 py-1 text-right tabular-nums ${row.r < 0 ? "font-bold text-rose-300" : "text-emerald-300"}`}>{row.r.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The rising build's bar — mounted only while a build runs, so its
 *  1-second tick never idles (the ProgressBar house pattern). */
function TierBuildProgress({ job, now, id, t }: { job: TierBuildJob; now: number; id: string; t: T }) {
  const liveNow = useSecondTick(now);
  const { pct, remainingMs } = researchProgress(job, liveNow);
  return (
    <div className="mt-2" data-testid={`tier-progress-${id}`}>
      <div className="flex items-center justify-between text-[11px] text-zinc-300">
        <span className="font-semibold text-amber-200">{t("tiers.rising", "Tier {n} rising", { n: job.toTier })}</span>
        <span className="tabular-nums">{pct}% · {t("tiers.readyIn", "Ready in {time}", { time: fmtDur(remainingMs) })}</span>
      </div>
      <div className="mt-1">
        <ProgressBar pct={pct} />
      </div>
    </div>
  );
}

const CARD_CLASS = "rounded-xl border border-amber-300/20 bg-black/30 p-3";
const RAISE_CLASS = "flex min-h-[44px] w-full items-center justify-center rounded-lg border border-amber-400/50 bg-amber-400/15 px-4 text-xs font-bold uppercase tracking-wider text-amber-100 hover:bg-amber-400/25";
const GO_CLASS = "flex min-h-[44px] w-full items-center justify-center rounded-lg border border-white/20 bg-white/5 px-4 text-xs font-semibold uppercase tracking-wider text-zinc-100 hover:bg-white/10";

/** One colony house's tier card. `onRaise` fires the server verb;
 *  `onGoCradle` walks to the Cradle when the trunk gate names it. */
export function BuildingTierCard({ state, now, buildingId, onRaise, onGoCradle }: {
  state: GameState;
  now: number;
  buildingId: ColonyBuildingId;
  onRaise: () => void;
  onGoCradle?: () => void;
}) {
  const t = useT();
  const tier = buildingTier(state, buildingId);
  const job = buildingTierJob(state, buildingId);
  const ledger = nextTierLedger(state, buildingId);
  const gate = tierGate(state, buildingId);
  const reading = buildingNowNext(buildingId, tier);
  return (
    <section className={CARD_CLASS} data-testid={`tier-card-${buildingId}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-zinc-100">{t(`tiers.name.${buildingId}`, buildingId)}</h3>
        <span className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-200">{t("tiers.tier", "Tier {n}", { n: tier })}</span>
          <TierPips tier={tier} />
        </span>
      </div>
      <NowNextTable rows={reading.rows} maxed={reading.maxed} testId={`nownext-${buildingId}`} />
      {job ? (
        <TierBuildProgress job={job} now={now} id={buildingId} t={t} />
      ) : !ledger ? (
        <p className="mt-2 text-[11px] text-zinc-400">{t("tiers.maxed", "This Hall stands at its highest tier.")}</p>
      ) : (
        <>
          <LedgerRows held={ledger.held} cost={ledger.cost} remains={ledger.remains} t={t} />
          <p className="mt-1.5 text-[11px] text-zinc-400">{t("tiers.readyIn", "Ready in {time}", { time: fmtDur(ledger.durationMs) })}</p>
          {!gate.ok && gate.reason && (
            <p className="mt-1.5 text-[11px] font-semibold text-rose-200" data-testid={`tier-gate-${buildingId}`}>{gate.reason}</p>
          )}
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={onRaise} data-testid={`tier-build-${buildingId}`} className={RAISE_CLASS}>
              🏛️ {t("tiers.raise", "Raise to Tier {n}", { n: ledger.toTier })}
            </button>
            {!gate.ok && gate.go === "cradle" && onGoCradle && (
              <button type="button" onClick={onGoCradle} data-testid={`tier-go-${buildingId}`} className={GO_CLASS}>
                {t("tiers.goCradle", "Go to the Cradle")}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/** One of the WAR BAND's houses (Alliance Hall / Ship Factory). The
 *  tier lives on the alliance record; only the leader raises, and the
 *  payer is TIER_CONFIG.alliancePayer (the leader, by the build
 *  order) — the card prices the same purse the verb charges. */
export function AllianceTierCard({ state, now, alliance, buildingId, onRaise }: {
  state: GameState;
  now: number;
  alliance: Alliance;
  buildingId: AllianceBuildingId;
  onRaise: () => void;
}) {
  const t = useT();
  const me = state.gameId ?? "";
  const isLeader = memberRole(alliance, me) === "leader";
  const tier = buildingId === "alliance-hall" ? hallTierNow(alliance, now) : shipFactoryTierNow(alliance, now);
  const job = (buildingId === "alliance-hall" ? alliance.hallTierBuild : alliance.shipTierBuild) ?? null;
  const fromKitty = TIER_CONFIG.alliancePayer === "kitty";
  const held = {
    supplies: fromKitty ? Math.floor(alliance.kitty?.supplies ?? 0) : Math.floor(state.resources.supplies ?? 0),
    warplate: Math.floor(state.resources.warplate ?? 0),
    codices: Math.floor(state.codices ?? 0),
  };
  const ledger = allianceTierLedger(alliance, buildingId, held);
  const reading = buildingNowNext(buildingId, tier, alliance);
  return (
    <section className={CARD_CLASS} data-testid={`tier-card-${buildingId}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-zinc-100">{t(`tiers.name.${buildingId}`, buildingId)}</h3>
        <span className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-200">{t("tiers.tier", "Tier {n}", { n: tier })}</span>
          <TierPips tier={tier} />
        </span>
      </div>
      <NowNextTable rows={reading.rows} maxed={reading.maxed} testId={`nownext-${buildingId}`} />
      {job ? (
        <TierBuildProgress job={job} now={now} id={buildingId} t={t} />
      ) : !ledger ? (
        <p className="mt-2 text-[11px] text-zinc-400">{t("tiers.maxed", "This Hall stands at its highest tier.")}</p>
      ) : !isLeader ? (
        <>
          <p className="mt-2 text-[11px] font-semibold text-zinc-300">{t("tiers.leaderOnly", "Only the war band's leader can raise the band's Halls.")}</p>
        </>
      ) : (
        <>
          <LedgerRows held={ledger.held} cost={ledger.cost} remains={ledger.remains} t={t} />
          <p className="mt-1.5 text-[11px] text-zinc-400">
            {t("tiers.readyIn", "Ready in {time}", { time: fmtDur(ledger.durationMs) })} · {t("tiers.payer", "The leader pays from their own stores.")}
          </p>
          <div className="mt-2">
            <button type="button" onClick={onRaise} data-testid={`tier-build-${buildingId}`} className={RAISE_CLASS}>
              🏛️ {t("tiers.raise", "Raise to Tier {n}", { n: ledger.toTier })}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
