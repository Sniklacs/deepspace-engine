// ============================================================================\
// BATTLE SETTINGS-DOOR CHECK — the owner's Nov 8 2026 ~22:55 EST order,
// driven at phone size (412x915, touch) against a local build of THIS
// tree:
//
//   "Can I get settings on the board so I can readjust sizes of shit
//    like we talked about — I talked about a settings icon."
//
// The Settings door stood on the shell ribbon and the ground rail, but
// the fullscreen battle board had no road to the dials. The legs:
//
//   A0 · FOUNDED — a fresh player founded and in game (the stamp
//        assertion below has already proven the server is THIS tree).
//   A1 · ENTER THE BOARD — Arena → Proving ground → "Watch practice
//        battle": the fullscreen scene stands, the battle probe reads.
//   A2 · THE TAB STANDS — the side rail carries a Settings tab: the
//        word "Settings" on it, >=44px, its center uncovered
//        (elementFromPoint), rail tabs at the design size (48x52).
//   A3 · THE SHEET STANDS OVER THE BATTLE — tap the tab: the Settings
//        sheet is up (its HUD scale slider present), the point at the
//        tab's own center now hit-tests to the SHEET (the layering
//        verdict, on glass), the battle root is still mounted, and the
//        battle clock (probe ui tS) keeps ADVANCING under the sheet —
//        nothing paused, nothing reset.
//   A4 · THE DIALS BITE ON THE BOARD — in the sheet: HUD scale -> 1.5,
//        HUD text -> 1.4. Read back off the board itself, sheet still
//        open: the settings tab's box is 72x78, its icon 21px, the
//        mode pill's words 15px, the radar 222px; the device record
//        carries the dials.
//   A5 · CLOSE RETURNS TO THE SAME BATTLE — backdrop tap closes the
//        sheet; the scene id is the same, the clock never rewound, the
//        tab stands again at its dial size, uncovered.
//   A6 · REOPEN + CLOSE AGAIN CLEAN — the door works twice; no JS
//        exceptions anywhere in the run.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.23 FLOW_TLS_PORT=443 \
//   FLOW_CDP_PORT=9741 FLOW_PORT=4873 NO_PROXY=127.0.0.23,127.0.0.1,localhost \
//   bun flow-check/battle-settings-door-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================\
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-battle-settings-door/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4873);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const STAMP = String(Date.now()).slice(-6);
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-battle-settings-door";
const ACCOUNT = `BattleSettings${STAMP}`;
const PW = "Settings!Pass2026x";

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[battle-settings-door] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) { try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {} }
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

// ---------- DOM helpers (house style, from settings-door-check) ----------
const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 160) };
})()`);
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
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
const setRange = (testid, value) => evaluate(page, `(() => {
  const inp = document.querySelector('[data-testid="${testid}"]');
  if (!inp) return false;
  inp.scrollIntoView({ block: 'center' });
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(String(value))});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`).catch(() => null);
const deviceRec = () => evaluate(page, `(() => { try { return JSON.parse(localStorage.getItem('dse.device.v1') || 'null'); } catch { return null; } })()`).catch(() => null);
const probe = (expr) => evaluate(page, `(() => {
  const p = window.__unboundBattleProbe;
  if (!p) return null;
  return (${expr})(p);
})()`).catch(() => null);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[battle-settings-door] waitFor TIMEOUT: ${label}`);
  return null;
}
async function waitReady(ms = 180000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));

// ---------- boot (house pattern; stamp assertion before any leg) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[battle-settings-door] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[battle-settings-door] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  const bindIp = process.env.FLOW_BIND_IP || "127.0.0.1";
  const tlsPort = Number(process.env.FLOW_TLS_PORT || 443);
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(tlsPort, bindIp); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[battle-settings-door] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[battle-settings-door] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
{
  const myHead = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
  if (!shellHealth || shellHealth.serverBuild !== myHead) {
    console.error(`[battle-settings-door] FATAL: the server on ${LOCAL_BASE} is not this tree (health serverBuild=${shellHealth?.serverBuild ?? "?"} vs HEAD ${myHead}) — port collision; pick free ports and rerun.`);
    serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); process.exit(2);
  }
  console.log(`[battle-settings-door] stamp verified: the answering server is this tree @ ${myHead}`);
}
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

// ---------- the founding choreography (settings-door-check's road) ----------
async function foundColony(account, colonyName) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const firstReady = await waitReady(180000);
  if (!firstReady) return false;
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (b) { await T(b.x, b.y); await sleep(5000); }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(3000); }
  }
  const pts = await planetPoints().catch(() => null);
  if (pts && pts.length) {
    const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
    await T(pick.x, pick.y);
    await sleep(2800);
    const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
    if (claim) { await T(claim.x, claim.y); await sleep(3000); }
  }
  t = await bodyText();
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
    for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await T(got.x, got.y); await sleep(900); }
    const race = await findBtn(/draconian/i);
    if (race) { await T(race.x, race.y); await sleep(1000); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, colonyName);
    await sleep(500);
    for (let attempt = 0; attempt < 3; attempt++) {
      const fb = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i);
      if (!fb) break;
      await T(fb.x, fb.y); await sleep(6000);
      if (await inGame()) break;
    }
  }
  return inGame();
}
/** Walk off whatever the door sequence stands up (film / meet / guided
 *  battle) the way a player would — Skip buttons, then the battle's own
 *  Exit — until the shell stands clear. */
