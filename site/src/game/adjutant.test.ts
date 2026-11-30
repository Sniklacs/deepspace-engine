// adjutant.test.ts — THE ADJUTANT (owner directive, Nov 1 2026): the one
// hero who arrives by POSTING, not by earning. The pins that matter:
//  - he stands OUTSIDE the earnable catalog and the deed catalog, so no
//    catalog-size law, deed family, threshold, or claim can ever count
//    him (the earn system governs every hero after him, untouched);
//  - his stat line is the house pool, spent the adjutant's way (presence
//    first, power last);
//  - the founding grant is shaped exactly like an earned grant (roster
//    unit + ledger record + chronicle receipt) but stamped as a posting,
//    and it is idempotent;
//  - he is a REAL roster hero from that moment: the escort pool sees
//    him, the appointment verb takes him, and the Hall roster seats him.
import { describe, expect, test } from "bun:test";
import {
  ADJUTANT_COMMS_SOURCE,
  ADJUTANT_DEF,
  ADJUTANT_FIELD,
  ADJUTANT_ID,
  ADJUTANT_POSTING,
  isAdjutantId,
} from "./adjutant";
import { earnedHero, grantAdjutantPosting } from "./hero-earn";
import { assignFieldHero, assignedEscortId, escortCandidates } from "./escort";
import { buildHeroRoster } from "./heroes-hall";
import { heroPortraitSrc } from "./hero-art";
import { DEED_BY_ID, HEROES_CONFIG, HERO_BY_ID, HERO_DEFS } from "./heroes-data";
import { commsFor, COMMS_EVENT_KINDS } from "./war/battle-comms";
import { newGame } from "./engine";

const NOW = Date.UTC(2026, 10, 1, 12, 0, 0); // Sun Nov 1 2026

describe("the adjutant's record", () => {
  test("he is not in the earnable catalog, and his posting is not a deed", () => {
    expect(HERO_DEFS.some((d) => d.id === ADJUTANT_ID)).toBe(false);
    expect(HERO_BY_ID[ADJUTANT_ID]).toBeUndefined();
    expect(DEED_BY_ID[ADJUTANT_POSTING]).toBeUndefined();
    expect(isAdjutantId(ADJUTANT_ID)).toBe(true);
    expect(isAdjutantId("vesper-syllabus")).toBe(false);
  });

  test("his stat pencil spends the house pool the adjutant's way", () => {
    const a = ADJUTANT_DEF.baseAttributes;
    const total = a.power + a.guard + a.craft + a.presence;
    expect(total).toBe(HEROES_CONFIG.baseAttributePoints);
    expect(a.presence).toBeGreaterThan(a.craft);
    expect(a.craft).toBeGreaterThan(a.guard);
    expect(a.guard).toBeGreaterThan(a.power);
    expect(ADJUTANT_DEF.role).toBe("support");
  });

  test("his face resolves at the standard portrait path", () => {
    expect(heroPortraitSrc(ADJUTANT_ID)).toBe("/art/heroes/hero-adjutant-vaskar.webp");
  });

  test("his comms kind speaks with his name", () => {
    expect(COMMS_EVENT_KINDS).toContain("adjutant");
    const spec = commsFor("adjutant", "eyes up, Commander");
    expect(spec.source).toBe(ADJUTANT_COMMS_SOURCE);
    expect(spec.message).toBe("eyes up, Commander");
    expect(spec.critical).toBe(false);
  });
});

