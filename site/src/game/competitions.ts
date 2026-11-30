// PLANETARY COMPETITIONS — the data the Game Hall renders from
// (design/planetary-competitions.md, owner-blessed Oct 17 2026; the
// season calendar below is the RATIFIED calendar — owner ruling,
// Oct 20 2026 — aligned to it Nov 3 2026 on the owner's fresh word:
// "Align the Board to my ratified calendar.").
//
// This module is the competitions' founding record. The games themselves
// are NOT built yet — what exists, truly, is: twelve banners (nine
// designed or drafted, three crowns deliberately unwritten), a twelve-
// week calendar the owner ratified whole, and
// an EMPTY book. The Hall renders only from here, and the future
// competitions engine writes its results into THE BOOK's shape below —
// nothing in the Hall invents a result, a standing, or a name the owner
// has not given. The two unnamed banners stay unnamed in this file on
// purpose: Hans names them.

// ============================================================================
// BANNERS — battle flags with attributes (owner, Oct 17 2026)
// ============================================================================

/** Where a banner stands with the owner:
 *  • "ruled" — the owner ruled the effect himself.
 *  • "draft" — architect-drafted at his ask; his red pen is pending.
 *  • "crown" — deliberately undrafted: a season crown (see below). */
export type BannerStanding = "ruled" | "draft" | "crown";

/** The state of a banner's name:
 *  • "named"    — it carries its real name.
 *  • "generic"  — a working, generic name only (the Exploration Banner).
 *  • "unwritten"— the effect is ruled but no name exists yet; the owner
 *                 names it. Rendered by its effect, never by an
 *                 invented name.
 *  • "crown"    — no name on purpose: the crowns are unwritten until
 *                 the season ends. */
export type BannerNameState = "named" | "generic" | "unwritten" | "crown";

export interface BannerDef {
  /** stable id, e.g. "rage-against-the-chorus" */
  id: string;
  /** the pole it hangs on, 1–12 */
  pole: number;
  /** the banner's name — null while unwritten (owner names it) or a crown */
  name: string | null;
  nameState: BannerNameState;
  standing: BannerStanding;
  /** the game economy this banner bends (the design principle: banners
   *  map to the game's economies) */
  economy: string;
  /** what the flag does when flown — null ONLY for the crowns, whose
   *  effects are undrafted on purpose */
  effect: string | null;
  /** for crowns: which season placing this pole waits for */
  crownPlace?: "first" | "second" | "third";
}

export const BANNERS: BannerDef[] = [
  {
    id: "colony-caps",
    pole: 1,
    name: null,
    nameState: "unwritten",
    standing: "ruled",
    economy: "Colonies",
    effect:
      "Bonus caps on sub colonies — more of them than the standard ceiling, higher garrisons per place — and better supply percentages for every sub colony you hold.",
  },
  {
    id: "extra-squad",
    pole: 2,
    name: null,
    nameState: "unwritten",
    standing: "ruled",
    economy: "War",
    effect:
      "When you fly it, you field an extra squad — in your Chorus raids and in your battles as well. Six squads where every other commander fields five.",
  },
  {
    id: "exploration-banner",
    pole: 3,
    name: "The Exploration Banner",
    nameState: "generic",
    standing: "ruled",
    economy: "Exploration",
    effect:
      "Exploration under this flag costs half the supplies and takes half the time. Both halves, no hedging.",
  },
  {
    id: "rage-against-the-chorus",
    pole: 4,
    name: "Rage Against the Chorus",
    nameState: "named",
    standing: "ruled",
    economy: "The Chorus",
    effect:
      "When raiding the Chorus, double the chance of rare drops — the artifacts from the deeper nests and the rare chipsets the Lab studies for Insight.",
  },
  {
    id: "oracles-blessing",
    pole: 5,
    name: "Oracle's Blessing",
    nameState: "named",
    standing: "ruled",
    economy: "Devotion",
    effect:
      "The meta-banner: any attribute the Oracle boosts is boosted 30% more while it flies. It grants nothing of its own — it makes Grandmother's hand heavier.",
  },
  {
    id: "planted-in-enemy-soil",
    pole: 6,
    name: "Planted in Enemy Soil",
    nameState: "named",
    standing: "ruled",
    economy: "The beachhead",
    effect:
      "Ground you take on an enemy world is harder to take back — bunkers you hold on a hostile shore fight stronger and hold longer. You don't just land; you stay.",
  },
  {
    id: "the-tireless-forge",
    pole: 7,
    name: "The Tireless Forge",
    nameState: "named",
    standing: "draft",
    economy: "Production",
    effect:
      "Everything the Forge makes costs 30% less and finishes in half the time. An empire under this flag simply out-builds its neighbors.",
  },
  {
    id: "the-vigil",
    pole: 8,
    name: "The Vigil",
    nameState: "named",
    standing: "draft",
    economy: "The Lab",
    effect:
      "The Lab never sleeps: all research, chipset and ember study, and Deploy AI times are cut in half.",
  },
  {
    id: "the-legends-standard",
    pole: 9,
    name: "The Legends' Standard",
    nameState: "named",
    standing: "draft",
    economy: "Heroes",
    effect:
      "Every hero you field gains +1 to power, guard, craft, and presence — one clean step beyond the envelope, countable on every hero card you own.",
  },
  // THE THREE CROWNS — left on the table on purpose (owner rulings,
  // Oct 17 + Oct 19 2026). They go to the OVERALL STANDINGS' first,
  // second, and third places when the season closes — big banners that
  // bend more than one economy. Undrafted until the very end of the
  // season; voted on or picked then, we'll figure it out in the end.
  // Nothing about them is written here, on purpose.
  {
    id: "crown-first",
    pole: 10,
    name: null,
    nameState: "crown",
    standing: "crown",
    economy: "The whole season",
    effect: null,
    crownPlace: "first",
  },
  {
    id: "crown-second",
    pole: 11,
    name: null,
    nameState: "crown",
    standing: "crown",
    economy: "The whole season",
    effect: null,
    crownPlace: "second",
  },
  {
    id: "crown-third",
    pole: 12,
    name: null,
    nameState: "crown",
    standing: "crown",
    economy: "The whole season",
    effect: null,
    crownPlace: "third",
  },
];

