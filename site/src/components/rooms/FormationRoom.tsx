// FORMATION — operation 8 (Rooms Integration, Nov 23 2026).
// The Quick Flick Field on REAL data, per the checkpoint mapping.
// NO SQUARES: the colony's own ground IS the field; squads stand as
// free figures (the shared troop cuts); every control is a carving,
// a stone, a figure, or a bench object in the scene.
//
//   THE FIELD — the selected formation's real plan groups
//     (formation.plan, else formation-plan.ts's doctrine default over
//     the formation's real loaded troops). Figures are dragged /
//     flicked by pointer; on release they settle on the Lab's
//     invisible 6×4 cell snap (cellOf/snapToCell ported from the Lab
//     source — a grid exists in logic, none is ever drawn). Moves are
//     local until carved in with the RECORD stone, which fires the
//     real saveFormationPlanFn through play.tsx's act() plumbing.
//   THE RIM — recorded formations stand as carvings: every formation
//     with a filed plan is a carving (tap → the field sets to it);
//     the game's four shape templates (applyFormationTemplate) stand
//     as carvings too. RESET FORMATION — the verb the Lab trapped in
//     its tester deck — lives on its own carving: it returns the
//     field to the formation's filed/doctrine arrangement.
//   FIELD CODES — import/export ride the room's own QF1 code format
//     (the Lab source's formationCode/parseFormationCode, ported):
//     QF1|<name>|<group>:<cell>,… over the invisible cells. (The
//     game's DOCTRINE- share codes carry playbook loads, not plan
//     positions — they stay the War Room's; named in the checkpoint.)
//   LONG-HOLD a figure → who he is, carved in the ground at his feet:
//     real job, range, supply weight, count, entry clock, the Bulge
//     pentagon from formation-plan's own soak read, and role stones
//     that re-role the group (saved with the plan).
//   COMMS STONE — a carved stone at the field's edge: the standing
//     squad (war/squads book) whose vector matches the selected
//     group's role — name, composition, life read as its bodies on
//     the field; the SPEAKER speaks the line aloud (speaker-only by
//     ruling — there is no mic here).
//   ENKI'S BENCH — his figure stands by the bench at the rim;
//     embarkation rows are derived from the real group positions
//     (cell + entry clock per group). PAINT: no paint verb stands in
//     the game for field squads (paintTargetFn is the seated ship
//     logistics verb) — named gap, no fake squirter.
//   OFFICER — Azazel-3 stands at the field's edge; tap him for his
//     line. RADAR unit at the rim reads the real tower verdict
//     (radarTowerHeld) with the Lab's 400 m ×1/×2/×4 steps.
import { useMemo, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import {
  defaultPlanForFormation, applyFormationTemplate, groupSoakRead,
  FORMATION_TEMPLATES, type FormationTemplateId,
} from "../../game/formation-plan";
import type { Formation, FormationPlan, FormationPlanGroup } from "../../game/formations";
import { PLAN_ROLES } from "../../game/formations";
import {
  TROOP_JOBS, TROOP_RANGE_M, label, supplyWeight,
} from "../../game/war/troops";
import { squadDisplayName, squadOf, type StandingSquad } from "../../game/war/squads";
import type { ManeuverVector } from "../../game/war/war-types";
import { radarTowerHeld } from "../../game/ground/ground-radar";
import { ROOM_SHARED_ART, ROOM_TROOP_CUTS } from "../../game/rooms-art";

// ---------------------------------------------------------------------------
// The invisible cells — ported from the Lab source (cellOf/snapToCell).
// 6 columns × 4 rows worked into the ground; nothing is ever drawn.
// Plan coords run 0..1.5 on each axis; the field works in % (0..100).
// ---------------------------------------------------------------------------
const GRID_COLS = 6, GRID_ROWS = 4;
const toPct = (v: number) => (v / 1.5) * 100;
const toPlan = (p: number) => (p / 100) * 1.5;
function cellOf(xPct: number, yPct: number): { c: number; r: number } {
  return {
    c: Math.max(0, Math.min(GRID_COLS - 1, Math.floor((xPct / 100) * GRID_COLS))),
    r: Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((yPct / 100) * GRID_ROWS))),
  };
}
function cellCode(xPct: number, yPct: number): string {
  const cell = cellOf(xPct, yPct);
  return "ABCDEF".charAt(cell.c) + (cell.r + 1);
}
function cellCenter(code: string): { x: number; y: number } | null {
  const c = "ABCDEF".indexOf(code.charAt(0));
  const r = Number(code.charAt(1)) - 1;
  if (c < 0 || !(r >= 0 && r < GRID_ROWS)) return null;
  return { x: ((c + 0.5) / GRID_COLS) * 100, y: ((r + 0.5) / GRID_ROWS) * 100 };
}
function snapToCell(xPct: number, yPct: number, selfId: string, groups: FormationPlanGroup[]): { x: number; y: number } {
  const cell = cellOf(xPct, yPct);
  const tries = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [-2, 1], [2, -1], [-2, -1]];
  for (const [dc, dr] of tries) {
    const c = cell.c + dc, r = cell.r + dr;
    if (c < 0 || c >= GRID_COLS || r < 0 || r >= GRID_ROWS) continue;
    const taken = groups.some((q) => {
      if (q.id === selfId) return false;
      const qc = cellOf(toPct(q.x), toPct(q.y));
      return qc.c === c && qc.r === r;
    });
    if (!taken) return { x: ((c + 0.5) / GRID_COLS) * 100, y: ((r + 0.5) / GRID_ROWS) * 100 };
  }
  return { x: ((cell.c + 0.5) / GRID_COLS) * 100, y: ((cell.r + 0.5) / GRID_ROWS) * 100 };
}

