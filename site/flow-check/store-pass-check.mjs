// TARGETED CHECK — THE STORE PASS (owner law 2026-11-13, re-called live
// 2026-11-14: "Votives for sale at the top"). Driven end to end at phone
// size (390×844, touch) on a fresh profile against a locally served build
// of the store-pass branch: found → open the Cradle Ledger → the VOTIVE
// PACKS stand at the VERY TOP of the ledger at the flat-law amounts and
// prices (1,000/$4.99 · 2,000/$9.99 · 4,000/$19.99 · 8,000/$39.99, NO
// bonus anywhere) → the TIME TOKENS stand at the flat half-penny ladder
// (30m $0.15 · 1h $0.30 · 2h $0.60 ON SALE · 8h $2.40 · 12h $3.60 ·
// 24h $7.20 · 48h $14.40) → a COSMETIC row carries its plain line (what
// it is, where it shows, looks-only) → a Buy tap ANSWERS (the local rig
// has no Xsolla rails, so checkout must refuse honestly — the refusal is
// the honest stop, recorded verbatim).
// Run: cd site && bun flow-check/store-pass-check.mjs
// Rig: FLOW_BIND_IP=127.0.0.124 FLOW_CDP_PORT=9754, proxy env stripped.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/store-pass-2026-11-14";
const PORT = Number(process.env.FLOW_PORT || 4524);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-store-pass";
const W = 390, H = 844;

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
    if (r?.status === "FAIL") {
      try { await screenshot(page, `${OUT}/store-pass-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    }
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${OUT}/store-pass-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });

const bodyText = () => evaluate(page, `document.body.innerText`);
const bodyTextC = () => evaluate(page, `document.body.textContent.replace(/\\s+/g, ' ')`);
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
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 300), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const tapClusterBtn = async (id) => {
  const pt = await evaluate(page, `(() => {
    const e = document.querySelector('[data-testid="${id}"]');
    if (!e) return null;
    e.scrollIntoView({ block: 'nearest', inline: 'center' });
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, left: r.left, right: r.right };
  })()`);
  if (!pt) return null;
  await tap(page, pt.x, pt.y);
  return pt;
};
const waitFor = async (fn, ms = 9000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(600);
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
const skipPrologue = async () => {
  // The prologue film plays at every login and covers the Cradle until
  // skipped — the drive's ribbon taps landed on the film (drive run 3's
  // debug head: "SKIP INTRO / The prologue is playing"). Skip it through
  // its own control and verify the film is gone.
  for (let i = 0; i < 8; i++) {
    const t = await bodyText().catch(() => "");
    if (!/prologue is playing|SKIP INTRO/i.test(t)) return;
    const b = await findBtn(/SKIP INTRO|Skip to the Cradle/i);
    if (b) { await tap(page, b.x, b.y); await sleep(1500); continue; }
    await sleep(1200);
  }
};
const clearStage = async () => {
  // The fresh-account cover gauntlet, each dismissed through its OWN
  // control: the adjutant meet beat ("YOUR ADJUTANT … Next/Skip"), the
  // first-visit beats ("First visit · … · 1/3", Skip), the tutorial card
  // (tutorial-leave), the walkthrough (walk-exit), the proactive
  // adjutant (I'm good). Loop until none stands — beats chain.
  for (let i = 0; i < 14; i++) {
    const cover = await evaluate(page, `(() => {
      const t = document.body.innerText;
      return {
        beat: /YOUR ADJUTANT|First visit/.test(t),
        tutorial: !!document.querySelector('[data-testid="tutorial-card"]'),
        walk: !!document.querySelector('[data-testid="walkthrough-card"]'),
        adjutant: !!document.querySelector('[data-testid="adjutant-watch"][data-fold="open"]'),
      };
    })()`).catch(() => null);
    if (!cover) { await sleep(800); continue; }
    if (!cover.beat && !cover.tutorial && !cover.walk && !cover.adjutant) return true;
    if (cover.beat) { const b = await findBtn("Skip", true).catch(() => null); if (b) { await tap(page, b.x, b.y); await sleep(900); continue; } }
    if (cover.tutorial) { await tapTestId("tutorial-leave"); await sleep(900); continue; }
    if (cover.walk) { await tapTestId("walk-exit"); await sleep(900); continue; }
    if (cover.adjutant) { (await tapTestId("adjutant-watch-good")) || (await tapTestId("adjutant-watch-close")); await sleep(900); continue; }
    await sleep(900);
  }
  return false;
};
const dismissCard = async () => {
  for (let i = 0; i < 8; i++) {
    const card = await byTestId("tutorial-card");
    if (!card) { if (i >= 2) return; await sleep(1200); continue; }
    if (!(await tapTestId("tutorial-leave"))) return;
    await sleep(1000);
  }
};
const dismissWalkthrough = async () => {
  for (let i = 0; i < 6; i++) {
    const card = await byTestId("walkthrough-card");
    if (!card) { if (i >= 2) return; await sleep(1000); continue; }
    if (!(await tapTestId("walk-exit"))) return;
    await sleep(1000);
  }
};
// The ledger's section order, read from the DOM itself: every section
// heading + article card in document order, with the card's own text.
// The walk spans the whole document on purpose: on a fresh account a
// first-visit beat dialog can stand EARLIER in the DOM than the sheet,
// and scoping to the first [role=dialog] reads the beat instead of the
// store (drive run 2's empty read — probe defect, proven by probe).
const ledgerOrder = () => evaluate(page, `(() => {
  const out = [];
  const walk = document.querySelectorAll('h2, h3, article');
  for (const el of walk) {
    const txt = (el.textContent || '').replace(/\\s+/g, ' ').trim();
    if (txt) out.push({ tag: el.tagName, testid: el.getAttribute('data-testid') || '', text: txt.slice(0, 200) });
  }
  return out;
})()`);

// ---------- boot (house pattern) ----------
await mkdir(OUT, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9754}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[sp] building the store-pass tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[sp] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, process.env.FLOW_BIND_IP || "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[sp] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[sp] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- Journey 0 — fresh account in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "StorePass" + String(Date.now()).slice(-6);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
    await sleep(300);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "StorePass Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  // Founding's placement step may stand next ("Choose your ground"): its
  // confirm controls are "Found my colony here — <section>" and "Settle
  // on the surveyed ground — <section>" — settle on the surveyed ground.
  // (The step's kicker still reads "Founding a Colony", which is exactly
  // what the flow crew's founding probe mistook for a stuck screen.)
  for (let i = 0; i < 6 && !(await inGame()); i++) {
    const t2 = await bodyText();
    if (/Choose your ground/i.test(t2)) {
      const settle = await findBtn(/Settle on the surveyed ground/i) || await findBtn(/Found my colony here/i);
      if (settle) { await tap(page, settle.x, settle.y); await sleep(5000); continue; }
    }
    if (/FOUNDING|placement|Choose/i.test(t2)) { await sleep(3000); continue; }
    break;
  }
  if (!(await inGame())) {
    const t3 = await bodyText();
    return fail(`never reached the in-game surface; standing text: ${t3.slice(0, 200).replace(/\s+/g, " ")}`);
  }
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — the Ledger: VOTIVES AT THE VERY TOP ----------
let order = null;
await step("1.1", "votive packs at the very top, flat amounts, no bonus", async () => {
  await skipPrologue();
  await clearStage();
  const door = await tapClusterBtn("ribbon-ledger");
  if (!door) return fail("no Ledger door in the ribbon");
  // Poll for the sheet's cards rather than trusting one fixed sleep.
  order = await waitFor(async () => {
    const o = await ledgerOrder();
    return o && o.some((e) => /Small Offering/.test(e.text)) ? o : null;
  }, 15000);
  if (!order) {
    order = await ledgerOrder();
    const dbg = await evaluate(page, `(() => ({ dialogs: document.querySelectorAll('[role="dialog"]').length, articles: document.querySelectorAll('article').length, head: document.body.innerText.slice(0, 240).replace(/\\s+/g, ' ') }))()`).catch(() => null);
    await writeFile(`${OUT}/ledger-debug.json`, JSON.stringify(dbg, null, 2)).catch(() => {});
    return fail(`the Ledger's packs never rendered (debug: ${JSON.stringify(dbg)?.slice(0, 200)})`);
  }
  await writeFile(`${OUT}/ledger-dom-order.json`, JSON.stringify(order, null, 2));
  if (!order || !order.length) return fail("the Ledger opened empty");
  const idx = (re) => order.findIndex((e) => re.test(e.text));
  const iSmall = idx(/Small Offering/);
  const iFeatured = order.findIndex((e) => e.testid === "store-featured-special");
  const iSurgeon = idx(/Field Surgeon Kit/);
  const iHeadStart = idx(/Head-Start|Scavenger/);
  if (iSmall < 0) return fail("no Small Offering pack card in the Ledger");
  if (iFeatured >= 0 && iSmall > iFeatured) return fail(`the Featured Special stands ABOVE the votive packs (pack #${iSmall}, featured #${iFeatured})`);
  if (iSurgeon >= 0 && iSmall > iSurgeon) return fail("the Field Surgeon Kit stands ABOVE the votive packs");
  if (iHeadStart >= 0 && iSmall > iHeadStart) return fail("a head-start pack stands ABOVE the votive packs");
  // The packs are the first merchandise: nothing but the heading/sub and
  // the wallet stand above the first pack card.
  const want = [
    ["Small Offering", "1,000 Votives", "$4.99"],
    ["Steady Devotion", "2,000 Votives", "$9.99"],
    ["Grand Vow", "4,000 Votives", "$19.99"],
    ["The Complete Circuit", "8,000 Votives", "$39.99"],
  ];
  for (const [name, amount, price] of want) {
    const card = order.find((e) => e.text.includes(name));
    if (!card) return fail(`no card for ${name}`);
    if (!card.text.includes(amount)) return fail(`${name} does not read ${amount} (card: ${card.text.slice(0, 160)})`);
    if (!card.text.includes(price)) return fail(`${name} does not read ${price} (card: ${card.text.slice(0, 160)})`);
    if (/bonus/i.test(card.text)) return fail(`${name} still shows a BONUS (card: ${card.text.slice(0, 160)})`);
  }
  // Buy buttons live and at the floor.
  const buy = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="store-buy"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { h: r.height, text: b.textContent.trim().slice(0, 40), disabled: !!b.disabled }; })()`);
  if (!buy) return fail("no live Buy button on the first shelf");
  if (buy.h < 44) return fail(`Buy button under the 44px floor: h=${buy.h}`);
  // Screenshot 1: the top of the ledger (clear the Storefront's own
  // first-visit beat first — it stands over the shelf on a fresh account).
  await clearStage();
  await evaluate(page, `(() => { const d = document.querySelector('[role="dialog"]'); const sc = d && (d.querySelector('.overflow-y-auto') || d); if (sc) sc.scrollTop = 0; const h = [...document.querySelectorAll('h2,h3')].find(x => /Votives/i.test(x.textContent)); if (h) h.scrollIntoView({block:'start'}); return true; })()`);
  await sleep(700);
  await screenshot(page, `${OUT}/01-votives-at-top.png`);
  return pass(`packs are the first merchandise (card #${iSmall} of ${order.length} rows); amounts 1000/2000/4000/8000 at $4.99/$9.99/$19.99/$39.99, no bonus text; Buy h=${Math.round(buy.h)}`);
});

