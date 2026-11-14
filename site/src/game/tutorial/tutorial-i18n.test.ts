// ── TUTORIAL I18N GATE (2026-11-13) ─────────────────────────────────────────
// The catalogue parity gate (i18n-completeness.test.ts) only audits strings
// that pass through t(). The tutorial curriculum once sat in acts.ts as
// literal English and shipped untranslated to every non-English player
// while that gate read 18/18 green. This suite is the lock against that
// ever happening again:
//
//   1. EVERY content field derivable from the live TUT_ACTS data must
//      resolve to a catalogue key in English AND in every other language.
//      Add a lesson/step/chunk to acts.ts without keying it and this fails.
//   2. The English catalogue must BYTE-MIRROR the data (the data file is
//      the English canonical source; the catalogue is its mirror — drift
//      between them fails here).
//   3. localizeActs() must actually speak each language for the teaching
//      prose (never silently fall back to English), with identical act /
//      lesson / step structure and ids.
//   4. The comms lessons are rebuilt from the localized vocab: the sayable
//      examples must be each language's canonical parser phrases, and the
//      unsayable lesson keeps its full set of cases in every language.

import { describe, expect, test } from "bun:test";
import { TUT_ACTS, COMMS_VOCAB, COMMS_UNSAYABLE } from "./acts";
import { localizeActs, vocabSlug } from "./localize";
import { rawTranslate } from "../i18n/translate";
import { ADJUTANT_I18N_KEYS, ADJUTANT_LINE_FALLBACKS } from "../adjutant-watch";

const LANGS: string[] = ["en", "es", "fa", "pt-BR", "ru"];
const NON_EN: string[] = ["es", "fa", "pt-BR", "ru"];

const isBuiltStep = (stepId: string) => stepId === "the-sayable" || stepId === "the-unsayable";

/** Every catalogue key the live tutorial data implies — the same scheme
 *  localize.ts resolves through. */
function derivedKeys(): string[] {
  const keys: string[] = [];
  for (const act of TUT_ACTS) {
    keys.push(`tut.${act.id}.title`, `tut.${act.id}.purpose`);
    for (const lesson of act.lessons) {
      const lp = `tut.${act.id}.${lesson.id}`;
      keys.push(`${lp}.title`);
      if (lesson.purpose) keys.push(`${lp}.purpose`);
      for (const step of lesson.steps) {
        if (step.id === "the-sayable") {
          for (const entry of COMMS_VOCAB) {
            const slug = vocabSlug(entry.label);
            keys.push(`tut.vocab.${slug}.label`, `tut.vocab.${slug}.plain`);
            entry.examples.forEach((_, ei) => keys.push(`tut.vocab.${slug}.ex${ei + 1}`));
          }
          continue;
        }
        if (step.id === "the-unsayable") {
          COMMS_UNSAYABLE.forEach((_, i) => keys.push(`tut.vocab.unsayable.${i + 1}`));
          continue;
        }
        const sp = `${lp}.${step.id}`;
        keys.push(sp);
        for (let ci = 0; ci < (step.chunks?.length ?? 0); ci++) keys.push(`${sp}.c${ci + 1}`);
        if (step.doLabel) keys.push(`${sp}.do`);
      }
    }
  }
  return keys;
}

