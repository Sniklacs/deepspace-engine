// voice-command.test.ts — BATTLE VOICE COMMAND v1 parser proof
// (owner 2026-10-22). Every grammar example from the design packet, in
// every shipped language, parsed to the right standing order; garbage and
// ambiguity yield NO order (a misheard order must never move troops); and
// UNIVERSAL ADDRESSABILITY: a squad with an arbitrary player-given name —
// not a call-sign from any list — accepts orders by that name, because
// names resolve from the live roster handed to the parser.
// Run: bun test site/src/game/war/voice-command.test.ts

import { describe, expect, test } from "bun:test";
import { parseVoiceCommand, type VoiceSquadRef } from "./voice-command";
import {
  createVoiceRecognizer,
  speechLangFor,
  type SpeechRecognitionCtor,
  type SpeechRecognitionLike,
  type SpeechResultEventLike,
} from "./voice-recognizer";

/** The scene's standing roster (buildSquads names), ids A0..A4. */
const ROSTER: VoiceSquadRef[] = [
  { id: "A0", name: "Squad 1 — Main" },
  { id: "A1", name: "Squad 2 — Flank L" },
  { id: "A2", name: "Squad 3 — Flank R" },
  { id: "A3", name: "Squad 4 — Rear" },
  { id: "A4", name: "Squad 5 — Reserve" },
];

describe("english grammar — the packet examples", () => {
  test("'Squad 1, advance 20 paces' → move north 20", () => {
    const r = parseVoiceCommand("Squad 1, advance 20 paces", "en", ROSTER, null);
    expect(r.heard).toBe(true);
    expect(r.orders).toEqual([
      { kind: "move", squadId: "A0", squadName: "Squad 1 — Main", dir: "north", paces: 20 },
    ]);
  });

  test("'Delta squad, hold fast and cover Alpha squad' → hold + cover", () => {
    const roster: VoiceSquadRef[] = [
      { id: "D1", name: "Delta" },
      { id: "D2", name: "Alpha" },
    ];
    const r = parseVoiceCommand("Delta squad, hold fast and cover Alpha squad", "en", roster, null);
    expect(r.heard).toBe(true);
    expect(r.orders).toEqual([
      { kind: "hold", squadId: "D1", squadName: "Delta" },
      { kind: "cover", squadId: "D1", squadName: "Delta", targetId: "D2", targetName: "Alpha" },
    ]);
  });

  test("'Dictator squad — set siege distance maximum, fire at will' → siege clause recognized-but-unavailable + weapons free", () => {
    const roster: VoiceSquadRef[] = [{ id: "X1", name: "Dictator" }];
    const r = parseVoiceCommand(
      "Dictator squad — set siege distance maximum, fire at will",
      "en",
      roster,
      null,
    );
    expect(r.heard).toBe(true);
    expect(r.orders).toEqual([
      { kind: "fireFree", squadId: "X1", squadName: "Dictator" },
      { kind: "siegeUnavailable", squadId: "X1", squadName: "Dictator", band: "max" },
    ]);
  });

  test("'Frank, left' → the named squad moves west, default paces", () => {
    const roster: VoiceSquadRef[] = [{ id: "F1", name: "Frank" }];
    const r = parseVoiceCommand("Frank, left", "en", roster, null);
    expect(r.orders).toEqual([
      { kind: "move", squadId: "F1", squadName: "Frank", dir: "west", paces: 20 },
    ]);
  });

  test("'North, 10 paces' → the SELECTED squad moves north 10", () => {
    const r = parseVoiceCommand("North, 10 paces", "en", ROSTER, "A2");
    expect(r.orders).toEqual([
      { kind: "move", squadId: "A2", squadName: "Squad 3 — Flank R", dir: "north", paces: 10 },
    ]);
  });

  test("number words: 'Squad 2, advance twenty five paces' → 25", () => {
    const r = parseVoiceCommand("Squad 2, advance twenty five paces", "en", ROSTER, null);
    expect(r.orders).toEqual([
      { kind: "move", squadId: "A1", squadName: "Squad 2 — Flank L", dir: "north", paces: 25 },
    ]);
  });

  test("'Squad 4, fall back 15 paces' → fallback 15; 'Squad 5, hold' → hold; 'Squad 3, fire at will' → fireFree", () => {
    expect(parseVoiceCommand("Squad 4, fall back 15 paces", "en", ROSTER, null).orders).toEqual([
      { kind: "fallback", squadId: "A3", squadName: "Squad 4 — Rear", paces: 15 },
    ]);
    expect(parseVoiceCommand("Squad 5, hold position", "en", ROSTER, null).orders).toEqual([
      { kind: "hold", squadId: "A4", squadName: "Squad 5 — Reserve" },
    ]);
    expect(parseVoiceCommand("Squad 3, fire at will", "en", ROSTER, null).orders).toEqual([
      { kind: "fireFree", squadId: "A2", squadName: "Squad 3 — Flank R" },
    ]);
  });

  test("call-sign address: 'Flank L, advance' → Squad 2; 'Reserve, hold' → Squad 5", () => {
    const flank = parseVoiceCommand("Flank L, advance 10 paces", "en", ROSTER, null).orders[0];
    expect(flank.kind).toBe("move");
    expect(flank.kind === "move" ? flank.squadId : null).toBe("A1");
    expect(parseVoiceCommand("Reserve, hold", "en", ROSTER, null).orders).toEqual([
      { kind: "hold", squadId: "A4", squadName: "Squad 5 — Reserve" },
    ]);
  });
});

