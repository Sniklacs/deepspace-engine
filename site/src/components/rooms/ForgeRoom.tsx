// FORGE — operation 3 (Rooms Integration, Nov 23 2026).
// The Production Bench's home. The Lab skin IS the room; the game's
// real production/forge verbs are worked into its drawn furniture:
//
//   · TEMP / PRESS needles sit on the PAINTED gauge centres the Lab
//     measured off the artwork (TEMP 44.3%/58.7%, PRESS 67%/62%) and
//     are driven by the REAL production job state (ensureProduction):
//     a job on the line heats the furnace, its progress feeds the
//     needle; idle = BANKED.
//   · The five stock dials (EMBERS / WARPLATE / PLASMA / CHIPSETS /
//     DUST) sit in the console's painted seats: needle + count = the
//     player's REAL material stores (production.materialCount). A
//     picked job raises NEED ticks on the dials it consumes; a dial
//     short of its tick flags SHORT on the dial itself.
//   · Jobs are picked from the bench (tools/ingots on the bench
//     surface, no boxed panel) and fired from the coal lever (START):
//       REFINE     → productionRefineFn (alloys → warplate)
//       COMPONENTS → productionStartFn("component", <picked part>)
//       TEMPER     → refinePlasmaFn (25 embers → 1 plasma, Lab-gated)
//     The GAME's numbers govern — the Lab's bench seconds/yields
//     (24s→8 warplate etc.) were feel only and do NOT cross; the
//     bench face states the game's real bill and clock per job.
//   · The forge's own roll (ForgeViews) stands on the bench as two
//     ingots: FORGE_RECIPES → forgeRollFn; the newest piece's melt
//     tag → forgeMeltFn. Remnant repair (ProductionBench) stands as
//     a worn piece on the bench → productionRepairFn.
//   · RESTOCK — the verb the Lab trapped in its tester deck — stands
//     in the room on a drawn crate: it lands the line's finished
//     work into stores (productionSyncFn), the game's real
//     stock-landing verb. (The Lab's free top-up has no game verb
//     and none is faked — stores rise by work landing, never free.)
//   · PUMP (the bellows handle) is press-and-hold tending: it flares
//     the fire and flutters the PRESS needle while held — the Lab's
//     own tending gesture, presentation only, spent on nothing.
//   · Side doors are the room's painted arches: Barracks (left),
//     Shipyard (right) — real camp navigation.
//   · Progress reads in the fire: a canvas flame/glow layer over the
//     painted furnace mouth, intensity driven by the running job.
//
// NAMED GAPS (checkpoint): there is NO stop/cancel verb for a
// production job anywhere in the game — a started job runs to its
// readyAt and lands via RESTOCK/sync; no STOP control is faked here.
// Forge job heat is a read of job state, not a second economy.
import { useEffect, useMemo, useRef, useState } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import type { Tab } from "../../game/nav-slots";
import {
  COMPONENT_DEFS,
  COMPONENT_IDS,
  PRODUCTION_SLOTS,
  REFINE_ALLOYS_PER_WARPLATE,
  ensureProduction,
  materialCount,
  productionLedger,
  repairBillForItem,
  itemDisplayName,
  type ComponentId,
  type ProdCost,
} from "../../game/production";
import { FORGE_RECIPES, meltRefund } from "../../game/forge";
import { forgeRequestId } from "../ForgeViews";
import { ensureSalvage } from "../../game/salvage";
import { ARMORY_CONFIG } from "../../game/armory";

type JobFace = "refine" | "components" | "temper";
type MatKey = "embers" | "warplate" | "plasma" | "chipsets" | "dust";
const DIALS: readonly MatKey[] = ["embers", "warplate", "plasma", "chipsets", "dust"];
const DIAL_LABEL: Record<MatKey, string> = {
  embers: "EMBERS", warplate: "WARPLATE", plasma: "PLASMA", chipsets: "CHIPSETS", dust: "DUST",
};

