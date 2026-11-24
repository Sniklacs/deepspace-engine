// FIRST-VISIT WALKTHROUGHS — the places introduce themselves (owner,
// Oct 17 2026): "go ahead and do that learn door… every time they enter a
// spot, walk them through with pop-up windows they click on and then it
// goes to the next one — a navigation thing so they can understand what
// everything is there for."
//
// SHAPE: the first time a player enters a main place, a short click-through
// sequence (2–4 cards) walks the place: PURPOSE FIRST — what this place is
// FOR — then what the main things in it do. It fires ONCE per place per
// player (the record lives in framework.ts progress, §6); finishing OR
// skipping marks it walked, and it never nags again. The Learn home
// replays any place on demand.
//
// COPY RULE (the tutorial doctrine): purpose before mechanics, and nothing
// invented — every card below is mined from the acts' own lesson text
// (acts.ts) or states a built feature of the place in plain words. The
// source of each place's copy is noted at its entry. Where the school has
// no act for a system yet, `actId` is absent and the last card offers the
// Learn home itself rather than pretending a deep lesson exists.
import type { TutProgress } from "./framework";
import { placeWalked } from "./framework";

export type PlaceId =
  | "cradle"
  | "world"
  | "exploration"
  | "lab"
  | "forge"
  | "armory"
  | "barracks"
  | "heroes"
  | "loadout"
  | "alliance"
  | "beachhead"
  | "battles"
  | "storefront";

export interface WalkCard {
  id: string;
  title: string;
  body: string;
}

export interface TutPlace {
  id: PlaceId;
  /** the place's name, as the player knows it */
  name: string;
  /** CARD ONE — what this place is FOR, in plain words, before any mechanics. */
  purpose: string;
  /** the act this place's full lessons live in (absent = the school has no
   *  act for it yet; the last card then offers the Learn home plainly). */
  actId?: string;
  /** the feature cards after the purpose card (1–3 of them). */
  cards: readonly WalkCard[];
}

/** Total cards a player clicks through: the purpose card + the features. */
export function walkCardCount(place: TutPlace): number {
  return 1 + place.cards.length;
}

