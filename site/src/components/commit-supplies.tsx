// COMMIT SUPPLIES IN EVERY SITE BOX (owner, Nov 25 2026): "instead of
// scrolling back up to the top to fucking launch the fucker — put
// COMMIT SUPPLIES right there in the box with it… have it clickable.
// If I'm short supplies, just have a little pop-up that says, build
// supplies and then commit. Have a little toggle right there next to
// it says don't remind me again in this login."
//
// ONE flow behind every site box in the game — the launch pad, the
// picker rows, the zone cards, the hangar cards, the shared
// SiteLaunchPad (globe sheet + Circuit sheet), the Operations Room's
// launch face, and the Command Overview's landed boxes:
//
//   · press while eligible → the host's own launch discipline runs
//     (deep zones still detour through the host's RiskModal; the
//     server verb is the page's launchFn — no second commit path).
//   · press while short → the shortage pop-up: the NEED / HAVE / SHORT
//     ledger, what the Workshop bench can build, and the one action
//     BUILD SUPPLIES AND THEN COMMIT. "Build" is literal for what the
//     bench makes (Tier-0 kits, convoy fuel / battery / mechanics —
//     engineHelpers.blockingBenchCrafts); raw supplies are NOT
//     bench-made anywhere in this game, so a supplies shortfall is
//     named in the pop-up with its real remedy (the store) — never a
//     fake "built" number, never a silent fail.
//   · the build runs across state refreshes: craft the current first
//     refusal's bench items → the page's state lands → re-derive →
//     repeat, until the run is eligible (then the host proceeds) or
//     nothing bench-made remains (then the refusal is spoken in the
//     engine's own words, in place).
//   · the toggle silences the pop-up for THIS LOGIN ONLY
//     (game/commit-reminder.ts): a short press then builds-then-
//     commits directly, and if the run still cannot go, the refusal
//     line is spoken — never silent either way.
//   · THE DEEP-SITE SUIT GATE (owner ruling, Nov 25 2026): a deep
//     site whose suit set isn't in stores stands HANGARED — the
//     hangar's lock. Launch eligibility never counts the suits (an
//     under-geared run is legal and pays in radiation), so without
//     this gate a commit press on a locked box would sail past the
//     lock — and a locked box without the button at all stranded
//     the player short one suit with no door (the Dark Matter
//     Observatory, live on production). The flow treats the missing
//     suits as a buildable shortage like any other: the pop-up
//     ledgers them, BUILD forges them at the bench (hazmat is a
//     bench craft), and once the set stands in stores the site is
//     reachable and the run commits through the normal discipline.
import { useEffect, useRef, useState } from "react";
import type { GameState, Zone } from "../game/types";
import { CRAFT, CRAFT_RESOURCE_KEY, deepSiteSuitNeed, isDeepZone, type CraftKind } from "../game/engine";
import { benchShortLabel, engineHelpers, expeditionReasonLine, expeditionDeepSuitShort as deepSuitShort, type BenchShort } from "../game/client-utils";
import { commitReminderSuppressed, suppressCommitReminder } from "../game/commit-reminder";
import { sound } from "../game/sound";
import { useT } from "./i18n/I18n";
import RiskModal from "./RiskModal";

export interface CommitFlowHandlers {
  /** The EXISTING launch path (the page's launchFn through act()). */
  onLaunch: (zoneId: string, scientists: number) => void;
  /** The host's craft verb (craftFn through act()). Unwired = the
   *  pop-up offers the bench door instead of building in place. */
  onCraft?: (kind: CraftKind, count: number) => Promise<unknown> | unknown;
  /** The supplies remedy door (the store). */
  onBuySupplies?: () => void;
  /** The bench remedy door (walk to the Workshop). */
  onPrepare?: (zone: Zone, scientists: number) => void;
  /** Speak an outcome line in the host's own voice (the page flash).
   *  Unwired = the flow renders its own note line under the button. */
  onNote?: (msg: string) => void;
}

