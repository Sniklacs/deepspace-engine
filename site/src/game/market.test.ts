// market.test.ts — THE TRADING POST (owner order Oct 27 2026).
// The proofs the Post lives or dies by: escrow integrity (a listed
// item exists exactly once — in the Post's hands), atomic buy (funds
// and item move together or not at all), the refusal core (artifacts
// never trade), returns on every exit path (cancel / expiry / season
// turn), settle idempotency (no double-grant, ever), and the Codices
// law (trading transfers, never mints).
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import {
  MARKET_CONFIG,
  MARKET_KINDS,
  buyListing,
  cancelListing,
  emptyMarket,
  listItem,
  previewBuy,
  previewList,
  settleMarket,
  sweepMarketFile,
  tradableDef,
  type MarketFile,
} from "./market";
import { craftModuleItem, getModuleRecipe } from "./modules";
import type { RelicRecord } from "./relics";
import type { ForgeItem } from "./forge";
import type { GameState } from "./types";

const T0 = 1_900_000_000_000;
const SEASON = "season-test";

function makePlayer(name: string, colony: string): GameState {
  const st = newGame(name, "draconians", T0);
  (st as unknown as { colonyId?: string }).colonyId = colony;
  st.seasonId = SEASON;
  return st;
}

function testRelic(over: Partial<RelicRecord> = {}): RelicRecord {
  return {
    id: "relic-1",
    name: "The Ember Psalm",
    nameHistory: [],
    purseTier: "common",
    purse: 10,
    purseRecorded: 10,
    attributes: [],
    fedTally: 0,
    xp: 0,
    tributeHistory: [],
    rackedHeroId: null,
    bornAt: T0,
    ...over,
  };
}

/** Run a full touch: sweep + settle, as every market API call does. */
function touch(st: GameState, file: MarketFile, now: number = T0) {
  sweepMarketFile(file, st.seasonId ?? "", now);
  return settleMarket(st, file, now);
}

describe("escrow integrity", () => {
  test("listing moves the goods out of the seller's stores into the Post", () => {
    const seller = makePlayer("Seller", "col-a");
    seller.resources.supplies = 500;
    const file = emptyMarket();
    const res = listItem(seller, file, { kind: "supplies", amount: 100, priceEmbers: 50 }, "e1", T0);
    expect(res.ok).toBe(true);
    expect(seller.resources.supplies).toBe(400);
    expect(file.listings.length).toBe(1);
    expect(file.listings[0].payload.amount).toBe(100);
    // Conservation: 400 in hand + 100 in escrow = the 500 that existed.
    expect(seller.resources.supplies + (file.listings[0].payload.amount ?? 0)).toBe(500);
  });

  test("listing more than you hold refuses and moves nothing", () => {
    const seller = makePlayer("Seller", "col-a");
    seller.resources.supplies = 10;
    const file = emptyMarket();
    const res = listItem(seller, file, { kind: "supplies", amount: 11, priceEmbers: 5 }, "e1", T0);
    expect(res.ok).toBe(false);
    expect(seller.resources.supplies).toBe(10);
    expect(file.listings.length).toBe(0);
  });

  test("the same event id never lists twice", () => {
    const seller = makePlayer("Seller", "col-a");
    seller.resources.supplies = 500;
    const file = emptyMarket();
    listItem(seller, file, { kind: "supplies", amount: 100, priceEmbers: 50 }, "e1", T0);
    const again = listItem(seller, file, { kind: "supplies", amount: 100, priceEmbers: 50 }, "e1", T0);
    expect(again.replay).toBe(true);
    expect(file.listings.length).toBe(1);
    expect(seller.resources.supplies).toBe(400);
  });

  test("the open-listing cap holds", () => {
    const seller = makePlayer("Seller", "col-a");
    seller.resources.supplies = 10_000;
    const file = emptyMarket();
    for (let i = 0; i < MARKET_CONFIG.maxOpenListingsPerSeller; i++) {
      const r = listItem(seller, file, { kind: "supplies", amount: 1, priceEmbers: 1 }, `cap-${i}`, T0);
      expect(r.ok).toBe(true);
    }
    const over = listItem(seller, file, { kind: "supplies", amount: 1, priceEmbers: 1 }, "cap-over", T0);
    expect(over.ok).toBe(false);
  });
});