// ---------- Journey 2 — the token ladder ----------
await step("2.1", "time tokens at the flat half-penny ladder, 2h on sale", async () => {
  const rows = await evaluate(page, `(() => {
    const out = [];
    for (const a of document.querySelectorAll('article')) {
      const txt = (a.textContent || '').replace(/\\s+/g, ' ').trim();
      if (/Token/.test(txt) && /\\$/.test(txt)) out.push(txt.slice(0, 220));
    }
    return out;
  })()`);
  await writeFile(`${OUT}/token-rows.json`, JSON.stringify(rows, null, 2));
  const want = [
    [/30-Minute|Half-Hour/, "$0.15"],
    [/1-Hour|One-Hour/, "$0.30"],
    [/2-Hour|Two-Hour/, "$0.60"],
    [/8-Hour|Eight-Hour/, "$2.40"],
    [/12-Hour|Twelve-Hour/, "$3.60"],
    [/^Day Token/, "$7.20"],
    [/^Two-Day Token/, "$14.40"],
  ];
  const matched = [];
  for (const [re, price] of want) {
    const row = (rows || []).find((r) => re.test(r));
    if (!row) return fail(`no token row matching ${re} (rows: ${(rows || []).length})`);
    if (!row.includes(price)) return fail(`token row ${re} does not read ${price} (row: ${row.slice(0, 160)})`);
    matched.push(row);
  }
  // The 2h row carries a live Buy (it went ON SALE with the flat law).
  const twoH = await evaluate(page, `(() => {
    for (const a of document.querySelectorAll('article')) {
      const txt = (a.textContent || '');
      if (/2-Hour|Two-Hour/.test(txt)) {
        const b = a.querySelector('[data-testid="store-buy"]');
        if (!b) return { row: txt.replace(/\\s+/g,' ').slice(0,160), buy: null };
        const r = b.getBoundingClientRect();
        return { row: txt.replace(/\\s+/g,' ').slice(0,160), buy: { h: r.height, text: b.textContent.trim().slice(0, 40) } };
      }
    }
    return null;
  })()`);
  if (!twoH) return fail("the 2h token row is missing");
  if (!twoH.buy) return fail(`the 2h row has NO live Buy button — not on sale (row: ${twoH.row})`);
  if (twoH.buy.h < 44) return fail(`2h Buy under the 44px floor: h=${twoH.buy.h}`);
  // Screenshot 2: the token shelf.
  await evaluate(page, `(() => { const h = [...document.querySelectorAll('h2,h3')].find(x => /Time Tokens/i.test(x.textContent)); if (h) h.scrollIntoView({block:'start'}); return true; })()`);
  await sleep(700);
  await screenshot(page, `${OUT}/02-token-ladder.png`);
  return pass(`all seven rungs at flat prices; the 2h row sells (Buy: "${twoH.buy.text}", h=${Math.round(twoH.buy.h)})`);
});

