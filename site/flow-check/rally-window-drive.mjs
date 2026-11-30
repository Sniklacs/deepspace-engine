// ===========================================================================
// RALLY WINDOW DRIVE (Nov 21 2026, owner's rally-window ruling
// Nov 20 22:57 — "rallies being called, rallies going on").
//
// Proves the RALLIES WINDOW end-to-end at 720×1640, dials 0.3,
// against a locally served build of THIS branch (health asserts
// serverBuild == HEAD). Rig pattern: rally-check.mjs (same seed
// seam, same serve, same login seam — those drives prove the auth
// door and the rally engine; this one proves the WINDOW).
//
//   seed — four accounts founded at module layer: A/B/C in one
//          alliance (stands: A + B at the colony muster, C far),
//          D in NO alliance. A holds the "East Field" waypoint.
//   W1–W2  A: the 📯 FAB stands; the window opens on the shell —
//          EMPTY state in Hans's words (no rallies being called,
//          none going on, go ahead and start one) + the Start door.
//   W3–W4  Start walks to the rally board; A calls rally #1 IN THE
//          UI ("First Horn", colony muster → East Field, 5-min
//          clock, 100 troops).
//   W5     The window lists it: BEING CALLED, caller, where, muster,
//          1/5 joined · 100 troops, the zero clock. FAB badge = 1.
//   W6–W7  Minus folds the window to its tray button; the button
//          restores it whole; the frame ✕ closes it.
//   W8–W9  B: his FAB FLASHES (a rally is being called, he stands
//          outside it). His window lists it; the row opens the
//          per-rally DETAIL window; B joins + checks in THERE.
//   W10    A module-layer WAR rally ("War Horn") through the game's
//          own createRally verb — the window lists both families.
//   W11    A calls rally #2 in the UI ("Second Horn", 30-min clock):
//          three rows at once, states and counts distinct, soonest
//          zero first.
//   W13    HOME GROUND (before the jump moves A's avatar): the
//          ground's Rallies door stands with the count; the window
//          opens over the ground with its rows.
//   W12    The clock is shortened at module layer; the jump fires:
//          First Horn reads IN THE FIELD (no clock), the others
//          still BEING CALLED — state changes reflect in the window.
//   W14    BATTLE BOARD: the guided battle stands in the shell; the
//          rail's Rallies tab opens the window over the board.
//   W15    D (no alliance): Start speaks the gate — one plain line
//          + a GO button that walks to the Alliance hall.
//   W16    Zero JS exceptions across all profiles.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.158 FLOW_CDP_PORT=9788 bun flow-check/rally-window-drive.mjs
// Exit code 0 = every leg passed.
// ===========================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-rally-window/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4761);
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const W = 720, H = 1640;
const PW = "Rallywin1!x2";
const STAMP = Date.now().toString(36);
const USERS = { a: `rallywina${STAMP}`, b: `rallywinb${STAMP}`, c: `rallywinc${STAMP}`, d: `rallywind${STAMP}` };

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[rallywin] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];

