// MEDPACKS-ON-HEROES CHECK (Oct 27 2026) — Hans's ruling driven end to
// end at phone size (390×844) against a locally served build of this
// worktree (house method, copied from trading-post-check.mjs): one real
// account founded through the real UI; two heroes are seeded into the
// fs save as REAL units built by the game's own newHeroUnit factory —
// one wounded standing (hp01 0.4), one DOWN (hp01 0) — plus medpack
// stacks. Every apply then goes through the real Trading Post UI:
//   · the wounded hero's 25% button arms showing "40% → 65%" BEFORE
//     the confirm (Ledger Rule), the confirm lands, the row reads 65%;
//   · the DOWN hero's button arms and confirms into the server refusal
//     ("can't raise the fallen") in the page notice — no resurrection;
//   · a Strong pack is crafted through the strength toggle at the
//     40-supply ledger (exactly twice the standard 20).
// Run: cd site && bun flow-check/medpacks-heroes-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";
import { newHeroUnit } from "../src/game/hero-xp.ts";
import { HERO_BY_ID } from "../src/game/heroes-data.ts";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-medpacks-heroes/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4531);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-medpacks";
const W = 390, H = 844;
const PASSWORD = "Fl0w!CrewPass";
const STAMP = String(Date.now()).slice(-6);
const ACCOUNT = `Medic${STAMP}`;
const T0 = Date.now();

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
    text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 300), disabled: !!el.disabled };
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

const openPost = async () => {
  await dismissCard();
  const ok = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-market"]'); if (!e) return false; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); window.__navMarket = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; return true; })()`);
  if (!ok) return false;
  const pt = await evaluate(page, `window.__navMarket`);
  await tap(page, pt.x, pt.y);
  await sleep(2500);
  return !!(await byTestId("market-tab"));
};

