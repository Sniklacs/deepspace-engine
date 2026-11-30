// FORMATION BUILDER — "Open Formation" (owner 2026-10-19).
//
// The owner asked for this three times in one morning, each time bigger:
// first a visual — "when a formation is formed I want a visual for that
// formation, a button that says OPEN FORMATION, I want to see the way it
// looks and what it drives like on Auto" — then the builder itself: a
// top-down field in the troops' real race skin, a palette of the troop
// classes, drag ANY of them to ANY area of the field, roles and entry
// timers assigned by the player ("you can pick anything you want at any
// time — that's the beauty of it"), shape templates as starting layouts.
// There is NO legality in the builder (owner ruling #3): siege in front?
// He can. Every placement instead carries an honest READ — survival %
// and the seconds it buys before it's overrun — because soakers are a
// working play: ~5% survival that buys 90 seconds is the trade, stated
// plainly. Suggestions are dismissible advice, never a block. The
// arrangement saves into the formation record (saveFormationPlanFn →
// engine.saveFormationPlan).
//
// The drive preview is a sandbox: it spends nothing, starts no battle,
// and mutates no state — it plays the saved plan back AS LAID on the
// pure math in game/formation-plan.ts (soakers soak and die on schedule
// while the timed groups come in behind them), at the battle law's
// speeds (SLOW 0.5× default, REALTIME 1× cap — war/battle-scene-ui-store's
// BATTLE_SPEED_MUL).
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Sheet, SheetHeader } from "./Sheet";
import { ProgressBar } from "./ProgressBar";
import { entryProgress, entrySchedule } from "../game/formation-entry";
import { CLOCK_END_S } from "../game/war/battle-scene-model";
import { useT } from "./i18n/I18n";
import {
  formationTroopsByType,
  type Formation,
  type FormationPlan,
  type FormationPlanGroup,
} from "../game/formations";
import { saveFormationPlanFn } from "../game/api";
import {
  FORMATION_TEMPLATES,
  PREVIEW_DURATION_S,
  ROLE_LABEL,
  applyFormationTemplate,
  defaultPlanForFormation,
  doctrineEnterAtS,
  groupPositionAt,
  groupSoakRead,
  planPlacedByType,
  planSuggestions,
  previewPhaseAt,
  type FormationTemplateId,
} from "../game/formation-plan";
import { TROOP_TYPES, type TroopType } from "../game/war/troops";
import { UNIT_KIND_LABEL, WORLD_H, WORLD_W, terrainFor } from "../game/war/battle-scene-model";
import { BATTLE_SPEED_MUL, type BattleSpeed } from "../game/war/battle-scene-ui-store";
import type { ManeuverVector } from "../game/war/war-types";

const ROLE_ORDER: ManeuverVector[] = ["MAIN", "FLANK_LEFT", "FLANK_RIGHT", "REAR", "RESERVE"];
const TIMER_PRESETS = [0, 30, 60, 120, 180, 240, 300, 450, 600, 750];

const TROOP_ART: Record<TroopType, string> = {
  bulwark: "/art/troops/bulwark.webp",
  reaver: "/art/troops/reaver.webp",
  longeye: "/art/troops/longeye.webp",
  thunder: "/art/troops/thunder.webp",
  warden: "/art/troops/warden.webp",
};

/** Race-skinned troop portrait with the generic fallback — the same
 *  try-race-then-fall-back contract as TroopsTab's TroopPortrait. */
function TroopArt({ raceId, type, className }: { raceId?: string | null; type: TroopType; className?: string }) {
  const raceSrc = raceId && raceId.trim() ? `/art/troops/${raceId.trim().toLowerCase()}-${type}.webp` : null;
  const fallback = TROOP_ART[type];
  const [src, setSrc] = useState(raceSrc ?? fallback);
  useEffect(() => {
    setSrc(raceSrc ?? fallback);
  }, [fallback, raceSrc]);
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      loading="lazy"
      onError={() => {
        if (src !== fallback) setSrc(fallback);
      }}
      className={className}
    />
  );
}

interface Props {
  formation: Formation;
  raceId?: string | null;
  token: string;
  busy: boolean;
  onAction: (fn: () => Promise<unknown>, label: string) => Promise<unknown>;
  onClose: () => void;
}

