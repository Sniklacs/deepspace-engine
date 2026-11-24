// THE LANDING RECORD — Command Overview (Nov 23 2026).
//
// The owner stood in his own colony and could not see what a returned
// team had brought home: resolveExpedition paid the yields into the
// resource stores, wrote one Chronicle line, and DELETED the run's
// record — the team vanished from every board without a trace of its
// haul. The fix pinned here: the resolver keeps a structured landing
// record (types.ExpeditionLanding) at the run's single resolution
// point, carrying the SAME numbers it credited — and every homecoming
// path (full reckoning, lost-ground, settle-isolation catch) writes
// exactly one.
//
// Run: bun test site/src/game/expedition-landings.test.ts
import { describe, expect, test } from "bun:test";
import { advance, launchExpedition, newGame, resolveExpedition, EXPEDITION_LANDINGS_CAP } from "./engine";
import { getZone } from "./zones";
import { publicState } from "./api";
import { expeditionAttritionSentence } from "./expedition-attrition";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;

function stocked(): GameState {
  const s = newGame("Landing Test", "watchers", NOW);
  s.resources.supplies = 100_000;
  s.resources.embers = 100_000;
  s.resources.gas = 100_000;
  s.resources.battery = 100_000;
  s.resources.skmech = 100_000;
  s.resources.hazmat = 1_000;
  s.resources.shots = 1_000;
  s.resources.alloys = 1_000;
  s.resources.medkit = 1;
  s.resources.mechkit = 1;
  s.resources.armorkit = 1;
  s.scientists = 50;
  return s;
}

function launched(): { s: GameState; id: string; dueAt: number } {
  const s = stocked();
  const res = launchExpedition(s, "observatories", 2, NOW);
  if (!res.ok) throw new Error("launch refused: " + res.error);
  const e = s.expeditions[s.expeditions.length - 1];
  return { s, id: e.id, dueAt: e.startedAt + e.durationMs + 1_000 };
}

