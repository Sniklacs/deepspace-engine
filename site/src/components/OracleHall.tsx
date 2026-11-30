// THE ORACLE HALL — the Oracles' own room (owner, Oct 22 2026, design/
// oracle-standing.md). "Everybody be able to check their Oracle standing
// and what they need to do to improve it — this is a definite definite
// direction because it's the overall goal."
//
// The Hall DISPLAYS the favor engine's record (game/oracle-standing.ts
// reads oracles.ts; this component invents no figure) and works its real
// doors: carry Codices (donateCodices), seek cleansing (performCleansing),
// and petition an audience (requestAudience — cooldown, acceptance, and
// the credit-report ding all enforced server-side; the Hall only renders
// the outcome, including the ding, in the open — Ledger/Click-law
// honesty).
//
// Skin: the Oracle's Blessing art as the scene banner, title riding the
// scrim (PageBanner — labels never baked into art), one hard-framed card
// per Oracle below. Dawn's card exists only once she is met: the seventh
// track stays hidden exactly as the engine rules it.
import { useMemo, useState } from "react";
import type { GameState } from "../game/types";
import type { GameResult } from "../game/api";
import type { Tab } from "../game/nav-slots";
import {
  oracleAudienceFn,
  oracleCleanseFn,
  oracleDonateFn,
  oracleElevateFn,
  oracleRekindleFn,
  oracleRelinquishFn,
  oracleWorldStandingFn,
  type WorldStandingRead,
} from "../game/api";
import {
  AUDIENCE_DING_FAVOR,
  AUDIENCE_FREE_ASKS,
  FAVOR_PER_CODEX,
  ORACLE_BY_ID,
  ORACLE_LEVELS,
  oracleWeightingAtLevel,
  type AudienceResult,
} from "../game/oracles";
import { NowNextTable } from "./NowNext";
import type { NowNextRow } from "../game/now-next";
import { buildOracleStanding, type OracleStandingRow } from "../game/oracle-standing";
import { RITE_BLESSING_BY_ID, todaysRite, type OracleWord } from "../game/oracle-rite";
import {
  ASCENSION_MAX_FAVOR,
  ascensionBonuses,
  ascensionStatus,
  type AscensionStatus,
  type ElevationResult,
} from "../game/oracle-ascension";
import { rekindleStatus, type RekindleResult } from "../game/oracle-fall";
import { relinquishmentsOf, type RelinquishResult } from "../game/oracle-relinquish";
import { isCookedRelic, relicPublicView } from "../game/relics";
import { oraclePortraitSrc } from "../game/oracle-art";
import PageBanner from "./PageBanner";
import { Panel } from "./ui/Panel";
import { ActionButton } from "./ui/ActionButton";
import { useT } from "./i18n/I18n";
import { Bdi } from "./ui/Bdi";
import type { T } from "../game/i18n/types";

type ActResult = GameResult & {
  audience?: AudienceResult;
  elevation?: ElevationResult;
  rekindle?: RekindleResult;
  relinquish?: RelinquishResult;
  worlds?: WorldStandingRead[];
};
type Act = (fn: () => Promise<ActResult>, label: string) => Promise<ActResult | undefined>;

function fmtClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
function fmtWhen(ms: number): string {
  return new Date(ms).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function FavorBar({ row }: { row: OracleStandingRow }) {
  const cur = ORACLE_LEVELS[row.level]?.favor ?? 0;
  const next = ORACLE_LEVELS[row.level + 1]?.favor;
  const pct = next === undefined ? 100 : Math.max(0, Math.min(100, ((row.favor - cur) / (next - cur)) * 100));
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surf-3" role="presentation">
      <div className="h-full rounded-full bg-fuchsia-400" style={{ width: `${pct}%` }} />
    </div>
  );
}

