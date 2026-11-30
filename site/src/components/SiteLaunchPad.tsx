// SITE LAUNCH PAD — REDUNDANCY BY DESIGN (owner 2026-10-16): "if I'm
// going to click a site right there, I want to know if I can explore it
// or not… if they want to begin exploration right from right there, they
// have every right." ONE shared pad — eligibility + reason + the full
// bill + the commit — mounted at every surface where a site appears:
// the WorldGlobe site sheet, the Circuit map's node sheet, and anywhere
// else a site shows its face. The ExpeditionTab hangar flow is untouched
// and stays the other door; both doors run the same engine path (the
// page's launchFn) and deep zones detour through the same RiskModal.
import { useRef, useState } from "react";
import type { GameState, Zone } from "../game/types";
import { benchShortItems, engineHelpers, expeditionReasonLine, EXPEDITION_BENCH_REASONS, type ExpeditionRefusal } from "../game/client-utils";
import type { CraftKind } from "../game/engine";
import { sound } from "../game/sound";
import { useT } from "./i18n/I18n";
import RiskModal from "./RiskModal";
import { explorationQueueLedger } from "../game/queues";
import { CommitShortageModal, useCommitFlow } from "./commit-supplies";
import SiteYieldLine from "./SiteYieldLine";
import SiteStabilityRead from "./SiteStabilityRead";
import CircuitDetailsButton from "./CircuitDetailsButton";

// OPERATIONS FOLD (Nov 23 2026): the Operations Room's launch face reads
// the SAME refusal wording the pad speaks — one wording, two surfaces.
// The wording itself lives in game/client-utils (expeditionReasonLine)
// so the site-box shortage pop-up speaks it too (Nov 25 2026); these
// aliases keep the standing importers (OperationsRoom, CommandOverview)
// and this pad's own call sites untouched.
export const padReasonLine = expeditionReasonLine;
export const PAD_BENCH_REASONS = EXPEDITION_BENCH_REASONS;
const BENCH_REASONS: ReadonlySet<ExpeditionRefusal> = EXPEDITION_BENCH_REASONS;
const reasonLine = expeditionReasonLine;

