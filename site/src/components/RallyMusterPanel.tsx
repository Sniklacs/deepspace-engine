// ============================================================================
// MUSTER RALLIES — the surface (owner, Nov 11 2026; game/war/rally-muster.ts).
//
// Hans's physical rally, three faces in one file:
//   · RallyMusterPanel — the board section (mounted on the Alliance page
//     beside the legacy rally board): plain notices, the creation form
//     (location list FIRST — colony + nameable waypoints — confirmed
//     before anything starts), and every open muster rally of the
//     alliance with its join door.
//   · RallyDetail — one rally whole: the live roster with EVERY member's
//     forces (everybody knows what everybody is bringing), the clock
//     while it musters, NO timer in the field, and the controls each
//     role holds (check in / join / leave / rejoin / kick / disband /
//     leader close). The rally WINDOW (windows/RallyWindowBody) renders
//     this same detail — one truth, two frames.
//   · The comms tie is stated where it binds: a member is on the rally's
//     comms channel for exactly as long as he is in the rally.
//
// Strings ride the t() fallback pattern (English in place) — the rally.*
// keys are listed in the build checkpoint for the catalogue pass.
// ============================================================================
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useT } from "./i18n/I18n";
import type { GameState } from "../game/types";
import type { Alliance } from "../game/war/alliances";
import { memberRole } from "../game/war/alliances";
import type { Rally } from "../game/war/rallies";
import {
  MUSTER_PRESET_MINUTES,
  crossWorldColonyOptions,
  crossWorldWorlds,
  musterManifestFor,
  musterPlaceOptions,
  musterPresetOptions,
  rallyNoticesOf,
  rallyNoticeText,
} from "../game/war/rally-muster";
import {
  clearRallyPreset,
  rallyPresetServerSnapshot,
  rallyPresetSnapshot,
  subscribeRallyEntry,
} from "../game/rally-entry";
import { snapshotHero } from "../game/prologue/act1-battle";
import type { BattleHeroSnapshot } from "../game/war/war-types";
import {
  rallyMusterArriveFn,
  rallyMusterCreateFn,
  rallyMusterDisbandFn,
  rallyMusterJoinFn,
  rallyMusterKickFn,
  rallyMusterLeaderCloseFn,
  rallyMusterLeaveFn,
  rallyMusterRejoinFn,
  soloFlightFn,
} from "../game/api";
import GoThereDoor from "./GoThereDoor";
import { openWindow } from "../game/windows/window-store";
import type { GameResult } from "../game/api";

type Act = (fn: () => Promise<GameResult>, label: string) => void;