export const PLACES: readonly TutPlace[] = [
  {
    // Copy: CRADLE_ACT (a-place, the-door, growing-home).
    id: "cradle",
    name: "The Cradle",
    purpose:
      "This is home — not a menu, a place you stand in, wearing your race's skin. Everything your colony does waits behind doors in this scene, and you open the doors you choose. Nothing here scrolls at you or demands you; home is where you stand between wars.",
    actId: "cradle",
    cards: [
      {
        id: "the-hall",
        title: "The Great Hall is the door",
        body: "The colony's business — its halls, its stores, its people — waits inside the Great Hall, one deliberate step in. Every module in the game has the same shape: a scene you enter, a page of its own. You're never more than two doors from anywhere, and every page carries a search bar for the thing you can name but can't find.",
      },
      {
        id: "husks",
        title: "A home can grow",
        body: "Out on the world map lie husks — colonies that died or were abandoned, still standing, still holding ground. Claim one and raise it as a sub-colony: a second hearth under your banner, fed 1,000 supplies a day. That's how empires grow here — not by sprawl, but by resurrection.",
      },
    ],
  },
  {
    // Copy: GLOBE_ACT (the-workstation, sites).
    id: "world",
    name: "The World Globe",
    purpose:
      "This globe is your workstation — the place the war is actually run from. Not a map you look at: a planet you work. Every site, every colony, every raid in progress is pinned on her, clickable, with the actions launched right from here.",
    actId: "globe",
    cards: [
      {
        id: "layers",
        title: "Layers are lenses",
        body: "Drag to spin her, zoom to walk her. The legend is a set of lenses, each one a question: my colonies, theirs, the world's sites, the Chorus's holdings, my alliance's ground, raids falling right now, husks, memorials, satellite coverage. Toggle lenses until the planet answers the question you're actually asking.",
      },
      {
        id: "sites",
        title: "Sites are doors",
        body: "Tap any site and it opens properly: what holds it, its strength, the troops it would take, and its recommended reverb — the pre-flight honesty check. From that sheet you launch: explore it, raid it, move on it. X and Y coordinates name every spot; tap a coordinate in chat and the globe flies you there.",
      },
    ],
  },
  {
    // Copy: EXPLORATION_ACT (the-purpose, the-deep) + the launch bill.
    id: "exploration",
    name: "Exploration",
    purpose:
      "Exploration is the supply line of the whole game: your teams go out into the Shatterlands, haul back materials and findings, and your forge and your colonies build from what comes home. Get things, build things — that's the loop everything else hangs on.",
    actId: "exploration",
    cards: [
      {
        id: "what-comes-back",
        title: "What comes back",
        body: "Teams bring home Embers and Chipsets — the materials gear and research are made of. The Lab studies what returns and distills Insight, and Insight advances your five domains, each one a passive bonus to everything you do. Trips scale with distance: backyard sites come home in minutes; even the deepest run tops out at a few hours — and runs keep working while you're logged out.",
      },
      {
        id: "the-bill",
        title: "The bill, before you tap",
        body: "Every launch shows its full bill first — operations, the rung's toll, ordnance — what you hold, what it costs, what remains. The toll is priced in days of your own colony's income, tuned so a season's honest earnings can climb the whole ladder: nobody ever has to buy supplies to explore. Deep sites ask for gear — suits to explore the radiation, diggers to extract — and an under-geared run warns you plainly before it launches. You're always free to go; you own what you risk.",
      },
      {
        id: "the-hall",
        title: "The Exploration Hall",
        body: "The hall is the busy end of it: pick a site, see its art and its counts, field a team — or a ready formation — and send them. Short on something mid-preparation? The workshop in the hall builds what's missing, and the supply crate fills a gap on the spot. What you need is right there because you are right there needing it.",
      },
    ],
  },
  {
    // Copy: LAB_ACT (open-the-lab, study, tiers) — the Lab act joined the
    // school Oct 23 2026 (owner-approved draft of Oct 17), so this place
    // now points at its act like every other taught hall.
    id: "lab",
    name: "The Lab",
    actId: "lab",
    purpose:
      "The Lab turns what your explorers haul home into lasting power. It studies Embers and Chipsets, runs the research that unlocks new capability, and puts your scientists and AI to work in the five domains — Weaponry, Agriculture, Economy, Industry, Logistics — each one quietly boosting everything your colony does.",
    cards: [
      {
        id: "study",
        title: "Study what's brought home",
        body: "Begin a study and the Lab works it in real time — the progress bar and the clock are always on the card while a job runs, never a dead button. Every price shows what you hold, what it costs, and what remains, before you tap. Research nodes appoint a leader to the work; a finished node is yours for the season and beyond.",
      },
      {
        id: "deploy",
        title: "Deploy your minds",
        body: "The Deploy AI view puts your people and machines where they compound: domains level up the whole colony's numbers — more supplies, faster muster, stronger weapons. Leaders grow on the Leaders tab: experience from real work, spent on the attributes and paths you choose. Nothing here is bought; it's all built from what you bring home.",
      },
    ],
  },
  {
    // Copy: MODULES_ACT (armory lesson) — the Forge half of it.
    id: "forge",
    name: "The Forge",
    purpose:
      "The Forge turns raw materials into the equipment that lets ordinary troops do extraordinary work. Bodies die; gear multiplies them — and the deep game, the rich radiation ground, is gated by gear, not by levels. What rolls off this anvil was carried home by somebody's explorers first.",
    actId: "modules",
    cards: [
      {
        id: "the-roll",
        title: "Roll the forge",
        body: "Pick a recipe, see exactly what it eats — what you hold, what it costs, what remains — and roll. Suits that let your people walk the deep radiation, diggers that let them extract from it, weapons and armor for the field. Every roll is a real chance at a real piece, and the piece is yours permanently.",
      },
      {
        id: "the-legend",
        title: "When the hall goes quiet",
        body: "Once in a while the Forge rolls something legendary — and you'll know it in your ears before your eyes: the hall goes dead quiet, a ring rises, and the weapon floats out on its own power. Click the handle to take it up. Forged gear is earn-only, never sold; pieces you've outgrown can be melted back down in the Armory.",
      },
    ],
  },
  {
    // Copy: MODULES_ACT (armory lesson) + the Armory page's built actions.
    id: "armory",
    name: "The Armory",
    purpose:
      "The Armory is your arsenal: where weapons and armor are built by family, kept, refined, and managed. The Forge makes the legendary one-offs in the Great Hall; this page is the working stock — the gear your troops actually march in, one family at a time.",
    actId: "modules",
    cards: [
      {
        id: "families",
        title: "Build by family",
        body: "Each weapon family builds at its own bench, with its cost in front of you before you commit — what you hold, what it costs, what remains. Built gear flows to your Loadout, where it's equipped onto the troops who'll carry it. An army is its equipment list as much as its roster.",
      },
      {
        id: "refine-melt",
        title: "Refine and melt",
        body: "Plasma refines here into the good stuff your best gear drinks. And nothing is wasted: melt a piece you've outgrown and its materials come back to the pile for the next build. The arsenal is a cycle, not a shelf — everything in it is either marching, being built, or becoming something else.",
      },
    ],
  },
  {
    // Copy: MODULES_ACT (barracks lesson).
    id: "barracks",
    name: "The Barracks",
    purpose:
      "Troops are the currency everything else in this game is priced in — and the Barracks is where they're mustered, trained, and counted. Every class of soldier your race fields is raised here, in your race's skin.",
    actId: "modules",
    cards: [
      {
        id: "the-classes",
        title: "Five ways to fight",
        body: "The wall (Bulwarks) holds the line. The teeth (Reavers) take ground. The eyes (Longeyes) reach far. The thunder (siege) breaks what's fortified — and never flanks. The shields (Wardens) keep the others alive. A battle is five squads of these, each with a job; muster with the jobs in mind, not just the numbers.",
      },
      {
        id: "the-queue",
        title: "Training takes real time",
        body: "Mustering runs on real clocks, in queues you keep fed BEFORE the klaxon, not after — and every troop eats a little upkeep each day they're standing. Each place houses only so many: your Cradle's garrison grows with its tier, a forward base holds 500, a sub-colony 1,000. More colonies, more room — that's the whole growth story, told in beds.",
      },
    ],
  },
  {
    // Copy: MODULES_ACT (heroes lesson).
    id: "heroes",
    name: "The Heroes Hall",
    purpose:
      "This hall is a trophy room and a roster — it displays greatness; it never sells it. Heroes are the game's soul and its one unbuyable thing: earned by deeds, never granted by a store, never bought with any currency that exists.",
    actId: "modules",
    cards: [
      {
        id: "what-they-do",
        title: "What a hero does",
        body: "A hero leads a squad on the field, rides your command ship as your adjutant, and levels on experience from REAL events — deeds done in the war. Their attributes, tiers, and deed counters all live here, so you can watch greatness accumulate the way it actually happened: in public, by playing.",
      },
      {
        id: "the-fallen",
        title: "If one falls",
        body: "A hero can fall — and the Fallen Hero road is its own hard lesson: rescue, recovery, a five-minute window that doesn't care about your feelings. It's taught when you're ready, not before. Guard them like what they are: the one thing on your account that money was never able to replace.",
      },
    ],
  },
  {
    // Copy: MODULES_ACT (formations lesson) + the Loadout page's equip work.
    id: "loadout",
    name: "Loadouts & Logistics",
    purpose:
      "Victory is decided before the battle, in the planning. This is the playbook: loadouts put the right gear on the right troops, and formations are pre-built answers — troops, supplies, and a leader, staged and waiting — so launching becomes one decision instead of forty.",
    actId: "modules",
    cards: [
      {
        id: "equip",
        title: "Gear goes on bodies here",
        body: "The Loadout page equips what the Forge and Armory made: pick a piece, put it on a bearer, see the loadout's reverb add up as you build it. Compare that number to a target site's recommended reverb before you launch and you'll know — honestly, in advance — whether your force gets stomped or survives.",
      },
      {
        id: "plays",
        title: "Formations are plays",
        body: "A formation has a job: RAID (go take), EXPLORATION (go far, come back rich), RESPONSE (the klaxon team — pre-formed, muster-timed, hero-led, ready when the siren sounds). The Logistics Hall holds offense and defense plays, drawn like a coach's chalkboard, and AUTO runs the plan when nobody's driving. Program the machine in peace. Then drive it.",
      },
    ],
  },
  {
    // Copy: MODULES_ACT (alliance lesson) + the Kitty (owner, Oct 16 2026).
    id: "alliance",
    name: "The Alliance Hall",
    purpose:
      "Nobody holds a world alone. The alliance is your war band: shared ground, shared ships, shared wars — and this hall is its home, a scene of your people's colonies on the horizon with every shared thing behind its own door.",
    actId: "modules",
    cards: [
      {
        id: "the-rooms",
        title: "The hall's rooms",
        body: "The alliance shipyard builds what no single colony could. The trade hub and logistics move supplies between members. The comms dish keeps the band talking, and the arena building is where you step in together to spar. Alliance doctrines — formations the whole band agrees to field — are how a hundred players fight like one army.",
      },
      {
        id: "the-kitty",
        title: "The Kitty",
        body: "Every alliance keeps a kitty: a shared purse of supplies any member can fill from their own overflow. The leader can dip in and award supplies to any member who's putting in the work — a young colony gets a push because the band decided it earned one. Every coin in and out is written in the Kitty Book, where the whole alliance can read it. A leader's hand is free; the book is public.",
      },
    ],
  },
  {
    // Copy: WAR_ACT (beachheads lesson).
    id: "beachhead",
    name: "The Beachhead",
    purpose:
      "This is the wide war: a whole shore, miles of it, taken bunker by bunker — the landing where whole alliances come ashore. Every player sees the same whole beachhead and can put troops where they're needed most; this view is not a leader's privilege.",
    actId: "war",
    cards: [
      {
        id: "presence",
        title: "Presence is control",
        body: "A bunker is yours because your troops are IN it, holding. An empty bunker is an open door anyone can walk through. Taking one from the enemy isn't owning it: your crew must convert it — clear it, restock it, make it yours over real time — and until it goes solid, the defender can fight back in and pause your clock.",
      },
      {
        id: "the-alarm",
        title: "When the klaxon sounds",
        body: "Your satellites watch the shore. The moment a foreign force touches down on your ground, the circuit raises the alarm — siren and flashing red, each one complete on its own — and the alert itself carries the way to answer it: rally the defense, in place, from right where you're standing. An alarm you can't act on is just noise; this one is a door.",
      },
    ],
  },
  {
    // Copy: BATTLE_ACT purpose + WAR_ACT (raids lesson) + modes (walk away).
    id: "battles",
    name: "Battles & the War Room",
    purpose:
      "Every front you're fighting lives here, all at once — because this war never says one battle at a time. A battle is not a dice roll behind a button: it's a fight you program in peace and then drive in person, with your hands on the squads.",
    actId: "battle",
    cards: [
      {
        id: "the-fronts",
        title: "All your fronts, one page",
        body: "Open a battle and you're at the helm: tap a squad, tap the ground, it moves; orders are judged out loud, never refused in silence. Each battle's windows belong to that battle alone, and when it ends they clear away and only the result stands. The guided first-battle act in Learn teaches the whole craft on a forgiving training field before any of it costs you.",
      },
      {
        id: "walk-away",
        title: "You can always walk away",
        body: "Exit any battle, any time — it keeps fighting on AUTO, concludes honestly, and reports to you. A won front slaughters on auto while you spend yourself on the front in doubt. Attention is the commander's scarcest resource; this page is where you spend it. Next door, the War Room (through the Arena) holds your playbook, your formations, and the Wall.",
      },
    ],
  },
  {
    // Copy: MODULES_ACT (store lesson — the-crate).
    id: "storefront",
    name: "The Storefront",
    purpose:
      "There is no generic store page in this game, deliberately: buying happens in context, where you stand — and this storefront is the purse view of it, the one place every price and pack sits in the open. What you want should be right there because you are right there where you're needing it.",
    actId: "modules",
    cards: [
      {
        id: "currencies",
        title: "Two currencies, honestly kept",
        body: "VOTIVES are bought with real money, for comforts that never touch power's balance. SCRIP is earned by what you do and is never sold — if it can be bought with Scrip, it was earned by somebody's deeds first. Anything you buy with either is yours permanently; seasons turn, purchases don't evaporate.",
      },
      {
        id: "never-sold",
        title: "What money can't buy here",
        body: "The packs hold comforts, head-starts, time, and looks — supplies and kits and cosmetics, plainly priced before you tap. What is NOT in this store, at any price, is the game's soul: no heroes, no Oracle trust, no combat power. A player who never spends a cent can earn everything that matters — the store sells reach and convenience, never the game itself.",
      },
    ],
  },
];

