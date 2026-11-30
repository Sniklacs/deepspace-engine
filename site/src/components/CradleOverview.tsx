// CradleOverview — the Cradle page's "what's going on" board (owner 2026-09-30).
//
// Replaces the old workshop shelf: scientists (studying/idle), leaders and
// their research, exploration parties out, armory builds, the domain deploy —
// each with a progress bar and a live countdown. Research, armory and domain
// timers can be sped up with held time tokens right from the board.
// Expeditions can NEVER be sped up (owner ruling) — the control is simply
// absent there. The alliance section shows today's help ticks left, who helped
// you this week, and a door into the alliance tab where help is given.
//
// PRESENTATION ONLY: every figure comes from `state`, every refusal from the
// server. The component never invents a timer.
import { useState } from "react";
import type { GameState } from "../game/types";
import { engineHelpers } from "../game/client-utils";
import { fmtDuration } from "../game/i18n/format";
import { helpRemaining, allianceOf } from "../game/war/alliances";
import { raceFamilies } from "../game/armory";
import { EARNED_TIME_TOKEN_SIZES, previewTimeTokenCut } from "../game/time-tokens";
import type { EarnedTimeTokenSizeId } from "../game/time-tokens";
import { isSatelliteTech } from "../game/satellites";
import { useT } from "./i18n/I18n";
import { Panel } from "./ui/Panel";
import CradleBanner from "./CradleBanner";
import { equippedCosmeticArt } from "../game/cosmetic-art";

export type SpeedupKind = "research" | "armory_build" | "domain_deploy";

