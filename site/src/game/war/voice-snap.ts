// voice-snap.ts — CLOSED-VOCABULARY SNAPPING (owner's second live
// report, Nov 13 2026: "I've got answers through the mic. But it's not
// understanding a goddamn thing I'm saying.").
//
// The recognizer is a general-purpose ear: it has never learned a
// deep Southern drawl, and it has never heard of Vaskar, a squad
// called Tempest, or a gunner. Fed raw, its transcript dies in the
// parsers as "not heard" even when the commander said a perfectly
// legal call. THE FIX IS NOT A BIGGER EAR — it is a closed world:
// the set of legal calls on this net is FINITE and known (his own
// command book, his hero names, the adjutant's name, the station
// words, the escort fields, his squads). This module scores the
// recognizer's transcript AND its alternatives against that closed
// vocabulary and snaps to the nearest legal call BEFORE the router
// judges the line.
//
// THE HONESTY LAW (Nov 11 2026) STANDS, UNTOUCHED:
//   · The heard-echo shows what the game thinks he said — and when a
//     snap fires, it shows raw → snapped, never a silent rewrite.
//   · A true no-match is NOT snapped: unrelated speech passes through
//     untouched and still answers "not heard" with the reason. The
//     snapper can only repair a call that is NEAR a legal one; it
//     never invents an order out of small talk (no false orders).
//   · A line the standing parsers already hear EXACTLY is never
//     rewritten (exactness outranks repair).
//
// PURE: callers hand in the vocabulary (built from the player's real
// state) and the recognizer's candidates; the decision comes back.

import { normalizePhrase } from "./command-book";
import { heroAliases } from "../comms";

/** One legal call the ear may snap toward. `phrase` is the canonical
 *  spoken form (what the line becomes); `target` is the same words in
 *  match form — for a squad, its full roster name; for a hero, one of
 *  his name's alias forms; for a book entry, the enrolled phrase. */
export interface SnapTarget {
  phrase: string;
  kind: "book" | "hero" | "adjutant" | "station" | "field" | "squad";
}

/** The closed world for one player's ear. Built fresh per surface
 *  from live state (see components/comms-host.ts buildNetFacts /
 *  buildSnapVocab) so a renamed squad or a new hero is snappable the
 *  moment he exists. */
export interface SnapVocab {
  targets: SnapTarget[];
}

export interface SnapResult {
  /** The line the router should judge (the snapped line when a snap
   *  fired, else the transcript untouched). */
  text: string;
  /** The recognizer's own best transcript, verbatim — the echo's
   *  left-hand side. */
  raw: string;
  /** What the snap landed on, when one fired. */
  snappedTo?: { phrase: string; kind: SnapTarget["kind"] };
}

/** Per-word tolerance: a word counts as "the same word, mangled" at
 *  edit distance ≤1 for short words, ≤2 for longer ones — the same
 *  near-form tolerance the comms grammar has always used. */
function nearWord(a: string, b: string): boolean {
  if (a === b) return true;
  const d = editDistance(a, b);
  return d <= (Math.max(a.length, b.length) >= 6 ? 2 : 1);
}

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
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

function wordsOf(text: string): string[] {
  return normalizePhrase(text).split(" ").filter(Boolean);
}

/** Find the best near-match of `targetWords` as a contiguous span of
 *  `lineWords`: every word in the span near-matching its target word.
 *  Returns the span, or null. Single-word targets need a near word;
 *  multi-word targets need the whole phrase near — a half-phrase is
 *  not a call. */
function findNearSpan(
  lineWords: string[],
  targetWords: string[],
): { start: number; len: number } | null {
  if (targetWords.length === 0 || lineWords.length < targetWords.length) return null;
  for (let start = 0; start + targetWords.length <= lineWords.length; start++) {
    let ok = true;
    for (let k = 0; k < targetWords.length; k++) {
      if (!nearWord(lineWords[start + k], targetWords[k])) {
        ok = false;
        break;
      }
    }
    if (ok) return { start, len: targetWords.length };
  }
  return null;
}

/** Is this candidate ALREADY exactly a legal line? (Exactness
 *  outranks repair: a personal phrase, a hero's name as spoken, a
 *  station word standing in the line verbatim.) Judged loosely — a
 *  target whose exact words stand anywhere in the line means the
 *  standing parsers own this line already. */
function containsExactTarget(lineWords: string[], targetWords: string[]): boolean {
  if (targetWords.length === 0) return false;
  outer: for (let s = 0; s + targetWords.length <= lineWords.length; s++) {
    for (let k = 0; k < targetWords.length; k++) {
      if (lineWords[s + k] !== targetWords[k]) continue outer;
    }
    return true;
  }
  return false;
}

