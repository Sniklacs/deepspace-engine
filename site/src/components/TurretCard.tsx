// THE TURRET CARD — ONE CARD, TWO DOORS (owner, Nov 4 2026).
//
// A turret is addressed the same way wherever the commander meets
// it: tapped on the satellite map, in its ledger row, in its bench
// row (BeachheadView) — or STOOD NEXT TO on the ground and tapped in
// person (GroundView, the turret-handling verb set). Every door
// opens THIS card: the painting, the ground it holds, its state, and
// the DISMANTLE verb (dismantle = the pack back, nothing else — the
// Nov 1 2026 ruling). Extracted from BeachheadView so the ground
// door renders the identical card — same testids, same copy, same
// view-model. Exit Law: the ✕ always closes it, back to wherever
// the commander was standing.
//
// TRAIN MARRIAGE (Nov 4 2026): the extraction was cut from the
// pre-info, pre-wreck card; the landed card carries MORE — the info
// sheet (owner, Nov 2 2026) and the wreck state with its Clear
// wreck verb (turret death, Nov 3 2026). The panel renders the
// landed card whole: TurretInfoRows lives here now (BeachheadView
// imports it back), a wrecked view paints the ruin and offers
// Clear wreck when the door provides the verb (the ground door
// reads the wreck but clears it from the wide view — its card
// shows the wrecked line and no clear button).
import { turretPaintingUrl, turretWreckPaintingUrl } from "../game/turret-art";
import { turretInfo } from "../game/war/turret-info";
import type { TurretKind } from "../game/war/beachheads";

export interface TurretCardView {
  name: string;
  kind: string;
  location: string;
  state: string;
  canDismantle: boolean;
  dismantle: () => void;
  /** TURRET DEATH (Nov 3 2026): the gun is a wreck — it fires
   *  nothing and eats no feed; the card paints its ruin and offers
   *  Clear wreck instead of Dismantle. */
  wrecked?: boolean;
  canClearWreck?: boolean;
  clearWreck?: () => void;
  /** SUPPLY FEED (owner-live, Nov 15 2026): a Supply Turret's
   *  WORKING read — its store, how many guns in reach eat from it,
   *  and whether it is feeding or dry (game/supply-feed.ts owns the
   *  read). The card SHOWS ITS WORKING: a player who plants one can
   *  see it work. `stock` rides only the doors that can haul (the
   *  ground door); without it the ledger reads and no buttons show.
   *  Absent/null = not a supply turret (or no read on this door). */
  supplyFeed?: {
    store: number;
    cap: number;
    feeding: number;
    state: "building" | "wrecked" | "dry" | "feeding";
    /** Colony supplies on hand — prices the Haul-in buttons. */
    have: number;
    stock?: (amount: number) => void;
  } | null;
}

type TFn = (key: string, fallback: string, vars?: Record<string, string | number>) => string;

/** THE TURRET INFO ROWS (owner, Nov 2 2026) — the shared body of
 *  every tap-a-turret sheet: class, range, rate, designated damage,
 *  feed, mount, and the at-its-best line, one fact per line, every
 *  number read from the living roster by turret-info.ts. Feed rows
 *  ride only where the holder is the viewer (showFeed) — the depot
 *  is the holder's alone. */
export function TurretInfoRows({
  kind,
  showFeed,
  optimumLabel,
}: {
  kind: TurretKind;
  showFeed: boolean;
  optimumLabel: string;
}) {
  const info = turretInfo(kind);
  const rows = info.rows.filter((r) => showFeed || !r.feed);
  return (
    <>
      <div>
        {rows.map((r) => (
          <div
            key={r.label}
            className="flex items-baseline justify-between gap-3 border-t border-white/10 py-1.5"
          >
            <span className="flex-none text-[11px] font-bold uppercase tracking-wider text-text-3">
              {r.label}
            </span>
            <span className="text-right text-[13px] font-semibold leading-snug text-text-1">{r.value}</span>
          </div>
        ))}
      </div>
      <div className="mt-2 rounded-lg border border-emerald-300/25 bg-emerald-950/50 p-2.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">{optimumLabel}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-emerald-50">{info.optimum}</p>
      </div>
    </>
  );
}

