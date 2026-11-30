// voice-command.ts — BATTLE VOICE COMMAND v1 parser (owner 2026-10-22).
//
// Voice is an INPUT DOOR onto the standing battle orders, never a parallel
// command system: this module turns one line of text (typed, or a speech
// transcript) into plain order intents that BattleScene dispatches through
// the exact doors the tap layer uses (issueOrder / the ui-store stance,
// fire-mode and cover setters). It holds no battle state and issues nothing
// itself.
//
// Grammar (design/battle-voice-command.md): NAME + VERB/DIRECTION + DISTANCE.
//   "Squad 1, advance 20 paces" · "Delta squad, hold fast and cover Alpha"
//   "Frank, left" · "North, 10 paces" (falls back to the selected squad)
//
// UNIVERSAL ADDRESSABILITY (owner 2026-10-22): the command set is the
// standing canonical order set, and ANY squad under the player's command is
// addressable by its CURRENT name/call-sign. Names are resolved from the
// live roster handed in at parse time — never a hardcoded squad list — so a
// squad renamed to anything at all ("Tempest", "Hans's Hammers") still
// answers to its name.
//
// SAFETY (Click Law): unparseable or ambiguous input yields NO order and a
// "not heard" result. A misheard order must never silently move troops, so
// every doubt path (two directions, two distances, a cover with no
// resolvable target, a verb with no resolvable squad) fails closed.

import { translate } from "../i18n/translate";
import { editDistance, repairTokens, tokenClose } from "./voice-ear";

export type VoiceDir = "north" | "south" | "east" | "west";

/** One squad as the parser sees it — a slice of the live battle roster. */
export interface VoiceSquadRef {
  id: string;
  name: string;
}

/** HELM actions (owner 2026-10-22): the control family — orders to the
 *  battle's own helm, not to a squad. They ride the same state the tap
 *  controls use (manual flag, camera mode, radar window). */
export type HelmAction =
  | "autoOn"
  | "autoOff"
  // "Turning the helm over to you" (owner 2026-10-22): AUTO handed to
  // the appointed helm Escort — a distinct action from the plain AUTO
  // keywords because the dispatcher must gate it on an Escort existing
  // and name them in the receipt. The canonical phrase for MANUAL is
  // "I'm taking the helm" — it rides the autoOff list (helmTakeHelm).
  | "giveHelm"
  | "pov"
  | "map"
  | "radarExpand"
  | "radarMinimize";

export type VoiceOrder =
  | { kind: "move"; squadId: string; squadName: string; dir: VoiceDir; paces: number }
  | { kind: "fallback"; squadId: string; squadName: string; paces: number }
  | { kind: "hold"; squadId: string; squadName: string }
  | { kind: "cover"; squadId: string; squadName: string; targetId: string; targetName: string }
  | { kind: "fireFree"; squadId: string; squadName: string }
  // ADVANCE WITHIN WEAPONS RANGE AND OPEN FIRE (owner 2026-10-22): the
  // compound standing order — advance until in weapons range, then open
  // fire. Dispatched onto the judged move door + the fire-mode setters;
  // the range stop lives in the sim (charge.ts WEAPONS_RANGE).
  | { kind: "advanceFire"; squadId: string; squadName: string }
  // CHARGE THE LINE (owner 2026-10-22): full close on the enemy line and
  // break through. The break/hold equation lives in game/war/charge.ts;
  // the parser only emits the intent.
  | { kind: "charge"; squadId: string; squadName: string }
  // FOLLOW (owner 2026-11-11): pursue the enemy — the designated enemy
  // if one stands, else the nearest the squad knows; the scene keeps
  // re-stamping the pursuit as the enemy moves (battle-scene-ui-store
  // squadFollow), the same seam cover rides.
  | { kind: "follow"; squadId: string; squadName: string }
  // RETURN FIRE (owner 2026-11-11): a fire-discipline order — the squad
  // holds its fire until it is fired upon (SquadFireMode "return").
  | { kind: "returnFire"; squadId: string; squadName: string }
  // COMMANDS (owner 2026-11-11): "commands"/"help" is a meta-order —
  // it opens the Commands window and never reaches the order judge.
  // parseCommandLine (command-book.ts) intercepts it before the
  // standard parse; the kind stands here so the one door can speak it.
  | { kind: "commands" }
  // CALL FOR REINFORCEMENTS (owner 2026-11-11): NOT a squad order — a
  // BROADCAST. It goes out over the comms channel, into world chat and
  // into the alliance (Covenant) chat, carrying a JOIN card, and it
  // overrides — no quiet state holds it back. THE ARENA EXCEPTION
  // (owner 2026-11-11): the Arena is separate wiring; no outside call
  // leaves an arena fight. The parser hears the call everywhere; the
  // DISPATCHER refuses it on arena-wired scenes with a plain line.
  | { kind: "reinforcements" }
  // HELM/CONTROL (owner 2026-10-22): no squad — the helm itself answers.
  | { kind: "helm"; action: HelmAction }
  // The packet's "set siege distance" clause is RECOGNIZED but there is no
  // siege-distance order in the tap layer yet — the dispatcher answers with
  // an honest "isn't a settable order yet" receipt and issues nothing.
  | { kind: "siegeUnavailable"; squadId: string; squadName: string; band: "max" | "close" | null };

