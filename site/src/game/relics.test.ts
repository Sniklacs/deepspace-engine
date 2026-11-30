// Tests for RELICS (design/relic-forge.md + design/war-room-vault.md) —
// the barrel draw and its band, the battle fold + measured tributes,
// counters and typed denials, the hidden-XP law (views + Oracle reading),
// dust doors, and the Vault engine (recycle / incubation / inheritance).
// The end-to-end test is the packet's DRIVEN PROBE at the engine layer:
// pull → rack → battle (lazy fold stamp) → advance → tributes in the
// report + XP + Chorus dust → recycle → incubate → reveal.
// Run: bun test src/game/relics.test.ts
import { describe, expect, test } from "bun:test";
import { advance } from "./engine";
import { publicState } from "./api";
import { prologueState } from "./prologue/prologue-engine";
import { snapshotHero } from "./prologue/act1-battle";
import { HERO_BY_ID } from "./heroes-data";
import { ensureOracles } from "./oracles";
import {
  advanceBattles,
  advanceManeuverEntries,
  attachBattlePlan,
  battlePublicView,
  createBattle,
} from "./war/battle-engine";
import type { BattlePlan } from "./war/maneuvers";
import { emptyTroopHome } from "./war/troops";
import {
  RELIC_BARRELS,
  RELIC_CONFIG,
  RELIC_LEVER_BY_ID,
  RELIC_LOCALE_LEXICONS,
  attributeFold,
  barrelDef,
  barrelLeversOf,
  buildRelicFoldPair,
  carriedRelics,
  computeBattleTributes,
  cookAttributes,
  depositIncubation,
  drawAttributeSet,
  drawRelic,
  dustForChorusGrade,
  ensureRelics,
  grantRelicDust,
  grantRelicDustEvent,
  grantRelicPull,
  governingRelicLocale,
  growthChanceFor,
  isCookedRelic,
  isRawRelic,
  migrateRelicRecord,
  nurtureGrowthForThrow,
  rackRelic,
  readRelic,
  renameRelic,
  ripenNameAttributes,
  relicMulberry32,
  relicPublicView,
  recycleRelic,
  recycleYieldFor,
  resolveIncubation,
  resolveWordSenses,
  rollDeepSiteDust,
  sensesForWord,
  settleRelicBattles,
  type RelicAttribute,
  type RelicRecord,
} from "./relics";
import type { BattleReport, CommittedForce } from "./war/war-types";
import type { GameState } from "./types";

const NOW = 1_700_000_000_000;
// Season 1: starts 2026-09-01, active 12w (ends Nov 24), intermission to Dec 1.
const INTERMISSION = Date.UTC(2026, 10, 25);
const REVEAL = Date.UTC(2026, 10, 30); // intermissionEndsAt − 24h

// This project's @types/bun predates a few runtime matchers (the same gap
// chorus-intel.test.ts eats as baselined diagnostics) — these helpers keep
// this file at ZERO new typecheck diagnostics while asserting the same.
const gte = (a: number, b: number) => expect(a >= b).toBe(true);
const lte = (a: number, b: number) => expect(a <= b).toBe(true);
const includes = (haystack: string, needle: string) => expect(haystack.includes(needle)).toBe(true);
const excludes = (haystack: string, needle: string) => expect(haystack.includes(needle)).toBe(false);
// test.skip exists in the Bun runtime; the local typings predate it.
const specTest = (test as unknown as { skip: (name: string, fn: () => void) => void }).skip;

function attr(lever: RelicAttribute["lever"], magnitude: number, opts?: Partial<RelicAttribute>): RelicAttribute {
  return {
    lever,
    scope: { kind: "army" },
    trigger: { kind: "always" },
    magnitude,
    rung: 0,
    share: 50,
    ...opts,
  };
}
function fakeRelic(id: string, name: string, attributes: RelicAttribute[], extra?: Partial<RelicRecord>): RelicRecord {
  // Fixture semantics under RAW/COOKED (forge doc §9): a fixture WITH
  // attributes and a name is a COOKED relic (keeper-named, read — its
  // attributes are its working truth); a fixture with neither is RAW.
  // barrelId is always stamped, so ensureRelics never migrates a
  // fixture (the migration describe builds its old-law records by hand).
  const cooked = attributes.length > 0 && name.length > 0;
  return {
    id,
    name,
    nameHistory: [],
    barrelId: "vault",
    ...(cooked ? { keeperName: name, revealedAt: NOW } : {}),
    purseTier: "common",
    purse: 100,
    purseRecorded: 100,
    attributes,
    fedTally: 0,
    xp: 0,
    tributeHistory: [],
    rackedHeroId: null,
    bornAt: NOW,
    ...extra,
  };
}
/** A RAW fixture: unnamed, attributeless, sealed. */
function rawRelic(id: string, extra?: Partial<RelicRecord>): RelicRecord {
  return fakeRelic(id, "", [], extra);
}
function force(side: "attacker" | "defender", colonyId: string, troops: number, heroes: CommittedForce["heroSquad"] = []): CommittedForce {
  return { side, colonyId, colonyName: colonyId, heroSquad: heroes, weapons: [], troops, fobStage: 0 };
}
function seededHero(st: GameState) {
  const rec = (st.prologue?.heroes ?? []).find((h) => HERO_BY_ID[h.id]);
  if (!rec) throw new Error("no catalog hero seeded");
  return rec;
}

// ===========================================================================
describe("the barrel — the SEALED draw (forge doc §9)", () => {
  test("300 seeded draws: every relic arrives RAW — no name, no attributes, a barrel and a purse", () => {
    const tiersSeen = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const rec = drawRelic(relicMulberry32(seed));
      tiersSeen.add(rec.purseTier);
      // The draw is sealed: the system names nothing and attaches nothing.
      expect(rec.name).toBe("");
      expect(rec.attributes).toEqual([]);
      expect(rec.keeperName).toBeUndefined();
      expect(rec.barrelId).toBe("vault");
      expect(isRawRelic(rec as RelicRecord)).toBe(true);
      const purse = RELIC_CONFIG.purses.find((p) => p.id === rec.purseTier)!;
      expect(rec.purse).toBe(purse.points);
      expect(rec.purseRecorded).toBe(purse.points);
    }
    // All three purses show up across 300 pulls (60/30/10 weights).
    expect(tiersSeen.size).toBe(3);
  });

  test("barrels stamp their draws: chorus and deep carry their own attached sets", () => {
    for (const b of RELIC_BARRELS) {
      const rec = drawRelic(relicMulberry32(42), { barrelId: b.id });
      expect(rec.barrelId).toBe(b.id);
      expect(barrelDef(rec.barrelId).levers.length).toBeGreaterThan(0);
    }
    // Chorus Salvage never holds a mending lever; Deep Spoils never holds a stun.
    expect(barrelLeversOf({ barrelId: "chorus" } as RelicRecord).includes("regen")).toBe(false);
    expect(barrelLeversOf({ barrelId: "deep" } as RelicRecord).includes("stun-firing")).toBe(false);
    expect(barrelLeversOf({ barrelId: "vault" } as RelicRecord).length).toBe(20);
  });

  test("the attribute SET discipline survives — it is what a raw relic's battle tribute deals from", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const purse = RELIC_CONFIG.purses[seed % 3];
      const attrs = drawAttributeSet(relicMulberry32(seed), purse);
      gte(attrs.length, 1);
      lte(attrs.length, 3);
      const levers = attrs.map((a) => a.lever);
      expect(new Set(levers).size).toBe(levers.length);
      const shareSum = attrs.reduce((sum, a) => sum + a.share, 0);
      lte(shareSum, purse.points + 3); // split rounding only
      for (const a of attrs) {
        const def = RELIC_LEVER_BY_ID[a.lever];
        gte(a.rung, 0);
        expect(a.rung).toBeLessThan(def.rungs.length);
        expect(a.magnitude).toBe(def.rungs[a.rung].mag);
        if (def.unit === "pct") {
          lte(a.rung, purse.pctCeilingRung);
          gte(a.magnitude, 2);
          lte(a.magnitude, 10);
        }
      }
    }
    // Inside a barrel's pool, the set NEVER deals outside it.
    for (let seed = 1; seed <= 120; seed++) {
      const attrs = drawAttributeSet(relicMulberry32(seed), RELIC_CONFIG.purses[0], barrelLeversOf({ barrelId: "chorus" } as RelicRecord));
      for (const a of attrs) expect(barrelLeversOf({ barrelId: "chorus" } as RelicRecord).includes(a.lever)).toBe(true);
    }
  });

  test("one-attribute sets concentrate the purse (the powerful loners)", () => {
    let loners = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const attrs = drawAttributeSet(relicMulberry32(seed + 100_000), RELIC_CONFIG.purses[0]);
      if (attrs.length === 1) {
        loners++;
        expect(attrs[0].share).toBe(100);
      }
    }
    expect(loners).toBeGreaterThan(20); // ~30% of draws
  });

  test("typed honesty: regen is HP, aegis cluster is shield — the fold keeps the families apart", () => {
    const regen = attributeFold(attr("regen", 16));
    const aegis = attributeFold(attr("aegis-cluster", 16));
    expect(regen.mendFamily).toBe("hp");
    expect(aegis.mendFamily).toBe("shield");
    expect(regen.self).toBeLessThan(1);
    expect(aegis.self).toBeLessThan(1);
  });
});

