// vehicle-i18n parity pin — every vehicle.* key the fitting window,
// wheel, and Loadout desk speak exists in ALL FIVE catalogues as a
// real translation (never an English fallback literal), with the same
// {placeholders} as the English source.
import { describe, expect, test } from "bun:test";
import en from "./langs/en";
import es from "./langs/es";
import fa from "./langs/fa";
import ptBR from "./langs/pt-BR";
import ru from "./langs/ru";

const LANGS: Record<string, Record<string, string>> = {
  en: en as Record<string, string>,
  es: es as Record<string, string>,
  fa: fa as Record<string, string>,
  "pt-BR": ptBR as Record<string, string>,
  ru: ru as Record<string, string>,
};

const vehicleKeys = Object.keys(en).filter((k) => k.startsWith("vehicle."));
const tokens = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

/** Keys whose text is a proper noun — the machine's own name, Hans's
 *  coinage, identical in every language by design (never translated). */
const PROPER_NOUNS = new Set(["vehicle.buggy"]);

describe("vehicle.* i18n parity", () => {
  test("the English catalogue carries the full vehicle block", () => {
    expect(vehicleKeys.length >= 60).toBe(true);
  });

  for (const [code, cat] of Object.entries(LANGS)) {
    test(`${code} translates every vehicle.* key, placeholders intact`, () => {
      for (const key of vehicleKeys) {
        const value = cat[key];
        if (!value) throw new Error(`${code} missing ${key}`);
        expect(tokens(value)).toEqual(tokens(en[key]));
        if (code !== "en" && !PROPER_NOUNS.has(key)) expect(value).not.toBe(en[key]);
      }
    });
  }
});
