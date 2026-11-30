// PlanetSheet — the planet detail sheet of the SOLAR SYSTEM layer
// (Hans, Oct 6 2026). Tapping a planet in the zoomed-out system view opens
// this: the planet large, what little is public (name, race, description),
// and — only if a scout probe has been there — what the probe learned.
// Fog-of-war is the law: no report, no colony numbers. Ever.
//
// The probe flow lives here: "Send scout probe" spends one ready probe
// (engine re-validates server-side), the flight shows as en-route with an
// ETA, and a returned probe is collected into its report right in the
// sheet. The home world gets "Enter" instead — it zooms back into its
// globe; no other world can be entered.
import { useRef, useState } from "react";
import type { GameState } from "../game/types";
import { buildPlanets, fmtEtaMs, probeGate, type PlanetDef } from "../game/system-view";
import { soloFlightLeg, soloFlightOf } from "../game/solo-flight";
import { stagingPostForWorldArrival, stagingPostStateOf } from "../game/staging-post";
import { probeTierFx } from "../game/building-tiers";
import { SCOUT_TECH_ID } from "../game/worldmap";
import { useT } from "./i18n/I18n";
import { sound } from "../game/sound";
import { Bdi } from "./ui/Bdi";
import ReportDoors from "./ReportDoors";
import { useSheetMobility } from "./use-sheet-mobility";
import type { PanelRect } from "../game/windows/sheet-mobility";

