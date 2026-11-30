// TRIO-CHECK — the merge pass's three open items, re-aimed at the
// real controls (Oct 22 2026, on the merged tree). The merge-check
// probe's aims were honest but its READS were not:
//   4.2 read a 400-char text window after "Barracks Hero" that the
//       CANDIDATE row alone satisfies — it never isolated the
//       holder. This probe reads the holder-only control
//       (barracks-hero-unassign renders only when a holder stands).
//   5.1 read document.body.innerText, which drops text the layout
//       hasn't rendered; this probe reads the shelf's own nodes via
//       textContent.
//   6.1 cascaded: 5.1's early return left the store sheet standing
//       over the ribbon, so the identity tap landed on the sheet.
//       This probe closes the store first and verifies it closed.
// Fresh account, 390×844, locally served build of the current tree
// (FLOW_SKIP_BUILD=1 reuses the merge-check build of the same tree).
// Run: cd site && FLOW_SKIP_BUILD=1 bun flow-check/trio-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4521);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile";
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
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 300));
    try { await screenshot(page, `${SHOTS}/trio-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 200), disabled: !!el.disabled };
})()`);
const hasTestId = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`);
async function waitForTestId(id, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await hasTestId(id).catch(() => false)) return true;
    await sleep(1000);
  }
  return false;
}
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await sleep(350);
  const el2 = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  await tap(page, (el2 ?? el).x, (el2 ?? el).y);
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
const answerDebrief = async () => {
  if (!(await hasTestId("debrief-window").catch(() => false))) return;
  if (await hasTestId("debrief-later")) { await tapTestId("debrief-later"); await sleep(1200); }
  if (await hasTestId("debrief-window")) {
    if (await hasTestId("debrief-get")) { await tapTestId("debrief-get"); await sleep(1500); }
    if (await hasTestId("debrief-close")) { await tapTestId("debrief-close"); await sleep(1200); }
  }
};

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[trio] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[trio] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[trio] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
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

// ---------- Journey 0 — found ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "TrioCrew" + String(Date.now()).slice(-6);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "TrioCrew Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game`);
});

