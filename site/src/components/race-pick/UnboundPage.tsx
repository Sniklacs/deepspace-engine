// ============================================================================
// THE UNBOUND PAGE — the hub family in play (owner-graded hub, Nov 26
// 2026). The same turning hub as the race pick, dressed in the player's
// real standing: each race shows her Oracle's INFLUENCE (the favor she
// holds) and what CONTRIBUTION is still owed before her trust is given;
// trust reads by LIGHT alone — bright + gold where given, dim where
// earning, dark where unmet. The Unbound in the middle fills in as the
// trusts land: the pentagon behind her grows with every trust, and at
// six she stands whole.
//
// Every station is a DOOR to that race's Oracle page (the Oracle Hall) —
// the missing races most of all: an unmet Oracle is met on her own page's
// terms, and this page never signposts past her door (the mystery is by
// design).
// ============================================================================

import { useId } from "react";
import { Sheet, SheetHeader } from "../Sheet";
import { useT } from "../i18n/I18n";
import type { GameState, RaceId } from "../../game/types";
import { getRace } from "../../game/races";
import {
  RACE_PICK,
  TRUST_LIGHT,
  UNBOUND_GOAL_LIGHT,
  unboundStanding,
  type RaceStanding,
} from "../../game/race-pick";
import RaceHub from "./RaceHub";

const ALL_RACES: RaceId[] = ["watchers", "nephilim", "draconians", "anunnaki", "ashtar", "grays"];

function FrontStanding({
  standing,
  onOpenOracle,
}: {
  standing: RaceStanding;
  onOpenOracle: (race: RaceId) => void;
}) {
  const t = useT();
  const info = RACE_PICK[standing.race];
  const door = (
    <button
      type="button"
      data-testid={`unbound-oracle-door-${standing.race}`}
      onClick={() => onOpenOracle(standing.race)}
      className="mt-3 min-h-[48px] rounded-full bg-black/55 px-6 text-sm font-bold text-fuchsia-100 transition hover:bg-black/80"
    >
      {t("unbound.visitOracle", "Visit {oracle}'s page →", { oracle: standing.oracleName })}
    </button>
  );
  if (standing.trust === "trusted") {
    return (
      <div data-testid="unbound-front-lines">
        <p className="text-[15px] font-bold" style={{ color: "#f3cd6e", textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
          {t("unbound.trusted", "TRUSTED — {oracle} has given her trust", { oracle: standing.oracleName })}
        </p>
        <p className="mt-1 text-sm text-gray-200" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
          {info.perkLine}
        </p>
        {door}
      </div>
    );
  }
  if (standing.trust === "earning") {
    return (
      <div data-testid="unbound-front-lines">
        <p className="text-[15px] font-semibold text-gray-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
          {t("unbound.influence", "Influence {favor} · {title}", { favor: standing.favor, title: standing.levelTitle })}
        </p>
        <p className="mt-1 text-sm text-gray-300" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
          {t("unbound.owed", "{owed} favor still owed before {oracle} trusts you.", {
            owed: standing.favorToTrust,
            oracle: standing.oracleName,
          })}
        </p>
        {door}
      </div>
    );
  }
  return (
    <div data-testid="unbound-front-lines">
      <p className="text-[15px] font-semibold text-gray-300" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
        {t("unbound.unmet", "Oracle not met yet — win a first battle against this race.")}
      </p>
      {door}
    </div>
  );
}

export default function UnboundPageOverlay({
  state,
  onClose,
  onOpenOracle,
}: {
  state: GameState;
  onClose: () => void;
  onOpenOracle: (race: RaceId) => void;
}) {
  const t = useT();
  const id = useId();
  const standing = unboundStanding(state);
  const byRace = new Map(standing.races.map((r) => [r.race, r]));
  const title = t("unbound.title", "The Unbound");
  return (
    <Sheet open onClose={onClose} labelledBy={id} title={title}>
      <SheetHeader
        id={id}
        title={`⬟ ${title}`}
        subtitle={
          standing.allTrusted
            ? t("unbound.subFull", "The book is full — you are Unbound.")
            : t("unbound.sub", "Gain all six trusts and the book is full — you are Unbound.")
        }
        onClose={onClose}
      />
      <div className="sheet-body bg-[#07080e] px-2 py-3 md:px-4">
        <RaceHub
          testid="unbound-hub"
          stations={ALL_RACES}
          lightFor={(race) => TRUST_LIGHT[byRace.get(race)!.trust]}
          nameColorFor={(race) => {
            const s = byRace.get(race)!;
            if (s.trust === "trusted") return "#f3cd6e";
            if (s.trust === "unmet") return "#787c8a";
            return getRace(race).accentText;
          }}
          centerLight={standing.allTrusted ? TRUST_LIGHT.trusted : { ...UNBOUND_GOAL_LIGHT, figBright: 0.72 + 0.4 * (standing.trustedCount / 6) }}
          centerFill={standing.trustedCount / 6}
          centerCaption={
            <p className="mx-auto mt-0.5 max-w-[220px] text-[11px] leading-snug text-gray-400">
              {standing.allTrusted
                ? t("unbound.centerFull", "The book, whole — every strength gathered")
                : t("unbound.centerFilling", "The book, filling — {n} of 6 trusts given", { n: standing.trustedCount })}
            </p>
          }
          onTapRace={onOpenOracle}
          renderFront={(race) => <FrontStanding standing={byRace.get(race)!} onOpenOracle={onOpenOracle} />}
        />
        <div className="mx-auto max-w-xl px-4 pb-2 pt-3 text-center">
          <p className="text-sm text-gray-300">
            {t("unbound.dent", "Your book's dent — contribution {n}", { n: standing.contribution })}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-gray-500">
            {t(
              "unbound.dentHow",
              "Contribution is the currency the Oracles weigh: explorations, deeds, codices carried to them, and what your colony has learned.",
            )}
          </p>
          {standing.allTrusted && (
            <p className="mt-3 text-sm font-semibold" style={{ color: "#f3cd6e" }}>
              {t("unbound.dawn", "Dawn, the Radiant, waits — the seventh door stands open in the Oracle Hall.")}
            </p>
          )}
        </div>
      </div>
    </Sheet>
  );
}
