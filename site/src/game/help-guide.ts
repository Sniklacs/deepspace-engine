// help-guide.ts — THE HELM OFFICER'S DESTINATION INDEX (owner,
// Nov 22 2026).
//
// Hans: the tutorial dude "pops up too much asking if you need help
// but he doesn't help you with anything." The new shape: he STANDS
// in every room, quiet, and when the player taps him and asks, he
// DIRECTS them to the spot — "a search bar basically, a help menu" —
// and on arrival asks ONCE if they want to be shown how to use it.
//
// This module is the index he directs FROM: data, single-sourced.
// Every destination names where it goes (a tab, a window, a door the
// shell already owns), the anchor that rings on arrival, and a short
// show-through — one short line per step, each step pointing at a
// REAL verb on that surface. The completeness bar (Hans, Nov 22):
// the index is audited against the game's real surface list — a
// destination he cannot direct to, or a step that does not match how
// the surface works, is a defect of this build. The audit lives in
// help-guide.test.ts (every NAV_IDS tab must appear here).
//
// A new system registers its destination + show-through HERE as it
// ships; nothing else needs to know.
//
// Strings: the registry carries the English line; components render
// t(lang, "help.dest.<id>.name" / "help.step.<id>.<n>", fallback)
// so the five languages override without touching the data.

import type { WindowKind } from "./windows/window-store";

/** Where a direction takes the player. Performed by play.tsx, which
 *  owns the tab state and the doors; the Origin is recorded first so
 *  the back door returns the player to exactly where they asked. */
export type HelpGo =
  | { kind: "tab"; tab: string }
  | { kind: "window"; window: WindowKind; props?: Record<string, unknown> }
  | { kind: "settings" }
  | { kind: "store" }
  | { kind: "learn" }
  | { kind: "ground" };

export interface HelpStep {
  /** One short line. Ledgers, not paragraphs (the dyslexia law). */
  line: string;
  /** CSS selector the pointing ring stands on for this step, when
   *  the control carries a stable anchor. Line-only steps omit it. */
  point?: string;
  /** Button Law: when the step's verb is gated, the show-through
   *  speaks the gate and offers a GO to the gate's fix — it never
   *  fakes the step. goDest is another destination's id. */
  gate?: { line: string; goDest: string };
}

export interface HelpDestination {
  id: string;
  /** English fallback name (i18n key help.dest.<id>.name). */
  name: string;
  /** One line for the list: what this place is for. */
  blurb: string;
  /** Search terms — the plain words a player would type. */
  aka: string[];
  go: HelpGo;
  /** CSS selector ringed on arrival (the GO-THERE highlight). */
  anchor?: string;
  showThrough: HelpStep[];
}

const tab = (id: string): HelpGo => ({ kind: "tab", tab: id });