describe("universal addressability (owner 2026-10-22)", () => {
  test("a squad with an arbitrary player-given name accepts a valid order by that name", () => {
    const roster: VoiceSquadRef[] = [
      { id: "P1", name: "Tempest" },
      { id: "P2", name: "Hans's Hammers" },
      { id: "P3", name: "Squad 1 — Main" },
    ];
    expect(parseVoiceCommand("Tempest, advance 30 paces", "en", roster, null).orders).toEqual([
      { kind: "move", squadId: "P1", squadName: "Tempest", dir: "north", paces: 30 },
    ]);
    expect(parseVoiceCommand("Hans's Hammers, hold fast", "en", roster, null).orders).toEqual([
      { kind: "hold", squadId: "P2", squadName: "Hans's Hammers" },
    ]);
    // …and the oddly-named squad can be a cover TARGET too.
    expect(parseVoiceCommand("Squad 1, cover Tempest", "en", roster, null).orders).toEqual([
      {
        kind: "cover",
        squadId: "P3",
        squadName: "Squad 1 — Main",
        targetId: "P1",
        targetName: "Tempest",
      },
    ]);
  });

  test("two squads sharing one name → the name is a guess → not heard", () => {
    const roster: VoiceSquadRef[] = [
      { id: "P1", name: "Tempest" },
      { id: "P2", name: "Tempest" },
    ];
    const r = parseVoiceCommand("Tempest, advance", "en", roster, null);
    expect(r.heard).toBe(false);
    expect(r.orders).toEqual([]);
  });
});

describe("fail closed — garbage and ambiguity give NO order", () => {
  const cases: [string, string | null][] = [
    ["blargle wumpus snizzle", null], // garbage
    ["", null], // silence
    ["Squad 1", null], // a name with no verb is not an order
    ["advance 20 paces", null], // a verb with nobody to give it to
    ["Squad 1, advance north south", null], // two directions
    ["Squad 1, advance 20 30 paces", null], // two distances
    ["Squad 1, advance and fall back", null], // advance AND fall back
    ["Squad 1, cover", null], // cover WHOM?
    ["the weather is nice today", null], // small talk
  ];
  for (const [line, sel] of cases) {
    test(`not heard: "${line}"`, () => {
      const r = parseVoiceCommand(line, "en", ROSTER, sel);
      expect(r.heard).toBe(false);
      expect(r.orders).toEqual([]);
    });
  }
});

describe("español", () => {
  test("'Escuadrón 1, avanzad 20 pasos' → move north 20", () => {
    const r = parseVoiceCommand("Escuadrón 1, avanzad 20 pasos", "es", ROSTER, null);
    expect(r.orders).toEqual([
      { kind: "move", squadId: "A0", squadName: "Squad 1 — Main", dir: "north", paces: 20 },
    ]);
  });
  test("'Escuadrón 2, mantened la posición' → hold; 'Escuadrón 3, retroceded diez pasos' → fallback 10 (word number)", () => {
    expect(parseVoiceCommand("Escuadrón 2, mantened la posición", "es", ROSTER, null).orders).toEqual([
      { kind: "hold", squadId: "A1", squadName: "Squad 2 — Flank L" },
    ]);
    expect(parseVoiceCommand("Escuadrón 3, retroceded diez pasos", "es", ROSTER, null).orders).toEqual([
      { kind: "fallback", squadId: "A2", squadName: "Squad 3 — Flank R", paces: 10 },
    ]);
  });
  test("'Escuadrón 1, cubrid al escuadrón 2' → cover; 'fuego a discreción' → fireFree", () => {
    expect(parseVoiceCommand("Escuadrón 1, cubrid al escuadrón 2", "es", ROSTER, null).orders).toEqual([
      { kind: "cover", squadId: "A0", squadName: "Squad 1 — Main", targetId: "A1", targetName: "Squad 2 — Flank L" },
    ]);
    expect(parseVoiceCommand("Escuadrón 4, fuego a discreción", "es", ROSTER, null).orders).toEqual([
      { kind: "fireFree", squadId: "A3", squadName: "Squad 4 — Rear" },
    ]);
  });
  test("garbage → not heard", () => {
    expect(parseVoiceCommand("me gusta el queso", "es", ROSTER, null).heard).toBe(false);
  });
});

