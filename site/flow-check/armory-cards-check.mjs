// TARGETED DRIVE — ARMORY CARD READABILITY (owner, Nov 12 2026).
// From his own TEST screenshot: "I can't tell what tier this is. I don't
// even know what these weapons are for." The cards must state the tier
// in plain words (TIER n of 4, pips carrying state), carry one true
// purpose line per war role, and the forge button must name its target.
//
// The road: fresh account → founding → shell (the house pattern), then
// the save is staged the way the game's own verbs would leave it:
// armory hub + four family forges researched (engine stays locked),
// deep stores, and four card states standing at once —
//   frontline (Quiet Ledger):      TIER 0, FORGING TIER 1 (2h32m left,
//                                  the owner's shot, rebuilt faithfully)
//   assault (The Rent Collector):  TIER 2, idle — Upgrade to TIER 3
//   precision (No Witness):        TIER 0, idle — Forge TIER 1
//   siege (The Accountant):        TIER 4 — final tier
//   engine (The Warren-Rig):       locked (no family research)
// Assertions read the RENDERED text + pip classes; screenshots grade
// the cards the owner's way, at 390×844.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.104 FLOW_CDP_PORT=9804 bun flow-check/armory-cards-check.mjs
// Ports are this crew's own (FLOW_PORT 4804 · CDP 9804 · bind .104).
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = `${SITE_DIR}flow-check/shots-armory-cards`;
const PORT = Number(process.env.FLOW_PORT || 4804);
const BIND = process.env.FLOW_BIND_IP || "127.0.0.104";
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-armorycards";
const W = 390, H = 844;
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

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
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value').set;
  p.call(inp, ${JSON.stringify(value)});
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
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => (await byTestId("bottom-nav").catch(() => null)) ? true : !!(await findBtn("World", true).catch(() => null));
async function dismissCard() {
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
}
async function dismissPrologue() {
  for (let i = 0; i < 8; i++) {
    const skip = await byTestId("door-prologue-skip").catch(() => null);
    if (!skip) return true;
    await tap(page, skip.x, skip.y);
    await sleep(1200);
  }
  return !(await byTestId("door-prologue-skip").catch(() => null));
}
async function dismissOverlays() {
  const t0 = await bodyText().catch(() => "");
  if (/tell us what broke/i.test(t0)) {
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await tap(page, got.x, got.y); await sleep(700); }
  }
  for (let i = 0; i < 8; i++) {
    const hit = await evaluate(page, `(() => {
      const cards = [...document.querySelectorAll('div, section, aside')].filter(el => el.offsetParent && /FIRST VISIT|ONE DUTY REMAINS/i.test(el.textContent || '') && (el.textContent || '').length < 1600);
      cards.sort((a, b) => (a.textContent || '').length - (b.textContent || '').length);
      const card = cards[0];
      if (!card) return null;
      const btns = [...card.querySelectorAll('button')].filter(b => b.offsetParent);
      const x = btns.find(b => ['✕', '×'].includes((b.textContent || '').trim()) || /close/i.test(b.getAttribute('aria-label') || ''));
      const target = x || btns.find(b => /Next|Later/i.test(b.textContent || ''));
      if (!target) return null;
      const r = target.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!hit) return;
    await tap(page, hit.x, hit.y);
    await sleep(800);
  }
}
/** The Adjutant's appointment card remounts after a reload and stands
 *  over the cards' lower halves — fold it by its own Later, the
 *  player's way, before reading or shooting the cards. */
async function dismissAdjutant() {
  for (let i = 0; i < 4; i++) {
    const card = await byTestId("adjutant-appointment").catch(() => null);
    if (!card) return;
    const later = await findBtn("Later", true).catch(() => null);
    if (later) { await tap(page, later.x, later.y); await sleep(900); continue; }
    const x = await byTestId("adjutant-appoint-later-x").catch(() => null);
    if (x) { await tap(page, x.x, x.y); await sleep(900); continue; }
    return;
  }
}
/** Locate one family card by its heading and report its rendered
 *  tier line, purpose line, button text and pip classes. */
const cardProbe = (familyName) => evaluate(page, `(() => {
  const heads = [...document.querySelectorAll('h3')];
  const h = heads.find(x => (x.textContent || '').trim() === ${JSON.stringify(familyName)});
  if (!h) return null;
  let card = h;
  for (let d = 0; d < 6 && card; d++) { card = card.parentElement; if (card && /TIER \\d of 4/.test(card.textContent || '')) break; }
  if (!card) return null;
  card.scrollIntoView({ block: 'center' });
  const text = (card.innerText || '').replace(/\\s+/g, ' ');
  const tierLine = (text.match(/TIER \\d of 4[^1]{0,60}/) || [null])[0];
  const pips = [...card.querySelectorAll('span')].filter(s => /^[1-4]$/.test((s.textContent || '').trim()) && s.className.includes('h-5')).map(s => s.className);
  const btn = [...card.querySelectorAll('button')].filter(b => b.offsetParent).map(b => (b.textContent || '').trim()).filter(x => /Forge|Forging|Upgrade|Upgrading|Go to/i.test(x));
  return { text: text.slice(0, 700), tierLine, pips, btn };
})()`);

// ---------- save staging ----------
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
async function stageSave(mut) {
  const { raw, gid } = await readGame();
  mut(raw.games[gid]);
  await writeFile(saveFile, JSON.stringify(raw));
  await sleep(400);
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await sleep(1000);
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, BIND);
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error(`[armorycards] ${BIND}:443 is held by another process — aborting`); process.exit(3); }
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[armorycards] building the current tree (vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[armorycards] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, BIND);
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[armorycards] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[armorycards] shell /api/health: ${JSON.stringify(shellHealth).slice(0, 200)} · tree HEAD ${HEAD}`);
if (!shellHealth || shellHealth.serverBuild !== HEAD) {
  console.error(`[armorycards] HEALTH MISMATCH — serverBuild=${shellHealth?.serverBuild} HEAD=${HEAD}; refusing to grade a stale build`);
  process.exit(4);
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

// ---------- Journey 0 — found (the house road, copied from crew-seats) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "ArmoryCard" + String(Date.now()).slice(-6);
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
    if (!stuck) return fail("sign-up inputs never stuck");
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
  for (let attempt = 0; attempt < 3; attempt++) {
    let pts = await planetPts();
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      const { drag } = await import("./lib.mjs");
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "ArmoryCards Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    t = await bodyText();
    if (/Settle on the surveyed ground|Found my colony here/i.test(t)) {
      const settle = await findBtn(/Settle on the surveyed ground/i) || await findBtn(/Found my colony here/i);
      if (settle) { await tap(page, settle.x, settle.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  await findSave();
  if (!saveFile) return fail("no save file appeared for the new account");
  return pass(`account ${ACCOUNT} founded; health serverBuild=${shellHealth.serverBuild} == HEAD`);
});

// ---------- Journey 1 — stage the four card states ----------
await step("1.1", "stage research, stores, tiers + the frontline forge", async () => {
  await evaluate(page, `(() => { try { localStorage.setItem("unbound-door-first-load", "1"); localStorage.setItem("unbound-door-prologue-seen", "1"); } catch {} return true; })()`).catch(() => {});
  await dismissPrologue();
  await dismissCard();
  await dismissOverlays();
  const now = Date.now();
  const T1_MS = 8 * 60 * 60_000;
  const LEFT = 2 * 60 * 60_000 + 32 * 60_000; // 2h 32m — the owner's shot
  await stageSave((g) => {
    const techs = new Set(g.techsResearched ?? []);
    for (const id of ["armory_hub", "armory_frontline", "armory_assault", "armory_precision", "armory_siege"]) techs.add(id);
    g.techsResearched = [...techs];
    g.resources.supplies = 5000;
    g.resources.embers = 5000;
    g.resources.gas = 1000;
    g.resources.plasma = 100;
    g.armory = {
      frontline: { tier: 0, everBuilt: false },
      assault: { tier: 2, everBuilt: true },
      precision: { tier: 0, everBuilt: false },
      siege: { tier: 4, everBuilt: true },
    };
    g.armoryBuilds = {
      frontline: { targetTier: 1, startedAt: now - (T1_MS - LEFT), doneAt: now + LEFT },
    };
  });
  await page.send("Page.reload", { ignoreCache: true }).catch(() => {});
  await sleep(6000);
  await dismissPrologue();
  await dismissCard();
  await dismissOverlays();
  const { game } = await readGame();
  if (game.armory?.assault?.tier !== 2) return fail(`staged save did not hold (assault tier=${game.armory?.assault?.tier})`);
  if (!game.armoryBuilds?.frontline) return fail("staged frontline build did not hold");
  return pass("save holds: hub + 4 forges, assault T2, siege T4, frontline forging T1");
});

// ---------- Journey 2 — the Armory, read the owner's way ----------
await step("2.1", "open the Armory tab", async () => {
  for (let i = 0; i < 4; i++) {
    if (await tapTestId("nav-armory")) break;
    const b = await findBtn("Armory", true).catch(() => null);
    if (b) { await tap(page, b.x, b.y); break; }
    await sleep(1500);
  }
  await sleep(2500);
  await dismissCard();
  await dismissAdjutant();
  const t = await bodyText();
  if (!/The Armory/i.test(t)) return fail("Armory surface never rendered");
  if (!/Quiet Ledger/.test(t)) return fail("family cards never rendered");
  return pass("Armory open, Draconian families standing");
});

await step("2.2", "FORGING card (frontline): tier + target + purpose read plainly", async () => {
  const c = await cardProbe("Quiet Ledger");
  if (!c) return fail("frontline card not found");
  console.log("  [frontline]", JSON.stringify(c).slice(0, 600));
  if (!/TIER 0 of 4/.test(c.text)) return fail("no plain 'TIER 0 of 4'");
  if (!/Forging TIER 1/.test(c.text)) return fail("tier line does not name the forge target");
  if (!/frontline kits you field in battle fight with this tier's power/.test(c.text)) return fail("frontline purpose line missing");
  if (!c.btn.some((b) => /Forging TIER 1 — .* left/.test(b))) return fail(`button does not name its target: ${JSON.stringify(c.btn)}`);
  // the StatsRow caption renders through an uppercase CSS class, so the
  // DOM text is "T1 COIN MK I" — the race's own tier word, uppercased.
  if (!/T1 COIN MK I/.test(c.text)) return fail("T1 preview caption is not the race's own tier word (Coin)");
  if (!c.pips.some((p) => p.includes("animate-pulse") && p.includes("bg-purple-400"))) return fail(`no pulsing purple target pip: ${JSON.stringify(c.pips)}`);
  await screenshot(page, `${SHOTS}/01-forging-card.png`);
  return pass(`button: "${c.btn.find((b) => /Forging/.test(b))}" · pips carry target state`);
});

await step("2.3", "IDLE BUILT card (assault, TIER 2): current ringed, upgrade names TIER 3", async () => {
  const c = await cardProbe("The Rent Collector");
  if (!c) return fail("assault card not found");
  console.log("  [assault]", JSON.stringify(c).slice(0, 600));
  if (!/TIER 2 of 4/.test(c.text)) return fail("no plain 'TIER 2 of 4'");
  if (!/assault kits you field in battle fight with this tier's power/.test(c.text)) return fail("assault purpose line missing");
  if (!c.btn.some((b) => /Upgrade to TIER 3/.test(b))) return fail(`upgrade button does not name TIER 3: ${JSON.stringify(c.btn)}`);
  const lit = c.pips.filter((p) => p.includes("bg-ember")).length;
  if (lit !== 2) return fail(`expected 2 lit pips at TIER 2, saw ${lit}: ${JSON.stringify(c.pips)}`);
  if (!c.pips.some((p) => p.includes("ring-2") && p.includes("bg-ember"))) return fail("current tier pip is not ringed");
  await screenshot(page, `${SHOTS}/02-idle-built-card.png`);
  return pass(`button: "${c.btn.find((b) => /Upgrade/.test(b))}" · 2 lit pips, current ringed`);
});

await step("2.4", "IDLE UNBUILT card (precision): Forge TIER 1 named; SIEGE stands at TIER 4", async () => {
  const c = await cardProbe("No Witness");
  if (!c) return fail("precision card not found");
  console.log("  [precision]", JSON.stringify(c).slice(0, 500));
  if (!/TIER 0 of 4/.test(c.text) || !/Not built yet/.test(c.text)) return fail("unbuilt state not plain");
  if (!c.btn.some((b) => /Forge TIER 1/.test(b))) return fail(`forge button does not name TIER 1: ${JSON.stringify(c.btn)}`);
  const s = await cardProbe("The Accountant");
  if (!s) return fail("siege card not found");
  if (!/TIER 4 of 4/.test(s.text) || !/Final tier/.test(s.text)) return fail("siege does not read TIER 4 / final");
  await screenshot(page, `${SHOTS}/03-idle-unbuilt-and-maxed.png`);
  return pass("precision offers 'Forge TIER 1'; siege reads TIER 4 of 4, final tier");
});

const failed = results.filter((r) => r.status === "FAIL");
console.log(`\n[armorycards] ${results.length - failed.length}/${results.length} legs passed · JS exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log("  EXC:", e);
process.exit(failed.length ? 1 : 0);