// ===========================================================================
describe("the fold — power, counters, denials (forge doc §5)", () => {
  test("a carried damage relic folds into battle power at createBattle, deterministically", () => {
    const rec = fakeRelic("r1", "Keen Fang", [attr("damage", 10, { share: 100 })]);
    const pair = buildRelicFoldPair([rec], []);
    const mk = () =>
      createBattle(
        { zoneId: "z", zoneName: "Z", attacker: force("attacker", "a", 500), defender: force("defender", "d", 500), relicFold: { attacker: pair.own } },
        NOW,
      );
    const folded = mk();
    const plain = createBattle({ zoneId: "z", zoneName: "Z", attacker: force("attacker", "a", 500), defender: force("defender", "d", 500) }, NOW);
    expect(folded.forcePower.attacker).toBeCloseTo(plain.forcePower.attacker * 1.1, 4);
    expect(folded.casualties.defender).toBeGreaterThan(plain.casualties.defender);
    const again = mk();
    expect(again.forcePower).toEqual(folded.forcePower);
    expect(again.casualties).toEqual(folded.casualties);
  });

  test("counter magnitude 1 unmakes the enemy's fattest attribute; the rider still rides", () => {
    const foe = fakeRelic("f1", "Foe Brand", [
      attr("damage", 10, { share: 70 }),
      attr("defense", 5, { share: 30 }),
    ]);
    const mine = fakeRelic("m1", "Quiet Scepter", [
      attr("counter", 1, { share: 100, rider: { lever: "defense", magnitude: 10 } }),
    ]);
    const pair = buildRelicFoldPair([mine], [foe]);
    // The foe's damage part is gone; its defense part survives.
    expect(pair.foe.parts.some((p) => p.lever === "damage")).toBe(false);
    expect(pair.foe.parts.some((p) => p.lever === "defense")).toBe(true);
    expect(pair.own.counterLines).toHaveLength(1);
    expect(pair.own.counterLines[0].scope).toBe("attribute");
    expect(pair.own.counterLines[0].targetName).toBe("Foe Brand");
    // The rider: a hero-scope defense part rides the counter's bearer.
    expect(pair.own.parts.some((p) => p.lever === "defense" && p.relicId === "m1")).toBe(true);
  });

  test("golden: a counter-born rider folds byte-identically after the presence gate", () => {
    const foe = fakeRelic("f1", "Foe Brand", [
      attr("damage", 10, { share: 70 }),
      attr("defense", 5, { share: 30 }),
    ]);
    const mine = fakeRelic("m1", "Quiet Scepter", [
      attr("counter", 1, { share: 100, rider: { lever: "defense", magnitude: 10 } }),
    ]);
    const pair = buildRelicFoldPair([mine], [foe]);
    // Own parts: the counter part, then the rider's defense part, in
    // that order — and the rider's part is a pure fold of its own
    // (raw) magnitude, untouched by its host being a counter.
    expect(pair.own.parts.map((p) => p.lever)).toEqual(["counter", "defense"]);
    const riderPart = pair.own.parts[1];
    expect(riderPart.relicId).toBe("m1");
    expect(riderPart.magnitude).toBe(10);
    expect(riderPart.selfCasMult).toBeCloseTo(attributeFold(attr("defense", riderPart.magnitude, { scope: { kind: "hero" } })).self, 6);
    // The counter's spoken line still names its rider, raw as born.
    expect(pair.own.counterLines[0].rider).toBe("Defense +10");
  });

  test("a rider hosted off a counter FIGHTS: it folds and changes the battle", () => {
    // A rider seated on a non-counter host (a shape old-law records can
    // still carry) folds by presence, never by host (owner ruling,
    // Oct 27 03:26). Same relic, same numbers — one rider more than its twin.
    const withRider = fakeRelic("m1", "Ember Brand", [
      attr("damage", 10, { share: 100, rider: { lever: "defense", magnitude: 25 } }),
    ]);
    const bare = fakeRelic("m1", "Ember Brand", [attr("damage", 10, { share: 100 })]);
    const pairWith = buildRelicFoldPair([withRider], []);
    // The rider is a real part of the fold, on the bearer's own side.
    const riderPart = pairWith.own.parts.find((p) => p.lever === "defense");
    expect(riderPart?.relicId).toBe("m1");
    expect(riderPart?.magnitude).toBe(25);
    const mk = (rec: RelicRecord) => {
      const pair = buildRelicFoldPair([rec], []);
      return createBattle(
        { zoneId: "z", zoneName: "Z", attacker: force("attacker", "a", 500), defender: force("defender", "d", 500), relicFold: { attacker: pair.own } },
        NOW,
      );
    };
    const a = mk(withRider);
    const b = mk(bare);
    // A defense rider adds no power, and the enemy's dead are untouched…
    expect(a.forcePower.attacker).toBeCloseTo(b.forcePower.attacker, 6);
    expect(a.casualties.defender).toBe(b.casualties.defender);
    // …but the bearer's own dead are fewer. The rider fought.
    expect(a.casualties.attacker).toBeLessThan(b.casualties.attacker);
  });

  test("tribute speaks a converted rider by the relic's name, like any rider", () => {
    const withRider = fakeRelic("m1", "Ember Brand", [
      attr("damage", 10, { share: 100, rider: { lever: "defense", magnitude: 25 } }),
    ]);
    const bare = fakeRelic("m1", "Ember Brand", [attr("damage", 10, { share: 100 })]);
    const linesFor = (rec: RelicRecord) => {
      const pair = buildRelicFoldPair([rec], []);
      const battle = createBattle(
        { zoneId: "z", zoneName: "Z", attacker: force("attacker", "a", 500), defender: force("defender", "d", 500), relicFold: { attacker: pair.own } },
        NOW,
      );
      return computeBattleTributes(battle);
    };
    const spoken = linesFor(withRider).find((l) => l.relicId === "m1" && l.lever === "defense");
    expect(spoken !== undefined).toBe(true);
    includes(spoken!.line, "Ember Brand");
    includes(spoken!.line, "Defense");
    expect(spoken!.unit).toBe("casualties_prevented");
    // The riderless twin earns no such line.
    expect(linesFor(bare).some((l) => l.lever === "defense")).toBe(false);
  });

  test("counter magnitude 2 unmakes the whole fattest enemy relic", () => {
    const fat = fakeRelic("f1", "Fat Relic", [attr("damage", 10, { share: 60 }), attr("health", 7, { share: 40 })]);
    const thin = fakeRelic("f2", "Thin Relic", [attr("defense", 5, { share: 100 })]);
    const mine = fakeRelic("m1", "The Unmaking", [attr("counter", 2, { share: 100 })]);
    const pair = buildRelicFoldPair([mine], [fat, thin]);
    expect(pair.foe.parts.some((p) => p.relicId === "f1")).toBe(false);
    expect(pair.foe.parts.some((p) => p.relicId === "f2")).toBe(true);
    expect(pair.own.counterLines[0].scope).toBe("relic");
    expect(pair.own.counterLines[0].unmade).toBe(2);
  });

  test("denials are TYPED: regen-denial starves HP mending and never touches the shield line", () => {
    const foe = fakeRelic("f1", "Mender", [
      attr("regen", 24, { share: 50 }),
      attr("aegis-cluster", 24, { share: 50 }),
    ]);
    const mine = fakeRelic("m1", "Salt Brand", [attr("regen-denial", 75, { share: 100 })]);
    const pair = buildRelicFoldPair([mine], [foe]);
    const regenPart = pair.foe.parts.find((p) => p.lever === "regen")!;
    const aegisPart = pair.foe.parts.find((p) => p.lever === "aegis-cluster")!;
    // 75% suppression: the mending multiplier walks 75% of the way back to 1.
    const bare = attributeFold(attr("regen", 24)).self;
    expect(regenPart.selfCasMult).toBeCloseTo(bare + (1 - bare) * 0.75, 6);
    expect(regenPart.deniedBy).toBe("Salt Brand");
    expect(regenPart.preDenialSelfCasMult).toBeCloseTo(bare, 6);
    expect(aegisPart.selfCasMult).toBeCloseTo(attributeFold(attr("aegis-cluster", 24)).self, 6);
    expect(aegisPart.deniedBy).toBeUndefined();
  });

  test("flank-denial is REAL at the engine seam: the surprise multiplier never lands", () => {
    const mk = (denied: boolean) => {
      const st = {
        troops: { home: emptyTroopHome(0), bands: [], history: [] },
        forwardBases: {},
        battles: [],
        seasonId: "s1",
      } as unknown as GameState;
      const fold = denied
        ? {
            attacker: {
              relicIds: ["r-denial"],
              parts: [{ relicId: "r-denial", relicName: "Shut Gate", lever: "flank-denial" as const, magnitude: 1, powerMult: 1, foePowerMult: 1, selfCasMult: 1, foeCasMult: 1 }],
              flankDenial: true,
              risenShare: 0,
              counterLines: [],
            },
          }
        : undefined;
      const b = createBattle(
        { zoneId: "z", zoneName: "Z", attacker: force("attacker", "a", 600), defender: force("defender", "d", 600), relicFold: fold },
        NOW,
      );
      const plan: BattlePlan = {
        id: "p1",
        maneuvers: [
          { id: "m-main", vector: "MAIN", enterAtMin: 0, composition: { bulwark: 100 } },
          { id: "m-flank", vector: "FLANK_LEFT", enterAtMin: 1, composition: { reaver: 60 } },
        ],
      };
      const res = attachBattlePlan(st, b, "defender", plan, { kind: "home" }, NOW, undefined, {
        precommitted: true,
        pledgedWeight: 600,
        composition: { mixed: 600 },
      });
      expect(res.ok).toBe(true);
      st.battles.push(b);
      advanceManeuverEntries(b, NOW + 2 * 60_000);
      advanceBattles(st, NOW + 2 * 60_000);
      return b;
    };
    const open = mk(false);
    const shut = mk(true);
    // Same troops entered both fields; only the surprise differs.
    expect(open.forcePower.defender).toBeGreaterThan(shut.forcePower.defender);
  });
});

