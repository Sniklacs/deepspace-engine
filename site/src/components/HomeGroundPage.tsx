// ============================================================================
// HOME GROUND PAGE — the Cradle's own section, stood on (owner Nov 3 2026).
//
// The home colony's land on its own full-screen stage, the BeachheadPage
// pattern: slim chrome with an always-on ◀ Return (EXIT LAW), a
// SceneHeader (colony name · cradle tier · live UTC clock — nobody is
// ever confused about where they're standing), and the EXISTING
// GroundView rendering the home section record (GameState.homeGround,
// game/home-ground.ts). No second ground engine: the same raycaster,
// the same command-center door — and since the NO DEATH-DODGE ruling
// (owner, Nov 6 2026) the door is the ONLY way off: the page's Return
// is always on screen, but while the hero stands on the ground it
// ANSWERS with the way home (the ground lights the door's beacon)
// instead of closing; it closes the page only once he is off the
// ground — stepped through the door, or fallen and reported.
//
// TURRETS: packs deploy from the ground chair through the same verb the
// beachhead uses (turretPackDeployFn) — the server resolves the home
// record beside the war list and computes the held verdict from its
// real controller. Dismantle = pack back rides GroundView's build
// panel (the standing-guns list) through the record-only
// turretPackDismantleFn: the home ground has no wide view to own the
// turret card, so the ground chair itself carries both doors here.
// ============================================================================
import { useEffect, useRef, useState } from "react";
import { liveFights } from "../game/nav-badges";
import { rallyBeingCalled, standingRallyCount } from "../game/rallies-window";
import type { GameState } from "../game/types";
import type { GameResult } from "../game/api";
import { awardPilotXpFn, beltLedgerFn, groundColoniesFn, presenceStandFn, recoveryVerbFn, stagingPostPlantFn, stagingPostStockFn, stagingPostStrikeFn, supplyTurretDryFn, turretPackDeployFn, turretPackDismantleFn, turretPackStockFn, vehicleMachinesSyncFn, waypointsSyncFn } from "../game/api";
import { homeSectionOf } from "../game/hive-relocation";
import { relationToward } from "../game/diplomacy";
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import type { GroundColonyRead } from "../game/ground/planet-stitch";
import { stagingPostStateOf, stagingPostsOnGround } from "../game/staging-post";
import { equippedCosmeticArt } from "../game/cosmetic-art";
import type { BeltLedgerRead } from "../game/belt-ledger";
import type { SpaceRock } from "../game/space-belts";
import RockGroundPage from "./RockGroundPage";
import type { VehicleMachinesState } from "../game/vehicle-persistence";
import { cradleTier } from "../game/engine";
import { assignedEscortId } from "../game/escort";
import { homeGroundOf } from "../game/home-ground";
import { homeWaypointRead } from "../game/solo-flight";
import { musterCheckInFor } from "../game/war/rally-muster";
import { defenseSystemsLevelOf, turretPackStateOf } from "../game/turret-packs";
import { pilotLevelOf } from "../game/pilot-skills";
import { shipArtUrl, shipName } from "../game/worldmap";
import { gravimetricLevel, orbitalLevel } from "../game/research";
import { mechLevelOf } from "../game/mech-skills";
import { normToMeters } from "../game/ground/ground-model";
import { landedShipArt } from "../game/ground/buggy-skins";
import { sound } from "../game/sound";
import { requestDoorGuide } from "../game/ground-mode";
import GroundView, { createGroundSession, type GroundExitReport, type GroundSession } from "./GroundView";
import { SceneHeader } from "./SceneHeader";
import { useT } from "./i18n/I18n";

type Act = (fn: () => Promise<GameResult>, label: string) => void;

