// HERO GEAR PANEL — the rack on the hero, inside the Loadout page
// (design/hero-gear.md, owner 2026-10-17).
//
// For the selected hero: their two rack slots (armor + modifier) with the
// worn piece's name, grade and what it deepens in plain words; the Forge
// bench for their two signature pieces (every grade priced BEFORE the
// tap — the Ledger Rule: hold / cost / remains per currency, and the
// reason printed when a craft is out of reach); and the colony's unworn
// gear pieces, any of which this hero may wear — the rack is NOT
// identity-locked (the owner's adaptability ruling), so a piece forged
// for one hero can dress another, and its bends land on whatever of the
// wearer's skills carry the bent numbers.
//
// Server-authoritative like the rest of the Loadout page: every craft /
// equip / unequip posts through the API fns and the panel only renders
// `state.heroGear`. Battle snapshots carry the resolved folds stamped at
// commit time (engine.applyHeroGearToSnapshot).
import { useMemo, useRef, useState } from "react";
import type { GameState } from "../game/types";
import {
  GEAR_BEND_LABELS,
  GEAR_CONFIG,
  gearBendLines,
  gearCraftCost,
  gearDef,
  signatureGearFor,
  type GearKind,
  type HeroGearDef,
} from "../game/hero-gear";
import { FORGE_GRADES, forgeGrade, type ForgeGradeId } from "../game/forge";
import { HERO_BY_ID } from "../game/heroes-data";
import { useT } from "./i18n/I18n";

interface Props {
  state: GameState;
  heroId: string;
  heroName: string;
  busy: boolean;
  onCraftGear: (defId: string, grade: ForgeGradeId, requestId: string) => Promise<any>;
  onEquipGear: (itemId: string, heroId: string) => void;
  onUnequipGear: (itemId: string) => void;
}

function bendLine(t: ReturnType<typeof useT>, def: HeroGearDef, grade: ForgeGradeId): string {
  return gearBendLines(def, grade)
    .map((b) => `+${b.pct}% ${t(`gear.bend.${b.key}`, GEAR_BEND_LABELS[b.key])}`)
    .join(" · ");
}