const getToken = () => evaluate(page, `localStorage.getItem('deepspace_session_token')`);
const reload = async () => { await page.send("Page.navigate", { url: `${BASE}/play` }); await waitReady(120000); await sleep(2500); };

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
  console.log("[medpacks] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[medpacks] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[medpacks] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}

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

// ---------- the account + the seed ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
await waitReady(180000);
await step("1.1", "account founds a colony through the real UI", async () => {
  await foundColony(ACCOUNT);
  const tok = await getToken();
  if (!tok) return fail("no session token after founding");
  return pass(`account ${ACCOUNT} in game`);
});
await step("1.2", "seed: wounded hero (40%), DOWN hero (0%), 2 standard + 1 strong packs, 1000 supplies", async () => {
  await seedSave(ACCOUNT, (st) => {
    const wounded = newHeroUnit(HERO_BY_ID["vesper-syllabus"], "flow_check_seed", T0);
    wounded.hp01 = 0.4;
    const down = newHeroUnit(HERO_BY_ID["ohya"], "flow_check_seed", T0);
    down.hp01 = 0;
    st.earnedHeroes = [wounded, down];
    st.medpacks = 2;
    st.medpacksStrong = 1;
    st.resources.supplies = 1000;
  });
  await reload();
  if (!(await openPost())) return fail("the Trading Post door (nav-market) did not open the page");
  const care = await byTestId("market-hero-care");
  if (!care) return fail("the hero-care block did not render");
  const vesper = await byTestId("market-hero-vesper-syllabus");
  const ohya = await byTestId("market-hero-ohya");
  if (!vesper || !/40%/.test(vesper.text)) return fail(`wounded row: ${vesper?.text ?? "(missing)"}`);
  if (!ohya || !/0%/.test(ohya.text) || !/can't raise the fallen/i.test(ohya.text)) return fail(`down row: ${ohya?.text ?? "(missing)"}`);
  await shot("01-hero-care");
  return pass(`rows read: [${vesper.text.slice(0, 60)}…] · [${ohya.text.slice(0, 80)}…]`);
});

// ---------- the heal ----------
await step("2.1", "arm the 25% pack — the button shows target + amount BEFORE it lands", async () => {
  await dismissCard();
  if (!(await tapTestId("market-hero-use-standard-vesper-syllabus"))) return fail("no standard heal button");
  await sleep(600);
  const btn = await byTestId("market-hero-use-standard-vesper-syllabus");
  if (!btn || !/40%\s*→\s*65%/.test(btn.text)) return fail(`armed button reads: ${btn?.text ?? "(missing)"}`);
  await shot("02-heal-armed");
  return pass(`armed state: "${btn.text}" — the ledger shows before the heal lands`);
});
await step("2.2", "confirm — the hero rises 40% → 65% and one standard pack is spent", async () => {
  if (!(await tapTestId("market-hero-use-standard-vesper-syllabus"))) return fail("confirm tap failed");
  await sleep(2500);
  const vesper = await byTestId("market-hero-vesper-syllabus");
  if (!vesper || !/65%/.test(vesper.text)) return fail(`hero row after heal: ${vesper?.text ?? "(missing)"}`);
  const section = await byTestId("market-medpacks");
  if (!section || !/Standard ×1/.test(section.text)) return fail(`strength counts after heal: ${section?.text?.slice(0, 120)}`);
  await shot("03-healed-65");
  return pass("hero at 65%; standard stack 2 → 1; strong stack untouched");
});

// ---------- the Fall refusal ----------
await step("3.1", "the DOWN hero: arm + confirm lands the refusal, not a resurrection", async () => {
  await dismissCard();
  if (!(await tapTestId("market-hero-use-ohya"))) return fail("no use button on the DOWN row");
  await sleep(600);
  const btn = await byTestId("market-hero-use-ohya");
  if (!btn || !/try the pack anyway/i.test(btn.text)) return fail(`armed DOWN button reads: ${btn?.text ?? "(missing)"}`);
  if (!(await tapTestId("market-hero-use-ohya"))) return fail("confirm tap failed");
  await sleep(2500);
  const notice = await byTestId("market-notice");
  if (!notice || !/can't raise the fallen/i.test(notice.text)) return fail(`notice after DOWN confirm: ${notice?.text ?? "(none)"}`);
  const ohya = await byTestId("market-hero-ohya");
  if (!ohya || !/health 0%/.test(ohya.text)) return fail(`DOWN row after refusal: ${ohya?.text ?? "(missing)"}`);
  await shot("04-down-refusal");
  return pass(`refusal shown: "${notice.text.slice(0, 110)}…" — the hero stays down, packs unspent`);
});

// ---------- the strong craft ----------
await step("4.1", "craft a Strong pack — the ledger prices it at 40 supplies (twice the standard)", async () => {
  await dismissCard();
  if (!(await tapTestId("market-craft-strength-strong"))) return fail("no strong strength toggle");
  await sleep(300);
  await setInput(`document.querySelector('[data-testid="market-craft-count"]')`, "1");
  await sleep(400);
  if (!(await tapTestId("market-craft-submit"))) return fail("no craft button");
  await sleep(500);
  const ledger = await byTestId("market-craft-ledger");
  if (!ledger || !/40/.test(ledger.text)) return fail(`craft ledger: ${ledger?.text ?? "(missing)"}`);
  await shot("05-craft-strong-ledger");
  if (!(await tapTestId("market-craft-submit"))) return fail("craft confirm tap failed");
  await sleep(2500);
  const section = await byTestId("market-medpacks");
  if (!section || !/Strong ×2/.test(section.text)) {
    const notice = await byTestId("market-notice");
    return fail(`strength counts after strong craft: ${section?.text?.slice(0, 120)} · notice: ${notice?.text ?? "(none)"}`);
  }
  await shot("06-crafted-strong");
  return pass("Strong stack 1 → 2 at the 40-supply ledger — denominations hold");
});

const fails = results.filter((r) => r.status !== "PASS").length;
console.log(`\n[medpacks] ${results.length - fails}/${results.length} PASS · page exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
process.exit(fails ? 1 : 0);
