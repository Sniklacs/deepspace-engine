// ARENA PANEL — the arena surface (design/arena-market.md Part I §§1–3).
// Bloodless mock battles on the real engine, consensual stakes bouts, the
// public ladder. Phone-first.
//
// OWNER RULES (unmistakable):
//   • The bout mode is NEVER subtle: PRACTICE (green/calm) vs STAKES (red,
//     troops die) is labeled in huge text everywhere it matters.
//   • Stakes apply ONLY when both sides toggle on — the UI shows the
//     DERIVED effective mode before anyone commits.
//   • Artifacts and heroes are never at risk in the arena, either mode.
import { useEffect, useMemo, useState } from "react";
import type { GameState } from "../game/types";
import type { GameResult } from "../game/api";
import {
  arenaAcceptFn,
  arenaCancelFn,
  arenaChallengeFn,
  arenaDeclineFn,
  arenaDirectoryFn,
  arenaLadderFn,
  soloFlightFn,
  startBuildingTierFn,
} from "../game/api";
import { goThereFnArgs } from "./GoThereDoor";
import { BuildingTierCard } from "./BuildingTierCard";
import type { ArenaChallenge, ArenaLadderEntry, ArenaMode } from "../game/war/arena";
import { arenaModeLabel, arenaTitle } from "../game/war/arena";
import type { BattlePlan, PlannedManeuver } from "../game/war/maneuvers";
import { availableWeight } from "../game/war/troops";
import { snapshotHero } from "../game/prologue/act1-battle";
import { useT } from "./i18n/I18n";
import { Icon } from "./icons";
import { BattleSceneFullscreen } from "./BattleScene/BattleSceneFullscreen";
import { WarRoom, writeLastRun } from "./BattleScene/WarRoom";
import { buildDemoScene, type SceneBattle } from "../game/war/battle-scene-model";
import { escortHelmView } from "../game/escort";
import { squadModifierTable } from "../game/modifiers";
import { buildCommsHost } from "./comms-host";
import { crewFromHeroes } from "../game/war/battle-scene-ui-store";
import { buildFormationScene, clampLoadsToRoster, emptyWarRoomState, formationCount, type SavedFormation } from "../game/war/playbook";
import { ARENA_TIERS, arenaTierFx } from "../game/building-tiers";
import { warRoomDeleteFormationFn, warRoomSaveFormationFn, warRoomSetLockFn, allianceSaveDoctrineFn, renameSquadFn } from "../game/api";
import { allianceOf } from "../game/war/alliances";
import { wallContextualTips, wallLiveFeed, wallOracleWord, type WallContext } from "../game/war/off-the-wall";
import { cosmeticArtUrl, trimPalette } from "../game/cosmetic-art";
import { COSMETIC_BY_ID, SEASON_COSMETIC_BY_ID, type CosmeticDef } from "../game/monetization";
import { WavingBanner } from "./WavingBanner";

/** SKIN SHOW (owner order Nov 13 2026; built Nov 15 2026): the arena
 *  SHOWROOM — the colony's dress on display where the world gathers:
 *  the facade, the banner FLYING (the slice wave), the Leader's garb
 *  on its stand, the vehicle trim. Owned pieces not on show are
 *  listed by name; changing the dress happens in the Cradle Ledger's
 *  Showcase, and this room says so (Findability — never a dead end).
 *  Looks only: nothing here touches a number that plays. */