async function settleShell() {
  // The film must go FIRST: the shell's nav exists in the DOM under the
  // prologue overlay, so a bare inGame() read passes while the film
  // still stands (convicted on run 1's a1 frame — the film over the
  // shell, settle "passed"). A standing Skip always wins the round.
  for (let round = 0; round < 24; round++) {
    const skip = await findBtn(/Skip/i).catch(() => null);
    if (skip && !skip.disabled) { await T(skip.x, skip.y); await sleep(1500); continue; }
    const closeBtn = await byTestId("battle-scene-close").catch(() => null);
    if (closeBtn && !closeBtn.covered) { await T(closeBtn.x, closeBtn.y); await sleep(1800); continue; }
    const next = await findBtn(/Next|Continue|Got it/i).catch(() => null);
    if (next && !next.disabled) { await T(next.x, next.y); await sleep(1500); continue; }
    if (await inGame()) {
      // one more beat: a card may still stand over the shell
      await sleep(1200);
      const skipLate = await findBtn(/Skip/i).catch(() => null);
      if (!skipLate && (await inGame())) return true;
    }
    await sleep(1200);
  }
  return inGame();
}

// ---------- the run ----------
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
});
await emulate(page, { width: 412, height: 915, dpr: 2 });
try {
  const founded = await foundColony(ACCOUNT, "Battle Settings Cradle");
  leg("A0: account founded and in game", founded, `account=${ACCOUNT}`);
  if (!founded) { await shot("a0-not-founded"); throw new Error("founding failed"); }
  const settled = await settleShell();
  leg("A0b: the door sequence settled to the shell", settled);
  if (!settled) await shot("a0b-not-settled");

  // ---- A1: enter the fullscreen board through the Arena ----
  // The nav road is the testid (BottomNav renders nav-<id>); an id
  // lookup silently misses (run 2's conviction — the drive sat on the
  // Trading Post). Clear the standing feedback card first, player-style.
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt) { await T(gotIt.x, gotIt.y); await sleep(800); }
  const navArena = await byTestId("nav-arena").catch(() => null);
  if (navArena && !navArena.covered) { await T(navArena.x, navArena.y); await sleep(2000); }
  else {
    await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-arena"]'); if (b) b.click(); })()`).catch(() => {});
    await sleep(2000);
  }
  // The proving-ground toggle carries its own testid (arena-watch-scene);
  // a text search can land on a same-named door elsewhere (run 3's
  // conviction — a text-matched tap ended on the Trading Post).
  const watch = await waitFor(() => byTestId("arena-watch-scene"), 30000, "proving ground watch button");
  if (watch && !watch.covered) { await T(watch.x, watch.y); }
  else if (watch) {
    await evaluate(page, `(() => { const b = document.querySelector('[data-testid="arena-watch-scene"]'); if (b) b.click(); })()`).catch(() => {});
  }
  const fsRoot = await waitFor(() => byTestId("battle-scene-fullscreen"), 30000, "fullscreen battle root");
  const probeId = await probe((p) => p.sceneId);
  leg("A1: the fullscreen battle board stands (Arena proving ground)", !!fsRoot && !!probeId, `root=${!!fsRoot} probe scene=${probeId ?? "none"}`);
  if (!fsRoot) { await shot("a1-no-board"); throw new Error("no fullscreen battle"); }
  await sleep(1500);
  await shot("a1-board");

  // ---- A2: the tab stands ----
  const tab = await byTestId("rail-tab-settings");
  leg("A2: the rail carries a Settings tab — the word on it, >=44px, uncovered, design size",
    !!tab && /Settings/.test(tab.text) && tab.h >= 44 && tab.w >= 44 && !tab.covered && Math.round(tab.w) === 48 && Math.round(tab.h) === 52,
    tab ? `text="${tab.text}" ${Math.round(tab.w)}x${Math.round(tab.h)} covered=${tab.covered}` : "tab not found");

  // ---- A3: the sheet over the battle; the clock runs ----
  const t0 = await probe((p) => p.ui()?.tS ?? null);
  if (tab && !tab.covered) await T(tab.x, tab.y);
  const sheetUp = await waitFor(() => testIdPresent("settings-hud-scale"), 12000, "settings sheet over battle");
  await sleep(600);
  const layer = await evaluate(page, `(() => {
    const tabEl = document.querySelector('[data-testid="rail-tab-settings"]');
    if (!tabEl) return null;
    const r = tabEl.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    const panel = document.querySelector('.sheet-panel');
    return { topInSheet: !!(top && panel && panel.contains(top)), topTag: top ? (top.className || top.tagName) : null };
  })()`).catch(() => null);
  const battleStill = await testIdPresent("battle-scene-fullscreen");
  const t1 = await probe((p) => p.ui()?.tS ?? null);
  await sleep(1800);
  const t2 = await probe((p) => p.ui()?.tS ?? null);
  leg("A3: the sheet stands OVER the battle (tab's own center hit-tests into the sheet), battle mounted, clock advancing",
    sheetUp && !!layer?.topInSheet && battleStill && t1 !== null && t2 !== null && t2 > t1,
    `sheet=${sheetUp} layer=${JSON.stringify(layer)} battleMounted=${battleStill} tS ${t0} -> ${t1} -> ${t2}`);
  await shot("a3-sheet-over-battle");

  // ---- A4: the dials bite on the board ----
  const setScale = await setRange("settings-hud-scale", 1.5);
  const setText = await setRange("settings-hud-text", 1.4);
  await sleep(900);
  const tabBig = await byTestId("rail-tab-settings");
  const boardReads = await evaluate(page, `(() => {
    const tabEl = document.querySelector('[data-testid="rail-tab-settings"]');
    const icon = tabEl ? tabEl.querySelector('span') : null;
    const pill = document.querySelector('[data-testid="hud-mode-pill"]');
    const radarWrap = document.querySelector('[data-testid="battle-hud-radar"] canvas');
    const cs = (el) => el ? getComputedStyle(el) : null;
    return {
      iconFont: icon ? parseFloat(cs(icon).fontSize) : null,
      pillFont: pill ? parseFloat(cs(pill).fontSize) : null,
      radarW: radarWrap ? radarWrap.getBoundingClientRect().width : null,
    };
  })()`).catch(() => null);
  const rec = await deviceRec();
  leg("A4: HUD scale 1.5 + text 1.4 moved IN the sheet re-price the board live (tab 72x78, icon 21px, pill 15px, radar 222px)",
    setScale && setText && !!tabBig && Math.round(tabBig.w) === 72 && Math.round(tabBig.h) === 78 &&
    boardReads?.iconFont === 21 && boardReads?.pillFont === 15 && Math.round(boardReads?.radarW ?? 0) === 222 &&
    rec?.hudScale === 1.5 && rec?.hudText === 1.4,
    `tab=${tabBig ? `${Math.round(tabBig.w)}x${Math.round(tabBig.h)}` : "none"} icon=${boardReads?.iconFont} pill=${boardReads?.pillFont} radar=${boardReads?.radarW ? Math.round(boardReads.radarW) : "none"} record=${rec?.hudScale}/${rec?.hudText}`);
  await shot("a4-dials-on-board");

  // ---- A5: close returns to the same battle ----
  await T(12, 12); // the backdrop corner — a player's close tap
  await sleep(1200);
  let sheetGone = !(await testIdPresent("settings-hud-scale"));
  if (!sheetGone) {
    const closeBtn = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('.sheet-panel button')].find(x => (x.getAttribute('aria-label') || '') === 'Close');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (closeBtn) { await T(closeBtn.x, closeBtn.y); await sleep(1200); }
    sheetGone = !(await testIdPresent("settings-hud-scale"));
  }
  const probeIdAfter = await probe((p) => p.sceneId);
  const t3 = await probe((p) => p.ui()?.tS ?? null);
  const tabBack = await byTestId("rail-tab-settings");
  leg("A5: closing returns to the SAME battle — sheet gone, same scene, clock never rewound, tab back at dial size uncovered",
    sheetGone && probeIdAfter === probeId && t3 !== null && t2 !== null && t3 >= t2 && !!tabBack && !tabBack.covered && Math.round(tabBack.w) === 72,
    `sheetGone=${sheetGone} scene ${probeId} -> ${probeIdAfter} tS ${t2} -> ${t3} tab=${tabBack ? `${Math.round(tabBack.w)}x${Math.round(tabBack.h)} covered=${tabBack.covered}` : "none"}`);
  await shot("a5-back-in-battle");

  // ---- A6: reopen + close again ----
  if (tabBack && !tabBack.covered) await T(tabBack.x, tabBack.y);
  const sheetAgain = await waitFor(() => testIdPresent("settings-hud-scale"), 12000, "sheet reopens");
  await T(12, 12);
  await sleep(1200);
  const goneAgain = !(await testIdPresent("settings-hud-scale"));
  leg("A6: the door works twice — reopen and close again clean", sheetAgain && goneAgain, `reopened=${sheetAgain} closedAgain=${goneAgain}`);
  await shot("a6-second-close");

  leg("A7: zero JS exceptions across the run", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
} finally {
  try { proc.kill("SIGKILL"); } catch {}
  page = null;
}
console.log(`[battle-settings-door] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
process.exit(failures === 0 ? 0 : 1);