let groupSeq = 0;
function newGroupId(): string {
  groupSeq += 1;
  return `pg-${Date.now().toString(36)}-${groupSeq}`;
}

export default function FormationBuilderOverlay({ formation, raceId, token, busy, onAction, onClose }: Props) {
  const t = useT();
  const id = useId();
  const title = t("formations.builder.title", "Open Formation");
  return (
    <Sheet open onClose={onClose} labelledBy={id} title={title}>
      <SheetHeader
        id={id}
        title={`🗺️ ${formation.name}`}
        subtitle={t("formations.builder.sub", "The Formation Builder — lay it out, then watch it drive.")}
        onClose={onClose}
      />
      <div className="sheet-body px-4 py-3 md:px-5">
        <FormationBuilder
          key={formation.id}
          formation={formation}
          raceId={raceId}
          token={token}
          busy={busy}
          onAction={onAction}
        />
      </div>
    </Sheet>
  );
}

function FormationBuilder({ formation, raceId, token, busy, onAction }: Omit<Props, "onClose">) {
  const t = useT();
  const readOnly = formation.status !== "standby";
  const available = useMemo(() => formationTroopsByType(formation), [formation]);
  const [groups, setGroups] = useState<FormationPlanGroup[]>(
    () => (formation.plan?.groups?.length ? formation.plan.groups.map((g) => ({ ...g })) : defaultPlanForFormation(formation, Date.now()).groups),
  );
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [simT, setSimT] = useState(0);
  const [speed, setSpeed] = useState<BattleSpeed>("slow");
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: string; moved: boolean } | null>(null);
  const [paletteGhost, setPaletteGhost] = useState<{ type: TroopType; x: number; y: number } | null>(null);
  const paletteDragRef = useRef<{ type: TroopType; moved: boolean } | null>(null);

  const previewing = playing || simT > 0;
  const plan: FormationPlan = useMemo(() => ({ groups, updatedAt: formation.plan?.updatedAt ?? 0 }), [groups, formation.plan]);
  const placed = useMemo(() => planPlacedByType(plan), [plan]);
  const selected = groups.find((g) => g.id === selectedId) ?? null;
  const phase = previewPhaseAt(formation.type, simT);
  const terrain = useMemo(() => terrainFor(formation.seq * 31 + 7), [formation.seq]);
  // The honest information layer: every group's survival / time-bought
  // read, and the dismissible suggestions they generate.
  const reads = useMemo(
    () => new Map(groups.map((g) => [g.id, groupSoakRead(g, plan, terrain)])),
    [groups, plan, terrain],
  );
  const suggestions = useMemo(
    () => planSuggestions(plan, formation.type, available, terrain),
    [plan, formation.type, available, terrain],
  );
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const visibleSuggestions = suggestions.filter((s) => !dismissed.has(s.id));

  // Playback clock — the battle law's rates, nothing faster exists.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setSimT((prev) => {
        const next = prev + dt * BATTLE_SPEED_MUL[speed];
        if (next >= PREVIEW_DURATION_S) {
          setPlaying(false);
          return PREVIEW_DURATION_S;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  const touch = (patch: (gs: FormationPlanGroup[]) => FormationPlanGroup[]) => {
    setGroups((gs) => patch(gs));
    setDirty(true);
    setSaved(false);
  };

  const worldFromClient = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const el = fieldRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return {
      x: Math.max(0.03, Math.min(WORLD_W - 0.03, ((clientX - r.left) / r.width) * WORLD_W)),
      y: Math.max(0.03, Math.min(WORLD_H - 0.03, ((clientY - r.top) / r.height) * WORLD_H)),
    };
  };

  const addGroup = (type: TroopType, at?: { x: number; y: number }) => {
    const remaining = (available[type] ?? 0) - (placed[type] ?? 0);
    if (remaining <= 0) return;
    const role: ManeuverVector =
      type === "bulwark" ? "MAIN" : type === "reaver" ? "FLANK_LEFT" : type === "thunder" ? "REAR" : "REAR";
    const g: FormationPlanGroup = {
      id: newGroupId(),
      type,
      count: Math.min(25, remaining),
      x: at?.x ?? 0.75 + ((groups.length % 5) - 2) * 0.09,
      y: at?.y ?? 1.28,
      role,
      enterAtS: doctrineEnterAtS(type, role),
    };
    touch((gs) => [...gs, g]);
    setSelectedId(g.id);
  };

  const save = async () => {
    if (readOnly || saving || busy) return;
    setSaving(true);
    try {
      const res = (await onAction(
        () => saveFormationPlanFn({ data: { token, formationId: formation.id, plan: { groups, updatedAt: Date.now() } } }),
        "saveFormationPlan",
      )) as { ok?: boolean } | undefined;
      if (res?.ok) {
        setDirty(false);
        setSaved(true);
      }
    } finally {
      setSaving(false);
    }
  };

  const pct = (v: number, axis: "x" | "y") => `${(v / (axis === "x" ? WORLD_W : WORLD_H)) * 100}%`;

  return (
    <div className="space-y-3">
      {/* Status line */}
      <p className="text-xs text-text-2">
        {readOnly
          ? t("formations.builder.deployedNote", "This formation deployed with its raid — its plan is shown as it was saved.")
          : formation.plan
            ? t("formations.builder.savedNote", "This is the arrangement saved on the formation. Drag anything, re-role anything — then save.")
            : t("formations.builder.doctrineNote", "No plan saved yet — this is the doctrine layout. Make it yours, then save.")}
      </p>

      {/* Templates + playback */}
      <div className="flex flex-wrap items-center gap-2">
        {!readOnly && !previewing && (
          <>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-text-3">
              {t("formations.builder.shapes", "Shapes")}
            </span>
            {FORMATION_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                title={tpl.blurb}
                className="btn min-h-[44px]"
                onClick={() => touch((gs) => applyFormationTemplate(gs, tpl.id as FormationTemplateId))}
              >
                {tpl.name}
              </button>
            ))}
          </>
        )}
        <span className="mx-1 hidden h-6 w-px bg-white/10 sm:block" aria-hidden />
        <button
          type="button"
          className="btn-primary min-h-[44px]"
          onClick={() => {
            if (playing) {
              setPlaying(false);
            } else {
              if (simT >= PREVIEW_DURATION_S) setSimT(0);
              setPlaying(true);
            }
          }}
        >
          {playing
            ? t("formations.builder.pause", "⏸ Pause")
            : simT > 0 && simT < PREVIEW_DURATION_S
              ? t("formations.builder.resume", "▶ Keep driving")
              : t("formations.builder.play", "▶ Drive it on AUTO")}
        </button>
        <button
          type="button"
          className="btn min-h-[44px]"
          onClick={() => {
            setPlaying(false);
            setSimT(0);
          }}
        >
          {t("formations.builder.reset", "↺ Restart")}
        </button>
        <button
          type="button"
          className="btn min-h-[44px]"
          aria-pressed={speed === "realtime"}
          onClick={() => setSpeed((s) => (s === "slow" ? "realtime" : "slow"))}
          title={t("formations.builder.speedTitle", "Battle law: SLOW 0.5× is the default; nothing runs faster than real time.")}
        >
          {speed === "slow" ? t("formations.builder.slow", "SLOW 0.5×") : t("formations.builder.realtime", "REALTIME 1×")}
        </button>
        <span className="num text-xs text-text-2">
          T+{Math.floor(simT)}s · {phase.label}
        </span>
      </div>

      {/* Scrub */}
      <input
        type="range"
        min={0}
        max={PREVIEW_DURATION_S}
        step={0.5}
        value={simT}
        aria-label={t("formations.builder.scrub", "Drive-through position")}
        onChange={(e) => {
          setPlaying(false);
          setSimT(Number(e.target.value));
        }}
        className="w-full"
      />

      {/* GT2 Piece 2 — THE ENTRY TIMER (Progress Bars law): the saved
          entry clocks + the march from the muster line, as one visible
          bar. The preview clock is the compressed arc of the full
          battle clock (previewEnterS maps by CLOCK_END_S the same way),
          so the bar reads entry progress at the preview's moment;
          scrubbing or driving moves it. Nothing is live before its
          clock — a group still off the bar does not fight. */}
      {(() => {
        const sched = entrySchedule(plan);
        const battleT = (simT / PREVIEW_DURATION_S) * CLOCK_END_S;
        const prog = entryProgress(plan, battleT);
        return (
          <div className="rounded-lg border border-white/10 px-3 py-2" data-testid="formation-entry-timer">
            <p className="text-xs font-bold text-text-1">
              ⏱ {t("formations.builder.entryTitle", "Entry timer — troops are live only when their clock and their march finish")}
            </p>
            <div className="mt-1.5">
              <ProgressBar pct={prog.progress01 * 100} testId="formation-entry-progress" />
            </div>
            <p className="num mt-1 text-xs text-text-2">
              {t("formations.builder.entryLine", "{live} of {total} troops live · whole formation live at T+{full}s", {
                live: prog.liveBodies,
                total: sched.totalBodies,
                full: sched.fullyLiveAtS,
              })}
            </p>
          </div>
        );
      })()}

      {/* THE FIELD */}
      <div
        ref={fieldRef}
        data-testid="formation-field"
        className="relative w-full select-none overflow-hidden rounded-xl border border-line-strong"
        style={{
          aspectRatio: "1 / 1",
          touchAction: "none",
          background:
            "linear-gradient(180deg, rgba(177,78,196,0.13) 0%, rgba(20,24,34,0.2) 42%, rgba(255,157,60,0.07) 100%), radial-gradient(ellipse at 50% 115%, rgba(255,157,60,0.12), transparent 60%), #0b0f14",
        }}
        onPointerDown={(e) => {
          // Tap-to-place fallback: with a group selected, tapping the
          // field puts it there (precision path beside the drag).
          if (previewing || readOnly || !selectedId) return;
          if ((e.target as HTMLElement).closest("[data-group-id]")) return;
          const w = worldFromClient(e.clientX, e.clientY);
          if (!w) return;
          touch((gs) => gs.map((g) => (g.id === selectedId ? { ...g, x: w.x, y: w.y } : g)));
        }}
      >
        {/* vector lane guides */}
        {[0.33, 0.75, 1.17].map((x) => (
          <div
            key={x}
            aria-hidden
            className="absolute top-0 bottom-0 border-l border-dashed border-white/[0.07]"
            style={{ left: pct(x, "x") }}
          />
        ))}
        <div aria-hidden className="absolute right-0 left-0 border-t border-dashed border-white/10" style={{ top: pct(0.75, "y") }} />
        <div aria-hidden className="absolute right-0 left-0 border-t border-amber-300/20" style={{ top: pct(WORLD_H - 0.1, "y") }} />
        {/* terrain */}
        {terrain.map((f) => (
          <div
            key={f.id}
            aria-hidden
            className="absolute rounded-full border border-white/[0.08] bg-white/[0.04]"
            style={{
              left: pct(f.x - f.r, "x"),
              top: pct(f.y - f.r, "y"),
              width: `${(f.r * 2 / WORLD_W) * 100}%`,
              height: `${(f.r * 2 / WORLD_H) * 100}%`,
            }}
          />
        ))}
        <div aria-hidden className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[10px] font-bold tracking-[0.2em] text-fuchsia-200/50">
          {t("formations.builder.north", "NORTH — THE ENEMY")}
        </div>
        <div aria-hidden className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[10px] font-bold tracking-[0.2em] text-amber-200/60">
          {t("formations.builder.south", "YOUR EDGE — MUSTER LINE")}
        </div>

        {/* groups */}
        {groups.map((g) => {
          const pos = previewing
            ? groupPositionAt(g, formation.type, simT, plan, terrain)
            : { x: g.x, y: g.y, entered: true, moving: false, alive: true };
          const read = reads.get(g.id);
          const isSel = g.id === selectedId;
          const ghost = previewing && !pos.entered;
          const dead = previewing && !pos.alive;
          return (
            <div
              key={g.id}
              data-group-id={g.id}
              className="absolute"
              style={{ left: pct(pos.x, "x"), top: pct(pos.y, "y"), transform: "translate(-50%, -50%)", zIndex: isSel ? 30 : 20 }}
            >
              <div
                role={previewing || readOnly ? undefined : "button"}
                aria-label={`${g.count} ${UNIT_KIND_LABEL[g.type]}, ${ROLE_LABEL[g.role]}${g.enterAtS > 0 ? `, enters at T+${g.enterAtS}` : ""}`}
                className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1 shadow-lg backdrop-blur-[2px] ${
                  isSel && !previewing
                    ? "border-amber-300 bg-amber-400/20 ring-2 ring-amber-300/70"
                    : "border-white/25 bg-black/55"
                } ${ghost ? "border-dashed opacity-45" : ""} ${dead ? "opacity-50 saturate-50" : ""} ${pos.moving ? "ring-1 ring-sky-300/50" : ""}`}
                style={{ touchAction: "none", cursor: previewing || readOnly ? "default" : "grab" }}
                onPointerDown={(e) => {
                  if (previewing || readOnly) return;
                  e.preventDefault();
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  dragRef.current = { id: g.id, moved: false };
                  setSelectedId(g.id);
                }}
                onPointerMove={(e) => {
                  const d = dragRef.current;
                  if (!d || d.id !== g.id) return;
                  const w = worldFromClient(e.clientX, e.clientY);
                  if (!w) return;
                  d.moved = true;
                  setGroups((gs) => gs.map((o) => (o.id === g.id ? { ...o, x: w.x, y: w.y } : o)));
                }}
                onPointerUp={() => {
                  if (dragRef.current?.id === g.id) {
                    if (dragRef.current.moved) {
                      setDirty(true);
                      setSaved(false);
                    }
                    dragRef.current = null;
                  }
                }}
                onPointerCancel={() => {
                  dragRef.current = null;
                }}
              >
                <TroopArt raceId={raceId} type={g.type} className="h-10 w-10 flex-none rounded-md object-cover" />
                <div className="leading-tight">
                  <div className="text-[11px] font-bold whitespace-nowrap text-white">
                    {g.count} {UNIT_KIND_LABEL[g.type]}
                  </div>
                  <div className="text-[10px] whitespace-nowrap text-text-2">
                    {ROLE_LABEL[g.role]}
                    {g.enterAtS > 0 ? ` · ⏱ T+${g.enterAtS}` : ""}
                  </div>
                  {/* The read: survival AND time bought — data, not a verdict. */}
                  {read && !dead && (
                    <div className="text-[10px] whitespace-nowrap text-sky-200/90">
                      ♥ ~{read.survivalPct}% · buys ~{read.secondsBought}s
                    </div>
                  )}
                  {ghost && <div className="text-[10px] font-semibold text-amber-200">⏳ waiting on its clock</div>}
                  {dead && read && (
                    <div className="text-[10px] font-semibold text-zinc-300">☠ soaked ~{read.secondsBought}s — its time bought</div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {groups.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
            <p className="max-w-xs text-sm text-text-2">
              {formationTroopCountNote(t, available)}
            </p>
          </div>
        )}
      </div>

      {/* Phase caption — the words that ride the motion (dual channel). */}
      <div className="rounded-lg border border-sky-300/25 bg-sky-400/[0.07] px-3 py-2" aria-live="polite">
        <span className="text-xs font-bold tracking-wide text-sky-200">{phase.label}</span>
        <p className="mt-0.5 text-xs leading-snug text-text-1">
          {previewing ? phase.caption : t("formations.builder.captionIdle", "This is your arrangement as it stands. Press ▶ Drive it on AUTO to watch it move with your timers — nothing is spent and no battle starts.")}
        </p>
      </div>

      {/* Suggestions — advice, not law. Dismissible, informational, and
          they never block a placement or a save. */}
      {visibleSuggestions.length > 0 && (
        <div className="rounded-lg border border-sky-300/25 bg-sky-400/[0.05] px-3 py-2">
          <p className="text-xs font-bold text-sky-200">
            💡 {t("formations.builder.suggestionsTitle", "Suggestions — take them or leave them")}
          </p>
          <ul className="mt-1 space-y-1">
            {visibleSuggestions.map((s) => (
              <li key={s.id} className="flex items-start gap-2 text-xs text-text-1">
                <span className="flex-1 leading-snug">{s.text}</span>
                <button
                  type="button"
                  aria-label={t("formations.builder.dismissSuggestion", "Dismiss suggestion")}
                  className="flex h-11 w-11 flex-none items-center justify-center rounded-lg border border-line text-text-2 hover:bg-surf-4 hover:text-text-1"
                  onClick={() => setDismissed((prev) => new Set(prev).add(s.id))}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[11px] text-text-3">
            {t(
              "formations.builder.suggestionsNote",
              "The reads are estimates from the field's exposure, screening, and cover — the real Chorus grade moves them. Low survival is a trade, not a mistake: soakers buy time.",
            )}
          </p>
        </div>
      )}

      {/* Palette */}
      {!readOnly && !previewing && (
        <div>
          <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-text-3 uppercase">
            {t("formations.builder.palette", "Your troops — drag onto the field, or tap ＋ Add")}
          </p>
          <div className="flex flex-wrap gap-2">
            {TROOP_TYPES.map((type) => {
              const total = available[type] ?? 0;
              const onField = placed[type] ?? 0;
              const remaining = total - onField;
              return (
                <div
                  key={type}
                  className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${remaining > 0 ? "border-white/20 bg-white/[0.04]" : "border-white/10 opacity-50"}`}
                  style={{ touchAction: "none" }}
                  onPointerDown={(e) => {
                    if (remaining <= 0) return;
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    paletteDragRef.current = { type, moved: false };
                  }}
                  onPointerMove={(e) => {
                    const d = paletteDragRef.current;
                    if (!d || d.type !== type) return;
                    d.moved = true;
                    setPaletteGhost({ type, x: e.clientX, y: e.clientY });
                  }}
                  onPointerUp={(e) => {
                    const d = paletteDragRef.current;
                    paletteDragRef.current = null;
                    setPaletteGhost(null);
                    if (!d || d.type !== type) return;
                    if (d.moved) {
                      const w = worldFromClient(e.clientX, e.clientY);
                      if (w) addGroup(type, w);
                    }
                  }}
                  onPointerCancel={() => {
                    paletteDragRef.current = null;
                    setPaletteGhost(null);
                  }}
                >
                  <TroopArt raceId={raceId} type={type} className="h-11 w-11 rounded-md object-cover" />
                  <div className="leading-tight">
                    <div className="text-xs font-bold">{UNIT_KIND_LABEL[type]}</div>
                    <div className="text-[10px] text-text-2">
                      {onField} on field · {Math.max(0, remaining)} ready
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn min-h-[44px]"
                    disabled={remaining <= 0}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => addGroup(type)}
                  >
                    ＋ Add
                  </button>
                </div>
              );
            })}
          </div>
          {paletteGhost && (
            <div aria-hidden className="pointer-events-none fixed z-[90] -translate-x-1/2 -translate-y-1/2 opacity-80" style={{ left: paletteGhost.x, top: paletteGhost.y }}>
              <TroopArt raceId={raceId} type={paletteGhost.type} className="h-14 w-14 rounded-lg border border-amber-300 object-cover shadow-2xl" />
            </div>
          )}
        </div>
      )}

      {/* Selected group editor */}
      {selected && !previewing && !readOnly && (
        <div className="rounded-lg border border-amber-300/30 bg-white/[0.03] p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold">
              {selected.count} {UNIT_KIND_LABEL[selected.type]}
            </span>
            <span className="text-xs text-text-2">
              {ROLE_LABEL[selected.role]} · ⏱ T+{selected.enterAtS}
            </span>
            <span className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                className="btn min-h-[44px] min-w-[44px]"
                aria-label="Fewer troops"
                onClick={() =>
                  touch((gs) =>
                    gs
                      .map((g) => (g.id === selected.id ? { ...g, count: g.count - 5 } : g))
                      .filter((g) => g.count > 0),
                  )
                }
              >
                −5
              </button>
              <button
                type="button"
                className="btn min-h-[44px] min-w-[44px]"
                aria-label="More troops"
                disabled={(placed[selected.type] ?? 0) >= (available[selected.type] ?? 0)}
                onClick={() =>
                  touch((gs) => gs.map((g) => (g.id === selected.id ? { ...g, count: g.count + 5 } : g)))
                }
              >
                +5
              </button>
              <button
                type="button"
                className="btn min-h-[44px]"
                onClick={() => {
                  touch((gs) => gs.filter((g) => g.id !== selected.id));
                  setSelectedId(null);
                }}
              >
                {t("formations.builder.pullOff", "Pull off field")}
              </button>
            </span>
          </div>
          {/* The read, in words: survival, seconds bought, and WHY
              (screened / in cover) — the visually-affected channel. */}
          {reads.get(selected.id) && (
            <p className="mt-2 text-xs leading-snug text-sky-100/90">
              {t("formations.builder.readLine", "Survival read ~{pct}% — this group buys about {sec}s before it's overrun.")
                .replace("{pct}", String(reads.get(selected.id)!.survivalPct))
                .replace("{sec}", String(reads.get(selected.id)!.secondsBought))}
              {reads.get(selected.id)!.screened && <> {t("formations.builder.readScreened", "Screened by your wall.")}</>}
              {reads.get(selected.id)!.inCover && <> {t("formations.builder.readCover", "Standing in cover.")}</>}
              {reads.get(selected.id)!.survivalPct <= 15 && (
                <> {t("formations.builder.readSoaker", "That's a soaker's trade — time is what it sells.")}</>
              )}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold tracking-wide text-text-3 uppercase">{t("formations.builder.role", "Role")}</span>
            {ROLE_ORDER.map((role) => (
              <button
                key={role}
                type="button"
                aria-pressed={selected.role === role}
                className={`min-h-[44px] ${selected.role === role ? "btn-primary" : "btn"}`}
                onClick={() =>
                  touch((gs) =>
                    gs.map((g) =>
                      g.id === selected.id
                        ? { ...g, role, enterAtS: g.enterAtS === doctrineEnterAtS(g.type, g.role) ? doctrineEnterAtS(g.type, role) : g.enterAtS }
                        : g,
                    ),
                  )
                }
              >
                {ROLE_LABEL[role]}
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold tracking-wide text-text-3 uppercase">
              {t("formations.builder.entryTimer", "Entry timer")}
            </span>
            {TIMER_PRESETS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={selected.enterAtS === s}
                className={`btn min-h-[44px] ${selected.enterAtS === s ? "border-amber-300 bg-amber-400/20" : ""}`}
                onClick={() => touch((gs) => gs.map((g) => (g.id === selected.id ? { ...g, enterAtS: s } : g)))}
              >
                T+{s}
              </button>
            ))}
            <input
              type="range"
              min={0}
              max={750}
              step={15}
              value={selected.enterAtS}
              aria-label={t("formations.builder.entryTimer", "Entry timer")}
              onChange={(e) =>
                touch((gs) => gs.map((g) => (g.id === selected.id ? { ...g, enterAtS: Number(e.target.value) } : g)))
              }
              className="min-w-[140px] flex-1"
            />
          </div>
          <p className="mt-1.5 text-[11px] text-text-3">
            {t(
              "formations.builder.timerNote",
              "Reserves wait for their release timer, drops for their drop timer, flanks for their flank timer — AUTO runs YOUR clocks. A role change carries the doctrine clock for the new role; a clock you set yourself is kept.",
            )}
          </p>
        </div>
      )}

      {/* Save */}
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-3">
          <button type="button" className="btn-primary min-h-[44px]" disabled={saving || busy || !dirty} onClick={save}>
            {t("formations.builder.save", "Save this plan")}
          </button>
          {saved && !dirty && <span className="text-xs font-semibold text-emerald-300">✓ {t("formations.builder.savedReceipt", "Plan saved to the formation.")}</span>}
          {dirty && <span className="text-xs text-amber-200">{t("formations.builder.unsaved", "Unsaved changes — the field is yours until you save.")}</span>}
          <span className="text-[11px] text-text-3">
            {t("formations.builder.sandboxNote", "The drive-through is a sandbox: it spends nothing and starts no battle.")}
          </span>
        </div>
      )}
    </div>
  );
}

function formationTroopCountNote(
  t: (k: string, f: string) => string,
  available: Partial<Record<TroopType, number>>,
): string {
  const total = TROOP_TYPES.reduce((n, ty) => n + (available[ty] ?? 0), 0);
  return total > 0
    ? t("formations.builder.emptyField", "The field is empty. Add troops from the palette below — drag a class out here, place it, give it a role and a clock.")
    : t("formations.builder.noTroops", "This formation carries no troops yet. Load troops onto its ships first — then come back and lay them out.");
}
