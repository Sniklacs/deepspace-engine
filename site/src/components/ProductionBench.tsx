// PRODUCTION BENCH — the line's desk (wave 3, spec §4's chain:
// REFINE → COMPONENTS → BUILD → REPAIR; gather and fit live on
// their own surfaces). Presentation only: every number is the
// model's own — game/production.ts prices everything (components
// at §4's bills, weapons expanding to their wave-2 catalogue bills
// exactly, hulls at §1's parts bills with the race material kept,
// repair at 40% of the build bill), and the NEED / HAVE / LEFT
// ledger is productionLedger's own read. A build shows its RECEIPT
// on the bench (the Ledger Rule); a refusal shows the server's one
// plain line beside the still-standing button (the Button Law).
import { useEffect, useState } from "react";
import { useT } from "./i18n/I18n";
import type { GameState } from "../game/types";
import {
  COMPONENT_DEFS,
  COMPONENT_IDS,
  HULL_RECIPES,
  MODULE_RECIPES,
  PRODUCTION_SLOTS,
  REFINE_ALLOYS_PER_WARPLATE,
  WEAPON_RECIPES,
  armorRecipe,
  buildableWeapons,
  ensureProduction,
  itemDisplayName,
  partCount,
  productionLedger,
  repairBillForItem,
  shieldRecipe,
  type ComponentId,
  type LedgerLine,
  type ModuleBuildId,
  type ProdCost,
} from "../game/production";
import { ARMOR_KINDS, armorKindDef, type ArmorKind } from "../game/armor";
import { SHIELD_GENERATORS, shieldPoolMax } from "../game/shields";
import { SHIP_COST, type ShipClass } from "../game/worldmap";
import { ensureSalvage, type SalvageItem } from "../game/salvage";
import { ensureRelics } from "../game/relics";

const HULL_CLASSES: readonly ShipClass[] = ["scout", "frigate", "herald", "vanguard", "bulwark", "fatcat", "tender"];
const MODULE_IDS: readonly ModuleBuildId[] = ["mining", "salvage", "extractor"];

