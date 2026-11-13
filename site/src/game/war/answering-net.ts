// answering-net.ts — THE ANSWERING PARTY (owner's live report,
// Nov 13 2026: "The mic is open but no comms are answering. Called
// out by name. No answer. Called out by position. No answer.").
//
// The conviction (checkpoint, Job 1): hero-name hails and escort-field
// hails were already answered by game/comms.ts — but three parties
// stood in NO book the ear reads:
//
//   · THE ADJUTANT AS NET CONTROL. He is in the roster, so a name
//     hail reached him — and he answered like any unposted hero
//     ("I hold no post"). Nobody owned the net. Now a hail to the
//     adjutant is answered BY the adjutant as the net's officer:
//     who he is, and the go-ahead.
//   · THE CREW STATIONS. Pilot / engineer / gunner / logistics and
//     the buggy driver — the seats the owner filled on Nov 12 — had
//     no voice existence at all. Now a hail BY POSITION reaches the
//     hero SEATED at that station, who answers by position and name;
//     an UNFILLED station is never silence — the adjutant answers
//     for the net and says the station stands empty.
//   · A SQUAD CALLED BY NAME, as a hail. "Squad One?" was read by
//     every parser as a name with no verb — not an order — and died
//     as "not heard". Now the squad answers: callsign, and go ahead.
//
// A name shared by two SEATED heroes asks WHICH — the differentiation
// law holds on this net too, through the net's own standing
// clarification (judged first on the next line, like the channel's).
//
// SILENCE IS BANNED on this net: every line this module claims ends
// in an answer or a question back. Lines it does not own pass
// through untouched to the standing chain — comms, the router, the
// battle lane — whose own answers and honest not-heards stand as
// before.
//
// Answers ride the standing shape: CommsRouteResult lines WITH a
// speaker, so the rail shows them, the chirp fires on handled, and
// the standing spoken path (useSpokenCommsAnswers, device TTS)
// speaks them — the adjutant's voice where that path honestly
// stands (comms window, battle console). On the ground the same
// decision is rendered into the party radio log as text.
//
// NO new command vocabulary: this module claims HAILS only. An
// address followed by an order verb is never claimed — orders keep
// their standing doors exactly as before.

import type { CommsLine, CommsRouteResult } from "../comms";
import { heroAliases } from "../comms";
import { normalizePhrase } from "./command-book";
import { translate } from "../i18n/translate";

/** The stations a position hail can name. The four ship stations
 *  (game/vehicle-loadouts.ts SHIP_STATIONS) plus the buggy driver
 *  (game/crew-seats.ts CrewSeatId). */
export type NetStation = "pilot" | "engineer" | "gunner" | "logistics" | "driver";

export const NET_STATIONS: readonly NetStation[] = [
  "pilot",
  "engineer",
  "gunner",
  "logistics",
  "driver",
];

/** Spoken forms per station (English stems; a drawl-mangled station
 *  word reaches the parsers only after the snapper's repair). */
const STATION_FORMS: Record<NetStation, string[]> = {
  pilot: ["pilot"],
  engineer: ["engineer", "engineering"],
  gunner: ["gunner", "gunnery"],
  logistics: ["logistics"],
  driver: ["driver"],
};

/** The facts of one player's net. Built fresh per exchange from live
 *  state (components/comms-host.ts buildNetFacts), so a seat filled
 *  a minute ago answers on the next hail. */
export interface NetFacts {
  /** The per-planet adjutant — the net's standing officer. */
  adjutant: { id: string; name: string } | null;
  /** Who sits at each crew station (hero NAME), or null — the chair
   *  stands empty and the adjutant answers for it. */
  seats: Record<NetStation, string | null>;
  /** The battle squads this surface can hail (name as the roster
   *  carries it). On the desk: the reference roster's squads; in a
   *  battle: the live roster. */
  squads: { name: string }[];
  /** Every hero name on the roster — the snap vocabulary's hero
   *  book (the net itself answers only the adjutant and the seated;
   *  the rest of the roster is comms.ts's to answer). */
  heroNames: string[];
}

/** The net's one standing clarification: a hail that named two
 *  seated heroes at once, awaiting the commander's pick. Mirrors the
 *  comms channel's pending discipline — judged FIRST on the next
 *  line; cleared by a pick, a denial, or any new business. */
export interface NetPending {
  kind: "clarify-hero";
  /** The two candidates, with the station each sits at. */
  options: [{ name: string; station: NetStation }, { name: string; station: NetStation }];
  /** The word the commander spoke that matched both. */
  word: string;
}

export type NetRouteResult = CommsRouteResult & {
  /** How the net's standing clarification moved: undefined =
   *  untouched, null = cleared, a value = newly standing. */
  netPending?: NetPending | null;
};

const UNHANDLED: NetRouteResult = { handled: false, lines: [] };

function wordsOf(text: string): string[] {
  return normalizePhrase(text).split(" ").filter(Boolean);
}

