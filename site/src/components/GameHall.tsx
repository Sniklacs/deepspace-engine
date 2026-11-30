// THE GAME HALL — the competitions' home (owner, Oct 17 2026, blessed:
// "Bless it — make it happen"). A place you stand in: the Board with the
// season's twelve games, the twelve banner poles, the season boards, and
// the great Book — the running history of every game ever played.
//
// FOUNDING STATE, HONEST: the competitions are not built yet, and this
// Hall says so. No game has been played, no point has been banked, no
// banner has been won — so the Book opens on an empty first page, the
// boards stand empty, and every pole waits. Everything here renders
// from game/competitions.ts; when the engine starts writing results
// into that module's shapes, this page fills in without changing.
import { useState } from "react";
import { useT } from "./i18n/I18n";
import {
  BANNERS,
  PERSONAL_LADDER,
  PLANET_BOARD,
  SEASON_CALENDAR,
  THE_BOOK,
  bannerById,
  type BannerDef,
} from "../game/competitions";

/** Descriptive labels for the two banners whose effects are ruled but
 *  whose names are unwritten. These are the roster's own working labels,
 *  NOT names — the tablet under each pole says the name is unwritten,
 *  and the owner names them. */
const UNWRITTEN_LABELS: Record<string, string> = {
  "colony-caps": "The colony banner",
  "extra-squad": "The extra-squad banner",
};

function StandingChip({ banner }: { banner: BannerDef }) {
  const t = useT();
  if (banner.standing === "draft") {
    return (
      <span className="rounded-full border border-sky-300/40 bg-sky-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sky-200">
        {t("hall.chip.draft", "Draft — the owner's red pen pending")}
      </span>
    );
  }
  if (banner.standing === "crown") {
    return (
      <span className="rounded-full border border-zinc-400/40 bg-zinc-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-zinc-300">
        {t("hall.chip.crown", "A season crown")}
      </span>
    );
  }
  return (
    <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-200">
      {t("hall.chip.ruled", "Ruled by the owner")}
    </span>
  );
}