describe("português (BR)", () => {
  test("'Esquadrão 1, avancem 20 passos' → move north 20", () => {
    const r = parseVoiceCommand("Esquadrão 1, avancem 20 passos", "pt-BR", ROSTER, null);
    expect(r.orders).toEqual([
      { kind: "move", squadId: "A0", squadName: "Squad 1 — Main", dir: "north", paces: 20 },
    ]);
  });
  test("'Esquadrão 5, mantenham a posição' → hold; 'Esquadrão 2, recuem quinze passos' → fallback 15", () => {
    expect(parseVoiceCommand("Esquadrão 5, mantenham a posição", "pt-BR", ROSTER, null).orders).toEqual([
      { kind: "hold", squadId: "A4", squadName: "Squad 5 — Reserve" },
    ]);
    expect(parseVoiceCommand("Esquadrão 2, recuem quinze passos", "pt-BR", ROSTER, null).orders).toEqual([
      { kind: "fallback", squadId: "A1", squadName: "Squad 2 — Flank L", paces: 15 },
    ]);
  });
  test("'Esquadrão 3, fogo à vontade' → fireFree; garbage → not heard", () => {
    expect(parseVoiceCommand("Esquadrão 3, fogo à vontade", "pt-BR", ROSTER, null).orders).toEqual([
      { kind: "fireFree", squadId: "A2", squadName: "Squad 3 — Flank R" },
    ]);
    expect(parseVoiceCommand("o céu está azul", "pt-BR", ROSTER, null).heard).toBe(false);
  });
});

describe("русский", () => {
  test("'Отряд 1, вперёд 20 шагов' → move north 20", () => {
    const r = parseVoiceCommand("Отряд 1, вперёд 20 шагов", "ru", ROSTER, null);
    expect(r.orders).toEqual([
      { kind: "move", squadId: "A0", squadName: "Squad 1 — Main", dir: "north", paces: 20 },
    ]);
  });
  test("'Отряд 2, держите позицию' → hold; 'Отряд 3, отступайте десять шагов' → fallback 10", () => {
    expect(parseVoiceCommand("Отряд 2, держите позицию", "ru", ROSTER, null).orders).toEqual([
      { kind: "hold", squadId: "A1", squadName: "Squad 2 — Flank L" },
    ]);
    expect(parseVoiceCommand("Отряд 3, отступайте десять шагов", "ru", ROSTER, null).orders).toEqual([
      { kind: "fallback", squadId: "A2", squadName: "Squad 3 — Flank R", paces: 10 },
    ]);
  });
  test("'Отряд 1, прикройте отряд 2' → cover; 'Отряд 4, открыть огонь' → fireFree; garbage → not heard", () => {
    expect(parseVoiceCommand("Отряд 1, прикройте отряд 2", "ru", ROSTER, null).orders).toEqual([
      { kind: "cover", squadId: "A0", squadName: "Squad 1 — Main", targetId: "A1", targetName: "Squad 2 — Flank L" },
    ]);
    expect(parseVoiceCommand("Отряд 4, открыть огонь", "ru", ROSTER, null).orders).toEqual([
      { kind: "fireFree", squadId: "A3", squadName: "Squad 4 — Rear" },
    ]);
    expect(parseVoiceCommand("сегодня хорошая погода", "ru", ROSTER, null).heard).toBe(false);
  });
});

describe("فارسی", () => {
  test("'جوخه ۱، پیشروی کنید ۲۰ گام' → move north 20 (Persian digits fold)", () => {
    const r = parseVoiceCommand("جوخه ۱، پیشروی کنید ۲۰ گام", "fa", ROSTER, null);
    expect(r.orders).toEqual([
      { kind: "move", squadId: "A0", squadName: "Squad 1 — Main", dir: "north", paces: 20 },
    ]);
  });
  test("'جوخه ۲، نگه دارید' → hold; 'جوخه ۳، عقب‌نشینی کنید ده گام' → fallback 10 (word number, ZWNJ folds)", () => {
    expect(parseVoiceCommand("جوخه ۲، نگه دارید", "fa", ROSTER, null).orders).toEqual([
      { kind: "hold", squadId: "A1", squadName: "Squad 2 — Flank L" },
    ]);
    expect(parseVoiceCommand("جوخه ۳، عقب‌نشینی کنید ده گام", "fa", ROSTER, null).orders).toEqual([
      { kind: "fallback", squadId: "A2", squadName: "Squad 3 — Flank R", paces: 10 },
    ]);
  });
  test("'جوخه ۴، آتش به اختیار' → fireFree; garbage → not heard", () => {
    expect(parseVoiceCommand("جوخه ۴، آتش به اختیار", "fa", ROSTER, null).orders).toEqual([
      { kind: "fireFree", squadId: "A3", squadName: "Squad 4 — Rear" },
    ]);
    expect(parseVoiceCommand("امروز هوا خوب است", "fa", ROSTER, null).heard).toBe(false);
  });
});

