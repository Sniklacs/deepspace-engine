// ── THE ADJUTANT WATCHES AND OFFERS (owner ruling, Nov 13 2026) ───────────
// "The tutorial dude's got to pop up and explain this shit. He's there,
// but he's not in depth enough. He should pop up and say 'do you need
// any help' if you're sitting on a page for too long, or if you're
// just bumbling around. He should just pop in — 'hey, what the fuck,
// what are you doing' — let me show you this."
//
// This host is the ruling wired into the shell. The DECISIONS live in
// game/adjutant-watch.ts (pure, unit-pinned): dwell on one surface
// with no landed action, the same control tapped dead three times, or
// door-circling. This file owns only the senses and the stage:
//
//   SENSES — the surface (shell tab, or the ground), a progress
//   fingerprint of the game state (a landed action changes it; the
//   shell's 4-second poll does NOT — passive resource accrual is
//   deliberately excluded, so a ticking ember count never reads as
//   "he's doing fine"), and a capture-phase tap tap on the shell for
//   futile repeats. HONEST COVERAGE: the tap tap hears every control
//   inside .app-shell (shell screens, windows, the ground HUD); it
//   does not hear the battle board's canvas internals — the battle
//   adjutant already lives there in the lesson dock.
//   STAGE — his card floats bottom-left above the nav, the tutorial
//   card's own grammar: never the screen center, never over the
//   field. It is a Window-Law citizen on the folding-panel store
//   (key "adjutant-watch"): draggable by its bar, foldable to a chip,
//   closable. [Show me] runs a show-me in the tutorial pattern —
//   chunked short lines, the BIG RED CONTINUE, a ring on the real
//   control — then hands the screen back. [I'm good] snoozes him for
//   THAT surface (ADJUTANT_SNOOZE_MS); another surface may still call.
//   The off switch is Settings → Your adjutant (device record).
//
// He never speaks while the school itself is talking (a run, a walk,
// a story, the Learn shelf, the Settings beat own the floor), and he
// never speaks during The Fall.

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { adjutantPortrait } from "../../game/adjutant";
import {
  ADJUTANT_LINE_FALLBACKS,
  ADJUTANT_TICK_MS,
  GENERIC_WALK,
  RAID_WALK,
  createAdjutantWatch,
  observationKey,
  openerKeys,
  pickWatchPattern,
  raidWalkStartStep,
  walkForPattern,
  type WatchOffer,
  type WatchPatternId,
  type WatchRaidTruth,
  type WatchWalkStep,
} from "../../game/adjutant-watch";
import { groundModeSnapshot } from "../../game/ground-mode";
import { raidTroopCapacity, raidTroopCount } from "../../game/raids";
import type { GameState } from "../../game/types";
import { splitSpeech } from "../../game/tutorial/framework";
import { useTutorial } from "../../game/tutorial/ui-store";
import {
  foldPanel,
  foldServerSnapshot,
  foldSnapshot,
  setFoldMode,
  subscribeFolds,
} from "../../game/windows/folding-panel-store";
import { usePlayerAdjutant } from "../usePlayerAdjutant";
import { useDeviceSettings, useT } from "../i18n/I18n";
import { useFoldDrag } from "../windows/useFoldDrag";
import type { Tab } from "../../game/nav-slots";

const PANEL_KEY = "adjutant-watch";

/** The tutorial card's dock, shell variant — same corner, same lift
 *  over the nav, same width. His card and the lesson card are one
 *  family and must never stack oddly. */
const DOCK =
  "fixed bottom-[calc(var(--spacing-nav,64px)+var(--dock-h,0px)+env(safe-area-inset-bottom)+12px)] left-3 z-[120] w-[min(92vw,380px)]";

/** The BIG RED CONTINUE class — the tutorial's own (Nov 11 law: short
 *  chunks paged by one big red button). Mirrored from TutorialCard. */
const CONTINUE_CLASS =
  "min-h-[56px] w-full rounded-xl bg-red-600 px-4 text-base font-black uppercase tracking-[0.06em] text-white shadow-lg shadow-red-950/50 transition hover:bg-red-500 active:scale-[0.99] disabled:bg-slate-700 disabled:text-slate-300";

/** Where a show-me step points, in this tree's DOM. Selector misses
 *  are tolerated (the step still speaks) — a walk must never die
 *  because a control moved. */
const POINT_SELECTORS: Record<NonNullable<WatchWalkStep["point"]>, string> = {
  "colony-cards": '[data-testid="world-desk"]',
  "ship-picker": '[data-testid="raid-ship-picker"]',
  "assign-ships": '[data-testid="raid-assign-ships"]',
  "load-troops": '[data-testid="raid-load-troops"]',
  launch: '[data-testid="raid-launch"]',
  "bottom-nav": "#nav-tab-colony",
  "settings-door": '[data-testid="settings-door"]',
};