export function useCommitFlow({ state, zone, scientists, handlers, proceed }: {
  state: GameState;
  zone: Zone;
  scientists: number;
  handlers: CommitFlowHandlers;
  /** The host's own launch discipline once eligibility is green —
   *  click locks, the deep-zone RiskModal detour, the launched note:
   *  all stay the host's, exactly as before this flow existed. */
  proceed: () => void;
}) {
  const t = useT();
  const [modalOpen, setModalOpen] = useState(false);
  const [building, setBuilding] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const flowRef = useRef<{ rounds: number; lastKey: string } | null>(null);
  const proceedRef = useRef(proceed);
  proceedRef.current = proceed;
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const speak = (msg: string) => {
    if (handlersRef.current.onNote) handlersRef.current.onNote(msg);
    else setNote(msg);
  };

  const stepRef = useRef<(s: GameState) => void>(() => {});
  stepRef.current = (s: GameState) => {
    const flow = flowRef.current;
    if (!flow) return;
    // THE SUIT GATE FIRST: while the deep site's suit set is short,
    // the bench forges hazmat — the site isn't reachable until the
    // set stands in stores, whatever eligibility says. A stall
    // (supplies dry mid-forge, no bench wired) stops and speaks.
    const suits = deepSuitShort(s, zone);
    if (suits > 0) {
      const craft = handlersRef.current.onCraft;
      const stopSuits = () => {
        flowRef.current = null;
        setBuilding(false);
        if (!craft) {
          speak(t("commit.suitsBench", "🧥 Short {short} hazmat suit(s) for this deep site — forge them at the Workshop bench, then Commit.", { short: suits }));
        } else {
          speak(t("commit.suitsBlocked", "🧥 Short {short} hazmat suit(s) for this deep site — forging them costs {cost} 📦 and you hold {held} 📦.", {
            short: suits,
            cost: (CRAFT.hazmat.supplies * suits).toLocaleString(),
            held: Math.floor(s.resources.supplies).toLocaleString(),
          }));
        }
      };
      if (!craft || flow.rounds >= 8) {
        stopSuits();
        return;
      }
      const key = `hazmat:${suits}:${Math.floor(s.resources.supplies)}:${Math.floor(s.resources.hazmat)}`;
      if (key === flow.lastKey) {
        stopSuits();
        return;
      }
      flow.lastKey = key;
      flow.rounds += 1;
      setNote(t("commit.building", "Forging {item} at the bench…", { item: `${benchShortLabel(t, "hazmat")} ×${suits}` }));
      void Promise.resolve(craft("hazmat", suits)).catch(() => {});
      return;
    }
    const e = engineHelpers.eligibility(s, zone);
    if (e.ok) {
      flowRef.current = null;
      setBuilding(false);
      proceedRef.current();
      return;
    }
    const crafts = engineHelpers.blockingBenchCrafts(s, zone, scientists);
    const craft = handlersRef.current.onCraft;
    const stop = () => {
      flowRef.current = null;
      setBuilding(false);
      // Still blocked, and nothing (more) the bench can do: the
      // refusal is spoken in the engine's own words — never silent.
      if (e.reason) speak(expeditionReasonLine(t, e.reason, e.need, e.have, e.activeCount, e.maxSlots));
    };
    if (!craft || crafts.length === 0 || flow.rounds >= 8) {
      stop();
      return;
    }
    const c = crafts[0];
    // No-progress guard: the same craft, at the same stores, as the
    // last round means the batch landed nothing (supplies ran dry
    // mid-forge) — stop and speak rather than spend the player's taps.
    const key = `${c.kind}:${c.short}:${Math.floor(s.resources.supplies)}:${Math.floor(s.resources[CRAFT_RESOURCE_KEY[c.kind]] ?? 0)}`;
    if (key === flow.lastKey) {
      stop();
      return;
    }
    flow.lastKey = key;
    flow.rounds += 1;
    setNote(t("commit.building", "Forging {item} at the bench…", { item: `${benchShortLabel(t, c.kind)} ×${c.short}` }));
    void Promise.resolve(craft(c.kind, c.short)).catch(() => {});
  };

  // Each state refresh steps a live build one round further.
  useEffect(() => {
    stepRef.current(state);
  }, [state]);

  const startBuild = () => {
    flowRef.current = { rounds: 0, lastKey: "" };
    setBuilding(true);
    stepRef.current(state);
  };

  /** The one press every site-box commit makes. */
  const press = () => {
    if (building) return;
    const e = engineHelpers.eligibility(state, zone);
    // Eligible AND the deep suit gate clear → the host proceeds. A
    // short suit set is a shortage like any other: the pop-up (or,
    // silenced, the direct build) is the door that forges them.
    if (e.ok && deepSuitShort(state, zone) === 0) {
      proceedRef.current();
      return;
    }
    sound.error();
    if (commitReminderSuppressed(state)) {
      // Silenced for this login: build-then-commit directly; if the
      // run still cannot go, the flow speaks the refusal in place.
      startBuild();
      return;
    }
    setModalOpen(true);
  };

  const buildFromModal = (dontRemind: boolean) => {
    if (dontRemind) suppressCommitReminder(state);
    setModalOpen(false);
    sound.click();
    startBuild();
  };

  return { modalOpen, setModalOpen, building, note, setNote, press, startBuild, buildFromModal };
}

/** THE SHORTAGE POP-UP — small, spelled out, one action. It stays
 *  open until the player chooses (the RiskModal rule): the build
 *  action, a remedy door, or Not now. */