describe("mic lane — recognizer factory with a stubbed constructor", () => {
  class StubRec implements SpeechRecognitionLike {
    lang = "";
    interimResults = false;
    continuous = false;
    maxAlternatives = 0;
    onresult: SpeechRecognitionLike["onresult"] = null;
    onerror: SpeechRecognitionLike["onerror"] = null;
    onend: SpeechRecognitionLike["onend"] = null;
    started = false;
    start() {
      this.started = true;
    }
    stop() {}
    emitFinal(transcript: string) {
      const results = [{ isFinal: true, 0: { transcript }, length: 1 }] as unknown as SpeechResultEventLike["results"];
      this.onresult?.({ resultIndex: 0, results });
    }
  }

  test("BCP-47 mapping follows the game language", () => {
    expect(speechLangFor("en")).toBe("en-US");
    expect(speechLangFor("es")).toBe("es-ES");
    expect(speechLangFor("pt-BR")).toBe("pt-BR");
    expect(speechLangFor("ru")).toBe("ru-RU");
    expect(speechLangFor("fa")).toBe("fa-IR");
  });

  test("no constructor → null (the console then points at the typed lane)", () => {
    expect(createVoiceRecognizer("en", () => {}, () => {}, null)).toBeNull();
  });

  test("a stubbed final transcript flows to onTranscript and ends the session once", () => {
    let stub: StubRec | null = null;
    const Ctor = class extends StubRec {
      constructor() {
        super();
        stub = this;
      }
    } as unknown as SpeechRecognitionCtor;
    const heard: string[] = [];
    let dones = 0;
    const rec = createVoiceRecognizer("fa", (t) => heard.push(t), () => dones++, Ctor);
    expect(rec).not.toBeNull();
    rec!.start();
    expect(stub!.started).toBe(true);
    expect(stub!.lang).toBe("fa-IR"); // recognizer speaks the player's language
    expect(stub!.continuous).toBe(false); // push-to-talk: never an open mic
    stub!.emitFinal("جوخه ۱ پیشروی کنید");
    expect(heard).toEqual(["جوخه ۱ پیشروی کنید"]);
    expect(dones).toBe(1);
    // …and the transcript parses through the same grammar as a typed line.
    const parsed = parseVoiceCommand(heard[0], "fa", ROSTER, null);
    expect(parsed.orders[0].kind).toBe("move");
    expect(parsed.orders[0].kind === "move" ? parsed.orders[0].squadId : null).toBe("A0");
  });
});

describe("ALL SQUADS — the collective address (owner 2026-11-10)", () => {
  test("'all squads charge the line' fans out to every squad, per-squad receipts in the orders", () => {
    const r = parseVoiceCommand("all squads charge the line", "en", ROSTER, null);
    expect(r.heard).toBe(true);
    expect(r.collective).toBe(true);
    expect(r.orders).toHaveLength(ROSTER.length);
    expect(r.orders.map((o) => (o.kind === "helm" || o.kind === "commands" || o.kind === "reinforcements" ? null : o.squadId))).toEqual(ROSTER.map((s) => s.id));
    expect(r.orders.every((o) => o.kind === "charge")).toBe(true);
    expect(r.orders.map((o) => (o.kind === "helm" || o.kind === "commands" || o.kind === "reinforcements" ? null : o.squadName))).toEqual(ROSTER.map((s) => s.name));
  });

  test("'all squads, weapons free' fans out fireFree to every squad", () => {
    const r = parseVoiceCommand("all squads, weapons free", "en", ROSTER, null);
    expect(r.heard).toBe(true);
    expect(r.orders).toHaveLength(ROSTER.length);
    expect(r.orders.every((o) => o.kind === "fireFree")).toBe(true);
  });

  test("'all squads advance 20 paces' fans out the move with its distance", () => {
    const r = parseVoiceCommand("all squads advance 20 paces", "en", ROSTER, null);
    expect(r.heard).toBe(true);
    expect(r.orders).toHaveLength(ROSTER.length);
    expect(
      r.orders.every((o) => o.kind === "move" && o.paces === 20),
    ).toBe(true);
  });

  test("the tolerant ear hears it fuzzy: 'all scott charge the line'", () => {
    // "scott" is the ear's own squad garble — repaired to "squads",
    // whose plural the collective grammar carries via the singular.
    const r = parseVoiceCommand("all scott charge the line", "en", ROSTER, null);
    expect(r.heard).toBe(true);
    expect(r.collective).toBe(true);
    expect(r.orders).toHaveLength(ROSTER.length);
  });

  test("'every squad weapons free' — the second alias fans out too", () => {
    const r = parseVoiceCommand("every squad weapons free", "en", ROSTER, null);
    expect(r.heard).toBe(true);
    expect(r.orders.every((o) => o.kind === "fireFree")).toBe(true);
    expect(r.orders).toHaveLength(ROSTER.length);
  });

  test("collective + a named squad is a contradiction — fails closed", () => {
    const r = parseVoiceCommand("all squads squad 2 charge the line", "en", ROSTER, null);
    expect(r.heard).toBe(false);
    expect(r.orders).toEqual([]);
  });

  test("a collective cover has no single target — refused whole", () => {
    const r = parseVoiceCommand("all squads cover squad 1", "en", ROSTER, null);
    expect(r.heard).toBe(false);
    expect(r.orders).toEqual([]);
  });

  test("collective garbage still executes nothing", () => {
    const r = parseVoiceCommand("all squads blorp the fnord", "en", ROSTER, null);
    expect(r.heard).toBe(false);
    expect(r.orders).toEqual([]);
  });
});