export default function SiteLaunchPad({
  state,
  zone,
  onLaunch,
  onOpenCircuit,
  onPrepare,
  onBuySupplies,
  onCraft,
  onQueueRun,
  onDropQueuedRun,
  onClearExplorationQueue,
}: {
  state: GameState;
  zone: Zone;
  /** The EXISTING launch path (the page's launchFn through act()) —
   *  the pad adds no second way to spend supplies. */
  onLaunch: (zoneId: string, scientists: number) => void;
  /** THE EXPLORATION QUEUE (Hans, Nov 26 2026) — line this run up
   *  behind the teams in the field; it launches itself when a slot
   *  frees, inside the 24-hour queue clock. Unwired = no queue door. */
  onQueueRun?: (zoneId: string, scientists: number) => void;
  onDropQueuedRun?: (itemId: string) => void;
  onClearExplorationQueue?: () => void;
  /** The host's craft verb (craftFn through act()) — the shortage
   *  pop-up's BUILD step (Nov 25 2026). Unwired = the pop-up offers
   *  the bench door instead of building in place. */
  onCraft?: (kind: CraftKind, count: number) => Promise<unknown> | unknown;
  /** CIRCUIT SIGNPOST (owner 2026-10-24): the pad states the yields; the
   *  site's full description lives on the Circuit Map. Provided by every
   *  surface EXCEPT the Circuit Map's own node sheet (which must not point
   *  at itself) — unwired = no button. Carries the site's id so the map
   *  can center and highlight its node on arrival. */
  onOpenCircuit?: (zoneId: string) => void;
  /** PREPARE WALKS (owner 2026-10-24): the RiskModal's "Go Back &
   *  Prepare" and the bench-refusals' Go button route HERE — the host
   *  walks the player to the Exploration Workshop, onto the very item
   *  that is short, and the way back retraces to this pad's sheet. The
   *  pad previously closed the modal and left a text note that named
   *  nothing and went nowhere (the owner's Circuit dead-end). Unwired =
   *  the modal falls back to a note that at least NAMES the shortfall. */
  onPrepare?: (zone: Zone, scientists: number) => void;
  /** The supplies remedy: raw supplies are bought, not built — this
   *  opens the host's store. Unwired = no button (the refusal line still
   *  states hold/need/short in numbers). */
  onBuySupplies?: () => void;
}) {
  const t = useT();
  const [scientists, setScientists] = useState(1);
  const [riskOpen, setRiskOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const lockRef = useRef(0);
  const elig = engineHelpers.eligibility(state, zone);
  const bill = elig.bill;
  const maxSci = Math.max(1, state.scientists);
  const sci = Math.min(scientists, maxSci);

  const commit = () => {
    // Click Law: an in-flight press never stacks a second launch.
    const nowMs = Date.now();
    if (nowMs - lockRef.current < 1200) return;
    lockRef.current = nowMs;
    if (!elig.ok) return;
    if (elig.needsRiskConfirm) {
      sound.click();
      setRiskOpen(true);
      return;
    }
    sound.deploy();
    setNote(t("pad.launched", "Team dispatched to {zone} — watch the run from Exploration.", { zone: zone.name }));
    onLaunch(zone.id, sci);
  };

  // COMMIT SUPPLIES IN THE BOX (owner, Nov 25 2026): a press while
  // short no longer dies on a disabled button — it opens the shortage
  // pop-up (build-then-commit + the per-login don't-remind toggle),
  // or, once silenced for the login, builds-then-commits directly.
  // Eligibility green → commit() above runs exactly as before.
  const commitHandlers = { onLaunch, onCraft, onBuySupplies, onPrepare, onNote: (m: string) => setNote(m) };
  const flow = useCommitFlow({ state, zone, scientists: sci, handlers: commitHandlers, proceed: commit });

  return (
    <div className="mt-3 rounded-xl border border-white/10 bg-black/40 p-3" data-testid="site-launch-pad">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
          {t("pad.title", "Explore from here")}
        </p>
        <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-red-300">
          {t("play.zones.risk", "Risk {n}", { n: zone.risk })}
        </span>
      </div>

      {/* Eligibility — the answer, in place, before any commitment. */}
      {elig.ok ? (
        <p className="mt-2 text-[13px] font-medium text-emerald-300">
          {t("pad.ready", "✓ You can explore this site now.")}
        </p>
      ) : (
        elig.reason && (
          <p role="status" className="mt-2 text-[13px] leading-snug text-amber-200">
            {reasonLine(t, elig.reason, elig.need, elig.have, elig.activeCount, elig.maxSlots)}
          </p>
        )
      )}

      {/* THE REMEDY (owner 2026-10-24): a refusal is only half an answer —
          the other half is the door to its fix, standing beside it. The
          remedy shows ONLY for the shortfall it actually fixes: raw
          supplies point at the store (they are bought, not built); a
          bench-made shortfall (kits, fuel, battery, mechanics) points at
          the Workshop bench. Same standard as the trip brief's bench
          line: one line, one Go button, only when it is the remedy. */}
      {!elig.ok && elig.reason === "supplies" && onBuySupplies && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="text-[13px] font-medium text-amber-200">
            {t("pad.remedySupplies", "Supplies refill as the colony earns — or buy more at the store.")}
          </p>
          <button
            type="button"
            onClick={() => { sound.click(); onBuySupplies(); }}
            className="min-h-[44px] rounded-lg border border-amber-300/40 px-3 text-sm font-semibold text-amber-100 hover:bg-amber-400/10"
          >
            {t("pad.buySupplies", "Buy supplies →")}
          </button>
        </div>
      )}
      {!elig.ok && elig.reason && BENCH_REASONS.has(elig.reason) && onPrepare && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="text-[13px] font-medium text-amber-200">
            {t("pad.remedyBench", "The Workshop bench forges what's missing.")}
          </p>
          <button
            type="button"
            onClick={() => { sound.click(); onPrepare(zone, sci); }}
            className="min-h-[44px] rounded-lg border border-amber-300/40 px-3 text-sm font-semibold text-amber-100 hover:bg-amber-400/10"
          >
            {t("pad.toBench", "Go to the bench →")}
          </button>
        </div>
      )}

      {/* THE BILL — the same itemized numbers the RiskModal and the
          hangar quote (one helper, every surface). */}
      <ul className="mt-2 space-y-1 text-[13px]">
        <li className="flex items-baseline justify-between gap-3">
          <span className="text-gray-400">{t("play.risk.billOps", "Operations — gear & crew")}</span>
          <span className="text-gray-200">{bill.operations.toLocaleString()} 📦</span>
        </li>
        <li className="flex items-baseline justify-between gap-3">
          <span className="text-gray-400">{t("play.risk.billDemand", "Rung demand")}</span>
          <span className="text-gray-200">{bill.demand.toLocaleString()} 📦</span>
        </li>
        {bill.ordnanceSupplies > 0 && (
          <li className="flex items-baseline justify-between gap-3">
            <span className="text-gray-400">{t("play.risk.billOrdnance", "Ordnance")}</span>
            <span className="text-gray-200">{bill.ordnanceSupplies.toLocaleString()} 📦</span>
          </li>
        )}
        {bill.ordnanceEmbers > 0 && (
          <li className="flex items-baseline justify-between gap-3">
            <span className="text-gray-400">{t("play.risk.billOrdEmbers", "Ordnance Embers")}</span>
            <span className="text-gray-200">{bill.ordnanceEmbers.toLocaleString()} 🧯</span>
          </li>
        )}
        <li className="flex items-baseline justify-between gap-3 border-t border-white/10 pt-1.5 font-semibold">
          <span className="text-gray-200">{t("play.risk.billTotal", "Total")}</span>
          <span className={bill.affordable ? "text-ember-soft" : "text-red-300"}>{bill.totalSupplies.toLocaleString()} 📦</span>
        </li>
      </ul>
      <p className={`mt-1 text-end text-[11px] ${bill.affordable ? "text-gray-500" : "text-red-300"}`}>
        {bill.affordable
          ? t("play.risk.billHold", "You hold {held} 📦 → {after} after launch", { held: bill.heldSupplies.toLocaleString(), after: bill.afterSupplies.toLocaleString() })
          : t("play.risk.billShort", "You hold {held} 📦 — short {short} 📦", { held: bill.heldSupplies.toLocaleString(), short: (bill.totalSupplies - bill.heldSupplies).toLocaleString() })}
      </p>

      {/* THE YIELD — what this site pays, from the engine's own loot
          tables (owner 2026-10-24; game/site-yields.ts). Follows the
          pad's own team-size stepper, since crew size moves the yield. */}
      <SiteYieldLine state={state} zone={zone} scientists={sci} className="mt-2" />

      {/* STABILITY READ (Living Sites): the pad is a place a player
          LOOKS at a site — the ground states its stability in words,
          right under what it pays. Never a countdown. */}
      <SiteStabilityRead state={state} zoneId={zone.id} className="mt-1" />

      {/* CIRCUIT SIGNPOST (owner 2026-10-24): the yields are stated here;
          the full description lives on the Circuit Map — one tap takes
          the player there, to this site's own node. */}
      {onOpenCircuit && (
        <div className="mt-2">
          <CircuitDetailsButton zoneId={zone.id} onOpen={onOpenCircuit} />
        </div>
      )}

      {/* Team size + the commit, in place. */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs text-gray-400">{t("exp.scientists")}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={t("pad.fewerScientists", "Fewer scientists")}
            onClick={() => { setScientists((s) => Math.max(1, s - 1)); sound.click(); }}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-lg text-white hover:bg-white/10"
          >
            −
          </button>
          <span className="w-8 text-center text-sm font-bold text-white">{sci}</span>
          <button
            type="button"
            aria-label={t("pad.moreScientists", "More scientists")}
            onClick={() => { setScientists((s) => Math.min(maxSci, s + 1)); sound.click(); }}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-lg text-white hover:bg-white/10"
          >
            +
          </button>
        </div>
        <button
          type="button"
          onClick={flow.press}
          disabled={flow.building}
          className="ms-auto min-h-[44px] rounded-lg bg-ember px-4 py-2 text-sm font-semibold text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {flow.building
            ? t("commit.buildingShort", "Building…")
            : t("play.exp.commitPrice", "Commit Supplies — {total} 📦", { total: bill.totalSupplies.toLocaleString() })}
        </button>
      </div>
      {note && (
        <p role="status" className="mt-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[12px] text-gray-300">
          {note}
        </p>
      )}
      {onQueueRun && (
        <ExplorationQueueBlock
          state={state}
          onQueueRun={() => {
            sound.click();
            setNote(t("pad.queued", "Lined up — {zone} launches itself when a team comes home.", { zone: zone.name }));
            onQueueRun(zone.id, sci);
          }}
          onDropQueuedRun={onDropQueuedRun}
          onClearExplorationQueue={onClearExplorationQueue}
        />
      )}
      {flow.modalOpen && (
        <CommitShortageModal
          state={state}
          zone={zone}
          scientists={sci}
          handlers={commitHandlers}
          onClose={() => flow.setModalOpen(false)}
          onBuild={flow.buildFromModal}
        />
      )}

      {/* Deep zones detour through the SAME pre-launch risk pop-up the
          hangar uses — bill included (owner: the pop-up governs deep runs). */}
      {riskOpen && (
        <RiskModal
          state={state}
          zone={zone}
          scientists={sci}
          onGo={() => {
            setRiskOpen(false);
            sound.deploy();
            setNote(t("pad.launched", "Team dispatched to {zone} — watch the run from Exploration.", { zone: zone.name }));
            onLaunch(zone.id, sci);
          }}
          onPrepare={() => {
            setRiskOpen(false);
            if (onPrepare) {
              // PREPARE WALKS: the host takes the player to the bench,
              // onto the item that is short — no note can substitute.
              sound.click();
              onPrepare(zone, sci);
              return;
            }
            // Unwired host: the note at least NAMES the shortfall (the
            // bench computation, in the player's own numbers) instead of
            // gesturing at a workshop it cannot take him to.
            const shorts = engineHelpers.benchShorts(state, zone, sci);
            setNote(shorts.length > 0
              ? t("pad.prepareHintShort", "Short: {items} — the Workshop on the Exploration page forges them.", { items: benchShortItems(t, shorts) })
              : t("pad.prepareHint", "The Workshop builds what's missing — forge the gear, then Commit from here or the hangar."));
          }}
          onSafer={() => {
            setRiskOpen(false);
            setNote(t("pad.saferHint", "The deep can wait — pick a milder site and its pad will clear you in place."));
          }}
          onCancel={() => { setRiskOpen(false); sound.click(); }}
        />
      )}
    </div>
  );
}

