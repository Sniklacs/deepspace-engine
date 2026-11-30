// Tests for the Daily Rite (site/src/game/oracle-rite.ts,
// design/oracle-gifts-daily.md): the Daily Word spoken at the UTC day
// turn — if-then patterns first, free spirit after; delivered by mail;
// blessings with real effect hooks; the Unbound hear every grandmother.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  RITE_BLESSINGS,
  RITE_BLESSING_BY_ID,
  RITE_TUNING,
  activeRiteBlessingKinds,
  ensureOracleRite,
  reconcileOracleRite,
  riteCombatEffects,
  riteDropMult,
  riteSignals,
  riteTrainingMult,
  riteYieldMult,
  todaysRite,
} from "./oracle-rite";
import { freshOracles, type OracleId } from "./oracles";
import { utcDayKey } from "./monetization";
import type { GameState } from "./types";

const HERE = dirname(fileURLToPath(import.meta.url));
const DAY = 24 * 60 * 60 * 1000;
// A fixed morning: 2026-10-31 08:00 UTC.
const T0 = Date.UTC(2026, 9, 31, 8, 0, 0);

function mockState(over: Record<string, unknown> = {}): GameState {
  return {
    race: "draconians",
    gameId: "game-rite-1",
    playerName: "Rite Tester",
    devotion: 0,
    resources: { supplies: 100, embers: 10 },
    battles: [],
    expeditions: [],
    mailbox: [],
    oracles: freshOracles(),
    ...over,
  } as unknown as GameState;
}

describe("the blessings catalog mirrors the design book", () => {
  test("ids, names and kinds match design/oracle-blessings.json 1:1", () => {
    const book = JSON.parse(readFileSync(join(HERE, "../../../design/oracle-blessings.json"), "utf-8")) as {
      blessings: { id: string; name: string; kind: string }[];
    };
    expect(RITE_BLESSINGS.length).toBe(book.blessings.length);
    for (const b of book.blessings) {
      const mine = RITE_BLESSING_BY_ID[b.id];
      expect(mine).toBeDefined();
      expect(mine.name).toBe(b.name);
      expect(mine.kind).toBe(b.kind);
    }
  });
});

describe("the day turn speaks the word (§3)", () => {
  test("first reconcile of a day speaks; same day is silent; next day speaks again", () => {
    const st = mockState();
    const r1 = reconcileOracleRite(st, T0);
    expect(r1.spoke).toBe(true);
    expect(r1.words.length).toBe(1);
    expect(r1.words[0].oracleId).toBe("draconians" as OracleId);
    const r2 = reconcileOracleRite(st, T0 + 60_000);
    expect(r2.spoke).toBe(false);
    const r3 = reconcileOracleRite(st, T0 + DAY);
    expect(r3.spoke).toBe(true);
    expect(utcDayKey(T0 + DAY)).not.toBe(utcDayKey(T0));
  });

  test("the word arrives by mailbox, from her, as an announcement", () => {
    const st = mockState();
    reconcileOracleRite(st, T0);
    const mail = (st as unknown as { mailbox: { fromName: string; subject: string; category: string }[] }).mailbox;
    expect(mail.length).toBe(1);
    expect(mail[0].subject).toContain("The Daily Word");
    expect(mail[0].fromName).toBe("Cinder"); // the Draconian Oracle
    expect(mail[0].category).toBe("announcement");
  });

  test("an un-founded colony (no race) hears nothing", () => {
    const st = mockState({ race: null });
    const r = reconcileOracleRite(st, T0);
    expect(r.spoke).toBe(false);
    expect((st as unknown as { mailbox: unknown[] }).mailbox.length).toBe(0);
  });

  test("deterministic: the same morning speaks the same word twice", () => {
    const a = mockState();
    const b = mockState();
    const wa = reconcileOracleRite(a, T0).words;
    const wb = reconcileOracleRite(b, T0).words;
    expect(wa).toEqual(wb);
  });

  test("the rite never writes favor (earn-only stands)", () => {
    const st = mockState();
    reconcileOracleRite(st, T0);
    const orc = (st as unknown as { oracles: ReturnType<typeof freshOracles> }).oracles;
    for (const id of Object.keys(orc.oracles) as OracleId[]) {
      expect(orc.oracles[id].favor).toBe(0);
      expect(orc.oracles[id].lifetimeFavor).toBe(0);
    }
  });

  test("every word names the hot site in her briefing (§4)", () => {
    const st = mockState();
    const r = reconcileOracleRite(st, T0);
    const rite = todaysRite(st, T0);
    expect(rite?.hotSiteZoneId).toBeDefined();
    expect(r.words[0].intel.join(" ")).toContain("Run ");
    expect(r.words[0].intel.join(" ")).toContain("today");
  });
});

