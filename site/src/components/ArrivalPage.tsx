// ARRIVAL PAGE — the far world's arrival ground (SOLO FLIGHT,
// owner Nov 13 2026). When a solo crossing lands, the man stands
// HERE: a bare arrival section on a foreign world, his ship beside
// him, the sites his probe charted standing in the bench with
// their bearings, and the FLY HOME door in plain reach — the way
// home is never a puzzle.
//
// The host is SiteGroundPage's pattern, deliberately: a page-top
// header that NAMES the world he stands on (scene-headers law),
// a bench the player opens and closes, GroundView on the ground's
// own Beachhead-shaped record (arrivalBeachheadRecord — bare
// ground, no bunkers: he holds nothing here yet), and the Exit
// Law's discipline — the header's Return asks the ground for its
// door while the hero stands; the page closes when he steps
// through it, or falls and is reported.
import { useEffect, useState } from "react";
import { liveFights } from "../game/nav-badges";
import { rallyBeingCalled, standingRallyCount } from "../game/rallies-window";
import type { GameState, Zone } from "../game/types";
import {
  presenceStandFn,
  waypointsSyncFn,
  vehicleMachinesSyncFn,
  awardPilotXpFn,
  recoveryVerbFn,
  soloFlightFn,
  stagingPostPlantFn,
  stagingPostStockFn,
  stagingPostStrikeFn,
  turretPackDeployGroundFn,
  turretPackDismantleFn,
  turretPackStockFn,
  supplyTurretDryFn,
} from "../game/api";
import { stagingPostStateOf, stagingPostsOnGround } from "../game/staging-post";
import {
  arrivalBeachheadRecord,
  chartedSiteReads,
  homeWaypointRead,
} from "../game/solo-flight";
import { planetDefById } from "../game/system-view";
import { consumeSiteDoor, siteDoorSnapshot, subscribeSiteDoors } from "../game/site-door";
import { zoneDefFor } from "../game/living-sites";
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import { getZone } from "../game/zones";
import { pilotLevelOf } from "../game/pilot-skills";
import { assignedEscortId } from "../game/escort";
import { defenseSystemsLevelOf, turretPackStateOf } from "../game/turret-packs";
import GroundView, { type GroundExitReport } from "./GroundView";
import { shipArtUrl } from "../game/worldmap";
import { landedShipArt } from "../game/ground/buggy-skins";
import SiteGroundPage from "./SiteGroundPage";
import { CrossingStack } from "./TransitLine";
import { requestDoorGuide } from "../game/ground-mode";
import { consumePovEntry, povEntrySnapshot, povOriginFor, startPovSession } from "../game/pov-request";
import { requestCrossingReturn } from "../game/crossing-return";
import { requestRallyBoard } from "../game/rally-entry";
import { sound } from "../game/sound";
import { useT } from "./i18n/I18n";