describe("atomic buy", () => {
  function setup() {
    const seller = makePlayer("Seller", "col-a");
    const buyer = makePlayer("Buyer", "col-b");
    seller.resources.supplies = 500;
    buyer.resources.supplies = 0;
    buyer.resources.embers = 200;
    const file = emptyMarket();
    const listed = listItem(seller, file, { kind: "supplies", amount: 100, priceEmbers: 50 }, "e1", T0);
    return { seller, buyer, file, listingId: listed.listing!.id };
  }

  test("funds and item move together; the seller is paid on settle", () => {
    const { seller, buyer, file, listingId } = setup();
    const sellerEmbers0 = seller.resources.embers;
    const res = buyListing(buyer, file, listingId, "b1", T0);
    expect(res.ok).toBe(true);
    expect(file.listings.length).toBe(0);
    touch(buyer, file);
    expect(buyer.resources.embers).toBe(150);
    expect(buyer.resources.supplies).toBe(100);
    touch(seller, file);
    expect(seller.resources.embers).toBe(sellerEmbers0 + 50);
    // Conservation across the whole trade.
    expect(buyer.resources.supplies + seller.resources.supplies).toBe(500);
  });

  test("insufficient Embers refuses the whole sale — nothing moves", () => {
    const { seller, buyer, file, listingId } = setup();
    buyer.resources.embers = 49;
    const res = buyListing(buyer, file, listingId, "b1", T0);
    expect(res.ok).toBe(false);
    expect(file.listings.length).toBe(1); // still on the shelf
    expect(file.deliveries.length).toBe(0);
    expect(file.proceeds["col-a"] ?? 0).toBe(0);
    expect(buyer.resources.embers).toBe(49);
    expect(seller.resources.supplies).toBe(400); // still escrowed, not lost
  });

  test("a delivery whose debit can't be covered stays pending, then lands once", () => {
    const { buyer, file, listingId } = setup();
    buyListing(buyer, file, listingId, "b1", T0);
    buyer.resources.embers = 0; // spent elsewhere before the claim
    const first = touch(buyer, file);
    expect(first.pending).toBe(1);
    expect(buyer.resources.supplies).toBe(0); // not granted without the debit
    buyer.resources.embers = 60;
    touch(buyer, file);
    expect(buyer.resources.embers).toBe(10);
    expect(buyer.resources.supplies).toBe(100);
    // And never twice.
    touch(buyer, file);
    expect(buyer.resources.supplies).toBe(100);
    expect(buyer.resources.embers).toBe(10);
  });

  test("you cannot buy your own listing", () => {
    const { seller, file, listingId } = setup();
    seller.resources.embers = 500;
    const res = buyListing(seller, file, listingId, "b1", T0);
    expect(res.ok).toBe(false);
    expect(file.listings.length).toBe(1);
  });

  test("settle is idempotent — proceeds are paid exactly once", () => {
    const { seller, buyer, file, listingId } = setup();
    const sellerEmbers0 = seller.resources.embers;
    buyListing(buyer, file, listingId, "b1", T0);
    touch(seller, file);
    touch(seller, file);
    touch(seller, file);
    expect(seller.resources.embers).toBe(sellerEmbers0 + 50);
  });

  test("the buy ledger spells hold / cost / remainder before the tap", () => {
    const { buyer, file, listingId } = setup();
    const preview = previewBuy(buyer, file, listingId);
    expect(preview.ok).toBe(true);
    expect(preview.ledger!.embersHold).toBe(200);
    expect(preview.ledger!.embersCost).toBe(50);
    expect(preview.ledger!.embersRemainder).toBe(150);
    expect(preview.ledger!.itemRemainder).toBe(100); // the gain, spelled
  });
});