function PoleCard({ banner }: { banner: BannerDef }) {
  const t = useT();
  const crown = banner.standing === "crown";
  const title =
    banner.name ??
    (banner.nameState === "unwritten" ? UNWRITTEN_LABELS[banner.id] ?? banner.economy : "—");
  return (
    <article
      data-testid={`hall-pole-${banner.pole}`}
      data-standing={banner.standing}
      className={`flex flex-col rounded-lg border p-3 ${
        crown ? "border-dashed border-zinc-500/50 bg-surf-2/40" : "border-line bg-surf-3"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span aria-hidden="true" className={`text-xl leading-none ${crown ? "opacity-30 grayscale" : ""}`}>
          🚩
        </span>
        <span className="text-[11px] font-semibold uppercase tracking-wide text-text-3">
          {t("hall.pole", "Pole {n}", { n: banner.pole })}
          {" · "}
          {banner.economy}
        </span>
      </div>
      <h4 className={`mt-2 text-sm font-bold ${crown ? "italic text-text-3" : "text-text-1"}`}>{title}</h4>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        <StandingChip banner={banner} />
        {banner.nameState === "unwritten" ? (
          <span className="rounded-full border border-amber-300/40 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-200">
            {t("hall.chip.unwrittenName", "Name unwritten — the owner names it")}
          </span>
        ) : null}
        {banner.nameState === "generic" ? (
          <span className="rounded-full border border-line bg-surf-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-text-3">
            {t("hall.chip.genericName", "A working name")}
          </span>
        ) : null}
      </div>
      {crown ? (
        <p className="mt-2 text-xs italic leading-snug text-text-3">
          {t(
            "hall.crownPlaque",
            "This pole stands empty all season. Its flag is a crown for {place} in the season's overall standings — a big banner that bends more than one economy — unwritten until the season ends, and the players themselves may vote on what it is.",
            { place: banner.crownPlace === "first" ? "first" : banner.crownPlace === "second" ? "second" : "third" },
          )}
        </p>
      ) : (
        <p className="mt-2 text-xs leading-snug text-text-2">{banner.effect}</p>
      )}
    </article>
  );
}

export default function GameHall() {
  const t = useT();
  // The Board's drop-downs (owner, Nov 3 2026): one week's explanation
  // open at a time; tapping the open week folds it shut again.
  const [openWeek, setOpenWeek] = useState<number | null>(null);
  return (
    <div data-testid="game-hall" className="space-y-5">
      <div>
        <h3 className="text-sm font-bold text-text-1">🏆 {t("hall.title", "The Game Hall")}</h3>
        <p className="mt-1 text-xs leading-snug text-text-3">
          {t(
            "hall.intro",
            "Twelve games, one a week, all season long — and twelve banners to fight for. Win a game and the flag is yours: armor, modifiers, and banners you wield in the real game all season and into the next — but never inside the games themselves, so no champion can corner the market. This Hall is where the season is remembered.",
          )}
        </p>
        <p className="mt-1 text-[11px] font-semibold text-amber-200/90">
          {t(
            "hall.foundingNote",
            "The Hall is open. The season has not begun — the first game has not been called yet.",
          )}
        </p>
      </div>

      {/* THE BOARD — the season calendar; the ticker's home. When the
          games run, their calls roll across the top of the game and the
          full board lives here. No calls exist yet, and none are faked. */}
      <section aria-label={t("hall.boardTitle", "The Board")}>
        <h3 className="text-sm font-bold text-text-1">📣 {t("hall.boardTitle", "The Board — the season's twelve games")}</h3>
        <p className="mt-1 text-xs leading-snug text-text-3">
          {t(
            "hall.boardIntro",
            "One game every week. When the games run, the ticker calls them live across the top of the game — never in battle — and the full board lives here. The twelve games stand below exactly as the owner ratified them — every week decided, marked as what it is.",
          )}
        </p>
        <ol className="mt-2 space-y-1.5">
          {SEASON_CALENDAR.map((w) => {
            const banner = w.bannerId ? bannerById(w.bannerId) : null;
            const bannerLabel = banner
              ? (banner.name ?? UNWRITTEN_LABELS[banner.id] ?? banner.economy)
              : t("hall.crownWeekPrize", "No banner — points to the overall standings");
            const open = openWeek === w.week;
            return (
              <li
                key={w.week}
                data-testid={`hall-week-${w.week}`}
                className="rounded-lg border border-line bg-surf-3 px-3 py-2"
              >
                <button
                  type="button"
                  data-testid={`hall-week-toggle-${w.week}`}
                  aria-expanded={open}
                  onClick={() => setOpenWeek(open ? null : w.week)}
                  className="flex w-full flex-wrap items-baseline justify-between gap-2 text-left"
                >
                  <span className="text-sm font-semibold text-text-1">
                    {t("hall.week", "Week {n}", { n: w.week })}
                    {" — "}
                    {w.format ?? t("hall.formatUndecided", "Not yet decided")}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-text-3">
                    <span>
                      {t("hall.prize", "Prize:")} {bannerLabel}
                    </span>
                    {w.formatStanding === "designed" ? (
                      <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-200">
                        {t("hall.chip.formatDesigned", "Format designed")}
                      </span>
                    ) : w.formatStanding === "proposed" ? (
                      <span className="rounded-full border border-sky-300/40 bg-sky-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sky-200">
                        {t("hall.chip.formatProposed", "Proposed")}
                      </span>
                    ) : (
                      <span className="rounded-full border border-zinc-400/40 bg-zinc-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-zinc-300">
                        {t("hall.chip.undecided", "Not yet decided")}
                      </span>
                    )}
                    <span aria-hidden="true" className="text-[11px] font-bold text-text-2">
                      {open ? "▾" : "▸"}
                    </span>
                  </span>
                </button>
                {open ? (
                  <div
                    data-testid={`hall-week-detail-${w.week}`}
                    className="mt-2 space-y-1 border-t border-line pt-2"
                  >
                    {w.explainer.map((line) => (
                      <p key={line} className="text-xs leading-snug text-text-2">
                        {line}
                      </p>
                    ))}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </section>

      {/* THE TWELVE POLES — nine banners designed or drafted, three
          crown poles standing empty all season. */}
      <section aria-label={t("hall.polesTitle", "The twelve poles")}>
        <h3 className="text-sm font-bold text-text-1">🚩 {t("hall.polesTitle", "The twelve poles")}</h3>
        <p className="mt-1 text-xs leading-snug text-text-3">
          {t(
            "hall.polesIntro",
            "Every banner in the season hangs on its own pole. Win the week's game and your flag flies here beside your name. Banners are flown over your whole empire in the real game — and barred from the games, forever, so the arena stays honest.",
          )}
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {BANNERS.map((banner) => (
            <PoleCard key={banner.id} banner={banner} />
          ))}
        </div>
      </section>

      {/* SEASON BOARDS — personal ladder + planet board, side by side. */}
      <section aria-label={t("hall.boardsTitle", "Overall standings")}>
        <h3 className="text-sm font-bold text-text-1">📜 {t("hall.boardsTitle", "Overall standings")}</h3>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-line bg-surf-3 p-3" data-testid="hall-personal-ladder">
            <h4 className="text-xs font-bold uppercase tracking-wide text-text-2">
              {t("hall.personalLadder", "Overall standings — players")}
            </h4>
            {PERSONAL_LADDER.length === 0 ? (
              <p className="mt-2 text-xs italic leading-snug text-text-3">
                {t("hall.ladderEmpty", "No points banked yet — the standings wait for the first game.")}
              </p>
            ) : (
              <ol className="mt-2 space-y-1">
                {PERSONAL_LADDER.map((s, i) => (
                  <li key={`${s.player}-${i}`} className="flex justify-between gap-2 text-xs text-text-2">
                    <span>
                      #{i + 1} {s.player} · {s.planet}
                    </span>
                    <span className="num font-bold text-text-1">{s.points}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="rounded-lg border border-line bg-surf-3 p-3" data-testid="hall-planet-board">
            <h4 className="text-xs font-bold uppercase tracking-wide text-text-2">
              {t("hall.planetBoard", "Planet standings")}
            </h4>
            {PLANET_BOARD.length === 0 ? (
              <p className="mt-2 text-xs italic leading-snug text-text-3">
                {t("hall.planetEmpty", "No world has scored yet — every planet starts even.")}
              </p>
            ) : (
              <ol className="mt-2 space-y-1">
                {PLANET_BOARD.map((s, i) => (
                  <li key={`${s.planet}-${i}`} className="flex justify-between gap-2 text-xs text-text-2">
                    <span>
                      #{i + 1} {s.planet}
                    </span>
                    <span className="num font-bold text-text-1">{s.points}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </section>

      {/* THE BOOK — the running history. Every game's top three are
          carved here forever; the winner takes the banner. At founding
          the Book is empty, and it says so. */}
      <section aria-label={t("hall.bookTitle", "The Book")}>
        <h3 className="text-sm font-bold text-text-1">📖 {t("hall.bookTitle", "The Book")}</h3>
        <p className="mt-1 text-xs leading-snug text-text-3">
          {t(
            "hall.bookIntro",
            "The running history of every game ever played. Finish in a game's top three and your name is carved here, permanently. Win it, and the banner is yours — recorded beside your name.",
          )}
        </p>
        {THE_BOOK.length === 0 ? (
          <div
            data-testid="hall-book-empty"
            className="mt-2 rounded-lg border border-dashed border-line bg-surf-2/50 px-4 py-6 text-center"
          >
            <p className="text-sm font-semibold italic text-text-2">
              {t("hall.bookEmpty", "No games have been played yet — the first page waits.")}
            </p>
          </div>
        ) : (
          <ol className="mt-2 space-y-2">
            {THE_BOOK.map((rec) => {
              const banner = rec.bannerId ? bannerById(rec.bannerId) : null;
              return (
                <li key={rec.id} className="rounded-lg border border-line bg-surf-3 p-3">
                  <p className="text-sm font-bold text-text-1">
                    {rec.gameName}
                    <span className="ml-2 text-[11px] font-semibold text-text-3">
                      {t("hall.week", "Week {n}", { n: rec.week })}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-text-2">
                    🏆 {rec.winner}
                    {banner ? ` — ${t("hall.tookBanner", "took")} ${banner.name ?? banner.economy}` : ""}
                  </p>
                  <p className="mt-0.5 text-[11px] text-text-3">{rec.topThree.join(" · ")}</p>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