export function CommitShortageModal({ state, zone, scientists, handlers, onClose, onBuild }: {
  state: GameState;
  zone: Zone;
  scientists: number;
  handlers: CommitFlowHandlers;
  onClose: () => void;
  /** BUILD SUPPLIES AND THEN COMMIT was pressed (with the toggle's
   *  state) — the hook's buildFromModal. */
  onBuild: (dontRemind: boolean) => void;
}) {
  const t = useT();
  const [dontRemind, setDontRemind] = useState(false);
  const elig = engineHelpers.eligibility(state, zone);
  const bill = elig.bill;
  const crafts = engineHelpers.blockingBenchCrafts(state, zone, scientists);
  // The deep suit gate stands in the same ledger: the missing suits
  // are bench-made, so they join the build list (first — the site
  // isn't reachable until its set stands in stores).
  const suitShort = deepSuitShort(state, zone);
  const suitNeed = isDeepZone(zone.radiationLevel) ? deepSiteSuitNeed(zone) : 0;
  const buildCrafts: BenchShort[] = suitShort > 0 ? [{ kind: "hazmat", short: suitShort }, ...crafts] : crafts;
  const canBuild = !!handlers.onCraft && buildCrafts.length > 0;
  const buildCost = buildCrafts.reduce((sum, c) => sum + CRAFT[c.kind].supplies * c.short, 0);
  const suppliesShort = Math.max(0, bill.totalSupplies - bill.heldSupplies);
  const hardReason = elig.reason && elig.reason !== "supplies" && !canBuild ? elig.reason : null;

  const primary = canBuild
    ? { label: t("commit.buildThenCommit", "BUILD SUPPLIES AND THEN COMMIT"), run: () => onBuild(dontRemind) }
    : buildCrafts.length > 0 && handlers.onPrepare
      ? { label: t("pad.toBench", "Go to the bench →"), run: () => { if (dontRemind) suppressCommitReminder(state); onClose(); sound.click(); handlers.onPrepare!(zone, scientists); } }
      : elig.reason === "supplies" && handlers.onBuySupplies
        ? { label: t("pad.buySupplies", "Buy supplies →"), run: () => { if (dontRemind) suppressCommitReminder(state); onClose(); sound.click(); handlers.onBuySupplies!(); } }
        : null;

  return (
    <div className="fixed inset-0 z-[95] modal-wrap bg-black/75 flex items-center justify-center p-4" data-testid="commit-shortage-modal">
      <div className="w-full max-w-md rounded-2xl border border-amber-300/30 bg-[#171310] p-4 shadow-2xl">
        <p className="text-sm font-bold text-amber-100">
          {t("commit.shortTitle", "Short on the run to {zone}", { zone: zone.name })}
        </p>

        {/* THE LEDGER — NEED / HAVE / SHORT, spelled out. */}
        <div className="mt-3 space-y-1.5 text-[13px] leading-snug">
          {suppliesShort > 0 && (
            <p className="text-gray-200">
              📦 {t("resource.supplies", "Supplies")} —{" "}
              <b>{t("commit.need", "NEED")} {bill.totalSupplies.toLocaleString()}</b> ·{" "}
              {t("commit.have", "HAVE")} {bill.heldSupplies.toLocaleString()} ·{" "}
              <span className="font-semibold text-red-300">{t("commit.short", "SHORT")} {suppliesShort.toLocaleString()}</span>
            </p>
          )}
          {suitShort > 0 && (
            <p className="text-gray-200">
              🧥 {t("play.gear.hazmatLabel", "Hazmat suits")} —{" "}
              <b>{t("commit.need", "NEED")} {suitNeed}</b> ·{" "}
              {t("commit.have", "HAVE")} {Math.floor(state.resources.hazmat)} ·{" "}
              <span className="font-semibold text-red-300">{t("commit.short", "SHORT")} {suitShort}</span>
            </p>
          )}
          {buildCrafts.length > 0 && (
            <>
              <p className="text-gray-300">{t("commit.benchCanBuild", "The Workshop bench can build what's missing:")}</p>
              <ul className="space-y-1 ps-1">
                {buildCrafts.map((c) => (
                  <li key={c.kind} className="flex items-baseline justify-between gap-3 text-gray-200">
                    <span>{CRAFT[c.kind].icon} {benchShortLabel(t, c.kind)} ×{c.short}</span>
                    <span className="text-gray-400">{(CRAFT[c.kind].supplies * c.short).toLocaleString()} 📦</span>
                  </li>
                ))}
              </ul>
              <p className="text-[12px] text-gray-400">
                {t("commit.buildCost", "Building costs {cost} 📦 of the {held} 📦 you hold — then the run commits.", { cost: buildCost.toLocaleString(), held: bill.heldSupplies.toLocaleString() })}
              </p>
            </>
          )}
          {hardReason && (
            <p className="text-amber-200">
              {expeditionReasonLine(t, hardReason, elig.need, elig.have, elig.activeCount, elig.maxSlots)}
            </p>
          )}
          {elig.reason === "supplies" && buildCrafts.length === 0 && (
            <p className="text-[12px] text-gray-400">
              {t("commit.suppliesNotBuilt", "Supplies are earned and bought, not bench-built — the bench has nothing to forge for this one.")}
            </p>
          )}
        </div>

        {/* THE TOGGLE — right next to the action, per-login only. */}
        <label className="mt-4 flex cursor-pointer items-center gap-2 text-[13px] text-gray-300">
          <input
            type="checkbox"
            checked={dontRemind}
            onChange={(e) => setDontRemind(e.target.checked)}
            className="h-4 w-4 shrink-0 accent-amber-400"
            data-testid="commit-noremind"
          />
          {t("commit.noRemind", "Don't remind me again in this login")}
        </label>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {primary && (
            <button
              type="button"
              onClick={primary.run}
              data-testid="commit-build-and-commit"
              className="min-h-[44px] flex-1 rounded-lg bg-ember px-4 py-2 text-sm font-bold text-black hover:brightness-110"
            >
              {primary.label}
            </button>
          )}
          <button
            type="button"
            onClick={() => { if (dontRemind) suppressCommitReminder(state); onClose(); sound.click(); }}
            className="min-h-[44px] rounded-lg border border-white/15 px-4 py-2 text-sm text-gray-200 hover:bg-white/5"
          >
            {t("commit.notNow", "Not now")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** COMMIT SUPPLIES as a self-contained site-box button: the press,
 *  the pop-up, the build, and — for deep zones — the same RiskModal
 *  detour the pads run. Boxes that carry their own launch face (the
 *  pad, the Operations Room) use useCommitFlow + CommitShortageModal
 *  directly instead. */
export default function CommitSuppliesButton({ state, zone, scientists, handlers, className, label, testId }: {
  state: GameState;
  zone: Zone;
  scientists: number;
  handlers: CommitFlowHandlers;
  className?: string;
  /** Overrides the standard "Commit Supplies — {total} 📦" label. */
  label?: string;
  testId?: string;
}) {
  const t = useT();
  const [riskOpen, setRiskOpen] = useState(false);
  const elig = engineHelpers.eligibility(state, zone);

  const flow = useCommitFlow({
    state,
    zone,
    scientists,
    handlers,
    proceed: () => {
      if (elig.needsRiskConfirm) {
        sound.click();
        setRiskOpen(true);
        return;
      }
      sound.deploy();
      handlers.onLaunch(zone.id, scientists);
    },
  });

  return (
    <>
      <button
        type="button"
        onClick={flow.press}
        disabled={flow.building}
        data-testid={testId ?? "commit-supplies-btn"}
        className={className ?? "min-h-[44px] rounded-lg bg-ember px-4 py-2 text-sm font-semibold text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"}
      >
        {flow.building
          ? t("commit.buildingShort", "Building…")
          : label ?? t("play.exp.commitPrice", "Commit Supplies — {total} 📦", { total: elig.bill.totalSupplies.toLocaleString() })}
      </button>
      {flow.note && (
        <p role="status" className="mt-2 text-[12px] leading-snug text-gray-300">
          {flow.note}
        </p>
      )}
      {flow.modalOpen && (
        <CommitShortageModal
          state={state}
          zone={zone}
          scientists={scientists}
          handlers={handlers}
          onClose={() => flow.setModalOpen(false)}
          onBuild={flow.buildFromModal}
        />
      )}
      {riskOpen && (
        <RiskModal
          state={state}
          zone={zone}
          scientists={scientists}
          onGo={() => {
            setRiskOpen(false);
            sound.deploy();
            handlers.onLaunch(zone.id, scientists);
          }}
          onPrepare={() => {
            setRiskOpen(false);
            if (handlers.onPrepare) {
              sound.click();
              handlers.onPrepare(zone, scientists);
              return;
            }
            const shorts = engineHelpers.benchShorts(state, zone, scientists);
            flow.setNote(shorts.length > 0
              ? t("pad.prepareHintShort", "Short: {items} — the Workshop on the Exploration page forges them.", { items: shorts.map((s) => `${benchShortLabel(t, s.kind)} ×${s.short}`).join(" · ") })
              : t("pad.prepareHint", "The Workshop builds what's missing — forge the gear, then Commit from here or the hangar."));
          }}
          onSafer={() => {
            setRiskOpen(false);
            flow.setNote(t("pad.saferHint", "The deep can wait — pick a milder site and its pad will clear you in place."));
          }}
          onCancel={() => { setRiskOpen(false); sound.click(); }}
        />
      )}
    </>
  );
}
