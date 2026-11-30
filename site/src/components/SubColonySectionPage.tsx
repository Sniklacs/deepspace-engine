// SUB COLONY SECTION PAGE — the place itself (owner, Nov 4 2026).
//
// A sub colony is not a row in a panel: it is GROUND. This page is
// its door — the CradleSubColonies list and the world map open it,
// the commander stands on the section (GroundView on the colony's
// own Beachhead-shaped record), plants packs on open terrain, works
// standing guns in person, and reads the place's books: THE KITTY
// (balance + itemized ledger), the guns' Fed/Silent plan, and the
// garrison's stands with the draw-out verb.
//
// EXIT LAW: the header's Return is a visible ≥44px exit back to the
// Cradle, always on screen. NO DEATH-DODGE (owner, Nov 6 2026): the
// hero stands on this ground the whole time the page is open, so the
// Return does not close the page while he stands — it asks the
// ground for the way home and the ground answers (the door's beacon
// lights); the page closes only once he has stepped through the
// command center's door, or fallen and been reported.
//
// THE DOWN-REPORT (Nov 7 2026): a fall on this ground used to close
// the page silently — onExit discarded the Fall's {kind:"down"}
// payload, so the hero got no report and no drop-back-in door where
// the other two hosts stand one (drive-convicted; field log
// 2026-11-07 ~03:55 EST). The page now holds the report the way
// HomeGroundPage does: the Fall stands the same panel (drop back in
// / dismiss home); a plain step through the door still closes the
// page exactly as before. The one piece of the home pattern this
// host does not carry is the ground session — GroundView runs
// sessionless here, before and after: the Fall wipes the session by
// doctrine, so drop-back-in starts at the door on a fresh field
// either way, and a step closes the page outright, so no continuity
// is lost. And the panel anchors to the page's top, not the ground
// slot — the bench pushes the slot into the shell's FAB band and a
// ground-anchored dismiss landed under the comms FAB (see the
// panel's own note below).
import { useState } from "react";
import { liveFights } from "../game/nav-badges";
import { rallyBeingCalled, standingRallyCount } from "../game/rallies-window";
import type { GameState } from "../game/types";
import type { GameResult } from "../game/api";
import { presenceStandFn, recoveryVerbFn, subColonyTurretDeployFn, subColonyDrawOutFn, shipSubColonySuppliesFn, turretPackDismantleFn, waypointsSyncFn } from "../game/api";
import { ensureWorldMap, type KnownColony } from "../game/worldmap";
import { kittyBalance } from "../game/subcolony-kitty";
import {
  SUBCOLONY_TURRET_CAP,
  subColonyDefensivePositions,
  subColonyFeedPlan,
  subColonyGarrisonStands,
  subColonySectionId,
  subColonySpotId,
} from "../game/subcolony-defense";
import { subColonyFeedOutlook, subColonyTroopCount, SUBCOLONY_UPKEEP_PER_DAY } from "../game/subcolonies";
import {
  defenseSystemsLevelOf,
  packInventory,
  turretPackSpec,
  turretPackStateOf,
} from "../game/turret-packs";
import { placeTurretCapForLevel } from "../game/defense-systems";
import { equippedCosmeticArt } from "../game/cosmetic-art";
import { TROOP_TYPES, type TroopType } from "../game/war/troops";
import GroundView, { type GroundExitReport } from "./GroundView";
import { requestDoorGuide } from "../game/ground-mode";
import { sound } from "../game/sound";
import { ActionButton } from "./ui/ActionButton";
import { Bdi } from "./ui/Bdi";
import { useT } from "./i18n/I18n";

type Act = (fn: () => Promise<GameResult>, label: string) => void;

function fmtTime(at: number): string {
  return new Date(at).toISOString().slice(5, 16).replace("T", " ");
}