function line(speaker: string | null, key: string, params?: Record<string, string>): CommsLine {
  return { speaker, key, params, heard: true };
}

function phraseList(lang: string, key: string): string[] {
  return (translate(lang, key) || "")
    .split("|")
    .map((s) => normalizePhrase(s))
    .filter(Boolean);
}

/** Does the line START by addressing one of `aliasForms` (a name's
 *  alias token-lists)? Returns the matched form's word count. */
function addressAtStart(words: string[], aliasForms: string[][]): number {
  let best = 0;
  for (const form of aliasForms) {
    if (form.length === 0 || words.length < form.length) continue;
    if (form.every((w, i) => words[i] === w)) best = Math.max(best, form.length);
  }
  return best;
}

/** Trailing words that make an address a HAIL and not an order:
 *  a bare name, or a name + report/come-in/status words. Anything
 *  carrying a real order verb is NOT claimed here — orders keep
 *  their standing doors. */
const HAIL_TAIL = new Set([
  "report", "reporting", "status", "come", "in", "comein", "do", "you",
  "copy", "read", "me", "there", "over", "go", "ahead", "how",
]);

function isHailRemainder(rest: string[]): boolean {
  return rest.every((w) => HAIL_TAIL.has(w));
}

function seatAnswer(name: string, station: NetStation, lang: string): CommsLine {
  return line(name, "net.seatAnswer", {
    name,
    station: translate(lang, `net.station.${station}`),
  });
}

/** Judge the net's standing clarification against this line:
 *  handled (a pick or a denial) / cleared (new business — the caller
 *  judges the line fresh) / standing (not an answer at all is
 *  impossible here: any non-answer line IS new business). */
export function judgeNetPending(
  pending: NetPending,
  rawText: string,
  lang: string,
): { result: NetRouteResult; cleared: boolean } {
  const words = wordsOf(rawText);
  if (words.length === 0) return { result: UNHANDLED, cleared: false };
  const joined = words.join(" ");
  // A denial clears it politely — the hail dies, nothing invented.
  const denies = phraseList(lang, "comms.kw.deny");
  if (denies.some((d) => joined === d || joined.startsWith(`${d} `))) {
    return {
      result: {
        handled: true,
        lines: [line(pending.options[0].name, "comms.clarify.denied")],
      },
      cleared: true,
    };
  }
  // Naming either candidate completes the hail: that hero answers
  // from his own station. The LONGEST alias wins — "Marcus Cole"
  // must land on Cole even though Vane also answers to "Marcus";
  // a bare first name, tied between both, is no pick at all (the
  // clarification stands and the line goes unclaimed).
  let pick: (typeof pending.options)[number] | null = null;
  let pickLen = 0;
  let tied = false;
  for (const opt of pending.options) {
    const used = addressAtStart(words, heroAliases(opt.name));
    if (used > pickLen) {
      pick = opt;
      pickLen = used;
      tied = false;
    } else if (used > 0 && used === pickLen) {
      tied = true;
    }
  }
  if (pick && !tied) {
    return {
      result: { handled: true, lines: [seatAnswer(pick.name, pick.station, lang)] },
      cleared: true,
    };
  }
  if (tied) return { result: UNHANDLED, cleared: false };
  return { result: UNHANDLED, cleared: true };
}

/**
 * Route one line through the answering party. Returns a handled
 * result when the net owns the line — a hail to the adjutant by
 * name, a hail to a seated hero by name, a hail by station (filled
 * or empty), a squad hail, or the answer to the net's standing
 * clarification — else UNHANDLED, and the standing chain proceeds
 * exactly as before.
 */
