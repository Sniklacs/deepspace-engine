// ROCK GROUND PAGE — a Victor Rock stood on (space follow-ons F2,
// Nov 9 2026). The host: HomeGroundPage's belt-stand LAND door hands
// the rock here, the way the Circuit hands a site zone to
// SiteGroundPage — and this page follows that page's shape line for
// line: a header (Return walks you to the door; the door is the only
// way out), a bench over the ground, GroundView on the rock's own
// ground record underneath.
//
// The bench is the rock's law, in three cards:
//   THE CLAIM — the persisted ledger's read (belt-ledger.ts): who
//   holds this rock, since when; your own garrison named head by
//   head (anyone else's is never shown — satellite honesty).
//   THE LANDING FIGHT — commit a party from your REAL home roster,
//   capped by your hull's troop lift; victorSettleFn judges it
//   server-side against the standing garrison; a win's survivors
//   BECOME the garrison. Your own rock refuses plainly.
//   THE WORK — the rock's own field, cut on foot from the landed
//   ship (stepVictorMining; mining rights ride the claim), into a
//   hold that unloads home through beltUnloadFn when you lift off,
//   with the rock's worked life synced to the ledger.
//
// The ground itself: GroundView on victorRockGround(rock) — real
// terrain (rock-ground.ts: the seeded field, aprons carved flat),
// the space band overhead (the parent world hangs in the sky), the
// standing door law for the way out. No vehicles are mounted here
// (the ship is the door, as on a site): the fight on this ground is
// the landing fight at the bench — a live skirmish scene on rock
// ground is NOT built and is not faked.

import { useEffect, useRef, useState } from "react";
import { liveFights } from "../game/nav-badges";
import { rallyBeingCalled, standingRallyCount } from "../game/rallies-window";
import type { GameState } from "../game/types";
import {
  beltsOfWorld,
  emptyHold,
  holdCapacity,
  rockRemaining,
  stepVictorMining,
  troopLift,
  victorRockGround,
  type MiningHold,
  type RockLife,
  type SpaceBelt,
  type SpaceRock,
} from "../game/space-belts";
import { ROCK_APRON_NEAR, groundIdForRock, registerVictorRock } from "../game/rock-ground";
import { VICTOR_EXTRACTOR_HOPPER_UNITS, VICTOR_EXTRACTOR_PULL_PER_HOUR, type BeltClaimRead, type BeltLedgerRead } from "../game/belt-ledger";
import { extractorPacksCarried } from "../game/extractor-pack";
import type { ShipClass } from "../game/worldmap";
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import { orbitalLevel } from "../game/research";
import { countsByType, homeRoster } from "../game/site-dropship";
import { TROOP_TYPES, type TroopType } from "../game/war/troops";
import { turretPackStateOf } from "../game/turret-packs";
import { equippedCosmeticArt } from "../game/cosmetic-art";
import {
  beltLedgerFn,
  beltLivesSyncFn,
  beltUnloadFn,
  presenceStandFn,
  waypointsSyncFn,
  recoveryVerbFn,
  victorExtractorCollectFn,
  victorExtractorPlantFn,
  victorExtractorUprootFn,
  renameSquadFn,
  victorRecallFn,
  victorSettleFn,
} from "../game/api";
import { sanitizeSquadBook } from "../game/war/squads";
import GroundView, { type GroundExitReport } from "./GroundView";
import { requestDoorGuide } from "../game/ground-mode";
import { useT } from "./i18n/I18n";
import { ActionButton } from "./ui/ActionButton";
import { Bdi } from "./ui/Bdi";

interface FightRead {
  phase: "won" | "fallen";
  unopposed: boolean;
  attackerLosses: number;
  defenderLosses: number;
  garrisonHeads: number;
}