function clockLabel(ms: number): string {
  if (ms <= 0) return "0:00";
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${String(m % 60).padStart(2, "0")}m`;
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export function RallyDetail({ state, now, me, rally, token, onAction }: {
  state: GameState;
  now: number;
  me: string;
  rally: Rally;
  token?: string;
  onAction: Act;
}) {
  const t = useT();
  const [troops, setTroops] = useState("50");
  const [presetId, setPresetId] = useState("");
  const post = (fn: () => Promise<GameResult>, label: string) => { if (token) onAction(fn, label); };
  const m = rally.muster!;
  const mine = rally.pledges.find((p) => p.colonyId === me);
  const isCaller = rally.callerId === me;
  const myAlliance = Object.values(state.alliances ?? {}).find((a) => a.id === rally.allianceId);
  const iLead = myAlliance ? memberRole(myAlliance, me) === "leader" : false;
  // THE JOIN MANIFEST + DOCTRINE LADDER (owner, Nov 12 2026): the
  // presets this member may pick (personal formations; alliance
  // doctrines only with the permission), the plan hero's real
  // snapshot when a personal plan is picked, and the full ledger —
  // loaded and NOT loaded — read from his own save before he commits.
  const presets = useMemo(() => musterPresetOptions(state, myAlliance ?? null, me), [state, myAlliance, me]);
  const preset = presets.find((p) => p.optionId === presetId) ?? null;
  const heroSnaps = useMemo<BattleHeroSnapshot[]>(() => {
    if (!preset?.heroId) return [];
    const rec = [...(state.prologue?.heroes ?? []), ...(state.leaders ?? [])].find((h) => h.id === preset.heroId);
    return rec ? [snapshotHero(rec as never)] : [];
  }, [state, preset]);
  const manifest = useMemo(
    () => musterManifestFor(state, rally, {
      troops: Math.trunc(Number(troops)) || 0,
      heroes: heroSnaps,
      deployment: preset?.deployment ?? null,
    }),
    [state, rally, troops, heroSnaps, preset],
  );
  const standing = rally.state === "open" || rally.state === "launched";
  const ended = rally.state === "cancelled";
  const endLine =
    m.endReason === "leader" ? t("rally.endedLeader", "Closed by the alliance leader.")
    : m.endReason === "auto" ? t("rally.endedAuto", "Stood down — nobody mustered in time.")
    : m.endReason === "disbanded" ? t("rally.endedDisbanded", "Disbanded by its commander.")
    : t("rally.ended", "This rally is over.");

  return (
    <div className="space-y-2" data-testid={`rally-detail-${rally.id}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-text-1">📯 {rally.name}</p>
        {rally.state === "open" && m.phase === "transit" && (
          <span className="rounded-full border border-sky-500/50 px-2 py-0.5 text-[11px] font-semibold text-sky-300" data-testid="rally-transit">
            🚀 {t("rally.inTransit", "In transit — lands in")} {clockLabel((m.touchdownAt ?? now) - now)}
          </span>
        )}
        {rally.state === "open" && m.phase !== "transit" && (
          <span className="rounded-full border border-amber-500/50 px-2 py-0.5 text-[11px] font-semibold text-amber-300" data-testid="rally-clock">
            ⏱ {clockLabel(rally.launchAt - now)}
          </span>
        )}
        {rally.state === "launched" && (
          <span className="rounded-full border border-emerald-500/50 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
            {t("rally.inField", "In the field — no clock")}
          </span>
        )}
        {ended && <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-text-2">{endLine}</span>}
      </div>
      <p className="text-xs text-text-2">
        {t("rally.musterAt", "Muster")}: <span className="text-text-1">{m.muster.label}</span>
        {"  ·  "}{t("rally.jumpsTo", "Jumps to")}: <span className="text-text-1">{m.crossWorld ? `${m.crossWorld.worldName} · ` : ""}{m.targetPoint.label}</span>
        {"  ·  "}{m.kind === "beachhead" ? t("rally.beachhead", "Beachhead rally") : t("rally.standard", "Rally")}
        {"  ·  "}{rally.pledges.length}/{m.capacity}
      </p>
      <p className="text-xs text-text-2">
        {t("rally.runBy", "Run by")}: {m.runnerHeroName ?? t("rally.runnerSeat", "the {seat} seat (unfilled)").replace("{seat}", m.runnerSeat)}
      </p>

      {/* GO THERE (owner, Nov 14 2026): the third door — while a
          cross-world rally is crossing or standing in the field,
          the man himself can fly to it and stand on the target
          colony's own section. The verb judges the roster. */}
      {m.crossWorld && standing && (m.phase === "transit" || m.phase === "field") && (
        <GoThereDoor
          state={state}
          dest={{ rallyId: rally.id }}
          idPrefix={`rally-${rally.id}`}
          onGoThere={token ? () => post(() => soloFlightFn({ data: { token: token!, goToRallyId: rally.id } }), "go there") : undefined}
        />
      )}

      {/* The roster — every member's forces, in the open. */}
      <ul className="divide-y divide-line/60 rounded-lg border border-line">
        {rally.pledges.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-xs">
            <span className="text-text-1">
              {p.colonyName}
              {p.colonyId === rally.callerId && <span className="text-text-2"> · {t("rally.commander", "commander")}</span>}
            </span>
            <span className="text-text-2">
              ⚔️ {p.troops.toLocaleString()}
              {p.heroes.length > 0 && <> · ★ {p.heroes.map((h) => h.name ?? h.id).join(", ")}</>}
              {p.deployment && <> · ⚑ {p.deployment.name}</>}
              {" · "}
              {p.jumpedAt
                ? <span className="text-emerald-300">{t("rally.jumped", "jumped")}</span>
                : p.arrivedAt
                  ? <span className="text-emerald-300">{t("rally.atMuster", "at the muster")}</span>
                  : rally.state === "open"
                    ? <span className="text-amber-300">{t("rally.enRoute", "travelling")}</span>
                    : <span>{t("rally.inFieldShort", "in the field")}</span>}
            </span>
            {isCaller && standing && p.colonyId !== me && (
              <button
                className="rounded border border-red-900/50 px-2 py-0.5 text-[11px] text-red-300"
                onClick={() => post(() => rallyMusterKickFn({ data: { token: token!, rallyId: rally.id, memberId: p.colonyId } }), "rally-kick")}
              >
                {t("rally.kick", "Kick")}
              </button>
            )}
          </li>
        ))}
        {rally.pledges.length === 0 && (
          <li className="px-3 py-1.5 text-xs text-text-2">{t("rally.nobody", "Nobody stands in this rally.")}</li>
        )}
      </ul>

      {mine && standing && (
        <p className="text-[11px] text-sky-300">
          🎙 {t("rally.commsTie", "You're on this rally's comms channel while you're in it.")}
        </p>
      )}

      {standing && !mine && (
        <div className="space-y-1.5 rounded-lg border border-line px-3 py-2" data-testid="rally-manifest">
          {presets.length > 0 && (
            <label className="flex flex-wrap items-center gap-2 text-xs text-text-2">
              {t("rally.preset", "Battle plan")}{" "}
              <select
                className="rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1"
                value={presetId}
                data-testid="rally-preset-select"
                aria-label={t("rally.preset", "Battle plan")}
                onChange={(e) => {
                  setPresetId(e.target.value);
                  const p = presets.find((x) => x.optionId === e.target.value);
                  if (p) setTroops(String(p.total));
                }}
              >
                <option value="">{t("rally.presetNone", "No plan — one body")}</option>
                {presets.map((p) => (
                  <option key={p.optionId} value={p.optionId}>
                    {p.source === "doctrine" ? "📜 " : "⚑ "}{p.name} — {p.total.toLocaleString()}
                  </option>
                ))}
              </select>
            </label>
          )}
          <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300">{t("rally.manifestLoaded", "Loading — crosses with you")}</p>
          <ul className="space-y-0.5">
            {manifest.loaded.map((l, i) => (
              <li key={i} className="text-xs text-text-1">✓ {l.label}{l.detail ? <span className="text-text-2"> — {l.detail}</span> : null}</li>
            ))}
          </ul>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-300">{t("rally.manifestNot", "Not loading — stays behind")}</p>
          <ul className="space-y-0.5">
            {manifest.notLoaded.map((l, i) => (
              <li key={i} className="text-xs text-text-2">✗ {l.label}{l.detail ? <span> — {l.detail}</span> : null}</li>
            ))}
          </ul>
        </div>
      )}

      {standing && (
        <div className="flex flex-wrap items-center gap-2">
          {rally.state === "open" && m.phase === "mustering" && mine && !mine.arrivedAt && (
            <button
              className="rounded bg-acc px-3 py-1.5 text-xs font-semibold text-white"
              data-testid="rally-arrive"
              onClick={() => post(() => rallyMusterArriveFn({ data: { token: token!, rallyId: rally.id } }), "rally-arrive")}
            >
              {t("rally.checkIn", "I'm at the muster — check in")}
            </button>
          )}
          {!mine && (
            <>
              <input
                className="w-24 rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-xs text-text-1"
                type="number" min={1} value={troops} onChange={(e) => setTroops(e.target.value)}
                aria-label={t("rally.troops", "Troops")}
              />
              {rally.state === "open" ? (
                <button
                  className="rounded bg-acc px-3 py-1.5 text-xs font-semibold text-white"
                  onClick={() => post(() => rallyMusterJoinFn({ data: { token: token!, rallyId: rally.id, troops: Math.trunc(Number(troops)) || 0, heroes: heroSnaps.length > 0 ? heroSnaps : undefined, deployment: preset?.deployment } }), "rally-join")}
                >
                  {t("rally.join", "Join rally")}
                </button>
              ) : (
                <button
                  className="rounded bg-acc px-3 py-1.5 text-xs font-semibold text-white"
                  onClick={() => post(() => rallyMusterRejoinFn({ data: { token: token!, rallyId: rally.id, troops: Math.trunc(Number(troops)) || 0, deployment: preset?.deployment } }), "rally-rejoin")}
                >
                  {t("rally.rejoin", "Rejoin with these troops")}
                </button>
              )}
            </>
          )}
          {mine && !isCaller && (
            <button
              className="rounded border border-line px-3 py-1.5 text-xs text-text-2"
              onClick={() => post(() => rallyMusterLeaveFn({ data: { token: token!, rallyId: rally.id } }), "rally-leave")}
            >
              {t("rally.leave", "Leave rally")}
            </button>
          )}
          {isCaller && (
            <button
              className="rounded border border-red-900/60 bg-red-950/30 px-3 py-1.5 text-xs font-semibold text-red-300"
              onClick={() => { if (window.confirm(t("rally.disbandConfirm", "Disband this rally? Every pledge marches home and its comms channel closes."))) post(() => rallyMusterDisbandFn({ data: { token: token!, rallyId: rally.id } }), "rally-disband"); }}
            >
              {t("rally.disband", "Disband rally")}
            </button>
          )}
          {iLead && !isCaller && (
            <button
              className="rounded border border-red-900/60 px-3 py-1.5 text-xs font-semibold text-red-300"
              onClick={() => { if (window.confirm(t("rally.leaderCloseConfirm", "Close this rally as alliance leader? Its comms channel closes and every member is told."))) post(() => rallyMusterLeaderCloseFn({ data: { token: token!, rallyId: rally.id } }), "rally-leader-close"); }}
            >
              {t("rally.leaderClose", "Close rally (leader)")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function RallyMusterPanel({ state, now, me, alliance, token, onAction }: {
  state: GameState;
  now: number;
  me: string;
  alliance: Alliance;
  token?: string;
  onAction: Act;
}) {
  const t = useT();
  const post = (fn: () => Promise<GameResult>, label: string) => { if (token) onAction(fn, label); };
  const myName = alliance.members.find((m) => m.colonyId === me)?.colonyName ?? "";
  const places = useMemo(() => musterPlaceOptions(state, myName), [state, myName]);
  const rallies = useMemo(
    () => Object.values(state.rallies ?? {})
      .filter((r) => r.muster && r.allianceId === alliance.id)
      .sort((a, b) => a.launchAt - b.launchAt),
    [state, alliance.id],
  );
  const notices = rallyNoticesOf(state);
  const [dismissed, setDismissed] = useState<ReadonlySet<number>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);

  // Creation form state.
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"standard" | "beachhead">("standard");
  const [side, setSide] = useState<"invader" | "defender">("invader");
  const [capacity, setCapacity] = useState("5");
  const [musterId, setMusterId] = useState("colony");
  const [targetId, setTargetId] = useState("colony");
  const [preset, setPreset] = useState("5");
  const [customHours, setCustomHours] = useState("");
  const [myTroops, setMyTroops] = useState("100");
  const [confirmed, setConfirmed] = useState(false);

  // Cross-planet target (owner, Nov 12 2026 — standard rallies only).
  // xwWorld "" = a target on this world (the place list above).
  const [xwWorld, setXwWorld] = useState("");
  const [xwKind, setXwKind] = useState<"colony" | "section" | "blind">("colony");
  const [xwColony, setXwColony] = useState("");
  const [xwCol, setXwCol] = useState("64");
  const [xwRow, setXwRow] = useState("64");
  const xwWorlds = useMemo(() => crossWorldWorlds(), []);
  const xwColonies = useMemo(
    () => (xwWorld ? crossWorldColonyOptions(state).filter((o) => o.worldId === xwWorld) : []),
    [state, xwWorld],
  );
  const xwActive = kind === "standard" && xwWorld !== "";
  const xwOptionId = !xwActive
    ? ""
    : xwKind === "blind"
      ? `xw-blind:${xwWorld}`
      : xwKind === "section"
        ? `xw-section:${xwWorld}:${Math.trunc(Number(xwCol)) || 0}:${Math.trunc(Number(xwRow)) || 0}`
        : (xwColony || xwColonies[0]?.optionId || "");
  const xwBlocked = xwActive && xwKind === "colony" && xwColonies.length === 0;

  // REPORT RALLY DOOR (owner, Nov 13 2026): a probe report's Rally
  // door presets this board through game/rally-entry — the form
  // opens with the cross-planet target already standing on the
  // report's world, the blind jump preselected (a report counts a
  // world's colonies, it does not name them; charted colonies stay
  // one tap away in the kind picker). Applied once, then ACKed by
  // seq so a stale preset can never refire on a later mount.
  const rallyPreset = useSyncExternalStore(
    subscribeRallyEntry,
    rallyPresetSnapshot,
    rallyPresetServerSnapshot,
  );
  useEffect(() => {
    if (!rallyPreset) return;
    if (xwWorlds.some((w) => w.worldId === rallyPreset.worldId)) {
      setKind("standard");
      setXwWorld(rallyPreset.worldId);
      setXwKind("blind");
      setXwColony("");
    }
    clearRallyPreset(rallyPreset.worldId, rallyPreset.seq);
    // xwWorlds is a constant memo — the preset object is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rallyPreset]);

  const leadMs = customHours.trim()
    ? Math.round(Number(customHours) * 3600_000)
    : Number(preset) * 60_000;

  const create = () => {
    post(() => rallyMusterCreateFn({
      data: {
        token: token!,
        name: name.trim() || undefined,
        kind, side,
        capacity: Math.trunc(Number(capacity)) || undefined,
        musterOptionId: musterId,
        targetOptionId: xwActive ? xwOptionId : targetId,
        launchAt: Date.now() + leadMs,
        troops: Math.trunc(Number(myTroops)) || 0,
      },
    }), "rally-muster-create");
    setConfirmed(false);
  };

  return (
    <div className="space-y-3" data-testid="rally-muster-panel">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-text-2">
        {t("rally.boardTitle", "Muster rallies — the physical rally")}
      </h4>

      {notices.map((n, i) => dismissed.has(i) ? null : (
        <div key={i} className="flex items-start justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-xs text-amber-200" data-testid="rally-notice">
          <span>📯 {rallyNoticeText(n)}</span>
          <button className="text-amber-300" aria-label="Dismiss" onClick={() => setDismissed(new Set(dismissed).add(i))}>✕</button>
        </div>
      ))}

      {/* Creation: the location is chosen AND confirmed before the rally
          can start — no confirmed location, no rally (owner's law). */}
      <div className="space-y-2 rounded-lg border border-line px-3 py-2">
        <div className="flex flex-wrap gap-2">
          <input
            className="rounded-lg border border-line bg-surf-2 px-3 py-1.5 text-sm text-text-1"
            placeholder={t("rally.namePlaceholder", "Rally name (optional)")}
            value={name} onChange={(e) => setName(e.target.value)} maxLength={60}
            aria-label={t("rally.name", "Rally name")}
          />
          <select className="rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label={t("rally.kind", "Rally kind")}>
            <option value="standard">{t("rally.kindStandard", "Standard rally (2–5)")}</option>
            <option value="beachhead">{t("rally.kindBeachhead", "Beachhead rally (up to 50)")}</option>
          </select>
          <select className="rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1" value={side} onChange={(e) => setSide(e.target.value as typeof side)} aria-label={t("rally.side", "Side")}>
            <option value="invader">{t("rally.sideInvader", "Invading")}</option>
            <option value="defender">{t("rally.sideDefender", "Defending")}</option>
          </select>
          <input
            className="w-20 rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1"
            type="number" min={2} max={kind === "beachhead" ? 50 : 5} value={capacity} onChange={(e) => setCapacity(e.target.value)}
            aria-label={t("rally.capacity", "Seats")}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="text-xs text-text-2">
            {t("rally.musterAt", "Muster")}{" "}
            <select className="rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1" value={musterId} onChange={(e) => { setMusterId(e.target.value); setConfirmed(false); }} data-testid="rally-muster-select">
              {places.map((p) => <option key={p.optionId} value={p.optionId}>{p.label}</option>)}
            </select>
          </label>
          <label className="text-xs text-text-2">
            {t("rally.jumpsTo", "Jumps to")}{" "}
            {xwActive ? (
              <span className="px-2 py-1.5 text-sm text-text-1" data-testid="rally-target-xw">
                {xwWorlds.find((w) => w.worldId === xwWorld)?.worldName}
              </span>
            ) : (
              <select className="rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1" value={targetId} onChange={(e) => { setTargetId(e.target.value); setConfirmed(false); }} data-testid="rally-target-select">
                {places.map((p) => <option key={p.optionId} value={p.optionId}>{p.label}</option>)}
              </select>
            )}
          </label>
          <label className="text-xs text-text-2">
            {t("rally.clock", "Clock")}{" "}
            <select className="rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1" value={preset} onChange={(e) => setPreset(e.target.value)}>
              {MUSTER_PRESET_MINUTES.map((mins) => <option key={mins} value={mins}>{mins}m</option>)}
            </select>
          </label>
          <input
            className="w-24 rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1"
            type="number" min={0} step="0.5" placeholder={t("rally.customHours", "or hours")} value={customHours} onChange={(e) => setCustomHours(e.target.value)}
            aria-label={t("rally.customHours", "or hours")}
          />
          <input
            className="w-24 rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1"
            type="number" min={1} value={myTroops} onChange={(e) => setMyTroops(e.target.value)}
            aria-label={t("rally.myTroops", "My troops")}
          />
        </div>
        {kind === "standard" && (
          <div className="flex flex-wrap items-center gap-2" data-testid="rally-xw-picker">
            <label className="text-xs text-text-2">
              {t("rally.crossWorld", "Cross-planet target")}{" "}
              <select
                className="rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1"
                value={xwWorld}
                onChange={(e) => { setXwWorld(e.target.value); setXwColony(""); setConfirmed(false); }}
                data-testid="rally-xw-world"
                aria-label={t("rally.crossWorld", "Cross-planet target")}
              >
                <option value="">{t("rally.thisWorld", "This world")}</option>
                {xwWorlds.map((w) => <option key={w.worldId} value={w.worldId}>{w.worldName}</option>)}
              </select>
            </label>
            {xwWorld && (
              <>
                <select
                  className="rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1"
                  value={xwKind}
                  onChange={(e) => { setXwKind(e.target.value as typeof xwKind); setConfirmed(false); }}
                  data-testid="rally-xw-kind"
                  aria-label={t("rally.crossWorld", "Cross-planet target")}
                >
                  <option value="colony">{t("rally.xwKindColony", "Intel colony")}</option>
                  <option value="section">{t("rally.xwKindSection", "Landing section")}</option>
                  <option value="blind">{t("rally.xwKindBlind", "Blind jump")}</option>
                </select>
                {xwKind === "colony" && (xwColonies.length > 0 ? (
                  <select
                    className="rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1"
                    value={xwColony || xwColonies[0].optionId}
                    onChange={(e) => { setXwColony(e.target.value); setConfirmed(false); }}
                    data-testid="rally-xw-colony"
                    aria-label={t("rally.xwKindColony", "Intel colony")}
                  >
                    {xwColonies.map((o) => <option key={o.optionId} value={o.optionId}>{o.label}</option>)}
                  </select>
                ) : (
                  <span className="text-[11px] text-amber-300">{t("rally.xwNoColonies", "No known colonies on that world yet — scout first, or jump blind.")}</span>
                ))}
                {xwKind === "section" && (
                  <>
                    <input
                      className="w-20 rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1"
                      type="number" min={0} max={127} value={xwCol} onChange={(e) => { setXwCol(e.target.value); setConfirmed(false); }}
                      aria-label={t("rally.xwSectionCol", "Section column")} data-testid="rally-xw-col"
                    />
                    <input
                      className="w-20 rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-sm text-text-1"
                      type="number" min={0} max={127} value={xwRow} onChange={(e) => { setXwRow(e.target.value); setConfirmed(false); }}
                      aria-label={t("rally.xwSectionRow", "Section row")} data-testid="rally-xw-row"
                    />
                  </>
                )}
              </>
            )}
          </div>
        )}
        {!confirmed ? (
          <button
            className="rounded border border-acc px-3 py-1.5 text-xs font-semibold text-acc"
            data-testid="rally-confirm-location"
            disabled={xwBlocked}
            onClick={() => setConfirmed(true)}
          >
            {t("rally.confirmLocation", "Confirm location")}
          </button>
        ) : (
          <button
            className="rounded bg-acc px-3 py-1.5 text-xs font-semibold text-white"
            data-testid="rally-create"
            onClick={create}
          >
            {t("rally.start", "Start rally")}
          </button>
        )}
        <p className="text-[11px] text-text-2">
          {t("rally.createHint", "Travel to the muster in real time — at zero, everyone who made it jumps together. Bring troops: a hero alone can't rally.")}
        </p>
        {xwActive && (
          <p className="text-[11px] text-sky-300" data-testid="rally-xw-hint">
            🚀 {t("rally.xwHint", "Crossing: 2 minutes after zero — a minute out of the home sky, the jump, a minute in. Everyone lands together; the bonus pays on landing.")}
          </p>
        )}
      </div>

      {/* Discovery + standing rallies of this alliance. */}
      <div className="space-y-2">
        {rallies.length === 0 && (
          <p className="text-xs text-text-2">{t("rally.noneOpen", "No muster rallies stand for this alliance.")}</p>
        )}
        {rallies.map((r) => (
          <div key={r.id} className="rounded-lg border border-line px-3 py-2">
            {openId === r.id ? (
              <>
                <RallyDetail state={state} now={now} me={me} rally={r} token={token} onAction={onAction} />
                <button className="mt-1 text-[11px] text-text-2 underline" onClick={() => setOpenId(null)}>{t("rally.fold", "Fold")}</button>
              </>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-text-1">
                  📯 {r.name} · {r.pledges.length}/{r.muster!.capacity} · {r.muster!.muster.label} → {r.muster!.crossWorld ? `${r.muster!.crossWorld.worldName} · ` : ""}{r.muster!.targetPoint.label}
                  {r.state === "open" && r.muster!.phase === "transit" && <> · 🚀 {t("rally.inTransit", "In transit — lands in")} {clockLabel((r.muster!.touchdownAt ?? now) - now)}</>}
                  {r.state === "open" && r.muster!.phase !== "transit" && <> · ⏱ {clockLabel(r.launchAt - now)}</>}
                  {r.state === "launched" && <> · {t("rally.inField", "In the field — no clock")}</>}
                  {r.state === "cancelled" && <> · {t("rally.over", "over")}</>}
                </span>
                <span className="flex gap-2">
                  <button className="rounded border border-line px-2 py-1 text-[11px] text-text-2" onClick={() => setOpenId(r.id)}>{t("rally.open", "Open")}</button>
                  <button
                    className="rounded border border-line px-2 py-1 text-[11px] text-text-2"
                    onClick={() => openWindow("rally", { key: r.id, props: { rallyId: r.id }, titleFallback: r.name })}
                  >
                    {t("rally.popWindow", "Rally window")}
                  </button>
                </span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
