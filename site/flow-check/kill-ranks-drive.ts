// kill-ranks-drive.ts — KILL RANKS end-to-end drive (Nov 3 2026).
//
// A scripted beachhead fight: the VICTIM colony holds a bunker whose
// hero hook carries Azazel; the ATTACKER colony assaults it with the
// real beachhead judge (assaultBunker) and takes it. The hero-down
// itself is delivered through the one seam a hero-carrying beachhead
// judge will call — recordHeroDowned with venue "beachhead" (no live
// judge produces player-hero downs yet; the seam + this wiring are the
// field-logged follow-up). Then: the rank lands, the hero SHEET shows
// it (buildHeroRoster is the Hall card's own data model), the fight
// power grows, a save/reload keeps rank + pair ledger, and the rematch
// downing of the same pair pays NOTHING.
// Run: bun flow-check/kill-ranks-drive.ts   (from site/)
import {
  advanceBeachhead,
  assaultBunker,
  garrisonBunker,
  seedFirstStripBeachhead,
  type Beachhead,
  type ControllerRef,
} from "../src/game/war/beachheads";
import { addCohort, emptyRoster, type TroopRoster } from "../src/game/war/troops";
import { HERO_BY_ID } from "../src/game/heroes-data";
import { newHeroUnit } from "../src/game/hero-xp";
import { buildHeroRoster } from "../src/game/heroes-hall";
import {
  killRankBonusPct,
  killRankCount,
  killRankPairPaid,
  recordHeroDowned,
} from "../src/game/kill-ranks";
import { snapshotHero } from "../src/game/prologue/act1-battle";
import { heroUnitPower } from "../src/game/war/battle-engine";
import { serialize } from "../src/game/engine";
import type { GameState } from "../src/game/types";

const T0 = Date.UTC(2026, 10, 3, 17, 0, 0);
let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
}

const ATTACKER: ControllerRef = { colonyId: "colony-attacker", colonyName: "Ashen Court", worldId: "draconians-world" };
const VICTIM: ControllerRef = { colonyId: "colony-victim", colonyName: "Pale Choir", worldId: "draconians-world" };

function rosterWith(spec: Partial<Record<string, number>>, now = T0): TroopRoster {
  const r = emptyRoster();
  for (const [type, count] of Object.entries(spec)) if (count) addCohort(r, type as never, count, now);
  return r;
}

// --- The fight: victim holds a bunker; attacker takes it. ------------------
const bh: Beachhead = seedFirstStripBeachhead({ id: "bh-killranks", name: "Kill Ranks Strip", worldId: "draconians-world", now: T0 });
const target = bh.bunkers.find((b) => !b.garrison && !b.conversion);
if (!target) throw new Error("no empty bunker to stage");
const victimRoster = rosterWith({ bulwark: 6 });
const placed = garrisonBunker(bh, target.id, VICTIM, victimRoster, { bulwark: 6 }, T0);
check("victim garrison launched", placed.ok);
advanceBeachhead(bh, bh.columns[0].arriveAt);
check("victim holds the bunker", target.garrison?.owner.colonyId === VICTIM.colonyId);
// The bunker's hero hook carries the victim's hero — the staging the
// first hero-carrying beachhead fight will produce on its own. (The
// hook lives on the garrison's ControllerRef — rebase fix, train
// 2026-11-04: Bunker itself carries no heroId in the landed types.)
const VICTIM_HERO_ID = "azazel-3";
if (target.garrison) target.garrison.owner.heroId = VICTIM_HERO_ID;

const attackerRoster = rosterWith({ bulwark: 40, reaver: 20 });
const res = assaultBunker(bh, target.id, ATTACKER, attackerRoster, { bulwark: 40, reaver: 20 }, bh.lastAdvanceAt);
check("the assault resolves", res.ok, res.note ?? "");
check("the bunker falls to the attacker", (res.note ?? "").includes("took"), res.note ?? "");

// --- The down: the judge seam pays the downing hero. ------------------------
const vesper = newHeroUnit(HERO_BY_ID["vesper-syllabus"], "hero_first_breach", T0);
const attackerState = { earnedHeroes: [vesper] } as unknown as GameState;
const powerBefore = heroUnitPower(snapshotHero(vesper));
const grant = recordHeroDowned(attackerState, ATTACKER.colonyId, {
  killerHeroId: "vesper-syllabus",
  victimHeroId: VICTIM_HERO_ID,
  victimColonyId: VICTIM.colonyId,
  victimKind: "player",
  venue: "beachhead",
});
check("the rank lands on the downing hero", grant.granted === true, grant.granted ? `ranks=${grant.ranks} bonus=+${grant.bonusPct}%` : grant.reason);
check("count reads 1", killRankCount(vesper) === 1);
check("the pair is on the ledger", killRankPairPaid(vesper, VICTIM.colonyId, "azazel-3"));
const powerAfter = heroUnitPower(snapshotHero(vesper));
check("fight power grew with the rank", powerAfter > powerBefore, `${powerBefore.toFixed(2)} → ${powerAfter.toFixed(2)}`);

// --- The sheet shows it. ------------------------------------------------------
const entry = buildHeroRoster([vesper]).find((e) => e.def.id === "vesper-syllabus");
check("hero sheet carries the count", entry?.killRanks === 1, `killRanks=${entry?.killRanks}`);
check("hero sheet carries the %", entry?.killRankBonusPct === 2.5, `+${entry?.killRankBonusPct}%`);

// --- Save / reload keeps it. --------------------------------------------------
const reloaded = JSON.parse(serialize(attackerState)) as GameState;
const back = (reloaded.earnedHeroes ?? [])[0];
check("reload keeps the rank count", !!back && killRankCount(back) === 1);
check("reload keeps the pair ledger", !!back && killRankPairPaid(back, VICTIM.colonyId, "azazel-3"));
check("reload keeps the %", !!back && killRankBonusPct(back) === 2.5);

// --- The rematch pays nothing. ------------------------------------------------
const rematch = recordHeroDowned(reloaded, ATTACKER.colonyId, {
  killerHeroId: "vesper-syllabus",
  victimHeroId: "azazel-3",
  victimColonyId: VICTIM.colonyId,
  victimKind: "player",
  venue: "beachhead",
});
check("rematch downing of the same pair pays nothing", rematch.granted === false, rematch.granted ? "" : rematch.reason);
check("count still 1 after the rematch", !!back && killRankCount(back) === 1);

console.log(failures === 0 ? "\nDRIVE: ALL PASS" : `\nDRIVE: ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
