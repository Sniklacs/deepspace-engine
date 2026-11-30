# Lab Act — DRAFT (2026-10-17, awaiting Hans's word — NOT committed, NOT built)

**Why this exists:** The Learn school has 10 acts and no Lab act. This was flagged
honestly in the Learn-door build (2026-10-17, stamp `9f5d213`) and again in the
Lab walk-through copy (`site/src/game/tutorial/walkthroughs.ts`, the `lab`
entry: *"The school has NO Lab act yet — actId deliberately absent"*). Hans
approved the tutorial on 2026-10-17 and the same day ordered Lab progress bars
(shipped in `6c91683`, live on test at `c9ceeeb`) — the Lab is the one hall a
new player is walked *past* (2 walk-through cards) but never *taught*.

**Wiring check (done 2026-10-17, against live code at `c9ceeeb`):**
- `site/src/routes/play.tsx:159` fires `noteTutEvent({ name: "tab", orderKind: tab })`
  on every tab switch, and the Lab's tab id is `"lab"` — so the opening step
  below (`event: "tab", orderKind: "lab"`) advances on a real player action
  today. No new plumbing needed.
- The act slots into `TUT_ACTS` in `site/src/game/tutorial/acts.ts`, after
  EXPLORATION (the Lab eats what explorations haul home) and before WAR.
- When built: set `actId: "lab"` on the `lab` entry in `walkthroughs.ts` and
  delete its "NO Lab act yet" comment.
- Steps that would require materials a brand-new player may not hold (starting
  a study, beginning a research node) are `kind: "read"` on purpose — same
  pattern as the MODULES act's store lesson — so nobody can get stranded
  mid-lesson for want of an Ember.

---

## The act, in `acts.ts` shape (paste-ready)

```ts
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
```

## Build checklist (for when Hans says go)

1. Paste `LAB_ACT` into `site/src/game/tutorial/acts.ts`; add it to `TUT_ACTS`
   between `EXPLORATION_ACT` and `WAR_ACT`.
2. `walkthroughs.ts`: set `actId: "lab"` on the `lab` walk-through; remove the
   "NO Lab act yet" comment.
3. Run the tutorial test suite (`site/src/game/tutorial/tutorial.test.ts` walks
   every step of every act) + typecheck + build, per the standing QA rule.
4. Pour to TEST only under the standing order; production still needs Hans's
   fresh explicit word. Hans grades it with his own hands, like everything else.

## Truth notes (what this draft does NOT claim)

- No step promises a study/research completion event: the tutorial bus today
  observes tab switches and battle orders; study/deploy/research completions
  are not wired as tutorial events in `c9ceeeb`. If Hans wants the act to
  *require* a real first study, that's a small extra wiring job — say so at
  build time.
- The scout probe (build / launch / collect, with its new in-flight progress
  bar in `c9ceeeb`) is deliberately left out of this act: it lives on the Lab
  tab's handlers but its teaching home is arguably Exploration/War. One line
  from Hans settles where it belongs.
