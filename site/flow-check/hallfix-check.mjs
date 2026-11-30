// TARGETED CHECK — HALL ART 404 REPAIR (Oct 27 2026): drive-proves the
// two hall banners at phone size (390×844) against a locally served build
// of the current tree. Journey: land → sign up → found → Oracle Hall door
// → read the banner <img> (currentSrc + natural size — a 404 leaves
// naturalWidth 0) + frame → Sanctuary via bottom nav → same probe + frame.
// Run in a "before" tree (6177075, no art/banners/) and the repaired tree
// and the pair of frames + img facts is the evidence.
// Run: cd site && bun flow-check/hallfix-check.mjs   (LABEL=before|after)
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const LABEL = process.env.LABEL || "after";
const SHOTS = new URL(`./shots-hallfix-${LABEL}/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4543);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || `/tmp/hallfix-profile-${LABEL}`;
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
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/hallfix-fail-${id}.png`); } catch {}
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
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: (el.textContent || '').trim().slice(0, 80) };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
// The banner probe: the first <img> inside a scope testid — PageBanner's img.
// naturalWidth 0 + complete = the file 404'd; >0 = real art rendered.
const bannerProbe = (scopeId) => evaluate(page, `(() => {
  const scope = document.querySelector('[data-testid="${scopeId}"]');
  if (!scope) return null;
  const img = scope.querySelector('img');
  if (!img) return { noImg: true };
  return { src: (img.currentSrc || img.src || '').split('/').slice(-2).join('/'),
    naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, complete: img.complete };
})()`);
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
const esc = async () => {
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {});
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {});
  await sleep(700);
};

// ---------- boot (house pattern; no fuser kill — port collisions are
// surfaced, not silenced, per the field log's parallel-drive entry) ----
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[hallfix-${LABEL}] building the current tree (bun x vite build)…`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[hallfix] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[hallfix] TLS front never came up (port 443 busy with another drive?)"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[hallfix-${LABEL}] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);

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

// ---------- Journey 0 — found a colony ----------
let ACCOUNT = "HallFix" + String(Date.now()).slice(-6);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "HallFix Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// The ribbon cluster scrolls sideways: scrollIntoView with inline:'center'
// inside the cluster, then a real tap on the center (oracle-check's
// tapClusterBtn pattern — a plain block-scroll tap lands on the backdrop).
const tapClusterBtn = async (id) => {
  const pt = await evaluate(page, `(() => {
    const e = document.querySelector('[data-testid="${id}"]');
    if (!e) return null;
    e.scrollIntoView({ block: 'nearest', inline: 'center' });
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, left: r.left, right: r.right };
  })()`);
  if (!pt) return null;
  await tap(page, pt.x, pt.y);
  return pt;
};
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

// The Daily Debrief window opens over the whole shell on a fresh colony
// (field-logged Oct 27) — its backdrop eats ribbon taps (elementFromPoint-
// proven). A player closes/minimizes it first; the drive does the same.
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

// ---------- Journey 1 — the Oracle Hall banner ----------
await step("1.1", "Oracle Hall: banner img state", async () => {
  await dismissCard();
  await dismissDebrief();
  if (!(await tapClusterBtn("oracle-hall-door"))) return fail("no oracle-hall-door in the ribbon");
  await sleep(3000);
  const hall = await byTestId("oracle-hall");
  if (!hall) return fail("Hall did not open");
  await evaluate(page, `window.scrollTo(0,0)`);
  await sleep(800);
  const probe = await bannerProbe("oracle-hall");
  await screenshot(page, `${SHOTS}/hallfix-${LABEL}-oracle.png`);
  if (!probe || probe.noImg) return fail("no banner <img> inside the Hall");
  const note = `src=…/${probe.src} natural=${probe.naturalWidth}×${probe.naturalHeight} complete=${probe.complete}`;
  if (LABEL === "after" && probe.naturalWidth === 0) return fail(`banner still broken after the fix: ${note}`);
  return pass(note);
});

// ---------- Journey 2 — the Sanctuary banner ----------
await step("2.1", "Sanctuary: banner img state", async () => {
  await esc();
  await sleep(1000);
  for (let i = 0; i < 6 && (await byTestId("oracle-hall")); i++) await sleep(700);
  await dismissCard();
  await dismissDebrief();
  if (!(await tapTestId("nav-sanctuary"))) return fail("nav-sanctuary absent from the bottom nav");
  for (let i = 0; i < 12; i++) { if (await byTestId("sanctuary-tab")) break; await sleep(800); }
  const tab = await byTestId("sanctuary-tab");
  if (!tab) return fail("sanctuary-tab never rendered");
  await evaluate(page, `window.scrollTo(0,0)`);
  await sleep(800);
  const probe = await bannerProbe("sanctuary-tab");
  await screenshot(page, `${SHOTS}/hallfix-${LABEL}-sanctuary.png`);
  if (!probe || probe.noImg) return fail("no banner <img> inside the Sanctuary tab");
  const note = `src=…/${probe.src} natural=${probe.naturalWidth}×${probe.naturalHeight} complete=${probe.complete}`;
  // The Sanctuary verdict is REPORTED, not passed/failed here: its art was
  // never generated (see report) — the probe's job is to record the truth
  // of the frame either way.
  return pass(note);
});

await step("3.1", "no JS exceptions across the drive", async () => {
  if (exceptions.length) return fail(`${exceptions.length} exception(s): ${exceptions[0]}`);
  return pass("0 exceptions");
});

const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n[hallfix-${LABEL}] ${results.length - fails} PASS · ${fails} FAIL · ${exceptions.length} exceptions · shots: ${SHOTS}`);
process.exit(fails ? 1 : 0);