export interface VoiceParse {
  heard: boolean;
  orders: VoiceOrder[];
  /** True when the line addressed ALL squads (the collective address,
   *  owner 2026-11-10): `orders` then carries one order per squad under
   *  the player's command, receipts land per squad. */
  collective?: boolean;
  /** The line as the strict parser judged it (after the tolerant ear's
   *  repair) — the honest echo the not-heard receipt shows the player,
   *  so a mishearing is visible instead of a bare refusal. */
  heardText?: string;
  /** When the line was NOT heard: the nearest canonical orders the
   *  commander may have meant (voice-ear scoring against the same
   *  grammar). The surface offers them as tappable chips; a chip tap
   *  re-enters as the canonical line, judged by this same parser.
   *  Empty when nothing is close — garbage still earns nothing. */
  suggestions?: string[];
}

/** Default advance/fallback distance when the commander gives none. */
export const VOICE_DEFAULT_PACES = 20;

// ---------------------------------------------------------------------------
// Normalization: lowercase, fold Persian/Arabic-Indic digits to ASCII, drop
// ZWNJ/tatweel/Arabic diacritics, unify Arabic ي/ك to Persian ی/ک, and turn
// punctuation into spaces. Accents are KEPT (es/pt keyword lists carry the
// accented forms; unaccented variants are listed alongside).
// ---------------------------------------------------------------------------

