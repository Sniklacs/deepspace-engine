// RackContainerPanel — THE CONTAINER (owner, Nov 12 2026: "an
// openable window inventory box, like a container. I open a
// container, I want to see what's in it, I want to go back in" —
// and for loading: "pick that shape", tap the kind, it's loaded).
//
// THE MODEL, contents first:
//   · WHAT'S IN THE RACK stands first, as filled slots — one tile
//     per rack entry, the capacity read beside it (5 / 8, plain).
//     Tap a filled slot and one comes back off into inventory (the
//     standing unload verb). A sealed crate shows but does not tap
//     here — its door stays the Cradle's crates bench, said on the
//     tile, exactly as the old list said it.
//   · THE INVENTORY GRID below is everything loadable he OWNS —
//     tiles, not rows: glyph + name + the true count, read live off
//     the colony (pack inventory + stores). Owned kinds only: you
//     can't load what you don't have, so an unowned kind shows no
//     tile. Tap a tile → one loads through the standing load verb
//     (capacity and the verb's refusals rule; a full rack answers in
//     plain words beside the button, the window's own banner).
//   · NO SCROLL PIT in the loading area: eight tiles to a page,
//     paged ◀ ▶ like the crew window's candidates.
//   · EMPTY INVENTORY says where packs come from in one line — the
//     Armory builds packs; the expedition bench crafts the kits.
// The hazard-duty row is the rack's own standing control, kept
// verbatim above the container.
//
// TEACHING ANCHORS: rack-slot-<type>-<id> (filled slots),
// rack-tile-<type>-<id> (inventory tiles), rack-page-prev /
// rack-page-next, rack-capacity, rack-nothing-to-load.
//
// ON HIS BACK (belt loop repair, Nov 12 2026): a third place a
// pack can live — the player's own back (packsOnPerson). The
// section below the rack names it, counts it against its cap, and
// stows back onto this rack; pack slots and inventory tiles carry
// a 🎒 door that takes one pack onto the back. Before this, a pack
// taken off a rack fell into colony inventory where no ground
// could see it and planting silently became impossible — the
// owner's "I don't have a backpack on me" break.
// Anchors: rack-person, rack-take-person-<id> (from this rack),
// rack-take-person-inv-<id> (from inventory),
// rack-stow-person-<id> (back onto this rack).
import { useMemo, useState } from "react";
import type { GameState } from "../../game/types";
import { useT } from "../i18n/I18n";
import {
  crewFor,
  packsOnPersonOf,
  PERSON_PACK_CAP,
  personPackTotal,
  rackCapacityFor,
  rackItems,
  rackPackSpec,
  RACK_RESOURCE_IDS,
  RACK_RESOURCE_LABELS,
  type VehicleFitChange,
  type VehicleFitCore,
  type VehicleId,
} from "../../game/vehicle-loadouts";
import { EXTRACTOR_PACK_KIND, TURRET_PACK_KINDS, packCount, turretPackSpec, type TurretPackState } from "../../game/turret-packs";
import { useTutFocus } from "../../game/tutorial/ui-store";

/** Inventory tiles per page — paged, never scrolled. */
const RACK_PAGE = 8;

/** The tile glyphs — "pick that shape": every kind carries its own. */
function glyphFor(item: { type: "pack" | "resource" | "crate"; id: string }): string {
  if (item.type === "crate") return "📦";
  if (item.type === "pack") return item.id === EXTRACTOR_PACK_KIND ? "⛏️" : "🧰";
  switch (item.id) {
    case "mechkit": return "🔧";
    case "skmech": return "👷";
    case "armorkit": return "🛡️";
    case "hazmat": return "☢️";
    default: return "▣";
  }
}

function nameFor(item: { type: "pack" | "resource"; id: string }): string {
  if (item.type === "pack") return rackPackSpec(item.id)?.name ?? turretPackSpec(item.id)?.name ?? item.id;
  return RACK_RESOURCE_LABELS[item.id as keyof typeof RACK_RESOURCE_LABELS] ?? item.id;
}

export interface RackContainerPanelProps {
  state: GameState;
  vehicle: VehicleId;
  fit: VehicleFitCore;
  packs: TurretPackState;
  doChange: (change: VehicleFitChange) => void;
}

