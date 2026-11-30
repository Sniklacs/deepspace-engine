// comms.test.ts — COMMS (owner 2026-10-22): the channel, the Hail
// Rule, the Go Protocol, and the tiered rush. Pinned against the real
// roster fixture (prologueState — the same one escort.test.ts uses):
// posted-hero answers live here because the driven world has no
// earned heroes to hail (heroes are earned, never seeded); the probe
// drives the honest in-world paths and says so.
//
// The steers under test:
//   · stated tier → NO ask-back: "Acknowledged, 50% rush" + ledger,
//     execution waits for the Go word;
//   · unstated tier → the priced ask-back, pick, readback, Go;
//   · no Go before the window closes → nothing spent, ever;
//   · the Go set is tight: "spend them" executes, "yeah" does NOT —
//     the hero asks for the go word and the readback stands.
import { describe, expect, test } from "bun:test";
import {
  buildCommsSnapshot,
  COMMS_UNHEARD_KEYS,
  heroAliases,
  planAdvance,
  planRushTier,
  routeCommsLine,
  routeCommsOverhear,
  routeCommsUnheard,
  type CommsCtx,
  type CommsPending,
  type CommsSnapshot,
} from "./comms";
import {
  closeCommsChannel,
  commsChannelSnapshot,
  commsSecondsLeft,
  openCommsChannel,
  pushCommsLine,
  resetCommsChannel,
  setCommsPending,
  touchCommsChannel,
} from "./comms-store";
import { assignFieldHero, escortCandidates } from "./escort";
import { prologueState } from "./prologue/prologue-engine";
import { addCohort, emptyTroopHome } from "./war/troops";
import type { GameState, Leader } from "./types";

const NOW = Date.UTC(2026, 9, 22, 16, 0, 0);
const DOORS = { research: true, rush: true };

function baseState(): GameState {
  const st = prologueState(NOW, "watchers");
  st.codices = 100;
  st.techsResearched = [];
  st.researchJobs = [];
  st.expeditions = [];
  st.timeTokens = { "1m": 3, "5m": 1 };
  st.leaders = [
    {
      id: "ld-comms",
      name: "Test Leader",
      specialty: "tactician",
      attributes: { research: 1, economy: 1, combat: 1, engineering: 1 },
      joinedAt: NOW,
      assignment: null,
      history: [],
      status: "active",
      breakthroughs: 0,
      codicesEarned: 0,
      xp: 0,
      unspentPoints: 0,
      xpPointsGranted: 0,
      specialization: null,
      day: "",
      dayXp: 0,
    } as Leader,
  ];
  return st;
}

function twoHeroes(st: GameState) {
  const cands = escortCandidates(st);
  if (cands.length < 2) throw new Error("fixture needs two roster heroes");
  return { a: cands[0], b: cands[1] };
}

/** The single-word call sign a commander would hail this hero by. */
function callSign(name: string): string {
  const one = heroAliases(name).find((a) => a.length === 1);
  if (!one) throw new Error(`no one-word alias for ${name}`);
  return one[0];
}

function ctx(
  snap: CommsSnapshot,
  over: Partial<CommsCtx> = {},
): CommsCtx {
  return {
    lang: "en",
    snap,
    pending: null,
    channelOpen: true,
    now: NOW,
    helm: { manual: false, escortName: null },
    ...over,
  };
}

function snap(st: GameState): CommsSnapshot {
  return buildCommsSnapshot(st, DOORS);
}

/** Post hero A to exploration and return the routing stage. */
function explorationStage() {
  const st = baseState();
  const { a, b } = twoHeroes(st);
  assignFieldHero(st, "exploration", a.id);
  return { st, a, b, s: snap(st) };
}

/** A running tree-research job: w2, 10-minute base, 1 minute in —
 *  ≈9 minutes left, rushable with the fixture's 3×1m + 1×5m tokens. */
function runningJob(st: GameState) {
  st.researchJobs = [
    {
      id: "job-comms-1",
      techId: "w2",
      leaderId: "ld-comms",
      startedAt: NOW - 60_000,
      durationMs: 600_000,
      status: "researching",
      timeTokenMs: 0,
    },
  ];
  st.leaders[0].assignment = "w2";
}

describe("the channel phrases", () => {
  test("'open comms' raises the channel; 'close comms' closes it and kills a readback", () => {
    const { s } = explorationStage();
    const open = routeCommsLine("open comms", ctx(s, { channelOpen: false }));
    expect(open.handled).toBe(true);
    expect(open.channel).toBe("open");
    expect(open.lines[0].key).toBe("comms.opened");

    const pending: CommsPending = {
      kind: "readback",
      field: "exploration",
      action: { type: "advance", field: "exploration", domain: "weaponry", techId: "w1" },
    };
    const close = routeCommsLine("close comms", ctx(s, { pending }));
    expect(close.handled).toBe(true);
    expect(close.channel).toBe("close");
    expect(close.pending).toBe(null);
  });
});