export function placeById(id: string): TutPlace | undefined {
  return PLACES.find((p) => p.id === id);
}

/** Nav tab → the place that tab enters. Tabs with no first-visit
 *  walkthrough (arena, circuit — reached through other doors) are absent. */
export const PLACE_FOR_TAB: Readonly<Record<string, PlaceId>> = {
  colony: "cradle",
  world: "world",
  expeditions: "exploration",
  lab: "lab",
  armory: "armory",
  troops: "barracks",
  heroes: "heroes",
  loadout: "loadout",
  formations: "loadout",
  alliance: "alliance",
  beachhead: "beachhead",
  battles: "battles",
};

// ============================================================================
// THE GATE — should a walkthrough start now? Pure, so the whole rule is
// testable: a place introduces itself ONCE (unless this is an explicit
// replay from the Learn home), and only into clear air — never over a
// lesson run, the guided battle, the Learn overlay, another walkthrough,
// or whatever the caller says is up (a live battle window, the prologue's
// height, a modal the school must not stack over).
// ============================================================================

export interface WalkGateContext {
  /** a lesson run (an act) is on screen */
  runActive: boolean;
  /** the guided-battle scene is mounted */
  battleOpen: boolean;
  /** a walkthrough is already on screen — one at a time, ever */
  walkOpen: boolean;
  /** the Learn overlay is open */
  learnOpen: boolean;
  /** caller-side veto: a live battle window is up, the story owns the
   *  screen, or a modal the school must not stack over is showing */
  blocked: boolean;
}

export function shouldStartWalkthrough(
  progress: TutProgress,
  placeId: string,
  ctx: WalkGateContext,
  opts?: { replay?: boolean },
): boolean {
  if (!placeById(placeId)) return false;
  if (ctx.runActive || ctx.battleOpen || ctx.walkOpen || ctx.learnOpen || ctx.blocked) return false;
  if (!opts?.replay && placeWalked(progress, placeId)) return false;
  return true;
}