describe("the honest refusal — echo + nearest-order chips (Nov 10 2026)", () => {
  test("a refused line echoes what was heard and offers the nearest orders", () => {
    // Two directions = ambiguity = refused by the strict parser — the
    // refusal must still show the commander what was heard and point
    // at the charge he nearly gave.
    const r = parseVoiceCommand("squad 1 charge the line north and south", "en", ROSTER, null);
    expect(r.heard).toBe(false);
    expect(r.orders).toEqual([]);
    expect(r.heardText).toBe("squad 1 charge the line north and south");
    expect((r.suggestions ?? []).length).toBeGreaterThan(0);
    expect((r.suggestions ?? []).join(" ")).toContain("charge");
  });

  test("pure garbage earns no chips and executes nothing", () => {
    const r = parseVoiceCommand("zanzibar quantum waffles everywhere", "en", ROSTER, null);
    expect(r.heard).toBe(false);
    expect(r.orders).toEqual([]);
    expect(r.suggestions ?? []).toEqual([]);
  });

  test("every chip offered anywhere re-parses as a real order through the same parser", () => {
    const lines = [
      "squad 1 charge the line north and south",
      "squad 1 hold north and south",
      "squad 1 advance north and south",
      "all squads charge the line north and south",
      "squad 1 charge the line 20 paces 30 paces",
    ];
    let chips = 0;
    for (const line of lines) {
      const r = parseVoiceCommand(line, "en", ROSTER, null);
      expect(r.heard).toBe(false);
      for (const chip of r.suggestions ?? []) {
        chips += 1;
        const rr = parseVoiceCommand(chip, "en", ROSTER, null);
        expect(rr.heard).toBe(true);
        expect(rr.orders.length).toBeGreaterThan(0);
      }
    }
    expect(chips).toBeGreaterThan(0);
  });
});

describe("recognizer honesty — every session death speaks (Nov 10 2026)", () => {
  class StubRec2 implements SpeechRecognitionLike {
    lang = "";
    interimResults = false;
    continuous = false;
    maxAlternatives = 0;
    onresult: SpeechRecognitionLike["onresult"] = null;
    onerror: SpeechRecognitionLike["onerror"] = null;
    onend: SpeechRecognitionLike["onend"] = null;
    start() {}
    stop() {}
    emitError(error: string) {
      this.onerror?.({ error });
    }
    emitEnd() {
      this.onend?.();
    }
  }
  const mkCtor = (box: { stub: StubRec2 | null }) =>
    class extends StubRec2 {
      constructor() {
        super();
        box.stub = this;
      }
    } as unknown as SpeechRecognitionCtor;

  test("a session ending with no result and no error reports onNoResult — never silence", () => {
    const box: { stub: StubRec2 | null } = { stub: null };
    let noResult = 0;
    let dones = 0;
    const rec = createVoiceRecognizer("en", () => {}, () => dones++, mkCtor(box), undefined, {
      onNoResult: () => noResult++,
    });
    rec!.start();
    box.stub!.emitEnd(); // Chrome's silent timeout end
    expect(noResult).toBe(1);
    expect(dones).toBe(1);
  });

  test("a network death reports kind 'network', and no-result stays quiet (the error already spoke)", () => {
    const box: { stub: StubRec2 | null } = { stub: null };
    const kinds: string[] = [];
    let noResult = 0;
    const rec = createVoiceRecognizer(
      "en",
      () => {},
      () => {},
      mkCtor(box),
      (k) => kinds.push(k),
      { onNoResult: () => noResult++ },
    );
    rec!.start();
    box.stub!.emitError("network");
    box.stub!.emitEnd();
    expect(kinds).toEqual(["network"]);
    expect(noResult).toBe(0);
  });

  test("a no-speech death reports kind 'no-speech'", () => {
    const box: { stub: StubRec2 | null } = { stub: null };
    const kinds: string[] = [];
    const rec = createVoiceRecognizer("en", () => {}, () => {}, mkCtor(box), (k) => kinds.push(k), {});
    rec!.start();
    box.stub!.emitError("no-speech");
    expect(kinds).toEqual(["no-speech"]);
  });

  test("a manual stop reports nothing at all", () => {
    const box: { stub: StubRec2 | null } = { stub: null };
    let noResult = 0;
    const kinds: string[] = [];
    const rec = createVoiceRecognizer("en", () => {}, () => {}, mkCtor(box), (k) => kinds.push(k), {
      onNoResult: () => noResult++,
    });
    rec!.start();
    rec!.stop();
    box.stub!.emitEnd();
    expect(noResult).toBe(0);
    expect(kinds).toEqual([]);
  });
});

