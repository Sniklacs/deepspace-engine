// TUTORIAL ACTS — the whole game, taught in the order a new player lives it
// (owner, Oct 14 2026: "a tutorial about everything"; standard: PURPOSE
// BEFORE MECHANICS — "If it can't be explained, people aren't going to play
// it").
//
// Every lesson below states its PURPOSE first — what the thing IS and what
// it's FOR — in plain words drawn from the game's own doctrine (design
// docs, the playbook maxims, the help copy, the tips corpus). Nothing here
// invents a purpose the game doesn't implement; where the built game is
// thinner than the designed one, the copy teaches the built truth.
//
// Honesty labels (framework ActLevel): the battle act is FULLY guided —
// every mechanic step waits for the player's real action on the scene.
// The ARENA MASTERY act (owner, Oct 17 2026: "make sure that the battle
// scene in the arena gets a really thorough tutorial") deepens it on the
// same training scene — clock, wide picture, fire discipline, gunner,
// siege, assigned targeting, legality, reports/windows, thresholds — and
// is GUIDED: its spine is action-gated on the scene's own store, with the
// pure-doctrine lessons (the clock's arc, the break threshold) as reads,
// because a clock phase cannot be "done" by hand. Founding/cradle/globe/
// modules/exploration/lab/war are GUIDED: their spines are real actions (open
// the page, found the colony) with concept reads between. The Oracle act
// is SCRIPTED for now — its systems arrive by mailbox and daily list, with
// no observation seam yet. The LAB act (owner-approved draft of Oct 17 2026,
// built Oct 23) keeps its material-hungry steps as reads, like the modules
// act's store lesson, so nobody strands mid-lesson for want of an Ember.
import type { TutAct, TutStep } from "./framework";

// ============================================================================
// COMMS VOCABULARY — what can and cannot be said in comms (tutorial-
// rebuild, Nov 11 2026). ONE data list: the comms lesson's sayable and
// unsayable chunks are BUILT from these two lists, so when the owner's
// own breakdown of can/can't voice commands arrives, it folds in by
// editing these lists alone — the lesson rebuilds itself from them.
//
// Every entry is the parser's truth, read out of game/war/voice-command.ts
// and the voice.kw.* catalogues (all five languages carry the same
// grammar; the examples below are the English canonical forms):
// addressees are any squad's CURRENT name (or "Squad N"), the selected
// squad when no name is spoken, and the collective "all squads" — the
// verb families are advance/move (+ direction + distance), fall back,
// hold, cover (two names), weapons free, advance-to-weapons-range,
// charge the line, and the helm family. Fail-closed is the law: two
// directions, two distances, a cover with no target, or a name with no
// verb all refuse, out loud, with the heard line echoed back.
// ============================================================================

export interface CommsVocabFamily {
  /** The family's name, as the lesson speaks it. */
  label: string;
  /** Canonical spoken/typed examples — real parser phrases. */
  examples: readonly string[];
  /** What it does, in a breath. */
  plain: string;
}

export const COMMS_VOCAB: readonly CommsVocabFamily[] = [
  {
    label: "MOVE",
    examples: ["Squad 1, advance 20 paces", "Flank Left, push north"],
    plain: "Name + advance + a direction or a distance. No distance named? Twenty paces.",
  },
  {
    label: "FALL BACK",
    examples: ["Squad 1, fall back", "Squad 2, pull back 30 paces"],
    plain: "Back toward your own lines. Falling back is ALWAYS legal — commitment never forbids it.",
  },
  {
    label: "HOLD",
    examples: ["Squad 1, hold", "Squad 1, hold position"],
    plain: "Plants the squad where it stands until you release it.",
  },
  {
    label: "COVER",
    examples: ["Squad 2, cover Squad 1"],
    plain: "TWO names — who covers, and who is covered. A cover with no second name is refused.",
  },
  {
    label: "WEAPONS FREE",
    examples: ["Squad 1, weapons free", "Squad 1, open fire"],
    plain: "The squad engages any enemy in its reach.",
  },
  {
    label: "ADVANCE AND FIRE",
    examples: ["Squad 1, advance to weapons range"],
    plain: "Walks the squad into weapons reach — then it opens fire on its own.",
  },
  {
    label: "CHARGE",
    examples: ["Squad 1, charge the line"],
    plain: "Full close on the enemy line, to break through it.",
  },
  {
    label: "ALL SQUADS",
    examples: ["All squads, charge the line", "All squads, weapons free"],
    plain: "Speaks to every squad at once — one receipt per squad. Cover can't be collective: it needs its two names.",
  },
  {
    label: "THE HELM",
    examples: ["Auto mode", "Take the helm", "Open the map", "Expand radar"],
    plain: "Orders to the battle itself, not a squad: the helm, your eyes, the radar.",
  },
  {
    label: "FOLLOW THE ENEMY",
    examples: ["Squad 1, follow the enemy", "Squad 1, follow the hostiles"],
    plain: "A standing pursuit — hostiles means the enemy. The squad shadows the enemy you marked, or the nearest, and keeps following as they flee.",
  },
  {
    label: "RETURN FIRE",
    examples: ["Squad 1, return fire", "All squads, return fire"],
    plain: "A discipline, not a shot: the squad holds fire until fired upon — then it answers. To one squad, by number or name, or to all.",
  },
  {
    label: "COMMANDS / HELP",
    examples: ["Commands", "Help"],
    plain: "Opens the Commands window — every command in the game, standard and your own, in a list you can read any time, mid-battle included.",
  },
  {
    label: "CALL FOR REINFORCEMENTS",
    examples: ["Call for reinforcements"],
    plain: "Not an order — a broadcast: over comms, into world and alliance chat, with a Join card, overriding everything. One exception: never in the Arena.",
  },
  {
    label: "YOUR OWN WORDS",
    examples: ["Dream Squad, return fire"],
    plain: "The commands YOU record, in your own voice. Your phrases are heard first — and a squad's name is an address once named: name, then order.",
  },
];

/** What comms will NOT do — also the parser's truth: every one of these
 *  is answered out loud, never silently swallowed. */
export const COMMS_UNSAYABLE: readonly string[] = [
  "CALL FOR REINFORCEMENTS in the Arena: refused, plainly. The Arena is separate wiring — no outside call goes out from an arena fight, and nobody can answer one there.",
  "SET SIEGE DISTANCE is heard — and answered honestly: it isn't a settable order yet. The game says so instead of pretending.",
  "Anything that isn't an order — chat, questions, wishes — earns 'Not heard': the game echoes what it heard, says no order is in it, and offers the nearest real orders as tappable chips.",
  "Two directions or two distances in one breath is refused whole. The game will not guess with your troops.",
  "A name with no verb is not an order. 'Squad 1…' — and then what, Commander?",
  "If the mic can't work — no device, no speech heard, the network down — the console says WHICH one, in plain words, and points you at the typed lane.",
];

/** The comms lesson (Act One), built from the lists above. Defined as a
 *  function of the lists so an edit to COMMS_VOCAB / COMMS_UNSAYABLE is
 *  the whole fold-in when the owner's breakdown lands. */
function commsLessonSteps(): TutStep[] {
  return [
    {
      id: "what-comms-is",
      body: "See the 📻 Comms tab on the right edge? That is this battle's radio — your orders and the battle's answers, in one window. Inside it: a box to TYPE in, a 🎙 button for your voice, and the receipt rail — every order you give is answered there, in words. Typed or spoken makes no difference: both go through the same ear, the same judge, the same doors your taps use.",
      focus: "comms-tab",
      done: { kind: "read" },
    },
    {
      // AUDIO WAKES HERE (owner, Nov 19 2026): this scene is the new
      // player's audio turn-on — the game runs on voice, and the mic
      // ask is made in-fiction, in the adjutant's voice. The ask
      // itself fires from the mic button / recorder when the player
      // taps (a browser permission needs a real gesture); denied or
      // unavailable is a one-line fact, never a wall — the typed lane
      // always works, and the voice gate further down this lesson is
      // where his own voice gets configured.
      id: "audio-wakes",
      body: "One thing before the parts, Commander: this game runs on VOICE. I speak to you, your squads speak back, and comms carries all of it. Your comms run on your voice — when the game asks for your microphone, that is me asking. Allow it, and I can hear you. Deny it, and nothing breaks: the typed lane always works.",
      chunks: [
        "One thing before the parts, Commander: this game runs on VOICE. I speak to you, your squads speak back, and comms carries all of it.",
        "Your comms run on your voice — when the game asks for your microphone, that is me asking. Allow it, and I can hear you.",
        "Deny it, and nothing breaks: the typed lane always works.",
      ],
      focus: "comms-tab",
      done: { kind: "read" },
    },
    {
      id: "demo-open-comms",
      body: "Watch me open comms and put my hand on the parts — the type box, the mic, the receipts. Then you open it yourself.",
      focus: "comms-tab",
      done: { kind: "demo", demo: "comms" },
    },
    {
      id: "open-comms-yours",
      body: "Your turn. Open the radio and look at its parts with your own eyes — they're the same ones I just touched.",
      doLabel: "Tap the 📻 Comms tab on the right edge to open the comms window.",
      focus: "comms-tab",
      done: { kind: "event", event: "comms-open" },
    },
    {
      // THE TUTOR USES COMMS FIRST (owner, Nov 19 2026): before the
      // player is asked to speak, he watches the whole circuit once —
      // the adjutant gives a real order over comms, a squad answers in
      // its own voice, and its boots move. Performed by the demo
      // runner ("comms-order") through the scene's own comms door.
      id: "tutor-order",
      body: "Now watch comms WORK, end to end. I'll give an order over the radio. Listen for the squad's answer — and watch its boots. Order, answer, movement: that is the whole circuit, and it is about to be yours.",
      chunks: [
        "Now watch comms WORK, end to end. I'll give an order over the radio.",
        "Listen for the squad's answer — and watch its boots. Order, answer, movement: that is the whole circuit, and it is about to be yours.",
      ],
      focus: "comms-tab",
      done: { kind: "demo", demo: "comms-order" },
    },
    {
      id: "the-sayable",
      body: COMMS_VOCAB.map((f) => `${f.label} — ${f.examples.map((e) => `“${e}”`).join(" · ")}. ${f.plain}`).join(" "),
      chunks: COMMS_VOCAB.map((f) => `${f.label} — ${f.examples.map((e) => `“${e}”`).join(" · ")}. ${f.plain}`),
      focus: "comms-input",
      done: { kind: "read" },
    },
    {
      id: "the-unsayable",
      body: COMMS_UNSAYABLE.join(" "),
      chunks: [...COMMS_UNSAYABLE],
      focus: "comms-input",
      done: { kind: "read" },
    },
    {
      id: "the-channel",
      body: "One more button lives in comms: the 📻 channel. Tap it and the channel opens — hail a hero by name and he answers, spoken aloud and written on the rail. It stays open ten seconds from the last word. Channel talk is for your PEOPLE. Orders still go in the type box or the mic — the same words, judged the same way.",
      focus: "comms-input",
      done: { kind: "read" },
    },
    // THE VOICE GATE (owner, Nov 11 2026): the configuration exercise.
    // The lesson — and the act — cannot be finished past this point
    // until the player's voice stands configured (framework §3c). The
    // chunks stay under the 40-word cap like every other speech.
    {
      id: "your-own-words",
      body: "Now the most important thing about comms, Commander: it has to learn YOUR voice. Everybody talks different — different country, different street, different mouth. A fixed ear can't hear everybody. So you teach it yours. You record the words YOU would say for an order, and the game keeps them as your own command book, on your side. From then on, your phrases are heard first. It's like the old phones: you recorded your voice first, so it knew what it was listening for. Your dialect stops being an error. It becomes your key.",
      chunks: [
        "Now the most important thing about comms, Commander: it has to learn YOUR voice.",
        "Everybody talks different — different country, different street, different mouth. A fixed ear can't hear everybody. So you teach it yours.",
        "You record the words YOU would say for an order, and the game keeps them as your own command book, on your side. From then on, your phrases are heard first.",
        "It's like the old phones: you recorded your voice first, so it knew what it was listening for. Your dialect stops being an error. It becomes your key.",
      ],
      focus: "comms-input",
      done: { kind: "read" },
    },
    {
      id: "demo-commands-config",
      body: "Watch: this is the Commands list — every standard order, and the place your own will stand. Then the recorder is yours.",
      focus: "comms-input",
      done: { kind: "demo", demo: "commands-config" },
    },
    {
      id: "configure-your-voice",
      body: "Your turn, and this door is real: the battle does not go on until your voice is set. Record ONE command of your own in the panel below — speak it or type the phrase — then press Test it and say it back, so you can see the ear match it. One is enough. Your words, your order.",
      doLabel: "In the panel below: pick an order, record your phrase (or type it), Save — then Test it and see it match.",
      focus: "comms-input",
      done: { kind: "configure" },
    },
    {
      id: "your-first-order",
      body: "Now say one yourself — a typed order, through comms, judged like any commander's. Pick the safest order in the book: a hold. It moves nothing, risks nothing, and Squad 1's receipt will land on the rail where you can read it.",
      doLabel: "In Comms, type: Squad 1 hold — then press Order.",
      focus: "comms-input",
      done: { kind: "event", event: "order", orderKind: "order" },
    },
    {
      // THEN THE PLAYER SPEAKS (owner, Nov 19 2026): the lesson's
      // finale is a SPOKEN order — Hans's own words for it: "All
      // squads, charge the line." The step completes on the charge's
      // accepted log line (kind "order", dest "CHARGE THE LINE" —
      // dest is what tells it apart from the typed hold above). The
      // comms button flashes while the step stands (the focus pulse),
      // the mix ducks under the voice (Audio Priority Law), and after
      // two unheard attempts the guided host offers the same order as
      // a tap — no shame, no stall (see GuidedBattle).
      id: "speak-charge",
      body: "Last one, Commander, and this one you SAY. Press the mic and give the order every commander gives first: “All squads — charge the line.” Say it plain, like you mean it. Every squad charges, and a squad answers you. That sound is the game.",
      chunks: [
        "Last one, Commander, and this one you SAY. Press the mic and give the order every commander gives first:",
        "“All squads — charge the line.” Say it plain, like you mean it.",
        "Every squad charges, and a squad answers you. That sound is the game.",
      ],
      doLabel: "Press the 🎙 mic in Comms and say: All squads — charge the line.",
      focus: "comms-input",
      done: { kind: "event", event: "order", orderKind: "order", dest: "CHARGE THE LINE" },
    },
  ];
}