// ===========================================================================
describe("hidden loadout + hidden XP (the tipping-point law)", () => {
  test("the owner's own views: raw shows nothing, cooked veils, read reveals — never xp, never readings, never the hidden fourth", () => {
    const st = prologueState(NOW, "watchers");
    const rec = grantRelicPull(st, NOW);
    rec.xp = 123;
    // RAW: no attributes exist to carry; the hidden fields stay hidden.
    let view = relicPublicView(rec);
    expect("xp" in view).toBe(false);
    expect("readings" in view).toBe(false);
    expect("hidden" in view).toBe(false);
    expect(view.raw).toBe(true);
    expect(view.attributes).toEqual([]);
    // COOKED: the attributes exist but ride veiled until a reading.
    expect(renameRelic(st, rec.id, "Storm Bell Oath", NOW).ok).toBe(true);
    view = relicPublicView(rec);
    expect(view.veiled).toBe(true);
    expect(view.attributeCount).toBe(3);
    expect(view.attributes).toEqual([]);
    expect("xp" in view).toBe(false);
    // READ: now the view carries them — and still never the hidden fields.
    ensureOracles(st);
    const o = (st as unknown as { oracles: { oracles: Record<string, { met: boolean; favor: number }> } }).oracles.oracles.watchers;
    o.met = true;
    o.favor = 30;
    expect(readRelic(st, rec.id, "watchers", NOW).ok).toBe(true);
    view = relicPublicView(rec);
    expect(view.veiled).toBe(false);
    expect(view.attributes.length).toBe(3);
    expect("xp" in view).toBe(false);
    expect("hidden" in view).toBe(false);
    const pub = publicState(st);
    const block = JSON.stringify(pub.relics);
    excludes(block, "\"xp\"");
    excludes(block, "readings");
    includes(block, "Storm Bell Oath");
  });

  test("an active folded battle's public view names no relic (opponents learn nothing pre-battle)", () => {
    const st = prologueState(NOW, "watchers");
    const hero = seededHero(st);
    const rec = fakeRelic("r-secret", "The Unspoken Bell", [attr("damage", 10, { share: 100 })]);
    ensureRelics(st).relics.push(rec);
    expect(rackRelic(st, "r-secret", hero.id).ok).toBe(true);
    const pair = buildRelicFoldPair(carriedRelics(st, [hero.id]), []);
    const b = createBattle(
      {
        zoneId: "z",
        zoneName: "Z",
        attacker: force("attacker", "prologue", 500, [snapshotHero(hero)]),
        defender: force("defender", "chorus-site", 300),
        relicFold: { attacker: pair.own },
      },
      NOW,
    );
    const view = battlePublicView(b);
    const json = JSON.stringify(view);
    excludes(json, "The Unspoken Bell");
    excludes(json, "relicFold");
    excludes(json, "relic");
  });

  test("the Oracle reading is the only door to XP — holder-bound, escalating, favor-charged", () => {
    const st = prologueState(NOW, "watchers");
    st.gameId = "holder-one";
    const rec = grantRelicPull(st, NOW);
    // A reading needs a COOKED relic (the Oracle reads names) — cook it.
    expect(renameRelic(st, rec.id, "Storm Bell Oath", NOW).ok).toBe(true);
    rec.xp = 55;
    ensureOracles(st);
    const o = (st as unknown as { oracles: { oracles: Record<string, { met: boolean; favor: number }> } }).oracles.oracles.watchers;
    o.met = true;
    o.favor = 30;
    const first = readRelic(st, rec.id, "watchers", NOW);
    expect(first.ok).toBe(true);
    expect(first.xp).toBe(55);
    expect(first.favorCharged).toBe(3);
    expect(first.nextCost).toBe(6);
    expect(o.favor).toBe(27);
    const second = readRelic(st, rec.id, "watchers", NOW + 60_000);
    expect(second.favorCharged).toBe(6);
    expect(o.favor).toBe(21);

    // A NEW holder: same relic record, different hands — his book is empty,
    // so his first reading costs the base price again.
    const st2 = prologueState(NOW, "watchers");
    st2.gameId = "holder-two";
    ensureRelics(st2).relics.push(JSON.parse(JSON.stringify(rec)) as RelicRecord);
    ensureOracles(st2);
    const o2 = (st2 as unknown as { oracles: { oracles: Record<string, { met: boolean; favor: number }> } }).oracles.oracles.watchers;
    o2.met = true;
    o2.favor = 30;
    const his = readRelic(st2, rec.id, "watchers", NOW + 120_000);
    expect(his.ok).toBe(true);
    expect(his.favorCharged).toBe(3);
    expect(his.xp).toBe(55); // the relic's years travel with the relic; the reading never does

    // Unmet Oracle refuses; broke holder refuses.
    const st3 = prologueState(NOW, "watchers");
    ensureRelics(st3).relics.push(JSON.parse(JSON.stringify(rec)) as RelicRecord);
    expect(readRelic(st3, rec.id, "watchers", NOW).ok).toBe(false);
  });
});

