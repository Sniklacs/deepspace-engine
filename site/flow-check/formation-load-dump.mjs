// formation-load-dump — ground truth from the save file: the home
// roster by kind, and every formation's ships with their loaded troops.
// Usage: cd <site> && LOAD_USER=loadvet bun flow-check/formation-load-dump.mjs
const SITE = new URL("..", import.meta.url).pathname;
const { loadAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { rosterByType } = await import(`${SITE}src/game/war/troops.ts`);
const uname = process.env.LOAD_USER ?? "loadvet";
const saves = await loadAccountSaves(uname);
const game = saves?.games?.[saves.activeGameId];
if (!game) { console.log(JSON.stringify({ error: "no save" })); process.exit(0); }
const out = {
  homeByType: game.troops?.home?.roster ? rosterByType(game.troops.home.roster) : null,
  cohorts: (game.troops?.home?.roster?.cohorts ?? []).map((c) => ({ type: c?.type, tier: c?.tier, count: c?.count })),
  formations: (game.formations?.formations ?? []).map((f) => ({
    id: f.id, name: f.name, status: f.status,
    ships: (f.ships ?? []).map((s) => ({ shipId: s.shipId, class: s.class, troops: s.troops })),
  })),
};
console.log(JSON.stringify(out, null, 2));
