// chorus-report-dump — read the fixture's saved state back through the
// store and print the filing ground truth (reports, stamp book, rally
// state, battle status). Run from the site dir.
const SITE = new URL("..", import.meta.url).pathname;
const { loadAccountSaves } = await import(`${SITE}src/game/store.ts`);
const saves = await loadAccountSaves("chorusvet");
const g = saves?.games?.chorusvet;
if (!g) { console.log("[dump] no save"); process.exit(1); }
console.log("[dump] afterActionFiled:", JSON.stringify(g.afterActionFiled ?? null));
console.log("[dump] afterActionReports:", JSON.stringify(g.afterActionReports ?? null, null, 1));
for (const r of Object.values(g.rallies ?? {})) {
  console.log("[dump] rally:", r.id, "state:", r.state, "launchedAt:", r.launchedAt ?? null, "battleId:", r.battleId ?? null, "outcome:", JSON.stringify(r.outcome ?? null));
}
for (const b of g.battles ?? []) {
  console.log("[dump] battle:", b.id, "status:", b.status, "result:", JSON.stringify(b.result ?? null), "casualties:", JSON.stringify(b.casualties ?? null));
}
console.log("[dump] relic dust:", g.relics?.dust ?? null);
console.log("[dump] log tail:", JSON.stringify((g.log ?? []).slice(0, 6)));