function OracleCard({
  row,
  codicesHeld,
  receipt,
  t,
  onDonate,
  onCleanse,
  onPetition,
  onGoTo,
}: {
  row: OracleStandingRow;
  codicesHeld: number;
  receipt?: AudienceResult;
  t: T;
  onDonate: (row: OracleStandingRow) => void;
  onCleanse: (row: OracleStandingRow) => void;
  onPetition: (row: OracleStandingRow) => void;
  onGoTo: (tab: Tab) => void;
}) {
  const title = t(`oracle.level.${row.level}`);
  // Her painted face (portraits wave, Oct 28 2026 — game/oracle-art is
  // the one resolver). The Unbound's Oracle has none: Dawn is held.
  const portrait = oraclePortraitSrc(row.id);
  const resting = row.audience.nextAskAt !== null;
  const petitionLocked = !row.met || resting;
  const petitionReason = !row.met
    ? t("oracle.audienceGateMet", "You have not met her — she does not know you.")
    : resting
      ? t("oracle.audienceGateRest", "She heard you recently — she rests. Petitions open again in {when}.", {
          when: fmtClock(row.audience.nextAskAt!),
        })
      : undefined;
  const showCleanse = row.met && row.level >= 1 && !row.cleansedUntil;
  return (
    <Panel as="article" variant="raised" testid={`oracle-card-${row.id}`} className="border-fuchsia-300/25 shadow-[0_2px_14px_rgba(232,121,249,0.12)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          {portrait ? (
            <img
              src={portrait}
              alt=""
              aria-hidden="true"
              loading="lazy"
              data-testid={`oracle-portrait-${row.id}`}
              className="h-16 w-[43px] shrink-0 rounded-md border border-fuchsia-300/25 object-cover"
            />
          ) : null}
          <div className="min-w-0">
            <h4 className="text-sm font-bold text-text-1">
              <span aria-hidden="true">🔮 </span>
              {row.def.name} <span className="font-semibold text-fuchsia-200">{row.def.epithet}</span>
            </h4>
            <p className="mt-0.5 text-[11px] italic leading-snug text-text-3">{row.def.personality}</p>
          </div>
        </div>
        {row.met ? (
          <span className="rounded-full border border-fuchsia-300/40 bg-fuchsia-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-fuchsia-100">
            {t("oracle.levelLine", "Level {level} — {title}", { level: row.level, title })}
          </span>
        ) : (
          <span
            data-testid={`oracle-notmet-${row.id}`}
            className="rounded-full border border-line bg-surf-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-text-3"
          >
            {t("oracle.notMet", "Not yet met")}
          </span>
        )}
      </div>

      {row.met ? (
        <>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-text-2">{t("oracle.favor", "Favor {n}", { n: row.favor })}</span>
            <span className="text-[11px] text-text-3">
              {row.nextLevel
                ? t("oracle.progressTo", "{n} favor to {title}", {
                    n: row.nextLevel.favorNeeded,
                    title: t(`oracle.level.${row.nextLevel.level}`),
                  })
                : t("oracle.progressMax", "The highest standing there is.")}
            </span>
          </div>
          <div className="mt-1">
            <FavorBar row={row} />
          </div>
          {row.level >= 1 ? (
            <p className="mt-2 text-xs leading-snug text-text-2">
              {t("oracle.blessing", "Her blessing at your standing: +{e}% economy · +{w}% weaponry · +{s}% soul", {
                e: row.bonuses.economy,
                w: row.bonuses.weaponry,
                s: row.bonuses.soul,
              })}
            </p>
          ) : (
            <p className="mt-2 text-xs leading-snug text-text-2">{t("oracle.blessingNone", "No blessing yet — she blesses those she has noticed.")}</p>
          )}
          {/* NOW → NEXT for her blessing: the same weighting × level at
              the next standing, beside today's — what the climb buys,
              read from oracles.ts's one formula. At the top the table
              says MAX and shows the final blessing. */}
          {(() => {
            const nextW = row.nextLevel ? oracleWeightingAtLevel(row.def, row.nextLevel.level) : null;
            const brows: NowNextRow[] = [
              { labelKey: "oracle.axis.economy", label: "Economy", format: "pct", tone: "up", now: row.bonuses.economy, next: nextW ? nextW.economy : null },
              { labelKey: "oracle.axis.weaponry", label: "Weaponry", format: "pct", tone: "up", now: row.bonuses.weaponry, next: nextW ? nextW.weaponry : null },
              { labelKey: "oracle.axis.soul", label: "Soul", format: "pct", tone: "up", now: row.bonuses.soul, next: nextW ? nextW.soul : null },
            ];
            return <NowNextTable rows={brows} maxed={!row.nextLevel} testId={`nownext-oracle-${row.id}`} />;
          })()}
          <p className="mt-1 text-[11px] leading-snug text-text-3">
            {t("oracle.record", "Codices carried {codices} · Cleansings {cleansings} · Betrayals {betrayals}", {
              codices: row.codicesDonated,
              cleansings: row.cleansings,
              betrayals: row.betrayals,
            })}
          </p>
        </>
      ) : null}

      {/* THE IMPROVEMENT PATH — real steps from the live record. */}
      <ul className="mt-3 space-y-1.5">
        {row.steps.map((step, i) => {
          const params = { ...(step.params ?? {}) };
          if (step.titleLevel !== undefined) params.title = t(`oracle.level.${step.titleLevel}`);
          if (step.key === "oracle.step.cleanseActive" && typeof params.when === "number") {
            params.when = fmtWhen(params.when);
          }
          return (
            <li key={`${step.key}-${i}`} className="flex flex-wrap items-center gap-2 text-xs leading-snug text-text-2">
              <span aria-hidden="true" className={step.done ? "text-emerald-300" : "text-fuchsia-300"}>
                {step.done ? "✓" : "→"}
              </span>
              <span className="min-w-0 flex-1">{t(step.key, params)}</span>
              {step.action === "heroes" ? (
                <button
                  type="button"
                  data-testid={`oracle-go-heroes-${row.id}`}
                  onClick={() => onGoTo("heroes")}
                  className="inline-flex min-h-[44px] flex-none items-center rounded-xl border border-line bg-surf-3 px-3 text-xs font-bold text-text-1 transition-all hover:bg-surf-4 active:scale-[0.98]"
                >
                  {t("oracle.goHeroes", "Go to the Heroes Hall")}
                </button>
              ) : null}
              {step.action === "world" ? (
                <button
                  type="button"
                  data-testid={`oracle-go-world-${row.id}`}
                  onClick={() => onGoTo("world")}
                  className="inline-flex min-h-[44px] flex-none items-center rounded-xl border border-line bg-surf-3 px-3 text-xs font-bold text-text-1 transition-all hover:bg-surf-4 active:scale-[0.98]"
                >
                  {t("oracle.goWorld", "Go to the World")}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>

      {row.met ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <ActionButton
            testid={`oracle-donate-${row.id}`}
            size="sm"
            variant="secondary"
            label={t("oracle.donate", "Carry 1 Codex to her")}
            sub={t("oracle.donateSub", "You hold {n} · +{per} favor", { n: codicesHeld, per: FAVOR_PER_CODEX })}
            locked={codicesHeld < 1}
            reason={t("oracle.donateNone", "You hold no Codices")}
            onClick={() => onDonate(row)}
          />
          {showCleanse ? (
            <ActionButton
              testid={`oracle-cleanse-${row.id}`}
              size="sm"
              variant="secondary"
              label={t("oracle.cleanseBtn", "Seek her cleansing")}
              sub={t("oracle.step.cleanse", "Her cleansing is yours to seek — it quiets the Chorus hunt for a day.")}
              onClick={() => onCleanse(row)}
            />
          ) : null}
        </div>
      ) : null}

      {/* THE AUDIENCE — petitioning her (owner 2026-10-22). The button is
          ALWAYS there; gates explain themselves in one line. */}
      <div className="mt-4 border-t border-line/70 pt-3">
        <h5 className="text-xs font-bold uppercase tracking-wide text-text-2">
          {t("oracle.audienceTitle", "Petition an audience")}
        </h5>
        <p className="mt-1 text-[11px] leading-snug text-text-3">
          {t(
            "oracle.audienceNote",
            "She does not like to be bugged. Petitions rest an hour between asks; the first {free} in a day cost nothing — every one after that dings your favor by {ding}. She receives those she has noticed.",
            { free: AUDIENCE_FREE_ASKS, ding: AUDIENCE_DING_FAVOR },
          )}
        </p>
        {row.met ? (
          <p className="mt-1 text-[11px] font-semibold text-text-2">
            {row.audience.freeAsksLeft > 0
              ? t("oracle.audienceFreeLeft", "{n} free petitions left today", { n: row.audience.freeAsksLeft })
              : t("oracle.audienceFreeNone", "No free petitions left today — the next ask will ding your favor")}
            {" · "}
            {t("oracle.audienceHeld", "Audiences she has granted you: {n}", { n: row.audiencesHeld })}
          </p>
        ) : null}
        <div className="mt-2">
          <ActionButton
            testid={`oracle-petition-${row.id}`}
            size="sm"
            variant="primary"
            label={t("oracle.audienceBtn", "Request an audience")}
            sub={
              row.met && !resting
                ? row.audience.freeAsksLeft > 0
                  ? t("oracle.audienceFreeLeft", "{n} free petitions left today", { n: row.audience.freeAsksLeft })
                  : t("oracle.audienceFreeNone", "No free petitions left today — the next ask will ding your favor")
                : undefined
            }
            locked={petitionLocked}
            reason={petitionReason}
            onClick={() => {
              if (!petitionLocked) onPetition(row);
            }}
          />
        </div>
        {receipt ? (
          <div
            data-testid={`oracle-receipt-${row.id}`}
            data-outcome={receipt.outcome}
            data-dinged={receipt.dinged ? "true" : "false"}
            className={`mt-2 rounded-lg border px-3 py-2 ${
              receipt.dinged
                ? "border-hazard/50 bg-hazard/10"
                : receipt.outcome === "accepted"
                  ? "border-fuchsia-300/40 bg-fuchsia-400/10"
                  : "border-line bg-surf-3"
            }`}
          >
            <p className="text-xs font-bold text-text-1">
              {receipt.outcome === "accepted"
                ? t("oracle.receiptAccepted", "She receives you.")
                : t("oracle.receiptDeclined", "She does not receive you today.")}
            </p>
            {receipt.line ? <p className="mt-1 text-xs italic leading-snug text-text-2">“{receipt.line}”</p> : null}
            {receipt.dinged ? (
              <p data-testid={`oracle-receipt-ding-${row.id}`} className="mt-1 text-xs font-bold text-hazard-soft">
                {t("oracle.receiptDing", "You asked once too often — she dings your favor by {n}.", {
                  n: receipt.favorLost ?? 0,
                })}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

const MOOD_GLYPH: Record<OracleWord["mood"], string> = { smiling: "😊", smug: "😏", silent: "🌑" };

/** THE DAILY WORD (design/oracle-gifts-daily.md §3): this morning's rite,
 *  read as she spoke it at the day turn — her mood, her words, the
 *  blessing resting on the planet today, and her briefing. The Unbound
 *  hear every grandmother; their words stack here (§5). */
function DailyWordSection({ state, now, t }: { state: GameState; now: number; t: T }) {
  const rite = todaysRite(state, now);
  if (!rite) return null;
  return (
    <section aria-label={t("oracle.riteTitle", "The Daily Word")} data-testid="oracle-rite" className="space-y-3">
      <h3 className="text-sm font-bold text-text-1">🌅 {t("oracle.riteTitle", "The Daily Word")}</h3>
      {rite.words.map((w) => {
        const blessing = w.blessingId ? RITE_BLESSING_BY_ID[w.blessingId] : undefined;
        const speaker = ORACLE_BY_ID[w.oracleId];
        return (
          <Panel key={w.oracleId} as="article" variant="raised" testid={`oracle-rite-word-${w.oracleId}`} className="border-fuchsia-300/25">
            <p className="text-xs font-bold text-text-1">
              <span aria-hidden="true">{MOOD_GLYPH[w.mood]} </span>
              {speaker.name} <span className="font-semibold text-fuchsia-200">{speaker.epithet}</span>
              <span className="ml-2 font-semibold normal-case text-text-3">
                {t(`oracle.riteMood.${w.mood}`, w.mood)}
              </span>
            </p>
            <p className="mt-1 text-xs italic leading-snug text-text-2">“{w.line}”</p>
            {w.intel.map((line, i) => (
              <p key={i} className="mt-1 text-[11px] leading-snug text-text-3">
                {line}
              </p>
            ))}
            {blessing ? (
              <p data-testid={`oracle-rite-blessing-${w.oracleId}`} className="mt-2 inline-block rounded-full border border-fuchsia-300/40 bg-fuchsia-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-fuchsia-100">
                {t("oracle.riteBlessing", "Her blessing today: {name}", { name: blessing.name })}
              </p>
            ) : (
              <p className="mt-2 text-[11px] italic text-text-3">{t("oracle.riteNoBlessing", "No blessing today — only her words.")}</p>
            )}
          </Panel>
        );
      })}
    </section>
  );
}

/** THE ASCENSION GATE (design/unbound-ascension.md §1/§4/§5): six seals,
 *  one per race Oracle — whole only at MAX trust, unanimous or nothing.
 *  When the six agree, the Elevation is performed here; once elevated,
 *  the record reads radiant and permanent, with Dawn's claim upon it. */
function AscensionGateSection({
  status,
  grants,
  receipt,
  rekindle,
  rekindleReceipt,
  t,
  onElevate,
  onRekindle,
}: {
  status: AscensionStatus;
  /** §5.3 Oracle-max attributes, computed by the engine (ascensionBonuses)
   *  — the Hall renders the figure, never invents it. */
  grants: { economy: number; weaponry: number; soul: number };
  receipt: ElevationResult | null;
  /** §6 — the ember's deed count, read from the engine (rekindleStatus). */
  rekindle: import("../game/oracle-fall").RekindleStatus;
  rekindleReceipt: RekindleResult | null;
  t: T;
  onElevate: () => void;
  onRekindle: () => void;
}) {
  return (
    <section aria-label={t("oracle.ascensionTitle", "The Ascension Gate")} data-testid="oracle-ascension" className="space-y-3">
      <h3 className="text-sm font-bold text-text-1">🌟 {t("oracle.ascensionTitle", "The Ascension Gate")}</h3>
      <p className="text-xs leading-snug text-text-2">
        {t(
          "oracle.ascensionIntro",
          "The Unbound are not chosen. They are agreed upon. All six Oracles must hold you at max trust — no five of six, no averaging, no buying the last one.",
        )}
      </p>
      <ul className="space-y-1.5" data-testid="oracle-ascension-seals">
        {status.rows.map((r) => (
          <li
            key={r.id}
            data-testid={`oracle-seal-${r.id}`}
            data-atmax={r.atMax ? "true" : "false"}
            className={`rounded-lg border px-3 py-2 ${r.atMax ? "border-fuchsia-300/40 bg-fuchsia-400/10" : "border-line bg-surf-3"}`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <span className="font-bold text-text-1">
                <span aria-hidden="true">{r.atMax ? "✦ " : "○ "}</span>
                {r.name}
              </span>
              <span className="text-[11px] text-text-3">
                {r.met
                  ? r.atMax
                    ? t("oracle.sealWhole", "Max trust — her seal is whole")
                    : t("oracle.sealShort", "{title} · {n} favor to max trust", { title: t(`oracle.level.${r.level}`), n: r.favorToMax })
                  : t("oracle.sealUnmet", "Not yet met")}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surf-3" role="presentation">
              <div className="h-full rounded-full bg-fuchsia-400" style={{ width: `${Math.min(100, (r.favor / ASCENSION_MAX_FAVOR) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>

      {status.fallen ? (
        <div data-testid="oracle-fallen" className="rounded-lg border border-red-400/50 bg-red-950/40 px-3 py-3">
          <p className="text-sm font-bold text-red-100">{t("oracle.fallenTitle", "The Fallen.")}</p>
          <p className="mt-1 text-xs leading-snug text-text-2">
            {t("oracle.fallenLine", "Cast down {when}. The six agreed to raise you; the record of your betrayals made them agree to this. Every Oracle's favor stands withdrawn — the road back starts at zero trust.", {
              when: status.fallen.at ? fmtWhen(status.fallen.at) : "",
            })}
          </p>
          <p className="mt-1 text-xs leading-snug text-text-2" data-testid="oracle-fallen-bar">
            {status.barSeasonsLeft > 0
              ? t("oracle.fallenBar", "The six forgive slowly: {n} season(s) must still pass over a Fallen name before the gate can be sought again.", { n: status.barSeasonsLeft })
              : t("oracle.fallenBarServed", "The bar is served. Win all six back to max trust and the gate may be sought again.")}
          </p>
        </div>
      ) : null}

      {status.elevated ? (
        <div data-testid="oracle-elevated" className="rounded-lg border border-fuchsia-300/50 bg-fuchsia-400/10 px-3 py-3">
          <p className="text-sm font-bold text-fuchsia-100">{t("oracle.elevatedTitle", "You are Unbound.")}</p>
          <p className="mt-1 text-xs leading-snug text-text-2">
            {t("oracle.elevatedLine", "Elevated {when}. The title does not fade — not for seasons, not for silence.", {
              when: status.elevatedAt ? fmtWhen(status.elevatedAt) : "",
            })}
          </p>
          {status.claimedByDawn ? (
            <p className="mt-1 text-xs leading-snug text-text-2">
              {t("oracle.dawnClaim", "Dawn, the Radiant, has claimed you as her own — the seventh seat is a patron, never a gate.")}
            </p>
          ) : null}
          <p className="mt-2 text-xs leading-snug text-text-2" data-testid="oracle-ascension-grants">
            {t("oracle.grantsLine", "Yours now: free passage between worlds (war still pays its toll) · every Oracle's greatest blessing, held at once (+{e}% economy · +{w}% weaponry · +{s}% soul) · the captain's prerequisite — the Mentor Seat may now be sought.", {
              e: grants.economy,
              w: grants.weaponry,
              s: grants.soul,
            })}
          </p>
          {status.ember ? (
            <div className="mt-2 rounded-lg border border-amber-300/40 bg-amber-400/10 px-3 py-2" data-testid="oracle-ember">
              <p className="text-xs font-bold text-amber-100">{t("oracle.emberTitle", "The power stands as an ember.")}</p>
              <p className="mt-1 text-xs leading-snug text-text-2">
                {t("oracle.emberLine", "The season turned, and the Oracle-max attributes faded — the title and free passage never do. Rekindle them with devotion play: {earned} of {needed} favor earned in deed since the turn.", {
                  earned: rekindle.deedsEarned,
                  needed: rekindle.deedsNeeded,
                })}
              </p>
              <div className="mt-2">
                <ActionButton
                  testid="oracle-rekindle"
                  size="sm"
                  variant="primary"
                  label={t("oracle.rekindleBtn", "Rekindle the power")}
                  locked={!rekindle.canRekindle}
                  reason={t("oracle.emberShort", "Earn {n} more favor in deed since the season turned — carry Codices, seek cleansings.", { n: rekindle.deedsShort })}
                  onClick={onRekindle}
                />
              </div>
              {rekindleReceipt && !rekindleReceipt.ok && rekindleReceipt.error ? (
                <p className="mt-2 text-xs font-bold text-hazard-soft">{rekindleReceipt.error}</p>
              ) : null}
            </div>
          ) : null}
          {status.proclamation ? (
            <blockquote className="mt-2 whitespace-pre-line border-l-2 border-fuchsia-300/40 pl-3 text-[11px] italic leading-snug text-text-3">
              {status.proclamation}
            </blockquote>
          ) : null}
        </div>
      ) : status.canElevate ? (
        <div className="rounded-lg border border-fuchsia-300/50 bg-fuchsia-400/10 px-3 py-3">
          <p className="text-xs font-bold text-text-1">{t("oracle.readyTitle", "The six agree. The gate stands open.")}</p>
          <p className="mt-1 text-xs leading-snug text-text-2">
            {t("oracle.readyLine", "Every seal is whole. Step forward and be named — Dawn waits on the other side, not as a judge, but as a patron.")}
          </p>
          <div className="mt-2">
            <ActionButton
              testid="oracle-elevate"
              size="sm"
              variant="primary"
              label={t("oracle.elevateBtn", "Undergo the Elevation")}
              onClick={onElevate}
            />
          </div>
          {receipt && !receipt.ok && receipt.error ? (
            <p className="mt-2 text-xs font-bold text-hazard-soft">{receipt.error}</p>
          ) : null}
        </div>
      ) : (
        <p className="text-[11px] italic leading-snug text-text-3" data-testid="oracle-ascension-sealed">
          {t("oracle.sealedLine", "Sealed {n} of six. The gate opens when every seal is whole.", { n: status.sealedCount })}
        </p>
      )}
      {receipt?.ok && receipt.dawnGreeting ? (
        <p className="text-xs italic leading-snug text-text-2">“{receipt.dawnGreeting}”</p>
      ) : null}
    </section>
  );
}

/** THE LAYING DOWN (unbound-ascension.md §7): artifact relinquishment.
 *  Every held relic stands listed with its receiving-Oracle choice and
 *  its door — always rendered (Button Law); the act is irreversible, so
 *  the door takes two taps: the first names what is about to happen,
 *  the second does it. The surrenders ledger below is the world's
 *  memory of what was laid down. No favor is granted — the section
 *  says so in the open. */
function LayingDownSection({
  state,
  metOracles,
  armedId,
  picks,
  receipt,
  t,
  onArm,
  onPick,
  onLayDown,
}: {
  state: GameState;
  metOracles: { id: string; name: string }[];
  armedId: string | null;
  picks: Record<string, string>;
  receipt: { relicId: string; result: RelinquishResult } | null;
  t: T;
  onArm: (relicId: string | null) => void;
  onPick: (relicId: string, oracleId: string) => void;
  onLayDown: (relicId: string, oracleId: string) => void;
}) {
  const relics = state.relics?.relics ?? [];
  const surrenders = relinquishmentsOf(state);
  return (
    <section aria-label={t("oracle.laydownTitle", "The Laying Down")} data-testid="oracle-laydown" className="space-y-3">
      <h3 className="text-sm font-bold text-text-1">🕊️ {t("oracle.laydownTitle", "The Laying Down")}</h3>
      <p className="text-xs leading-snug text-text-2">
        {t(
          "oracle.laydownIntro",
          "Transcendence leaves material legend behind. Lay a relic down to an Oracle you have met and it leaves your hands forever — not sold, not given to any player; surrendered. No favor changes hands for this. There is no taking it back.",
        )}
      </p>
      {relics.length === 0 ? (
        <p className="text-[11px] italic leading-snug text-text-3" data-testid="oracle-laydown-empty">
          {t("oracle.laydownEmpty", "You hold no relics. The Vault is empty; there is nothing to lay down.")}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {relics.map((rec) => {
            const view = relicPublicView(rec);
            const cooked = isCookedRelic(rec);
            const displayName = view.keeperName ?? (view.name || view.nameHistory[view.nameHistory.length - 1] || t("oracle.laydownUnnamed", "an unnamed relic"));
            const oracleId = picks[rec.id] ?? metOracles[0]?.id ?? "";
            const armed = armedId === rec.id;
            const lockedReason = metOracles.length === 0
              ? t("oracle.laydownNoMet", "You have met no Oracle — none can receive a surrender. Touch their soil in battle first.")
              : rec.incubated
                ? t("oracle.laydownIncubated", "It sleeps in incubation, mid-ceremony — let the dead week finish.")
                : undefined;
            return (
              <li key={rec.id} data-testid={`oracle-laydown-row-${rec.id}`} className="rounded-lg border border-line bg-surf-3 px-3 py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  <span className="font-bold text-text-1">{displayName}</span>
                  <span className="text-[11px] text-text-3">
                    {cooked ? t("oracle.laydownCooked", "Cooked — yours alone") : t("oracle.laydownRaw", "Raw — unnamed")}
                    {view.rackedHeroId ? ` · ${t("oracle.laydownRacked", "carried")}` : ""}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <label className="text-[11px] font-semibold text-text-2">
                    {t("oracle.laydownTo", "To")}{" "}
                    <select
                      data-testid={`oracle-laydown-oracle-${rec.id}`}
                      className="rounded-md border border-line bg-surf-2 px-2 py-1 text-xs text-text-1"
                      value={oracleId}
                      disabled={metOracles.length === 0}
                      onChange={(e) => onPick(rec.id, e.target.value)}
                    >
                      {metOracles.map((o) => (
                        <option key={o.id} value={o.id}>{o.name}</option>
                      ))}
                    </select>
                  </label>
                  {armed ? (
                    <>
                      <ActionButton
                        testid={`oracle-laydown-confirm-${rec.id}`}
                        size="sm"
                        variant="primary"
                        label={t("oracle.laydownConfirm", "Yes — lay it down forever")}
                        onClick={() => onLayDown(rec.id, oracleId)}
                      />
                      <ActionButton
                        testid={`oracle-laydown-cancel-${rec.id}`}
                        size="sm"
                        variant="secondary"
                        label={t("oracle.laydownCancel", "Keep it")}
                        onClick={() => onArm(null)}
                      />
                    </>
                  ) : (
                    <ActionButton
                      testid={`oracle-laydown-btn-${rec.id}`}
                      size="sm"
                      variant="secondary"
                      label={t("oracle.laydownBtn", "Lay it down")}
                      locked={!!lockedReason}
                      reason={lockedReason}
                      onClick={() => onArm(rec.id)}
                    />
                  )}
                </div>
                {armed ? (
                  <p className="mt-1 text-[11px] font-semibold text-hazard-soft">
                    {t("oracle.laydownWarn", "This is forever. The relic leaves your hands and does not come back.")}
                  </p>
                ) : null}
                {receipt && receipt.relicId === rec.id && !receipt.result.ok && receipt.result.error ? (
                  <p className="mt-1 text-xs font-bold text-hazard-soft">{receipt.result.error}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {surrenders.length > 0 ? (
        <div data-testid="oracle-surrenders">
          <p className="text-[11px] font-bold uppercase tracking-wide text-text-3">{t("oracle.surrenderedTitle", "Laid down, and remembered")}</p>
          <ul className="mt-1 space-y-1">
            {[...surrenders].reverse().map((s, i) => (
              <li key={`${s.relicId}-${s.at}-${i}`} className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-text-2">
                <span>
                  {s.name} — {t("oracle.surrenderedTo", "to {name}", { name: ORACLE_BY_ID[s.oracleId]?.name ?? s.oracleId })}
                  {s.cooked ? ` · ${t("oracle.laydownCooked", "Cooked — yours alone")}` : ""}
                </span>
                <span className="text-[11px] text-text-3"><Bdi dir="ltr">{fmtWhen(s.at)}</Bdi></span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/** SIX-SERVER STANDING (unbound-ascension.md §2): the player's standing
 *  read across the registered worlds — this world from its own ledger,
 *  the others over the raid wire. Display only: nothing read here is
 *  written into any favor ledger. A world that cannot be read says so;
 *  a world where the account holds no colony says that instead. */
function WorldsStandingSection({
  reads,
  t,
  onRead,
}: {
  reads: WorldStandingRead[] | null;
  t: T;
  onRead: () => void;
}) {
  return (
    <section aria-label={t("oracle.worldsTitle", "Standing across the worlds")} data-testid="oracle-worlds" className="space-y-3">
      <h3 className="text-sm font-bold text-text-1">🌐 {t("oracle.worldsTitle", "Standing across the worlds")}</h3>
      <p className="text-xs leading-snug text-text-2">
        {t(
          "oracle.worldsIntro",
          "The Unbound are agreed upon by every world, not one. Here is your Oracle standing as each world keeps it — read across the worlds, never carried between them: trust is earned on the soil where it is spent.",
        )}
      </p>
      <div>
        <ActionButton
          testid="oracle-worlds-read"
          size="sm"
          variant="secondary"
          label={t("oracle.worldsBtn", "Read my standing across the worlds")}
          onClick={onRead}
        />
      </div>
      {reads ? (
        <ul className="space-y-1.5" data-testid="oracle-worlds-list">
          {reads.map((r) => {
            const six = r.standing?.rows.filter((row) => row.oracleId !== "unbound") ?? [];
            const met = six.filter((row) => row.met).length;
            const maxed = six.filter((row) => row.met && row.level >= 5).length;
            return (
              <li key={r.worldId} data-testid={`oracle-world-${r.worldId}`} className="rounded-lg border border-line bg-surf-3 px-3 py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  <span className="font-bold text-text-1">{r.worldId}</span>
                  <span className="text-[11px] text-text-3">
                    {r.state === "read"
                      ? t("oracle.worldsRead", "Met {met} of six · {maxed} at max trust · contribution {n}", { met, maxed, n: r.standing?.contribution ?? 0 })
                      : r.state === "no_colony"
                        ? t("oracle.worldsNoColony", "No colony of yours stands on this world.")
                        : t("oracle.worldsUnread", "This world could not be read just now.")}
                  </span>
                </div>
                {r.standing?.elevated ? (
                  <p className="mt-0.5 text-[11px] font-semibold text-fuchsia-200">{t("oracle.worldsElevated", "On this world, you are Unbound.")}</p>
                ) : r.standing?.fallen ? (
                  <p className="mt-0.5 text-[11px] font-semibold text-red-200">{t("oracle.worldsFallen", "On this world, you stand Fallen.")}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

export default function OracleHall({
  state,
  now,
  token,
  onAction,
  onGoTo,
}: {
  state: GameState;
  now: number;
  token?: string;
  onAction: Act;
  /** Deep-link out of the Hall (owner's Go buttons): close + switch tab. */
  onGoTo: (tab: Tab) => void;
}) {
  const t = useT();
  const view = useMemo(() => buildOracleStanding(state, now), [state, now]);
  const gate = useMemo(() => ascensionStatus(state), [state]);
  const grants = useMemo(() => ascensionBonuses(state), [state]);
  const rekindle = useMemo(() => rekindleStatus(state), [state]);
  const [receipts, setReceipts] = useState<Record<string, AudienceResult>>({});
  const [elevationReceipt, setElevationReceipt] = useState<ElevationResult | null>(null);
  const [rekindleReceipt, setRekindleReceipt] = useState<RekindleResult | null>(null);
  const [worldReads, setWorldReads] = useState<WorldStandingRead[] | null>(null);
  const [laydownArmed, setLaydownArmed] = useState<string | null>(null);
  const [laydownPicks, setLaydownPicks] = useState<Record<string, string>>({});
  const [laydownReceipt, setLaydownReceipt] = useState<{ relicId: string; result: RelinquishResult } | null>(null);

  const elevate = async () => {
    if (!token) return;
    const res = await onAction(() => oracleElevateFn({ data: { token } }), "oracle-elevate");
    if (res?.elevation) setElevationReceipt(res.elevation);
  };

  const doRekindle = async () => {
    if (!token) return;
    const res = await onAction(() => oracleRekindleFn({ data: { token } }), "oracle-rekindle");
    if (res?.rekindle) setRekindleReceipt(res.rekindle);
  };

  const readWorlds = async () => {
    if (!token) return;
    const res = await onAction(() => oracleWorldStandingFn({ data: { token } }), "oracle-world-standing");
    if (res?.worlds) setWorldReads(res.worlds);
  };

  const layDown = async (relicId: string, oracleId: string) => {
    if (!token || !oracleId) return;
    const res = await onAction(
      () => oracleRelinquishFn({ data: { token, relicId, oracleId } }),
      "oracle-relinquish",
    );
    setLaydownArmed(null);
    if (res?.relinquish) setLaydownReceipt({ relicId, result: res.relinquish });
  };

  const petition = async (row: OracleStandingRow) => {
    if (!token) return;
    const res = await onAction(
      () => oracleAudienceFn({ data: { token, oracleId: row.id } }),
      "oracle-audience",
    );
    if (res?.audience) {
      setReceipts((r) => ({ ...r, [row.id]: res.audience! }));
    }
  };
  const donate = (row: OracleStandingRow) => {
    if (!token) return;
    void onAction(() => oracleDonateFn({ data: { token, oracleId: row.id, count: 1 } }), "oracle-donate");
  };
  const cleanse = (row: OracleStandingRow) => {
    if (!token) return;
    void onAction(() => oracleCleanseFn({ data: { token, oracleId: row.id } }), "oracle-cleanse");
  };

  return (
    <div data-testid="oracle-hall" className="space-y-4">
      <PageBanner
        image="/art/banners/oracles-blessing.webp"
        title={`🔮 ${t("oracle.title", "The Oracle Hall")}`}
        sub={t("oracle.sub", "Her standing is the ground everything is weighed on.")}
        focal="center 40%"
      />
      <p className="text-xs leading-snug text-text-2">{t("oracle.grace", "Luck in this world is the grace of the Oracle — the air in every throw, every charge, every harvest is her standing, made visible. This Hall is where you read it.")}</p>
      <p className="text-xs leading-snug text-text-3">
        {t("oracle.intro", "Seven Oracles watch the worlds. Your standing with each is earned — by deeds, by Codices carried, by purity kept — and never bought. Here is where you stand, and what would raise you.")}{" "}
        {t("oracle.metCount", "You have met {met} of the six.", { met: view.metCount })}
      </p>

      <DailyWordSection state={state} now={now} t={t} />

      <div className="space-y-3">
        {view.rows.map((row) => (
          <OracleCard
            key={row.id}
            row={row}
            codicesHeld={view.codicesHeld}
            receipt={receipts[row.id]}
            t={t}
            onDonate={donate}
            onCleanse={cleanse}
            onPetition={(r) => void petition(r)}
            onGoTo={onGoTo}
          />
        ))}
      </div>

      <AscensionGateSection
        status={gate}
        grants={grants}
        receipt={elevationReceipt}
        rekindle={rekindle}
        rekindleReceipt={rekindleReceipt}
        t={t}
        onElevate={() => void elevate()}
        onRekindle={() => void doRekindle()}
      />

      <LayingDownSection
        state={state}
        metOracles={view.rows.filter((r) => r.met).map((r) => ({ id: r.id, name: r.def.name }))}
        armedId={laydownArmed}
        picks={laydownPicks}
        receipt={laydownReceipt}
        t={t}
        onArm={setLaydownArmed}
        onPick={(relicId, oracleId) => setLaydownPicks((p) => ({ ...p, [relicId]: oracleId }))}
        onLayDown={(relicId, oracleId) => void layDown(relicId, oracleId)}
      />

      <WorldsStandingSection reads={worldReads} t={t} onRead={() => void readWorlds()} />

      {/* THE DING RECORD — every ding, readable (owner 2026-10-22). */}
      <section aria-label={t("oracle.dingTitle", "The ding record")} data-testid="oracle-ding-record">
        <h3 className="text-sm font-bold text-text-1">📕 {t("oracle.dingTitle", "The ding record")}</h3>
        {view.dings.length === 0 ? (
          <p className="mt-1 text-xs italic leading-snug text-text-3">
            {t("oracle.dingEmpty", "No dings. She has never had cause to mark you down.")}
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {view.dings.map((d, i) => (
              <li
                key={`${d.at}-${i}`}
                className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-hazard/30 bg-hazard/5 px-3 py-2 text-xs text-text-2"
              >
                <span>
                  {t("oracle.dingLine", "{name} — {n} favor dinged, petition {count} in a day", {
                    name: view.rows.find((r) => r.id === d.oracleId)?.def.name ?? d.oracleId,
                    n: d.favorLost,
                    count: d.asksInWindow,
                  })}
                </span>
                <span className="text-[11px] text-text-3">
                  <Bdi dir="ltr">{fmtWhen(d.at)}</Bdi>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-[11px] leading-snug text-text-3">
        {t("oracle.footing", "Attention follows real dents. Your contribution, as the world measures it: {n}. Deeds move it; presence and spending never do.", {
          n: Math.floor(view.contribution),
        })}
      </p>
    </div>
  );
}
