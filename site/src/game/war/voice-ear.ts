// voice-ear.ts — THE TOLERANT EAR (owner grade, 2026-11-02: the troops
// "can't understand what I'm saying" — the recognizer runs and the echo
// comes back, but the words land garbled and NO order ever matches).
//
// The shipped matchers were exact-string: the battle parser compared
// transcript tokens token-for-token against the keyword grammar, and the
// ground radio matched literal regexes (digits only — even a cleanly
// recognized "squad one" failed). A commander whose speech recognizer
// mangles him (a drawl, a cheap tablet mic, a noisy room) was locked
// out of voice entirely, in silence.
//
// This module is the repair layer both ears share. It NEVER issues or
// invents an order: it only rewrites a rough transcript toward the
// vocabulary the strict parsers already judge, token by token, and only
// when exactly one vocabulary word is a plausible hearing of the token.
// Anything doubtful is left as-is, so every downstream fail-closed
// guard (ambiguity, two directions, unknown squad) keeps its teeth.
//
//   · curated drawl/ASR garbles ("haul" for "hold") fold first — the
//     known mishearings of THIS game's order words;
//   · then a conservative fuzzy repair: soundex-equal or small edit
//     distance, unique best candidate only.

/** Curated mishearings of the order vocabulary — the substitutions
 *  speech recognizers actually make on these words (drawl + ASR).
 *  Keys and values are normalized tokens. Deliberately small: every
 *  entry is a word a commander says TO troops, folded to the word the
 *  order book means. */
export const COMMON_GARBLES: Record<string, string> = {
  haul: "hold", // "haul position" — the drawl hearing of HOLD
  whole: "hold",
  hole: "hold",
  holds: "hold",
  holding: "hold",
  positions: "position",
  patroll: "patrol",
  patrolling: "patrol",
  engaged: "engage",
  engaging: "engage",
  gauge: "engage", // "in gauge" — the classic ASR hearing of ENGAGE
  extracts: "extract",
  extracting: "extract",
  occupies: "occupy",
  occupying: "occupy",
  returns: "return",
  returning: "return",
  covers: "cover",
  covering: "cover",
  follows: "follow",
  following: "follow",
  reports: "report",
  reporting: "report",
  squads: "squad",
  scott: "squad", // a real ASR hearing of "squad" at speed
  wad: "squad",
  won: "one", // number homophones ASR writes for spoken digits
  ate: "eight",
};

/** Spoken number words → values (the squad-number + distance words). */
export const NUMBER_WORD_VALUES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20,
};

/** Number words ASR commonly writes when a digit is SPOKEN after
 *  "squad" ("squad to" for squad two). Only applied in that one slot —
 *  "to" anywhere else is just "to". */
export const SQUAD_SLOT_HOMOPHONES: Record<string, number> = {
  won: 1, to: 2, too: 2, for: 4, ate: 8,
};

/** Classic Soundex key — groups letters a recognizer swaps freely. */
export function soundexKey(word: string): string {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length === 0) return "";
  const code = (c: string): string =>
    "bfpv".includes(c) ? "1"
    : "cgjkqsxz".includes(c) ? "2"
    : "dt".includes(c) ? "3"
    : c === "l" ? "4"
    : "mn".includes(c) ? "5"
    : c === "r" ? "6"
    : "";
  let out = w[0];
  let prev = code(w[0]);
  for (let i = 1; i < w.length && out.length < 4; i++) {
    const c = code(w[i]);
    if (c !== "" && c !== prev) out += c;
    if (!"hw".includes(w[i])) prev = c;
  }
  return (out + "000").slice(0, 4).toUpperCase();
}

/** Plain Levenshtein edit distance. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[n];
}

/** How much edit slack a token of this length earns in fuzzy repair.
 *  Short words are dangerous (a 1-edit neighbour is often another real
 *  word), so they earn almost none. */
function editSlack(len: number): number {
  if (len <= 3) return 0;
  if (len <= 5) return 1;
  return 2;
}

/** Is `heard` a plausible mishearing of `meant`? Exact, a curated
 *  garble, soundex-equal with small distance, or within edit slack. */
export function tokenClose(heard: string, meant: string): boolean {
  if (heard === meant) return true;
  if (COMMON_GARBLES[heard] === meant) return true;
  const d = editDistance(heard, meant);
  if (d <= editSlack(Math.max(heard.length, meant.length))) return true;
  if (d <= 2 && soundexKey(heard) === soundexKey(meant)) return true;
  return false;
}

/** Tokens repair must never rewrite: function words whose fuzzy
 *  neighbours include real order words ("in" → "dig in" is fine as the
 *  original token; rewriting it elsewhere is how garbage becomes an
 *  order). Length ≤ 2 is also never repaired. */
const NEVER_REPAIR = new Set([
  "and", "the", "you", "your", "yours", "my", "me", "it", "is", "do",
  "go", "we", "he", "she", "they", "them", "this", "that", "with",
]);

/**
 * Repair ONE token against a vocabulary. Returns the token unchanged
 * unless exactly one vocabulary word is a plausible hearing of it —
 * ties and doubts are left alone (the strict parser downstream is the
 * judge; a doubtful token simply stays unparseable, as before).
 */
export function repairToken(token: string, vocab: ReadonlySet<string>): string {
  if (vocab.has(token)) return token;
  if (/^\d+$/.test(token)) return token;
  if (token.length <= 2 || NEVER_REPAIR.has(token)) return token;
  const garbled = COMMON_GARBLES[token];
  if (garbled && vocab.has(garbled)) return garbled;
  let best: string | null = null;
  let bestScore = Infinity;
  let tied = false;
  for (const cand of vocab) {
    if (!tokenClose(token, cand)) continue;
    const score = editDistance(token, cand);
    if (score < bestScore) {
      best = cand;
      bestScore = score;
      tied = false;
    } else if (score === bestScore) {
      tied = true;
    }
  }
  return best !== null && !tied ? best : token;
}

/** Repair a whole token stream against a vocabulary (see repairToken). */
export function repairTokens(tokens: string[], vocab: ReadonlySet<string>): string[] {
  return tokens.map((t) => repairToken(t, vocab));
}