// ---------------------------------------------------------------------------
// QF1 field codes — the Lab source's formationCode/parseFormationCode,
// ported to plan groups: QF1|<name>|<type>:<cell>,… (one entry per
// group, in group order; "--" = the group stands off the field).
// ---------------------------------------------------------------------------
function fieldCode(name: string, groups: FormationPlanGroup[]): string {
  return "QF1|" + name + "|" + groups.map((g) => `${g.type}:${cellCode(toPct(g.x), toPct(g.y))}`).join(",");
}
function parseFieldCode(raw: string, base: FormationPlanGroup[]): { name: string; groups: FormationPlanGroup[] } | null {
  const parts = (raw ?? "").trim().split("|");
  if (parts.length !== 3 || parts[0] !== "QF1") return null;
  const entries = parts[2].split(",").filter(Boolean);
  if (entries.length === 0) return null;
  const byType = new Map<string, FormationPlanGroup[]>();
  for (const g of base) byType.set(g.type, [...(byType.get(g.type) ?? []), g]);
  const groups: FormationPlanGroup[] = [];
  for (const e of entries) {
    const [type, code] = e.split(":");
    const pool = byType.get(type ?? "");
    if (!pool || pool.length === 0 || !code) return null;
    const g = pool.shift()!;
    if (code === "--") { groups.push(g); continue; }
    const ctr = cellCenter(code);
    if (!ctr) return null;
    groups.push({ ...g, x: toPlan(ctr.x), y: toPlan(ctr.y) });
  }
  return { name: parts[1].slice(0, 48) || "Brought-in formation", groups: groups.length ? groups : base };
}

const RADAR_STEPS = [400, 800, 1600] as const;

