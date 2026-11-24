// BARRACKS — operation 2 (Rooms Integration, Nov 23 2026). Two faces
// on real data, per the checkpoint mapping. NO SQUARES: every Lab
// panel converts to the room's own objects (conversion log in the
// checkpoint).
//
//   CAVE — the iron-ring dial turns the REAL troop roster (TroopsTab's
//     data: war/troops rosterByType/rosterByTier over state.troops).
//     The hologram is the selected troop's real cut (rooms-art
//     BARRACKS_TROOP_CUTS); touch-spin by dragging the figure himself
//     — Warden carries his true back cut; the other four have NO back
//     cut in the game (named gap, carried front, said on the wall).
//     Stats are carved text on the cave wall from real troop numbers
//     (job, range, supply weight, at-home count, tier spread, OFF/DEF
//     from the kind's real weapon family at its built tier). The
//     Bulge pentagon (SVG) is drawn from five real derived numbers;
//     tap cycles its size. The DISTANCE stone cycles figure scale.
//     Radar set in the rock: sweep + the real tower read, tap cycles
//     the range steps.
//   SLEEPING QUARTERS — the second Lab painting as the surface.
//     ARMORY rack: the game's real weapons (armory.ts raceFamilies +
//     state.armory built tiers) hang as tags on the rack; tap a tag
//     or drag the rack to turn it; OFF/DEF read on the weapon's tag.
//     OFFICER'S FIELD SLATE: the mini flick-field on the table's own
//     surface — groups of the first standby formation's real plan
//     (formation-plan defaultPlanForFormation when unsaved), figures
//     dragged on the table, the SAVE stone fires the real
//     saveFormationPlanFn through play.tsx's act() plumbing.
//     POSTS: post stones at the quarters' foot — the game's real
//     appointable posts (escort.ts ESCORT_FIELDS); the bench stands
//     as name stones of the earned roster beside the post; appoint /
//     stand-down fire assignFieldHeroFn (one hero, one post — the
//     game's own rules, enforced server-side). The Lab's
//     OFFICER/DRILL/QUARTERMASTER posts do not exist as such in the
//     game; the six real fields stand instead (named in checkpoint).
//     The Bulge sub-door → Mail (its ruled home). Doors in the walls
//     = camp doors. Leave = the cave mouth (the shell's door).
import { useMemo, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import type { Tab } from "../../game/nav-slots";
import {
  TROOP_TYPES, TROOP_JOBS, TROOP_RANGE_M, label, rosterByTier, rosterByType,
  supplyWeight, tierPowerMult, type TroopType,
} from "../../game/war/troops";
import { raceFamilies, weaponStats, modelName, type WeaponType, type WeaponTier } from "../../game/armory";
import { ESCORT_FIELDS, assignedEscortId, type EscortFieldId } from "../../game/escort";
import { HERO_BY_ID } from "../../game/heroes-data";
import { recommendedFieldsFor } from "../../game/hero-placement";
import { defaultPlanForFormation } from "../../game/formation-plan";
import type { FormationPlan, FormationPlanGroup } from "../../game/formations";
import { radarTowerHeld } from "../../game/ground/ground-radar";
import { BARRACKS_SKINS, BARRACKS_TROOP_CUTS, ROOM_TROOP_CUTS, roomHasLabPainting } from "../../game/rooms-art";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";

/** Cave order — the Lab band's order. */
const BAND: TroopType[] = ["warden", "bulwark", "longeye", "reaver", "thunder"];
/** Each troop kind's weapon family (the same five war roles). */
const FAMILY_OF: Record<TroopType, WeaponType> = {
  bulwark: "frontline", reaver: "assault", longeye: "precision", thunder: "siege", warden: "engine",
};
const CUT_OF: Record<TroopType, string> = {
  warden: BARRACKS_TROOP_CUTS.wardenFront, bulwark: BARRACKS_TROOP_CUTS.bulwark,
  longeye: BARRACKS_TROOP_CUTS.longeye, reaver: BARRACKS_TROOP_CUTS.reaver, thunder: BARRACKS_TROOP_CUTS.thunder,
};
const DISTANCES = [
  { name: "NEAR · FULL", scale: 1 },
  { name: "FIELD · 220", scale: 0.62 },
  { name: "FAR · 110", scale: 0.4 },
] as const;
const RADAR_STEPS = ["×1", "×2", "×4"] as const;
const FIELD_LABEL: Record<EscortFieldId, string> = {
  helm: "the Helm", exploration: "Exploration", barracks: "the Barracks",
  sanctuary: "the Sanctuary", lab: "the Lab", beachhead: "the Beachhead",
};

export default function BarracksRoom({
  state, raceId, onLeave, onNavigate, onOpenMailbox, onAssignField, onSaveFormationPlan,
}: {
  state: GameState;
  raceId?: string | null;
  onLeave: () => void;
  onNavigate: (tab: Tab) => void;
  onOpenMailbox: () => void;
  onAssignField: (field: EscortFieldId, heroId: string | null) => void;
  onSaveFormationPlan: (formationId: string, plan: FormationPlan) => void;
}) {
  const [face, setFace] = useState<"cave" | "quarters">("cave");
  const labPainting = roomHasLabPainting("barracks", raceId);
  return (
    <OperationsRoomShell room="barracks" raceId={raceId} title="Barracks"
      sub={face === "cave" ? "The Cave — the band lives here" : "Sleeping Quarters — rack, slate and posts"} onLeave={onLeave}>
      {face === "quarters" && labPainting ? (
        <img src={BARRACKS_SKINS.quarters} alt="" aria-hidden="true" draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
      ) : null}
      {face === "cave"
        ? <Cave state={state} onToQuarters={() => setFace("quarters")} />
        : <Quarters state={state} onToCave={() => setFace("cave")} onNavigate={onNavigate}
            onOpenMailbox={onOpenMailbox} onAssignField={onAssignField} onSaveFormationPlan={onSaveFormationPlan} />}
    </OperationsRoomShell>
  );
}

// ============================================================================
// THE CAVE
// ============================================================================
function Cave({ state, onToQuarters }: { state: GameState; onToQuarters: () => void }) {
  const [idx, setIdx] = useState(0);
  const [facing, setFacing] = useState(0); // degrees, drag-spin on the figure himself
  const [bulgeSize, setBulgeSize] = useState(1); // 0 small · 1 full · 2 large
  const [distIdx, setDistIdx] = useState(0);
  const [radarIdx, setRadarIdx] = useState(0);
  const kind = BAND[idx];
  const roster = state.troops?.home.roster ?? null;
  const byType = roster ? rosterByType(roster) : null;
  const byTier = roster ? rosterByTier(roster) : null;
  const count = byType ? byType[kind] : 0;
  const tiers = byTier ? byTier[kind] : { 1: 0, 2: 0, 3: 0, 4: 0 };
  // The colony's race, resolved the way the standing surfaces resolve
  // a null state.race (CommandOverview / CradleOverview): the player's
  // race, else this race-locked world's own race, else the default.
  const race = state.race ?? WORLD_CONFIG_PUBLIC.raceLock ?? "watchers";
  const fam = FAMILY_OF[kind];
  const builtTier = (state.armory?.[fam]?.tier ?? 0) as number;
  const wstats = weaponStats(fam, Math.max(1, Math.min(4, builtTier)) as WeaponTier);
  const avgTier = count > 0 ? (tiers[1] * 1 + tiers[2] * 2 + tiers[3] * 3 + tiers[4] * 4) / count : 1;
  const towerHeld = useMemo(
    () => (state.beachheads ?? []).some((bh) => radarTowerHeld(bh, state.gameId ?? "")),
    [state.beachheads, state.gameId],
  );

  const showBack = kind === "warden" && facing > 120 && facing < 240;
  const cut = showBack ? BARRACKS_TROOP_CUTS.wardenBack : CUT_OF[kind];
  const squash = Math.abs(Math.cos((facing * Math.PI) / 180));
  const figDrag = useRef<{ x: number; last: number } | null>(null);
  const dialDrag = useRef<{ x: number; acc: number } | null>(null);

  // Bulge pentagon — five axes, every one a real number of this kind.
  const totalTroops = byType ? TROOP_TYPES.reduce((s, t) => s + byType[t], 0) : 0;
  const axes = [
    { name: "Power", v: Math.min(1, (supplyWeight(kind) * tierPowerMult(Math.round(avgTier))) / 6.4) },
    { name: "Range", v: TROOP_RANGE_M[kind] / 1000 },
    { name: "Numbers", v: totalTroops > 0 ? count / totalTroops : 0 },
    { name: "Weight", v: supplyWeight(kind) / 2 },
    { name: "Tier", v: avgTier / 4 },
  ];
  const bulgeScale = [44, 62, 80][bulgeSize];
  const pts = axes.map((a, i) => {
    const ang = (i / 5) * Math.PI * 2 - Math.PI / 2;
    return `${50 + Math.cos(ang) * a.v * bulgeScale},${50 + Math.sin(ang) * a.v * bulgeScale}`;
  }).join(" ");

  const step = (d: number) => { setIdx((i) => (i + d + BAND.length) % BAND.length); setFacing(0); };

  return (
    <>
      {/* ghost figures at the cave edges — tap to step the band */}
      {(["prev", "next"] as const).map((side) => {
        const g = BAND[(idx + (side === "prev" ? -1 : 1) + BAND.length) % BAND.length];
        return (
          <button key={side} type="button" data-testid={`cave-ghost-${side}`}
            aria-label={`Turn the band to the ${label(g)}`}
            onClick={() => step(side === "prev" ? -1 : 1)}
            className={`absolute bottom-[24%] w-[13%] touch-manipulation bg-transparent opacity-45 active:opacity-80 ${side === "prev" ? "left-[1.5%]" : "right-[1.5%]"}`}>
            <img src={CUT_OF[g]} alt="" aria-hidden="true" draggable={false} className="block w-full" />
          </button>
        );
      })}

      {/* THE HOLOGRAM — touch-spin by dragging the figure himself */}
      <div className="absolute bottom-[17.5%] left-[6%] w-[38%] max-w-[300px] touch-none select-none"
        data-testid="cave-hologram"
        onPointerDown={(e: RPointerEvent<HTMLDivElement>) => { figDrag.current = { x: e.clientX, last: e.clientX }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
        onPointerMove={(e: RPointerEvent<HTMLDivElement>) => {
          if (!figDrag.current) return;
          const dx = e.clientX - figDrag.current.last; figDrag.current.last = e.clientX;
          setFacing((f) => ((f + dx * 0.9) % 360 + 360) % 360);
        }}
        onPointerUp={() => { figDrag.current = null; }}>
        <img src={cut} alt={`${label(kind)} hologram — drag him to turn him`} draggable={false}
          className="block w-full"
          style={{
            transform: `scale(${DISTANCES[distIdx].scale}) scaleX(${0.25 + 0.75 * squash})`,
            transformOrigin: "bottom center",
            filter: "drop-shadow(0 0 18px rgba(96,180,255,.45)) drop-shadow(0 8px 10px rgba(0,0,0,.6))",
          }} />
        <p className="mt-1 text-center text-[11px] text-sky-200/70" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          {kind === "warden" ? "drag him — front to back" : "drag him — no back cut was ever drawn for this kind; his front is carried around (named on the wall)"}
        </p>
      </div>

      {/* STATS CARVED ON THE WALL — text in the rock, right of the figure */}
      <div className="absolute right-[6.5%] top-[14.8%] w-[42.5%] max-w-[340px]" data-testid="cave-carve">
        <p className="text-xl font-black uppercase tracking-wide text-amber-50" style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>{label(kind)}</p>
        <p className="text-[13px] font-semibold text-sky-200/90" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>{TROOP_JOBS[kind]}</p>
        <dl className="mt-2 space-y-0.5 text-[13px] text-white/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          <div className="flex justify-between gap-2"><dt>At home</dt><dd className="font-bold text-white">{count}</dd></div>
          <div className="flex justify-between gap-2"><dt>Tiers</dt><dd className="font-bold text-white">{[1, 2, 3, 4].filter((t) => tiers[t as 1] > 0).map((t) => `T${t} ×${tiers[t as 1]}`).join(" · ") || "—"}</dd></div>
          <div className="flex justify-between gap-2"><dt>Range</dt><dd className="font-bold text-white">{TROOP_RANGE_M[kind]} m</dd></div>
          <div className="flex justify-between gap-2"><dt>Supply weight</dt><dd className="font-bold text-white">{supplyWeight(kind)}</dd></div>
          <div className="flex justify-between gap-2"><dt>OFF · {raceFamilies(race)[FAMILY_ORDER(fam)]?.name ?? fam}</dt><dd className="font-bold text-white">{wstats.power}</dd></div>
          <div className="flex justify-between gap-2"><dt>DEF · guard</dt><dd className="font-bold text-white">{wstats.guard}</dd></div>
          <div className="flex justify-between gap-2"><dt>Weapon tier built</dt><dd className="font-bold text-white">{builtTier > 0 ? `T${builtTier}` : "not built"}</dd></div>
        </dl>
        {/* THE BULGE — pentagon from the real numbers above; tap cycles size */}
        <button type="button" data-testid="cave-bulge" aria-label="The Bulge — tap to change its size"
          onClick={() => setBulgeSize((s) => (s + 1) % 3)}
          className="mt-2 touch-manipulation bg-transparent">
          <svg viewBox="0 0 100 100" className="block" style={{ width: `${[92, 128, 164][bulgeSize]}px`, filter: "drop-shadow(0 2px 8px rgba(0,0,0,.8))" }} aria-hidden="true">
            <polygon points={axes.map((_, i) => { const ang = (i / 5) * Math.PI * 2 - Math.PI / 2; return `${50 + Math.cos(ang) * bulgeScale},${50 + Math.sin(ang) * bulgeScale}`; }).join(" ")} fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="0.7" />
            <polygon points={pts} fill="rgba(255,150,60,.35)" stroke="#ffb35c" strokeWidth="1.2" />
            {axes.map((a, i) => { const ang = (i / 5) * Math.PI * 2 - Math.PI / 2; return (<text key={a.name} x={50 + Math.cos(ang) * (bulgeScale + 9)} y={50 + Math.sin(ang) * (bulgeScale + 9)} fill="rgba(255,255,255,.85)" fontSize="6.5" textAnchor="middle" dominantBaseline="middle">{a.name}</text>); })}
          </svg>
        </button>
      </div>

      {/* RADAR SET IN THE ROCK (Lab: left 3.5%, top 24%) — tap cycles range */}
      <button type="button" data-testid="cave-radar" aria-label={`Cave radar — range ${RADAR_STEPS[radarIdx]}, tap to cycle`}
        onClick={() => setRadarIdx((i) => (i + 1) % RADAR_STEPS.length)}
        className="absolute left-[3.5%] top-[24%] aspect-square w-[16%] max-w-28 touch-manipulation rounded-full bg-transparent"
        style={{ boxShadow: "inset 0 0 24px rgba(45,212,191,.3)", background: "radial-gradient(circle, rgba(8,30,28,.5), transparent 72%)" }}>
        <span aria-hidden="true" className="absolute inset-0 animate-[spin_5s_linear_infinite] rounded-full" style={{ background: "conic-gradient(from 0deg, rgba(45,212,191,.35), transparent 22%)" }} />
        <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-teal-100/90" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
          {towerHeld ? RADAR_STEPS[radarIdx] : "no tower"}
        </span>
      </button>

      {/* THE IRON-RING DIAL — drag turns the band, tap steps one man */}
      <div className="absolute bottom-[2.5%] left-1/2 flex -translate-x-1/2 flex-col items-center" data-testid="cave-dial">
        <div role="button" tabIndex={0} aria-label="The iron ring — drag to turn the band, tap to step"
          className="flex h-24 w-24 touch-none items-center justify-center rounded-full"
          style={{ border: "5px solid rgba(190,160,110,.65)", boxShadow: "inset 0 0 22px rgba(0,0,0,.75), 0 0 18px rgba(255,150,60,.25)", background: "radial-gradient(circle, rgba(30,24,16,.65), rgba(8,6,4,.85))" }}
          onPointerDown={(e: RPointerEvent<HTMLDivElement>) => { dialDrag.current = { x: e.clientX, acc: 0 }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e: RPointerEvent<HTMLDivElement>) => {
            if (!dialDrag.current) return;
            dialDrag.current.acc += e.clientX - dialDrag.current.x; dialDrag.current.x = e.clientX;
            if (Math.abs(dialDrag.current.acc) > 46) { step(dialDrag.current.acc > 0 ? 1 : -1); dialDrag.current.acc = 0; }
          }}
          onPointerUp={() => { if (dialDrag.current && Math.abs(dialDrag.current.acc) < 6) step(1); dialDrag.current = null; }}>
          <span aria-hidden="true" className="text-2xl text-amber-200/90">⟳</span>
        </div>
        <div className="mt-1 flex gap-3">
          {BAND.map((k, i) => (
            <button key={k} type="button" aria-label={`Turn to the ${label(k)}`} data-testid={`cave-claw-${k}`}
              onClick={() => { setIdx(i); setFacing(0); }}
              className="touch-manipulation bg-transparent px-1 text-[11px] font-bold uppercase tracking-wider"
              style={{ color: i === idx ? "#ffd9a0" : "rgba(255,255,255,.5)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              {label(k)}
            </button>
          ))}
        </div>
      </div>

      {/* DISTANCE stone — cycles the figure's scale */}
      <button type="button" data-testid="cave-distance" aria-label="Distance stone — cycle the figure's scale"
        onClick={() => setDistIdx((i) => (i + 1) % DISTANCES.length)}
        className="absolute bottom-[13%] left-[3%] touch-manipulation bg-transparent text-left text-[12px] font-bold uppercase tracking-widest text-white/80"
        style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
        Distance<br />{DISTANCES[distIdx].name}
      </button>

      {/* SLEEPING QUARTERS door (Lab: right 3%, bottom 12.5%, w 25%) */}
      <button type="button" data-testid="cave-quarters-door" onClick={onToQuarters}
        className="absolute bottom-[12.5%] right-[3%] w-[25%] max-w-44 touch-manipulation bg-transparent py-3 text-center text-sm font-bold uppercase tracking-widest text-amber-100/90 active:translate-y-0.5"
        style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
        Sleeping<br />Quarters →
      </button>
    </>
  );
}

function FAMILY_ORDER(fam: WeaponType): number {
  return (["frontline", "assault", "precision", "siege", "engine"] as WeaponType[]).indexOf(fam);
}

// ============================================================================
// SLEEPING QUARTERS
// ============================================================================
function Quarters({
  state, onToCave, onNavigate, onOpenMailbox, onAssignField, onSaveFormationPlan,
}: {
  state: GameState;
  onToCave: () => void;
  onNavigate: (tab: Tab) => void;
  onOpenMailbox: () => void;
  onAssignField: (field: EscortFieldId, heroId: string | null) => void;
  onSaveFormationPlan: (formationId: string, plan: FormationPlan) => void;
}) {
  const race = state.race ?? WORLD_CONFIG_PUBLIC.raceLock ?? "watchers";
  const families = raceFamilies(race);
  const [rackIdx, setRackIdx] = useState(0);
  const fam = families.length ? families[((rackIdx % families.length) + families.length) % families.length] : null;
  const famTier = fam ? ((state.armory?.[fam.id]?.tier ?? 0) as number) : 0;
  const famStats = fam ? weaponStats(fam.id, Math.max(1, Math.min(4, famTier)) as WeaponTier) : null;

  const [post, setPost] = useState<EscortFieldId>("barracks");
  const holder = assignedEscortId(state, post);
  const bench = useMemo(() => {
    const earned = (state.earnedHeroes ?? []).map((h) => h.id);
    return earned.sort((a, b) => {
      const ra = recommendedFieldsFor(a).find((r) => r.field === post)?.rank ?? 99;
      const rb = recommendedFieldsFor(b).find((r) => r.field === post)?.rank ?? 99;
      return ra - rb;
    });
  }, [state.earnedHeroes, post]);

  return (
    <>
      {/* ARMORY RACK — weapons hang as tags on the rack (Lab hotspot:
          right −1%, top 12.8%); tap a tag, or the ‹ › knobs, to turn it */}
      <div className="absolute right-[1%] top-[10%] w-[52%] max-w-[380px]" data-testid="quarters-rack">
        <p className="text-right text-[11px] font-bold uppercase tracking-widest text-amber-100/80" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>The Armory rack</p>
        <div className="mt-1 flex items-start justify-end gap-1.5">
          <button type="button" aria-label="Turn the rack back" data-testid="rack-prev" onClick={() => setRackIdx((i) => i - 1)}
            className="touch-manipulation bg-transparent px-1 text-lg text-amber-100/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>‹</button>
          {families.map((f, i) => {
            const sel = fam?.id === f.id;
            const t = (state.armory?.[f.id]?.tier ?? 0) as number;
            return (
              <button key={f.id} type="button" data-testid={`rack-tag-${f.id}`} aria-pressed={sel}
                onClick={() => setRackIdx(i)}
                className="touch-manipulation bg-transparent text-center"
                style={{ transform: sel ? "translateY(4px)" : undefined }}>
                <span aria-hidden="true" className="mx-auto block h-3 w-px bg-amber-200/50" />
                <span className="block max-w-[64px] text-[11px] font-bold leading-tight"
                  style={{ color: sel ? "#ffd9a0" : "rgba(255,255,255,.65)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                  {f.icon} {f.name}
                </span>
                <span className="block text-[10px] text-white/55" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>{t > 0 ? `T${t}` : "unbuilt"}</span>
              </button>
            );
          })}
          <button type="button" aria-label="Turn the rack forward" data-testid="rack-next" onClick={() => setRackIdx((i) => i + 1)}
            className="touch-manipulation bg-transparent px-1 text-lg text-amber-100/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>›</button>
        </div>
        {fam && famStats ? (
          <p className="mt-1 text-right text-[12px] leading-snug text-white/85" data-testid="rack-read"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            {modelName(race, fam, Math.max(1, Math.min(4, famTier)) as WeaponTier)} — OFF {famStats.power} · DEF {famStats.guard} · precision {famStats.precision} · logistics {famStats.logistics}
            <span className="block text-white/60">{fam.role}{famTier === 0 ? " — not built yet; the Armory tab raises her" : ""}</span>
          </p>
        ) : (
          <p className="mt-1 text-right text-[12px] text-white/70" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>No weapon families are catalogued for this race yet.</p>
        )}
      </div>

      <FieldSlate state={state} onSaveFormationPlan={onSaveFormationPlan} onNavigate={onNavigate} />

      {/* POSTS — stones at the quarters' foot; the bench stands beside
          the chosen post as name stones of the earned roster */}
      <div className="absolute inset-x-[2%] bottom-[1.3%]" data-testid="quarters-posts">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
          {ESCORT_FIELDS.map((f) => {
            const h = assignedEscortId(state, f);
            const sel = post === f;
            return (
              <button key={f} type="button" data-testid={`post-stone-${f}`} aria-pressed={sel}
                onClick={() => setPost(f)}
                className="touch-manipulation bg-transparent text-left">
                <span className="block text-[11px] font-bold uppercase tracking-widest"
                  style={{ color: sel ? "#ffd9a0" : "rgba(255,255,255,.6)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>{FIELD_LABEL[f]}</span>
                <span className="block text-[12px] text-white/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                  {h ? (HERO_BY_ID[h]?.name ?? h) : "stands empty"}
                </span>
              </button>
            );
          })}
          <button type="button" data-testid="quarters-bulge-door" onClick={onOpenMailbox}
            className="touch-manipulation bg-transparent text-left text-[12px] font-semibold text-sky-200/90 underline decoration-dotted underline-offset-4"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            Bulge · Battle Reports →
          </button>
          <button type="button" data-testid="quarters-cave-door" onClick={onToCave}
            className="touch-manipulation bg-transparent text-left text-[12px] font-bold uppercase tracking-widest text-amber-100/90"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            ← The Cave
          </button>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1" data-testid="post-bench">
          <span className="text-[11px] uppercase tracking-widest text-white/55" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            Bench for {FIELD_LABEL[post]} — best first:
          </span>
          {bench.length === 0 ? (
            <span className="text-[12px] text-white/70" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>No heroes earned yet — the bench stands empty.</span>
          ) : bench.map((id) => {
            const rank = recommendedFieldsFor(id).find((r) => r.field === post);
            const isHolder = holder === id;
            return (
              <button key={id} type="button" data-testid={`bench-hero-${id}`}
                onClick={() => onAssignField(post, isHolder ? null : id)}
                className="touch-manipulation bg-transparent text-[13px] font-semibold"
                style={{ color: isHolder ? "#ffd9a0" : "rgba(255,255,255,.85)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                {HERO_BY_ID[id]?.name ?? id}{rank ? ` · #${rank.rank} of ${rank.depth}` : ""}{isHolder ? " — holds it (tap to stand down)" : ""}
              </button>
            );
          })}
        </div>
      </div>

      {/* wall doors — camp doors in the quarters' walls */}
      <nav className="absolute left-[2%] top-[10%] flex flex-col gap-1.5" aria-label="Camp doors" data-testid="quarters-doors">
        {([["room-command", "Command Center"], ["room-forge", "Forge"], ["room-formation", "Formation"]] as [Tab, string][]).map(([t, n]) => (
          <button key={t} type="button" onClick={() => onNavigate(t)}
            className="touch-manipulation bg-transparent text-left text-[13px] font-semibold uppercase tracking-wider text-white/70 active:text-amber-200"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            {n} →
          </button>
        ))}
      </nav>
    </>
  );
}

// ============================================================================
// THE OFFICER'S FIELD SLATE — the flick-field on the table's own surface
// (Lab: left 4%–right 4%, bottom 8.4%). Groups of the first standby
// formation's real plan; drag a figure on the table; the SAVE stone
// fires saveFormationPlanFn. No boxed panel — the table IS the field.
// ============================================================================
function FieldSlate({
  state, onSaveFormationPlan, onNavigate,
}: {
  state: GameState;
  onSaveFormationPlan: (formationId: string, plan: FormationPlan) => void;
  onNavigate: (tab: Tab) => void;
}) {
  const formation = (state.formations?.formations ?? []).find((f) => f.status === "standby") ?? (state.formations?.formations ?? [])[0] ?? null;
  const [groups, setGroups] = useState<FormationPlanGroup[] | null>(null);
  const [dirty, setDirty] = useState(false);
  const live = groups ?? (formation ? (formation.plan?.groups ?? defaultPlanForFormation(formation, Date.now()).groups) : []);
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const dragId = useRef<string | null>(null);

  if (!formation) {
    return (
      <div className="absolute inset-x-[4%] bottom-[16%] text-center" data-testid="field-slate-empty">
        <p className="text-sm text-white/85" style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
          The Field Slate stands empty — no formation has been made yet.
        </p>
        <button type="button" onClick={() => onNavigate("room-formation")}
          className="mt-1 touch-manipulation bg-transparent text-sm font-semibold text-amber-200 underline decoration-dotted underline-offset-4"
          style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Make one on the Formation field →
        </button>
      </div>
    );
  }

  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (!dragId.current || !fieldRef.current) return;
    const r = fieldRef.current.getBoundingClientRect();
    const x = Math.min(1.5, Math.max(0, ((e.clientX - r.left) / r.width) * 1.5));
    const y = Math.min(1.5, Math.max(0, ((e.clientY - r.top) / r.height) * 1.5));
    setGroups((gs) => (gs ?? live).map((g) => (g.id === dragId.current ? { ...g, x, y } : g)));
    setDirty(true);
  };

  return (
    <div className="absolute inset-x-[4%] bottom-[15%]" data-testid="field-slate">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <p className="text-[12px] font-bold uppercase tracking-widest text-amber-100/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Officer's Field Slate — {formation.name}
        </p>
        <button type="button" data-testid="field-slate-save" disabled={!dirty}
          onClick={() => { onSaveFormationPlan(formation.id, { groups: live, updatedAt: Date.now() }); setDirty(false); }}
          className="touch-manipulation bg-transparent text-[13px] font-bold uppercase tracking-widest disabled:opacity-40"
          style={{ color: "#ffd9a0", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          {dirty ? "Carve it in — save the plan" : "Plan as filed"}
        </button>
      </div>
      <div ref={fieldRef} className="relative h-[19vh] touch-none"
        onPointerMove={move} onPointerUp={() => { dragId.current = null; }}>
        {live.map((g) => (
          <div key={g.id} role="button" tabIndex={0} aria-label={`${g.count} ${label(g.type)} — drag on the slate`}
            data-testid={`slate-group-${g.id}`}
            className="absolute w-[9%] max-w-12 -translate-x-1/2 -translate-y-1/2 touch-none"
            style={{ left: `${(g.x / 1.5) * 100}%`, top: `${(g.y / 1.5) * 100}%` }}
            onPointerDown={(e: RPointerEvent<HTMLDivElement>) => { dragId.current = g.id; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}>
            <img src={ROOM_TROOP_CUTS[g.type]} alt="" aria-hidden="true" draggable={false} className="block w-full" style={{ filter: "drop-shadow(0 3px 5px rgba(0,0,0,.65))" }} />
            <span className="block text-center text-[10px] font-bold text-white/90" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>{g.count} · {g.role.replaceAll("_", " ").toLowerCase()}</span>
          </div>
        ))}
        <p className="pointer-events-none absolute bottom-0 left-1 text-[11px] text-white/60" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Flick a figure across the slate — the arrangement IS the formation.
        </p>
      </div>
    </div>
  );
}