export function RackContainerPanel({ state, vehicle, fit, packs, doChange }: RackContainerPanelProps) {
  const t = useT();
  // Vaskar points at what he names (tutorial, Nov 12 2026): while a
  // Loadout Run rack step stands, the container carries his light.
  const rackLit = useTutFocus() === "rack-container";
  const [page, setPage] = useState(0);

  /** Everything loadable he owns, in standing order: the extractor
   *  pack first (the owner's journey), the turret packs, the kits. */
  const loadable = useMemo(() => {
    const list: { item: { type: "pack" | "resource"; id: string }; count: number }[] = [];
    const ex = packCount(packs, EXTRACTOR_PACK_KIND);
    if (ex > 0) list.push({ item: { type: "pack", id: EXTRACTOR_PACK_KIND }, count: ex });
    for (const kind of TURRET_PACK_KINDS) {
      const n = packCount(packs, kind);
      if (n > 0) list.push({ item: { type: "pack", id: kind }, count: n });
    }
    for (const id of RACK_RESOURCE_IDS) {
      const n = Math.max(0, Math.floor(state.resources[id] ?? 0));
      if (n > 0) list.push({ item: { type: "resource", id }, count: n });
    }
    return list;
  }, [packs, state]);

  /** ON HIS BACK — the person-level carry, read off the colony. */
  const onBack = packsOnPersonOf(state);
  const backEntries = Object.entries(onBack).filter(([, n]) => n > 0);
  const backTotal = personPackTotal(state);

  const pages = Math.max(1, Math.ceil(loadable.length / RACK_PAGE));
  const pageSafe = Math.min(page, pages - 1);
  const pageTiles = loadable.slice(pageSafe * RACK_PAGE, pageSafe * RACK_PAGE + RACK_PAGE);

  return (
    <div data-testid="rack-container" data-tut-lit={rackLit ? "yes" : undefined} className={rackLit ? "rounded-lg ring-2 ring-amber-300/80" : undefined}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-text-3">{t("vehicle.tab.rack")}</h4>
        <span className="text-[11px] text-text-3" data-testid="rack-capacity">
          {t("vehicle.capacity", { have: String(rackItems(fit)), cap: String(rackCapacityFor(vehicle)) })}
        </span>
      </div>

      {/* hazard duty — the rack's standing control, kept verbatim */}
      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/20 px-2.5 py-2">
        <span className="text-xs text-text-1">
          {t("vehicle.hazardRadiation")}: <span className="text-text-3">{fit.hazardDuty === "radiation" ? `${crewFor(vehicle)} × hazmat` : t("vehicle.hazardOff")}</span>
        </span>
        <button
          data-testid="vehicle-hazard-toggle"
          onClick={() => doChange({ type: "hazard-duty", duty: fit.hazardDuty === "radiation" ? null : "radiation" })}
          className="min-h-[36px] rounded-lg border border-white/15 px-2 text-xs text-text-1 hover:bg-white/10"
        >
          {fit.hazardDuty === "radiation" ? t("vehicle.hazardClear") : t("vehicle.hazardSet")}
        </button>
      </div>

      {/* WHAT'S IN THE CONTAINER — filled slots, tap to unload */}
      <h5 className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-text-3">
        {t("vehicle.rack.contents", "In the rack")} · {t("vehicle.rack.tapToUnload", "Tap a slot to unload it")}
      </h5>
      {fit.rack.length === 0 ? (
        <p className="mt-1.5 text-xs text-text-3">{t("vehicle.rackEmpty")}</p>
      ) : (
        <div className="mt-1.5 grid grid-cols-4 gap-1.5">
          {fit.rack.map((e) => {
            const label = e.type === "crate" ? t("vehicle.rackCrate", "📦 Sealed crate") : nameFor({ type: e.type, id: e.id });
            const glyph = glyphFor(e);
            if (e.type === "crate") {
              return (
                <div
                  key={`${e.type}-${e.id}`}
                  data-testid={`rack-slot-crate-${e.id}`}
                  title={t("vehicle.rackCrateHint", "Unload it at the Cradle's crates bench")}
                  className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-lg border border-white/10 bg-black/20 px-1 py-1 opacity-80"
                >
                  <span aria-hidden className="text-base leading-none">{glyph}</span>
                  <span className="w-full truncate text-center text-[10px] text-text-2">{label} × {e.qty}</span>
                </div>
              );
            }
            const item = { type: e.type, id: e.id };
            return (
              <div key={`${e.type}-${e.id}`} className="flex flex-col gap-1">
                <button
                  type="button"
                  data-testid={`rack-slot-${e.type}-${e.id}`}
                  aria-label={`${label} — ${t("vehicle.unload")}`}
                  onClick={() => doChange({ type: "unload-rack", item, qty: 1 })}
                  className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-lg border border-amber-300/40 bg-amber-400/10 px-1 py-1 hover:bg-amber-400/20"
                >
                  <span aria-hidden className="text-base leading-none">{glyph}</span>
                  <span className="w-full truncate text-center text-[10px] font-semibold text-text-1">{label}</span>
                  <span className="text-[10px] text-text-3">× {e.qty}</span>
                </button>
                {e.type === "pack" ? (
                  <button
                    type="button"
                    data-testid={`rack-take-person-${e.id}`}
                    aria-label={`${label} — ${t("vehicle.rack.takeToBack", "Take onto your back")}`}
                    onClick={() => doChange({ type: "take-pack-person", item: { type: "pack", id: e.id }, from: "rack" })}
                    className="min-h-[28px] rounded-lg border border-sky-300/40 bg-sky-400/10 px-1 text-[10px] font-semibold text-sky-100 hover:bg-sky-400/20"
                  >
                    🎒 {t("vehicle.rack.takeShort", "Take")}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {/* ON HIS BACK — what HE carries, named and reversible */}
      <div className="mt-3 rounded-lg border border-sky-300/30 bg-sky-400/5 px-2.5 py-2" data-testid="rack-person">
        <div className="flex items-center justify-between gap-2">
          <h5 className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">
            🎒 {t("vehicle.rack.onYourBack", "On your back")}
          </h5>
          <span className="text-[11px] text-text-3">
            {backTotal} / {PERSON_PACK_CAP}
          </span>
        </div>
        {backEntries.length === 0 ? (
          <p className="mt-1 text-xs text-text-3">
            {t("vehicle.rack.backEmpty", "Your back is empty. Take a pack onto it and the pack rides YOU — off the rack, onto any ground you walk, plantable from your own hands.")}
          </p>
        ) : (
          <div className="mt-1.5 flex flex-col gap-1.5">
            {backEntries.map(([id, n]) => (
              <div key={id} className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-text-1">
                  {glyphFor({ type: "pack", id })} {nameFor({ type: "pack", id })} × {n}
                </span>
                <button
                  type="button"
                  data-testid={`rack-stow-person-${id}`}
                  onClick={() => doChange({ type: "stow-pack-person", item: { type: "pack", id } })}
                  className="min-h-[28px] rounded-lg border border-white/15 px-2 text-[11px] font-semibold text-text-1 hover:bg-white/10"
                >
                  {t("vehicle.rack.stowBack", "Stow on this rack")}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* THE INVENTORY GRID — owned kinds only, tap to load */}
      <div className="mt-3 flex items-center justify-between gap-2">
        <h5 className="text-[11px] font-semibold uppercase tracking-wider text-text-3">{t("vehicle.rack.loadTitle", "Load from inventory")}</h5>
        {pages > 1 ? (
          <span className="flex items-center gap-1">
            <button
              type="button"
              data-testid="rack-page-prev"
              aria-label="Previous page"
              disabled={pageSafe <= 0}
              onClick={() => setPage(pageSafe - 1)}
              className="min-h-[28px] min-w-[32px] rounded border border-white/15 text-xs text-text-1 disabled:opacity-30"
            >
              ◀
            </button>
            <span className="text-[10px] text-text-3">{t("vehicle.seats.page", { page: String(pageSafe + 1), pages: String(pages) })}</span>
            <button
              type="button"
              data-testid="rack-page-next"
              aria-label="Next page"
              disabled={pageSafe >= pages - 1}
              onClick={() => setPage(pageSafe + 1)}
              className="min-h-[28px] min-w-[32px] rounded border border-white/15 text-xs text-text-1 disabled:opacity-30"
            >
              ▶
            </button>
          </span>
        ) : null}
      </div>
      {loadable.length === 0 ? (
        <p className="mt-1.5 text-xs text-text-3" data-testid="rack-nothing-to-load">
          {t("vehicle.rack.nothingToLoad", "Nothing to load — packs are built in the Armory; kits are crafted at the expedition bench.")}
        </p>
      ) : (
        <div className="mt-1.5 grid grid-cols-4 gap-1.5">
          {pageTiles.map(({ item, count }) => (
            <div key={`${item.type}-${item.id}`} className="flex flex-col gap-1">
              <button
                type="button"
                data-testid={`rack-tile-${item.type}-${item.id}`}
                aria-label={`${nameFor(item)} — ${t("vehicle.rack.tapToLoad", "Tap to load")}`}
                onClick={() => doChange({ type: "load-rack", item, qty: 1 })}
                className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-lg border border-white/10 bg-black/20 px-1 py-1 hover:bg-white/5"
              >
                <span aria-hidden className="text-base leading-none">{glyphFor(item)}</span>
                <span className="w-full truncate text-center text-[10px] font-semibold text-text-1">{nameFor(item)}</span>
                <span className="text-[10px] text-text-3">× {count}</span>
              </button>
              {item.type === "pack" ? (
                <button
                  type="button"
                  data-testid={`rack-take-person-inv-${item.id}`}
                  aria-label={`${nameFor(item)} — ${t("vehicle.rack.takeToBack", "Take onto your back")}`}
                  onClick={() => doChange({ type: "take-pack-person", item: { type: "pack", id: item.id }, from: "inventory" })}
                  className="min-h-[28px] rounded-lg border border-sky-300/40 bg-sky-400/10 px-1 text-[10px] font-semibold text-sky-100 hover:bg-sky-400/20"
                >
                  🎒 {t("vehicle.rack.takeShort", "Take")}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