export default function PlanetSheet({
  planet,
  homeWorldId,
  state,
  now,
  onClose,
  onLaunchProbe,
  onLaunchProbePair,
  onCollectProbe,
  onGoToResearch,
  onEnterHome,
  onFlyThere,
  onFlyToPost,
  onFlyHome,
  onRaidReport,
  onRallyReport,
}: {
  planet: PlanetDef;
  /** WORLD_CONFIG.worldId of this deployment — the enterable world. */
  homeWorldId: string;
  state: GameState;
  now: number;
  onClose: () => void;
  onLaunchProbe?: (serverId: string) => void;
  /** SOLO FLIGHT (owner, Nov 13 2026): fly himself to this probed
   *  world — one tap, no rally. Offered only with a report in hand. */
  onFlyThere?: (serverId: string) => void;
  /** STAGING POST LANDING (Nov 14 2026): the same crossing, landed
   *  ON his staging post on this world instead of the bare arrival
   *  section. Offered only while a post of his stands there. */
  onFlyToPost?: (serverId: string) => void;
  /** THE RETURN (owner correction, Nov 13 2026): fly home from a
   *  foreign ground — probe-free, unconditional. Home sheet only. */
  onFlyHome?: () => void;
  /** REPORT DOORS (Nov 13 2026): the live report's Raid door — focus
   *  the raid desk on this world; its Rally door — the muster board
   *  preset to this world. The Fly door is onFlyThere above. */
  onRaidReport?: (serverId: string) => void;
  onRallyReport?: (serverId: string) => void;
  /** BUILDING TIERS (§13): the Station T5 paired launch — this world
   *  plus a second, two probes, one tap. */
  onLaunchProbePair?: (serverIdA: string, serverIdB: string) => void;
  onCollectProbe?: (probeId: string) => void;
  /** The gate's way forward, one tap (owner, Oct 20 2026): straight to
   *  the Scout Probes research card in the Lab. */
  onGoToResearch?: () => void;
  /** Home only: ease the globe back in and close the sheet. */
  onEnterHome?: () => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<string | null>(null);
  const wm = state.worldMap;
  const gateForPlanet = probeGate(wm, planet.id, homeWorldId, now);
  const pal = planet.palette;
  // MOVABLE + SHRINKABLE (owner 2026-10-24): drag by the pill/header,
  // park to a name bar with the − button; remembered for the session.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mobility = useSheetMobility("planet-sheet", { grabH: 120, onFlingClose: onClose });
  const getRect = (): PanelRect | null => {
    const r = rootRef.current?.getBoundingClientRect();
    return r ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
  };
  const drag = mobility.dragProps(getRect);
  const minimized = mobility.minimized;

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label={planet.name}
      data-testid="planet-sheet"
      data-minimized={minimized || undefined}
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-h-[72dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border-t bg-[#0a0d18]/95 backdrop-blur-md"
      style={{ borderTopColor: `${pal.rim}66`, boxShadow: `0 -12px 48px ${pal.rim}30`, transform: `translate(${mobility.dx}px, ${mobility.dy}px)` }}
    >
      <div className="flex cursor-grab touch-none justify-center pt-2 active:cursor-grabbing" {...drag}>
        <div className="h-1 w-10 rounded-full bg-white/25" />
      </div>
      <button
        type="button"
        onClick={() => mobility.setMinimized(!minimized)}
        aria-label={minimized ? t("sheet.restore") : t("sheet.minimize")}
        data-testid={minimized ? "planet-restore" : "planet-minimize"}
        className="absolute right-16 top-3 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/5 text-base text-white"
      >
        {minimized ? "▢" : "−"}
      </button>
      <button
        type="button"
        onClick={() => { sound.click(); onClose(); }}
        aria-label={t("worldglobe.close", "Close")}
        className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/5 text-base text-white"
      >
        ✕
      </button>

      {minimized ? (
        <div className="cursor-grab touch-none px-4 pb-4 pt-1 active:cursor-grabbing" {...drag}>
          <p className="truncate text-[15px] font-bold text-white">{planet.name}</p>
        </div>
      ) : (
      <>
      <div className="flex cursor-grab touch-none gap-3 px-4 pb-2 pt-1 active:cursor-grabbing" {...drag}>
        {/* The planet, large — a shaded sphere in its race's colors. */}
        <div
          aria-hidden
          className="h-[84px] w-[84px] shrink-0 rounded-full"
          style={{
            background: `radial-gradient(circle at 32% 30%, ${pal.core} 0%, ${pal.mid} 52%, ${pal.dark} 100%)`,
            boxShadow: `0 0 26px ${pal.rim}55, inset -10px -12px 24px rgba(0,0,0,0.55), inset 4px 5px 12px rgba(255,255,255,0.25)`,
          }}
        />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: pal.rim }}>
            {planet.isHome
              ? t("planetsheet.homeWorld", "Home world")
              : t("planetsheet.planet", "Planet")}
          </p>
          <h3 className="mt-0.5 text-[17px] font-bold leading-tight text-white">{planet.name}</h3>
          <p className="mt-0.5 text-[12px] text-gray-300">
            {planet.raceName}
            {" · "}
            {planet.status === "live" ? (
              <span className="text-emerald-300">{t("planetsheet.live", "Live")}</span>
            ) : (
              <span className="text-gray-500">{t("planetsheet.soon", "Coming soon")}</span>
            )}
          </p>
          <p className="mt-1 text-[12px] leading-snug text-gray-400">{planet.description}</p>
        </div>
      </div>

      {/* The last block's bottom edge must clear the fixed bottom nav (+ the
          chat dock when it stands, + the home-indicator inset) or the primary
          action button ("Send scout probe" / "Enter") slides under the nav
          and can't be tapped. Same clearance formula as .shell-body /
          win-frame (app.css): nav + dock + safe inset + the 1.25rem (old
          pb-5) breathing room. Padding on this inner wrapper — not the
          scroll container — so every browser counts it in the scroll height. */}
      <div className="px-4 pb-[calc(var(--spacing-nav)+var(--dock-h,0px)+env(safe-area-inset-bottom)+1.25rem)]">
        <CrossingLine state={state} now={now} />
        {planet.isHome ? (
          <div>
            <p className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[12px] leading-relaxed text-gray-300">
              {t("planetsheet.homeBlurb", "This is your world. Your colony, your colonies-to-be, your war. Zoom back in and drive it.")}
            </p>
            {/* THE RETURN (owner correction, Nov 13 2026): standing on
                a foreign ground, the home sheet's first door is FLY
                HOME — probe-free, unconditional, any time. */}
            {(() => {
              const standGround = state.presence?.stand?.groundId ?? "";
              const abroad = standGround.startsWith("xw:");
              if (!abroad || soloFlightOf(state)) return null;
              return (
                <>
                  <button
                    type="button"
                    data-testid="planet-fly-home"
                    onClick={() => { sound.click(); onFlyHome?.(); }}
                    className="mt-2 min-h-[44px] w-full rounded-xl border border-emerald-300/50 bg-emerald-400/15 px-3 py-2.5 text-sm font-bold text-emerald-100 hover:bg-emerald-400/25"
                  >
                    🚀 {t("solo.flyHome", "Fly home")}
                  </button>
                  <p className="mt-1 text-[11px] leading-snug text-gray-400">
                    {t("solo.flyHomeSub", "No probe, no questions — the way home is always open.")}
                  </p>
                </>
              );
            })()}
            <button
              type="button"
              onClick={() => { sound.click(); onEnterHome?.(); }}
              className="mt-2 w-full rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-2.5 text-sm font-bold text-amber-100 hover:bg-amber-400/25"
            >
              ⌂ {t("planetsheet.enter", "Enter {world}", { world: planet.name })}
            </button>
          </div>
        ) : (
          <ProbeSection
            planet={planet}
            gate={gateForPlanet}
            now={now}
            state={state}
            homeWorldId={homeWorldId}
            onLaunchProbe={onLaunchProbe}
            onLaunchProbePair={onLaunchProbePair}
            onCollectProbe={onCollectProbe}
            onGoToResearch={onGoToResearch}
            onFlyThere={onFlyThere}
            onFlyToPost={onFlyToPost}
            onRaidReport={onRaidReport}
            onRallyReport={onRallyReport}
            hint={hint}
            setHint={setHint}
          />
        )}
        {hint && (
          <p role="status" className="mt-2 rounded-lg border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-[12px] text-amber-100">
            {hint}
          </p>
        )}
      </div>
      </>
      )}
    </div>
  );
}