describe("the two canonical orders (owner 2026-10-22)", () => {
  test("en: 'Squad 1, charge the line' → charge (the receipt names the breakthrough)", () => {
    const r = parseVoiceCommand("Squad 1, charge the line", "en", ROSTER, null);
    expect(r.orders).toEqual([{ kind: "charge", squadId: "A0", squadName: "Squad 1 — Main" }]);
  });
  test("en: 'Squad 1, advance within weapons range and open fire' → ONE advanceFire order", () => {
    const r = parseVoiceCommand("Squad 1, advance within weapons range and open fire", "en", ROSTER, null);
    expect(r.orders).toEqual([{ kind: "advanceFire", squadId: "A0", squadName: "Squad 1 — Main" }]);
  });
  test("en: a plain advance with no range clause is still a plain move", () => {
    const r = parseVoiceCommand("Squad 1, advance 20 paces and open fire", "en", ROSTER, null);
    expect(r.orders.map((o) => o.kind)).toEqual(["move", "fireFree"]);
  });
  test("es: 'Escuadrón 1, cargad contra la línea' → charge", () => {
    expect(parseVoiceCommand("Escuadrón 1, cargad contra la línea", "es", ROSTER, null).orders).toEqual([
      { kind: "charge", squadId: "A0", squadName: "Squad 1 — Main" },
    ]);
  });
  test("es: 'Escuadrón 1, avanzad a distancia de tiro y abrid fuego' → advanceFire", () => {
    expect(
      parseVoiceCommand("Escuadrón 1, avanzad a distancia de tiro y abrid fuego", "es", ROSTER, null).orders,
    ).toEqual([{ kind: "advanceFire", squadId: "A0", squadName: "Squad 1 — Main" }]);
  });
  test("pt-BR: 'Esquadrão 1, carreguem sobre a linha' → charge", () => {
    expect(parseVoiceCommand("Esquadrão 1, carreguem sobre a linha", "pt-BR", ROSTER, null).orders).toEqual([
      { kind: "charge", squadId: "A0", squadName: "Squad 1 — Main" },
    ]);
  });
  test("pt-BR: 'Esquadrão 1, avancem ao alcance das armas e abram fogo' → advanceFire", () => {
    expect(
      parseVoiceCommand("Esquadrão 1, avancem ao alcance das armas e abram fogo", "pt-BR", ROSTER, null).orders,
    ).toEqual([{ kind: "advanceFire", squadId: "A0", squadName: "Squad 1 — Main" }]);
  });
  test("ru: 'Отряд 1, в атаку на линию' → charge (charge outranks the advance inside it)", () => {
    expect(parseVoiceCommand("Отряд 1, в атаку на линию", "ru", ROSTER, null).orders).toEqual([
      { kind: "charge", squadId: "A0", squadName: "Squad 1 — Main" },
    ]);
  });
  test("ru: 'Отряд 1, вперёд на дистанцию огня, открыть огонь' → advanceFire", () => {
    expect(
      parseVoiceCommand("Отряд 1, вперёд на дистанцию огня, открыть огонь", "ru", ROSTER, null).orders,
    ).toEqual([{ kind: "advanceFire", squadId: "A0", squadName: "Squad 1 — Main" }]);
  });
  test("fa: 'جوخه ۱، به خط حمله کنید' → charge (charge outranks the attack verb inside it)", () => {
    expect(parseVoiceCommand("جوخه ۱، به خط حمله کنید", "fa", ROSTER, null).orders).toEqual([
      { kind: "charge", squadId: "A0", squadName: "Squad 1 — Main" },
    ]);
  });
  test("fa: 'جوخه ۱، پیشروی کنید تا برد سلاح و آتش کنید' → advanceFire", () => {
    expect(
      parseVoiceCommand("جوخه ۱، پیشروی کنید تا برد سلاح و آتش کنید", "fa", ROSTER, null).orders,
    ).toEqual([{ kind: "advanceFire", squadId: "A0", squadName: "Squad 1 — Main" }]);
  });
  test("contradictions fail closed: 'Squad 1, charge and fall back' → not heard", () => {
    const r = parseVoiceCommand("Squad 1, charge and fall back", "en", ROSTER, null);
    expect(r.heard).toBe(false);
    expect(r.orders).toEqual([]);
  });
});

