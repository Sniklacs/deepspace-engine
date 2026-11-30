// TRADING POST CHECK (Oct 27 2026) — the player marketplace driven end
// to end at phone size (390×844) against a locally served build of this
// worktree (house method, copied from sanctuary-check.mjs): TWO real
// accounts are founded through the real UI; the seller lists 100
// supplies for 50 Embers through the real sell form (ledger frame
// before the confirm tap); the buyer finds the listing on the shelf,
// buys it through the armed ledger confirm; balances are asserted from
// the page's own readouts (buyer −50 Embers / +100 supplies; seller
// +50 Embers on settle). Balances are SEEDED by editing the local fs
// saves between UI steps (the CommanderMax pattern) — every trade
// itself goes through the real UI and the real server functions.
// Run: cd site && bun flow-check/trading-post-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile, readdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-trading-post/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4527);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-trading";
const W = 390, H = 844;
const PASSWORD = "Fl0w!CrewPass";
const STAMP = String(Date.now()).slice(-6);
const SELLER = `PostSeller${STAMP}`;
const BUYER = `PostBuyer${STAMP}`;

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
  // accounts.json is keyed by the lowercased username; the key IS the
  // account id, and the save file is data/saves/<key>.json.
  const accounts = JSON.parse(await readFile(`${SITE_DIR}data/accounts.json`, "utf8"));
  const key = accountName.toLowerCase();
  if (!accounts[key]) throw new Error(`account ${accountName} not found in accounts.json`);
  const savePath = `${SITE_DIR}data/saves/${key}.json`;
  const saves = JSON.parse(await readFile(savePath, "utf8"));
  const st = saves.games[saves.activeGameId];
  patch(st.resources);
  await writeFile(savePath, JSON.stringify(saves));
  return key;
}