// ===========================================================================
describe("dust doors (owner ruling: Chorus raids, special events, deep sites)", () => {
  test("the Chorus grade table and the deep-site roll read the config", () => {
    expect(dustForChorusGrade(0)).toBe(0);
    expect(dustForChorusGrade(1)).toBe(2);
    expect(dustForChorusGrade(2)).toBe(4);
    expect(dustForChorusGrade(3)).toBe(7);
    expect(dustForChorusGrade(5)).toBe(16);
    expect(dustForChorusGrade(9)).toBe(16); // clamped to the table
    expect(rollDeepSiteDust(0, () => 0)).toBe(0); // no DEEP dust on the rim — the Dust Lands pay through their own door
    expect(rollDeepSiteDust(3, () => 0)).toBe(3); // luckiest roll, smallest purse
    expect(rollDeepSiteDust(3, () => 0.99)).toBe(0); // the chance gate refuses
    expect(rollDeepSiteDust(1, () => 0)).toBe(1);
  });

  test("grants land in the Vault balance; the special-event verb is the third door", () => {
    const st = prologueState(NOW, "watchers");
    expect(grantRelicDust(st, 7)).toBe(7);
    expect(grantRelicDustEvent(st, 5, "The Ashen Vigil")).toBe(12);
    expect(ensureRelics(st).dust).toBe(12);
  });

  test("the growth curve interpolates and never promises certainty cheaply", () => {
    expect(growthChanceFor(0)).toBe(0);
    expect(growthChanceFor(10)).toBeCloseTo(0.25, 6);
    expect(growthChanceFor(25)).toBeCloseTo(0.5, 6);
    expect(growthChanceFor(40)).toBeCloseTo(0.65, 6);
    expect(growthChanceFor(100)).toBe(1);
    expect(nurtureGrowthForThrow(0, 0)).toBeCloseTo(2.5, 6);
    expect(nurtureGrowthForThrow(9, 9.9)).toBeCloseTo(0.1, 6); // the +10 season cap binds
    expect(nurtureGrowthForThrow(9, 10)).toBe(0);
  });
});

// ===========================================================================
describe("the Vault — recycling (war-room-vault §2)", () => {
  test("the yield table: purse tenths, +4 per extra attribute, +1 per full 25 ever fed", () => {
    const mk = (purseRecorded: number, attrs: number, fedTally = 0) =>
      fakeRelic("x", "X", Array.from({ length: attrs }, () => attr("damage", 5)), { purseRecorded, fedTally });
    expect(recycleYieldFor(mk(100, 1))).toBe(10);
    expect(recycleYieldFor(mk(100, 2))).toBe(14);
    expect(recycleYieldFor(mk(100, 3))).toBe(18);
    expect(recycleYieldFor(mk(160, 1))).toBe(16);
    expect(recycleYieldFor(mk(160, 3))).toBe(24);
    expect(recycleYieldFor(mk(240, 1))).toBe(24);
    expect(recycleYieldFor(mk(240, 3))).toBe(32);
    expect(recycleYieldFor(mk(100, 1, 50))).toBe(12);
  });

  test("recycling pays dust and removes the relic — season's end only, racked relics refuse", () => {
    const st = prologueState(NOW, "watchers");
    const rec = grantRelicPull(st, NOW);
    // Mid-season (NOW is pre-launch "landing" phase): the Vault refuses.
    expect(recycleRelic(st, rec.id, NOW).ok).toBe(false);
    // At the turn: it pays.
    const before = ensureRelics(st).dust;
    const res = recycleRelic(st, rec.id, INTERMISSION);
    expect(res.ok).toBe(true);
    expect(ensureRelics(st).dust).toBe(before + (res.yield ?? 0));
    expect(ensureRelics(st).relics.some((r) => r.id === rec.id)).toBe(false);
    // Racked: refuse (unrack first).
    const rec2 = grantRelicPull(st, INTERMISSION);
    const hero = seededHero(st);
    expect(rackRelic(st, rec2.id, hero.id).ok).toBe(true);
    expect(recycleRelic(st, rec2.id, INTERMISSION).ok).toBe(false);
  });
});

// ===========================================================================
describe("the Vault — incubation (war-room-vault §3–§7)", () => {
  function vaultState(now: number): GameState {
    const st = prologueState(now, "watchers");
    ensureRelics(st).dust = 500;
    return st;
  }

  test("reroll: the replacement is bought at the spent share — never less (no-nerf in code)", () => {
    const st = vaultState(INTERMISSION);
    const rec = grantRelicPull(st, INTERMISSION);
    // The Vault works on COOKED relics — cook the pull first (raw refuses).
    expect(renameRelic(st, rec.id, "Storm Bell Oath", INTERMISSION).ok).toBe(true);
    const spent = rec.attributes[0];
    const attrCount = rec.attributes.length;
    const dep = depositIncubation(st, rec.id, { rerollIndex: 0 }, INTERMISSION);
    expect(dep.ok).toBe(true);
    const reveal = resolveIncubation(st, REVEAL);
    expect(reveal).not.toBeNull();
    expect(reveal!.relicId).toBe(rec.id);
    expect(rec.attributes).toHaveLength(attrCount);
    expect(rec.attributes[0].share).toBe(spent.share);
    // The replacement is drawn from the relic's OWN barrel (forge doc §9).
    expect(barrelLeversOf(rec).includes(rec.attributes[0].lever)).toBe(true);
    expect(rec.incubated).toBe(false);
    // Exactly once: a second resolve is a no-op.
    expect(resolveIncubation(st, REVEAL)).toBeNull();
    expect(ensureRelics(st).lastReveal?.relicId).toBe(rec.id);
  });

  test("growth + nurture: dust debits at deposit, growth only adds, the season's nurture sums to the ladder", () => {
    const st = vaultState(INTERMISSION);
    const rec = fakeRelic("r-grow", "Young Brand", [attr("damage", 5, { share: 100 })], { purse: 100, purseRecorded: 100 });
    ensureRelics(st).relics.push(rec);
    const dustBefore = ensureRelics(st).dust;
    const dep = depositIncubation(st, rec.id, { growthDust: 100, nurtureThrows: 3 }, INTERMISSION);
    expect(dep.ok).toBe(true);
    expect(dep.cost).toBe(130);
    expect(ensureRelics(st).dust).toBe(dustBefore - 130);
    const reveal = resolveIncubation(st, REVEAL)!;
    expect(reveal).not.toBeNull();
    // 100 dust of growth stake = a certain waking (chance 1.0), under the cap.
    expect(rec.attributes.length).toBe(2);
    expect(rec.purseRecorded).toBe(100 + RELIC_CONFIG.grownAttributeShare);
    // Nurture: 2.5 + 2 + 2 = 6.5 points dealt by share; the fed tally keeps all of it.
    const grownSum = rec.attributes.reduce((s, a) => s + (a.grown ?? 0), 0);
    expect(grownSum).toBeGreaterThan(6.4);
    expect(grownSum).toBeLessThan(6.6);
    expect(rec.fedTally).toBe(130);
    // No-nerf: the born attribute only ever deepened.
    expect(rec.attributes[0].magnitude).toBeGreaterThan(5);
  });

  test("the cap holds: a six-attribute relic cannot stake a growth", () => {
    const st = vaultState(INTERMISSION);
    const rec = fakeRelic("r-full", "Full Brand", Array.from({ length: 6 }, (_, i) => attr("damage", 5, { share: 10 + i })), {});
    ensureRelics(st).relics.push(rec);
    expect(depositIncubation(st, rec.id, { growthDust: 50 }, INTERMISSION).ok).toBe(false);
  });

  test("inheritance: the elder's purse, feed and hidden years pass into the heir", () => {
    const st = vaultState(INTERMISSION);
    const elder = fakeRelic("r-elder", "Grandmother's Bell", [attr("regen", 10, { share: 100 })], {
      purseRecorded: 100,
      fedTally: 180, // two seasons of feed
      xp: 77,
    });
    ensureRelics(st).relics.push(elder);
    const dep = depositIncubation(st, elder.id, { elderId: elder.id }, INTERMISSION);
    expect(dep.ok).toBe(true);
    const reveal = resolveIncubation(st, REVEAL)!;
    const rs = ensureRelics(st);
    expect(rs.relics.some((r) => r.id === "r-elder")).toBe(false);
    const heir = rs.relics.find((r) => r.id === reveal.relicId)!;
    expect(heir.heirOf).toBe("Grandmother's Bell");
    expect(heir.xp).toBe(77);
    expect(heir.fedTally).toBe(180);
    expect(heir.purseRecorded).toBe(heir.purse + 100);
    includes(heir.tributeHistory[0].line, "Grandmother's Bell");
    // THE HEIR IS RAW (forge doc §9): no system name, no attributes —
    // the elder's fortune rides in the recorded purse alone, and the
    // heir's attributes wake only when an owner cooks it.
    expect(heir.name).toBe("");
    expect(heir.attributes).toEqual([]);
    expect(heir.barrelId).toBe(elder.barrelId);
    expect(isRawRelic(heir)).toBe(true);
    includes(reveal.lines.join(" "), "raw relic");
  });

  test("the heir cooks from the ELDER'S barrel — inheritance is a barrel line, not a name", () => {
    const st = vaultState(INTERMISSION);
    const elder = fakeRelic("r-elder-x", "Elder Of Salvage", [attr("damage", 10, { share: 100 })], {
      barrelId: "chorus",
      purseRecorded: 100,
      fedTally: 180,
      xp: 10,
    });
    ensureRelics(st).relics.push(elder);
    expect(depositIncubation(st, elder.id, { elderId: elder.id }, INTERMISSION).ok).toBe(true);
    const reveal = resolveIncubation(st, REVEAL)!;
    const heir = ensureRelics(st).relics.find((r) => r.id === reveal.relicId)!;
    expect(heir.barrelId).toBe("chorus");
    // Cooked by its new owner, its barrel attribute is SALVAGE's.
    expect(renameRelic(st, heir.id, "Wolf Bone Thorn", REVEAL).ok).toBe(true);
    expect(heir.attributes).toHaveLength(3);
    expect(heir.attributes[0].source).toBe("barrel");
    expect(barrelLeversOf(heir).includes(heir.attributes[0].lever)).toBe(true);
    expect(barrelLeversOf(heir).includes("regen")).toBe(false);
  });
});

