// TARGETED DRIVE — SUB COLONY DEFENSE + TURRET HANDLING (owner, Nov 4 2026).
//
// The journey, on a fresh account:
//   1. Found a colony (house pattern).
//   2. A husk is staged into the save's world map (discovery staging —
//      the map's own scan is not this build's subject), supplies and
//      turret packs staged the same way (the Armory's build clock is
//      not this build's subject either). The CLAIM itself rides the
//      real world-map UI verb.
//   3. The 24h setup is time-travelled in the save (the standard drive
//      cheat for day-long timers); advance seeds the kitty + section.
//   4. Ship supplies from the Cradle (real verb) → kitty 1,000, read
//      back from the SAVE and the Cradle's kitty line.
//   5. Go to this ground → the section page: bench, kitty chip, ground.
//   6. On the ground: build panel in FREE mode → plant a chaingun at
//      the hero's own ground (real verb, ground chair) → time-travel
//      its build clock → walk-to prompt → THE CARD (ground door) →
//      dismantle in person (real verb) → pack back in inventory.
//   7. Bench: plant on the first named defensive position (the rise).
//   8. Staged fight at the save layer: the game's own
//      resolveSubColonyTurretShot fires the gun 20× — kitty debits
//      EXACT (1,000 → 900), the ledger sums the shots; a 21st shot at
//      a drained kitty is refused (dry = silent).
//   9. Move verb (engine layer, same save): the gun re-plants at new
//      ground, same spotId, build clock restarts.
//  10. Draw-out: 100 staged garrison troops → draw 40 home via the
//      bench verb (real API) → home roster +40, sub keeps 60.
//  11. Exit Law: the page's Return lands back on the Cradle list.
//
// NO fuser line: this crew kills only its own PIDs.
// Run: cd site && FLOW_CDP_PORT=9587 bun flow-check/subcolony-defense-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile, readdir, stat } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-subcolony-defense/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4727);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-subcolony";
const W = 390, H = 844;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const notVerified = (note) => ({ status: "NOT VERIFIED", note });