function surfaceOf(tab: Tab, onGround: boolean): string {
  return onGround ? "ground" : tab;
}

/** The forming raid's truth, read the way the pattern picker wants it. */
export function watchRaidTruth(state: GameState): WatchRaidTruth | null {
  const raids = state.worldMap?.raids ?? [];
  const raid = raids.find((r) => r.status === "preparing");
  if (!raid) return null;
  return {
    preparing: true,
    targetSet: Boolean(raid.targetServerId || raid.targetColonyId),
    shipsAssigned: raid.shipIds.length,
    troopsLoaded: raidTroopCount(raid),
    troopCapacity: raidTroopCapacity(raid),
  };
}

/** A cheap signature of "the player DID something". Only slices a
 *  player's own act moves: raids (formation, ships, loads), the
 *  shipyard, the home roster, research, building tiers, leaders,
 *  battles, expeditions. Resource totals are EXCLUDED on purpose —
 *  they accrue on the server's clock, and a rising ember count must
 *  never read as progress. */
export function progressFingerprint(state: GameState): string {
  const raids = (state.worldMap?.raids ?? [])
    .map(
      (r) =>
        `${r.id}:${r.status}:${r.shipIds.length}:${raidTroopCount(r)}:${r.supplies}:${r.targetColonyId}`,
    )
    .join(",");
  const ships = (state.worldMap?.shipyard?.ships ?? []).map((s) => s.id).join(",");
  const cohorts = (state.troops?.home?.roster?.cohorts ?? [])
    .map((c) => `${c.id}:${c.count}`)
    .join(",");
  const tiers = state.buildingTiers
    ? Object.entries(state.buildingTiers)
        .map(([k, v]) => `${k}:${JSON.stringify(v).length}`)
        .join(",")
    : "";
  return [
    raids,
    ships,
    cohorts,
    state.techsResearched.length,
    state.researchJobs.length,
    tiers,
    state.leaders.length,
    state.battles.length,
    state.expeditions.length,
    state.deedsCompleted.length,
  ].join("|");
}

/** A control's identity for futile counting: its testid when it has
 *  one, else its label, else its visible words. */