const dismissCard = async () => {
  // The Daily Debrief modal opens over whatever page you're on — dismiss
  // it ("Later") or it eats every tap aimed at the page beneath.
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

const openPost = async () => {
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

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
await rm(`${SITE_DIR}data/accounts.json`, { force: true });
await rm(`${SITE_DIR}data/sessions.json`, { force: true });
await rm(`${SITE_DIR}data/market.json`, { force: true });
await rm(`${SITE_DIR}data/saves`, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[post] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[post] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[post] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[post] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

const getToken = () => evaluate(page, `localStorage.getItem('deepspace_session_token')`);
const setToken = (tok) => evaluate(page, `localStorage.setItem('deepspace_session_token', ${JSON.stringify(tok)})`);
const clearToken = () => evaluate(page, `localStorage.removeItem('deepspace_session_token')`);
const reload = async () => { await page.send("Page.navigate", { url: `${BASE}/play` }); await waitReady(120000); await sleep(2500); };

// ---------- the seller ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
await waitReady(180000);
let sellerToken = null;
await step("1.1", "seller founds a colony through the real UI", async () => {
  await foundColony(SELLER);
  sellerToken = await getToken();
  if (!sellerToken) return fail("no session token after founding");
  return pass(`account ${SELLER} in game`);
});
await step("1.2", "seed the seller (1000 supplies, 100 Embers) and open the Post", async () => {
  await seedSave(SELLER, (r) => { r.supplies = 1000; r.embers = 100; });
  await reload();
  if (!(await openPost())) return fail("the Trading Post door (nav-market) did not open the page");
  await shot("01-post-empty-shelf");
  const embers = await embersReadout();
  if (embers !== 100) return fail(`seller Embers readout ${embers}, expected 100`);
  return pass("Post page open; shelf empty; balance reads 100");
});
await step("1.3", "list 100 supplies @ 50 Embers — the ledger shows BEFORE the confirm", async () => {
  await dismissCard();
  await setInput(`document.querySelector('[data-testid="market-amount"]')`, "100");
  await setInput(`document.querySelector('[data-testid="market-price"]')`, "50");
  await sleep(400);
  if (!(await tapTestId("market-list-submit"))) return fail("no list button");
  await sleep(600);
  const ledger = await byTestId("market-list-ledger");
  if (!ledger) return fail("the list ledger did not appear on the arm tap");
  await shot("02-list-ledger");
  if (!(await tapTestId("market-list-submit"))) return fail("no confirm tap");
  await sleep(2500);
  const mine = await evaluate(page, `document.querySelectorAll('[data-testid^="market-listing-"]').length`);
  if (!mine) return fail("the listing did not appear under Your listings");
  await shot("03-listed");
  return pass(`ledger armed, confirmed, listing on the board (${ledger.text.slice(0, 80)}…)`);
});

// ---------- the buyer ----------
await clearToken();
await reload();
let buyerToken = null;
await step("2.1", "buyer founds a colony through the real UI", async () => {
  await foundColony(BUYER);
  buyerToken = await getToken();
  if (!buyerToken) return fail("no session token after founding");
  return pass(`account ${BUYER} in game`);
});
await step("2.2", "seed the buyer (200 Embers, 0 supplies); the seller's listing is on the shelf", async () => {
  await seedSave(BUYER, (r) => { r.embers = 200; r.supplies = 0; });
  await reload();
  if (!(await openPost())) return fail("Post page did not open for the buyer");
  const rows = await evaluate(page, `[...document.querySelectorAll('[data-testid^="market-listing-"]')].map(e => e.textContent.replace(/\\s+/g,' ').slice(0,120))`);
  if (!rows.length || !/Supplies/.test(rows[0])) return fail(`shelf rows: ${JSON.stringify(rows)}`);
  await shot("04-buyer-sees-listing");
  return pass(`shelf shows: ${rows[0]}`);
});
await step("2.3", "buy — the ledger shows BEFORE the confirm; item and Embers land together", async () => {
  await dismissCard();
  const buyId = await evaluate(page, `(() => { const b = document.querySelector('[data-testid^="market-buy-"]'); return b ? b.getAttribute('data-testid') : null; })()`);
  if (!buyId) return fail("no buy button on the shelf row");
  const listingId = buyId.replace("market-buy-", "");
  if (!(await tapTestId(buyId))) return fail("buy arm tap failed");
  await sleep(600);
  const ledger = await byTestId(`market-buy-ledger-${listingId}`);
  if (!ledger) return fail("the buy ledger did not appear on the arm tap");
  await shot("05-buy-ledger");
  if (!(await tapTestId(buyId))) return fail("buy confirm tap failed");
  await sleep(3000);
  const embers = await embersReadout();
  if (embers !== 150) return fail(`buyer Embers readout ${embers}, expected 150 (200 − 50)`);
  // The buyer now holds the 100 supplies — the sell form's hold line says so.
  const holdLine = await evaluate(page, `(() => { const sec = document.querySelector('[data-testid="market-sell"]'); if (!sec) return null; const lab = [...sec.querySelectorAll('label')].map(l => l.textContent.replace(/\\s+/g, ' ')).find(x => /hold/i.test(x)); return lab || null; })()`);
  if (!holdLine || !/100/.test(holdLine)) return fail(`sell form hold line does not show the delivered supplies: ${holdLine}`);
  await shot("06-bought");
  return pass("buyer: 150 Embers, 100 supplies in hand — the trade landed whole");
});

// ---------- settle: the seller gets paid ----------
await step("3.1", "the seller's proceeds settle on the next touch of the Post", async () => {
  await setToken(sellerToken);
  await reload();
  if (!(await openPost())) return fail("Post page did not reopen for the seller");
  const embers = await embersReadout();
  if (embers !== 150) return fail(`seller Embers readout ${embers}, expected 150 (100 + 50 proceeds)`);
  await shot("07-seller-paid");
  return pass("seller paid 50 Embers through the settle sweep — the loop is closed");
});
await step("3.2", "medpacks craft from the Post page (2 packs, supplies ledger)", async () => {
  await dismissCard();
  await setInput(`document.querySelector('[data-testid="market-craft-count"]')`, "2");
  await sleep(400);
  if (!(await tapTestId("market-craft-submit"))) return fail("no craft button");
  await sleep(500);
  const ledger = await byTestId("market-craft-ledger");
  if (!ledger) return fail("the craft ledger did not appear on the arm tap");
  if (!(await tapTestId("market-craft-submit"))) return fail("craft confirm tap failed");
  await sleep(2500);
  const section = await byTestId("market-medpacks");
  if (!section || !/— 2/.test(section.text)) {
    const notice = await byTestId("market-notice");
    await shot("09-craft-failed-state");
    return fail(`medpack count after craft: ${section?.text?.slice(0, 100)} · notice: ${notice?.text ?? "(none)"}`);
  }
  await shot("08-medpacks-crafted");
  return pass("2 medpacks crafted; the Post page counts them");
});

const fails = results.filter((r) => r.status !== "PASS").length;
console.log(`\n[post] ${results.length - fails}/${results.length} PASS · page exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
process.exit(fails ? 1 : 0);