describe("helm/control family (owner 2026-10-22) — no squad, the helm answers", () => {
  test("en: the full helm set", () => {
    const cases: [string, string][] = [
      ["enter auto mode", "autoOn"],
      ["auto mode", "autoOn"],
      ["exit auto", "autoOff"],
      ["exit auto mode", "autoOff"], // the longer phrase beats the "auto mode" inside it
      ["take the helm", "autoOff"],
      ["pov", "pov"],
      ["enter pov", "pov"],
      ["enter map", "map"],
      ["open the map", "map"],
      ["expand radar", "radarExpand"],
      ["expand the radar", "radarExpand"],
      ["minimize radar", "radarMinimize"],
      ["minimize the radar", "radarMinimize"],
    ];
    for (const [line, action] of cases) {
      const r = parseVoiceCommand(line, "en", ROSTER, null);
      expect(r.heard).toBe(true);
      expect(r.orders).toEqual([{ kind: "helm", action }]);
    }
  });
  test("helm works with NO roster at all (no squad exists to address)", () => {
    const r = parseVoiceCommand("expand radar", "en", [], null);
    expect(r.orders).toEqual([{ kind: "helm", action: "radarExpand" }]);
  });
  test("helm + squad order in one breath: both land, helm first", () => {
    const r = parseVoiceCommand("Squad 1, hold position, and expand radar", "en", ROSTER, null);
    expect(r.orders).toEqual([
      { kind: "helm", action: "radarExpand" },
      { kind: "hold", squadId: "A0", squadName: "Squad 1 — Main" },
    ]);
  });
  test("two different helm actions in one breath → contradiction → not heard", () => {
    const r = parseVoiceCommand("expand radar and enter auto mode", "en", ROSTER, null);
    expect(r.heard).toBe(false);
    expect(r.orders).toEqual([]);
  });
  test("a helm word riding a botched troop order fails closed whole", () => {
    // "Squad 1" names a squad but gives it no order — adding "expand
    // radar" doesn't rescue the line into a helm-only command.
    const r = parseVoiceCommand("Squad 1, expand radar", "en", ROSTER, null);
    expect(r.heard).toBe(false);
    expect(r.orders).toEqual([]);
  });
  test("es: the helm set", () => {
    const cases: [string, string][] = [
      ["entrar en modo automático", "autoOn"],
      ["salir del modo automático", "autoOff"],
      ["tomar el timón", "autoOff"],
      ["vista en primera persona", "pov"],
      ["abrir el mapa", "map"],
      ["expandir el radar", "radarExpand"],
      ["minimizar el radar", "radarMinimize"],
    ];
    for (const [line, action] of cases) {
      expect(parseVoiceCommand(line, "es", ROSTER, null).orders).toEqual([{ kind: "helm", action }]);
    }
    expect(parseVoiceCommand("quiero una pizza", "es", ROSTER, null).heard).toBe(false);
  });
  test("pt-BR: the helm set", () => {
    const cases: [string, string][] = [
      ["entrar no modo automático", "autoOn"],
      ["sair do modo automático", "autoOff"],
      ["primeira pessoa", "pov"],
      ["abrir o mapa", "map"],
      ["expandir o radar", "radarExpand"],
      ["minimizar o radar", "radarMinimize"],
    ];
    for (const [line, action] of cases) {
      expect(parseVoiceCommand(line, "pt-BR", ROSTER, null).orders).toEqual([{ kind: "helm", action }]);
    }
  });
  test("ru: the helm set", () => {
    const cases: [string, string][] = [
      ["войти в авторежим", "autoOn"],
      ["выйти из авторежима", "autoOff"],
      ["вид от первого лица", "pov"],
      ["открыть карту", "map"],
      ["развернуть радар", "radarExpand"],
      ["свернуть радар", "radarMinimize"],
    ];
    for (const [line, action] of cases) {
      expect(parseVoiceCommand(line, "ru", ROSTER, null).orders).toEqual([{ kind: "helm", action }]);
    }
  });
  test("fa: the helm set", () => {
    const cases: [string, string][] = [
      ["ورود به حالت خودکار", "autoOn"],
      ["خروج از حالت خودکار", "autoOff"],
      ["نمای اول شخص", "pov"],
      ["باز کردن نقشه", "map"],
      ["بزرگ کردن رادار", "radarExpand"],
      ["کوچک کردن رادار", "radarMinimize"],
    ];
    for (const [line, action] of cases) {
      expect(parseVoiceCommand(line, "fa", ROSTER, null).orders).toEqual([{ kind: "helm", action }]);
    }
  });
});