function controlKeyOf(el: HTMLElement): string | null {
  const host = el.closest<HTMLElement>(
    "button, a, [role='button'], input, select, textarea, [data-testid]",
  );
  if (!host) return null;
  const testid = host.getAttribute("data-testid");
  if (testid) return `tid:${testid}`;
  const label = host.getAttribute("aria-label");
  if (label) return `aria:${label}`;
  const text = (host.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  return text ? `txt:${text}` : null;
}

interface WalkState {
  pattern: WatchPatternId | null;
  steps: readonly WatchWalkStep[];
  step: number;
  chunks: string[];
  chunk: number;
}

export function AdjutantWatch({ state, tab }: { state: GameState; tab: Tab }) {
  const adjutant = usePlayerAdjutant();
  const t = useT();
  const settings = useDeviceSettings();
  const tut = useTutorial();
  useSyncExternalStore(subscribeFolds, foldSnapshot, foldServerSnapshot);
  const panel = foldPanel(PANEL_KEY);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const drag = useFoldDrag(PANEL_KEY, rootRef);
  const gatedDrag = {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (!(e.target as HTMLElement).closest('[data-testid="adjutant-watch-bar"]')) return;
      drag.onPointerDown(e);
    },
    onPointerMove: drag.onPointerMove,
    onPointerUp: drag.onPointerUp,
    onPointerCancel: drag.onPointerCancel,
  };

  const watchRef = useRef<ReturnType<typeof createAdjutantWatch> | null>(null);
  if (!watchRef.current) watchRef.current = createAdjutantWatch();
  const watch = watchRef.current;

  const [offer, setOffer] = useState<WatchOffer | null>(null);
  const [walk, setWalk] = useState<WalkState | null>(null);

  const onGround = groundModeSnapshot();
  const surface = surfaceOf(tab, onGround);
  const schoolOwnsFloor =
    tut.run != null || tut.walk != null || tut.storyOpen || tut.learnOpen || tut.settingsBeatOpen;
  const suppressed =
    !settings.adjutantPopups || schoolOwnsFloor || state.prologue?.stage === "height";

  // Live mirrors for the once-mounted listeners/timer.
  const liveRef = useRef({ surface, suppressed, offer, walk, state });
  liveRef.current = { surface, suppressed, offer, walk, state };

  // ── surface changes ──────────────────────────────────────────────
  useEffect(() => {
    watch.noteSurface(surface, Date.now());
  }, [watch, surface]);

  // ── progress: a landed act changes the fingerprint ───────────────
  const fpRef = useRef<string | null>(null);
  useEffect(() => {
    const fp = progressFingerprint(state);
    if (fpRef.current !== null && fp !== fpRef.current) watch.noteProgress(Date.now());
    fpRef.current = fp;
  }, [watch, state]);

  // ── the tap tap: futile repeats inside the shell ─────────────────
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const live = liveRef.current;
      if (live.suppressed || live.offer || live.walk) return;
      const target = e.target as HTMLElement | null;
      if (!target?.closest?.(".app-shell")) return;
      // His own card never counts as flailing.
      if (target.closest('[data-testid="adjutant-watch"]')) return;
      const key = controlKeyOf(target);
      if (key) watch.noteTap(key, Date.now());
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [watch]);

  // ── the tick: ask the machine whether to speak ───────────────────
  useEffect(() => {
    const id = window.setInterval(() => {
      const live = liveRef.current;
      if (live.suppressed || live.offer || live.walk) return;
      const next = watch.tick(Date.now());
      if (next) {
        setOffer(next);
        setFoldMode(PANEL_KEY, "open");
      }
    }, ADJUTANT_TICK_MS);
    return () => window.clearInterval(id);
  }, [watch]);

  const resolve = () => {
    watch.resolve(liveRef.current.surface, Date.now());
    setOffer(null);
    setWalk(null);
  };

  // ── the show-me ──────────────────────────────────────────────────
  // Every line resolves through the catalogue; the fallback is the
  // code-side English canonical (ADJUTANT_LINE_FALLBACKS), so even a
  // bad deploy degrades to English — never to a raw key on the glass.
  // The i18n gate makes the fallback unreachable in a shipped build.
  const line = (key: string): string =>
    t(key, ADJUTANT_LINE_FALLBACKS[key as keyof typeof ADJUTANT_LINE_FALLBACKS] ?? key);

  const beginWalk = (pattern: WatchPatternId | null) => {
    const kind = walkForPattern(pattern);
    const steps = kind === "raid" ? RAID_WALK : GENERIC_WALK;
    const start = kind === "raid" ? raidWalkStartStep(pattern) : 0;
    const first = steps[start]!;
    setWalk({ pattern, steps, step: start, chunks: splitSpeech(line(first.speechKey)), chunk: 0 });
  };

  const onShowMe = () => {
    if (!offer) return;
    const pattern = pickWatchPattern({ surface, raid: watchRaidTruth(state) });
    setOffer(null);
    beginWalk(pattern);
  };

  const stepDone = (step: WatchWalkStep): boolean => {
    if (!step.doneWhen) return false;
    const raid = watchRaidTruth(state);
    if (!raid) return false;
    if (step.doneWhen === "target") return raid.targetSet;
    if (step.doneWhen === "ships") return raid.shipsAssigned > 0;
    if (step.doneWhen === "loaded") return raid.troopsLoaded > 0;
    return false;
  };

  const advanceWalk = () => {
    if (!walk) return;
    if (walk.chunk < walk.chunks.length - 1) {
      setWalk({ ...walk, chunk: walk.chunk + 1 });
      return;
    }
    const next = walk.step + 1;
    if (next >= walk.steps.length) {
      resolve();
      return;
    }
    const step = walk.steps[next]!;
    setWalk({
      ...walk,
      step: next,
      chunks: splitSpeech(line(step.speechKey)),
      chunk: 0,
    });
  };

  // A step whose deed is already done steps aside on its own — he
  // points at what is MISSING, never lectures over what's finished.
  useEffect(() => {
    if (!walk) return;
    const step = walk.steps[walk.step]!;
    if (step.doneWhen && stepDone(step)) advanceWalk();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walk, state]);

  // The pointing ring: the real control, scrolled into reach.
  useEffect(() => {
    if (!walk) return;
    const point = walk.steps[walk.step]?.point;
    if (!point) return;
    const el = document.querySelector(POINT_SELECTORS[point]);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.add("adjutant-point");
    return () => {
      el.classList.remove("adjutant-point");
    };
  }, [walk]);

  if (!offer && !walk) return null;

  // Folded: the chip — his face, one line, out of the way.
  if (panel.mode !== "open") {
    return (
      <div
        className={DOCK}
        style={panel.pos ? { left: panel.pos.x, top: panel.pos.y, bottom: "auto", width: "auto" } : { width: "auto" }}
        data-testid="adjutant-watch"
        data-fold={panel.mode}
      >
        <button
          type="button"
          onClick={() => setFoldMode(PANEL_KEY, "open")}
          data-testid="adjutant-watch-chip"
          aria-label={t("adjutant.ui.chip", "A word, Commander?")}
          className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-full border border-amber-200/40 bg-[#0d1420]/95 py-1.5 pl-1.5 pr-3.5 shadow-2xl backdrop-blur transition active:scale-[0.97]"
        >
          <img
            src={adjutantPortrait(adjutant)}
            alt=""
            className="h-9 w-9 rounded-full border border-amber-200/50 object-cover object-top"
          />
          <span className="text-left leading-tight">
            <span className="block text-[12px] font-bold text-text-1">{adjutant.def.name}</span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-200/80">
              {t("adjutant.ui.chip", "A word, Commander?")}
            </span>
          </span>
          <span className="ml-0.5 h-2.5 w-2.5 flex-none animate-pulse rounded-full bg-amber-400" />
        </button>
      </div>
    );
  }

  const obsKey = offer ? observationKey(pickWatchPattern({ surface, raid: watchRaidTruth(state) })) : null;
  const walkStep = walk ? walk.steps[walk.step]! : null;

  return (
    <div
      ref={rootRef}
      className={DOCK}
      style={panel.pos ? { left: panel.pos.x, top: panel.pos.y, bottom: "auto" } : undefined}
      data-testid="adjutant-watch"
      data-fold="open"
      {...gatedDrag}
    >
      <section className="overflow-hidden rounded-2xl border border-amber-200/25 bg-[#0d1420]/95 shadow-2xl backdrop-blur">
        {/* The bar: his face and name; drag lives here; fold + close at hand. */}
        <div
          data-testid="adjutant-watch-bar"
          className="flex cursor-grab items-center gap-2 border-b border-white/10 px-2.5 py-1.5 active:cursor-grabbing"
        >
          <img
            src={adjutantPortrait(adjutant)}
            alt=""
            className="h-8 w-8 flex-none rounded-full border border-amber-200/50 object-cover object-top"
          />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[13px] font-bold text-text-1" data-testid="adjutant-watch-name">
              {adjutant.def.name}
            </span>
            <span className="block text-[9px] font-semibold uppercase tracking-[0.14em] text-amber-200/80">
              {t("adjutant.ui.onWatch", "Adjutant · on watch")}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setFoldMode(PANEL_KEY, "min")}
            aria-label={t("adjutant.ui.fold", "Fold his card")}
            data-testid="adjutant-watch-fold"
            className="flex h-8 w-8 flex-none items-center justify-center rounded-lg text-zinc-300 transition hover:bg-white/10 active:scale-95"
          >
            –
          </button>
          <button
            type="button"
            onClick={resolve}
            aria-label={t("adjutant.ui.close", "Put him away")}
            data-testid="adjutant-watch-close"
            className="flex h-8 w-8 flex-none items-center justify-center rounded-lg text-zinc-300 transition hover:bg-white/10 active:scale-95"
          >
            ✕
          </button>
        </div>

        <div className="space-y-2.5 px-3 py-3">
          {offer && (
            <>
              <p className="text-[13px] leading-snug text-zinc-100" data-testid="adjutant-watch-opener">
                {line(openerKeys(offer.trigger)[0]!)}
              </p>
              {obsKey && (
                <p className="text-[12px] leading-snug text-amber-100/90" data-testid="adjutant-watch-observation">
                  {line(obsKey)}
                </p>
              )}
              <div className="flex gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onShowMe}
                  data-testid="adjutant-watch-show"
                  className="min-h-[44px] flex-1 rounded-xl bg-amber-400 px-3 text-[13px] font-black uppercase tracking-[0.05em] text-zinc-950 shadow transition hover:bg-amber-300 active:scale-[0.99]"
                >
                  {t("adjutant.ui.showMe", "Show me")}
                </button>
                <button
                  type="button"
                  onClick={resolve}
                  data-testid="adjutant-watch-good"
                  className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-white/5 px-3 text-[13px] font-bold text-zinc-100 transition hover:bg-white/10 active:scale-[0.99]"
                >
                  {t("adjutant.ui.imGood", "I'm good")}
                </button>
              </div>
            </>
          )}

          {walk && walkStep && (
            <>
              <p className="text-[13px] leading-snug text-zinc-100" data-testid="adjutant-watch-walk-line">
                {walk.chunks[walk.chunk]}
              </p>
              <button
                type="button"
                onClick={advanceWalk}
                data-testid="adjutant-watch-continue"
                className={CONTINUE_CLASS}
              >
                {walk.step >= walk.steps.length - 1 && walk.chunk >= walk.chunks.length - 1
                  ? t("adjutant.ui.done", "Done")
                  : t("tut.ui.continue", "Continue")}
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
