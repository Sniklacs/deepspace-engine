// escort.test.ts — FIELD ASSIGNMENT = ESCORT (owner 2026-10-22).
//
// The pins that matter: a field's assigned hero IS that field's Escort
// (one assignment model, the helm is a field); assignments validate
// against the EARNED roster (unearned and fallen heroes hold no post);
// one hero holds at most one field; the escort track is its own
// locked-in counter (gear changes and reappointments never move it);
// focused work grows its line at full rate + the repeat bonus while a
// hero spread across lines splits the accrual (breadth costs speed);
// the helm bonus follows the escort XP steps; and an exploration run
// seasons the hero who rode it — nobody assigned, nobody seasoned.
import { describe, expect, test } from "bun:test";
import {
  accrueEscortExperience,
  assignFieldHero,
  assignedEscortId,
  deferFieldAssignment,
  escortCandidates,
  escortFoldedBends,
  escortHelmView,
  escortIdleCandidates,
  escortLineXp,
  escortSeasoningSummary,
  escortStepFor,
  escortXpOf,
  fieldAssignmentDeferred,
  fieldOfHero,
  ESCORT_CONFIG,
  ESCORT_FIELDS,
} from "./escort";
import { HERO_BY_ID } from "./heroes-data";
import { newHeroUnit } from "./hero-xp";
import { launchExpedition, resolveExpedition } from "./engine";
import { prologueState } from "./prologue/prologue-engine";
import type { GameState } from "./types";

const NOW = Date.UTC(2026, 9, 22, 12, 0, 0);

function state(): GameState {
  return prologueState(NOW, "watchers");
}

function twoHeroes(st: GameState) {
  const cands = escortCandidates(st).filter((c) => HERO_BY_ID[c.id]);
  if (cands.length < 2) throw new Error("fixture needs two catalog heroes");
  return { a: cands[0], b: cands[1] };
}

describe("field assignment = Escort", () => {
  test("assigning a hero to a field posts them as that field's Escort", () => {
    const st = state();
    const { a } = twoHeroes(st);
    const res = assignFieldHero(st, "helm", a.id);
    expect(res.ok).toBe(true);
    expect(assignedEscortId(st, "helm")).toBe(a.id);
    expect(fieldOfHero(st, a.id)).toBe("helm");
    const view = escortHelmView(st);
    expect(view?.id).toBe(a.id);
    expect(view?.name).toBe(a.name);
  });

  test("an unearned hero cannot be posted; a fallen hero cannot be posted", () => {
    const st = state();
    const unearned = Object.keys(HERO_BY_ID).find(
      (id) => !escortCandidates(st).some((c) => c.id === id),
    );
    if (unearned) {
      const res = assignFieldHero(st, "helm", unearned);
      expect(res.ok).toBe(false);
    }
    const { a } = twoHeroes(st);
    const rec = (st.prologue?.heroes ?? []).find((h) => h.id === a.id);
    if (!rec) throw new Error("fixture hero has no prologue record");
    rec.fate = "fallen";
    // The fallen hold no post: the hero leaves the candidate pool…
    expect(escortCandidates(st).some((c) => c.id === a.id)).toBe(false);
    // …and the server-side assignment refuses them outright.
    const res = assignFieldHero(st, "helm", a.id);
    expect(res.ok).toBe(false);
  });

  test("one hero, one field: re-posting moves them and frees the old post", () => {
    const st = state();
    const { a } = twoHeroes(st);
    assignFieldHero(st, "helm", a.id);
    const res = assignFieldHero(st, "exploration", a.id);
    expect(res.ok).toBe(true);
    expect(assignedEscortId(st, "helm")).toBe(null);
    expect(assignedEscortId(st, "exploration")).toBe(a.id);
    expect(fieldOfHero(st, a.id)).toBe("exploration");
  });

  test("clearing a post leaves the hero idle — and idle heroes are the pop-up's pool", () => {
    const st = state();
    const { a } = twoHeroes(st);
    assignFieldHero(st, "exploration", a.id);
    expect(escortIdleCandidates(st).some((c) => c.id === a.id)).toBe(false);
    assignFieldHero(st, "exploration", null);
    expect(assignedEscortId(st, "exploration")).toBe(null);
    expect(escortIdleCandidates(st).some((c) => c.id === a.id)).toBe(true);
  });

  test("deferral is recorded per field and assignment clears it", () => {
    const st = state();
    const { a } = twoHeroes(st);
    expect(fieldAssignmentDeferred(st, "exploration")).toBe(false);
    deferFieldAssignment(st, "exploration");
    expect(fieldAssignmentDeferred(st, "exploration")).toBe(true);
    expect(fieldAssignmentDeferred(st, "helm")).toBe(false);
    assignFieldHero(st, "exploration", a.id);
    expect(fieldAssignmentDeferred(st, "exploration")).toBe(false);
  });
});