describe("returns — cancel, expiry, season turn", () => {
  test("cancel returns the escrowed item to the seller", () => {
    const seller = makePlayer("Seller", "col-a");
    seller.resources.supplies = 500;
    const file = emptyMarket();
    const listed = listItem(seller, file, { kind: "supplies", amount: 100, priceEmbers: 50 }, "e1", T0);
    const res = cancelListing(seller, file, listed.listing!.id, "c1", T0);
    expect(res.ok).toBe(true);
    touch(seller, file);
    expect(seller.resources.supplies).toBe(500);
    expect(file.listings.length).toBe(0);
  });

  test("only the seller can pull a listing down", () => {
    const seller = makePlayer("Seller", "col-a");
    const other = makePlayer("Other", "col-b");
    seller.resources.supplies = 500;
    const file = emptyMarket();
    const listed = listItem(seller, file, { kind: "supplies", amount: 100, priceEmbers: 50 }, "e1", T0);
    const res = cancelListing(other, file, listed.listing!.id, "c1", T0);
    expect(res.ok).toBe(false);
    expect(file.listings.length).toBe(1);
  });

  test("an expired listing returns its item on the next touch", () => {
    const seller = makePlayer("Seller", "col-a");
    seller.resources.supplies = 500;
    const file = emptyMarket();
    listItem(seller, file, { kind: "supplies", amount: 100, priceEmbers: 50 }, "e1", T0);
    const later = T0 + MARKET_CONFIG.expiryMs + 1;
    touch(seller, file, later);
    expect(seller.resources.supplies).toBe(500);
    expect(file.listings.length).toBe(0);
  });

  test("the season turn clears listings and returns every item", () => {
    const seller = makePlayer("Seller", "col-a");
    seller.resources.supplies = 500;
    const file = emptyMarket();
    listItem(seller, file, { kind: "supplies", amount: 100, priceEmbers: 50 }, "e1", T0);
    // The turn: the world now lives in a new season.
    const swept = sweepMarketFile(file, "season-next", T0 + 1000);
    expect(swept.returned).toBe(1);
    expect(file.listings.length).toBe(0);
    seller.seasonId = "season-next";
    settleMarket(seller, file, T0 + 1000);
    expect(seller.resources.supplies).toBe(500);
  });
});

describe("the refusal core", () => {
  test("artifacts are refused by name", () => {
    const seller = makePlayer("Seller", "col-a");
    const file = emptyMarket();
    const res = listItem(seller, file, { kind: "artifact", itemId: "x", priceEmbers: 10 }, "e1", T0);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Artifacts never trade/);
    expect(file.listings.length).toBe(0);
  });

  test("a soul artifact id is refused under any claimed kind", () => {
    const seller = makePlayer("Seller", "col-a");
    (seller as unknown as { soul: { artifacts: { id: string }[] } }).soul = {
      artifacts: [{ id: "art-1" }],
    };
    const file = emptyMarket();
    const res = listItem(seller, file, { kind: "relic", itemId: "art-1", priceEmbers: 10 }, "e1", T0);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Artifacts never trade/);
  });

  test("heroes, Oracle trust and entitlements are refused by name", () => {
    const seller = makePlayer("Seller", "col-a");
    const file = emptyMarket();
    for (const kind of ["hero", "oracle-favor", "season-pass"]) {
      const res = listItem(seller, file, { kind, itemId: "x", priceEmbers: 10 }, `e-${kind}`, T0);
      expect(res.ok).toBe(false);
    }
    expect(file.listings.length).toBe(0);
  });

  test("the registry carries no artifact entry, and carries the ruled shelf", () => {
    expect(tradableDef("artifact")).toBeNull();
    for (const kind of [
      "supplies", "relic-dust", "relic-core", "codices", "medpack",
      "turret-pack", "time-token", "relic", "forge-item", "module", "hero-gear",
    ]) {
      expect(MARKET_KINDS).toContain(kind);
    }
  });
});

