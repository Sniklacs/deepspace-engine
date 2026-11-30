// BattleControlsBody — the floating glass control deck for the full-screen
// battle scene (owner 2026-10-05).
//
// Rendered inside the EVE-style window framework as the "battle-controls"
// window kind: translucent, draggable by the title bar, resizable by the
// corner grip, size/position remembered per kind. Shares the scene UI store
// with the canvas, so the player's hands work the same controls whether the
// window is open or not. The scene itself defaults to a clean full-screen
// view; the player summons this glass only when they want their hands on it.

import { useSyncExternalStore, useEffect, useState } from "react";
import { sound } from "../../game/sound";
import { battleSfx } from "../../game/war/battle-sfx";
import {
  subscribeSceneUI,
  sceneUISnapshot,
  sceneUIServerSnapshot,
  setVectorOn,
  setTurretsOn,
  setLogisticsFx,
  setManual,
  setCameraMode,
  setBattleSpeed,
  setLabelsOn,
  toggleSquadSelection,
  cycleDayNight,
  setTurretMode,
  turretModeOf,
  setSiegeHoldAll,
  BATTLE_SPEEDS,
  type BattleSpeed,
  type TurretMode,
} from "../../game/war/battle-scene-ui-store";
import { TROOP_KINDS, UNIT_KIND_LABEL } from "../../game/war/battle-scene-model";
import { minimizeWindowByKind } from "../../game/windows/window-store";
import type { ManeuverVector } from "../../game/war/war-types";
import { BattleClock } from "../BattleScene/BattleClock";
import { CockpitThemePicker } from "../BattleScene/CockpitThemePicker";
import { ToggleSwitch } from "../BattleScene/ToggleSwitch";
import { SquadQuickPick } from "../BattleScene/SquadQuickPick";
import { BattleLegendPanel } from "../BattleScene/BattleLegend";

const ART = "/art/battle/units";

/** Two-way battle-speed selector in the skeuomorphic deck style —
 *  SLOW / REALTIME (owner 2026-10-06: capped at 1x, never faster than real
 *  time). SLOW is the default: the fight breathes. */
function SpeedSwitch({ value, onChange }: { value: BattleSpeed; onChange: (s: BattleSpeed) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label="Battle speed"
      className="flex overflow-hidden rounded-lg border border-black/60"
      style={{ background: "linear-gradient(180deg,#1b1d24 0%,#101218 60%,#1b1d24 100%)" }}
    >
      {BATTLE_SPEEDS.map((sp) => {
        const active = value === sp;
        return (
          <button
            key={sp}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(sp)}
            className="flex-1 px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider transition-colors"
            style={
              active
                ? {
                    background: "linear-gradient(180deg,#3a2f12 0%,#2a220d 100%)",
                    color: "#fbbf24",
                    boxShadow: "inset 0 2px 8px rgba(0,0,0,0.85), 0 0 8px rgba(251,191,36,0.25)",
                  }
                : { color: "#63636b" }
            }
          >
            {sp === "realtime" ? "real-time" : sp}
          </button>
        );
      })}
    </div>
  );
}

const VEC_LABEL: Record<ManeuverVector, string> = {
  MAIN: "Main",
  FLANK_LEFT: "Flank L",
  FLANK_RIGHT: "Flank R",
  REAR: "Rear",
  RESERVE: "Reserve",
};

function dayNightLabel(m: "auto" | "day" | "night"): string {
  return m === "auto" ? "Day/night auto" : m === "day" ? "Day" : "Night";
}