describe("helm phrases + the Escort handover (owner 2026-10-22)", () => {
  test("en: the canonical phrases — taking the helm is MANUAL, handing it over is the Escort's AUTO", () => {
    expect(parseVoiceCommand("I'm taking the helm", "en", ROSTER, null).orders).toEqual([
      { kind: "helm", action: "autoOff" },
    ]);
    expect(parseVoiceCommand("turning the helm over to you", "en", ROSTER, null).orders).toEqual([
      { kind: "helm", action: "giveHelm" },
    ]);
    // The plain v1 keywords still work as alternates.
    expect(parseVoiceCommand("auto mode", "en", ROSTER, null).orders).toEqual([
      { kind: "helm", action: "autoOn" },
    ]);
    expect(parseVoiceCommand("take the helm", "en", ROSTER, null).orders).toEqual([
      { kind: "helm", action: "autoOff" },
    ]);
  });

  test("the phrases parse in all five languages", () => {
    const cases: [string, string, string][] = [
      // [lang, take-the-helm line, hand-it-over line]
      ["es", "tomo el timón", "te entrego el timón"],
      ["pt-BR", "estou assumindo o leme", "passando o leme para você"],
      ["ru", "я беру руль", "передаю руль тебе"],
      ["fa", "سکان را می‌گیرم", "سکان را به تو می‌سپارم"],
    ];
    for (const [lang, take, give] of cases) {
      expect(parseVoiceCommand(take, lang, ROSTER, null).orders).toEqual([
        { kind: "helm", action: "autoOff" },
      ]);
      expect(parseVoiceCommand(give, lang, ROSTER, null).orders).toEqual([
        { kind: "helm", action: "giveHelm" },
      ]);
    }
  });

  test("a handover addressed to the appointed Escort BY NAME parses", () => {
    const r = parseVoiceCommand("turning the helm over to you, Vera Lindqvist", "en", ROSTER, null, "Vera Lindqvist");
    expect(r.orders).toEqual([{ kind: "helm", action: "giveHelm" }]);
    // A distinctive piece of the name is enough (first name alone).
    const r2 = parseVoiceCommand("turning the helm over to you, Vera", "en", ROSTER, null, "Vera Lindqvist");
    expect(r2.orders).toEqual([{ kind: "helm", action: "giveHelm" }]);
  });

  test("a handover addressed to the WRONG name fails closed — the helm never passes silently", () => {
    const r = parseVoiceCommand("turning the helm over to you, Marcus", "en", ROSTER, null, "Vera Lindqvist");
    expect(r.heard).toBe(false);
    expect(r.orders).toEqual([]);
  });

  test("a named handover with NO Escort appointed cannot match anyone — not heard", () => {
    const r = parseVoiceCommand("turning the helm over to you, Vera", "en", ROSTER, null, null);
    expect(r.heard).toBe(false);
    // …but the UNNAMED phrase still parses with no Escort — the
    // dispatcher gates it with the honest one-line receipt.
    const r2 = parseVoiceCommand("turning the helm over to you", "en", ROSTER, null, null);
    expect(r2.orders).toEqual([{ kind: "helm", action: "giveHelm" }]);
  });

  test("taking the helm + handing it over in one breath is a contradiction — not heard", () => {
    const r = parseVoiceCommand("I'm taking the helm, turning the helm over to you", "en", ROSTER, null, "Vera Lindqvist");
    expect(r.heard).toBe(false);
    expect(r.orders).toEqual([]);
  });
});

describe("the tolerant ear (owner grade 2026-11-02 — garbled transcripts)", () => {
  test("'Squad 1, haul position' — the drawl hearing of HOLD — lands as hold", () => {
    const r = parseVoiceCommand("Squad 1, haul position", "en", ROSTER, null);
    expect(r.heard).toBe(true);
    expect(r.orders).toEqual([{ kind: "hold", squadId: "A0", squadName: "Squad 1 — Main" }]);
  });

  test("'Della squad, hold fast' — a garbled NAME still resolves to Delta", () => {
    const roster: VoiceSquadRef[] = [
      { id: "D1", name: "Delta" },
      { id: "D2", name: "Alpha" },
    ];
    const r = parseVoiceCommand("Della squad, hold fast", "en", roster, null);
    expect(r.heard).toBe(true);
    expect(r.orders).toEqual([{ kind: "hold", squadId: "D1", squadName: "Delta" }]);
  });

  test("'Squad 2, advance north twenny paces' — a garbled number word still counts", () => {
    const r = parseVoiceCommand("Squad 2, advance north twenny paces", "en", ROSTER, null);
    expect(r.heard).toBe(true);
    expect(r.orders).toEqual([
      { kind: "move", squadId: "A1", squadName: "Squad 2 — Flank L", dir: "north", paces: 20 },
    ]);
  });

  test("a garbled line lands the SAME order as its clean twin", () => {
    const clean = parseVoiceCommand("Squad 1, advance 20 paces", "en", ROSTER, null);
    const rough = parseVoiceCommand("Squad 1, advanse 20 paces", "en", ROSTER, null);
    expect(rough.heard).toBe(true);
    expect(rough.orders).toEqual(clean.orders);
  });

  test("ordinary speech is NOT repaired into an order — weather talk stays unheard", () => {
    const r = parseVoiceCommand("the rain in spain falls mainly on the plain", "en", ROSTER, null);
    expect(r.heard).toBe(false);
    expect(r.orders).toEqual([]);
  });

  test("repair never rescues a contradiction: 'Squad 1, charge and fall bak' stays unheard", () => {
    const r = parseVoiceCommand("Squad 1, charge and fall bak", "en", ROSTER, null);
    expect(r.heard).toBe(false);
    expect(r.orders).toEqual([]);
  });
});