const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled, display: el.style.display };
})()`);
const tapTestId = async (id) => {
  const el = await byTestId(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
/** Poll for a testid to exist (state refreshes re-render lists on
 *  their own schedule — a single lookup races them). */
const waitTestId = async (id, ms = 20000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const el = await byTestId(id);
    if (el) return el;
    await sleep(1200);
  }
  return null;
};
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      for (const b of btns) {
        let el = b;
        for (let d = 0; d < 6 && el; d++) {
          el = el.parentElement;
          if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) {
            const r = b.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }
        }
      }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
};
/** A stray tap on the ribbon can open a modal sheet (stores, banner)
 *  over the Cradle list; the sheet then swallows every later tap —
 *  the re-entry legs' silent killer (frame: fail-4_2-reentry.png).
 *  At a re-entry point any open sheet is stray by construction:
 *  close them all via their own ✕ (DOM click — a sheet's close is
 *  not the geometry problem, the sheet itself is). */
const dismissSheets = async () => {
  for (let i = 0; i < 3; i++) {
    const acted = await evaluate(page, `(() => {
      const vis = (el) => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden'; };
      const sheets = [...document.querySelectorAll('.sheet-backdrop')].filter(vis);
      if (sheets.length) {
        const bd = sheets[sheets.length - 1];
        const panel = bd.querySelector('.sheet-panel') || bd;
        const b = [...panel.querySelectorAll('button')].find(x => vis(x) && (x.textContent.trim() === '✕' || /close/i.test(x.getAttribute('aria-label') || '')));
        if (b) { b.click(); return true; }
        bd.click();
        return true;
      }
      const wraps = [...document.querySelectorAll('.modal-wrap')].filter(vis);
      if (wraps.length) {
        const wrap = wraps[wraps.length - 1];
        const b = [...wrap.querySelectorAll('button')].find(x => vis(x) && (x.textContent.trim() === '✕' || /close/i.test(x.getAttribute('aria-label') || '')));
        if (b) { b.click(); return true; }
        wrap.click();
        return true;
      }
      return false;
    })()`).catch(() => false);
    if (!acted) break;
    await sleep(900);
  }
};
// The ground probe: the ground canvas carries __ground.
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);

/** The door drops a fresh account into the first battle; the colony
 *  shell (Cradle/World nav) stands behind the battle's exit and the
 *  Adjutant's meet. Walk that road the way a player does. */
async function reachCradle() {
  await dismissCard();
  for (let i = 0; i < 8; i++) {
    const close = await byTestId("battle-scene-close").catch(() => null);
    if (!close) break;
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await tap(page, got.x, got.y); await sleep(600); }
    await tap(page, close.x, close.y);
    await sleep(1500);
  }
  await dismissCard();
  for (let i = 0; i < 4; i++) {
    const meet = await byTestId("adjutant-meet").catch(() => null);
    if (!meet) break;
    await tapTestId("adjutant-meet-next").catch(() => false);
    await sleep(700);
    await tapTestId("adjutant-meet-done").catch(() => false);
    await sleep(1000);
  }
  if (!(await tapTestId("nav-colony"))) {
    const cradle = (await findBtn("Cradle", true).catch(() => null)) || (await findBtn(/Cradle/i).catch(() => null));
    if (cradle) { await tap(page, cradle.x, cradle.y); }
  }
  await sleep(1500);
  await dismissCard();
  // The colony tab is the collage; the business panels (where the
  // sub-colony section lives) open from its "Colony business" door.
  if (!(await evaluate(page, `!!document.querySelector('[data-testid="cradle-subcolonies"]')`).catch(() => false))) {
    const biz = await findBtn(/Colony business/i).catch(() => null);
    if (biz) { await tap(page, biz.x, biz.y); await sleep(2000); }
  }
  await dismissCard();
}

// ---------- save staging (the drive's time machine) ----------
const SAVES_DIR = `${SITE_DIR}data/saves`;
let saveFile = null;
async function findSave() {
  const files = (await readdir(SAVES_DIR)).filter((f) => f.endsWith(".json"));
  let best = null, bestT = 0;
  for (const f of files) {
    const s = await stat(`${SAVES_DIR}/${f}`);
    if (s.mtimeMs > bestT) { bestT = s.mtimeMs; best = `${SAVES_DIR}/${f}`; }
  }
  saveFile = best;
  return saveFile;
}
async function readGame() {
  const raw = JSON.parse(await readFile(saveFile, "utf8"));
  const gid = raw.activeGameId;
  return { raw, gid, game: raw.games[gid] };
}
async function stageGame(mut) {
  const { raw, gid } = await readGame();
  mut(raw.games[gid]);
  await writeFile(saveFile, JSON.stringify(raw, null, 2), "utf8");
}
const subKeyOf = async () => {
  const { game } = await readGame();
  const wm = game.worldMap;
  const k = Object.keys(wm?.known ?? {}).find((key) => wm.known[key].id === "husk-drive-1");
  return k ?? null;
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await sleep(1000);
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error("[subcolony] 127.0.0.1:443 is held by another process — aborting rather than disturbing it"); process.exit(3); }
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[subcolony] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[subcolony] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[subcolony] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[subcolony] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- Journey 0 — found ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "SubCol" + String(Date.now()).slice(-6);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    let stuck = false;
    for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
      await sleep(1200);
      stuck = await evaluate(page, `(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) return fail("sign-up inputs never stuck (hydration kept resetting them)");
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("no Create Account button after filling the form");
    await tap(page, b.x, b.y);
    await sleep(5000);
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  for (let attempt = 0; attempt < 2; attempt++) {
    let pts = await planetPts();
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
      await sleep(1500);
      pts = await planetPts();
      const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
      await tap(page, pick.x, pick.y);
      await sleep(2800);
      const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
      if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
    }
    t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "SubColony Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  await findSave();
  if (!saveFile) return fail("no save file appeared for the new account");
  return pass(`account ${ACCOUNT} founded; save ${saveFile.split("/").pop()}; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

await step("0.2", "exit the door battle — reach the colony shell", async () => {
  // Drive staging at the browser layer: the door's own second-session
  // markers (ui-store.ts) — a returning player's device carries them;
  // the fresh drive profile earns them by the exit below regardless.
  await evaluate(page, `(() => { try { localStorage.setItem("unbound-door-first-load", "1"); localStorage.setItem("unbound-door-prologue-seen", "1"); } catch {} return true; })()`).catch(() => {});
  await reachCradle();
  const t = await bodyText().catch(() => "");
  await screenshot(page, `${SHOTS}/00-shell.png`);
  const dump = await evaluate(page, `(() => ({
    nav: [...document.querySelectorAll('[data-testid^="nav-"]')].map(e => e.getAttribute('data-testid')),
    hasSubPanel: !!document.querySelector('[data-testid="cradle-subcolonies"]'),
    testids: [...document.querySelectorAll('[data-testid]')].slice(0, 40).map(e => e.getAttribute('data-testid')),
  }))()`).catch(() => null);
  const onShell = /Sub colonies/i.test(t) && !(await byTestId("battle-scene-close").catch(() => null));
  return onShell ? pass("on the colony shell (Sub colonies panel stands, battle closed)") : fail(`shell not reached; dump=${JSON.stringify(dump).slice(0, 300)}`);
});

// ---------- Journey 1 — stage the husk, claim it for real ----------
await step("1.1", "stage husk + supplies + packs (drive staging)", async () => {
  await stageGame((g) => {
    g.resources.supplies = 30000;
    g.defenseSystemsLevel = 5;
    g.turretPacks = { packs: { chaingun: 3 }, building: [], fielded: [] };
    const wm = g.worldMap ?? (g.worldMap = { version: 1, serverId: "draconians-world", home: { x: 500, y: 500 }, known: {}, raids: [], updatedAt: Date.now() });
    wm.known = wm.known ?? {};
    // colonyKey(serverId, colonyId) — the key is server-scoped, NOT
    // game-scoped (a wrong key here reads as an offworld colony).
    wm.known[`${wm.serverId ?? "draconians-world"}:husk-drive-1`] = {
      serverId: wm.serverId ?? "draconians-world",
      id: "husk-drive-1",
      x: 560, y: 470,
      status: "husk",
      ownerName: "Drive Husk",
      race: "draconians",
      lastScouted: Date.now(),
      discoveredAt: Date.now(),
    };
  });
  const { game } = await readGame();
  const staged = Object.values(game.worldMap.known ?? {}).some((c) => c.id === "husk-drive-1");
  return staged ? pass("husk staged on the home world") : fail("husk missing after staging");
});

await step("1.2", "claim the husk (world map UI verb)", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(60000);
  await dismissCard();
  // The globe hunt is a BONUS attempt — if the nav or the marker
  // hunt flakes, the leg falls through to the engine claim (the
  // same verb the UI calls) instead of dying here.
  const world = await findBtn("World", true);
  if (world) {
    await tap(page, world.x, world.y);
    await sleep(3500);
  }
  // The husk marker: tap near its map position — the globe/list varies;
  // fall back to the engine claim if the marker hunt fails (recorded).
  const marker = await evaluate(page, `(() => {
    const els = [...document.querySelectorAll('[data-testid], button')];
    const el = els.find(e => /husk-drive-1|Drive Husk/i.test(e.getAttribute('data-testid') || '') || /Drive Husk/i.test(e.textContent || ''));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  let via = "engine";
  if (marker) {
    await tap(page, marker.x, marker.y);
    await sleep(1500);
    const claimBtn = await findBtn(/Claim as sub colony/i);
    if (claimBtn) {
      await tap(page, claimBtn.x, claimBtn.y);
      await sleep(1200);
      const confirm = await findBtn(/Confirm|Claim it|Yes/i);
      if (confirm) { await tap(page, confirm.x, confirm.y); await sleep(2500); via = "ui"; }
    }
  }
  const key = await subKeyOf();
  if (!key) return fail("staged husk vanished before the claim");
  const { game } = await readGame();
  const col = game.worldMap.known[key];
  if (col?.subClaim) return pass(`claim recorded via ${via}; status=${col.status}`);
  // Engine fallback — the same verb the UI calls.
  const { claimHusk } = await import("../src/game/subcolonies.ts");
  await stageGame((g) => {
    const r = claimHusk(g, key, Date.now());
    if (!r.ok) throw new Error(r.error || "claim refused");
  });
  const after = (await readGame()).game.worldMap.known[key];
  return after?.subClaim ? pass(`claim recorded via engine fallback (marker hunt failed); status=${after.status}`) : fail("claim never landed");
});

await step("1.3", "setup completes (time travel) — kitty + section seeded", async () => {
  const key = await subKeyOf();
  if (!key) return fail("no sub key");
  await stageGame((g) => {
    const col = g.worldMap.known[key];
    col.subClaim.setupCompleteAt = Date.now() - 1000;
    col.subClaim.nextUpkeepDue = Date.now() + 24 * 3600_000;
  });
  // Any state read advances the game — reload and let the client pull.
  // The flip lives in the SERVED state first (the file only persists
  // on the next action), so this leg proves it on the Cradle surface:
  // the kitty line + Go door render ONLY for an active sub colony.
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(60000);
  await sleep(3000);
  await reachCradle();
  let line = null;
  for (let i = 0; i < 12 && !line; i++) {
    line = await byTestId(`subcolony-kitty-${key}`);
    if (!line) {
      if (i === 5) await reachCradle();
      await sleep(2000);
    }
  }
  const go = await byTestId(`subcolony-go-${key}`);
  if (!line) return fail("kitty line missing — the served state never flipped the sub active");
  if (!go) return fail("Go door missing on the active sub");
  return pass(`served state flipped active: kitty line "${line.text.slice(0, 40)}" + Go door present`);
});

// ---------- Journey 2 — ship supplies, the kitty fills ----------
await step("2.1", "ship supplies from the Cradle — kitty 1,000", async () => {
  await reachCradle();
  const key = await subKeyOf();
  const line = await byTestId(`subcolony-kitty-${key}`);
  if (!line) return fail("kitty line missing on the Cradle list");
  const ship = await findBtn(/Ship supplies/i);
  if (!ship) return fail("no Ship supplies button");
  await tap(page, ship.x, ship.y);
  // Poll the save for the shipment; re-tap ONCE only if the file
  // still shows a zero balance (a missed tap), never twice blindly —
  // a shipment is not idempotent.
  let bal = -1;
  for (let i = 0; i < 6; i++) {
    await sleep(2000);
    const g0 = (await readGame()).game;
    bal = g0.worldMap.known[key]?.subKitty?.balance ?? -1;
    if (bal === 1000) break;
    if (i === 2 && bal === 0) {
      const again = await findBtn(/Ship supplies/i);
      if (again) await tap(page, again.x, again.y);
    }
  }
  const { game } = await readGame();
  const col = game.worldMap.known[key];
  bal = col.subKitty?.balance ?? bal;
  const line2 = await byTestId(`subcolony-kitty-${key}`);
  if (bal !== 1000) return fail(`kitty balance ${bal}, expected exactly 1000`);
  return pass(`kitty exactly 1,000 after one shipment; Cradle line: "${(line2?.text || "").slice(0, 60)}"`);
});

// ---------- Journey 3 — go to the ground ----------
await step("3.1", "Go to this ground — the section page stands", async () => {
  const key = await subKeyOf();
  if (!(await waitTestId(`subcolony-go-${key}`, 25000))) return fail("no Go button on the Cradle list");
  let pg = null;
  for (let attempt = 0; attempt < 3 && !pg; attempt++) {
    if (!(await tapTestId(`subcolony-go-${key}`))) return fail("Go button vanished mid-leg");
    await sleep(3500);
    pg = await byTestId("subcolony-section-page");
  }
  if (!pg) {
    await screenshot(page, `${SHOTS}/03-go-failed.png`);
    return fail("section page never rendered after 3 Go taps");
  }
  const chip = await byTestId("subcolony-kitty-chip");
  const ground = await evaluate(page, `!!document.querySelector('[data-testid="ground-view"]')`);
  await screenshot(page, `${SHOTS}/01-section-page.png`);
  return pass(`page up; kitty chip "${(chip?.text || "").replace(/\s+/g, " ").slice(0, 50)}"; ground view ${ground ? "mounted" : "MISSING"}`);
});

// ---------- Journey 4 — plant on the ground, the card, dismantle ----------
await step("4.1", "ground build panel — FREE mode, plant at my own boots", async () => {
  await sleep(2500);
  if (!(await tapTestId("ground-build-open"))) return fail("no build door on the ground");
  // The free position seeds from the hero's first pose — poll for it,
  // and reopen the panel once if the seed never landed.
  let free = null;
  for (let i = 0; i < 8 && !free; i++) { await sleep(1200); free = await byTestId("ground-build-freepos"); }
  if (!free) {
    await tapTestId("ground-build-open");
    await sleep(800);
    await tapTestId("ground-build-open");
    for (let i = 0; i < 8 && !free; i++) { await sleep(1200); free = await byTestId("ground-build-freepos"); }
  }
  if (!free) return fail("build panel is not in free-placement mode");
  const deploy = await byTestId("ground-build-deploy");
  if (!deploy || deploy.disabled) return fail(`deploy button ${deploy ? "disabled" : "missing"} — "${deploy?.text || ""}"`);
  // Tap like a person: scroll the panel body until the button itself
  // is the hit target at its own center, then tap. The panel body's
  // scroll depth varies with refresh timing, so verify-and-scroll
  // up to three times before tapping.
  let hit = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    hit = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-build-deploy"]'); if (!e) return null; const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); const ok = !!top && (top === e || e.contains(top)); if (!ok) { const body = e.closest('[data-ground-panel]')?.querySelector('.overflow-y-auto'); if (body) body.scrollTop += 70; } return { cy: Math.round(r.y + r.height / 2), topIsBtn: ok, topDesc: top ? (top.tagName + ' ' + (top.textContent || '').trim().slice(0, 30)) : null }; })()`);
    if (hit?.topIsBtn) break;
    await sleep(700);
  }
  const deployNow = await byTestId("ground-build-deploy");
  await tap(page, deployNow.x, deployNow.y);
  const key = await subKeyOf();
  let f = null;
  for (let i = 0; i < 4 && !f; i++) {
    await sleep(2000);
    const g0 = (await readGame()).game;
    f = (g0.turretPacks?.fielded ?? []).find((x) => x.spotId === `sub:${key}`);
  }
  if (!f) {
    // Control: fire the same button by DOM click. If the record lands
    // now, the verb + wiring are proven and the miss was tap geometry.
    await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-build-deploy"]'); if (e) e.click(); return !!e; })()`);
    await sleep(2500);
    const again = (await readGame()).game;
    f = (again.turretPacks?.fielded ?? []).find((x) => x.spotId === `sub:${key}`);
    if (!f) return fail(`no fielded record after tap OR DOM click — hit=${JSON.stringify(hit)}`);
    if (!f.groundPos) return fail("fielded record carries no groundPos");
    await screenshot(page, `${SHOTS}/02-planted-building.png`);
    return pass(`planted via DOM click (CDP tap MISSED it — hit=${JSON.stringify(hit)}) at ${Math.round(f.groundPos.x)}, ${Math.round(f.groundPos.z)}; status=${f.status}`);
  }
  if (!f.groundPos) return fail("fielded record carries no groundPos");
  await screenshot(page, `${SHOTS}/02-planted-building.png`);
  return pass(`planted via ground chair at ${Math.round(f.groundPos.x)}, ${Math.round(f.groundPos.z)}; status=${f.status}`);
});

