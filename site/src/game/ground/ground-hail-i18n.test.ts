// ground-hail-i18n.test.ts — THE TRANSLATION GOES THROUGH TO THE
// SQUADS (owner, Nov 30 2026). Before this layer the ground radio's
// ear was English-only down to its tokenizer: a hail in Spanish,
// Persian, Portuguese or Russian reached the hero's own squads as
// noise. The phrase tables translate a hail onto the canonical
// English token stream and the standing parser judges it — these
// pins prove one hail per locale lands as the canonical order, that
// a squad answers to its given NAME, and that garbage still fails
// closed in every language.
// Run: bun test site/src/game/ground/ground-hail-i18n.test.ts

import { describe, expect, test } from "bun:test";
import { canonicalizeHail } from "./ground-hail-i18n";
import {
  createParty, hail, parseHail, renameSquad,
} from "./ground-party";
import type { GroundScene } from "./ground-model";

const scene = { spawn: { x: 0, z: 0, yaw: 0, pitch: 0 }, boxes: [] } as unknown as GroundScene;
const hero = { x: 0, z: 0, yaw: 0, pitch: 0 };

describe("canonicalizeHail — the translation step", () => {
  test("English passes through as itself (the identity on the canonical language)", () => {
    expect(canonicalizeHail("Squad 1, occupy")).toBe("squad 1 occupy");
    expect(canonicalizeHail("cover me")).toBe("cover me");
  });

  test("a Spanish hail becomes the canonical token stream", () => {
    expect(canonicalizeHail("escuadrón dos, mantener posición")).toBe("squad 2 hold position");
  });
});

describe("parseHail hears the other four locales", () => {
  test("es — occupy, addressed by number word", () => {
    const r = parseHail("escuadrón uno, ocupar");
    expect(r.squad).toBe(1);
    expect(r.order).toBe("occupy");
  });

  test("fa — hold position", () => {
    const r = parseHail("جوخه دو، موقعیت را نگه دار");
    expect(r.squad).toBe(2);
    expect(r.order).toBe("hold-position");
  });

  test("pt-BR — return to bunker", () => {
    const r = parseHail("esquadrão um, voltar ao bunker");
    expect(r.squad).toBe(1);
    expect(r.order).toBe("return-bunker");
  });

  test("ru — hold fire", () => {
    const r = parseHail("отряд два, прекратить огонь");
    expect(r.squad).toBe(2);
    expect(r.order).toBe("hold-fire");
  });

  test("es — cover me, the headline hail", () => {
    expect(parseHail("¡cúbreme!").coverMe).toBe(true);
  });

  test("es — a tactic read survives translation", () => {
    const r = parseHail("escuadrón dos, agresivo defensiva");
    expect(r.squad).toBe(2);
    expect(r.tactic).toBe("aggressive-defense");
  });

  test("foreign garbage still fails closed — no order is invented", () => {
    const r = parseHail("escuadrón uno, bailar ahora");
    expect(r.order).toBeNull();
    expect(r.tactic).toBeNull();
    expect(r.coverMe).toBe(false);
  });

  test("English is unharmed by the second pass", () => {
    const r = parseHail("Squad 2, hold position");
    expect(r.squad).toBe(2);
    expect(r.order).toBe("hold-position");
  });
});

describe("the squads obey — hail() end to end", () => {
  test("a Spanish hail moves the addressed squad", () => {
    const p = createParty(scene);
    const r = hail(p, scene, null, hero, "escuadrón uno, mantener posición");
    expect(r).toEqual({ kind: "ack", squad: 1 });
    expect(p.squads[0].order).toBe("hold-position");
  });

  test("a squad answers to its given NAME, not only its number", () => {
    const p = createParty(scene);
    renameSquad(p, 2, "Dream Squad");
    const r = hail(p, scene, null, hero, "Dream Squad, hold position");
    expect(r).toEqual({ kind: "ack", squad: 2 });
    expect(p.squads[1].order).toBe("hold-position");
  });

  test("two squads named in one breath is no guess — the radio asks back", () => {
    const p = createParty(scene);
    renameSquad(p, 1, "Dream Squad");
    renameSquad(p, 2, "Night Watch");
    const r = hail(p, scene, null, hero, "Dream Squad, Night Watch, hold position");
    expect(r.kind).toBe("ambiguous");
    expect(p.squads[0].order).toBe("follow");
    expect(p.squads[1].order).toBe("follow");
  });
});