export const HELP_DESTINATIONS: HelpDestination[] = [
  // ---- the places (the shell's own tabs, in nav order) ----
  {
    id: "colony",
    name: "The Cradle",
    blurb: "Your colony's home room — status, doors, the day's word.",
    aka: ["cradle", "home", "colony", "status", "base"],
    go: tab("colony"),
    anchor: "[data-testid='status-strip']",
    showThrough: [
      { line: "This strip is your colony at a glance.", point: "[data-testid='status-strip']" },
      { line: "Every room's door stands in this room." },
      { line: "The ground door takes you out to stand on your land." },
    ],
  },
  {
    id: "expeditions",
    name: "Exploration",
    blurb: "Send crews out; work sites; plant extractors; haul the take home.",
    aka: ["expeditions", "exploration", "explore", "sites", "extractors", "haul", "dig"],
    go: tab("expeditions"),
    anchor: "[data-testid='expeditions-tab']",
    showThrough: [
      { line: "Pick a site. Send a crew. The take comes home when they do." },
      { line: "An extractor pack plants on a site and works while you are away.", gate: { line: "No pack? The Armory bench builds one.", goDest: "production" } },
      { line: "Haul the site pool home before it overflows." },
    ],
  },
  {
    id: "lab",
    name: "The Lab",
    blurb: "Research the tree. Study embers and chipsets into insight.",
    aka: ["lab", "research", "study", "tech", "science", "codices", "gravimetric", "gravimetrics"],
    go: tab("lab"),
    anchor: "[data-testid='lab-keeper'],[data-testid='lab-keeper-vacant']",
    showThrough: [
      { line: "Appoint a Leader, pick a project, start it. One bench, one project.", point: "[data-testid='lab-keeper'],[data-testid='lab-keeper-vacant']" },
      { line: "Each line runs in order — the next tech needs the one before it.", gate: { line: "Short on codices? Deeds and clean recoveries earn them.", goDest: "expeditions" } },
      { line: "Study turns embers and chipsets into insight, in batches." },
      { line: "Ask me to lay in a course and I will work the queue for you.", point: "[data-testid='officer-course-open']" },
    ],
  },
  {
    id: "armory",
    name: "The Armory",
    blurb: "Weapon families, forges, and the colony's benches.",
    aka: ["armory", "weapons", "forge", "guns", "build weapons"],
    go: tab("armory"),
    anchor: "[data-testid='armory-tab']",
    showThrough: [
      { line: "Each family forge builds and upgrades its own line." },
      { line: "A locked forge names its research. The Lab opens it.", gate: { line: "The Armory hub research opens this room's forges.", goDest: "lab" } },
    ],
  },
  {
    id: "troops",
    name: "Troops",
    blurb: "Muster, train, and ready your squads.",
    aka: ["troops", "squads", "muster", "train", "soldiers", "army"],
    go: tab("troops"),
    anchor: "[data-testid='troops-tab']",
    showThrough: [
      { line: "Muster puts troops on the roster. Training makes them ready." },
      { line: "A squad with a hero leads from the front." },
    ],
  },
  {
    id: "heroes",
    name: "Heroes Hall",
    blurb: "Your heroes — postings, gear, and the adjutant's own desk.",
    aka: ["heroes", "hall", "leaders", "council", "adjutant", "escort", "postings"],
    go: tab("heroes"),
    anchor: "[data-testid='heroes-hall']",
    showThrough: [
      { line: "Post a hero to a desk and that desk works better." },
      { line: "Field postings — helm, lab, barracks — are set here." },
    ],
  },
  {
    id: "loadout",
    name: "Loadout & Machines",
    blurb: "Your ship and buggy — fits, fuel, and what they carry.",
    aka: ["loadout", "machines", "vehicles", "ship", "buggy", "fuel", "fit"],
    go: tab("loadout"),
    anchor: "[data-testid='vehicle-desk']",
    showThrough: [
      { line: "Pick a machine. Its desk shows fuel, fit, and load.", point: "[data-testid='vehicle-desk']" },
      { line: "Refuel runs from the machine's own desk.", gate: { line: "Dry away from home? Call a refuel ship instead.", goDest: "recovery" } },
      { line: "The ship loadout fits her slots — guns, tools, modifiers.", point: "[data-testid='ship-loadout-desk-open']" },
    ],
  },
  {
    id: "formations",
    name: "Formations",
    blurb: "Pre-built battle groups — ships, troops, supplies, ready to roll.",
    aka: ["formations", "loadouts", "battle groups", "war room", "playbook"],
    go: tab("formations"),
    anchor: "[data-testid='formations-your-commands']",
    showThrough: [
      { line: "Build the group once. Roll it out in one tap.", point: "[data-testid='formations-your-commands']" },
      { line: "Ships reserved, troops loaded, supplies staged — before the fight." },
    ],
  },
  {
    id: "arena",
    name: "The Arena",
    blurb: "The safe showroom — spar, test loads, earn no losses.",
    aka: ["arena", "spar", "duel", "practice", "showroom"],
    go: tab("arena"),
    anchor: "[data-testid='arena-showroom']",
    showThrough: [
      { line: "Fights here cost nothing and risk nothing.", point: "[data-testid='arena-showroom']" },
      { line: "Test a load here before it rides to a real war." },
    ],
  },
  {
    id: "market",
    name: "Trading Post",
    blurb: "Trade embers, chipsets, and goods; claim what your work earned.",
    aka: ["market", "trading post", "trade", "sell", "buy", "exchange", "claim"],
    go: tab("market"),
    anchor: "[data-testid='market-tab']",
    showThrough: [
      { line: "Earned rewards wait here to be claimed.", point: "[data-testid='market-tab']" },
      { line: "Trade what you haul for what you need." },
    ],
  },
  {
    id: "alliance",
    name: "Alliance",
    blurb: "Your war band — roster, pacts, help, and shared war.",
    aka: ["alliance", "war band", "pacts", "diplomacy", "allies", "roster"],
    go: tab("alliance"),
    anchor: "[data-testid='alliance-roster']",
    showThrough: [
      { line: "The roster is your band, at a glance.", point: "[data-testid='alliance-roster']" },
      { line: "Pacts are set here — neutral, aligned, or enemy." },
    ],
  },
  {
    id: "battles",
    name: "Battles",
    blurb: "Every fight you have going — enter, watch, or answer a call.",
    aka: ["battles", "fights", "war", "battle board", "combat"],
    go: tab("battles"),
    anchor: "[data-testid='battles-tab']",
    showThrough: [
      { line: "Pick a fight and enter — the board opens over the field." },
      { line: "You can leave a fight any time. It fights on without you." },
      { line: "The Battles button floats on every page while a fight is live." },
    ],
  },
  {
    id: "beachhead",
    name: "Beachhead",
    blurb: "Forward bases and the wide fronts — miles of invasion line.",
    aka: ["beachhead", "forward base", "front", "invasion"],
    go: tab("beachhead"),
    anchor: "[data-testid='beachhead-page']",
    showThrough: [
      { line: "A forward base puts your flag on far ground.", point: "[data-testid='beachhead-page']" },
      { line: "The wide view reads the whole line, both sides." },
    ],
  },
  {
    id: "circuit",
    name: "Operations — the Circuit inside",
    blurb: "The island's sites stand in the Operations room's torn globe — every site a door, its ground door beside it.",
    aka: ["circuit", "map", "island", "sites map", "nodes", "operations"],
    go: tab("room-operations"),
    anchor: "[data-testid='ops-rip']",
    showThrough: [
      { line: "Tap a site standing in the tear to read its facts.", point: "[data-testid='ops-rip']" },
      { line: "The arch beside a site is its ground door — tap it and you walk that ground." },
    ],
  },
  {
    id: "world",
    name: "World & Raids",
    blurb: "The globe, other colonies, and the raid desk.",
    aka: ["world", "globe", "map", "raid", "attack", "colonies"],
    go: tab("world"),
    anchor: "[data-testid='world-desk']",
    showThrough: [
      { line: "Pick a target on the globe first.", point: "[data-testid='world-desk']" },
      { line: "Assign ships, then load troops aboard." },
      { line: "Loaded and fueled? Launch. The crossing takes two minutes.", gate: { line: "No ships assigned? The desk names the step you are on.", goDest: "loadout" } },
    ],
  },
  {
    id: "sanctuary",
    name: "The Sanctuary",
    blurb: "The hospital — the wounded heal here.",
    aka: ["sanctuary", "hospital", "heal", "wounded", "samitra"],
    go: tab("sanctuary"),
    anchor: "[data-testid='sanctuary-admissions']",
    showThrough: [
      { line: "Admit the wounded. Healing takes real time.", point: "[data-testid='sanctuary-admissions']" },
      { line: "The healed walk home on their own." },
    ],
  },

  {
    id: "camp",
    name: "The Camp",
    blurb: "The twelve operations standing on one colony ground — every place a door.",
    aka: ["camp", "stringing", "operations", "places", "tour"],
    go: tab("camp"),
    anchor: "[data-testid='camp-stage']",
    showThrough: [
      { line: "Every place stands on the ground. Tap one to enter it." },
      { line: "The officer walks the Tour from the Camp header." }
    ],
  },
  {
    id: "room-command",
    name: "Command Center",
    blurb: "The chair — the Globe as Administration over the whole construction.",
    aka: ["command center", "globe", "administration", "chair", "command"],
    go: tab("room-command"),
    anchor: "[data-testid='room-stage-command-center']",
    showThrough: [
      { line: "The Globe administers the whole construction from here." },
      { line: "Comms calls and nav jumps are worked from the table." }
    ],
  },
  {
    id: "room-barracks",
    name: "Barracks — the Cave",
    blurb: "The band's home — troops standing free in their cave, Bulge and Armory inside.",
    aka: ["barracks", "cave", "troops home", "bulge", "armory rack"],
    go: tab("room-barracks"),
    anchor: "[data-testid='room-stage-barracks']",
    showThrough: [
      { line: "Troops stand in the Cave, never on cards." },
      { line: "The Bulge and Armory stand inside this room." }
    ],
  },
  {
    id: "room-forge",
    name: "The Forge",
    blurb: "The Production Bench's home — refine, components, temper over the furnace.",
    aka: ["forge", "production bench", "refine", "temper", "furnace"],
    go: tab("room-forge"),
    anchor: "[data-testid='room-stage-forge']",
    showThrough: [
      { line: "Stores stand on the dials, need marked plain." },
      { line: "Jobs run only while the heat holds the band." }
    ],
  },
  {
    id: "room-shipyard",
    name: "The Shipyard",
    blurb: "Build ships on the cradle — hull wheel, cost dials, the BUILD lever.",
    aka: ["shipyard", "build ship", "gantry", "cradle", "hulls"],
    go: tab("room-shipyard"),
    anchor: "[data-testid='room-stage-shipyard']",
    showThrough: [
      { line: "Pick a hull on the wheel. Costs stand on dials." },
      { line: "Touch the hull herself to spin and inspect her." }
    ],
  },
  {
    id: "room-buggy",
    name: "Buggy Cockpit",
    blurb: "The Doom Buggy's seat — wheel, throttle, aim stick, flares.",
    aka: ["buggy cockpit", "doom buggy", "drive", "buggy seat"],
    go: tab("room-buggy"),
    anchor: "[data-testid='room-stage-buggy-cockpit']",
    showThrough: [
      { line: "The wheel steers. The stick aims and fires." },
      { line: "Step out for the rack beside her." }
    ],
  },
  {
    id: "room-ship",
    name: "Ship Cockpit",
    blurb: "The command ship's helm — jet cockpit, crew posts, turret and logistics seats.",
    aka: ["ship cockpit", "helm", "fly", "cockpit", "crew posts"],
    go: tab("room-ship"),
    anchor: "[data-testid='room-stage-ship-cockpit']",
    showThrough: [
      { line: "Stick and throttle fly her from this seat." },
      { line: "Crew posts work while you sit elsewhere." }
    ],
  },
  {
    id: "room-proving",
    name: "Proving Ground",
    blurb: "The range — not in yet; its skin was never drawn, and its door says so.",
    aka: ["proving ground", "range", "live fire", "test range"],
    go: tab("room-proving"),
    anchor: "[data-testid='room-stage-proving-ground']",
    showThrough: [
      { line: "This place is not in yet. The plate says so." },
      { line: "Its artwork is owed, not faked." }
    ],
  },
  {
    id: "room-formation",
    name: "Formation",
    blurb: "The Quick Flick Field — flick squads onto the ground; the arrangement is the formation.",
    aka: ["formation", "quick flick", "flick field", "squads field"],
    go: tab("room-formation"),
    anchor: "[data-testid='room-stage-formation']",
    showThrough: [
      { line: "Flick a squad onto the ground to place him." },
      { line: "Recorded formations stand at the field edge." }
    ],
  },
  {
    id: "room-radar",
    name: "Radar",
    blurb: "Semira's watch — posts and the perimeter ring, presence-grade only.",
    aka: ["radar", "perimeter", "watch ring", "semira", "posts"],
    go: tab("room-radar"),
    anchor: "[data-testid='room-stage-radar']",
    showThrough: [
      { line: "Drop posts by hand where you want eyes." },
      { line: "Contacts read presence and bearing only." }
    ],
  },
  {
    id: "room-satellite",
    name: "Satellite — the sky over Operations",
    blurb: "Vesper's watch, folded into Operations — the eyes ride over the tear; covered and dark ground both speak.",
    aka: ["satellite", "eyes overhead", "coverage", "vesper", "orbit"],
    go: tab("room-operations"),
    anchor: "[data-testid='ops-satellite-block']",
    showThrough: [
      { line: "The eyes ride their tracks over the tear — tap one to read its ground." },
      { line: "Dark ground is information too." }
    ],
  },
  {
    id: "room-beachhead",
    name: "Beachhead Room",
    blurb: "Enki's post — stage and load by hand, name the ground, ship out.",
    aka: ["beachhead room", "embarkation", "enki", "landing pad", "stage"],
    go: tab("room-beachhead"),
    anchor: "[data-testid='room-stage-beachhead']",
    showThrough: [
      { line: "Stage squads and load buggies by hand." },
      { line: "Destination stones name the ground." }
    ],
  },
  {
    id: "room-operations",
    name: "Operations",
    blurb: "The Circuit as the ground arm — the torn globe, JOIN and RALLY at the sites.",
    aka: ["operations", "circuit room", "torn globe", "join", "rally"],
    go: tab("room-operations"),
    anchor: "[data-testid='room-stage-operations']",
    showThrough: [
      { line: "Operations stand at their sites in the rip." },
      { line: "JOIN floats you down. RALLY plants the flag." }
    ],
  },

  // ---- the tools (windows and doors) ----
  {
    id: "ship-loadout",
    name: "Ship Loadout",
    blurb: "Fit the command ship — slots, mass, modifiers, the salvage hold.",
    aka: ["ship loadout", "fit ship", "slots", "mass", "modifiers", "fitting"],
    go: { kind: "window", window: "ship-loadout", props: { atBase: true } },
    anchor: "[data-testid='ship-loadout-body']",
    showThrough: [
      { line: "The read is one fact per line — mass, power, speed, hold.", point: "[data-testid='ship-loadout-read']" },
      { line: "Fit and unfit from the slots. The fit rides with the ship." },
      { line: "Salvage unloads here at base.", point: "[data-testid='ship-loadout-salvage']" },
    ],
  },
  {
    id: "recovery",
    name: "Recovery — Call a Refuel Ship",
    blurb: "Stranded? Carrier, tow, and refuel answer from this desk.",
    aka: ["recovery", "refuel", "stranded", "tow", "carrier", "out of fuel", "rescue", "call a refuel ship"],
    go: { kind: "window", window: "seat-recovery", props: { seatVehicle: "ship" } },
    anchor: "[data-testid='seat-recovery-body']",
    showThrough: [
      { line: "The tank line says what she holds, right here.", point: "[data-testid='seat-recovery-tanks']" },
      { line: "Refuel sends fuel out to where she stands.", point: "[data-testid='seat-recovery-refuel']" },
      { line: "The carrier brings a hero home. The tow hauls a ship.", point: "[data-testid='seat-recovery-call-carrier']" },
      { line: "Each verb speaks its price before it runs." },
    ],
  },
  {
    id: "salvage",
    name: "Salvage",
    blurb: "Work wrecks and fallen gear — fitted gear is loot, if you haul it.",
    aka: ["salvage", "wrecks", "loot", "field gear", "scavenge"],
    go: { kind: "window", window: "ship-loadout", props: { atBase: true } },
    anchor: "[data-testid='ship-loadout-salvage']",
    showThrough: [
      { line: "Fit a salvage module in the tool seat first.", gate: { line: "No salvage module? The production benches build one.", goDest: "production" } },
      { line: "Fly to a wreck and work it from the ship." },
      { line: "The hold fills as you work. Unload at base, here.", point: "[data-testid='ship-loadout-salvage']" },
    ],
  },
  {
    id: "sector-scan",
    name: "Sector Scan",
    blurb: "The ship's plot — contacts, belts, and what hides between them.",
    aka: ["sector scan", "scan", "contacts", "belts", "asteroids", "wormhole", "plot"],
    go: { kind: "ground" },
    showThrough: [
      { line: "The scan lives in your ship's seat, on the ground." },
      { line: "From the Cradle, step out the ground door onto your land." },
      { line: "Walk to your ship, take the seat, open Sector scan — contacts ring the plot." },
      { line: "Tap a contact to read it. FLY THERE rides you to it." },
      { line: "Wormholes read only on a gravimetric scan — level 3, engineer riding.", gate: { line: "The Lab's Gravimetrics line opens the scan, rung by rung.", goDest: "lab" } },
    ],
  },
  {
    id: "production",
    name: "Production",
    blurb: "The Production Bench in the Armory — weapons, packs, extractors, and refining.",
    aka: ["production", "build", "craft", "benches", "packs", "turret packs", "extractor pack", "manufacture"],
    go: tab("armory"),
    anchor: "[data-testid='packbench']",
    showThrough: [
      { line: "The Production Bench stands here — it builds what the colony uses: packs, arms, extractors.", point: "[data-testid='packbench']" },
      { line: "A bench speaks its NEED and HAVE before it builds.", gate: { line: "Short a material? Sites and belts are where it comes from.", goDest: "expeditions" } },
      { line: "Plasma refinement is a Lab research, then a Lab verb.", gate: { line: "Plasma Refinement research opens refining.", goDest: "lab" } },
    ],
  },
  {
    id: "store",
    name: "The Store",
    blurb: "Convenience goods — never the only door to anything.",
    aka: ["store", "shop", "buy", "supplies", "offers"],
    go: { kind: "store" },
    anchor: "[data-testid='storefront-overlay']",
    showThrough: [
      { line: "Everything here is a convenience, never a need." },
      { line: "Every site in this game can be run on earned income alone." },
    ],
  },
  {
    id: "rallies",
    name: "Rallies",
    blurb: "Rallies standing or being called — join one, or start yours.",
    aka: ["rallies", "rally", "join", "muster point"],
    go: { kind: "window", window: "rallies" },
    anchor: "[data-testid='rallies-window-body']",
    showThrough: [
      { line: "Standing rallies list here. Join from the list." },
      { line: "None standing? Start one — the band gets the call." },
    ],
  },
  {
    id: "comms",
    name: "Comms",
    blurb: "Voice and orders — every squad hears you, from anywhere.",
    aka: ["comms", "voice", "talk", "orders", "radio", "push to talk"],
    go: { kind: "window", window: "comms" },
    anchor: "[data-testid='comms-window']",
    showThrough: [
      { line: "Comms reach every squad, from every place you stand." },
      { line: "Hold to talk. An order that does not fit gets a question back, not silence." },
    ],
  },
  {
    id: "course",
    name: "My Course",
    blurb: "The queue your officer keeps — goal at the top, steps in order.",
    aka: ["course", "queue", "plan", "path", "what next", "next steps"],
    go: { kind: "window", window: "officer-course" },
    anchor: "[data-testid='officer-course-body']",
    showThrough: [
      { line: "The goal stands at the top. Steps read DONE, RUNNING, NEXT, WAITING.", point: "[data-testid='officer-course-body']" },
      { line: "Drop a step or clear the course — it is yours, I just keep it." },
    ],
  },
  {
    id: "settings",
    name: "Settings",
    blurb: "Sound, graphics, dials — and your officer's own switch.",
    aka: ["settings", "options", "sound", "mute", "graphics", "engine", "dials", "voice"],
    go: { kind: "settings" },
    anchor: "[data-testid='settings-adjutant-popups']",
    showThrough: [
      { line: "Sound, graphics, and controls live here." },
      { line: "My switch stands here too — off, and I do not stand in the rooms at all.", point: "[data-testid='settings-adjutant-popups']" },
    ],
  },
  {
    id: "learn",
    name: "Walkthroughs",
    blurb: "Every guided walk, replayable any time you ask.",
    aka: ["learn", "walkthroughs", "tutorial", "replay", "how to", "guide"],
    go: { kind: "learn" },
    anchor: "[data-testid='learn-overlay-body']",
    showThrough: [
      { line: "Pick a walk. It plays on the real surface, step by step." },
      { line: "Nothing here starts on its own — you ask, it plays." },
    ],
  },
];

export function helpDestination(id: string): HelpDestination | undefined {
  return HELP_DESTINATIONS.find((d) => d.id === id);
}

/** Search the index the way a player types: plain words against the
 *  name, the blurb, and the aka terms. Empty query = the whole
 *  index, in registry order (places, then tools). */
export function searchHelpDestinations(query: string): HelpDestination[] {
  const q = query.trim().toLowerCase();
  if (!q) return HELP_DESTINATIONS;
  const words = q.split(/\s+/);
  const scored = HELP_DESTINATIONS.map((d) => {
    const name = d.name.toLowerCase();
    const hay = `${name} ${d.blurb.toLowerCase()} ${d.aka.join(" ")}`;
    let score = 0;
    if (name.includes(q)) score += 4;
    for (const w of words) {
      if (name.includes(w)) score += 2;
      if (d.aka.some((a) => a.includes(w) || w.includes(a))) score += 2;
      if (hay.includes(w)) score += 1;
    }
    return { d, score };
  }).filter((s) => s.score > 0);
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.d);
}
