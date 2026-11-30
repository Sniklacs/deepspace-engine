// i18n-completeness.test.ts — the catalogue parity gate (owner Oct 21 2026:
// "make sure all of the lines, wording and everything, letters, all of it, is
// translated into the languages"). Comments across the i18n module have long
// pointed at an `i18n-tests/i18n-verify.ts` that was never in the tree; this
// suite test is that gate, in the place the suite actually runs.
//
// It fails when:
//   1. a language registered in `languages.ts` (LANG_CODES) has no catalogue
//      in `catalogues.ts` (a half-added language), or a catalogued code is
//      not registered;
//   2. any shipped non-English catalogue is missing a key that `en` (the
//      source of truth) carries — parity is exact, no silent English fallback;
//   3. any translated string's interpolation tokens ({name}, {n}, …) differ
//      from the English source's token set for the same key — a dropped or
//      renamed token breaks interpolation at runtime;
//   4. a prose string is left byte-identical to the English source (an
//      English leftover that completeness alone cannot see — short labels
//      and placeholder-only strings stay legitimate), or a non-Latin-script
//      catalogue (ru, fa) carries a run of English words long enough to be
//      an untranslated sentence hiding in the file.
// (Stale VALUES — a translation of a superseded English string — cannot be
// seen by any key-set check; that hunt is the git-history recipe in
// hidden_files/translations-audit-checkpoint-2026-11-02.md.)
import { describe, expect, test } from "bun:test";
import { CATALOGUES, CATALOGUED_CODES } from "./i18n/catalogues";
import { LANG_CODES, SOURCE_LANG } from "./i18n/languages";

const en = CATALOGUES[SOURCE_LANG];
const enKeys = Object.keys(en);

const tokens = (s: string): string[] =>
  [...s.matchAll(/\{[A-Za-z0-9_]+\}/g)].map((m) => m[0]).sort();

describe("i18n catalogue parity (en is the source of truth)", () => {
  test("every registered language has a catalogue, and vice versa", () => {
    expect([...CATALOGUED_CODES].sort()).toEqual([...LANG_CODES].sort());
  });

  test("the English source is non-trivial", () => {
    expect(enKeys.length).toBeGreaterThan(1000);
  });

  for (const code of LANG_CODES) {
    if (code === SOURCE_LANG) continue;
    describe(`langs/${code}`, () => {
      test("carries every English key (full parity, no extras)", () => {
        const cat = CATALOGUES[code];
        if (!cat) throw new Error(`no catalogue registered for ${code}`);
        expect(cat).toBeDefined();
        const missing = enKeys.filter((k) => !(k in cat));
        const extra = Object.keys(cat).filter((k) => !(k in en));
        expect({ missing, extra }).toEqual({ missing: [], extra: [] });
      });

      test("every string's interpolation tokens match the English source", () => {
        const cat = CATALOGUES[code];
        const mismatched: string[] = [];
        for (const k of enKeys) {
          if (!(k in cat)) continue; // the parity test above reports these
          if (tokens(en[k]).join(",") !== tokens(cat[k]).join(",")) {
            mismatched.push(k);
          }
        }
        expect(mismatched).toEqual([]);
      });

      test("no prose string is left identical to the English source", () => {
        const cat = CATALOGUES[code];
        // Identical is legitimate only for short labels and for strings with
        // no translatable prose (emoji + placeholders) — the same rule the
        // i18n-verify harness sweeps with. Anything longer that still equals
        // the English byte-for-byte is an untranslated leftover.
        const identicalOk = (k: string) => {
          const src = en[k] ?? "";
          if (src.length <= 34) return true;
          return !/[A-Za-z]/.test(src.replace(/\{[\w]+\}/g, ""));
        };
        const leftovers = enKeys.filter(
          (k) => k in cat && cat[k] === en[k] && !identicalOk(k),
        );
        expect(leftovers).toEqual([]);
      });

      test("no untranslated English sentence hides in a non-Latin script", () => {
        if (code !== "ru" && code !== "fa") return; // Latin-script locales are covered above
        const cat = CATALOGUES[code];
        // A run of 4+ Latin words of 2+ letters is a sentence, not a name:
        // key names ("W A S D" — one-letter words), item names ("Primer Mk I")
        // and kept proper nouns ("Heaven's Hammer") all stay under the bar.
        const wordRun = /[A-Za-z][A-Za-z'’-]*(?:\s+[A-Za-z][A-Za-z'’-]*)+/g;
        const offenders: string[] = [];
        for (const k of enKeys) {
          if (!(k in cat)) continue;
          for (const run of cat[k].match(wordRun) ?? []) {
            const longWords = run
              .trim()
              .split(/\s+/)
              .filter((w) => w.replace(/[^A-Za-z]/g, "").length >= 2);
            if (longWords.length >= 4) offenders.push(k);
          }
        }
        expect(offenders).toEqual([]);
      });
    });
  }
});
