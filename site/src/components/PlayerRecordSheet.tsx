// PLAYER RECORD SHEET — the Hall of Records' reading room (Transparency,
// Nov 6 2026). One colony's public CONTRIBUTION LEDGER: what they have
// DONE, counted and broken down — never what they HOLD. The data comes
// from getPlayerRecordFn, whose payload game/player-record.ts builds
// from a whitelist (no stores, no depot, no positions, no relic
// internals); the owner's own record comes through this same sheet and
// the same fn — one record, two doors.
import { useEffect, useState } from "react";
import { useT, useLang } from "./i18n/I18n";
import { Sheet, SheetHeader } from "./Sheet";
import { getPlayerRecordFn } from "../game/api";
import type { PlayerRecordView } from "../game/player-record";
import { formatNumber } from "../game/i18n/format";
import { getRace, raceText } from "../game/races";
import { ORACLES } from "../game/oracles";
import type { RaceId } from "../game/types";

const LOCALE_FOR_LANG: Record<string, string> = {
  en: "en-US",
  es: "es-ES",
  "pt-BR": "pt-BR",
  ru: "ru-RU",
  fa: "fa-IR",
};

function raceEmoji(id: RaceId | null): string {
  return id === "grays" ? "👽" : id === "nephilim" ? "🗿" : id === "draconians" ? "🐉" : id === "anunnaki" ? "🏛️" : id === "ashtar" ? "⭐" : "📖";
}

/** One spelled-out ledger row: the deed on the left, the count on the right. */
function Row({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex items-center justify-between gap-3">
      <span className="text-gray-300">{label}</span>
      <bdi dir="ltr" className="num font-semibold text-white">{value}</bdi>
    </li>
  );
}

function Plate({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-white/10 bg-black/30 p-3">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-200/80">{title}</h4>
      <div className="mt-2">{children}</div>
    </section>
  );
}