// ---------- module-layer ops (same data dir the server writes) ----------
const OPS = "/tmp/rally-window-ops.mjs";
await writeFile(OPS, `
const SITE = ${JSON.stringify(SITE_DIR)};
const store = await import(SITE + "src/game/store.ts");
const auth = await import(SITE + "src/game/auth.ts");
const engine = await import(SITE + "src/game/engine.ts");
const alliances = await import(SITE + "src/game/war/alliances.ts");
const troops = await import(SITE + "src/game/war/troops.ts");
const presence = await import(SITE + "src/game/presence.ts");
const rallies = await import(SITE + "src/game/war/rallies.ts");
const transact = await import(SITE + "src/game/alliance-transact.ts");
const mode = process.argv[2];
const arg = JSON.parse(process.argv[3] ?? "{}");
const PW = ${JSON.stringify(PW)};
async function accountIdFor(username) {
  const accounts = await store.loadAccounts();
  if (accounts[username]) return username;
  throw new Error("no account " + username);
}
async function gameOf(username) {
  const id = await accountIdFor(username);
  const saves = await store.loadAccountSaves(id);
  const st = saves.games[saves.activeGameId];
  return { id, saves, st };
}
async function drainAll() {
  const all = await store.loadAllSaves();
  for (const e of all) await transact.applyAllianceFx(e.saves);
}
if (mode === "mint") {
  const r = await auth.login(arg.user, PW);
  if (!r.ok) throw new Error("mint: " + r.error);
  console.log(JSON.stringify({ token: r.token }));
} else if (mode === "seed") {
  const out = {};
  for (const [k, user] of Object.entries(arg.users)) {
    const su = await auth.signup(user, PW);
    if (!su.ok) throw new Error("signup " + user + ": " + su.error);
    const id = await accountIdFor(user);
    const saves = store.emptySaves();
    const now = Date.now();
    const st = engine.newGame(arg.names[k], "draconians", now);
    st.gameId = arg.gids[k];
    engine.ensureTroops(st, now);
    const secs = { a: { col: 40, row: 40 }, b: { col: 60, row: 40 }, c: { col: 80, row: 40 }, d: { col: 44, row: 44 } };
    st.worldMap = { ...(st.worldMap ?? {}), homeSection: secs[k] };
    if (st.troops?.home?.roster) troops.addCohort(st.troops.home.roster, "bulwark", 600, now);
    presence.recordStand(st, { groundId: "bh-home", groundLabel: arg.names[k], x: arg.stands[k][0], z: arg.stands[k][1], yaw: 0 }, now);
    saves.games[arg.gids[k]] = st; saves.activeGameId = arg.gids[k];
    await store.saveAccountSaves(id, saves);
    out[k] = { account: id, gid: arg.gids[k] };
  }
  const A = await gameOf(arg.users.a);
  // Founding carries a supplies price on current main — the seed
  // stocks the founder's stores, then founds through the game's own
  // verb in its CURRENT signature (createAlliance(state, founder,
  // {name}, now) — rally-check's older 5-arg call is stale).
  A.st.resources = { ...(A.st.resources ?? {}), supplies: 100000 };
  const founded = alliances.createAlliance(A.st, { id: A.st.gameId, name: "Alpha" }, { name: "War Band" }, Date.now());
  if (!founded.ok) throw new Error("createAlliance: " + founded.error);
  const aid = alliances.allianceOf(A.st, A.st.gameId).id;
  A.st.alliances[aid].members.push(
    { colonyId: arg.gids.b, colonyName: "Beta", role: "member", joinedAt: Date.now() },
    { colonyId: arg.gids.c, colonyName: "Gamma", role: "member", joinedAt: Date.now() });
  A.st.waypoints = { "bh-home": { list: [{ id: "wp-east", name: "East Field", x: 500, z: 0 }], activeId: null, next: 2 } };
  await store.saveAccountSaves(A.id, A.saves);
  for (const k of ["b", "c"]) {
    const M = await gameOf(arg.users[k]);
    M.st.alliances = { [aid]: JSON.parse(JSON.stringify(A.st.alliances[aid])) };
    await store.saveAccountSaves(M.id, M.saves);
  }
  console.log(JSON.stringify({ ...out, aid }));
} else if (mode === "warRally") {
  const A = await gameOf(arg.userA);
  const aid = alliances.allianceOf(A.st, A.st.gameId).id;
  const res = rallies.createRally(A.st, { id: A.st.gameId, name: "Alpha" }, aid, {
    name: "War Horn",
    target: { kind: "chorus-site", label: "Ash Choir", zoneId: "z-ash-choir" },
    launchAt: Date.now() + 20 * 60_000,
  }, Date.now());
  if (!res.ok) throw new Error("warRally: " + res.error);
  rallies.syncRallyTo(A.st, res.value, alliances.allianceOf(A.st, A.st.gameId).members.map((m) => m.colonyId));
  await store.saveAccountSaves(A.id, A.saves);
  await drainAll();
  console.log(JSON.stringify({ ok: true, rallyId: res.value.id }));
} else if (mode === "shortenTick") {
  const A = await gameOf(arg.userA);
  const r = rallies.rallyOf(A.st, arg.rallyId);
  if (!r) throw new Error("shortenTick: no rally " + arg.rallyId);
  r.launchAt = Date.now() + 1500;
  await store.saveAccountSaves(A.id, A.saves);
  await new Promise((res) => setTimeout(res, 2200));
  const A2 = await gameOf(arg.userA);
  engine.advance(A2.st, Date.now());
  await store.saveAccountSaves(A2.id, A2.saves);
  await drainAll();
  const A3 = await gameOf(arg.userA);
  const r3 = rallies.rallyOf(A3.st, arg.rallyId);
  console.log(JSON.stringify({ ok: true, state: r3?.state, phase: r3?.muster?.phase }));
} else if (mode === "read") {
  const A = await gameOf(arg.userA);
  const list = Object.values(A.st.rallies ?? {}).map((r) => ({ id: r.id, name: r.name, state: r.state, phase: r.muster?.phase ?? null, pledges: r.pledges.length }));
  console.log(JSON.stringify({ rallies: list }));
}
`);
function ops(mode, arg) {
  const out = execFileSync("bun", [OPS, mode, JSON.stringify(arg)], {
    cwd: SITE_DIR, env: { ...process.env, DATABASE_URL: "", POSTGRES_URL: "" }, encoding: "utf8",
  });
  return JSON.parse(out.trim().split("\n").pop());
}

// ---------- seed ----------
await mkdir(SHOTS, { recursive: true });
for (const f of ["accounts.json", "sessions.json", "password-resets.json", "market.json"]) {
  await rm(`${SITE_DIR}data/${f}`, { force: true });
}
const seed = ops("seed", {
  users: USERS,
  names: { a: "Alpha", b: "Beta", c: "Gamma", d: "Delta" },
  gids: { a: `g${STAMP}a`, b: `g${STAMP}b`, c: `g${STAMP}c`, d: `g${STAMP}d` },
  stands: { a: [0, 0], b: [0, 0], c: [900, 900], d: [0, 0] },
});
leg("seed: four colonies — A/B/C in one alliance, D in none", !!seed.aid, `alliance=${seed.aid}`);

