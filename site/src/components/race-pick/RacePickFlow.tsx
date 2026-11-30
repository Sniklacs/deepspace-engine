// ============================================================================
// THE RACE PICK FLOWS — the graded hub standing where races are chosen
// (owner, Nov 26 2026: the pick is the hub, BEFORE the server page:
// pick hub → tap a race → details → choose → server page).
//
// RacePickFlow is the founding stand — the same contract the old
// RaceSelect carried (busy / onStart(name, race) / the founding wait /
// the exit), with the card grid replaced by the hub family. It respects
// the world's race lock: the hub stands only the races this world allows,
// and a one-race world opens straight onto that race's details.
//
// RacePickBrowse is the pre-server pick for a fresh signup: all six races
// on the hub, details, CHOOSE — and only then the server page, with the
// chosen race carried onto it.
// ============================================================================

import { useState } from "react";
import type { RaceId } from "../../game/types";
import { getRace } from "../../game/races";
import { WORLD_CONFIG_PUBLIC, worldAllowedRaces } from "../../game/world-config";
import { foundingWaitCanRetry, foundingWaitLine, type FoundingWaitState } from "../../game/founding-wait";
import { startTutorialAct } from "../../game/tutorial/ui-store";
import { PICK_LIGHT, RACE_PICK, UNBOUND_GOAL_LIGHT } from "../../game/race-pick";
import RaceHub from "./RaceHub";
import RaceDetails from "./RaceDetails";
import { useT } from "../i18n/I18n";

const GOLD = "#f3cd6e";

function PickTitle() {
  const t = useT();
  return (
    <>
      <h1
        className="text-center text-3xl font-black uppercase tracking-[0.12em] sm:text-4xl"
        style={{ color: "#eee2be", textShadow: "0 3px 14px rgba(0,0,0,0.9)" }}
      >
        {t("racepick.title", "Choose Your Race")}
      </h1>
      <p className="mt-2 text-center text-sm text-gray-300">
        {t("racepick.tag", "Six worlds at war. Tap a race to see it up close.")}
      </p>
    </>
  );
}

