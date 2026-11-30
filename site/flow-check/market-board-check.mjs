// MARKET BOARD + REWARDS CHECK (Nov 5 2026) — the commodities board
// and the rewards counter driven end to end at phone size (390×844)
// against a locally served build of this worktree (house method,
// copied from trading-post-check.mjs): one account is founded through
// the real UI; its save is seeded with Embers + supplies (the
// CommanderMax pattern); every market act itself goes through the
// real UI and the real server functions.
// Journey: found → open the Post → the board is the front face
// (Embers card + explanation, all 24 registry kinds on the wall, live
// shelf counts from the one-time house population) → the day's
// check-in reward waits at the counter (11 Embers: base 10 × scale
// 1.12 — the Dent Rule reads this fresh shelf's aspirational price
// level at 28, the seed board's 90th-percentile price, over the
// young-economy reference 25; the scaler leg is proven in the drive)
// → claim lands the Embers → a second claim refuses with the plain
// line → buy the house shelf's Fuel ×40 → board tap on Supplies
// filters the shelf and presets the sell form → list 10 @ 5 → exit
// to the Cradle cleanly.
// Run: cd site && bun flow-check/market-board-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-market-board/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4531);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-market-board";
// PER-CREW LOOPBACK ISOLATION: the TLS front and Chrome's debug port
// are shared-box resources (another crew's parked debug browser held
// 127.0.0.1:443 + CDP 9555 for a full night and ate three runs). This
// crew binds its front to 127.0.0.2 and debugs on 9563 — the lib and
// the front both honor these envs, and nobody else's stack is touched.
// NOTE: lib.mjs freezes FLOW_CDP_PORT at IMPORT time, so these must
// ALSO be set in the launching shell's env — the lines below only
// document/default them for the front spawn:
//   FLOW_CDP_PORT=9563 FLOW_BIND_IP=127.0.0.2 bun flow-check/market-board-check.mjs
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.2";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9563";
const BIND_IP = process.env.FLOW_BIND_IP;
const W = 390, H = 844;
const PASSWORD = "Fl0w!CrewPass";
const STAMP = String(Date.now()).slice(-6);
const PLAYER = `BoardWalker${STAMP}`;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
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
  el.scrollIntoView({ block: 'center', inline: 'nearest' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 240), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const el = await byTestId(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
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
const shot = (name) => screenshot(page, `${SHOTS}/${name}.png`);

async function foundColony(account) {
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASSWORD);
    await sleep(300);
    const b = await findBtn(/Create Account/i);
    if (!b) throw new Error("no Create Account button after filling the form");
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, `${account} Cradle`);
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) throw new Error("never reached the in-game surface");
}

async function seedSave(accountName, patch) {
  const accounts = JSON.parse(await readFile(`${SITE_DIR}data/accounts.json`, "utf8"));
  const key = accountName.toLowerCase();
  if (!accounts[key]) throw new Error(`account ${accountName} not found in accounts.json`);
  const savePath = `${SITE_DIR}data/saves/${key}.json`;
  const saves = JSON.parse(await readFile(savePath, "utf8"));
  const st = saves.games[saves.activeGameId];
  patch(st);
  await writeFile(savePath, JSON.stringify(saves));
  return key;
}

const dismissCard = async () => {
  for (let i = 0; i < 3; i++) {
    const t = await bodyText().catch(() => "");
    if (!/DAILY DEBRIEF/i.test(t)) break;
    const later = await findBtn("Later", true).catch(() => null);
    if (!later) break;
    await tap(page, later.x, later.y);
    await sleep(1000);
  }
  for (let i = 0; i < 5; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1000);
  }
};