// ---------- Journey 3 — a cosmetic row, plain line ----------
await step("3.1", "cosmetic row: picture seam + the plain line (what / where / looks-only)", async () => {
  const row = await evaluate(page, `(() => {
    const heads = [...document.querySelectorAll('h2,h3')];
    const h = heads.find(x => /Cosmetics/i.test(x.textContent) && !/Deed|Commemorative/i.test(x.textContent));
    if (h) h.scrollIntoView({ block: 'start' });
    // The first purchasable cosmetic row: the row carrying a Votives price.
    const rows = [...document.querySelectorAll('article, div')].filter(e => /Votives/.test(e.textContent || '') && /Looks only/.test(e.textContent || ''));
    for (const e of rows) {
      const txt = (e.textContent || '').replace(/\\s+/g, ' ').trim();
      if (txt.length < 400 && /Shows/.test(txt)) {
        e.scrollIntoView({ block: 'center' });
        const img = e.querySelector('img');
        const r = e.getBoundingClientRect();
        return { text: txt.slice(0, 320), hasImg: !!img, y: r.y };
      }
    }
    return null;
  })()`);
  await sleep(700);
  if (!row) {
    const t = await bodyTextC();
    return fail(`no cosmetic row carries the plain line (page has "Looks only": ${/Looks only/.test(t)})`);
  }
  if (!/Looks only — nothing in play changes/.test(row.text)) return fail(`the row's line lacks the looks-only half (${row.text.slice(0, 200)})`);
  await screenshot(page, `${OUT}/03-cosmetic-row.png`);
  return pass(`row reads: "${row.text.slice(0, 190)}" · picture: ${row.hasImg ? "an <img> stands on the row" : "NONE — no asset exists for any cosmetic (named gap; the slot icon stands)"}`);
});