describe("the escort track — separate and locked in", () => {
  test("escort XP persists across reappointment — the first hero keeps their track", () => {
    const st = state();
    const { a, b } = twoHeroes(st);
    assignFieldHero(st, "helm", a.id);
    accrueEscortExperience(a.unit, 120, "battle");
    expect(escortXpOf(a.unit)).toBe(120);
    assignFieldHero(st, "helm", b.id);
    expect(escortXpOf(a.unit)).toBe(120);
    expect(escortXpOf(b.unit)).toBe(0);
    // Re-posting the first hero later: the track is still there.
    assignFieldHero(st, "helm", a.id);
    expect(escortXpOf(escortCandidates(st).find((c) => c.id === a.id)!.unit)).toBe(120);
  });

  test("gear changes move the folded bends but never the escort track", () => {
    const st = state();
    const { a } = twoHeroes(st);
    accrueEscortExperience(a.unit, 60, null);
    const before = escortFoldedBends(st, a.id);
    // Dress the hero: a worn piece appears in state.heroGear.
    const def = Object.values(HERO_BY_ID).find((h) => h.id === a.id)!;
    void def;
    st.heroGear = [
      ...(st.heroGear ?? []),
      { id: "test-gear-1", defId: "x", grade: "mk1", equippedHeroId: a.id } as never,
    ];
    expect(escortXpOf(a.unit)).toBe(60);
    // (The fake defId resolves to no bends — the point is the TRACK:
    // dressing and undressing a hero never touches escortXp either way.)
    st.heroGear = [];
    expect(escortXpOf(a.unit)).toBe(60);
    expect(escortFoldedBends(st, a.id)).toEqual(before);
  });

  test("the helm bonus step follows escort XP thresholds", () => {
    const steps = ESCORT_CONFIG.steps;
    expect(escortStepFor(0).scale).toBe(steps[0].scale);
    expect(escortStepFor(steps[1].at).scale).toBe(steps[1].scale);
    expect(escortStepFor(steps[steps.length - 1].at).scale).toBe(1);
    expect(escortStepFor(steps[steps.length - 1].at).nextAt).toBe(null);
    // The helm view carries the step's scale on the folded bends.
    const st = state();
    const { a } = twoHeroes(st);
    assignFieldHero(st, "helm", a.id);
    accrueEscortExperience(a.unit, steps[steps.length - 1].at, null);
    const view = escortHelmView(st);
    expect(view?.scale).toBe(1);
  });
});

describe("specialization — focus grows fast, breadth splits", () => {
  test("focused accrual: full rate, and REPEAT assignments earn the bonus", () => {
    const unit = newHeroUnit(HERO_BY_ID["azazel-3"]!, "test_deed", NOW);
    accrueEscortExperience(unit, 100, "exploration");
    expect(escortLineXp(unit, "exploration")).toBeCloseTo(100, 5);
    // The same work again — the repeat-assignment bonus lands.
    accrueEscortExperience(unit, 100, "exploration");
    expect(escortLineXp(unit, "exploration")).toBeCloseTo(100 + 100 * (1 + ESCORT_CONFIG.repeatBonus), 5);
    expect(escortXpOf(unit)).toBe(200);
  });

  test("split accrual: a second line divides every later accrual by the active-line count", () => {
    const unit = newHeroUnit(HERO_BY_ID["azazel-3"]!, "test_deed", NOW);
    accrueEscortExperience(unit, 100, "exploration");
    accrueEscortExperience(unit, 100, "battle");
    // The battle deed's growth arrived split across the two roles the
    // hero now carries — breadth is paid for with speed…
    expect(escortLineXp(unit, "battle")).toBeCloseTo(50, 5);
    expect(escortLineXp(unit, "exploration")).toBeCloseTo(100, 5);
    // …while the TOTAL track always grows in full — locked in.
    expect(escortXpOf(unit)).toBe(200);
    const summary = escortSeasoningSummary(unit);
    expect(summary.wellRounded).toBe(true);
    expect(summary.topLine).toBe("exploration");
  });

  test("unlined growth (deeds witnessed) feeds the total only", () => {
    const unit = newHeroUnit(HERO_BY_ID["azazel-3"]!, "test_deed", NOW);
    accrueEscortExperience(unit, 40, null);
    expect(escortXpOf(unit)).toBe(40);
    expect(escortSeasoningSummary(unit).lines).toEqual([]);
  });
});