await step("4.2", "build clock done (time travel) — the gun stands", async () => {
  const key = await subKeyOf();
  await stageGame((g) => {
    for (const f of g.turretPacks?.fielded ?? []) if (f.spotId === `sub:${key}`) f.readyAt = Date.now() - 1000;
  });
  // Re-enter the ground so the client pulls the stood-up state —
  // VERIFIED round trip: the page must actually close and reopen
  // (a tap that "finds" the button can still miss it; an unverified
  // re-entry leaves 4.3 polling a stale mount whose scene predates
  // the gun). The Return gets the DOM-click control 9.1 proved.
  if (!(await tapTestId("subcolony-section-return"))) return fail("no Return on the section page");
  let closed = false;
  for (let i = 0; i < 4 && !closed; i++) { await sleep(1200); closed = !(await byTestId("subcolony-section-page")); }
  if (!closed) {
    await evaluate(page, `(() => { const e = document.querySelector('[data-testid="subcolony-section-return"]'); if (e) e.click(); return !!e; })()`);
    for (let i = 0; i < 4 && !closed; i++) { await sleep(1200); closed = !(await byTestId("subcolony-section-page")); }
  }
  if (!closed) return fail("the section page never closed — re-entry unproven");
  await dismissSheets();
  if (!(await waitTestId(`subcolony-go-${key}`, 15000))) return fail("no Go button for re-entry");
  let reopened = false;
  for (let attempt = 0; attempt < 3 && !reopened; attempt++) {
    await tapTestId(`subcolony-go-${key}`);
    for (let i = 0; i < 4 && !reopened; i++) { await sleep(1500); reopened = !!(await byTestId("subcolony-section-page")); }
  }
  if (!reopened) {
    const census = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="subcolony-go-${key}"]'); if (!e) return { btn: null }; const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { cy: Math.round(r.y + r.height / 2), hitIsBtn: !!top && (top === e || e.contains(top)), hitDesc: top ? top.tagName : null, bodyStart: document.body.innerText.slice(0, 120).replace(/\\s+/g, ' ') }; })()`).catch(() => null);
    await screenshot(page, `${SHOTS}/fail-4_2-reentry.png`);
    return fail(`the section page never reopened — census=${JSON.stringify(census)}`);
  }
  await sleep(3000);
  const { game } = await readGame();
  const f = (game.turretPacks?.fielded ?? []).find((x) => x.spotId === `sub:${key}`);
  // Readiness is derived from readyAt at read time (the file keeps
  // the staged clock; the served state resolves the stand-up).
  return f && f.readyAt <= Date.now() ? pass("gun standing (build clock spent)") : fail(`readyAt=${f?.readyAt} still ahead of now`);
});