describe("the landing record", () => {
  test("a resolved run leaves ONE landing whose yields are the numbers it credited", () => {
    const { s, id } = launched();
    // The resolver also fires one-time DEED grants (first_clean,
    // deep_clean, five_expeditions) into the same codices store —
    // separate Chronicle lines, correctly NOT part of the run's haul.
    // Pre-complete them so the state delta below is the run's credit
    // alone, field for field.
    s.deedsCompleted.push("first_clean", "deep_clean", "five_expeditions");
    const e = s.expeditions.find((x) => x.id === id)!;
    const before = {
      embers: s.resources.embers,
      warplate: s.resources.warplate,
      plasma: s.resources.plasma,
      chipsets: s.resources.chipsets,
      codices: s.codices,
      scientists: s.scientists,
      mats: { ...s.resources.mats },
    };
    resolveExpedition(s, e, NOW + 60_000);

    const landings = s.expeditionLandings ?? [];
    expect(landings.length).toBe(1);
    const l = landings[0];
    expect(l.id).toBe(id);
    expect(l.label).toBe(e.label);
    expect(l.zoneName).toBe(getZone("observatories")!.name);
    expect(l.outcome).not.toBe("lost-ground");
    // Field-for-field: the record IS the credit, not a re-derivation.
    expect(l.embers).toBe(s.resources.embers - before.embers);
    expect(l.embers).toBeGreaterThan(0);
    expect(l.warplate).toBe(s.resources.warplate - before.warplate);
    expect(l.plasma).toBe(s.resources.plasma - before.plasma);
    expect(l.chipset).toBe(s.resources.chipsets - before.chipsets === 1);
    expect(l.codices).toBe(s.codices - before.codices);
    expect(l.sciLost).toBe(before.scientists - s.scientists);
    if (l.materialRace) {
      expect(s.resources.mats[l.materialRace] - before.mats[l.materialRace]).toBe(1);
    }
    // The run's own record is consumed, as always.
    expect(s.expeditions.find((x) => x.id === id)).toBeUndefined();
  });

  test("a lost-ground homecoming lands on the record with zero yields — exactly once", () => {
    const { s, id, dueAt } = launched();
    const e = s.expeditions.find((x) => x.id === id)!;
    e.zoneId = "risen-ground-no-longer-on-any-map";
    delete (e as { zoneDef?: unknown }).zoneDef;

    const out = advance(JSON.parse(JSON.stringify(s)) as GameState, dueAt);
    const landings = out.expeditionLandings ?? [];
    expect(landings.length).toBe(1);
    const l = landings[0];
    expect(l.id).toBe(id);
    expect(l.outcome).toBe("lost-ground");
    expect(l.embers).toBe(0);
    expect(l.relicDust).toBe(0);
    expect(l.warplate).toBe(0);
    expect(l.sciLost).toBe(0);

    // A second read adds no second landing (exactly-once).
    const again = advance(out, dueAt + 60_000);
    expect((again.expeditionLandings ?? []).length).toBe(1);
  });

  test("the record caps at the newest EXPEDITION_LANDINGS_CAP landings", () => {
    const s = stocked();
    const total = EXPEDITION_LANDINGS_CAP + 2;
    for (let i = 0; i < total; i++) {
      s.expeditions.push({
        id: `exp-cap-${i}`,
        zoneId: "observatories",
        label: `Run ${i}`,
        assignedScientists: 1,
        suppliesCost: 0,
        startedAt: NOW - 10_000,
        durationMs: 1_000,
        status: "out",
      });
    }
    const out = advance(s, NOW + 60_000);
    const landings = out.expeditionLandings ?? [];
    expect(landings.length).toBe(EXPEDITION_LANDINGS_CAP);
    // The oldest two fell off; the newest stands last.
    expect(landings[0].id).toBe("exp-cap-2");
    expect(landings[landings.length - 1].id).toBe(`exp-cap-${total - 1}`);
    expect(out.expeditions.length).toBe(0);
  });

  test("the landing carries the run's shape — target and force sent (Commit Supplies, Nov 24 2026)", () => {
    const { s, id } = launched();
    const e = s.expeditions.find((x) => x.id === id)!;
    resolveExpedition(s, e, NOW + 60_000);
    const l = (s.expeditionLandings ?? [])[0];
    // resolveExpedition consumed the run's own record; the landing
    // is the only place its shape survives — the overview's Commit
    // Supplies button and the attrition percentage read these.
    expect(l.zoneId).toBe("observatories");
    expect(l.scientists).toBe(2);
  });

  test("the report he receives: ONE expedition mail per landing, carrying the same attrition", () => {
    const { s, id, dueAt } = launched();
    const out = advance(JSON.parse(JSON.stringify(s)) as GameState, dueAt);
    const l = (out.expeditionLandings ?? [])[0];
    expect(l.id).toBe(id);
    const mails = (out.mailbox ?? []).filter((m) => m.category === "expedition");
    expect(mails.length).toBe(1);
    expect(mails[0].subject.includes(l.label)).toBe(true);
    // The mail's attrition IS the record's reckoning — same helper,
    // same numbers; the two surfaces cannot tell two stories.
    expect(mails[0].body.includes(expeditionAttritionSentence(l))).toBe(true);
    // Exactly once: a later read files no second report.
    const again = advance(out, dueAt + 60_000);
    expect((again.mailbox ?? []).filter((m) => m.category === "expedition").length).toBe(1);
  });

  test("a run WITH losses: the record, the colony's scientists, and the mail all agree", () => {
    const s = stocked();
    const res = launchExpedition(s, "observatories", 10, NOW);
    if (!res.ok) throw new Error("launch refused: " + res.error);
    const e = s.expeditions[s.expeditions.length - 1];
    // The projected radiation loss the player signed up for, set
    // high; the dice stubbed so the layer-1 coin lands (the house
    // pattern, crates.test.ts). The wildcard may add more — the
    // assertions bind the surfaces to EACH OTHER and to the state
    // delta, never to a guessed total.
    e.lossPct = 50;
    const before = s.scientists;
    const origRandom = Math.random;
    Math.random = () => 0;
    try {
      resolveExpedition(s, e, NOW + 60_000);
    } finally {
      Math.random = origRandom;
    }
    const l = (s.expeditionLandings ?? [])[0];
    expect(l.sciLost).toBeGreaterThan(0);
    expect(l.sciLost).toBe(before - s.scientists);
    expect(l.scientists).toBe(10);
    const pct = Math.round((l.sciLost / 10) * 100);
    const sentence = expeditionAttritionSentence(l);
    expect(sentence.includes(`${l.sciLost} of 10 scientists lost (${pct}%)`)).toBe(true);
    const mails = (s.mailbox ?? []).filter((m) => m.category === "expedition");
    expect(mails.length).toBe(1);
    expect(mails[0].body.includes(sentence)).toBe(true);
    // The Chronicle notice carries the same sentence.
    const log = (s.log ?? []) as unknown as string[];
    expect(JSON.stringify(log).includes(sentence)).toBe(true);
  });

  test("a lost-ground landing still stamps the force sent and reports attrition none", () => {
    const { s, id, dueAt } = launched();
    const e = s.expeditions.find((x) => x.id === id)!;
    e.zoneId = "risen-ground-no-longer-on-any-map";
    delete (e as { zoneDef?: unknown }).zoneDef;
    const out = advance(JSON.parse(JSON.stringify(s)) as GameState, dueAt);
    const l = (out.expeditionLandings ?? [])[0];
    expect(l.outcome).toBe("lost-ground");
    expect(l.scientists).toBe(2);
    expect(l.sciLost).toBe(0);
    const mails = (out.mailbox ?? []).filter((m) => m.category === "expedition");
    expect(mails.length).toBe(1);
    expect(mails[0].body.includes("Attrition: none — all 2 scientists came home.")).toBe(true);
  });

  test("landings ship to the client through publicState", () => {
    const { s, id, dueAt } = launched();
    const out = advance(JSON.parse(JSON.stringify(s)) as GameState, dueAt);
    const pub = publicState(out);
    const landings = pub.expeditionLandings ?? [];
    expect(landings.length).toBe(1);
    expect(landings[0].id).toBe(id);
    expect(typeof landings[0].embers).toBe("number");
  });
});