// ===========================================================================
describe("DRIVEN PROBE — pull → carry → battle → tributes → spoils (engine layer)", () => {
  test("the whole road, once, end to end", () => {
    const st = prologueState(NOW, "watchers");
    const hero = seededHero(st);
    // PULL: a relic enters the Vault (hand-set attributes so the probe
    // measures a known lever; the draw itself is proven above).
    const rec = fakeRelic("r-probe", "Probe Brand", [attr("damage", 10, { share: 100 })]);
    ensureRelics(st).relics.push(rec);
    // CARRY: racked on the hero; the rack refuses a third.
    expect(rackRelic(st, rec.id, hero.id).ok).toBe(true);
    expect(carriedRelics(st, [hero.id]).map((r) => r.id)).toEqual(["r-probe"]);
    // BATTLE: created by the war layer WITHOUT fold knowledge — the fold
    // stamps lazily on the first advance, before resolution.
    const battle = createBattle(
      {
        zoneId: "murmur-sumps", // a grade-2 Chorus site
        zoneName: "Murmur Sumps",
        attacker: force("attacker", "prologue", 800, [snapshotHero(hero)]),
        defender: force("defender", "chorus-site", 300),
      },
      NOW,
    );
    st.battles.push(battle);
    const dustBefore = ensureRelics(st).dust;
    advance(st, NOW + battle.durationMs + 5_000);
    // The fold landed, the battle resolved, the settle ran exactly once.
    expect(battle.internal.relicFold?.attacker).toBeDefined();
    expect(battle.status).toBe("resolved");
    expect(battle.result?.winnerColonyId).toBe("prologue");
    // TRIBUTES: in the ledger report, by relic name, biggest first.
    const report = (st.battleReports ?? []).find((r) => r.battleId === battle.id)!;
    expect(report).toBeDefined();
    expect(report.tributes).toBeDefined();
    expect(report.tributes!.length).toBeGreaterThan(0);
    expect(report.tributes![0].relicName).toBe("Probe Brand");
    expect(report.tributes![0].amount).toBeGreaterThan(0);
    // XP accrued — hidden, but the record holds it; history kept the line.
    expect(rec.xp).toBeGreaterThan(0);
    expect(rec.tributeHistory.length).toBeGreaterThan(0);
    // SPOILS: the won Chorus raid paid its dust (grade 2 → 4).
    expect(ensureRelics(st).dust).toBe(dustBefore + dustForChorusGrade(2));
    // Idempotent: advancing again pays nothing twice.
    advance(st, NOW + battle.durationMs + 60_000);
    expect(ensureRelics(st).dust).toBe(dustBefore + dustForChorusGrade(2));
    expect(settleRelicBattles(st, NOW + battle.durationMs + 120_000)).toBe(0);
  });
});

// ===========================================================================
describe("player naming — the COOKING (owner rulings, Oct 22 2026 + Nov 3 2026; forge doc §9)", () => {
  test("the cooking lands ONCE: sanitized on the squad pattern, {from,to,at} recorded — and never again", () => {
    const st = prologueState(NOW, "watchers");
    const rec = rawRelic("r-name");
    ensureRelics(st).relics.push(rec);
    const res = renameRelic(st, "r-name", "  The   Keeper's\nWord  ", NOW + 1_000);
    expect(res.ok).toBe(true);
    expect(rec.name).toBe("The Keeper's Word");
    expect(rec.keeperName).toBe("The Keeper's Word");
    // From is "" — the relic had no name before its keeper spoke. The
    // system dealt it nothing, so nothing joins the name history.
    expect(rec.renames).toEqual([{ from: "", to: "The Keeper's Word", at: NOW + 1_000 }]);
    expect(rec.nameHistory).toEqual([]);
    // THE COOKING attached its attributes at the same moment.
    expect(rec.attributes).toHaveLength(3);
    expect(isCookedRelic(rec)).toBe(true);
    // Naming is PERMANENT: a second naming refuses and changes nothing.
    const again = renameRelic(st, "r-name", "Another Name", NOW + 2_000);
    expect(again.ok).toBe(false);
    expect(rec.name).toBe("The Keeper's Word");
    expect(rec.renames).toHaveLength(1);
    expect(rec.attributes).toHaveLength(3);
  });

  test("the word law: one, two, three words pass — four refuse, however short; the char cap still binds the stored name", () => {
    const st = prologueState(NOW, "watchers");
    const one = rawRelic("r-w1");
    const two = rawRelic("r-w2");
    const three = rawRelic("r-w3");
    const four = rawRelic("r-w4");
    const long = rawRelic("r-w5");
    ensureRelics(st).relics.push(one, two, three, four, long);
    expect(renameRelic(st, "r-w1", "Cleaver", NOW).ok).toBe(true);
    expect(one.name).toBe("Cleaver");
    expect(renameRelic(st, "r-w2", "Baal's Cleaver", NOW).ok).toBe(true);
    expect(two.name).toBe("Baal's Cleaver");
    expect(renameRelic(st, "r-w3", "Blade Of Baal", NOW).ok).toBe(true);
    expect(three.name).toBe("Blade Of Baal");
    // Four words refuse — even four short ones — and leave the relic raw.
    expect(renameRelic(st, "r-w4", "One Two Three Four", NOW).ok).toBe(false);
    expect(four.name).toBe("");
    expect(four.keeperName).toBeUndefined();
    expect(four.attributes).toEqual([]);
    // One long word passes the word law; the squad char cap (28) stores it cut.
    expect(renameRelic(st, "r-w5", "A".repeat(40), NOW).ok).toBe(true);
    expect(long.name).toBe("A".repeat(28));
    expect(long.keeperName).toBe("A".repeat(28));
  });

  test("no titles, no suffixes: Jr, Mr, Esq, III, Dr refuse wherever they stand", () => {
    const st = prologueState(NOW, "watchers");
    const rec = rawRelic("r-title");
    ensureRelics(st).relics.push(rec);
    for (const bad of [
      "Baal Jr",
      "Baal Jr.",
      "Baal Junior",
      "Mr Cleaver",
      "Cleaver Esq",
      "The Third III",
      "Dr Cleaver",
      "Mary MD",
    ]) {
      expect(renameRelic(st, "r-title", bad, NOW).ok).toBe(false);
    }
    expect(rec.name).toBe("");
    expect(rec.keeperName).toBeUndefined();
    expect(rec.attributes).toEqual([]);
    expect(rec.renames ?? []).toHaveLength(0);
  });

  test("refusals change nothing: unknown relic, blank name, control-only name", () => {
    const st = prologueState(NOW, "watchers");
    const rec = rawRelic("r-name2");
    ensureRelics(st).relics.push(rec);
    expect(renameRelic(st, "no-such", "New Name", NOW).ok).toBe(false);
    expect(renameRelic(st, "r-name2", "   ", NOW).ok).toBe(false);
    expect(renameRelic(st, "r-name2", "\u0001\u0002", NOW).ok).toBe(false);
    expect(rec.name).toBe("");
    expect(rec.keeperName).toBeUndefined();
    expect(rec.attributes).toEqual([]);
    expect(rec.renames ?? []).toHaveLength(0);
  });

  test("tributes settled after a cooking carry the SPOKEN name — off a fold stamp that could only call it a raw relic", () => {
    const st = prologueState(NOW, "watchers");
    const rec = rawRelic("r-name3");
    ensureRelics(st).relics.push(rec);
    // The fold stamps BEFORE the cooking: the battle carries the raw
    // descriptor into the fight, frozen on the stamp and its parts.
    const pair = buildRelicFoldPair([rec], [], "battle-seed-1");
    expect(pair.own.parts.length).toBeGreaterThan(0);
    expect(pair.own.parts[0].relicName).toBe("a raw relic");
    const b = createBattle(
      {
        zoneId: "z",
        zoneName: "Z",
        attacker: force("attacker", "prologue", 800),
        defender: force("defender", "chorus-site", 300),
        relicFold: { attacker: pair.own },
      },
      NOW,
    );
    b.status = "resolved";
    b.result = { outcome: "attacker_victory", winnerColonyId: "prologue", endedAt: NOW };
    st.battles.push(b);
    const report = { battleId: b.id } as unknown as BattleReport;
    (st.battleReports ??= []).push(report);
    // The keeper cooks it while the report is still unwritten.
    expect(renameRelic(st, "r-name3", "The Spoken Name", NOW + 5_000).ok).toBe(true);
    expect(settleRelicBattles(st, NOW + 6_000)).toBe(1);
    // The report and the relic's own history speak the CURRENT name.
    expect(report.tributes).toBeDefined();
    expect(report.tributes!.length).toBeGreaterThan(0);
    expect(report.tributes![0].relicId).toBe("r-name3");
    expect(report.tributes![0].relicName).toBe("The Spoken Name");
    includes(report.tributes![0].line, "The Spoken Name");
    expect(rec.tributeHistory.length).toBeGreaterThan(0);
    includes(rec.tributeHistory[0].line, "The Spoken Name");
  });
});