export function bannerById(id: string): BannerDef | null {
  return BANNERS.find((b) => b.id === id) ?? null;
}

// ============================================================================
// THE BOOK — the running history of every game (owner, Oct 17 2026)
// ============================================================================

/** One game's permanent entry in the Book: its top three finishers get
 *  their names in the book forever; the number one player receives that
 *  game's banner, and the win is recorded beside the flag. This is the
 *  shape the competitions engine will write — at founding it is empty,
 *  and empty is the truth: no games have been played yet. */
export interface GameRecord {
  /** stable id for the played game */
  id: string;
  /** which week of the season it fired in, 1–12 */
  week: number;
  /** the game's name (its format), as played */
  gameName: string;
  /** the banner that was on the table — null for weeks 10–12, whose
   *  games run for overall-standings points only (owner, Oct 19 2026) */
  bannerId: string | null;
  /** the top three finishers, first to third — names in the book */
  topThree: [string, string, string];
  /** the winner — the player who took the banner */
  winner: string;
}

/** The Book itself. Founding state: no games have been played yet. */
export const THE_BOOK: GameRecord[] = [];

// ============================================================================
// SEASON BOARDS — the OVERALL STANDINGS (players) + planet board.
// The personal ladder IS the overall standings rank the owner ordered
// kept visible all season (Oct 19 2026): the crowns ride on it.
// ============================================================================

/** One line of the personal ladder: a player, their world, their points. */
export interface LadderStanding {
  player: string;
  planet: string;
  points: number;
}

/** One line of the planet board: a world and the points its players banked. */
export interface PlanetStanding {
  planet: string;
  points: number;
}

/** Founding state: the season has not begun; nobody has banked a point. */
export const PERSONAL_LADDER: LadderStanding[] = [];
export const PLANET_BOARD: PlanetStanding[] = [];

// ============================================================================
// THE BOARD — the season calendar (ticker's home)
// ============================================================================

/** Where a week's format stands:
 *  • "designed" — the format is designed AND stands ratified by the
 *    owner. Every week of THIS calendar is here: the owner ratified
 *    the full twelve on Oct 20 2026 (design/planetary-competitions.md,
 *    "THE TWELVE GAMES — RATIFIED"), and the Board was aligned to that
 *    ruling on Nov 3 2026. The finals (weeks 10–12) are ratified too —
 *    permanent, points-only games, never undecided.
 *  • "proposed" — a drafted format suggestion, awaiting the owner.
 *    None in this calendar since the ratification; the value stays in
 *    the union for future seasons' drafts.
 *  • "undecided" — not yet decided. None in this calendar since the
 *    ratification; the value stays in the union for future seasons'
 *    drafts. */
export type FormatStanding = "designed" | "proposed" | "undecided";

export interface SeasonWeek {
  week: number;
  /** the banner on the table this week — null for the crown weeks */
  bannerId: string | null;
  /** the game's format name — null only while a week stands undecided;
   *  every week of the ratified calendar carries its name */
  format: string | null;
  formatStanding: FormatStanding;
  /** The Board drop-down's explanation of what this week's game is
   *  (owner ruling, Nov 3 2026: each game row drops down with its
   *  explanation of what it is). Short lines, one fact per line.
   *  Sourced ONLY from the RATIFIED calendar in
   *  design/planetary-competitions.md ("THE TWELVE GAMES — RATIFIED",
   *  owner ruling, Oct 20 2026) and the designed-format sections that
   *  ratification carries. Every week below is decided — no proposal
   *  or not-yet-decided language survives for a ratified week. The
   *  finals state what they run for: points to the overall standings.
   *  Nothing here invents a format, a prize, or a rule the source
   *  does not carry. */
  explainer: string[];
}

