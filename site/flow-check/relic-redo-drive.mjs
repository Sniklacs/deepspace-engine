// RELIC REDO DRIVE — RAW AND COOKED, run at the engine layer (bun).
//
// The owner's law (Nov 3 2026; forge doc §9), proven end to end:
//   1. THE SPREAD: a dozen draws across barrels and purses — every
//      one arrives RAW: no name, no attributes, only its descriptor.
//   2. THE COOKING: "Ice Cold Steel" cooks cold — the slow rides as
//      the power attribute, steel's brittle sense lands for the
//      found seeding, the barrel attribute comes from its barrel.
//      "Goosebumps Frugal Wolf" cooks by its senses. Gibberish cooks
//      too — the law is total.
//   3. THE VEIL + THE ORACLE'S LAW: a raw relic is REFUSED a reading;
//      a cooked one reads veiled until the Oracle opens it.
//   4. THE HIDDEN FOURTH: attunes at the first racking, grows on
//      shared battle experience with ITS hero, resets for a new one.
//   5. THE MARKET SPLIT: a raw relic lists and sells sealed; a cooked
//      relic is refused by the Post in plain words.
//   6. THE MIGRATION: an old-law system-named record goes raw; a
//      keeper-named one stands cooked and revealed.
//
// Run: bun flow-check/relic-redo-drive.mjs   (from site/)
// Exit: 0 when every leg passes, 1 otherwise. No browser, no server,
// no pour.
import { prologueState } from "../src/game/prologue/prologue-engine.ts";
import { newGame } from "../src/game/engine.ts";
import { ensureOracles } from "../src/game/oracles.ts";
import { createBattle } from "../src/game/war/battle-engine.ts";
import { snapshotHero } from "../src/game/prologue/act1-battle.ts";
import { HERO_BY_ID } from "../src/game/heroes-data.ts";
import {
  barrelLabel,
  barrelLeversOf,
  buildRelicFoldPair,
  computeBattleTributes,
  cookAttributes,
  drawRelic,
  ensureRelics,
  grantRelicPull,
  leverLabel,
  rackRelic,
  readRelic,
  relicMulberry32,
  relicPublicView,
  renameRelic,
  settleRelicBattles,
} from "../src/game/relics.ts";
import { buyListing, emptyMarket, listItem, settleMarket, sweepMarketFile } from "../src/game/market.ts";