describe("the founding posting", () => {
  test("founding posts him once — unit, ledger, receipt — and never twice", () => {
    const state = newGame("Test Colony", "draconians", NOW);
    expect(earnedHero(state, ADJUTANT_ID)).toBeNull();
    expect(grantAdjutantPosting(state, NOW)).toBe(true);
    const unit = earnedHero(state, ADJUTANT_ID);
    expect(unit).toBeDefined();
    expect(unit!.earnedBy).toBe(ADJUTANT_POSTING);
    const record = (state.heroDeeds ?? []).find((r) => r.heroId === ADJUTANT_ID);
    expect(record?.deedId).toBe(ADJUTANT_POSTING);
    expect(record?.grant).toBe(true);
    expect(state.log.some((l) => l.includes("reports for duty"))).toBe(true);
    // Idempotent: a second posting writes nothing.
    const logLen = state.log.length;
    expect(grantAdjutantPosting(state, NOW + 1)).toBe(false);
    expect((state.earnedHeroes ?? []).filter((h) => h.id === ADJUTANT_ID)).toHaveLength(1);
    expect(state.log.length).toBe(logLen);
  });

  test("he cannot be appointed before he is posted — and can after", () => {
    const state = newGame("Test Colony", "draconians", NOW);
    expect(assignFieldHero(state, ADJUTANT_FIELD, ADJUTANT_ID).ok).toBe(false);
    grantAdjutantPosting(state, NOW);
    expect(escortCandidates(state).some((c) => c.id === ADJUTANT_ID)).toBe(true);
    const res = assignFieldHero(state, ADJUTANT_FIELD, ADJUTANT_ID);
    expect(res.ok).toBe(true);
    expect(assignedEscortId(state, ADJUTANT_FIELD)).toBe(ADJUTANT_ID);
  });

  test("the Hall roster seats him beside the earned", () => {
    const state = newGame("Test Colony", "draconians", NOW);
    grantAdjutantPosting(state, NOW);
    const roster = buildHeroRoster(state.earnedHeroes ?? []);
    const seat = roster.find((r) => r.def.id === ADJUTANT_ID);
    expect(seat).toBeDefined();
    expect(seat!.earned).toBe(true);
    expect(seat!.unit).not.toBeNull();
  });
});

// ============================================================================
// PER-RACE POSTINGS (owner ruling, Nov 12 2026, corrected the same
// day): every founding race posts its OWN adjutant — and the posting
// follows the colony's race for EXISTING saves too. No grandfathering:
// a legacy universal grant (Vaskar everywhere) is corrected on ensure.
// ============================================================================
import { ADJUTANTS_BY_RACE, ADJUTANT_DEFS, adjutantForRace, playerAdjutant } from "./adjutant";
import { ensureHeroEarn } from "./hero-earn";
import { newHeroUnit } from "./hero-xp";
import { RACES } from "./races";