export const BATTLE_ACT: TutAct = {
  id: "battle",
  title: "Act — Your First Battle",
  purpose:
    "A battle is where everything you built gets spent. This act puts your hands on a real fight — a forgiving training battle on the live engine, against a half-strength garrison that cannot ruin you — and teaches you to command it: who your squads are, how they enter, how you move them, cover them, aim them, and bring them home. It runs at YOUR pace: this drill has no clock on it, and nothing in it will hurry you.",
  level: "full",
  lessons: [
    {
      id: "vectors",
      title: "Meet your five squads",
      purpose:
        "Your army doesn't arrive as a blob. It comes in five squads — five buses — each with a job. Knowing the jobs is the whole of command; the rest is timing. And notice where they're standing: at the back, holding — because nothing in this army moves until you say so.",
      steps: [
        {
          id: "five-jobs",
          body: "MAIN is your fist — the heavy line that meets the enemy head-on. FLANK LEFT and FLANK RIGHT are your claws — fast squads that swing around the sides. REAR is your thunder — siege guns and their escorts, arriving behind your line. RESERVE is your ace — held back, embarked, until the moment you throw it in. Look at the field: MAIN and both FLANKs are already down there at your edge, holding their muster. REAR and RESERVE are still embarked — they'll come when YOU call them, not before.",
          chunks: ["MAIN is your fist — the heavy line that meets the enemy head-on. FLANK LEFT and FLANK RIGHT are your claws — fast squads that swing around the sides.", "REAR is your thunder — siege guns and their escorts, arriving behind your line. RESERVE is your ace — held back, embarked, until the moment you throw it in.", "Look at the field: MAIN and both FLANKs are already down there at your edge, holding their muster.", "REAR and RESERVE are still embarked — they'll come when YOU call them, not before."],
          done: { kind: "read" },
        },
        {
          id: "demo-squads",
          body: "Watch my hand first. I'll open the Squads window — your squads' desk — and point at a squad's row. Then I'll close it, and you open it yourself.",
          focus: "squads-tab",
          done: { kind: "demo", demo: "squads-window" },
        },
        {
          id: "open-squads",
          body: "That window is the Squads desk: every squad's strength, stance, and standing orders in one list. You just saw it open. Now the tapping is yours.",
          doLabel: "Tap the 🪖 Squads tab on the right edge to open the Squads window.",
          focus: "squads-tab",
          done: { kind: "event", event: "window", orderKind: "battle-squads" },
        },
        {
          id: "touch-a-squad",
          body: "Every squad answers to your tap. Select one and its panel opens — strength, stance, orders.",
          doLabel: "Tap any one of your squads — its row in the Squads list, or the squad itself on the field.",
          done: { kind: "event", event: "squad" },
        },
      ],
    },
    {
      // THE CAMERA LESSON (owner, Nov 19 2026): the two-finger camera
      // is not the industry habit, so it is TAUGHT, here, before the
      // first order — "if the question is solved before they even ask
      // it, it's called teaching." Four moves, one at a time, each
      // advancing only when the player PERFORMS it (the scene reports
      // real camera travel on the bus: camera-tilt / camera-rotate /
      // zoom / camera-move). The card shows each move as ANIMATED ART
      // (step.art → GestureArt) — the picture carries it, the speech
      // only names it. Mouse players get the mouse legs in the same
      // steps (bodyMouse/doLabelMouse, drawn as a mouse). The battle
      // still stands in MANUAL — nothing moves, nothing is lost, and
      // Skip stands like everywhere else in the school.
      id: "camera",
      title: "Work the camera",
      purpose:
        "You watch this battle from your command ship, and the view is yours to work — tilt it, swing it, zoom it, drag it. Four moves, learned by doing them, right now, while the field holds still for you.",
      steps: [
        {
          id: "tilt",
          body: "Tilt: two fingers on the field, drag up or down together — the view tips, horizon to dirt.",
          doLabel: "Drag two fingers up or down on the field.",
          bodyMouse: "Tilt: hold the RIGHT mouse button and drag up or down — the view tips, horizon to dirt.",
          doLabelMouse: "Right-drag up or down on the field.",
          focus: "field",
          art: "tilt",
          done: { kind: "event", event: "camera-tilt" },
        },
        {
          id: "rotate",
          body: "Rotate: twist your two fingers like turning a dial — the view swings around the field.",
          doLabel: "Twist two fingers on the field, like a dial.",
          bodyMouse: "Rotate: hold the RIGHT mouse button and drag sideways — the view swings around the field.",
          doLabelMouse: "Right-drag sideways on the field.",
          focus: "field",
          art: "rotate",
          done: { kind: "event", event: "camera-rotate" },
        },
        {
          id: "zoom",
          body: "Zoom: pinch two fingers apart to close in, draw them together to pull back.",
          doLabel: "Pinch apart — then together — on the field.",
          bodyMouse: "Zoom: roll the mouse wheel — forward closes in, back pulls out.",
          doLabelMouse: "Roll the wheel over the field.",
          focus: "field",
          art: "zoom",
          done: { kind: "event", event: "camera-zoom" },
        },
        {
          id: "move",
          body: "Move: one finger drags the field itself — put the fight where you want it.",
          doLabel: "Drag one finger across the field.",
          bodyMouse: "Move: drag with the LEFT mouse button — the field moves under your hand.",
          doLabelMouse: "Left-drag across the field.",
          focus: "field",
          art: "move",
          done: { kind: "event", event: "camera-move" },
        },
      ],
    },
    {
      id: "tap-move",
      title: "Tap and move",
      purpose:
        "Orders in a live battle are not menus. You touch the squad, you touch the ground, it moves. If you learn one gesture in this game, learn this one.",
      steps: [
        {
          id: "the-gesture",
          body: "Nothing has moved yet. Your squads are still standing at their muster because the first order in this battle is yours to give — that is what MANUAL command means, and this battle starts in it. Until you give it, nobody fires either: the first shot of this battle is yours. Tap a squad to select it. Then tap the ground where you want it. The order is judged the instant you give it — accepted, it moves; refused, the game tells you why, out loud, in the orders log. No silent failures, ever.",
          chunks: ["Nothing has moved yet. Your squads are still standing at their muster because the first order in this battle is yours to give — that is what MANUAL command means,", "and this battle starts in it. Until you give it, nobody fires either: the first shot of this battle is yours. Tap a squad to select it.", "Then tap the ground where you want it.", "The order is judged the instant you give it — accepted, it moves; refused, the game tells you why, out loud, in the orders log. No silent failures, ever."],
          done: { kind: "read" },
        },
        {
          id: "demo-move",
          body: "Watch once: I select MAIN and tap the ground ahead of it. The judge reads my order exactly like a commander's — you'll see its receipt in the log, filed as a demonstration. It does not wake this battle. The first order that wakes it will be YOURS.",
          chunks: ["Watch once: I select MAIN and tap the ground ahead of it.", "The judge reads my order exactly like a commander's — you'll see its receipt in the log, filed as a demonstration. It does not wake this battle.", "The first order that wakes it will be YOURS."],
          focus: "field",
          done: { kind: "demo", demo: "move" },
        },
        {
          id: "move-main",
          body: "Now yours — and yours counts: this is the order that wakes the battle. Send MAIN forward again, toward the enemy line but not into its teeth.",
          doLabel: "Tap MAIN, then tap the ground ahead of it.",
          focus: "field",
          done: { kind: "event", event: "order", orderKind: "move", vector: "MAIN" },
        },
      ],
    },
    {
      id: "entries",
      title: "Pull your troops in when YOU want",
      purpose:
        "This is the commander's first right: your staged troops enter when you say, where you say — not on a timer you can't see. Each squad has a door. Learn the doors.",
      steps: [
        {
          id: "the-doors",
          body: "Two of your squads are still embarked — and embarked they stay until you call them. Neither has a timer ticking toward the field. The RESERVE hot-drops — an on-call squad falls straight onto the spot you tap. The REAR comes in behind the enemy's lines in a combat drop — the deep knife — when its escort makes it legal. A staged squad with an accepted order enters NOW; a staged squad without one waits forever, patient as stone.",
          chunks: ["Two of your squads are still embarked — and embarked they stay until you call them. Neither has a timer ticking toward the field.", "The RESERVE hot-drops — an on-call squad falls straight onto the spot you tap.", "The REAR comes in behind the enemy's lines in a combat drop — the deep knife — when its escort makes it legal.", "A staged squad with an accepted order enters NOW; a staged squad without one waits forever, patient as stone."],
          done: { kind: "read" },
        },
        {
          id: "swing-a-flank",
          body: "Your flanks are already on the field — now use them like claws. Order one wide, around the side of the enemy line, not through it. Position is the first weapon: a squad the enemy must turn to face is a squad that's already winning.",
          chunks: ["Your flanks are already on the field — now use them like claws. Order one wide, around the side of the enemy line, not through it.", "Position is the first weapon: a squad the enemy must turn to face is a squad that's already winning."],
          doLabel: "Tap FLANK LEFT or FLANK RIGHT, then tap ground out wide, beside the enemy.",
          done: { kind: "event", event: "order", orderKind: "move", vector: ["FLANK_LEFT", "FLANK_RIGHT"] },
        },
        {
          id: "hot-drop",
          body: "Your RESERVE is on call — marked 🪂, still embarked, exactly where you left it. It doesn't march in. It falls, on your tap, where the fight needs it most.",
          doLabel: "Tap the RESERVE squad (🪂), then tap the spot on the field where you want it to land.",
          done: { kind: "event", event: "order", orderKind: "hotdrop" },
        },
        {
          id: "rear-drop",
          body: "The rear drop is the deep play: your REAR squad combat-drops behind the enemy line and opens a second front in their back. Siege never flanks and a rear entry wants its escort — if the judge refuses, it will say why, and the refusal is a lesson, not a wall.",
          chunks: ["The rear drop is the deep play: your REAR squad combat-drops behind the enemy line and opens a second front in their back.", "Siege never flanks and a rear entry wants its escort — if the judge refuses, it will say why, and the refusal is a lesson, not a wall."],
          doLabel: "Order your REAR squad to drop behind the enemy line.",
          done: { kind: "event", event: "order", orderKind: "jumpdrop" },
        },
      ],
    },
    {
      id: "cover",
      title: "Cover — nobody fights naked",
      purpose:
        "A squad out in the open dies honest and fast. Cover ties one squad to another: the covered squad repositions on its cover's shoulder and fights from its lee. It is how a thin line holds.",
      steps: [
        {
          id: "how-cover-works",
          body: "In the quick pick — the command card that opens when you select a squad — the Cover verb asks one question: who covers whom? Pick the squad that needs shelter, tap Cover…, then pick the squad that shelters it. A siege squad holds its ground and can't be a roamer; a squad still in staging can't cover anyone yet — the picker tells you, with the reason, instead of hiding them.",
          chunks: ["In the quick pick — the command card that opens when you select a squad — the Cover verb asks one question: who covers whom?", "Pick the squad that needs shelter, tap Cover…, then pick the squad that shelters it.", "A siege squad holds its ground and can't be a roamer; a squad still in staging can't cover anyone yet — the picker tells you, with the reason,", "instead of hiding them."],
          done: { kind: "read" },
        },
        {
          id: "give-cover",
          body: "Give somebody cover. Your flankers thank you in advance.",
          doLabel: "Select a squad, tap Cover… in its quick pick, then choose who shelters it.",
          done: { kind: "event", event: "cover" },
        },
      ],
    },
    {
      id: "targeting",
      title: "Pick them apart",
      purpose:
        "Armies aren't beaten in bulk; they're beaten in pieces. The Enemy Forces list names every enemy troop — each Warden, each Bulwark — and a tap makes that one troop your whole army's focus.",
      steps: [
        {
          id: "the-list",
          body: "Once your scout has seen the enemy, Enemy Forces lists them one by one: class, health, how far they stand from your nearest squad. Tap a row and that troop wears the amber crosshair — your engaged squads pour their fire into it, inside their normal reach. No magic range, just aimed hate. Tap it again to let go.",
          chunks: ["Once your scout has seen the enemy, Enemy Forces lists them one by one: class, health, how far they stand from your nearest squad.", "Tap a row and that troop wears the amber crosshair — your engaged squads pour their fire into it, inside their normal reach. No magic range, just aimed hate.", "Tap it again to let go."],
          done: { kind: "read" },
        },
        {
          id: "demo-forces",
          body: "Watch me open Enemy Forces — every enemy troop your scout has seen, named one by one. I'll close it again; opening it yourself is your next move.",
          focus: "enemy-tab",
          done: { kind: "demo", demo: "enemy-forces" },
        },
        {
          id: "focus-one",
          body: "Focus one of them. Pick something with teeth — a gun that's been hurting you — and watch it melt.",
          doLabel: "Open Enemy Forces and tap one enemy troop's row to focus it.",
          focus: "enemy-tab",
          done: { kind: "event", event: "focus" },
        },
        {
          id: "the-hero-trap",
          body: "One warning, commander to commander: the enemy's leader stands pinned at the top of that list, crowned 👑, and every instinct says kill him first. DON'T. A hero's health is an ocean — while your whole army pours itself into him, his field shoots yours to pieces for free. Pick the teeth out first. The crown can wait its turn.",
          chunks: ["One warning, commander to commander: the enemy's leader stands pinned at the top of that list, crowned 👑, and every instinct says kill him first. DON'T.", "A hero's health is an ocean — while your whole army pours itself into him, his field shoots yours to pieces for free. Pick the teeth out first.", "The crown can wait its turn."],
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "modes",
      title: "AUTO and MANUAL — and walking away",
      purpose:
        "Two ways to command. MANUAL is the helm: your orders, your timing. AUTO is the fallback: the plan fights on without you. This battle STARTED in manual — that's why the field stood still until you touched it. The mode is always on the battle's face — you should never have to guess which one is driving.",
      steps: [
        {
          id: "two-modes",
          body: "You started in MANUAL: nothing moves that you didn't order — no staged arrivals, no surprises. On AUTO, the plan drives itself and the guns free-fire — the battle can be left to conclude honestly and report to you. AUTO is a fine servant in a real war that won't wait. MANUAL is where battles are won.",
          chunks: ["You started in MANUAL: nothing moves that you didn't order — no staged arrivals, no surprises.", "On AUTO, the plan drives itself and the guns free-fire — the battle can be left to conclude honestly and report to you.", "AUTO is a fine servant in a real war that won't wait. MANUAL is where battles are won."],
          done: { kind: "read" },
        },
        {
          id: "try-auto",
          body: "Hand it over for a moment. Flip the switch to AUTO and the helm leaves your hands: every turret engages on its own, and in a live battle the whole plan fights on without you — fronts hold, reports come in, and you spend your attention where it's scarce. That's the fallback. Respect it. Don't live in it.",
          chunks: ["Hand it over for a moment.", "Flip the switch to AUTO and the helm leaves your hands: every turret engages on its own, and in a live battle the whole plan fights on without you —", "fronts hold, reports come in, and you spend your attention where it's scarce. That's the fallback. Respect it. Don't live in it."],
          doLabel: "Find the AUTO/MANUAL switch on the battle's controls and set AUTO.",
          done: { kind: "event", event: "mode", orderKind: "auto" },
        },
        {
          id: "take-the-helm",
          body: "Now take the helm back. Feel the difference — the fight is yours again, and nothing moves that you didn't order.",
          doLabel: "Set the AUTO/MANUAL switch back to MANUAL.",
          done: { kind: "event", event: "mode", orderKind: "manual" },
        },
        {
          id: "walk-away",
          body: "And the other half of the doctrine: you may LEAVE. Exit any battle, any time — it keeps fighting on AUTO, concludes, and reports. Nothing in this war says you fight one battle at a time. A won front slaughters on auto while you spend yourself on the front in doubt. Attention is the commander's scarcest resource; spend it like one.",
          chunks: ["And the other half of the doctrine: you may LEAVE. Exit any battle, any time — it keeps fighting on AUTO, concludes, and reports.", "Nothing in this war says you fight one battle at a time. A won front slaughters on auto while you spend yourself on the front in doubt.", "Attention is the commander's scarcest resource; spend it like one."],
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "commitment",
      title: "Blood, flinch, and falling back",
      purpose:
        "The laws that govern a squad once the shooting starts — the ones that decide whether your orders are obeyed, and the one that always is.",
      steps: [
        {
          id: "the-laws",
          body: "CASUALTIES MEAN COMMITMENT. A squad in the fight — bleeding, dealing — is committed: it holds, and wild re-tasking is refused, out loud, with the reason. Being shot at makes men FLINCH — fire pins a squad where it stands while the storm lasts. Both laws exist so a battle feels like a battle and not like chess.",
          chunks: ["CASUALTIES MEAN COMMITMENT. A squad in the fight — bleeding, dealing — is committed: it holds, and wild re-tasking is refused, out loud, with the reason.", "Being shot at makes men FLINCH — fire pins a squad where it stands while the storm lasts.", "Both laws exist so a battle feels like a battle and not like chess."],
          done: { kind: "read" },
        },
        {
          id: "the-way-out",
          body: "But hear the commander's guarantee: A SQUAD CAN ALWAYS FALL BACK. Commitment is never a coffin. Order any squad back toward your own lines and the order is heard — falling back is a maneuver, not a disgrace, and a commander who can't retreat doesn't have an army, he has a countdown.",
          chunks: ["But hear the commander's guarantee: A SQUAD CAN ALWAYS FALL BACK. Commitment is never a coffin.", "Order any squad back toward your own lines and the order is heard — falling back is a maneuver, not a disgrace,", "and a commander who can't retreat doesn't have an army, he has a countdown."],
          doLabel: "Order any squad to fall back — tap it, then tap ground toward your own edge.",
          done: { kind: "event", event: "order", orderKind: "move" },
        },
        {
          id: "no-silence",
          body: "If an order is ever refused — committed, illegal, out of reach — the orders log says so, in words, with the reason. A game that refuses silently is a game that's lying to you. This one argues back. That's respect.",
          chunks: ["If an order is ever refused — committed, illegal, out of reach — the orders log says so, in words, with the reason.", "A game that refuses silently is a game that's lying to you. This one argues back. That's respect."],
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "comms",
      title: "Comms — say it, and it happens",
      purpose:
        "Comms is this battle's radio: the window where you give orders in plain words — typed or spoken — and where the battle answers you. Every tap order in this game has a spoken twin, judged by the same doors. Learn the words and your voice moves troops. One standing order inside this lesson: before the battle act goes on, you will set up YOUR OWN voice — record a command in your own words and test it. That part can't be skipped past: it's how the game learns you. Leaving the lessons entirely always works; advancing waits for your voice.",
      steps: commsLessonSteps(),
    },
    {
      id: "free-rein",
      title: "The field is yours",
      purpose: "Everything after this is practice becoming instinct.",
      steps: [
        {
          id: "go",
          body: "Lessons over. This training battle is yours now — take as long as you like with it. There is no clock on this field and nobody will hurry you: finish the garrison however you like, or leave by the ✕ whenever you've had enough — in a real war it would fight on without you and send word. The Arena keeps a practice field warm for you any time, and these lessons live in Learn, in the War Room, whenever you want them again. Good hunting, Commander.",
          chunks: ["Lessons over. This training battle is yours now — take as long as you like with it.", "There is no clock on this field and nobody will hurry you: finish the garrison however you like, or leave by the ✕ whenever you've had enough —", "in a real war it would fight on without you and send word.", "The Arena keeps a practice field warm for you any time, and these lessons live in Learn, in the War Room, whenever you want them again. Good hunting, Commander."],
          done: { kind: "finish" },
        },
      ],
    },
  ],
};

export const BATTLE_MASTERY_ACT: TutAct = {
  id: "battle-mastery",
  title: "Act — Arena Mastery: The Whole Craft",
  purpose:
    "Act One put your hands on a fight. This act teaches the REST of the battle scene — the clock and its 45 seconds, the wide picture, fire discipline, the gunner's seat, siege craft, assigned targeting, the judge's hard laws, your reports and your windows, and how battles truly end — on the same forgiving training field, with every mechanic under your own tap. It assumes Act One and wastes no time repeating it.",
  level: "guided",
  lessons: [
    {
      id: "the-clock",
      title: "The clock — and your 45 seconds",
      purpose:
        "Every battle runs on one shared clock, and the clock is a teacher, not a tyrant: it tells you where you should be. The heart of it is a single window — 45 seconds between touchdown and first contact to get your shit straight.",
      steps: [
        {
          id: "the-arc",
          body: "The arc never changes: APPROACH, the scout's flyby at T+5, TOUCHDOWN at T+30, FIRST CONTACT at T+75, WEAPONS FREE at T+90 — then an ESCALATION every three battle-minutes until the timeline ends at T+750, where a raid that hasn't won has failed by running out of road, not by punishment. The clock rides in the Controls window and names the next event with its countdown. Descriptive, not prescriptive: it steers everybody in a direction; it never shoves.",
          chunks: ["The arc never changes: APPROACH, the scout's flyby at T+5, TOUCHDOWN at T+30, FIRST CONTACT at T+75, WEAPONS FREE at T+90 —", "then an ESCALATION every three battle-minutes until the timeline ends at T+750, where a raid that hasn't won has failed by running out of road, not by punishment.", "The clock rides in the Controls window and names the next event with its countdown. Descriptive, not prescriptive: it steers everybody in a direction; it never shoves."],
          done: { kind: "read" },
        },
        {
          id: "the-45",
          body: "Between touchdown (T+30) and first contact (T+75) you get 45 seconds — at SLOW pace, a minute and a half of your own wall-clock — to unload and set your positions before a shot can be fired at you. That window is the battle's first order of business: spread your lines with tap-and-move while the getting is free. Commanders who spend it watching the landing pay for the view in blood.",
          chunks: ["Between touchdown (T+30) and first contact (T+75) you get 45 seconds — at SLOW pace, a minute and a half of your own wall-clock —", "to unload and set your positions before a shot can be fired at you.", "That window is the battle's first order of business: spread your lines with tap-and-move while the getting is free.", "Commanders who spend it watching the landing pay for the view in blood."],
          done: { kind: "read" },
        },
        {
          id: "the-scout",
          body: "At T+5 your scout makes its flyby, and intel is the prize. Until it comes home, the Enemy Forces window stays shut — the game will not let you aim at an enemy you haven't seen. When the scout lands, the enemy's composition opens up squad by squad, and the deep targeting craft — Act One's focus, and this act's assignments — unlocks. Patience first. Then aimed hate.",
          chunks: ["At T+5 your scout makes its flyby, and intel is the prize.", "Until it comes home, the Enemy Forces window stays shut — the game will not let you aim at an enemy you haven't seen.", "When the scout lands, the enemy's composition opens up squad by squad, and the deep targeting craft — Act One's focus, and this act's assignments — unlocks. Patience first.", "Then aimed hate."],
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "the-wide-picture",
      title: "The wide picture — read the whole line",
      purpose:
        "Big battles aren't won from inside one squad's fight. They're won by the commander who can see the WHOLE line — both sides' strength at a glance — and put his troops where the line is thin. This lesson puts your eyes at that height.",
      steps: [
        {
          id: "read-the-line",
          body: "Your field gives you heights: the TACTICAL map from above, the GROUND view down in the dirt with the advance, and the command ship's own forward eyes. Commanding happens from the wide one: drag to pan across the line, read where their strength bunches and where it thins, reinforce your weak spot and bust through theirs. The little radar's ⤢ opens the same instinct pocket-sized — the whole field, both armies, one glance — and the big radar takes orders too: with a squad selected, a tap on it is a destination.",
          chunks: ["Your field gives you heights: the TACTICAL map from above, the GROUND view down in the dirt with the advance, and the command ship's own forward eyes.", "Commanding happens from the wide one: drag to pan across the line, read where their strength bunches and where it thins, reinforce your weak spot and bust through theirs.", "The little radar's ⤢ opens the same instinct pocket-sized — the whole field, both armies, one glance — and the big radar takes orders too: with a squad selected,", "a tap on it is a destination."],
          done: { kind: "read" },
        },
        {
          id: "change-height",
          body: "Change your height. Zoom in on one squad's fight until you can count its guns — then pull back out until the whole line fits your eyes again.",
          doLabel: "Zoom the field — the + / − buttons in Controls (Camera), a pinch, or the mouse wheel.",
          done: { kind: "event", event: "zoom" },
        },
        {
          id: "change-eyes",
          body: "Now change your eyes. Drop to the ground view and feel how different the same battle reads from the dirt — then come back up to where commanders live.",
          doLabel: "In Controls → Camera, flip the Tactical / Ground toggle.",
          done: { kind: "event", event: "camera" },
        },
      ],
    },
    {
      id: "fire-discipline",
      title: "Fire discipline — five ways to hold a trigger",
      purpose:
        "A squad's guns are a voice, and the commander conducts them. Fire discipline is how you tell one squad to roar, another to whisper, and a third to keep its silence until the perfect second — without moving a single boot.",
      steps: [
        {
          id: "five-voices",
          body: "Every squad carries one of five disciplines, set in its quick pick: STOP FIRE (⛔ all weapons silent, immediately), HOLD FIRE (🔇 silent until ordered otherwise), CEASE FIRE (✋ a standing silence), WEAPONS FREE (🔥 engage any target in range — the default), and BOMBARD (💥 maximum fire, everything, now). Beside them sit the stances: a squad's weapons can be held outright, and HOLD POSITION (⚓) plants the squad where it stands — it fires only when the enemy walks inside its longest weapon's reach. Silence is a weapon: a held squad doesn't announce itself, doesn't waste itself, and doesn't light the field up for the enemy's guns. One more rhythm to know: an order takes three battle-seconds to become movement — the squad acknowledges, plots, then steps off. Command a breath ahead of the moment.",
          chunks: ["Every squad carries one of five disciplines, set in its quick pick: STOP FIRE (⛔ all weapons silent, immediately), HOLD FIRE (🔇 silent until ordered otherwise),", "CEASE FIRE (✋ a standing silence), WEAPONS FREE (🔥 engage any target in range — the default), and BOMBARD (💥 maximum fire, everything, now).", "Beside them sit the stances: a squad's weapons can be held outright, and HOLD POSITION (⚓) plants the squad where it stands —", "it fires only when the enemy walks inside its longest weapon's reach.", "Silence is a weapon: a held squad doesn't announce itself, doesn't waste itself, and doesn't light the field up for the enemy's guns.", "One more rhythm to know: an order takes three battle-seconds to become movement — the squad acknowledges, plots, then steps off. Command a breath ahead of the moment."],
          done: { kind: "read" },
        },
        {
          id: "change-a-voice",
          body: "Change one squad's voice. Give it a discipline that isn't Weapons Free — feel how the order changes what that squad IS — then set it back when you're ready.",
          doLabel: "Select a squad, and in its quick pick (Fire control) tap any discipline, e.g. Hold Fire.",
          done: { kind: "event", event: "firemode" },
        },
        {
          id: "plant-one",
          body: "Now plant one. A squad on Hold position becomes a trap with a trigger: rooted, silent, and patient — it only speaks when the enemy is close enough to hear it personally.",
          chunks: ["Now plant one.", "A squad on Hold position becomes a trap with a trigger: rooted, silent, and patient — it only speaks when the enemy is close enough to hear it personally."],
          doLabel: "In the same quick pick, tap ⚓ Hold position (tap it again later to release).",
          done: { kind: "event", event: "stance" },
        },
      ],
    },
    {
      id: "the-gunner",
      title: "Hands on the gun — the turret is yours",
      purpose:
        "Your turrets are not scenery. Each one can be held silent, left to free-fire on its own judgment, or TAKEN — your hands on the gun, your eyes down its sight. Part of what the arena proves is whether a commander still knows the battle's weight from behind a trigger.",
      steps: [
        {
          id: "three-modes",
          body: "Every turret lives in one of three modes: HELD (⏸ silent), AUTO (▶ free-fires at the nearest enemy in range), and GUNNER (🎯 you ARE the turret — the gunner cam, and a tap on an enemy on the map is your shot). The toggles live in the Controls window, in Turrets and Gunner cam — one desk, no hunting. One consequence to know before you sit down: taking a gun takes the helm — the battle goes MANUAL the moment your hands close on a turret. And on AUTO command, every turret free-fires no matter what the modes say; the modes rule the guns while YOU drive.",
          chunks: ["Every turret lives in one of three modes: HELD (⏸ silent), AUTO (▶ free-fires at the nearest enemy in range), and GUNNER (🎯 you ARE the turret —", "the gunner cam, and a tap on an enemy on the map is your shot).", "The toggles live in the Controls window, in Turrets and Gunner cam — one desk, no hunting.", "One consequence to know before you sit down: taking a gun takes the helm — the battle goes MANUAL the moment your hands close on a turret.", "And on AUTO command, every turret free-fires no matter what the modes say; the modes rule the guns while YOU drive."],
          done: { kind: "read" },
        },
        {
          id: "take-a-gun",
          body: "Take a gun. Sit in it a moment — the camera is yours, the next enemy you tap is your shot. Close it when you've felt it, and the gun goes back to its own judgment.",
          chunks: ["Take a gun. Sit in it a moment — the camera is yours, the next enemy you tap is your shot.", "Close it when you've felt it, and the gun goes back to its own judgment."],
          doLabel: "In Controls → Turrets or Gunner cam, tap 'Open turret' on any gun.",
          done: { kind: "event", event: "turret" },
        },
      ],
    },
    {
      id: "siege-craft",
      title: "Siege craft — aim the thunder, leash the thunder",
      purpose:
        "Siege guns are the loudest argument on the field and the clumsiest: they hold their ground, they walk their fire where you point them, and left careless they will happily shell your own Reavers. This lesson is the pointing — and the leash.",
      steps: [
        {
          id: "the-targeter",
          body: "Your REAR squad's thunders don't chase targets; they WALK their fire to an aim point. Arm the siege aim in the REAR squad's quick pick (✥ Siege aim), tap the map, and the targeter drops — the guns walk their shells onto it, shot over shot, and you can drag it to walk the fire onward. With no targeter placed, the thunders fall back to the nearest enemy like everyone else. And because siege is rooted by nature, a thunder squad HOLDS POSITION by default — which is why Act One's rear-drop lesson mattered: where that drop lands is where your guns will live.",
          chunks: ["Your REAR squad's thunders don't chase targets; they WALK their fire to an aim point.", "Arm the siege aim in the REAR squad's quick pick (✥ Siege aim), tap the map, and the targeter drops — the guns walk their shells onto it,", "shot over shot, and you can drag it to walk the fire onward. With no targeter placed, the thunders fall back to the nearest enemy like everyone else.", "And because siege is rooted by nature, a thunder squad HOLDS POSITION by default — which is why Act One's rear-drop lesson mattered:", "where that drop lands is where your guns will live."],
          done: { kind: "read" },
        },
        {
          id: "aim-them",
          body: "Aim them. Put the targeter somewhere the enemy has to walk through, and watch the barrage walk to it.",
          doLabel: "Select the REAR squad → ✥ Siege aim in its quick pick → tap the map to drop the targeter.",
          done: { kind: "event", event: "siege-aim" },
        },
        {
          id: "the-leash",
          body: "The leash is in Controls → Siege: one master switch that silences EVERY thunder instantly. Its moment is written in friendly blood in older wars — your Reavers break their line and pour into the beaten zone, and your own guns are still firing the old aim point. When your people enter the beaten zone, leash the thunder. When the ground is the enemy's again, loose it.",
          chunks: ["The leash is in Controls → Siege: one master switch that silences EVERY thunder instantly.", "Its moment is written in friendly blood in older wars — your Reavers break their line and pour into the beaten zone,", "and your own guns are still firing the old aim point. When your people enter the beaten zone, leash the thunder. When the ground is the enemy's again, loose it."],
          done: { kind: "read" },
        },
        {
          id: "work-the-leash",
          body: "Work the leash once, now, while it's free — so your hands know where it lives on the day it's urgent.",
          doLabel: "In Controls → Siege, tap the master switch off — then tap it back on.",
          done: { kind: "event", event: "siege-hold" },
        },
      ],
    },
    {
      id: "aimed-hate",
      title: "Aimed hate, assigned — and the trap, proven",
      purpose:
        "Act One taught you to focus one troop. Mastery is the other half: ASSIGNING the killing — naming which of your squads takes which of theirs — and proving, with your own tap, that the hero trap is a habit in your hands and not just a paragraph you read.",
      steps: [
        {
          id: "two-kinds-of-aiming",
          body: "FOCUS is a crosshair the whole army shares: your engaged squads pour their fire into the one troop you tapped. ASSIGNMENT is a work order: open Enemy Forces, tap an enemy squad, and pick which of YOUR squads take it — they wear the 🎯 bullseye, they pressure that target, and a target can draw several squads while one squad pressures several targets. Focus is a moment; assignment is a plan. Wars are won with plans that have moments inside them.",
          chunks: ["FOCUS is a crosshair the whole army shares: your engaged squads pour their fire into the one troop you tapped.", "ASSIGNMENT is a work order: open Enemy Forces, tap an enemy squad, and pick which of YOUR squads take it — they wear the 🎯 bullseye, they pressure that target,", "and a target can draw several squads while one squad pressures several targets. Focus is a moment; assignment is a plan.", "Wars are won with plans that have moments inside them."],
          done: { kind: "read" },
        },
        {
          id: "assign-a-killing",
          body: "Assign a killing. Pick their squad with the teeth — their siege battery, say — and hand it to the squad of yours built to eat it.",
          doLabel: "Open 🎯 Enemy Forces → tap an enemy squad → tap one of your squads to assign it.",
          done: { kind: "event", event: "target-link" },
        },
        {
          id: "the-trap-restated",
          body: "And the trap, one more time, because it ends more commands than any gun: in a real war, the enemy's leader stands pinned at the TOP of the itemized list, crowned 👑 — the first thing your eyes find, and that's the trap working. A hero's health is an ocean; every gun poured into him is a gun not killing the troops who are killing yours. This training garrison fields no crowned hero, so the proof here is the habit itself, built while it's cheap:",
          chunks: ["And the trap, one more time, because it ends more commands than any gun: in a real war, the enemy's leader stands pinned at the TOP of the itemized list,", "crowned 👑 — the first thing your eyes find, and that's the trap working.", "A hero's health is an ocean; every gun poured into him is a gun not killing the troops who are killing yours.", "This training garrison fields no crowned hero, so the proof here is the habit itself, built while it's cheap:"],
          done: { kind: "read" },
        },
        {
          id: "eyes-past-the-crown",
          body: "Focus one of the teeth. Any troop on the list — a gun, a wall, a screen. Eyes past where the crown would sit, onto the things actually hurting you.",
          doLabel: "In Enemy Forces, tap one enemy troop's row to focus it.",
          done: { kind: "event", event: "focus", leader: false },
        },
      ],
    },
    {
      id: "legality",
      title: "The judge's law — what the field forbids",
      purpose:
        "Some orders are not hard — they are ILLEGAL, and the judge refuses them out loud, with the reason, every single time. Knowing the three hard laws by feel instead of by reading is part of what separates a commander from a spectator.",
      steps: [
        {
          id: "three-laws",
          body: "ONE: siege never sweeps — a thunder squad cannot be ordered into flank work, ever; it is too heavy to be a claw. TWO: rear entry is jump-ship only — no ground move, however sneaky, ends behind the enemy's line; the combat drop is the only door, and it demands its escort: at least a fifth of the dropping force's weight in Wardens. THREE: commitment binds — a squad that has traded fire cannot be re-tasked forward; relief, or the always-open fallback, answers instead. Troops are also walls: a living line physically blocks movement, and only Reavers can breach one — once it's broken.",
          chunks: ["ONE: siege never sweeps — a thunder squad cannot be ordered into flank work, ever; it is too heavy to be a claw.", "TWO: rear entry is jump-ship only — no ground move, however sneaky, ends behind the enemy's line; the combat drop is the only door, and it demands its escort:", "at least a fifth of the dropping force's weight in Wardens.", "THREE: commitment binds — a squad that has traded fire cannot be re-tasked forward; relief, or the always-open fallback, answers instead.", "Troops are also walls: a living line physically blocks movement, and only Reavers can breach one — once it's broken."],
          done: { kind: "read" },
        },
        {
          id: "break-a-law",
          body: "Now break a law, safely. The judge will stop you — read his reason in the Orders log when he does. He always gives one.",
          doLabel: "Select MAIN (or a flank) and tap the ground BEHIND the enemy line — deep, past their troops.",
          done: { kind: "event", event: "order-rejected" },
        },
        {
          id: "refusal-is-information",
          body: "That refusal is the lesson's gift: the judge never says 'no' without naming what WOULD be legal — 'call a jump drop' is an order waiting to be given properly. Hear the refusals here, in practice, and you'll never waste a real battle's seconds learning them at full price. The laws aren't walls around your war. They're the shape of it.",
          chunks: ["That refusal is the lesson's gift: the judge never says 'no' without naming what WOULD be legal — 'call a jump drop' is an order waiting to be given properly.", "Hear the refusals here, in practice, and you'll never waste a real battle's seconds learning them at full price. The laws aren't walls around your war.", "They're the shape of it."],
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "reports-and-windows",
      title: "Reports and windows — your command deck",
      purpose:
        "A battle talks to you constantly, in two voices: the field reports that arrive as bubbles, and the windows that are your desk. This lesson teaches you to hear the first and own the second.",
      steps: [
        {
          id: "the-reports",
          body: "Field reports are persistent conversation bubbles: a source tag naming who's speaking, the message, and they STAY until you tap them — the tap is the confirmed read, and the report folds away into the log. Critical alerts pulse amber; nothing critical ever scrolls silently past and pretends you saw it. An unread count rides the stack, so one glance tells you what's waiting. Your adjutant's warnings, your squads' calls, the scout's word — it all arrives this way, and none of it is decoration.",
          chunks: ["Field reports are persistent conversation bubbles: a source tag naming who's speaking, the message, and they STAY until you tap them — the tap is the confirmed read,", "and the report folds away into the log. Critical alerts pulse amber; nothing critical ever scrolls silently past and pretends you saw it.", "An unread count rides the stack, so one glance tells you what's waiting.", "Your adjutant's warnings, your squads' calls, the scout's word — it all arrives this way, and none of it is decoration."],
          done: { kind: "read" },
        },
        {
          id: "confirm-one",
          body: "Confirm one. Reports only count as read when your hand says so — that's what makes the stack honest.",
          doLabel: "Tap a field-report bubble at the top of the field to confirm it read.",
          done: { kind: "event", event: "comms" },
        },
        {
          id: "the-windows",
          body: "The windows — Squads, Controls, Enemy Forces — are THIS battle's desk, and the pinning law is absolute: a battle's windows belong to that battle alone, keyed to it. Jump to another battle and you stand at ITS desk, never this one's leftovers; when a battle ends, its windows are dumped and only the result sheet stands. Drag them by the title bar, size them by the corner grip, fade them with ◐ and command straight through the glass — the coach marks showed your hands once, and they'll never nag you again.",
          chunks: ["The windows — Squads, Controls, Enemy Forces — are THIS battle's desk, and the pinning law is absolute: a battle's windows belong to that battle alone, keyed to it.", "Jump to another battle and you stand at ITS desk, never this one's leftovers; when a battle ends, its windows are dumped and only the result sheet stands.", "Drag them by the title bar, size them by the corner grip, fade them with ◐ and command straight through the glass — the coach marks showed your hands once,", "and they'll never nag you again."],
          done: { kind: "read" },
        },
        {
          id: "demo-controls",
          body: "Watch my hand once more: the ⚙ Battle controls window, opened from its rail tab — where the clock, the speed, the turrets and the leash live. Then you summon it yourself.",
          chunks: ["Watch my hand once more: the ⚙ Battle controls window, opened from its rail tab — where the clock, the speed, the turrets and the leash live.", "Then you summon it yourself."],
          focus: "controls-tab",
          done: { kind: "demo", demo: "controls" },
        },
        {
          id: "summon-your-desk",
          body: "Summon your desk from the field itself. This glass is where the clock, the speed, the turrets and the leash all live — a commander should be able to call it up without thinking.",
          chunks: ["Summon your desk from the field itself.", "This glass is where the clock, the speed, the turrets and the leash all live — a commander should be able to call it up without thinking."],
          doLabel: "Tap ⚙ Controls on the field's launcher strip (right edge). If it's already open, close it with its × and open it again.",
          focus: "controls-tab",
          done: { kind: "event", event: "window", orderKind: "battle-controls" },
        },
      ],
    },
    {
      id: "how-battles-end",
      title: "How battles end — thresholds, not annihilation",
      purpose:
        "New commanders fight to the last man because nobody told them battles don't end that way. They end at THRESHOLDS — a line of loss a force cannot cross and still be a force — and a wise commander fights the threshold, not the headcount.",
      steps: [
        {
          id: "the-break",
          body: "On this field, a force BREAKS when it has lost 65 of every 100 it brought — and the battle ends that moment, the victor holding the field. Nobody has to be annihilated: armies are beaten when they break, not when they vanish. The wider war judges the same way — outcomes are decided by thresholds REACHED in the fighting, never by the opening snapshot of who looked stronger on paper. A weaker force that breaks the enemy first WINS; a stronger one that bleeds past its own line loses. So watch the tallies with that in your head: you're not counting the dead, you're watching two lines race toward breaking.",
          chunks: ["On this field, a force BREAKS when it has lost 65 of every 100 it brought — and the battle ends that moment, the victor holding the field.", "Nobody has to be annihilated: armies are beaten when they break, not when they vanish.", "The wider war judges the same way — outcomes are decided by thresholds REACHED in the fighting, never by the opening snapshot of who looked stronger on paper.", "A weaker force that breaks the enemy first WINS; a stronger one that bleeds past its own line loses.", "So watch the tallies with that in your head: you're not counting the dead, you're watching two lines race toward breaking."],
          done: { kind: "read" },
        },
        {
          id: "the-other-ending",
          body: "The clock is the second ending: run out of timeline (T+750) and the raid fails where it stands. Between the break and the clock, every battle you will ever fight concludes — and what remains is the result sheet and the battle's record. Battles are recorded for a reason: the team that studies its film gets better; the team that argues from memory just gets older.",
          chunks: ["The clock is the second ending: run out of timeline (T+750) and the raid fails where it stands.", "Between the break and the clock, every battle you will ever fight concludes — and what remains is the result sheet and the battle's record.", "Battles are recorded for a reason: the team that studies its film gets better; the team that argues from memory just gets older."],
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "the-helm-is-yours",
      title: "Many hands, one war — the helm is yours",
      purpose:
        "The last lesson of the craft is not a control. It's the doctrine the controls serve: this war is bigger than one pair of eyes, and the engine was built so no commander ever has to pretend otherwise.",
      steps: [
        {
          id: "many-hands",
          body: "In a crewed raid, five hands can drive: the leader CAN drive all five vectors — and any driver may take their OWN vector and self-drive it, their hands answering for their bus alone. In this school you have been every driver at once, which is the entire point of the training field: you learned each job by doing it. Out there, trust your people with their vectors the way this field trusted you with all of them.",
          chunks: ["In a crewed raid, five hands can drive: the leader CAN drive all five vectors — and any driver may take their OWN vector and self-drive it,", "their hands answering for their bus alone.", "In this school you have been every driver at once, which is the entire point of the training field: you learned each job by doing it.", "Out there, trust your people with their vectors the way this field trusted you with all of them."],
          done: { kind: "read" },
        },
        {
          id: "attention",
          body: "And the doctrine Act One promised, now with the whole craft under it: battles are not one at a time. EXIT ANYTIME is a law of this engine — leave any battle and it fights on under AUTO, concludes honestly, and reports to you. You now know everything AUTO does in your absence, because you have done all of it by hand. Spend your attention where the front is in doubt; let the won fronts slaughter on without you.",
          chunks: ["And the doctrine Act One promised, now with the whole craft under it: battles are not one at a time.", "EXIT ANYTIME is a law of this engine — leave any battle and it fights on under AUTO, concludes honestly, and reports to you.", "You now know everything AUTO does in your absence, because you have done all of it by hand.", "Spend your attention where the front is in doubt; let the won fronts slaughter on without you."],
          done: { kind: "read" },
        },
        {
          id: "hand-it-back",
          body: "Prove it the calm way: hand this battle back to the plan, and watch the machine you programmed drive itself.",
          doLabel: "In Controls → Command, flip the helm back to AUTO.",
          done: { kind: "event", event: "mode", orderKind: "auto" },
        },
        {
          id: "graduation",
          body: "That's the whole craft, Commander: the clock, the wide picture, discipline, the gun, the thunder, aimed hate, the law, the reports, the thresholds — and the helm, which is yours to take and yours to set down. The Arena ladder is warm and the practice field is bloodless; stakes are there when you and an opponent both agree they're there. These lessons live in Learn whenever you want them again. Good hunting.",
          chunks: ["That's the whole craft, Commander: the clock, the wide picture, discipline, the gun, the thunder, aimed hate, the law, the reports, the thresholds — and the helm,", "which is yours to take and yours to set down.", "The Arena ladder is warm and the practice field is bloodless; stakes are there when you and an opponent both agree they're there.", "These lessons live in Learn whenever you want them again. Good hunting."],
          done: { kind: "finish" },
        },
      ],
    },
  ],
};

export const FOUNDING_ACT: TutAct = {
  id: "founding",
  title: "Act — Founding Your Legend",
  purpose:
    "Before the war, a choice that shapes all of it: who your people ARE (your race — its gifts and its price, written into every number the game rolls for you) and WHERE they stand (your world — one of six living planets, each held by one race). This act explains both choices before you make them, because the game won't rush you and neither will we.",
  level: "guided",
  lessons: [
    {
      id: "your-legend",
      title: "What a founding is",
      purpose: "You are not picking an avatar. You are founding a colony — a people, a home, a name the chronicle will carry.",
      steps: [
        {
          id: "colony",
          body: "A colony is your foothold: it gathers, builds, studies, and fields the armies the rest of the game spends. It lives on in real time while you're away. Found it once, under one name, on one world — you can found more colonies later, on other worlds, under other races, from the Games button.",
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "choose-race",
      title: "Choosing a race — the stats are trades",
      purpose: "A race is a bargain, not a power ranking: every gift on the card is paid for by a weakness on the same card. The stats exist so you can choose the bargain that fits how YOU play.",
      steps: [
        {
          id: "read-the-card",
          body: "Each race card shows its living modifiers as plain rows — research speed, corruption draw, economy, war, stealth — the same numbers the engine actually applies, nothing hidden. The Grays study faster than anyone and pay for it by drawing the Chorus's eye. The Draconians hit hardest and learn slowest. Nobody is best; everybody is sharp somewhere and soft somewhere else. Choose the soft spot you can live with.",
          done: { kind: "read" },
        },
        {
          id: "the-seventh",
          body: "One card has no stats: the Unbound. They are not chosen — they are EARNED, later, by a road this tutorial will point at when you've grown into it. No money buys that card. Remember that anyone flashing it in front of you climbed for it.",
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "choose-world",
      title: "Choosing a world — the portal and reverb",
      purpose: "Six races, six worlds, one war. The portal is the door between them, and reverb is how the game keeps that war fair.",
      steps: [
        {
          id: "the-portal",
          body: "The portal page watches every world: up or down, how many players, and one honest word — ACCEPTING or NOT ACCEPTING. That word is the balance mechanism: a world swelling too strong closes its gates to new founders, so no single planet runs away with the war. If your heart's set on a closed world, its neighbors are open, and gates reopen as the war breathes.",
          done: { kind: "read" },
        },
        {
          id: "reverb",
          body: "REVERB is weight. Every force — a loadout, a garrison, a world — hums with a reverb score: how much war it can bring. Sites and enemies carry a RECOMMENDED reverb beside their strength. Compare before you commit: far under, you're the meal; near it, a fair fight; far over, you're the storm. You'll meet reverb again at every launch for the rest of the game — it's the game's way of never lying to you about a fight.",
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "found",
      title: "Found it",
      purpose: "The doing of it is one button. The meaning of it is everything after.",
      steps: [
        {
          id: "press-found",
          body: "Name your colony — the name the chronicle keeps — pick your race with your eyes open, and press Found. This card will wait right here while you do it.",
          doLabel: "Choose your race and name below, then press Found.",
          done: { kind: "event", event: "colony" },
        },
      ],
    },
  ],
};

export const CRADLE_ACT: TutAct = {
  id: "cradle",
  title: "Act — The Cradle, Your Home",
  purpose:
    "The Cradle is not a menu. It is your home — a place you stand in, wearing your race's skin, full-screen. This act teaches the one rule that organizes the whole game: you live in places, and business waits behind doors you choose to open.",
  level: "guided",
  lessons: [
    {
      id: "a-place",
      title: "Home is a place, not a page",
      purpose: "Everything in this game is somewhere. The Cradle is where YOU are.",
      steps: [
        {
          id: "stand-there",
          body: "When you land, you land HERE — your homeland vista, your race's sky. No spreadsheets fall on you. The colony's business — its halls, its stores, its people — waits behind the door, in the Colony Hall, for when YOU press to enter. A home you scroll through like a feed would not be a home.",
          doLabel: "Go stand in your Cradle — open the Cradle page.",
          done: { kind: "event", event: "tab", orderKind: "colony" },
        },
        {
          id: "the-door",
          body: "See the shape of it now: a scene first, business one deliberate step in. Every module in the game obeys the same shape — one module, one page, a scene you enter. If you're ever lost, you're never more than two doors from anywhere, and every page carries a search bar for the thing you can name but can't find.",
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "growing-home",
      title: "A home that grows — sub-colonies and husks",
      purpose: "One hearth is the start. The world is littered with the fallen — and the fallen can be raised.",
      steps: [
        {
          id: "husks",
          body: "Out on the world map you'll find husks: colonies that died or were abandoned, still standing, still holding ground. A living player can claim one and raise it as a SUB-COLONY — a second hearth under your first one's banner. That's how empires actually grow here: not by sprawl, but by resurrection.",
          done: { kind: "read" },
        },
      ],
    },
  ],
};

export const GLOBE_ACT: TutAct = {
  id: "globe",
  title: "Act — The Globe, Your Workstation",
  purpose:
    "The globe is where the war is actually run from. Not a map you look at — a workstation you work at: every site, every colony, every raid in progress, clickable, with the actions launched from the globe itself. This act teaches you to work it.",
  level: "guided",
  lessons: [
    {
      id: "the-workstation",
      title: "Spin her",
      purpose: "Your world, whole, in your hands — the fastest way to understand a war is to hold it.",
      steps: [
        {
          id: "open-world",
          body: "The World page opens on your planet, spinnable, wearing its true skin. Drag to turn her. Zoom to walk her. Everything pinned on her is real and current.",
          doLabel: "Open the World page and take hold of the globe.",
          done: { kind: "event", event: "tab", orderKind: "world" },
        },
        {
          id: "layers",
          body: "The legend is a set of lenses, each one a question: where are MY colonies? Theirs? The world's sites, the Chorus's holdings, my alliance's ground, raids falling right now, the husks of the dead, the memorials, the satellites' coverage. Toggle lenses until the planet answers the question you're actually asking. Layers off is also an answer — sometimes you just want to look at home.",
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "sites",
      title: "Sites — the doors to everything",
      purpose: "A site is an opportunity with an address: something out there that can be explored, raided, held, or feared.",
      steps: [
        {
          id: "click-a-site",
          body: "Tap a site and it opens properly: artwork, what holds it, its strength, the troops it would take, and its recommended REVERB — your pre-flight honesty check, the same reverb from the founding lesson. From that sheet you launch: raid it, explore it, move on it — the war runs from the globe outward, no page-hopping pilgrimages to find the button.",
          done: { kind: "read" },
        },
      ],
    },
  ],
};

export const MODULES_ACT: TutAct = {
  id: "modules",
  title: "Act — The Modules, One Page Each",
  purpose:
    "Your colony is a machine you pre-program and then drive. Each part of the machine has its own hall — its own page, its own scene. This act walks the halls in the order you'll use them, one door at a time.",
  level: "guided",
  lessons: [
    {
      id: "barracks",
      title: "The Barracks — your bodies",
      purpose: "Troops are the currency everything else is priced in. The Barracks is where they're mustered, trained, and counted.",
      steps: [
        {
          id: "open-barracks",
          body: "Every class of troop — the wall (Bulwarks), the teeth (Reavers), the eyes (Longeyes), the thunder (siege), the shields (Wardens) — musters here, in your race's skin. Training takes real time; a wise commander keeps the queue fed BEFORE the klaxon, not after.",
          doLabel: "Open the Barracks.",
          done: { kind: "event", event: "tab", orderKind: "troops" },
        },
      ],
    },
    {
      id: "armory",
      title: "The Armory and the Forge — your gear",
      purpose: "Bodies die; gear multiplies them. The Forge turns materials into the equipment that lets ordinary troops do extraordinary work.",
      steps: [
        {
          id: "open-armory",
          body: "Weapons and armor roll off the Forge here. Suits that let your people walk the deep radiation, diggers that let them extract from it — the deep game is gated by gear, not by levels. And when the Forge rolls something legendary, you'll know it in your ears before your eyes: the hall goes dead quiet, and the weapon floats out on its own power.",
          doLabel: "Open the Armory.",
          done: { kind: "event", event: "tab", orderKind: "armory" },
        },
      ],
    },
    {
      id: "formations",
      title: "Formations and Logistics — the playbook",
      purpose: "Victory is decided before the battle, in the planning. Formations are pre-built answers: troops, supplies, and a leader, staged and waiting for the moment.",
      steps: [
        {
          id: "open-formations",
          body: "A formation is a loadout with a job: RAID (go take), EXPLORATION (go far and come back rich), RESPONSE (the klaxon team, pre-formed, muster-timed, hero-led). Build them in peace and launching becomes one decision instead of forty. The Logistics Hall is your playbook — offense and defense plays, drawn up like a coach's chalkboard, that AUTO runs when nobody's driving. Program the machine. Then drive it.",
          doLabel: "Open Formations.",
          done: { kind: "event", event: "tab", orderKind: "formations" },
        },
      ],
    },
    {
      id: "alliance",
      title: "The Alliance Hall — your war band",
      purpose: "Nobody holds a world alone. The alliance is your band: shared ground, shared ships, shared wars.",
      steps: [
        {
          id: "open-alliance",
          body: "From the Hall you see your people's colonies on the horizon, run the alliance shipyard and trade hub, answer the comms dish, and step into the Arena together. Alliance doctrines — formations your whole band agrees to field — are how a hundred players fight like one army.",
          doLabel: "Open the Alliance Hall.",
          done: { kind: "event", event: "tab", orderKind: "alliance" },
        },
      ],
    },
    {
      id: "heroes",
      title: "The Heroes Hall — EARNED, never bought",
      purpose: "Heroes are the game's soul and its one unbuyable thing. This hall is a trophy room and a roster — it displays greatness; it never sells it.",
      steps: [
        {
          id: "open-heroes",
          body: "A hero leads a squad, rides your command ship as your adjutant, and levels on experience from REAL events — deeds done in the war, never purchased, never granted by a store. If one falls, the Fallen Hero road — rescue, recovery, the five-minute window — is its own hard lesson, taught when you're ready. Any game that would sell you a hero is selling you the one thing that was supposed to be proof. This one doesn't. Ever.",
          doLabel: "Open the Heroes Hall.",
          done: { kind: "event", event: "tab", orderKind: "heroes" },
        },
      ],
    },
    {
      id: "store",
      title: "Buying — in context, where you stand",
      purpose: "There is no generic store page in this game, deliberately: supplies are bought where they're needed, from the scene you're standing in.",
      steps: [
        {
          id: "the-crate",
          body: "Short on supplies mid-preparation? The crate in the scene is the shop — tap it, fill the gap, keep moving. The wizard's rule: what you want should be right there because YOU are right there where you're needing it. Two currencies to know: VOTIVES, bought with real money for comforts that never touch power's balance; and SCRIP — earned by what you do, never sold. If it can be bought with Scrip, it was earned by somebody's deeds first.",
          done: { kind: "read" },
        },
      ],
    },
  ],
};

/** THE LOADOUT RUN (owner, Nov 12 2026: "I hope my tutorial dude
 *  shows me how to do that, because I have no fucking clue how to do
 *  it"). The journey the crew-seats / container / extractor-pack build
 *  made possible, taught on the real controls: build the pack at the
 *  Armory bench, seat the ship's crew, load the container, take the
 *  Circuit road out, plant the machine at a deposit. The gated spine
 *  is the extractor's own — pack in inventory, crew saved (pilot AND
 *  engineer), rack loaded / unloaded / loaded again, ground stood on,
 *  extractor planted — each observed by the surface that judges it
 *  (TurretPackBench, VehicleFitWindowBody, SiteGroundPage) and folded
 *  through the tutorial bus. Turret loading and fielding are TAUGHT
 *  but not gated: a fresh founder may hold no turret pack at all
 *  (every kind is Defense-Systems-locked), and a gate there would
 *  strand the run on a research errand. The surfaces still fire the
 *  turret events for a future mastery lesson. Pack prices are never
 *  quoted in the speech — they are pencils; Vaskar points at the
 *  bench's ledger instead. */
export const LOADOUT_ACT: TutAct = {
  id: "loadout",
  title: "Act — The Loadout Run",
  purpose:
    "Everything a colony owns is either standing somewhere working, or it's cargo. This act teaches the road between the two: build a pack at the Armory, seat the ship's crew, load the container, take the road out to a site, and plant the machine where it earns. Every step is done on the real controls, at your pace.",
  level: "guided",
  lessons: [
    {
      id: "build-the-pack",
      title: "Build the pack",
      purpose:
        "A pack is a machine in a crate: built at the Armory, carried out on a rack, and fielded where it stands. The extractor — the machine that works a site's deposits — travels exactly this way.",
      steps: [
        {
          id: "why-packs",
          body: "Before a machine can work for you, Commander, it has to GET there. Nothing in this game teleports into place — not guns, not extractors, not anything. So machines travel as PACKS: built in your Armory, loaded onto a vehicle's rack, carried out by hand and wheel, and fielded where they stand. The extractor — the machine that works a site's deposits and fills your stores — travels as a pack. Today you build one, carry it out, and plant it.",
          chunks: [
            "Before a machine can work for you, Commander, it has to GET there. Nothing in this game teleports into place — not guns, not extractors, not anything.",
            "So machines travel as PACKS: built in your Armory, loaded onto a vehicle's rack, carried out by hand and wheel, and fielded where they stand.",
            "The extractor — the machine that works a site's deposits and fills your stores — travels as a pack. Today you build one, carry it out, and plant it.",
          ],
          done: { kind: "read" },
        },
        {
          id: "the-ledger",
          body: "Every card on the pack bench carries the ledger, spelled out: NEED — what it costs. HAVE — what your stores hold. LEFT — what remains after. A line that runs SHORT names what's missing.",
          chunks: [
            "Every card on the pack bench carries the ledger, spelled out: NEED — what it costs. HAVE — what your stores hold. LEFT — what remains after. A line that runs SHORT names what's missing.",
          ],
          done: { kind: "read" },
        },
        {
          id: "build-extractor",
          body: "The bench is in the Armory. Find the ⛏️ Extractor Pack card — the bench's one non-turret card — and read its ledger before you commit a single supply. Tap Build and the bench goes to work: packs take minutes, not seconds. This step completes when the pack stands in your packs — I'll wait right here. Already holding one? Then just open the bench and let me see it — the step knows a held pack when the bench does.",
          chunks: [
            "The bench is in the Armory. Find the ⛏️ Extractor Pack card — the bench's one non-turret card — and read its ledger before you commit a single supply.",
            "Tap Build and the bench goes to work: packs take minutes, not seconds. This step completes when the pack stands in your packs — I'll wait right here.",
            "Already holding one? Then just open the bench and let me see it — the step knows a held pack when the bench does.",
          ],
          focus: "pack-bench",
          doLabel: "Open the Armory and build one Extractor Pack at the pack bench — or open the bench if you already hold one.",
          done: { kind: "event", event: "pack", orderKind: "extractor" },
        },
        {
          id: "turret-packs-too",
          body: "See the other cards? Those are TURRET packs — guns that travel in crates and field where you plant them. Same bench, same ledger, same two build slots. They answer to Defense Systems research: the chaingun wants level 1, and a locked card says its level plainly. If yours are locked, the Lab is the road — later. This run needs only the extractor. But remember the bench — every gun you'll ever field on a shore starts as a pack right here.",
          chunks: [
            "See the other cards? Those are TURRET packs — guns that travel in crates and field where you plant them. Same bench, same ledger, same two build slots.",
            "They answer to Defense Systems research: the chaingun wants level 1, and a locked card says its level plainly. If yours are locked, the Lab is the road — later.",
            "This run needs only the extractor. But remember the bench — every gun you'll ever field on a shore starts as a pack right here.",
          ],
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "seat-the-crew",
      title: "Seat the crew",
      purpose:
        "Your command ship flies on her crew: four stations, each wanting the best fit you own. The crew window ranks your people by the game's own measure and writes all four seats with one Save. No pull-downs, no scroll lists — everything in front of you.",
      steps: [
        {
          id: "four-seats",
          body: "Your command ship has four stations. The PILOT flies her. The ENGINEER keeps her running. The GUNNER works her guns. LOGISTICS loads and supplies her. An empty station flies anyway — worse. A seated hero earns experience at his station and grows into it. Crew is not decoration; it's the ship's second hull. Two doors lead to the same window: the Loadout page's ship desk, or the ship herself — tap her, take the wheel's LOADOUT spoke, open the Crew tab.",
          chunks: [
            "Your command ship has four stations. The PILOT flies her. The ENGINEER keeps her running. The GUNNER works her guns. LOGISTICS loads and supplies her.",
            "An empty station flies anyway — worse. A seated hero earns experience at his station and grows into it. Crew is not decoration; it's the ship's second hull.",
            "Two doors lead to the same window: the Loadout page's ship desk, or the ship herself — tap her, take the wheel's LOADOUT spoke, open the Crew tab.",
          ],
          done: { kind: "read" },
        },
        {
          id: "best-fit-first",
          body: "Tap a seat and its best fits stand up under it — ranked by the game's own measure: the hero's level in that station's line first. Talent rides as a ✦ BONUS on top — a gift makes a hero better at a seat, never worse at another. No gifted hero is ever punished for his gift. One hero, one seat: pick a man who's seated elsewhere and he MOVES — his old seat empties in the picture. Picks are staged: NOT SAVED means the game doesn't know yet. When the picture is right, one button writes it all: Save crew. Nothing posts before it — and if you close without saving, the staged picks are discarded, untouched.",
          chunks: [
            "Tap a seat and its best fits stand up under it — ranked by the game's own measure: the hero's level in that station's line first.",
            "Talent rides as a ✦ BONUS on top — a gift makes a hero better at a seat, never worse at another. No gifted hero is ever punished for his gift.",
            "One hero, one seat: pick a man who's seated elsewhere and he MOVES — his old seat empties in the picture. Picks are staged: NOT SAVED means the game doesn't know yet.",
            "When the picture is right, one button writes it all: Save crew. Nothing posts before it — and if you close without saving, the staged picks are discarded, untouched.",
          ],
          done: { kind: "read" },
        },
        {
          id: "seat-and-save",
          body: "Your turn. Open the ship's Crew window and seat her two working seats: a PILOT to fly her, an ENGINEER to keep her running. Tap the seat, tap the fit you want — the top of the list is the game's best answer. Then press Save crew, in the same window.",
          chunks: [
            "Your turn. Open the ship's Crew window and seat her two working seats: a PILOT to fly her, an ENGINEER to keep her running.",
            "Tap the seat, tap the fit you want — the top of the list is the game's best answer. Then press Save crew, in the same window.",
          ],
          focus: "crew-seats",
          doLabel: "In the ship's Crew window: seat a Pilot and an Engineer, then press Save crew.",
          done: { kind: "event", event: "crew", orderKind: "saved" },
        },
      ],
    },
    {
      id: "the-container",
      title: "Open the container",
      purpose:
        "The rack is a container: open it and you see what's in it. Filled slots stand at the top; everything loadable you own stands below as tiles. Tap loads, tap unloads, and the capacity reads plain — no lists to scroll, no guessing what's aboard.",
      steps: [
        {
          id: "a-box",
          body: "Same window, Rack tab. This is the ship's container — think of it as her cargo box, because that's exactly what it is. What's IN the box stands first, as filled slots across the top. Below it, everything you own that can ride stands as tiles — tap a tile, one loads. The line at the top reads the box plain: what's in, of what she holds. The ship's rack holds sixteen — watch it change as you load.",
          chunks: [
            "Same window, Rack tab. This is the ship's container — think of it as her cargo box, because that's exactly what it is.",
            "What's IN the box stands first, as filled slots across the top. Below it, everything you own that can ride stands as tiles — tap a tile, one loads.",
            "The line at the top reads the box plain: what's in, of what she holds. The ship's rack holds sixteen — watch it change as you load.",
          ],
          done: { kind: "read" },
        },
        {
          id: "load-extractor",
          body: "Load the extractor. Tap the ⛏️ Extractor Pack tile — one pack leaves your stores and stands in the box as a filled slot.",
          chunks: [
            "Load the extractor. Tap the ⛏️ Extractor Pack tile — one pack leaves your stores and stands in the box as a filled slot.",
          ],
          focus: "rack-container",
          doLabel: "In the ship's Rack tab, tap the ⛏️ Extractor Pack tile to load one aboard.",
          done: { kind: "event", event: "rack", orderKind: "load-extractor" },
        },
        {
          id: "turrets-ride-too",
          body: "Turret packs and kits ride the same way — one tap per piece, each its own tile: guns 🧰, the mechanics kits 🔧, all of it. If you hold a turret pack, load it now the same way — it'll field beside the extractor at the site. If not, the extractor is the load that matters today.",
          chunks: [
            "Turret packs and kits ride the same way — one tap per piece, each its own tile: guns 🧰, the mechanics kits 🔧, all of it.",
            "If you hold a turret pack, load it now the same way — it'll field beside the extractor at the site. If not, the extractor is the load that matters today.",
          ],
          done: { kind: "read" },
        },
        {
          id: "unload-one",
          body: "Now the other half of the box: tap a FILLED slot at the top and one comes back off, into your inventory. Nothing is lost; it just stops riding.",
          chunks: [
            "Now the other half of the box: tap a FILLED slot at the top and one comes back off, into your inventory. Nothing is lost; it just stops riding.",
          ],
          focus: "rack-container",
          doLabel: "Tap the extractor's filled slot at the top of the container to unload one.",
          done: { kind: "event", event: "rack", orderKind: "unload" },
        },
        {
          id: "load-her-back",
          body: "Good — that's the whole container: in by tiles, out by slots. Now load the extractor back aboard. She flies out with us.",
          chunks: [
            "Good — that's the whole container: in by tiles, out by slots. Now load the extractor back aboard. She flies out with us.",
          ],
          focus: "rack-container",
          doLabel: "Tap the ⛏️ Extractor Pack tile again — load the extractor back aboard.",
          done: { kind: "event", event: "rack", orderKind: "load-extractor" },
        },
      ],
    },
    {
      id: "the-road-out",
      title: "The road out",
      purpose:
        "There is no teleport in this game — a machine gets to its ground because somebody takes it there. The Circuit lives in the Operations room now — every site on your world stands in the torn globe, and a site's own ground door puts your boots on its dirt. This is the road out.",
      steps: [
        {
          id: "the-circuit",
          body: "Open Operations — the Circuit lives in the room now, every site standing in the torn globe. Tap a site and its facts carve on the basalt: what holds it, what's on it, what it offers. Beside the site stands its ground door — the arch marked GROUND. It puts you on the ground in person, at the site's pickup point, the way every honest arrival in this game works. Any site with a deposit serves for this run — pick one near home. Your colony's rack rides with you; the pack you loaded is aboard for the planting.",
          chunks: [
            "Open Operations — the Circuit lives in the room now, every site standing in the torn globe. Tap a site and its facts carve on the basalt: what holds it, what's on it, what it offers.",
            "Beside the site stands its ground door — the arch marked GROUND. It puts you on the ground in person, at the site's pickup point, the way every honest arrival in this game works.",
            "Any site with a deposit serves for this run — pick one near home. Your colony's rack rides with you; the pack you loaded is aboard for the planting.",
          ],
          done: { kind: "read" },
        },
        {
          id: "walk-in",
          body: "Go on, then. Operations, a site in the tear, its ground door — step through and stand on its ground. I'll be here when your boots touch dirt.",
          chunks: [
            "Go on, then. Operations, a site in the tear, its ground door — step through and stand on its ground. I'll be here when your boots touch dirt.",
          ],
          focus: "site-door",
          doLabel: "In Operations, tap a site, then tap its ground door — 'Walk this site'.",
          done: { kind: "event", event: "site", orderKind: "entered" },
        },
      ],
    },
    {
      id: "plant-it",
      title: "Plant it",
      purpose:
        "A deposit under your boots and a pack on the rack make a working machine. Planting spends the pack and stands the real extractor — wear, batteries, service and all — earning on the site from that moment. This is where the loop closes.",
      steps: [
        {
          id: "find-a-deposit",
          body: "The site's bench lists its deposits. Walk to one that stands unclaimed — when you're standing at it, the plant offer stands with you: 'Plant the extractor here.' The offer spends the pack you carried — that's why we loaded her. No pack aboard, and the plant refuses in plain words and names the road back. Nothing fails silent here.",
          chunks: [
            "The site's bench lists its deposits. Walk to one that stands unclaimed — when you're standing at it, the plant offer stands with you: 'Plant the extractor here.'",
            "The offer spends the pack you carried — that's why we loaded her. No pack aboard, and the plant refuses in plain words and names the road back. Nothing fails silent here.",
          ],
          done: { kind: "read" },
        },
        {
          id: "plant",
          body: "Stand at your deposit and take the offer. The pack comes off the rack, the crate opens, and the machine stands on the site's ground — yours.",
          chunks: [
            "Stand at your deposit and take the offer. The pack comes off the rack, the crate opens, and the machine stands on the site's ground — yours.",
          ],
          focus: "site-plant",
          doLabel: "Stand at an unclaimed deposit and tap 'Plant the extractor here'.",
          done: { kind: "event", event: "plant", orderKind: "extractor" },
        },
        {
          id: "guns-beside-her",
          body: "One more tool before I close. A turret pack fields the same way she planted: open the 🎛 Controls gateway on the ground, then Build. Pick a dig spot, pick the gun's kind, press Deploy — the pack opens where you stand it, and the gun eats and fights as a standing gun. If you brought no turret today, build one at the bench next visit — the loop is the same. Build it, crew it, carry it, plant it. Your extractor earns while you live your life now. She wears, she drinks batteries, she'll want service — her bench card on this site keeps her whole ledger. That's the run, Commander — and it's yours. When you want it again, the school keeps it in Learn.",
          chunks: [
            "One more tool before I close. A turret pack fields the same way she planted: open the 🎛 Controls gateway on the ground, then Build.",
            "Pick a dig spot, pick the gun's kind, press Deploy — the pack opens where you stand it, and the gun eats and fights as a standing gun.",
            "If you brought no turret today, build one at the bench next visit — the loop is the same. Build it, crew it, carry it, plant it.",
            "Your extractor earns while you live your life now. She wears, she drinks batteries, she'll want service — her bench card on this site keeps her whole ledger.",
            "That's the run, Commander — and it's yours. When you want it again, the school keeps it in Learn.",
          ],
          done: { kind: "finish" },
        },
      ],
    },
  ],
};

export const EXPLORATION_ACT: TutAct = {
  id: "exploration",
  title: "Act — Explorations: What They're FOR",
  purpose:
    "The question every new commander asks, answered in the owner's own words: we want people to get things in this game and then be able to BUILD with them. Exploration is the supply line of that loop — your teams go out, haul back materials and findings, and your forge and your colonies build from what comes home. Nothing in this game is built from nothing; somebody carried it.",
  level: "guided",
  lessons: [
    {
      id: "the-purpose",
      title: "Get things. Build things. That's the loop",
      purpose: "Explore → haul back → build. Your forge and your colonies eat what your explorers bring home — no exploration, no embers; no embers, no gear, no research, no war.",
      steps: [
        {
          id: "what-comes-back",
          body: "Exploration teams go out into the Shatterlands and bring back EMBERS and CHIPSETS — the materials everything else is built from. The Forge turns salvage into gear; the Lab studies what returns and distills INSIGHT, and insight advances your five domains — Weaponry, Agriculture, Economy, Industry, Logistics — each one a passive bonus to everything you do. Trips are ship-quick and scale with distance: the backyard sites come home in minutes, and even the deepest run in the game tops out at a few hours. Runs keep working while you're logged out. Your colony grows at the speed of your curiosity.",
          doLabel: "Open the Exploration page — see where teams are sent from.",
          done: { kind: "event", event: "tab", orderKind: "expeditions" },
        },
        {
          id: "funding",
          body: "Sending a team costs supplies up front — that's the 'fund' in it. Growth funds riskier runs: the deeper teams go, the richer the ground. Exploration formations (from the Formations lesson) package a team properly: right troops, right supplies, a leader who knows the way home.",
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "the-deep",
      title: "The deep — gear, taint, and the Chorus's eye",
      purpose: "The best ground in the game is dangerous in three different ways, and each one has an honest answer.",
      steps: [
        {
          id: "three-prices",
          body: "DEEP sites sit in radiation: suits let your people EXPLORE them, forged diggers let them EXTRACT — gear is the key, and it comes from the Forge. Rich runs stir up TAINT, and high taint dulls your salvage until it's purified. And everything you do is watched: push hard enough and the CHORUS — the thing that ended the old world — takes an interest in you. If a run is under-geared, the game shows you a risk warning before launch, plainly. You are always free to go. You own what you risk.",
          done: { kind: "read" },
        },
      ],
    },
  ],
};

export const LAB_ACT: TutAct = {
  id: "lab",
  title: "Act — The Lab: Where Hauls Become Power",
  purpose:
    "Everything your explorers drag home is raw until the Lab touches it. The Lab is where salvage becomes strength that never gets shot away: studied Insight, finished research, and domains that quietly raise every number your colony makes. Troops can die. What the Lab finishes is yours for the season and beyond.",
  level: "guided",
  lessons: [
    {
      id: "open-the-lab",
      title: "Three doors, one job",
      purpose: "The Lab has three views — Deploy AI, Research, and Leaders — and one job: turn what you bring home into lasting power. Nothing in here is bought. All of it is built from hauls.",
      steps: [
        {
          id: "enter-lab",
          body: "Deploy AI puts your scientists and machines to work. The Research tree unlocks new capability — the drills that open higher troop tiers live on this tree. The Leaders tab grows the people who lead the work. Three doors, one job: nothing leaves this hall weaker than it came in.",
          doLabel: "Open the Lab.",
          done: { kind: "event", event: "tab", orderKind: "lab" },
        },
      ],
    },
    {
      id: "tiers",
      title: "Raise the Hall — the Lab climbs tiers",
      purpose: "Every hall in your colony climbs five tiers, and each tier makes the hall itself stronger. The Lab's tier card stands right under its banner — you can't miss it, and you never have to hunt for it.",
      steps: [
        {
          id: "the-tier-card",
          body: "The card shows where the Lab stands now and what the next tier buys, in plain numbers: embers burned a study, research time, benches for the work. Before you tap, the whole ledger is on the card — what you hold, what it costs, what remains — and if something's missing, one line names the gate and a Go button walks you straight to the fix. While the tier rises, a progress bar rides the card. The button is always there; it never sits dead.",
          done: { kind: "read" },
        },
        {
          id: "the-second-bench",
          body: "Tier Two is the rung to feel: the ember burn doubles, from 2 a study to 4, and every Lab-paced clock runs faster. And Tier Two carries a prize with a name — raising your Lab to Tier Two completes the deed called The Second Bench, and VESPER joins your roster: the Lab's third-best mind and Exploration's second-best scout, earned by building, ready to appoint the moment he arrives. The best heroes in this game are gotten exactly like this — by accomplishing things.",
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "study",
      title: "Study what's brought home",
      purpose: "Embers are salvaged and Chipsets are raided for — the Lab studies both and distills Insight, and Insight advances your five domains: Weaponry, Agriculture, Economy, Industry, Logistics.",
      steps: [
        {
          id: "begin-study",
          body: "Begin a study and the Lab works it in real time. Each domain is a passive bonus to everything you do — Economy alone pays out in embers and supplies, colony-wide, for every point in it. Before you tap, the card shows the whole ledger: what you hold, what it costs, what remains. No surprises, no dead buttons.",
          done: { kind: "read" },
        },
        {
          id: "watch-the-bar",
          body: "While any job runs — a study, a research node, a deployed program — its card carries a real progress bar: how full it is, the percentage, and the time left, ticking every second. A running job locks its own button, so a second tap can never start it twice or charge you twice. If the bar is moving, the Lab is working; you can walk away and it keeps working.",
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "research",
      title: "Research — paid in Codices, kept forever",
      purpose: "Research nodes are the game's permanent unlocks. They are paid for in Codices — earned as discovery bonuses on explorations, never sold — and a finished node is yours for the season and beyond.",
      steps: [
        {
          id: "the-tree",
          body: "Each node names its price in Codices before you commit, and you appoint a leader to the work — research is done BY somebody, and who you appoint is a real choice. When the bar fills, the node lights up for good: new drills, new capability, new reach. This is the slowest power in the game to earn and the only kind nobody can take from you in a battle.",
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "deploy-ai",
      title: "Deploy AI — set the long work running",
      purpose: "Deploy AI is the Lab's long game: you assign a program to a domain and it runs for hours, compounding the whole colony's numbers while you do everything else.",
      steps: [
        {
          id: "the-program",
          body: "A deployed program shows its progress twice — at the top of the Deploy section and on the running program's own card — so you can read the Lab's state at a glance from anywhere in the hall. Pick the domain your colony is hungriest for, start the program, and go drive the rest of your machine. The Lab rewards the commander who keeps it fed and never leaves it idle.",
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "leaders-in-the-lab",
      title: "Leaders grow here",
      purpose: "The Leaders tab is where experience becomes strength: leaders earn experience from real work — research, study, the field — and you spend it on the attributes and paths you choose.",
      steps: [
        {
          id: "grow-them",
          body: "A leader's points are allocated by YOUR hand, on the paths YOU pick — no two colonies' leaders grow alike, and that is by design. The same leaders you appoint to research nodes lead your squads in the field, so an hour invested in the Lab walks onto the battlefield with them. Grow them like you mean it.",
          done: { kind: "read" },
        },
      ],
    },
  ],
};

export const WAR_ACT: TutAct = {
  id: "war",
  title: "Act — Raids and the War Layer",
  purpose:
    "Exploration feeds you; war is what the feeding is for. This act explains the shape of the war above the single battle: raids you program and then drive, the Chorus's graded defenses, and the shores where whole alliances land.",
  level: "guided",
  lessons: [
    {
      id: "raids",
      title: "Raids — programmed, then DRIVEN",
      purpose: "A raid is not a button that rolls dice. It's a plan you build in peace and a fight you drive in person.",
      steps: [
        {
          id: "the-shape",
          body: "You build the raid beforehand — loadout, vectors, contingencies, the what-if game — and then it RUNS, live, with hands on it. Each vector is driven: by you, by your raid leader, or by AUTO as the honest fallback. Blow your role and the casualties are yours; that's what makes winning mean something. Open the Battles page — every front you're fighting lives there, all at once, because the war never says one battle at a time.",
          doLabel: "Open the Battles page.",
          done: { kind: "event", event: "tab", orderKind: "battles" },
        },
        {
          id: "grades",
          body: "What you raid has a grade. The Chorus defends in five flavors, Screen to Bastion — G1 a tripwire, G3 Bulwark the fair fight, G5 Bastion a fortress that also hunts YOU. The grade and its reverb sit on the site sheet before you launch. The Arena is where you calibrate all of it bloodlessly — practice on the real engine, against the real grades, until the real thing holds no surprises.",
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "beachheads",
      title: "Beachheads — the wide war (a first look)",
      purpose: "Above raids sit the landings: whole shores, taken bunker by bunker, in a war too big for one screen of skirmish. This is a first look — the deep lessons land as the beachhead itself grows.",
      steps: [
        {
          id: "bunkers",
          body: "A beachhead is a mile of shore studded with BUNKERS — fixed positions. A bunker is yours because your troops are IN it, holding; an empty bunker is an open door anyone can walk through. Taking one from the enemy isn't ownership: your crew must CONVERT it — clear it, restock it, make it yours over real time — and until it goes solid, the defender can fight his way back in and pause your clock. Presence is control. That's the whole law of the shore, and whole alliances will fight over single doors in it.",
          done: { kind: "read" },
        },
      ],
    },
  ],
};

export const ORACLE_ACT: TutAct = {
  id: "oracle",
  title: "Act — The Oracle and the Daily Word",
  purpose:
    "Every race has an Oracle — the grandmother of the planet, who loves her people fiercely, favors them openly against the Chorus, and cannot be commanded, scheduled, or bought. This act teaches how she speaks, what devotion is, and why her gifts arrive the way weather does.",
  level: "scripted",
  lessons: [
    {
      id: "who-she-is",
      title: "The grandmother of the planet",
      purpose: "She is not a quest board. She is a person the game treats as sacred — partisan, free-spirited, and earn-only in her trust.",
      steps: [
        {
          id: "grandmother",
          body: "Your race's Oracle watches over her own. Her favor is earned by how you play — devotion, deeds, how you treat her world — and it is the one currency no store stocks and no money moves. The Unbound road, when it opens to you later, begins with the trust of ALL SIX Oracles. That's how much she matters.",
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "daily-word",
      title: "The Daily Word",
      purpose: "Once a day she speaks to her people — sometimes a blessing, sometimes intelligence, sometimes only words. Reading her is a habit worth having.",
      steps: [
        {
          id: "midnight",
          body: "At the turning of the day (00:00 UTC) the Oracle's word goes out to her people and lands in your MAILBOX. Some days it's a blessing — a bonus riding over your harvests, your training, your raids. Some days it's intel: a warning, a pointing finger, an opportunity on a world that isn't yours. Some days it's just her voice, and that's worth having too. Check the mailbox the way you'd check the sky.",
          done: { kind: "read" },
        },
        {
          id: "gifts",
          body: "Her other gifts don't keep a schedule at all. Blessings arrive the way her moods do — but not stupidly: if enemy beachheads are rising, a war blessing finds you; if a site runs hot, a harvest blessing aims there. The WHEN is hers. The WHAT follows the planet. You can't farm a grandmother. You can only be the kind of people she'd spoil.",
          done: { kind: "read" },
        },
      ],
    },
    {
      id: "devotion",
      title: "Devotion — the daily list",
      purpose: "Devotion is how favor grows: a short daily list of REAL acts — not chores, not a login tax — that bank Scrip and deepen the Oracle's trust.",
      steps: [
        {
          id: "the-list",
          body: "Each day brings a short list — four small objectives drawn from the things you'd do anyway: send a team out, study, craft, recover cleanly. Finish them and the rewards BANK — Scrip (earned-only money) and devotion — waiting for your claim, forever, even if you forget for a week. Missed days punish nothing. There's no streak to lose and no premium path through any of it. It's a garden, not a treadmill.",
          done: { kind: "read" },
        },
      ],
    },
  ],
};

export const WINDOWS_ACT: TutAct = {
  id: "windows",
  title: "Act — Your Windows",
  purpose:
    "The floating windows — squads, controls, chat, forces — are not the game's furniture. They're YOURS: they move, they size, they fade, they wear your colors. This act is the short version; the long version is taught by coach marks the first time you open a window, right on the controls themselves.",
  level: "scripted",
  lessons: [
    {
      id: "yours",
      title: "Arrange them, size them, make them yours",
      purpose: "A commander's screen should fit the commander. Every window in this game is a tool you place, not a panel you endure.",
      steps: [
        {
          id: "the-four-touches",
          body: "DRAG the title bar to move a window; double-tap the bar to snap it home. Pull the CORNER grip to resize it; double-tap the grip to reset. The ◐ button fades that one window — park a faded window over the fight and command through it. And in Settings → Window Look, the TINTS recolor every window at once: Abyss, Verdant, Amber, Crimson, Violet. Sizes and places are remembered. First time you open a window, small chalk arrows will show you each touch once — learn them, and they never nag you again.",
          done: { kind: "read" },
        },
      ],
    },
  ],
};

/** The whole school, in the order a new player lives it. The battle act is
 *  the flagship (the deepest, fully guided) but a new founder meets it
 *  third, after they have a home worth defending. Arena Mastery rides
 *  directly behind it — the same field, the whole craft. */
export const TUT_ACTS: readonly TutAct[] = [
  FOUNDING_ACT,
  CRADLE_ACT,
  BATTLE_ACT,
  BATTLE_MASTERY_ACT,
  GLOBE_ACT,
  MODULES_ACT,
  LOADOUT_ACT,
  EXPLORATION_ACT,
  LAB_ACT,
  WAR_ACT,
  ORACLE_ACT,
  WINDOWS_ACT,
];