export default function HomeGroundPage({
  state,
  token,
  onAction,
  onClose,
  boardIntent,
  onBoardIntentSettled,
  povIntent,
}: {
  state: GameState;
  token?: string;
  onAction?: Act;
  /** ◀ Return — back to the Cradle scene. */
  onClose: () => void;
  /** THE MACHINE DOOR (boarding fix, Nov 23 2026): a cockpit's
   *  GET IN named this machine on the home ground — rides into
   *  GroundView, which stands the player at her side and mounts. */
  boardIntent?: "buggy" | "ship" | null;
  onBoardIntentSettled?: () => void;
  /** THE POV DOOR (Nov 30 2026; game/pov-request.ts): the floating
   *  POV button named this ground — rides into GroundView, which
   *  crosses into the survey stand through the command door. The
   *  value is the entry's nonce, so a remount never replays it. */
  povIntent?: number | null;
}) {
  const t = useT();
  const hg = homeGroundOf(state);
  const viewerColonyId = state.gameId ?? "";
  // The ground fight's continuity, held by this page the way the wide
  // view holds it on the beachhead: stepping out and back in resumes
  // the same stand. Keyed on the ground's id so a different record
  // never inherits a stranger's pose.
  const sessionRef = useRef<{ key: string; session: GroundSession } | null>(null);
  if (hg && (!sessionRef.current || sessionRef.current.key !== hg.id)) {
    sessionRef.current = { key: hg.id, session: createGroundSession() };
  }
  const [onGround, setOnGround] = useState(true);
  const [downReport, setDownReport] = useState<GroundExitReport | null>(null);
  // SPACE FOLLOW-ONS (Nov 9 2026): the rock the belt stand landed
  // on (its own ground scene stands over this page), and the
  // persisted belt ledger the stand reads — claims and worked
  // lives are world truth now, fetched on entry and on return.
  const [victorRock, setVictorRock] = useState<SpaceRock | null>(null);
  const [beltRead, setBeltRead] = useState<BeltLedgerRead | null>(null);
  const fetchBeltRead = () => {
    if (!token) return;
    void beltLedgerFn({ data: { token } })
      .then((res) => {
        const r = res as { ok?: boolean; value?: BeltLedgerRead };
        if (r.ok && r.value) setBeltRead(r.value);
      })
      .catch(() => {});
  };
  useEffect(fetchBeltRead, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  // THE PLANET STITCH (Nov 20 2026): the world's colonies, read on
  // entry so the home ground can stand them on their sections
  // (game/ground/planet-stitch.ts). Fire-and-forget like the belt
  // read above: a failed fetch leaves the ground exactly as it was
  // before the stitch — the stitch is an addition, never a gate.
  const [groundColonies, setGroundColonies] = useState<GroundColonyRead[] | null>(null);
  useEffect(() => {
    if (!token) return;
    let live = true;
    void groundColoniesFn({ data: { token } })
      .then((res) => {
        const r = res as { ok?: boolean; value?: { colonies?: GroundColonyRead[] } };
        if (live && r.ok && r.value?.colonies) setGroundColonies(r.value.colonies);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [token]);
  // VEHICLE PERSISTENCE: the freshest machine record the ground view
  // has reported this page-lifetime. The colony state prop only
  // catches up on the next server action, so an exit → drop-back-in
  // inside that gap would remount the ground on a stale record and
  // re-park the machines at the door; the view's own last word wins
  // here. (A record from another colony can never restore: the
  // ground-id match in vehicle-persistence refuses it.)
  const machinesRef = useRef<VehicleMachinesState | null>(null);
  // THE SETTLE'S WINDOW (pilot-recovery, Nov 21 2026): a recovery
  // transit settles in the record — the carrier lands beside the
  // buggy she was called to — but the merge below lets the ref win
  // position wholesale, so the landing never reached the standing
  // view and the called ship "never came" (proven at 666 m of
  // separation in the deep-field drive; at park distances the read
  // had been too small to convict). The settle's signature is
  // visible right here: a transit standing in one state snapshot
  // and gone in the next means a verb just wrote the landing into
  // THIS state. For a short window after that edge, the state's
  // record wins whole — stand and tanks — long enough for the
  // view to adopt the landing and flush it back as its own word,
  // after which the ref rules again as always.
  const transitWasRef = useRef(false);
  const settleUntilRef = useRef<{ ship: number; buggy: number }>({ ship: 0, buggy: 0 });
  const transitStanding = state.recovery?.transit != null;
  if (transitWasRef.current && !transitStanding) {
    const until = Date.now() + 15000;
    settleUntilRef.current = { ship: until, buggy: until };
  }
  transitWasRef.current = transitStanding;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-surf-0 text-gray-200"
      data-testid="home-ground-page"
    >
      {/* slim stage chrome — 56px, always on screen (Exit Law) */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surf-1 px-2 md:px-3">
        <button
          type="button"
          onClick={() => {
            sound.click();
            // NO DEATH-DODGE (Nov 6 2026): while the hero stands on
            // the ground, this Return asks the ground for the way
            // home and the ground ANSWERS — the page stays. Once he
            // is off the ground the ask falls through and the stage
            // door closes as it always did.
            if (!requestDoorGuide()) onClose();
          }}
          aria-label={t("auth.returnToCradle", "Return to the Cradle")}
          title={t("auth.returnToCradle", "Return to the Cradle")}
          className="flex h-11 min-w-11 flex-none items-center justify-center gap-1.5 rounded-lg px-2 text-text-2 hover:bg-white/10"
        >
          <span aria-hidden="true">◀</span>
          <span className="hidden text-sm font-medium md:inline">
            {t("beachhead.returnToCradleShort", "Return to Cradle")}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <SceneHeader
            name={state.playerName ?? "Commander"}
            tier={`T${cradleTier(state)}`}
            sub={t("homeground.sub", "Home Ground — your section, the Cradle's own land")}
          />
        </div>
      </header>

      <div className="relative flex-1">
        {!hg ? (
          <div className="flex h-full items-center justify-center px-6">
            <p className="max-w-md text-center text-sm text-text-3">
              {t(
                "homeground.surveying",
                "Your home ground is being surveyed — the section is staked on your colony's next tick. Step back in a moment.",
              )}
            </p>
          </div>
        ) : onGround ? (
          <div className="absolute inset-0">
            <GroundView
              battlesLive={liveFights(state)}
              ralliesLive={standingRallyCount(state)}
              rallyCalling={rallyBeingCalled(state, Date.now())}
              beachhead={hg}
              viewerColonyId={viewerColonyId}
              holderRelationOf={(owner) => {
                // DIPLOMACY (Nov 9 2026): the stance book paints foreign
                // holders on the ground + the radar disc (THE COLOR LAW)
                // — the home ground reads it like the beachhead does.
                const rel = relationToward(state, WORLD_CONFIG_PUBLIC.worldId, owner.colonyId);
                return rel === "mine" ? undefined : rel;
              }}
              planetStitch={
                groundColonies
                  ? { anchorSection: homeSectionOf(state), colonies: groundColonies, worldId: hg.worldId }
                  : undefined
              }
              session={sessionRef.current?.session}
              heroId={assignedEscortId(state, "helm")}
              homeSupplies={state.resources.supplies}
            machineRace={state.race ?? null}
              homeGas={state.resources.gas}
              packState={turretPackStateOf(state)}
              defenseLevel={defenseSystemsLevelOf(state)}
              onDeployPack={(kind, bunkerId) => {
                if (!token || !onAction) return;
                onAction(
                  () => turretPackDeployFn({ data: { token, kind, beachheadId: hg.id, bunkerId, chair: "ground" } }),
                  t("ground.build.deploy", "Deploy the pack here"),
                );
              }}
              onDismantlePack={(turretId) => {
                if (!token || !onAction) return;
                onAction(
                  () => turretPackDismantleFn({ data: { token, turretId } }),
                  t("defense.takeOff", "Take off — pack back"),
                );
              }}
              bannerArt={equippedCosmeticArt(state.entitlements, "banner")}
              trimId={state.entitlements.equips.vehicleTrim ?? null}
              homeBanner
              stagingPosts={stagingPostsOnGround(stagingPostStateOf(state), hg.id)}
              onPlantStagingPost={(x, z) => {
                if (!token || !onAction) return;
                onAction(
                  () => stagingPostPlantFn({ data: { token, groundId: hg.id, x, z } }),
                  t("staging.plant", "Plant the staging post here"),
                );
              }}
              onStockStagingPost={(postId, amount) => {
                if (!token || !onAction) return;
                onAction(
                  () => stagingPostStockFn({ data: { token, postId, amount } }),
                  t("staging.stock", "Haul in {n}", { n: amount }),
                );
              }}
              onStrikeStagingPost={(postId) => {
                if (!token || !onAction) return;
                onAction(
                  () => stagingPostStrikeFn({ data: { token, postId } }),
                  t("staging.strike", "Strike the post — its store comes home"),
                );
              }}
              onStockSupplyTurret={(turretId, amount) => {
                if (!token || !onAction) return;
                onAction(
                  () => turretPackStockFn({ data: { token, turretId, amount } }),
                  t("supplyfeed.stock", "Haul in {n}", { n: amount }),
                );
              }}
              onSupplyFeedDry={(turretId) => {
                if (!token) return;
                supplyTurretDryFn({ data: { token, turretId } }).catch(() => {});
              }}
              onPresenceStand={(stand) => {
                // PRESENCE (Nov 9 2026): the stand's heartbeat home —
                // fire and forget, like the machines sync beside it.
                if (!token) return;
                presenceStandFn({ data: { token, stand } }).catch(() => {});
              }}
              waypoints={state.waypoints?.[hg.id] ?? null}
              homeWaypoint={homeWaypointRead(state, hg.id)}
              onWaypoints={(book) => {
                // WAYPOINTS (Nov 9 2026): the book's way home —
                // fire and forget, like the stand beside it.
                if (!token) return;
                waypointsSyncFn({ data: { token, groundId: hg.id, book } }).catch(() => {});
              }}
              resumePose={
                state.presence?.stand && state.presence.stand.groundId === hg.id
                  ? { x: state.presence.stand.x, z: state.presence.stand.z, yaw: state.presence.stand.yaw, pitch: 0 }
                  : null
              }
              boardIntent={boardIntent ?? null}
              onBoardIntentSettled={onBoardIntentSettled}
              povIntent={povIntent ?? null}
              enableVehicles
              vehicleFits={state}
            modifierParts={state.modifiers?.parts}
              vehicleMachines={(() => {
                // THE MERGE (buggy-load, Nov 14 2026): the view's own
                // last word wins for any machine it HOLDS (freshest
                // positions — the ref's founding purpose above). But
                // where the ref holds NO machine, the colony state's
                // record speaks: presence transitions are server-verb
                // events (a buggy loaded aboard, an unload setting
                // her down) that land in state while this page's ref
                // still carries the older "none here" — reading the
                // ref alone shadowed them for the page's whole
                // lifetime and the unloaded buggy never appeared.
                const ref = machinesRef.current;
                const st = state.vehicleMachines ?? null;
                if (!ref) return st;
                if (!st) return ref;
                // TANKS FROM THE STATE AT REST (pilot-recovery,
                // Nov 21 2026): the ref wins for where a machine
                // stands (the view drives her), but a server verb —
                // a refuel from a window — lands in the state while
                // the view's tanks stand stale, and the whole-record
                // win shadowed it: the seat refuel that never reached
                // the take-off gate. When a machine stands at the
                // SAME spot in both records she has not moved since
                // the ref's word, so any tank difference is a verb's
                // work and the state's tanks are the truth. A machine
                // that moved keeps the ref's tanks whole: her burn
                // is the view's own business, flushed home on her
                // heartbeat, and the record catches up at her rest.
                const mergeMachine = <T extends { x: number; z: number; power?: import("../game/vehicle-power").MachinePower }>(r: T | null | undefined, s: T | null | undefined, kind: "ship" | "buggy"): T | null => {
                  if (!r) return s ?? null;
                  if (!s) return r;
                  // A settle just landed in this state (the window
                  // above): its record is the truth, stand and all.
                  if (Date.now() < settleUntilRef.current[kind]) return s;
                  const sameSpot = Math.abs(r.x - s.x) < 0.001 && Math.abs(r.z - s.z) < 0.001;
                  return sameSpot && s.power ? { ...r, power: s.power } : r;
                };
                return { buggy: mergeMachine(ref.buggy, st.buggy, "buggy"), ship: mergeMachine(ref.ship, st.ship, "ship") };
              })()}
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
                machinesRef.current = machines;
                // THE MACHINE HEARTBEAT (Nov 6 2026): a position
                // record, not an action — it deliberately does NOT
                // ride onAction (no click, no busy gate, no toast,
                // and a dropped beat is retried by the view's next
                // sync while the scene stands). Fire and forget.
                if (!token) return;
                vehicleMachinesSyncFn({ data: { token, machines } }).catch(() => {});
              }}
              onPilotXp={(heroId, awards, downs) => {
                // THE PILOT-XP HEARTBEAT (Nov 6 2026): the view's
                // settled flight deeds, home beside the machines
                // sync — deliberately NOT through onAction (no busy
                // gate, no toast; the server gate pays only the
                // seated pilot, and the standing reads fresh on the
                // next state the shell takes). Fire and forget.
                // DOWN ACCRUAL rides along (Nov 9 2026): the judged
                // falls the view witnessed travel in the same beat,
                // under the same fire-and-forget discipline.
                if (!token) return;
                awardPilotXpFn({ data: { token, heroId, awards, ...(downs && downs.length ? { downs } : {}) } }).catch(() => {});
              }}
              pilotLevel={pilotLevelOf(state, assignedEscortId(state, "helm") ?? "")}
              hasShip={(state.worldMap?.shipyard?.ships.length ?? 0) > 0}
              shipArt={(() => {
                const s = state.worldMap?.shipyard?.ships[0];
                const race = state.race;
                if (!s || !race) return null;
                // The GROUND wears the keyed elevation when the class
                // has one; the card art is the fallback (buggy-skins).
                return landedShipArt(s.class, race) ?? shipArtUrl(race, s.class);
              })()}
              shipLabel={(() => {
                const s = state.worldMap?.shipyard?.ships[0];
                const race = state.race;
                return s && race ? shipName(race, s.class) : undefined;
              })()}
              shipClass={state.worldMap?.shipyard?.ships[0]?.class}
              orbitalLvl={orbitalLevel(state.techsResearched ?? [])}
              gravimetricLvl={gravimetricLevel(state.techsResearched ?? [])}
              scanEngineerLvl={mechLevelOf(state, state.vehicleFits?.ship?.engineerId ?? "")}
              beltToken={token}
              rallyCheckIn={musterCheckInFor(state, hg.id, Date.now())}
              beltLedger={beltRead}
              onLandVictorRock={(rock) => setVictorRock(rock)}
              onVehicleDeployPack={(kind, x, z) => {
                if (!token || !onAction) return;
                // The buggy drops the pack where it stands; on the
                // home ground the stands are the plots — the nearest
                // plot takes it (free-placement grounds take the
                // exact wheels; the deploy verb is the same one).
                let best: string | null = null;
                let bd = Infinity;
                for (const b of hg.bunkers) {
                  const p = normToMeters(b.x, b.y);
                  const d = Math.hypot(p.x - x, p.z - z);
                  if (d < bd) {
                    bd = d;
                    best = b.id;
                  }
                }
                if (!best) return;
                const bunkerId = best;
                onAction(
                  () => turretPackDeployFn({ data: { token, kind, beachheadId: hg.id, bunkerId, chair: "ground" } }),
                  t("ground.build.deploy", "Deploy the pack here"),
                );
              }}
              onExit={(report) => {
                setOnGround(false);
                if (report?.kind === "down") {
                  setDownReport(report);
                  // RECOVERY (Nov 9 2026): the fall is reported the
                  // moment it lands — extraction dispatches and the
                  // spill hits the ground server-side (game/
                  // recovery.ts), judged from the fight's own fall
                  // record. Fire and forget, like the stand beside
                  // it: the down-report panel is the player's door,
                  // and the judge is idempotent while one extraction
                  // stands, so a dropped beat never double-spills.
                  if (token && report.fall) {
                    recoveryVerbFn({ data: { token, verb: "fell", groundId: hg.id, x: report.fall.x, z: report.fall.z } }).catch(() => {});
                  }
                } else {
                  onClose();
                }
              }}
            />
          </div>
        ) : null}

        {/* THE DOWN-REPORT — the Cradle receives the commander the ground
            ejected. Same panel, same keys as the beachhead's: drop back
            in, or close it home. Both doors ≥44px (EXIT LAW). */}
        {hg && !onGround && downReport?.kind === "down" && (
          <div
            data-testid="home-ground-down-report"
            className="absolute left-1/2 top-3 z-40 w-[min(92vw,380px)] -translate-x-1/2 rounded-xl border border-red-300/50 bg-[#170b0b]/92 p-4 shadow-2xl backdrop-blur-sm"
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
                data-testid="home-ground-drop-back-in"
                onClick={() => {
                  sound.click();
                  setDownReport(null);
                  setOnGround(true);
                }}
                className="flex min-h-[48px] flex-1 items-center justify-center rounded-lg border border-amber-300/40 bg-black/70 px-3 text-sm font-bold text-amber-100"
              >
                {t("ground.report.dropIn", "Drop back in")}
              </button>
              <button
                type="button"
                data-testid="home-ground-down-dismiss"
                aria-label={t("sheet.close", "Close")}
                onClick={() => {
                  sound.click();
                  setDownReport(null);
                  onClose();
                }}
                className="flex min-h-[48px] w-[48px] items-center justify-center rounded-lg border border-white/25 bg-black/65 text-white"
              >
                ✕
              </button>
            </div>
          </div>
        )}
      </div>

      {/* THE ROCK'S OWN GROUND — the belt stand's LAND door opens
          it over this page (the Circuit → SiteGroundPage shape);
          closing it returns to the belt stand exactly as left, with
          the ledger re-read (the claim may have moved). */}
      {victorRock && (
        <RockGroundPage
          state={state}
          token={token}
          rock={victorRock}
          shipClass={state.worldMap?.shipyard?.ships[0]?.class ?? "scout"}
          onClose={() => {
            setVictorRock(null);
            fetchBeltRead();
          }}
        />
      )}
    </div>
  );
}
