// TRADING POST TAB — the player marketplace's own page (owner order
// Oct 27 2026; game/market.ts). Players sell to players; prices are in
// Embers; the game takes nothing and sells nothing here. The page keeps
// the house laws: the Ledger Rule is served BEFORE any confirm tap
// (hold / cost / remainder, both currencies where two move), quantity
// inputs open empty, every action has a button, and the way back to the
// Cradle is always on the page (the Exit Law).
//
// The shelf itself comes from the server (marketBrowseFn) — this
// component is presentational: it renders the view and fires the
// callbacks play.tsx wired to the market server functions.
import { useMemo, useState } from "react";
import type { GameState } from "../game/types";
import type { MarketListing, MarketView } from "../game/market";
import { BOARD_GROUPS, MARKET_KINDS, type MarketKind } from "../game/market";
import { MEDPACK_STRENGTHS, heroHp01, type MedpackStrength } from "../game/medpacks";
import { TURRET_PACK_KINDS } from "../game/turret-packs";
import { TIME_TOKEN_SIZES } from "../game/time-tokens";
import { RACES } from "../game/races";
import PageBanner from "./PageBanner";
import { useT } from "./i18n/I18n";

export interface MarketActionResult {
  ok: boolean;
  error?: string;
}

interface ListForm {
  kind: MarketKind;
  sub: string;
  amount: string;
  itemId: string;
  price: string;
}

const RESOURCE_KINDS: MarketKind[] = [
  "supplies", "chipsets", "plasma", "warplate", "alloys", "hazmat",
  "shots", "medkit", "mechkit", "armorkit", "skmech", "gas", "battery",
];
const UNIQUE_KINDS: MarketKind[] = ["relic", "forge-item", "module", "hero-gear"];
const SUB_KINDS: Record<string, "turret" | "race" | "token" | "medpack"> = {
  "turret-pack": "turret",
  mats: "race",
  "time-token": "token",
  medpack: "medpack",
};

function stackBalance(state: GameState, kind: MarketKind, sub: string): number {
  if ((RESOURCE_KINDS as string[]).includes(kind)) {
    return Math.max(0, Math.floor((state.resources as unknown as Record<string, number>)[kind] ?? 0));
  }
  switch (kind) {
    case "mats":
      return Math.max(0, Math.floor(state.resources.mats?.[sub as keyof typeof state.resources.mats] ?? 0));
    case "relic-dust":
      return Math.max(0, Math.floor(state.relics?.dust ?? 0));
    case "relic-core":
      return Math.max(0, Math.floor(state.relics?.cores ?? 0));
    case "codices":
      return Math.max(0, Math.floor(state.codices ?? 0));
    case "medpack":
      return Math.max(0, Math.floor((sub === "strong" ? state.medpacksStrong : state.medpacks) ?? 0));
    case "turret-pack":
      return Math.max(0, Math.floor(state.turretPacks?.packs?.[sub] ?? 0));
    case "time-token":
      return Math.max(0, Math.floor(state.timeTokens?.[sub] ?? 0));
    default:
      return 0;
  }
}

interface UniqueOption {
  id: string;
  label: string;
}

function uniqueOptions(state: GameState, kind: MarketKind): UniqueOption[] {
  switch (kind) {
    case "relic":
      return (state.relics?.relics ?? [])
        .filter((r) => !r.rackedHeroId && !r.incubated)
        .map((r) => ({ id: r.id, label: r.keeperName ?? r.name }));
    case "forge-item":
      return (state.forgeItems ?? [])
        .filter((i) => i.location === "cradle" && !i.equippedBy)
        .map((i) => ({ id: i.id, label: i.name }));
    case "module":
      return (state.modules ?? [])
        .filter((m) => m.location === "cradle" && !m.equippedBy && !m.listedId && m.condition > 0)
        .map((m) => ({ id: m.id, label: m.name }));
    case "hero-gear":
      return (state.heroGear ?? [])
        .filter((g) => !g.equippedHeroId)
        .map((g) => ({ id: g.id, label: `${g.defId} (${g.grade})` }));
    default:
      return [];
  }
}

function LedgerRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between text-sm">
      <span className="text-zinc-400">{label}</span>
      <span className={strong ? "font-bold text-white" : "text-zinc-200"}>{value}</span>
    </div>
  );
}

export default function TradingPostTab({
  state,
  view,
  onList,
  onBuy,
  onCancel,
  onClaimRewards,
  onCraftMedpacks,
  onUseMedpack,
  onUseMedpackHero,
  onGoCradle,
}: {
  state: GameState;
  view: MarketView | null;
  onList: (req: { kind: MarketKind; amount?: number; sub?: string; itemId?: string; priceEmbers: number }) => Promise<MarketActionResult>;
  onBuy: (listingId: string) => Promise<MarketActionResult>;
  onCancel: (listingId: string) => Promise<MarketActionResult>;
  onClaimRewards: () => Promise<MarketActionResult>;
  onCraftMedpacks: (count: number, strength: MedpackStrength) => Promise<MarketActionResult>;
  onUseMedpack: () => Promise<MarketActionResult>;
  onUseMedpackHero: (heroId: string, strength: MedpackStrength) => Promise<MarketActionResult>;
  onGoCradle: () => void;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [form, setForm] = useState<ListForm>({ kind: "supplies", sub: "", amount: "", itemId: "", price: "" });
  const [craftCount, setCraftCount] = useState("");
  const [craftStrength, setCraftStrength] = useState<MedpackStrength>("standard");
  const [embersNoteOpen, setEmbersNoteOpen] = useState(true);

  const embers = Math.floor(state.resources.embers ?? 0);
  const medpacks = Math.max(0, Math.floor(state.medpacks ?? 0));
  const medpacksStrong = Math.max(0, Math.floor(state.medpacksStrong ?? 0));
  const heroes = state.earnedHeroes ?? [];
  const heroCare = heroes
    .map((h) => ({ hero: h, hp: heroHp01(h) }))
    .filter((r) => r.hp < 1);
  const wounded = useMemo(
    () => (state.troops?.home?.roster?.cohorts ?? []).reduce((a, c) => a + Math.max(0, Math.floor(c.wounded ?? 0)), 0),
    [state.troops],
  );

  const listings = useMemo(() => {
    const all = view?.listings ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (l) =>
        l.payload.label.toLowerCase().includes(q) ||
        l.sellerName.toLowerCase().includes(q) ||
        t(`market.kind.${l.kind}` as never, l.kind).toLowerCase().includes(q),
    );
  }, [view, query, t]);

  // ---- the commodities board derivations ------------------------------
  // Live shelf per kind (yours + everyone's): how much is up, and the
  // cheapest price — the board reads the real shelf, never a script.
  const boardAgg = useMemo(() => {
    const map = new Map<MarketKind, { count: number; min: number }>();
    for (const l of [...(view?.listings ?? []), ...(view?.myListings ?? [])]) {
      const cur = map.get(l.kind);
      if (!cur) map.set(l.kind, { count: 1, min: l.priceEmbers });
      else {
        cur.count += 1;
        cur.min = Math.min(cur.min, l.priceEmbers);
      }
    }
    return map;
  }, [view]);
  const unclaimed = view
    ? view.unclaimedRewards
    : Math.max(0, Math.floor(state.unclaimedRewards ?? 0));
  const waitingCount = view
    ? view.unclaimedRewardCount
    : Math.max(0, Math.floor(state.unclaimedRewardCount ?? (unclaimed > 0 ? 1 : 0)));
  /** Board tap: the shelf filters to the kind and the sell form is
   *  already holding it — the board teaches by doing. */
  const tapBoardKind = (kind: MarketKind) => {
    setQuery(t(`market.kind.${kind}` as never, kind));
    setForm({ kind, sub: "", amount: "", itemId: "", price: form.price });
    setArmed(null);
    setNotice(null);
  };

  const fire = async (key: string, act: () => Promise<MarketActionResult>) => {
    if (armed !== key) {
      setArmed(key);
      setNotice(null);
      return;
    }
    setArmed(null);
    const res = await act();
    if (!res.ok) setNotice(res.error ?? "The Post refused.");
  };

  // ---- sell form derivations -------------------------------------------
  const isUnique = (UNIQUE_KINDS as string[]).includes(form.kind);
  const subMode = SUB_KINDS[form.kind];
  const subOptions: { id: string; label: string }[] =
    subMode === "turret"
      ? TURRET_PACK_KINDS.map((k) => ({ id: k, label: k }))
      : subMode === "race"
        ? RACES.map((r) => ({ id: r.id, label: r.name }))
        : subMode === "token"
          ? Object.keys(TIME_TOKEN_SIZES).map((k) => ({ id: k, label: k }))
          : subMode === "medpack"
            ? (Object.keys(MEDPACK_STRENGTHS) as MedpackStrength[]).map((s) => ({
                id: s,
                label: t(`market.strength.${s}` as never, s),
              }))
            : [];
  const activeSub = form.sub || subOptions[0]?.id || "";
  const hold = isUnique ? uniqueOptions(state, form.kind).length : stackBalance(state, form.kind, activeSub);
  const amountNum = Math.max(0, Math.floor(Number(form.amount) || 0));
  const priceNum = Math.max(0, Math.floor(Number(form.price) || 0));
  const craftNum = Math.max(0, Math.floor(Number(craftCount) || 0));
  const supplies = Math.floor(state.resources.supplies ?? 0);

  const listingRow = (l: MarketListing, mine: boolean) => {
    const key = mine ? `cancel-${l.id}` : `buy-${l.id}`;
    const isArmed = armed === key;
    return (
      <li key={l.id} className="rounded-lg bg-zinc-800/60 p-3" data-testid={`market-listing-${l.id}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-sm font-bold text-white">{l.payload.label}</span>
          <span className="text-sm font-bold text-amber-300">{t("market.price", { n: l.priceEmbers })}</span>
        </div>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2 text-xs text-zinc-400">
          <span>{mine ? t("market.mine") : t("market.seller", { name: l.sellerName })}</span>
          <span>{t("market.expires", { date: new Date(l.expiresAt).toLocaleDateString() })}</span>
        </div>
        {isArmed && !mine && (
          <div className="mt-3 space-y-1 rounded-lg bg-zinc-900/70 p-3" data-testid={`market-buy-ledger-${l.id}`}>
            <LedgerRow label={`${t("market.ledgerHold")} — Embers`} value={String(embers)} />
            <LedgerRow label={t("market.ledgerCost")} value={String(l.priceEmbers)} />
            <LedgerRow label={t("market.ledgerLeft")} value={String(embers - l.priceEmbers)} strong />
            <LedgerRow label={t("market.youGain")} value={l.payload.label} strong />
          </div>
        )}
        <button
          type="button"
          data-testid={mine ? `market-cancel-${l.id}` : `market-buy-${l.id}`}
          className={`mt-3 min-h-[44px] w-full rounded-lg px-4 text-sm font-bold ${
            isArmed
              ? "bg-amber-500 text-zinc-950 hover:bg-amber-400"
              : mine
                ? "bg-zinc-700 text-white hover:bg-zinc-600"
                : "bg-amber-600/80 text-white hover:bg-amber-500"
          }`}
          onClick={() =>
            mine
              ? void fire(key, () => onCancel(l.id))
              : void fire(key, () => onBuy(l.id))
          }
        >
          {mine
            ? t("market.pullDown")
            : isArmed
              ? t("market.confirmBuy", { n: l.priceEmbers })
              : t("market.buy")}
        </button>
      </li>
    );
  };

  return (
    <div className="space-y-4 pb-8" data-testid="market-tab">
      <PageBanner
        image="/art/pages/store-banner.webp"
        raceId={state.race}
        skinDir="store"
        title={t("market.title")}
        sub={t("market.intro")}
      />
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-bold text-amber-200" data-testid="market-embers">
          {t("market.yourEmbers", { n: embers })}
        </p>
        <button
          type="button"
          onClick={onGoCradle}
          className="min-h-[44px] rounded-lg bg-zinc-800 px-4 text-sm font-bold text-white hover:bg-zinc-700"
        >
          ← {t("nav.colony")}
        </button>
      </div>
      {notice && (
        <p className="rounded-lg border border-red-800/60 bg-red-950/50 p-3 text-sm text-red-200" data-testid="market-notice">
          {notice}
        </p>
      )}
      {view && view.pendingDeliveries > 0 && (
        <p className="rounded-lg border border-amber-800/60 bg-amber-950/40 p-3 text-sm text-amber-200">
          {t("market.pending", { n: view.pendingDeliveries })}
        </p>
      )}

      {/* THE REWARDS COUNTER — claim here, and only here, and FIRST
          (owner, Nov 14 2026: the claim list stands at the VERY TOP of
          the Trading Post, above every market row — collecting what
          you earned is the first thing this page is for). While a
          reward waits the counter stands lit; the nav door carries
          the same light + the waiting count (game/nav-badges.ts). */}
      <section
        className={`rounded-xl border dial-plate ${
          unclaimed > 0
            ? "border-amber-400/80 bg-amber-950/40 shadow-[0_0_18px_rgba(251,191,36,0.25)]"
            : "border-zinc-700/60 bg-zinc-900/60"
        }`}
        aria-label={t("market.rewards.title")}
        data-testid="market-rewards"
      >
        <p className="text-base font-bold text-amber-100">🔥 {t("market.rewards.title")}</p>
        <p className="mt-1 text-sm text-zinc-200" data-testid="market-rewards-balance">
          {unclaimed > 0 ? t("market.rewards.waiting", { n: unclaimed }) : t("market.rewards.none")}
        </p>
        {unclaimed > 0 && (
          <p className="mt-0.5 text-sm font-bold text-amber-300" data-testid="market-rewards-count">
            {t("market.rewards.waitingCount", { n: waitingCount })}
          </p>
        )}
        <button
          type="button"
          data-testid="market-claim"
          className={`mt-2 min-h-[44px] w-full rounded-lg px-4 text-sm font-bold ${
            armed === "claim" ? "bg-amber-500 text-zinc-950 hover:bg-amber-400" : "bg-amber-600/80 text-white hover:bg-amber-500"
          }`}
          onClick={() => void fire("claim", onClaimRewards)}
        >
          {armed === "claim" && unclaimed > 0 ? t("market.rewards.confirm", { n: unclaimed }) : t("market.rewards.claim")}
        </button>
      </section>

      {/* THE COMMODITIES BOARD — the Post's front face (owner directive
          Nov 5 2026): everything that trades here, on the wall. The
          board IS the explanation — Embers head it as the currency
          every commodity trades against. */}
      <section className="rounded-xl border border-amber-800/50 bg-zinc-900/60 dial-plate" aria-label={t("market.board.title")} data-testid="market-board">
        <h2 className="text-lg font-bold text-amber-100">{t("market.board.title")}</h2>
        <p className="mt-1 text-sm text-zinc-400">{t("market.board.intro")}</p>
        <button
          type="button"
          data-testid="market-board-embers"
          aria-expanded={embersNoteOpen}
          className="mt-3 flex w-full flex-wrap items-baseline justify-between gap-2 rounded-lg bg-amber-950/50 p-3 text-left"
          onClick={() => setEmbersNoteOpen((o) => !o)}
        >
          <span className="text-sm font-bold text-amber-200">🔥 {t("market.board.embers")}</span>
          <span className="text-sm font-bold text-amber-300">{t("market.yourEmbers", { n: embers })}</span>
        </button>
        {embersNoteOpen && (
          <p className="mt-2 text-sm text-zinc-300" data-testid="market-board-embers-note">
            {t("market.board.embersNote")}
          </p>
        )}
        {BOARD_GROUPS.map((g) => (
          <div key={g.id} className="mt-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-400">
              {t(`market.board.group.${g.id}` as never, g.id)}
            </h3>
            <ul className="mt-2 space-y-1">
              {g.kinds.map((k) => {
                const agg = boardAgg.get(k);
                return (
                  <li key={k}>
                    <button
                      type="button"
                      data-testid={`market-board-kind-${k}`}
                      className="flex min-h-[44px] w-full flex-wrap items-baseline justify-between gap-2 rounded-lg bg-zinc-800/60 px-3 py-2 text-left hover:bg-zinc-700/60"
                      onClick={() => tapBoardKind(k)}
                    >
                      <span className="text-sm font-bold text-white">{t(`market.kind.${k}` as never, k)}</span>
                      <span className="text-xs text-zinc-300">
                        {agg
                          ? `${t("market.board.count", { n: agg.count })} · ${t("market.board.from", { n: agg.min })}`
                          : t("market.board.none")}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>

      {/* THE SHELF */}
      <section className="rounded-xl border border-zinc-700/60 bg-zinc-900/60 dial-plate" aria-label={t("market.browse")} data-testid="market-browse">
        <h2 className="text-lg font-bold text-amber-100">{t("market.browse")}</h2>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("market.search")}
          className="mt-3 min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-white placeholder:text-zinc-500"
          data-testid="market-search"
        />
        {listings.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">{t("market.empty")}</p>
        ) : (
          <ul className="mt-3 space-y-2">{listings.map((l) => listingRow(l, false))}</ul>
        )}
      </section>

      {/* YOUR LISTINGS */}
      <section className="rounded-xl border border-zinc-700/60 bg-zinc-900/60 dial-plate" aria-label={t("market.mine")} data-testid="market-mine">
        <h2 className="text-lg font-bold text-amber-100">{t("market.mine")}</h2>
        {!view || view.myListings.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">{t("market.noMine")}</p>
        ) : (
          <ul className="mt-3 space-y-2">{view.myListings.map((l) => listingRow(l, true))}</ul>
        )}
      </section>

      {/* SELL */}
      <section className="rounded-xl border border-zinc-700/60 bg-zinc-900/60 dial-plate" aria-label={t("market.sellTitle")} data-testid="market-sell">
        <h2 className="text-lg font-bold text-amber-100">{t("market.sellTitle")}</h2>
        <label className="mt-3 block text-sm text-zinc-300">
          {t("market.kindLabel")}
          <select
            value={form.kind}
            onChange={(e) => setForm({ kind: e.target.value as MarketKind, sub: "", amount: "", itemId: "", price: form.price })}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            data-testid="market-kind"
          >
            {MARKET_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`market.kind.${k}` as never, k)}
              </option>
            ))}
          </select>
        </label>
        {subOptions.length > 0 && (
          <label className="mt-3 block text-sm text-zinc-300">
            {t("market.subLabel")}
            <select
              value={activeSub}
              onChange={(e) => setForm({ ...form, sub: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
              data-testid="market-sub"
            >
              {subOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {isUnique ? (
          <label className="mt-3 block text-sm text-zinc-300">
            {t("market.pickItem")}
            <select
              value={form.itemId}
              onChange={(e) => setForm({ ...form, itemId: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
              data-testid="market-item"
            >
              <option value="">—</option>
              {uniqueOptions(state, form.kind).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="mt-3 block text-sm text-zinc-300">
            {t("market.amount")} ({t("market.ledgerHold")}: {hold})
            <input
              type="number"
              min={1}
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              placeholder=""
              className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
              data-testid="market-amount"
            />
          </label>
        )}
        <label className="mt-3 block text-sm text-zinc-300">
          {t("market.priceLabel")}
          <input
            type="number"
            min={1}
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
            placeholder=""
            className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            data-testid="market-price"
          />
        </label>
        {armed === "list" && (
          <div className="mt-3 space-y-1 rounded-lg bg-zinc-900/70 p-3" data-testid="market-list-ledger">
            <LedgerRow label={`${t("market.ledgerHold")} — ${t(`market.kind.${form.kind}` as never, form.kind)}`} value={String(hold)} />
            <LedgerRow label={t("market.ledgerCost")} value={String(isUnique ? 1 : amountNum)} />
            <LedgerRow label={t("market.ledgerLeft")} value={String(hold - (isUnique ? 1 : amountNum))} strong />
            <p className="pt-1 text-xs text-zinc-500">{t("market.listNote")}</p>
          </div>
        )}
        <button
          type="button"
          data-testid="market-list-submit"
          className={`mt-3 min-h-[44px] w-full rounded-lg px-4 text-sm font-bold ${
            armed === "list" ? "bg-amber-500 text-zinc-950 hover:bg-amber-400" : "bg-amber-600/80 text-white hover:bg-amber-500"
          }`}
          onClick={() =>
            void fire("list", () =>
              onList({
                kind: form.kind,
                amount: isUnique ? undefined : amountNum,
                sub: subOptions.length > 0 ? activeSub : undefined,
                itemId: isUnique ? form.itemId || undefined : undefined,
                priceEmbers: priceNum,
              }),
            )
          }
        >
          {armed === "list" ? t("market.confirmList") : t("market.sellTitle")}
        </button>
      </section>

      {/* MEDPACKS — craft (both strengths) + field use (troops & heroes) */}
      <section className="rounded-xl border border-zinc-700/60 bg-zinc-900/60 dial-plate" aria-label={t("market.kind.medpack")} data-testid="market-medpacks">
        <h2 className="text-lg font-bold text-amber-100">{t("market.kind.medpack")} — {medpacks + medpacksStrong}</h2>
        <p className="mt-1 text-sm text-zinc-400">{t("market.strengthCounts", { std: medpacks, strong: medpacksStrong })}</p>
        <p className="mt-2 text-sm text-zinc-400">{t("market.craftNote")}</p>
        <p className="mt-3 text-sm text-zinc-300">{t("market.craftStrength")}</p>
        <div className="mt-1 grid grid-cols-2 gap-2" role="group" aria-label={t("market.craftStrength")}>
          {(Object.keys(MEDPACK_STRENGTHS) as MedpackStrength[]).map((s) => (
            <button
              key={s}
              type="button"
              data-testid={`market-craft-strength-${s}`}
              aria-pressed={craftStrength === s}
              className={`min-h-[44px] rounded-lg px-3 text-sm font-bold text-white ${
                craftStrength === s ? "bg-teal-700/80 hover:bg-teal-600" : "bg-zinc-800 hover:bg-zinc-700"
              }`}
              onClick={() => setCraftStrength(s)}
            >
              {t(`market.strength.${s}` as never, s)} · {MEDPACK_STRENGTHS[s].craftSupplies} {t("market.kind.supplies")}
            </button>
          ))}
        </div>
        <label className="mt-3 block text-sm text-zinc-300">
          {t("market.amount")} ({t("market.ledgerHold")} — {t("market.kind.supplies")}: {supplies})
          <input
            type="number"
            min={1}
            value={craftCount}
            onChange={(e) => setCraftCount(e.target.value)}
            placeholder=""
            className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            data-testid="market-craft-count"
          />
        </label>
        {armed === "craft" && craftNum > 0 && (
          <div className="mt-3 space-y-1 rounded-lg bg-zinc-900/70 p-3" data-testid="market-craft-ledger">
            <LedgerRow label={`${t("market.ledgerHold")} — ${t("market.kind.supplies")}`} value={String(supplies)} />
            <LedgerRow label={t("market.ledgerCost")} value={String(MEDPACK_STRENGTHS[craftStrength].craftSupplies * craftNum)} />
            <LedgerRow label={t("market.ledgerLeft")} value={String(supplies - MEDPACK_STRENGTHS[craftStrength].craftSupplies * craftNum)} strong />
          </div>
        )}
        <button
          type="button"
          data-testid="market-craft-submit"
          className="mt-3 min-h-[44px] w-full rounded-lg bg-teal-700/80 px-4 text-sm font-bold text-white hover:bg-teal-600"
          onClick={() => void fire("craft", () => onCraftMedpacks(craftNum, craftStrength))}
        >
          {t("market.craft")}
        </button>
        <div className="mt-4 border-t border-zinc-800 pt-3">
          {wounded > 0 ? (
            <>
              <p className="text-sm text-zinc-300">{t("market.useNote", { n: medpacks + medpacksStrong })}</p>
              <button
                type="button"
                data-testid="market-use-submit"
                className="mt-2 min-h-[44px] w-full rounded-lg bg-teal-700/80 px-4 text-sm font-bold text-white hover:bg-teal-600"
                onClick={() => void fire("use", () => onUseMedpack())}
              >
                {t("market.useMedpack")}
              </button>
            </>
          ) : (
            <p className="text-sm text-zinc-500">{t("market.woundedNone")}</p>
          )}
        </div>
        {heroes.length > 0 && (
          <div className="mt-4 border-t border-zinc-800 pt-3" data-testid="market-hero-care">
            <p className="text-sm font-bold text-zinc-200">{t("market.heroCareTitle")}</p>
            {heroCare.length === 0 ? (
              <p className="mt-1 text-sm text-zinc-500">{t("market.heroNoneWounded")}</p>
            ) : (
              heroCare.map(({ hero, hp }) => {
                const pct = Math.round(hp * 100);
                if (hp <= 0) {
                  return (
                    <div key={hero.id} className="mt-2 rounded-lg bg-zinc-900/70 p-3" data-testid={`market-hero-${hero.id}`}>
                      <p className="text-sm text-zinc-200">{t("market.heroHealth", { name: hero.name, hp: pct })}</p>
                      <p className="mt-1 text-sm text-red-300">{t("market.heroDownNote")}</p>
                      <button
                        type="button"
                        data-testid={`market-hero-use-${hero.id}`}
                        className="mt-2 min-h-[44px] w-full rounded-lg bg-zinc-700/80 px-4 text-sm font-bold text-white hover:bg-zinc-600"
                        onClick={() => void fire(`hero-down-${hero.id}`, () => onUseMedpackHero(hero.id, "standard"))}
                      >
                        {armed === `hero-down-${hero.id}` ? t("market.confirmDown") : t("market.useMedpack")}
                      </button>
                    </div>
                  );
                }
                return (
                  <div key={hero.id} className="mt-2 rounded-lg bg-zinc-900/70 p-3" data-testid={`market-hero-${hero.id}`}>
                    <p className="text-sm text-zinc-200">{t("market.heroHealth", { name: hero.name, hp: pct })}</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {(Object.keys(MEDPACK_STRENGTHS) as MedpackStrength[]).map((s) => {
                        const key = `hero-${s}-${hero.id}`;
                        const held = s === "strong" ? medpacksStrong : medpacks;
                        const to = Math.min(100, Math.round((hp + MEDPACK_STRENGTHS[s].heroHeal01) * 100));
                        return (
                          <button
                            key={s}
                            type="button"
                            data-testid={`market-hero-use-${s}-${hero.id}`}
                            className="min-h-[44px] rounded-lg bg-teal-700/80 px-3 text-sm font-bold text-white hover:bg-teal-600"
                            onClick={() => void fire(key, () => onUseMedpackHero(hero.id, s))}
                          >
                            {armed === key
                              ? t("market.confirmHeroHeal", { from: pct, to })
                              : t("market.useStrength", { pct: MEDPACK_STRENGTHS[s].pct, n: held })}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>
    </div>
  );
}