/**
 * Snap the recognizer's output to the closed vocabulary.
 *
 * `candidates` is the transcript first, then its alternatives (best
 * first). The decision:
 *  1. If ANY candidate already carries a legal target EXACTLY, the
 *     best such candidate is the line, unsnapped — the parsers own
 *     it from here (this is also how a good alternative beats a bad
 *     transcript: the engine's second guess, verbatim-right, wins).
 *  2. Else, if a candidate NEAR-matches a target, that span is
 *     rewritten to the target's canonical phrase — the rest of the
 *     line (the order words around a name) rides untouched.
 *  3. Else the transcript passes through exactly as heard. No snap,
 *     no invention: the honest "not heard" downstream keeps its
 *     reason.
 */
export function snapTranscript(
  candidates: readonly string[],
  vocab: SnapVocab,
): SnapResult {
  const raw = (candidates[0] ?? "").trim();
  const norm = candidates
    .map((c) => ({ text: c.trim(), words: wordsOf(c) }))
    .filter((c) => c.words.length > 0);
  if (norm.length === 0 || vocab.targets.length === 0) return { text: raw, raw };

  const targetWords = vocab.targets.map((t) => ({ t, words: wordsOf(t.phrase) }));

  // (1) Exact: the first candidate that already stands legal.
  for (const cand of norm) {
    if (targetWords.some((tw) => containsExactTarget(cand.words, tw.words))) {
      return { text: cand.text, raw };
    }
  }

  // (2) Near: rewrite the matched span to the canonical phrase.
  // Longest target first — a two-word name beats a one-word piece of it.
  const sorted = [...targetWords].sort((a, b) => b.words.length - a.words.length);
  for (const cand of norm) {
    for (const tw of sorted) {
      const span = findNearSpan(cand.words, tw.words);
      if (!span) continue;
      // A span that is already word-perfect needs no rewrite (rule 1
      // would have caught it) — anything reaching here differs.
      const out = [
        ...cand.words.slice(0, span.start),
        ...tw.words,
        ...cand.words.slice(span.start + span.len),
      ].join(" ");
      if (out === cand.words.join(" ")) continue;
      return { text: out, raw, snappedTo: { phrase: tw.t.phrase, kind: tw.t.kind } };
    }
  }

  // (3) No match: the transcript as heard, untouched.
  return { text: raw, raw };
}

// ---------------------------------------------------------------------------
// VOCABULARY BUILDERS — the closed world, assembled from plain facts
// so any surface (and any test) can build it without a GameState.
// ---------------------------------------------------------------------------

export interface SnapVocabFacts {
  /** The player's enrolled personal phrases (command book). */
  bookPhrases: readonly string[];
  /** Every hero name on the roster (aliases are derived). */
  heroNames: readonly string[];
  /** The per-planet adjutant's name, when one stands. */
  adjutantName: string | null;
  /** Station words the ear knows: the four ship stations + driver. */
  stationWords: readonly string[];
  /** Escort-field words (helm, lab, …) in the player's language. */
  fieldWords: readonly string[];
  /** Squad call-signs: roster names (their distinctive pieces are
   *  derived) plus "squad <n>" forms. */
  squadNames: readonly string[];
}

const NAME_STOPWORDS = new Set(["the", "of", "and", "el", "la", "de", "der", "die"]);

/** Distinctive contiguous pieces of a squad's roster name — the same
 *  rule the battle parser's own alias machinery uses: a lone digit or
 *  the bare word "squad" never counts as a name. */
function squadPieces(name: string): string[] {
  const toks = wordsOf(name).filter((w) => !NAME_STOPWORDS.has(w));
  const out = new Set<string>();
  for (let len = toks.length; len >= 1; len--) {
    for (let s = 0; s + len <= toks.length; s++) {
      const piece = toks.slice(s, s + len);
      if (len === 1) {
        if (/^\d+$/.test(piece[0])) continue;
        if (piece[0] === "squad") continue;
      }
      out.add(piece.join(" "));
    }
  }
  return [...out];
}

export function buildSnapVocab(facts: SnapVocabFacts): SnapVocab {
  const targets: SnapTarget[] = [];
  const seen = new Set<string>();
  const add = (phrase: string, kind: SnapTarget["kind"]) => {
    const p = normalizePhrase(phrase);
    if (!p || seen.has(`${kind}:${p}`)) return;
    seen.add(`${kind}:${p}`);
    targets.push({ phrase: p, kind });
  };
  for (const p of facts.bookPhrases) add(p, "book");
  for (const name of facts.heroNames) {
    for (const alias of heroAliases(name)) add(alias.join(" "), "hero");
  }
  if (facts.adjutantName) {
    for (const alias of heroAliases(facts.adjutantName)) add(alias.join(" "), "adjutant");
  }
  for (const w of facts.stationWords) add(w, "station");
  for (const w of facts.fieldWords) add(w, "field");
  for (const name of facts.squadNames) {
    add(name, "squad");
    for (const piece of squadPieces(name)) add(piece, "squad");
  }
  return { targets };
}