// The door flow drops a fresh founder into the GUIDED FIRST BATTLE on
// reload — exit it (its own ✕ EXIT, the Exit Law) and clear whatever
// story/prologue cards follow, until the colony surface is plain.
const clearTheDoor = async () => {
  for (let i = 0; i < 10; i++) {
    const t = await bodyText().catch(() => "");
    if (/GUIDED|COMMAND SHIP/i.test(t)) {
      // The battle sim pegs the renderer while it runs — a missed
      // exit tap leaves every later evaluate starved, so tap, then
      // VERIFY the battle text is gone before moving on; retry the
      // tap rather than marching ahead under a live battle.
      const exit = await findBtn(/EXIT/i).catch(() => null);
      if (exit) {
        await tap(page, exit.x, exit.y);
        await sleep(3000);
        const t2 = await bodyText().catch(() => "");
        if (!/GUIDED|COMMAND SHIP/i.test(t2)) continue;
        const exit2 = await findBtn(/EXIT/i).catch(() => null);
        if (exit2) { await tap(page, exit2.x, exit2.y); await sleep(3000); }
        continue;
      }
    }
    if (/DAILY DEBRIEF|FIRST VISIT/i.test(t)) { await dismissCard(); continue; }
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await tap(page, got.x, got.y); await sleep(1200); continue; }
    const skip = await findBtn(/Skip/i).catch(() => null);
    if (skip && !/GUIDED/i.test(t)) { await tap(page, skip.x, skip.y); await sleep(1500); continue; }
    break;
  }
};

const openPost = async () => {
  // RENDERER REVIVE: twice tonight the reloaded page's renderer died
  // on the guided battle's entrance (every evaluate then times out
  // for the whole run — a lab death, not a product one; the server
  // state was proven correct on disk both times). One fresh
  // navigation spawns a fresh renderer; if the page answers after
  // it, the journey proceeds honestly.
  try {
    await Promise.race([
      bodyText(),
      new Promise((_, rej) => setTimeout(() => rej(new Error("evaluate probe timeout")), 20000)),
    ]);
  } catch {
    console.log("[board] renderer unresponsive — reviving with a fresh navigation");
    await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => {});
    await sleep(12000);
  }
  await clearTheDoor();
  await dismissCard();
  const ok = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-market"]'); if (!e) return false; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); window.__navMarket = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; return true; })()`);
  if (!ok) return false;
  const pt = await evaluate(page, `window.__navMarket`);
  await tap(page, pt.x, pt.y);
  await sleep(2500);
  return !!(await byTestId("market-tab"));
};