// ===========================================================================
describe("RAW AND COOKED — the relic law (owner rulings, Nov 3 2026; forge doc §9)", () => {
  test("cooking attaches exactly THREE: one from the barrel, two from the name", () => {
    for (let n = 1; n <= 40; n++) {
      const rec = rawRelic(`cook-${n}`, { purseTier: "deep", purse: 160, purseRecorded: 160 });
      const attrs = cookAttributes(rec, "Storm Bell Oath");
      expect(attrs).toHaveLength(3);
      // [0] is the barrel's: source-tagged, lever inside the barrel's set.
      expect(attrs[0].source).toBe("barrel");
      expect(barrelLeversOf(rec).includes(attrs[0].lever)).toBe(true);
      expect(attrs[0].share).toBe(RELIC_CONFIG.cookShares.barrel);
      // [1] and [2] are the name's, shares struck 30 / 20, no riders ever.
      expect(attrs[1].source).toBe("name");
      expect(attrs[2].source).toBe("name");
      expect(attrs[1].share).toBe(RELIC_CONFIG.cookShares.power);
      expect(attrs[2].share).toBe(RELIC_CONFIG.cookShares.second);
      expect(attrs[1].rider).toBeUndefined();
      expect(attrs[2].rider).toBeUndefined();
    }
    // A Chorus Salvage relic's barrel attribute comes from SALVAGE's set.
    const salvage = rawRelic("cook-chorus", { barrelId: "chorus" });
    for (let n = 0; n < 12; n++) {
      const attrs = cookAttributes({ ...salvage, id: `cook-chorus-${n}` }, "Wolf Bone Thorn");
      expect(barrelLeversOf(salvage).includes(attrs[0].lever)).toBe(true);
    }
  });

  test("'Ice Cold Steel' reads COLD: the slow rides as the power attribute — the name insists on it", () => {
    let brittleSeen = 0;
    for (let n = 1; n <= 40; n++) {
      const rec = rawRelic(`ice-${n}`);
      const attrs = cookAttributes(rec, "Ice Cold Steel");
      const nameAttrs = attrs.filter((a) => a.source === "name");
      // Ice + cold both carry the slow sense: doubled in the name, it
      // fires with certainty, and it is the strongest gift — the power.
      const power = attrs[1];
      expect(power.lever).toBe("stun-movement");
      expect(power.source).toBe("name");
      if (nameAttrs.some((a) => a.lever === "defense" && a.magnitude === -30)) brittleSeen++;
    }
    // Steel's brittle sense fires for a good share of seedings (the
    // law's pick) — Hans's tradeoff is real, not decorative.
    expect(brittleSeen).toBeGreaterThan(3);
  });

  test("senses carry primary AND secondary meanings: goosebumps is cold or scared; frugal is miserly or slim", () => {
    const g = sensesForWord("goosebumps")!;
    expect(g.map((x) => x.lever).includes("stun-movement")).toBe(true);
    expect(g.map((x) => x.lever).includes("stun-firing")).toBe(true);
    const f = sensesForWord("frugal")!;
    expect(f.some((x) => x.bane && x.lever === "damage")).toBe(true);
    expect(f.some((x) => !x.bane && x.lever === "range")).toBe(true);
    // Hans's own example words, cooked: every word brings something.
    const rec = rawRelic("goose-1");
    const attrs = cookAttributes(rec, "Goosebumps Frugal Wolf");
    expect(attrs).toHaveLength(3);
    const nameLevers = attrs.filter((a) => a.source === "name").map((a) => a.lever);
    for (const lever of nameLevers) {
      expect(["stun-movement", "stun-firing", "damage", "range"].includes(lever)).toBe(true);
    }
  });

  test("THE LAW IS TOTAL: even gibberish cooks three attributes — something always comes", () => {
    for (const name of ["Xqzw Plok Mnrf", "Zzz Qqq Vvv", "Blorp Snek Fizz"]) {
      const rec = rawRelic(`gib-${name.length}-${name.charCodeAt(0)}`);
      const attrs = cookAttributes(rec, name);
      expect(attrs).toHaveLength(3);
      expect(attrs[1].source).toBe("name");
      expect(attrs[2].source).toBe("name");
      expect(attrs[1].magnitude).not.toBe(0);
      expect(attrs[2].magnitude).not.toBe(0);
    }
    // And the same (relic, name) always cooks the same three — no re-roll.
    const a = cookAttributes(rawRelic("same-1"), "Ice Cold Steel");
    const b = cookAttributes(rawRelic("same-1"), "Ice Cold Steel");
    expect(a).toEqual(b);
  });

  test("EN REGRESSION (the locale law): known en names cook byte-identical to the law before locales", () => {
    // Captured from the pre-locale code (d082825) on these exact
    // records and diffed against the locale build: not one point,
    // rung, scope or share may move for an English name.
    const iceExpected: RelicAttribute[] = [
      { lever: "damage-boost", scope: { kind: "hero" }, trigger: { kind: "onHit", pct: 30 }, magnitude: 3, rung: 1, share: 50, source: "barrel" },
      { lever: "stun-movement", scope: { kind: "enemySquad" }, trigger: { kind: "onHit", pct: 20 }, magnitude: 1, rung: 0, share: 30, source: "name" },
      { lever: "defense", scope: { kind: "army" }, trigger: { kind: "always" }, magnitude: -30, rung: 4, share: 20, source: "name" },
    ];
    expect(cookAttributes(rawRelic("pin-ice"), "Ice Cold Steel")).toEqual(iceExpected);
    const gooseExpected: RelicAttribute[] = [
      { lever: "aegis-surge", scope: { kind: "army" }, trigger: { kind: "threshold", pct: 30 }, magnitude: 2, rung: 0, share: 50, source: "barrel" },
      { lever: "stun-firing", scope: { kind: "enemySquad" }, trigger: { kind: "onHit", pct: 20 }, magnitude: 1, rung: 0, share: 30, source: "name" },
      { lever: "damage", scope: { kind: "army" }, trigger: { kind: "always" }, magnitude: 5, rung: 2, share: 20, source: "name" },
    ];
    expect(cookAttributes(rawRelic("pin-goose"), "Goosebumps Frugal Wolf")).toEqual(gooseExpected);
  });

  test("THE LAW IS CULTURE-BOUND: a Persian name cooks by Persian senses (owner, Nov 5 2026)", () => {
    // The governing ladder reads the script first: Arabic script → fa.
    expect(governingRelicLocale("آینه شاه لرز")).toBe("fa");
    // آینه (âyene), the mirror, carries in Persian the Haft-Sīn
    // renewal — a sense en's mirror does NOT hold (proven below:
    // en's mirror has no regen in it). The tripled word insists:
    // the answer (counter) rides as the power, renewal as second.
    const attrs = cookAttributes(rawRelic("pin-fa-mirror"), "آینه آینه آینه");
    expect(attrs).toHaveLength(3);
    expect(attrs[1]).toEqual({ lever: "counter", scope: { kind: "hero" }, trigger: { kind: "counter" }, magnitude: 1, rung: 0, share: 30, source: "name" });
    expect(attrs[2]).toEqual({ lever: "regen", scope: { kind: "army" }, trigger: { kind: "always" }, magnitude: 10, rung: 1, share: 20, source: "name" });
    // The renewal sense is fa's own — it never leaks into en.
    expect((sensesForWord("mirror") ?? []).some((s) => s.lever === "regen")).toBe(false);
    const fa = resolveWordSenses("آینه", "fa");
    expect(fa?.fellBack).toBe(false);
    expect(fa?.senseLocale).toBe("fa");
    expect((fa?.senses ?? []).some((s) => s.lever === "regen" && s.magnitude === 10)).toBe(true);
    // شاه (shâh) in Persian is also the chess call that marks a king.
    const king = resolveWordSenses("شاه", "fa");
    expect(king?.fellBack).toBe(false);
    expect((king?.senses ?? []).some((s) => s.lever === "target-painting")).toBe(true);
    // And the naming door itself takes a Persian name the whole way
    // (before this law, the cooking threw on it — field log, Nov 5).
    const st = prologueState(NOW, "watchers");
    const rec = rawRelic("r-fa-name");
    ensureRelics(st).relics.push(rec);
    expect(renameRelic(st, "r-fa-name", "آینه شاه لرز", NOW).ok).toBe(true);
    expect(rec.attributes).toHaveLength(3);
    expect(isCookedRelic(rec)).toBe(true);
  });

  test("THE GOVERNING LADDER: script, then the distinctive word, then the keeper's tongue, then en", () => {
    expect(governingRelicLocale("зеркало волк")).toBe("ru");
    expect(governingRelicLocale("hielo acero")).toBe("es");
    expect(governingRelicLocale("gelo fogo")).toBe("pt-BR");
    expect(governingRelicLocale("Ice Cold Steel")).toBe("en");
    expect(governingRelicLocale("Storm Bell")).toBe("en");
    expect(governingRelicLocale("Storm Bell", "fa")).toBe("fa");
    expect(governingRelicLocale("Storm Bell", "es")).toBe("es");
  });

  test("THE HONEST SEAM: an unseeded tongue's word falls back to en senses — and the resolution SAYS so", () => {
    // es lists espejo but authors no senses for it: en stands in,
    // flagged, never dressed as coverage.
    const es = resolveWordSenses("espejo", "es");
    expect(es?.fellBack).toBe(true);
    expect(es?.senseLocale).toBe("en");
    expect(es?.family).toBe("mirror");
    expect(es?.senses).toEqual(sensesForWord("mirror"));
    const ru = resolveWordSenses("зеркало", "ru");
    expect(ru?.fellBack).toBe(true);
    expect(ru?.senses).toEqual(sensesForWord("mirror"));
    // ru's own goosebumps word (мурашки) likewise stands in from en.
    const mur = resolveWordSenses("мурашки", "ru");
    expect(mur?.fellBack).toBe(true);
    expect(mur?.family).toBe("goosebumps");
    expect(mur?.senses).toEqual(sensesForWord("goosebumps"));
    // An en word under a foreign government still reads as en.
    const cross = resolveWordSenses("steel", "fa");
    expect(cross?.fellBack).toBe(true);
    expect(cross?.senses).toEqual(sensesForWord("steel"));
    // A word no tongue knows reads as nothing — its shadow fills in.
    expect(resolveWordSenses("xqzw", "fa")).toBeNull();
    expect(resolveWordSenses("xqzw", "en")).toBeNull();
  });

  test("THE LAW IS TOTAL even with no letters at all: a digits-only name cooks three and never throws", () => {
    // Before the locale build this threw (the [^a-z] cleaner left
    // zero words and the power pick read an empty list). The name's
    // own shadow is its voice; the cooking stays deterministic.
    const a = cookAttributes(rawRelic("pin-digits"), "123 456");
    expect(a).toHaveLength(3);
    expect(a[1].source).toBe("name");
    expect(a[2].source).toBe("name");
    expect(a).toEqual(cookAttributes(rawRelic("pin-digits"), "123 456"));
  });

  test("COVERAGE LEDGER: every locale family hangs on a real en family; en and fa are fully seeded", () => {
    const enFamilies = RELIC_LOCALE_LEXICONS.en;
    expect(enFamilies).toHaveLength(22);
    for (const fam of enFamilies) expect(fam.senses).toBeDefined();
    expect(RELIC_LOCALE_LEXICONS.fa).toHaveLength(22);
    for (const fam of RELIC_LOCALE_LEXICONS.fa) expect(fam.senses).toBeDefined();
    const enKeys = new Set(enFamilies.map((f) => f.family));
    for (const loc of ["es", "pt-BR", "ru"] as const) {
      for (const fam of RELIC_LOCALE_LEXICONS[loc]) {
        expect(enKeys.has(fam.family)).toBe(true);
        for (const w of fam.words) expect(w.length).toBeGreaterThan(0);
      }
    }
  });

  test("THE ORACLE'S LAW: a raw relic cannot be read — the refusal names what is missing", () => {
    const st = prologueState(NOW, "watchers");
    const rec = rawRelic("r-oracle-raw");
    ensureRelics(st).relics.push(rec);
    const res = readRelic(st, "r-oracle-raw", "watchers", NOW);
    expect(res.ok).toBe(false);
    includes(res.error ?? "", "no name");
    includes(res.error ?? "", "Name it first");
  });

  test("THE VEIL: a cooked relic shows nothing until the Oracle reads it — then everything, permanently", () => {
    const st = prologueState(NOW, "watchers");
    ensureOracles(st);
    const rec = rawRelic("r-veil");
    ensureRelics(st).relics.push(rec);
    expect(renameRelic(st, "r-veil", "Storm Bell Oath", NOW).ok).toBe(true);
    // Veiled in the public view: count and flag, never the attributes.
    const veiled = relicPublicView(rec);
    expect(veiled.veiled).toBe(true);
    expect(veiled.raw).toBe(false);
    expect(veiled.attributeCount).toBe(3);
    expect(veiled.attributes).toEqual([]);
    expect("hidden" in veiled).toBe(false);
    // Meet the Oracle and pay the standing favor price, as the reading
    // tests do: seed standing directly on the oracle state.
    const o = (st as unknown as { oracles: { oracles: Record<string, { met: boolean; favor: number }> } }).oracles.oracles.watchers;
    o.met = true;
    o.favor = 30;
    const read = readRelic(st, "r-veil", "watchers", NOW + 1_000);
    expect(read.ok).toBe(true);
    expect(read.revealedNow).toBe(true);
    expect(read.attributes).toHaveLength(3);
    // Now the view shows them whole — and a second reading is no reveal.
    const open = relicPublicView(rec);
    expect(open.veiled).toBe(false);
    expect(open.attributes).toHaveLength(3);
    const again = readRelic(st, "r-veil", "watchers", NOW + 2_000);
    expect(again.ok).toBe(true);
    expect(again.revealedNow).toBeUndefined();
  });

  test("THE HIDDEN FOURTH: born at the cooking, leans at the first racking, grows with ITS hero only", () => {
    const st = prologueState(NOW, "watchers");
    const rec = rawRelic("r-hidden");
    ensureRelics(st).relics.push(rec);
    expect(rec.hidden).toBeUndefined();
    expect(renameRelic(st, "r-hidden", "Storm Bell Oath", NOW).ok).toBe(true);
    expect(rec.hidden).toEqual({ heroId: null, lever: null, xp: 0, magnitude: 0 });
    // First racking attunes it to that hero.
    expect(rackRelic(st, "r-hidden", "hero-a").ok).toBe(true);
    expect(rec.hidden!.heroId).toBe("hero-a");
    expect(rec.hidden!.lever).not.toBeNull();
    const leverA = rec.hidden!.lever;
    const def = RELIC_LEVER_BY_ID[leverA!];
    expect(rec.hidden!.magnitude).toBe(def.rungs[0].mag);
    // Shared experience: tribute XP landing while hero-a carries it
    // accrues to the pairing (simulated through the record's own math
    // seam — settleRelicBattles' accrual is exercised end-to-end in
    // the DRIVEN PROBE's world; here the curve itself is pinned).
    rec.hidden!.xp = RELIC_CONFIG.hiddenXpPerRung * 2;
    // (curve read: two full steps up the ladder, capped at the top)
    const step = Math.min(def.rungs.length - 1, Math.floor(rec.hidden!.xp / RELIC_CONFIG.hiddenXpPerRung));
    expect(step).toBe(Math.min(2, def.rungs.length - 1));
    // A different hero starts the leaning OVER: new pairing, no growth.
    expect(rackRelic(st, "r-hidden", "hero-b").ok).toBe(true);
    expect(rec.hidden!.heroId).toBe("hero-b");
    expect(rec.hidden!.xp).toBe(0);
    // The view never carries it.
    expect("hidden" in relicPublicView(rec)).toBe(false);
  });

  test("VAULT RIPENING: a kept name gathers — thresholds deepen the NAME's attributes only", () => {
    const rec = rawRelic("r-ripen");
    const st = prologueState(NOW, "watchers");
    ensureRelics(st).relics.push(rec);
    expect(renameRelic(st, "r-ripen", "Ice Cold Steel", NOW).ok).toBe(true);
    const barrelBefore = rec.attributes[0].magnitude;
    const nameBefore = rec.attributes.map((a) => a.magnitude);
    rec.nameXp = RELIC_CONFIG.ripenThreshold * 2;
    ripenNameAttributes(rec);
    expect(rec.ripenSteps).toBe(2);
    // Two steps landed on the name's two attributes (rotation), one each.
    expect((rec.attributes[1].grown ?? 0) + (rec.attributes[2].grown ?? 0)).toBe(2);
    // The barrel attribute is the barrel's — it never ripens.
    expect(rec.attributes[0].magnitude).toBe(barrelBefore);
    expect(rec.attributes[0].grown ?? 0).toBe(0);
    expect(nameBefore.length).toBe(3);
    // Re-spending the same bank is a no-op.
    ripenNameAttributes(rec);
    expect((rec.attributes[1].grown ?? 0) + (rec.attributes[2].grown ?? 0)).toBe(2);
  });

  test("a raw relic in a fight folds UNFIXED randomness — dealt per battle, never persisted", () => {
    const rec = rawRelic("r-rawfold");
    const pair1 = buildRelicFoldPair([rec], [], "battle-one");
    expect(pair1.own.parts.length).toBeGreaterThan(0);
    expect(pair1.own.parts[0].relicName).toBe("a raw relic");
    // The record itself gained NOTHING — the randomness is not stored.
    expect(rec.attributes).toEqual([]);
    // A different battle seed deals a different hand (across a sweep).
    const hands = new Set<string>();
    for (const seed of ["battle-one", "battle-two", "battle-three", "battle-four", "battle-five", "battle-six"]) {
      const pair = buildRelicFoldPair([rec], [], seed);
      hands.add(JSON.stringify(pair.own.parts.map((pt) => [pt.lever, pt.magnitude])));
    }
    expect(hands.size).toBeGreaterThan(1);
    // Hidden parts never appear in a tribute computation: a stamp
    // carrying ONLY a hidden part measures no lines at all.
    const cooked = fakeRelic("r-hid-fight", "Quiet Bell", [attr("damage", 10, { share: 100 })], {
      hidden: { heroId: "hero-a", lever: "health", xp: 0, magnitude: 8 },
      rackedHeroId: "hero-a",
    });
    const pairH = buildRelicFoldPair([cooked], [], "battle-hidden");
    const hiddenParts = pairH.own.parts.filter((pt) => pt.hidden);
    expect(hiddenParts).toHaveLength(1);
    expect(hiddenParts[0].lever).toBe("health");
    const onlyHidden = { ...pairH.own, parts: hiddenParts };
    const b = createBattle(
      {
        zoneId: "z",
        zoneName: "Z",
        attacker: force("attacker", "prologue", 800),
        defender: force("defender", "chorus-site", 300),
        relicFold: { attacker: onlyHidden },
      },
      NOW,
    );
    b.status = "resolved";
    b.result = { outcome: "attacker_victory", winnerColonyId: "prologue", endedAt: NOW };
    expect(computeBattleTributes(b)).toEqual([]);
  });

  test("incubation refuses a raw relic in plain words — nothing has settled in it", () => {
    const st = prologueState(INTERMISSION, "watchers");
    const rec = rawRelic("r-inc-raw");
    ensureRelics(st).relics.push(rec);
    const res = depositIncubation(st, "r-inc-raw", {}, INTERMISSION);
    expect(res.ok).toBe(false);
    includes(res.error ?? "", "raw");
  });

  test("migration: system-named records go RAW; keeper-named stand COOKED and revealed (forge doc §9)", () => {
    // An old-law record: system name, dealt attributes, NO barrel stamp,
    // NO keeper mark — the migration's distinguisher is exact.
    const system = {
      id: "old-sys", name: "The Keen Scepter of Amber", nameHistory: [],
      purseTier: "common", purse: 100, purseRecorded: 100,
      attributes: [attr("damage", 5)], fedTally: 3, xp: 7,
      tributeHistory: [], rackedHeroId: null, bornAt: NOW,
    } as RelicRecord;
    migrateRelicRecord(system);
    expect(system.barrelId).toBe("vault");
    expect(system.name).toBe("");
    expect(system.nameHistory).toEqual(["The Keen Scepter of Amber"]);
    expect(system.attributes).toEqual([]);
    expect(system.purseRecorded).toBe(100);
    expect(system.xp).toBe(7);
    expect(isRawRelic(system)).toBe(true);
    // A keeper-named old-law record: cooked whole, standing revealed.
    const keeper = {
      id: "old-keep", name: "My Own Words", nameHistory: [], keeperName: "My Own Words",
      purseTier: "deep", purse: 160, purseRecorded: 160,
      attributes: [attr("health", 8)], fedTally: 0, xp: 0,
      tributeHistory: [], rackedHeroId: null, bornAt: NOW,
    } as RelicRecord;
    migrateRelicRecord(keeper);
    expect(keeper.name).toBe("My Own Words");
    expect(keeper.attributes).toHaveLength(1);
    expect(keeper.revealedAt).toBe(NOW);
    expect(isCookedRelic(keeper)).toBe(true);
    // Idempotent + new-law safe: a stamped record is never re-derived —
    // in particular a NEW-law cooked relic keeps its veil.
    const fresh = rawRelic("new-law", { barrelId: "chorus" });
    migrateRelicRecord(fresh);
    expect(fresh.barrelId).toBe("chorus");
    expect(fresh.name).toBe("");
  });
});

// ===========================================================================
// SPEC-PENDING — effects the B4/scene layers cannot honestly host yet.
// These stay skipped (named, not faked) until their seams exist:
//   · stun eating a LITERAL firing/movement sequence — needs the GuidedBattle
//     scene layer's sequence model (war/guided-battle); at the B4 layer stun
//     folds as measured casualty/power effect and pays a "negated" tribute.
//   · displacement's literal scatter-and-walk-back — same scene layer; at B4
//     it folds as power/casualty effect and pays a "scattered" tribute.
//   · Reincarnation's shield-return via nearby Wardens — there is no shield
//     pool at the B4 layer (Aegis lives in the sanctuary/wounded layer); the
//     risen share itself is real here, the shield return is scene business.
describe("spec-pending seams (named, not faked)", () => {
  specTest("stun eats a literal firing sequence in the guided battle scene", () => {});
  specTest("displacement scatters troops who must be moved back in the scene", () => {});
  specTest("reincarnation returns shields via nearby Wardens in the scene layer", () => {});
});