// ---------- server ----------
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 40 && !up; i++) {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/api/health`); up = r.ok; } catch { await sleep(500); }
}
if (!up) { console.error("[rallywin] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.158" } });
await sleep(1500);
const health = await (await fetch(`http://127.0.0.1:${PORT}/api/health`)).json().catch(() => null);
leg("health: serverBuild is the branch HEAD", health?.serverBuild === HEAD, `serverBuild=${health?.serverBuild} HEAD=${HEAD}`);
if (health?.serverBuild !== HEAD) { try { tlsProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} process.exit(2); }
const BASE = `https://${WORLD_HOST}`;
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

// ---------- browser helpers ----------
// ONE browser for the whole drive (the lib's CDP port is a single
// port; the Nov 21 zombie guard rightly refuses a second launch on
// it). Each account gets its own PAGE (target) in the one browser —
// its own JS world, its own window store. localStorage is shared
// per origin, so login() (and any later reload of a page) re-mints
// and re-sets that account's token immediately before navigating.
let browser = null;
let browserProc = null;
async function openProfile(_profileDir) {
  if (!browser) {
    const launched = await launchChrome("/home/hatch/workspace/.rallywin-profile", { worldHost: WORLD_HOST });
    browserProc = launched.proc;
    browser = await CDP.connect(launched.wsUrl);
  }
  const page = await attachPage(browser, "about:blank");
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
    }
  });
  await emulate(page, { width: W, height: H, dpr: 2 });
  await page.send("Page.navigate", { url: `${BASE}/` });
  await sleep(3000);
  return { proc: browserProc, page };
}
// In a one-browser/multi-page rig, only the FRONT page receives
// touch: CDP touch events dispatched to a backgrounded target are
// silently dropped (proven by this drive's W11–W14: reads worked,
// every tap missed, on exactly the pages that were not front).
// Bring the acting page to the front before its legs.
async function front(page) {
  await page.send("Page.bringToFront").catch(() => {});
  await sleep(400);
}
const bodyText = (page) => evaluate(page, `document.body.innerText`).catch(() => "");
async function waitText(page, re, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (re.test(await bodyText(page))) return true;
    await sleep(1200);
  }
  return false;
}
async function tapText(page, re, exact = false) {
  const finder = exact
    ? `new RegExp("^(?:\" + ${JSON.stringify(re.source)} + \")$\", ${JSON.stringify(re.flags)}).test(x.textContent.trim())`
    : `new RegExp(${JSON.stringify(re.source)}, ${JSON.stringify(re.flags)}).test(x.textContent)`;
  const pt = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button, a, [role="button"]')].filter((x) => x.offsetParent);
    const b = bs.find((x) => ${finder});
    if (!b) return null;
    b.scrollIntoView({ block: "center" });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!pt) return false;
  try { await libTap(page, pt.x, pt.y); } catch { return false; }
  return true;
}
async function setInput(page, expr, value) {
  return evaluate(page, `(() => {
    const inp = ${expr};
    if (!inp) return false;
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), "value")?.set ?? Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(inp, ${JSON.stringify(value)});
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    inp.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  })()`).catch(() => false);
}
async function setSelect(page, expr, value) {
  return evaluate(page, `(() => {
    const sel = ${expr};
    if (!sel) return false;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set;
    setter.call(sel, ${JSON.stringify(value)});
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    sel.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  })()`).catch(() => false);
}
async function tapTestId(page, id) {
  // NOTE: no offsetParent check — a position:fixed element (the FAB
  // stack, window frames) reports offsetParent === null in Chrome,
  // which silently refused every FAB tap in this drive's first runs.
  // A sized rect + computed visibility is the honest "standing" test.
  const pt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width && !r.height) return null; const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden") return null; return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!pt) return false;
  try { await libTap(page, pt.x, pt.y); } catch { return false; }
  return true;
}
async function domClick(page, selector) {
  return evaluate(page, `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.scrollIntoView({ block: "center" }); el.click(); return true; })()`).catch(() => false);
}
async function waitTestId(page, id, ms = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const ok = await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
    if (ok) return true;
    await sleep(600);
  }
  return false;
}
async function clearCards(page) {
  for (let i = 0; i < 20; i++) {
    // The AdjutantWatch offer card serves on dwell and stands over
    // the shell's controls (nav + FAB stack included) until put
    // away — dismiss it the way a player does, before anything else.
    if (await tapTestId(page, "adjutant-watch-close")) { await sleep(700); continue; }
    const txt = await bodyText(page);
    if (/Choose your language/i.test(txt)) { await tapText(page, /English/i); await sleep(500); await tapText(page, /Continue/, true); await sleep(1200); continue; }
    if (/Got it/.test(txt)) { await tapText(page, /Got it/, true); await sleep(500); continue; }
    if (/ONE DUTY REMAINS/.test(txt)) { await tapText(page, /Later/, true); await sleep(700); continue; }
    if (/FIRST VISIT/i.test(txt)) { if (!(await tapText(page, /✕/, true))) await tapText(page, /Next/); await sleep(800); continue; }
    if (/Skip intro/i.test(txt)) { await tapText(page, /Skip intro/i); await sleep(900); continue; }
    if (await tapTestId(page, "adjutant-meet-skip")) { await sleep(900); continue; }
    if (await tapTestId(page, "adjutant-meet-done")) { await sleep(900); continue; }
    if (await tapTestId(page, "adjutant-meet-next")) { await sleep(700); continue; }
    return;
  }
}
async function login(page, user, colonyRe) {
  const m = ops("mint", { user });
  if (!m?.token) { console.log("[rallywin] mint failed for", user); return false; }
  for (let i = 0; i < 20; i++) {
    const o = await evaluate(page, `location.origin`).catch(() => "");
    if (String(o).startsWith("https://")) break;
    await sleep(700);
  }
  await evaluate(page, `localStorage.setItem('deepspace_session_token', ${JSON.stringify(m.token)})`).catch(() => {});
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await front(page);
  await sleep(2500);
  const lt0 = Date.now();
  while (Date.now() - lt0 < 90000) {
    await clearCards(page);
    const txt = await bodyText(page);
    if (colonyRe.test(txt) && !/Skip intro/i.test(txt) && !/Choose your language/i.test(txt)) {
      await sleep(1600);
      const txt2 = await bodyText(page);
      if (colonyRe.test(txt2) && !/Choose your language/i.test(txt2)) return true;
    }
    await sleep(1000);
  }
  console.log("[rallywin] login debug tail:", (await bodyText(page)).replace(/\s+/g, " ").slice(0, 300));
  return false;
}
async function clearFilm(page) {
  // The prologue film can serve AFTER the shell already reads as
  // loaded (rally-check's named trap — its inset-0 overlay eats every
  // tap aimed under it, the FAB stack included). Clear it before any
  // leg that expects the shell, the way a player would.
  for (let i = 0; i < 16; i++) {
    const txt = await bodyText(page);
    if (!/Skip intro/i.test(txt)) return;
    await tapText(page, /Skip intro/i);
    await sleep(900);
  }
}
async function setDials(page) {
  await evaluate(page, `(() => { try {
    const raw = localStorage.getItem('dse.device.v1');
    const rec = raw ? JSON.parse(raw) : {};
    rec.hudScale = 0.3; rec.hudText = 0.3;
    localStorage.setItem('dse.device.v1', JSON.stringify(rec));
  } catch {} return true; })()`).catch(() => {});
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(3000);
  await clearCards(page);
  await clearFilm(page);
  await clearCards(page);
}
async function tapNav(page, label) {
  // The bottom NAV's tab — scoped to <nav> (or the bottom band) so a
  // same-named scene hotspot ("Alliance Hall" on the Cradle scene)
  // can never take the tap instead, which is exactly what a bare
  // text search did to this drive's W11. The nav row SCROLLS: from
  // the Alliance tab, Cradle sits off-screen left (negative x) — so
  // scroll the tab into view first, settle, then tap its center,
  // and refuse a center that is still outside the viewport.
  const find = `(() => {
    const vis = (x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const inNav = [...document.querySelectorAll('nav button, nav a')].filter(vis);
    let b = inNav.find((x) => x.textContent.trim().startsWith(${JSON.stringify(label)}));
    if (!b) {
      b = [...document.querySelectorAll('button, a')].filter((x) => vis(x) && x.textContent.trim().startsWith(${JSON.stringify(label)}) && x.getBoundingClientRect().y > innerHeight * 0.86)[0];
    }
    return b ?? null;
  })()`;
  const scrolled = await evaluate(page, `(() => { const b = ${find}; if (!b) return false; b.scrollIntoView({ block: "nearest", inline: "center" }); return true; })()`).catch(() => false);
  if (!scrolled) return false;
  await sleep(400);
  const pt = await evaluate(page, `(() => { const b = ${find}; if (!b) return null; const r = b.getBoundingClientRect(); const cx = r.x + r.width / 2, cy = r.y + r.height / 2; if (cx < 0 || cx > innerWidth || cy < 0 || cy > innerHeight) return null; return { x: cx, y: cy }; })()`).catch(() => null);
  if (!pt) return false;
  try { await libTap(page, pt.x, pt.y); } catch { return false; }
  return true;
}
async function panelInDom(page) {
  return evaluate(page, `(() => { const p = document.querySelector('[data-testid="rally-muster-panel"]'); if (!p) return false; p.scrollIntoView({ block: "start" }); return true; })()`).catch(() => false);
}
async function gotoAlliance(page) {
  await clearCards(page);
  for (let i = 0; i < 12; i++) {
    if (await panelInDom(page)) { await sleep(800); return true; }
    const txt = await bodyText(page);
    if (/Got it/.test(txt)) { await tapText(page, /Got it/, true); await sleep(600); }
    if (/FIRST VISIT/i.test(txt)) {
      if (!(await tapText(page, /✕/, true))) await tapText(page, /Next/);
      await sleep(1000);
      continue;
    }
    const navTapped = await tapNav(page, "Alliance");
    if (process.env.RALLYWIN_DEBUG_NAV) {
      const st = await evaluate(page, `({ watch: !!document.querySelector('[data-testid="adjutant-watch-close"]'), panel: !!document.querySelector('[data-testid="rally-muster-panel"]'), fab: !!document.querySelector('[data-testid="rallies-fab"]') })`).catch((e) => "EVAL-ERR " + String(e.message).slice(0, 80));
      console.log(`[rallywin] gotoAlliance try ${i + 1}: navTapped=${navTapped} state=${JSON.stringify(st)}`);
    }
    await sleep(1500);
  }
  return panelInDom(page);
}
const winText = (page) => evaluate(page, `document.querySelector('[data-testid="rallies-window-body"]')?.innerText ?? ""`).catch(() => "");
async function openRalliesWindow(page) {
  if (await waitTestId(page, "rallies-window-body", 1500)) return true;
  // Up to three honest attempts, clearing whatever stands over the
  // shell before each (film, cards) — a tap eaten by an overlay is a
  // rig miss, not a product verdict.
  for (let i = 0; i < 3; i++) {
    await clearCards(page);
    await clearFilm(page);
    const tapped = await tapTestId(page, "rallies-fab");
    await sleep(1200);
    const probeState = await evaluate(page, `({ frame: !!document.querySelector('[data-testid="window-rallies"]'), body: !!document.querySelector('[data-testid="rallies-window-body"]'), tray: !!document.querySelector('[data-testid="window-tray-rallies::rallies"]') })()`).catch(() => null);
    console.log(`[rallywin] open attempt ${i + 1}: tapped=${tapped} state=${JSON.stringify(probeState)}`);
    if (await waitTestId(page, "rallies-window-body", 6000)) return true;
  }
  return false;
}
const shot = async (page, name) => { try { await screenshot(page, `${SHOTS}${name}.png`); } catch {} };
// Leave a ground the way the player does — the ground's own exit
// button — and wait for the shell's FAB stack to stand again.
async function exitGroundToShell(page) {
  if (await waitTestId(page, "rallies-fab", 1500)) return true;
  // The ground's own exit is the door in the world: when the hero
  // stands at it, the loop offers "Step through the door".
  await tapTestId(page, "ground-door-step");
  await sleep(1500);
  if (await evaluate(page, `!!document.querySelector('[data-testid="rallies-fab"]')`).catch(() => false)) return true;
  await tapText(page, /Back to the Cradle|Exit|Leave|Step through the door/i);
  const t0 = Date.now();
  while (Date.now() - t0 < 30000) {
    if (await evaluate(page, `!!document.querySelector('[data-testid="rallies-fab"]')`).catch(() => false)) return true;
    await sleep(1200);
  }
  return false;
}
// Open the Rallies window from whichever surface the player stands
// on: the shell FAB, or a ground's Rallies door.
async function openWindowAnySurface(page) {
  if (await openRalliesWindow(page)) return "fab";
  if (await waitTestId(page, "ground-rallies-open", 4000)) {
    await tapTestId(page, "ground-rallies-open");
    if (await waitTestId(page, "rallies-window-body", 8000)) return "ground-door";
  }
  return null;
}