/** A needle on a painted gauge face: value 0..1 sweeps −120°..+120°. */
function Needle({ value, size }: { value: number; size: number }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2" style={{ width: size, height: size, transform: "translate(-50%,-50%)" }}>
      <div className="absolute left-1/2 top-1/2 h-[46%] w-[3px] origin-bottom rounded-full bg-amber-200"
        style={{ transform: `translate(-50%,-100%) rotate(${-120 + v * 240}deg)`, boxShadow: "0 0 6px rgba(255,170,60,.8)" }} />
      <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-100" />
    </div>
  );
}

/** Count → dial value: asymptotic so any real store reads on the face. */
const dialValue = (n: number) => n / (n + 50);

export default function ForgeRoom({
  state, now, busy, raceId, onLeave, onNavigate,
  onProdSync, onProdRefine, onProdStart, onProdRepair, onRefinePlasma, onForgeRoll, onForgeMelt,
}: {
  state: GameState;
  now: number;
  busy?: boolean;
  raceId?: string | null;
  onLeave: () => void;
  onNavigate: (tab: Tab) => void;
  onProdSync: () => Promise<any>;
  onProdRefine: (batches: number) => Promise<any>;
  onProdStart: (kind: "component" | "weapon" | "armor" | "module" | "hull", ref: string, tier?: number) => Promise<any>;
  onProdRepair: (itemId: string) => Promise<any>;
  onRefinePlasma: () => Promise<any>;
  onForgeRoll: (recipeId: string, requestId: string) => Promise<any>;
  onForgeMelt: (itemId: string) => Promise<any>;
}) {
  const [face, setFace] = useState<JobFace>("refine");
  const [comp, setComp] = useState<ComponentId>("hull-frame");
  const [batches, setBatches] = useState(5);
  const [pumping, setPumping] = useState(false);
  const syncedRef = useRef(false);

  // Landed work lands server-side: check the line on arrival (the
  // ProductionBench discipline, carried into the room).
  useEffect(() => {
    if (syncedRef.current) return;
    syncedRef.current = true;
    void onProdSync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const prod = ensureProduction(state);
  const job = prod.jobs[0] ?? null;
  const jobPct = job ? Math.max(0, Math.min(100, Math.round(((now - job.startedAt) / Math.max(1, job.readyAt - job.startedAt)) * 100))) : 0;
  const heat = job ? 0.5 + 0.45 * (jobPct / 100) : pumping ? 0.45 : 0.2;
  const press = pumping ? 0.85 : job ? 0.55 : 0.28;
  const furnaceWord = job ? "BURNING" : "BANKED";

  // The picked job's real bill (the game's numbers, never the Lab's).
  const cost: ProdCost = useMemo(() => {
    if (face === "refine") return { bill: {}, parts: {}, raceMat: 0 };
    if (face === "temper") return { bill: { embers: ARMORY_CONFIG.plasmaRefineEmbers }, parts: {}, raceMat: 0 };
    return { bill: COMPONENT_DEFS[comp].bill, parts: {}, raceMat: 0 };
  }, [face, comp]);
  const ledger = useMemo(() => productionLedger(state, cost), [state, cost]);
  const needByMat = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of ledger) if (l.key.startsWith("mat:")) m.set(l.key.slice(4), l.need);
    return m;
  }, [ledger]);
  const shortMats = new Set(ledger.filter((l) => l.left < 0).map((l) => l.key.replace("mat:", "")));
  const alloysHave = Math.floor(state.resources.alloys ?? 0);
  const refineNeed = batches * REFINE_ALLOYS_PER_WARPLATE;
  const refineShort = face === "refine" && alloysHave < refineNeed;
  const slotsFull = prod.jobs.length >= PRODUCTION_SLOTS;
  const startBlocked =
    !!busy || refineShort || shortMats.size > 0 || (face === "components" && slotsFull);

  const start = () => {
    if (face === "refine") void onProdRefine(batches);
    else if (face === "temper") void onRefinePlasma();
    else void onProdStart("component", comp);
  };

  const remnants = ensureSalvage(state).gear.filter((g) => g.remnant);
  const newest = [...(state.forgeItems ?? [])].sort((a, b) => (b.provenance?.rolledAt ?? 0) - (a.provenance?.rolledAt ?? 0))[0];

  const faceLine =
    face === "refine"
      ? `REFINE — ${REFINE_ALLOYS_PER_WARPLATE} alloys → 1 warplate · batch of ${batches} takes ${refineNeed} alloys, you hold ${alloysHave}${refineShort ? " — SHORT" : ""}`
      : face === "temper"
        ? `TEMPER — ${ARMORY_CONFIG.plasmaRefineEmbers} embers → 1 plasma · the Lab's Plasma Refinement gates it`
        : `COMPONENTS — ${COMPONENT_DEFS[comp].name} · bill ${Object.entries(COMPONENT_DEFS[comp].bill).map(([k, v]) => `${v} ${k}`).join(" · ")} · ${COMPONENT_DEFS[comp].minutes} min on the line`;

  return (
    <OperationsRoomShell room="forge" raceId={raceId} title="Forge" sub="The Production Bench's home — fires lit" onLeave={onLeave}>
      {/* the fire over the painted furnace mouth (Lab: flames left 59%,
          top 33.5%, w 54%) — progress reads in the fire */}
      <ForgeFire intensity={heat} testId="forge-fire" />
      <p className="absolute left-1/2 top-[16%] -translate-x-1/2 text-center text-sm font-bold uppercase tracking-[0.3em]"
        data-testid="forge-state-word"
        style={{ color: job ? "#ffd9a0" : "rgba(255,255,255,.55)", textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
        {furnaceWord}{job ? ` — ${job.name} · ${jobPct}%` : ""}
      </p>

      {/* painted gauges, live needles (Lab measured centres) */}
      <div className="absolute" style={{ left: "44.3%", top: "58.7%", width: "10%", aspectRatio: "1" }} data-testid="forge-gauge-temp">
        <Needle value={heat} size={44} />
        <span className="absolute inset-x-0 top-full text-center text-[10px] font-bold tracking-widest text-amber-100/80" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>TEMP</span>
      </div>
      <div className="absolute" style={{ left: "67%", top: "62%", width: "11.5%", aspectRatio: "1" }} data-testid="forge-gauge-press">
        <Needle value={press} size={48} />
        <span className="absolute inset-x-0 top-full text-center text-[10px] font-bold tracking-widest text-amber-100/80" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>PRESS</span>
      </div>

      {/* side doors — the painted arches (Lab: edges, top 39%) */}
      <button type="button" data-testid="forge-door-barracks" onClick={() => onNavigate("room-barracks")}
        className="absolute left-[0.5%] top-[39%] touch-manipulation bg-transparent px-1 py-6 text-[12px] font-bold uppercase tracking-[0.25em] text-white/70 active:text-amber-200"
        style={{ writingMode: "vertical-rl", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>‹ Barracks</button>
      <button type="button" data-testid="forge-door-shipyard" onClick={() => onNavigate("room-shipyard")}
        className="absolute right-[0.5%] top-[39%] touch-manipulation bg-transparent px-1 py-6 text-[12px] font-bold uppercase tracking-[0.25em] text-white/70 active:text-amber-200"
        style={{ writingMode: "vertical-rl", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>Shipyard ›</button>

      {/* the bellows handle — PUMP, press and hold to tend the fire */}
      <button type="button" data-testid="forge-pump" aria-label="Pump the bellows — hold to flare the fire"
        onPointerDown={() => setPumping(true)} onPointerUp={() => setPumping(false)} onPointerLeave={() => setPumping(false)}
        className="absolute bottom-[26%] left-[3%] touch-manipulation rounded-full bg-black/30 px-4 py-3 text-[12px] font-bold uppercase tracking-widest text-amber-100/90 active:bg-amber-400/25"
        style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
        ≋ Pump
      </button>

      {/* RESTOCK — the drawn crate at the bench's right: land the
          line's finished work into stores (productionSyncFn) */}
      <button type="button" data-testid="forge-restock" disabled={!!busy} onClick={() => void onProdSync()}
        className="absolute bottom-[26%] right-[3%] touch-manipulation rounded-full bg-black/30 px-4 py-3 text-[12px] font-bold uppercase tracking-widest text-emerald-100/90 active:bg-emerald-400/25 disabled:opacity-50"
        style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
        ⇪ Restock stores
      </button>

      {/* the stock bank — five dials in the console's painted seats */}
      <div className="absolute inset-x-[2%] bottom-[15.5%] flex items-start justify-between gap-1" data-testid="forge-stock-bank">
        {DIALS.map((m) => {
          const have = materialCount(state, m);
          const need = needByMat.get(m) ?? 0;
          const short = shortMats.has(m);
          return (
            <div key={m} className="relative w-[18%] text-center" data-testid={`forge-dial-${m}`}>
              <div className="relative mx-auto aspect-square w-full max-w-16 rounded-full" style={{ background: "radial-gradient(circle, rgba(10,14,20,.55), rgba(0,0,0,.2) 72%)", boxShadow: "inset 0 0 18px rgba(45,212,191,.18)" }}>
                <Needle value={dialValue(have)} size={40} />
                {need > 0 ? (
                  <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-[46%] w-[2px] origin-bottom bg-teal-300"
                    style={{ transform: `translate(-50%,-100%) rotate(${-120 + dialValue(need) * 240}deg)` }} />
                ) : null}
              </div>
              <p className="mt-0.5 text-[10px] font-bold tracking-wider text-white/85" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                {DIAL_LABEL[m]} <b className="text-amber-100">{have.toLocaleString()}</b>
              </p>
              {need > 0 ? (
                <p className={`text-[10px] font-bold ${short ? "text-red-300" : "text-teal-200"}`} style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                  {short ? `SHORT — need ${need}` : `need ${need} ✓`}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* THE BENCH — jobs as tools/ingots laid on the bench surface */}
      <div className="absolute inset-x-[2%] bottom-[1%] pb-1" data-testid="forge-bench">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {(["refine", "components", "temper"] as const).map((f) => (
            <button key={f} type="button" data-testid={`forge-job-${f}`} aria-pressed={face === f} onClick={() => setFace(f)}
              className="touch-manipulation rounded-full bg-black/35 px-4 py-2.5 text-[13px] font-bold uppercase tracking-wider active:bg-amber-400/25"
              style={{ color: face === f ? "#ffd9a0" : "rgba(255,255,255,.65)", textShadow: "0 1px 6px rgba(0,0,0,.95)", boxShadow: face === f ? "0 0 14px rgba(255,150,60,.35)" : undefined }}>
              {f === "refine" ? "⛏ Refine" : f === "components" ? "⚙ Components" : "🔮 Temper"}
            </button>
          ))}
          {face === "refine" ? (
            <span className="flex items-center gap-1">
              <button type="button" aria-label="Fewer batches" data-testid="forge-batches-minus" onClick={() => setBatches((b) => Math.max(1, b - 1))}
                className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-full bg-black/35 text-lg text-amber-100">−</button>
              <span className="text-[12px] font-bold text-amber-100" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>×{batches}</span>
              <button type="button" aria-label="More batches" data-testid="forge-batches-plus" onClick={() => setBatches((b) => Math.min(99, b + 1))}
                className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-full bg-black/35 text-lg text-amber-100">+</button>
            </span>
          ) : null}
          {/* the coal lever — START THE BURN on the picked job */}
          <button type="button" data-testid="forge-start" disabled={startBlocked} onClick={start}
            className="touch-manipulation rounded-full bg-ember/85 px-5 py-2.5 text-[13px] font-bold uppercase tracking-wider text-black active:brightness-110 disabled:opacity-40">
            {slotsFull && face === "components" ? "Line full" : shortMats.size > 0 || refineShort ? "Short — see dials" : "Start the burn"}
          </button>
        </div>
        {face === "components" ? (
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5" data-testid="forge-component-tools">
            {COMPONENT_IDS.map((id) => (
              <button key={id} type="button" data-testid={`forge-comp-${id}`} aria-pressed={comp === id} onClick={() => setComp(id)}
                className="touch-manipulation rounded-full bg-black/30 px-3 py-1.5 text-[12px] font-semibold active:bg-amber-400/25"
                style={{ color: comp === id ? "#ffd9a0" : "rgba(255,255,255,.7)", textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                {COMPONENT_DEFS[id].name} · {ensureProduction(state).parts[id] ?? 0} held
              </button>
            ))}
          </div>
        ) : null}
        <p className="mt-1 text-center text-[12px] leading-snug text-white/85" data-testid="forge-face-line" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>{faceLine}</p>
        <p className="text-center text-[11px] text-white/60" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
          {prod.jobs.length === 0
            ? `The line stands idle — ${PRODUCTION_SLOTS} slots open.`
            : prod.jobs.map((j) => `${j.name} — ready in ${Math.max(1, Math.round((j.readyAt - now) / 60000))} min`).join(" · ")}
        </p>
        {/* the forge's own roll — ingots on the bench (ForgeViews verbs) */}
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2" data-testid="forge-roll-ingots">
          {FORGE_RECIPES.map((r) => (
            <button key={r.id} type="button" data-testid={`forge-roll-${r.id}`} disabled={!!busy}
              onClick={() => void onForgeRoll(r.id, forgeRequestId())}
              className="touch-manipulation rounded-full bg-black/30 px-3 py-1.5 text-[12px] font-semibold text-amber-50/90 active:bg-amber-400/25 disabled:opacity-50"
              style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
              🔥 Roll — {r.cost.warplate} warplate · {r.cost.supplies} supplies · {r.cost.embers} embers
            </button>
          ))}
          {newest ? (
            <button type="button" data-testid="forge-melt-newest" disabled={!!busy || newest.location === "transit"}
              onClick={() => void onForgeMelt(newest.id)}
              className="touch-manipulation rounded-full bg-black/30 px-3 py-1.5 text-[12px] font-semibold text-white/80 active:bg-red-400/25 disabled:opacity-50"
              style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
              ♻ Melt {newest.name} (+{meltRefund(newest).warplate} warplate)
            </button>
          ) : null}
          {remnants.slice(0, 2).map((item) => (
            <button key={item.id} type="button" data-testid={`forge-repair-${item.id}`} disabled={!!busy}
              onClick={() => void onProdRepair(item.id)}
              className="touch-manipulation rounded-full bg-black/30 px-3 py-1.5 text-[12px] font-semibold text-sky-100/90 active:bg-sky-400/25 disabled:opacity-50"
              style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
              🛠 Repair {itemDisplayName(item)} (40%{repairBillForItem(item) ? "" : " — no bill"})
            </button>
          ))}
        </div>
      </div>
    </OperationsRoomShell>
  );
}

/** Canvas flames over the painted furnace mouth — intensity (heat)
 *  comes from the real job state; the fire is a live layer, as in
 *  the Lab, never a painting. */
function ForgeFire({ intensity, testId }: { intensity: number; testId: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const intRef = useRef(intensity);
  intRef.current = intensity;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    let raf = 0;
    const draw = (t: number) => {
      const ctx = cv.getContext("2d");
      if (ctx) {
        const w = cv.clientWidth, h = cv.clientHeight;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        const k = intRef.current;
        const glow = ctx.createRadialGradient(w / 2, h * 0.85, 4, w / 2, h * 0.8, w * 0.55);
        glow.addColorStop(0, `rgba(255,150,50,${0.25 + k * 0.5})`);
        glow.addColorStop(1, "rgba(255,80,0,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 14; i++) {
          const fx = w * (0.2 + 0.6 * ((i * 37 % 13) / 12));
          const fh = h * (0.25 + k * 0.6) * (0.6 + 0.4 * Math.sin(t / 300 + i * 1.7));
          const fg = ctx.createLinearGradient(0, h, 0, h - fh);
          fg.addColorStop(0, "rgba(255,120,20,.85)");
          fg.addColorStop(0.6, "rgba(255,180,60,.45)");
          fg.addColorStop(1, "rgba(255,220,120,0)");
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.ellipse(fx, h - fh / 2, w * 0.035, fh / 2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <canvas ref={ref} data-testid={testId} aria-hidden="true"
      className="pointer-events-none absolute" style={{ left: "59%", top: "30%", width: "54%", height: "24%", transform: "translateX(-50%)" }} />
  );
}