describe("codices — transfer, never mint", () => {
  test("a partial-stack listing moves only the listed stack; the earned tally never moves", () => {
    const seller = makePlayer("Seller", "col-a");
    const buyer = makePlayer("Buyer", "col-b");
    seller.codices = 10;
    seller.totalCodicesEarned = 25; // lifetime, from exploration
    buyer.codices = 0;
    buyer.totalCodicesEarned = 3;
    buyer.resources.embers = 100;
    const sellerEmbers0 = seller.resources.embers;
    const file = emptyMarket();
    const listed = listItem(seller, file, { kind: "codices", amount: 4, priceEmbers: 30 }, "e1", T0);
    expect(listed.ok).toBe(true);
    expect(seller.codices).toBe(6);
    buyListing(buyer, file, listed.listing!.id, "b1", T0);
    touch(buyer, file);
    touch(seller, file);
    expect(buyer.codices).toBe(4);
    expect(seller.resources.embers).toBe(sellerEmbers0 + 30);
    // THE LAW: trading moved balances only — nothing was minted.
    expect(seller.totalCodicesEarned).toBe(25);
    expect(buyer.totalCodicesEarned).toBe(3);
    expect(seller.codices + buyer.codices).toBe(10);
  });

  test("insufficient Embers refuses a Codices sale whole", () => {
    const seller = makePlayer("Seller", "col-a");
    const buyer = makePlayer("Buyer", "col-b");
    seller.codices = 5;
    buyer.resources.embers = 9;
    const file = emptyMarket();
    const listed = listItem(seller, file, { kind: "codices", amount: 5, priceEmbers: 10 }, "e1", T0);
    const res = buyListing(buyer, file, listed.listing!.id, "b1", T0);
    expect(res.ok).toBe(false);
    expect(buyer.codices).toBe(0);
    expect(file.listings.length).toBe(1);
  });

  test("the listing ledger shows both currencies", () => {
    const seller = makePlayer("Seller", "col-a");
    seller.codices = 10;
    seller.resources.embers = 7;
    const preview = previewList(seller, { kind: "codices", amount: 4, priceEmbers: 30 });
    expect(preview.ok).toBe(true);
    expect(preview.ledger!.itemHold).toBe(10);
    expect(preview.ledger!.itemCost).toBe(4);
    expect(preview.ledger!.itemRemainder).toBe(6);
    expect(preview.ledger!.embersCost).toBe(0); // listing is free
  });
});