function FrontLines({ race, onOpen }: { race: RaceId; onOpen: (race: RaceId) => void }) {
  const t = useT();
  const info = RACE_PICK[race];
  const def = getRace(race);
  return (
    <div data-testid="hub-front-lines">
      <p className="text-[15px] font-semibold text-gray-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
        {info.feedsLine}
      </p>
      <p className="mt-1 text-sm text-gray-300" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
        {info.isLine}
      </p>
      <button
        type="button"
        data-testid="hub-front-open"
        onClick={() => onOpen(race)}
        className="mt-3 min-h-[48px] rounded-full bg-black/55 px-6 text-sm font-bold text-amber-100 transition hover:bg-black/80"
      >
        {t("racepick.seeUpClose", "See the {race} up close →", { race: def.name.replace(/^The /, "") })}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The founding stand
// ---------------------------------------------------------------------------

export function RacePickFlow({
  busy,
  onStart,
  resetNote,
  wait,
  onCheck,
  onRetry,
  onExit,
}: {
  busy: boolean;
  onStart: (name: string, race: RaceId) => void;
  resetNote?: boolean;
  wait: FoundingWaitState;
  onCheck: () => void;
  onRetry: () => void;
  onExit: () => void;
}) {
  const t = useT();
  const allowed = worldAllowedRaces();
  const [view, setView] = useState<RaceId | null>(allowed.length === 1 ? allowed[0] : null);
  const [name, setName] = useState("");
  const nameOk = name.trim().length > 0;

  const exitDoor = (
    <button
      type="button"
      data-testid="races-back"
      onClick={onExit}
      className="flex min-h-[52px] items-center rounded-full bg-black/55 px-5 text-sm font-semibold text-gray-100 transition hover:bg-black/80"
    >
      ← {t("founding.wait.back", "Back to sign in")}
    </button>
  );

  if (view) {
    const race = getRace(view);
    return (
      <div className="min-h-screen bg-[#070910] text-gray-200">
        <div className="mx-auto flex max-w-[820px] items-center justify-between px-4 pt-4">
          <span className="text-xs uppercase tracking-[0.3em] text-amber-300/80">
            {resetNote ? t("play.races.kickerReborn", "A Colony Reborn") : t("play.races.kickerFound", "Founding a Colony")}
          </span>
          {exitDoor}
        </div>
        <RaceDetails
          race={view}
          onBack={() => setView(null)}
          backLabel={t("racepick.backToRaces", "Back to the races")}
          footer={
            <div className="mx-auto max-w-[560px]">
              <div className="flex flex-col gap-3 md:flex-row md:items-end">
                <label className="flex-1">
                  <span className="mb-1 block text-xs text-gray-300">{t("play.races.nameColony", "Name your colony (The Cradle)")}</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={40}
                    placeholder={t("play.races.namePlaceholder", "Give your Cradle its name")}
                    className="w-full rounded-lg bg-black/55 px-3 py-2.5 text-white outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-amber-400/70"
                  />
                  {!nameOk && (
                    <p className="mt-1 text-xs text-amber-200/80">{t("play.races.nameRequired", "A Cradle needs a name before it can be founded.")}</p>
                  )}
                </label>
                <button
                  type="button"
                  onClick={() => onStart(name.trim(), view)}
                  disabled={busy || !nameOk}
                  className="min-h-[48px] rounded-lg bg-ember px-6 font-semibold text-black hover:brightness-110 disabled:opacity-40"
                >
                  {t("racepick.foundRace", "Found the {race}", { race: race.name.replace(/^The /, "") })}
                </button>
              </div>
              {wait.phase !== "idle" && (
                <div data-testid="founding-wait" className="mt-4 rounded-xl bg-amber-400/10 px-4 py-3">
                  {wait.phase === "waiting" ? (
                    <p className="animate-pulse text-sm text-amber-100">{t("founding.wait.waitingLine", "Founding your colony — one moment.")}</p>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-amber-100">{t("founding.wait.title", "Taking a while")}</p>
                      <p className="mt-1 text-sm text-amber-100/80">
                        {foundingWaitLine(wait) === "unreachable"
                          ? t("founding.wait.unreachableLine", "We couldn't reach the server. Your colony may already stand — tap to check before founding again.")
                          : foundingWaitLine(wait) === "still-pending"
                            ? t("founding.wait.stillPendingLine", "No colony stands yet — the founding hasn't landed.")
                            : foundingWaitLine(wait) === "check-failed"
                              ? t("founding.wait.checkFailedLine", "Still can't reach the server. Your session is safe — check again when you have signal.")
                              : t("founding.wait.slowLine", "Your founding is taking longer than it should. It may already stand — check before you do anything else.")}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          data-testid="founding-check"
                          onClick={onCheck}
                          disabled={wait.phase === "checking"}
                          className="flex min-h-[52px] items-center rounded-lg bg-ember px-5 font-semibold text-black hover:brightness-110 disabled:opacity-40"
                        >
                          {wait.phase === "checking" ? t("founding.wait.checkingButton", "Checking…") : t("founding.wait.checkButton", "Tap to check again")}
                        </button>
                        {foundingWaitCanRetry(wait) && (
                          <button
                            type="button"
                            data-testid="founding-retry"
                            onClick={onRetry}
                            className="flex min-h-[52px] items-center rounded-lg border border-amber-300/60 px-5 font-semibold text-amber-100 hover:bg-amber-400/10"
                          >
                            {t("play.races.foundCradle", "Found The Cradle")}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070910] text-gray-200">
      <div className="mx-auto max-w-[920px] px-4 pb-10 pt-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs uppercase tracking-[0.3em] text-amber-300/80">
            {resetNote ? t("play.races.kickerReborn", "A Colony Reborn") : t("play.races.kickerFound", "Founding a Colony")}
          </span>
          {exitDoor}
        </div>
        {resetNote && (
          <div className="mx-auto mt-3 max-w-2xl rounded-lg bg-amber-400/10 px-4 py-3 text-center text-sm text-amber-100">
            {t("play.races.resetTitle", "This colony was ")}<b>{t("play.races.resetBold", "Reset")}</b>
            {t("play.races.resetBodyA", ". Its progress is gone forever. Found it anew with a ")}
            <b className="text-amber-200">{t("play.races.resetFresh", "fresh legend ")}</b>
            <em>{t("play.races.resetAnd", "and")}</em>
            <b className="text-amber-200">{t("play.races.resetFreshName", " a fresh name")}</b>
            {t("play.races.resetBodyB", " — or close the browser to leave the slot empty.")}
          </div>
        )}
        <div className="mt-4">
          <PickTitle />
        </div>
        {WORLD_CONFIG_PUBLIC.raceLock && (
          <div className="mx-auto mt-4 max-w-2xl rounded-xl bg-purple-400/10 px-4 py-3 text-center">
            <p className="text-sm font-semibold text-white">
              🌍 {WORLD_CONFIG_PUBLIC.worldName}
              {WORLD_CONFIG_PUBLIC.debugWorld && (
                <span className="ms-2 rounded bg-purple-400/20 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-purple-200">
                  {t("play.races.betaTestWorld", "Beta Test World")}
                </span>
              )}
            </p>
            <p className="mt-1 text-xs text-purple-100/80">{WORLD_CONFIG_PUBLIC.tagline}</p>
          </div>
        )}
        <div className="mt-2">
          <RaceHub
            stations={allowed}
            lightFor={() => PICK_LIGHT}
            centerLight={UNBOUND_GOAL_LIGHT}
            centerFill={0}
            centerCaption={
              <p className="mx-auto mt-0.5 max-w-[210px] text-[11px] leading-snug text-gray-400">
                {t("racepick.centerGoal", "Not a choice — the goal. Fill the book in play and become this.")}
              </p>
            }
            onTapRace={(race) => setView(race)}
            renderFront={(race) => <FrontLines race={race} onOpen={setView} />}
          />
        </div>
        <p className="mx-auto mt-5 max-w-2xl text-center text-xs text-gray-500">
          {t("play.races.codexFiction", "Codex fiction — in-game mythology only. Nothing here refers to any real-world group, religion, nationality, or person.")}
        </p>
        <div className="mt-3 text-center">
          <button
            type="button"
            data-testid="races-learn-founding"
            onClick={() => startTutorialAct("founding")}
            className="min-h-[44px] rounded-lg bg-amber-400/10 px-4 text-sm font-semibold text-amber-100 hover:bg-amber-400/20"
          >
            {t("play.races.learnFounding", "🖍️ First time? The founding lessons explain the choice — purpose first, two minutes")}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The pre-server pick (fresh signup): choose, THEN the server page
// ---------------------------------------------------------------------------

export function RacePickBrowse({
  onChoose,
  onExit,
}: {
  onChoose: (race: RaceId) => void;
  onExit: () => void;
}) {
  const t = useT();
  const [view, setView] = useState<RaceId | null>(null);
  const all: RaceId[] = ["watchers", "nephilim", "draconians", "anunnaki", "ashtar", "grays"];

  if (view) {
    const def = getRace(view);
    return (
      <div className="min-h-screen bg-[#070910] text-gray-200">
        <RaceDetails
          race={view}
          onBack={() => setView(null)}
          backLabel={t("racepick.backToRaces", "Back to the races")}
          footer={
            <div className="text-center">
              <button
                type="button"
                data-testid="race-choose"
                onClick={() => onChoose(view)}
                className="min-h-[56px] rounded-full px-8 text-lg font-black uppercase tracking-wide text-black transition hover:brightness-110"
                style={{ background: GOLD }}
              >
                {t("racepick.chooseRace", "Choose the {race}", { race: def.name.replace(/^The /, "") })}
              </button>
              <p className="mt-3 text-sm text-gray-400">{t("racepick.thenWorld", "Then pick their world on the star map.")}</p>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070910] text-gray-200">
      <div className="mx-auto max-w-[920px] px-4 pb-10 pt-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs uppercase tracking-[0.3em] text-amber-300/80">{t("racepick.kickerFirst", "Your first choice")}</span>
          <button
            type="button"
            data-testid="races-back"
            onClick={onExit}
            className="flex min-h-[52px] items-center rounded-full bg-black/55 px-5 text-sm font-semibold text-gray-100 transition hover:bg-black/80"
          >
            ← {t("founding.wait.back", "Back to sign in")}
          </button>
        </div>
        <div className="mt-4">
          <PickTitle />
        </div>
        <div className="mt-2">
          <RaceHub
            stations={all}
            lightFor={() => PICK_LIGHT}
            centerLight={UNBOUND_GOAL_LIGHT}
            centerFill={0}
            centerCaption={
              <p className="mx-auto mt-0.5 max-w-[210px] text-[11px] leading-snug text-gray-400">
                {t("racepick.centerGoal", "Not a choice — the goal. Fill the book in play and become this.")}
              </p>
            }
            onTapRace={(race) => setView(race)}
            renderFront={(race) => <FrontLines race={race} onOpen={setView} />}
          />
        </div>
        <p className="mx-auto mt-5 max-w-2xl text-center text-xs text-gray-500">
          {t("play.races.codexFiction", "Codex fiction — in-game mythology only. Nothing here refers to any real-world group, religion, nationality, or person.")}
        </p>
      </div>
    </div>
  );
}