// ---------- the drive ----------
const profA = `/home/hatch/workspace/.rallywin-profile`;
const profB = profA;
const profD = profA;
await rm(profA, { recursive: true, force: true });

const A = await openProfile(profA);
leg("W1: A logs in", await login(A.page, USERS.a, /Alpha|Cradle|Alliance/i));
await setDials(A.page);
const fabA = await evaluate(A.page, `(() => { const el = document.querySelector('[data-testid="rallies-fab"]'); return el ? { standing: el.getAttribute('data-standing'), calling: el.getAttribute('data-calling') } : null; })()`).catch(() => null);
leg("W1: the 📯 FAB stands on the shell, quiet, count 0", !!fabA && fabA.standing === "0" && fabA.calling === "no", JSON.stringify(fabA));

// W2 — the empty state, in Hans's words.
const w2open = await openRalliesWindow(A.page);
if (!w2open) {
  const diag = await evaluate(A.page, `(() => {
    const el = document.querySelector('[data-testid="rallies-fab"]');
    const r = el?.getBoundingClientRect();
    const top = r ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null;
    const chain = [];
    let n = top;
    while (n && chain.length < 6) { chain.push((n.getAttribute?.('data-testid') || n.tagName) + '|' + String(n.className ?? '').slice(0, 70)); n = n.parentElement; }
    return { fabRect: r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null, chain, frame: !!document.querySelector('[data-testid="window-rallies"]'), tail: document.body.innerText.replace(/\\s+/g, ' ').slice(-260) };
  })()`).catch((e) => String(e));
  console.log("[rallywin] W2 DIAG:", JSON.stringify(diag, null, 1));
  await shot(A.page, "00-w2-diag");
}
leg("W2: the Rallies window opens from the FAB", w2open);
if (process.env.RALLYWIN_DEBUG_W2) {
  console.log("[rallywin] DEBUG W2 stop. exceptions:", exceptions.slice(0, 5).join(" | ") || "(none)");
  try { A.proc.kill("SIGKILL"); } catch {}
  process.exit(0);
}
await sleep(800);
const emptyTxt = await winText(A.page);
leg("W2: empty state — no rallies being called, none going on, start one invited",
  /No rallies are being called/.test(emptyTxt) && /No rallies are going on/.test(emptyTxt) && /Go ahead and start one/.test(emptyTxt),
  emptyTxt.replace(/\s+/g, " ").slice(0, 160));