describe("tutorial curriculum lives in the catalogue", () => {
  const keys = derivedKeys();

  test("the derivation sees the whole curriculum (guard against a vacuous gate)", () => {
    // 2026-11-13 baseline: 531 derived keys. If the school grows, this
    // number grows with it — it must never quietly approach zero.
    expect(keys.length).toBeGreaterThan(500);
  });

  for (const lang of LANGS) {
    test(`every derived key resolves in ${lang}`, () => {
      const missing = keys.filter((k) => rawTranslate(lang, k) === undefined);
      expect(missing).toEqual([]);
    });
  }

  test("English catalogue byte-mirrors the acts data", () => {
    const drift: string[] = [];
    for (const act of TUT_ACTS) {
      if (rawTranslate("en", `tut.${act.id}.title`) !== act.title) drift.push(`${act.id}.title`);
      if (rawTranslate("en", `tut.${act.id}.purpose`) !== act.purpose) drift.push(`${act.id}.purpose`);
      for (const lesson of act.lessons) {
        const lp = `tut.${act.id}.${lesson.id}`;
        if (rawTranslate("en", `${lp}.title`) !== lesson.title) drift.push(`${lp}.title`);
        if (lesson.purpose && rawTranslate("en", `${lp}.purpose`) !== lesson.purpose) drift.push(`${lp}.purpose`);
        for (const step of lesson.steps) {
          if (isBuiltStep(step.id)) continue;
          const sp = `${lp}.${step.id}`;
          if (rawTranslate("en", sp) !== step.body) drift.push(sp);
          // NOTE: no body === chunks.join("") assertion — in the source
          // data 53 steps carry a body that is not the literal join of
          // their authored chunks (the card falls back to re-chunking the
          // body). The catalogue mirrors both fields independently.
          step.chunks?.forEach((chunk, ci) => {
            if (rawTranslate("en", `${sp}.c${ci + 1}`) !== chunk) drift.push(`${sp}.c${ci + 1}`);
          });
          if (step.doLabel && rawTranslate("en", `${sp}.do`) !== step.doLabel) drift.push(`${sp}.do`);
        }
      }
    }
    expect(drift).toEqual([]);
  });

  test("vocab English byte-mirrors the comms data", () => {
    const drift: string[] = [];
    for (const entry of COMMS_VOCAB) {
      const slug = vocabSlug(entry.label);
      if (rawTranslate("en", `tut.vocab.${slug}.label`) !== entry.label) drift.push(`${slug}.label`);
      if (rawTranslate("en", `tut.vocab.${slug}.plain`) !== entry.plain) drift.push(`${slug}.plain`);
      entry.examples.forEach((ex, ei) => {
        if (rawTranslate("en", `tut.vocab.${slug}.ex${ei + 1}`) !== ex) drift.push(`${slug}.ex${ei + 1}`);
      });
    }
    COMMS_UNSAYABLE.forEach((line, i) => {
      if (rawTranslate("en", `tut.vocab.unsayable.${i + 1}`) !== line) drift.push(`unsayable.${i + 1}`);
    });
    expect(drift).toEqual([]);
  });

  for (const lang of NON_EN) {
    test(`localizeActs(${lang}) speaks ${lang} with identical structure`, () => {
      const acts = localizeActs(lang, "Vaskar");
      expect(acts.length).toBe(TUT_ACTS.length);
      const battle = acts.find((a) => a.id === "battle")!;
      expect(battle.title).not.toBe(TUT_ACTS.find((a) => a.id === "battle")!.title);
      const vectors = battle.lessons.find((l) => l.id === "vectors")!;
      const fiveJobs = vectors.steps.find((s) => s.id === "five-jobs")!;
      expect(fiveJobs.body.length).toBeGreaterThan(100);
      expect(fiveJobs.chunks?.length ?? 0).toBeGreaterThan(0);
      expect(battle.lessons.map((l) => l.id)).toEqual(
        TUT_ACTS.find((a) => a.id === "battle")!.lessons.map((l) => l.id),
      );
    });
  }

  test("comms lessons are rebuilt from each language's canonical phrases", () => {
    const es = localizeActs("es", "Arba");
    const comms = es.find((a) => a.id === "battle")!.lessons.find((l) => l.id === "comms")!;
    const sayable = comms.steps.find((s) => s.id === "the-sayable")!;
    expect(sayable.chunks?.join(" ")).toContain("Escuadrón 1, avanzad 20 pasos");
    const unsayable = comms.steps.find((s) => s.id === "the-unsayable")!;
    expect(unsayable.chunks?.length).toBe(COMMS_UNSAYABLE.length);
    const ru = localizeActs("ru", "Tessik");
    const ruSayable = ru
      .find((a) => a.id === "battle")!.lessons.find((l) => l.id === "comms")!
      .steps.find((s) => s.id === "the-sayable")!;
    expect(ruSayable.chunks?.join(" ")).toContain("Отряд 1, вперёд 20 шагов");
  });
});

// ── THE ADJUTANT'S POP-UP LINES (owner ruling, Nov 13 2026) ─────────────────
// The proactive adjutant's keys live outside TUT_ACTS (they belong to
// game/adjutant-watch.ts), so the derivation above cannot see them —
// this block is their half of the same lock: every key the watch can
// speak resolves in all five languages, the English catalogue byte-
// mirrors ADJUTANT_LINE_FALLBACKS (the code-side canonical), and no
// long string in another language is silently the English.
describe("adjutant watch lines are keyed and translated in all five languages", () => {
  test("every watch key resolves non-empty in every language", () => {
    for (const lang of LANGS) {
      for (const key of ADJUTANT_I18N_KEYS) {
        const hit = rawTranslate(lang as "en", key);
        expect(typeof hit).toBe("string");
        expect((hit as string).trim().length).toBeGreaterThan(0);
      }
    }
  });

  test("the English catalogue byte-mirrors the code-side canonical table", () => {
    for (const key of ADJUTANT_I18N_KEYS) {
      expect(rawTranslate("en", key)).toBe(ADJUTANT_LINE_FALLBACKS[key as keyof typeof ADJUTANT_LINE_FALLBACKS]);
    }
  });

  test("no long line in another language is silently the English", () => {
    for (const lang of NON_EN) {
      for (const key of ADJUTANT_I18N_KEYS) {
        const en = ADJUTANT_LINE_FALLBACKS[key as keyof typeof ADJUTANT_LINE_FALLBACKS]!;
        if (en.length <= 34) continue; // short stock phrases may coincide
        expect(rawTranslate(lang as "es", key)).not.toBe(en);
      }
    }
  });
});
