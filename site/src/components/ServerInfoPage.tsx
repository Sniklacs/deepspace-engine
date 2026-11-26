// ============================================================================
// THE SERVER INFORMATION PAGE (owner, Nov 26 2026) — what stands between
// the server planet pick and the world itself, on BOTH entry paths:
//
//   fresh signup:  race pick → star map → tap a planet → THIS PAGE → cross
//   returning:     log in → star map → tap a planet → THIS PAGE → ENTER
//
// A returning founder never "claims" anything — the claim framing is off
// this path entirely (owner: "that's kind of silly"). He reads his world,
// then walks through the ENTER door.
//
// THE PAGE'S LINES (owner law, Nov 26 2026):
//   PUBLIC — the world's name + race standing on its own ground in the
//   hub family's look (no borders; state reads by light); its Oracle's
//   face + name; DAYS ONLINE (from the health payload's worldSince —
//   the first account; absent on older builds, and then NO line stands,
//   never a guess); the one-word STANDING (excellent / stable / good /
//   down — derived from the live health read alone); TAKING PLAYERS or
//   closed; REVERB; the SEASON + DAY clock; the viewer's PING; and the
//   WAR standing against it (raids inbound are public diplomatic fact).
//   PERSONAL — the viewer's standing with that world's Oracle (the
//   race-pick crew's live read: her influence, his contribution, what is
//   owed to Trusted), lit by trust-by-light — dark where unmet. And on
//   his HOME world's page only, his own colonies + sub-colonies, each a
//   door in. One account = one race: no colonies stand on other worlds'
//   pages, because none exist.
//   NEVER — total players, players online, total colonies. Those are
//   probe information ("you gotta have a probe to get that
//   information"). The health payload carries a playerCount for the
//   portal's own contract; this page never reads it, never renders it.
//
// WAR & RELATIONS: declared-war / treaty-pact aggregates per world do
// not exist in the game's data (diplomacy books are per-commander, in
// private saves), so the block states the live war truth from the
// payload and nothing more. The gap is named in the checkpoint.
// ============================================================================

import { useEffect, useState } from "react";
import type { KnownServer } from "../game/servers";
import { KNOWN_SERVERS, isTestServer } from "../game/servers";
import { getRace } from "../game/races";
import { parseHealthPayload, type ServerHealthPayload } from "../game/portal-health";
import {
  attackerNames,
  daysOnline,
  deriveStability,
  nextDayTurnoverMs,
  oracleForServer,
  seasonClock,
  standingForRace,
  type WorldStability,
} from "../game/server-info";
import { PICK_LIGHT, TRUST_LIGHT, type UnboundStanding } from "../game/race-pick";
import { oraclePortraitSrc } from "../game/oracle-art";
import type { GameSummary } from "../game/api";
import RaceFigure from "./race-pick/RaceFigure";
import { useT } from "./i18n/I18n";

type Read =
  | { phase: "checking" }
  | { phase: "up"; payload: ServerHealthPayload; pingMs: number }
  | { phase: "down" };

const HEALTH_TIMEOUT_MS = 5000;

function fmtLeft(ms: number): string {
  if (ms <= 0) return "now";
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

const WORD_COLOR: Record<WorldStability, string> = {
  excellent: "#4ade80",
  stable: "#fbbf24",
  good: "#93c5fd",
  down: "#f87171",
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1">
      <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-gray-400">{label}</span>
      <span className="text-right text-[15px] font-semibold text-gray-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
        {children}
      </span>
    </div>
  );
}