export default function FormationRoom({
  state, raceId, onLeave, onSaveFormationPlan, onOpenOfficer,
}: {
  state: GameState;
  raceId?: string | null;
  onLeave: () => void;
  onSaveFormationPlan: (formationId: string, plan: FormationPlan) => void;
  onOpenOfficer: () => void;
}) {
  const formations = state.formations?.formations ?? [];
  const [formationId, setFormationId] = useState<string | null>(null);
  const formation: Formation | null =
    formations.find((f) => f.id === formationId) ?? formations.find((f) => f.status === "standby") ?? formations[0] ?? null;

  const [draft, setDraft] = useState<{ forId: string; groups: FormationPlanGroup[] } | null>(null);
  const groups: FormationPlanGroup[] = formation
    ? draft && draft.forId === formation.id
      ? draft.groups
      : formation.plan?.groups ?? defaultPlanForFormation(formation, Date.now()).groups
    : [];
  const setGroups = (gs: FormationPlanGroup[]) => { if (formation) setDraft({ forId: formation.id, groups: gs }); };
  const dirty = !!formation && !!draft && draft.forId === formation.id &&
    JSON.stringify(draft.groups) !== JSON.stringify(formation.plan?.groups ?? defaultPlanForFormation(formation, 0).groups);

  const [heldId, setHeldId] = useState<string | null>(null);
  const [carveId, setCarveId] = useState<string | null>(null);
  const [commsId, setCommsId] = useState<string | null>(null);
  const [benchOpen, setBenchOpen] = useState(false);
  const [radarIdx, setRadarIdx] = useState(0);
  const [officerLine, setOfficerLine] = useState<string | null>(null);
  const [codeText, setCodeText] = useState("");
  const [codeNote, setCodeNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fieldRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; moved: boolean; holdTimer: ReturnType<typeof setTimeout> | null } | null>(null);
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null);

  const towerHeld = useMemo(
    () => (state.beachheads ?? []).some((bh) => radarTowerHeld(bh, state.gameId ?? "")),
    [state.beachheads, state.gameId],
  );
  const book = state.squads ?? null;
  const carveGroup = groups.find((g) => g.id === carveId) ?? null;
  const commsGroup = groups.find((g) => g.id === commsId) ?? null;
  const commsSquad: StandingSquad | null = commsGroup && book ? squadOf(book, commsGroup.role) : null;

  const speak = (line: string) => {
    try {
      const synth = window.speechSynthesis;
      if (synth) { synth.cancel(); synth.speak(new SpeechSynthesisUtterance(line)); }
    } catch { /* the carved line still reads — speech is the speaker's bonus */ }
  };

  if (!formation) {
    return (
      <OperationsRoomShell room="formation" raceId={raceId} title="Formation" sub="The Quick Flick Field" onLeave={onLeave}>
        <div className="absolute inset-x-[6%] top-[30%] text-center" data-testid="formation-field-empty">
          <p className="text-base text-white/90" style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
            The field stands empty — no formation has been made yet.
          </p>
          <p className="mt-1 text-sm text-white/70" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            Formations are made on the Formations tab — a hero, ships, troops loaded — and then they stand here, ready under your finger.
          </p>
          <img src={ROOM_SHARED_ART.officer} alt="" aria-hidden="true" draggable={false}
            className="mx-auto mt-3 w-[16%] max-w-24 cursor-pointer" onClick={onOpenOfficer} />
        </div>
      </OperationsRoomShell>
    );
  }

  const planNow = (): FormationPlan => ({ groups, updatedAt: Date.now() });
  const record = () => { onSaveFormationPlan(formation.id, planNow()); setDraft(null); };

  const onFigureDown = (e: RPointerEvent<HTMLDivElement>, g: FormationPlanGroup) => {
    const rect = fieldRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const holdTimer = setTimeout(() => { setCarveId(g.id); setCommsId(g.id); drag.current = null; setDragPos(null); setHeldId(null); }, 550);
    drag.current = { id: g.id, dx: px - toPct(g.x), dy: py - toPct(g.y), moved: false, holdTimer };
    setHeldId(g.id);
  };
  const onFieldMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!drag.current || !fieldRef.current) return;
    const rect = fieldRef.current.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    if (Math.abs(px - drag.current.dx - toPct(groups.find((g) => g.id === drag.current!.id)?.x ?? 0)) > 1.2) {
      drag.current.moved = true;
      if (drag.current.holdTimer) clearTimeout(drag.current.holdTimer);
    }
    setDragPos({ id: drag.current.id, x: Math.max(2, Math.min(98, px - drag.current.dx)), y: Math.max(4, Math.min(96, py - drag.current.dy)) });
  };
  const onFieldUp = () => {
    if (drag.current?.holdTimer) clearTimeout(drag.current.holdTimer);
    if (drag.current && dragPos && drag.current.id === dragPos.id) {
      const snapped = snapToCell(dragPos.x, dragPos.y, dragPos.id, groups);
      setGroups(groups.map((g) => (g.id === dragPos.id ? { ...g, x: toPlan(snapped.x), y: toPlan(snapped.y) } : g)));
      setCommsId(dragPos.id);
    } else if (drag.current && !drag.current.moved) {
      setCommsId(drag.current.id);
    }
    drag.current = null; setDragPos(null); setHeldId(null);
  };

  const exportCode = fieldCode(formation.name, groups);

  return (
    <OperationsRoomShell room="formation" raceId={raceId} title="Formation"
      sub={`The Quick Flick Field — ${formation.name}`} onLeave={onLeave}>
      {/* parked buggies stand on the ground (Lab furniture, shared cut) */}
      <img src={ROOM_SHARED_ART.doomBuggy} alt="" aria-hidden="true" draggable={false}
        className="pointer-events-none absolute bottom-[16%] left-[3.5%] w-[15%] max-w-36 opacity-90" />
      <img src={ROOM_SHARED_ART.doomBuggy} alt="" aria-hidden="true" draggable={false}
        className="pointer-events-none absolute right-[4%] top-[9%] w-[11%] max-w-28 -scale-x-100 opacity-80" />

      {/* THE FIELD — figures stand free on the colony's own ground */}
      <div ref={fieldRef} className="absolute inset-0 touch-none" data-testid="flick-field"
        onPointerMove={onFieldMove} onPointerUp={onFieldUp}>
        {groups.map((g) => {
          const pos = dragPos && dragPos.id === g.id ? dragPos : { x: toPct(g.x), y: toPct(g.y) };
          const held = heldId === g.id;
          return (
            <div key={g.id} role="button" tabIndex={0}
              aria-label={`${g.count} ${label(g.type)} — flick to move, hold to read him`}
              data-testid={`field-group-${g.id}`}
              className="absolute w-[10%] max-w-20 -translate-x-1/2 -translate-y-[88%] touch-none select-none"
              style={{ left: `${pos.x}%`, top: `${pos.y}%`, zIndex: held ? 30 : 10 + Math.round(pos.y / 10) }}
              onPointerDown={(e: RPointerEvent<HTMLDivElement>) => onFigureDown(e, g)}>
              <img src={ROOM_TROOP_CUTS[g.type]} alt="" aria-hidden="true" draggable={false}
                className="block w-full"
                style={{
                  filter: held
                    ? "drop-shadow(0 0 14px rgba(255,170,60,.75)) drop-shadow(0 6px 8px rgba(0,0,0,.7))"
                    : "drop-shadow(0 5px 6px rgba(0,0,0,.65))",
                  transform: held ? "translateY(-6px) scale(1.05)" : undefined,
                }} />
              <span className="block text-center text-[11px] font-bold text-white/90" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                {g.count} · {label(g.type)}
              </span>
              <span className="block text-center text-[10px] text-amber-100/75" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                {cellCode(pos.x, pos.y)} · T+{g.enterAtS}
              </span>
            </div>
          );
        })}
      </div>

      {/* held banner — a cloth banner, not a chip (Lab square hunt) */}
      {heldId ? (
        <p className="pointer-events-none absolute left-1/2 top-[3%] -translate-x-1/2 text-sm font-bold uppercase tracking-widest text-amber-100"
          style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }} data-testid="formation-held-banner">
          In hand — flick to move
        </p>
      ) : null}

      {/* THE RIM — recorded formations + shape carvings + RESET */}
      <div className="absolute inset-x-[2%] bottom-[1.5%] flex flex-wrap items-end gap-x-4 gap-y-1" data-testid="formation-rim">
        <span className="text-[11px] font-bold uppercase tracking-widest text-white/55" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Kept in the rock · {formations.filter((f) => f.plan).length}
        </span>
        {formations.map((f) => (
          <button key={f.id} type="button" data-testid={`rim-formation-${f.id}`} aria-pressed={f.id === formation.id}
            onClick={() => { setFormationId(f.id); setDraft(null); setCarveId(null); }}
            className="touch-manipulation bg-transparent text-left">
            <span className="block text-[13px] font-bold" style={{ color: f.id === formation.id ? "#ffd9a0" : "rgba(255,255,255,.8)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              {f.name}
            </span>
            <span className="block text-[10px] text-white/55" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
              {f.plan ? "plan carved" : "doctrine stands"} · {f.type}
            </span>
          </button>
        ))}
        {FORMATION_TEMPLATES.map((t) => (
          <button key={t.id} type="button" data-testid={`rim-template-${t.id}`}
            onClick={() => setGroups(applyFormationTemplate(groups, t.id as FormationTemplateId))}
            className="touch-manipulation bg-transparent text-left text-[12px] font-semibold uppercase tracking-wider text-white/70 active:text-amber-200"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            {t.name}
          </button>
        ))}
        <button type="button" data-testid="formation-record" disabled={!dirty}
          onClick={record}
          className="touch-manipulation bg-transparent text-[13px] font-bold uppercase tracking-widest disabled:opacity-40"
          style={{ color: "#ffd9a0", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          {dirty ? "Record — carve it in" : "As filed"}
        </button>
        <button type="button" data-testid="formation-reset"
          onClick={() => { setDraft(null); setCarveId(null); }}
          className="touch-manipulation bg-transparent text-[12px] font-bold uppercase tracking-widest text-red-200/85 active:text-red-100"
          style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Reset formation
        </button>
      </div>

      {/* FIELD CODE — the carving's mouth: export / bring in */}
      <div className="absolute bottom-[9%] left-[2%] w-[46%] max-w-[340px]" data-testid="formation-code">
        <p className="text-[11px] uppercase tracking-widest text-white/55" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>Field code</p>
        <p className="break-all text-[10px] leading-snug text-white/70" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>{exportCode}</p>
        <div className="mt-0.5 flex items-center gap-2">
          <button type="button" data-testid="formation-code-copy"
            onClick={() => { void navigator.clipboard?.writeText(exportCode).then(() => setCopied(true)).catch(() => setCopied(false)); }}
            className="touch-manipulation bg-transparent text-[12px] font-semibold text-amber-200 underline decoration-dotted underline-offset-4">
            {copied ? "Copied" : "Copy the code"}
          </button>
        </div>
        <input value={codeText} onChange={(e) => setCodeText(e.target.value)} placeholder="QF1|… bring one in"
          aria-label="Bring in a formation by its field code"
          className="mt-1 w-full bg-transparent text-[12px] text-white/90 placeholder:text-white/40 focus:outline-none"
          style={{ borderBottom: "1px solid rgba(255,255,255,.25)", textShadow: "0 1px 6px rgba(0,0,0,.9)" }} />
        <button type="button" data-testid="formation-code-import"
          onClick={() => {
            const parsed = parseFieldCode(codeText, groups);
            if (!parsed) { setCodeNote("That code doesn't read — QF1 codes name this formation's own troop kinds."); return; }
            setGroups(parsed.groups);
            setCodeNote(`${parsed.name} — stands on the field. Record it to keep it in the rock.`);
          }}
          className="touch-manipulation bg-transparent text-[12px] font-semibold text-amber-200 underline decoration-dotted underline-offset-4">
          Bring it in
        </button>
        {codeNote ? <p className="mt-0.5 text-[11px] text-white/75" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>{codeNote}</p> : null}
      </div>

      {/* LONG-HOLD CARVE — who he is, carved in the ground at his feet */}
      {carveGroup ? (
        <div className="absolute bottom-[16%] left-1/2 w-[min(92vw,430px)] -translate-x-1/2 text-center" data-testid="formation-carve">
          <p className="text-base font-black uppercase tracking-wide text-amber-50" style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
            {carveGroup.count} {label(carveGroup.type)} — {cellCode(toPct(carveGroup.x), toPct(carveGroup.y))}
          </p>
          <p className="text-[12px] text-white/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            {TROOP_JOBS[carveGroup.type]} · range {TROOP_RANGE_M[carveGroup.type]} m · supply weight {supplyWeight(carveGroup.type)} · enters T+{carveGroup.enterAtS}
          </p>
          <BulgeCarve group={carveGroup} groups={groups} />
          <div className="mt-1 flex flex-wrap justify-center gap-x-3">
            {PLAN_ROLES.map((r) => (
              <button key={r} type="button" data-testid={`carve-role-${r}`} aria-pressed={carveGroup.role === r}
                onClick={() => setGroups(groups.map((g) => (g.id === carveGroup.id ? { ...g, role: r as ManeuverVector } : g)))}
                className="touch-manipulation bg-transparent text-[12px] font-bold uppercase tracking-wider"
                style={{ color: carveGroup.role === r ? "#ffd9a0" : "rgba(255,255,255,.6)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                {r.replaceAll("_", " ").toLowerCase()}
              </button>
            ))}
            <button type="button" data-testid="carve-close" onClick={() => setCarveId(null)}
              className="touch-manipulation bg-transparent text-[12px] font-semibold text-white/70 underline decoration-dotted underline-offset-4">
              Back to the field
            </button>
          </div>
        </div>
      ) : null}

      {/* COMMS STONE — carved stone at the field's edge (speaker only) */}
      <div className="absolute right-[2%] top-[16%] w-[34%] max-w-[240px] text-right" data-testid="formation-comms">
        <p className="text-[11px] font-bold uppercase tracking-widest text-white/55" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>Comms stone</p>
        {commsGroup && commsSquad ? (
          <>
            <p className="text-[14px] font-bold text-white/90" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>{squadDisplayName(commsSquad)}</p>
            <p className="text-[12px] text-white/75" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
              {commsSquad.picks.length > 0
                ? commsSquad.picks.map((p) => `${label(p.type)} ×${p.count}`).join(" · ")
                : "doctrine fills this bus at deploy"}
            </p>
            <p className="text-[12px] text-white/75" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
              On the field here: {commsGroup.count} {label(commsGroup.type)} · order {commsGroup.role.replaceAll("_", " ").toLowerCase()}
            </p>
            <button type="button" data-testid="comms-speaker" aria-label="Speaker — hear the comms line"
              onClick={() => speak(`${squadDisplayName(commsSquad)}. ${commsGroup.count} ${label(commsGroup.type)} on the field. Order: ${commsGroup.role.replaceAll("_", " ").toLowerCase()}.`)}
              className="mt-1 inline-flex h-11 w-11 touch-manipulation items-center justify-center rounded-full bg-transparent text-lg text-amber-100"
              style={{ boxShadow: "inset 0 0 16px rgba(0,0,0,.7), 0 0 10px rgba(255,150,60,.25)", border: "2px solid rgba(190,160,110,.55)" }}>
              <span aria-hidden="true">🔊</span>
            </button>
          </>
        ) : (
          <p className="text-[12px] text-white/70" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>Tap a figure — his squad speaks here.</p>
        )}
      </div>

      {/* RADAR UNIT at the rim — real tower verdict, Lab range steps */}
      <button type="button" data-testid="formation-radar" aria-label={`Field radar — ${RADAR_STEPS[radarIdx]} metres, tap to cycle`}
        onClick={() => setRadarIdx((i) => (i + 1) % RADAR_STEPS.length)}
        className="absolute left-[2%] top-[14%] aspect-square w-[13%] max-w-24 touch-manipulation rounded-full bg-transparent"
        style={{ boxShadow: "inset 0 0 22px rgba(45,212,191,.3)", background: "radial-gradient(circle, rgba(8,30,28,.5), transparent 72%)" }}>
        <span aria-hidden="true" className="absolute inset-0 animate-[spin_5s_linear_infinite] rounded-full" style={{ background: "conic-gradient(from 0deg, rgba(45,212,191,.35), transparent 22%)" }} />
        <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-teal-100/90" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
          {towerHeld ? `${RADAR_STEPS[radarIdx]} m` : "no tower"}
        </span>
      </button>

      {/* ENKI'S BENCH — his figure stands by it; rows from real positions */}
      <div className="absolute bottom-[9%] right-[2%] w-[30%] max-w-[250px] text-right" data-testid="enki-bench">
        <button type="button" data-testid="enki-bench-toggle" onClick={() => setBenchOpen((o) => !o)}
          className="touch-manipulation bg-transparent" aria-label="Enki — the logistics bench">
          <img src={ROOM_SHARED_ART.enki} alt="Enki at his bench" draggable={false} className="ml-auto block w-[38%] max-w-16" style={{ filter: "drop-shadow(0 4px 6px rgba(0,0,0,.6))" }} />
          <span className="block text-[11px] font-bold uppercase tracking-widest text-amber-100/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>Enki's bench</span>
        </button>
        {benchOpen ? (
          <div className="mt-1 space-y-0.5 text-[12px] text-white/85" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
            {groups.map((g) => (
              <p key={g.id}>{g.count} {label(g.type)} — embark {cellCode(toPct(g.x), toPct(g.y))} · T+{g.enterAtS}</p>
            ))}
            <p className="text-white/60">Paint: no paint verb stands in the game for field squads — Enki's squirter stays capped (named gap).</p>
          </div>
        ) : null}
      </div>

      {/* THE OFFICER — Azazel-3 stands at the field's edge */}
      <button type="button" data-testid="formation-officer" onClick={() => { setOfficerLine(`${groups.length} groups stand on ${formation.name}'s ground. ${dirty ? "The arrangement under your finger is not carved in yet." : "The field stands as filed."}`); }}
        className="absolute bottom-[10%] left-[46%] w-[9%] max-w-16 touch-manipulation bg-transparent" aria-label="The officer — Azazel-3">
        <img src={ROOM_SHARED_ART.officer} alt="" aria-hidden="true" draggable={false} className="block w-full" style={{ filter: "drop-shadow(0 4px 6px rgba(0,0,0,.6))" }} />
      </button>
      {officerLine ? (
        <p className="absolute bottom-[22%] left-1/2 w-[min(90vw,420px)] -translate-x-1/2 text-center text-[13px] text-sky-100/90" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }} data-testid="formation-officer-line">
          {officerLine}
        </p>
      ) : null}
    </OperationsRoomShell>
  );
}

/** The Bulge pentagon for one group — from formation-plan's own soak
 *  read (survival) + the group's real numbers; axes labelled by what
 *  they are. */
function BulgeCarve({ group, groups }: { group: FormationPlanGroup; groups: FormationPlanGroup[] }) {
  const read = groupSoakRead(group, { groups, updatedAt: 0 });
  const total = groups.reduce((s, g) => s + g.count, 0);
  const axes = [
    { name: "Stood", v: read.survival01 },
    { name: "Numbers", v: total > 0 ? group.count / total : 0 },
    { name: "Range", v: TROOP_RANGE_M[group.type] / 1000 },
    { name: "Weight", v: supplyWeight(group.type) / 2 },
    { name: "Clock", v: Math.min(1, group.enterAtS / 300) },
  ];
  const R = 40;
  const pts = axes.map((a, i) => {
    const ang = (i / 5) * Math.PI * 2 - Math.PI / 2;
    return `${50 + Math.cos(ang) * a.v * R},${50 + Math.sin(ang) * a.v * R}`;
  }).join(" ");
  return (
    <div className="mt-1 flex items-center justify-center gap-3">
      <svg viewBox="0 0 100 100" style={{ width: "104px", filter: "drop-shadow(0 2px 8px rgba(0,0,0,.8))" }} aria-hidden="true" data-testid="carve-bulge">
        <polygon points={axes.map((_, i) => { const ang = (i / 5) * Math.PI * 2 - Math.PI / 2; return `${50 + Math.cos(ang) * R},${50 + Math.sin(ang) * R}`; }).join(" ")} fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="0.7" />
        <polygon points={pts} fill="rgba(255,150,60,.35)" stroke="#ffb35c" strokeWidth="1.2" />
        {axes.map((a, i) => { const ang = (i / 5) * Math.PI * 2 - Math.PI / 2; return (<text key={a.name} x={50 + Math.cos(ang) * (R + 9)} y={50 + Math.sin(ang) * (R + 9)} fill="rgba(255,255,255,.85)" fontSize="6.5" textAnchor="middle" dominantBaseline="middle">{a.name}</text>); })}
      </svg>
      <p className="text-left text-[12px] text-white/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
        Reads ~{read.survivalPct}% standing,<br />buys ~{read.secondsBought}s{read.screened ? " · screened" : ""}{read.inCover ? " · in cover" : ""}
      </p>
    </div>
  );
}
