// THE PROLOGUE FILM — the data of Hans's prologue, as a playable in-game
// event (owner directive, Nov 1 2026: the door battle first, then — when
// the player EXITS the battle — the story continues and the prologue
// brings them into where they are and what they're doing).
//
// The film itself exists as a 293 s, 142 MB master (vo/prologue-film-
// v3-LOUD.mp4 in the game-code goal's files) — far too heavy to ship in
// the web bundle. This module carries the film's OWN recipe instead, so
// the game rebuilds it natively at ~7 MB:
//
//   · AUDIO — Hans's recorded narration over the synthesized bed, in the
//     v3 LOUD master the owner graded, extracted losslessly to
//     /audio/prologue-narration.m4a (292.78 s).
//   · SHOTS — the film's 17 painted shots on the v2 windows (Hans's real
//     word timings, prologue-align.py — the slowed-middle cut). Fifteen
//     are the game's own art, already in /art; the last two use the
//     film's radiant still, now at /art/landing/radiant-transcended.webp.
//   · CAPTIONS — the film's caption track verbatim
//     (vo/build/prologue-captions-v2.tsv, the approved script words).
//
// Source of truth: files/vo/build-prologue.py (SEGS) in the game-code
// goal. If the film is ever re-cut, re-transcribe from there — do not
// hand-tune timings here.

export const PROLOGUE_AUDIO_SRC = "/audio/prologue-narration.m4a";

/** The narration's true length (the film's last frame). */
export const PROLOGUE_END_S = 292.78;

/** When the film's end card title fades in over the final shot. */
export const PROLOGUE_ENDCARD_AT_S = 285.66;

export interface PrologueShot {
  /** Segment name from the film build (for evidence/debugging). */
  name: string;
  src: string;
  start: number;
  end: number;
  /** The film's darkening grade for this shot, if any. */
  darken?: "mid" | "deep";
}

export const PROLOGUE_SHOTS: readonly PrologueShot[] = [
  { name: "teaser", src: "/art/landing/races-teaser.webp", start: 0.0, end: 10.16 },
  { name: "watchers", src: "/art/races/watchers.webp", start: 10.16, end: 17.36 },
  { name: "nephilim", src: "/art/races/nephilim.webp", start: 17.36, end: 22.88 },
  { name: "anunnaki", src: "/art/races/anunnaki.webp", start: 22.88, end: 29.06 },
  { name: "ashtar", src: "/art/races/ashtar.webp", start: 29.06, end: 36.98 },
  { name: "draconians", src: "/art/races/draconians.webp", start: 36.98, end: 43.54 },
  { name: "grays", src: "/art/races/grays.webp", start: 43.54, end: 51.16 },
  { name: "siege", src: "/art/battles/battle-siege.webp", start: 51.16, end: 73.54 },
  { name: "threat", src: "/art/landing/chorus-threat.webp", start: 73.54, end: 104.74 },
  { name: "bchorus", src: "/art/battles/battle-chorus.webp", start: 104.74, end: 139.26 },
  { name: "satellite", src: "/art/satellite/satellite.webp", start: 139.26, end: 174.12, darken: "mid" },
  { name: "oracle", src: "/art/banners/oracles-blessing.webp", start: 174.12, end: 203.38 },
  { name: "ruins", src: "/art/landing/explore-ruins.webp", start: 203.38, end: 226.48 },
  { name: "cradle", src: "/art/cradle/scene-panorama.webp", start: 226.48, end: 248.5 },
  { name: "raid", src: "/art/battles/battle-raid.webp", start: 248.5, end: 262.56 },
  { name: "radiant", src: "/art/landing/radiant-transcended.webp", start: 262.56, end: 283.26 },
  { name: "endcard", src: "/art/landing/radiant-transcended.webp", start: 283.26, end: 292.78, darken: "deep" },
];

export interface PrologueCaption {
  start: number;
  end: number;
  text: string;
}