/** THE CROSSING, WHILE IT LASTS (owner, Nov 13 2026): honest state
 *  on every sheet — where he is, which leg, how long is left. */
function CrossingLine({ state, now }: { state: GameState; now: number }) {
  const t = useT();
  const rec = soloFlightOf(state);
  if (!rec) return null;
  const leg = soloFlightLeg(rec, now);
  return (
    <p
      data-testid="planet-crossing"
      className="mb-2 rounded-lg border border-sky-300/30 bg-sky-400/10 px-3 py-2 text-[12px] font-semibold text-sky-100"
    >
      🚀 {leg.leg === "out"
        ? t("solo.crossingOut", "Crossing to {world} — out of the atmosphere · {eta} left", { world: rec.toWorldName, eta: fmtEtaMs(leg.msLeft) })
        : t("solo.crossingIn", "Crossing to {world} — coming in · {eta} left", { world: rec.toWorldName, eta: fmtEtaMs(leg.msLeft) })}
    </p>
  );
}

/** PAIRED LAUNCH (BUILDING TIERS §13, Station T5): this world plus a
 *  second, two probes on one tap — the engine flies both or neither.
 *  Renders only at a Tier 5 station; the button is always live and
 *  explains itself in one line (the Button Law). */
function PairLaunch({
  planet,
  state,
  homeWorldId,
  onLaunchProbePair,
  setHint,
}: {
  planet: PlanetDef;
  state: GameState;
  homeWorldId: string;
  onLaunchProbePair?: (serverIdA: string, serverIdB: string) => void;
  setHint: (h: string | null) => void;
}) {
  const t = useT();
  const [other, setOther] = useState("");
  if (!onLaunchProbePair || !probeTierFx(state).paired) return null;
  const targets = buildPlanets(homeWorldId).filter((p) => !p.isHome && p.id !== planet.id);
  const ready = state.worldMap?.probes ?? 0;
  const onPairTap = () => {
    sound.click();
    if (ready < 2) {
      setHint(t("planetsheet.pairNeed", "A paired launch needs 2 probes ready — you hold {n}.", { n: ready }));
      return;
    }
    if (!other) {
      setHint(t("planetsheet.pairHint", "Pick a second world — both probes fly at once."));
      return;
    }
    setHint(null);
    onLaunchProbePair(planet.id, other);
  };
  return (
    <div className="mt-3 rounded-lg border border-cyan-300/25 bg-cyan-400/5 px-3 py-2" data-testid="probe-pair-launch">
      <p className="text-[12px] font-semibold text-cyan-100">🔭🔭 {t("planetsheet.pairTitle", "Paired launch — Station Tier 5")}</p>
      <label className="mt-2 block text-[11px] font-semibold uppercase tracking-wider text-gray-400">
        {t("planetsheet.pairWith", "Second world")}
        <select
          value={other}
          onChange={(e) => setOther(e.target.value)}
          data-testid="probe-pair-target"
          className="mt-1 min-h-[44px] w-full rounded-lg border border-white/15 bg-black/50 px-2 text-sm normal-case tracking-normal text-white"
        >
          <option value="">—</option>
          {targets.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </label>
      <button
        type="button"
        onClick={onPairTap}
        data-testid="probe-pair-button"
        className="mt-2 min-h-[44px] w-full rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-3 py-2.5 text-sm font-bold text-cyan-100 hover:bg-cyan-400/25"
      >
        {t("planetsheet.pairLaunch", "Launch the pair (2 probes)")}
      </button>
    </div>
  );
}

function ProbeSection({
  planet,
  gate,
  now,
  state,
  homeWorldId,
  onLaunchProbe,
  onLaunchProbePair,
  onCollectProbe,
  onGoToResearch,
  onFlyThere,
  onFlyToPost,
  onRaidReport,
  onRallyReport,
  hint,
  setHint,
}: {
  planet: PlanetDef;
  gate: ReturnType<typeof probeGate>;
  now: number;
  state: GameState;
  homeWorldId: string;
  onLaunchProbe?: (serverId: string) => void;
  onLaunchProbePair?: (serverIdA: string, serverIdB: string) => void;
  onCollectProbe?: (probeId: string) => void;
  onGoToResearch?: () => void;
  onFlyThere?: (serverId: string) => void;
  onFlyToPost?: (serverId: string) => void;
  onRaidReport?: (serverId: string) => void;
  onRallyReport?: (serverId: string) => void;
  hint: string | null;
  setHint: (h: string | null) => void;
}) {
  const t = useT();

  if (gate.kind === "home") return null;

  // THE BUTTON IS ALWAYS THERE (owner, Oct 20 2026 — game-wide law):
  // every state of this section renders the Launch button in the same
  // place, so every player learns where probing lives BEFORE they can
  // use it. A gate never removes the button and never disables it —
  // tapping it explains the gate in plain words (and the way forward).
  // Hiding the button until it's usable is hiding the game from the
  // player: "if they can't see the shit they're not going to know where
  // the fuck to go when they do get it researched."
  const report = gate.kind === "launch" ? gate.report : undefined;

  const onLaunchTap = () => {
    sound.click();
    if (gate.kind === "needs-research") {
      const job = state.researchJobs.find(
        (j) => j.techId === SCOUT_TECH_ID && j.status === "researching",
      );
      setHint(
        job
          ? t("planetsheet.researchingHint", "Researching probes — {eta} left.", {
              eta: fmtEtaMs(Math.max(0, job.startedAt + job.durationMs - now)),
            })
          : t("planetsheet.needResearchHint", "Research probes first."),
      );
      return;
    }
    if (gate.kind === "enroute") {
      setHint(
        gate.ready
          ? t(
              "planetsheet.alreadyBackHint",
              "Your probe is already back from {world} — collect its report above, and this button can send another.",
              { world: planet.name },
            )
          : t(
              "planetsheet.alreadyOutHint",
              "A probe is already on its way to {world} — back in {eta}. One at a time per world.",
              { world: planet.name, eta: fmtEtaMs(Math.max(0, gate.probe.returnsAt - now)) },
            ),
      );
      return;
    }
    if (!onLaunchProbe) {
      setHint(t("planetsheet.unwired", "Probe launches aren't wired to this page yet — the Lab card still flies them."));
    } else if (gate.probesReady < 1) {
      setHint(
        t(
          "planetsheet.noProbes",
          "No probes ready — build one at the Scout Probes station on the World page.",
        ),
      );
    } else {
      setHint(null);
      onLaunchProbe(planet.id);
    }
  };

  const launchButton = (
    <button
      type="button"
      onClick={onLaunchTap}
      className={`mt-2 min-h-[44px] w-full rounded-xl border px-3 py-2.5 text-sm font-bold ${
        gate.kind === "needs-research"
          ? "border-white/15 bg-white/5 text-gray-300 hover:bg-white/10"
          : "border-cyan-400/40 bg-cyan-400/15 text-cyan-100 hover:bg-cyan-400/25"
      }`}
    >
      🔭 {report
        ? t("planetsheet.sendAnother", "Launch another scout probe")
        : t("planetsheet.send", "Launch scout probe")}
      {gate.kind === "launch" && gate.probesReady > 0 && (
        <span className="ml-1 text-[11px] font-semibold text-cyan-300">({gate.probesReady} {t("planetsheet.ready", "ready")})</span>
      )}
      {gate.kind === "needs-research" && (
        <span className="ml-1 text-[11px] font-semibold text-gray-400">🔒 {t("planetsheet.lockedTag", "needs research")}</span>
      )}
    </button>
  );

  if (gate.kind === "needs-research") {
    // No paragraph (owner, Oct 20 2026): the button, dimmed but THERE,
    // one line when you tap it, and a Go button that walks you straight
    // to the research. Anything more is a wall players walk away from.
    return (
      <div>
        <p className="text-[12px] font-semibold text-gray-200">🔭 {t("planetsheet.scoutTitle", "Scout this world")}</p>
        {launchButton}
        {onGoToResearch && (
          <button
            type="button"
            onClick={() => { sound.click(); onGoToResearch(); }}
            className="mt-2 min-h-[44px] w-full rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-2.5 text-sm font-bold text-amber-100 hover:bg-amber-400/25"
          >
            {t("planetsheet.goResearch", "Go to probe research →")}
          </button>
        )}
      </div>
    );
  }

  if (gate.kind === "enroute") {
    const msLeft = Math.max(0, gate.probe.returnsAt - now);
    return (
      <div>
        <p className="text-[12px] font-semibold text-gray-200">🔭 {t("planetsheet.scoutTitle", "Scout this world")}</p>
        <div className="mt-1 rounded-lg border border-cyan-300/25 bg-cyan-400/10 px-3 py-2">
          {gate.ready ? (
            <>
              <p className="text-[12px] font-semibold text-emerald-200">
                {t("planetsheet.probeBack", "Your probe is back — its report is ready.")}
              </p>
              <button
                type="button"
                onClick={() => { sound.click(); onCollectProbe?.(gate.probe.id); }}
                className="mt-2 min-h-[44px] w-full rounded-xl border border-emerald-400/40 bg-emerald-400/15 px-3 py-2 text-sm font-bold text-emerald-100 hover:bg-emerald-400/25"
              >
                {t("planetsheet.collect", "Collect scout report")}
              </button>
            </>
          ) : (
            <p className="text-[12px] text-cyan-100">
              {t("planetsheet.enroute", "Probe en route — returns in")}{" "}
              <Bdi dir="ltr"><b>{fmtEtaMs(msLeft)}</b></Bdi>
              {". "}
              {t("planetsheet.enrouteNote", "Watch it cross the system on the map.")}
            </p>
          )}
        </div>
        {launchButton}
      </div>
    );
  }

  // gate.kind === "launch"
  return (
    <div>
      <p className="text-[12px] font-semibold text-gray-200">🔭 {t("planetsheet.scoutTitle", "Scout this world")}</p>
      {report ? (
        <div className="mt-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2">
          <p className="text-[12px] leading-relaxed text-gray-200">
            {t("rviews.reportLine", "{players} players, {colonies} colonies ({abandoned} abandoned)", {
              players: report.playerCount,
              colonies: report.colonyCount,
              abandoned: report.abandonedCount,
            })}
          </p>
          <p className="mt-0.5 text-[10px] text-gray-500">
            {t("planetsheet.reportWhen", "Last probe's word — intel stales, and a probe never says whether loot remains. Odds, not promises.")}
          </p>
        </div>
      ) : (
        <p className="mt-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[12px] leading-relaxed text-gray-400">
          {t(
            "planetsheet.unscouted",
            "Unscouted — no probe has charted this world yet. All anyone knows is what's written above. Launch a probe to learn more.",
          )}
        </p>
      )}
      {/* THE REPORT'S DOORS (owner, Nov 13 2026): the live report
          carries Raid and Rally on its face, preset to this world —
          its Fly door is the FLY THERE section below, same verb.
          The same doors stand on every archived copy (the shelf). */}
      {report && (
        <ReportDoors
          state={state}
          report={report}
          worldName={planet.name}
          includeFly={false}
          onRaidReport={onRaidReport}
          onRallyReport={onRallyReport}
          idPrefix="planet"
        />
      )}
      {launchButton}
      {hint === null && gate.probesReady < 1 && (
        <p className="mt-1 text-[10px] text-gray-500">
          {t("planetsheet.noneReady", "No probes ready — build one at the Scout Probes station on the World page, then launch it from here.")}
        </p>
      )}
      <PairLaunch planet={planet} state={state} homeWorldId={homeWorldId} onLaunchProbePair={onLaunchProbePair} setHint={setHint} />
      {/* SOLO FLIGHT (owner, Nov 13 2026): the probe came back — now
          GO there. The report is the ticket: with one in hand the
          FLY THERE door stands on the sheet, over the sites the
          probe charted (the Tier-1 dust ground leads the list). */}
      {report && !soloFlightOf(state) && (
        <div className="mt-3 border-t border-white/10 pt-3" data-testid="planet-fly-section">
          {(report.sites ?? []).length > 0 && (
            <div className="mb-2">
              <p className="text-[12px] font-semibold text-gray-200">
                🛰 {t("planetsheet.sitesTitle", "Sites a visitor can enter")}
              </p>
              <ul className="mt-1 space-y-0.5" data-testid="planet-charted-sites">
                {(report.sites ?? []).slice(0, 6).map((s) => (
                  <li key={s.zoneId} className="flex items-baseline justify-between gap-2 text-[12px] text-gray-300">
                    <span className="min-w-0 truncate">
                      {t("planetsheet.siteLine", "{name} — Tier {tier}", { name: s.name, tier: s.tier })}
                    </span>
                  </li>
                ))}
              </ul>
              {(report.sites ?? []).length > 6 && (
                <p className="mt-0.5 text-[10px] text-gray-500">
                  {t("planetsheet.moreSites", "…and {n} more in the full report", { n: (report.sites ?? []).length - 6 })}
                </p>
              )}
            </div>
          )}
          <button
            type="button"
            data-testid="planet-fly-there"
            onClick={() => { sound.click(); onFlyThere?.(planet.id); }}
            className="min-h-[44px] w-full rounded-xl border border-emerald-300/50 bg-emerald-400/15 px-3 py-2.5 text-sm font-bold text-emerald-100 hover:bg-emerald-400/25"
          >
            🚀 {t("planetsheet.flyThere", "Fly to {world}", { world: planet.name })}
          </button>
          <p className="mt-1 text-[11px] leading-snug text-gray-400">
            {t("planetsheet.flyThereSub", "Your ship, your crossing — two minutes, and you stand on its arrival ground.")}
          </p>
          {onFlyToPost && stagingPostForWorldArrival(stagingPostStateOf(state), planet.id) && (
            <>
              <button
                type="button"
                data-testid="planet-fly-to-post"
                onClick={() => { sound.click(); onFlyToPost(planet.id); }}
                className="mt-2 min-h-[44px] w-full rounded-xl border border-amber-300/50 bg-amber-400/15 px-3 py-2.5 text-sm font-bold text-amber-100 hover:bg-amber-400/25"
              >
                🚩 {t("planetsheet.flyToPost", "Fly to your staging post on {world}", { world: planet.name })}
              </button>
              <p className="mt-1 text-[11px] leading-snug text-gray-400">
                {t("planetsheet.flyToPostSub", "Your post stands there — its cache, its mark, your ground. The crossing lands you on it.")}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