export function routeNetAnswer(
  rawText: string,
  facts: NetFacts,
  lang: string,
  pending: NetPending | null,
): NetRouteResult {
  const words = wordsOf(rawText);
  if (words.length === 0) return UNHANDLED;

  // 0. A standing clarification judges first — the commander is
  // answering a question the net itself asked.
  if (pending) {
    const judged = judgeNetPending(pending, rawText, lang);
    if (judged.result.handled) return { ...judged.result, netPending: null };
    if (judged.cleared) {
      const fresh = routeNetAnswer(rawText, facts, lang, null);
      return { ...fresh, netPending: fresh.netPending !== undefined ? fresh.netPending : null };
    }
  }

  // The station this line names, if any (rides the hail below).
  const station = stationAddressed(words);

  // 1. HAIL BY NAME — the parties this net owns: the adjutant, and
  // heroes SEATED at a station. (An unseated hero's name hail
  // belongs to comms.ts, which stands behind this module in every
  // chain and answers it from his post.)
  const named: { name: string; station: NetStation | null; adjutant: boolean }[] = [];
  if (facts.adjutant) {
    const used = addressAtStart(words, heroAliases(facts.adjutant.name));
    if (used > 0 && isHailRemainder(words.slice(used))) {
      named.push({ name: facts.adjutant.name, station: null, adjutant: true });
    }
  }
  for (const seat of NET_STATIONS) {
    const seated = facts.seats[seat];
    if (!seated) continue;
    if (facts.adjutant && seated === facts.adjutant.name) continue; // counted above
    const used = addressAtStart(words, heroAliases(seated));
    if (used > 0 && isHailRemainder(words.slice(used))) {
      named.push({ name: seated, station: seat, adjutant: false });
    }
  }
  // The line naming the station too settles it outright ("Pilot
  // Marcus" / "Marcus, pilot" both name one man at one chair).
  const settled = station ? named.find((n) => n.station === station) : null;
  const party = settled ?? (named.length === 1 ? named[0] : null);
  if (party) {
    if (party.adjutant) {
      return {
        handled: true,
        lines: [line(party.name, "net.adjutantAnswer", { name: party.name })],
      };
    }
    return { handled: true, lines: [seatAnswer(party.name, party.station!, lang)] };
  }
  if (named.length >= 2 && named.every((n) => n.station)) {
    // DIFFERENTIATION LAW: one word, two seated heroes — ask which.
    // (A first-name collision with the ADJUTANT resolves to the
    // adjutant — he is net control, and the seated namesake stays
    // reachable by his station or his full name.)
    const [a, b] = named;
    const speaker = facts.adjutant?.name ?? a.name;
    return {
      handled: true,
      lines: [
        line(speaker, "comms.clarify.which", {
          word: words[0],
          a: a.name,
          b: b.name,
        }),
      ],
      netPending: {
        kind: "clarify-hero",
        options: [
          { name: a.name, station: a.station! },
          { name: b.name, station: b.station! },
        ],
        word: words[0],
      },
    };
  }

  const adjutantNamed = named.find((n) => n.adjutant);
  if (adjutantNamed) {
    return {
      handled: true,
      lines: [line(adjutantNamed.name, "net.adjutantAnswer", { name: adjutantNamed.name })],
    };
  }

  // 2. HAIL BY POSITION — a station word opens the line. The seated
  // hero answers by position and name; the empty chair is answered
  // by the adjutant, who says the station stands empty.
  if (station) {
    const seated = facts.seats[station];
    const stationWord = translate(lang, `net.station.${station}`);
    if (seated) {
      return { handled: true, lines: [seatAnswer(seated, station, lang)] };
    }
    if (facts.adjutant) {
      return {
        handled: true,
        lines: [
          line(facts.adjutant.name, "net.seatEmpty", {
            name: facts.adjutant.name,
            station: stationWord,
          }),
        ],
      };
    }
    // No adjutant stands (a state the game never ships — but silence
    // is banned): the net itself answers, speakerless, honestly.
    return {
      handled: true,
      lines: [line(null, "net.seatEmptyNoOfficer", { station: stationWord })],
    };
  }

  // 3. HAIL BY NAME — a squad. A bare callsign (or callsign + hail
  // words) is a hail, not an order: the squad answers with its
  // callsign and the go-ahead. A callsign followed by an order verb
  // is NOT claimed — the router/battle lane owns orders.
  for (const squad of facts.squads) {
    const used = addressAtStart(words, squadAliasForms(squad.name));
    if (used > 0 && isHailRemainder(words.slice(used))) {
      return {
        handled: true,
        lines: [line(squad.name, "net.squadAnswer", { name: squad.name })],
      };
    }
  }

  return UNHANDLED;
}

/** Which station a line addresses, if any: a station word among the
 *  first two words (an address rides the front of a call: "Pilot?",
 *  "Pilot, report", "Hey gunner"). Deliberately narrow — a station
 *  word buried mid-order ("squad 1, cover the gunner") is not an
 *  address, and orders are never this module's business. */
export function stationAddressed(words: string[]): NetStation | null {
  const head = words.slice(0, 2);
  for (const station of NET_STATIONS) {
    for (const form of STATION_FORMS[station]) {
      if (head.includes(form)) return station;
    }
  }
  return null;
}

const NAME_STOPWORDS = new Set(["the", "of", "and", "el", "la", "de", "der", "die"]);

/** Alias forms for a squad's roster name, for ADDRESS matching:
 *  the full name and its distinctive pieces (same rule as the
 *  parser's: no lone digit, no bare "squad"). */
function squadAliasForms(name: string): string[][] {
  const toks = wordsOf(name).filter((w) => !NAME_STOPWORDS.has(w));
  const out: string[][] = [];
  const seen = new Set<string>();
  const add = (piece: string[]) => {
    if (piece.length === 0) return;
    const key = piece.join(" ");
    if (seen.has(key)) return;
    seen.add(key);
    out.push(piece);
  };
  add(toks);
  for (let len = toks.length - 1; len >= 1; len--) {
    for (let s = 0; s + len <= toks.length; s++) {
      const piece = toks.slice(s, s + len);
      if (len === 1 && (/^\d+$/.test(piece[0]) || piece[0] === "squad")) continue;
      add(piece);
    }
  }
  return out;
}