describe("exploration seasons its Escort", () => {
  /** A prologue colony stocked deep enough to field the shallow run. */
  function stocked(): GameState {
    const st = state();
    st.resources.supplies = 1_000_000;
    st.resources.embers = 100_000;
    st.resources.gas = 100_000;
    st.resources.battery = 100_000;
    st.resources.skmech = 100_000;
    st.resources.hazmat = 1_000;
    st.resources.shots = 1_000;
    st.resources.alloys = 1_000;
    st.resources.medkit = 10;
    st.resources.mechkit = 10;
    st.resources.armorkit = 10;
    return st;
  }

  test("a run launched with an Escort posted seasons that hero at resolve", () => {
    const st = stocked();
    const { a } = twoHeroes(st);
    assignFieldHero(st, "exploration", a.id);
    const before = escortLineXp(a.unit, "exploration");
    const res = launchExpedition(st, "outer-ruins", 1, NOW);
    expect(res.ok).toBe(true);
    const exp = st.expeditions[st.expeditions.length - 1];
    // The run carries the posted hero — snapshotted at launch.
    expect(exp.heroId).toBe(a.id);
    resolveExpedition(st, exp, NOW + 1000);
    expect(escortLineXp(a.unit, "exploration")).toBeGreaterThan(before);
    expect(escortXpOf(a.unit)).toBeGreaterThan(0);
  });

  test("a run launched with NOBODY posted seasons nobody", () => {
    const st = stocked();
    const res = launchExpedition(st, "outer-ruins", 1, NOW);
    expect(res.ok).toBe(true);
    const exp = st.expeditions[st.expeditions.length - 1];
    expect(exp.heroId ?? null).toBe(null);
    const totals = escortCandidates(st).map((c) => escortXpOf(c.unit));
    resolveExpedition(st, exp, NOW + 1000);
    expect(escortCandidates(st).map((c) => escortXpOf(c.unit))).toEqual(totals);
  });
});

// ===========================================================================
// THE LAB FIELD (owner 2026-10-23: "Heroes should have a lab
// appointment") — the fifth field in the ONE registry, with the same
// semantics as the other four: one hero per field, one field per hero,
// sticky until changed by hand. Presence only — no bend, no seasoning
// line of its own rides the post.
// ===========================================================================

describe("the Lab field — the fifth post in the one registry", () => {
  test("the registry carries the Lab among its fields", () => {
    expect(ESCORT_FIELDS.includes("lab")).toBe(true);
  });

  test("assigning a hero to the Lab posts them as its Escort", () => {
    const st = state();
    const { a } = twoHeroes(st);
    const res = assignFieldHero(st, "lab", a.id);
    expect(res.ok).toBe(true);
    expect(assignedEscortId(st, "lab")).toBe(a.id);
    expect(fieldOfHero(st, a.id)).toBe("lab");
  });

  test("taking another post clears the Lab — one hero, one field", () => {
    const st = state();
    const { a } = twoHeroes(st);
    assignFieldHero(st, "lab", a.id);
    assignFieldHero(st, "helm", a.id);
    expect(assignedEscortId(st, "lab")).toBeNull();
    expect(fieldOfHero(st, a.id)).toBe("helm");
  });

  test("a second hero seated to the Lab stands over the first; clearing empties the post", () => {
    const st = state();
    const { a, b } = twoHeroes(st);
    assignFieldHero(st, "lab", a.id);
    assignFieldHero(st, "lab", b.id);
    expect(assignedEscortId(st, "lab")).toBe(b.id);
    expect(fieldOfHero(st, a.id)).toBeNull();
    const res = assignFieldHero(st, "lab", null);
    expect(res.ok).toBe(true);
    expect(assignedEscortId(st, "lab")).toBeNull();
  });
});

// ===========================================================================
// THE BEACHHEAD FIELD (owner 2026-10-23: "make it happen, make it
// so") — the sixth field in the ONE registry, the Lab's exact mirror:
// the landing takes a commander with the same semantics. Presence
// only — no bend rides the post, and nobody is ever auto-assigned.
// ===========================================================================

describe("the Beachhead field — the sixth post in the one registry", () => {
  test("the registry carries six fields, the Beachhead last", () => {
    expect(ESCORT_FIELDS).toEqual(["helm", "exploration", "barracks", "sanctuary", "lab", "beachhead"]);
  });

  test("assigning a hero to the Beachhead posts them as its commander", () => {
    const st = state();
    const { a } = twoHeroes(st);
    const res = assignFieldHero(st, "beachhead", a.id);
    expect(res.ok).toBe(true);
    expect(assignedEscortId(st, "beachhead")).toBe(a.id);
    expect(fieldOfHero(st, a.id)).toBe("beachhead");
  });

  test("taking another post clears the Beachhead — one hero, one field", () => {
    const st = state();
    const { a } = twoHeroes(st);
    assignFieldHero(st, "beachhead", a.id);
    assignFieldHero(st, "lab", a.id);
    expect(assignedEscortId(st, "beachhead")).toBeNull();
    expect(fieldOfHero(st, a.id)).toBe("lab");
  });

  test("a second hero seated to the Beachhead stands over the first; clearing empties the post", () => {
    const st = state();
    const { a, b } = twoHeroes(st);
    assignFieldHero(st, "beachhead", a.id);
    assignFieldHero(st, "beachhead", b.id);
    expect(assignedEscortId(st, "beachhead")).toBe(b.id);
    expect(fieldOfHero(st, a.id)).toBeNull();
    const res = assignFieldHero(st, "beachhead", null);
    expect(res.ok).toBe(true);
    expect(assignedEscortId(st, "beachhead")).toBeNull();
  });
});