leg("W2: the Start door stands in the empty window", await waitTestId(A.page, "rallies-window-start", 3000));
await shot(A.page, "01-empty-window");

// W3 — Start walks to the board where creation lives.
await tapTestId(A.page, "rallies-window-start");
await sleep(1200);
leg("W3: Start closes the window and lands on the rally board", await panelInDom(A.page));

// W4 — A calls rally #1 in the UI.
const panel = `[data-testid="rally-muster-panel"]`;
await setInput(A.page, `document.querySelector('${panel} [aria-label="Rally name"]')`, "First Horn");
await setSelect(A.page, `document.querySelector('${panel} [data-testid="rally-target-select"]')`, `wp:bh-home:wp-east`);
await setSelect(A.page, `[...document.querySelectorAll('${panel} select')][4]`, "10");
await setInput(A.page, `[...document.querySelectorAll('${panel} input[type="number"]')][2]`, "100");
await clearCards(A.page);
await domClick(A.page, '[data-testid="rally-confirm-location"]');
await waitTestId(A.page, "rally-create", 8000);
await clearCards(A.page);
await domClick(A.page, '[data-testid="rally-create"]');
await sleep(3000);
const created1 = await waitText(A.page, /First Horn/, 20000);
leg("W4: A calls 'First Horn' in the UI (10-min clock, 100 troops)", created1);
await shot(A.page, "02-board-first-horn");
// read the rally id off the board detail
await tapText(A.page, /Open/, true);
await sleep(1500);
const rally1Id = await evaluate(A.page, `(() => { const el = document.querySelector('[data-testid^="rally-detail-"]'); return el ? el.getAttribute('data-testid').slice('rally-detail-'.length) : null; })()`).catch(() => null);
leg("W4: the board's detail stands for First Horn", !!rally1Id, `rally=${rally1Id}`);

// W5 — the window lists it, ledger lines and all.
leg("W5: the window reopens", await openRalliesWindow(A.page));
await sleep(800);
const row1 = await winText(A.page);
leg("W5: row reads CALLER / WHERE / MUSTER / JOINED with the zero clock",
  /First Horn/.test(row1) && /Being called/i.test(row1) && /Caller:\s*Alpha/.test(row1) && /East Field/.test(row1) &&
  /1\/5 joined · 100 troops/.test(row1) && /Zero in/.test(row1) && /you're in/.test(row1),
  row1.replace(/\s+/g, " ").slice(0, 240));
const fabA2 = await evaluate(A.page, `document.querySelector('[data-testid="rallies-fab"]')?.getAttribute('data-standing')`).catch(() => null);
leg("W5: the FAB badge counts the standing rally", fabA2 === "1", `standing=${fabA2}`);
await shot(A.page, "03-window-one-calling");

// W6 — minus folds it to the tray button; the button restores it.
await tapTestId(A.page, "window-min-rallies::rallies");
await sleep(900);
const folded = await evaluate(A.page, `!!document.querySelector('[data-testid="window-tray-rallies::rallies"]') && !document.querySelector('[data-testid="rallies-window-body"]')`).catch(() => false);
leg("W6: minus folds the window ALL the way to its tray button", folded === true);
await shot(A.page, "04-minimized");
await tapTestId(A.page, "window-tray-rallies::rallies");
await sleep(900);
const restored = await winText(A.page);
leg("W6: the tray button restores the window with its rows", /First Horn/.test(restored));