describe("the Hail Rule", () => {
  test("a posted hero answers: name, station, standing", () => {
    const { a, s } = explorationStage();
    const r = routeCommsLine(callSign(a.name), ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("comms.hailPosted");
    expect(r.lines[0].speaker).toBe(a.name);
    expect(r.lines[0].params?.station).toBe("Exploration");
    // …and his field's standing rides along.
    expect(r.lines.length).toBeGreaterThan(1);
  });

  test("an earned hero with no post answers that he holds none", () => {
    const { b, s } = explorationStage();
    const r = routeCommsLine(callSign(b.name), ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("comms.hailNoPost");
    expect(r.lines[0].speaker).toBe(b.name);
  });

  test("a name that is not on the roster is never answered — fail closed", () => {
    const { s } = explorationStage();
    const r = routeCommsLine("zebediah", ctx(s));
    expect(r.handled).toBe(false);
    expect(r.lines).toEqual([]);
  });

  test("the hail tail works: '<name>, respond' is still a hail", () => {
    const { a, s } = explorationStage();
    const r = routeCommsLine(`${callSign(a.name)} respond`, ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("comms.hailPosted");
  });
});

describe("exploration Q&A — answers from real state, offer rides along", () => {
  test("'Vera, what level are we on weapons research?' at level 3 → the level + the priced offer", () => {
    const { st, a } = explorationStage();
    st.techsResearched = ["w1", "w2", "w3"];
    const s = snap(st);
    const r = routeCommsLine(`${callSign(a.name)}, what level are we on weapons research`, ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("comms.levelLine");
    expect(r.lines[0].params?.domain).toBe("Weaponry");
    expect(r.lines[0].params?.level).toBe("3");
    expect(r.lines[0].params?.max).toBe("4");
    expect(r.lines[1].key).toBe("comms.offerAdvance");
    expect(r.lines[1].params?.cost).toBe("25");
    expect(r.lines[1].params?.hold).toBe("100");
    expect(r.lines[1].params?.remains).toBe("75");
    const offer = r.pending;
    expect(offer?.kind).toBe("offer");
    if (offer?.kind === "offer" && offer.action.type === "advance") {
      expect(offer.action.techId).toBe("w4");
    }
  });

  test("a blocked offer says why, in the same answer", () => {
    const { st, a } = explorationStage();
    st.techsResearched = ["w1", "w2", "w3"];
    st.codices = 10; // w4 costs 25
    const s = snap(st);
    const r = routeCommsLine(`${callSign(a.name)}, what level are we on weapons research`, ctx(s));
    expect(r.lines[0].key).toBe("comms.levelLine");
    expect(r.lines[1].key).toBe("comms.blockCost");
    expect(r.pending ?? null).toBe(null);
  });

  test("an errand to a hero with no post is answered, not run", () => {
    const { b, s } = explorationStage();
    const r = routeCommsLine(`${callSign(b.name)}, advance weapons research`, ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("comms.unpostedErrand");
  });

  test("unknown business gets the fallback: one line + what his field knows", () => {
    const { a, s } = explorationStage();
    const r = routeCommsLine(`${callSign(a.name)}, bake me a cake`, ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("comms.fieldFallback");
  });

  test("unaddressed, the exploration question still gets an answer — the empty post is named", () => {
    const st = baseState(); // nobody posted anywhere
    const s = snap(st);
    const r = routeCommsOverhear("what level are we on weapons research", ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("comms.fieldNoPost");
    expect(r.lines[0].speaker).toBe(null);
  });
});

describe("the Go Protocol — order, readback, Go", () => {
  test("a direct advance order is READ BACK, not run — 'go' runs it", () => {
    const { a, s } = explorationStage();
    const order = routeCommsLine(`${callSign(a.name)}, advance weapons research`, ctx(s));
    expect(order.handled).toBe(true);
    expect(order.lines[0].key).toBe("comms.readbackAdvance");
    expect(order.execute).toBeUndefined();
    const pending = order.pending as CommsPending;
    expect(pending.kind).toBe("readback");

    const go = routeCommsLine("go", ctx(s, { pending }));
    expect(go.execute).toEqual([{ type: "advance", techId: "w1", leaderId: "ld-comms" }]);
    expect(go.lines[0].key).toBe("comms.advanceDone");
    expect(go.pending).toBe(null);
  });

  test("'spend them' is a go word; 'yeah' is NOT — the hero asks for the go word", () => {
    const { a, s } = explorationStage();
    const order = routeCommsLine(`${callSign(a.name)}, advance weapons research`, ctx(s));
    const pending = order.pending as CommsPending;

    const yeah = routeCommsLine("yeah", ctx(s, { pending }));
    expect(yeah.handled).toBe(true);
    expect(yeah.lines[0].key).toBe("comms.needGo");
    expect(yeah.execute).toBeUndefined();
    expect(yeah.pending).toBeUndefined(); // the readback STANDS

    const spend = routeCommsLine("spend them", ctx(s, { pending }));
    expect(spend.execute).toEqual([{ type: "advance", techId: "w1", leaderId: "ld-comms" }]);
    expect(spend.lines[0].key).toBe("comms.advanceDone");
  });

  test("'no' declines — nothing spent, nothing started", () => {
    const { a, s } = explorationStage();
    const order = routeCommsLine(`${callSign(a.name)}, advance weapons research`, ctx(s));
    const no = routeCommsLine("no", ctx(s, { pending: order.pending as CommsPending }));
    expect(no.lines[0].key).toBe("comms.declined");
    expect(no.execute).toBeUndefined();
    expect(no.pending).toBe(null);
  });

  test("an offer accepted states the order — readback first, then Go", () => {
    const { st, a } = explorationStage();
    st.techsResearched = ["w1", "w2", "w3"];
    const s = snap(st);
    const q = routeCommsLine(`${callSign(a.name)}, what level are we on weapons research`, ctx(s));
    const yes = routeCommsLine("yes", ctx(s, { pending: q.pending as CommsPending }));
    expect(yes.lines[0].key).toBe("comms.readbackAdvance");
    expect(yes.execute).toBeUndefined();
    const go = routeCommsLine("go", ctx(s, { pending: yes.pending as CommsPending }));
    expect(go.execute).toEqual([{ type: "advance", techId: "w4", leaderId: "ld-comms" }]);
  });

  test("a readback that never gets its Go — window closed — executes nothing", () => {
    const { a, s } = explorationStage();
    const order = routeCommsLine(`${callSign(a.name)}, advance weapons research`, ctx(s));
    const pending = order.pending as CommsPending;
    // The window has closed; the commander says "go" too late. The
    // corpse pending is cleared and the bare word routes fresh — it
    // is no longer a consent to anything.
    const late = routeCommsLine("go", ctx(s, { pending, channelOpen: false }));
    expect(late.execute).toBeUndefined();
    expect(late.pending).toBe(null);
  });
});

describe("the tiered rush", () => {
  test("STATED tier: no ask-back — 'Acknowledged, 50% rush' with the ledger, Go executes that tier only", () => {
    const { st, a } = explorationStage();
    runningJob(st);
    const s = snap(st);
    const r = routeCommsLine(`${callSign(a.name)}, rush it 50 percent`, ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("comms.readbackRush");
    expect(r.lines[0].params?.tier).toBe("50");
    expect(r.execute).toBeUndefined();
    const pending = r.pending as Extract<CommsPending, { kind: "readback" }>;
    expect(pending.action.type).toBe("rush");
    // ≈9 min left; 50% ≈ 270s of cut, paid smallest-first: 1m+1m+1m+5m.
    if (pending.action.type === "rush") {
      expect(pending.action.sizes).toEqual(["1m", "1m", "1m", "5m"]);
    }
    const go = routeCommsLine("go", ctx(s, { pending }));
    expect(go.lines[0].key).toBe("comms.rushDone");
    expect(go.execute).toEqual([
      { type: "rush", jobId: "job-comms-1", sizes: ["1m", "1m", "1m", "5m"] },
    ]);
  });

  test("UNSTATED tier: the priced ask-back, then the pick, then Go", () => {
    const { st, a } = explorationStage();
    runningJob(st);
    const s = snap(st);
    const ask = routeCommsLine(`${callSign(a.name)}, rush it`, ctx(s));
    expect(ask.lines[0].key).toBe("comms.askTier");
    const prices = ask.lines[0].params?.prices ?? "";
    expect(prices.includes("25%")).toBe(true);
    expect(prices.includes("50%")).toBe(true);
    expect(prices.includes("100%")).toBe(true);
    const pick0 = ask.pending as CommsPending;
    expect(pick0.kind).toBe("tierPick");

    // A go word with no tier named spends nothing — ask for the tier.
    const early = routeCommsLine("go", ctx(s, { pending: pick0 }));
    expect(early.lines[0].key).toBe("comms.pickTier");
    expect(early.execute).toBeUndefined();

    const pick = routeCommsLine("50", ctx(s, { pending: pick0 }));
    expect(pick.lines[0].key).toBe("comms.readbackRush");
    const go = routeCommsLine("spend it", ctx(s, { pending: pick.pending as CommsPending }));
    expect(go.execute).toEqual([
      { type: "rush", jobId: "job-comms-1", sizes: ["1m", "1m", "1m", "5m"] },
    ]);
  });

  test("no Go, no spend: the rush readback lapses with the window", () => {
    const { st, a } = explorationStage();
    runningJob(st);
    const s = snap(st);
    const r = routeCommsLine(`${callSign(a.name)}, rush it 50 percent`, ctx(s));
    const pending = r.pending as CommsPending;
    const late = routeCommsLine("go", ctx(s, { pending, channelOpen: false }));
    expect(late.execute).toBeUndefined();
    expect(late.pending).toBe(null);
  });

  test("no tokens in hand — the rush answers why, and where tokens come from", () => {
    const { st, a } = explorationStage();
    runningJob(st);
    st.timeTokens = { "1m": 0, "5m": 0 };
    const s = snap(st);
    const r = routeCommsLine(`${callSign(a.name)}, rush it 50 percent`, ctx(s));
    expect(r.lines[0].key).toBe("comms.rushNoTokens");
    expect(r.pending ?? null).toBe(null);
  });

  test("teams out are never rushed — a run's time is its price, said by name", () => {
    const { st, a } = explorationStage();
    st.expeditions = [
      {
        id: "exp-1",
        zoneId: "outer-ruins",
        label: "Outer Ruins",
        assignedScientists: 1,
        suppliesCost: 10,
        startedAt: NOW,
        durationMs: 600_000,
        status: "out",
      },
    ];
    const s = snap(st);
    const r = routeCommsLine(`${callSign(a.name)}, rush it`, ctx(s));
    expect(r.lines[0].key).toBe("comms.rushExpedition");
  });

  test("the planner prices tiers through the real speed-up machinery (tokens + floor)", () => {
    const { st } = explorationStage();
    runningJob(st);
    const s = snap(st);
    const p25 = planRushTier(s, 25, NOW);
    if ("blocked" in p25) throw new Error("25% should plan");
    expect(p25.sizes).toEqual(["1m", "1m", "1m"]); // 135s of cut ≈ three 1m tokens' reach…
    expect(p25.cutMs).toBe(135_000); // …clamped to the tier's share of ≈9 min left
    expect(p25.short).toBe(false);

    // Floor: a job already compressed near the 3.5× ceiling can only
    // be cut by the headroom, whatever tier is named.
    const st2 = baseState();
    st2.researchJobs = [
      {
        id: "job-floor",
        techId: "w2",
        leaderId: "ld-comms",
        startedAt: NOW - 100_000,
        durationMs: 600_000,
        status: "researching",
        timeTokenMs: 400_000,
      },
    ];
    const s2 = snap(st2);
    const p100 = planRushTier(s2, 100, NOW);
    if ("blocked" in p100) throw new Error("100% should plan against the headroom");
    expect(p100.floorBound).toBe(true);
    expect(p100.cutMs).toBe(28_400); // 0.714 × 600s ceiling − 400s already cut
  });
});

describe("the helm field on comms", () => {
  test("who has the helm — answered from the battle's own state", () => {
    const st = baseState();
    const { a, b } = twoHeroes(st);
    assignFieldHero(st, "helm", a.id);
    assignFieldHero(st, "exploration", b.id);
    const s = snap(st);
    const c = ctx(s, { helm: { manual: false, escortName: a.name } });
    const r = routeCommsLine(`${callSign(a.name)}, who has the helm`, c);
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("comms.helmEscort");
    const c2 = ctx(s, { helm: { manual: true, escortName: a.name } });
    const r2 = routeCommsOverhear("who has the helm", c2);
    expect(r2.handled).toBe(true);
    expect(r2.lines[0].key).toBe("comms.helmYou");
  });

  test("a squad order addressed to the helm Escort is relayed untouched", () => {
    const st = baseState();
    const { a } = twoHeroes(st);
    assignFieldHero(st, "helm", a.id);
    const s = snap(st);
    const r = routeCommsLine(`${callSign(a.name)}, squad 1 advance 20 paces`, ctx(s));
    expect(r.handled).toBe(false);
    expect(r.passthroughText).toBe("squad 1 advance 20 paces");
  });
});

describe("the channel store — the ten-second window", () => {
  test("open, refresh on exchange, auto-close kills the standing readback", async () => {
    resetCommsChannel();
    openCommsChannel(Date.now(), 120);
    setCommsPending({
      kind: "readback",
      field: "exploration",
      action: { type: "advance", field: "exploration", domain: "weaponry", techId: "w1" },
    });
    pushCommsLine("Vesper", "Readback…", true);
    expect(commsChannelSnapshot().open).toBe(true);
    expect(commsSecondsLeft(commsChannelSnapshot())).toBeGreaterThan(0);
    touchCommsChannel();
    await new Promise((r) => setTimeout(r, 220));
    const after = commsChannelSnapshot();
    expect(after.open).toBe(false);
    expect(after.pending).toBe(null); // the readback died with the window
    expect(after.lines.length).toBe(1); // the transcript remains
    closeCommsChannel();
    resetCommsChannel();
  });

  test("tap again closes immediately", () => {
    resetCommsChannel();
    openCommsChannel(Date.now(), 60_000);
    expect(commsChannelSnapshot().open).toBe(true);
    closeCommsChannel();
    expect(commsChannelSnapshot().open).toBe(false);
    expect(commsSecondsLeft(commsChannelSnapshot())).toBe(0);
  });
});

describe("another language — the grammar rides the catalogues", () => {
  test("es: 'abrir comunicaciones' raises the channel; 'gástalas' is a go word", () => {
    const { a, s } = explorationStage();
    const c = (over: Partial<CommsCtx> = {}) => ctx(s, { lang: "es", ...over });
    const open = routeCommsLine("abrir comunicaciones", c({ channelOpen: false }));
    expect(open.handled).toBe(true);
    expect(open.channel).toBe("open");

    const order = routeCommsLine(`${callSign(a.name)}, avanzar armas`, c());
    // es grammar: "avanzar" is the advance verb; "armas" names weaponry.
    expect(order.lines[0].key).toBe("comms.readbackAdvance");
    const go = routeCommsLine("gástalas", c({ pending: order.pending as CommsPending }));
    expect(go.execute).toEqual([{ type: "advance", techId: "w1", leaderId: "ld-comms" }]);
  });
});

describe("the advance planner — blockers named, never hidden", () => {
  test("done / busy / cost / leader", () => {
    const st = baseState();
    st.techsResearched = ["w1", "w2", "w3", "w4"];
    expect((planAdvance(snap(st), "weaponry") as { blocked?: string }).blocked).toBe("done");

    const st2 = baseState();
    st2.codices = 0;
    expect((planAdvance(snap(st2), "weaponry") as { blocked?: string }).blocked).toBe("cost");

    const st3 = baseState();
    st3.leaders = [];
    expect((planAdvance(snap(st3), "weaponry") as { blocked?: string }).blocked).toBe("leader");
  });
});

// ===========================================================================
// THE BARRACKS FIELD (merge reconciliation, Oct 22 2026) — the
// owner's drilled exchange: "Train 100 units of Reavers" → a ledger
// readback → the Go word → the muster door. Plus the hail, the
// overheard order, the vacant post, and the honest blockers.
// ===========================================================================

describe("the Barracks field — the drill, end to end", () => {
  function barracksStage(supplies = 100_000) {
    const st = baseState();
    st.resources.supplies = supplies;
    const { a, b } = twoHeroes(st);
    assignFieldHero(st, "barracks", a.id);
    const s = buildCommsSnapshot(st, { research: true, rush: true, train: true });
    return { st, a, b, s };
  }

  test("the snapshot carries the post: holder, seasoning, garrison, queue", () => {
    const { s, a } = barracksStage();
    expect(s.barracks?.holder?.id).toBe(a.id);
    expect(s.barracks?.trainXp).toBe(0);
    expect(s.barracks?.dreamReady).toBe(false);
    expect(s.canTrain).toBe(true);
  });

  test("a hail gets the Barracks standing: holder + seasoning, garrison, queue", () => {
    const { s, a } = barracksStage();
    const r = routeCommsLine(callSign(a.name), ctx(s));
    expect(r.handled).toBe(true);
    const keys = r.lines.map((l) => l.key);
    expect(keys.includes("comms.hailPosted")).toBe(true);
    expect(keys.includes("comms.barracksHolder")).toBe(true);
    expect(keys.includes("comms.barracksEmpty")).toBe(true);
  });

  test('"Train 100 units of Reavers" → ledger readback → "go" → the muster execution', () => {
    const { s, a } = barracksStage();
    const order = routeCommsLine(`${callSign(a.name)} train 100 reavers`, ctx(s));
    expect(order.handled).toBe(true);
    const rb = order.lines.find((l) => l.key === "comms.readbackTrain");
    expect(rb).toBeDefined();
    // The ledger, in numbers: reaver × 100 at tier 1 = 100 × weight × 4.
    expect((rb!.params?.order ?? "").includes("100")).toBe(true);
    expect(Number(rb!.params?.cost)).toBeGreaterThan(0);
    expect(rb!.params?.hold).toBe("100000");
    expect((order.pending as { kind?: string; field?: string } | null)?.kind).toBe("readback");
    expect((order.pending as { kind?: string; field?: string } | null)?.field).toBe("barracks");

    const go = routeCommsLine("go", ctx(s, { pending: order.pending as CommsPending }));
    expect(go.handled).toBe(true);
    expect(go.lines.map((l) => l.key).includes("comms.trainDone")).toBe(true);
    expect(go.execute).toEqual([{ type: "train", kind: "reaver", count: 100, tier: 1 }]);
  });

  test("an overheard train order routes to the post without a name", () => {
    const { s } = barracksStage();
    const r = routeCommsOverhear("train 25 bulwarks", ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines.map((l) => l.key).includes("comms.readbackTrain")).toBe(true);
    expect((r.pending as { kind?: string; field?: string } | null)?.kind).toBe("readback");
    expect((r.pending as { kind?: string; field?: string } | null)?.field).toBe("barracks");
  });

  test("no count asks how many; no kind asks which kind — nothing is guessed", () => {
    const { s, a } = barracksStage();
    const noCount = routeCommsLine(`${callSign(a.name)} train reavers`, ctx(s));
    expect(noCount.lines.map((l) => l.key).includes("comms.trainAskCount")).toBe(true);
    expect(noCount.pending ?? null).toBeNull();
    const noKind = routeCommsLine(`${callSign(a.name)} train 40`, ctx(s));
    expect(noKind.lines.map((l) => l.key).includes("comms.trainNoKind")).toBe(true);
  });

  test("unaffordable is named at the readback, with the ledger — never queued", () => {
    const { s, a } = barracksStage(10);
    const r = routeCommsLine(`${callSign(a.name)} train 100 reavers`, ctx(s));
    expect(r.lines.map((l) => l.key).includes("comms.trainCantAfford")).toBe(true);
    expect(r.pending ?? null).toBeNull();
  });

  test("supplies spent elsewhere between readback and go block the spend honestly", () => {
    const { st, s, a } = barracksStage();
    const order = routeCommsLine(`${callSign(a.name)} train 100 reavers`, ctx(s));
    st.resources.supplies = 1; // the board moved
    const s2 = buildCommsSnapshot(st, { research: true, rush: true, train: true });
    const go = routeCommsLine("go", ctx(s2, { pending: order.pending as CommsPending }));
    expect(go.execute ?? []).toEqual([]);
    expect(go.lines.map((l) => l.key).includes("comms.trainCantAfford")).toBe(true);
  });

  test("a train order with the post VACANT is answered by the channel, not silence", () => {
    const st = baseState();
    st.resources.supplies = 100_000;
    const s = buildCommsSnapshot(st, { research: true, rush: true, train: true });
    const r = routeCommsOverhear("train 10 wardens", ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines.map((l) => l.key).includes("comms.fieldNoPost")).toBe(true);
    expect(r.lines[0].params?.field).toBe("the Barracks");
  });

  test("without the train door, the order explains itself — no fake queue", () => {
    const st = baseState();
    st.resources.supplies = 100_000;
    const { a } = twoHeroes(st);
    assignFieldHero(st, "barracks", a.id);
    const s = buildCommsSnapshot(st, { research: true, rush: true }); // no train door
    const r = routeCommsLine(`${callSign(a.name)} train 10 reavers`, ctx(s));
    expect(r.lines.map((l) => l.key).includes("comms.blockDoor")).toBe(true);
    expect(r.pending ?? null).toBeNull();
  });
});

// ===========================================================================
// THE SANCTUARY FIELD (Sanctuary merge, Oct 22 2026) — the keeper
// answers from the house's real state: the ledgered roof, the
// wounded waiting, the study running — and the ADMISSION ORDER:
// "admit 4" → a ledger readback priced by the house → the Go word →
// one admission execution per cohort taken.
// ===========================================================================

describe("the Sanctuary field — the ward, end to end", () => {
  function sanctuaryStage(supplies = 100_000, wounded = 6) {
    const st = baseState();
    st.resources.supplies = supplies;
    const { a } = twoHeroes(st);
    assignFieldHero(st, "sanctuary", a.id);
    if (!st.troops) st.troops = { home: emptyTroopHome(NOW) } as GameState["troops"];
    const c = addCohort(st.troops!.home.roster, "reaver", 10, NOW, 0, 1, 0, wounded);
    const s = buildCommsSnapshot(st, { research: true, rush: true, train: true, heal: true });
    return { st, a, s, cohortId: c.id };
  }

  test("the snapshot carries the house: keeper, the roof, the wounded waiting", () => {
    const { s, a } = sanctuaryStage();
    expect(s.sanctuary?.holder?.id).toBe(a.id);
    expect(s.sanctuary?.capacity).toBe(20);
    expect(s.sanctuary?.patientsIn).toBe(0);
    expect(s.sanctuary?.bedsFree).toBe(20);
    expect(s.sanctuary?.woundedTotal).toBe(6);
    expect(s.canHeal).toBe(true);
  });

  test("a hail gets the house standing: keeper, empty ward, wounded waiting", () => {
    const { s, a } = sanctuaryStage();
    const r = routeCommsLine(callSign(a.name), ctx(s));
    expect(r.handled).toBe(true);
    const keys = r.lines.map((l) => l.key);
    expect(keys.includes("comms.hailPosted")).toBe(true);
    expect(keys.includes("comms.sanctuaryHolder")).toBe(true);
    expect(keys.includes("comms.sanctuaryWardEmpty")).toBe(true);
    expect(keys.includes("comms.sanctuaryWoundedWaiting")).toBe(true);
  });

  test('"admit 4" → ledger readback priced by the house → "go" → the admission execution', () => {
    const { s, a, cohortId } = sanctuaryStage();
    const order = routeCommsLine(`${callSign(a.name)} admit 4`, ctx(s));
    expect(order.handled).toBe(true);
    const rb = order.lines.find((l) => l.key === "comms.readbackAdmit");
    expect(rb).toBeDefined();
    // Rank 0 wounded mend at 10 supplies a head: 4 × 10 = 40.
    expect(rb!.params?.cost).toBe("40");
    expect(rb!.params?.hold).toBe("100000");
    expect(rb!.params?.remains).toBe("99960");
    expect((order.pending as { kind?: string; field?: string } | null)?.field).toBe("sanctuary");

    const go = routeCommsLine("go", ctx(s, { pending: order.pending as CommsPending }));
    expect(go.handled).toBe(true);
    expect(go.lines.map((l) => l.key).includes("comms.admitDone")).toBe(true);
    expect(go.execute).toEqual([{ type: "admit", cohortId, count: 4 }]);
  });

  test("an ask past the waiting clamps to the wounded there are — the readback says the real number", () => {
    const { s, a } = sanctuaryStage(100_000, 6);
    const order = routeCommsLine(`${callSign(a.name)} admit 40`, ctx(s));
    const rb = order.lines.find((l) => l.key === "comms.readbackAdmit");
    expect(rb).toBeDefined();
    expect((rb!.params?.order ?? "").includes("6")).toBe(true);
    expect(rb!.params?.cost).toBe("60");
  });

  test("an overheard admission with the post VACANT is answered by the channel, naming the house", () => {
    const st = baseState();
    st.resources.supplies = 100_000;
    if (!st.troops) st.troops = { home: emptyTroopHome(NOW) } as GameState["troops"];
    addCohort(st.troops!.home.roster, "reaver", 10, NOW, 0, 1, 0, 3);
    const s = buildCommsSnapshot(st, { research: true, rush: true, train: true, heal: true });
    const r = routeCommsOverhear("admit the wounded", ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines.map((l) => l.key).includes("comms.fieldNoPost")).toBe(true);
    expect(r.lines[0].params?.field).toBe("the Samitra Sanctuary");
  });

  test("no wounded waiting is named plainly — and unaffordable is named at the readback", () => {
    const { s, a } = sanctuaryStage(100_000, 0);
    const r = routeCommsLine(`${callSign(a.name)} admit 2`, ctx(s));
    expect(r.lines.map((l) => l.key).includes("comms.sanctuaryNoWounded")).toBe(true);
    expect(r.pending ?? null).toBeNull();

    const poor = sanctuaryStage(30, 6);
    const r2 = routeCommsLine(`${callSign(poor.a.name)} admit 4`, ctx(poor.s));
    expect(r2.lines.map((l) => l.key).includes("comms.admitCantAfford")).toBe(true);
    expect(r2.pending ?? null).toBeNull();
  });
});

// ===========================================================================
// THE LAB FIELD (owner ruling, Oct 23 2026 — the fifth field): the
// research house's keeper answers from the house's real standing —
// its tier and the study on the bench. No orders live here: the
// advance and the rush stay the Exploration desk's grammar, and no
// rate rides the post.
// ===========================================================================

describe("the Lab field — the keeper of the research house", () => {
  function labStage(withJob = false) {
    const st = baseState();
    const { a, b } = twoHeroes(st);
    assignFieldHero(st, "lab", a.id);
    if (withJob) runningJob(st);
    return { st, a, b, s: snap(st) };
  }

  test("the snapshot carries the house: keeper, tier, the bench", () => {
    const { s, a } = labStage(true);
    expect(s.lab?.holder?.id).toBe(a.id);
    expect(s.lab?.tier).toBe(1);
    expect(s.lab?.activeTechId).toBe("w2");
    const quiet = labStage(false);
    expect(quiet.s.lab?.activeTechId).toBeNull();
  });

  test("a hail names the Lab and reads its standing — keeper, tier, quiet benches", () => {
    const { s, a } = labStage();
    const r = routeCommsLine(callSign(a.name), ctx(s));
    expect(r.handled).toBe(true);
    const hail = r.lines.find((l) => l.key === "comms.hailPosted");
    expect(hail?.params?.station).toBe("the Lab");
    const keys = r.lines.map((l) => l.key);
    expect(keys.includes("comms.labHolder")).toBe(true);
    expect(keys.includes("comms.labTier")).toBe(true);
    expect(keys.includes("comms.labQuiet")).toBe(true);
  });

  test("with a study on the bench, the hail names it", () => {
    const { s, a } = labStage(true);
    const r = routeCommsLine(callSign(a.name), ctx(s));
    const bench = r.lines.find((l) => l.key === "comms.labResearching");
    expect(bench).toBeDefined();
    expect(bench!.params?.tech).toBeDefined();
  });

  test('an addressed "status" — and an addressed research ask — get the house standing', () => {
    const { s, a } = labStage(true);
    const status = routeCommsLine(`${callSign(a.name)} status`, ctx(s));
    expect(status.handled).toBe(true);
    expect(status.lines.map((l) => l.key).includes("comms.labResearching")).toBe(true);
    const ask = routeCommsLine(`${callSign(a.name)} research`, ctx(s));
    expect(ask.handled).toBe(true);
    expect(ask.lines.map((l) => l.key).includes("comms.labHolder")).toBe(true);
  });

  test("an unaddressed research question is overheard by the Lab keeper", () => {
    const { s } = labStage(true);
    const r = routeCommsOverhear("research", ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines.map((l) => l.key).includes("comms.labResearching")).toBe(true);
  });

  test("no keeper posted: an unaddressed research question names the empty Lab post", () => {
    const st = baseState();
    const s = snap(st);
    expect(s.lab?.holder).toBeNull();
    const r = routeCommsOverhear("research", ctx(s));
    expect(r.handled).toBe(true);
    const line = r.lines.find((l) => l.key === "comms.fieldNoPost");
    expect(line).toBeDefined();
    expect(line!.params?.field).toBe("the Lab");
  });
});

// ===========================================================================
// THE BEACHHEAD FIELD (owner 2026-10-23: "make it happen, make it
// so") — the landing takes a commander, the Lab addition mirrored:
// he answers for the front's standing (bunkers held, columns on the
// road) read from real beachhead state. Presence only — no bend.
// ===========================================================================

describe("the Beachhead field — the commander of the landing", () => {
  function frontStage(held = 0, marching = 0, post = true) {
    const st = baseState();
    const { a, b } = twoHeroes(st);
    if (post) assignFieldHero(st, "beachhead", a.id);
    const own = st.gameId ?? "";
    const bunkers = Array.from({ length: held }, (_, i) => ({
      id: `bk-${i}`,
      controller: { colonyId: own, colonyName: own, worldId: "w" },
      garrison: null,
      conversion: null,
    }));
    const columns = Array.from({ length: marching }, (_, i) => ({
      id: `col-${i}`,
      owner: { colonyId: own, colonyName: own, worldId: "w" },
      parts: [],
      toBunkerId: "bk-0",
      intent: "garrison",
      fromX: 0,
      fromY: 1,
      departAt: NOW,
      arriveAt: NOW + 60_000,
    }));
    st.beachheads = [{ id: "bh-1", name: "First Strip", worldId: "w", sectors: [], bunkers, columns, columnSeq: marching, createdAt: NOW } as never];
    return { st, a, b, s: snap(st) };
  }

  test("the snapshot carries the front: commander, bunkers held, columns marching", () => {
    const { s, a } = frontStage(3, 2);
    expect(s.beachhead?.holder?.id).toBe(a.id);
    expect(s.beachhead?.held).toBe(3);
    expect(s.beachhead?.columnsMarching).toBe(2);
    const empty = frontStage(0, 0);
    expect(empty.s.beachhead?.held).toBe(0);
    expect(empty.s.beachhead?.columnsMarching).toBe(0);
  });

  test("a hail names the Beachhead and reads the front — commander, held, marching", () => {
    const { s, a } = frontStage(3, 2);
    const r = routeCommsLine(callSign(a.name), ctx(s));
    expect(r.handled).toBe(true);
    const hail = r.lines.find((l) => l.key === "comms.hailPosted");
    expect(hail?.params?.station).toBe("the Beachhead");
    const keys = r.lines.map((l) => l.key);
    expect(keys.includes("comms.beachheadHolder")).toBe(true);
    expect(keys.includes("comms.beachheadHeld")).toBe(true);
    expect(keys.includes("comms.beachheadMarching")).toBe(true);
    expect(r.lines.find((l) => l.key === "comms.beachheadHeld")?.params?.count).toBe("3");
  });

  test("an empty front reads its none line, and no marching line", () => {
    const { s, a } = frontStage(0, 0);
    const r = routeCommsLine(callSign(a.name), ctx(s));
    const keys = r.lines.map((l) => l.key);
    expect(keys.includes("comms.beachheadNone")).toBe(true);
    expect(keys.includes("comms.beachheadMarching")).toBe(false);
  });

  test('an addressed "status" — and an addressed front ask — get the front standing', () => {
    const { s, a } = frontStage(2, 0);
    const status = routeCommsLine(`${callSign(a.name)} status`, ctx(s));
    expect(status.handled).toBe(true);
    expect(status.lines.map((l) => l.key).includes("comms.beachheadHeld")).toBe(true);
    const ask = routeCommsLine(`${callSign(a.name)} beachhead`, ctx(s));
    expect(ask.handled).toBe(true);
    expect(ask.lines.map((l) => l.key).includes("comms.beachheadHolder")).toBe(true);
  });

  test("an unaddressed front question is overheard by the commander", () => {
    const { s } = frontStage(2, 1);
    const r = routeCommsOverhear("the front", ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines.map((l) => l.key).includes("comms.beachheadHeld")).toBe(true);
  });

  test("no commander posted: an unaddressed front question names the empty Beachhead post", () => {
    const { s } = frontStage(2, 0, false);
    expect(s.beachhead?.holder).toBeNull();
    const r = routeCommsOverhear("the front", ctx(s));
    expect(r.handled).toBe(true);
    const line = r.lines.find((l) => l.key === "comms.fieldNoPost");
    expect(line).toBeDefined();
    expect(line!.params?.field).toBe("the Beachhead");
  });
});

// ===========================================================================
// THE LECTURER REGRESSION (owner, Oct 23 2026 — his own hail "last
// lecture" died on his device as a field fallback). Root: the exact
// alias "last" matched at span 1 and the trailing word — "lecture",
// a dictation-clipped form of the hero's own name-tail "lecturer" —
// was treated as an order remainder no field could parse, so the
// hail died instead of the man answering. The ear now forgives the
// name: a remainder that is only the hero's own name finished
// crooked completes the hail. Real orders are untouched.
// ===========================================================================

describe("the Lecturer regression — the ear forgives the name", () => {
  function lecturerStage(post: boolean) {
    const st = baseState();
    const lec = escortCandidates(st).find((c) => c.id === "last-lecturer");
    if (!lec) throw new Error("fixture needs the Lecturer on the roster");
    if (post) assignFieldHero(st, "lab", lec.id);
    return { st, lec, s: snap(st) };
  }

  test('"last lecture" — the owner\'s exact failing hail — gets HIS answer from his post', () => {
    const { s, lec } = lecturerStage(true);
    const r = routeCommsLine("last lecture", ctx(s));
    expect(r.handled).toBe(true);
    const hail = r.lines.find((l) => l.key === "comms.hailPosted");
    expect(hail).toBeDefined();
    expect(hail!.speaker).toBe(lec.name);
    expect(hail!.params?.station).toBe("the Lab");
    expect(r.lines.map((l) => l.key).includes("comms.labHolder")).toBe(true);
    expect(r.lines.map((l) => l.key).includes("comms.fieldFallback")).toBe(false);
  });

  test("his short name hails him too — and the full name, as controls", () => {
    const { s, lec } = lecturerStage(true);
    for (const hail of ["Lecturer", "Last Lecturer", "The Last Lecturer"]) {
      const r = routeCommsLine(hail, ctx(s));
      expect(r.handled).toBe(true);
      const h = r.lines.find((l) => l.key === "comms.hailPosted");
      expect(h?.speaker).toBe(lec.name);
    }
  });

  test("unposted, the crooked hail still gets his own voice — the no-post answer, not an errand refusal", () => {
    const { s, lec } = lecturerStage(false);
    const r = routeCommsLine("last lecture", ctx(s));
    expect(r.handled).toBe(true);
    const line = r.lines.find((l) => l.key === "comms.hailNoPost");
    expect(line).toBeDefined();
    expect(line!.speaker).toBe(lec.name);
  });

  test("a real order after his name still routes as an order — the forgiveness is for names, not grammar", () => {
    const { s } = lecturerStage(true);
    const r = routeCommsLine("lecturer status", ctx(s));
    expect(r.handled).toBe(true);
    const keys = r.lines.map((l) => l.key);
    expect(keys.includes("comms.labHolder")).toBe(true);
    expect(keys.includes("comms.hailPosted")).toBe(false);
  });

  test("another hero's hail is not completed by the Lecturer's name — the check is the man's own name only", () => {
    const { s } = lecturerStage(true);
    const r = routeCommsLine("gadreel lecture", ctx(s));
    expect(r.handled).toBe(true);
    const line = r.lines[0];
    expect(line.key).toBe("comms.unpostedErrand");
    expect((line.speaker ?? "").includes("Gadreel")).toBe(true);
  });
});

// ===========================================================================
// FIELD-NAME HAILS (owner, Oct 23 2026 — "what if I just said Lab to
// comms?", then in his own words: "exploration to comms", "comms to
// exploration", "if I call for the globe or if I call for who's on
// the helm, somebody's got to jump"). The chair answers to its own
// name and its place-words; the keeper answers exactly as if hailed
// by name; a vacant chair answers honestly — never silence. Hero
// names keep priority: field resolution runs after every hero path.
// ===========================================================================

describe("field-name hails — the chair answers too", () => {
  function chairsStage() {
    const st = baseState();
    const cands = escortCandidates(st);
    const labKeeper = cands.find((c) => c.id === "last-lecturer")!;
    const helmKeeper = cands.find((c) => c.id === "gadreel")!;
    const exploreKeeper = cands.find((c) => c.id === "semira-revealer")!;
    assignFieldHero(st, "lab", labKeeper.id);
    assignFieldHero(st, "helm", helmKeeper.id);
    assignFieldHero(st, "exploration", exploreKeeper.id);
    return { st, labKeeper, helmKeeper, exploreKeeper, s: snap(st) };
  }

  test('"lab" bare — the Lab keeper answers as if hailed by name', () => {
    const { s, labKeeper } = chairsStage();
    const r = routeCommsLine("lab", ctx(s));
    expect(r.handled).toBe(true);
    const hail = r.lines.find((l) => l.key === "comms.hailPosted");
    expect(hail?.speaker).toBe(labKeeper.name);
    expect(hail?.params?.station).toBe("the Lab");
    expect(r.lines.map((l) => l.key).includes("comms.labHolder")).toBe(true);
  });

  test('"exploration" — the Exploration keeper answers', () => {
    const { s, exploreKeeper } = chairsStage();
    const r = routeCommsLine("exploration", ctx(s));
    expect(r.handled).toBe(true);
    const hail = r.lines.find((l) => l.key === "comms.hailPosted");
    expect(hail?.speaker).toBe(exploreKeeper.name);
    expect(hail?.params?.station).toBe("Exploration");
  });

  test("a vacant field hail gets the honest vacant answer — never silence", () => {
    const { s } = chairsStage(); // sanctuary and beachhead stand vacant here
    const r = routeCommsLine("beachhead", ctx(s));
    expect(r.handled).toBe(true);
    const line = r.lines.find((l) => l.key === "comms.fieldNoPost");
    expect(line).toBeDefined();
    expect(line!.params?.field).toBe("the Beachhead");
  });

  test('"exploration to comms" — the owner\'s framing resolves to the keeper', () => {
    const { s, exploreKeeper } = chairsStage();
    const r = routeCommsLine("exploration to comms", ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines.find((l) => l.key === "comms.hailPosted")?.speaker).toBe(exploreKeeper.name);
  });

  test('"comms to lab" — the mirrored framing resolves the same way', () => {
    const { s, labKeeper } = chairsStage();
    const r = routeCommsLine("comms to lab", ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines.find((l) => l.key === "comms.hailPosted")?.speaker).toBe(labKeeper.name);
  });

  test('"globe" — the place-word hails the Helm chair', () => {
    const { s, helmKeeper } = chairsStage();
    const r = routeCommsLine("globe", ctx(s));
    expect(r.handled).toBe(true);
    const hail = r.lines.find((l) => l.key === "comms.hailPosted");
    expect(hail?.speaker).toBe(helmKeeper.name);
    expect(hail?.params?.station).toBe("the Helm");
  });

  test('"who\'s on the helm" — the question is answered with the keeper and his post', () => {
    const { s, helmKeeper } = chairsStage();
    const r = routeCommsLine("who's on the helm", ctx(s));
    expect(r.handled).toBe(true);
    const hail = r.lines.find((l) => l.key === "comms.hailPosted");
    expect(hail?.speaker).toBe(helmKeeper.name);
    expect(hail?.params?.station).toBe("the Helm");
  });

  test('"who\'s on the lab" with the chair vacant — the honest vacant answer', () => {
    const st = baseState();
    const s = snap(st);
    const r = routeCommsLine("who's on the lab", ctx(s));
    expect(r.handled).toBe(true);
    const line = r.lines.find((l) => l.key === "comms.fieldNoPost");
    expect(line).toBeDefined();
    expect(line!.params?.field).toBe("the Lab");
  });

  test('"lab status" — a field word with a report remainder routes through the keeper\'s grammar', () => {
    const { s, labKeeper } = chairsStage();
    const r = routeCommsLine("lab status", ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines.map((l) => l.key).includes("comms.labHolder")).toBe(true);
    expect(r.lines[0]?.speaker).toBe(labKeeper.name);
  });

  test("hero names keep priority — a man's hail never resolves as a field hail", () => {
    const { s, labKeeper } = chairsStage();
    const r = routeCommsLine("lecturer", ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines.find((l) => l.key === "comms.hailPosted")?.speaker).toBe(labKeeper.name);
  });
});

// ===========================================================================
// CALL AND VERIFY (owner 2026-10-23 — "we can't just guess — call,
// verify"): players speak in slang and dictation mangles the rest, so
// where a line cannot be resolved the ear ASKS BACK instead of dying
// as silence. First behavior: the ambiguous name. "Syllabus" is
// answered by TWO heroes on the roster — The Chained Syllabus and
// Vesper the Syllabus — and yesterday that hail failed closed into
// nothing. Now the channel asks which one, naming both; the pick
// completes the hail; anything else drops the question.
// ===========================================================================

describe("CALL AND VERIFY — the ambiguous name asks which one", () => {
  function syllabiStage() {
    const st = baseState();
    const cands = escortCandidates(st);
    const chained = cands.find((c) => c.id === "chained-syllabus");
    const vesper = cands.find((c) => c.id === "vesper-syllabus");
    if (!chained || !vesper) throw new Error("fixture needs both Syllabi on the roster");
    return { st, chained, vesper, s: snap(st) };
  }

  test('"syllabus" asks which one — naming both — instead of silence', () => {
    const { s } = syllabiStage();
    const r = routeCommsLine("syllabus", ctx(s));
    expect(r.handled).toBe(true);
    expect(r.execute).toBeUndefined();
    const ask = r.lines.find((l) => l.key === "comms.clarify.which");
    expect(ask).toBeDefined();
    expect(ask!.heard).toBe(true);
    expect(ask!.params?.word).toBe("Syllabus");
    expect(ask!.params?.a).toBe("The Chained Syllabus");
    expect(ask!.params?.b).toBe("Vesper the Syllabus");
    const p = r.pending as CommsPending;
    expect(p.kind).toBe("clarifyPick");
    if (p.kind === "clarifyPick") {
      expect(p.candidateIds).toEqual(["chained-syllabus", "vesper-syllabus"]);
      expect(p.rest).toEqual([]);
    }
  });

  test("the pick completes the hail — each distinguishing word lands on its own man", () => {
    const { s, chained, vesper } = syllabiStage();
    const ask = routeCommsLine("syllabus", ctx(s));
    const pending = ask.pending as CommsPending;

    const toVesper = routeCommsLine("vesper", ctx(s, { pending }));
    expect(toVesper.handled).toBe(true);
    expect(toVesper.lines[0].key).toBe("comms.hailNoPost");
    expect(toVesper.lines[0].speaker).toBe(vesper.name);
    expect(toVesper.pending).toBe(null);

    const toChained = routeCommsLine("the chained one", ctx(s, { pending }));
    expect(toChained.handled).toBe(true);
    expect(toChained.lines[0].key).toBe("comms.hailNoPost");
    expect(toChained.lines[0].speaker).toBe(chained.name);
    expect(toChained.pending).toBe(null);
  });

  test("a pick with a remainder completes the WHOLE hail — his station answers the rest", () => {
    const { st, chained } = syllabiStage();
    assignFieldHero(st, "lab", chained.id);
    const s = snap(st);
    const ask = routeCommsLine("syllabus status", ctx(s));
    expect(ask.lines[0].key).toBe("comms.clarify.which");
    const p = ask.pending as CommsPending;
    expect(p.kind).toBe("clarifyPick");
    if (p.kind === "clarifyPick") expect(p.rest).toEqual(["status"]);

    const done = routeCommsLine("chained", ctx(s, { pending: p }));
    expect(done.handled).toBe(true);
    expect(done.lines.map((l) => l.key).includes("comms.labHolder")).toBe(true);
    expect(done.lines[0].speaker).toBe(chained.name);
  });

  test("an unrelated next line drops the question — it routes fresh, nothing sticky", () => {
    const { s } = syllabiStage();
    const ask = routeCommsLine("syllabus", ctx(s));
    const pending = ask.pending as CommsPending;
    const other = routeCommsLine("gadreel", ctx(s, { pending }));
    expect(other.handled).toBe(true);
    expect(other.lines[0].key).toBe("comms.hailNoPost");
    expect(other.lines[0].speaker).toBe("Gadreel, the Wall of God");
    expect(other.pending).toBe(null);
  });

  test("the shared word again picks nobody — it asks again rather than guessing", () => {
    const { s } = syllabiStage();
    const ask = routeCommsLine("syllabus", ctx(s));
    const again = routeCommsLine("syllabus", ctx(s, { pending: ask.pending as CommsPending }));
    expect(again.handled).toBe(true);
    expect(again.lines[0].key).toBe("comms.clarify.which");
    expect((again.pending as CommsPending).kind).toBe("clarifyPick");
  });

  test("the window closed — the question is a corpse and clears like every pending", () => {
    const { s } = syllabiStage();
    const ask = routeCommsLine("syllabus", ctx(s));
    const late = routeCommsLine("vesper", ctx(s, {
      pending: ask.pending as CommsPending,
      channelOpen: false,
    }));
    expect(late.pending).toBe(null);
    // "vesper" as a fresh line is a plain hail in its own right.
    expect(late.lines[0].key).toBe("comms.hailNoPost");
  });
});

// ===========================================================================
// CALL AND VERIFY, second behavior: the near-miss. A name garbled past
// the name-completion tolerance, an order word mangled — the line
// nearly resolves and today dies. Now the man it most likely meant
// asks back with what he heard; an affirmation (the broad slang set)
// routes the corrected line as if the original had resolved — and a
// state-changing order inside it STILL lands as a Go Protocol
// readback, never as an execution. A denial clears it politely;
// anything else drops it after one turn.
// ===========================================================================

describe("CALL AND VERIFY — the near-miss asks back", () => {
  test("a mangled order word: the keeper asks what he heard — nothing runs on the guess", () => {
    const { a, s } = explorationStage();
    const r = routeCommsLine(`${callSign(a.name)}, advanse weapons`, ctx(s));
    expect(r.handled).toBe(true);
    expect(r.execute).toBeUndefined();
    const ask = r.lines.find((l) => l.key === "comms.clarify.ask");
    expect(ask).toBeDefined();
    expect(ask!.speaker).toBe(a.name);
    expect(ask!.params?.heard).toBe(`${callSign(a.name)} advance weapons`);
    const p = r.pending as CommsPending;
    expect(p.kind).toBe("clarifyConfirm");
  });

  test("affirm in slang ('yep') — the order lands as a READBACK, and only its own Go executes", () => {
    const { a, s } = explorationStage();
    const ask = routeCommsLine(`${callSign(a.name)}, advanse weapons`, ctx(s));
    const pending = ask.pending as CommsPending;

    const yes = routeCommsLine("yep", ctx(s, { pending }));
    expect(yes.handled).toBe(true);
    expect(yes.lines[0].key).toBe("comms.readbackAdvance");
    expect(yes.execute).toBeUndefined(); // NOT executed — the Go Protocol still stands
    const rb = yes.pending as CommsPending;
    expect(rb.kind).toBe("readback");

    const go = routeCommsLine("go", ctx(s, { pending: rb }));
    expect(go.execute).toEqual([{ type: "advance", techId: "w1", leaderId: "ld-comms" }]);
  });

  test("deny ('negative') — cleared politely, nothing executed, nothing pending", () => {
    const { a, s } = explorationStage();
    const ask = routeCommsLine(`${callSign(a.name)}, advanse weapons`, ctx(s));
    const no = routeCommsLine("negative", ctx(s, { pending: ask.pending as CommsPending }));
    expect(no.handled).toBe(true);
    expect(no.lines[0].key).toBe("comms.clarify.denied");
    expect(no.lines[0].speaker).toBe(a.name);
    expect(no.execute).toBeUndefined();
    expect(no.pending).toBe(null);
  });

  test("an unrelated next line drops the guess and processes normally", () => {
    const { a, b, s } = explorationStage();
    const ask = routeCommsLine(`${callSign(a.name)}, advanse weapons`, ctx(s));
    const other = routeCommsLine(callSign(b.name), ctx(s, { pending: ask.pending as CommsPending }));
    expect(other.handled).toBe(true);
    expect(other.lines[0].key).toBe("comms.hailNoPost");
    expect(other.pending).toBe(null);
    expect(other.execute).toBeUndefined();
  });

  test("a garbled name past forgiveness: the man himself asks — affirm completes the hail at once", () => {
    const { s, vesper } = (() => {
      const st = baseState();
      const v = escortCandidates(st).find((c) => c.id === "vesper-syllabus");
      if (!v) throw new Error("fixture needs Vesper");
      return { s: snap(st), vesper: v };
    })();
    const ask = routeCommsLine("vesperr", ctx(s));
    expect(ask.handled).toBe(true);
    const line = ask.lines.find((l) => l.key === "comms.clarify.ask");
    expect(line).toBeDefined();
    expect(line!.speaker).toBe(vesper.name);
    expect(line!.params?.heard).toBe("vesper");

    const yes = routeCommsLine("uh huh", ctx(s, { pending: ask.pending as CommsPending }));
    expect(yes.handled).toBe(true);
    expect(yes.lines[0].key).toBe("comms.hailNoPost"); // read-only: completes on affirmation
    expect(yes.lines[0].speaker).toBe(vesper.name);
    expect(yes.pending).toBe(null);
  });

  test("a mangled field word with the action clean: the chair's keeper asks", () => {
    const { a, s } = explorationStage();
    const ask = routeCommsLine("explorashon, advance weapons research", ctx(s));
    expect(ask.handled).toBe(true);
    const line = ask.lines.find((l) => l.key === "comms.clarify.ask");
    expect(line).toBeDefined();
    expect(line!.speaker).toBe(a.name);
    const yes = routeCommsLine("aye", ctx(s, { pending: ask.pending as CommsPending }));
    expect(yes.lines[0].key).toBe("comms.readbackAdvance");
    expect(yes.execute).toBeUndefined();
  });

  test("honest business is untouched — the fallback still answers unknown errands in one line", () => {
    const { a, s } = explorationStage();
    const r = routeCommsLine(`${callSign(a.name)}, bake me a cake`, ctx(s));
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("comms.fieldFallback");
    expect(r.pending ?? null).toBe(null);
  });

  test("a name not on the roster still fails closed — no guess is invented for it", () => {
    const { s } = explorationStage();
    const r = routeCommsLine("zebediah", ctx(s));
    expect(r.handled).toBe(false);
    expect(r.lines).toEqual([]);
  });
});

// ===========================================================================
// CALL AND VERIFY, third behavior: the can't-parse acknowledgment. A
// line nothing can claim — no hail, no field, no guess worth asking
// about — used to die as a silent "not heard" mark on the desk path.
// Now the channel answers out loud from a rotating pool: honest that
// nothing was understood, never pretending an order was taken, and
// never the same line twice in a row.
// ===========================================================================

describe("CALL AND VERIFY — the can't-parse line gets an answer, not silence", () => {
  test("the acknowledgment is spoken (heard) and voiced by a posted keeper", () => {
    const { a, s } = explorationStage();
    const r = routeCommsUnheard(ctx(s), 0);
    expect(r.handled).toBe(true);
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0].heard).toBe(true);
    expect(r.lines[0].key).toBe(COMMS_UNHEARD_KEYS[0]);
    expect(r.lines[0].speaker).toBe(a.name); // the exploration keeper answers
    expect(r.execute).toBeUndefined();
  });

  test("with nobody posted, the channel itself answers — still spoken, still honest", () => {
    const st = baseState();
    const s = snap(st);
    const r = routeCommsUnheard(ctx(s), 0);
    expect(r.handled).toBe(true);
    expect(r.lines[0].speaker).toBe(null);
    expect(r.lines[0].heard).toBe(true);
  });

  test("rotation: consecutive variants never repeat — across the whole pool and the wrap", () => {
    const { s } = explorationStage();
    const keys = Array.from({ length: COMMS_UNHEARD_KEYS.length * 2 }, (_, v) =>
      routeCommsUnheard(ctx(s), v).lines[0].key,
    );
    for (let i = 1; i < keys.length; i++) {
      expect(keys[i]).not.toBe(keys[i - 1]);
    }
    // The first pool-length variants cover the whole pool exactly once.
    expect(new Set(keys.slice(0, COMMS_UNHEARD_KEYS.length)).size).toBe(COMMS_UNHEARD_KEYS.length);
    // …and the owner's own line is in the pool.
    expect(COMMS_UNHEARD_KEYS.includes("comms.unheard.1")).toBe(true);
  });

  test("pure gibberish still fails closed at the router — the ack is a host step, not a claim", () => {
    const { s } = explorationStage();
    const r = routeCommsLine("blargh zibble womp", ctx(s));
    expect(r.handled).toBe(false);
    expect(r.execute).toBeUndefined();
  });
});