export function PlayerRecordSheet({
  colonyId,
  token,
  onClose,
}: {
  colonyId: string | null;
  token: string;
  onClose: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const [record, setRecord] = useState<PlayerRecordView | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!colonyId) return;
    let dead = false;
    setRecord(null);
    setFailed(false);
    getPlayerRecordFn({ data: { token, colonyId } })
      .then((r) => {
        if (dead) return;
        if (r && r.ok && r.record) { setRecord(r.record); setFailed(false); }
        else setFailed(true);
      })
      .catch(() => { if (!dead) setFailed(true); });
    return () => { dead = true; };
  }, [colonyId, token]);

  const num = (v: number) => formatNumber(lang, v);
  const race = record?.race ? getRace(record.race) : null;
  const raceName = race ? raceText(t, race, "name", race.name) : "";
  const founded = record && record.foundedAt > 0
    ? new Date(record.foundedAt).toLocaleDateString(LOCALE_FOR_LANG[lang] ?? "en-US", { year: "numeric", month: "short", day: "numeric" })
    : "";
  const reasonLabel = (reason: string) => t(`record.reason.${reason}`, reason);

  return (
    <Sheet open={!!colonyId} onClose={onClose} labelledBy="record-sheet-title" title={record?.colonyName ?? t("record.title", "Colony record")}>
      <SheetHeader id="record-sheet-title" title={record?.colonyName ?? t("record.title", "Colony record")} onClose={onClose} />
      <div className="sheet-body px-4 py-3 md:px-5">
        {!record ? (
          <p className="py-6 text-sm text-gray-400">
            {failed ? t("record.failed", "The record is quiet right now — look again in a moment.") : t("record.loading", "Reading the record…")}
          </p>
        ) : (
          <div className="space-y-4">
            {/* The name plate */}
            <div className="flex items-center gap-3">
              <span className="text-3xl" aria-hidden="true">{raceEmoji(record.race)}</span>
              <div className="min-w-0">
                <div className="truncate text-lg font-bold text-white">{record.colonyName}</div>
                {raceName ? <div className="text-xs text-text-3">{raceName}</div> : null}
                {founded ? <div className="text-xs text-text-3">{t("circuit.memberFounded", "Founded")} · {founded}</div> : null}
              </div>
              {record.standing.rank !== null ? (
                <span className="ms-auto shrink-0 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-sm font-bold text-amber-200">
                  {t("circuit.memberRankLine", "#{rank} of {total}", { rank: record.standing.rank, total: record.standing.totalColonies })}
                </span>
              ) : null}
            </div>

            <Plate title={t("record.standingTitle", "Standing")}>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-lg border border-white/10 bg-black/30 p-3">
                  <dt className="text-[11px] uppercase tracking-wider text-text-3">{t("circuit.contributionScore", "Contribution score")}</dt>
                  <dd className="mt-1 text-xl font-bold text-white"><bdi dir="ltr" className="num">{num(record.standing.score)}</bdi></dd>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/30 p-3">
                  <dt className="text-[11px] uppercase tracking-wider text-text-3">{t("circuit.memberCradleLevel", "Cradle level")}</dt>
                  <dd className="mt-1 text-xl font-bold text-white"><bdi dir="ltr" className="num">{num(record.standing.cradleLevel)}</bdi></dd>
                </div>
              </dl>
              <ul className="mt-3 space-y-1.5 text-sm">
                <Row label={t("circuit.memberExpeditions", "Explorations completed")} value={num(record.standing.expeditions)} />
                <Row label={t("circuit.memberDeeds", "Deeds completed")} value={num(record.standing.deeds)} />
                <Row label={t("circuit.memberCodices", "Codices recovered")} value={num(record.standing.codices)} />
                <Row label={t("circuit.memberTechs", "Research completed")} value={num(record.standing.techs)} />
              </ul>
            </Plate>

            <Plate title={t("record.hunterTitle", "The Hunter Book")}>
              <div className="flex flex-wrap items-baseline gap-x-3 text-sm">
                <span className="text-gray-300">{t("record.hunterStatus", "Hunter status")}</span>
                <span className="font-bold text-amber-200">
                  {record.hunter.tierLabel ?? t("record.hunterNoTier", "No tier yet")}
                </span>
                {record.hunter.nextTierAt !== null && record.hunter.killsToNextTier !== null ? (
                  <span className="text-xs text-text-3">
                    {t("record.hunterNext", "Next tier at {at} kills — {left} to go", { at: record.hunter.nextTierAt, left: record.hunter.killsToNextTier })}
                  </span>
                ) : null}
              </div>
              <ul className="mt-2 space-y-1.5 text-sm">
                <Row label={t("record.totalKills", "Warmonger kills")} value={num(record.hunter.total.total)} />
                <Row label={t("record.byShip", "By ship")} value={num(record.hunter.total.byShip)} />
                <Row label={t("record.onFoot", "On foot")} value={num(record.hunter.total.onFoot)} />
                <Row label={t("record.otherWays", "Other ways")} value={num(record.hunter.total.other)} />
                <Row label={t("record.killRanksTitle", "Kill ranks")} value={num(record.killRanksTotal)} />
              </ul>
              {record.heroes.length === 0 ? (
                <p className="mt-2 text-xs leading-relaxed text-text-3">{t("record.noHeroLines", "No hero has written a line in this book yet.")}</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {record.heroes.map((h) => (
                    <li key={h.heroId} className="rounded-lg border border-white/5 bg-white/[0.03] p-2.5 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate font-semibold text-white">{h.heroName}</span>
                        {h.hunterTierLabel ? <span className="shrink-0 text-xs font-semibold text-amber-200">{h.hunterTierLabel}</span> : null}
                      </div>
                      <ul className="mt-1.5 space-y-1 text-[13px]">
                        <Row label={t("record.totalKills", "Warmonger kills")} value={num(h.hunter.total)} />
                        <Row label={t("record.byShip", "By ship")} value={num(h.hunter.byShip)} />
                        <Row label={t("record.onFoot", "On foot")} value={num(h.hunter.onFoot)} />
                        <Row label={t("record.otherWays", "Other ways")} value={num(h.hunter.other)} />
                        {h.killRanks > 0 ? (
                          <Row label={t("record.killRanksTitle", "Kill ranks")} value={t("record.heroKillRanks", "{ranks} kill ranks · +{pct}%", { ranks: h.killRanks, pct: h.killRankBonusPct })} />
                        ) : null}
                        {h.pilotXp > 0 ? (
                          <Row label={t("record.pilotTitle", "Pilot")} value={t("record.pilotLine", "Level {level} · {xp} XP", { level: h.pilotLevel, xp: num(h.pilotXp) })} />
                        ) : null}
                        {h.pilotXp > 0 && h.pilotNextLevelAt !== null && h.pilotToNext !== null ? (
                          <li className="text-xs text-text-3">
                            {t("record.pilotNext", "Next pilot level at {at} XP — {left} to go", { at: num(h.pilotNextLevelAt), left: num(h.pilotToNext) })}
                          </li>
                        ) : null}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </Plate>

            <Plate title={t("record.warTitle", "The War Book")}>
              <ul className="space-y-1.5 text-sm">
                <Row label={t("record.battlesFought", "Battles fought")} value={num(record.war.battlesFought)} />
                <Row label={t("record.battlesWon", "Battles won")} value={num(record.war.battlesWon)} />
              </ul>
              <h5 className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-text-3">
                {t("record.arenaLine", "Arena — season {season}", { season: record.war.arenaSeason })}
              </h5>
              <ul className="mt-1.5 space-y-1.5 text-sm">
                <Row label={t("record.bouts", "Bouts")} value={num(record.war.arena.bouts)} />
                <Row label={t("record.wins", "Wins")} value={num(record.war.arena.wins)} />
                <Row label={t("record.losses", "Losses")} value={num(record.war.arena.losses)} />
                <Row label={t("record.draws", "Draws")} value={num(record.war.arena.draws)} />
                <Row label={t("record.stakesWins", "Stakes wins")} value={num(record.war.arena.stakesWins)} />
                <Row label={t("record.stakesLosses", "Stakes losses")} value={num(record.war.arena.stakesLosses)} />
              </ul>
              {/* Raid verdicts — the delivered outcomes of the raid
                  wire: what they led, what they weathered. Counts
                  only; the map keeps the loot and the losses. */}
              <h5 className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-text-3">
                {t("record.raidsLine", "Cross-world raids")}
              </h5>
              <ul className="mt-1.5 space-y-1.5 text-sm">
                <Row label={t("record.raidsLed", "Raids led")} value={num(record.raids.led)} />
                <Row label={t("record.raidsWon", "Raids won")} value={num(record.raids.ledWon)} />
                <Row label={t("record.raidsLost", "Raids lost")} value={num(record.raids.ledLost)} />
                <Row label={t("record.raidsWeathered", "Raids weathered")} value={num(record.raids.weathered)} />
                <Row label={t("record.raidsHeld", "Held")} value={num(record.raids.held)} />
                <Row label={t("record.raidsOverrun", "Overrun")} value={num(record.raids.overrun)} />
              </ul>
            </Plate>

            {record.keepers.logKept > 0 || record.keepers.onDuty.length > 0 ? (
              <Plate title={t("record.keepersTitle", "The Keepers")}>
                {record.keepers.onDuty.length > 0 ? (
                  <ul className="space-y-1.5 text-sm">
                    {record.keepers.onDuty.map((d) => (
                      <Row
                        key={d.vehicle}
                        label={t("record.keeperDuty", "{vehicle} keeper", { vehicle: t(d.vehicle === "buggy" ? "vehicle.buggy" : "vehicle.ship", d.vehicle) })}
                        value={d.heroName}
                      />
                    ))}
                  </ul>
                ) : null}
                <ul className="mt-2 space-y-1.5 text-sm">
                  <Row label={t("record.keeperAsks", "Keeper asks")} value={num(record.keepers.asks)} />
                  <Row label={t("record.keeperDraws", "Keeper draws")} value={num(record.keepers.draws)} />
                  {record.keepers.byVehicle
                    .filter((v) => v.asks + v.draws > 0)
                    .map((v) => (
                      <Row
                        key={v.vehicle}
                        label={t(v.vehicle === "buggy" ? "vehicle.buggy" : "vehicle.ship", v.vehicle)}
                        value={t("record.keeperVehicleLine", "{asks} asks · {draws} draws", { asks: num(v.asks), draws: num(v.draws) })}
                      />
                    ))}
                </ul>
                <p className="mt-2 text-[11px] leading-relaxed text-text-3">
                  {t("record.keeperLogNote", "Counted from the keeper's kept log — the last {cap} entries the game keeps. What a keeper drew from the stores stays with the stores.", { cap: record.keepers.logCap })}
                </p>
              </Plate>
            ) : null}

            <Plate title={t("record.milestonesTitle", "Milestones")}>
              <ul className="space-y-1.5 text-sm">
                <Row label={t("circuit.memberExpeditions", "Explorations completed")} value={num(record.milestones.expeditionsCompleted)} />
                <Row label={t("circuit.memberTechs", "Research completed")} value={num(record.milestones.techsResearched)} />
                <Row label={t("circuit.memberCodices", "Codices recovered")} value={num(record.milestones.codicesEarned)} />
                <Row label={t("circuit.memberDeeds", "Deeds completed")} value={num(record.milestones.deedsCompleted)} />
                <Row label={t("record.breakthroughs", "Breakthroughs")} value={num(record.milestones.breakthroughs)} />
              </ul>
              {/* THE LADDER WALL — every accomplishment ladder: the count
                  now, the rungs paid, the next rung and its distance
                  (NOW → NEXT), the title held and the title ahead. */}
              <h5 className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-text-3">
                {t("milestone.wallTitle", "The Ladder Wall")}
              </h5>
              <ul className="mt-2 space-y-2">
                {record.ladders.map((l) => (
                  <li key={l.ladderId} className="rounded-lg border border-white/5 bg-white/[0.03] p-2.5 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0 font-semibold text-white">{t(`milestone.ladder.${l.ladderId}`, l.name)}</span>
                      <bdi dir="ltr" className="num shrink-0 font-semibold text-white">{num(l.count)}</bdi>
                    </div>
                    {l.title ? (
                      <div className="mt-1">
                        <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-xs font-semibold text-amber-200">
                          {l.titleKey ? t(l.titleKey, l.title) : l.title}
                        </span>
                      </div>
                    ) : null}
                    <div className="mt-1.5 text-[13px] text-gray-300">
                      {t("milestone.rungsPaid", "{paid} of {total} rungs paid", { paid: l.rungsPaid, total: l.rungsTotal })}
                    </div>
                    {l.nextRungAt !== null && l.nextRungEmbers !== null ? (
                      <div className="text-[13px] text-gray-300">
                        {t("milestone.nextRung", "Next rung at {at} — {toGo} to go · {embers} Embers", { at: num(l.nextRungAt), toGo: num(l.toNext ?? 0), embers: num(l.nextRungEmbers) })}
                      </div>
                    ) : (
                      <div className="text-[13px] font-semibold text-amber-200">{t("milestone.ladderComplete", "Ladder complete")}</div>
                    )}
                    {l.nextTitle && l.nextTitleAt !== null ? (
                      <div className="text-xs text-text-3">
                        {t("milestone.nextTitle", "Title ahead: {title} at {at}", { title: l.nextTitleKey ? t(l.nextTitleKey, l.nextTitle) : l.nextTitle, at: num(l.nextTitleAt) })}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] leading-relaxed text-text-3">
                {t("milestone.wallNote", "Every rung crossed pays Embers into the unclaimed balance — claimed at the Trading Post. Rung amounts float with the market.")}
              </p>
              {/* FIRSTS — the jumpstart checklist (owner Nov 9 2026):
                  every one-time first, done ones lit with what they
                  paid, the rest named with their price — the menu a
                  new player reads to keep the Embers rolling. */}
              <h5 className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-text-3">
                {t("first.wallTitle", "First Steps — the Jumpstart")}
              </h5>
              <ul className="mt-2 space-y-1.5">
                {(record.firsts ?? []).map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className={f.done ? "font-semibold text-amber-200" : "text-gray-300"}>
                      {f.done ? "✦ " : ""}{t(`first.name.${f.id}`, f.name)}
                    </span>
                    <bdi dir="ltr" className="num shrink-0 text-[13px] text-gray-300">
                      {f.done
                        ? t("first.paidTag", "+{embers}", { embers: num(f.paidEmbers ?? 0) })
                        : t("first.embersTag", "{embers} Embers", { embers: num(f.embers) })}
                    </bdi>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] leading-relaxed text-text-3">
                {t("first.wallNote", "Each first pays once, the first time you do it — into the unclaimed balance, claimed at the Trading Post. Amounts float with the market.")}
              </p>
            </Plate>

            <Plate title={t("record.rewardsTitle", "Rewards — The Flash")}>
              <ul className="space-y-1.5 text-sm">
                <Row label={t("record.rewardsTotal", "Embers paid in the trail")} value={num(record.rewardsTrail.totalEmbers)} />
                {record.rewardsTrail.byReason.map((r) => (
                  <Row key={r.reason} label={reasonLabel(r.reason)} value={num(r.embers)} />
                ))}
              </ul>
              <p className="mt-2 text-[11px] leading-relaxed text-text-3">
                {t("record.rewardsTrailNote", "The Post's paper trail — the last {n} entries the game keeps. Rewards are claimed at the Trading Post.", { n: record.rewardsTrail.entriesKept })}
              </p>
            </Plate>

            <Plate title={t("record.devotionTitle", "Devotion & the Oracles")}>
              <ul className="space-y-1.5 text-sm">
                <Row label={t("record.devotionTotal", "Lifetime devotion")} value={num(record.devotion.total)} />
                <Row label={t("record.devotionStreak", "Devotion streak")} value={t("record.devotionStreakDays", "{n} days", { n: record.devotion.streak })} />
                <Row label={t("record.oraclesMetLabel", "Oracles met")} value={t("record.oraclesMet", "{met} of {total}", { met: record.devotion.oraclesMet, total: record.devotion.oraclesTotal })} />
              </ul>
              {record.devotion.metOracleIds.length > 0 ? (
                <p className="mt-2 text-xs leading-relaxed text-gray-300">
                  {record.devotion.metOracleIds
                    .map((id) => ORACLES.find((o) => o.id === id)?.name ?? id)
                    .join(" · ")}
                </p>
              ) : null}
            </Plate>

            <Plate title={t("record.relicsTitle", "Relics — counts only")}>
              <ul className="space-y-1.5 text-sm">
                <Row label={t("record.relicsHeld", "Relics held")} value={num(record.relics.held)} />
                <Row label={t("record.relicsNamed", "Named (cooked)")} value={num(record.relics.named)} />
                <Row label={t("record.relicsRead", "Read by an Oracle")} value={num(record.relics.read)} />
              </ul>
              <p className="mt-2 text-[11px] leading-relaxed text-text-3">
                {t("record.relicsVeilNote", "A relic's name and nature stay veiled until it is seen in a fight. The record counts relics — it never unveils them.")}
              </p>
            </Plate>

            <Plate title={t("record.worksTitle", "The Work")}>
              <ul className="space-y-1.5 text-sm">
                <Row label={t("record.weaponsBuilt", "Weapons built")} value={num(record.works.weaponsBuilt)} />
                <Row label={t("record.satellitesRestored", "Satellites restored")} value={num(record.works.satellitesRestored)} />
              </ul>
            </Plate>
          </div>
        )}
      </div>
    </Sheet>
  );
}
