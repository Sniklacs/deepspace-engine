// ground-hail-i18n.ts — THE TRANSLATION LAYER FOR THE GROUND RADIO
// (owner, Nov 30 2026: "we also have to make sure that the translation
// is going through to the squads as well").
//
// THE GAP THIS CLOSES: the ground party's ear (ground-party.ts) was
// English-only down to its tokenizer — every character outside
// [a-z0-9 ] was deleted before scoring, so a hail spoken in Spanish,
// Persian, Portuguese or Russian reached the squads as noise even
// though the battle ear hears all five locales. The squads standing
// next to the hero were the only ones who couldn't hear him.
//
// THE SHAPE (the one-translation-engine doctrine, Nov 29 2026):
// translation → canonical English → the squads obey. This module is
// the translation step for hails ONLY: phrase tables per locale turn
// a foreign hail into the canonical English token stream, and the
// standing parser (parseHail) judges it with every fail-closed guard
// it has always had. The core stays one language; each locale plugs
// in at the ear. English input passes through untouched — the tables
// carry no English phrases, so canonicalization is the identity on
// the canonical language itself.
//
// WHAT THIS IS NOT: free-text translation. Hails are a closed order
// book (12 orders + cover-me + the four tactics + squad address), so
// the tables cover exactly that book — the same phrase-table shape
// the battle grammar (voice.kw.*) uses. The speech-to-text step above
// this layer is keyed to the player's UI locale (useVoiceMic); a
// player speaking a different language than his UI still garbles
// upstream — named in the crew checkpoint, not hidden here.

import { normalizeVoiceText } from "../war/voice-command";

/** Multi-token phrases, replaced longest-first before single words.
 *  Canonical targets are the exact words the English ear scores:
 *  the canonical hails (CANONICAL_HAIL) and the tactic read. */
const PHRASES: readonly (readonly [string, string])[] = [
  // ---- cover me ----
  ["прикрой меня", "cover me"],
  ["پوششم بده", "cover me"],
  ["cubram me", "cover me"],
  ["cobre me", "cover me"],
  ["cúbreme", "cover me"],
  ["cubridme", "cover me"],
  // ---- hold position ----
  ["mantener posición", "hold position"],
  ["mantener la posición", "hold position"],
  ["manter posição", "hold position"],
  ["manter a posição", "hold position"],
  ["держать позицию", "hold position"],
  ["موقعیت را نگه دار", "hold position"],
  // ---- hold fire ----
  ["alto el fuego", "hold fire"],
  ["no disparen", "hold fire"],
  ["cessar fogo", "hold fire"],
  ["não atirem", "hold fire"],
  ["прекратить огонь", "hold fire"],
  ["не стрелять", "hold fire"],
  ["آتش نگه دار", "hold fire"],
  ["شلیک نکن", "hold fire"],
  // ---- return to bunker ----
  ["volver al búnker", "return to bunker"],
  ["voltar ao bunker", "return to bunker"],
  ["вернуться в бункер", "return to bunker"],
  ["برگرد به سنگر", "return to bunker"],
  // ---- follow me ----
  ["seguidme", "follow me"],
  ["sígueme", "follow me"],
  ["sigan me", "follow me"],
  ["за мной", "follow me"],
  ["دنبالم بیا", "follow me"],
  // ---- report (two-word stems the English ear reads as phrases) ----
  ["relatar hostil", "report hostile"],
  ["گزارش دشمن", "report hostile"],
  ["گزارش وضعیت", "report status"],
  // ---- engage (distinct from attack in every locale) ----
  ["вступить в бой", "engage"],
  ["в бой", "engage"],
  ["درگیر شو", "engage"],
  // ---- attack (the designation) ----
  ["حمله کن", "attack"],
  // ---- extract ----
  ["تخلیه کن", "extract"],
];

/** Single-token stems: squad words, numbers, directions, and the
 *  order/tactic stems. A stem maps onto the canonical word the
 *  English cue tables score — never onto a whole order by itself,
 *  so the standing parser's companions/phrases still do the judging. */