describe("the per-race roster", () => {
  test("six postings, one per founding race, all outside the catalog", () => {
    expect(ADJUTANT_DEFS).toHaveLength(6);
    for (const race of RACES) {
      const rec = ADJUTANTS_BY_RACE[race.id];
      expect(rec.def.race).toBe(race.id);
      expect(HERO_DEFS.some((d) => d.id === rec.def.id)).toBe(false);
      expect(DEED_BY_ID[rec.def.signatureDeed]).toBeUndefined();
      const a = rec.def.baseAttributes;
      expect(a.power + a.guard + a.craft + a.presence).toBe(HEROES_CONFIG.baseAttributePoints);
      expect(heroPortraitSrc(rec.def.id)).toBe(`/art/heroes/hero-${rec.def.id}.webp`);
      expect(isAdjutantId(rec.def.id)).toBe(true);
    }
    expect(adjutantForRace("draconians").def.id).toBe(ADJUTANT_ID);
    expect(adjutantForRace(null).def.id).toBe(ADJUTANT_ID);
  });

  test("founding posts the colony's OWN race adjutant — unit, ledger, receipt", () => {
    for (const race of RACES) {
      const state = newGame("Test Colony", race.id, NOW);
      expect(grantAdjutantPosting(state, NOW)).toBe(true);
      const rec = ADJUTANTS_BY_RACE[race.id];
      const unit = earnedHero(state, rec.def.id);
      expect(unit).not.toBeNull();
      expect(unit!.earnedBy).toBe(ADJUTANT_POSTING);
      expect(unit!.race).toBe(race.id);
      const record = (state.heroDeeds ?? []).find((r) => r.heroId === rec.def.id);
      expect(record?.grant).toBe(true);
      expect(state.log.some((l) => l.includes(rec.def.name) && l.includes("reports for duty"))).toBe(true);
      // Idempotent per colony: exactly one adjutant, ever.
      expect(grantAdjutantPosting(state, NOW + 1)).toBe(false);
      expect((state.earnedHeroes ?? []).filter((h) => isAdjutantId(h.id))).toHaveLength(1);
    }
  });

  test("a legacy grant is CORRECTED: Vaskar on a Grays colony is recalled, Tessik posted", () => {
    const state = newGame("Legacy Colony", "grays", NOW);
    ensureHeroEarn(state);
    // Seed the pre-ruling grant exactly as the old build wrote it —
    // Vaskar's unit, his ledger record, and him holding the Helm.
    const unit = newHeroUnit(ADJUTANT_DEF, ADJUTANT_POSTING, NOW);
    state.earnedHeroes!.push(unit);
    state.heroDeeds!.push({ deedId: ADJUTANT_POSTING, heroId: ADJUTANT_ID, grant: true, at: NOW, evidence: "founding" });
    expect(assignFieldHero(state, ADJUTANT_FIELD, ADJUTANT_ID).ok).toBe(true);
    // The ensure corrects the posting to the colony's own race.
    expect(grantAdjutantPosting(state, NOW + 1)).toBe(true);
    const tessik = ADJUTANTS_BY_RACE.grays.def;
    expect(earnedHero(state, ADJUTANT_ID)).toBeNull(); // recalled — unit removed
    const posted = earnedHero(state, tessik.id);
    expect(posted).not.toBeNull();
    expect(posted!.earnedBy).toBe(ADJUTANT_POSTING);
    // His Helm post transfers to the incoming adjutant.
    expect(assignedEscortId(state, ADJUTANT_FIELD)).toBe(tessik.id);
    // The ledger keeps the old record (history) AND writes the correction.
    expect(state.heroDeeds!.some((r) => r.heroId === ADJUTANT_ID && r.evidence === "founding")).toBe(true);
    expect(state.heroDeeds!.some((r) => r.heroId === tessik.id && r.evidence === "posting corrected")).toBe(true);
    // The chronicle names the correction.
    expect(state.log.some((l) => l.includes("Posting corrected") && l.includes(tessik.name))).toBe(true);
    // The face of the colony is the Grays adjutant now.
    expect(playerAdjutant(state).def.id).toBe(tessik.id);
    // Settled: a second ensure stands pat, exactly one adjutant held.
    expect(grantAdjutantPosting(state, NOW + 2)).toBe(false);
    expect((state.earnedHeroes ?? []).filter((h) => isAdjutantId(h.id))).toHaveLength(1);
  });

  test("the player's adjutant resolves by the colony's race — a foreign unit never fronts", () => {
    const grays = newGame("G", "grays", NOW);
    expect(playerAdjutant(grays).def.id).toBe(ADJUTANTS_BY_RACE.grays.def.id);
    // Even with Vaskar's unit still sitting on the roster (the moment
    // before the load-time correction lands), the face is Tessik.
    ensureHeroEarn(grays);
    grays.earnedHeroes!.push(newHeroUnit(ADJUTANT_DEF, ADJUTANT_POSTING, NOW));
    expect(playerAdjutant(grays).def.id).toBe(ADJUTANTS_BY_RACE.grays.def.id);
    grantAdjutantPosting(grays, NOW);
    expect(playerAdjutant(grays).def.name).toBe(ADJUTANTS_BY_RACE.grays.def.name);
    expect(playerAdjutant(null).def.id).toBe(ADJUTANT_ID);
  });

  test("the comms speaker routes the player's adjutant name", () => {
    const named = commsFor("adjutant", "eyes up, Commander", "Tessik");
    expect(named.source).toBe("TESSIK — ADJUTANT");
    const plain = commsFor("adjutant", "eyes up, Commander");
    expect(plain.source).toBe(ADJUTANT_COMMS_SOURCE);
  });

  test("each race's adjutant can be appointed to the Helm after posting", () => {
    for (const race of RACES) {
      const state = newGame("Test Colony", race.id, NOW);
      grantAdjutantPosting(state, NOW);
      const rec = ADJUTANTS_BY_RACE[race.id];
      expect(escortCandidates(state).some((c) => c.id === rec.def.id)).toBe(true);
      expect(assignFieldHero(state, ADJUTANT_FIELD, rec.def.id).ok).toBe(true);
      expect(assignedEscortId(state, ADJUTANT_FIELD)).toBe(rec.def.id);
    }
  });
});