const NOW = 1_700_000_000_000;
let failures = 0;
const leg = (id, name, ok, note) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${note ? " — " + note : ""}`);
  if (!ok) failures++;
};
const attrText = (a) => `${leverLabel(a.lever)} ${a.magnitude} [${a.source}]`;
const descriptor = (r) => `${barrelLabel(r.barrelId)} · ${r.purseTier} purse · ${r.purse} points`;

// ---- 1. THE SPREAD ----
console.log("\n== THE SPREAD — every draw arrives RAW ==");
{
  let allRaw = true;
  const barrels = ["vault", "chorus", "deep"];
  const tiers = ["common", "deep", "vault", undefined];
  for (let i = 0; i < 12; i++) {
    const r = drawRelic(relicMulberry32(5000 + i * 131), { barrelId: barrels[i % 3], purseTierId: tiers[i % 4] });
    const raw = r.name === "" && r.attributes.length === 0;
    allRaw = allRaw && raw;
    console.log(`  draw ${i + 1}: ${descriptor(r)} — name "${r.name}", ${r.attributes.length} attributes`);
  }
  leg("spread", "12 draws across barrels × purses — all RAW (unnamed, attributeless)", allRaw);
}

// ---- 2. THE COOKING ----
console.log("\n== THE COOKING — names give by their meanings ==");
{
  // Ice Cold Steel: the slow is certain (ice + cold insist); find a
  // seeding where steel's brittle sense also fires — Hans's tradeoff.
  let found = null;
  for (let n = 1; n <= 60 && !found; n++) {
    const rec = { id: `drive-ice-${n}`, name: "", nameHistory: [], barrelId: "vault", purseTier: "deep", purse: 160, purseRecorded: 160, attributes: [], fedTally: 0, xp: 0, tributeHistory: [], rackedHeroId: null, bornAt: NOW };
    const attrs = cookAttributes(rec, "Ice Cold Steel");
    const nameAttrs = attrs.filter((a) => a.source === "name");
    if (attrs[1].lever === "stun-movement" && nameAttrs.some((a) => a.lever === "defense" && a.magnitude === -30)) {
      found = { rec, attrs };
    }
  }
  leg("cook-ice", "'Ice Cold Steel' found a seeding where BOTH cold truths land", !!found);
  if (found) {
    for (const a of found.attrs) console.log(`    ${attrText(a)}`);
    leg("cook-ice-slow", "the power attribute SLOWS (stun-movement) — the words say cold",
      found.attrs[1].lever === "stun-movement" && found.attrs[1].source === "name");
    leg("cook-ice-brittle", "the tradeoff is BRITTLE (defense −30) — cold steel breaks",
      found.attrs.some((a) => a.source === "name" && a.lever === "defense" && a.magnitude === -30));
    leg("cook-ice-barrel", "the barrel attribute came from its barrel",
      found.attrs[0].source === "barrel" && barrelLeversOf(found.rec).includes(found.attrs[0].lever));
  }
  const goose = { id: "drive-goose-1", name: "", nameHistory: [], barrelId: "chorus", purseTier: "common", purse: 100, purseRecorded: 100, attributes: [], fedTally: 0, xp: 0, tributeHistory: [], rackedHeroId: null, bornAt: NOW };
  const gAttrs = cookAttributes(goose, "Goosebumps Frugal Wolf");
  console.log(`  "Goosebumps Frugal Wolf" (Chorus Salvage): ${gAttrs.map(attrText).join(" · ")}`);
  leg("cook-goose", "Hans's example words cook by their senses — every word brought something",
    gAttrs.length === 3 && gAttrs.filter((a) => a.source === "name").every((a) => ["stun-movement", "stun-firing", "damage", "range"].includes(a.lever)));
  const gib = cookAttributes({ ...goose, id: "drive-gib-1" }, "Xqzw Plok Mnrf");
  leg("cook-total", "pure gibberish still cooks three — the law never comes up empty",
    gib.length === 3 && gib.every((a) => a.magnitude !== 0), gib.map(attrText).join(" · "));
}

// ---- 3. THE VEIL + THE ORACLE'S LAW ----
console.log("\n== THE VEIL + THE ORACLE'S LAW ==");
{
  const st = prologueState(NOW, "watchers");
  const rec = grantRelicPull(st, NOW);
  leg("veil-raw", "the pull arrives raw in a real Vault", rec.name === "" && rec.attributes.length === 0, descriptor(rec));
  const rawRead = readRelic(st, rec.id, "watchers", NOW);
  leg("oracle-law", "a RAW relic is refused a reading — plainly", !rawRead.ok, rawRead.error);
  const named = renameRelic(st, rec.id, "Ice Cold Steel", NOW + 1_000);
  const veiled = relicPublicView(rec);
  leg("veil-cooked", "cooked: three attributes attached, all veiled from the owner's view",
    named.ok && rec.attributes.length === 3 && veiled.veiled && veiled.attributes.length === 0 && veiled.attributeCount === 3,
    `descriptor: ${descriptor(rec)}`);
  ensureOracles(st);
  const o = st.oracles.oracles.watchers;
  o.met = true;
  o.favor = 30;
  const read = readRelic(st, rec.id, "watchers", NOW + 2_000);
  leg("oracle-reveal", "the Oracle's reading reveals them — permanently",
    read.ok && read.revealedNow === true && read.attributes.length === 3 && relicPublicView(rec).attributes.length === 3,
    read.ok ? read.attributes.map(attrText).join(" · ") : read.error);
}

// ---- 4. THE HIDDEN FOURTH ----
console.log("\n== THE HIDDEN FOURTH — leans, grows, resets ==");
{
  const st = prologueState(NOW, "watchers");
  const hero = (st.prologue?.heroes ?? []).find((h) => HERO_BY_ID[h.id]);
  const rec = grantRelicPull(st, NOW);
  renameRelic(st, rec.id, "Storm Bell Oath", NOW);
  leg("hidden-born", "born at the cooking, unleaned", !!rec.hidden && rec.hidden.heroId === null && rec.hidden.lever === null);
  rackRelic(st, rec.id, hero.id);
  leg("hidden-attune", `first racking attunes it to ${hero.id}`,
    rec.hidden.heroId === hero.id && rec.hidden.lever !== null, `lever: ${leverLabel(rec.hidden.lever)}, magnitude ${rec.hidden.magnitude}`);
  // A shared battle: stamp its fold (the hidden part rides, flagged),
  // resolve, settle — the pairing drinks the same XP the relic earns.
  const pair = buildRelicFoldPair([rec], [], "drive-battle-1");
  const hiddenParts = pair.own.parts.filter((pt) => pt.hidden);
  leg("hidden-folds", "the hidden part rides in the fold, flagged hidden", hiddenParts.length === 1);
  const b = createBattle(
    {
      zoneId: "z", zoneName: "Z",
      attacker: { side: "attacker", colonyId: "prologue", colonyName: "prologue", heroSquad: [snapshotHero(hero)], weapons: [], troops: 800, fobStage: 0 },
      defender: { side: "defender", colonyId: "chorus-site", colonyName: "chorus-site", heroSquad: [], weapons: [], troops: 300, fobStage: 0 },
      relicFold: { attacker: pair.own },
    },
    NOW,
  );
  b.status = "resolved";
  b.result = { outcome: "attacker_victory", winnerColonyId: "prologue", endedAt: NOW };
  st.battles.push(b);
  (st.battleReports ??= []).push({ battleId: b.id });
  const lines = computeBattleTributes(b);
  leg("hidden-silent", "no tribute line measures the hidden part alone",
    lines.every((l) => !(l.relicId === rec.id && l.lever === rec.hidden.lever) || rec.attributes.some((a) => a.lever === l.lever)));
  settleRelicBattles(st, NOW + 6_000);
  leg("hidden-grows", "shared experience accrued to the pairing", rec.hidden.xp > 0, `hidden xp: ${rec.hidden.xp}, relic xp: ${rec.xp}`);
  rackRelic(st, rec.id, "another-hero");
  leg("hidden-resets", "a different hero starts the leaning over — old growth lost",
    rec.hidden.heroId === "another-hero" && rec.hidden.xp === 0);
  leg("hidden-unseen", "the public view never carries it", !("hidden" in relicPublicView(rec)));
}

// ---- 5. THE MARKET SPLIT ----
console.log("\n== THE MARKET SPLIT — raw trades, cooked refuses ==");
{
  const T0 = NOW;
  const seller = newGame("Seller", "draconians", T0);
  seller.colonyId = "col-a";
  seller.seasonId = "s1";
  const buyer = newGame("Buyer", "draconians", T0);
  buyer.colonyId = "col-b";
  buyer.seasonId = "s1";
  buyer.resources.embers = 1_000;
  const raw = grantRelicPull(seller, T0);
  const cooked = grantRelicPull(seller, T0);
  renameRelic(seller, cooked.id, "Ice Cold Steel", T0);
  const file = emptyMarket();
  const refused = listItem(seller, file, { kind: "relic", itemId: cooked.id, priceEmbers: 300 }, "e-cooked", T0);
  leg("market-cooked", "the Post refuses a COOKED relic in plain words", !refused.ok, refused.error);
  const listed = listItem(seller, file, { kind: "relic", itemId: raw.id, priceEmbers: 300 }, "e-raw", T0);
  leg("market-raw", "a RAW relic lists — sealed, under its descriptor", listed.ok && listed.listing.payload.label.includes("Sealed raw relic"), listed.listing?.payload.label);
  if (listed.ok) {
    buyListing(buyer, file, listed.listing.id, "b-raw", T0);
    sweepMarketFile(file, "s1", T0);
    settleMarket(buyer, file, T0);
    const got = ensureRelics(buyer).relics.find((r) => r.purse === raw.purse && r.barrelId === raw.barrelId);
    leg("market-bought", "the buyer holds the sealed gamble — still raw, still nobody's",
      !!got && got.name === "" && got.attributes.length === 0);
  }
}

// ---- 6. THE MIGRATION ----
console.log("\n== THE MIGRATION — old-law records settled ==");
{
  const st = prologueState(NOW, "watchers");
  const sys = {
    id: "old-sys", name: "The Keen Scepter of Amber", nameHistory: [], purseTier: "common",
    purse: 100, purseRecorded: 100,
    attributes: [{ lever: "damage", scope: { kind: "army" }, trigger: { kind: "always" }, magnitude: 5, rung: 1, share: 100 }],
    fedTally: 3, xp: 7, tributeHistory: [], rackedHeroId: null, bornAt: NOW,
  };
  const keep = {
    id: "old-keep", name: "My Own Words", nameHistory: [], keeperName: "My Own Words", purseTier: "deep",
    purse: 160, purseRecorded: 160,
    attributes: [{ lever: "health", scope: { kind: "army" }, trigger: { kind: "always" }, magnitude: 8, rung: 1, share: 100 }],
    fedTally: 0, xp: 0, tributeHistory: [], rackedHeroId: null, bornAt: NOW,
  };
  ensureRelics(st).relics.push(sys, keep);
  ensureRelics(st); // the read that settles them
  leg("migrate-raw", "system-named → RAW: dealt name into history, dealt attributes struck, purse/XP kept",
    sys.name === "" && sys.nameHistory.includes("The Keen Scepter of Amber") && sys.attributes.length === 0 && sys.purseRecorded === 100 && sys.xp === 7);
  leg("migrate-cooked", "keeper-named → COOKED: name + attributes kept, standing revealed",
    keep.name === "My Own Words" && keep.attributes.length === 1 && keep.revealedAt === NOW);
}

console.log(failures === 0 ? "\nDRIVE: ALL LEGS PASS" : `\nDRIVE: ${failures} LEG(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