export default function ServerInfoPage({
  server,
  standing,
  standingPending,
  colonies,
  activeGameId,
  onEnter,
  onBack,
  onPlayColony,
}: {
  server: KnownServer;
  /** The viewer's live Oracle standing read (race-pick crew's
   *  unboundStanding) when a colony state stands to read it from. */
  standing: UnboundStanding | null;
  /** A colony exists but its state is not the standing one — the
   *  standing block shows the honest note, never invented numbers. */
  standingPending: boolean;
  /** The viewer's colonies on THIS world — only ever passed for the
   *  home world (one account = one race). Null = not home: no block. */
  colonies: GameSummary[] | null;
  activeGameId: string | null;
  onEnter: () => void;
  onBack: () => void;
  onPlayColony: (gameId: string) => void;
}) {
  const t = useT();
  const [read, setRead] = useState<Read>({ phase: "checking" });
  const [now, setNow] = useState(() => Date.now());

  // The world's live read — one fetch, timed: the same wire that proves
  // the standing also measures the viewer's ping to that world.
  useEffect(() => {
    setRead({ phase: "checking" });
    if (server.status === "soon" || !server.url) {
      setRead({ phase: "down" });
      return;
    }
    let cancelled = false;
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), HEALTH_TIMEOUT_MS);
    (async () => {
      const t0 = performance.now();
      try {
        const res = await fetch(`${server.url}/api/health`, { signal: ctrl.signal });
        const pingMs = Math.max(1, Math.round(performance.now() - t0));
        const payload = parseHealthPayload(await res.json().catch(() => null));
        if (cancelled) return;
        if (payload && payload.status === "up") setRead({ phase: "up", payload, pingMs });
        else setRead({ phase: "down" });
      } catch {
        if (!cancelled) setRead({ phase: "down" });
      } finally {
        clearTimeout(timeout);
      }
    })();
    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, [server]);

  // The clocks stay honest while the page stands.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const race = getRace(server.raceId);
  const oracle = oracleForServer(server);
  const portrait = oracle ? oraclePortraitSrc(oracle.id) : null;
  const myStanding = standing ? standingForRace(standing, server.raceId) : undefined;
  const light = myStanding ? TRUST_LIGHT[myStanding.trust] : PICK_LIGHT;

  const payload = read.phase === "up" ? read.payload : null;
  const stability: WorldStability | null =
    read.phase === "checking"
      ? null
      : deriveStability({
          status: read.phase === "up" ? "up" : "down",
          fresh: true,
          accepting: payload?.accepting,
          war: payload?.war,
        });
  const days = payload ? daysOnline(payload.worldSince, now) : null;
  const season = seasonClock(now);
  const war = payload?.war ?? null;
  const underAttack = !!war && war.raids > 0;

  return (
    <div data-testid={`server-info-${server.id}`} className="relative mx-auto w-full max-w-[760px] px-4 pb-10">
      <div className="relative">
        <div className="flex items-center justify-between gap-3 pt-4">
          <button
            type="button"
            data-testid="server-info-back"
            onClick={onBack}
            className="flex min-h-[48px] items-center rounded-full bg-black/55 px-5 text-sm font-bold text-gray-100 transition hover:bg-black/80"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,0.9)" }}
          >
            {t("serverinfo.back", "← All worlds")}
          </button>
          <span className="text-[11px] uppercase tracking-[0.24em] text-gray-400">
            {t("serverinfo.kicker", "SERVER INFORMATION")}
          </span>
        </div>

        <h2
          className="mt-3 text-center text-4xl font-black uppercase tracking-wide sm:text-5xl"
          style={{ color: race.accentText, textShadow: "0 3px 14px rgba(0,0,0,0.95)" }}
        >
          {server.name}
        </h2>
        <p className="mt-2 text-center text-base text-gray-200" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
          {server.raceName} — {server.description}
          {isTestServer(server) && <span className="ml-2 font-bold text-amber-300">TEST</span>}
        </p>

        {/* The world's race stands on its own ground, lit by the
            viewer's trust with its Oracle — dark where unmet. */}
        <RaceFigure race={server.raceId} light={light} className="mx-auto mt-1 h-[290px] w-full max-w-[520px]" />

        {read.phase === "down" && (
          <p className="mx-auto mt-2 max-w-[520px] text-center text-sm text-red-200" role="status" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
            {t("serverinfo.down", "This world is not answering right now. Your colonies are safe — try again in a moment.")}
          </p>
        )}

        {/* ---- PUBLIC LINES ---- */}
        <div className="mx-auto mt-3 max-w-[520px]">
          <Row label={t("serverinfo.standingLabel", "Standing")}>
            {stability === null ? (
              <span className="text-gray-400">{t("serverinfo.checking", "Reading the world…")}</span>
            ) : (
              <span style={{ color: WORD_COLOR[stability] }}>
                {t(`serverinfo.word.${stability}`, stability === "excellent" ? "Excellent" : stability === "stable" ? "Stable" : stability === "good" ? "Good" : "Down")}
              </span>
            )}
          </Row>
          {days !== null && (
            <Row label={t("serverinfo.onlineLabel", "Online")}>
              {days === 1 ? t("serverinfo.dayOne", "1 day") : t("serverinfo.days", "{days} days", { days })}
            </Row>
          )}
          {payload?.accepting !== undefined && (
            <Row label={t("serverinfo.gateLabel", "New colonies")}>
              {payload.accepting
                ? t("serverinfo.gateOpen", "Taking players")
                : t("serverinfo.gateClosed", "Closed — not taking new colonies")}
            </Row>
          )}
          {payload?.reverb !== undefined && (
            <Row label={t("serverinfo.reverbLabel", "Reverb")}>{payload.reverb.toLocaleString()}</Row>
          )}
          <Row label={t("serverinfo.seasonLabel", "Season")}>
            {season.name} · {t(`serverinfo.phase.${season.phase}`, season.phase)}
          </Row>
          <Row label={t("serverinfo.dayTurnsLabel", "The day turns over")}>
            {t("serverinfo.inTime", "in {time}", { time: fmtLeft(nextDayTurnoverMs(now) - now) })}
          </Row>
          {read.phase === "up" && (
            <Row label={t("serverinfo.pingLabel", "Your ping")}>
              {t("serverinfo.pingMs", "{ms} ms", { ms: read.pingMs })}
            </Row>
          )}
        </div>

        {/* ---- WAR & RELATIONS (public diplomatic fact) ---- */}
        {read.phase === "up" && (
          <div className="mx-auto mt-6 max-w-[560px] text-center">
            <p className="text-[12px] font-bold uppercase tracking-[0.22em]" style={{ color: "#ffaa5a" }}>
              {t("serverinfo.warTitle", "WAR & RELATIONS")}
            </p>
            {underAttack ? (
              <>
                <p className="mt-1 text-[15px] leading-relaxed text-gray-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
                  {war!.raids === 1
                    ? t("serverinfo.warRaidOne", "Under attack — 1 raid inbound")
                    : t("serverinfo.warRaids", "Under attack — {raids} raids inbound", { raids: war!.raids })}
                </p>
                {war!.attackers.length > 0 && (
                  <p className="mt-1 text-sm text-gray-300" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
                    {t("serverinfo.warFrom", "From: {names}", { names: attackerNames(war, KNOWN_SERVERS).join(" · ") })}
                  </p>
                )}
                {war!.nextLandingAt !== undefined && war!.nextLandingAt > now && (
                  <p className="mt-1 text-sm text-gray-300" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
                    {t("serverinfo.warNextLanding", "Next landing {time}", { time: fmtLeft(war!.nextLandingAt - now) })}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-1 text-[15px] leading-relaxed text-gray-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
                {t("serverinfo.warPeace", "No war stands against this world.")}
              </p>
            )}
          </div>
        )}

        {/* ---- THE ORACLE + THE VIEWER'S STANDING WITH HER ---- */}
        {oracle && (
          <div className="mx-auto mt-7 max-w-[560px] text-center">
            <p className="text-[12px] font-bold uppercase tracking-[0.22em]" style={{ color: "#ffaa5a" }}>
              {t("serverinfo.oracleTitle", "THE ORACLE OF THIS WORLD")}
            </p>
            {portrait && (
              <img
                src={portrait}
                alt={oracle.name}
                draggable={false}
                className="mx-auto mt-3 w-full max-w-[230px] select-none"
                style={{
                  WebkitMaskImage: "radial-gradient(closest-side, black 62%, transparent 98%)",
                  maskImage: "radial-gradient(closest-side, black 62%, transparent 98%)",
                }}
              />
            )}
            <p className="mt-2 text-xl font-bold text-gray-50" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
              {oracle.name} <span className="text-base font-medium italic text-gray-300">{oracle.epithet}</span>
            </p>

            <p className="mt-5 text-[12px] font-bold uppercase tracking-[0.22em]" style={{ color: "#ffaa5a" }}>
              {t("serverinfo.standingTitle", "YOUR STANDING WITH {oracle}", { oracle: oracle.name })}
            </p>
            {standingPending ? (
              <p className="mt-1 text-[15px] leading-relaxed text-gray-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
                {t("serverinfo.standingUnloaded", "Your standing with her reads from your colony — enter, and it stands here in full.")}
              </p>
            ) : myStanding ? (
              <>
                <p className="mt-1 text-[15px] leading-relaxed text-gray-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
                  {t("serverinfo.favorLine", "Her influence toward you: {favor} — {title}", {
                    favor: myStanding.favor,
                    title: myStanding.levelTitle,
                  })}
                </p>
                {myStanding.trust === "trusted" ? (
                  <p className="mt-1 text-[15px] leading-relaxed text-amber-200" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
                    {t("serverinfo.trustedLine", "{oracle} has given her trust.", { oracle: oracle.name })}
                  </p>
                ) : myStanding.met || myStanding.favor > 0 ? (
                  <p className="mt-1 text-sm text-gray-300" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
                    {t("serverinfo.owedLine", "{owed} favor still owed before she trusts you.", { owed: myStanding.favorToTrust })}
                  </p>
                ) : (
                  <p className="mt-1 text-[15px] leading-relaxed text-gray-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
                    {t("serverinfo.unmetLine", "You have not met {oracle} yet — she stands dark to you.", { oracle: oracle.name })}
                  </p>
                )}
                <p className="mt-1 text-sm text-gray-300" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
                  {t("serverinfo.contributionLine", "Your contribution: {n}", { n: standing!.contribution.toLocaleString() })}
                </p>
              </>
            ) : (
              <p className="mt-1 text-[15px] leading-relaxed text-gray-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
                {t("serverinfo.unmetLine", "You have not met {oracle} yet — she stands dark to you.", { oracle: oracle.name })}
              </p>
            )}
          </div>
        )}

        {/* ---- HIS OWN COLONIES — home world only ---- */}
        {colonies !== null && (
          <div className="mx-auto mt-7 max-w-[560px]">
            <p className="text-center text-[12px] font-bold uppercase tracking-[0.22em]" style={{ color: "#ffaa5a" }}>
              {t("serverinfo.coloniesTitle", "YOUR COLONIES HERE")}
            </p>
            {colonies.length === 0 ? (
              <p className="mt-2 text-center text-[15px] leading-relaxed text-gray-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
                {t("serverinfo.noColoniesYet", "No colony here yet — your founding stands through the door.")}
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {colonies.map((g) => (
                  <button
                    key={g.gameId}
                    type="button"
                    data-testid={`server-info-colony-${g.gameId}`}
                    onClick={() => onPlayColony(g.gameId)}
                    className="block w-full rounded-2xl bg-black/45 px-5 py-3 text-left transition hover:bg-black/70"
                  >
                    <span className={`block text-lg font-bold ${g.gameId === activeGameId ? "text-amber-200" : "text-gray-50"}`}>
                      {g.name}
                    </span>
                    <span className="block text-sm text-gray-300">
                      {g.race ? getRace(g.race).name : ""} · {g.summary}
                    </span>
                    <span className="mt-1 block text-sm text-gray-400">
                      {g.subColonies.length > 0
                        ? t("serverinfo.subsLine", "Sub-colonies: {names}", { names: g.subColonies.join(" · ") })
                        : t("serverinfo.noSubs", "No sub-colonies yet")}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ---- THE ENTER DOOR ---- */}
        <div className="mt-8 text-center">
          <button
            type="button"
            data-testid="server-info-enter"
            onClick={onEnter}
            className="min-h-[56px] rounded-full bg-amber-400/90 px-10 text-base font-black uppercase tracking-[0.18em] text-black shadow-2xl transition hover:bg-amber-300"
          >
            {t("serverinfo.enter", "Enter {world}", { world: server.name })}
          </button>
        </div>
      </div>
    </div>
  );
}