export function normalizeVoiceText(raw: string): string {
  let s = raw.toLowerCase();
  s = s.replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0)); // Persian digits
  s = s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)); // Arabic-Indic digits
  s = s.replace(/ي/g, "ی").replace(/ك/g, "ک");
  s = s.replace(/[‌ـً-ٰٟ]/g, ""); // ZWNJ, tatweel, harakat
  s = s.replace(/[.,;:!?…"'«»“”‘’()[\]{}—–\-_/\\|@#*•·،؛؟]/g, " ");
  return s.replace(/\s+/g, " ").trim();
}

function tokensOf(normalized: string): string[] {
  return normalized.length === 0 ? [] : normalized.split(" ");
}

// ---------------------------------------------------------------------------
// Number words per language (digits always work). Values 1..19, the tens,
// and 100; a tens word followed by a unit word (optionally joined by the
// language's "and") sums — "twenty five", "veinte y cinco", "بیست و پنج".
// ---------------------------------------------------------------------------

const NUMBER_WORDS: Record<string, Record<string, number>> = {
  en: {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
    eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
    seventy: 70, eighty: 80, ninety: 90, hundred: 100,
  },
  es: {
    uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
    diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciséis: 16, dieciseis: 16,
    diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, treinta: 30, cuarenta: 40,
    cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100,
  },
  "pt-BR": {
    um: 1, uma: 1, dois: 2, duas: 2, três: 3, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7,
    oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, catorze: 14, quinze: 15,
    dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40,
    cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100,
  },
  ru: {
    один: 1, одна: 1, одно: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7,
    восемь: 8, девять: 9, десять: 10, одиннадцать: 11, двенадцать: 12, тринадцать: 13,
    четырнадцать: 14, пятнадцать: 15, шестнадцать: 16, семнадцать: 17, восемнадцать: 18,
    девятнадцать: 19, двадцать: 20, тридцать: 30, сорок: 40, пятьдесят: 50, шестьдесят: 60,
    семьдесят: 70, восемьдесят: 80, девяносто: 90, сто: 100,
  },
  fa: {
    یک: 1, دو: 2, سه: 3, چهار: 4, پنج: 5, شش: 6, هفت: 7, هشت: 8, نه: 9, ده: 10,
    یازده: 11, دوازده: 12, سیزده: 13, چهارده: 14, پانزده: 15, شانزده: 16, هفده: 17, هجده: 18,
    نوزده: 19, بیست: 20, سی: 30, چهل: 40, پنجاه: 50, شصت: 60, هفتاد: 70, هشتاد: 80, نود: 90, صد: 100,
  },
};

const NUMBER_JOINERS = new Set(["and", "y", "e", "و"]);

function numberWord(lang: string, token: string): number | null {
  const table = NUMBER_WORDS[lang] ?? NUMBER_WORDS.en;
  const v = table[token];
  return v === undefined ? null : v;
}

/** Every number in the token stream (digits or words), compounds merged. */
function scanNumbers(lang: string, tokens: string[], masked: boolean[]): { value: number; at: number }[] {
  const found: { value: number; at: number }[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (masked[i]) continue;
    const tok = tokens[i];
    let value: number | null = null;
    if (/^\d+$/.test(tok)) value = parseInt(tok, 10);
    else value = numberWord(lang, tok);
    if (value === null) continue;
    // Compound: tens + [joiner] + unit sums into one number.
    if (value >= 20 && value < 100 && value % 10 === 0) {
      let j = i + 1;
      if (j < tokens.length && NUMBER_JOINERS.has(tokens[j])) j += 1;
      if (j < tokens.length && !masked[j]) {
        const unit = numberWord(lang, tokens[j]);
        if (unit !== null && unit >= 1 && unit <= 9) {
          found.push({ value: value + unit, at: i });
          for (let k = i + 1; k <= j; k++) masked[k] = true;
          continue;
        }
      }
    }
    found.push({ value, at: i });
  }
  return found;
}

// ---------------------------------------------------------------------------
// Keyword grammar from the i18n catalogues — pipe-separated phrase lists,
// normalized exactly like the input so both sides fold identically.
// ---------------------------------------------------------------------------

interface Grammar {
  squadWords: string[];
  /** The collective address phrases ("all squads") per language. */
  allSquads: string[][];
  advance: string[][];
  hold: string[][];
  fallback: string[][];
  cover: string[][];
  fireFree: string[][];
  follow: string[][];
  returnFire: string[][];
  reinforce: string[][];
  charge: string[][];
  weaponsRange: string[][];
  siege: string[][];
  bandMax: string[][];
  bandClose: string[][];
  dirs: Record<VoiceDir, string[][]>;
  paces: string[][];
  vecAliases: Record<string, string[][]>; // english name-label -> phrases
  helm: Record<HelmAction, string[][]>;
}

const VEC_KEYS: Record<string, string> = {
  main: "voice.kw.vecMain",
  "flank l": "voice.kw.vecFlankLeft",
  "flank r": "voice.kw.vecFlankRight",
  rear: "voice.kw.vecRear",
  reserve: "voice.kw.vecReserve",
};

function phraseList(lang: string, key: string): string[][] {
  const raw = translate(lang, key);
  if (!raw || raw === key) return [];
  return raw
    .split("|")
    .map((p) => tokensOf(normalizeVoiceText(p)))
    .filter((t) => t.length > 0);
}

function wordList(lang: string, key: string): string[] {
  const raw = translate(lang, key);
  if (!raw || raw === key) return [];
  return raw.split("|").map((p) => normalizeVoiceText(p)).filter((s) => s.length > 0);
}

function loadGrammar(lang: string): Grammar {
  const vecAliases: Record<string, string[][]> = {};
  for (const [label, key] of Object.entries(VEC_KEYS)) vecAliases[label] = phraseList(lang, key);
  return {
    squadWords: wordList(lang, "voice.kw.squad"),
    allSquads: phraseList(lang, "voice.kw.allSquads"),
    advance: phraseList(lang, "voice.kw.advance"),
    hold: phraseList(lang, "voice.kw.hold"),
    fallback: phraseList(lang, "voice.kw.fallback"),
    cover: phraseList(lang, "voice.kw.cover"),
    fireFree: phraseList(lang, "voice.kw.fireFree"),
    follow: phraseList(lang, "voice.kw.follow"),
    returnFire: phraseList(lang, "voice.kw.returnFire"),
    reinforce: phraseList(lang, "voice.kw.reinforce"),
    charge: phraseList(lang, "voice.kw.charge"),
    weaponsRange: phraseList(lang, "voice.kw.weaponsRange"),
    siege: phraseList(lang, "voice.kw.siege"),
    helm: {
      autoOn: phraseList(lang, "voice.kw.helmAutoOn"),
      // "I'm taking the helm" is the canonical MANUAL phrase (owner
      // 2026-10-22) — it joins the plain autoOff keywords as an equal.
      autoOff: [
        ...phraseList(lang, "voice.kw.helmAutoOff"),
        ...phraseList(lang, "voice.kw.helmTakeHelm"),
      ],
      giveHelm: phraseList(lang, "voice.kw.helmGiveHelm"),
      pov: phraseList(lang, "voice.kw.helmPov"),
      map: phraseList(lang, "voice.kw.helmMap"),
      radarExpand: phraseList(lang, "voice.kw.helmRadarExpand"),
      radarMinimize: phraseList(lang, "voice.kw.helmRadarMinimize"),
    },
    bandMax: phraseList(lang, "voice.kw.bandMax"),
    bandClose: phraseList(lang, "voice.kw.bandClose"),
    dirs: {
      north: phraseList(lang, "voice.kw.north"),
      south: phraseList(lang, "voice.kw.south"),
      east: phraseList(lang, "voice.kw.east"),
      west: phraseList(lang, "voice.kw.west"),
    },
    paces: phraseList(lang, "voice.kw.paces"),
    vecAliases,
  };
}

/** The vocabulary the tolerant ear may repair TOWARD for one parse:
 *  every word the grammar itself can mean (all keyword phrase lists,
 *  squad words, vector aliases), the live roster's name words and
 *  aliases, the number words in the player's language and English, the
 *  number joiners, the helm filler, and the Escort's name words. A
 *  transcript token outside this set is either a plausible mishearing
 *  of one of these (repair) or genuinely foreign (left alone). */
function earVocabulary(
  grammar: Grammar,
  lang: string,
  squads: VoiceSquadRef[],
  escortName?: string | null,
): Set<string> {
  const vocab = new Set<string>();
  const addPhrase = (p: string[]) => {
    for (const t of p) vocab.add(t);
  };
  const lists: string[][][] = [
    grammar.allSquads,
    grammar.advance, grammar.hold, grammar.fallback, grammar.cover,
    grammar.fireFree, grammar.follow, grammar.returnFire, grammar.reinforce,
    grammar.charge, grammar.weaponsRange, grammar.siege,
    grammar.bandMax, grammar.bandClose, grammar.paces,
    Object.values(grammar.dirs).flat(),
    Object.values(grammar.vecAliases).flat(),
    Object.values(grammar.helm).flat(),
  ];
  for (const list of lists) for (const p of list) addPhrase(p);
  for (const w of grammar.squadWords) vocab.add(w);
  for (const table of [NUMBER_WORDS[lang], NUMBER_WORDS.en]) {
    if (table) for (const w of Object.keys(table)) vocab.add(w);
  }
  for (const j of NUMBER_JOINERS) vocab.add(j);
  for (const f of HELM_FILLER) vocab.add(f);
  for (const squad of squads) {
    addPhrase(tokensOf(normalizeVoiceText(squad.name)));
    for (const alias of squadAliases(squad, grammar, lang)) addPhrase(alias);
  }
  if (escortName) addPhrase(tokensOf(normalizeVoiceText(escortName)));
  return vocab;
}

// ---------------------------------------------------------------------------
// Span matching over tokens. A "span" is a contiguous run of token indexes.
// ---------------------------------------------------------------------------

interface Span {
  start: number;
  len: number;
  squadId: string;
}

/** All start indexes where `phrase` matches tokens contiguously (unmasked). */
function findPhrase(tokens: string[], masked: boolean[], phrase: string[]): number[] {
  const hits: number[] = [];
  if (phrase.length === 0 || phrase.length > tokens.length) return hits;
  outer: for (let i = 0; i + phrase.length <= tokens.length; i++) {
    for (let k = 0; k < phrase.length; k++) {
      if (masked[i + k] || tokens[i + k] !== phrase[k]) continue outer;
    }
    hits.push(i);
  }
  return hits;
}

function anyPhrase(tokens: string[], masked: boolean[], phrases: string[][]): number[] {
  const hits: number[] = [];
  for (const p of phrases) hits.push(...findPhrase(tokens, masked, p));
  return hits;
}

function maskSpan(masked: boolean[], start: number, len: number): void {
  for (let i = start; i < start + len && i < masked.length; i++) masked[i] = true;
}

// ---------------------------------------------------------------------------
// Name resolution — the heart of universal addressability. For each roster
// squad we build every alias a commander might naturally say:
//   · the full current name ("squad 1 main", "hans's hammers", "tempest")
//   · every distinctive contiguous piece of it ("flank l", "main", "hammers")
//     — a lone squad-word or a lone digit never counts as distinctive
//   · "<squad word> <number>" in the player's language ("escuadrón 1")
//   · the localized vector words for the vector label inside the name
//     (a Spanish commander says "principal" for the squad named "— Main")
// The longest alias spoken wins; a tie between two different squads is
// ambiguity and fails closed.
// ---------------------------------------------------------------------------

function squadAliases(squad: VoiceSquadRef, grammar: Grammar, lang: string): string[][] {
  const nameTokens = tokensOf(normalizeVoiceText(squad.name));
  const aliases: string[][] = [];
  const seen = new Set<string>();
  const add = (toks: string[]) => {
    if (toks.length === 0) return;
    const key = toks.join(" ");
    if (seen.has(key)) return;
    seen.add(key);
    aliases.push(toks);
  };
  add(nameTokens);
  // Distinctive contiguous pieces of the name.
  for (let len = nameTokens.length - 1; len >= 1; len--) {
    for (let start = 0; start + len <= nameTokens.length; start++) {
      const piece = nameTokens.slice(start, start + len);
      if (len === 1) {
        const only = piece[0];
        if (/^\d+$/.test(only)) continue; // a bare digit is a distance, not a name
        if (grammar.squadWords.includes(only)) continue; // "squad" alone names nobody
        if (only === (translate(lang, "voice.kw.squad") || "")) continue;
      }
      add(piece);
    }
  }
  // "<squad word> <number>" in the player's language, number from the name.
  const numTok = nameTokens.find((t) => /^\d+$/.test(t));
  if (numTok) {
    const numVal = parseInt(numTok, 10);
    const wordForms = Object.entries(NUMBER_WORDS[lang] ?? NUMBER_WORDS.en)
      .filter(([, v]) => v === numVal)
      .map(([w]) => w);
    for (const sw of grammar.squadWords) {
      const swToks = tokensOf(sw);
      add([...swToks, numTok]);
      for (const wf of wordForms) add([...swToks, wf]);
    }
  }
  // Localized vector words for the vector label carried in the name.
  const nameJoined = nameTokens.join(" ");
  for (const [label, phrases] of Object.entries(grammar.vecAliases)) {
    if (nameJoined.includes(label)) for (const p of phrases) add(p);
  }
  return aliases;
}

/** Resolve the best squad name span in the text. The longest mention wins,
 *  earliest first — two DIFFERENT squads mentioned in one breath ("Delta,
 *  cover Alpha") is a compound order, not ambiguity. "ambiguous" is only
 *  for the same span matching two different squads (two squads that share
 *  a name): there is no safe guess, so the command fails closed. */
function resolveSquadSpan(
  tokens: string[],
  masked: boolean[],
  squads: VoiceSquadRef[],
  grammar: Grammar,
  lang: string,
): { span: Span } | { ambiguous: true } | null {
  let best: Span | null = null;
  let sameSpanOtherSquad = false;
  for (const squad of squads) {
    for (const alias of squadAliases(squad, grammar, lang)) {
      for (const start of findPhrase(tokens, masked, alias)) {
        if (
          !best ||
          alias.length > best.len ||
          (alias.length === best.len && start < best.start)
        ) {
          best = { start, len: alias.length, squadId: squad.id };
          sameSpanOtherSquad = false;
        } else if (
          alias.length === best.len &&
          start === best.start &&
          squad.id !== best.squadId
        ) {
          sameSpanOtherSquad = true;
        }
      }
    }
  }
  if (!best) return null;
  if (sameSpanOtherSquad) return { ambiguous: true };
  return { span: best };
}

// ---------------------------------------------------------------------------
// HELM/CONTROL scan (owner 2026-10-22). Control commands are addressed to
// the helm, not a squad — "enter auto mode", "POV", "expand radar". They
// are matched on the raw token stream BEFORE squad parsing. Overlaps
// resolve longest-phrase-first ("exit auto mode" beats the "auto mode"
// inside it — different actions, the longer phrase is the one spoken).
// Two DIFFERENT helm actions in one breath is a contradiction and fails
// closed; the same action said twice is one order.
// ---------------------------------------------------------------------------

interface HelmSpan {
  start: number;
  len: number;
}

type HelmScan =
  | { action: HelmAction; spans: HelmSpan[] }
  | { conflict: true }
  | null;

function scanHelm(tokens: string[], grammar: Grammar): HelmScan {
  const hits: { action: HelmAction; start: number; len: number }[] = [];
  const unmasked = tokens.map(() => false);
  (Object.keys(grammar.helm) as HelmAction[]).forEach((action) => {
    for (const phrase of grammar.helm[action]) {
      for (const start of findPhrase(tokens, unmasked, phrase)) {
        hits.push({ action, start, len: phrase.length });
      }
    }
  });
  if (hits.length === 0) return null;
  // Longest phrase first; a hit that overlaps an accepted one is the
  // shorter phrase living inside it ("auto mode" in "exit auto mode").
  hits.sort((a, b) => b.len - a.len || a.start - b.start);
  const taken = tokens.map(() => false);
  const accepted: typeof hits = [];
  for (const h of hits) {
    let overlaps = false;
    for (let i = h.start; i < h.start + h.len; i++) if (taken[i]) overlaps = true;
    if (overlaps) continue;
    maskSpan(taken, h.start, h.len);
    accepted.push(h);
  }
  const actions = [...new Set(accepted.map((h) => h.action))];
  if (actions.length > 1) return { conflict: true };
  return { action: actions[0], spans: accepted.map(({ start, len }) => ({ start, len })) };
}

/** Filler a commander naturally wraps around a handover ("turning the
 *  helm over to you, please"). Anything left after a giveHelm phrase
 *  beyond these words is read as a NAME — and a name is a claim about
 *  WHO takes the helm, so it is checked, never waved through. */
const HELM_FILLER = new Set([
  "to", "you", "the", "over", "and", "please", "now", "helm", "a", "an",
  "el", "la", "los", "las", "por", "favor", "o", "você", "voce",
  "тебе", "пожалуйста", "لطفا",
]);

/** Does the leftover tail name the appointed Escort? The tail must BE a
 *  piece of the Escort's name ("Vera" for "Vera Lindqvist", "Hans's" is
 *  not enough on its own — a full distinctive piece or the whole name),
 *  or carry the whole name inside it. Anything else is a different name
 *  than the one appointed — and the helm never changes hands silently. */
function nameTailMatches(tail: string[], escortName: string): boolean {
  if (tail.length === 0 || !escortName) return false;
  const nameToks = tokensOf(normalizeVoiceText(escortName));
  if (nameToks.length === 0) return false;
  const tailJoined = tail.join(" ");
  for (let len = 1; len <= nameToks.length; len++) {
    for (let s = 0; s + len <= nameToks.length; s++) {
      if (nameToks.slice(s, s + len).join(" ") === tailJoined) return true;
    }
  }
  return ` ${tailJoined} `.includes(` ${nameToks.join(" ")} `);
}

/** Does what remains of the line (helm phrases masked out) even ATTEMPT
 *  a troop order — a squad name, a verb phrase, a direction? Used by the
 *  helm-only path: a line that tried to order troops AND work the helm,
 *  where the troop half didn't parse, fails closed whole. Pure filler
 *  around a helm command is fine — the helm actions move no troops. */
function hasOrderSignals(
  tokens: string[],
  masked: boolean[],
  squads: VoiceSquadRef[],
  grammar: Grammar,
  lang: string,
): boolean {
  const verbLists = [
    grammar.advance,
    grammar.hold,
    grammar.fallback,
    grammar.cover,
    grammar.fireFree,
    grammar.follow,
    grammar.returnFire,
    grammar.charge,
    grammar.weaponsRange,
    grammar.siege,
  ];
  for (const list of verbLists) if (anyPhrase(tokens, masked, list).length > 0) return true;
  for (const d of Object.keys(grammar.dirs) as VoiceDir[]) {
    if (anyPhrase(tokens, masked, grammar.dirs[d]).length > 0) return true;
  }
  if (squads.length > 0 && resolveSquadSpan(tokens, masked, squads, grammar, lang)) return true;
  return false;
}

// ---------------------------------------------------------------------------
// NEAREST-ORDER SUGGESTIONS (owner 2026-11-10): a line that was heard but
// not understood must not dead-end at "say it again" — the Nov 2 fix
// promised the nearest orders as tappable chips, and the battle surface
// never got them. Scoring is the tolerant ear's own closeness, token by
// token, against a small canon of whole orders built from the LIVE
// roster (the first squad stands for its kind in the label; a chip
// re-enters as text and is judged by the strict parser like any line).
// Only genuinely near misses earn chips: a fixed token-closeness floor,
// at most three chips, and a garbled line still executes NOTHING — the
// chips are an offer, never an execution.
// ---------------------------------------------------------------------------

interface CanonOrder {
  /** The canonical line a chip tap speaks/submits. */
  line: string;
  /** The order's own words, for closeness scoring. */
  words: string[];
}

function canonOrders(grammar: Grammar, lang: string, squads: VoiceSquadRef[]): CanonOrder[] {
  if (squads.length === 0) return [];
  const rep = squads[0];
  const first = (lists: string[][]): string =>
    lists.length > 0 ? lists[0].join(" ") : "";
  // Canon lines are LABELS, not roster text: the chip shows the order
  // in the book's own plain words ("Squad 1 — charge the line"), built
  // from the language's squad word + the representative squad's number
  // where it carries one — NEVER the roster name's display form (its
  // em-dash and vector words normalize into tokens no spoken line can
  // match). Each label is verified at build time to re-parse through
  // the strict parser to the very order it names; a label that fails
  // is dropped, so a chip can never promise what it doesn't deliver.
  const squadWord = grammar.squadWords[0] ?? "";
  const repNum = tokensOf(normalizeVoiceText(rep.name)).find((t) => /^\d+$/.test(t));
  const label = repNum ? `${squadWord} ${repNum}` : tokensOf(normalizeVoiceText(rep.name)).join(" ");
  const canon: CanonOrder[] = [];
  const push = (line: string) => {
    const words = tokensOf(normalizeVoiceText(line));
    if (words.length > 0) canon.push({ line, words });
  };
  push(`${label} ${first(grammar.charge)}`);
  push(`${label} ${first(grammar.fireFree)}`);
  push(`${label} ${first(grammar.returnFire)}`);
  push(`${label} ${first(grammar.follow)}`);
  push(`${label} ${first(grammar.hold)}`);
  push(`${label} ${first(grammar.fallback)}`);
  push(`${label} ${first(grammar.advance)} ${VOICE_DEFAULT_PACES} ${first(grammar.paces)}`.trim());
  // NB: no weaponsRange canon line — "advance to weapons range" re-enters
  // as squad + advance words ONLY, which the strict parser reads as a
  // plain MOVE, not the advanceFire compound it labels. A chip must mean
  // exactly what it says, so inexact canons are not offered.
  // The collective forms ride along when the grammar carries them.
  if (grammar.allSquads.length > 0) {
    const all = grammar.allSquads[0].join(" ");
    push(`${all} ${first(grammar.charge)}`);
    push(`${all} ${first(grammar.fireFree)}`);
  }
  void lang;
  return canon;
}

/** The up-to-three nearest canonical orders for an unheard line. A
 *  canon earns a chip when MOST of its words have a plausible hearing
 *  in the line (a strict majority, and for two-word orders both) — a
 *  refusal like "charge north and south" (two directions) still points
 *  at the charge it nearly was, while pure garbage earns nothing. */
export function nearestVoiceOrders(
  tokens: string[],
  grammar: Grammar,
  lang: string,
  squads: VoiceSquadRef[],
): string[] {
  const canon = canonOrders(grammar, lang, squads);
  const scored: { line: string; score: number; matched: number }[] = [];
  for (const c of canon) {
    // Cheap tokens (the address's short words — digits, "all") are
    // near-homophones of half the language and prove nothing; they are
    // excluded from the closeness vote. The ORDER's words are the
    // evidence: the squad word, the verb phrases, the distance words.
    const scoredWords = c.words.filter((w) => w.length > 2);
    if (scoredWords.length === 0) continue;
    let sum = 0;
    let matched = 0;
    for (const w of scoredWords) {
      let best = Infinity;
      for (const t of tokens) {
        if (tokenClose(t, w)) best = Math.min(best, editDistance(t, w));
      }
      if (best !== Infinity) {
        matched += 1;
        sum += best;
      }
    }
    const need = Math.max(2, Math.ceil(scoredWords.length * 0.6));
    if (matched < need) continue;
    scored.push({ line: c.line, score: sum - matched * 2, matched });
  }
  scored.sort((a, b) => a.score - b.score || b.matched - a.matched);
  return scored.slice(0, 3).map((s) => s.line);
}

// ---------------------------------------------------------------------------
// The parser.
// ---------------------------------------------------------------------------

const NOT_HEARD: VoiceParse = { heard: false, orders: [] };

export function parseVoiceCommand(
  rawText: string,
  lang: string,
  squads: VoiceSquadRef[],
  selectedSquadId: string | null,
  /** The appointed helm Escort's current name (owner 2026-10-22) — the
   *  handover phrase may address them by name ("turning the helm over
   *  to you, Vera"); a spoken name that ISN'T the Escort's fails the
   *  whole line closed. Null = no Escort appointed: the unnamed phrase
   *  still parses (the dispatcher gates it), a named one cannot match. */
  escortName?: string | null,
): VoiceParse {
  const tokens = tokensOf(normalizeVoiceText(rawText));
  if (tokens.length === 0) return NOT_HEARD;
  const grammar = loadGrammar(lang);

  // THE TOLERANT EAR (owner grade 2026-11-02): the recognizer runs and
  // the echo comes back — but garbled ("haul position", "squad won"),
  // and an exact-token judge hears nothing. Before judging, repair each
  // token toward the vocabulary THIS parse can mean — the grammar's own
  // words, the live roster's names, the number words — one plausible
  // hearing only, doubts left untouched (voice-ear.ts). The strict
  // parser below then judges the repaired line with every fail-closed
  // guard intact: repair can clarify a word, never invent an order.
  const heard = repairTokens(tokens, earVocabulary(grammar, lang, squads, escortName));
  const heardText = heard.join(" ");
  // A refusal carries the honest echo + (usually) the nearest orders —
  // the commander sees WHAT was heard and what it may have meant.
  const refuse = (): VoiceParse => ({
    heard: false,
    orders: [],
    heardText,
    suggestions: nearestVoiceOrders(heard, grammar, lang, squads),
  });

  // 0) HELM — control commands need no squad and work even with an empty
  //    roster. Two different helm actions in one breath fail closed.
  const helm = scanHelm(heard, grammar);
  if (helm && "conflict" in helm) return refuse();

  // 0.25) CALL FOR REINFORCEMENTS (owner 2026-11-11) — a BROADCAST,
  //    not an order: it needs no squad, and it overrides the rest of
  //    the breath (nothing else in the line executes). Heard on every
  //    surface; the dispatcher owns the one refusal — the Arena,
  //    whose wiring is separate and lets no outside call out.
  if (anyPhrase(heard, heard.map(() => false), grammar.reinforce).length > 0) {
    return { heard: true, orders: [{ kind: "reinforcements" }], heardText };
  }

  // 0.5) THE COLLECTIVE ADDRESS (owner 2026-11-10): "all squads" speaks
  //    to every squad under the player's command at once — "all squads
  //    charge the line", "all squads, weapons free". The phrase masks
  //    out and the remainder is judged ONCE against a stand-in squad,
  //    then fanned out per squad. Collective + a named squad in the same
  //    breath is a contradiction and fails closed; the fan-out covers
  //    only the plain order families (move/fallback/hold/fire/charge/
  //    advance-fire) — a collective COVER has no single target and is
  //    refused whole, never half-guessed.
  // The phrase list carries the plural ("all squads"); the tolerant ear
  // repairs a misheard plural to the singular ("all scott" → "all
  // squad", COMMON_GARBLES squads→squad), so the singular forms of the
  // same phrases are collective spellings too — derived, not catalogued.
  const collectivePhrases: string[][] = [...grammar.allSquads];
  for (const phrase of grammar.allSquads) {
    for (const sw of grammar.squadWords) {
      const plural = `${sw}s`;
      if (phrase.includes(plural)) {
        collectivePhrases.push(phrase.map((t) => (t === plural ? sw : t)));
      }
    }
  }
  const allHits = anyPhrase(heard, heard.map(() => false), collectivePhrases);
  if (allHits.length > 0 && squads.length > 0 && !helm) {
    const maskedAll = heard.map(() => false);
    for (const phrase of collectivePhrases) {
      for (const start of findPhrase(heard, maskedAll, phrase)) {
        maskSpan(maskedAll, start, phrase.length);
      }
    }
    const rest = heard.filter((_, i) => !maskedAll[i]);
    if (rest.length > 0) {
      const probe = parseSquadOrders(rest, grammar, lang, [squads[0]], squads[0].id);
      if (probe.heard) {
        // Fail closed on any signal the stand-in parse did not consume:
        // a second squad's name, or a cover (its target is singular).
        const restMasked = rest.map(() => false);
        if (resolveSquadSpan(rest, restMasked, squads, grammar, lang)) return refuse();
        if (probe.orders.some((o) => o.kind === "cover" || o.kind === "siegeUnavailable")) return refuse();
        const orders: VoiceOrder[] = [];
        for (const s of squads) {
          for (const o of probe.orders) {
            // A squad parse never yields the helm or the two
            // squad-less meta kinds (they are parsed outside
            // parseSquadOrders); the union type just cannot prove it.
            if (o.kind === "helm" || o.kind === "commands" || o.kind === "reinforcements") continue;
            orders.push({ ...o, squadId: s.id, squadName: s.name });
          }
        }
        return { heard: true, orders, collective: true, heardText };
      }
    }
    return refuse();
  }

  const squadRes =
    squads.length > 0 ? parseSquadOrders(heard, grammar, lang, squads, selectedSquadId) : NOT_HEARD;
  if (!helm) return squadRes.heard ? { ...squadRes, heardText } : refuse();

  const helmOrder: VoiceOrder = { kind: "helm", action: helm.action };
  if (squadRes.heard) return { heard: true, orders: [helmOrder, ...squadRes.orders], heardText };
  // Helm alone: valid only if the rest of the line didn't even try to
  // order troops — a half-heard compound line moves NOTHING.
  const masked = heard.map(() => false);
  for (const s of helm.spans) maskSpan(masked, s.start, s.len);
  if (hasOrderSignals(heard, masked, squads, grammar, lang)) return refuse();
  if (helm.action === "giveHelm") {
    // The handover may carry the Escort's name as its tail. Filler is
    // fine; a name must be THE appointed Escort's — a mismatched name
    // fails closed, so the helm never passes to the wrong hero on a
    // mishearing. (The name variant is a helm-alone line in v1.)
    const tail = heard.filter((_, i) => !masked[i] && !HELM_FILLER.has(heard[i]));
    if (tail.length > 0 && !(escortName && nameTailMatches(tail, escortName))) {
      return refuse();
    }
  }
  return { heard: true, orders: [helmOrder], heardText };
}

/** The squad-order grammar proper (v1): NAME + VERB/DIRECTION + DISTANCE,
 *  resolved against the live roster. Unchanged semantics — ambiguity and
 *  garbage fail closed. */
function parseSquadOrders(
  tokens: string[],
  grammar: Grammar,
  lang: string,
  squads: VoiceSquadRef[],
  selectedSquadId: string | null,
): VoiceParse {
  const masked = tokens.map(() => false);
  const byId = new Map(squads.map((s) => [s.id, s]));

  // 1) ACTOR — resolve the addressed squad's name from the live roster.
  const actorRes = resolveSquadSpan(tokens, masked, squads, grammar, lang);
  if (actorRes && "ambiguous" in actorRes) return NOT_HEARD;
  let actor: VoiceSquadRef | null = null;
  if (actorRes) {
    actor = byId.get(actorRes.span.squadId) ?? null;
    maskSpan(masked, actorRes.span.start, actorRes.span.len);
  }
  if (!actor && selectedSquadId) actor = byId.get(selectedSquadId) ?? null;
  if (!actor) return NOT_HEARD; // an order with nobody to give it to

  // 2) CLAUSES — find every verb/direction/distance still unmasked.
  const siegeHits = anyPhrase(tokens, masked, grammar.siege);
  const hasSiege = siegeHits.length > 0;
  if (hasSiege) for (const at of siegeHits) maskSpan(masked, at, 1) // mask at least the head token
  const band: "max" | "close" | null =
    anyPhrase(tokens, masked, grammar.bandMax).length > 0
      ? "max"
      : anyPhrase(tokens, masked, grammar.bandClose).length > 0
        ? "close"
        : null;

  const coverHits = anyPhrase(tokens, masked, grammar.cover);
  const fireHits = anyPhrase(tokens, masked, grammar.fireFree);
  const followHits = anyPhrase(tokens, masked, grammar.follow);
  const returnHits = anyPhrase(tokens, masked, grammar.returnFire);
  const holdHits = anyPhrase(tokens, masked, grammar.hold);
  const fallbackHits = anyPhrase(tokens, masked, grammar.fallback);
  const advanceHits = anyPhrase(tokens, masked, grammar.advance);
  const chargeHits = anyPhrase(tokens, masked, grammar.charge);
  const rangeHits = anyPhrase(tokens, masked, grammar.weaponsRange);

  const dirHits: VoiceDir[] = [];
  (Object.keys(grammar.dirs) as VoiceDir[]).forEach((d) => {
    if (anyPhrase(tokens, masked, grammar.dirs[d]).length > 0) dirHits.push(d);
  });
  if (dirHits.length > 1) return NOT_HEARD; // two directions = a guess, not an order

  const numbers = scanNumbers(lang, tokens, masked);
  const distinctNums = [...new Set(numbers.map((n) => n.value))];
  if (distinctNums.length > 1) return NOT_HEARD; // two distances = ambiguity
  const paces = distinctNums.length === 1 ? distinctNums[0] : VOICE_DEFAULT_PACES;

  const orders: VoiceOrder[] = [];
  const name = actor.name;
  const id = actor.id;

  // 3) MOVEMENT family is exclusive: a move/fallback stands on its own
  //    (fire-at-will and the siege clause may ride along, see below).
  //    CHARGE outranks the plain advance family — "charge the line" is
  //    its own order, and its fire is part of the charge. ADVANCE +
  //    WEAPONS RANGE is the advanceFire compound (its fire-at-will is
  //    part of the order too, not a separate emission).
  const wantsFallback = fallbackHits.length > 0;
  const wantsMove = advanceHits.length > 0 || dirHits.length > 0;
  const wantsCharge = chargeHits.length > 0;
  const wantsFollow = followHits.length > 0;
  const wantsAdvanceFire = advanceHits.length > 0 && rangeHits.length > 0;
  if (wantsFallback && wantsMove) return NOT_HEARD; // advance AND fall back?
  if (wantsCharge && wantsFallback) return NOT_HEARD; // charge AND fall back?
  if (wantsFollow && wantsFallback) return NOT_HEARD; // pursue AND fall back?
  if (wantsCharge) {
    orders.push({ kind: "charge", squadId: id, squadName: name });
  } else if (wantsFollow) {
    // FOLLOW THE ENEMY / HOSTILES (owner 2026-11-11): "hostiles" means
    // the enemy wherever the word stands. The pursuit itself is a
    // standing order (the scene re-stamps it); the parser emits intent.
    orders.push({ kind: "follow", squadId: id, squadName: name });
  } else if (wantsFallback) {
    orders.push({ kind: "fallback", squadId: id, squadName: name, paces });
  } else if (wantsMove) {
    if (wantsAdvanceFire) {
      orders.push({ kind: "advanceFire", squadId: id, squadName: name });
    } else {
      const dir: VoiceDir = dirHits.length === 1 ? dirHits[0] : "north";
      orders.push({ kind: "move", squadId: id, squadName: name, dir, paces });
    }
  } else {
    // Stance family: hold / cover can ride together ("hold fast and cover
    // Alpha squad"), each is its own standing order.
    if (holdHits.length > 0) orders.push({ kind: "hold", squadId: id, squadName: name });
    if (coverHits.length > 0) {
      // Resolve the cover TARGET: a second squad name in the same breath.
      const targetRes = resolveSquadSpan(tokens, masked, squads.filter((s) => s.id !== id), grammar, lang);
      if (!targetRes || "ambiguous" in targetRes) return NOT_HEARD; // cover WHOM?
      const target = byId.get(targetRes.span.squadId);
      if (!target) return NOT_HEARD;
      orders.push({ kind: "cover", squadId: id, squadName: name, targetId: target.id, targetName: target.name });
    }
  }
  if (coverHits.length > 0 && !wantsCharge && (wantsMove || wantsFallback)) {
    // "advance and cover X" — cover still resolves as its own order.
    const targetRes = resolveSquadSpan(tokens, masked, squads.filter((s) => s.id !== id), grammar, lang);
    if (!targetRes || "ambiguous" in targetRes) return NOT_HEARD;
    const target = byId.get(targetRes.span.squadId);
    if (!target) return NOT_HEARD;
    orders.push({ kind: "cover", squadId: id, squadName: name, targetId: target.id, targetName: target.name });
  }
  // Fire-at-will rides along on plain orders; on a charge or the
  // advance-to-range compound it is already part of the order itself.
  if (fireHits.length > 0 && !wantsCharge && !wantsAdvanceFire) {
    orders.push({ kind: "fireFree", squadId: id, squadName: name });
  }
  // RETURN FIRE (owner 2026-11-11) rides like fire-at-will but yields
  // to it: "weapons free" spoken in the same breath is the freer order.
  if (returnHits.length > 0 && fireHits.length === 0 && !wantsCharge && !wantsAdvanceFire) {
    orders.push({ kind: "returnFire", squadId: id, squadName: name });
  }
  if (hasSiege) orders.push({ kind: "siegeUnavailable", squadId: id, squadName: name, band });

  if (orders.length === 0) return NOT_HEARD; // a name with no verb is not an order
  return { heard: true, orders };
}