export default function CradleOverview({
  state,
  now,
  timeTokens,
  onSpeedup,
  onOpenAlliance,
}: {
  state: GameState;
  now: number;
  /** public holdings view: sizeId -> count */
  timeTokens: Record<string, number>;
  onSpeedup: (kind: SpeedupKind, id: string, sizeId: EarnedTimeTokenSizeId) => void;
  onOpenAlliance: () => void;
}) {
  const t = useT();

  // ---- scientists ---------------------------------------------------------
  const studying = state.studies.filter((s) => s.status === "studying");
  const onExpedition = state.expeditions
    .filter((e) => e.status === "out")
    .reduce((n, e) => n + e.assignedScientists, 0);
  const idleScientists = Math.max(0, state.scientists - studying.length - onExpedition);

  // ---- research -----------------------------------------------------------
  const research = state.researchJobs.filter((j) => j.status === "researching");

  // ---- exploration ---------------------------------------------------------
  const expeditions = state.expeditions.filter((e) => e.status === "out");

  // ---- armory --------------------------------------------------------------
  const armory = Object.entries(state.armoryBuilds ?? {});
  const families = raceFamilies(state.race ?? "watchers");

  // ---- domain --------------------------------------------------------------
  const deploy = state.programDeploy ?? null;

  // ---- alliance -------------------------------------------------------------
  const alliance = allianceOf(state, state.gameId ?? "");
  const helpLeft = helpRemaining(state, now);
  const helpedBy = (state.helpReceived ?? []).slice(-5).reverse();

  // Earned sizes only: the server validator rejects sellable sizes, so the
  // overview never offers them even if a holding ever contains them.
  const heldSizes = EARNED_TIME_TOKEN_SIZES.filter((s) => (timeTokens[s] ?? 0) > 0);

  const anyTimer =
    studying.length > 0 ||
    research.length > 0 ||
    expeditions.length > 0 ||
    armory.length > 0 ||
    !!deploy;

  return (
    <Panel testid="cradle-overview" className="space-y-4">
      {/* the cradle painting behind the overview header (owner 2026-10-01):
          race-keyed, falling back to the default dome when the race has no
          art file yet. The scrim keeps the header readable on the art. */}
      <CradleBanner
        raceId={state.race}
        artOverride={equippedCosmeticArt(state.entitlements, "cradleFacade")}
        title={t("overview.title")}
        sub={
          <>
            {t("overview.scientists")}:{" "}
            <Bdi dir="ltr">
              {idleScientists}/{state.scientists}
            </Bdi>{" "}
            {t("overview.idle")}
          </>
        }
      />

      {!anyTimer && (
        <p className="text-xs text-text-3">{t("overview.noTimers")}</p>
      )}

      {studying.length > 0 && (
        <Section title={`${t("overview.scientists")} · ${t("overview.studying")}`}>
          {studying.map((s) => (
            <TimerRow
              key={s.id}
              t={t}
              now={now}
              label={s.kind === "ember" ? t("lab.studyEmbers") : t("lab.studyChipset")}
              startedAt={s.startedAt}
              baseMs={s.durationMs}
              tokenMs={0}
            />
          ))}
        </Section>
      )}

      {research.length > 0 && (
        <Section title={t("overview.research")}>
          {research.map((j) => {
            const leader = state.leaders.find((l) => l.id === j.leaderId);
            // ORBITAL WATCH (design/satellites.md §0.3): satellite restoration
            // is NEVER accelerable — no speedup affordance on these timers.
            const satLocked = isSatelliteTech(j.techId);
            return (
              <TimerRow
                key={j.id}
                t={t}
                now={now}
                label={engineHelpers.techName(j.techId)}
                sub={leader ? `${leader.title ? leader.title + " " : ""}${leader.name}` : undefined}
                startedAt={j.startedAt}
                baseMs={j.durationMs}
                tokenMs={j.timeTokenMs ?? 0}
                speedup={satLocked ? undefined : { kind: "research", id: j.id, heldSizes }}
                onSpeedup={onSpeedup}
                heldCounts={timeTokens}
                tokensLocked={state.timeTokensLocked === true}
              />
            );
          })}
        </Section>
      )}

      {expeditions.length > 0 && (
        <Section title={t("overview.exploration")}>
          {expeditions.map((e) => (
            <TimerRow
              key={e.id}
              t={t}
              now={now}
              label={e.label}
              sub={t("overview.crew", { n: String(e.assignedScientists) })}
              startedAt={e.startedAt}
              baseMs={e.durationMs}
              tokenMs={0}
            />
          ))}
        </Section>
      )}

      {armory.length > 0 && (
        <Section title={t("overview.armory")}>
          {armory.map(([familyId, b]) => {
            const f = families.find((x) => x.id === familyId);
            return (
              <TimerRow
                key={familyId}
                t={t}
                now={now}
                label={f ? `${f.icon} ${f.name}` : familyId}
                sub={t("overview.tierTarget", { tier: String(b.targetTier) })}
                startedAt={b.startedAt}
                baseMs={b.doneAt - b.startedAt}
                tokenMs={b.timeTokenMs ?? 0}
                speedup={{ kind: "armory_build", id: familyId, heldSizes }}
                onSpeedup={onSpeedup}
                heldCounts={timeTokens}
                tokensLocked={state.timeTokensLocked === true}
              />
            );
          })}
        </Section>
      )}

      {deploy && (
        <Section title={t("overview.domain")}>
          <TimerRow
            t={t}
            now={now}
            label={t(`domain.${deploy.domain}.name`, deploy.domain)}
            startedAt={deploy.startedAt}
            baseMs={deploy.durationMs}
            tokenMs={deploy.timeTokenMs ?? 0}
            speedup={{ kind: "domain_deploy", id: deploy.domain, heldSizes }}
            onSpeedup={onSpeedup}
            heldCounts={timeTokens}
            tokensLocked={state.timeTokensLocked === true}
          />
        </Section>
      )}

      {/* ---- alliance ------------------------------------------------------ */}
      <Section title={t("overview.alliance")}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-2">
          <span>
            🤝 {t("overview.helpLeft", { n: String(helpLeft) })}
          </span>
          {alliance ? (
            <span className="text-text-3">{alliance.name}</span>
          ) : (
            <span className="text-text-3">{t("overview.noAlliance")}</span>
          )}
        </div>
        {helpedBy.length > 0 && (
          <div className="mt-2 space-y-1">
            <div className="text-[11px] text-text-3">{t("overview.helpedBy")}</div>
            {helpedBy.map((h, i) => (
              <div key={i} className="text-xs text-text-2">
                💛 <Bdi dir="ltr">{h.fromColonyName}</Bdi> · <Bdi dir="ltr">+{h.minutes}m</Bdi>
              </div>
            ))}
          </div>
        )}
        <p className="mt-2 text-[11px] text-text-3">{t("overview.allianceSoon")}</p>
        <button
          onClick={onOpenAlliance}
          className="mt-2 rounded-lg bg-sky-400/15 border border-sky-400/40 px-3 py-1.5 text-xs text-sky-200 hover:bg-sky-400/25"
        >
          {t("overview.openAlliance")}
        </button>
      </Section>
    </Panel>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/30 p-3">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-3">{title}</div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function TimerRow({
  t,
  now,
  label,
  sub,
  startedAt,
  baseMs,
  tokenMs,
  speedup,
  onSpeedup,
  heldCounts,
  tokensLocked,
}: {
  t: ReturnType<typeof useT>;
  now: number;
  label: string;
  sub?: string;
  startedAt: number;
  baseMs: number;
  tokenMs: number;
  speedup?: { kind: SpeedupKind; id: string; heldSizes: readonly EarnedTimeTokenSizeId[] };
  onSpeedup?: (kind: SpeedupKind, id: string, sizeId: EarnedTimeTokenSizeId) => void;
  /** public holdings (sizeId -> count) — the confirmation's ledger reads them */
  heldCounts?: Record<string, number>;
  /** THE TOKEN LOCK (owner Oct 24 2026): while set, the chips stay visible
   *  and tappable (the Button Is Always There) but open no confirmation —
   *  the tap answers with the one-line locked notice instead. The server
   *  refuses the spend regardless; this is the surface honesty. */
  tokensLocked?: boolean;
}) {
  // SPEED-UP SPEND WARNING (owner Oct 24 2026): a chip tap no longer spends.
  // It opens this confirmation, whose ledger states the spend BEFORE anything
  // is consumed — how many tokens of which kind, on what job, the time it
  // buys, and what remains after. Confirm spends; cancel spends nothing.
  const [confirmSize, setConfirmSize] = useState<EarnedTimeTokenSizeId | null>(null);
  const [lockedNotice, setLockedNotice] = useState(false);
  // EFFECTIVE finish: tokens already applied pull it forward; doneAt/base
  // records never move, so the floor math stays honest (time-tokens.ts).
  const finish = startedAt + baseMs - tokenMs;
  const left = Math.max(0, finish - now);
  const pct = baseMs > 0 ? Math.min(100, Math.max(0, ((baseMs - left) / baseMs) * 100)) : 100;
  return (
    <div className="rounded-lg bg-white/[0.03] p-2">
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0 text-xs text-text-1">
          <span className="font-medium">{label}</span>
          {sub && <span className="ms-2 text-text-3">{sub}</span>}
        </div>
        <div className="shrink-0 text-[11px] text-amber-200/90">
          <Bdi dir="ltr">{fmtDuration(t, left)}</Bdi>
        </div>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-amber-400/80" style={{ width: `${pct}%` }} />
      </div>
      {speedup && onSpeedup && speedup.heldSizes.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          <span className="text-[10px] text-text-3">{t("overview.speedup")}:</span>
          {speedup.heldSizes.map((s) => (
            <button
              key={s}
              onClick={() => {
                // THE TOKEN LOCK (owner Oct 24 2026): lock check FIRST, then
                // the Ruling-1 confirmation, then the spend. A locked tap
                // never reaches the confirmation — it gets the one line.
                if (tokensLocked) setLockedNotice(true);
                else setConfirmSize(s);
              }}
              className="rounded-md bg-cyan-400/10 border border-cyan-400/30 px-2 py-0.5 text-[11px] text-cyan-200 hover:bg-cyan-400/20"
              title={t("overview.speedupTitle", { size: s })}
            >
              {tokensLocked ? "🔒 " : "⏩ "}<Bdi dir="ltr">{s}</Bdi>
            </button>
          ))}
        </div>
      )}
      {tokensLocked && lockedNotice && (
        <p
          className="mt-1.5 cursor-pointer text-[11px] text-amber-200/90"
          data-testid="speedup-locked-notice"
          onClick={() => setLockedNotice(false)}
        >
          {t("time.lockedNotice", "🔒 Speed-ups are locked — unlock them in your Stash.")}
        </p>
      )}
      {confirmSize && speedup && onSpeedup && (
        <SpeedupConfirm
          t={t}
          label={label}
          size={confirmSize}
          held={heldCounts?.[confirmSize] ?? 0}
          cutMs={previewTimeTokenCut(baseMs, tokenMs, left, confirmSize)}
          newLeftMs={Math.max(0, left - previewTimeTokenCut(baseMs, tokenMs, left, confirmSize))}
          onCancel={() => setConfirmSize(null)}
          onConfirm={() => {
            onSpeedup(speedup.kind, speedup.id, confirmSize);
            setConfirmSize(null);
          }}
        />
      )}
    </div>
  );
}

/**
 * The speed-up confirmation (owner Oct 24 2026) — the LEDGER RULE surface for
 * time-token spends: the cost (1 token of this size), what it buys (the cut,
 * previewed with the server's own floor clamp), the timer's remainder after,
 * and the holdings remainder after — all stated BEFORE the confirming tap.
 * Like the RiskModal it stays until a choice or the ✕ closes it; there is no
 * backdrop dismiss, so a spend is never confirmed by accident.
 */
function SpeedupConfirm({
  t,
  label,
  size,
  held,
  cutMs,
  newLeftMs,
  onCancel,
  onConfirm,
}: {
  t: ReturnType<typeof useT>;
  label: string;
  size: EarnedTimeTokenSizeId;
  held: number;
  cutMs: number;
  newLeftMs: number;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const buysNothing = cutMs <= 0;
  return (
    <div className="fixed inset-0 z-[90] modal-wrap bg-black/75" data-testid="speedup-confirm">
      <div className="my-auto w-full max-w-md rounded-2xl border border-cyan-400/40 bg-[#0b0e16] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-cyan-200">{t("overview.speedupConfirm.title", "Spend a speed-up?")}</h3>
          <button
            onClick={onCancel}
            aria-label={t("play.common.cancel", "Cancel")}
            className="flex min-h-11 min-w-11 items-center justify-center rounded border border-white/15 px-2.5 py-2 text-sm text-gray-400 hover:bg-white/10"
          >
            ✕
          </button>
        </div>
        <p className="mt-3 text-sm text-gray-200">
          {t("overview.speedupConfirm.body", { size, job: label })}
        </p>
        <dl className="mt-4 space-y-1.5 rounded-lg border border-white/10 bg-white/5 p-3 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-gray-400">{t("overview.speedupConfirm.costLabel", "Cost")}</dt>
            <dd className="text-gray-100">
              <Bdi dir="ltr">1 × {size}</Bdi>
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-gray-400">{t("overview.speedupConfirm.cutLabel", "Time it buys")}</dt>
            <dd className="text-gray-100">
              {buysNothing
                ? t("overview.speedupConfirm.atFloor", "Nothing — this timer is already at its fastest")
                : fmtDuration(t, cutMs)}
            </dd>
          </div>
          {!buysNothing && (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-gray-400">{t("overview.speedupConfirm.leftLabel", "Time left after")}</dt>
              <dd className="text-gray-100">{fmtDuration(t, newLeftMs)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-gray-400">{t("overview.speedupConfirm.heldLabel", "Tokens after")}</dt>
            <dd className="text-gray-100">
              {t("overview.speedupConfirm.heldLine", { held: String(held), after: String(Math.max(0, held - 1)), size })}
            </dd>
          </div>
        </dl>
        <div className="mt-5 flex items-center gap-2">
          <button
            onClick={onConfirm}
            disabled={buysNothing}
            className="min-h-11 flex-1 rounded-lg bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-40"
          >
            {t("overview.speedupConfirm.spend", { size })}
          </button>
          <button
            onClick={onCancel}
            className="min-h-11 rounded-lg border border-white/15 px-4 py-2.5 text-sm text-gray-300 hover:bg-white/10"
          >
            {t("play.common.cancel", "Cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}

// bidi-isolated run for latin numerals inside RTL text (§11.4).
function Bdi({ dir, children }: { dir?: "ltr" | "rtl"; children: React.ReactNode }) {
  return <bdi dir={dir}>{children}</bdi>;
}