export function BattleControlsBody() {
  const ui = useSyncExternalStore(subscribeSceneUI, sceneUISnapshot, sceneUIServerSnapshot);
  const gunner = ui.gunnerId ? ui.turrets.find((t) => t.id === ui.gunnerId) ?? null : null;
  // Speaker button synced with the game's global mute (mutes SFX + voice).
  const [muted, setMuted] = useState(sound.muted);
  useEffect(() => sound.onMuteChange(setMuted), []);
  /** Wrap a control handler so the toggle throw clicks. */
  const tapped = <T,>(fn: (v: T) => void) => (v: T) => { battleSfx.uiClick(); fn(v); };

  return (
    <div className="flex flex-col gap-3 overflow-y-auto p-3" data-testid="battle-controls-body">
      {/* doctrine clock — the shared battle timer */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1"><BattleClock tS={ui.tS} compact /></div>
        <button
          type="button"
          aria-label={muted ? "Unmute battle sound" : "Mute battle sound"}
          aria-pressed={muted}
          onClick={() => { setMuted(sound.toggleMute()); }}
          className="shrink-0 rounded-lg border border-black/60 px-2.5 py-2 text-base leading-none"
          style={{ background: "linear-gradient(180deg,#1b1d24 0%,#101218 60%,#1b1d24 100%)" }}
        >
          {muted ? "🔇" : "🔊"}
        </button>
      </div>

      {/* command */}
      <section aria-label="Command">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Command</p>
        <div className="flex flex-wrap gap-x-5 gap-y-3">
          <ToggleSwitch
            label={ui.manual ? "Manual" : "Auto"}
            on={ui.manual}
            onChange={tapped(setManual)}
            accent={ui.manual ? "#f87171" : "#a3e635"}
          />
          <ToggleSwitch
            label={dayNightLabel(ui.dayNight)}
            on={ui.dayNight !== "day"}
            onChange={tapped(cycleDayNight)}
            accent="#38bdf8"
          />
        </div>
        <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-500">
          {ui.manual
            ? "Manual: held turrets stay silent; auto turrets and the gun you sit in fire. The turret toggle on the field drives this too."
            : "Auto: every turret engages on its own. Flip to manual to drive."}
        </p>
      </section>

      {/* battle speed — slow it down, give the commander time to think */}
      <section aria-label="Battle speed">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Battle speed</p>
        <SpeedSwitch value={ui.battleSpeed} onChange={tapped(setBattleSpeed)} />
        <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-500">
          {ui.battleSpeed === "slow"
            ? "Slow: half pace — read the field, call your shots."
            : "Real-time: full pace. Nothing runs faster than reality."}
        </p>
      </section>

      {/* turrets — open a turret (gunner cam) / close it, plus a hold-fire
          pip per gun (owner 2026-10-11: moved off the fixed HUD into the
          window — the battle view stays clean) */}
      <section aria-label="Turrets">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Turrets</p>
        {ui.turrets.length === 0 ? (
          <p className="text-[11px] text-zinc-500">No turrets on the field yet.</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {ui.turrets.map((t) => {
              const mode: TurretMode = turretModeOf(ui, t.id);
              return (
                <div key={t.id} className="flex items-stretch gap-1.5">
                  <button
                    type="button"
                    onClick={() => { battleSfx.uiClick(); setTurretMode(t.id, mode === "gunner" ? "auto" : "gunner"); }}
                    data-testid={`turret-toggle-${t.id}`}
                    aria-label={mode === "gunner" ? `Close turret ${t.idx + 1}` : `Open turret ${t.idx + 1} — take the gunner cam`}
                    className={`flex-1 rounded-lg border px-2.5 py-2 text-[11px] font-semibold ${
                      mode === "gunner"
                        ? "border-cyan-300/60 bg-cyan-950/70 font-bold text-cyan-100"
                        : "border-cyan-300/40 bg-black/60 text-cyan-200"
                    }`}
                  >
                    {mode === "gunner" ? `🎯 Close turret ${t.idx + 1} ✕` : `🎯 Open turret ${t.idx + 1}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => { battleSfx.uiClick(); setTurretMode(t.id, mode === "held" ? "auto" : "held"); }}
                    data-testid={`turret-hold-${t.id}`}
                    aria-pressed={mode === "held"}
                    aria-label={
                      mode === "held"
                        ? `Turret ${t.idx + 1} is holding fire — tap to let it shoot`
                        : `Turret ${t.idx + 1} is free-firing — tap to hold its fire`
                    }
                    className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold ${
                      mode === "held"
                        ? "border-amber-300/50 bg-amber-950/60 text-amber-200"
                        : "border-white/15 bg-black/50 text-zinc-400"
                    }`}
                  >
                    {mode === "held" ? "⏸ held" : "▶ auto"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* siege — the battery's master panic switch (owner 2026-10-11: moved
          off the fixed HUD into the window). Every thunder holds its shells
          while this is on — silence the guns the moment Reavers enter the
          blast zone. */}
      {ui.squads.some((s) => s.hasThunders && s.alive > 0) && (
        <section aria-label="Siege">
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Siege</p>
          <button
            type="button"
            onClick={() => { battleSfx.uiClick(); setSiegeHoldAll(!ui.siegeHoldAll); }}
            data-testid="hud-siege-toggle"
            aria-pressed={ui.siegeHoldAll}
            aria-label={
              ui.siegeHoldAll
                ? "Siege guns are silent — tap to resume bombardment"
                : "Siege guns are firing — tap to silence them instantly"
            }
            className={`w-full rounded-lg border px-3 py-2.5 text-[12px] font-bold ${
              ui.siegeHoldAll
                ? "border-amber-300/50 bg-amber-950/60 text-amber-200"
                : "border-orange-400/40 bg-orange-950/50 text-orange-200"
            }`}
          >
            {ui.siegeHoldAll ? "💥 Siege: OFF" : "💥 Siege: ON"}
          </button>
        </section>
      )}

      {/* field force — know what you're loading, at a glance */}
      <section aria-label="Field force">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Field force</p>
        {ui.roster.length === 0 ? (
          <p className="text-[11px] text-zinc-500">Mustering…</p>
        ) : (
          (["attacker", "defender"] as const).map((side) => {
            const rows = TROOP_KINDS.map((kind) => {
              const entry = ui.roster.find((r) => r.side === side && r.kind === kind);
              return {
                kind,
                count: entry?.count ?? 0,
                tiers: entry?.tiers ?? ([0, 0, 0, 0] as [number, number, number, number]),
              };
            }).filter((r) => r.count > 0);
            if (rows.length === 0) return null;
            return (
              <div key={side} className="mb-2 last:mb-0">
                <p
                  className="mb-1 text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: side === "attacker" ? "#34d399" : "#ef4444" }}
                >
                  {side === "attacker" ? "Attackers" : "Defenders"}
                </p>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                  {rows.map(({ kind, count, tiers }) => (
                    <div key={kind} className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <img
                          src={`${ART}/${kind}.webp`}
                          alt=""
                          className="h-6 w-6 shrink-0 object-contain"
                          loading="lazy"
                        />
                        <span className="text-[11px] font-medium text-zinc-200">{UNIT_KIND_LABEL[kind]}</span>
                        <span className="ml-auto text-[11px] tabular-nums text-zinc-400">×{count}</span>
                      </div>
                      <p className="pl-8 text-[10px] tabular-nums text-zinc-500">
                        {tiers.map((n, i) => (n > 0 ? `T${i + 1} ×${n}` : null)).filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* legend — the icon key's home (owner, Nov 3 2026: the floating
          bottom-left LEGEND chip on the scene is gone with the other
          bottom buttons; the key lives here, in the rail's controls
          window, so nothing is stranded) */}
      <section aria-label="Legend">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Legend</p>
        <BattleLegendPanel />
      </section>

      {/* squads — the five buses. tap a squad, then tap the map. */}
      <section aria-label="Squads">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Squads</p>
        {ui.squads.length === 0 ? (
          <p className="text-[11px] text-zinc-500">Mustering…</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {ui.squads.map((sq) => {
              const selected = ui.selectedSquadId === sq.id;
              return (
                <button
                  key={sq.id}
                  type="button"
                  onClick={() => {
                    battleSfx.uiClick();
                    // Same toggle state machine as the squads window chips.
                    toggleSquadSelection(sq.id);
                    // On-call reserve selected: park this window — the
                    // reserve's order is the next tap on the map (hot drop).
                    if (!selected && sq.onCallReserve) minimizeWindowByKind("battle-controls");
                  }}
                  data-testid={`squad-pick-${sq.id}`}
                  aria-pressed={selected}
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    selected
                      ? "border-white/60 bg-white/10"
                      : "border-white/10 bg-black/40 hover:bg-black/60"
                  }`}
                >
                  <span className={`text-[11px] font-semibold ${selected ? "text-white" : "text-zinc-200"}`}>
                    {sq.eyes && (
                      <span
                        role="img"
                        aria-label="Longeye coverage — this squad watches its sector"
                        title="Living Longeyes — this squad reports enemy movement in its sector"
                        className="mr-1"
                      >
                        👁
                      </span>
                    )}
                    {sq.onCallReserve && (
                      <span
                        role="img"
                        aria-label="On-call reserve — tap the squad, then tap the map to hot-drop"
                        title="On-call reserve — tap, then tap the map: hot drop"
                        className="mr-1"
                      >
                        🪂
                      </span>
                    )}
                    {sq.name}
                  </span>
                  <span className="text-[11px] tabular-nums text-zinc-400">
                    <span style={{ color: "#34d399" }}>{sq.alive}</span>/{sq.total}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-500">
          {ui.selectedSquadId
            ? "Squad selected — tap the map to order it. The judge rules every move."
            : "Tap one of your squads — or tap it on the map — then tap where it goes."}
        </p>
        {/* SELECTION CARRIES (owner 2026-10-13): the quick-pick lives HERE
            too, not only in the Squads window. Selecting a squad in this
            list used to show nothing but the hint line above — the orders
            sat in the other window, parked in the tray by window
            exclusivity, and the tap read as dead ("the selectables are in
            these controls, they don't carry over to the squads"). One
            selection, one shared quick-pick component: wherever you pick
            the squad, its orders are in front of you. */}
        {(() => {
          const sel = ui.squads.find((s) => s.id === ui.selectedSquadId) ?? null;
          return sel ? (
            <div className="mt-2" data-testid="controls-quickpick">
              <SquadQuickPick squad={sel} />
            </div>
          ) : null;
        })()}
      </section>

      {/* orders — the judged command log */}
      <section aria-label="Orders">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Orders</p>
        {ui.orderLog.length === 0 ? (
          <p className="text-[11px] text-zinc-500">No orders yet — the judge is waiting.</p>
        ) : (
          <div className="flex flex-col gap-1" data-testid="orders-log">
            {ui.orderLog.map((o) => (
              <div
                key={o.id}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${
                  o.verdict === "accepted"
                    ? "border-emerald-400/30 bg-emerald-950/30"
                    : "border-red-400/30 bg-red-950/30"
                }`}
              >
                <span className="font-semibold text-zinc-200">{o.squadName}</span>
                <span className="text-zinc-400"> → {o.dest} — </span>
                <span
                  className={`font-bold uppercase tracking-wide ${
                    o.verdict === "accepted" ? "text-emerald-300" : "text-red-300"
                  }`}
                >
                  {o.verdict}
                </span>
                {o.reason && <span className="block text-red-200/80">{o.reason}</span>}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* camera — the view pair + the ground ride. The POV/Map pair
          MOVED here from the cockpit's bottom deck (owner, Nov 2 2026:
          the bottom bar is gone — the rail is the single home for
          controls). The zoom −/+ buttons, the % readout, and the ⌖
          recenter button that lived in this section are GONE the same
          day (owner's fingers-only ruling): the camera is worked by
          drag-scroll + pinch on touch, drag + wheel on desktop. */}
      <section aria-label="Camera">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Camera</p>
        <div className="mb-2 flex gap-1.5" role="group" aria-label="View: command ship POV or holomap">
          <button
            type="button"
            onClick={() => { battleSfx.uiClick(); setCameraMode("command"); }}
            data-testid="controls-cam-pov"
            aria-pressed={ui.cameraMode === "command"}
            className={`flex-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold active:scale-[0.98] ${
              ui.cameraMode === "command"
                ? "border-cyan-300/50 bg-cyan-950/50 text-cyan-100"
                : "border-white/15 bg-black/50 text-zinc-300 hover:bg-black/80"
            }`}
          >
            🛸 POV
          </button>
          <button
            type="button"
            onClick={() => { battleSfx.uiClick(); setCameraMode("tactical"); }}
            data-testid="controls-cam-map"
            aria-pressed={ui.cameraMode === "tactical"}
            className={`flex-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold active:scale-[0.98] ${
              ui.cameraMode === "tactical"
                ? "border-cyan-300/50 bg-cyan-950/50 text-cyan-100"
                : "border-white/15 bg-black/50 text-zinc-300 hover:bg-black/80"
            }`}
          >
            🗺 Map
          </button>
        </div>
        <ToggleSwitch
          label={ui.cameraMode === "ground" ? "Ground" : "Tactical"}
          on={ui.cameraMode === "ground"}
          onChange={(on) => { battleSfx.uiClick(); setCameraMode(on ? "ground" : "tactical"); }}
          accent="#f0abfc"
        />
        <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-500">
          {ui.cameraMode === "command"
            ? "POV: the command ship. Drag to scroll the field. Two fingers: drag up or down to tilt, drag sideways — or twist — to swing around the field, pinch to zoom. The camera moves only when your fingers do."
            : ui.cameraMode === "ground"
              ? "Ground: down in the dirt with the advance — spot your targets, then pull back up."
              : "Map: the overhead view. Flip to POV for the command ship, or to ground to ride with the troops."}
        </p>
        <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-500">
          Touch: drag to pan · two-finger drag tilts and swings · twist two fingers to rotate · pinch to zoom · double-tap to recenter.
          <br />
          Mouse: drag to pan · right-drag tilts and swings · wheel to zoom · double-click to recenter.
        </p>
      </section>

      {/* vector layers */}
      <section aria-label="Vector layers">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Vector layers</p>
        <div className="flex flex-wrap gap-x-4 gap-y-2.5">
          {(Object.keys(VEC_LABEL) as ManeuverVector[]).map((v) => (
            <ToggleSwitch
              key={v}
              label={VEC_LABEL[v]}
              on={ui.vectorsOn[v]}
              onChange={(on) => { battleSfx.uiClick(); setVectorOn(v, on); }}
              accent="#a78bfa"
            />
          ))}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2.5">
          <ToggleSwitch label="Turrets" on={ui.turretsOn} onChange={tapped(setTurretsOn)} accent="#67e8f9" />
          <ToggleSwitch label="Logistics FX" on={ui.logisticsFx} onChange={tapped(setLogisticsFx)} accent="#5eead4" />
          <ToggleSwitch label="Labels" on={ui.labelsOn} onChange={tapped(setLabelsOn)} accent="#fbbf24" />
        </div>
      </section>

      {/* cockpit theme — player-changeable glow, race presets */}
      <CockpitThemePicker />

      {/* gunner cam */}
      <section aria-label="Gunner cam">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Gunner cam</p>
        {!gunner ? (
          ui.turrets.length === 0 ? (
            <p className="text-[11px] text-zinc-500">No turrets on the field yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {ui.turrets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { battleSfx.uiClick(); setTurretMode(t.id, "gunner"); }}
                  data-testid={`gunner-pick-${t.id}`}
                  className="rounded-lg border border-cyan-300/40 bg-cyan-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-900/50"
                >
                  Turret {t.idx + 1}
                </button>
              ))}
            </div>
          )
        ) : (
          <div className="rounded-lg border border-cyan-300/40 bg-cyan-950/40 p-2.5">
            <p className="text-[11px] font-semibold text-cyan-200">
              Gunner cam — Turret {gunner.idx + 1}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              {ui.gunTarget ? "Target locked — tracers are yours." : "Tap an enemy on the map to engage."}
            </p>
            <button
              type="button"
              onClick={() => { battleSfx.uiClick(); setTurretMode(gunner.id, "auto"); }}
              data-testid="gunner-exit"
              className="mt-2 rounded-lg border border-line px-2.5 py-1 text-[11px] font-semibold text-text-2 hover:text-text-1"
            >
              Exit gunner ✕
            </button>
          </div>
        )}
      </section>

      {/* tally */}
      <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-zinc-500">
        <span>Click a squad, then click the map.</span>
        <span className="tabular-nums">
          <span className="text-amber-400/90">{ui.kills.attacker}✕</span>
          <span className="mx-1">·</span>
          <span className="text-rose-400/90">{ui.kills.defender}✕</span>
          <span className="ml-1">down</span>
        </span>
      </div>
    </div>
  );
}