describe("the ruled shelf — packs, tokens, medpacks, uniques", () => {
  test("turret packs trade by kind", () => {
    const seller = makePlayer("Seller", "col-a");
    const buyer = makePlayer("Buyer", "col-b");
    seller.turretPacks = { packs: { chaingun: 2 }, building: [], fielded: [] };
    buyer.resources.embers = 100;
    const file = emptyMarket();
    const listed = listItem(seller, file, { kind: "turret-pack", sub: "chaingun", amount: 1, priceEmbers: 40 }, "e1", T0);
    expect(listed.ok).toBe(true);
    expect(seller.turretPacks.packs.chaingun).toBe(1);
    buyListing(buyer, file, listed.listing!.id, "b1", T0);
    touch(buyer, file);
    expect(buyer.turretPacks?.packs.chaingun).toBe(1);
  });

  test("time tokens trade — unless the Stash lock is on", () => {
    const seller = makePlayer("Seller", "col-a");
    seller.timeTokens = { "1m": 0, "5m": 2 };
    const file = emptyMarket();
    const listed = listItem(seller, file, { kind: "time-token", sub: "5m", amount: 1, priceEmbers: 10 }, "e1", T0);
    expect(listed.ok).toBe(true);
    expect(seller.timeTokens["5m"]).toBe(1);
    seller.timeTokensLocked = true;
    const refused = listItem(seller, file, { kind: "time-token", sub: "5m", amount: 1, priceEmbers: 10 }, "e2", T0);
    expect(refused.ok).toBe(false);
    expect(refused.error).toMatch(/locked/);
  });

  test("medpacks trade as a stack", () => {
    const seller = makePlayer("Seller", "col-a");
    const buyer = makePlayer("Buyer", "col-b");
    seller.medpacks = 3;
    buyer.resources.embers = 50;
    const file = emptyMarket();
    const listed = listItem(seller, file, { kind: "medpack", amount: 2, priceEmbers: 20 }, "e1", T0);
    buyListing(buyer, file, listed.listing!.id, "b1", T0);
    touch(buyer, file);
    expect(buyer.medpacks).toBe(2);
    expect(seller.medpacks).toBe(1);
  });

  test("strong medpacks trade as their own stack via the strength sub (owner amendment)", () => {
    const seller = makePlayer("Seller", "col-a");
    const buyer = makePlayer("Buyer", "col-b");
    seller.medpacks = 5;
    seller.medpacksStrong = 2;
    buyer.resources.embers = 80;
    const file = emptyMarket();
    const listed = listItem(seller, file, { kind: "medpack", sub: "strong", amount: 2, priceEmbers: 40 }, "e1", T0);
    expect(listed.ok).toBe(true);
    expect(seller.medpacksStrong).toBe(0); // escrowed
    expect(seller.medpacks).toBe(5); // the standard stack untouched
    buyListing(buyer, file, listed.listing!.id, "b1", T0);
    touch(buyer, file);
    expect(buyer.medpacksStrong).toBe(2);
    expect(buyer.medpacks ?? 0).toBe(0);
    // a bogus sub is refused by the registry guard
    const bad = listItem(seller, file, { kind: "medpack", sub: "mega", amount: 1, priceEmbers: 5 }, "e2", T0);
    expect(bad.ok).toBe(false);
  });

  test("a RAW relic trades whole out of the Vault — sealed, still unnamed at the buyer (forge doc §9)", () => {
    const seller = makePlayer("Seller", "col-a");
    const buyer = makePlayer("Buyer", "col-b");
    // testRelic carries no keeper's mark: under RAW/COOKED it is a RAW
    // relic — its system-given fixture name is struck by migration on
    // first touch, and what trades is the sealed record itself.
    seller.relics = { relics: [testRelic()], dust: 0, pullSeq: 0, incubation: null, lastReveal: null };
    buyer.resources.embers = 500;
    const file = emptyMarket();
    const listed = listItem(seller, file, { kind: "relic", itemId: "relic-1", priceEmbers: 300 }, "e1", T0);
    expect(listed.ok).toBe(true);
    expect(listed.listing!.payload.label?.includes("Sealed raw relic")).toBe(true);
    expect(seller.relics!.relics.length).toBe(0);
    buyListing(buyer, file, listed.listing!.id, "b1", T0);
    touch(buyer, file);
    expect(buyer.relics?.relics.length).toBe(1);
    // It arrives RAW: unnamed, attributeless, nobody's — the buyer
    // bought the gamble, and cooking it is now HIS to do.
    expect(buyer.relics?.relics[0].name).toBe("");
    expect(buyer.relics?.relics[0].keeperName).toBeUndefined();
    expect(buyer.relics?.relics[0].attributes).toEqual([]);
    expect(buyer.relics?.relics[0].rackedHeroId).toBeNull();
  });

  test("a COOKED relic refuses to list — named and personal, it changes hands only in war (forge doc §9)", () => {
    const seller = makePlayer("Seller", "col-a");
    seller.relics = {
      relics: [testRelic({ name: "Ice Cold Steel", keeperName: "Ice Cold Steel", barrelId: "vault" })],
      dust: 0, pullSeq: 0, incubation: null, lastReveal: null,
    };
    const file = emptyMarket();
    const res = listItem(seller, file, { kind: "relic", itemId: "relic-1", priceEmbers: 300 }, "e1", T0);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/cooked/i);
    expect(file.listings.length).toBe(0);
    expect(seller.relics!.relics.length).toBe(1);
  });

  test("a racked or incubated relic refuses to list", () => {
    const seller = makePlayer("Seller", "col-a");
    const file = emptyMarket();
    seller.relics = { relics: [testRelic({ rackedHeroId: "hero-1" })], dust: 0, pullSeq: 0, incubation: null, lastReveal: null };
    expect(listItem(seller, file, { kind: "relic", itemId: "relic-1", priceEmbers: 10 }, "e1", T0).ok).toBe(false);
    seller.relics = { relics: [testRelic({ incubated: true })], dust: 0, pullSeq: 0, incubation: null, lastReveal: null };
    expect(listItem(seller, file, { kind: "relic", itemId: "relic-1", priceEmbers: 10 }, "e2", T0).ok).toBe(false);
    expect(file.listings.length).toBe(0);
  });

  test("a forged weapon trades from the racks and changes owner", () => {
    const seller = makePlayer("Seller", "col-a");
    const buyer = makePlayer("Buyer", "col-b");
    const item = {
      id: "forge-1",
      kind: "assault",
      recipeId: "r1",
      family: "rifle",
      name: "Test Rifle",
      grade: "standard",
      stats: {},
      power: 10,
      ceilingAtRoll: 20,
      floorAtRoll: 5,
      warplateSpent: 0,
      suppliesSpent: 0,
      embersSpent: 0,
      ownerId: "col-a",
      ownerName: "Seller",
      location: "cradle",
      equippedBy: null,
      locationSince: T0,
      provenance: { rolledAt: T0, gameId: "g", race: null, seq: 1 },
    } as unknown as ForgeItem;
    seller.forgeItems = [item];
    buyer.resources.embers = 100;
    const file = emptyMarket();
    const listed = listItem(seller, file, { kind: "forge-item", itemId: "forge-1", priceEmbers: 25 }, "e1", T0);
    expect(listed.ok).toBe(true);
    expect(seller.forgeItems.length).toBe(0);
    buyListing(buyer, file, listed.listing!.id, "b1", T0);
    touch(buyer, file);
    expect(buyer.forgeItems.length).toBe(1);
    expect(buyer.forgeItems[0].ownerId).toBe("col-b");
  });

  test("a module trades with its listedId stamped in escrow and cleared on delivery", () => {
    const seller = makePlayer("Seller", "col-a");
    const buyer = makePlayer("Buyer", "col-b");
    const recipe = getModuleRecipe("siege-coil")!;
    const mod = craftModuleItem({
      recipe, tier: 2, race: null, ownerId: "col-a", ownerName: "Seller", gameId: "g", seq: 1, now: T0,
    });
    seller.modules = [mod];
    buyer.resources.embers = 100;
    const file = emptyMarket();
    const listed = listItem(seller, file, { kind: "module", itemId: mod.id, priceEmbers: 15 }, "e1", T0);
    expect(listed.ok).toBe(true);
    expect(seller.modules.length).toBe(0);
    expect(file.listings[0].payload.module?.listedId).toBe(listed.listing!.id);
    buyListing(buyer, file, listed.listing!.id, "b1", T0);
    touch(buyer, file);
    expect(buyer.modules?.length).toBe(1);
    expect(buyer.modules?.[0].listedId).toBeNull();
  });

  test("a broken module refuses to list", () => {
    const seller = makePlayer("Seller", "col-a");
    const recipe = getModuleRecipe("siege-coil")!;
    const mod = craftModuleItem({
      recipe, tier: 2, race: null, ownerId: "col-a", ownerName: "Seller", gameId: "g", seq: 1, now: T0,
    });
    mod.condition = 0;
    seller.modules = [mod];
    const file = emptyMarket();
    const res = listItem(seller, file, { kind: "module", itemId: mod.id, priceEmbers: 15 }, "e1", T0);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/broken/);
  });
});