await step("4.3", "walk-to prompt → THE CARD (ground door) → dismantle in person", async () => {
  const key = await subKeyOf();
  // The page must be standing (4.2's re-entry taps can miss) and the
  // frame loop needs a few turns at the gun before the prompt arms —
  // poll for the offered prompt inside the section page, ~15s.
  if (!(await byTestId("subcolony-section-page"))) {
    await dismissSheets();
    if (!(await waitTestId(`subcolony-go-${key}`, 15000))) return fail("no Go button to re-enter for the card leg");
    await tapTestId(`subcolony-go-${key}`);
    await sleep(3000);
  }
  const p = await pose().catch(() => null);
  const { game } = await readGame();
  const f = (game.turretPacks?.fielded ?? []).find((x) => x.spotId === `sub:${key}`);
  const dist = p && f?.groundPos ? Math.hypot(p.x - f.groundPos.x, p.z - f.groundPos.z) : null;
  let prompt = null;
  for (let i = 0; i < 10 && (!prompt || prompt.display === "none"); i++) {
    await sleep(1500);
    prompt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="subcolony-section-page"] [data-testid="ground-turret-prompt"]'); if (!el) return null; const wrap = el.closest('div'); return { display: wrap ? getComputedStyle(wrap).display : '?', visible: !!(el.offsetParent), text: el.textContent.trim().slice(0, 50) }; })()`);
  }
  if (!prompt || prompt.display === "none") {
    return notVerified(`prompt not offered — hero at ${p ? `${Math.round(p.x)},${Math.round(p.z)}` : "?"} vs gun at ${f?.groundPos ? `${Math.round(f.groundPos.x)},${Math.round(f.groundPos.z)}` : "?"} (dist ${dist === null ? "?" : dist.toFixed(1)}m; CDP walking is the known probe limit)`);
  }
  await tapTestId("ground-turret-prompt");
  await sleep(1200);
  const card = await byTestId("turret-card");
  if (!card) return fail("prompt tapped but the turret card never opened");
  await screenshot(page, `${SHOTS}/03-turret-card-ground-door.png`);
  if (!(await tapTestId("turret-card-dismantle"))) return fail("card has no dismantle button");
  await sleep(2500);
  const after = (await readGame()).game;
  const packs = after.turretPacks?.packs?.chaingun ?? 0;
  const stillFielded = (after.turretPacks?.fielded ?? []).some((x) => x.spotId === `sub:${key}`);
  if (stillFielded) return fail("gun still fielded after in-person dismantle");
  if (packs !== 3) return fail(`packs=${packs}, expected 3 (the pack back, nothing else)`);
  return pass(`card opened from the ground (dist ${dist?.toFixed(1)}m); dismantled; pack count back to 3`);
});