export default function ArrivalPage({
  state,
  now,
  token,
  worldId,
  onClose,
}: {
  state: GameState;
  now: number;
  token?: string;
  worldId: string;
  onClose: () => void;
}) {
  const t = useT();
  const [benchOpen, setBenchOpen] = useState(true);
  const [onGround, setOnGround] = useState(true);
  const [groundNonce, setGroundNonce] = useState(0);
  const [downReport, setDownReport] = useState<GroundExitReport | null>(null);
  const [siteZone, setSiteZone] = useState<Zone | null>(null);

  const planet = planetDefById(worldId, WORLD_CONFIG_PUBLIC.worldId);
  const worldName = planet?.name ?? worldId;

  // THE SITE DOOR (Nov 14 2026): a GO door raised on a refused
  // entry elsewhere left an intent naming the occupying visit's
  // site on THIS world — the return machinery brought the player
  // to this arrival ground, and the intent opens that site's own
  // ground here, so the door lands him on the visit itself.
  useEffect(() => {
    const open = () => {
      const intent = siteDoorSnapshot();
      if (!intent || intent.worldId !== worldId) return;
      const zone = zoneDefFor(state.siteEcology, intent.zoneId);
      if (zone) {
        consumeSiteDoor(intent.nonce);
        setSiteZone(zone);
      }
    };
    open();
    return subscribeSiteDoors(open);
  }, [worldId, state.siteEcology]);
  const record = arrivalBeachheadRecord(worldId, worldName);
  // THE POV DOOR (Nov 30 2026; game/pov-request.ts): this page may
  // have been opened BY the floating POV button (the shell's router
  // sets the arrival world for an entry naming this ground). Read
  // the pending entry on the first render — before GroundView
  // mounts — and hold its nonce as the intent the view crosses on;
  // the effect below consumes it and starts the session with the
  // origin the router noted, so the exit returns the player to the
  // surface he left and the shell closes this page behind him.
  const [povIntent] = useState<number | null>(() => {
    const req = povEntrySnapshot();
    return req && req.groundId === record.id ? req.nonce : null;
  });
  useEffect(() => {
    if (povIntent === null) return;
    const req = povEntrySnapshot();
    if (req && req.nonce === povIntent) {
      consumePovEntry(req.nonce);
      startPovSession(record.id, req.nonce, povOriginFor(req.nonce));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [povIntent]);
  const sites = chartedSiteReads(state, worldId);
  const helmId = assignedEscortId(state, "helm");

  const flyHome = () => {
    if (!token) return;
    sound.click();
    void soloFlightFn({ data: { token, home: true } }).then(() => onClose());
  };

  // THE STAGING POST (Nov 14 2026): the foothold's doors on foreign
  // ground. The verbs answer in the colony log (the receipt rides
  // the journal); a REFUSAL speaks here at once, in the open — a
  // verb that fails silent is a freeze wearing a button's clothes.
  const [postMsg, setPostMsg] = useState<string | null>(null);
  const postVerb = (p: Promise<{ ok: boolean; error?: string }>) => {
    void p
      .then((r) => {
        if (r && !r.ok) setPostMsg(r.error ?? "The post refused.");
      })
      .catch(() => setPostMsg("The post didn't answer — try again."));
  };
  const groundPosts = stagingPostsOnGround(stagingPostStateOf(state), record.id);
  // GO THERE's arrival half: HIS operations standing on THIS world —
  // the raids fighting/working here and his rallies in the field.
  const fightsHere = (state.worldMap?.raids ?? []).filter(
    (r) => r && r.targetServerId === worldId && (r.status === "deploying" || r.status === "tactical" || r.status === "working"),
  );
  const ralliesHere = Object.values(state.rallies ?? {}).filter(
    (r) => r?.muster?.crossWorld?.worldId === worldId && r.muster.phase === "field" && (r.state === "open" || r.state === "launched"),
  );

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-surf-0 text-gray-200" data-testid="arrival-page">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surf-1 px-2 md:px-3">
        <button
          type="button"
          onClick={() => {
            // NO DEATH-DODGE: while the hero stands on this ground,
            // the tap answers with the way out; the page closes when
            // he steps through the ground's own door.
            if (!requestDoorGuide()) onClose();
          }}
          aria-label={t("arrival.back", "Back")}
          className="flex h-11 min-w-11 flex-none items-center justify-center gap-1.5 rounded-lg px-2 text-text-2 hover:bg-white/10"
          data-testid="arrival-return"
        >
          <span aria-hidden="true">◀</span>
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold leading-tight text-text-1">{worldName}</h1>
          <p className="truncate text-sm leading-tight text-text-3">
            {t("arrival.sub", "Arrival section — you stand on {world}", { world: worldName })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setBenchOpen((o) => !o)}
          className="flex h-11 flex-none items-center rounded-lg px-2 text-sm font-medium text-text-2 hover:bg-white/10"
          data-testid="arrival-bench-toggle"
        >
          {t("site.bench", "The bench")} {benchOpen ? "▾" : "▸"}
        </button>
      </header>

      {/* THE TRANSIT LINE ON THIS GROUND (CV.8, Nov 14 2026): the
          shell's line floats at z-45 and this host stands at z-70
          over it — a man who lands here mid-crossing (his parties
          still flying, or his own FLY HOME just launched) saw
          nothing. The SAME shared stack the shell mounts renders
          here in the page's own frame, under the header: his live
          crossings, the countdown, and the manifest one tap away.
          Its go door closes this page as it routes — the shell's
          route switches tabs underneath, and a sheet opening behind
          a standing host is a stranded door. In-flow and shrink-0:
          it stands in the frame, never over the ground. */}
      <CrossingStack
        state={state}
        idPrefix="arrival-transit"
        rootTestId="arrival-transit-stack"
        rootClassName="flex shrink-0 flex-col items-center gap-1.5 border-b border-line bg-surf-1 px-3 py-1.5"
        cardBelow
        onNavigate={onClose}
      />

      {benchOpen && (
        <div className="max-h-[46%] shrink-0 space-y-3 overflow-y-auto border-b border-line bg-surf-1 px-3 py-3" data-testid="arrival-bench">
          <p className="text-[12px] text-text-2" data-testid="arrival-landed-line">
            {t("arrival.landed", "You stand on {world}. Your ship stands beside you.", { world: worldName })}
          </p>

          {/* THE WAY HOME — probe-free, unconditional (owner
              correction, Nov 13 2026). It stands in the bench AND
              rides the permanent home waypoint in the Nav panel. */}
          <button
            type="button"
            data-testid="arrival-fly-home"
            onClick={flyHome}
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-emerald-300/50 bg-emerald-400/15 px-3 py-2.5 text-sm font-bold text-emerald-100 hover:bg-emerald-400/25"
          >
            🚀 {t("solo.flyHome", "Fly home")}
          </button>

          {/* YOUR FIGHT ON THIS WORLD (owner, Nov 14 2026 — GO
              THERE's arrival half): the man crossed to stand with
              his own operation; the bench names it and the door
              walks him to its command seat, where his orders count.
              A gleaning crew names its party door the same way. */}
          {(fightsHere.length > 0 || ralliesHere.length > 0) && (
            <div data-testid="arrival-fights">
              <h3 className="text-[13px] font-semibold text-text-1">
                ⚔ {t("arrival.fightTitle", "Your fight on this world")}
              </h3>
              <ul className="mt-1 space-y-1">
                {fightsHere.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      data-testid={`arrival-join-fight-${r.id}`}
                      onClick={() => {
                        sound.click();
                        requestCrossingReturn({ kind: "raid", raidId: r.id });
                        onClose();
                      }}
                      className="flex min-h-[40px] w-full items-center justify-center rounded-xl border border-red-300/50 bg-red-400/15 px-3 py-2 text-sm font-bold text-red-100 hover:bg-red-400/25"
                    >
                      {r.status === "working"
                        ? `🧹 ${t("arrival.gleanCrewAt", "Go to your gleaning crew at {target}", { target: r.targetOwnerName ?? worldName })}`
                        : `⚔ ${t("arrival.joinFightAt", "Join the fight at {target}", { target: r.targetOwnerName ?? worldName })}`}
                    </button>
                  </li>
                ))}
                {ralliesHere.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      data-testid={`arrival-join-rally-${r.id}`}
                      onClick={() => {
                        sound.click();
                        requestRallyBoard();
                        onClose();
                      }}
                      className="flex min-h-[40px] w-full items-center justify-center rounded-xl border border-violet-300/50 bg-violet-400/15 px-3 py-2 text-sm font-bold text-violet-100 hover:bg-violet-400/25"
                    >
                      🛡 {t("arrival.rallyHere", "Go to the rally — {name}", { name: r.name })}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* THE CHARTED SITES — the probe's cargo (owner addition,
              Nov 13 2026): name, tier, bearing and distance from
              this arrival section, and the door into each. Tier 1
              leads — the relic-dust ground is why a man flies. */}
          <div>
            <h3 className="text-[13px] font-semibold text-text-1">
              🛰 {t("arrival.sitesTitle", "Charted sites — from your probe")}
            </h3>
            {sites.length > 0 ? (
              <ul className="mt-1 space-y-1" data-testid="arrival-site-list">
                {sites.map((s) => (
                  <li
                    key={s.zoneId}
                    className="flex items-center gap-2 rounded-lg border border-line bg-surf-0 px-2 py-1.5"
                    data-testid={`arrival-site-${s.zoneId}`}
                  >
                    <span className="min-w-0 flex-1 truncate text-[12px] text-text-2">
                      {s.name}{" "}
                      <span className="whitespace-nowrap text-text-3">
                        {t("arrival.siteRead", "T{tier} · {dist} m · {bearing}°", {
                          tier: s.tier,
                          dist: s.distM.toLocaleString(),
                          bearing: s.bearingDeg,
                        })}
                      </span>
                    </span>
                    <button
                      type="button"
                      data-testid={`arrival-enter-${s.zoneId}`}
                      onClick={() => { sound.click(); setSiteZone(getZone(s.zoneId)); }}
                      className="flex min-h-[44px] flex-none items-center rounded-lg border border-orange-300/40 bg-orange-900/50 px-3 text-[12px] font-semibold text-orange-50"
                    >
                      {t("arrival.enter", "Enter")}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[12px] text-text-3">
                {t("arrival.noSites", "Your probe charted no sites here — unworked country.")}
              </p>
            )}
          </div>
        </div>
      )}

      {postMsg && (
        <div
          className="flex shrink-0 items-center gap-2 border-b border-red-300/30 bg-red-950/70 px-3 py-2 text-[13px] font-medium text-red-100"
          data-testid="arrival-post-msg"
          role="alert"
        >
          <span className="min-w-0 flex-1 whitespace-pre-line">{postMsg}</span>
          <button
            type="button"
            aria-label={t("sheet.close", "Close")}
            onClick={() => setPostMsg(null)}
            className="flex h-9 w-9 flex-none items-center justify-center rounded-lg border border-white/25 text-white"
          >
            ✕
          </button>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        {onGround ? (
          <GroundView
            key={groundNonce}
            battlesLive={liveFights(state)}
            ralliesLive={standingRallyCount(state)}
            rallyCalling={rallyBeingCalled(state, Date.now())}
            beachhead={record}
            povIntent={povIntent}
            viewerColonyId={state.gameId ?? ""}
            heroId={helmId}
            homeSupplies={state.resources.supplies}
            homeGas={state.resources.gas}
            machineRace={state.race ?? null}
            packState={turretPackStateOf(state)}
            defenseLevel={defenseSystemsLevelOf(state)}
            freePlacement
            freeSpotId={record.id}
            onDeployPackAt={(kind, x, z) => {
              if (!token) return;
              postVerb(turretPackDeployGroundFn({ data: { token, kind, groundId: record.id, x, z } }));
            }}
            onDismantlePack={(turretId) => {
              if (!token) return;
              postVerb(turretPackDismantleFn({ data: { token, turretId } }));
            }}
            stagingPosts={groundPosts}
            onPlantStagingPost={(x, z) => {
              if (!token) return;
              postVerb(stagingPostPlantFn({ data: { token, groundId: record.id, x, z } }));
            }}
            onStockStagingPost={(postId, amount) => {
              if (!token) return;
              postVerb(stagingPostStockFn({ data: { token, postId, amount } }));
            }}
            onStrikeStagingPost={(postId) => {
              if (!token) return;
              postVerb(stagingPostStrikeFn({ data: { token, postId } }));
            }}
            onStockSupplyTurret={(turretId, amount) => {
              if (!token) return;
              postVerb(turretPackStockFn({ data: { token, turretId, amount } }));
            }}
            onSupplyFeedDry={(turretId) => {
              if (!token) return;
              supplyTurretDryFn({ data: { token, turretId } }).catch(() => {});
            }}
            onPresenceStand={(stand) => {
              if (!token) return;
              presenceStandFn({ data: { token, stand } }).catch(() => {});
            }}
            waypoints={state.waypoints?.[record.id] ?? null}
            onWaypoints={(book) => {
              if (!token) return;
              waypointsSyncFn({ data: { token, groundId: record.id, book } }).catch(() => {});
            }}
            homeWaypoint={homeWaypointRead(state, record.id)}
            onFlyHome={flyHome}
            resumePose={
              state.presence?.stand && state.presence.stand.groundId === record.id
                ? { x: state.presence.stand.x, z: state.presence.stand.z, yaw: state.presence.stand.yaw, pitch: 0 }
                : null
            }
            enableVehicles
            vehicleFits={state}
            modifierParts={state.modifiers?.parts}
            vehicleMachines={state.vehicleMachines ?? null}
            buggyAboardShip={state.recovery?.buggyAboardShip != null}
            onRecoveryVerb={async (verb) => {
              if (!token) return null;
              try {
                const r = await recoveryVerbFn({ data: { token, verb } });
                return { ok: !!r?.ok, error: r?.error };
              } catch {
                return null;
              }
            }}
            onVehicleMachines={(machines) => {
              if (!token) return;
              vehicleMachinesSyncFn({ data: { token, machines } }).catch(() => {});
            }}
            onPilotXp={(heroId, awards, downs) => {
              if (!token) return;
              awardPilotXpFn({ data: { token, heroId, awards, ...(downs && downs.length ? { downs } : {}) } }).catch(() => {});
            }}
            pilotLevel={pilotLevelOf(state, helmId ?? "")}
            hasShip={!!state.vehicleMachines?.ship}
            shipArt={(() => {
              // THE SHIP SHE CROSSED IN (ship-straight, Nov 14
              // 2026): the same read HomeGroundPage makes — until
              // today this host passed no art at all, so the ship
              // that carried him stood invisible on foreign ground
              // while her machine record stood in the save.
              const s = state.worldMap?.shipyard?.ships[0];
              const race = state.race;
              if (!s || !race) return null;
              return landedShipArt(s.class, race) ?? shipArtUrl(race, s.class);
            })()}
            shipClass={state.worldMap?.shipyard?.ships[0]?.class}
            onExit={(report) => {
              setOnGround(false);
              if (report?.kind === "down") {
                setDownReport(report);
                if (token && report.fall) {
                  recoveryVerbFn({ data: { token, verb: "fell", groundId: record.id, x: report.fall.x, z: report.fall.z } }).catch(() => {});
                }
              } else {
                onClose();
              }
            }}
          />
        ) : null}
      </div>

      {/* THE DOWN-REPORT — the site host's proven placement. */}
      {!onGround && downReport?.kind === "down" && (
        <div
          data-testid="arrival-down-report"
          className="absolute left-1/2 top-[68px] z-40 w-[min(92vw,380px)] -translate-x-1/2 rounded-xl border border-red-300/50 bg-[#170b0b]/92 p-4 shadow-2xl backdrop-blur-sm"
        >
          <div className="text-base font-bold text-red-100">
            {t("ground.report.downTitle", "Your hero is down")}
          </div>
          <p className="mt-1 text-sm leading-snug text-white/85">
            {t(
              "ground.report.downLine",
              "He fell on the ground where he stood. Extraction is rolling — his own heroes go for him, and his machine comes home with him. His cargo lies where he fell, in the open. You are at the Helm; the fight he was in is over. For now: drop back in.",
            )}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              data-testid="arrival-drop-back-in"
              onClick={() => {
                sound.click();
                setDownReport(null);
                setOnGround(true);
                setGroundNonce((n) => n + 1);
              }}
              className="flex min-h-[48px] flex-1 items-center justify-center rounded-lg border border-amber-300/40 bg-black/70 px-3 text-sm font-bold text-amber-100"
            >
              {t("ground.report.dropIn", "Drop back in")}
            </button>
            <button
              type="button"
              data-testid="arrival-down-dismiss"
              aria-label={t("sheet.close", "Close")}
              onClick={() => { sound.click(); setDownReport(null); onClose(); }}
              className="flex min-h-[48px] w-[48px] items-center justify-center rounded-lg border border-white/25 bg-black/65 text-white"
            >
              ✕
            </button>
          </div>
        </div>
      )}
      <div aria-hidden="true" className="shrink-0" style={{ height: "calc(var(--spacing-nav) + env(safe-area-inset-bottom))" }} />

      {/* A CHARTED SITE, ENTERED — the site ground's own host (the
          same page the Circuit opens at home). Closing it returns
          here, to the arrival ground he still stands on. */}
      {siteZone && (
        /* Keyed by zone, CircuitPage's rule (THE SITE DOOR,
           Nov 14 2026): a site-door intent (or a bench chart tap)
           can swap the zone under a mounted page — the new site's
           page must be born fresh, never wearing the old refusal. */
        <SiteGroundPage key={siteZone.id} state={state} now={now} token={token} zone={siteZone} worldId={worldId} onClose={() => setSiteZone(null)} />
      )}
    </div>
  );
}