export const SEASON_CALENDAR: SeasonWeek[] = [
  {
    week: 1,
    bannerId: "the-legends-standard",
    format: "Hero Wars",
    formatStanding: "designed",
    explainer: [
      "You fight with borrowed heroes — event copies, lent for the match and surrendered at the door.",
      "Draft 3 from a rotating slate, then build your five vectors around them.",
      "Event heroes are fixed-level and the kits are mirrored — a day-one player and a veteran meet even.",
      "Bloodless: the battle never burns your real troops, ships, or supplies.",
    ],
  },
  {
    week: 2,
    bannerId: "planted-in-enemy-soil",
    format: "The Proving Shore",
    formatStanding: "designed",
    explainer: [
      "A set beachhead defense, published in advance.",
      "Fastest breach wins; ties break on fewest losses.",
      "The beachhead's own arena, run as a race against the whole galaxy.",
    ],
  },
  {
    week: 3,
    bannerId: "rage-against-the-chorus",
    format: "Reverb Trials",
    formatStanding: "designed",
    explainer: [
      "A fixed supply budget: build a force.",
      "The judge runs it against escalating Chorus grades — G1 Screen up to G5 Bastion.",
      "Highest grade cleared wins; ties break on the lowest reverb spent.",
      "Pure loadout craft — the playbook builders' event.",
    ],
  },
  {
    week: 4,
    bannerId: "colony-caps",
    format: "The Founding",
    formatStanding: "designed",
    explainer: [
      "A mirrored fresh sub-colony for every entrant, founded the same hour.",
      "First to grow it to the target state wins.",
      "An economy race, run on the real colony systems.",
    ],
  },
  {
    week: 5,
    bannerId: "extra-squad",
    format: "The Muster",
    formatStanding: "designed",
    explainer: [
      "Battles under a hard reverb ceiling — build the best force the cap allows.",
      "Then climb the ladder with it.",
      "Composition skill, not wallet size.",
    ],
  },
  {
    week: 6,
    bannerId: "exploration-banner",
    format: "The Long Haul",
    formatStanding: "designed",
    explainer: [
      "A mirrored exploration race: the same seeded sites, the same distances, for every entrant.",
      "Fastest full clear on standard loadouts wins.",
    ],
  },
  {
    week: 7,
    bannerId: "oracles-blessing",
    format: "The Listening",
    formatStanding: "designed",
    explainer: [
      "An arena gauntlet: each round, the Oracle boosts a different attribute, announced at the horn.",
      "Adapt your plan round to round — or die predictable.",
    ],
  },
  {
    week: 8,
    bannerId: "the-tireless-forge",
    format: "The Making",
    formatStanding: "designed",
    explainer: [
      "Forge trials: a mirrored pile of stock and a board of orders.",
      "Most value built before the week closes wins.",
    ],
  },
  {
    week: 9,
    bannerId: "the-vigil",
    format: "The Vigil",
    formatStanding: "designed",
    explainer: [
      "A Lab race: a research chain whose branches are choices, not just timers.",
      "First to complete the chain wins — and the fast-but-wrong path costs you.",
    ],
  },
  // weeks 10–12: THE FINALS — permanent, points-only games (ratified,
  // owner, Oct 20 2026: "will always keep those" — they never rotate,
  // in any season). No banner rides on them; they run for the overall
  // standings, and the Suggestion Jam runs alongside them.
  {
    week: 10,
    bannerId: null,
    format: "The Wide Picture",
    formatStanding: "designed",
    explainer: [
      "30v30 commander battles on the wide field.",
      "Scored on ground taken and forces preserved.",
      "A permanent final: this game never rotates, in any season.",
      "Points only — no banner rides on this week; it runs for the overall standings.",
      "These weeks also hold the Suggestion Jam: players propose and vote on next season's games.",
    ],
  },
  {
    week: 11,
    bannerId: null,
    format: "The Knockout",
    formatStanding: "designed",
    explainer: [
      "A seeded bracket, drawn off the overall standings.",
      "Lose and you're done.",
      "A permanent final: this game never rotates, in any season.",
      "Points only — no banner rides on this week; it runs for the overall standings.",
      "These weeks also hold the Suggestion Jam: players propose and vote on next season's games.",
    ],
  },
  {
    week: 12,
    bannerId: null,
    format: "Crownfall",
    formatStanding: "designed",
    explainer: [
      "A last grand melee on the Proving Shore, every entrant at once.",
      "The fattest points purse of the season — no crown is safe until the final horn.",
      "A permanent final: this game never rotates, in any season.",
      "Points only — no banner rides on this week; it runs for the overall standings.",
      "These weeks also hold the Suggestion Jam: players propose and vote on next season's games.",
    ],
  },
];