// W7 — the frame ✕ closes it.
await tapTestId(A.page, "window-close-rallies::rallies");
await sleep(900);
const closedGone = await evaluate(A.page, `!document.querySelector('[data-testid="rallies-window-body"]')`).catch(() => false);
leg("W7: the frame ✕ closes the window", closedGone === true);

// W8 — B: the FAB flashes for a call he stands outside.
const B = await openProfile(profB);
leg("W8: B logs in", await login(B.page, USERS.b, /Beta|Cradle|Alliance/i));
await setDials(B.page);
const fabB = await evaluate(B.page, `(() => { const el = document.querySelector('[data-testid="rallies-fab"]'); return el ? { standing: el.getAttribute('data-standing'), calling: el.getAttribute('data-calling'), cls: el.className } : null; })()`).catch(() => null);
leg("W8: B's FAB flashes — a rally is being called and he is outside it",
  !!fabB && fabB.calling === "yes" && /report-blink/.test(fabB.cls) && fabB.standing === "1",
  JSON.stringify(fabB));
await shot(B.page, "05-b-flash");

// W9 — B's window lists it; the row opens the DETAIL window; B joins + checks in there.
leg("W9: B's window opens with First Horn listed", await openRalliesWindow(B.page));
await sleep(800);
const rowB = await winText(B.page);
leg("W9: B's row is not his and he is not in it", /First Horn/.test(rowB) && !/you're in/.test(rowB), rowB.replace(/\s+/g, " ").slice(0, 160));
const rowIdAttr = rally1Id;
await tapTestId(B.page, `rallies-window-row-${rowIdAttr}`);
await sleep(1800);
const detailUp = await waitTestId(B.page, `rally-detail-${rowIdAttr}`, 10000);
leg("W9: the row opens the per-rally DETAIL window", detailUp);
const detailFrame = `[data-testid="window-rally"]`;
await setInput(B.page, `document.querySelector('${detailFrame} [data-testid^="rally-detail-"] input[type="number"]')`, "60");
await clearCards(B.page);
const joinTapped = await evaluate(B.page, `(() => { const f = document.querySelector('${detailFrame}'); if (!f) return false; const b = [...f.querySelectorAll('button')].find((x) => /Join rally/.test(x.textContent)); if (!b) return false; b.scrollIntoView({ block: "center" }); b.click(); return true; })()`).catch(() => false);
leg("W9: B taps Join rally in the detail window", joinTapped === true);
let joinedB = false;
{
  const t0 = Date.now();
  while (Date.now() - t0 < 45000 && !joinedB) {
    const t = await evaluate(B.page, `document.querySelector('[data-testid="window-rally"]')?.innerText ?? ""`).catch(() => "");
    joinedB = /Beta/.test(t) && /60/.test(t) && /Alpha/.test(t);
    if (!joinedB) await sleep(1200);
  }
}
leg("W9: the roster in the window shows BOTH members' forces", joinedB);
await tapTestId(B.page, "rally-arrive");
const checkedIn = await waitText(B.page, /at the muster/, 30000);
leg("W9: B checks in at the muster from the window", checkedIn);
await shot(B.page, "06-b-joined-detail");

// W10 — a WAR rally through the game's own verb joins the list.
const war = ops("warRally", { userA: USERS.a });
leg("W10: 'War Horn' called at module layer through createRally", war.ok === true, `rally=${war.rallyId}`);

// W11 — A calls rally #2 in the UI; three rows stand at once.
// First a full reload of A's page: B's join (W9) moved the canonical
// rally record, and A's client must re-read the world before it
// acts again — the refresh a player's own session gets by playing.
{
  const mA = ops("mint", { user: USERS.a });
  await evaluate(A.page, `localStorage.setItem('deepspace_session_token', ${JSON.stringify(mA.token)})`).catch(() => {});
}
await A.page.send("Page.navigate", { url: `${BASE}/play` });
await front(A.page);
await sleep(3500);
await clearCards(A.page);
await clearFilm(A.page);
leg("W11: A returns to the board", await gotoAlliance(A.page));
await setInput(A.page, `document.querySelector('${panel} [aria-label="Rally name"]')`, "Second Horn");
// The reload reset the form (the W4 recipe for the target). And the
// side flips to DEFENDER: the game's one-hammer law refuses a second
// INVADING rally on a section that already holds one (First Horn
// stands on East Field's section — a section is a full mile, so the
// colony point is the same section too). The other side may answer.
await setSelect(A.page, `document.querySelector('${panel} [data-testid="rally-target-select"]')`, `wp:bh-home:wp-east`);
await setSelect(A.page, `[...document.querySelectorAll('${panel} select')][1]`, "defender");
await setSelect(A.page, `[...document.querySelectorAll('${panel} select')][4]`, "30");
await setInput(A.page, `[...document.querySelectorAll('${panel} input[type="number"]')][2]`, "50");
await clearCards(A.page);
const confirmClicked = await domClick(A.page, '[data-testid="rally-confirm-location"]');
const createStood = await waitTestId(A.page, "rally-create", 8000);
await clearCards(A.page);
const createClicked = await domClick(A.page, '[data-testid="rally-create"]');
await sleep(3000);
const secondMade = await waitText(A.page, /Second Horn/, 20000);
if (!secondMade) {
  const serverSide = ops("read", { userA: USERS.a });
  const diag = await evaluate(A.page, `(() => { const p = document.querySelector('[data-testid="rally-muster-panel"]'); return { panel: !!p, confirm: !!document.querySelector('[data-testid="rally-confirm-location"]'), create: !!document.querySelector('[data-testid="rally-create"]'), selects: p ? p.querySelectorAll('select').length : 0, numbers: p ? p.querySelectorAll('input[type="number"]').length : 0, tail: (p?.innerText ?? document.body.innerText).replace(/\\s+/g, ' ').slice(0, 420) }; })()`).catch((e) => String(e));
  console.log(`[rallywin] W11 DIAG: confirmClicked=${confirmClicked} createStood=${createStood} createClicked=${createClicked} server=${JSON.stringify(serverSide)} panel=${JSON.stringify(diag)}`);
  await shot(A.page, "06b-w11-diag");
}
leg("W11: A calls 'Second Horn' in the UI", secondMade);
leg("W11: the window reopens", await openRalliesWindow(A.page));
await sleep(1000);
const rows3 = await evaluate(A.page, `[...document.querySelectorAll('[data-testid^="rallies-window-row-"]')].map((el) => el.innerText.replace(/\\s+/g, " "))`).catch(() => []);
leg("W11: three rows at once — both families, distinct counts, soonest zero first",
  rows3.length === 3 && /First Horn/.test(rows3[0]) && /2\/5 joined · 160 troops/.test(rows3[0]) &&
  /War Horn/.test(rows3[1]) && /Ash Choir/.test(rows3[1]) && /0 joined · 0 troops/.test(rows3[1]) &&
  /Second Horn/.test(rows3[2]) && /1\/5 joined · 50 troops/.test(rows3[2]),
  JSON.stringify(rows3).slice(0, 300));
if (process.env.RALLYWIN_DEBUG_W11) {
  console.log("[rallywin] DEBUG W11 stop. exceptions:", exceptions.slice(0, 5).join(" | ") || "(none)");
  try { A.proc.kill("SIGKILL"); } catch {}
  process.exit(0);
}
await shot(A.page, "07-window-three-rows");
// the war row's door: it walks to the board where the war board stands.
await tapTestId(A.page, `rallies-window-row-${war.rallyId}`);
await sleep(1500);
const warBoard = await evaluate(A.page, `(() => { const b = document.querySelector('[data-testid="alliance-rally"]'); return b ? /War Horn/.test(b.innerText) : false; })()`).catch(() => false);
leg("W11: the war row's door lands on the board, War Horn standing on it", warBoard === true && await evaluate(A.page, `!document.querySelector('[data-testid="rallies-window-body"]')`).catch(() => false));

// W13 — home ground FIRST (before the jump moves A's avatar to the
// field): the door stands, the window opens over the ground.
await clearCards(A.page);
await clearFilm(A.page);
await tapNav(A.page, "Cradle");
await sleep(1500);
// The Cradle scene (and its door slot) can take a while to stand,
// and the watch card re-serves on dwell — poll for the door,
// putting the adjutant away each round, the way a player would.
let doorStood = false;
for (let i = 0; i < 18 && !doorStood; i++) {
  doorStood = await evaluate(A.page, `!!document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')`).catch(() => false);
  if (!doorStood) {
    await tapTestId(A.page, "adjutant-watch-close");
    if (i === 8) await tapNav(A.page, "Cradle");
    await sleep(2500);
  }
}
const doorPt = await evaluate(A.page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
if (doorPt) { try { await libTap(A.page, doorPt.x, doorPt.y); } catch {} }
const groundUp = await waitTestId(A.page, "home-ground-page", 45000);
if (!groundUp) {
  const diag = await evaluate(A.page, `({ doorStood: ${JSON.stringify(doorStood)}, doorPt: ${JSON.stringify(doorPt)}, tail: document.body.innerText.replace(/\\s+/g, ' ').slice(-240) })`).catch((e) => String(e));
  console.log("[rallywin] W13 DIAG:", JSON.stringify(diag));
  await shot(A.page, "09b-w13-diag");
}
leg("W13: A stands on his home ground", groundUp);
if (groundUp) {
  await sleep(2500);
  await clearCards(A.page);
  await clearFilm(A.page);
  const gDoor = await evaluate(A.page, `(() => { const el = document.querySelector('[data-testid="ground-rallies-open"]'); return el ? { standing: el.getAttribute('data-standing'), calling: el.getAttribute('data-calling') } : null; })()`).catch(() => null);
  leg("W13: the ground's Rallies door stands with the standing count", !!gDoor && gDoor.standing === "3", JSON.stringify(gDoor));
  await tapTestId(A.page, "ground-rallies-open");
  const overGround = await waitTestId(A.page, "rallies-window-body", 10000);
  const gTxt = await winText(A.page);
  leg("W13: the window opens OVER the ground with its rows", overGround && /First Horn/.test(gTxt) && /Second Horn/.test(gTxt));
  await shot(A.page, "09-ground-window");
  await tapTestId(A.page, "window-close-rallies::rallies");
  await sleep(700);
  // Leaving a ground means walking the hero to the door in the
  // world (NO DEATH-DODGE — no HUD exit exists, by the owner's law);
  // this rig does not walk heroes, so the exit is graded NOT
  // REACHED, named plainly. The attempt still runs — if a hero ever
  // spawns within the door's reach, the step prompt completes it.
  const exited = await exitGroundToShell(A.page);
  leg("W13: A leaves the ground through its own exit, back to the shell", exited,
    exited ? "" : "NOT REACHED — rig does not walk the hero to the exit door; the drive leaves by reload (W12), the window's ground proof is the two legs above");
} else {
  leg("W13: the ground's Rallies door stands with the standing count", false, "ground never stood — door NOT REACHED");
  leg("W13: the window opens OVER the ground with its rows", false, "NOT REACHED");
  leg("W13: A leaves the ground through its own exit, back to the shell", false, "NOT REACHED");
}

// W12 — shorten First Horn's clock at module layer; the jump fires.
// After the jump A's avatar stands on the rally field, so the reload
// may land him on that ground instead of the shell — the window must
// open from whichever surface he stands on.
const tick = ops("shortenTick", { userA: USERS.a, rallyId: rally1Id });
leg("W12: module read — First Horn jumped (launched / field)", tick.state === "launched" && tick.phase === "field", JSON.stringify(tick));
// Shared-origin storage: B logged in after A, so re-seat A's own
// token before reloading A's page (the one-browser rig discipline).
{
  const mA = ops("mint", { user: USERS.a });
  await evaluate(A.page, `localStorage.setItem('deepspace_session_token', ${JSON.stringify(mA.token)})`).catch(() => {});
}
await A.page.send("Page.navigate", { url: `${BASE}/play` });
await front(A.page);
await sleep(3500);
await clearCards(A.page);
const w12via = await openWindowAnySurface(A.page);
if (!w12via) {
  const diag = await evaluate(A.page, `({ fab: !!document.querySelector('[data-testid="rallies-fab"]'), gdoor: !!document.querySelector('[data-testid="ground-rallies-open"]'), ground: !!document.querySelector('[data-testid="home-ground-page"]'), tail: document.body.innerText.replace(/\\s+/g, ' ').slice(-240) })`).catch((e) => String(e));
  console.log("[rallywin] W12 DIAG:", JSON.stringify(diag));
  await shot(A.page, "08b-w12-diag");
}
leg("W12: the window reopens after the jump", !!w12via, `via=${w12via}`);
await sleep(1000);
const rowsAfter = await evaluate(A.page, `[...document.querySelectorAll('[data-testid^="rallies-window-row-"]')].map((el) => el.innerText.replace(/\\s+/g, " "))`).catch(() => []);
const firstRow = rowsAfter.find((r) => /First Horn/.test(r)) ?? "";
const secondRow = rowsAfter.find((r) => /Second Horn/.test(r)) ?? "";
leg("W12: First Horn reads IN THE FIELD with no clock; Second Horn still BEING CALLED",
  /In the field/i.test(firstRow) && !/Zero in/.test(firstRow) && /Being called/i.test(secondRow) && /Zero in/.test(secondRow),
  JSON.stringify(rowsAfter).slice(0, 300));
await shot(A.page, "08-window-after-jump");
await tapTestId(A.page, "window-close-rallies::rallies");
await sleep(700);
await exitGroundToShell(A.page);

// W14 — battle board: guided battle in the shell, rail tab, window over the board.
await clearCards(A.page);
await clearFilm(A.page);
await tapTestId(A.page, "battles-fab");
const offerUp = await waitTestId(A.page, "battles-window-offer", 10000);
if (offerUp) {
  await tapTestId(A.page, "battles-window-offer");
  const sceneUp = await waitTestId(A.page, "battle-scene-close", 45000);
  leg("W14: the guided battle stands on the board", sceneUp);
  if (sceneUp) {
    await sleep(2000);
    const railUp = await waitTestId(A.page, "rail-tab-rallies", 10000);
    leg("W14: the battle rail carries the Rallies tab", railUp);
    if (railUp) {
      await tapTestId(A.page, "rail-tab-rallies");
      const overBoard = await waitTestId(A.page, "rallies-window-body", 10000);
      const bTxt = await winText(A.page);
      leg("W14: the window opens OVER the battle board with its rows", overBoard && /First Horn/.test(bTxt));
      await shot(A.page, "10-battle-window");
      await tapTestId(A.page, "window-close-rallies::rallies");
      await sleep(700);
    } else {
      leg("W14: the window opens OVER the battle board with its rows", false, "rail tab NOT REACHED");
    }
    await tapTestId(A.page, "battle-scene-close");
    await sleep(2500);
  } else {
    leg("W14: the battle rail carries the Rallies tab", false, "battle scene NOT REACHED");
    leg("W14: the window opens OVER the battle board with its rows", false, "NOT REACHED");
  }
} else {
  leg("W14: the guided battle stands on the board", false, "guided offer NOT REACHED on this account");
  leg("W14: the battle rail carries the Rallies tab", false, "NOT REACHED");
  leg("W14: the window opens OVER the battle board with its rows", false, "NOT REACHED");
  await tapTestId(A.page, "window-close-battles::battles");
  await sleep(700);
}

// W15 — D: no alliance. The gate speaks, the GO button walks.
const D = await openProfile(profD);
leg("W15: D logs in", await login(D.page, USERS.d, /Delta|Cradle/i));
await setDials(D.page);
leg("W15: D's window opens on the empty state", await openRalliesWindow(D.page));
await sleep(800);
await tapTestId(D.page, "rallies-window-start");
await sleep(900);
const gateUp = await waitTestId(D.page, "rallies-window-gate", 6000);
const gateTxt = await evaluate(D.page, `document.querySelector('[data-testid="rallies-window-gate"]')?.innerText ?? ""`).catch(() => "");
leg("W15: Start speaks the gate in one plain line, GO beside it",
  gateUp && /inside an alliance/.test(gateTxt) && /Go to the Alliance hall/.test(gateTxt),
  gateTxt.replace(/\s+/g, " ").slice(0, 160));
await shot(D.page, "11-d-gate");
await tapTestId(D.page, "rallies-window-gate-go");
await sleep(2500);
const dLanded = await bodyText(D.page);
leg("W15: GO walks D to the Alliance hall (founding stands there)",
  /Alliance/.test(dLanded) && (await evaluate(D.page, `!document.querySelector('[data-testid="rallies-window-body"]')`).catch(() => false)),
  dLanded.replace(/\s+/g, " ").slice(0, 120));

// W16 — silence is the last gate.
leg("W16: zero JS exceptions across all profiles", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));

console.log(`\n[rallywin] ${results.filter((r) => r.ok).length}/${results.length} legs PASS`);
try { A.proc.kill("SIGKILL"); } catch {}
try { B.proc.kill("SIGKILL"); } catch {}
try { D.proc.kill("SIGKILL"); } catch {}
process.exit(failures ? 1 : 0);