// ---------- Journey 5 — bench plant on the rise ----------
await step("5.1", "bench plant on the first defensive position", async () => {
  const bench = await byTestId("subcolony-bench");
  if (!bench) { await tapTestId("subcolony-bench-toggle"); await sleep(800); }
  if (!(await tapTestId("subcolony-plant-chaingun"))) return fail("no bench plant button for the chaingun");
  const key = await subKeyOf();
  let f = null;
  for (let i = 0; i < 6 && !f?.groundPos; i++) {
    await sleep(2000);
    const g0 = (await readGame()).game;
    f = (g0.turretPacks?.fielded ?? []).find((x) => x.spotId === `sub:${key}`);
  }
  if (!f?.groundPos) return fail("bench plant left no positioned record");
  await stageGame((g) => { for (const x of g.turretPacks?.fielded ?? []) if (x.spotId === `sub:${key}`) x.readyAt = Date.now() - 1000; });
  await screenshot(page, `${SHOTS}/04-bench-planted.png`);
  return pass(`planted from the bench at ${Math.round(f.groundPos.x)}, ${Math.round(f.groundPos.z)} (a named defensive position)`);
});

// ---------- Journey 6 — the staged fight: the kitty pays per shot ----------
await step("6.1", "20 chaingun shots — kitty 1,000 → 900 exact; dry kitty refuses", async () => {
  const key = await subKeyOf();
  const { resolveSubColonyTurretShot, subColonyFeedBook } = await import("../src/game/subcolony-defense.ts");
  let outcome = null;
  await stageGame((g) => {
    const col = g.worldMap.known[key];
    const f = (g.turretPacks?.fielded ?? []).find((x) => x.spotId === `sub:${key}`);
    const book = subColonyFeedBook();
    const before = col.subKitty.balance;
    let fired = 0;
    for (let i = 0; i < 20; i++) if (resolveSubColonyTurretShot(col, book, f.id, f.kind, Date.now()).fired) fired++;
    const mid = col.subKitty.balance;
    const shotLines = col.subKitty.ledger.filter((l) => l.reason === "turret-shot");
    const shotSum = shotLines.reduce((a, l) => a + l.delta, 0);
    // Drain and prove the refusal.
    col.subKitty.balance = 4; // less than one 5-cost shot
    const dry = resolveSubColonyTurretShot(col, book, f.id, f.kind, Date.now());
    outcome = { before, fired, mid, shotSum, dryFired: dry.fired, dryReason: dry.reason ?? null };
    col.subKitty.balance = mid; // restore the honest post-fight balance
  });
  if (!outcome) return fail("staged fight never ran");
  if (outcome.before !== 1000 || outcome.fired !== 20 || outcome.mid !== 900 || outcome.shotSum !== -100) {
    return fail(`before=${outcome.before} fired=${outcome.fired} mid=${outcome.mid} ledgerSum=${outcome.shotSum}`);
  }
  if (outcome.dryFired) return fail("a dry kitty fired a shot");
  return pass(`20 shots fired, kitty 1000→900 exact, ledger shot lines sum −100; at balance 4 the shot refused (${outcome.dryReason})`);
});

