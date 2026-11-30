// market-board.test.ts — THE COMMODITIES BOARD POPULATION (owner
// directive Nov 5 2026). The proofs: the board groups cover the whole
// registry exactly once; the one-time population plants real listings
// a player can buy through the ordinary atomic buy; it NEVER plants
// twice (not after a sell-out, not on replay); house listings expire
// without leaving unclaimable returns behind; and the seed flag
// survives the market file's normalize round-trip.
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import {
  BOARD_GROUPS,
  BOARD_SEED,
  HOUSE_SELLER_ID,
  MARKET_KINDS,
  buyListing,
  emptyMarket,
  marketViewFor,
  normalizeMarket,
  seedMarketBoard,
  settleMarket,
  sweepMarketFile,
  type MarketFile,
} from "./market";
import type { GameState } from "./types";

const T0 = 1_900_000_000_000;
const SEASON = "season-test";

function makePlayer(name: string, colony: string): GameState {
  const st = newGame(name, "draconians", T0);
  (st as unknown as { colonyId?: string }).colonyId = colony;
  st.seasonId = SEASON;
  return st;
}

describe("the board covers the registry", () => {
  test("every market kind appears in exactly one board group", () => {
    const seen = BOARD_GROUPS.flatMap((g) => g.kinds as unknown as string[]);
    expect([...seen].sort()).toEqual([...MARKET_KINDS].sort());
    expect(new Set(seen).size).toBe(seen.length);
  });

  test("the seed only plants kinds the registry trades, with sane prices", () => {
    for (const s of BOARD_SEED) {
      expect(MARKET_KINDS.includes(s.kind)).toBe(true);
      expect(s.amount).toBeGreaterThan(0);
      expect(s.priceEmbers).toBeGreaterThan(0);
      expect(s.priceEmbers <= 200).toBe(true); // the ordinary band's top — staples, not walls
    }
  });
});

describe("the one-time population", () => {
  test("plants the full seed once, stamped, and never again", () => {
    const file = emptyMarket();
    expect(seedMarketBoard(file, T0)).toEqual({ planted: BOARD_SEED.length });
    expect(file.boardSeededAt).toBe(T0);
    expect(file.listings.length).toBe(BOARD_SEED.length);
    expect(file.listings.every((l) => l.sellerColonyId === HOUSE_SELLER_ID)).toBe(true);
    // A replay — even with the shelf since emptied — plants nothing.
    file.listings = [];
    expect(seedMarketBoard(file, T0 + 1_000)).toEqual({ planted: 0 });
    expect(file.listings.length).toBe(0);
    expect(file.boardSeededAt).toBe(T0); // the original stamp stands
  });

  test("the seed flag survives normalize (either backend's round-trip)", () => {
    const file = emptyMarket();
    seedMarketBoard(file, T0);
    const round = normalizeMarket(JSON.parse(JSON.stringify(file)) as Partial<MarketFile>);
    expect(round.boardSeededAt).toBe(T0);
    expect(round.listings.length).toBe(BOARD_SEED.length);
  });

  test("a seeded listing buys like any other: item lands, house is owed the price", () => {
    const file = emptyMarket();
    seedMarketBoard(file, T0);
    const buyer = makePlayer("Buyer", "buyer-1");
    const gas = file.listings.find((l) => l.kind === "gas")!;
    expect(gas === undefined).toBe(false);
    expect(buyer.resources.embers >= gas.priceEmbers).toBe(true); // a fresh colony can afford the staples
    const gasBefore = buyer.resources.gas;
    const res = buyListing(buyer, file, gas.id, "evt-buy-seed", T0);
    expect(res.ok).toBe(true);
    settleMarket(buyer, file, T0);
    expect(buyer.resources.gas).toBe(gasBefore + 40);
    expect(file.proceeds[HOUSE_SELLER_ID]).toBe(gas.priceEmbers);
    expect(file.listings.some((l) => l.id === gas.id)).toBe(false);
  });

  test("house listings expire off the shelf and leave NO return behind", () => {
    const file = emptyMarket();
    seedMarketBoard(file, T0);
    const after = T0 + 8 * 24 * 3600_000; // past the 7-day expiry
    const { returned } = sweepMarketFile(file, SEASON, after);
    expect(returned).toBe(BOARD_SEED.length);
    expect(file.listings.length).toBe(0);
    expect(file.returns.length).toBe(0); // nothing addressed to a house that cannot claim
  });

  test("the board's shelf shows in a player's market view", () => {
    const file = emptyMarket();
    seedMarketBoard(file, T0);
    const viewer = makePlayer("Viewer", "viewer-1");
    const view = marketViewFor(viewer, file);
    expect(view.listings.length).toBe(BOARD_SEED.length);
    expect(view.unclaimedRewards).toBe(0);
  });
});
