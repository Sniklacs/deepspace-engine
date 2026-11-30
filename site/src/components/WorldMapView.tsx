// WorldMapView — the world map (design/abandoned-colonies-world-map.md §2).
//
// Separate from the Circuit map (sites): the world map shows COLONIES, not
// sites. v1 is a scrollable list of colony cards — markers on a canvas come
// later. Each card: "<owner>'s Colony", status color, reverb if known.
// Tap a card → detail panel. Abandoned → the Explore Yes/No confirmation.
// Hans's rule: every button is always tappable; a tap that can't proceed
// shows the reason inline, right below the button.
import { useEffect, useMemo, useRef, useState } from "react";
import { TacticalBattleView } from "./TacticalBattleView";
import type { GameState, Zone } from "../game/types";
import type { CraftKind } from "../game/engine";
import {
  abandonmentIn,
  colonyKey,
  colonyMarkerName,
  isAbandoned,
  lastActivityOf,
  lootTotal,
  type ColonyStatus,
  type KnownColony,
  type ShipClass,
} from "../game/worldmap";
import {
  SUBCOLONY_CLAIM_COST,
  setupRemaining,
} from "../game/subcolonies";
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import {
  RAID_MAX_MEMBERS,
  SHIP_FIREPOWER,
  SHIP_HULL,
  raidJumpCharge,
  raidLootCapacity,
  raidTroopCapacity,
  raidTroopCount,
  type RaidParty,
} from "../game/raids";
import { TROOP_TYPES, rosterByType, type TroopType } from "../game/war/troops";
import { gleanTargetBlockReason, targetBlockReason } from "../game/raid-targeting";
import { pactRefusalLine, stanceToward } from "../game/diplomacy";
import { TurretThumb } from "./TurretThumb";
import { StackedShips } from "./StackedShips";
import { useT } from "./i18n/I18n";
import { sound } from "../game/sound";
import { Bdi } from "./ui/Bdi";
import MemorialsView from "./MemorialsView";
import WorldGlobe, { type GlobeFocusTarget } from "./WorldGlobe";
import WorldIntelPanel from "./WorldIntelPanel";
import ProbeStation from "./ProbeStation";
import ProbeReportsShelf from "./ProbeReportsShelf";
import AfterActionShelf from "./AfterActionShelf";
import GoThereDoor, { type GoThereDest } from "./GoThereDoor";
import { requestRallyPreset } from "../game/rally-entry";
import { subscribeCrossingReturns, crossingReturnSnapshot, consumeCrossingReturn } from "../game/crossing-return";
import PlanetSheet from "./PlanetSheet";
import { planetDefById, fmtEtaMs } from "../game/system-view";
import { globeViewStore } from "../game/globe-view-store";
import OriginBackBar from "./shell/OriginBackBar";
import type { Tab } from "../game/nav-slots";
import { currentHomeGlobePosition } from "../game/globe-layers";
import { cosmeticArtUrl, type ColonyShowcase } from "../game/cosmetic-art";
import { COSMETIC_BY_ID, SEASON_COSMETIC_BY_ID } from "../game/monetization";
import { WavingBanner } from "./WavingBanner";

/** SKIN SHOW (Nov 15 2026): a colony's PUBLIC FACE — the dress a probe
 *  reported (census showcase: facade / banner / leader garb, cosmetic
 *  ids only). Rendered on the colony card (compact) and in the detail
 *  panel (the full face a visitor studies). A colony showing nothing
 *  renders nothing here — the plain face is the honest face. */