// ---------- Journey 7 — the move verb ----------
await step("7.1", "move the gun — same spot, new ground, clock restarts", async () => {
  const key = await subKeyOf();
  const { moveGroundTurret } = await import("../src/game/engine.ts");
  let outcome = null;
  await stageGame((g) => {
    const f = (g.turretPacks?.fielded ?? []).find((x) => x.spotId === `sub:${key}`);
    const before = { spotId: f.spotId, x: f.groundPos.x, z: f.groundPos.z, status: f.status };
    const r = moveGroundTurret(g, f.id, { x: -120, z: 60 }, Date.now());
    // A move is dismantle + replant: the standing record is a NEW
    // id at the new ground — find it by spot + position, not by id.
    const after = (g.turretPacks?.fielded ?? []).find((x) => x.spotId === `sub:${key}` && x.groundPos?.x === -120 && x.groundPos?.z === 60);
    outcome = { before, ok: r.ok, after: after ? { spotId: after.spotId, x: after.groundPos?.x, z: after.groundPos?.z, status: after.status } : null, packs: g.turretPacks?.packs?.chaingun ?? 0 };
  });
  if (!outcome?.ok || !outcome.after) return fail(`move refused: ${JSON.stringify(outcome)}`);
  if (outcome.after.spotId !== outcome.before.spotId) return fail("spotId changed on a move — the feed moved with it");
  if (outcome.after.x !== -120 || outcome.after.z !== 60) return fail("gun not at the new ground");
  if (outcome.packs !== 2) return fail(`packs=${outcome.packs} — move must be pack-neutral (3 staged − 4.1 plant − 5.1 plant + 4.3 dismantle refund = 2)`);
  return pass(`moved ${Math.round(outcome.before.x)},${Math.round(outcome.before.z)} → −120,60; same spotId; status=${outcome.after.status}; packs still 2`);
});