const WORDS: Readonly<Record<string, string>> = {
  // squad words
  "escuadrón": "squad", "escuadron": "squad", "escuadra": "squad",
  "esquadrão": "squad", "esquadrao": "squad",
  "جوخه": "squad", "отряд": "squad", "звено": "squad",
  // numbers 1–10 (squad address + any spoken count)
  "uno": "1", "una": "1", "dos": "2", "tres": "3", "cuatro": "4",
  "cinco": "5", "seis": "6", "siete": "7", "ocho": "8", "nueve": "9", "diez": "10",
  "um": "1", "uma": "1", "dois": "2", "duas": "2", "três": "3",
  "quatro": "4", "sete": "7", "oito": "8", "nove": "9", "dez": "10",
  "один": "1", "одна": "1", "одно": "1", "два": "2", "две": "2",
  "три": "3", "четыре": "4", "пять": "5", "шесть": "6", "семь": "7",
  "восемь": "8", "девять": "9", "десять": "10",
  "یک": "1", "دو": "2", "سه": "3", "چهار": "4", "پنج": "5",
  "شش": "6", "هفت": "7", "هشت": "8", "نه": "9", "ده": "10",
  // directions (patrol axes)
  "este": "east", "leste": "east", "شرق": "east", "восток": "east",
  "oeste": "west", "غرب": "west", "запад": "west",
  "norte": "north", "شمال": "north", "север": "north",
  "sur": "south", "sul": "south", "جنوب": "south", "юг": "south",
  // bunker + return stems
  "búnker": "bunker", "سنگر": "bunker", "бункер": "bunker",
  "volver": "return", "regresa": "return", "voltar": "return",
  "retornar": "return", "برگرد": "return", "вернуться": "return",
  // patrol
  "patrulla": "patrol", "patrullar": "patrol", "patrulha": "patrol",
  "patrulhar": "patrol", "گشت": "patrol", "патруль": "patrol",
  "патрулировать": "patrol", "патрулируй": "patrol",
  // report + its two objects
  "informa": "report", "informar": "report", "reporta": "report",
  "reportar": "report", "relatar": "report", "گزارش": "report",
  "доложить": "report", "доклад": "report",
  "hostil": "hostile", "hostiles": "hostile", "inimigo": "hostile",
  "دشمن": "hostile", "враг": "hostile", "противник": "hostile",
  "estado": "status", "situação": "status", "وضعیت": "status",
  "состояние": "status", "статус": "status",
  // occupy
  "ocupar": "occupy", "ocupa": "occupy", "اشغال": "occupy",
  "занять": "occupy", "занимай": "occupy", "оккупировать": "occupy",
  // engage / attack stems (kept distinct, as the orders are distinct)
  "enfrentar": "engage", "enfrenta": "engage", "engajar": "engage",
  "engaja": "engage",
  "atacar": "attack", "ataca": "attack", "атаковать": "attack",
  "атакуй": "attack",
  // hold / fire / position stems
  "mantener": "hold", "manter": "hold", "держать": "hold",
  "fuego": "fire", "fogo": "fire", "огонь": "fire",
  "posición": "position", "posição": "position",
  "позицию": "position", "позиция": "position",
  // follow / extract stems
  "seguir": "follow", "sigue": "follow",
  "extraer": "extract", "extracción": "extract", "extrair": "extract",
  "extração": "extract", "эвакуация": "extract",
  "эвакуировать": "extract", "تخلیه": "extract",
  // tactics — posture + axis words
  "evasivo": "evasive", "فراری": "evasive", "уклончивый": "evasive",
  "agresivo": "aggressive", "agressivo": "aggressive",
  "تهاجمی": "aggressive", "агрессивный": "aggressive",
  "ofensiva": "offense", "حمله": "offense", "наступление": "offense",
  "defensiva": "defense", "defesa": "defense",
  "دفاع": "defense", "оборона": "defense",
};

const PHRASE_TABLE: readonly (readonly [readonly string[], string])[] = PHRASES
  .map(([src, dst]) => [normalizeVoiceText(src).split(" ").filter(Boolean), dst] as const)
  .sort((a, b) => b[0].length - a[0].length);

/** Translate one hail line onto the canonical English token stream.
 *  Phrase replacements run longest-first over the normalized tokens;
 *  single stems map after. Unknown words ride along untouched — the
 *  standing parser's fail-closed scoring decides, exactly as it does
 *  for English. Returns a plain space-joined line for hailTokens. */
export function canonicalizeHail(raw: string): string {
  // The shared normalizer leaves the Spanish inverted marks (¡ ¿)
  // standing — they are punctuation, not words, so they fold here.
  const norm = normalizeVoiceText(raw ?? "").replace(/[¡¿]/g, "");
  if (!norm) return "";
  let tokens = norm.split(" ").filter(Boolean);
  for (const [phrase, dst] of PHRASE_TABLE) {
    if (phrase.length === 0 || phrase.length > tokens.length) continue;
    const out: string[] = [];
    let i = 0;
    while (i < tokens.length) {
      let hit = i + phrase.length <= tokens.length;
      for (let k = 0; hit && k < phrase.length; k++) {
        if (tokens[i + k] !== phrase[k]) hit = false;
      }
      if (hit) {
        out.push(...dst.split(" "));
        i += phrase.length;
      } else {
        out.push(tokens[i]);
        i += 1;
      }
    }
    tokens = out;
  }
  return tokens.map((t) => WORDS[t] ?? t).join(" ");
}