function ColonyShowcaseFace({ showcase, full }: { showcase: ColonyShowcase; full?: boolean }) {
  const t = useT();
  const nameOf = (id?: string) => (id ? (COSMETIC_BY_ID[id] ?? SEASON_COSMETIC_BY_ID[id])?.name ?? null : null);
  const facadeArt = cosmeticArtUrl(showcase.facade);
  const bannerArt = cosmeticArtUrl(showcase.banner);
  const garbArt = cosmeticArtUrl(showcase.garb);
  const facadeName = nameOf(showcase.facade);
  const bannerName = nameOf(showcase.banner);
  const garbName = nameOf(showcase.garb);
  if (!facadeArt && !bannerArt && !garbArt && !facadeName && !bannerName && !garbName) return null;
  if (!full) {
    return (
      <div className="mt-1.5 flex items-center gap-2" data-testid="colony-showcase">
        {facadeArt && <img src={facadeArt} alt="" className="h-8 w-12 shrink-0 rounded object-cover" />}
        {bannerArt && <WavingBanner art={bannerArt} className="h-9 w-6 shrink-0 rounded-sm" slices={6} />}
        <span className="min-w-0 truncate text-[11px] text-gray-300">
          {[facadeName, bannerName].filter(Boolean).join(" · ")}
        </span>
      </div>
    );
  }
  return (
    <div className="mt-2" data-testid="colony-showcase-full">
      {facadeArt && (
        <img src={facadeArt} alt="" className="h-28 w-full rounded-lg border border-white/10 object-cover" />
      )}
      <div className="mt-1.5 space-y-1 text-[11px] text-gray-300">
        {facadeName && (
          <div>
            {t("worldmap.showcase.facade", "Facade")}: <b className="text-gray-100">{facadeName}</b>
          </div>
        )}
        {bannerName && (
          <div className="flex items-center gap-2">
            {bannerArt && <WavingBanner art={bannerArt} className="h-12 w-8 shrink-0 rounded-sm" slices={8} />}
            <span>
              {t("worldmap.showcase.banner", "Banner flying")}: <b className="text-gray-100">{bannerName}</b>
            </span>
          </div>
        )}
        {garbName && (
          <div className="flex items-center gap-2">
            {garbArt && <img src={garbArt} alt="" className="h-12 w-8 shrink-0 rounded object-cover" />}
            <span>
              {t("worldmap.showcase.garb", "The Leader wears")}: <b className="text-gray-100">{garbName}</b>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
import { memorialNodeIds } from "../game/memorials";
import { allianceOf } from "../game/war/alliances";
import { openRallies } from "../game/war/rallies";
import {
  colonyNodeId,
  coveredNodeName,
  partialShipIntel,
  satelliteIntelFor,
} from "../game/satellites";

// ---------------------------------------------------------------------------
// Pure helpers (tested in WorldMapView.test.ts)
// ---------------------------------------------------------------------------

/** Loot-ledger field → i18n key + English fallback (the same keys the
 *  colony card's loot lines read). The gleaning salvage receipt lists
 *  its take in this order — the loot ledger's own field order. */
const LOOT_FIELD_KEYS = {
  supplies: ["worldmap.loot.supplies", "Supplies"],
  embers: ["worldmap.loot.embers", "Embers"],
  fuel: ["worldmap.loot.fuel", "Fuel"],
  battery: ["worldmap.loot.battery", "Batteries"],
  medkit: ["worldmap.loot.medkit", "Medkits"],
  mechkit: ["worldmap.loot.mechkit", "Mech kits"],
  armorkit: ["worldmap.loot.armorkit", "Armor kits"],
  hazmat: ["worldmap.loot.hazmat", "Hazmat suits"],
  shots: ["worldmap.loot.shots", "Rad shots"],
} as const;

/** Ship-class display labels for the satellite-gated incoming-raid intel. */
const RAID_SHIP_CLASS_LABEL: Record<ShipClass, string> = {
  scout: "Scout",
  frigate: "Frigate",
  bulwark: "Bulwark",
  vanguard: "Vanguard",
  fatcat: "Fat Cat",
  herald: "Herald",
  tender: "Tender",
};

/** Status dot color: green = active/sub_colony, amber = abandoned/setting_up, gray = husk. */
export function statusColor(status: ColonyStatus): string {
  switch (status) {
    case "active":
    case "sub_colony":
      return "#34d399"; // emerald-400
    case "abandoned":
    case "setting_up":
      return "#fbbf24"; // amber-400
    case "husk":
      return "#6b7280"; // gray-500
  }
}

/** Sort colonies: abandoned first (opportunity), then active, then husks. */
export function sortColonies(colonies: KnownColony[]): KnownColony[] {
  const rank = (s: ColonyStatus) =>
    s === "abandoned" || s === "setting_up" ? 0 : s === "active" || s === "sub_colony" ? 1 : 2;
  return [...colonies].sort((a, b) => rank(a.status) - rank(b.status) || a.ownerName.localeCompare(b.ownerName));
}

/** "Abandons in Xd Xh" — only meaningful while under the 30-day threshold. */
export function abandonCountdownText(ms: number): string {
  if (ms <= 0) return "0";
  const days = Math.floor(ms / 86_400_000);
  const hours = Math.floor((ms % 86_400_000) / 3_600_000);
  if (days > 0) return `${days}d ${hours}h`;
  const mins = Math.floor((ms % 3_600_000) / 60_000);
  return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
}

/** Localized status label for a colony. */
export function statusLabel(t: (k: string, f: string) => string, status: ColonyStatus): string {
  switch (status) {
    case "active":
      return t("worldmap.statusActive", "Active");
    case "abandoned":
      return t("worldmap.statusAbandoned", "Abandoned");
    case "husk":
      return t("worldmap.statusHusk", "Husk");
    case "setting_up":
      return t("worldmap.statusSettingUp", "Setting up");
    case "sub_colony":
      return t("worldmap.statusSubColony", "Sub colony");
  }
}

/** Colony-list accordion state (owner 2026-10-04): single-open — tapping the
 *  open row collapses it, tapping a different row switches the open box to
 *  it. Pure — tested in WorldMapView.test.ts. */
export function toggleAccordion(openKey: string | null, tappedKey: string): string | null {
  return openKey === tappedKey ? null : tappedKey;
}

// ---------------------------------------------------------------------------
// Raid panel — form, outfit, and launch a raiding party (game/raids.ts).
// Hans's rule: every button always tappable; a tap that can't proceed shows
// the reason inline, right below the button.
// ---------------------------------------------------------------------------

/** Ready ships the player can assign: personal + alliance fleet. */
function readyShips(state: GameState): { id: string; name: string; class: ShipClass; raceId: string }[] {
  const out: { id: string; name: string; class: ShipClass; raceId: string }[] = [];
  const seen = new Set<string>();
  const psy = state.worldMap?.shipyard;
  const fallbackRace = state.race ?? "draconians";
  if (psy) {
    for (const s of psy.ships) {
      if (s.status === "ready" && !seen.has(s.id)) {
        seen.add(s.id);
        // Crash-hardening (2026-10-04): legacy rows may store `shipClass`.
        const cls = (s.class ?? (s as unknown as { shipClass?: ShipClass }).shipClass) as ShipClass;
        out.push({ id: s.id, name: s.name, class: cls, raceId: s.raceId ?? fallbackRace });
      }
    }
  }
  const alliances = (state as { alliances?: Record<string, { members?: { colonyId: string }[]; shipyard?: { ships: { id: string; name: string; class?: string; shipClass?: string; status: string; raceId?: string }[] } }> }).alliances;
  if (alliances) {
    for (const a of Object.values(alliances)) {
      for (const s of a.shipyard?.ships ?? []) {
        if (s.status === "ready" && !seen.has(s.id)) {
          seen.add(s.id);
          const cls = ((s.class ?? s.shipClass) as ShipClass);
          out.push({ id: s.id, name: s.name, class: cls, raceId: s.raceId ?? fallbackRace });
        }
      }
    }
  }
  return out;
}

/** Player's mustered troops by type (heads). Reads through the ONE
 * shared derivation (rosterByType — FORMATION-LOAD FIX, Nov 24 2026):
 * this panel used to keep its own loop over the raw cohorts, which
 * trusted each record's kind string verbatim; a scarred kind counted
 * toward nothing and its row never rendered. */
function homeTroopsByType(state: GameState): Record<TroopType, number> {
  return rosterByType(state.troops?.home.roster ?? { cohorts: [], committedWeight: 0, seq: 0 });
}

function RaidPanel({
  state,
  raid,
  parties,
  onSelectParty,
  selectedColony,
  selectedKey,
  onFormRaid,
  onJoinRaid,
  onSetTarget,
  onClearTarget,
  onAssignShips,
  onLoadTroops,
  onLoadSupplies,
  onLoadChipsets,
  onUnloadChipsets,
  onLaunch,
  onDeploy,
  onHireDeserters,
  onDismissDeserters,
  onTacticalRound,
  onQuickResolveTactical,
  onGoThere,
}: {
  state: GameState;
  raid: RaidParty | null;
  /** MULTI-PARTY DESK (owner, Nov 13 2026 22:41): every party still
   *  standing — the panel manages ONE (raid) but the strip above it
   *  names them all, and any chip makes its party the managed one.
   *  Absent = the strip does not render (hosts predating the desk). */
  parties?: RaidParty[];
  onSelectParty?: (raidId: string) => void;
  selectedColony: KnownColony | null;
  selectedKey: string | null;
  onFormRaid?: () => void;
  onJoinRaid?: (inviteCode: string) => void;
  onSetTarget?: (raidId: string, key: string) => void;
  onClearTarget?: (raidId: string) => void;
  /** Raid verbs resolve with the host's act result ({ ok, error }) so
   *  the panel can speak its own receipt line (owner report Nov 13
   *  2026: loads answered with silence). Undefined = the host swallowed
   *  the call (busy) — no verdict, no receipt. */
  onAssignShips?: (raidId: string, shipIds: string[]) => Promise<{ ok: boolean; error?: string } | undefined>;
  onLoadTroops?: (raidId: string, type: TroopType, count: number) => Promise<{ ok: boolean; error?: string } | undefined>;
  onLoadSupplies?: (raidId: string, amount: number) => Promise<{ ok: boolean; error?: string } | undefined>;
  onLoadChipsets?: (raidId: string, amount: number) => Promise<{ ok: boolean; error?: string } | undefined>;
  onUnloadChipsets?: (raidId: string, amount: number) => Promise<{ ok: boolean; error?: string } | undefined>;
  onLaunch?: (raidId: string) => void;
  onDeploy?: (raidId: string, deployment: Record<string, Record<string, number>>, shipsHoldOrbit: boolean) => void;
  onHireDeserters?: (raidId: string, bandId: string) => void;
  onDismissDeserters?: (raidId: string, bandId: string) => void;
  onTacticalRound?: (raidId: string, orders: Record<string, { order: string; target?: string; count?: number; orbitalStrike?: string }>) => void;
  onQuickResolveTactical?: (raidId: string) => void;
  /** GO THERE (owner, Nov 14 2026): fly the man himself to this
   *  party's target colony — the desk's third door, standing at the
   *  panel head while the party is abroad. */
  onGoThere?: (raidId: string) => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<string | null>(null);
  const [troopInputs, setTroopInputs] = useState<Partial<Record<TroopType, string>>>({});
  const [supplyInput, setSupplyInput] = useState<string>("");
  const [chipsetInput, setChipsetInput] = useState<string>("");
  const [joinCode, setJoinCode] = useState("");
  // NO SILENT LOADS (owner report Nov 13 2026): every load act leaves
  // a one-line receipt on the panel. It fades after a few seconds (the
  // standing transient style, stretched so a dyslexic owner can finish
  // reading it); the loaded TOTALS beside it never fade.
  const [receipt, setReceipt] = useState<{ id: number; text: string } | null>(null);
  useEffect(() => {
    if (!receipt) return;
    const tm = setTimeout(() => setReceipt((r) => (r && r.id === receipt.id ? null : r)), 3500);
    return () => clearTimeout(tm);
  }, [receipt]);
  const sayReceipt = (text: string) => setReceipt({ id: Date.now() + Math.random(), text });
  // The launch gate line (Button Law): an unready Launch tap speaks
  // the first missing thing and scrolls the fix into view.
  const [gateLine, setGateLine] = useState<string | null>(null);
  const shipsBoxRef = useRef<HTMLDivElement | null>(null);
  const troopsBoxRef = useRef<HTMLDivElement | null>(null);
  // THE COUNTDOWN + THE JOIN DOOR (owner Nov 13 2026 23:33: his raid
  // card read "In transit — touchdown soon" and offered NOTHING — no
  // clock, no door). While the party is in the air the panel ticks
  // once a second (display only — the truth is the raid's landsAt)
  // so the status line carries the live countdown; once she is down,
  // the JOIN door scrolls the fight section into view.
  const inTransit = raid?.status === "in_transit";
  const [, setTransitTick] = useState(0);
  useEffect(() => {
    if (!inTransit) return;
    const id = setInterval(() => setTransitTick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [inTransit]);
  const battleSectionRef = useRef<HTMLDivElement | null>(null);

  const ships = useMemo(() => readyShips(state), [state]);
  const homeTroops = useMemo(() => homeTroopsByType(state), [state]);

  // THE PARTY STRIP (multi-party desk): every standing party named
  // on a chip — target + where it stands — the managed one lit; and
  // the FORM ANOTHER door standing beside them, so a second (third,
  // tenth) party never waits for the first to finish. The engine
  // always held them all; only the panel pretended otherwise.
  const partyWord = (r: RaidParty): string =>
    r.status === "preparing"
      ? t("raid.stForming", "Forming")
      : r.status === "in_transit"
        ? t("raid.stFlying", "Flying")
        : r.status === "deploying"
          ? t("raid.stTouchdown", "Touchdown")
          : r.status === "tactical"
            ? t("raid.stFighting", "Fighting")
            : r.status === "returning"
              ? t("raid.stReturning", "Returning")
              : t("raid.stDone", "Done");
  const partyStrip =
    parties && parties.length > 0 && (parties.length > 1 || onFormRaid) ? (
      <div className="mb-2" data-testid="raid-party-strip">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
            {t("raid.parties", "Your parties ({n})", { n: parties.length })}
          </span>
          {parties.map((p) => (
            <button
              key={p.id}
              type="button"
              data-testid={`raid-party-chip-${p.id}`}
              aria-pressed={raid?.id === p.id}
              onClick={() => {
                sound.click();
                onSelectParty?.(p.id);
              }}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 ${
                raid?.id === p.id
                  ? "border-amber-300/60 bg-amber-400/20 text-amber-100"
                  : "border-white/15 bg-white/5 text-gray-300 hover:bg-white/10"
              }`}
            >
              ⚔ {p.targetOwnerName ?? t("raid.partyNoTarget", "No target yet")} · {partyWord(p)}
            </button>
          ))}
          {onFormRaid && (
            <button
              type="button"
              data-testid="raid-form-another"
              onClick={() => {
                sound.click();
                onFormRaid();
              }}
              className="rounded-full border border-red-400/50 bg-red-400/15 px-2.5 py-1 text-[11px] font-bold text-red-100 transition hover:bg-red-400/25 active:scale-95"
            >
              ＋ {t("raid.formAnother", "Form another party")}
            </button>
          )}
        </div>
      </div>
    ) : null;

  if (!raid) {
    return (
      <div className="rounded-xl border border-white/10 bg-black/30 p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[12px] font-semibold text-gray-200">{t("raid.title", "Raiding Party")}</h3>
          <span className="text-[10px] text-gray-500">{t("raid.partyForming", "Party forming — max 5 raiders.")}</span>
        </div>
        <button
          type="button"
          onClick={() => {
            sound.click();
            if (onFormRaid) onFormRaid();
            else setHint("noHandler");
          }}
          className="mt-2 w-full rounded-xl border border-red-400/40 bg-red-400/15 px-3 py-2 text-sm font-semibold text-red-100 hover:bg-red-400/25"
        >
          {t("raid.formParty", "Form Raid Party")}
        </button>
        {hint === "noHandler" && (
          <p className="mt-1.5 text-[11px] text-red-200/80">
            {t("raid.noRaidYet", "No raid party yet. Form one to hit an active colony.")}
          </p>
        )}
        <p className="mt-1.5 text-[10px] leading-relaxed text-gray-500">
          {t("raid.whatYouCarry", "What you carry is all you have — no troop building on a raid.")}
        </p>
        {/* Join a raid via invite code (multiplayer, owner 2026-10-03) */}
        <div className="mt-2 border-t border-white/10 pt-2">
          <p className="text-[11px] font-semibold text-gray-300">
            {t("raid.joinTitle", "Join a raid party")}
          </p>
          <div className="mt-1 flex gap-1.5">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
              placeholder={t("raid.codePlaceholder", "Invite code")}
              className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2 py-1.5 font-mono text-[13px] tracking-widest text-amber-100 placeholder:text-gray-600"
              maxLength={6}
            />
            <button
              type="button"
              onClick={() => {
                sound.click();
                if (onJoinRaid && joinCode.trim()) {
                  onJoinRaid(joinCode.trim());
                  setJoinCode("");
                } else {
                  setHint("needCode");
                }
              }}
              className="shrink-0 rounded-lg border border-emerald-400/40 bg-emerald-400/15 px-3 py-1.5 text-[12px] font-semibold text-emerald-100 hover:bg-emerald-400/25"
            >
              {t("raid.join", "Join")}
            </button>
          </div>
          {hint === "needCode" && (
            <p className="mt-1 text-[11px] text-red-200/80">
              {t("raid.needCode", "Enter the invite code from the raid leader.")}
            </p>
          )}
        </div>
      </div>
    );
  }

  const charge = raidJumpCharge(raid);

  return (
    <div data-testid="raid-panel" className="rounded-xl border border-red-400/25 bg-red-950/20 p-3">
      {partyStrip}
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[12px] font-semibold text-red-100">
          {raid.purpose === "glean" ? t("glean.partyTitle", "Gleaning Party") : t("raid.title", "Raiding Party")} · {raid.id}
        </h3>
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
          style={{
            background: raid.status === "preparing" ? "#fbbf24/20" : raid.status === "done" ? "#34d399/20" : "#60a5fa/20",
            color: raid.status === "preparing" ? "#fbbf24" : raid.status === "done" ? "#34d399" : "#60a5fa",
          }}
        >
          {raid.status === "preparing" ? t("raid.partyForming", "Party forming — max 5 raiders.")
            : raid.status === "in_transit" ? (raid.landsAt
                ? t("raid.inTransitCountdown", "In transit — touchdown in {eta}", { eta: fmtEtaMs(Math.max(0, raid.landsAt - Date.now())) })
                : t("raid.inTransit", "In transit — touchdown soon."))
            : raid.status === "deploying" ? t("raid.deploying", "TOUCHDOWN — deploy your troops!")
            : raid.status === "working" ? (raid.workEndsAt
                ? t("glean.working", "Working the husk — done in {eta}", { eta: fmtEtaMs(Math.max(0, raid.workEndsAt - Date.now())) })
                : t("glean.workingSoon", "Working the husk."))
            : raid.status === "returning" ? (raid.purpose === "glean" ? t("glean.returning", "Hauling the salvage home.") : t("raid.returning", "Returning with the loot."))
            : raid.status === "done" ? (raid.purpose === "glean"
                ? (raid.gleanReceipt?.pickedClean ? t("glean.doneEmpty", "Gleaning done — the husk was picked clean.") : t("glean.doneHaul", "Gleaning done — salvage delivered."))
                : (raid.won ? t("raid.won", "Raid succeeded — loot delivered.") : t("raid.lost", "Raid repelled — survivors came home.")))
            : raid.status}
        </span>
      </div>

      {/* JOIN THE FIGHT (owner Nov 13 2026 23:33: "when they touch
          down, how do I jump on it and go with it?") — the moment the
          party is on the ground, this door stands at the panel's head
          and walks him straight to the fight section below. */}
      {(raid.status === "deploying" || raid.status === "tactical") && (
        <button
          type="button"
          data-testid="raid-join-fight"
          onClick={() => {
            sound.click();
            battleSectionRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
          }}
          className="mt-2 w-full rounded-lg border border-red-400/50 bg-red-500/20 px-3 py-2 text-[13px] font-bold text-red-100 transition hover:bg-red-500/30 active:scale-[0.99]"
        >
          ⚔ {t("raid.joinFight", "Join the fight")}
        </button>
      )}

      {/* GO THERE (owner Nov 14 2026): the third door — while the
          party is abroad, the man himself can cross to it and stand
          on the target colony's own section. The verb judges the
          party's state and speaks its refusal in the open. */}
      {(raid.status === "in_transit" || raid.status === "deploying" || raid.status === "tactical" || raid.status === "working" || raid.status === "landed") && (
        <div className="mt-2">
          <GoThereDoor
            state={state}
            dest={{ raidId: raid.id }}
            idPrefix="raid-panel"
            onGoThere={onGoThere ? () => onGoThere(raid.id) : undefined}
          />
        </div>
      )}

      {/* Members */}
      <p className="mt-1.5 text-[11px] text-gray-400">
        {t("raid.members", "Members")} ({raid.memberIds.length}/{RAID_MAX_MEMBERS}):{" "}
        <span className="text-gray-200">{raid.memberNames.join(", ")}</span>
      </p>

      {/* Invite code (multiplayer, owner 2026-10-03) */}
      {raid.status === "preparing" && raid.inviteCode && (
        <p className="mt-1 text-[11px] text-gray-400">
          {t("raid.inviteCode", "Invite code")}:{" "}
          <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[12px] font-bold tracking-widest text-amber-200">
            {raid.inviteCode}
          </span>{" "}
          <span className="text-gray-500">{t("raid.shareCode", "— share with alliance to recruit.")}</span>
        </p>
      )}

      {/* Target */}
      <p className="mt-1 text-[11px] text-gray-400">
        {t("raid.target", "Target")}:{" "}
        {raid.targetColonyId ? (
          raid.purpose === "glean" ? (
            <span className="text-amber-200">{t("glean.targetHusk", "{name} — husk", { name: raid.targetOwnerName })} <Bdi dir="ltr">({raid.targetServerId})</Bdi></span>
          ) : (
            <span className="text-amber-200">{raid.targetOwnerName}'s colony <Bdi dir="ltr">({raid.targetServerId})</Bdi></span>
          )
        ) : (
          <span className="text-gray-500">{t("raid.noTarget", "No target — pick a colony on the map.")}</span>
        )}
      </p>
      {/* Clear target (owner 2026-10-04): a set target must be clearable /
          changeable — nothing dead-ends. Clearing re-opens target picking. */}
      {raid.status === "preparing" && raid.targetColonyId && (
        <button
          type="button"
          onClick={() => {
            sound.click();
            if (!onClearTarget) {
              setHint("noHandler");
            } else {
              setHint(null);
              onClearTarget(raid.id);
            }
          }}
          className="mt-1 rounded-lg border border-line px-2 py-1 text-[11px] text-text-2 hover:bg-white/5"
        >
          ✕ {t("raid.clearTarget", "Clear target")}
        </button>
      )}
      {raid.status === "preparing" && !raid.targetColonyId && (
        <button
          type="button"
          onClick={() => {
            sound.click();
            if (!onSetTarget) {
              setHint("noHandler");
            } else if (raid.purpose === "glean") {
              // GLEANING: the mirror rule (intel-judged, dead ground
              // only) — same rule as the engine's glean branch.
              const block = gleanTargetBlockReason(selectedColony, selectedKey);
              if (!block && selectedKey) {
                setHint(null);
                onSetTarget(raid.id, selectedKey);
              } else {
                setHint(block ?? "noColonySelected");
              }
            } else {
              // Same rule as engine.setRaidTarget — never silently reject.
              // DIPLOMACY: the pact block rides the same rule — the
              // stance toward the colony's commander on its own world
              // (a sub colony answers for its claimer).
              const counterpartId = selectedColony
                ? (selectedColony.status === "sub_colony" ? (selectedColony.subClaim?.claimedBy ?? selectedColony.id) : selectedColony.id)
                : "";
              const stance = selectedColony ? stanceToward(state, selectedColony.serverId, counterpartId) : undefined;
              const block = targetBlockReason(selectedColony, selectedKey, state.gameId ?? undefined, stance);
              if (!block && selectedKey) {
                setHint(null);
                onSetTarget(raid.id, selectedKey);
              } else {
                setHint(block ?? "noColonySelected");
              }
            }
          }}
          className="mt-1 rounded-lg border border-amber-400/40 bg-amber-400/15 px-2 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/25"
        >
          🎯 {raid.purpose === "glean" ? t("glean.targetThis", "Target this husk") : t("raid.targetThis", "Target this colony")}
        </button>
      )}
      {hint === "notGleanable" && (
        <p className="mt-1 text-[11px] text-amber-200/80">{t("glean.notGleanableHint", "Gleaning works an abandoned colony your last look says still holds something — this one's {status}.", { status: selectedColony?.status ?? "unknown" })}</p>
      )}
      {hint === "noColonySelected" && (
        <p className="mt-1 text-[11px] text-amber-200/80">{t("raid.noColonySelectedHint", "Tap a colony card on the map first, then tap this button to target it.")}</p>
      )}
      {hint === "alignedPact" && (
        <p className="mt-1 text-[11px] text-purple-200/90">{pactRefusalLine(selectedColony?.status === "sub_colony" ? (selectedColony?.subClaim?.claimedByName ?? selectedColony?.ownerName ?? "") : (selectedColony?.ownerName ?? ""))}</p>
      )}
      {hint === "notRaidable" && (
        <p className="mt-1 text-[11px] text-amber-200/80">{t("raid.notRaidableHint", `Raids hit ACTIVE colonies — this one's ${selectedColony?.status ?? "unknown"}. Glean it instead.`)}</p>
      )}
      {hint === "noHandler" && (
        <p className="mt-1 text-[11px] text-amber-200/80">{t("raid.noHandlerHint", "Targeting isn't wired up yet — try again in a moment.")}</p>
      )}

      {raid.status === "preparing" && (
        <>
          {/* Ships — ONE-ACT (owner report Nov 13 2026): a tap assigns,
              a second tap unassigns. The picked-staging state and the
              separate Assign Ships button are gone: the verb replaces
              the assignment with the full list on every tap, so counts,
              troop room, cargo room and the jump charge follow live. */}
          <div className="mt-2" ref={shipsBoxRef}>
            <p className="text-[11px] font-semibold text-gray-300">
              {t("raid.ships", "Ships")} ({raid.shipIds.length} {t("raid.assigned", "assigned")})
            </p>
            {ships.length === 0 ? (
              <div className="mt-1">
                <p className="text-[11px] text-gray-500">{t("raid.noShips", "No jump ships ready. Build ships at the shipyard first.")}</p>
                <p className="mt-1 text-[11px] text-amber-200/80">
                  {t("raid.shipyardHint", "→ Cradle → Alliance → Ship Factory to build ships")}
                </p>
              </div>
            ) : (
              /* Stacked by class+race (owner 2026-10-04): one row per
                 identical hull group. Tap a stack to assign/unassign the
                 whole group at once; expand it (▸) for single ships. */
              <StackedShips
                ships={ships}
                testid="raid-ship-picker"
                renderHeaderThumb={(stack) => <TurretThumb shipClass={stack.class} size={20} />}
                stackExtra={(stack) => {
                  const aboard = stack.ships.filter((s) => raid.shipIds.includes(s.id)).length;
                  return (
                    <span className="shrink-0 text-[10px] text-gray-400">
                      {aboard}/{stack.ships.length} {t("raid.assigned", "assigned")}
                    </span>
                  );
                }}
                onStackClick={async (stack) => {
                  sound.click();
                  if (!onAssignShips) { setHint("noHandler"); return; }
                  const ids = stack.ships.map((s) => s.id);
                  const allOn = ids.every((id) => raid.shipIds.includes(id));
                  const next = allOn
                    ? raid.shipIds.filter((x) => !ids.includes(x))
                    : [...raid.shipIds, ...ids.filter((id) => !raid.shipIds.includes(id))];
                  const res = await onAssignShips(raid.id, next);
                  if (res && !res.ok) sayReceipt(res.error ?? "");
                }}
                renderShip={(s) => {
                  const on = raid.shipIds.includes(s.id);
                  const cls = s.class;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      title={`${s.name} — ⚔ ${SHIP_FIREPOWER[cls] ?? 0} firepower · 🛡 ${SHIP_HULL[cls] ?? 0} hull`}
                      onClick={async () => {
                        sound.click();
                        if (!onAssignShips) { setHint("noHandler"); return; }
                        const next = on
                          ? raid.shipIds.filter((x) => x !== s.id)
                          : [...raid.shipIds, s.id];
                        const res = await onAssignShips(raid.id, next);
                        if (res && !res.ok) sayReceipt(res.error ?? "");
                      }}
                      className={`w-full rounded-lg border px-2 py-1 text-left text-[11px] ${
                        on ? "border-amber-400/60 bg-amber-400/15 text-amber-100" : "border-white/10 bg-white/5 text-gray-300 hover:border-white/25"
                      }`}
                    >
                      <span className="flex items-center gap-1">
                        <TurretThumb shipClass={cls} size={16} />
                        {s.name}
                      </span>
                      <span className="block text-[9px] opacity-70">⚔{SHIP_FIREPOWER[cls] ?? 0} 🛡{SHIP_HULL[cls] ?? 0}</span>
                    </button>
                  );
                }}
              />
            )}
          </div>

          {/* Troops */}
          <div className="mt-2" ref={troopsBoxRef}>
            <p className="text-[11px] font-semibold text-gray-300">
              {t("raid.troops", "Troops loaded")}: <span className="text-gray-200">{raidTroopCount(raid).toLocaleString()}</span>
              <span className="text-gray-500"> / {raidTroopCapacity(raid).toLocaleString()} · {t("raid.cargo", "cargo")}: {raidLootCapacity(raid).toLocaleString()}</span>
            </p>
            <div className="mt-1 space-y-1">
              {/* EVERY kind stands as a row (FORMATION-LOAD FIX, Nov 24
                  2026): kinds with none at home read 0 and cannot load —
                  they are never silently absent from the panel. */}
              {TROOP_TYPES.map((type) => {
                const have = homeTroops[type] ?? 0;
                return (
                <div key={type} className={`flex items-center gap-2 text-[11px] ${have > 0 ? "" : "opacity-50"}`}>
                  <span className="w-20 text-gray-300">{type} <span className="text-gray-500">({have.toLocaleString()})</span></span>
                  <input
                    type="number"
                    min={1}
                    max={have}
                    disabled={have <= 0}
                    value={troopInputs[type] ?? ""}
                    onChange={(e) => setTroopInputs((prev) => ({ ...prev, [type]: e.target.value }))}
                    placeholder="0"
                    className="w-20 rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-[11px] text-white"
                  />
                  <button
                    type="button"
                    disabled={have <= 0}
                    onClick={async () => {
                      sound.click();
                      const asked = Math.trunc(Number(troopInputs[type] ?? 0));
                      if (!onLoadTroops) {
                        setHint("troopNoHandler");
                        return;
                      }
                      if (!(asked > 0)) {
                        setHint("troopCount");
                        return;
                      }
                      setHint(null);
                      // NO SILENT LOADS: the panel loads what FITS and
                      // says so. Zero capacity names the missing step —
                      // ships — instead of the engine's "bring more
                      // ships" (his ships existed; they weren't assigned).
                      if (raid.shipIds.length === 0) {
                        sayReceipt(t("raid.receiptNoShips", "No ships assigned — tap ships above first."));
                        return;
                      }
                      const room = Math.max(0, raidTroopCapacity(raid) - raidTroopCount(raid));
                      const fit = Math.min(asked, have, room);
                      if (fit <= 0) {
                        sayReceipt(t("raid.receiptNoneFitTroops", "None of the {asked} fit — troop room full.", { asked }));
                        return;
                      }
                      const res = await onLoadTroops(raid.id, type, fit);
                      if (res && !res.ok) {
                        sayReceipt(res.error ?? "");
                      } else if (res) {
                        sayReceipt(fit < asked
                          ? t("raid.receiptOnlyFitTroops", "Only {fit} of {asked} fit — troop room full.", { fit, asked })
                          : t("raid.receiptLoadedTroops", "Loaded {n} {type}.", { n: fit, type }));
                        setTroopInputs((prev) => ({ ...prev, [type]: "" }));
                      }
                    }}
                    data-testid="raid-load-troops"
                    className="rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-gray-200 hover:bg-white/10"
                  >
                    {t("raid.loadTroops", "Load Troops")}
                  </button>
                </div>
                );
              })}
            </div>
            {hint === "troopCount" && (
              <p className="mt-1 text-[11px] text-amber-200/80">{t("raid.troopCountHint", "Enter how many to load first.")}</p>
            )}
            {hint === "troopNoHandler" && (
              <p className="mt-1 text-[11px] text-amber-200/80">{t("raid.troopNoHandlerHint", "Troop loading isn't wired up — try again in a moment.")}</p>
            )}
            {TROOP_TYPES.every((ty) => (homeTroops[ty] ?? 0) === 0) && (
              <p className="mt-1 text-[11px] text-amber-200/80">{t("raid.noTroopsHint", "No troops mustered. Build troops at the Cradle first, then load them here.")}</p>
            )}
          </div>

          {/* Supplies — for deserters, emergencies, the unknown (owner 2026-10-03).
              Loads speak (Nov 13 2026): what fits goes aboard, the receipt
              says what loaded or why less did — never a silent zero. */}
          <div className="mt-2">
            <p className="text-[11px] font-semibold text-gray-300">
              {t("raid.supplies", "Supplies loaded")}: <span className="text-gray-200">{(raid.supplies ?? 0).toLocaleString()}</span>
              <span className="text-gray-500"> · {t("raid.supplyHint", "for deserters & field costs")}</span>
            </p>
            <div className="mt-1 flex items-center gap-2 text-[11px]">
              <input
                type="number"
                min={1}
                data-testid="raid-supply-input"
                value={supplyInput ?? ""}
                onChange={(e) => setSupplyInput(e.target.value)}
                placeholder="0"
                className="w-20 rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-[11px] text-white"
              />
              <button
                type="button"
                onClick={async () => {
                  sound.click();
                  const asked = Math.trunc(Number(supplyInput ?? 0));
                  if (!onLoadSupplies) {
                    setHint("supplyNoHandler");
                    return;
                  }
                  if (!(asked > 0)) {
                    setHint("supplyCount");
                    return;
                  }
                  setHint(null);
                  if (raid.shipIds.length === 0) {
                    sayReceipt(t("raid.receiptNoShips", "No ships assigned — tap ships above first."));
                    return;
                  }
                  const stock = Math.floor(state.resources.supplies);
                  if (stock <= 0) {
                    sayReceipt(t("raid.receiptNoStockSupplies", "The colony has no supplies to load."));
                    return;
                  }
                  // The engine's own hold arithmetic (both load verbs):
                  // troop capacity + supplies + chipsets vs loot capacity.
                  const free = raidLootCapacity(raid) - (raidTroopCapacity(raid) + (raid.supplies ?? 0) + (raid.chipsets ?? 0));
                  const fit = Math.min(asked, stock, Math.max(0, free));
                  if (fit <= 0) {
                    sayReceipt(t("raid.receiptNoneFitSupplies", "None of the {asked} fit — cargo hold full.", { asked }));
                    return;
                  }
                  const res = await onLoadSupplies(raid.id, fit);
                  if (res && !res.ok) {
                    sayReceipt(res.error ?? "");
                  } else if (res) {
                    sayReceipt(fit < asked
                      ? t("raid.receiptOnlyFitSupplies", "Only {fit} of {asked} fit — cargo hold full.", { fit, asked })
                      : t("raid.receiptLoadedSupplies", "Loaded {n} supplies.", { n: fit }));
                    setSupplyInput("");
                  }
                }}
                data-testid="raid-load-supplies"
                className="rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-gray-200 hover:bg-white/10"
              >
                {t("raid.loadSupplies", "Load Supplies")}
              </button>
            </div>
            {hint === "supplyCount" && (
              <p className="mt-1 text-[11px] text-amber-200/80">{t("raid.supplyCountHint", "Enter how many supplies to load first.")}</p>
            )}
            {hint === "supplyNoHandler" && (
              <p className="mt-1 text-[11px] text-amber-200/80">{t("raid.supplyNoHandlerHint", "Supply loading isn't wired up — try again in a moment.")}</p>
            )}
          </div>

          {/* Chipsets ride (owner report Nov 13 2026 — "I can't carry
              chips"): the supplies pattern, mirrored. Chipsets are plain
              cargo under the Loot Rule; unload returns them to the
              colony's stock. */}
          <div className="mt-2">
            <p className="text-[11px] font-semibold text-gray-300">
              {t("raid.chipsets", "Chipsets loaded")}: <span className="text-gray-200">{(raid.chipsets ?? 0).toLocaleString()}</span>
              <span className="text-gray-500"> · {t("raid.colonyHolds", "colony holds {n}", { n: Math.floor(state.resources.chipsets ?? 0).toLocaleString() })}</span>
            </p>
            <div className="mt-1 flex items-center gap-2 text-[11px]">
              <input
                type="number"
                min={1}
                data-testid="raid-chipset-input"
                value={chipsetInput ?? ""}
                onChange={(e) => setChipsetInput(e.target.value)}
                placeholder="0"
                className="w-20 rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-[11px] text-white"
              />
              <button
                type="button"
                data-testid="raid-chipset-load"
                onClick={async () => {
                  sound.click();
                  const asked = Math.trunc(Number(chipsetInput ?? 0));
                  if (!onLoadChipsets || !(asked > 0)) return;
                  if (raid.shipIds.length === 0) {
                    sayReceipt(t("raid.receiptNoShips", "No ships assigned — tap ships above first."));
                    return;
                  }
                  const stock = Math.floor(state.resources.chipsets ?? 0);
                  if (stock <= 0) {
                    sayReceipt(t("raid.receiptNoStockChipsets", "The colony holds no chipsets."));
                    return;
                  }
                  const free = raidLootCapacity(raid) - (raidTroopCapacity(raid) + (raid.supplies ?? 0) + (raid.chipsets ?? 0));
                  const fit = Math.min(asked, stock, Math.max(0, free));
                  if (fit <= 0) {
                    sayReceipt(t("raid.receiptNoneFitChipsets", "None of the {asked} fit — cargo hold full.", { asked }));
                    return;
                  }
                  const res = await onLoadChipsets(raid.id, fit);
                  if (res && !res.ok) {
                    sayReceipt(res.error ?? "");
                  } else if (res) {
                    sayReceipt(fit < asked
                      ? t("raid.receiptOnlyFitChipsets", "Only {fit} of {asked} fit — cargo hold full.", { fit, asked })
                      : t("raid.receiptLoadedChipsets", "Loaded {n} chipsets.", { n: fit }));
                    setChipsetInput("");
                  }
                }}
                className="rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-gray-200 hover:bg-white/10"
              >
                {t("raid.loadChipsets", "Load Chipsets")}
              </button>
              <button
                type="button"
                data-testid="raid-chipset-unload"
                onClick={async () => {
                  sound.click();
                  const asked = Math.trunc(Number(chipsetInput ?? 0));
                  if (!onUnloadChipsets || !(asked > 0)) return;
                  const carried = raid.chipsets ?? 0;
                  const fit = Math.min(asked, carried);
                  if (fit <= 0) {
                    sayReceipt(t("raid.receiptOnlyAboardChipsets", "Only {n} chipsets aboard to unload.", { n: 0 }));
                    return;
                  }
                  const res = await onUnloadChipsets(raid.id, fit);
                  if (res && !res.ok) {
                    sayReceipt(res.error ?? "");
                  } else if (res) {
                    sayReceipt(fit < asked
                      ? t("raid.receiptOnlyAboardChipsets", "Only {n} chipsets aboard to unload.", { n: fit })
                      : t("raid.receiptUnloadedChipsets", "Unloaded {n} chipsets back to the colony.", { n: fit }));
                    setChipsetInput("");
                  }
                }}
                className="rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-gray-200 hover:bg-white/10"
              >
                {t("raid.unloadChipsets", "Unload")}
              </button>
            </div>
          </div>

          {/* The receipt line: what the last load act did, in one line. */}
          {receipt && (
            <p data-testid="raid-load-receipt" className="pointer-events-none mt-2 text-[11px] font-semibold text-amber-200/90">
              {receipt.text}
            </p>
          )}

          {/* READINESS LEDGER (owner report Nov 13 2026 — "I can't even
              tell if I'm ready to launch"): one fact per line, mirroring
              the ENGINE's launch gate (raidLaunchBlocker: target →
              ships → troops; supplies and chipsets ride but never gate). */}
          {(() => {
            const loadedTroops = raidTroopCount(raid);
            const missing = !raid.targetColonyId
              ? ("target" as const)
              : raid.shipIds.length === 0
                ? ("ships" as const)
                : loadedTroops === 0
                  ? ("troops" as const)
                  : null;
            const missingWord = missing === "target"
              ? t("raid.missTarget", "no target picked")
              : missing === "ships"
                ? t("raid.missShips", "no ships assigned")
                : t("raid.missTroops", "no troops loaded");
            return (
              <>
                <div data-testid="raid-readiness" className="mt-2 space-y-0.5 rounded-lg border border-white/10 bg-black/30 p-2 text-[11px] leading-relaxed">
                  <p className="text-gray-300">
                    {t("raid.ledgerTarget", "TARGET")} — {raid.targetColonyId
                      ? <span className="text-emerald-300">✓ {raid.targetOwnerName} <Bdi dir="ltr">({raid.targetServerId})</Bdi></span>
                      : <span className="text-red-300">✗ {t("raid.readyTargetNone", "none picked")}</span>}
                  </p>
                  <p className="text-gray-300">
                    {t("raid.ledgerShips", "SHIPS")} — {raid.shipIds.length} {t("raid.assigned", "assigned")}
                  </p>
                  <p className="text-gray-300">
                    {t("raid.ledgerTroops", "TROOPS")} — {loadedTroops.toLocaleString()} / {raidTroopCapacity(raid).toLocaleString()}
                  </p>
                  <p className="text-gray-300">
                    {t("raid.ledgerSupplies", "SUPPLIES")} — {(raid.supplies ?? 0).toLocaleString()}
                  </p>
                  <p className="text-gray-300">
                    {t("raid.ledgerChipsets", "CHIPSETS")} — {(raid.chipsets ?? 0).toLocaleString()}
                  </p>
                  <p className={`font-bold ${missing ? "text-red-300" : "text-emerald-300"}`}>
                    {missing
                      ? t("raid.readyNo", "NOT READY — {missing}", { missing: missingWord })
                      : t("raid.readyYes", "READY TO LAUNCH")}
                  </p>
                </div>

                {/* Jump charge + launch */}
                <p className="mt-2 text-[10px] text-gray-500">
                  {t("raid.jumpCharge", "Jump charge: {fuel} fuel, {supplies} supplies per ship.", { fuel: charge.fuel, supplies: charge.supplies })}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    sound.click();
                    if (!onLaunch) {
                      setHint("noHandler");
                      return;
                    }
                    if (missing) {
                      // Button Law: the tap speaks the gate in one line
                      // and walks the eye to the fix.
                      setGateLine(missing === "target"
                        ? t("raid.gateNoTarget", "NOT READY — no target picked. Pick a colony in the list below, or tap Target this colony above.")
                        : missing === "ships"
                          ? t("raid.gateNoShips", "NOT READY — no ships assigned. Tap ships in the list above.")
                          : t("raid.gateNoTroops", "NOT READY — no troops loaded. Load troops above first."));
                      const fixEl = missing === "ships" ? shipsBoxRef.current : missing === "troops" ? troopsBoxRef.current : null;
                      fixEl?.scrollIntoView({ behavior: "smooth", block: "center" });
                      return;
                    }
                    setGateLine(null);
                    onLaunch(raid.id);
                  }}
                  className="mt-1.5 w-full rounded-xl border border-red-400/50 bg-red-400/20 px-3 py-2 text-sm font-bold text-red-50 hover:bg-red-400/30"
                >
                  🚀 {raid.purpose === "glean" ? t("glean.launch", "Launch Gleaning Run") : t("raid.launch", "Launch Raid")}
                </button>
                {gateLine && (
                  <p data-testid="raid-launch-gate" className="mt-1.5 text-[11px] leading-relaxed text-red-200/90">{gateLine}</p>
                )}
              </>
            );
          })()}
        </>
      )}

      {/* GLEANING — WORKING (owner Nov 13 2026): the crew is on the
          ground at the husk. No battle stands here — the panel says
          what the last look promised and when the work is done; the
          take itself is judged at that moment, on the husk's truth. */}
      {raid.status === "working" && raid.purpose === "glean" && (
        <div data-testid="glean-working" className="mt-2 space-y-0.5 rounded-lg border border-white/10 bg-black/30 p-2 text-[11px] leading-relaxed">
          <p className="text-gray-200">🧹 {t("glean.workingNote", "The crew is working the husk — no battle, nobody home.")}</p>
          <p className="text-gray-400">
            {t("glean.promisedLine", "LAST LOOK PROMISED — {n} units", { n: (raid.observedLoot ? lootTotal(raid.observedLoot) : 0).toLocaleString() })}
          </p>
          {raid.workEndsAt && (
            <p className="text-gray-400">
              {t("glean.workDoneIn", "WORK DONE IN — {eta}", { eta: fmtEtaMs(Math.max(0, raid.workEndsAt - Date.now())) })}
            </p>
          )}
        </div>
      )}

      {/* GLEANING — THE SALVAGE RECEIPT (owner Nov 13 2026): what came
          home, what stayed, and the honest stale answer when another
          gleaner worked the husk first. Ledger lines, one fact each. */}
      {raid.status === "done" && raid.purpose === "glean" && raid.gleanReceipt && (
        <div data-testid="glean-receipt" className="mt-2 space-y-0.5 rounded-lg border border-emerald-300/25 bg-emerald-950/20 p-2 text-[11px] leading-relaxed">
          <p className="font-bold text-emerald-200">{t("glean.receiptTitle", "SALVAGE")}</p>
          <p className="text-gray-200">{t("glean.tookLine", "TOOK — {n} units", { n: raid.gleanReceipt.takenTotal.toLocaleString() })}</p>
          {raid.lootTaken && (Object.keys(LOOT_FIELD_KEYS) as (keyof typeof LOOT_FIELD_KEYS)[]).map((f) => {
            const n = raid.lootTaken?.[f] ?? 0;
            if (n <= 0) return null;
            const [key, fallback] = LOOT_FIELD_KEYS[f];
            return (
              <p key={f} className="pl-2 text-gray-400">
                {t(key, fallback)} — {Math.floor(n).toLocaleString()}
              </p>
            );
          })}
          {raid.gleanReceipt.leftBehind > 0 && (
            <p className="text-amber-200/90">{t("glean.leftLine", "LEFT BEHIND — {n} units (no room in the hold)", { n: raid.gleanReceipt.leftBehind.toLocaleString() })}</p>
          )}
          {raid.gleanReceipt.pickedClean ? (
            <p className="text-amber-200">{t("glean.pickedCleanLine", "This husk was already picked clean — someone worked it before you.")}</p>
          ) : raid.gleanReceipt.shortfall ? (
            <p className="text-amber-200">{t("glean.shortfallLine", "Less than your last look promised ({n}) — someone worked this husk before you.", { n: raid.gleanReceipt.observedTotal.toLocaleString() })}</p>
          ) : null}
        </div>
      )}

      {(raid.status === "deploying" || raid.status === "tactical") && (
        <div ref={battleSectionRef} data-testid="raid-battle-section">
          {raid.status === "deploying" && (
            <DeploymentPanel
              raid={raid}
              onDeploy={(dep, hold) => onDeploy?.(raid.id, dep, hold)}
              onHireDeserters={(bandId) => onHireDeserters?.(raid.id, bandId)}
              onDismissDeserters={(bandId) => onDismissDeserters?.(raid.id, bandId)}
            />
          )}

          {raid.status === "tactical" && (
            <TacticalBattleView
              raid={raid}
              onIssueOrders={(raidId, orders) => onTacticalRound?.(raidId, orders as Record<string, { order: string; target?: string; count?: number; orbitalStrike?: string }>)}
              onQuickResolve={(raidId) => onQuickResolveTactical?.(raidId)}
            />
          )}
        </div>
      )}
    </div>
  );
}

/** Deserter encounter UI (owner 2026-10-03): a mercenary band is waiting.
 *  They name their price in supplies — unknown until this moment. */
function DeserterPanel({
  raid,
  onHireDeserters,
  onDismissDeserters,
}: {
  raid: RaidParty;
  onHireDeserters: (bandId: string) => void;
  onDismissDeserters: (bandId: string) => void;
}) {
  const t = useT();
  const [hint, setHint] = useState<string | null>(null);
  const band = raid.deserters;
  if (!band) return null;

  const total = Object.values(band.troops).reduce((a, b) => a + (b ?? 0), 0);
  const canAfford = (raid.supplies ?? 0) >= band.price;

  const composition = Object.entries(band.troops)
    .filter(([, n]) => (n ?? 0) > 0)
    .map(([type, n]) => `${(n ?? 0).toLocaleString()} ${type}`)
    .join(", ");

  return (
    <div className="mt-2 rounded-xl border border-emerald-400/40 bg-emerald-950/25 p-3">
      <h5 className="text-[12px] font-bold text-emerald-100">
        🏕️ {t("raid.deserterTitle", "Deserters in the wilds")}
      </h5>
      <p className="mt-1 text-[11px] text-gray-300">
        {t("raid.deserterIntro", "A band of deserters wants to fight with you — for a price.")}
      </p>
      <div className="mt-1.5 text-[11px] text-gray-400">
        <div>👥 <span className="text-gray-200 font-semibold">{total.toLocaleString()}</span> {t("raid.deserterHeads", "sellswords")}</div>
        <div className="mt-0.5">⚔️ {composition}</div>
        <div className="mt-0.5">💰 {t("raid.deserterPrice", "Their price")}: <span className="text-emerald-200 font-semibold">{band.price.toLocaleString()}</span> {t("raid.suppliesWord", "supplies")}</div>
        <div className="mt-0.5">📦 {t("raid.deserterCarried", "You brought")}: <span className="text-gray-200">{(raid.supplies ?? 0).toLocaleString()}</span> {t("raid.suppliesWord", "supplies")}</div>
      </div>
      <div className="mt-2 flex gap-2">
        <button
          className="flex-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-emerald-500"
          onClick={() => {
            if (!canAfford) {
              setHint(t("raid.deserterShort", `They want ${band.price.toLocaleString()} supplies — you only brought ${(raid.supplies ?? 0).toLocaleString()}. Bring more next time.`));
              return;
            }
            setHint(null);
            onHireDeserters(band.id);
          }}
        >
          🤝 {t("raid.hire", "Hire")} ({band.price.toLocaleString()})
        </button>
        <button
          className="flex-1 rounded-lg bg-white/10 px-3 py-1.5 text-[12px] font-semibold text-gray-300 hover:bg-white/20"
          onClick={() => {
            setHint(null);
            onDismissDeserters(band.id);
          }}
        >
          {t("raid.decline", "Decline")}
        </button>
      </div>
      {hint && (
        <p className="mt-1.5 text-[11px] leading-relaxed text-red-200/90">{hint}</p>
      )}
    </div>
  );
}

/** Tactical deployment UI (owner 2026-10-03): assign troops to entry vectors after touchdown. */
function DeploymentPanel({
  raid,
  onDeploy,
  onHireDeserters,
  onDismissDeserters,
}: {
  raid: RaidParty;
  onDeploy: (deployment: Record<string, Record<string, number>>, shipsHoldOrbit: boolean) => void;
  onHireDeserters: (bandId: string) => void;
  onDismissDeserters: (bandId: string) => void;
}) {
  const t = useT();
  // deployment[vector][troopType] = count
  const [deployment, setDeployment] = useState<Record<string, Record<string, number>>>({});
  const [shipsHoldOrbit, setShipsHoldOrbit] = useState(true);
  const [hint, setHint] = useState<string | null>(null);

  // Flatten raid troops into a by-type total for the UI.
  const troopsByType = useMemo(() => {
    const out: Partial<Record<TroopType, number>> = {};
    for (const byType of Object.values(raid.troops)) {
      for (const [type, n] of Object.entries(byType) as [TroopType, number][]) {
        out[type] = (out[type] ?? 0) + (n ?? 0);
      }
    }
    return out;
  }, [raid.troops]);

  const totalDeployed = useMemo(() => {
    let total = 0;
    for (const vec of Object.values(deployment)) {
      for (const n of Object.values(vec)) total += n ?? 0;
    }
    return total;
  }, [deployment]);

  const totalCarried = useMemo(() => {
    let total = 0;
    for (const n of Object.values(troopsByType)) total += n ?? 0;
    return total;
  }, [troopsByType]);

  const VECTORS: { id: string; label: string; desc: string; bonus: string }[] = [
    { id: "MAIN", label: t("raid.vecMain", "MAIN"), desc: t("raid.vecMainDesc", "Frontal assault. No surprise bonus, but straightforward."), bonus: "×1.0" },
    { id: "FLANK_LEFT", label: t("raid.vecFlankL", "FLANK L"), desc: t("raid.vecFlankDesc", "Hidden until entry. Surprise bonus if unscreened."), bonus: "×1.25" },
    { id: "FLANK_RIGHT", label: t("raid.vecFlankR", "FLANK R"), desc: t("raid.vecFlankDesc", "Hidden until entry. Surprise bonus if unscreened."), bonus: "×1.25" },
    { id: "REAR", label: t("raid.vecRear", "REAR"), desc: t("raid.vecRearDesc", "Highest surprise. Requires 20% Warden escort."), bonus: "×1.5" },
    { id: "RESERVE", label: t("raid.vecReserve", "RESERVE"), desc: t("raid.vecReserveDesc", "Held back. Deploys in wave 2, no surprise bonus."), bonus: "×1.0" },
  ];

  const setTroop = (vector: string, type: TroopType, count: number) => {
    setDeployment((prev) => {
      const next = { ...prev };
      const vec = { ...(next[vector] ?? {}) };
      if (count <= 0) delete vec[type];
      else vec[type] = count;
      if (Object.keys(vec).length === 0) delete next[vector];
      else next[vector] = vec;
      return next;
    });
    setHint(null);
  };

  const assignAll = (vector: string) => {
    // Assign all unassigned troops to this vector.
    const assigned: Partial<Record<TroopType, number>> = {};
    for (const vec of Object.values(deployment)) {
      for (const [type, n] of Object.entries(vec) as [TroopType, number][]) {
        assigned[type] = (assigned[type] ?? 0) + (n ?? 0);
      }
    }
    const next: Record<string, Record<string, number>> = { ...deployment };
    const vec: Record<string, number> = { ...(next[vector] ?? {}) };
    for (const [type, have] of Object.entries(troopsByType) as [TroopType, number][]) {
      const already = assigned[type] ?? 0;
      const remaining = (have ?? 0) - already;
      if (remaining > 0) vec[type] = (vec[type] ?? 0) + remaining;
    }
    next[vector] = vec;
    setDeployment(next);
    setHint(null);
  };

  return (
    <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-950/20 p-3">
      <h4 className="text-[12px] font-bold text-amber-100">
        🛬 {t("raid.deployTitle", "Touchdown — deploy your troops")}
      </h4>
      <p className="mt-1 text-[11px] text-gray-400">
        {t("raid.deployIntro", "Assign your troops to entry vectors. Ships hold in orbit by default.")}
        {" "}{totalDeployed.toLocaleString()} / {totalCarried.toLocaleString()} {t("raid.assigned", "assigned")}
      </p>

      {/* Deserter encounter (owner 2026-10-03): a band is waiting. */}
      {raid.deserters && !raid.deserters.resolved && (
        <DeserterPanel
          raid={raid}
          onHireDeserters={onHireDeserters}
          onDismissDeserters={onDismissDeserters}
        />
      )}

      {VECTORS.map((v) => {
        const vecTroops = deployment[v.id] ?? {};
        const vecTotal = Object.values(vecTroops).reduce((a, b) => a + (b ?? 0), 0);
        return (
          <div key={v.id} className="mt-2 rounded-lg border border-white/10 bg-black/30 p-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-gray-200">
                {v.label} <span className="text-amber-300">{v.bonus}</span>
                {vecTotal > 0 && <span className="ml-1 text-gray-400">({vecTotal.toLocaleString()})</span>}
              </span>
              <button
                type="button"
                onClick={() => { sound.click(); assignAll(v.id); }}
                className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-gray-300 hover:bg-white/10"
              >
                {t("raid.assignAll", "All")}
              </button>
            </div>
            <p className="mt-0.5 text-[10px] text-gray-500">{v.desc}</p>
            <div className="mt-1.5 space-y-1">
              {(Object.entries(troopsByType) as [TroopType, number][]).filter(([, n]) => (n ?? 0) > 0).map(([type, have]) => {
                const val = vecTroops[type] ?? 0;
                return (
                  <div key={type} className="flex items-center gap-2 text-[11px]">
                    <span className="w-20 truncate text-gray-300">{type}</span>
                    <input
                      type="number"
                      min={0}
                      max={have}
                      value={val === 0 ? "" : val}
                      placeholder="0"
                      onChange={(e) => {
                        const n = Math.max(0, Math.min(have ?? 0, parseInt(e.target.value) || 0));
                        setTroop(v.id, type, n);
                      }}
                      className="w-20 rounded border border-white/10 bg-black/50 px-1.5 py-0.5 text-[11px] text-white"
                    />
                    <span className="text-gray-500">/ {(have ?? 0).toLocaleString()}</span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Ship holding pattern */}
      <div className="mt-2 rounded-lg border border-white/10 bg-black/30 p-2">
        <p className="text-[11px] font-semibold text-gray-200">{t("raid.shipsTitle", "Ships")}</p>
        <div className="mt-1 flex gap-2">
          <button
            type="button"
            onClick={() => { sound.click(); setShipsHoldOrbit(true); }}
            className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
              shipsHoldOrbit ? "border-amber-400/60 bg-amber-400/15 text-amber-100" : "border-white/10 bg-white/5 text-gray-400"
            }`}
          >
            🛰️ {t("raid.holdOrbit", "Hold in orbit")}
            <span className="block text-[10px] font-normal opacity-70">{t("raid.holdOrbitDesc", "Safe from ground fire. Fast extract.")}</span>
          </button>
          <button
            type="button"
            onClick={() => { sound.click(); setShipsHoldOrbit(false); }}
            className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
              !shipsHoldOrbit ? "border-amber-400/60 bg-amber-400/15 text-amber-100" : "border-white/10 bg-white/5 text-gray-400"
            }`}
          >
            🛬 {t("raid.landShips", "Land with troops")}
            <span className="block text-[10px] font-normal opacity-70">{t("raid.landShipsDesc", "+10% fire support. Risk ground fire.")}</span>
          </button>
        </div>
      </div>

      {/* Deploy button — always tappable per Hans's UI rule */}
      <button
        type="button"
        onClick={() => {
          sound.click();
          if (totalDeployed === 0) {
            setHint("empty");
            return;
          }
          setHint(null);
          onDeploy(deployment, shipsHoldOrbit);
        }}
        className="mt-2 w-full rounded-xl border border-red-400/50 bg-red-400/20 px-3 py-2 text-sm font-bold text-red-50 hover:bg-red-400/30"
      >
        ⚔️ {t("raid.deploy", "Deploy — Attack!")}
      </button>
      {hint === "empty" && (
        <p className="mt-1.5 text-[11px] leading-relaxed text-amber-200">
          {t("raid.deployEmpty", "Assign at least one troop group to a vector first.")}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Colony card (the "marker")
// ---------------------------------------------------------------------------

function ColonyCard({
  colony,
  expanded,
  onSelect,
  hasMemorial,
}: {
  colony: KnownColony;
  /** The row's action box is open directly beneath it. */
  expanded: boolean;
  onSelect: () => void;
  /** A battle plaque stands at this site (owner 2026-09-30). */
  hasMemorial?: boolean;
}) {
  const t = useT();
  const color = statusColor(colony.status);
  return (
    <button
      type="button"
      onClick={() => {
        sound.click();
        onSelect();
      }}
      aria-expanded={expanded}
      className={`w-full rounded-xl border p-3 text-start transition-colors ${
        expanded ? "border-amber-400/60 bg-amber-400/10" : "border-white/10 bg-black/30 hover:border-white/25"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ background: color }}
          />
          <span className="truncate text-sm font-semibold text-white">
            {colonyMarkerName(colony.ownerName)}
          </span>
          {hasMemorial && (
            <span title={t("worldmap.memorialSite", "A battle plaque stands here")} aria-label={t("worldmap.memorialSite", "A battle plaque stands here")}>
              🕯️
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wide" style={{ color }}>
            {statusLabel(t, colony.status)}
          </span>
          <span aria-hidden="true" className="text-[10px] text-gray-500">
            {expanded ? "▾" : "▸"}
          </span>
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-gray-400">
        <span>
          {t("worldmap.server", "Server")}: <Bdi dir="ltr">{colony.serverId}</Bdi>
        </span>
        {colony.reverb != null && (
          <span>
            {t("worldmap.reverb", "Reverb")}: <b className="text-amber-200">{colony.reverb.toLocaleString()}</b>
          </span>
        )}
        {colony.approxTroops != null && (
          <span>
            {t("worldmap.troops", "Troops")}: <b className="text-gray-200">~{colony.approxTroops.toLocaleString()}</b>
          </span>
        )}
      </div>
      {colony.showcase && <ColonyShowcaseFace showcase={colony.showcase} />}
    </button>
  );
}

// ---------------------------------------------------------------------------
// WS5 — the raided site as a tappable element (owner 2026-10-04): tapping it
// snaps the globe to the site. Phone-first: real <button>, padded, underlined
// so it reads as tappable at 360px.
// ---------------------------------------------------------------------------

function SnapToSiteButton({ nodeName, onSnap }: { nodeName: string; onSnap: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onSnap}
      aria-label={t("raid.snapToSite", "Snap the globe to {node}", { node: nodeName })}
      className="rounded px-1.5 py-1 text-amber-200 underline decoration-amber-200/40 underline-offset-2 hover:bg-amber-400/10"
    >
      🎯 {nodeName}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Detail panel
// ---------------------------------------------------------------------------

function ColonyDetail({
  colony,
  colonyKeyStr,
  now,
  state,
  onClose,
  onExplore,
  onRaid,
  onClaimHusk,
  standingTarget,
  exploreWired,
  onProbeWorld,
  onGoRaidPanel,
}: {
  colony: KnownColony;
  colonyKeyStr: string;
  now: number;
  state: GameState;
  onClose: () => void;
  onExplore: (colony: KnownColony) => void;
  onRaid?: (colony: KnownColony, key: string) => void;
  onClaimHusk?: (colony: KnownColony, key: string) => void;
  /** The preparing party's standing target, when one is set (Nov 13
   *  2026): tapping Raid on a DIFFERENT colony must confirm the swap
   *  in plain words — one party, one target — never retarget silently. */
  standingTarget?: { key: string; ownerName: string; serverId: string } | null;
  /** Whether the host wired a real explore/glean act (play.tsx does,
   *  since Nov 14 2026). When it hasn't, Yes answers with the gate
   *  line at the card instead of firing into the void. */
  exploreWired?: boolean;
  /** GO for the explore gate: open this world's planet sheet, where
   *  the fresh probe — the fresh look that exists — is launched. */
  onProbeWorld?: (serverId: string) => void;
  /** GO for the "now targets" line: scroll the raid panel into view. */
  onGoRaidPanel?: () => void;
}) {
  const t = useT();
  const [confirming, setConfirming] = useState(false);
  const [claimConfirming, setClaimConfirming] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [raidHint, setRaidHint] = useState<string | null>(null);
  const [retargetAsk, setRetargetAsk] = useState(false);
  const [targetNote, setTargetNote] = useState(false);
  const [exploreGate, setExploreGate] = useState(false);
  const [claimHint, setClaimHint] = useState<string | null>(null);
  const color = statusColor(colony.status);
  const loot = colony.lootObserved;
  const lootLeft = loot ? lootTotal(loot) : 0;
  const hasMercs = colony.mercenaries != null && colony.mercenaries !== undefined;
  const explorable = colony.status !== "active";
  const me = state.gameId ?? "";

  return (
    <div className="rounded-2xl border border-white/10 bg-black/50 p-4" role="dialog" aria-label={colonyMarkerName(colony.ownerName)}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-white">
            <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ background: color }} />
            {colonyMarkerName(colony.ownerName)}
          </h3>
          <p className="mt-0.5 text-[11px] text-gray-400">
            {t("worldmap.server", "Server")}: <Bdi dir="ltr">{colony.serverId}</Bdi>
            {" · "}
            {statusLabel(t, colony.status)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            sound.click();
            onClose();
          }}
          aria-label={t("worldmap.close", "Close")}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-sm text-gray-300 hover:bg-white/10"
        >
          ✕
        </button>
      </div>

      {/* SKIN SHOW (Nov 15 2026): the colony's public face stands at
          the head of its detail — the dress is what a visitor SEES;
          the intel below is what a scout counts. */}
      {colony.showcase && <ColonyShowcaseFace showcase={colony.showcase} full />}

      {/* Intel lines */}
      <div className="mt-3 space-y-1 text-[12px] leading-relaxed text-gray-300">
        {(() => {
          const ageMs = Math.max(0, now - colony.lastScouted);
          const age = ageMs <= 0 ? t("worldmap.justNow", "just now") : abandonCountdownText(ageMs);
          return (
            <p className="text-[11px] text-gray-500">
              {t("worldmap.intelAge", "Intel gathered {age} ago — it stales.", { age })}
            </p>
          );
        })()}
        {colony.reverb != null && (
          <p>
            {t("worldmap.reverbLine", "Reverb: {n} — overall strength signature. It tells you how much, not what.", { n: colony.reverb.toLocaleString() })}
          </p>
        )}
        {colony.approxTroops != null && (
          <p>
            {t("worldmap.troopsLine", "Approximate troops on the ground: ~{n}.", { n: colony.approxTroops.toLocaleString() })}
          </p>
        )}
        {colony.status === "abandoned" && (
          <>
            {lootLeft > 0 ? (
              <p className="text-amber-200/90">
                {t("worldmap.lootHint", "Scouts report supplies and materials remain — but intel goes stale. No guarantees until boots are on the ground.")}
              </p>
            ) : (
              <p className="text-gray-400">
                {t("worldmap.lootEmpty", "No loot observed. Either it was already gleaned, or the scouts saw nothing worth taking.")}
              </p>
            )}
            {hasMercs && (
              <p className="text-cyan-200/90">
                {t("worldmap.mercHint", "A mercenary band is camped here — the colony's old troops, hireable by anyone with supplies.")}
              </p>
            )}
          </>
        )}
        {colony.status === "husk" && (
          <p className="text-gray-400">
            {t("worldmap.huskHint", "A husk — picked clean. Nothing left to glean. It stays on the map until its owner returns or the season wipes it.")}
          </p>
        )}
        {colony.status === "active" && (
          <p className="text-gray-400">
            {t("worldmap.activeHint", "An active colony. No gleaning here — raiding an active colony is a separate operation, and its defenders will be warned.")}
          </p>
        )}
        {colony.status === "setting_up" && colony.subClaim && (
          <p className="text-amber-200/90">
            {t(
              "worldmap.settingUpHint",
              "Being supplied by {name} — sub colony coming online.",
              { name: colony.subClaim.claimedByName },
            )}
          </p>
        )}
        {colony.status === "sub_colony" && (
          <p className="text-emerald-200/90">
            {t("worldmap.subColonyHint", "Your sub colony — build troops here. It fights at your research level and feeds your reverb.")}
          </p>
        )}
      </div>

      {/* Claim — husks only. Always tappable; tap explains (Hans's rule). */}
      {colony.status === "husk" && (
        <div className="mt-3">
          {!claimConfirming ? (
            <>
              <button
                type="button"
                onClick={() => {
                  sound.click();
                  if (!onClaimHusk) {
                    setClaimHint("noHandler");
                  } else if (colony.serverId !== WORLD_CONFIG_PUBLIC.worldId) {
                    setClaimHint("offworld");
                  } else if (colony.subClaim) {
                    setClaimHint("claimed");
                  } else if ((state.resources.supplies ?? 0) < SUBCOLONY_CLAIM_COST) {
                    setClaimHint("poor");
                  } else {
                    setClaimHint(null);
                    setClaimConfirming(true);
                  }
                }}
                className="w-full rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-3 py-2 text-sm font-semibold text-cyan-100 hover:bg-cyan-400/25"
              >
                🏚️ {t("worldmap.claimHusk", "Claim as sub colony")}
              </button>
              {claimHint === "offworld" && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-amber-200/80">
                  {t(
                    "worldmap.claimOffworld",
                    "Sub colonies are planet-locked — you can only claim husks on your own world.",
                  )}
                </p>
              )}
              {claimHint === "claimed" && colony.subClaim && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-amber-200/80">
                  {t(
                    "worldmap.alreadySupplied",
                    "This colony is already being supplied by {name}.",
                    { name: colony.subClaim.claimedByName },
                  )}
                </p>
              )}
              {claimHint === "poor" && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-amber-200/80">
                  {t(
                    "worldmap.claimPoor",
                    "Need {cost} supplies to kickstart a sub colony — you have {have}.",
                    {
                      cost: SUBCOLONY_CLAIM_COST.toLocaleString(),
                      have: (state.resources.supplies ?? 0).toLocaleString(),
                    },
                  )}
                </p>
              )}
              {claimHint === "noHandler" && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-gray-400">
                  {t("worldmap.claimSoon", "Sub colony claiming isn't wired up yet — the husk stays on your map.")}
                </p>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-cyan-400/30 bg-cyan-400/5 p-3">
              <p className="text-[13px] leading-relaxed text-cyan-100">
                {t(
                  "worldmap.claimPrompt",
                  "Supply this husk and make it your sub colony? Costs {cost} supplies, 24h setup. First come, first serve.",
                  { cost: SUBCOLONY_CLAIM_COST.toLocaleString() },
                )}
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sound.click();
                    setClaimConfirming(false);
                    if (onClaimHusk) onClaimHusk(colony, colonyKeyStr);
                  }}
                  className="flex-1 rounded-lg border border-emerald-400/40 bg-emerald-400/15 px-3 py-1.5 text-sm font-semibold text-emerald-100 hover:bg-emerald-400/25"
                >
                  {t("worldmap.yes", "Yes")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.click();
                    setClaimConfirming(false);
                  }}
                  className="flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-gray-300 hover:bg-white/10"
                >
                  {t("worldmap.no", "No")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Setting up — show progress. */}
      {colony.status === "setting_up" && colony.subClaim && (
        <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3">
          <p className="text-[13px] text-amber-100">
            {colony.subClaim.claimedBy === me
              ? t(
                  "worldmap.settingUpYours",
                  "Setting up your sub colony — ready in {time}.",
                  { time: abandonCountdownText(setupRemaining(colony, now)) },
                )
              : t(
                  "worldmap.settingUpTheirs",
                  "Being supplied by {name} — ready in {time}.",
                  {
                    name: colony.subClaim.claimedByName,
                    time: abandonCountdownText(setupRemaining(colony, now)),
                  },
                )}
          </p>
        </div>
      )}

      {/* Raid — active colonies and rival sub colonies. Always tappable; tap explains.
          SUB COLONY (owner 2026-10-03): rivals can raid your sub colony — a
          decisive win SEIZES it. Your own sub colony can't be raided by you. */}
      {(colony.status === "active" ||
        (colony.status === "sub_colony" && colony.subClaim?.claimedBy !== (state.gameId ?? ""))) && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => {
              sound.click();
              if (!onRaid) {
                setRaidHint("noHandler");
                return;
              }
              setRaidHint(null);
              // One party, one target (Nov 13 2026): a standing target
              // on a DIFFERENT colony turns this tap into a question,
              // in plain words — the swap happens only on his word.
              if (standingTarget && standingTarget.key !== colonyKeyStr) {
                setRetargetAsk(true);
                setTargetNote(false);
                return;
              }
              onRaid(colony, colonyKeyStr);
              setTargetNote(true);
            }}
            className="w-full rounded-xl border border-red-400/40 bg-red-400/15 px-3 py-2 text-sm font-semibold text-red-100 hover:bg-red-400/25"
          >
            ⚔️ {t("raid.raid", "Raid")}
          </button>
          {raidHint === "noHandler" && (
            <p className="mt-1.5 text-[11px] leading-relaxed text-red-200/80">
              {t("raid.noRaidYet", "No raid party yet. Form one to hit an active colony.")}
            </p>
          )}
          {retargetAsk && standingTarget && (
            <div className="mt-2 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3">
              <p className="text-[13px] leading-relaxed text-amber-100">
                {t("raid.retargetLine", "Your party is aimed at {old} ({oldWorld}). One party, one target — raid {new} ({newWorld}) instead?", {
                  old: colonyMarkerName(standingTarget.ownerName),
                  oldWorld: standingTarget.serverId,
                  new: colonyMarkerName(colony.ownerName),
                  newWorld: colony.serverId,
                })}
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sound.click();
                    setRetargetAsk(false);
                    if (onRaid) {
                      onRaid(colony, colonyKeyStr);
                      setTargetNote(true);
                    }
                  }}
                  className="flex-1 rounded-lg border border-red-400/40 bg-red-400/15 px-3 py-1.5 text-sm font-semibold text-red-100 hover:bg-red-400/25"
                >
                  {t("raid.retargetSwap", "Raid {name} instead", { name: colonyMarkerName(colony.ownerName) })}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.click();
                    setRetargetAsk(false);
                  }}
                  className="flex-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-sm font-semibold text-gray-200 hover:bg-white/10"
                >
                  {t("raid.retargetKeep", "Keep {name}", { name: colonyMarkerName(standingTarget.ownerName) })}
                </button>
              </div>
            </div>
          )}
          {targetNote && (
            <div className="mt-2 flex items-center gap-2">
              <p className="flex-1 text-[12px] leading-relaxed text-emerald-200/90">
                {t("raid.nowTargets", "Your party now targets {name} ({world}).", {
                  name: colonyMarkerName(colony.ownerName),
                  world: colony.serverId,
                })}
              </p>
              {onGoRaidPanel && (
                <button
                  type="button"
                  onClick={() => {
                    sound.click();
                    onGoRaidPanel();
                  }}
                  className="shrink-0 rounded-lg border border-emerald-400/40 bg-emerald-400/15 px-3 py-1.5 text-[12px] font-semibold text-emerald-100 hover:bg-emerald-400/25"
                >
                  {t("raid.goToParty", "Go to the party")}
                </button>
              )}
            </div>
          )}
          <p className="mt-1 text-[10px] leading-relaxed text-gray-500">
            {colony.status === "sub_colony"
              ? t("raid.subColonySeize", "A decisive win SEIZES this sub colony — you take it, garrison and all is lost to them.")
              : t("raid.defenderWarned", "Loot-only v1. The defender is warned the moment you touch down.")}
          </p>
        </div>
      )}

      {/* Explore — abandoned & husk only. Always tappable; tap explains. */}
      {explorable && !confirming && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => {
              sound.click();
              if (colony.status === "husk") {
                setHint("husk");
              } else {
                setHint(null);
                setConfirming(true);
              }
            }}
            className="w-full rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 py-2 text-sm font-semibold text-amber-100 hover:bg-amber-400/25"
          >
            {t("worldmap.explore", "Explore")}
          </button>
          {hint === "husk" && (
            <p className="mt-1.5 text-[11px] leading-relaxed text-amber-200/80">
              {t("worldmap.huskExploreHint", "Nothing to explore — this colony is a husk. No loot, no mercenaries. Check back after its owner returns.")}
            </p>
          )}
        </div>
      )}

      {/* The explore gate, at the card (Nov 13 2026): where NO host
          wired a real explore, the card says so in one line, with the
          GO to the fresh look that does exist — a new probe of this
          world. (play.tsx wires explore since Nov 14 2026: the Yes
          there fields a real gleaning party and this gate never
          stands.) */}
      {exploreGate && colony.status === "abandoned" && (
        <div data-testid="explore-gate" className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3">
          <p className="text-[13px] leading-relaxed text-amber-100">
            {t("worldmap.exploreGate", "Gleaning runs aren't built yet — no crew can be sent. The fresh look that exists is a new probe of {world}.", { world: colony.serverId })}
          </p>
          {onProbeWorld && (
            <button
              type="button"
              onClick={() => {
                sound.click();
                onProbeWorld(colony.serverId);
              }}
              className="mt-2 w-full rounded-lg border border-emerald-400/40 bg-emerald-400/15 px-3 py-1.5 text-sm font-semibold text-emerald-100 hover:bg-emerald-400/25"
            >
              {t("worldmap.exploreGoProbe", "Probe {world}", { world: colony.serverId })}
            </button>
          )}
        </div>
      )}

      {/* The abandoned-colony prompt, inline (owner: no popups). */}
      {explorable && confirming && colony.status === "abandoned" && (
        <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3">
          <p className="text-[13px] leading-relaxed text-amber-100">
            {t("worldmap.abandonedPrompt", "This seems to be an abandoned colony. Do you want to explore further?")}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => {
                sound.click();
                setConfirming(false);
                // Click Law (Nov 13 2026): Yes must answer HERE, on
                // this card. When no host wired a real explore, the
                // answer is the gate line + the probe road — not a
                // note at the bottom of the list.
                if (exploreWired) {
                  onExplore(colony);
                } else {
                  setExploreGate(true);
                }
              }}
              className="flex-1 rounded-lg border border-emerald-400/40 bg-emerald-400/15 px-3 py-1.5 text-sm font-semibold text-emerald-100 hover:bg-emerald-400/25"
            >
              {t("worldmap.yes", "Yes")}
            </button>
            <button
              type="button"
              onClick={() => {
                sound.click();
                setConfirming(false);
              }}
              className="flex-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-sm font-semibold text-gray-200 hover:bg-white/10"
            >
              {t("worldmap.no", "No")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The world map view
// ---------------------------------------------------------------------------

export default function WorldMapView({
  state,
  now,
  onExplore,
  onClaimHusk,
  onFormRaid,
  onSetRaidTarget,
  onClearRaidTarget,
  onAssignRaidShips,
  onLoadRaidTroops,
  onLoadRaidSupplies,
  onLoadRaidChipsets,
  onUnloadRaidChipsets,
  onLaunchRaid,
  onJoinRaid,
  onDeployRaid,
  onHireDeserters,
  onDismissDeserters,
  onTacticalRound,
  onQuickResolveTactical,
  onEpitaph,
  onRespondToRaid,
  onOpenWarBand,
  onEnterArena,
  onOpenWarRoom,
  onOpenTradingPost,
  onEnterBeachhead,
  onOpenLab,
  onExploreSite,
  onLaunchSite,
  onQueueExpedition,
  onDropQueuedRun,
  onClearExplorationQueue,
  onCraftSite,
  onPrepareSite,
  onOpenCircuitSite,
  externalFocus,
  waypointNonce,
  onRelocateColony,
  onBuildProbe,
  onLaunchProbe,
  onLaunchProbePair,
  onCollectProbe,
  onFlyThere,
  onFlyToPost,
  onGoThereOp,
  onFlyHome,
  onBuildTier,
  onGoCradle,
  onBack,
  backTarget,
}: {
  state: GameState;
  now: number;
  /** THE ORIGIN LAW (owner 2026-10-24): the World stage is a fixed
   *  full-screen scene with no header row for the shell's back control
   *  to ride, so the same control rides the stage's own door cluster
   *  as a pill beside the desk door. Wired only when a back exists. */
  onBack?: () => void;
  backTarget?: Tab | null;
  /** Scout probes (Hans, Oct 6 2026): the World page is the probe home —
   *  build/collect here via ProbeStation, launch from the solar-system
   *  planet sheets. Same server fns as the Lab card (one probe economy). */
  onBuildProbe?: () => void;
  onLaunchProbe?: (serverId: string) => void;
  /** BUILDING TIERS (§13): the Station T5 paired launch. */
  onLaunchProbePair?: (serverIdA: string, serverIdB: string) => void;
  onCollectProbe?: (probeId: string) => void;
  /** SOLO FLIGHT (owner, Nov 13 2026): the planet sheet's doors —
   *  fly himself to a probed world / fly home from a foreign one. */
  onFlyThere?: (serverId: string) => void;
  /** STAGING POST LANDING (Nov 14 2026): the planet sheet's post
   *  door — the same crossing, landed on his staging post there. */
  onFlyToPost?: (serverId: string) => void;
  /** GO THERE (owner, Nov 14 2026): the operation doors — the raid
   *  desk's GO THERE for the managed party, and the after-action
   *  shelf's GO THERE back to a report's target colony. The host
   *  posts the solo flight with the operation's id; the engine
   *  resolves the destination from the operation's own record. */
  onGoThereOp?: (dest: GoThereDest) => void;
  onFlyHome?: () => void;
  /** BUILDING TIERS: raise a house's tier (the Probe Station card). */
  onBuildTier?: (id: import("../game/building-tiers").ColonyBuildingId) => void;
  onGoCradle?: () => void;
  /** Hive relocation (owner 2026-10-04, WS-E): confirm a picked hive point.
   *  Resolves with an inline error message, or null on success (Hans's UI
   *  rule). Unwired = the globe says the linking pass lands next. */
  onRelocateColony?: (lat: number, lon: number) => Promise<string | null>;
  /** Called when the player confirms exploring an abandoned colony:
   *  fields a gleaning party bound for the husk (Nov 14 2026). A host
   *  that doesn't wire it leaves the detail showing the gate line. */
  onExplore?: (colony: KnownColony) => void;
  /** Called when the player confirms claiming a husk as a sub colony. */
  onClaimHusk?: (colony: KnownColony, key: string) => void;
  /** Raid wiring (optional — unwired buttons explain inline per Hans's rule). */
  onFormRaid?: () => void;
  onSetRaidTarget?: (raidId: string, key: string) => void;
  onClearRaidTarget?: (raidId: string) => void;
  /** The load/assign verbs resolve with the act result so the panel
   *  can print its receipt line (Nov 13 2026). */
  onAssignRaidShips?: (raidId: string, shipIds: string[]) => Promise<{ ok: boolean; error?: string } | undefined>;
  onLoadRaidTroops?: (raidId: string, type: TroopType, count: number) => Promise<{ ok: boolean; error?: string } | undefined>;
  onLoadRaidSupplies?: (raidId: string, amount: number) => Promise<{ ok: boolean; error?: string } | undefined>;
  onLoadRaidChipsets?: (raidId: string, amount: number) => Promise<{ ok: boolean; error?: string } | undefined>;
  onUnloadRaidChipsets?: (raidId: string, amount: number) => Promise<{ ok: boolean; error?: string } | undefined>;
  onLaunchRaid?: (raidId: string) => void;
  onJoinRaid?: (inviteCode: string) => void;
  onDeployRaid?: (raidId: string, deployment: Record<string, Record<string, number>>, shipsHoldOrbit: boolean) => void;
  onHireDeserters?: (raidId: string, bandId: string) => void;
  onDismissDeserters?: (raidId: string, bandId: string) => void;
  onTacticalRound?: (raidId: string, orders: Record<string, { order: string; target?: string; count?: number; orbitalStrike?: string }>) => void;
  onQuickResolveTactical?: (raidId: string) => void;
  /** Victor carves an epitaph on a memorial plaque (owner 2026-09-30). */
  onEpitaph?: (plaqueId: string, epitaph: string) => void;
  /** Rally the defense against an incoming raid (owner 2026-10-04). Resolves
   *  with an inline error when the rally can't be called; null on success.
   *  Unwired buttons explain inline per Hans's rule. */
  onRespondToRaid?: (raid: { raidId: string; nodeName: string; landsAt: number }) => Promise<string | null>;
  /** Jump to the war band (Battles tab) — used when a defense rally already
   *  exists for the raid. */
  onOpenWarBand?: () => void;
  /** Globe sheet actions (owner 2026-10-13): ENTER ARENA on the globe's
   *  arena sheet leaves for the Arena tab (practice, duels, ladder). */
  onEnterArena?: () => void;
  /** WAR ROOM SEARCH DOOR (Oct 24 2026): the globe index's War Room
   *  row files the open request; play.tsx switches to the Arena host. */
  onOpenWarRoom?: () => void;
  /** TRADING POST SEARCH DOOR: the globe index's Trading Post row
   *  files the open request; play.tsx switches to the Post tab. */
  onOpenTradingPost?: () => void;
  /** Globe sheet actions (Slice 1): ENTER BEACHHEAD on the globe's
   *  beachhead sheet leaves for the full-screen Beachhead page. */
  onEnterBeachhead?: () => void;
  /** Planet sheet's "Go to probe research" (owner, Oct 20 2026): leaves
   *  for the Lab, landed on the Scout Probes research card. */
  onOpenLab?: () => void;
  /** Globe sheet actions: a world site's Explore goes to the Expeditions
   *  tab, where zone launches actually live. */
  onExploreSite?: (zone: Zone, tier: 1 | 2 | 3) => void;
  /** SITE LAUNCH PAD (owner 2026-10-16): commit a launch from the globe's
   *  site sheet itself, through the same launchFn the hangar uses. */
  onLaunchSite?: (zoneId: string, scientists: number) => void;
  onQueueExpedition?: (zoneId: string, scientists: number) => void;
  onDropQueuedRun?: (itemId: string) => void;
  onClearExplorationQueue?: () => void;
  /** The globe pad's shortage pop-up BUILD step — the page's craft verb. */
  onCraftSite?: (kind: CraftKind, count: number) => Promise<unknown> | unknown;
  /** PREPARE WALKS (owner 2026-10-24): the globe pad's Prepare door —
   *  walks to the Exploration Workshop bench for the site. */
  onPrepareSite?: (zoneId: string, scientists: number) => void;
  /** CIRCUIT SIGNPOST (owner 2026-10-24): the globe site sheet's pad
   *  points to the site's Circuit Map node. Unwired = no button. */
  onOpenCircuitSite?: (zoneId: string) => void;
  /** TAP-TO-FLY (owner 2026-10-16): an external focus request (a chat
   *  coordinate chip) handed down from the Play page — flown to on
   *  arrival, exactly like an in-page snap-to-site. */
  externalFocus?: GlobeFocusTarget | null;
  /** THE WIRE — WAYPOINT (Hans Nov 29 2026): the Play page hands down
   *  the waypoint-open nonce; the Globe enters waypoint mode on it. */
  waypointNonce?: number;
}) {
  const t = useT();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  // WS5 (owner 2026-10-04): snap-to-site — tapping an incoming raid's
  // location eases the globe to the raided site.
  const [globeFocus, setGlobeFocus] = useState<GlobeFocusTarget | null>(null);
  // TAP-TO-FLY: an external focus request (chat chip) becomes the globe's
  // focus target the moment its nonce lands.
  useEffect(() => {
    if (externalFocus) setGlobeFocus(externalFocus);
  }, [externalFocus]);
  const raidEntryRefs = useRef<Record<string, HTMLDivElement | null>>({});
  // SOLAR SYSTEM (Hans, Oct 6 2026): the selected planet's sheet + the
  // "Enter home world" zoom-back signal for the globe.
  // THE ORIGIN LAW (owner 2026-10-24): the selection is borrowed from
  // the globe view store — initialised from it and written through on
  // change — so leaving the World and coming back reopens the same
  // planet's sheet instead of a bare globe.
  const [selectedPlanetId, setSelectedPlanetId] = useState<string | null>(
    () => globeViewStore.selectedPlanetId,
  );
  useEffect(() => {
    globeViewStore.selectedPlanetId = selectedPlanetId;
  }, [selectedPlanetId]);
  const [enterHomeNonce, setEnterHomeNonce] = useState(0);
  const selectedPlanet = selectedPlanetId
    ? planetDefById(selectedPlanetId, WORLD_CONFIG_PUBLIC.worldId)
    : undefined;
  // THE WORLD STAGE (owner 2026-10-14): the globe IS the landing now —
  // full-screen, edge to edge. Every panel that used to stack UNDER the
  // globe in one long scroll column (probe station, intel, raids, the
  // colony list…) lives behind the desk door on the stage and opens as
  // its own surface; nothing is deleted, it is one tap away in the scene.
  const [deskOpen, setDeskOpen] = useState(false);
  // A globe action that names a panel entry (Raid on a marker, Rally on
  // an incoming raid) opens the desk already aimed at that entry.
  const [deskFocus, setDeskFocus] = useState<
    { kind: "raid"; id: string } | { kind: "colony"; key: string } | null
  >(null);
  // MULTI-PARTY DESK (owner, Nov 13 2026 22:41 — no operations cap):
  // the desk holds EVERY party the player fields; this is the one
  // the panel manages. Set by the party chips, by a crossing-return
  // naming its raid, or left null for the standing resolution (the
  // newest forming party, else the oldest live one).
  const [deskRaidId, setDeskRaidId] = useState<string | null>(null);
  const colonyEntryRefs = useRef<Record<string, HTMLDivElement | null>>({});
  // REPORT RAID DOOR (owner, Nov 13 2026): a probe report's Raid door
  // lands here — the desk opens on the raid panel with the report's
  // world focused: a banner names where the aim came from, that
  // world's colonies sort first in the list below, and picking the
  // target stays the player's act (the colony card's own Raid flow).
  const [raidFocusServerId, setRaidFocusServerId] = useState<string | null>(null);
  const raidPanelRef = useRef<HTMLDivElement | null>(null);
  const raidPanelAnchorRef = useRef<HTMLDivElement | null>(null);
  /** The colony card's GO button ("Go to the party"): open the desk
   *  and scroll the raid panel itself into view. */
  const goRaidPanel = () => {
    setDeskOpen(true);
    window.setTimeout(() => {
      raidPanelAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };
  const handleReportRaid = (serverId: string) => {
    sound.click();
    setDeskOpen(true);
    setRaidFocusServerId(serverId);
  };
  useEffect(() => {
    if (!deskOpen || !raidFocusServerId) return;
    const id = window.setTimeout(() => {
      raidPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
    return () => window.clearTimeout(id);
  }, [deskOpen, raidFocusServerId]);

  // TRANSIT LINE TAP (owner, Nov 13 2026): the shell's standing
  // transit line names a crossing; the desk answers it — a solo
  // crossing selects its destination planet (the sheet that opens
  // carries the live crossing read), a raid crossing opens the
  // desk on the raid panel, where the party's own entry stands.
  // The request is consumed here so no later mount replays it;
  // play.tsx only routes the tab (and pre-seeds the selection).
  useEffect(() => {
    const answer = () => {
      const req = crossingReturnSnapshot();
      if (!req) return;
      if (req.kind === "solo" && req.worldId) {
        setSelectedPlanetId(req.worldId);
        consumeCrossingReturn(req.nonce);
      } else if (req.kind === "raid") {
        // The named raid becomes the desk's managed party — with
        // several parties standing, opening the panel on some other
        // party is a wrong door.
        if (req.raidId) setDeskRaidId(req.raidId);
        goRaidPanel();
        consumeCrossingReturn(req.nonce);
      }
    };
    answer();
    return subscribeCrossingReturns(answer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // EXIT LAW: the desk always has a way back — its back button, and
  // Escape on keyboards.
  useEffect(() => {
    if (!deskOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDeskOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deskOpen]);

  // Once the desk is open, bring the focused entry into view.
  useEffect(() => {
    if (!deskOpen || !deskFocus) return;
    const id = window.setTimeout(() => {
      const el = deskFocus.kind === "raid"
        ? raidEntryRefs.current[deskFocus.id]
        : colonyEntryRefs.current[deskFocus.key];
      el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      setDeskFocus(null);
    }, 60);
    return () => window.clearTimeout(id);
  }, [deskOpen, deskFocus]);

  // Pending raid target: when the user taps "Raid" with no party yet, we form
  // the party and remember the colony — once the party appears (server round-trip),
  // we auto-set it as the target so the user doesn't have to tap twice.
  const [pendingRaidTarget, setPendingRaidTarget] = useState<string | null>(null);
  const wm = state.worldMap;

  const colonies = useMemo(() => {
    if (!wm) return [];
    let all = sortColonies(Object.values(wm.known));
    // A report's Raid door focused a world: its colonies stand first
    // (stable partition — the sort inside each side is untouched).
    if (raidFocusServerId) {
      all = [
        ...all.filter((c) => c.serverId === raidFocusServerId),
        ...all.filter((c) => c.serverId !== raidFocusServerId),
      ];
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter((c) => (c.ownerName ?? "").toLowerCase().includes(q));
  }, [wm, searchQuery, raidFocusServerId]);

  const selected = selectedKey ? (wm?.known[selectedKey] ?? null) : null;

  // The desk's parties: every party still standing (the engine
  // holds them all — createRaid always appends; the one-party limit
  // was only ever this panel's presentation).
  const deskParties = useMemo(
    () => (wm?.raids ?? []).filter((r) => r.status !== "done"),
    [wm],
  );

  // A party that APPEARS while the desk stands (formed, joined,
  // rallied to) takes the panel — the old desk always landed the
  // player on the party he just fielded; an explicit chip pick
  // afterwards still wins (drive-proven, ops-board OB.4).
  const deskSeenIds = useRef<Set<string> | null>(null);
  useEffect(() => {
    const prev = deskSeenIds.current;
    deskSeenIds.current = new Set(deskParties.map((r) => r.id));
    if (!prev) return; // first sight: the standing resolution decides
    for (const r of deskParties) {
      if (!prev.has(r.id) && r.status === "preparing") { setDeskRaidId(r.id); break; }
    }
  }, [deskParties]);

  // Active raid (the one the panel manages): the player's explicit
  // pick stands; else the newest FORMING party (the one just formed
  // is the one he is working on); else the oldest live party (the
  // standing rule); else the newest raid of all (a finished party's
  // aftermath still reads).
  const activeRaid = useMemo(() => {
    const raids = wm?.raids ?? [];
    if (deskRaidId) {
      const picked = raids.find((r) => r.id === deskRaidId);
      if (picked) return picked;
    }
    const forming = [...deskParties].reverse().find((r) => r.status === "preparing");
    return forming ?? deskParties[0] ?? raids[raids.length - 1] ?? null;
  }, [wm, deskParties, deskRaidId]);

  // Unseen defender warnings.
  const warnings = useMemo(() => (wm?.raidWarnings ?? []).filter((w) => !w.seen), [wm]);

  // Incoming cross-server raids (defender side, owner 2026-10-03).
  const incomingRaids = useMemo(
    () => (wm?.incomingRaids ?? []).filter((r) => !r.resolved),
    [wm],
  );

  // Satellite-gated raid intel (owner 2026-10-03/04): blind (stage 0) = no
  // evidence of the raid anywhere — the panel below does not render at all.
  // Stage 1 = unidentified signature + node only; stage 2 = + attacker
  // identity/world + partial ship classes; stage 3 = full identity + ship
  // composition/count + troop count. Matches the klaxon alarm's gating.
  const raidIntel = useMemo(() => satelliteIntelFor(state, colonyNodeId(state)), [state]);
  const raidNodeName = useMemo(() => coveredNodeName(colonyNodeId(state)), [state]);

  // WS5 (owner 2026-10-04): incoming raids are always inbound to the player's
  // own colony — the raided site's globe position is the home marker's own.
  // Hive-aware (WS-E): follows the relocation override when set.
  const homeGlobePos = useMemo(() => currentHomeGlobePosition(state), [state]);

  /** Tap a raid's location → the globe snaps to the raided site, and the
   *  raid's entry (with its defense/rally buttons) scrolls into view. */
  const snapToRaidSite = (raidId: string) => {
    sound.click();
    setGlobeFocus({ lat: homeGlobePos.lat, lon: homeGlobePos.lon, nonce: Date.now() });
    raidEntryRefs.current[raidId]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  // RESPOND (owner 2026-10-04): which incoming raids already have a defense
  // rally mustering — one defense rally per raid (same dedupe key the klaxon
  // overlay uses). Those show "rally active" instead of a second button.
  const myAllianceId = useMemo(
    () => allianceOf(state, state.gameId ?? "")?.id ?? null,
    [state],
  );
  const defenseRallyRaidIds = useMemo(() => {
    if (!myAllianceId) return new Set<string>();
    return new Set(
      openRallies(state, myAllianceId)
        .filter((r) => r.target.kind === "defense-point" && r.target.zoneId)
        .map((r) => r.target.zoneId as string),
    );
  }, [state, myAllianceId]);
  const [raidResponding, setRaidResponding] = useState<Record<string, boolean>>({});
  const [raidRespondError, setRaidRespondError] = useState<Record<string, string>>({});

  // The player's own colony: "abandons in Xd" warning lives here too.
  // Read the ONE activity clock (lastActivityOf) — worldMap.lastActive
  // alone is frozen at map creation and read active colonies abandoned
  // 30 days later. `|| now`: a state with no stamp at all is brand-new —
  // active by definition (the old `?? now` fallback, preserved).
  const ownLastActive = lastActivityOf(state) || now;
  const ownAbandoned = isAbandoned(ownLastActive, now);
  const ownCountdown = abandonmentIn(ownLastActive, now);

  // Memorial sites (owner 2026-09-30): subtle 🕯️ markers on colony cards
  // whose node earned a battle plaque.
  const memorialSites = useMemo(
    () => memorialNodeIds((state as any).memorials ?? []),
    [state],
  );

  const handleExplore = (colony: KnownColony) => {
    // The unwired case no longer falls back to a note at the bottom of
    // the colony list (owner report Nov 13 2026: the Yes tap "doesn't
    // do anything" — the note stood screens below the tapped card).
    // ColonyDetail now answers at the card itself when exploreWired is
    // false, and only calls this when a host wired a real explore.
    if (!onExplore && !onSetRaidTarget) return;
    // GLEANING (owner Nov 13 2026): the mirror of handleRaid — a
    // glean party already forming takes the new husk as its target
    // (the engine judges it on intel); else a fresh party is fielded,
    // born bound for this husk. Either way the desk answers at the
    // party's own panel: the party takes the panel when the state
    // lands (the desk's standing rule), and the scroll walks the
    // eye there now.
    const key = colonyKey(colony.serverId, colony.id);
    const formingGlean =
      activeRaid?.status === "preparing" && activeRaid.purpose === "glean"
        ? activeRaid
        : wm?.raids.find((r) => r.status === "preparing" && r.purpose === "glean");
    if (formingGlean && onSetRaidTarget) {
      onSetRaidTarget(formingGlean.id, key);
    } else if (onExplore) {
      onExplore(colony);
    } else {
      return;
    }
    goRaidPanel();
  };

  /** Raid button on an active colony: form a party if none, then target it. */
  const handleRaid = (_colony: KnownColony, key: string) => {
    // With several parties forming, the card's Raid targets the
    // party the panel manages (what the player sees) when it is
    // still forming; else the first forming party (the standing rule).
    const preparing =
      activeRaid?.status === "preparing"
        ? activeRaid
        : wm?.raids.find((r) => r.status === "preparing");
    if (preparing) {
      if (onSetRaidTarget) onSetRaidTarget(preparing.id, key);
    } else if (onFormRaid) {
      onFormRaid();
      // Remember the target — once the party appears (server round-trip),
      // the effect below auto-sets it. No second tap needed.
      setPendingRaidTarget(key);
    }
  };

  // Auto-apply pending raid target once the new party appears.
  useEffect(() => {
    if (!pendingRaidTarget) return;
    // The just-formed party is the NEWEST untargeted forming one —
    // parties append, so search from the end or an older untargeted
    // party would steal a target meant for the new one.
    const preparing = [...(wm?.raids ?? [])]
      .reverse()
      .find((r) => r.status === "preparing" && !r.targetColonyId);
    if (preparing && onSetRaidTarget) {
      onSetRaidTarget(preparing.id, pendingRaidTarget);
      setPendingRaidTarget(null);
    }
  }, [wm?.raids, pendingRaidTarget, onSetRaidTarget]);

  return (
    <div>
      {/* THE WORLD STAGE (owner 2026-10-14 — "take the whole 'the world'
          section away… make it full screen"): the globe fills the whole
          stage between the ribbon and the nav — no banner band above it,
          no scroll column under it. The world's name lives ON the scene
          as an overlay; alerts ride as pills; and every panel that used
          to stack below opens behind the desk door as its own surface
          (the Cradle pattern: the scene is a place, business waits
          behind a door). Same stage boxes as the colony stage: ribbon +
          safe top, nav + dock + safe bottom. */}
      <div
        data-testid="world-stage"
        className="fixed inset-x-0 z-0"
        style={{
          top: "calc(var(--spacing-ribbon) + var(--safe-inset-top, 0px))",
          bottom: "calc(var(--spacing-nav) + var(--dock-h, 0px) + var(--safe-inset-bottom, 0px))",
        }}
      >
      <WorldGlobe
        fill
        state={state}
        now={now}
        focusTarget={globeFocus ?? undefined}
        waypointNonce={waypointNonce}
        onRelocateColony={onRelocateColony}
        selectedPlanetId={selectedPlanetId}
        onSelectPlanet={setSelectedPlanetId}
        enterHomeNonce={enterHomeNonce}
        onEnterArena={onEnterArena}
        onOpenWarRoom={onOpenWarRoom}
        onOpenTradingPost={onOpenTradingPost}
        onEnterBeachhead={onEnterBeachhead}
        onExploreSite={onExploreSite}
        onLaunchExpedition={onLaunchSite}
        onQueueExpedition={onQueueExpedition}
        onDropQueuedRun={onDropQueuedRun}
        onClearExplorationQueue={onClearExplorationQueue}
        onCraftSite={onCraftSite}
        onPrepareSite={onPrepareSite}
        onOpenCircuitSite={onOpenCircuitSite}
        onRaidColony={(colony, key) => {
          // Same flow as the colony list's Raid button, plus select the
          // colony in the list so its action box opens under its card —
          // the formed party and its target live in the panels below.
          // RETARGET GUARD (Nov 13 2026): when the standing party aims
          // at a DIFFERENT colony, a globe tap only selects + opens the
          // desk — retargeting is the card's confirmed act now, never a
          // silent swap from the globe.
          const preparing = wm?.raids.find((r) => r.status === "preparing");
          const standingKey = preparing?.targetColonyId
            ? colonyKey(preparing.targetServerId ?? "", preparing.targetColonyId)
            : null;
          if (!standingKey || standingKey === key) {
            handleRaid(colony, key);
          }
          setSelectedKey(key);
          setDeskFocus({ kind: "colony", key });
          setDeskOpen(true);
        }}
        onClaimHuskColony={onClaimHusk}
        onGleanColony={handleExplore}
        onRallyRaid={(raid) => {
          // The real rally button (with its respond flow) lives on the
          // raid's entry in the Incoming raids panel: snap the globe to
          // the raided site and scroll that entry into view.
          snapToRaidSite(raid.raidId);
          setDeskFocus({ kind: "raid", id: raid.raidId });
          setDeskOpen(true);
        }}
      />

      {/* STAGE OVERLAY: the world's identity + the doors, riding on the
          scene itself. pointer-events-none lets globe drags pass
          everywhere except the controls themselves. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[15] flex flex-col items-center gap-2 px-4 pb-3">
        {warnings.length > 0 && (
          <button
            type="button"
            onClick={() => { sound.click(); setDeskOpen(true); }}
            className="pointer-events-auto min-h-[44px] rounded-full border border-red-400/60 bg-red-950/80 px-4 py-2 text-[12px] font-bold text-red-100 backdrop-blur-sm"
          >
            {t("worldmap.alertWarnings", "⚠️ {n} raid warning(s) — tap to view", { n: String(warnings.length) })}
          </button>
        )}
        {raidIntel !== "none" && incomingRaids.length > 0 && (
          <button
            type="button"
            onClick={() => {
              sound.click();
              setDeskFocus({ kind: "raid", id: incomingRaids[0].raidId });
              setDeskOpen(true);
            }}
            className="pointer-events-auto min-h-[44px] rounded-full border border-red-400/60 bg-red-950/80 px-4 py-2 text-[12px] font-bold text-red-100 backdrop-blur-sm"
          >
            🚨 {t("raid.incomingTitle", "Incoming raids")} ({incomingRaids.length})
          </button>
        )}
        <div className="text-center">
          <h2 className="text-xl font-bold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            {t("world.title", "The World")}
          </h2>
          <p className="mx-auto mt-0.5 max-w-md text-[11px] leading-snug text-gray-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            {t("world.sub", "Your colonies, rival holdings, Chorus sites, and incoming raids — the globe is your workstation.")}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2">
          {onBack && backTarget ? (
            <OriginBackBar
              variant="pill"
              onBack={() => {
                sound.click();
                onBack();
              }}
              label={t("app.backTo", "Back to {place}", {
                place: t(`nav.${backTarget}`, backTarget),
              })}
            />
          ) : null}
          <button
            type="button"
            data-testid="world-desk-door"
            onClick={() => { sound.click(); setDeskOpen(true); }}
            className="pointer-events-auto min-h-[48px] rounded-full border border-white/25 bg-black/60 px-5 py-3 text-[13px] font-bold text-white backdrop-blur-sm"
          >
            🗺️ {t("worldmap.desk", "Colonies, raids & intel")}
          </button>
        </div>
      </div>
      </div>

      {/* THE DESK: every panel that used to stack under the globe, behind
          one door, in its own scrollable surface with a way back. */}
      {deskOpen && (
      <div
        data-testid="world-desk"
        role="dialog"
        aria-label={t("world.title", "The World")}
        className="fixed inset-x-0 z-30 flex flex-col bg-surf-0"
        style={{
          top: "calc(var(--spacing-ribbon) + var(--safe-inset-top, 0px))",
          bottom: "calc(var(--spacing-nav) + var(--dock-h, 0px) + var(--safe-inset-bottom, 0px))",
        }}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-3 py-2">
          <button
            type="button"
            onClick={() => { sound.click(); setDeskOpen(false); }}
            className="min-h-[44px] shrink-0 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-[13px] font-semibold text-gray-100"
          >
            ← {t("world.deskBack", "Back to the globe")}
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-bold text-white">{t("world.title", "The World")}</h2>
            <p className="line-clamp-2 text-[11px] leading-snug text-gray-400">
              {t("world.sub", "Your colonies, rival holdings, Chorus sites, and incoming raids — the globe is your workstation.")}
            </p>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 p-4">

      {/* SCOUT PROBE HOME (Hans, Oct 6 2026): probes live on the World
          page now — counts, build, in-flight status. Launching happens
          from the solar-system planet sheets (zoom − all the way out). */}
      <ProbeStation
        state={state}
        now={now}
        onBuildProbe={onBuildProbe}
        onCollectProbe={onCollectProbe}
        onBuildTier={onBuildTier}
        onGoCradle={onGoCradle}
      />

      {/* THE PROBE REPORT ARCHIVE (owner, Nov 13 2026): every collected
          report, filed by planet and date, re-openable with its doors —
          the shelf stands with the rest of the probe paperwork. */}
      <ProbeReportsShelf
        state={state}
        onFlyThere={onFlyThere}
        onRaidReport={handleReportRaid}
        onRallyReport={(serverId) => requestRallyPreset(serverId)}
      />

      {/* THE AFTER-ACTION ARCHIVE (owner, Nov 14 2026): every
          resolved operation's report, filed by planet and date,
          re-openable with its doors — GO THERE back to the target
          colony's own section among them. The probe shelf's
          sibling: the desk is where the paperwork stands. */}
      <AfterActionShelf
        state={state}
        onFlyThere={onFlyThere}
        onRaidReport={handleReportRaid}
        onRallyReport={(serverId) => requestRallyPreset(serverId)}
        onGoThereColony={(worldId, colonyId) => onGoThereOp?.({ colony: { worldId, colonyId } })}
      />

      {/* WORLD INTEL (owner 2026-10-04, WS D): planet flavor (labeled as
          flavor, never telemetry), live colony/alliance counts, and the
          Chorus reverb ladder. Alliance rows snap the globe to their turf
          via the same WS5 globeFocus mechanism as snap-to-site. */}
      <WorldIntelPanel
        state={state}
        onSnap={(lat, lon) => setGlobeFocus({ lat, lon, nonce: Date.now() })}
      />
      <header>
        <h2 className="text-lg font-bold text-white">{t("worldmap.title", "World Map")}</h2>
        <p className="mt-0.5 text-[12px] leading-relaxed text-gray-400">
          {t(
            "worldmap.intro",
            "Colonies, not sites. Every marker is named for its owner. Amber means abandoned and gleanable — but intel goes stale, and what the scouts saw is never a promise.",
          )}
        </p>
      </header>

      {/* Defender warnings — raids that touched down. */}
      {warnings.length > 0 && (
        <div className="rounded-xl border border-red-400/50 bg-red-950/40 p-3">
          {warnings.map((w) => (
            <p key={w.raidId} className="text-[12px] leading-relaxed text-red-100">
              {t("raid.warning", "⚠️ RAID INCOMING: {names} landed with {ships} ships and ~{troops} troops. Defend your colony!", {
                names: w.attackerNames.join(", "),
                ships: w.shipCount,
                troops: w.troopCount.toLocaleString(),
              })}
            </p>
          ))}
        </div>
      )}

      {/* The report Raid door's landing mark: where the aim came
          from, in one line, with its own way to clear it. */}
      {raidFocusServerId && (
        <div
          ref={raidPanelRef}
          data-testid="report-raid-focus"
          className="flex items-center justify-between gap-2 rounded-xl border border-amber-300/40 bg-amber-400/10 p-3"
        >
          <p className="text-[12px] leading-relaxed text-amber-100">
            ⚔{" "}
            {t("reports.raidFocusLine", "From the {world} report — pick a colony below and tap Raid on its card.", {
              world: planetDefById(raidFocusServerId, WORLD_CONFIG_PUBLIC.worldId)?.name ?? raidFocusServerId,
            })}
          </p>
          <button
            type="button"
            aria-label="Clear"
            onClick={() => { sound.click(); setRaidFocusServerId(null); }}
            className="shrink-0 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[12px] text-gray-200"
          >
            ✕
          </button>
        </div>
      )}

      {/* Raiding party panel */}
      <div ref={raidPanelAnchorRef}>
      <RaidPanel
        state={state}
        raid={activeRaid}
        parties={deskParties}
        onSelectParty={(id) => setDeskRaidId(id)}
        selectedColony={selected}
        selectedKey={selectedKey}
        onFormRaid={onFormRaid}
        onJoinRaid={onJoinRaid}
        onSetTarget={onSetRaidTarget}
        onClearTarget={onClearRaidTarget}
        onAssignShips={onAssignRaidShips}
        onLoadTroops={onLoadRaidTroops}
        onLoadSupplies={onLoadRaidSupplies}
        onLoadChipsets={onLoadRaidChipsets}
        onUnloadChipsets={onUnloadRaidChipsets}
        onLaunch={onLaunchRaid}
        onDeploy={onDeployRaid}
        onHireDeserters={onHireDeserters}
        onDismissDeserters={onDismissDeserters}
        onTacticalRound={onTacticalRound}
        onQuickResolveTactical={onQuickResolveTactical}
        onGoThere={onGoThereOp ? (raidId) => onGoThereOp({ raidId }) : undefined}
      />
      </div>

      {/* Incoming cross-server raids (defender warnings, owner 2026-10-03).
          Satellite-gated (owner 2026-10-04): blind (stage 0) = no evidence of
          the raid anywhere — this panel does not render. */}
      {raidIntel !== "none" && incomingRaids.length > 0 && (
        <div className="rounded-xl border border-red-500/50 bg-red-950/30 p-3">
          <h3 className="text-[12px] font-semibold text-red-200">
            ⚠️ {t("raid.incomingTitle", "Incoming raids")} ({incomingRaids.length})
          </h3>
          {incomingRaids.map((r) => {
            const etaMs = Math.max(0, (r.landsAt || now) - now);
            const etaMin = Math.floor(etaMs / 60000);
            const etaSec = Math.floor((etaMs % 60000) / 1000);
            // Stage-2 partial ship-class reveal (deterministic per raid; never
            // the full set when more than one class is present).
            const partialShips = raidIntel === "identity" ? partialShipIntel(r.shipClasses, r.raidId) : [];
            const totalClasses = new Set(r.shipClasses ?? []).size;
            const moreUnknown = totalClasses > partialShips.length;
            return (
              <div
                key={r.raidId}
                ref={(el) => {
                  raidEntryRefs.current[r.raidId] = el;
                }}
                className="mt-2 rounded-lg border border-red-400/30 bg-black/40 p-2"
              >
                {raidIntel === "presence" ? (
                  <>
                    <p className="text-[12px] font-semibold text-red-100">
                      {t("raid.unidentifiedSignature", "🚨 UNIDENTIFIED SIGNATURE")}
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-400">
                      {t("raid.inboundTo", "Inbound to")}{" "}
                      <SnapToSiteButton nodeName={raidNodeName} onSnap={() => snapToRaidSite(r.raidId)} />
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-[12px] font-semibold text-red-100">
                      {r.attackerNames.join(", ") || t("raid.unknownRaiders", "Unknown raiders")}
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-400">
                      {t("raid.incomingFrom", "from")} <span className="text-amber-200">{r.attackerWorldName}</span>
                      {raidIntel === "full" && (
                        <>
                          {" · "}{r.shipCount} {t("raid.ships", "ships")}
                          {" · ~"}{r.troopCount.toLocaleString()} {t("raid.troops", "troops")}
                        </>
                      )}
                    </p>
                    {/* WS5: the raided site is tappable at every intel stage. */}
                    <p className="mt-0.5 text-[11px] text-gray-400">
                      {t("raid.inboundTo", "Inbound to")}{" "}
                      <SnapToSiteButton nodeName={raidNodeName} onSnap={() => snapToRaidSite(r.raidId)} />
                    </p>
                    {raidIntel === "identity" && partialShips.length > 0 && (
                      <p className="mt-0.5 text-[11px] text-gray-400">
                        {t("raid.partialContacts", "Partial contacts")}:{" "}
                        <span className="text-amber-200">
                          {partialShips.map((c) => RAID_SHIP_CLASS_LABEL[c] ?? c).join(", ")}
                        </span>
                        {moreUnknown && (
                          <span className="text-red-300/70"> + {t("raid.moreUnknown", "more unknown")}</span>
                        )}
                      </p>
                    )}
                  </>
                )}
                <p className="mt-0.5 text-[11px] font-semibold text-red-300">
                  {t("raid.eta", "Touchdown in")}: {etaMin > 0 ? `${etaMin}m ` : ""}{etaSec}s
                </p>
                {/* RESPOND (owner 2026-10-04): the war band's real response is a
                 * defense rally. One per raid — a raid that already has one
                 * shows "rally active" instead. */}
                <div className="mt-2">
                  {defenseRallyRaidIds.has(r.raidId) ? (
                    <div>
                      <p className="text-[12px] font-semibold text-emerald-200">
                        {t("raid.defenseRallyActive", "🛡️ Defense rally already mustering — your war band is on it.")}
                      </p>
                      {onOpenWarBand && (
                        <button
                          type="button"
                          onClick={() => onOpenWarBand()}
                          className="mt-1 rounded-lg border border-emerald-400/40 px-3 py-1.5 text-[12px] font-semibold text-emerald-100"
                        >
                          {t("raid.openWarBand", "Open war band")}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div>
                      <button
                        type="button"
                        disabled={!!raidResponding[r.raidId]}
                        onClick={async () => {
                          if (!onRespondToRaid) return;
                          setRaidResponding((p) => ({ ...p, [r.raidId]: true }));
                          setRaidRespondError((p) => {
                            const n = { ...p };
                            delete n[r.raidId];
                            return n;
                          });
                          try {
                            const err = await onRespondToRaid({
                              raidId: r.raidId,
                              nodeName: state.playerName ?? "Home colony",
                              landsAt: r.landsAt,
                            });
                            if (err) setRaidRespondError((p) => ({ ...p, [r.raidId]: err }));
                          } finally {
                            setRaidResponding((p) => ({ ...p, [r.raidId]: false }));
                          }
                        }}
                        className="rounded-lg border border-red-400/50 bg-red-500/20 px-3 py-1.5 text-[12px] font-bold text-red-100 disabled:opacity-60"
                      >
                        {raidResponding[r.raidId]
                          ? t("raid.rallying", "⏳ Rallying…")
                          : t("raid.rallyDefense", "⚔️ Rally the defense")}
                      </button>
                      {raidRespondError[r.raidId] && (
                        <p role="status" className="mt-1 text-[11px] text-red-200">
                          {raidRespondError[r.raidId]}
                        </p>
                      )}
                      {!onRespondToRaid && (
                        <p className="mt-1 text-[11px] text-gray-500">
                          {t("raid.respondSoon", "Respond isn't wired up yet — check back soon.")}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <p className="mt-1.5 text-[10px] text-gray-500">
            {t("raid.incomingHint", "Man your defenses — the raid warning is real.")}
          </p>
        </div>
      )}

      {/* Your own colony's abandonment clock */}
      <div
        className={`rounded-xl border p-3 ${
          ownAbandoned ? "border-amber-400/50 bg-amber-400/10" : "border-white/10 bg-black/30"
        }`}
      >
        <p className="text-[12px] text-gray-300">
          {ownAbandoned ? (
            <span className="text-amber-200">
              {t("worldmap.ownAbandoned", "Your colony has gone quiet long enough to show as abandoned to others. Return and reclaim what's left.")}
            </span>
          ) : (
            <>
              {t("worldmap.ownActive", "Your colony is active.")}
              {" — "}
              <span className="text-gray-400">
                {t("worldmap.ownCountdown", "Go quiet and it abandons in {d}.", { d: abandonCountdownText(ownCountdown) })}
              </span>
            </>
          )}
        </p>
      </div>

      {/* Probe reports (odds, not guarantees) */}
      {wm && Object.keys(wm.reports).length > 0 && (
        <div className="rounded-xl border border-white/10 bg-black/30 p-3">
          <h3 className="text-[12px] font-semibold text-gray-200">{t("worldmap.reports", "Scout reports")}</h3>
          <ul className="mt-1 space-y-1 text-[11px] text-gray-400">
            {Object.values(wm.reports).map((r) => (
              <li key={r.id}>
                <Bdi dir="ltr">{r.serverId}</Bdi>
                {" — "}
                {t(
                  "worldmap.reportLine",
                  "{p} players, {c} colonies, {a} abandoned. Odds, not promises.",
                  { p: r.playerCount, c: r.colonyCount, a: r.abandonedCount },
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Colony list = the v1 world map */}
      <div className="mb-2">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t("worldmap.searchPlaceholder", "Search colonies by owner name…")}
          className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder-gray-500 outline-none focus:border-white/30"
        />
      </div>
      {colonies.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-black/20 p-6 text-center">
          <p className="text-sm text-gray-300">{t("worldmap.empty", "No colonies charted yet.")}</p>
          <p className="mt-1 text-[12px] leading-relaxed text-gray-500">
            {t(
              "worldmap.emptyHint",
              "Research scout probes in the Lab, build probes, and launch them at distant worlds. Reports reveal colony counts; landing reveals the colonies themselves.",
            )}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {colonies.map((c) => {
            const key = colonyKey(c.serverId, c.id);
            const open = selectedKey === key;
            return (
              <div
                key={key}
                ref={(el) => {
                  colonyEntryRefs.current[key] = el;
                }}
              >
                <ColonyCard
                  colony={c}
                  expanded={open}
                  onSelect={() => setSelectedKey(toggleAccordion(selectedKey, key))}
                  hasMemorial={memorialSites.has(key)}
                />
                {/* WS4 (owner 2026-10-04): the raid/glean action box opens
                    inline directly beneath its own row — wizard philosophy,
                    no scrolling to the bottom of the page. */}
                {open && (
                  <div className="mt-1.5">
                    <ColonyDetail
                      colony={c}
                      colonyKeyStr={key}
                      now={now}
                      state={state}
                      onClose={() => setSelectedKey(null)}
                      onExplore={handleExplore}
                      onRaid={handleRaid}
                      onClaimHusk={onClaimHusk}
                      standingTarget={activeRaid && activeRaid.status === "preparing" && activeRaid.purpose !== "glean" && activeRaid.targetColonyId
                        ? {
                            key: colonyKey(activeRaid.targetServerId ?? "", activeRaid.targetColonyId),
                            ownerName: activeRaid.targetOwnerName ?? "",
                            serverId: activeRaid.targetServerId ?? "",
                          }
                        : null}
                      exploreWired={!!onExplore}
                      onProbeWorld={(serverId) => {
                        setDeskOpen(false);
                        setSelectedPlanetId(serverId);
                      }}
                      onGoRaidPanel={goRaidPanel}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* The explore answer used to render here, at the bottom of the
          list, where the tapper never saw it (Nov 13 2026). It stands
          on the colony's own card (ColonyDetail), and since Nov 14
          2026 the card's Yes fields a real gleaning party — the desk
          answers at the party's panel above. */}

      <p className="text-[10px] text-gray-600">
        {t("worldmap.staleNote", "Intel stales. A colony marked abandoned may already be gleaned, reclaimed, or razed — the map remembers what it last saw.")}
      </p>

      {/* Memorials — the game's history layer (owner 2026-09-30). */}
      <div className="mt-2">
        <MemorialsView state={state} onEpitaph={onEpitaph} />
      </div>

          </div>
        </div>
      </div>
      )}

      {/* SOLAR SYSTEM planet sheet (Hans, Oct 6 2026): probe-gated intel,
          send-a-probe, and Enter for the home world only. */}
      {selectedPlanet && (
        <PlanetSheet
          planet={selectedPlanet}
          homeWorldId={WORLD_CONFIG_PUBLIC.worldId}
          state={state}
          now={now}
          onClose={() => setSelectedPlanetId(null)}
          onLaunchProbe={onLaunchProbe}
          onLaunchProbePair={onLaunchProbePair}
          onCollectProbe={onCollectProbe}
          onFlyThere={onFlyThere}
          onFlyToPost={onFlyToPost}
          onFlyHome={onFlyHome}
          onRaidReport={(serverId) => { setSelectedPlanetId(null); handleReportRaid(serverId); }}
          onRallyReport={(serverId) => requestRallyPreset(serverId)}
          onGoToResearch={() => { setSelectedPlanetId(null); onOpenLab?.(); }}
          onEnterHome={() => {
            setEnterHomeNonce((n) => n + 1);
            setSelectedPlanetId(null);
          }}
        />
      )}
    </div>
  );
}