export default function SubColonySectionPage({
  state,
  now,
  token,
  subKey,
  onAction,
  onClose,
  povIntent,
}: {
  state: GameState;
  now: number;
  token?: string;
  subKey: string;
  onAction: Act;
  onClose: () => void;
  /** THE POV DOOR (Nov 30 2026; game/pov-request.ts): the floating
   *  POV button named this section's ground — rides into
   *  GroundView, which crosses into the survey stand through the
   *  command door. */
  povIntent?: number | null;
}) {
  const t = useT();
  const [benchOpen, setBenchOpen] = useState(true);
  // The ground's standing, held the HomeGroundPage way: the ground
  // stands until it hands the commander back — a step through the
  // door closes the page; THE FALL stands the down-report instead.
  const [onGround, setOnGround] = useState(true);
  const [downReport, setDownReport] = useState<GroundExitReport | null>(null);
  const [plantPos, setPlantPos] = useState(0);
  const [drawType, setDrawType] = useState<TroopType>("bulwark");
  const [drawCount, setDrawCount] = useState("");

  const wm = ensureWorldMap(state, now);
  const colony: KnownColony | undefined = wm.known[subKey];
  const section = colony?.subSection ?? null;
  const name = colony?.ownerName || colony?.id || "Sub colony";
  const packState = turretPackStateOf(state);
  const balance = colony ? kittyBalance(colony) : 0;
  const feedPlan = colony ? subColonyFeedPlan(colony, packState, subKey, now) : [];
  const positions = subColonyDefensivePositions(subColonySectionId(subKey), SUBCOLONY_TURRET_CAP);
  const stands = colony ? subColonyGarrisonStands(colony, subColonySectionId(subKey)) : [];
  const troops = colony ? subColonyTroopCount(colony) : 0;
  const inventory = packInventory(packState);
  const drawN = Math.max(0, Math.trunc(Number(drawCount) || 0));
  const pos = positions[Math.min(plantPos, Math.max(0, positions.length - 1))];

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-50 flex flex-col bg-surf-0 text-gray-200"
      data-testid="subcolony-section-page"
      // Framed BELOW the shell's ribbon, the ColonyHall style object
      // (CradleScreen): this page mounts inside the hall (z-30), so
      // its own z-50 is capped by the hall's stacking context and the
      // root ribbon (z-40) painted over an inset-0 header — the
      // Return at (8, 6) took the ribbon's identity tap instead
      // (drive-convicted Nov 7 2026; field log). The bottom keeps
      // the page's own nav-band spacer below (drive-proven).
      style={{ top: "calc(var(--spacing-ribbon) + var(--safe-inset-top, 0px))" }}
    >
      {/* slim stage chrome — always on screen (Exit Law) */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surf-1 px-2 md:px-3">
        <button
          type="button"
          onClick={() => {
            // NO DEATH-DODGE: while the hero stands on this ground,
            // the tap answers with the way home; off the ground, it
            // closes as it always did.
            if (!requestDoorGuide()) onClose();
          }}
          aria-label={t("subcolony.section.return", "Return to the Cradle")}
          className="flex h-11 min-w-11 flex-none items-center justify-center gap-1.5 rounded-lg px-2 text-text-2 hover:bg-white/10"
          data-testid="subcolony-section-return"
        >
          <span aria-hidden="true">◀</span>
          <span className="hidden text-sm font-medium md:inline">
            {t("subcolony.section.returnShort", "Return to Cradle")}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold leading-tight text-text-1">{name}</h1>
          <p className="truncate text-sm leading-tight text-text-3">
            {t("subcolony.section.sub", "Sub colony — its own ground, its own kitty, its own garrison")}
          </p>
        </div>
        <div className="flex-none text-right" data-testid="subcolony-kitty-chip">
          <p className="text-[11px] uppercase tracking-wider text-text-3">{t("subcolony.kitty.title", "The kitty")}</p>
          <p className={`text-sm font-bold ${balance > 0 ? "text-amber-200" : "text-red-300"}`}>
            <Bdi dir="ltr" className="num">{balance.toLocaleString()}</Bdi>{" "}
            {t("subcolony.kitty.unit", "supplies")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setBenchOpen((o) => !o)}
          className="flex h-11 flex-none items-center rounded-lg px-2 text-sm font-medium text-text-2 hover:bg-white/10"
          data-testid="subcolony-bench-toggle"
        >
          {t("subcolony.bench", "The bench")} {benchOpen ? "▾" : "▸"}
        </button>
      </header>

      {benchOpen && colony && (
        <div className="max-h-[46%] shrink-0 space-y-3 overflow-y-auto border-b border-line bg-surf-1 px-3 py-3" data-testid="subcolony-bench">
          {balance <= 0 && (
            <p className="rounded-lg border border-red-500/50 bg-red-950/30 px-3 py-2 text-[13px] font-medium text-red-200" data-testid="subcolony-kitty-dry">
              {t("subcolony.kitty.dry", "Kitty dry — guns silent, garrison hungry. Ship supplies.")}
            </p>
          )}
          {/* THE FEED OUTLOOK (owner, Nov 4 2026): days of feed left;
              when hungry, the defection moment — with the fix (ship)
              reachable from the warning itself (Button Law). */}
          {(() => {
            const outlook = subColonyFeedOutlook(colony);
            return outlook.hungrySince != null ? (
              <div className="rounded-lg border border-red-500/50 bg-red-950/30 px-3 py-2" data-testid="subcolony-hungry-warning">
                <p className="text-[13px] font-semibold text-red-200">
                  {t("subcolony.feed.hungry", "Hungry — the garrison defects {date} if unfed. Ship supplies.", {
                    date: outlook.defectAt ? new Date(outlook.defectAt).toISOString().slice(0, 10) : "",
                  })}
                </p>
                <div className="mt-2">
                  <ActionButton
                    size="sm"
                    icon="send"
                    label={t("cradleSubColonies.shipSupplies", "Ship supplies")}
                    sub={t("subcolony.kitty.shipSub", "Send {n} from the main colony — it lands in this kitty.", { n: SUBCOLONY_UPKEEP_PER_DAY.toLocaleString() })}
                    onClick={() =>
                      token &&
                      onAction(() => shipSubColonySuppliesFn({ data: { token, key: subKey } }), "shipSubColonySupplies")
                    }
                    testid="subcolony-ship-from-warning"
                  />
                </div>
              </div>
            ) : (
              <p className="text-[12px] text-text-3" data-testid="subcolony-feed-outlook">
                {t("subcolony.feed.daysLeft", "Feed left: {n} days at the daily upkeep", { n: outlook.daysLeft })}
              </p>
            );
          })()}
          {(colony.subDefections ?? []).length > 0 && (
            <div data-testid="subcolony-defection-history">
              {(colony.subDefections ?? []).slice(-3).reverse().map((d, i) => (
                <p key={`${d.at}-${i}`} className="text-[12px] text-amber-200/90">
                  {t("subcolony.feed.defected", "{n} troops defected {date} — mercenaries now.", {
                    n: d.total.toLocaleString(),
                    date: new Date(d.at).toISOString().slice(0, 10),
                  })}{" "}
                  <span className="text-text-3">
                    {Object.entries(d.byType).map(([k, v]) => `${k} ${v}`).join(" · ")}
                  </span>
                </p>
              ))}
            </div>
          )}
          {/* THE LEDGER — every flow a line (the Ledger Rule). */}
          <div>
            <h3 className="text-[13px] font-semibold text-text-1">{t("subcolony.ledger.title", "Kitty ledger")}</h3>
            {(colony.subKitty?.ledger ?? []).length === 0 ? (
              <p className="mt-1 text-[12px] text-text-3">
                {t("subcolony.ledger.empty", "Nothing has flowed yet — the first shipment opens the book.")}
              </p>
            ) : (
              <ul className="mt-1 space-y-0.5" data-testid="subcolony-kitty-ledger">
                {[...(colony.subKitty?.ledger ?? [])].slice(-8).reverse().map((l, i) => (
                  <li key={`${l.at}-${i}`} className="flex items-baseline justify-between gap-2 text-[12px] text-text-2">
                    <span>
                      {l.reason === "shipment"
                        ? t("subcolony.ledger.shipment", "Shipment in")
                        : l.reason === "upkeep"
                          ? t("subcolony.ledger.upkeep", "Garrison upkeep")
                          : t("subcolony.ledger.shot", "Turret shot — {gun}", { gun: l.gun ?? "" })}{" "}
                      <span className="text-text-3">{fmtTime(l.at)}</span>
                    </span>
                    <Bdi dir="ltr" className={`num font-semibold ${l.delta >= 0 ? "text-emerald-300" : "text-red-300"}`}>
                      {l.delta >= 0 ? "+" : ""}{l.delta.toLocaleString()}
                    </Bdi>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2">
              <ActionButton
                size="sm"
                icon="send"
                label={t("cradleSubColonies.shipSupplies", "Ship supplies")}
                sub={t("subcolony.kitty.shipSub", "Send {n} from the main colony — it lands in this kitty.", { n: SUBCOLONY_UPKEEP_PER_DAY.toLocaleString() })}
                onClick={() =>
                  token &&
                  onAction(() => shipSubColonySuppliesFn({ data: { token, key: subKey } }), "shipSubColonySupplies")
                }
                testid="subcolony-ship"
              />
            </div>
          </div>

          {/* THE GUNS — the Fed/Silent plan, the cap, the bench plant. */}
          <div>
            <h3 className="text-[13px] font-semibold text-text-1">
              {t("subcolony.guns.title", "Standing guns")} ·{" "}
              <Bdi dir="ltr" className="num">{feedPlan.length}/{placeTurretCapForLevel(defenseSystemsLevelOf(state))}</Bdi>
            </h3>
            {feedPlan.length === 0 ? (
              <p className="mt-1 text-[12px] text-text-3">
                {t("subcolony.guns.none", "No guns standing yet — plant a pack on the ground.")}
              </p>
            ) : (
              <ul className="mt-1 space-y-1" data-testid="subcolony-gun-list">
                {feedPlan.map(({ turret, cost, fed }) => (
                  <li key={turret.id} className="flex items-center justify-between gap-2 text-[12px] text-text-2">
                    <span className="min-w-0 truncate">
                      {turretPackSpec(turret.kind)?.name ?? turret.kind}
                      {turret.groundPos
                        ? ` · ${Math.round(turret.groundPos.x)}, ${Math.round(turret.groundPos.z)}`
                        : ""}{" "}
                      <span className="text-text-3">({cost}/shot)</span>
                    </span>
                    {turret.status === "building" ? (
                      <span className="shrink-0 rounded bg-surf-3 px-1.5 py-0.5 text-[11px] font-semibold text-text-2">
                        {t("subcolony.guns.building", "Building")}
                      </span>
                    ) : fed ? (
                      <span className="shrink-0 rounded bg-emerald-600/20 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                        {t("subcolony.guns.fed", "Fed")}
                      </span>
                    ) : (
                      <span className="shrink-0 rounded bg-red-600/20 px-1.5 py-0.5 text-[11px] font-semibold text-red-300">
                        {t("subcolony.guns.silent", "Silent — no feed")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {inventory.length > 0 && pos && (
              <div className="mt-2 space-y-1.5">
                <div className="flex flex-wrap gap-1">
                  {positions.map((p, i) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => setPlantPos(i)}
                      className={`rounded-lg border px-2 py-1 text-[12px] ${i === plantPos ? "border-acc bg-acc/15 text-text-1" : "border-line bg-surf-2 text-text-2"}`}
                    >
                      {p.name} · <Bdi dir="ltr" className="num">{p.height.toFixed(1)}m</Bdi>
                    </button>
                  ))}
                </div>
                {inventory.map((p) => (
                  <ActionButton
                    key={p.kind}
                    size="sm"
                    icon="hammer"
                    label={t("subcolony.guns.plant", "Plant {name} on {pos}", {
                      name: turretPackSpec(p.kind)?.name ?? p.kind,
                      pos: pos.name,
                    })}
                    sub={t("subcolony.guns.plantSub", "Pack ×{n} in inventory — free placement, builds on its clock, eats from the kitty.", { n: p.count })}
                    onClick={() =>
                      token &&
                      onAction(
                        () =>
                          subColonyTurretDeployFn({
                            data: { token, key: subKey, kind: p.kind, x: pos.x, z: pos.z, chair: "bench" },
                          }),
                        "deploySubColonyTurret",
                      )
                    }
                    testid={`subcolony-plant-${p.kind}`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* THE GARRISON — resident, at its stands, drawn out by verb. */}
          <div>
            <h3 className="text-[13px] font-semibold text-text-1">
              {t("subcolony.garrison.title", "The garrison")} ·{" "}
              <Bdi dir="ltr" className="num">{troops.toLocaleString()}</Bdi>
            </h3>
            <p className="mt-1 text-[12px] text-text-3">
              {stands.length > 0
                ? stands.map((s) => `${s.name} (${Math.round(s.x)}, ${Math.round(s.z)})`).join(" · ")
                : t("subcolony.garrison.none", "No garrison stands here — muster troops at this sub colony and they stay.")}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1">
                {TROOP_TYPES.map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => setDrawType(tp)}
                    className={`rounded-lg border px-2 py-1 text-[12px] ${tp === drawType ? "border-acc bg-acc/15 text-text-1" : "border-line bg-surf-2 text-text-2"}`}
                  >
                    {tp}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={1}
                value={drawCount}
                onChange={(e) => setDrawCount(e.target.value)}
                placeholder="100"
                className="w-24 rounded-lg border border-line bg-surf-1 px-2 py-1.5 text-[13px] text-text-1"
                aria-label={t("subcolony.drawOut.count", "Troops to draw out")}
              />
              <ActionButton
                size="sm"
                icon="users"
                label={t("subcolony.drawOut", "Draw out to main base")}
                sub={
                  drawN > 0
                    ? t("subcolony.drawOut.subN", "Move {n} {type} home — the rest stay on this ground.", { n: drawN.toLocaleString(), type: drawType })
                    : t("subcolony.drawOut.sub", "Troops stay here until you draw them out.")
                }
                onClick={() =>
                  token &&
                  drawN > 0 &&
                  onAction(
                    () => subColonyDrawOutFn({ data: { token, key: subKey, count: drawN, type: drawType } }),
                    "drawOutSubColonyTroops",
                  )
                }
                testid="subcolony-drawout"
              />
            </div>
          </div>
        </div>
      )}

      {/* THE GROUND — the same engine as every beachhead. The page
          renders inside the Cradle hall (z-30), UNDER the bottom nav
          (z-40): a spacer below the ground keeps the nav's band
          clear of the playable area, so no control on this ground
          can sit beneath the nav. (A spacer, not padding — the
          ground view is absolute inset-0 and padding cannot shrink
          it; drive-proven both ways.) */}
      <div className="relative min-h-0 flex-1">
        {section && colony && onGround ? (
          <GroundView
            battlesLive={liveFights(state)}
            ralliesLive={standingRallyCount(state)}
            rallyCalling={rallyBeingCalled(state, Date.now())}
            beachhead={section}
            povIntent={povIntent ?? null}
            viewerColonyId={state.gameId ?? ""}
            modifierParts={state.modifiers?.parts}
            heroId={null}
            homeSupplies={state.resources.supplies}
              machineRace={state.race ?? null}
            bannerArt={equippedCosmeticArt(state.entitlements, "banner")}
            trimId={state.entitlements.equips.vehicleTrim ?? null}
            packState={packState}
            defenseLevel={defenseSystemsLevelOf(state)}
            freePlacement
            freeSpotId={subColonySpotId(subKey)}
            onDeployPackAt={(kind, x, z) => {
              if (!token) return;
              onAction(
                () => subColonyTurretDeployFn({ data: { token, key: subKey, kind, x, z, chair: "ground" } }),
                "deploySubColonyTurret",
              );
            }}
            onDismantlePack={(turretId) => {
              if (!token) return;
              onAction(() => turretPackDismantleFn({ data: { token, turretId } }), "dismantleTurretPack");
            }}
            onPresenceStand={(stand) => {
              // PRESENCE (Nov 9 2026): the stand's heartbeat home —
              // fire and forget, like every ground heartbeat.
              if (!token) return;
              presenceStandFn({ data: { token, stand } }).catch(() => {});
            }}
            waypoints={state.waypoints?.[section.id] ?? null}
            onWaypoints={(book) => {
              // WAYPOINTS (Nov 9 2026): the book's way home —
              // fire and forget, like every ground heartbeat.
              if (!token) return;
              waypointsSyncFn({ data: { token, groundId: section.id, book } }).catch(() => {});
            }}
            resumePose={
              state.presence?.stand && state.presence.stand.groundId === section.id
                ? { x: state.presence.stand.x, z: state.presence.stand.z, yaw: state.presence.stand.yaw, pitch: 0 }
                : null
            }
            onExit={(report) => {
              setOnGround(false);
              if (report?.kind === "down") {
                setDownReport(report);
                // RECOVERY (Nov 9 2026): extraction + the spill,
                // reported as the fall lands (game/recovery.ts).
                if (token && report.fall) {
                  recoveryVerbFn({ data: { token, verb: "fell", groundId: section.id, x: report.fall.x, z: report.fall.z } }).catch(() => {});
                }
              } else {
                onClose();
              }
            }}
          />
        ) : section && colony ? null : (
          <p className="p-4 text-sm text-text-2">
            {t("subcolony.section.surveying", "Surveying the ground…")}
          </p>
        )}
      </div>

      {/* THE DOWN-REPORT — the Cradle receives the commander the ground
          ejected. Same panel, same keys as the home ground's: drop back
          in, or close it home. Both doors ≥44px (EXIT LAW). It anchors
          to the PAGE's top (just under the header — where the home
          stage's panel effectively sits), NOT to the ground slot:
          the bench pushes this host's ground slot down into the
          shell's floating-button band, and a ground-anchored panel
          put its dismiss under the comms FAB (drive-graded frame,
          subcolony-downreport-stands-again.png — the ✕ untappable,
          run 3). Page-top keeps both doors clear of the FABs. */}
      {section && colony && !onGround && downReport?.kind === "down" && (
        <div
          data-testid="subcolony-down-report"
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
              data-testid="subcolony-drop-back-in"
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
              data-testid="subcolony-down-dismiss"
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
      {/* the nav-band spacer (see the ground note above) */}
      <div
        aria-hidden="true"
        className="shrink-0"
        style={{ height: "calc(var(--spacing-nav) + env(safe-area-inset-bottom))" }}
      />
    </div>
  );
}