describe("the if-then table (§2)", () => {
  test("war on the wind → Grandmother's Shield", () => {
    const st = mockState({
      battles: [{ id: "b1", status: "active", result: null }],
    });
    const r = reconcileOracleRite(st, T0);
    expect(r.words[0].blessingId).toBe("grandmothers-shield");
    expect(r.words[0].intel.join(" ")).toContain("War is on the wind");
  });

  test("her people raiding hard → Chorus Spoils", () => {
    const runs = [0, 1, 2].map((i) => ({ status: "complete", completedAt: T0 - i * 60_000, zoneId: "outer-ruins" }));
    const st = mockState({ expeditions: runs });
    const r = reconcileOracleRite(st, T0);
    expect(r.words[0].blessingId).toBe("chorus-spoils");
  });

  test("signals read real state: quiet planet, no patterns", () => {
    const st = mockState();
    const sig = riteSignals(st, T0);
    expect(sig.warActive).toBe(false);
    expect(sig.recentBattles).toBe(0);
    expect(sig.recentRuns).toBe(0);
  });
});

describe("blessing effects are real hooks", () => {
  function withBlessing(blessingId: string, hotSiteZoneId?: string): GameState {
    const st = mockState();
    (st as unknown as { oracleRite: unknown }).oracleRite = {
      dayKey: utcDayKey(T0),
      words: [{ oracleId: "draconians", mood: "smiling", line: "…", blessingId, intel: [] }],
      hotSiteZoneId,
      generatedAt: T0,
    };
    return st;
  }

  test("Bountiful Harvest raises yields; yesterday's word does not linger", () => {
    const st = withBlessing("bountiful-harvest");
    expect(riteYieldMult(st, T0, "outer-ruins")).toBe(RITE_TUNING.harvestYieldMult);
    expect(riteYieldMult(st, T0 + DAY, "outer-ruins")).toBe(1);
    expect(activeRiteBlessingKinds(st, T0 + DAY).size).toBe(0);
  });

  test("Chorus Spoils and the hot site raise drop chances on the named ground", () => {
    const st = withBlessing("chorus-spoils", "collider-ruins");
    expect(riteDropMult(st, T0, "collider-ruins")).toBe(RITE_TUNING.raidDropMult * RITE_TUNING.hotSiteDropMult);
    expect(riteDropMult(st, T0, "outer-ruins")).toBe(RITE_TUNING.raidDropMult);
    const hot = withBlessing("bountiful-harvest", "collider-ruins");
    expect(riteDropMult(hot, T0, "collider-ruins")).toBe(RITE_TUNING.hotSiteDropMult);
  });

  test("Swift Muster shortens muster time; Shield/Wrath/Softened bend combat", () => {
    expect(riteTrainingMult(withBlessing("swift-muster"), T0)).toBe(RITE_TUNING.trainingTimeMult);
    expect(riteTrainingMult(withBlessing("bountiful-harvest"), T0)).toBe(1);
    expect(riteCombatEffects(withBlessing("grandmothers-shield"), T0).protectionBonus).toBe(RITE_TUNING.shieldProtectionBonus);
    expect(riteCombatEffects(withBlessing("grandmothers-wrath"), T0).combatMult).toBe(RITE_TUNING.wrathCombatMult);
    expect(riteCombatEffects(withBlessing("softened-chorus"), T0).wildcardMult).toBe(RITE_TUNING.softenedWildcardMult);
    expect(riteCombatEffects(withBlessing("swift-muster"), T0)).toEqual({ protectionBonus: 0, combatMult: 1, wildcardMult: 1 });
  });

  test("Alliance Laurels donate their materials with the word (§6)", () => {
    const st = mockState({
      alliances: {
        a1: { name: "The Ashen Pact", members: [{ colonyId: "game-rite-1", colonyName: "Rite Tester", role: "member", joinedAt: 1 }] },
      },
    });
    // Force the laurel branch deterministically: the laurel gate is
    // seed % 3 === 0; scan forward days until her free spirit lands on
    // the alliance's day (the branch order guarantees laurels then).
    let granted = false;
    for (let d = 0; d < 12 && !granted; d++) {
      const before = (st as unknown as { resources: { supplies: number } }).resources.supplies;
      const r = reconcileOracleRite(st, T0 + d * DAY);
      const after = (st as unknown as { resources: { supplies: number } }).resources.supplies;
      if (r.words[0]?.blessingId === "alliance-laurels") {
        expect(after - before).toBe(RITE_TUNING.laurelsSupplies);
        expect(r.words[0].mood).toBe("smug");
        expect(r.words[0].intel.join(" ")).toContain("The Ashen Pact");
        granted = true;
      }
    }
    expect(granted).toBe(true);
  });
});