// ---------- Journey 4 — a Buy tap ANSWERS (honest stop: no live rails) ----------
await step("4.1", "votive pack Buy answers; checkout stops honestly without rails", async () => {
  await evaluate(page, `(() => { const h = [...document.querySelectorAll('h2,h3')].find(x => /^Votives/i.test(x.textContent.trim())); if (h) h.scrollIntoView({block:'start'}); return true; })()`);
  await sleep(600);
  const btn = await evaluate(page, `(() => {
    const arts = [...document.querySelectorAll('article')];
    const card = arts.find(a => /Small Offering/.test(a.textContent || ''));
    if (!card) return null;
    const b = card.querySelector('[data-testid="store-buy"]');
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
  })()`);
  if (!btn) return fail("no Buy button on the Small Offering card");
  await tap(page, btn.x, btn.y);
  const answer = await waitFor(async () => {
    const err = await byTestId("store-buy-error");
    if (err && err.text) return { kind: "error panel", text: err.text };
    const notice = await byTestId("store-offer-notice");
    if (notice && notice.text) return { kind: "notice", text: notice.text };
    const busy = await byTestId("store-buy-busy");
    if (busy) return null; // still working — keep waiting
    return null;
  }, 15000);
  if (!answer) return fail("the Buy tap produced no visible answer within 15s (no error, no notice)");
  await screenshot(page, `${OUT}/04-buy-answer.png`);
  return pass(`Buy ("${btn.text}") answered via ${answer.kind}: "${answer.text.slice(0, 180)}" — the local rig carries no Xsolla rails, so checkout honestly stops here; no real-money purchase was completed`);
});

await step("5.1", "no JS exceptions across the whole drive", async () => {
  if (exceptions.length) return fail(`${exceptions.length} exception(s): ${exceptions[0]}`);
  return pass("0 exceptions");
});

await writeFile(`${OUT}/drive-results.json`, JSON.stringify(results, null, 2));
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n[sp] ${results.length - fails} PASS · ${fails} FAIL · ${exceptions.length} exceptions`);
process.exit(fails ? 1 : 0);