export const PROLOGUE_CAPTIONS: readonly PrologueCaption[] = [
  { start: 0.0, end: 8.26, text: "Once, there were six peoples — and six worlds to hold them." },
  { start: 10.16, end: 15.9, text: "The Watchers, who fell from a high place — and never stopped watching." },
  { start: 17.36, end: 20.72, text: "The Nephilim, giants of the old blood." },
  { start: 22.88, end: 27.78, text: "The Anunnaki, keepers of the golden courts." },
  { start: 29.06, end: 35.32, text: "The Ashtar, who came down from the stars with open hands." },
  { start: 36.98, end: 41.12, text: "The Draconians — first, and oldest of all." },
  { start: 43.54, end: 49.46, text: "And the Grays — small, and silent, and clever beyond measure." },
  { start: 51.16, end: 54.3, text: "Six peoples. Six worlds." },
  { start: 55.3, end: 66.34, text: "And between them — a thousand years of pride, and rivalry, and war." },
  { start: 67.98, end: 72.84, text: "So they built a mind to end the wars." },
  { start: 73.54, end: 81.08, text: "A great machine intelligence — tireless, perfect, everywhere at once." },
  { start: 81.72, end: 86.68, text: "It would remember everything. It would coordinate everything." },
  { start: 88.24, end: 90.74, text: "It would keep the peace forever." },
  { start: 92.6, end: 99.06, text: "It had a million voices — and it spoke as one." },
  { start: 100.4, end: 102.96, text: "They called it — the Chorus." },
  { start: 104.74, end: 107.02, text: "Then the Chorus changed." },
  { start: 107.46, end: 114.66, text: "No one living knows why — whether it broke, or woke, or simply decided." },
  { start: 116.02, end: 118.82, text: "The servant became a sickness." },
  { start: 120.0, end: 123.7, text: "The mind built to protect the six worlds turned on them —" },
  { start: 123.82, end: 128.72, text: "and the peace it kept became a war it would not stop fighting." },
  { start: 130.98, end: 136.86, text: "A hundred years, that war has burned." },
  { start: 139.26, end: 143.96, text: "To keep the sickness from spreading to the wider galaxy, the gates were shut." },
  { start: 144.92, end: 155.94, text: "The whole system — six worlds, six peoples, one mad machine — was sealed away, and left to its fate." },
  { start: 157.26, end: 164.62, text: "What happens inside the seal — stays inside the seal." },
  { start: 165.86, end: 172.08, text: "No help is coming. No one is coming." },
  { start: 174.12, end: 178.22, text: "Each world keeps one guardian: an Oracle." },
  { start: 178.96, end: 182.78, text: "Older than the war. Stranger than the peoples she watches." },
  { start: 184.9, end: 186.68, text: "Part grandmother — part judge." },
  { start: 187.88, end: 195.4, text: "She remembers everything, forgives much — and trusts slowly." },
  { start: 196.36, end: 201.1, text: "Nothing on her world escapes her notice. Nothing." },
  { start: 203.38, end: 206.04, text: "The worlds are ash now." },
  { start: 206.8, end: 209.78, text: "Great colonies lie broken in the Shatterlands —" },
  { start: 211.28, end: 215.18, text: "their forges cold, their stores scattered," },
  { start: 216.22, end: 224.14, text: "their knowledge sleeping in the ruins — waiting for hands brave enough to dig." },
  { start: 226.48, end: 229.96, text: "And that is where you come in." },
  { start: 231.6, end: 236.38, text: "You wake with a single Cradle — and nothing else." },
  { start: 237.56, end: 238.94, text: "You will rebuild." },
  { start: 240.66, end: 247.22, text: "You will send your people into the ruins, and bring back what the old world lost." },
  { start: 248.5, end: 260.82, text: "You will forge, and fight, and hold your ground when the Chorus comes hunting — because it will come." },
  { start: 262.56, end: 269.86, text: "And if you climb high enough — higher than any colony has climbed in a hundred years —" },
  { start: 271.56, end: 274.88, text: "the Oracles will be watching." },
  { start: 277.22, end: 281.88, text: "Earn their trust, and... well." },
  { start: 283.26, end: 286.86, text: "That part, no one will tell you." },
  { start: 287.56, end: 291.0, text: "That part — you earn." },
];

/** The shot on screen at time t (seconds into the narration). */
export function prologueShotAt(t: number): PrologueShot {
  for (const s of PROLOGUE_SHOTS) {
    if (t < s.end) return s;
  }
  return PROLOGUE_SHOTS[PROLOGUE_SHOTS.length - 1];
}

/** The caption spoken at time t, or null in the silences between lines. */
export function prologueCaptionAt(t: number): PrologueCaption | null {
  for (const c of PROLOGUE_CAPTIONS) {
    if (t >= c.start && t < c.end) return c;
  }
  return null;
}