export default function HeroGearPanel({ state, heroId, heroName, busy, onCraftGear, onEquipGear, onUnequipGear }: Props) {
  const t = useT();
  const sig = useMemo(() => signatureGearFor(heroId), [heroId]);
  const items = state.heroGear ?? [];
  const worn = useMemo(() => {
    const out: Partial<Record<GearKind, (typeof items)[number]>> = {};
    for (const g of items) {
      if (g.equippedHeroId !== heroId) continue;
      const def = gearDef(g.defId);
      if (def) out[def.kind] = g;
    }
    return out;
  }, [items, heroId]);
  const unworn = useMemo(() => items.filter((g) => !g.equippedHeroId), [items]);
  const wornElsewhere = useMemo(
    () => items.filter((g) => g.equippedHeroId && g.equippedHeroId !== heroId),
    [items, heroId],
  );

  const [gradeByDef, setGradeByDef] = useState<Record<string, ForgeGradeId>>({});
  const [craftingDef, setCraftingDef] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const reqSeq = useRef(0);

  const craft = async (def: HeroGearDef) => {
    if (busy || craftingDef) return;
    const grade = gradeByDef[def.id] ?? "makeshift";
    reqSeq.current += 1;
    const requestId = `gear${Date.now().toString(36)}${reqSeq.current}${Math.floor(Math.random() * 1e6).toString(36)}`;
    setCraftingDef(def.id);
    setReceipt(null);
    try {
      const res = await onCraftGear(def.id, grade, requestId);
      if (res?.ok && res.item) {
        const d = gearDef(res.item.defId);
        setReceipt(
          t("gear.receipt", "Forged: {name} ({grade}) — it is on the racks.", {
            name: d?.name ?? res.item.defId,
            grade: t(forgeGrade(res.item.grade).labelKey),
          }),
        );
      }
    } finally {
      setCraftingDef(null);
    }
  };

  const renderCraftCard = (def: HeroGearDef | undefined, kindLabel: string) => {
    if (!def) return null;
    const grade = gradeByDef[def.id] ?? "makeshift";
    const cost = gearCraftCost(def, grade);
    const r = state.resources;
    const hold = {
      warplate: Math.floor(r.warplate ?? 0),
      supplies: Math.floor(r.supplies),
      embers: Math.floor(r.embers),
    };
    const gate = GEAR_CONFIG.unlock[def.kind];
    const gateHave = state.deployedDomains[gate.domain] ?? 0;
    const gateLocked = gateHave < gate.level;
    const short =
      hold.warplate < cost.warplate
        ? t("gear.short.warplate", "Not enough Warplate — it drops in the DEEP Explorations.")
        : hold.supplies < cost.supplies
          ? t("gear.short.supplies", "Not enough supplies.")
          : hold.embers < cost.embers
            ? t("gear.short.embers", "Not enough embers.")
            : null;
    const inFlight = craftingDef === def.id;
    return (
      <div key={def.id} className="rounded-lg border border-white/10 bg-black/20 p-3">
        <div className="flex items-baseline justify-between gap-2">
          <h5 className="text-sm font-semibold text-text-1">{def.name}</h5>
          <span className="text-[11px] uppercase tracking-wide text-text-3">{kindLabel}</span>
        </div>
        <p className="mt-1 text-xs leading-snug text-text-2">{def.blurb}</p>
        <p className="mt-1 text-xs font-medium text-amber-100/90">{bendLine(t, def, grade)}</p>
        {/* grade picker — real buttons, one per Forge grade */}
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={t("gear.gradePick", "Grade")}>
          {FORGE_GRADES.map((g) => (
            <button
              key={g.id}
              onClick={() => setGradeByDef((m) => ({ ...m, [def.id]: g.id }))}
              aria-pressed={grade === g.id}
              className={`min-h-11 rounded-lg border px-3 text-xs font-semibold ${
                grade === g.id
                  ? "border-amber-400/70 bg-amber-400/20 text-amber-100"
                  : "border-white/15 bg-white/5 text-text-2 hover:bg-white/10"
              }`}
            >
              {t(g.labelKey)}
            </button>
          ))}
        </div>
        {/* THE LEDGER — hold / cost / remains, before the tap */}
        <dl className="mt-2 space-y-0.5 text-xs text-text-2">
          {(["warplate", "supplies", "embers"] as const).map((cur) => (
            <div key={cur} className="flex justify-between gap-2">
              <dt className="capitalize text-text-3">{t(`gear.cur.${cur}`, cur)}</dt>
              <dd>
                {t("gear.ledger", "Hold {hold} · Cost {cost} · Leaves {leaves}", {
                  hold: hold[cur],
                  cost: cost[cur],
                  leaves: hold[cur] - cost[cur],
                })}
              </dd>
            </div>
          ))}
        </dl>
        {gateLocked ? (
          <p className="mt-2 text-xs text-hazard-soft">
            {t("gear.gateLocked", "Industry AI L{level} recovers these patterns — you have L{have}. Deploy more AI in the Lab.", {
              level: gate.level,
              have: gateHave,
            })}
          </p>
        ) : short ? (
          <p className="mt-2 text-xs text-hazard-soft">{short}</p>
        ) : null}
        <button
          onClick={() => void craft(def)}
          disabled={busy || inFlight || gateLocked || !!short}
          className="mt-2 min-h-11 w-full rounded-lg border border-amber-400/50 bg-amber-400/15 px-3 text-sm font-semibold text-amber-100 hover:bg-amber-400/25 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
        >
          {inFlight
            ? t("gear.crafting", "Forging…")
            : t("gear.craft", "Forge {name} — {grade}", { name: def.name, grade: t(forgeGrade(grade).labelKey) })}
        </button>
      </div>
    );
  };

  return (
    <section aria-label={t("gear.title", "Hero gear")} className="mt-4 rounded-xl border border-white/10 bg-white/5 p-4">
      <h3 className="text-sm font-semibold text-text-1">
        🛡️ {t("gear.title", "Hero gear")} — {heroName}
      </h3>
      <p className="mt-1 text-xs leading-snug text-text-3">
        {t(
          "gear.intro",
          "Signature armor and modifiers, forged for who a hero is — but the rack is not locked: any hero may wear any piece, and its bends land on whatever of the wearer's skills carry the number. Gear fights in the real war only; it never enters the games.",
        )}
      </p>

      {/* THE RACK — the two worn slots */}
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {(["armor", "modifier"] as const).map((kind) => {
          const g = worn[kind];
          const def = g ? gearDef(g.defId) : undefined;
          return (
            <div key={kind} className="rounded-lg border border-white/10 bg-black/20 px-3 py-2">
              <div className="text-xs uppercase tracking-wider text-text-3">{t(`gear.slot.${kind}`, kind)}</div>
              {g && def ? (
                <div className="mt-1 flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm text-text-1">
                      {def.name} <span className="text-xs text-text-3">({t(forgeGrade(g.grade).labelKey)})</span>
                    </div>
                    <div className="text-xs text-amber-100/80">{bendLine(t, def, g.grade)}</div>
                  </div>
                  <button
                    onClick={() => onUnequipGear(g.id)}
                    disabled={busy}
                    className="min-h-11 shrink-0 rounded-lg border border-white/15 px-3 text-xs text-text-2 hover:bg-white/10 active:translate-y-px disabled:opacity-50"
                    aria-label={t("gear.removeNamed", "Remove {name}", { name: def.name })}
                  >
                    {t("gear.remove", "Remove")}
                  </button>
                </div>
              ) : (
                <div className="mt-1 text-sm text-text-3">{t("gear.emptySlot", "Nothing worn")}</div>
              )}
            </div>
          );
        })}
      </div>

      {/* THE FORGE BENCH — this hero's signature pieces */}
      <h4 className="mt-4 text-xs font-semibold uppercase tracking-wider text-text-3">
        {t("gear.bench", "Forge their signature pieces")}
      </h4>
      <div className="mt-2 grid gap-2 md:grid-cols-2">
        {renderCraftCard(sig.armor, t("gear.slot.armor", "armor"))}
        {renderCraftCard(sig.modifier, t("gear.slot.modifier", "modifier"))}
      </div>
      {receipt ? (
        <p className="mt-2 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-200" role="status">
          ✔ {receipt}
        </p>
      ) : null}

      {/* THE RACKS — unworn pieces, equippable by THIS hero (adaptability) */}
      <h4 className="mt-4 text-xs font-semibold uppercase tracking-wider text-text-3">
        {t("gear.racks", "On the racks — tap to dress {name}", { name: heroName })}
      </h4>
      {unworn.length === 0 ? (
        <p className="mt-1 text-xs text-text-3">{t("gear.racksEmpty", "No unworn pieces. Forge one above and it lands here.")}</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {unworn.map((g) => {
            const def = gearDef(g.defId);
            if (!def) return null;
            const sigName = HERO_BY_ID[def.heroId]?.name.split(",")[0] ?? def.heroId;
            return (
              <li key={g.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/20 px-3 py-2">
                <div className="min-w-0">
                  <div className="truncate text-sm text-text-1">
                    {def.name} <span className="text-xs text-text-3">({t(forgeGrade(g.grade).labelKey)})</span>
                  </div>
                  <div className="text-xs text-text-3">
                    {bendLine(t, def, g.grade)}
                    {def.heroId !== heroId ? ` · ${t("gear.forgedFor", "Forged for {name}", { name: sigName })}` : ""}
                  </div>
                </div>
                <button
                  onClick={() => onEquipGear(g.id, heroId)}
                  disabled={busy}
                  className="min-h-11 shrink-0 rounded-lg border border-amber-400/50 bg-amber-400/10 px-3 text-xs font-semibold text-amber-100 hover:bg-amber-400/20 active:translate-y-px disabled:opacity-50"
                >
                  {t("gear.equip", "Equip")}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {wornElsewhere.length > 0 ? (
        <p className="mt-2 text-xs text-text-3">
          {t("gear.wornElsewhere", "Worn by others:")}{" "}
          {wornElsewhere
            .map((g) => {
              const def = gearDef(g.defId);
              const wearer = [...(state.prologue?.heroes ?? []), ...(state.earnedHeroes ?? [])].find((h) => h.id === g.equippedHeroId);
              return `${def?.name ?? g.defId} (${wearer?.name.split(",")[0] ?? g.equippedHeroId})`;
            })
            .join(" · ")}
        </p>
      ) : null}
    </section>
  );
}