// ---------- Journey 8 — draw the garrison out ----------
await step("8.1", "draw out 40 of 100 — home +40, the sub keeps 60", async () => {
  const key = await subKeyOf();
  await stageGame((g) => {
    const col = g.worldMap.known[key];
    col.subTroops = {
      cohorts: [{ id: "c-bulwark-drive", type: "bulwark", tier: 1, count: 100, veterans: 0, musteredAt: Date.now() - 1000 }],
      committedWeight: 0,
      seq: 1,
    };
  });
  // Reload the section page so the bench reads the staged garrison —
  // verified round trip (see 4.2): an unverified Return leaves the
  // bench reading the pre-staging state and the draw-out row absent.
  if (await byTestId("subcolony-section-page")) {
    await tapTestId("subcolony-section-return");
    let closed = false;
    for (let i = 0; i < 4 && !closed; i++) { await sleep(1200); closed = !(await byTestId("subcolony-section-page")); }
    if (!closed) {
      await evaluate(page, `(() => { const e = document.querySelector('[data-testid="subcolony-section-return"]'); if (e) e.click(); return !!e; })()`);
      for (let i = 0; i < 4 && !closed; i++) { await sleep(1200); closed = !(await byTestId("subcolony-section-page")); }
    }
    if (!closed) return fail("the section page never closed for the draw-out reload");
    await dismissSheets();
  }
  const before = (await readGame()).game;
  const homeBefore = (before.troops?.home?.roster?.cohorts ?? []).filter((c) => c.type === "bulwark").reduce((a, c) => a + c.count, 0);
  if (!(await waitTestId(`subcolony-go-${key}`, 25000))) return fail("no Go button for the draw-out leg");
  let reopened = false;
  for (let attempt = 0; attempt < 3 && !reopened; attempt++) {
    await tapTestId(`subcolony-go-${key}`);
    for (let i = 0; i < 4 && !reopened; i++) { await sleep(1500); reopened = !!(await byTestId("subcolony-section-page")); }
  }
  if (!reopened) return fail("the section page never reopened for the draw-out leg");
  const bench = await byTestId("subcolony-bench");
  if (!bench) { await tapTestId("subcolony-bench-toggle"); await sleep(800); }
  let setCount = false;
  for (let i = 0; i < 5 && !setCount; i++) {
    await sleep(1200);
    setCount = await evaluate(page, `(() => { const inp = document.querySelector('[data-testid="subcolony-bench"] input[type="number"]'); if (!inp) return false; const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value'); p.set.call(inp, '40'); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  }
  if (!setCount) return fail("no draw-out count input on the bench");
  await sleep(400);
  if (!(await tapTestId("subcolony-drawout"))) return fail("no draw-out button");
  await sleep(2500);
  const after = (await readGame()).game;
  const homeAfter = (after.troops?.home?.roster?.cohorts ?? []).filter((c) => c.type === "bulwark").reduce((a, c) => a + c.count, 0);
  const subLeft = (after.worldMap.known[key].subTroops?.cohorts ?? []).reduce((a, c) => a + c.count, 0);
  if (homeAfter - homeBefore !== 40) return fail(`home bulwark ${homeBefore} → ${homeAfter} (expected +40)`);
  if (subLeft !== 60) return fail(`sub garrison left=${subLeft}, expected 60`);
  return pass(`home +40 bulwark; sub garrison 100 → 60; the rest stayed on the ground`);
});

// ---------- Journey 8b — DEFECTION (owner, Nov 4 2026) ----------
await step("8.2", "hungry: the warning reads BEFORE it fires", async () => {
  const key = await subKeyOf();
  // Leave the section page; stage an unpaid due date + an empty kitty.
  if (await byTestId("subcolony-section-page")) { await tapTestId("subcolony-section-return"); await sleep(2000); }
  await stageGame((g) => {
    const col = g.worldMap.known[key];
    col.subKitty.balance = 0;
    col.subClaim.nextUpkeepDue = Date.now() - 1000;
  });
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(60000);
  await sleep(3000);
  await reachCradle();
  // The settle stamps hungrySince in the SERVED state on advance —
  // the warning line on the card is the proof (the file persists on
  // the next action).
  const warn = await byTestId(`subcolony-hungry-${key}`);
  if (!warn) return fail("no hungry warning line on the Cradle card");
  await screenshot(page, `${SHOTS}/05-hungry-warning.png`);
  return pass(`warning on the card: "${warn.text.slice(0, 80)}"`);
});

await step("8.3", "past the grace — the garrison walks (mercenaries)", async () => {
  const key = await subKeyOf();
  await stageGame((g) => {
    const col = g.worldMap.known[key];
    col.subClaim.hungrySince = Date.now() - 25 * 3600_000; // grace (24h) spent
  });
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(60000);
  await sleep(3000);
  // The defection resolves in the served state on advance; a real
  // action (ship — the place still stands) persists it to the file
  // this leg asserts from.
  await reachCradle();
  const ship = await findBtn(/Ship supplies/i);
  if (ship) { await tap(page, ship.x, ship.y); await sleep(2500); }
  const { game } = await readGame();
  const col = game.worldMap.known[key];
  const left = (col.subTroops?.cohorts ?? []).reduce((a, c) => a + c.count, 0);
  if (left !== 0) return fail(`garrison still stands: ${left} troops`);
  const bands = game.troops?.bands ?? [];
  const band = bands[bands.length - 1];
  const bandTotal = band ? band.cohorts.reduce((a, c) => a + c.count, 0) : 0;
  // The whole garrison walked — however many the draw-out leg left.
  if (!band || bandTotal <= 0) return fail(`no band in the pool (bands=${bands.length})`);
  const ev = col.subDefections?.[col.subDefections.length - 1];
  if (!ev || ev.total !== bandTotal) return fail(`defection not ledgered on the place: ${JSON.stringify(ev)} vs band ${bandTotal}`);
  const t = await bodyText();
  return pass(`${bandTotal} troops defected into band ${band.id} (source "${band.sourceColony}"); ledgered on the place; Cradle ${/mercenaries now/i.test(t) ? "shows the defection line" : "line not on this screen"}`);
});

// ---------- Journey 9 — Exit Law ----------
await step("9.1", "Return — back on the Cradle list", async () => {
  const key0 = await subKeyOf();
  if (!(await byTestId("subcolony-section-page"))) {
    if (!(await waitTestId(`subcolony-go-${key0}`, 25000))) return fail("no Go button to re-enter for the exit leg");
    if (!(await tapTestId(`subcolony-go-${key0}`))) return fail("Go button vanished for the exit leg");
    await sleep(3500);
  }
  if (!(await tapTestId("subcolony-section-return"))) return fail("no Return button");
  await sleep(2500);
  let pg = await byTestId("subcolony-section-page");
  if (pg) {
    // Control: DOM-click the same Return. Distinguishes a dead
    // onClose from a missed tap.
    await evaluate(page, `(() => { const e = document.querySelector('[data-testid="subcolony-section-return"]'); if (e) e.click(); return !!e; })()`);
    await sleep(2000);
    pg = await byTestId("subcolony-section-page");
    if (!pg) return pass("Return works by DOM click — the CDP tap missed it (probe geometry, noted)");
  }
  const key = await subKeyOf();
  const line = await byTestId(`subcolony-kitty-${key}`);
  if (pg) return fail("section page still open after Return");
  if (!line) return fail("Cradle kitty line not visible after Return");
  return pass("Return closed the place; the Cradle list (with the kitty line) is what stands");
});

console.log("\n===== SUBCOLONY DEFENSE DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(12)} ${r.id.padEnd(5)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(fails === 0 ? "DRIVE GREEN (NOT VERIFIED legs noted above)" : `DRIVE: ${fails} FAIL leg(s)`);
process.exit(0);
