// TARGETED CHECK — THE FEATURED SPECIAL (Oct 27 2026): drive-proves the
// rotating weekly special at phone size (390×844) against a locally
// served build of the current tree. Journey: land → sign up → found →
// open the Cradle Ledger → the Featured Special section must be the
// FIRST offers section (above Daily Specials), its card carrying the
// item name, the struck shelf price, the featured price, and the week
// progress bar. Facts are read from the DOM and compared against the
// engine's own rotation for the real clock (this script recomputes the
// expectation from the same pure functions via bun before booting).
// Run: cd site && bun flow-check/featured-special-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL(`./shots-featured-special/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4547);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || `/tmp/featured-profile`;
const W = 390, H = 844;

// The expectation, from the engine's own pure rotation at the real clock.
const expect1 = JSON.parse(execFileSync("bun", ["-e", `
  const { featuredSpecial } = await import("./src/game/store-offers.ts");
  const { offer } = featuredSpecial(Date.now());
  console.log(JSON.stringify({ itemId: offer.itemId, kind: offer.kind, name: offer.name, list: offer.listPriceVotives, price: offer.priceVotives }));
`], { cwd: SITE_DIR, encoding: "utf8" }).trim().split("\n").pop());
console.log(`[featured] expectation for the real clock: ${JSON.stringify(expect1)}`);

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
    try { await screenshot(page, `${SHOTS}/featured-fail-${id}.png`); } catch {}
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
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, top: r.top, text: (el.textContent || '').trim().slice(0, 120) };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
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
const dismissCard = async () => {
  for (let i = 0; i < 4; i++) {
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
const dismissDebrief = async () => {
  for (let i = 0; i < 4; i++) {
    const pt = await evaluate(page, `(() => {
      const d = document.querySelector('[data-testid="debrief-window"]');
      if (!d) return null;
      const b = [...d.querySelectorAll('button')].find(x => x.textContent.trim() === '✕' || /close/i.test(x.getAttribute('aria-label') || ''));
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!pt) break;
    await tap(page, pt.x, pt.y);
    await sleep(900);
  }
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[featured] building the current tree (bun x vite build)…`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[featured] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[featured] TLS front never came up (port 443 busy with another drive?)"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}

// ---------- Journey 0 — found a colony ----------
let ACCOUNT = "FeatSpec" + String(Date.now()).slice(-6);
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
});
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Featured Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} in game`);
});

// ---------- Journey 1 — the Ledger: Featured Special on top ----------
await step("1.1", "Ledger opens; Featured Special is the first offers section", async () => {
  await dismissCard();
  await dismissDebrief();
  if (!(await tapTestId("ledger-button")) && !(await tapTestId("ribbon-ledger"))) return fail("no ledger button");
  for (let i = 0; i < 12; i++) { if (await byTestId("store-featured-special")) break; await sleep(800); }
  const card = await byTestId("store-featured-special");
  if (!card) return fail("store-featured-special card never rendered");
  return pass(`card rendered: ${card.text.slice(0, 80)}`);
});

await step("1.2", "card facts match the engine rotation for the real clock", async () => {
  const facts = await evaluate(page, `(() => {
    const card = document.querySelector('[data-testid="store-featured-special"]');
    if (!card) return null;
    const struck = card.querySelector('.line-through');
    const bar = card.querySelector('[role="progressbar"]');
    const daily = [...document.querySelectorAll('h3')].find(h => /Daily Specials/i.test(h.textContent || ''));
    const featH = [...document.querySelectorAll('h3')].find(h => /Featured Special/i.test(h.textContent || ''));
    return {
      text: (card.textContent || '').replace(/\\s+/g, ' ').slice(0, 400),
      struck: struck ? (struck.textContent || '').replace(/[^0-9]/g, '') : null,
      progress: bar ? bar.getAttribute('aria-valuenow') : null,
      featuredAboveDaily: !!(featH && daily) && featH.getBoundingClientRect().top < daily.getBoundingClientRect().top,
      domOrder: !!(featH && daily) && (featH.compareDocumentPosition(daily) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    };
  })()`);
  if (!facts) return fail("card vanished before the fact probe");
  const nameHead = expect1.name.replace(/ Pack$/, "");
  const problems = [];
  if (!facts.text.includes(String(expect1.price))) problems.push(`featured price ${expect1.price} not on the card`);
  if (facts.struck !== String(expect1.list)) problems.push(`struck shelf price reads ${facts.struck}, expected ${expect1.list}`);
  if (!facts.text.includes(nameHead.split(" ")[0])) problems.push(`item name (${nameHead}) not on the card`);
  if (facts.progress === null || Number(facts.progress) < 0 || Number(facts.progress) > 100) problems.push(`progress bar aria-valuenow=${facts.progress}`);
  if (!facts.domOrder) problems.push("Featured heading is not before the Daily Specials heading in the DOM");
  // A fresh colony's FIRST VISIT card for the storefront opens over the
  // card — dismiss it (as a player does) so the frame shows the special.
  await dismissCard();
  await dismissDebrief();
  await evaluate(page, `window.scrollTo(0,0)`);
  const cardEl = await byTestId("store-featured-special");
  if (cardEl) await evaluate(page, `document.querySelector('[data-testid="store-featured-special"]').scrollIntoView({block:'center'})`);
  await sleep(600);
  await screenshot(page, `${SHOTS}/featured-special-top.png`);
  if (problems.length) return fail(problems.join("; ") + ` · card text: ${facts.text}`);
  return pass(`${expect1.name}: shelf ${expect1.list} struck, featured ${expect1.price}, week progress ${facts.progress}%`);
});

await step("2.1", "no JS exceptions across the drive", async () => {
  if (exceptions.length) return fail(`${exceptions.length} exception(s): ${exceptions[0]}`);
  return pass("0 exceptions");
});

const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n[featured] ${results.length - fails} PASS · ${fails} FAIL · ${exceptions.length} exceptions · shots: ${SHOTS}`);
process.exit(fails ? 1 : 0);
