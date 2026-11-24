// FORGE — operation 3 (Rooms Integration, Nov 23 2026; made proper
// the same night — the Forge-proper pass).
// The Production Bench's home. The Lab skin IS the room; the game's
// real production/forge verbs are worked into its drawn furniture:
//
//   · THE TEMPERATURE IS REAL (restored — the integration shipped the
//     needle without the heat, and Hans convicted it from the floor:
//     "pretty but it's not functional"). The heat lives in the
//     production state (game/production.ts): 60..1000, always
//     cooling, raised by hand — STOKE (the coal iron, +70 a tap) and
//     PUMP (the bellows, +46 a second held, one server pulse a
//     second) — and it GOVERNS the room's burns: a job fired from
//     this room runs full pace with the heat in the band
//     (540..860), faster above it, and crawls at a third pace below
//     it. The TEMP needle and the degree read are that heat; the
//     state word is BANKED / STOKED / BURNING off the same number.
//     Firing a burn from cold primes the coals (+120, the Lab's own
//     courtesy, enforced server-side). PRESS reads the bellows:
//     heat + the pumping hand, as the Lab's did.
//   · The five stock dials (EMBERS / WARPLATE / PLASMA / CHIPSETS /
//     DUST) sit over the console: needle + count = the player's REAL
//     material stores (production.materialCount). A picked job
//     raises NEED ticks on the dials it consumes; a dial short of
//     its tick flags SHORT on the dial itself. Under the bench, the
//     picked job's bill stands as a spelled ledger plate — NEED /
//     HAVE / LEFT, or SHORT — one fact per line (the house ledger,
//     the same read ProductionBench renders).
//   · Jobs are picked from the bench and fired from the coal lever:
//       REFINE     → productionRefineFn (alloys → warplate, instant)
//       COMPONENTS → productionStartFn("component", <part>, forge)
//       TEMPER     → refinePlasmaFn (25 embers → 1 plasma, Lab-gated)
//     REFINE's bill is alloys — alloys has no dial, so its ledger
//     plate is where its NEED/HAVE/SHORT stands. The GAME's numbers
//     govern; the Lab's bench seconds/yields were feel only.
//   · The forge's own roll (ForgeViews) stands on the bench as
//     ingots: FORGE_RECIPES → forgeRollFn; the newest piece's melt
//     tag → forgeMeltFn. Remnant repair stands as a worn piece on
//     the bench → productionRepairFn (repair keeps the line's
//     standard pace — it is bench work, not a furnace burn).
//   · RESTOCK — the verb the Lab trapped in its tester deck — stands
//     in the room on a drawn crate: it lands the line's finished
//     work into stores (productionSyncFn).
//   · Side doors are the room's painted arches: Barracks (left),
//     Shipyard (right) — real camp navigation.
//   · Progress reads in the fire: a canvas flame/glow layer over
//     the painted furnace mouth, intensity driven by the real heat.
//
// NAMED GAPS (checkpoint): there is NO stop/cancel verb for a
// production job anywhere in the game — a started job runs to its
// readyAt and lands via RESTOCK/sync; no STOP control is faked here
// (the Lab had one; Hans's strike if he wants it built).
import { useEffect, useMemo, useRef, useState } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import type { Tab } from "../../game/nav-slots";
import {
  COMPONENT_DEFS,
  COMPONENT_IDS,
  FORGE_BAND_HI,
  FORGE_BAND_LO,
  FORGE_HEAT_MAX,
  FORGE_HEAT_MIN,
  PRODUCTION_SLOTS,
  REFINE_ALLOYS_PER_WARPLATE,
  ensureProduction,
  forgeHeatDecay,
  forgeHeatRate,
  forgeInBand,
  forgeTempOf,
  materialCount,
  productionLedger,
  repairBillForItem,
  itemDisplayName,
  type ComponentId,
  type LedgerLine,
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

/** Heat level → needle value 0..1 across the gauge's sweep. */
const heatValue = (level: number) =>
  Math.max(0, Math.min(1, (level - FORGE_HEAT_MIN) / (FORGE_HEAT_MAX - FORGE_HEAT_MIN)));

/** A needle on a painted gauge face: value 0..1 sweeps −120°..+120°.
 *  With `band`, the working band is drawn as a teal arc on the face
 *  and a bezel ring seats the needle on the painting. */
function Needle({ value, size, band }: { value: number; size: number; band?: boolean }) {
  const v = Math.max(0, Math.min(1, value));
  const bandLo = -120 + heatValue(FORGE_BAND_LO) * 240;
  const bandHi = -120 + heatValue(FORGE_BAND_HI) * 240;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2" style={{ width: size, height: size, transform: "translate(-50%,-50%)" }}>
      {band ? (
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" style={{ filter: "drop-shadow(0 1px 3px rgba(0,0,0,.8))" }}>
          <circle cx="50" cy="50" r="47" fill="none" stroke="rgba(0,0,0,.45)" strokeWidth="5" />
          <path
            d={describeArc(50, 50, 47, bandLo, bandHi)}
            fill="none"
            stroke="rgba(45,212,191,.85)"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </svg>
      ) : null}
      <div className="absolute left-1/2 top-1/2 h-[44%] w-[3.5px] origin-bottom rounded-full bg-amber-200"
        style={{ transform: `translate(-50%,-100%) rotate(${-120 + v * 240}deg)`, boxShadow: "0 0 6px rgba(255,170,60,.8), 0 1px 2px rgba(0,0,0,.9)" }} />
      <div className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-100" style={{ boxShadow: "0 0 0 2px rgba(60,35,5,.85), 0 1px 3px rgba(0,0,0,.9)" }} />
    </div>
  );
}

