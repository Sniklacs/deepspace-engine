// chorus-strike-dump — read-only ground truth for the strike drives:
// load the seeded save (NO advance — a pure read) and print the strike
// book, the battle, the defense rally, the filings and the stores as
// JSON on stdout.
// Usage: cd <site> && WORLD_ID=watchers-beta STRIKE_USER=strikevet bun flow-check/chorus-strike-dump.mjs
const SITE = new URL("..", import.meta.url).pathname;
const { loadAccountSaves } = await import(`${SITE}src/game/store.ts`);

const uname = process.env.STRIKE_USER ?? "strikevet";
const saves = await loadAccountSaves(uname);
const game = saves?.games?.[uname];
if (!game) {
  console.log(JSON.stringify({ error: `no save for ${uname}` }));
  process.exit(0);
}
const strikes = Array.isArray(game.chorusStrikes) ? game.chorusStrikes : [];
const strike = strikes[0] ?? null;
const battle = strike?.battleId ? (game.battles ?? []).find((b) => b && b.id === strike.battleId) : null;
const rallies = Object.values(game.rallies ?? {}).filter(
  (r) => r && r.target?.kind === "defense-point" && strike && r.target?.zoneId === strike.raidId,
);
const aar = battle ? (game.afterActionReports ?? []).filter((r) => r && r.opId === battle.id) : [];
const mails = (game.mailbox ?? []).filter((m) => m && m.category === "battle");
const roster = game.troops?.home?.roster;
const rosterHeads = roster ? roster.cohorts.reduce((n, c) => n + (c?.count || 0), 0) : null;
console.log(
  JSON.stringify(
    {
      user: uname,
      strike: strike
        ? { id: strike.id, raidId: strike.raidId, status: strike.status, grade: strike.grade, originZoneId: strike.originZoneId, battleId: strike.battleId ?? null, lootTaken: strike.lootTaken ?? null, landsAt: strike.landsAt }
        : null,
      strikeCount: strikes.length,
      battleCount: (game.battles ?? []).length,
      battle: battle
        ? {
            id: battle.id,
            status: battle.status,
            outcome: battle.result?.outcome ?? null,
            attacker: battle.attacker?.colonyId,
            defender: battle.defender?.colonyId,
            defenderTroops: battle.defender?.troops,
            casualties: battle.casualties,
            segments: (battle.internal?.rosterCommits?.defender ?? []).map((s) => ({ kind: s.kind, weight: s.weight, colonyId: s.colonyId ?? null })),
          }
        : null,
      defenseRallies: rallies.map((r) => ({ id: r.id, state: r.state, battleId: r.battleId ?? null, pledges: (r.pledges ?? []).length, outcome: r.outcome ?? null })),
      aarForBattle: aar.length,
      battleMails: mails.map((m) => ({ subject: m.subject, hasReport: !!m.report })),
      raidAlarm: game.raidAlarm ? { raidId: game.raidAlarm.raidId, intel: game.raidAlarm.intel } : null,
      supplies: game.resources?.supplies,
      embers: game.resources?.embers,
      rosterHeads,
      relicDust: game.relics?.dust ?? null,
    },
    null,
    2,
  ),
);