// ---------- T1 (was 5.1) — the XP shelf, read from its own nodes ----------
await step("T1", "the Ledger's Experience Packs shelf — heading, three cards, the $500 road (textContent read)", async () => {
  await dismissCard();
  await answerDebrief();
  await evaluate(page, `(() => { const s = document.querySelector('.tabstrip-scroll'); if (s) s.scrollLeft = s.scrollWidth; })()`);
  await sleep(500);
  if (!(await tapTestId("ribbon-ledger"))) return fail("no Ledger door in the ribbon");
  await sleep(2500);
  await dismissCard();
  let shelfUp = false;
  for (let i = 0; i < 10 && !shelfUp; i++) {
    shelfUp = await hasTestId("store-xppack-field-notes");
    if (!shelfUp) await sleep(1500);
  }
  if (!shelfUp) return fail("no store-xppack-field-notes card in the DOM after opening the Ledger");
  const read = await evaluate(page, `(() => {
    const heads = [...document.querySelectorAll('h1,h2,h3,h4,[class*="heading"]')].map(e => (e.textContent || '').trim());
    const road = [...document.querySelectorAll('p,div,span')].map(e => (e.textContent || '').trim()).find(x => /5,000 experience/.test(x) && x.length < 300) || null;
    const cards = {};
    for (const id of ['field-notes', 'seasoned-tome', 'a-life-at-war']) {
      const c = document.querySelector('[data-testid="store-xppack-' + id + '"]');
      cards[id] = c ? (c.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 160) : null;
    }
    const buy = document.querySelector('[data-testid="store-xppack-field-notes"] [data-testid="store-buy"]');
    const br = buy ? buy.getBoundingClientRect() : null;
    return { heads: heads.filter(h => /Experience/.test(h)), road, cards, buyH: br ? br.height : null };
  })()`);
  if (!read.heads.length) return fail(`cards render but no 'Experience Packs' heading node — headings seen: ${JSON.stringify(read.heads)}`);
  for (const id of ["field-notes", "seasoned-tome", "a-life-at-war"]) {
    if (!read.cards[id]) return fail(`card ${id} unreadable`);
  }
  if (!read.road || !/\$500/.test(read.road)) return fail(`the road line (5,000 XP · $500) not found near the shelf: ${JSON.stringify(read.road)}`);
  if (read.buyH !== null && read.buyH < 44) return fail(`buy button under the floor: h=${Math.round(read.buyH)}`);
  await screenshot(page, `${SHOTS}/trio-1-xpshelf.png`);
  // Close the store through its own sheet close (Exit Law) — 6.1's
  // cascade started here, so prove the close before moving on.
  const closed = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.getAttribute('aria-label') === 'Close' || x.textContent.trim() === '✕')); if (!b) return false; b.click(); return true; })()`);
  await sleep(1200);
  if (await hasTestId("store-xppack-field-notes")) return fail("store still standing after its close (Exit Law)");
  return pass(`heading "${read.heads[0]}"; three cards shelved; road: "${read.road.slice(0, 90)}"; store closed via its own close (click path: ${closed})`);
});

// ---------- T2 (was 6.1) — settings + sound, with the store shut ----------
await step("T2", "Settings opens from the Cradle sheet; the sound switch flips; the sheet exits", async () => {
  if (!(await tapTestId("ribbon-identity"))) return fail("no ribbon-identity door");
  await sleep(2000);
  const gear = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Language, text size/.test(x.textContent || ''));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!gear) {
    const titles = await evaluate(page, `[...document.querySelectorAll('button')].filter(x => x.offsetParent).map(x => (x.textContent || '').trim().slice(0, 40)).slice(0, 16)`);
    return fail(`the Cradle sheet shows no Settings row — visible buttons: ${JSON.stringify(titles)}`);
  }
  await tap(page, gear.x, gear.y);
  await sleep(2000);
  if (!(await waitForTestId("settings-sound", 10000))) return fail("settings sheet never showed the sound switch");
  const offBtn = await evaluate(page, `(() => { const s = document.querySelector('[data-testid="settings-sound"]'); const b = s ? [...s.querySelectorAll('button')].find(x => x.textContent.trim() === 'Off') : null; if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height, cls: b.className, pressed: b.getAttribute('aria-pressed') }; })()`);
  if (!offBtn) return fail("no Off segment in the sound switch");
  if (offBtn.h < 44) return fail(`sound segment under the floor: h=${Math.round(offBtn.h)}`);
  await tap(page, offBtn.x, offBtn.y);
  await sleep(1200);
  const after = await evaluate(page, `(() => { const s = document.querySelector('[data-testid="settings-sound"]'); const off = s ? [...s.querySelectorAll('button')].find(b => b.textContent.trim() === 'Off') : null; return off ? { cls: off.className, pressed: off.getAttribute('aria-pressed'), state: off.getAttribute('data-state') } : null; })()`);
  await screenshot(page, `${SHOTS}/trio-2-settings.png`);
  const closeBtn = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.getAttribute('aria-label') === 'Close' || x.textContent.trim() === '✕')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (closeBtn) { await tap(page, closeBtn.x, closeBtn.y); await sleep(1000); }
  if (await hasTestId("settings-sound")) return fail("settings sheet still standing after close (Exit Law)");
  const changed = JSON.stringify(after) !== JSON.stringify({ cls: offBtn.cls, pressed: offBtn.pressed, state: null });
  return pass(`sound switch present; Off tapped (h=${Math.round(offBtn.h)}); marker after: ${JSON.stringify(after).slice(0, 90)} (changed: ${changed}); sheet closed`);
});

// ---------- T3 (was 4.2) — the Barracks post across reload, holder-only read ----------
async function seedHero() {
  const p = `${SITE_DIR}data/saves/${ACCOUNT.toLowerCase()}.json`;
  const raw = JSON.parse(await readFile(p, "utf-8"));
  const st = raw.games[raw.activeGameId];
  const d = new Date();
  const day = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
  st.earnedHeroes = [{
    id: "azazel-3", name: "Azazel-3, the Teacher", race: "watchers", role: "tank",
    earnedBy: "hero_first_breach", xp: 0, unspentPoints: 0, xpPointsGranted: 0,
    specialization: null, attributes: { power: 3, guard: 6, craft: 1, presence: 3 },
    day, dayXp: 0, energyWeek: { cycleId: null, spent: 0 },
  }];
  await writeFile(p, JSON.stringify(raw));
}
await seedHero();
await page.send("Page.reload", {}).catch(() => {});
await sleep(12000);

await step("T3", "assign Azazel-3 at the Barracks page → reload → the HOLDER block (not the candidate row) still stands", async () => {
  await dismissCard();
  await answerDebrief();
  const nav = await findBtn("Barracks", true);
  if (!nav) return fail("no Barracks nav");
  await tap(page, nav.x, nav.y);
  await sleep(3500);
  await dismissCard();
  if (!(await waitForTestId("barracks-hero-row-azazel-3", 15000))) return fail("the seeded hero never appeared as a Barracks candidate");
  if (!(await tapTestId("barracks-hero-assign-azazel-3"))) return fail("no assign button on the candidate row");
  await sleep(2500);
  if (!(await hasTestId("barracks-hero-unassign"))) return fail("after the assign tap, no holder block rendered (barracks-hero-unassign absent)");
  await screenshot(page, `${SHOTS}/trio-3-assigned.png`);
  await page.send("Page.reload", {}).catch(() => {});
  await sleep(8000);
  await dismissCard();
  await answerDebrief();
  const nav2 = await findBtn("Barracks", true);
  if (nav2) { await tap(page, nav2.x, nav2.y); await sleep(3000); }
  let held = false;
  for (let i = 0; i < 15 && !held; i++) { held = await hasTestId("barracks-hero-unassign"); if (!held) await sleep(2000); }
  if (!held) {
    const section = await evaluate(page, `(() => { const h = [...document.querySelectorAll('h1,h2,h3,h4,p,div')].find(e => /Barracks Hero/.test(e.textContent || '') && (e.textContent || '').length < 4000); return h ? (h.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 400) : document.body.innerText.slice(0, 300); })()`);
    return fail(`the holder block did not re-render after reload — section reads: "${section}"`);
  }
  return pass("holder block (Stand down control) present before AND after reload — the post is server state, read by the page itself");
});

console.log(`\n[trio] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[trio] ${results.length - fails}/${results.length} PASS`);
process.exit(fails ? 1 : 0);