/** SVG arc path for a gauge band: angles in needle degrees
 *  (−120..+120, 0 = straight up, clockwise positive). */
function describeArc(cx: number, cy: number, r: number, fromDeg: number, toDeg: number): string {
  const pt = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${(cx + r * Math.cos(rad)).toFixed(1)} ${(cy + r * Math.sin(rad)).toFixed(1)}`;
  };
  const large = toDeg - fromDeg > 180 ? 1 : 0;
  return `M ${pt(fromDeg)} A ${r} ${r} 0 ${large} 1 ${pt(toDeg)}`;
}

/** Count → dial value: asymptotic so any real store reads on the face. */
const dialValue = (n: number) => n / (n + 50);

export default function ForgeRoom({
  state, now, busy, raceId, onLeave, onNavigate,
  onProdSync, onProdRefine, onProdStart, onProdRepair, onRefinePlasma, onForgeRoll, onForgeMelt, onForgeTend,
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
  /** work the heat: stoke / pump (one bellows second) / prime */
  onForgeTend: (action: "stoke" | "pump" | "prime") => Promise<any>;
}) {
  const [face, setFace] = useState<JobFace>("refine");
  const [comp, setComp] = useState<ComponentId>("hull-frame");
  const [batches, setBatches] = useState(5);
  const [pumping, setPumping] = useState(false);
  const [tendBoost, setTendBoost] = useState(0);
  const syncedRef = useRef(false);
  const pumpTimer = useRef<number | null>(null);
  const serverAtRef = useRef(0);

  // Landed work lands server-side: check the line on arrival (the
  // ProductionBench discipline, carried into the room).
  useEffect(() => {
    if (syncedRef.current) return;
    syncedRef.current = true;
    void onProdSync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => {
    if (pumpTimer.current) window.clearInterval(pumpTimer.current);
  }, []);

  const prod = ensureProduction(state);
  const job = prod.jobs[0] ?? null;
  const burn = prod.jobs.find((j) => j.forgeBurn) ?? null;
  const jobPct = job ? Math.max(0, Math.min(100, Math.round(((now - job.startedAt) / Math.max(1, job.readyAt - job.startedAt)) * 100))) : 0;

  // THE HEAT — the settled record, decayed forward for display with
  // the server's own math, plus the hand's optimistic answer: a tend
  // shows on the needle the instant it is worked, and the settled
  // record absorbs the boost when it lands (its `at` advances).
  const heatRec = prod.heat ?? { level: FORGE_HEAT_MIN, at: 0 };
  useEffect(() => {
    if (heatRec.at !== serverAtRef.current) {
      serverAtRef.current = heatRec.at;
      setTendBoost(0);
    }
  }, [heatRec.at]);
  const burning = !!burn;
  const settledLevel = heatRec.at > 0 ? forgeHeatDecay(heatRec.level, Math.max(0, now - heatRec.at), burning) : heatRec.level;
  const heatLevel = Math.max(FORGE_HEAT_MIN, Math.min(FORGE_HEAT_MAX, settledLevel + tendBoost));
  const degrees = forgeTempOf(heatLevel);
  const inBand = forgeInBand(heatLevel);
  const rate = forgeHeatRate(heatLevel);
  const furnaceWord = burn ? "BURNING" : heatLevel >= 300 ? "STOKED" : "BANKED";
  const fireHeat = heatValue(heatLevel);
  const press = Math.max(0, Math.min(1, 0.16 + fireHeat * 0.52 + (pumping ? 0.3 : 0)));

  const tend = (action: "stoke" | "pump" | "prime", boost: number) => {
    setTendBoost((b) => Math.min(FORGE_HEAT_MAX, b + boost));
    void onForgeTend(action);
  };
  const pumpStart = () => {
    if (pumpTimer.current) return;
    setPumping(true);
    tend("pump", 46);
    pumpTimer.current = window.setInterval(() => tend("pump", 46), 1000);
  };
  const pumpEnd = () => {
    setPumping(false);
    if (pumpTimer.current) {
      window.clearInterval(pumpTimer.current);
      pumpTimer.current = null;
    }
  };

  // The picked job's real bill (the game's numbers, never the Lab's).
  const cost: ProdCost = useMemo(() => {
    if (face === "refine") return { bill: {}, parts: {}, raceMat: 0 };
    if (face === "temper") return { bill: { embers: ARMORY_CONFIG.plasmaRefineEmbers }, parts: {}, raceMat: 0 };
    return { bill: COMPONENT_DEFS[comp].bill, parts: {}, raceMat: 0 };
  }, [face, comp]);
  const alloysHave = Math.floor(state.resources.alloys ?? 0);
  const refineNeed = batches * REFINE_ALLOYS_PER_WARPLATE;
  // The spelled ledger for the picked job — REFINE's bill is alloys,
  // which has no dial; its line is raised here so every face's cost
  // stands in the same NEED / HAVE / LEFT form.
  const ledger: LedgerLine[] = useMemo(() => {
    if (face === "refine") {
      return [{ key: "mat:alloys", name: "Alloys", need: refineNeed, have: alloysHave, left: alloysHave - refineNeed }];
    }
    return productionLedger(state, cost);
  }, [face, state, cost, refineNeed, alloysHave]);
  const needByMat = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of ledger) if (l.key.startsWith("mat:")) m.set(l.key.slice(4), l.need);
    return m;
  }, [ledger]);
  const shortMats = new Set(ledger.filter((l) => l.left < 0).map((l) => l.key.replace("mat:", "")));
  const shortLines = ledger.filter((l) => l.left < 0);
  const slotsFull = prod.jobs.length >= PRODUCTION_SLOTS;
  const startBlocked =
    !!busy || shortLines.length > 0 || (face === "components" && slotsFull);

  const start = async () => {
    if (face === "refine") return void onProdRefine(batches);
    if (face === "temper") return void onRefinePlasma();
    // The Lab's courtesy, enforced server-side: firing a burn from
    // below the band banks the coals up first (+120).
    if (!inBand) await onForgeTend("prime");
    void onProdStart("component", comp);
  };

  const remnants = ensureSalvage(state).gear.filter((g) => g.remnant);
  const newest = [...(state.forgeItems ?? [])].sort((a, b) => (b.provenance?.rolledAt ?? 0) - (a.provenance?.rolledAt ?? 0))[0];

  const faceLine =
    face === "refine"
      ? `REFINE — ${REFINE_ALLOYS_PER_WARPLATE} alloys → 1 warplate · a batch of ${batches}`
      : face === "temper"
        ? `TEMPER — ${ARMORY_CONFIG.plasmaRefineEmbers} embers → 1 plasma · the Lab's Plasma Refinement gates it`
        : `COMPONENTS — ${COMPONENT_DEFS[comp].name} · ${COMPONENT_DEFS[comp].minutes} min on the line`;

  const paceLine = burn
    ? rate >= 1
      ? `${burn.name} — ${Math.max(0, Math.min(100, Math.round(((now - burn.startedAt) / Math.max(1, burn.readyAt - burn.startedAt)) * 100)))}% · heat ${inBand ? "in the band" : "above the band"} — ${rate > 1 ? "running hot, faster than the clock" : "full pace"} · ready in ${Math.max(1, Math.round((burn.readyAt - now) / 60000))} min`
      : `${burn.name} — heat below the band, the burn crawls at a third pace. STOKE or PUMP to feed it.`
    : null;

  return (
    <OperationsRoomShell room="forge" raceId={raceId} title="Forge" sub="The Production Bench's home — fires lit" onLeave={onLeave}>
      {/* the fire over the painted furnace mouth — its intensity is
          the real heat now, not a job-progress read */}
      <ForgeFire intensity={0.15 + fireHeat * 0.85} testId="forge-fire" />
      <p className="absolute left-1/2 top-[12.5%] w-full -translate-x-1/2 text-center text-sm font-bold uppercase tracking-[0.3em]"
        data-testid="forge-state-word"
        style={{ color: burn ? "#ffd9a0" : "rgba(255,255,255,.6)", textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
        {furnaceWord}{job ? ` — ${job.name} · ${jobPct}%` : ""}
      </p>
      {/* the degree read — the Lab's state plate: degrees, then the band */}
      <p className="absolute left-1/2 top-[16%] w-full -translate-x-1/2 text-center text-[15px] font-bold"
        data-testid="forge-temp-readout"
        style={{ color: inBand ? "#7ef0d4" : "#ffd9a0", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
        {degrees}° · {burn ? (inBand || rate > 1 ? "IN THE BAND" : "BELOW THE BAND") : heatLevel >= 300 ? "rising — open the bench and burn" : "low embers — stoke her up"}
      </p>
      {/* the heat bar — the level against its band, under the plate */}
      <div aria-hidden="true" className="absolute left-1/2 top-[19.5%] h-[7px] w-[52%] -translate-x-1/2 overflow-hidden rounded-full" style={{ background: "rgba(0,0,0,.55)", boxShadow: "inset 0 0 6px rgba(0,0,0,.9)" }}>
        <div className="absolute inset-y-0" style={{ left: `${heatValue(FORGE_BAND_LO) * 100}%`, width: `${(heatValue(FORGE_BAND_HI) - heatValue(FORGE_BAND_LO)) * 100}%`, background: "rgba(45,212,191,.4)" }} />
        <div className="absolute inset-y-0 left-0" style={{ width: `${fireHeat * 100}%`, background: "linear-gradient(90deg, #b34700, #ff8c2e, #ffd9a0)" }} />
      </div>

      {/* painted gauges, live needles (Lab measured centres) — TEMP
          carries the band arc: the teal span is where a burn runs
          full pace */}
      <div className="absolute" style={{ left: "44.3%", top: "58.7%", width: "10%", aspectRatio: "1" }} data-testid="forge-gauge-temp">
        <Needle value={fireHeat} size={46} band />
        <span className="absolute inset-x-0 top-full text-center text-[10px] font-bold tracking-widest text-amber-100/80" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>TEMP</span>
      </div>
      <div className="absolute" style={{ left: "67%", top: "59%", width: "11.5%", aspectRatio: "1" }} data-testid="forge-gauge-press">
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

      {/* the furnace hands — the coal iron and the bellows, worked
          on the bellows side of the room. Tending always answers:
          these never disable on busy (the server takes what lands). */}
      <button type="button" data-testid="forge-stoke" aria-label="Stoke the coals — raise the heat"
        onClick={() => tend("stoke", 70)}
        className="absolute bottom-[54%] left-[13%] touch-manipulation rounded-full bg-black/40 px-4 py-3 text-[12px] font-bold uppercase tracking-widest text-amber-100/95 active:bg-amber-400/30"
        style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
        ♨ Stoke
      </button>
      <button type="button" data-testid="forge-pump" aria-label="Pump the bellows — hold to raise the heat"
        onPointerDown={pumpStart} onPointerUp={pumpEnd} onPointerLeave={pumpEnd} onPointerCancel={pumpEnd}
        className="absolute bottom-[47%] left-[13%] touch-manipulation rounded-full bg-black/40 px-4 py-3 text-[12px] font-bold uppercase tracking-widest text-amber-100/95 active:bg-amber-400/30"
        style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
        ≋ Pump
      </button>

      {/* RESTOCK — the drawn crate at the bench's right: land the
          line's finished work into stores (productionSyncFn) */}
      <button type="button" data-testid="forge-restock" disabled={!!busy} onClick={() => void onProdSync()}
        className="absolute bottom-[47%] right-[12%] touch-manipulation rounded-full bg-black/40 px-4 py-3 text-[12px] font-bold uppercase tracking-widest text-emerald-100/95 active:bg-emerald-400/25 disabled:opacity-50"
        style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
        ⇪ Restock stores
      </button>

      {/* the stock bank — five dials over the console, sized to read */}
      <div className="absolute inset-x-[10%] bottom-[38%] flex items-start justify-between gap-1" data-testid="forge-stock-bank">
        {DIALS.map((m) => {
          const have = materialCount(state, m);
          const need = needByMat.get(m) ?? 0;
          const short = shortMats.has(m);
          return (
            <div key={m} className="relative w-[18%] text-center" data-testid={`forge-dial-${m}`}>
              <div className="relative mx-auto aspect-square w-full max-w-11 rounded-full" style={{ background: "radial-gradient(circle, rgba(10,14,20,.55), rgba(0,0,0,.2) 72%)", boxShadow: "inset 0 0 18px rgba(45,212,191,.18)" }}>
                <Needle value={dialValue(have)} size={32} />
                {need > 0 ? (
                  <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-[46%] w-[2px] origin-bottom bg-teal-300"
                    style={{ transform: `translate(-50%,-100%) rotate(${-120 + dialValue(need) * 240}deg)` }} />
                ) : null}
              </div>
              <p className="mt-0.5 text-[10px] font-bold tracking-[0.06em] text-white/90" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                {DIAL_LABEL[m]}
              </p>
              <p className="text-[15px] font-bold leading-tight text-amber-100" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                {have.toLocaleString()}
              </p>
              {need > 0 ? (
                <p className={`text-[11px] font-bold ${short ? "text-red-300" : "text-teal-200"}`} style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                  {short ? `SHORT — need ${need}` : `need ${need} ✓`}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* THE BENCH — jobs as tools laid on the bench surface, the
          picked job's ledger plate under them */}
      <div className="absolute inset-x-[2%] bottom-[0.5%]" data-testid="forge-bench">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {(["refine", "components", "temper"] as const).map((f) => (
            <button key={f} type="button" data-testid={`forge-job-${f}`} aria-pressed={face === f} onClick={() => setFace(f)}
              className="touch-manipulation rounded-full bg-black/45 px-4 py-2.5 text-[13px] font-bold uppercase tracking-wider active:bg-amber-400/25"
              style={{ color: face === f ? "#ffd9a0" : "rgba(255,255,255,.65)", textShadow: "0 1px 6px rgba(0,0,0,.95)", boxShadow: face === f ? "0 0 14px rgba(255,150,60,.35)" : undefined }}>
              {f === "refine" ? "⛏ Refine" : f === "components" ? "⚙ Components" : "🔮 Temper"}
            </button>
          ))}
          {face === "refine" ? (
            <span className="flex items-center gap-1">
              <button type="button" aria-label="Fewer batches" data-testid="forge-batches-minus" onClick={() => setBatches((b) => Math.max(1, b - 1))}
                className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-full bg-black/45 text-lg text-amber-100">−</button>
              <span className="text-[12px] font-bold text-amber-100" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>×{batches}</span>
              <button type="button" aria-label="More batches" data-testid="forge-batches-plus" onClick={() => setBatches((b) => Math.min(99, b + 1))}
                className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-full bg-black/45 text-lg text-amber-100">+</button>
            </span>
          ) : null}
          {/* the coal lever — START THE BURN on the picked job */}
          <button type="button" data-testid="forge-start" disabled={startBlocked} onClick={() => void start()}
            className="touch-manipulation rounded-full bg-ember/85 px-5 py-2.5 text-[13px] font-bold uppercase tracking-wider text-black active:brightness-110 disabled:opacity-40">
            {slotsFull && face === "components" ? "Line full" : shortLines.length > 0 ? "Short — see the ledger" : "Start the burn"}
          </button>
        </div>
        {face === "components" ? (
          <div className="mt-1.5 flex flex-nowrap justify-start gap-1.5 overflow-x-auto pb-0.5" data-testid="forge-component-tools">
            {COMPONENT_IDS.map((id) => (
              <button key={id} type="button" data-testid={`forge-comp-${id}`} aria-pressed={comp === id} onClick={() => setComp(id)}
                className="shrink-0 touch-manipulation rounded-full bg-black/40 px-3 py-1.5 text-[12px] font-semibold active:bg-amber-400/25"
                style={{ color: comp === id ? "#ffd9a0" : "rgba(255,255,255,.75)", textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
                {COMPONENT_DEFS[id].name} · {ensureProduction(state).parts[id] ?? 0} held
              </button>
            ))}
          </div>
        ) : null}
        <p className="mt-1 text-center text-[12px] leading-snug text-white/90" data-testid="forge-face-line" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>{faceLine}</p>
        {/* THE LEDGER PLATE — the picked job's bill, spelled out:
            NEED / HAVE / LEFT, or SHORT — one fact per line */}
        <div className="mx-1 mt-1 rounded-xl bg-black/60 px-3 py-2 text-[13px] leading-relaxed" data-testid="forge-ledger" style={{ boxShadow: "inset 0 0 14px rgba(0,0,0,.8)" }}>
          <p className="text-zinc-100">
            <b className="text-white">NEED</b>
            {" — "}
            {ledger.map((l) => `${l.need} ${l.name.toLowerCase()}`).join(" · ") || "nothing"}
          </p>
          <p className="text-zinc-100">
            <b className="text-white">HAVE</b>
            {" — "}
            {ledger.map((l) => `${l.have.toLocaleString()} ${l.name.toLowerCase()}`).join(" · ") || "—"}
          </p>
          {shortLines.length === 0 ? (
            <p className="text-emerald-200">
              <b>LEFT</b>
              {" — "}
              {ledger.map((l) => `${l.left.toLocaleString()} ${l.name.toLowerCase()}`).join(" · ") || "0 left over"}
            </p>
          ) : (
            <p className="text-red-300">
              <b>SHORT</b>
              {" — "}
              {shortLines.map((l) => `${-l.left} ${l.name.toLowerCase()}`).join(" · ")}
            </p>
          )}
        </div>
        <p className="mt-1 text-center text-[11.5px] leading-snug text-white/75" data-testid="forge-jobs-line" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
          {prod.jobs.length === 0
            ? `The line stands idle — ${PRODUCTION_SLOTS} slots open.`
            : prod.jobs.map((j) => `${j.name} — ready in ${Math.max(1, Math.round((j.readyAt - now) / 60000))} min`).join(" · ")}
        </p>
        {paceLine ? (
          <p className="text-center text-[12px] font-semibold leading-snug" data-testid="forge-pace-line"
            style={{ color: rate >= 1 ? "#7ef0d4" : "#f0a08a", textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
            {paceLine}
          </p>
        ) : null}
        {/* the forge's own roll — ingots on the bench (ForgeViews verbs) */}
        <div className="mt-1 flex flex-nowrap items-center justify-start gap-2 overflow-x-auto pb-1" data-testid="forge-roll-ingots">
          {FORGE_RECIPES.map((r) => (
            <button key={r.id} type="button" data-testid={`forge-roll-${r.id}`} disabled={!!busy}
              onClick={() => void onForgeRoll(r.id, forgeRequestId())}
              className="shrink-0 touch-manipulation rounded-full bg-black/40 px-3 py-1.5 text-[12px] font-semibold text-amber-50/90 active:bg-amber-400/25 disabled:opacity-50"
              style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
              🔥 Roll — {r.cost.warplate} warplate · {r.cost.supplies} supplies · {r.cost.embers} embers
            </button>
          ))}
          {newest ? (
            <button type="button" data-testid="forge-melt-newest" disabled={!!busy || newest.location === "transit"}
              onClick={() => void onForgeMelt(newest.id)}
              className="shrink-0 touch-manipulation rounded-full bg-black/40 px-3 py-1.5 text-[12px] font-semibold text-white/80 active:bg-red-400/25 disabled:opacity-50"
              style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
              ♻ Melt {newest.name} (+{meltRefund(newest).warplate} warplate)
            </button>
          ) : null}
          {remnants.slice(0, 2).map((item) => (
            <button key={item.id} type="button" data-testid={`forge-repair-${item.id}`} disabled={!!busy}
              onClick={() => void onProdRepair(item.id)}
              className="shrink-0 touch-manipulation rounded-full bg-black/40 px-3 py-1.5 text-[12px] font-semibold text-sky-100/90 active:bg-sky-400/25 disabled:opacity-50"
              style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>
              🛠 Repair {itemDisplayName(item)} (40%{repairBillForItem(item) ? "" : " — no bill"})
            </button>
          ))}
        </div>
      </div>
    </OperationsRoomShell>
  );
}

/** Canvas flames over the painted furnace mouth — intensity comes
 *  from the real heat; the fire is a live layer, as in the Lab,
 *  never a painting. */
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
