// chorus-strike-ff — fast-forward a seeded save through the REAL
// engine advance() at a future clock (default +30 min). This is the
// while-away mechanism itself — the war outlives the scene, and a
// returning player's first read advances the world exactly this way;
// the script only chooses WHEN the read happens, never what it does.
// Usage: cd <site> && WORLD_ID=watchers-beta STRIKE_USER=strikevet0 bun flow-check/chorus-strike-ff.mjs
const SITE = new URL("..", import.meta.url).pathname;
const { loadAccountSaves, saveAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { advance } = await import(`${SITE}src/game/engine.ts`);

const uname = process.env.STRIKE_USER ?? "strikevet";
const jumpMs = Number(process.env.STRIKE_FF_MS ?? 30 * 60_000);
const saves = await loadAccountSaves(uname);
const game = saves?.games?.[uname];
if (!game) throw new Error(`no save for ${uname}`);
advance(game, Date.now() + jumpMs);
await saveAccountSaves(uname, saves);
const strike = (game.chorusStrikes ?? [])[0] ?? null;
console.log(`[ff] ${uname} advanced +${jumpMs}ms — strike: ${strike ? `${strike.status} battle=${strike.battleId ?? "none"}` : "none"}, battles=${(game.battles ?? []).length}`);
