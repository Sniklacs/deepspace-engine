// TARGETED CHECK — THE SAMITRA SANCTUARY (owner 2026-10-22): the
// game's hospital, its own door and page. Driven at phone size
// (390×844, touch) on a fresh profile against a locally served build
// of the current tree, house method (same boot as squad-check.mjs):
// land → found → the Sanctuary door in the bottom nav → the ward's
// capacity readout (0 of 20 beds) → the honest empty states (empty
// ward, no wounded in the garrison, keeper's post vacant, no heroes
// yet) → the house's own research tree (four lines, Study buttons at
// the 44px floor) → the Codices gate explains itself in one line
// beside the way forward.
//
// WHAT THIS PROBE DOES NOT DRIVE, honestly: wounded intake, a healing
// completion, keeper assignment, and field regen. A fresh account has
// no wounded (they are made by resolved war battles), no heroes to
// post (heroes are earned, never seeded), and no Warmonger Warden to
// stand beside. Those mechanics are pinned at the unit level against
// the real resolution/billing seams — wounds.test.ts,
// sanctuary.test.ts, capstones.test.ts — and the probe never fakes a
// wounded cohort to reach them.
// Screenshots in shots/.
// Run: cd site && bun flow-check/sanctuary-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4521);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile";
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
    try { await screenshot(page, `${SHOTS}/sanctuary-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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

// ---------- boot (house pattern, copied from squad-check.mjs) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[sanct] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[sanct] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[sanct] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[sanct] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
const ACCOUNT = "SanctCrew" + String(Date.now()).slice(-6);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "SanctCrew Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- nav helpers (squad-check's discipline) ----------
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
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};

// ---------- Journey 1 — the Sanctuary door and the honest empty house ----------
await step("1.1", "the Sanctuary door — its own slot in the nav, its own page", async () => {
  await dismissCard();
  if (!(await tapNav("nav-sanctuary"))) return fail("nav-sanctuary slot absent from the bottom nav");
  for (let i = 0; i < 10; i++) {
    await sleep(1200);
    if (await byTestId("sanctuary-tab")) break;
  }
  const tab = await byTestId("sanctuary-tab");
  if (!tab) return fail("sanctuary-tab never rendered after tapping its door");
  const t = await bodyText();
  if (!/Samitra Sanctuary/.test(t)) return fail("the house's name missing from its own page");
  await screenshot(page, `${SHOTS}/sanctuary-1-door.png`);
  return pass("door tapped → the Sanctuary page renders under its own name");
});

await step("1.2", "capacity readout — the ledgered roof, 0 of 20 beds", async () => {
  const cap = await byTestId("sanctuary-capacity");
  if (!cap) return fail("sanctuary-capacity readout absent");
  if (!/0\s*\/\s*20/.test(cap.text)) return fail(`capacity readout wrong on a fresh house: "${cap.text}"`);
  const empty = await byTestId("sanctuary-ward-empty");
  if (!empty) return fail("the empty-ward state never rendered");
  return pass(`capacity reads "${cap.text}"; the ward stands empty and says so`);
});

await step("1.3", "admissions — the honest no-wounded state, in plain words", async () => {
  const full = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="sanctuary-no-wounded"]'); return e ? (e.textContent || '').replace(/\\s+/g, ' ').trim() : null; })()`);
  if (!full) return fail("sanctuary-no-wounded state absent");
  if (!/half health/.test(full)) return fail(`the unadmitted-wounded rule isn't stated: "${full.slice(0, 200)}"`);
  return pass(`reads: "${full.slice(0, 130)}…"`);
});

await step("1.4", "the keeper's post — vacant, and no heroes to post on a fresh account", async () => {
  const vacant = await byTestId("sanctuary-keeper-vacant");
  if (!vacant) return fail("sanctuary-keeper-vacant state absent");
  const t = await bodyText();
  if (!/No heroes yet/.test(t)) return fail("the no-heroes line missing from the keeper section");
  return pass("post stands empty and honest; heroes are earned, and this account has none");
});

await step("1.5", "the house's studies — four lines, Study buttons at the 44px floor", async () => {
  await evaluate(page, `document.querySelector('[data-testid="sanctuary-research"]')?.scrollIntoView({block:'start'})`);
  await sleep(600);
  for (const line of ["keeper", "speed", "cost", "capacity"]) {
    const card = await byTestId(`sanctuary-line-${line}`);
    if (!card) return fail(`research line card missing: ${line}`);
    const btn = await byTestId(`sanctuary-study-${line}`);
    if (!btn) return fail(`study button missing on line: ${line}`);
    if (btn.h < 44) return fail(`study button below the 44px floor on ${line}: h=${btn.h}`);
  }
  await screenshot(page, `${SHOTS}/sanctuary-2-studies.png`);
  return pass("keeper / speed / cost / capacity cards all render with Study doors ≥44px");
});

await step("1.6", "the Codices gate — one line, and it names the way forward", async () => {
  if (!(await tapTestId("sanctuary-study-capacity"))) return fail("couldn't tap the More Beds study button");
  await sleep(800);
  const gate = await byTestId("sanctuary-gate");
  if (!gate) return fail("no gate line after tapping Study with 0 Codices");
  if (!/Codices/.test(gate.text)) return fail(`gate line doesn't name the gate: "${gate.text}"`);
  if (!/earn/i.test(gate.text)) return fail(`gate line doesn't point the way forward: "${gate.text}"`);
  // The gate must not have started a study it couldn't pay for.
  const card = await byTestId("sanctuary-line-capacity");
  if (!/Level 0 of 5/.test(card.text)) return fail(`a gated tap still advanced the line: "${card.text.slice(0, 120)}"`);
  return pass(`gate reads: "${gate.text}"`);
});

await step("1.7", "every button on the page meets the 44px floor", async () => {
  const small = await evaluate(page, `(() => {
    const root = document.querySelector('[data-testid="sanctuary-tab"]');
    if (!root) return null;
    return [...root.querySelectorAll('button')].map(b => { const r = b.getBoundingClientRect(); return { text: (b.textContent || '').trim().slice(0, 30), h: Math.round(r.height) }; }).filter(x => x.h > 0 && x.h < 44);
  })()`);
  if (small === null) return fail("sanctuary-tab vanished before the audit");
  if (small.length) return fail(`buttons under 44px: ${JSON.stringify(small.slice(0, 4))}`);
  return pass("all visible Sanctuary buttons ≥44px");
});

console.log(`\n[sanct] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[sanct] ${results.length - fails}/${results.length} PASS`);
process.exit(fails ? 1 : 0);
