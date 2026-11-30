// localize.ts — the tutorial school, resolved through the i18n catalogue.
//
// THE DEFECT THIS CLOSES (owner report, Nov 13 2026 — a Spanish player on
// the Nephilim world: "it's not translating"): acts.ts holds the whole
// curriculum as English literals, and until now nothing carried it through
// the catalogue, so the school taught in English in every language. The
// data file stays the English canonical source (structure, ids, gates,
// chunking) and every word it renders now resolves through the catalogue
// under the tut.* keys:
//
//   tut.<act>.title / .purpose
//   tut.<act>.<lesson>.title / .purpose
//   tut.<act>.<lesson>.<step>            (the step's body)
//   tut.<act>.<lesson>.<step>.c<N>       (its authored chunks, 1-based)
//   tut.<act>.<lesson>.<step>.do         (its "your move" instruction)
//   tut.vocab.<family>.label/.plain/.ex<N>, tut.vocab.unsayable.<N>
//
// Chunking runs on the LOCALIZED text (framework's stepSpeechChunks /
// lessonPurposeChunks), so paging survives translation and the 40-word
// cap holds in every language. The comms lesson's sayable/unsayable steps
// are REBUILT from the localized vocab lists — the same composition
// acts.ts builds the English from — so the lists stay the single source
// the lesson is built from, in every language.
//
// {adjutant}: the teacher is the planet's own adjutant. The curriculum's
// prose never names him (it says "your adjutant"), but the resolution
// carries his name as a param so any string that ever does name the
// teacher — the greeting is the standing one — speaks the right name on
// every planet. The gate in tutorial-i18n.test.ts pins all of this.
import { keyifySegment } from "../i18n/keyify";
import { translate } from "../i18n/translate";
import type { TParams } from "../i18n/types";
import { COMMS_UNSAYABLE, COMMS_VOCAB, TUT_ACTS, type CommsVocabFamily } from "./acts";
import type { TutAct, TutStep } from "./framework";

/** The key segment for a comms-vocab family, from its English label. */
export function vocabSlug(label: string): string {
  return keyifySegment(label.toLowerCase());
}

/** One sayable family composed the way the lesson speaks it — the exact
 *  composition acts.ts builds the English step chunks from. */
export function sayableChunk(f: CommsVocabFamily): string {
  return `${f.label} — ${f.examples.map((e) => `“${e}”`).join(" · ")}. ${f.plain}`;
}

/** The comms vocabulary, resolved in `lang`: labels and plain-words
 *  translated; the examples are each language's own canonical parser
 *  forms (tut.vocab.* catalogue entries, drawn from the voice.kw.*
 *  grammar where it carries the phrase). */
export function localizeCommsVocab(lang: string, params?: TParams): readonly CommsVocabFamily[] {
  return COMMS_VOCAB.map((f) => {
    const slug = vocabSlug(f.label);
    return {
      label: translate(lang, `tut.vocab.${slug}.label`, f.label, params),
      plain: translate(lang, `tut.vocab.${slug}.plain`, f.plain, params),
      examples: f.examples.map((e, i) => translate(lang, `tut.vocab.${slug}.ex${i + 1}`, e, params)),
    };
  });
}

export function localizeCommsUnsayable(lang: string, params?: TParams): readonly string[] {
  return COMMS_UNSAYABLE.map((s, i) => translate(lang, `tut.vocab.unsayable.${i + 1}`, s, params));
}

/** The two comms-lesson steps whose speech is BUILT from the vocab lists
 *  (acts.ts composes them at module load). Localization rebuilds them
 *  from the localized lists instead of translating the composed whole. */
function isBuiltStep(actId: string, lessonId: string, stepId: string): boolean {
  return actId === "battle" && lessonId === "comms" && (stepId === "the-sayable" || stepId === "the-unsayable");
}

function localizeStep(
  lang: string,
  params: TParams | undefined,
  actId: string,
  lessonId: string,
  step: TutStep,
  vocab: readonly CommsVocabFamily[],
  unsayable: readonly string[],
): TutStep {
  const base = `tut.${actId}.${lessonId}.${step.id}`;
  let body = step.body;
  let chunks = step.chunks;
  if (isBuiltStep(actId, lessonId, step.id)) {
    if (step.id === "the-sayable") {
      chunks = vocab.map(sayableChunk);
      body = chunks.join(" ");
    } else {
      chunks = [...unsayable];
      body = unsayable.join(" ");
    }
  } else {
    body = translate(lang, base, step.body, params);
    if (step.chunks) {
      chunks = step.chunks.map((c, i) => translate(lang, `${base}.c${i + 1}`, c, params));
    }
  }
  return {
    ...step,
    body,
    chunks,
    doLabel: step.doLabel ? translate(lang, `${base}.do`, step.doLabel, params) : step.doLabel,
    // Device variants (Nov 19 2026, the camera lesson): the mouse
    // legs' speech, under the same key discipline — `${base}.mouse`
    // for the body, `${base}.do.mouse` for the "your move" line.
    bodyMouse: step.bodyMouse ? translate(lang, `${base}.mouse`, step.bodyMouse, params) : step.bodyMouse,
    doLabelMouse: step.doLabelMouse ? translate(lang, `${base}.do.mouse`, step.doLabelMouse, params) : step.doLabelMouse,
  };
}

// Localization is pure in (lang, adjutant): memoize so re-renders and
// the several components that read the school share one resolution.
const cache = new Map<string, readonly TutAct[]>();

/** The whole curriculum in `lang`, taught by `adjutantName`'s planet.
 *  English in, English out — the catalogue's English is byte-identical
 *  to the data file, so an English player's school never changes. */
export function localizeActs(lang: string, adjutantName?: string): readonly TutAct[] {
  const cacheKey = `${lang}::${adjutantName ?? ""}`;
  const hit = cache.get(cacheKey);
  if (hit) return hit;
  const params: TParams | undefined = adjutantName ? { adjutant: adjutantName } : undefined;
  const vocab = localizeCommsVocab(lang, params);
  const unsayable = localizeCommsUnsayable(lang, params);
  const acts = TUT_ACTS.map((act) => ({
    ...act,
    title: translate(lang, `tut.${act.id}.title`, act.title, params),
    purpose: translate(lang, `tut.${act.id}.purpose`, act.purpose, params),
    lessons: act.lessons.map((lesson) => ({
      ...lesson,
      title: translate(lang, `tut.${act.id}.${lesson.id}.title`, lesson.title, params),
      purpose: translate(lang, `tut.${act.id}.${lesson.id}.purpose`, lesson.purpose, params),
      steps: lesson.steps.map((step) => localizeStep(lang, params, act.id, lesson.id, step, vocab, unsayable)),
    })),
  }));
  cache.set(cacheKey, acts);
  return acts;
}