export default function RockGroundPage({
  state,
  token,
  rock,
  shipClass,
  onClose,
}: {
  state: GameState;
  token?: string;
  rock: SpaceRock;
  shipClass: ShipClass;
  onClose: () => void;
}) {
  const t = useT();
  const colonyId = state.gameId ?? "";
  const ground = victorRockGround(rock);
  const belt: SpaceBelt | undefined = beltsOfWorld(WORLD_CONFIG_PUBLIC.worldId).find((b) =>
    b.rocks.some((r) => r.id === rock.id),
  );
  const lvl = orbitalLevel(state.techsResearched ?? []);
  const lift = troopLift(shipClass);
  const packState = turretPackStateOf(state);

  const [benchOpen, setBenchOpen] = useState(true);
  const [onGround, setOnGround] = useState(true);
  const [downReport, setDownReport] = useState<GroundExitReport | null>(null);
  const [ledger, setLedger] = useState<BeltLedgerRead | null>(null);
  const [busy, setBusy] = useState(false);
  const [fightNote, setFightNote] = useState<string | null>(null);
  const [workNote, setWorkNote] = useState<string | null>(null);
  const [extNote, setExtNote] = useState<string | null>(null);
  const [party, setParty] = useState<Partial<Record<TroopType, number>>>({});
  const [cutting, setCutting] = useState(false);
  const [holdMirror, setHoldMirror] = useState<MiningHold>(() => emptyHold());

  const holdRef = useRef<MiningHold>(emptyHold());
  const lifeRef = useRef<RockLife>({ workedUnits: 0 });
  const settledRef = useRef(false);

  const claim: BeltClaimRead | null = ledger?.claims.find((c) => c.rockId === rock.id) ?? null;
  const mine = claim?.holderId === colonyId;
  const heldByOther = !!claim?.holderId && !mine;

  // The rock registers its terrain before the ground mounts.
  registerVictorRock(rock);

  const fetchLedger = () => {
    if (!token) return;
    void beltLedgerFn({ data: { token } })
      .then((res) => {
        const r = res as { ok?: boolean; value?: BeltLedgerRead };
        if (r.ok && r.value) {
          setLedger(r.value);
          const life = r.value.rockLives[rock.id];
          if (life && life.workedUnits > lifeRef.current.workedUnits) {
            lifeRef.current = { workedUnits: life.workedUnits };
          }
        }
      })
      .catch(() => {});
  };
  useEffect(fetchLedger, [token, rock.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Lift-off settle: the hold unloads home and the rock's worked
   *  life rides to the ledger — once, whichever door closes us. */
  const settleRock = () => {
    if (settledRef.current || !token) return;
    settledRef.current = true;
    const hold = holdRef.current;
    if (hold.embers > 0 || hold.alloys > 0) {
      void beltUnloadFn({ data: { token, embers: Math.floor(hold.embers), alloys: Math.floor(hold.alloys) } }).catch(() => {});
    }
    if (lifeRef.current.workedUnits > 0) {
      void beltLivesSyncFn({ data: { token, lives: { [rock.id]: lifeRef.current.workedUnits } } }).catch(() => {});
    }
  };
  useEffect(() => settleRock, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The cutter: one honest second at a time, from the landed ship at
  // her apron against the rock's heart (the ground frame — the rock
  // view below stands its heart at the origin).
  useEffect(() => {
    if (!cutting || !belt) return;
    const groundRock: SpaceRock = { ...rock, x: 0, z: 0 };
    const id = window.setInterval(() => {
      const step = stepVictorMining(
        belt,
        groundRock,
        lifeRef.current,
        holdRef.current,
        shipClass,
        ROCK_APRON_NEAR.x,
        ROCK_APRON_NEAR.z,
        1,
        Date.now(),
        lvl,
        { rockId: rock.id, holderId: claim?.holderId ?? null, claimedAt: claim?.claimedAt ?? 0 },
        colonyId,
      );
      if (step.cut <= 0) {
        setCutting(false);
        setWorkNote(
          step.reason === "not-holder"
            ? t("rock.work.notHolder", "This rock is held — its field pays its holder. Win the landing fight to work it.")
            : step.reason === "hold-full"
              ? t("rock.work.full", "Her hold is full — lift off to unload, then come back for more.")
              : step.reason === "rock-spent"
                ? t("rock.work.spent", "This rock's field is worked out.")
                : t("rock.work.stopped", "The cutter stopped."),
        );
      }
      setHoldMirror({ ...holdRef.current });
    }, 1000);
    return () => window.clearInterval(id);
  }, [cutting, belt, rock, shipClass, lvl, claim, colonyId, t]);

  const roster = countsByType(homeRoster(state));
  const partyHeads = TROOP_TYPES.reduce((n, ty) => n + (party[ty] ?? 0), 0);
  const rockLeft = Math.floor(rockRemaining(rock, lifeRef.current));

  const doFight = () => {
    if (!token || busy || partyHeads <= 0 || partyHeads > lift) return;
    setBusy(true);
    setFightNote(null);
    void victorSettleFn({ data: { token, rockId: rock.id, shipClass, party } })
      .then((res) => {
        const r = res as { ok?: boolean; error?: string; value?: FightRead };
        if (!r.ok) {
          setFightNote(r.error ?? t("rock.fight.refused", "The landing was refused."));
        } else if (r.value) {
          const v = r.value;
          setFightNote(
            v.phase === "won"
              ? v.unopposed
                ? t("rock.fight.wonOpen", "Down and held — no garrison stood against you. Your {n} survivors are the garrison now.", { n: v.garrisonHeads })
                : t("rock.fight.won", "The rock is yours. Their losses: {d}. Yours: {a}. Your {n} survivors stand as its garrison.", { d: v.defenderLosses, a: v.attackerLosses, n: v.garrisonHeads })
              : t("rock.fight.fallen", "The landing fell. Your losses: {a}. Theirs: {d}. The claim stands where it stood.", { a: v.attackerLosses, d: v.defenderLosses }),
          );
          setParty({});
          fetchLedger();
        }
      })
      .catch(() => setFightNote(t("rock.fight.failed", "The landing call failed — nobody moved.")))
      .finally(() => setBusy(false));
  };

  const doRecall = () => {
    if (!token || busy) return;
    setBusy(true);
    void victorRecallFn({ data: { token, rockId: rock.id } })
      .then((res) => {
        const r = res as { ok?: boolean; error?: string };
        setFightNote(r.ok ? t("rock.recall.done", "Your garrison marches home — the rock stands unclaimed, and its field is open water again.") : (r.error ?? t("rock.recall.refused", "The recall was refused.")));
        fetchLedger();
      })
      .catch(() => setFightNote(t("rock.recall.failed", "The recall call failed — the garrison stands.")))
      .finally(() => setBusy(false));
  };

  // CLAIM EXTRACTORS (wave 3 — the long door): machines planted on
  // the rock you hold, drawing her field into their hoppers while
  // you are away. The ledger read carries only your own.
  const myExtractors = (ledger?.extractors ?? []).filter((e) => e.rockId === rock.id);
  const carriedPacks = extractorPacksCarried(state);
  const carriedTotal = carriedPacks.ship + carriedPacks.buggy;

  const doPlantExtractor = () => {
    if (!token || busy) return;
    setBusy(true);
    setExtNote(null);
    void victorExtractorPlantFn({ data: { token, rockId: rock.id } })
      .then((res) => {
        const r = res as { ok?: boolean; error?: string; note?: string };
        setExtNote(r.ok ? (r.note ?? t("rock.ext.planted", "Extractor planted — she draws while you are away.")) : (r.error ?? t("rock.ext.plantRefused", "The planting was refused.")));
        fetchLedger();
      })
      .catch(() => setExtNote(t("rock.ext.failed", "The call failed — nothing moved.")))
      .finally(() => setBusy(false));
  };

  const doCollectExtractor = (extractorId: string) => {
    if (!token || busy) return;
    setBusy(true);
    setExtNote(null);
    void victorExtractorCollectFn({ data: { token, extractorId } })
      .then((res) => {
        const r = res as { ok?: boolean; error?: string; note?: string };
        setExtNote(r.ok ? (r.note ?? t("rock.ext.collected", "Collected — in the colony stores.")) : (r.error ?? t("rock.ext.collectRefused", "The collection was refused.")));
        fetchLedger();
      })
      .catch(() => setExtNote(t("rock.ext.failed", "The call failed — nothing moved.")))
      .finally(() => setBusy(false));
  };

  const doUprootExtractor = (extractorId: string) => {
    if (!token || busy) return;
    setBusy(true);
    setExtNote(null);
    void victorExtractorUprootFn({ data: { token, extractorId } })
      .then((res) => {
        const r = res as { ok?: boolean; error?: string; note?: string };
        setExtNote(r.ok ? (r.note ?? t("rock.ext.uprooted", "Uprooted — the pack is back in inventory.")) : (r.error ?? t("rock.ext.uprootRefused", "The uprooting was refused.")));
        fetchLedger();
      })
      .catch(() => setExtNote(t("rock.ext.failed", "The call failed — nothing moved.")))
      .finally(() => setBusy(false));
  };

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-surf-0 text-gray-200" data-testid="rock-ground-page">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surf-1 px-2 md:px-3">
        <button
          type="button"
          onClick={() => {
            // NO DEATH-DODGE: standing on the rock, the tap answers
            // with the way out (the door shore by the near apron);
            // the GroundView exit settles the hold and closes us.
            // Off the ground (a fall ended the stand), it closes.
            if (!onGround || !requestDoorGuide()) {
              settleRock();
              onClose();
            }
          }}
          aria-label={t("rock.return", "Return to orbit")}
          className="flex h-11 min-w-11 flex-none items-center justify-center gap-1.5 rounded-lg px-2 text-text-2 hover:bg-white/10"
          data-testid="rock-ground-return"
        >
          <span aria-hidden="true">◀</span>
          <span className="hidden text-sm font-medium md:inline">{t("rock.returnShort", "Lift off")}</span>
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold leading-tight text-text-1">🪨 {rock.name}</h1>
          <p className="truncate text-sm leading-tight text-text-3">
            {t("rock.sub", "A Victor rock — landed, stood on, left by the door shore")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setBenchOpen((o) => !o)}
          className="flex h-11 flex-none items-center rounded-lg px-2 text-sm font-medium text-text-2 hover:bg-white/10"
          data-testid="rock-bench-toggle"
        >
          {t("site.bench", "The bench")} {benchOpen ? "▾" : "▸"}
        </button>
      </header>

      {benchOpen && (
        <div className="max-h-[46%] shrink-0 space-y-3 overflow-y-auto border-b border-line bg-surf-1 px-3 py-3" data-testid="rock-bench">
          {/* THE CLAIM — the persisted ledger's word. */}
          <div>
            <h3 className="text-[13px] font-semibold text-text-1">{t("rock.claim.title", "The claim")}</h3>
            <p className="mt-1 text-[12px] text-text-2" data-testid="rock-claim-line">
              {!claim?.holderId
                ? t("rock.claim.open", "Unclaimed — win a landing to hold it. Its field is open water until then.")
                : mine
                  ? t("rock.claim.yours", "Yours since {date}. Your garrison holds it; its field pays you.", { date: new Date(claim.claimedAt).toLocaleDateString() })
                  : t("rock.claim.other", "Held by another colony since {date}. Win the landing fight to take it.", { date: new Date(claim.claimedAt).toLocaleDateString() })}
              {" · "}
              {t("rock.claim.left", "{n} left in its field", { n: rockLeft.toLocaleString() })}
            </p>
            {mine && claim.garrison && claim.garrison.length > 0 && (
              <p className="mt-1 text-[12px] text-text-2" data-testid="rock-garrison-line">
                {t("rock.garrison", "Your garrison")}:{" "}
                {claim.garrison.map((c) => `${c.type} ×${c.count}`).join(" · ")}
              </p>
            )}
            {mine && (
              <div className="mt-2">
                <ActionButton size="sm" icon="send" label={t("rock.recall", "Recall the garrison (release the claim)")} onClick={doRecall} testid="rock-recall" />
              </div>
            )}
            {/* CLAIM EXTRACTORS (wave 3): the evening player's door —
                plant the machine, leave, come back to a full hopper. */}
            {mine && (
              <div className="mt-3 border-t border-line pt-2" data-testid="rock-extractors">
                <h4 className="text-[12px] font-semibold text-text-1">{t("rock.ext.title", "Claim extractors")}</h4>
                <p className="mt-1 text-[12px] text-text-2">
                  {t("rock.ext.line", "A planted extractor draws this rock's field into her hopper while you are away — {rate} units an hour, {cap} to a hopper. Extractor packs riding your vehicles: {n}.", {
                    rate: VICTOR_EXTRACTOR_PULL_PER_HOUR,
                    cap: VICTOR_EXTRACTOR_HOPPER_UNITS,
                    n: carriedTotal,
                  })}
                </p>
                <div className="mt-2">
                  <ActionButton size="sm" icon="send" label={t("rock.ext.plant", "Plant an extractor")} onClick={doPlantExtractor} testid="rock-ext-plant" />
                </div>
                {myExtractors.map((ex) => (
                  <div key={ex.id} className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-text-2" data-testid={`rock-ext-${ex.id}`}>
                    <span>
                      {t("rock.ext.hopper", "Hopper {n} / {cap}", {
                        n: Math.floor(ex.hopperUnits).toLocaleString(),
                        cap: VICTOR_EXTRACTOR_HOPPER_UNITS,
                      })}
                    </span>
                    <ActionButton size="sm" icon="send" label={t("rock.ext.collect", "Collect")} onClick={() => doCollectExtractor(ex.id)} testid={`rock-ext-collect-${ex.id}`} />
                    <ActionButton size="sm" icon="send" label={t("rock.ext.uproot", "Uproot")} onClick={() => doUprootExtractor(ex.id)} testid={`rock-ext-uproot-${ex.id}`} />
                  </div>
                ))}
                {extNote && (
                  <p className="mt-2 text-[12px] font-medium text-amber-200" data-testid="rock-ext-note">{extNote}</p>
                )}
              </div>
            )}
          </div>

          {/* THE LANDING FIGHT — from the real roster, by the lift. */}
          {!mine && (
            <div>
              <h3 className="text-[13px] font-semibold text-text-1">{t("rock.fight.title", "The landing fight")}</h3>
              <p className="mt-1 text-[12px] text-text-2">
                {t("rock.fight.lift", "Her lift carries {n}. Name the party from your home roster — every head is checked against it.", { n: lift })}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {TROOP_TYPES.map((ty) => (
                  <label key={ty} className="flex items-center justify-between gap-2 rounded-md border border-line px-2 py-1 text-[12px]">
                    <span className="capitalize">{ty} ({roster[ty] ?? 0})</span>
                    <input
                      type="number"
                      min={0}
                      max={roster[ty] ?? 0}
                      value={party[ty] ?? 0}
                      onChange={(e) => {
                        const n = Math.max(0, Math.min(roster[ty] ?? 0, Math.floor(Number(e.target.value) || 0)));
                        setParty((p) => ({ ...p, [ty]: n }));
                      }}
                      className="w-16 rounded bg-black/40 px-1 py-0.5 text-right"
                      data-testid={`rock-party-${ty}`}
                    />
                  </label>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <ActionButton
                  size="sm"
                  icon="send"
                  label={t("rock.fight.go", "Land and fight ({n})", { n: partyHeads })}
                  onClick={doFight}
                  testid="rock-fight-go"
                />
                <span className="text-[12px] text-text-3">
                  {partyHeads <= 0
                    ? t("rock.fight.needParty", "Name at least one troop.")
                    : partyHeads > lift
                      ? t("rock.fight.overLift", "Over her lift by {n} — leave them home.", { n: partyHeads - lift })
                      : t("rock.fight.ready", "They land for real — the fallen stay fallen.")}
                </span>
              </div>
              {fightNote && (
                <p className="mt-2 text-[12px] font-medium text-amber-200" data-testid="rock-fight-note">{fightNote}</p>
              )}
            </div>
          )}
          {mine && fightNote && (
            <p className="text-[12px] font-medium text-amber-200" data-testid="rock-fight-note">{fightNote}</p>
          )}

          {/* THE WORK — the rock's own field, cut on foot. */}
          <div>
            <h3 className="text-[13px] font-semibold text-text-1">{t("rock.work.title", "Work the rock")}</h3>
            <p className="mt-1 text-[12px] text-text-2" data-testid="rock-hold-line">
              {t("belt.hold", "Hold")} <Bdi dir="ltr" className="num">{Math.floor(holdMirror.units).toLocaleString()}</Bdi> / {holdCapacity(shipClass, lvl).toLocaleString()} · 🔥 {Math.floor(holdMirror.embers).toLocaleString()} · ⚙ {Math.floor(holdMirror.alloys).toLocaleString()}
              {" — "}
              {t("rock.work.unloadNote", "lifting off unloads it home and writes the rock's life to the ledger.")}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <ActionButton
                size="sm"
                icon="send"
                label={cutting ? t("belt.stopCut", "Stop cutting") : t("belt.startCut", "Start cutting")}
                onClick={() => {
                  if (!cutting && heldByOther) {
                    setWorkNote(t("rock.work.notHolder", "This rock is held — its field pays its holder. Win the landing fight to work it."));
                    return;
                  }
                  setWorkNote(null);
                  setCutting((c) => !c);
                }}
                testid="rock-cut"
              />
              {workNote && <span className="text-[12px] font-medium text-amber-200" data-testid="rock-work-note">{workNote}</span>}
            </div>
          </div>
        </div>
      )}

      {/* THE GROUND — the rock's own scene, the standing engine. */}
      <div className="relative min-h-0 flex-1">
        {onGround && (
        <GroundView
          squadBook={sanitizeSquadBook(state.squads)}
          onSquadRename={(vector, name) => {
            if (token) void renameSquadFn({ data: { token, vector, name } });
          }}
          battlesLive={liveFights(state)}
          ralliesLive={standingRallyCount(state)}
          rallyCalling={rallyBeingCalled(state, Date.now())}
          beachhead={ground}
          viewerColonyId={colonyId}
          modifierParts={state.modifiers?.parts}
          heroId={null}
          homeSupplies={state.resources.supplies}
          machineRace={state.race ?? null}
          bannerArt={equippedCosmeticArt(state.entitlements, "banner")}
          trimId={state.entitlements.equips.vehicleTrim ?? null}
          packState={packState}
          onPresenceStand={(stand) => {
            if (!token) return;
            presenceStandFn({ data: { token, stand } }).catch(() => {});
          }}
          waypoints={state.waypoints?.[ground.id] ?? null}
          onWaypoints={(book) => {
            if (!token) return;
            waypointsSyncFn({ data: { token, groundId: ground.id, book } }).catch(() => {});
          }}
          resumePose={
            state.presence?.stand && state.presence.stand.groundId === ground.id
              ? { x: state.presence.stand.x, z: state.presence.stand.z, yaw: state.presence.stand.yaw, pitch: 0 }
              : null
          }
          onExit={(report) => {
            settleRock();
            if (report?.kind === "down") {
              setOnGround(false);
              setDownReport(report);
              if (token && report.fall) {
                recoveryVerbFn({ data: { token, verb: "fell", groundId: ground.id, x: report.fall.x, z: report.fall.z } }).catch(() => {});
              }
            } else {
              onClose();
            }
          }}
        />
        )}
      </div>

      {/* THE DOWN-REPORT — the SiteGroundPage placement. */}
      {downReport?.kind === "down" && (
        <div
          data-testid="rock-down-report"
          className="absolute left-1/2 top-[68px] z-40 w-[min(92vw,380px)] -translate-x-1/2 rounded-xl border border-red-300/50 bg-[#170b0b]/92 p-4 shadow-2xl backdrop-blur-sm"
        >
          <div className="text-base font-bold text-red-100">{t("ground.report.downTitle", "Your hero is down")}</div>
          <p className="mt-1 text-sm leading-snug text-white/85">
            {t("rock.down.line", "He fell on the rock where he stood. Extraction is rolling — the hold rides home with the ship, and the rock's life is written to the ledger. You are at the Helm; drop back in when ready.")}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              className="flex min-h-[44px] items-center rounded-md border border-white/25 px-3"
              onClick={() => {
                settleRock();
                onClose();
              }}
              data-testid="rock-down-close"
            >
              {t("rock.down.back", "Back to orbit")}
            </button>
          </div>
        </div>
      )}
      <span className="hidden" data-testid="rock-ground-id">{groundIdForRock(rock)}</span>
    </div>
  );
}