const embersReadout = async () => {
  const el = await byTestId("market-embers");
  const m = el?.text?.match(/(\d[\d,]*)/);
  return m ? Number(m[1].replace(/,/g, "")) : null;
};
const rewardsBalance = async () => {
  const el = await byTestId("market-rewards-balance");
  const m = el?.text?.match(/(\d[\d,]*)/);
  return m ? Number(m[1].replace(/,/g, "")) : null;
};

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
await rm(`${SITE_DIR}data/accounts.json`, { force: true });
await rm(`${SITE_DIR}data/sessions.json`, { force: true });
await rm(`${SITE_DIR}data/market.json`, { force: true });
await rm(`${SITE_DIR}data/saves`, { recursive: true, force: true });
await sleep(500);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[board] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[board] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND_IP } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, BIND_IP);
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[board] TLS front never came up (port 443 busy? another crew driving?)"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[board] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// HARNESS PREFLIGHT (the driven-journey rule): two crews' drives
// share this box and the TLS front's port 443 — if another crew's
// front holds 443, this run would drive THEIR server and cascade
// false product failures (it happened twice tonight). Prove the
// in-browser path reaches THIS tree's build before any step runs.
{
  // serve-dist computes its health stamp as `git rev-parse HEAD` in
  // this worktree at server start — so HEAD at drive start IS the
  // expected stamp, and any other value means another crew's server.
  // (FLOW_EXPECT_BUILD remains as an override for exotic cases.)
  const expected = process.env.FLOW_EXPECT_BUILD || execFileSync("git", ["-C", SITE_DIR, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(4000);
  const seen = await evaluate(page, `fetch('/api/health').then(r => r.json()).then(j => j.serverBuild).catch(e => 'ERR:' + e.message)`, true).catch(() => "(eval failed)");
  if (seen !== expected) {
    console.error(`[board] LAB COLLISION: in-browser /api/health reports serverBuild=${seen}, expected ${expected} — another crew's front/server holds the path. Aborting before any product step; rerun when the box is quiet.`);
    process.exit(2);
  }
  console.log(`[board] preflight: in-browser health serverBuild=${seen} — this tree, this run.`);
}

const reload = async () => { await page.send("Page.navigate", { url: `${BASE}/play` }); await waitReady(120000); await sleep(2500); };

// ---------- found ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
await waitReady(180000);
await step("1.1", "found a colony through the real UI (today's first activity accrues the check-in)", async () => {
  await foundColony(PLAYER);
  return pass(`account ${PLAYER} in game`);
});
await step("1.2", "seed the wallet (100 Embers, 500 supplies) — reward fields untouched", async () => {
  await seedSave(PLAYER, (st) => { st.resources.embers = 100; st.resources.supplies = 500; });
  await reload();
  return pass("wallet seeded; the accrued check-in rides the save's own fields");
});

// ---------- the board ----------
await step("2.1", "open the Post: the commodities board is the front face", async () => {
  if (!(await openPost())) {
    const dbg = await evaluate(page, `JSON.stringify({ nav: !!document.querySelector('[data-testid="nav-market"]'), tab: !!document.querySelector('[data-testid="market-tab"]'), body: document.body.innerText.slice(0, 300) })`).catch(() => "(eval failed)");
    return fail(`the Trading Post door (nav-market) did not open the page · state: ${dbg}`);
  }
  const board = await byTestId("market-board");
  if (!board) return fail("no commodities board on the Post page");
  const kinds = await evaluate(page, `document.querySelectorAll('[data-testid^="market-board-kind-"]').length`);
  if (kinds !== 24) return fail(`board lists ${kinds} commodity rows, expected 24 (the whole registry)`);
  const groups = await evaluate(page, `[...document.querySelectorAll('[data-testid="market-board"] h3')].length`);
  await shot("01-board");
  return pass(`board up: 24 commodity rows in ${groups} groups`);
});
await step("2.2", "Embers head the board, named as tradable, with the explanation on its face", async () => {
  const card = await byTestId("market-board-embers");
  if (!card || !/Embers/i.test(card.text)) return fail(`embers card: ${card?.text?.slice(0, 80)}`);
  const note = await byTestId("market-board-embers-note");
  if (!note || !/currency/i.test(note.text)) return fail(`embers note missing the currency explanation: ${note?.text?.slice(0, 80)}`);
  return pass(`"${note.text.slice(0, 90)}…"`);
});
await step("2.3", "the shelf is populated: house listings up, board rows read live counts", async () => {
  const rows = await evaluate(page, `[...document.querySelectorAll('[data-testid^="market-listing-"]')].length`);
  if (rows < 20) return fail(`only ${rows} listings on the shelf — the population did not plant`);
  const sup = await byTestId("market-board-kind-supplies");
  if (!sup || !/for sale/i.test(sup.text)) return fail(`supplies board row: ${sup?.text?.slice(0, 100)}`);
  const seller = await evaluate(page, `(() => { const e = [...document.querySelectorAll('[data-testid^="market-listing-"]')].find(x => /House Shelf/i.test(x.textContent)); return e ? e.textContent.replace(/\\s+/g,' ').slice(0, 110) : null; })()`);
  if (!seller) return fail("no listing carries the house seller name");
  await shot("02-shelf-populated");
  return pass(`${rows} listings up; first house row: ${seller}`);
});

// ---------- the rewards counter ----------
await step("3.1", "the day's check-in waits at the counter — 11 Embers (Dent Rule scale 1.12 on a fresh shelf)", async () => {
  const bal = await rewardsBalance();
  if (bal !== 11) return fail(`rewards balance reads ${bal}, expected 11 (base 10 × 1.12 — price level 28 ÷ reference 25)`);
  return pass("check-in accrued on first activity and shows at the market counter");
});
await step("3.2", "claim: the Embers land in stores, the counter zeroes", async () => {
  const before = await embersReadout();
  if (!(await tapTestId("market-claim"))) return fail("no claim button");
  await sleep(500);
  const armed = await byTestId("market-claim");
  if (!armed || !/Claim 11/i.test(armed.text)) return fail(`claim did not arm with the amount: ${armed?.text}`);
  if (!(await tapTestId("market-claim"))) return fail("claim confirm tap failed");
  await sleep(2500);
  const after = await embersReadout();
  if (after !== before + 11) return fail(`Embers ${before} → ${after}, expected +11`);
  const bal = await rewardsBalance();
  if (bal !== null) return fail(`counter still shows a balance (${bal}) after claiming`);
  await shot("03-claimed");
  return pass(`claimed: Embers ${before} → ${after}; counter reads the no-rewards line`);
});
await step("3.3", "a second claim refuses with one plain line — nothing moves", async () => {
  const before = await embersReadout();
  if (!(await tapTestId("market-claim"))) return fail("no claim button at zero");
  await sleep(400);
  if (!(await tapTestId("market-claim"))) return fail("second claim confirm tap failed");
  await sleep(2000);
  const notice = await byTestId("market-notice");
  if (!notice || !/No reward Embers are waiting/i.test(notice.text)) return fail(`refusal line: ${notice?.text?.slice(0, 120) ?? "(none)"}`);
  const after = await embersReadout();
  if (after !== before) return fail(`Embers moved on a refused claim: ${before} → ${after}`);
  return pass(`refusal shown plainly: "${notice.text.slice(0, 80)}…"`);
});

// ---------- trade on the populated shelf ----------
await step("4.1", "buy the house shelf's Fuel ×40 for 4 Embers", async () => {
  await dismissCard();
  const before = await embersReadout();
  const buyId = await evaluate(page, `(() => { const row = [...document.querySelectorAll('[data-testid^="market-listing-"]')].find(x => /Fuel ×40/.test(x.textContent)); if (!row) return null; const b = row.querySelector('[data-testid^="market-buy-"]'); return b ? b.getAttribute('data-testid') : null; })()`);
  if (!buyId) return fail("no buy button on the Fuel ×40 house listing");
  if (!(await tapTestId(buyId))) return fail("buy arm tap failed");
  await sleep(500);
  if (!(await tapTestId(buyId))) return fail("buy confirm tap failed");
  // Poll the readout — the trade lands server-side at once, but the
  // page's balance line can lag a render behind the confirm.
  let after = null;
  for (let i = 0; i < 10; i++) { after = await embersReadout(); if (after === before - 4) break; await sleep(1000); }
  if (after !== before - 4) return fail(`Embers ${before} → ${after}, expected −4`);
  const gone = await evaluate(page, `![...document.querySelectorAll('[data-testid^="market-listing-"]')].some(x => /Fuel ×40/.test(x.textContent))`);
  if (!gone) return fail("the bought Fuel listing is still on the shelf");
  await shot("04-bought-fuel");
  return pass(`Fuel bought from the house shelf; Embers ${before} → ${after}`);
});
await step("4.2", "board tap on Supplies filters the shelf and presets the sell form; list 10 @ 5", async () => {
  if (!(await tapTestId("market-board-kind-supplies"))) return fail("supplies board row not tappable");
  await sleep(800);
  const kindVal = await evaluate(page, `document.querySelector('[data-testid="market-kind"]')?.value`);
  if (kindVal !== "supplies") return fail(`sell form kind after board tap: ${kindVal}`);
  await setInput(`document.querySelector('[data-testid="market-amount"]')`, "10");
  await setInput(`document.querySelector('[data-testid="market-price"]')`, "5");
  await sleep(400);
  if (!(await tapTestId("market-list-submit"))) return fail("no list button");
  await sleep(500);
  if (!(await tapTestId("market-list-submit"))) return fail("list confirm tap failed");
  await sleep(2500);
  const mine = await evaluate(page, `(() => { const sec = document.querySelector('[data-testid="market-mine"]'); return sec ? [...sec.querySelectorAll('[data-testid^="market-listing-"]')].length : 0; })()`);
  if (!mine) return fail("the new listing did not appear under Your listings");
  await shot("05-listed-own");
  return pass("board tap taught the way; own listing is up");
});

// ---------- exit ----------
await step("5.1", "exit the Post back to the Cradle — the Exit Law holds", async () => {
  // Scope to the tab's own header button — the Adjutant's walkthrough
  // card also carries a "…Cradle" button and must not be the target.
  const back = await evaluate(page, `(() => { const sec = document.querySelector('[data-testid="market-tab"]'); if (!sec) return null; const b = [...sec.querySelectorAll('button')].find(x => /Colony|Cradle/i.test(x.textContent)); if (!b) return null; b.scrollIntoView({ block: 'center', inline: 'nearest' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await sleep(600);
  if (!back) return fail("no way back rendered on the Post page");
  await tap(page, back.x, back.y);
  await sleep(2500);
  const still = await byTestId("market-tab");
  if (still) return fail("still on the Post page after tapping back");
  if (!(await inGame())) return fail("did not land back on an in-game surface");
  return pass("back at the colony, Post closed behind");
});

const fails = results.filter((r) => r.status !== "PASS").length;
console.log(`\n[board] ${results.length - fails}/${results.length} PASS · page exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
process.exit(fails ? 1 : 0);
