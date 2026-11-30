// TARGETED CHECK — TERRITORY MATERIALS SUB-STACK (owner 2026-10-24:
// "a sub stack under Territory Materials so we know what materials
// we've collected and how many of them"). Driven at phone size
// (390×844, touch) on a fresh profile against a locally served build
// of the current tree, house method (same boot as tiers-check.mjs):
// land → found → seed the mats record with known per-race counts →
// reload → open the stash (ribbon identity → CradleSheet) → the
// Territory materials row reads the aggregate (10) folded, with no
// breakdown in the DOM → its toggle measures ≥44px → tap → the
// sub-stack unfolds IN PLACE naming all six races with their own
// counts (2/0/3/0/0/5) → tap again → folds shut → the ⓘ door still
// opens the explanation sheet. Screenshots in shots/.
// Run: cd site && bun flow-check/mats-substack-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4531);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-tm";
const W = Number(process.env.FLOW_WIDTH || 390), H = Number(process.env.FLOW_HEIGHT || 844);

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
    try { await screenshot(page, `${SHOTS}/mats-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
    text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 400), disabled: !!el.disabled,
    expanded: el.getAttribute('aria-expanded') };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await sleep(350);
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
  for (let i = 0; i < 6; i++) {
    const card = await byTestId("walkthrough-card").catch(() => null);
    if (!card) break;
    if (!(await tapTestId("walk-exit"))) break;
    await sleep(800);
  }
};
// The Daily Debrief window stands over the scene at first login and eats
// taps aimed at the ribbon (trio-check's answerDebrief, copied): send it
// away through its own doors before driving the surface beneath it.
const hasTestId = async (id) => !!(await byTestId(id).catch(() => null));
const answerDebrief = async () => {
  if (!(await hasTestId("debrief-window").catch(() => false))) return;
  if (await hasTestId("debrief-later")) { await tapTestId("debrief-later"); await sleep(1200); }
  if (await hasTestId("debrief-window")) {
    if (await hasTestId("debrief-get")) { await tapTestId("debrief-get"); await sleep(1500); }
    if (await hasTestId("debrief-close")) { await tapTestId("debrief-close"); await sleep(1200); }
  }
};
const clearOverlays = async () => { await dismissCard(); await answerDebrief(); };

// ---------- save seeding (the file store reads from disk per load) ----------
const ACCOUNT = "MatsCrew" + String(Date.now()).slice(-6);
const savePath = () => `${SITE_DIR}data/saves/${ACCOUNT.toLowerCase()}.json`;
async function readSave() {
  const raw = JSON.parse(await readFile(savePath(), "utf-8"));
  return { raw, st: raw.games[raw.activeGameId] };
}
async function editSave(fn) {
  const { raw, st } = await readSave();
  fn(st);
  await writeFile(savePath(), JSON.stringify(raw));
}
const reload = async () => {
  await page.send("Page.reload", {}).catch(() => {});
  await sleep(6000);
};

// ---------- boot (house pattern, copied from tiers-check.mjs) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[mats] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[mats] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[mats] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[mats] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- Journey 0 — the standard test player's road in ----------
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "MatsCrew Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — seed known per-race mats ----------
const SEED = { grays: 2, nephilim: 0, draconians: 3, anunnaki: 0, ashtar: 0, watchers: 5 };
await step("1.1", "seed mats (grays 2 · draconians 3 · watchers 5 · rest 0 = 10)", async () => {
  await editSave((st) => { st.resources.mats = { ...SEED }; });
  await reload();
  await clearOverlays();
  const { st } = await readSave();
  const sum = Object.values(st.resources.mats).reduce((a, b) => a + b, 0);
  if (sum !== 10) return fail(`save mats sum ${sum}, expected 10`);
  return pass("save carries the seeded record");
});

// ---------- Journey 2 — the stash: folded → unfolded → folded ----------
await step("2.1", "open the stash; the mats row reads the aggregate, folded", async () => {
  // Poll like goNav: overlays (debrief, first-visit cards) can eat the
  // first identity tap or mount over the sheet — dismiss, tap, re-check.
  let row = null;
  for (let i = 0; i < 6 && !row; i++) {
    await clearOverlays();
    row = await byTestId("cradle-mats-row");
    if (row) break;
    console.log(`  [stash] try ${i}: tapping ribbon-identity`);
    if (!(await tapTestId("ribbon-identity"))) { await sleep(800); continue; }
    await sleep(1600);
    row = await byTestId("cradle-mats-row");
  }
  if (!row) {
    const t = await bodyText().catch(() => "");
    return fail(`no cradle-mats-row in the sheet; screen reads: ${t.slice(0, 200).replace(/\s+/g, " ")}`);
  }
  if (!/Territory materials/.test(row.text)) return fail(`row text unexpected: ${row.text.slice(0, 120)}`);
  if (!/\b10\b/.test(row.text)) return fail(`aggregate 10 not on the row face: ${row.text.slice(0, 120)}`);
  const toggle = await byTestId("cradle-mats-toggle");
  if (!toggle) return fail("no cradle-mats-toggle");
  if (toggle.expanded !== "false") return fail(`toggle aria-expanded=${toggle.expanded}, expected false`);
  if (toggle.h < 44) return fail(`toggle height ${toggle.h}px < 44px floor`);
  if (await byTestId("cradle-mats-breakdown")) return fail("breakdown present while folded");
  await screenshot(page, `${SHOTS}/mats-1-folded.png`);
  return pass(`row face: "${row.text.slice(0, 80)}"; toggle ${Math.round(toggle.h)}px tall`);
});

await step("2.2", "tap the row — the sub-stack unfolds in place, all six races", async () => {
  if (!(await tapTestId("cradle-mats-toggle"))) return fail("toggle tap missed");
  await sleep(900);
  const bd = await byTestId("cradle-mats-breakdown");
  if (!bd) return fail("no breakdown after tap");
  const toggle = await byTestId("cradle-mats-toggle");
  if (toggle.expanded !== "true") return fail(`aria-expanded=${toggle.expanded} after tap`);
  const want = [
    ["cradle-mats-grays", "The Grays", "2"],
    ["cradle-mats-nephilim", "The Nephilim", "0"],
    ["cradle-mats-draconians", "The Draconians", "3"],
    ["cradle-mats-anunnaki", "The Anunnaki", "0"],
    ["cradle-mats-ashtar", "The Ashtar Command / Pleiadians", "0"],
    ["cradle-mats-watchers", "The Watchers (The Grigori)", "5"],
  ];
  for (const [id, name, n] of want) {
    const row = await byTestId(id);
    if (!row) return fail(`sub-row ${id} missing`);
    // textContent runs name and count together ("The Grays2") — strip
    // the name and require the remainder to be exactly the count.
    if (!row.text.includes(name)) return fail(`sub-row ${id} reads "${row.text}", expected ${name}`);
    const rest = row.text.replace(name, "").trim();
    if (rest !== n) return fail(`sub-row ${id} reads "${row.text}", expected count ${n} (remainder "${rest}")`);
  }
  await screenshot(page, `${SHOTS}/mats-2-unfolded.png`);
  return pass("six sub-rows: Grays 2 · Nephilim 0 · Draconians 3 · Anunnaki 0 · Ashtar 0 · Watchers 5 — sum 10 = the face");
});

await step("2.3", "tap again — the stack folds shut", async () => {
  if (!(await tapTestId("cradle-mats-toggle"))) return fail("toggle tap missed");
  await sleep(900);
  if (await byTestId("cradle-mats-breakdown")) return fail("breakdown still present after second tap");
  const toggle = await byTestId("cradle-mats-toggle");
  if (toggle.expanded !== "false") return fail(`aria-expanded=${toggle.expanded} after fold`);
  return pass("folded shut; aria-expanded back to false");
});

await step("2.4", "the ⓘ door still opens the explanation sheet", async () => {
  const info = await evaluate(page, `(() => {
    const row = document.querySelector('[data-testid="cradle-mats-row"]');
    if (!row) return null;
    const b = [...row.querySelectorAll('button')].find(x => /Territory materials/i.test(x.getAttribute('aria-label') || '') && !x.hasAttribute('aria-expanded'));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!info) return fail("no ⓘ button on the mats row");
  await tap(page, info.x, info.y);
  await sleep(1200);
  const t = await bodyText();
  if (!/Territory materials/.test(t) || !/You hold|unique supply/i.test(t)) return fail("explanation sheet did not open");
  const close = await findBtn(/Close/i);
  if (close) { await tap(page, close.x, close.y); await sleep(600); }
  return pass("explanation sheet opened from the row's ⓘ and closed");
});

await step("3.1", "no JS exceptions across the drive", async () => {
  if (exceptions.length) return fail(`${exceptions.length} exception(s): ${exceptions[0]}`);
  return pass("0 exceptions");
});

const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[mats] ${results.length - fails.length}/${results.length} PASS · exceptions: ${exceptions.length}`);
process.exit(fails.length ? 1 : 0);