function ArenaShowroom({ state }: { state: GameState }) {
  const t = useT();
  const equips = state.entitlements.equips;
  const owned = new Set(state.entitlements.cosmetics);
  const defOf = (id?: string): CosmeticDef | null =>
    id ? (COSMETIC_BY_ID[id] ?? SEASON_COSMETIC_BY_ID[id] ?? null) : null;
  const onShow: Array<{ slot: string; def: CosmeticDef }> = [];
  for (const slot of ["cradleFacade", "banner", "leaderGarb", "vehicleTrim"] as const) {
    const def = defOf(equips[slot]);
    if (def) onShow.push({ slot, def });
  }
  const offShow = [...owned]
    .map((id) => defOf(id))
    .filter((d): d is CosmeticDef => !!d && equips[d.slot] !== d.id);
  if (owned.size === 0) {
    return (
      <div className="rounded-xl border border-line bg-surf-1/60 p-4" data-testid="arena-showroom">
        <h4 className="text-sm font-semibold text-text-1">{t("arena.showroom.title", "🏛️ The Showroom")}</h4>
        <p className="mt-0.5 text-xs text-text-3">
          {t("arena.showroom.empty", "Nothing to show yet. Cosmetics you earn or buy stand here on display — dress your colony in the Cradle Ledger's Showcase.")}
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-line bg-surf-1/60 p-4" data-testid="arena-showroom">
      <h4 className="text-sm font-semibold text-text-1">{t("arena.showroom.title", "🏛️ The Showroom")}</h4>
      <p className="mt-0.5 text-xs text-text-3">
        {t("arena.showroom.sub", "Your colony's dress, on display. Looks only — nothing in play changes. Change what shows in the Cradle Ledger's Showcase.")}
      </p>
      {onShow.length > 0 ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {onShow.map(({ slot, def }) => {
            const art = cosmeticArtUrl(def.id);
            const tp = slot === "vehicleTrim" ? trimPalette(def.id) : null;
            return (
              <div key={def.id} className="overflow-hidden rounded-lg border border-line bg-surf-2/60" data-testid={`arena-showroom-${def.id}`}>
                {slot === "banner" && art ? (
                  <WavingBanner art={art} className="h-28 w-full" />
                ) : slot === "leaderGarb" && art ? (
                  <div className="flex h-36 items-end justify-center bg-[#17181d]">
                    <img src={art} alt="" className="h-full object-contain" />
                  </div>
                ) : art ? (
                  <img src={art} alt="" className="h-28 w-full object-cover" />
                ) : (
                  <div className="flex h-28 w-full items-center justify-center bg-surf-3 text-text-3">
                    <Icon name="emblem" size={26} />
                  </div>
                )}
                <div className="p-2.5">
                  <div className="text-xs font-semibold text-text-1">{def.name}</div>
                  <div className="text-[11px] text-text-3">
                    {slot === "cradleFacade" && t("arena.showroom.facade", "The Cradle's face")}
                    {slot === "banner" && t("arena.showroom.banner", "The colony banner, flying")}
                    {slot === "leaderGarb" && t("arena.showroom.garb", "The Leader's garb, on its stand")}
                    {slot === "vehicleTrim" && t("arena.showroom.trim", "Vehicle trim")}
                    {tp && (
                      <span className="ml-1.5 inline-flex items-center gap-1 align-middle">
                        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: tp.stripe }} />
                        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: tp.lamp }} />
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-2 text-xs text-text-3">
          {t("arena.showroom.noneOn", "Nothing on show right now — put a piece on in the Cradle Ledger's Showcase and it stands here.")}
        </p>
      )}
      {offShow.length > 0 && (
        <p className="mt-3 text-[11px] leading-snug text-text-3">
          {t("arena.showroom.offShow", "Owned, not on show: {names}", {
            names: offShow.map((d) => d.name).join(" · "),
          })}
        </p>
      )}
    </div>
  );
}
import { leaderLevel } from "../game/leader-xp";
import { rosterCount } from "../game/war/troops";
import { buildSquadBookScene } from "../game/war/deploy-loadout";
import { sanitizeSquadBook } from "../game/war/squads";
import { assignedEscortId, escortCandidates } from "../game/escort";
import { battleSfx } from "../game/war/battle-sfx";
import { enterPlace, startTutorialAct } from "../game/tutorial/ui-store";
import { openGameHall } from "../game/competitions-ui-store";
import { consumeWarRoomOpenRequest, useWarRoomUI } from "../game/war-room-ui-store";
import { emptyRoster } from "../game/war/troops";

type Act = (fn: () => Promise<unknown>, label: string) => void;

type PresetId = "none" | "thrust" | "pincer" | "hammer";

function presetPlan(preset: Exclude<PresetId, "none">, pool: number): BattlePlan {
  const at = (pct: number) => Math.max(1, Math.round((pool * pct) / 100));
  const maneuvers: PlannedManeuver[] = [];
  if (preset === "thrust") {
    maneuvers.push({ id: "m-main", vector: "MAIN", enterAtMin: 0, composition: { bulwark: pool } });
  } else if (preset === "pincer") {
    maneuvers.push({ id: "m-main", vector: "MAIN", enterAtMin: 0, composition: { bulwark: at(60) } });
    maneuvers.push({ id: "m-fl", vector: "FLANK_LEFT", enterAtMin: 10, composition: { bulwark: at(20) } });
    maneuvers.push({ id: "m-fr", vector: "FLANK_RIGHT", enterAtMin: 10, composition: { bulwark: at(20) } });
  } else {
    maneuvers.push({ id: "m-main", vector: "MAIN", enterAtMin: 0, composition: { bulwark: at(50) } });
    maneuvers.push({ id: "m-rear", vector: "REAR", enterAtMin: 20, composition: { warden: at(50) } });
  }
  return { id: `arena-plan-${Date.now()}`, maneuvers };
}

/** The unmistakable mode banner — huge, color-coded, impossible to miss. */
export function ArenaModeBanner({ mode, compact = false }: { mode: ArenaMode; compact?: boolean }) {
  const t = useT();
  const stakes = mode === "stakes";
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={stakes ? "arena-mode-stakes" : "arena-mode-practice"}
      className={`flex items-center gap-3 rounded-xl border-2 px-4 ${compact ? "py-2" : "py-3"} ${
        stakes
          ? "border-red-500/80 bg-red-950/60"
          : "border-emerald-500/60 bg-emerald-950/40"
      }`}
    >
      <span className={compact ? "text-2xl" : "text-3xl"} aria-hidden="true">{stakes ? "⚔️" : "🕊️"}</span>
      <div>
        <p className={`${compact ? "text-sm" : "text-base"} font-black uppercase tracking-wide ${stakes ? "text-red-300" : "text-emerald-300"}`}>
          {stakes ? t("arena.stakesTitle", "STAKES — troops at risk") : t("arena.practiceTitle", "PRACTICE — no troop loss")}
        </p>
        <p className="text-xs text-zinc-300">
          {stakes
            ? t("arena.stakesBlurb", "Both sides agreed: troops die in this bout. Artifacts & heroes are still never at risk.")
            : t("arena.practiceBlurb", "Nobody dies. Everyone walks home. Test maneuvers and forge rolls freely.")}
        </p>
      </div>
    </div>
  );
}

/** The big stakes switch — labeled in plain words, not a subtle toggle. */
function StakesSwitch({ value, onChange, disabled = false }: {
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const t = useT();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      disabled={disabled}
      onClick={() => onChange(!value)}
      data-testid="arena-stakes-switch"
      className={`flex w-full items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-left transition ${
        value
          ? "border-red-500 bg-red-950/50"
          : "border-zinc-600 bg-zinc-900/60 hover:border-zinc-500"
      } ${disabled ? "opacity-50" : ""}`}
    >
      <span>
        <span className={`block text-sm font-black uppercase tracking-wide ${value ? "text-red-300" : "text-zinc-200"}`}>
          {value
            ? t("arena.stakesOn", "⚔️ STAKES ON — my troops are at risk")
            : t("arena.stakesOff", "🕊️ Practice — my troops are safe")}
        </span>
        <span className="block text-xs text-zinc-400">
          {value
            ? t("arena.stakesOnHint", "Troops die ONLY if the other side also flips this on.")
            : t("arena.stakesOffHint", "Flip this on to offer a real-stakes bout. Both sides must agree.")}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${value ? "bg-red-500" : "bg-zinc-600"}`}
      >
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${value ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}

function useArenaDirectory(token?: string) {
  const [colonies, setColonies] = useState<{ id: string; name: string; race: string }[]>([]);
  useEffect(() => {
    if (!token) return;
    let live = true;
    arenaDirectoryFn({ data: { token } }).then((res) => {
      if (live && res.ok && res.colonies) setColonies(res.colonies);
    }).catch(() => {});
    return () => { live = false; };
  }, [token]);
  return colonies;
}

function useArenaLadder(token?: string, refreshKey: number = 0) {
  const [ladder, setLadder] = useState<{ entries: ArenaLadderEntry[]; season: string; serverName: string } | null>(null);
  useEffect(() => {
    let live = true;
    arenaLadderFn({ data: { token } }).then((res) => {
      if (live && res.ok && res.entries) {
        setLadder({ entries: res.entries, season: res.season ?? "s1", serverName: res.serverName ?? "" });
      }
    }).catch(() => {});
    return () => { live = false; };
  }, [token, refreshKey]);
  return ladder;
}

function ChallengeForm({ state, token, directory, onDone }: {
  state: GameState;
  token?: string;
  directory: { id: string; name: string; race: string }[];
  onDone: () => void;
}) {
  const t = useT();
  const me = state.gameId ?? "";
  const spare = state.troops ? availableWeight(state.troops.home.roster) : 0;
  const heroes = useMemo(() => (state.prologue?.heroes ?? []).map((h) => ({
    id: h.id, name: h.name,
    snap: snapshotHero(h),
  })), [state]);
  const [oppId, setOppId] = useState("");
  const [troops, setTroops] = useState("");
  const [heroIds, setHeroIds] = useState<string[]>([]);
  const [preset, setPreset] = useState<PresetId>("thrust");
  const [stakes, setStakes] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  const opp = directory.find((c) => c.id === oppId) ?? null;
  const troopsN = Math.max(0, Math.trunc(Number(troops) || 0));

  async function submit() {
    if (!token || !opp || busy) return;
    setBusy(true);
    setError(null);
    try {
      const chosen = heroes.filter((h) => heroIds.includes(h.id)).map((h) => h.snap);
      const plan = preset === "none" ? null : presetPlan(preset, Math.max(1, troopsN));
      const res = await arenaChallengeFn({
        data: {
          token,
          challengedId: opp.id,
          challengedName: opp.name,
          force: { troops: troopsN, heroes: chosen, weapons: [] },
          stakes,
          plan: plan ? {
            id: plan.id,
            maneuvers: plan.maneuvers.map((m) => ({
              id: m.id, vector: m.vector, enterAtMin: m.enterAtMin, composition: m.composition,
            })),
          } : null,
        },
      }) as GameResult;
      if (!res.ok) {
        setError(res.error || t("arena.challengeFailed", "The challenge didn't go out."));
      } else {
        onDone();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-surf-2/40 p-4">
      <h4 className="text-sm font-semibold text-text-1">{t("arena.newChallenge", "Issue a challenge")}</h4>
      <label className="block text-xs text-text-2">
        {t("arena.opponent", "Opponent")}
        <select
          value={oppId}
          onChange={(e) => setOppId(e.target.value)}
          className="mt-1 w-full rounded-md border border-line bg-surf-1 px-2 py-2 text-sm text-text-1"
          data-testid="arena-opponent"
        >
          <option value="">{t("arena.pickOpponent", "Pick a colony…")}</option>
          {directory.filter((c) => c.id !== me).map((c) => (
            <option key={c.id} value={c.id}>{c.name} · {c.race}</option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs text-text-2">
          {t("arena.troops", "Troops (weight)")} — {t("arena.spare", "{n} spare", { n: spare })}
          <input
            type="number" min={0} max={spare} value={troops}
            onChange={(e) => setTroops(e.target.value)}
            className="mt-1 w-full rounded-md border border-line bg-surf-1 px-2 py-2 text-sm text-text-1"
            data-testid="arena-troops"
          />
        </label>
        <label className="block text-xs text-text-2">
          {t("arena.plan", "Battle plan")}
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value as PresetId)}
            className="mt-1 w-full rounded-md border border-line bg-surf-1 px-2 py-2 text-sm text-text-1"
          >
            <option value="thrust">{t("arena.planThrust", "Main thrust")}</option>
            <option value="pincer">{t("arena.planPincer", "Pincer")}</option>
            <option value="hammer">{t("arena.planHammer", "Hammer & anvil")}</option>
            <option value="none">{t("arena.planNone", "No plan — straight fight")}</option>
          </select>
        </label>
      </div>
      {heroes.length > 0 && (
        <fieldset>
          <legend className="text-xs text-text-2">{t("arena.heroes", "Heroes (max 5 — proving ground: their artifacts ride along, zero risk)")}</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {heroes.map((h) => (
              <label key={h.id} className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${heroIds.includes(h.id) ? "border-ember text-ember-soft" : "border-line text-text-2"}`}>
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={heroIds.includes(h.id)}
                  onChange={() => setHeroIds((p) => p.includes(h.id) ? p.filter((x) => x !== h.id) : p.length < 5 ? [...p, h.id] : p)}
                />
                {h.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <StakesSwitch value={stakes} onChange={setStakes} />
      {error && <p className="text-xs text-red-400" role="alert">{error}</p>}
      <button
        type="button"
        onClick={() => {
          if (busy) return;
          if (!opp) {
            setHint(t("arena.hintNoOpponent", "Pick an opponent first — choose who you're challenging."));
            return;
          }
          if (!troopsN && heroIds.length === 0) {
            setHint(t("arena.hintNoForce", "Bring troops or heroes — a challenge needs a force to fight with."));
            return;
          }
          setHint(null);
          submit();
        }}
        data-testid="arena-issue"
        className="w-full rounded-lg bg-ember px-4 py-2.5 text-sm font-bold text-black hover:brightness-110"
      >
        {busy ? t("arena.issuing", "Sending…") : t("arena.issue", "Issue the challenge")}
      </button>
      {hint && <p className="text-xs text-amber-200">{hint}</p>}
      <p className="text-[11px] text-text-3">
        {t("arena.lockNote", "Your troops lock the moment you challenge — they can't be spent while the proposal stands. Decline or expiry frees them.")}
      </p>
    </div>
  );
}

function IncomingCard({ c, state, token, onAction }: {
  c: ArenaChallenge; state: GameState; token?: string; onAction: Act;
}) {
  const t = useT();
  const spare = state.troops ? availableWeight(state.troops.home.roster) : 0;
  const heroes = useMemo(() => (state.prologue?.heroes ?? []).map((h) => ({
    id: h.id, name: h.name, snap: snapshotHero(h),
  })), [state]);
  const [open, setOpen] = useState(false);
  const [troops, setTroops] = useState("");
  const [heroIds, setHeroIds] = useState<string[]>([]);
  const [stakes, setStakes] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const troopsN = Math.max(0, Math.trunc(Number(troops) || 0));
  const effective: ArenaMode = c.challengerStakes && stakes ? "stakes" : "bloodless";

  async function accept() {
    if (!token || busy) return;
    setBusy(true);
    setError(null);
    try {
      const chosen = heroes.filter((h) => heroIds.includes(h.id)).map((h) => h.snap);
      const res = await arenaAcceptFn({
        data: { token, challengeId: c.id, force: { troops: troopsN, heroes: chosen, weapons: [] }, stakes },
      }) as GameResult;
      if (!res.ok) setError(res.error || t("arena.acceptFailed", "Couldn't accept."));
      else setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-amber-500/40 bg-surf-2/40 p-4" data-testid="arena-incoming">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-text-1">
            {t("arena.challengedBy", "{name} challenges you", { name: c.challengerName })}
          </p>
          <p className="text-xs text-text-2">
            {t("arena.brings", "Brings {t} troop weight{heroes}", {
              t: c.challengerForce.troops,
              heroes: c.challengerForce.heroSquad.length > 0 ? t("arena.withHeroes", " + {n} heroes", { n: c.challengerForce.heroSquad.length }) : "",
            })}
            {" · "}{new Date(c.expiresAt).toLocaleDateString()}
          </p>
        </div>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase ${c.challengerStakes ? "border-red-500 text-red-300" : "border-emerald-600 text-emerald-300"}`}>
          {c.challengerStakes ? t("arena.wantsStakes", "Wants stakes") : t("arena.wantsPractice", "Practice")}
        </span>
      </div>
      {!open ? (
        <div className="mt-3 flex gap-2">
          <button
            type="button" onClick={() => setOpen(true)}
            className="flex-1 rounded-lg bg-ember px-3 py-2 text-sm font-bold text-black hover:brightness-110"
            data-testid="arena-accept-open"
          >
            {t("arena.answer", "Answer")}
          </button>
          <button
            type="button"
            onClick={() => token && onAction(() => arenaDeclineFn({ data: { token, challengeId: c.id } }), "decline")}
            className="rounded-lg border border-line px-3 py-2 text-sm text-text-2 hover:text-text-1"
            data-testid="arena-decline"
          >
            {t("arena.decline", "Decline")}
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-3 border-t border-line pt-3">
          <ArenaModeBanner mode={effective} compact />
          <p className="text-xs text-text-2">
            {t("arena.effectiveMode", "Effective mode: {mode}. {detail}", {
              mode: arenaModeLabel(effective),
              detail: effective === "stakes"
                ? t("arena.effectiveStakes", "You both flipped it on — troops die.")
                : t("arena.effectivePractice", "At least one side stays bloodless — nobody dies."),
            })}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-text-2">
              {t("arena.troops", "Troops (weight)")} — {spare} {t("arena.spareShort", "spare")}
              <input
                type="number" min={0} max={spare} value={troops}
                onChange={(e) => setTroops(e.target.value)}
                className="mt-1 w-full rounded-md border border-line bg-surf-1 px-2 py-2 text-sm text-text-1"
              />
            </label>
            <div className="text-xs text-text-2">
              <span className="mb-1 block">{t("arena.heroesShort", "Heroes (max 5)")}</span>
              <div className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
                {heroes.map((h) => (
                  <label key={h.id} className={`flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${heroIds.includes(h.id) ? "border-ember text-ember-soft" : "border-line text-text-3"}`}>
                    <input
                      type="checkbox" className="sr-only" checked={heroIds.includes(h.id)}
                      onChange={() => setHeroIds((p) => p.includes(h.id) ? p.filter((x) => x !== h.id) : p.length < 5 ? [...p, h.id] : p)}
                    />
                    {h.name}
                  </label>
                ))}
                {heroes.length === 0 && <span className="text-text-3">{t("arena.noHeroes", "No heroes yet.")}</span>}
              </div>
            </div>
          </div>
          <StakesSwitch value={stakes} onChange={setStakes} />
          {error && <p className="text-xs text-red-400" role="alert">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                if (busy) return;
                if (!troopsN && heroIds.length === 0) {
                  setHint(t("arena.hintNoForce", "Bring troops or heroes — a challenge needs a force to fight with."));
                  return;
                }
                setHint(null);
                accept();
              }}
              data-testid="arena-accept-confirm"
              className="flex-1 rounded-lg bg-ember px-3 py-2 text-sm font-bold text-black hover:brightness-110"
            >
              {busy ? t("arena.accepting", "Marching…") : effective === "stakes"
                ? t("arena.acceptStakes", "Accept — TO BATTLE, troops at risk")
                : t("arena.acceptPractice", "Accept — practice bout")}
            </button>
            <button
              type="button" onClick={() => setOpen(false)}
              className="rounded-lg border border-line px-3 py-2 text-sm text-text-2"
            >
              {t("arena.back", "Back")}
            </button>
          </div>
          {hint && <p className="text-xs text-amber-200">{hint}</p>}
        </div>
      )}
    </div>
  );
}

export default function ArenaPanel({ state, token, onAction, onGoToBarracks, onPracticeLaunched, onGoToCradle, onEnterBattle }: {
  state: GameState;
  token?: string;
  onAction: Act;
  /** THE BATTLE DOOR for the War Room's Operations board (owner,
   *  Nov 13 2026): play.tsx walks the battle-entry path
   *  (requestBattleEntry + the Battles tab) — the same door the
   *  Battles window's Join walks. Absent → the board's battle rows
   *  render read-only. */
  onEnterBattle?: (battleId: string) => void;
  /** The muster note's Go button walks to the Barracks (the troops
   *  tab) to muster. Absent → the note still explains itself in one
   *  line, just without the walk. */
  onGoToBarracks?: () => void;
  /** BUILDING TIERS: the Arena tier gate's Go walks to the Cradle. */
  onGoToCradle?: () => void;
  /** THE BARRACKS HERO (owner revision 2026-10-22): practice launches
   *  are client-side scene builds — this reports each run so the hero
   *  holding the Barracks gains his training experience server-side.
   *  Absent → runs still run; they just season nobody on record. */
  onPracticeLaunched?: () => void;
}) {
  const t = useT();
  const me = state.gameId ?? "";
  // THE BARRACKS HERO (owner revision 2026-10-22): who holds the
  // Barracks — the ONE assignment system's "barracks" post (escort.ts,
  // since the merge). His name rides the War Room's authority line and
  // the Dream gate reads his seasoning when the squad book deploys.
  const barracksHolderId = assignedEscortId(state, "barracks");
  const barracksHeroName = barracksHolderId
    ? (escortCandidates(state).find((h) => h.id === barracksHolderId)?.name ?? barracksHolderId)
    : null;
  const directory = useArenaDirectory(token);
  const [ladderTick, setLadderTick] = useState(0);
  const ladder = useArenaLadder(token, ladderTick);
  const [showForm, setShowForm] = useState(false);
  const [showScene, setShowScene] = useState(false);
  // WAR ROOM (owner 2026-10-06): the formation library + arena workbench.
  // Deploy-my-loadout now launches from the war room's Deploy tab —
  // quick-pick of locked-down formations (+ last run). Bloodless: deploying
  // never musters, moves, or loses troops.
  const [showWarRoom, setShowWarRoom] = useState(false);
  // THE DOOR OPENS FOR EVERYONE (owner's locked room, Oct 24 2026):
  // until today an empty roster turned this button into a gate — the
  // press only explained "Muster troops in the Barracks first" and the
  // room NEVER opened, so an exploration-first player (the owner's own
  // fresh-account run) had never once seen the Wall. The room's reading
  // half — the Playbook, the Wall, Learn — needs no troops, and its
  // benches already speak in deficits. So: the door opens for everyone;
  // the muster note below stands as INFORMATION (with its Go button),
  // not as a lock. The squads button still nudges the note — deploying
  // real squads genuinely needs a roster.
  const [warRoomGateHint, setWarRoomGateHint] = useState(false);
  // OTHER DOORS (game/war-room-ui-store): the globe's search index and
  // the Barracks file an open request and switch here; this host —
  // the room's one home — consumes it and raises the room.
  const warRoomUI = useWarRoomUI();
  useEffect(() => {
    if (warRoomUI.openRequested && consumeWarRoomOpenRequest()) {
      setShowScene(false);
      setDeployScene(null);
      setShowWarRoom(true);
    }
  }, [warRoomUI.openRequested]);
  // FIRST-VISIT WALKTHROUGH (owner 2026-10-17): the Battles tab is
  // war-gated, so for many players the War Room — opened here — is the
  // first war surface they ever enter. Opening it introduces the
  // Battles & War Room place, once, through the school's gate.
  useEffect(() => {
    if (showWarRoom) enterPlace("battles");
  }, [showWarRoom]);
  const [deployScene, setDeployScene] = useState<SceneBattle | null>(null);
  const roster = state.troops?.home.roster ?? null;
  const rosterSize = roster ? rosterCount(roster) : 0;
  // The room reads an empty roster as an empty bench, never as a lock.
  const effectiveRoster = roster ?? emptyRoster();
  const warRoom = state.warRoom ?? emptyWarRoomState();
  // OFF THE WALL (design/war-room-walls.md): the chalkboard hallway's live
  // feed — the player's real battle ledger, meters, and race Oracle,
  // recomputed whenever the state underneath it moves.
  const wall = useMemo(() => {
    const wallCtx: WallContext = {
      me: state.gameId ?? me,
      battles: state.battles ?? [],
      chorusAttention: state.chorusAttention ?? 0,
      corruption: state.corruption ?? 0,
      now: Date.now(),
    };
    const feed = wallLiveFeed(wallCtx);
    return {
      feed,
      tips: wallContextualTips(wallCtx, feed),
      oracle: wallOracleWord(state.race, wallCtx.now),
      now: wallCtx.now,
    };
  }, [state.battles, state.chorusAttention, state.corruption, state.gameId, state.race, me]);
  const myLeaderLevel = Math.max(
    1,
    ...state.leaders.filter((l) => l.status === "active").map((l) => leaderLevel(l)),
  );

  /** Launch a formation onto the field (bloodless practice). */
  const launchFormation = (formation: SavedFormation, grade: Parameters<typeof buildFormationScene>[2]) => {
    const clamped: SavedFormation = { ...formation, loads: clampLoadsToRoster(formation.loads, effectiveRoster) };
    if (formationCount(clamped) === 0) return;
    battleSfx.attach(); // user gesture — wake the war
    setDeployScene(
      buildFormationScene(clamped, { attackerName: me || "Warlord", nowMs: Date.now() }, grade),
    );
    onPracticeLaunched?.(); // a practice formation run under the Barracks hero's eye seasons him
    writeLastRun(state.gameId ?? me, {
      name: clamped.name,
      playId: clamped.playId,
      loads: clamped.loads,
      slotMeta: clamped.slotMeta,
      grade: grade ?? 3,
      at: Date.now(),
    });
    setShowWarRoom(false);
  };
  const challenges = useMemo(() => state.arenaChallenges ?? [], [state]);
  const bouts = useMemo(() => state.arenaBouts ?? [], [state]);

  const incoming = challenges.filter((c) => c.challengedId === me && c.state === "proposed");
  const outgoing = challenges.filter((c) => c.challengerId === me && (c.state === "proposed" || c.state === "accepted" || c.state === "active"));
  const recent = [...bouts].sort((a, b) => b.at - a.at).slice(0, 8);

  return (
    <section aria-label={t("arena.title", "The Arena")} className="space-y-4 rounded-xl border border-line bg-surf-1/60 p-4" data-testid="arena-panel">
      <div className="relative overflow-hidden rounded-xl border border-line">
        <img src="/art/battles/battle-siege.webp" alt="" aria-hidden="true" loading="lazy"
          className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#07070c] via-[#07070c]/60 to-[#07070c]/20" />
        <div className="relative p-4">
          <h3 className="flex items-center gap-2 text-lg font-bold text-white">
            <Icon name="sword" size={20} /> {t("arena.title", "The Arena")}
          </h3>
          <p className="mt-1 max-w-xl text-xs text-zinc-300">
            {t("arena.intro", "Bloodless mock battles on the real engine — practice maneuvers, test forge rolls, climb the ladder. Flip the stakes switch for real troop loss, but only ever by mutual agreement.")}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <ArenaModeBanner mode="bloodless" compact />
        <ArenaModeBanner mode="stakes" compact />
      </div>

      {/* BUILDING TIERS (§12): the Arena's own house card — its ladder
          buys PRACTICE headroom only (grades, film, fields); live
          battles and XP never read it. The grade gate itself lives on
          the War Room's dial. */}
      <BuildingTierCard
        state={state}
        now={Date.now()}
        buildingId="arena"
        onRaise={() => { if (token) void onAction(() => startBuildingTierFn({ data: { token, buildingId: "arena" } }), "build"); }}
        onGoCradle={onGoToCradle}
      />

      {/* THE GAME HALL DOOR (owner 2026-10-17): the Arena is the
          competitions' home floor, so the Hall's front door stands here —
          the season's twelve games, the twelve banner poles, the season
          boards, and the Book. Button Law: raised, filled, bordered,
          ≥44px, pressed state. */}
      <button
        type="button"
        onClick={() => openGameHall()}
        data-testid="arena-game-hall-door"
        aria-haspopup="dialog"
        className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-violet-300/40 bg-violet-400/10 px-4 py-3 text-left shadow-[0_2px_10px_rgba(167,139,250,0.20)] transition-all hover:bg-violet-400/20 active:scale-[0.99] active:brightness-90"
      >
        <span>
          <span className="block text-sm font-bold text-violet-100">
            🏆 {t("hall.arenaDoorTitle", "The Game Hall")}
          </span>
          <span className="block text-xs text-text-3">
            {t("hall.arenaDoorBlurb", "The season's twelve games, the twelve banner poles, the season boards — and the Book, where every game's top three are carved forever.")}
          </span>
        </span>
        <span aria-hidden="true" className="shrink-0 text-lg text-violet-200">→</span>
      </button>

      {/* SKIN SHOW (Nov 15 2026): the showroom stands on the arena's
          floor beside the Game Hall door — the dress on display
          where the world gathers. */}
      <ArenaShowroom state={state} />

      {/* PROVING GROUND (owner 2026-10-05): the 2D battle scene lives on the
          Arena tab — the arena is bloodless mock battles on the real engine,
          so the practice scene belongs here, one tap away, not behind the
          war-gated Battles tab. Observe-only in P1. */}
      <div className="rounded-xl border border-line bg-surf-1/60 p-4" data-testid="arena-proving-ground">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-text-1">
              {t("arena.provingGround", "🎬 Proving ground")}
            </h4>
            <p className="mt-0.5 text-xs text-text-3">
              {t(
                "arena.provingGroundBlurb",
                "Watch a practice battle play out on the real engine — approach, touchdown, first contact, weapons free. Observe only.",
              )}
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              battleSfx.attach(); // user gesture — wake the war so the approach stinger lands
              setDeployScene(null);
              if (!showScene) onPracticeLaunched?.(); // opening the proving ground starts a practice run
              setShowScene((s) => !s);
            }}
            data-testid="arena-watch-scene"
            className="flex min-h-[44px] shrink-0 items-center justify-center rounded-lg border border-amber-400/40 bg-black/60 px-4 text-xs font-semibold uppercase tracking-wider text-amber-200 hover:bg-black/80"
          >
            {showScene
              ? t("arena.hideScene", "Hide scene")
              : t("arena.watchScene", "Watch practice battle")}
          </button>
          <button
            type="button"
            onClick={() => {
              // THE DOOR OPENS FOR EVERYONE (Oct 24 2026): no roster
              // condition stands here any more — see the note at
              // showWarRoom's declaration. The muster note below is
              // information, not a lock.
              setShowScene(false);
              setDeployScene(null);
              setShowWarRoom((s) => !s);
            }}
            data-testid="arena-war-room"
            className="flex min-h-[44px] shrink-0 items-center justify-center rounded-lg border border-amber-400/40 bg-black/60 px-4 text-xs font-semibold uppercase tracking-wider text-amber-200 hover:bg-black/80"
          >
            🛡️ War Room
          </button>
          <button
            type="button"
            onClick={() => {
              if (!roster || rosterSize === 0) {
                // Squads genuinely need a roster (unlike the War Room,
                // which now opens for everyone): the button stays, the
                // tap lights the standing muster note + Go below.
                setWarRoomGateHint(true);
                return;
              }
              battleSfx.attach();
              setWarRoomGateHint(false);
              setShowScene(false);
              setShowWarRoom(false);
              setDeployScene(
                buildSquadBookScene(
                  sanitizeSquadBook(state.squads),
                  roster,
                  {
                    attackerName: me || "Warlord",
                    nowMs: Date.now(),
                  },
                  state,
                ),
              );
              onPracticeLaunched?.(); // the squad book drills under the Barracks hero's eye
            }}
            data-testid="arena-deploy-squads"
            className="flex min-h-[44px] shrink-0 items-center justify-center rounded-lg border border-amber-400/40 bg-black/60 px-4 text-xs font-semibold uppercase tracking-wider text-amber-200 hover:bg-black/80"
          >
            {t("squads.deploy", "Deploy your squads")}
          </button>
          <button
            type="button"
            onClick={() => {
              battleSfx.attach();
              setShowScene(false);
              setDeployScene(null);
              startTutorialAct("battle");
            }}
            data-testid="arena-guided-battle"
            className="flex min-h-[44px] shrink-0 items-center justify-center rounded-lg border border-amber-400/40 bg-black/60 px-4 text-xs font-semibold uppercase tracking-wider text-amber-200 hover:bg-black/80"
          >
            {t("arena.guidedBattle", "🎓 Guided first battle")}
          </button>
          </div>
        </div>
        {(!roster || rosterSize === 0) && (
          <div className={`mt-3 ${warRoomGateHint ? "rounded-lg ring-1 ring-amber-300/60" : ""}`} data-testid="arena-war-room-gate">
            <p className="text-xs text-amber-200">
              {t("arena.warRoomGateHint", "Muster troops in the Barracks first.")}
            </p>
            {onGoToBarracks && (
              <button
                type="button"
                onClick={() => onGoToBarracks()}
                data-testid="arena-war-room-go-barracks"
                className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-lg border border-amber-400/40 bg-amber-400/15 px-4 text-xs font-semibold uppercase tracking-wider text-amber-100 hover:bg-amber-400/25"
              >
                {t("arena.warRoomGoBarracks", "Go to the Barracks →")}
              </button>
            )}
          </div>
        )}
        {showWarRoom && (
          <WarRoom
            roster={effectiveRoster}
            warRoom={warRoom}
            leaderLevel={myLeaderLevel}
            gameId={state.gameId ?? me}
            raceId={state.race}
            wall={wall}
            barracksHeroName={barracksHeroName}
            practiceMaxGrade={arenaTierFx(state).practiceMaxGrade}
            gradeUnlockTier={(g) => {
              const i = ARENA_TIERS.practiceMaxGrade.findIndex((m) => m >= g);
              return i >= 0 ? i + 1 : null;
            }}
            onClose={() => setShowWarRoom(false)}
            onSaveFormation={(draft) =>
              onAction(
                () =>
                  warRoomSaveFormationFn({
                    data: {
                      token: token!,
                      id: draft.id,
                      name: draft.name,
                      playId: draft.playId,
                      loads: draft.loads as Record<string, { type: string; tier: number; count: number }[]>,
                      slotMeta: draft.slotMeta as Record<string, { name?: string }> | undefined,
                      replayId: draft.replayId,
                      locked: draft.locked,
                    },
                  }),
                "war room",
              )
            }
            onDeleteFormation={(id) =>
              onAction(() => warRoomDeleteFormationFn({ data: { token: token!, id } }), "war room")
            }
            onToggleLock={(id, locked) =>
              onAction(() => warRoomSetLockFn({ data: { token: token!, id, locked } }), "war room")
            }
            onDeployFormation={(formation, grade) => launchFormation(formation, grade)}
            squads={sanitizeSquadBook(state.squads)}
            onRenameSquad={(vector, name) =>
              onAction(() => renameSquadFn({ data: { token: token!, vector, name } }), "squad name")
            }
            rally={me && allianceOf(state, me) ? {
              state,
              now: Date.now(),
              alliance: allianceOf(state, me)!,
              token,
              onAction,
            } : null}
            ops={{
              state,
              onEnterBattle: onEnterBattle
                ? (battleId) => {
                    setShowWarRoom(false);
                    onEnterBattle(battleId);
                  }
                : undefined,
              onGoHome: onGoToCradle
                ? () => {
                    setShowWarRoom(false);
                    onGoToCradle();
                  }
                : undefined,
              // GO THERE (owner, Nov 14 2026): the board's third
              // door — the man himself flies out to the party
              // through the panel's own action plumbing; the
              // engine resolves the destination from the
              // operation's record.
              onGoThere: token
                ? (dest) => {
                    setShowWarRoom(false);
                    onAction(() => soloFlightFn({ data: { token, ...goThereFnArgs(dest) } }), "go there");
                  }
                : undefined,
            }}
          />
        )}
        {deployScene && (() => {
          const alliance = me ? allianceOf(state, me) : null;
          return (
          <BattleSceneFullscreen
            scene={deployScene}
            crew={crewFromHeroes(state.prologue?.heroes)}
            escort={escortHelmView(state)} squadModifiers={squadModifierTable(state)}
            commsHost={buildCommsHost(state, token, onAction)}
            onClose={() => { setDeployScene(null); }}
            onSaveFormation={(draft) =>
              onAction(
                () =>
                  warRoomSaveFormationFn({
                    data: {
                      token: token!,
                      name: draft.name,
                      playId: draft.playId,
                      loads: draft.loads as Record<string, { type: string; tier: number; count: number }[]>,
                      slotMeta: draft.slotMeta as Record<string, { name?: string }> | undefined,
                      replayId: draft.replayId,
                      locked: true,
                    },
                  }),
                "war room",
              )
            }
            onSaveDoctrine={(draft) =>
              onAction(
                () =>
                  allianceSaveDoctrineFn({
                    data: {
                      token: token!,
                      allianceId: alliance?.id ?? "",
                      name: draft.name,
                      playId: draft.playId,
                      loads: draft.loads as Record<string, { type: string; tier: number; count: number }[]>,
                      slotMeta: draft.slotMeta as Record<string, { name?: string }> | undefined,
                      replay: draft.replay,
                      battleName: draft.battleName,
                      victor: draft.victor,
                      durationS: draft.durationS,
                      killsAttacker: draft.killsAttacker,
                      killsDefender: draft.killsDefender,
                    },
                  }),
                "doctrine",
              )
            }
          />
          );
        })()}
        {showScene && (
          <BattleSceneFullscreen scene={buildDemoScene(Date.now())} onClose={() => setShowScene(false)} crew={crewFromHeroes(state.prologue?.heroes)} escort={escortHelmView(state)} squadModifiers={squadModifierTable(state)} commsHost={buildCommsHost(state, token, onAction)} attackerRace={state.race} defenderRace="chorus" />
        )}
      </div>

      {incoming.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-text-1">{t("arena.incoming", "Incoming challenges ({n})", { n: incoming.length })}</h4>
          {incoming.map((c) => (
            <IncomingCard key={c.id} c={c} state={state} token={token} onAction={onAction} />
          ))}
        </div>
      )}

      {outgoing.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-semibold text-text-1">{t("arena.outgoing", "Your open challenges")}</h4>
          {outgoing.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surf-2/40 px-3 py-2">
              <div className="text-xs text-text-2">
                <span className="font-semibold text-text-1">{c.challengedName}</span>
                {" · "}{c.state === "active" ? t("arena.fighting", "fighting now") : c.state === "accepted" ? t("arena.mustering", "mustering…") : t("arena.waiting", "waiting")}
                {" · "}{c.challengerStakes ? t("arena.youStakes", "you offered stakes") : t("arena.youPractice", "you offered practice")}
              </div>
              {c.state === "proposed" && (
                <button
                  type="button"
                  onClick={() => token && onAction(() => arenaCancelFn({ data: { token, challengeId: c.id } }), "cancel")}
                  className="rounded-md border border-line px-2 py-1 text-xs text-text-2 hover:text-text-1"
                >
                  {t("arena.cancel", "Cancel")}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {!showForm ? (
        <button
          type="button" onClick={() => setShowForm(true)}
          className="w-full rounded-lg border-2 border-dashed border-line px-4 py-3 text-sm font-semibold text-text-2 hover:border-ember hover:text-text-1"
          data-testid="arena-new"
        >
          {t("arena.newChallengeCta", "+ Issue a challenge")}
        </button>
      ) : (
        <ChallengeForm
          state={state} token={token} directory={directory}
          onDone={() => { setShowForm(false); }}
        />
      )}

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-sm font-semibold text-text-1">
            {t("arena.ladder", "Ladder{season}", { season: ladder ? ` — ${ladder.season}` : "" })}
          </h4>
          <button
            type="button" onClick={() => setLadderTick((x) => x + 1)}
            className="rounded-md border border-line px-2 py-1 text-xs text-text-2 hover:text-text-1"
          >
            {t("arena.refresh", "Refresh")}
          </button>
        </div>
        {!ladder ? (
          <p className="text-xs text-text-3">{t("arena.ladderLoading", "Reading the standings…")}</p>
        ) : ladder.entries.length === 0 ? (
          <p className="text-xs text-text-3">
            {t("arena.ladderEmpty", "No bouts yet this season. The first legend of the ladder is still unwritten — issue a challenge.")}
          </p>
        ) : (
          <ol className="space-y-1.5">
            {ladder.entries.slice(0, 25).map((e, i) => {
              const title = arenaTitle(i + 1, ladder.serverName);
              const isMe = e.colonyId === me;
              return (
                <li
                  key={e.colonyId}
                  className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${isMe ? "border-ember/60 bg-ember/5" : "border-line bg-surf-2/40"}`}
                >
                  <span className="w-7 shrink-0 text-center text-sm font-black text-text-2">#{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-text-1">
                      {e.colonyName}
                      {title && <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">{title}</span>}
                    </p>
                    <p className="text-[11px] text-text-3">
                      {t("arena.record", "{w}W–{l}L{draws}", { w: e.wins, l: e.losses, draws: e.draws > 0 ? `–${e.draws}D` : "" })}
                      {e.stakesWins + e.stakesLosses > 0 && (
                        <span className="text-red-300/90">
                          {" · "}{t("arena.stakesRecord", "{w}W–{l}L hardcore", { w: e.stakesWins, l: e.stakesLosses })}
                        </span>
                      )}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <p className="mt-2 text-[11px] text-text-3">
          {t("arena.ladderNote", "Seasonal titles are cosmetic — bragging rights only. The ladder resets each season.")}
        </p>
      </div>

      {recent.length > 0 && (
        <div>
          <h4 className="mb-2 text-sm font-semibold text-text-1">{t("arena.recent", "Your recent bouts")}</h4>
          <ul className="space-y-1.5">
            {recent.map((b) => {
              const won = b.winnerId === me;
              const lost = b.winnerId !== null && b.winnerId !== me;
              const foe = b.aId === me ? b.bName : b.aName;
              return (
                <li key={b.boutId} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surf-2/40 px-3 py-2 text-xs">
                  <span className="text-text-2">
                    {t("arena.vs", "vs {name}", { name: foe })}
                    {" · "}<span className={b.mode === "stakes" ? "font-bold text-red-300" : "text-emerald-300"}>
                      {b.mode === "stakes" ? t("arena.modeStakesShort", "STAKES") : t("arena.modePracticeShort", "practice")}
                    </span>
                  </span>
                  <span className={`font-bold uppercase ${won ? "text-emerald-300" : lost ? "text-red-300" : "text-text-3"}`}>
                    {won ? t("arena.won", "Won") : lost ? t("arena.lost", "Lost") : t("arena.drew", "Draw")}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
