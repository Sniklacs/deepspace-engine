// lastactive-reader-check — the idle-direction verdict at the READER
// layer, against the REAL stored fixtures (lastactive-fix crew, Nov 3).
//
// Why this exists: in a live client session the game advances the loaded
// state (lastTick → now), so a RETURNED owner's own card always reads
// their live session — the amber own-card cannot be observed in-session
// (drive frames: idle31's own card reads active with 777 embers proving
// it is idle31's own state on screen, while its stored save keeps the
// 31-day stamp, disk-verified). The idle verdict operates on the STORED
// state — the census over saves and every foreign reader — through this
// exact expression, the same one WorldMapView evaluates:
//     isAbandoned(lastActivityOf(state), now)
// This check loads the seeded saves through the game's own store and
// asserts both directions, plus that the OLD raw-field read still shows
// the bug on the fresh fixture (the defect, reproduced for contrast).
//
// Usage: cd <scratch> && bun <site>/flow-check/lastactive-seed.mjs
//        cd <scratch> && bun <site>/flow-check/lastactive-reader-check.mjs
const SITE = new URL("..", import.meta.url).pathname;
const { loadAccountSaves } = await import(`${SITE}src/game/store.ts`);
const { lastActivityOf, isAbandoned, abandonmentIn } = await import(`${SITE}src/game/worldmap.ts`);

const now = Date.now();
const HOUR = 3600 * 1000;
let fails = 0;
function check(name, ok, detail = "") {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}

for (const uname of ["freshplay", "idle31"]) {
  const saves = await loadAccountSaves(uname);
  const g = saves?.games?.[saves.activeGameId];
  if (!g) { check(`${uname}: stored save loads`, false, "no active game"); continue; }
  const act = lastActivityOf(g);
  const abandoned = isAbandoned(act, now);
  const oldVerdict = isAbandoned(g.worldMap?.lastActive ?? 0, now);
  if (uname === "freshplay") {
    check("freshplay: NOT abandoned by the one clock", !abandoned,
      `lastActivity ${((now - act) / HOUR).toFixed(1)}h old`);
    const left = abandonmentIn(act, now);
    check("freshplay: sane countdown (~29d23h)", left > 29 * 24 * HOUR && left <= 30 * 24 * HOUR,
      `${(left / (24 * HOUR)).toFixed(2)}d left`);
    check("freshplay: OLD raw-field read says ABANDONED (the bug, on the same stored state)", oldVerdict);
  } else {
    check("idle31: ABANDONED by the one clock", abandoned,
      `lastActivity ${((now - act) / (24 * HOUR)).toFixed(1)}d old`);
    check("idle31: no countdown left", abandonmentIn(act, now) === 0);
  }
}
console.log(fails ? `\n[reader-check] ${fails} FAIL` : "\n[reader-check] ALL PASS");
process.exit(fails ? 1 : 0);