describe("the Unbound hear every grandmother (§5)", () => {
  test("an ascended colony receives six words, one per race Oracle", () => {
    const st = mockState({ ascension: { elevated: true, claimedByDawn: true } });
    const r = reconcileOracleRite(st, T0);
    expect(r.words.length).toBe(6);
    const ids = new Set(r.words.map((w) => w.oracleId));
    expect(ids.size).toBe(6);
    expect(ids.has("unbound" as OracleId)).toBe(false); // Dawn unmet — silent
  });

  test("once Dawn is met, the ascended hear seven", () => {
    const orc = freshOracles();
    orc.oracles.unbound.met = true;
    const st = mockState({ ascension: { elevated: true, claimedByDawn: true }, oracles: orc });
    const r = reconcileOracleRite(st, T0);
    expect(r.words.length).toBe(7);
  });
});

describe("ensure is additive", () => {
  test("old saves gain the rite block without losing anything", () => {
    const st = mockState();
    delete (st as unknown as { oracleRite?: unknown }).oracleRite;
    ensureOracleRite(st);
    const rite = (st as unknown as { oracleRite: { dayKey: string; words: unknown[] } }).oracleRite;
    expect(rite.dayKey).toBe("");
    expect(rite.words).toEqual([]);
    expect(todaysRite(st, T0)).toBeNull();
  });
});

describe("the advance-loop wiring (source pins — the dead-path lesson)", () => {
  // oracles.ts documented trickleDevotionFavor as "called from the
  // engine advance loop" while nothing called it — the Devotion soil
  // was dead in production until this build. These pins keep the rite,
  // the trickle, and the introduction gate wired where they belong.
  const engine = readFileSync(join(HERE, "engine.ts"), "utf-8");
  const api = readFileSync(join(HERE, "api.ts"), "utf-8");

  test("advance() speaks the Daily Word and trickles Devotion favor", () => {
    expect(engine.includes("reconcileOracleRite(state, now)")).toBe(true);
    expect(engine.includes("trickleDevotionFavor(state)")).toBe(true);
    expect(engine.includes("ensureOracleRite(state)")).toBe(true);
    expect(engine.includes("ensureAscension(state)")).toBe(true);
  });

  test("raid touchdown works the introduction gate", () => {
    expect(engine.includes("noteCrossServerLanding(state, raid.targetServerId, now)")).toBe(true);
  });

  test("Swift Muster reads today's word at the muster door; the Elevation has its server fn", () => {
    expect(api.includes("riteTrainingMult(st, Date.now())")).toBe(true);
    expect(api.includes("oracleElevateFn")).toBe(true);
    expect(api.includes("performElevation(st, now)")).toBe(true);
  });

  test("blessing effects ride the expedition resolution seams", () => {
    expect(engine.includes("riteYieldMult(state, now, e.zoneId)")).toBe(true);
    expect(engine.includes("riteDropMult(state, now, e.zoneId)")).toBe(true);
    expect(engine.includes("riteCombatEffects(state, now)")).toBe(true);
  });
});