/* ============================================================================
   THE EXPLORATION QUEUE (Hans, Nov 26 2026) — the pad's line-up door.
   Runs lined up here launch themselves, in order, as teams come home;
   the line holds at most a rolling 24 hours of runs (game/queues.ts).
   A head that can't launch holds with the launch verb's own refusal.
   ========================================================================== */
function ExplorationQueueBlock({
  state,
  onQueueRun,
  onDropQueuedRun,
  onClearExplorationQueue,
}: {
  state: GameState;
  onQueueRun: () => void;
  onDropQueuedRun?: (itemId: string) => void;
  onClearExplorationQueue?: () => void;
}) {
  const t = useT();
  const ledger = explorationQueueLedger(state, Date.now());
  return (
    <div className="mt-3 rounded-xl border border-sky-400/20 bg-sky-400/5 p-3" data-testid="exploration-queue-block">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-sky-200">{t("pad.queueTitle", "🧭 Exploration Queue")}</span>
        <span className="text-[11px] text-sky-200/80">{t("pad.queueClock", "Lined up {work} · room {room} (24h clock)", { work: ledger.workSpan, room: ledger.roomSpan })}</span>
      </div>
      {ledger.items.length > 0 ? (
        <ol className="mt-2 space-y-1">
          {ledger.items.map((item, idx) => (
            <li key={item.id} className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-xs text-gray-200">
              <span className="text-sky-300">{idx + 1}.</span>
              <span className="font-medium text-white">{item.zoneName}</span>
              <span className="text-gray-400">{item.scientists} 🧑‍🔬 · {item.span}</span>
              {onDropQueuedRun && (
                <button type="button" aria-label={t("pad.queueDrop", "Drop from queue")} onClick={() => { sound.click(); onDropQueuedRun(item.id); }} className="ms-auto rounded border border-white/15 px-1.5 py-0.5 text-gray-300 hover:bg-white/10">✕</button>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-1 text-[11px] text-gray-400">{t("pad.queueEmpty", "No runs lined up. Queue the day's exploring now and let the teams roll.")}</p>
      )}
      {ledger.waitingReason && (
        <p className="mt-2 text-[11px] font-medium text-amber-200" data-testid="exploration-queue-waiting">⏸ {ledger.waitingReason}</p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="exploration-queue-add"
          onClick={onQueueRun}
          className="min-h-[36px] rounded-lg border border-sky-300/50 bg-sky-400/15 px-3 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-400/25"
        >
          {t("pad.queueAdd", "＋ Line up this run")}
        </button>
        {ledger.items.length > 0 && onClearExplorationQueue && (
          <button type="button" onClick={() => { sound.click(); onClearExplorationQueue(); }} className="min-h-[36px] rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-gray-300">
            {t("pad.queueClear", "Clear")}
          </button>
        )}
      </div>
    </div>
  );
}