export default function TurretCardPanel({
  view,
  onClose,
  t,
}: {
  view: TurretCardView;
  onClose: () => void;
  t: TFn;
}) {
  return (
    <div
      className="absolute left-1/2 top-3 z-40 w-[min(92vw,380px)] -translate-x-1/2 rounded-xl border border-amber-300/30 bg-[#0a0e14]/95 p-3 shadow-2xl backdrop-blur-sm"
      data-testid="turret-card"
    >
      <div className="flex items-start gap-3">
        <img src={view.wrecked ? turretWreckPaintingUrl(view.kind) : turretPaintingUrl(view.kind)} alt="" className="h-16 w-16 flex-none rounded-lg object-cover" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-text-1">{view.name}</p>
          <p className="mt-0.5 text-[11px] text-text-3">{view.location}</p>
          <p className="text-[11px] font-medium text-text-2">{view.state}</p>
        </div>
        <button
          type="button"
          data-testid="turret-card-close"
          onClick={onClose}
          aria-label={t("beachhead.winClose", "Close window")}
          className="grid min-h-[44px] min-w-[44px] flex-none place-items-center text-text-2"
        >
          ✕
        </button>
      </div>
      {view.wrecked ? (
        <>
          <p className="mt-2 text-[11px] text-rose-100">
            {t("defense.wreckedLine", "Wrecked — it fires nothing and eats no feed. Clearing it frees the spot and returns nothing.")}
          </p>
          {view.clearWreck && (
            <button
              type="button"
              data-testid="turret-card-clearwreck"
              disabled={!view.canClearWreck}
              onClick={view.clearWreck}
              className="mt-2 min-h-[44px] w-full rounded-lg border border-rose-300/50 bg-rose-950/70 px-4 py-2 text-xs font-bold uppercase tracking-wider text-rose-100 hover:bg-rose-900/60 disabled:cursor-not-allowed disabled:opacity-40"
            >
              🧹 {t("defense.clearWreck", "Clear wreck")}
            </button>
          )}
        </>
      ) : (
        <>
          <p className="mt-2 text-[11px] text-text-3">
            {t("defense.dismantleNote", "Dismantling takes the turret down whole — it returns to your inventory as a pack, ready to deploy on other ground. Nothing else is refunded.")}
          </p>
          {/* The info sheet rides the card (owner, Nov 2 2026):
              class, range, rate, damage, feed, optimum — and while
              this card is open, the map focuses this gun's ring. */}
          <div className="mt-1 max-h-[38vh] overflow-y-auto pr-0.5">
            <TurretInfoRows kind={view.kind as TurretKind} showFeed optimumLabel={t("defense.infoBest", "At its best")} />
          </div>
          {/* SUPPLY FEED (Nov 15 2026): the Supply Turret's working
              ledger — one fact per short line, read live off the
              record. It shows its working or the player is left
              guessing (the Click Law). */}
          {view.supplyFeed && (
            <div className="mt-2 rounded-lg border border-white/15 bg-white/5 p-2.5" data-testid="supply-feed-ledger">
              <p className="text-[11px] font-bold uppercase tracking-wider text-text-3">
                {t("supplyfeed.title", "Supply feed")}
              </p>
              <p className="mt-1 text-[13px] font-medium leading-snug text-text-1">
                {t("supplyfeed.storeLine", "STORE: {n} / {cap} supplies in this turret", { n: view.supplyFeed.store, cap: view.supplyFeed.cap })}
              </p>
              <p className="text-[13px] font-medium leading-snug text-text-1">
                {t("supplyfeed.feedingLine", "FEEDING: {n} guns in reach eat from this store", { n: view.supplyFeed.feeding })}
              </p>
              <p className={`text-[13px] font-semibold leading-snug ${view.supplyFeed.state === "dry" ? "text-red-300" : "text-emerald-200"}`}>
                {view.supplyFeed.state === "dry"
                  ? t("supplyfeed.stateDry", "STATE: DRY — its guns stand silent")
                  : view.supplyFeed.state === "building"
                    ? t("supplyfeed.stateBuilding", "STATE: BUILDING — it feeds when it stands live")
                    : t("supplyfeed.stateFeeding", "STATE: FEEDING — its guns can fire")}
              </p>
              {view.supplyFeed.stock && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[100, 500].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      data-testid={`supply-stock-${amt}`}
                      disabled={view.supplyFeed!.have < amt || view.supplyFeed!.store + amt > view.supplyFeed!.cap}
                      onClick={() => view.supplyFeed!.stock!(amt)}
                      className="flex min-h-[48px] items-center rounded-lg border border-white/25 bg-black/50 px-3 text-[13px] font-semibold text-white disabled:opacity-50"
                    >
                      {t("supplyfeed.stock", "Haul in {n}", { n: amt })}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            data-testid="turret-card-dismantle"
            disabled={!view.canDismantle}
            onClick={view.dismantle}
            className="mt-2 min-h-[44px] w-full rounded-lg border border-rose-300/40 bg-rose-950/60 px-4 py-2 text-xs font-bold uppercase tracking-wider text-rose-100 hover:bg-rose-900/60 disabled:cursor-not-allowed disabled:opacity-40"
          >
            🛠️ {t("defense.dismantle", "Dismantle")}
          </button>
        </>
      )}
    </div>
  );
}