export default function ProductionBench({
  state,
  now,
  busy,
  onSync,
  onRefine,
  onStart,
  onRepair,
}: {
  state: GameState;
  now: number;
  busy?: boolean;
  /** Calls productionSyncFn — landed jobs land server-side. */
  onSync: () => Promise<any>;
  /** Calls productionRefineFn for a batch count. */
  onRefine: (batches: number) => Promise<any>;
  /** Calls productionStartFn. */
  onStart: (kind: "component" | "weapon" | "armor" | "module" | "hull" | "shield", ref: string, tier?: number) => Promise<any>;
  /** Calls productionRepairFn for a locker piece. */
  onRepair: (itemId: string) => Promise<any>;
}) {
  const t = useT();
  const prod = ensureProduction(state);
  const [notice, setNotice] = useState<{ key: string; text: string; receipt: boolean } | null>(null);
  const [batches, setBatches] = useState(10);
  const [armorTier, setArmorTier] = useState(1);
  const [shieldTier, setShieldTier] = useState(1);

  // Landed work lands server-side: check the line on arrival.
  useEffect(() => {
    void onSync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const slotsFull = prod.jobs.length >= PRODUCTION_SLOTS;
  const minsOf = (ms: number) => Math.max(1, Math.round(ms / 60000));

  const showResult = (key: string) => (res: any) => {
    if (res && res.ok) {
      setNotice({ key, receipt: true, text: res.note ?? t("prod.done", "Done — the line has it.") });
    } else {
      setNotice({ key, receipt: false, text: res?.error ?? t("prod.refused", "The line refused — nothing was charged.") });
    }
  };

  const ledgerBlock = (lines: LedgerLine[]) => {
    const short = lines.filter((l) => l.left < 0);
    return (
      <div className="mt-3 space-y-0.5 rounded-lg border border-white/10 bg-black/30 p-2.5 text-[12px] leading-relaxed">
        <p className="text-zinc-200">
          <b className="text-white">{t("packbench.need", "NEED")}</b>
          {" — "}
          {lines.map((l) => `${l.need} ${l.name.toLowerCase()}`).join(" · ") || t("packbench.free", "nothing")}
        </p>
        <p className="text-zinc-200">
          <b className="text-white">{t("packbench.have", "HAVE")}</b>
          {" — "}
          {lines.map((l) => `${l.have} ${l.name.toLowerCase()}`).join(" · ") || "—"}
        </p>
        {short.length === 0 ? (
          <p className="text-emerald-200">
            <b>{t("packbench.left", "LEFT")}</b>
            {" — "}
            {lines.map((l) => `${l.left} ${l.name.toLowerCase()}`).join(" · ") || t("packbench.nothingLeft", "0 left over")}
          </p>
        ) : (
          <p className="text-red-300">
            <b>{t("packbench.short", "SHORT")}</b>
            {" — "}
            {short.map((l) => `${-l.left} ${l.name.toLowerCase()}`).join(" · ")}
          </p>
        )}
      </div>
    );
  };

  const noteFor = (key: string) =>
    notice && notice.key === key ? (
      <p
        role="status"
        className={`mt-2 rounded-lg border p-2.5 text-[12px] ${
          notice.receipt
            ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-100"
            : "border-amber-400/30 bg-amber-400/10 text-amber-100"
        }`}
      >
        {notice.text}
      </p>
    ) : null;

  const buildButton = (key: string, label: string, run: () => Promise<any>) => (
    <button
      type="button"
      data-testid={`prod-build-${key}`}
      onClick={() => void run().then(showResult(key))}
      disabled={!!busy}
      className="mt-3 min-h-[44px] w-full rounded-lg bg-ember px-3 py-2 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-40"
    >
      {label}
    </button>
  );

  const card = (key: string, title: string, sub: string, cost: ProdCost, minutes: number, run: () => Promise<any>) => {
    const lines = productionLedger(state, cost);
    const short = lines.some((l) => l.left < 0);
    return (
      <div key={key} className="relative rounded-2xl border border-white/10 bg-black/40 p-4" data-testid={`prod-card-${key}`}>
        <h4 className="font-semibold text-white">{title}</h4>
        <p className="mt-0.5 text-[11px] text-gray-400">{sub}</p>
        {ledgerBlock(lines)}
        {buildButton(
          key,
          slotsFull
            ? t("prod.slotsFull", "Line slots full")
            : short
              ? t("packbench.buildShort", "Can't afford yet")
              : t("prod.buildMin", "Build ({min} min)", { min: minutes }),
          run,
        )}
        {noteFor(key)}
      </div>
    );
  };

  const remnants: SalvageItem[] = ensureSalvage(state).gear.filter((g) => g.remnant);
  const alloysHave = Math.floor(state.resources.alloys ?? 0);

  return (
    <section data-testid="prodbench" className="rounded-2xl border border-white/10 bg-black/40 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold text-white">{t("prod.title", "🏭 The production line")}</h3>
        <p className="text-[11px] text-text-3">
          {t("prod.slots", "Build slots: {used} of {max} working", { used: prod.jobs.length, max: PRODUCTION_SLOTS })}
        </p>
      </div>
      <p className="mt-1 text-xs text-gray-400">
        {t(
          "prod.intro",
          "Gathered ore becomes warplate, warplate becomes parts, parts become the gear itself. Everything the line makes lands in your packs or your gear locker — fitting stays at the loadout, where it has always lived.",
        )}
      </p>
      {prod.jobs.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {prod.jobs.map((j) => (
            <span key={j.id} className="rounded-full border border-purple-400/40 bg-purple-400/10 px-2 py-0.5 text-[11px] text-purple-200">
              {j.name} · {t("packbench.readyIn", "ready in {min} min", { min: minsOf(j.readyAt - now) })}
            </span>
          ))}
        </div>
      )}

      {/* REFINE — alloys become warplate, the bulk staple. */}
      <h4 className="mt-5 font-semibold text-white">{t("prod.refineTitle", "Refine — alloys to warplate")}</h4>
      <div className="mt-2 rounded-2xl border border-white/10 bg-black/40 p-4" data-testid="prod-card-refine">
        <p className="text-[12px] text-zinc-200">
          {t("prod.refineLine", "{rate} alloys refine into 1 warplate. You hold {have} alloys.", {
            rate: REFINE_ALLOYS_PER_WARPLATE,
            have: alloysHave,
          })}
        </p>
        <div className="mt-2 flex items-center gap-2">
          <label className="text-[12px] text-gray-400">
            {t("prod.batches", "Warplate to refine")}
            <input
              type="number"
              min={1}
              max={100000}
              value={batches}
              onChange={(e) => setBatches(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
              className="ml-2 w-20 rounded bg-black/40 px-2 py-1 text-right text-white"
              data-testid="prod-refine-batches"
            />
          </label>
          <button
            type="button"
            data-testid="prod-refine-go"
            disabled={!!busy}
            onClick={() => void onRefine(batches).then(showResult("refine"))}
            className="min-h-[44px] rounded-lg bg-ember px-3 py-2 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-40"
          >
            {t("prod.refineGo", "Refine")}
          </button>
        </div>
        {noteFor("refine")}
      </div>

      {/* COMPONENTS — the middle of the chain. */}
      <h4 className="mt-5 font-semibold text-white">{t("prod.componentsTitle", "Components")}</h4>
      <div className="mt-2 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {COMPONENT_IDS.map((id: ComponentId) => {
          const def = COMPONENT_DEFS[id];
          return card(
            `component-${id}`,
            def.name,
            t("prod.inStock", "In stock: {n} · builds in {min} min", { n: partCount(state, id), min: def.minutes }),
            { bill: def.bill, parts: {}, raceMat: 0 },
            def.minutes,
            () => onStart("component", id),
          );
        })}
      </div>

      {/* BUILD — weapons at their catalogue bills. */}
      <h4 className="mt-5 font-semibold text-white">{t("prod.weaponsTitle", "Build — weapons")}</h4>
      <div className="mt-2 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {buildableWeapons().map((w) => {
          const rec = WEAPON_RECIPES[w.id];
          return card(
            `weapon-${w.id}`,
            w.name,
            t("prod.buildsIn", "Builds in {min} min", { min: rec.minutes }),
            { bill: rec.raw, parts: rec.components, raceMat: 0 },
            rec.minutes,
            () => onStart("weapon", w.id),
          );
        })}
      </div>

      {/* BUILD — armor, kind × tier. */}
      <h4 className="mt-5 font-semibold text-white">{t("prod.armorTitle", "Build — armor")}</h4>
      <div className="mt-2 flex items-center gap-2 text-[12px] text-gray-400">
        <span>{t("prod.tier", "Tier")}</span>
        {[1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            data-testid={`prod-armor-tier-${n}`}
            onClick={() => setArmorTier(n)}
            className={`min-h-[36px] rounded-lg border px-3 py-1 font-semibold ${
              armorTier === n ? "border-ember bg-ember/20 text-white" : "border-white/15 text-zinc-300"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-2 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {ARMOR_KINDS.map((kind: ArmorKind) => {
          const def = armorKindDef(kind);
          const rec = armorRecipe(kind, armorTier);
          return card(
            `armor-${kind}-${armorTier}`,
            `${def.name} — Tier ${armorTier}`,
            def.line,
            { bill: rec.raw, parts: {}, raceMat: 0 },
            rec.minutes,
            () => onStart("armor", kind, armorTier),
          );
        })}
      </div>

      {/* BUILD — modules: the tool seat's own, and the extractor pack. */}
      <h4 className="mt-5 font-semibold text-white">{t("prod.modulesTitle", "Build — modules")}</h4>
      <div className="mt-2 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {MODULE_IDS.map((id) => {
          const rec = MODULE_RECIPES[id];
          return card(
            `module-${id}`,
            rec.name,
            t("prod.buildsIn", "Builds in {min} min", { min: rec.minutes }),
            { bill: rec.raw, parts: rec.components, raceMat: 0 },
            rec.minutes,
            () => onStart("module", id),
          );
        })}
      </div>

      {/* BUILD — shield generators (loadout-stage build): the pool
          she raises stands in the card's words; she lands in the
          gear locker, and the loadout's Shield seat fits her. */}
      <h4 className="mt-5 font-semibold text-white">{t("prod.shieldsTitle", "Build — shield generators")}</h4>
      <div className="mt-2 flex items-center gap-2 text-[12px] text-gray-400">
        <span>{t("prod.tier", "Tier")}</span>
        {[1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            data-testid={`prod-shield-tier-${n}`}
            onClick={() => setShieldTier(n)}
            className={`min-h-[36px] rounded-lg border px-3 py-1 font-semibold ${
              shieldTier === n ? "border-ember bg-ember/20 text-white" : "border-white/15 text-zinc-300"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-2 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {SHIELD_GENERATORS.map((gen) => {
          const rec = shieldRecipe(gen.id, shieldTier);
          if (!rec) return null;
          return card(
            `shield-${gen.id}-${shieldTier}`,
            `${gen.name} — Tier ${shieldTier}`,
            t("prod.shieldLine", "{pool} pts of shield · {line}", {
              pool: String(shieldPoolMax(gen.id, shieldTier)),
              line: gen.line,
            }),
            { bill: rec.raw, parts: rec.components, raceMat: 0 },
            rec.minutes,
            () => onStart("shield", gen.id, shieldTier),
          );
        })}
      </div>

      {/* BUILD — hulls: parts + raw + the race material, kept. */}
      <h4 className="mt-5 font-semibold text-white">{t("prod.hullsTitle", "Build — hulls")}</h4>
      <div className="mt-2 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {HULL_CLASSES.map((cls) => {
          const rec = HULL_RECIPES[cls];
          return card(
            `hull-${cls}`,
            t(`ship.class.${cls}`, cls),
            t("prod.buildsIn", "Builds in {min} min", { min: rec.minutes }),
            { bill: rec.raw, parts: rec.components, raceMat: SHIP_COST[cls].raceMaterial },
            rec.minutes,
            () => onStart("hull", cls),
          );
        })}
      </div>

      {/* REPAIR — salvage's remnants come home here, at 40%. */}
      <h4 className="mt-5 font-semibold text-white">{t("prod.repairTitle", "Repair — remnants at 40%")}</h4>
      <p className="mt-1 text-xs text-gray-400">
        {t(
          "prod.repairLine",
          "A remnant works at half until the line makes it whole — repair costs 40% of what the piece cost to build. A fitted piece must come off her first, at the loadout.",
        )}
      </p>
      {remnants.length === 0 ? (
        <p className="mt-2 text-[12px] text-zinc-300" data-testid="prod-repair-empty">
          {t("prod.repairEmpty", "No remnants in the gear locker — nothing waits on the bench.")}
        </p>
      ) : (
        <div className="mt-2 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {remnants.map((item) => {
            const key = `repair-${item.id}`;
            const bill = repairBillForItem(item);
            if (!bill) {
              return (
                <div key={key} className="rounded-2xl border border-white/10 bg-black/40 p-4" data-testid={`prod-card-${key}`}>
                  <h4 className="font-semibold text-white">{itemDisplayName(item)}</h4>
                  <p className="mt-1 text-[12px] text-amber-100">
                    {t(
                      "prod.repairNoBill",
                      "This piece carries no build bill — the line never built its kind, so there is no 40% to charge. It works at half, as it is.",
                    )}
                  </p>
                </div>
              );
            }
            const lines = productionLedger(state, { bill, parts: {}, raceMat: 0 });
            return (
              <div key={key} className="rounded-2xl border border-white/10 bg-black/40 p-4" data-testid={`prod-card-${key}`}>
                <h4 className="font-semibold text-white">{itemDisplayName(item)}</h4>
                <p className="mt-0.5 text-[11px] text-gray-400">{t("prod.remnant", "REMNANT — works at half until repaired")}</p>
                {ledgerBlock(lines)}
                {buildButton(key, t("prod.repairGo", "Repair it"), () => onRepair(item.id))}
                {noteFor(key)}
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-3 text-[11px] text-text-3">
        {t("prod.dustLine", "Relic dust held: {n} — earned only, never bought; the Kiln and the Eclipse spend it.", {
          n: Math.floor(ensureRelics(state).dust),
        })}
      </p>
    </section>
  );
}
