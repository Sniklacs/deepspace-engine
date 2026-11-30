// NAMING FOCUS DRIVE — item 15 (owner, Oct 27 2026 07:13 EDT): typing
// "Gadreel's Ember Tear" into the relic naming popup on his Android,
// "the fucking keyboard keeps closing" mid-type until he gave up.
//
// ROOT CAUSE (convicted by read before this drive was written):
// components/Sheet.tsx ran its focus effect on [open, onClose]; every
// consumer passes an inline onClose, so EVERY parent re-render (the
// play screen's 4 s state refresh, its 1 s tick) tore the effect down
// and re-ran it — cleanup restored focus away, and the re-run's 30 ms
// timer seized focus for the sheet's first focusable element. The
// naming popup lives inside the Forge sheet, so focus was ripped out
// of the name input on every re-render — and on Android an input blur
// IS the keyboard closing. The fix runs the effect once per open.
//
// PROOF STANDARD: a MOBILE viewport (390×844, touch), the REAL popup
// on the REAL account's vault, a full three-word name typed ONE
// CHARACTER AT A TIME through the CDP text-input path. After EVERY
// character: the input must still be document.activeElement and its
// value must equal the typed prefix. Mid-name, the drive idles 6 s
// (longer than the 4 s state refresh) and asserts focus survives
// untouched. The drive then backs out with "Not yet" — it NEVER
// speaks the name; the name is the owner's to speak himself.
//
// Boot = the house pattern (beachground-check): local vite build of
// THIS tree, served locally under the test world's hostname, on a
// FRESH LOCAL account founded through the real UI. (CommanderMax
// lives only on the live deployment's database — a local server has
// no such colony; run #1/#2 both died on exactly that. The barrel
// draw is a find with no cost or gate by owner ruling, so a fresh
// colony reaches the same popup through the real doors: found →
// Forge → draw → name. The popup, the Sheet it lives in, and the
// 4 s state refresh that stole its focus are identical.)
//
// Run: FLOW_CDP_PORT=9573 bun flow-check/naming-focus-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-namingfocus/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4547);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-namingfocus";
const USER = "NameCrew" + String(Date.now()).slice(-6);
const PASS = "Pan!Pass2026x";
const NAME = "Gadreel's Ember Tear";

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${SHOTS}/fail-${id}.png`); } catch {}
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
    text: (el.textContent || '').trim().slice(0, 400), disabled: !!el.disabled };
})()`);
async function waitFor(re, ms = 60000, label = "") {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (re.test(t)) return t;
    await sleep(1500);
  }
  throw new Error(`waitFor timeout: ${label || re}`);
}

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[namingfocus] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[namingfocus] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[namingfocus] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 390, height: 844, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 160));
  }
});

// ---------- 1. sign up + found (beachground-check pattern) ----------
await step("0.9", "language gate passed (fresh profile)", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  // A fresh profile meets the language chooser first — English is
  // preselected; one tap on Continue passes it. (A warm profile never
  // shows it; then this step is a no-op pass.)
  for (let i = 0; i < 14; i++) {
    const t = await bodyText().catch(() => "");
    if (/Choose your language/i.test(t)) {
      const c = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      if (c) { await tap(page, c.x, c.y); await sleep(2000); }
    } else if (/Create an account|Log in|Formations Grounds/i.test(t)) {
      return pass("through the gate");
    }
    await sleep(1200);
  }
  const t = await bodyText().catch(() => "");
  return /Choose your language/i.test(t) ? fail("language gate never passed") : pass("gate absent or passed");
});
await step("1.0", "auth surface renders", async () => {
  const t = await waitFor(/Create an account|Log in|Username|Colony name|Formations Grounds/i, 120000, "auth-or-session");
  return pass(t.slice(0, 80).replace(/\n/g, " | "), shellHealth?.serverBuild);
});
const domClickBtn = (text, last = false) => evaluate(page, `(() => {
  const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === ${JSON.stringify(text)});
  const b = ${last ? "bs[bs.length - 1]" : "bs[0]"};
  if (!b) return false;
  b.scrollIntoView({ block: 'center' });
  b.click();
  return true;
})()`);
await step("1.1", "sign up + found a colony (fresh local account)", async () => {
  const inGame = async () => !!(await findBtn("World", true).catch(() => null));
  if (await inGame()) return pass("session restored — already in game");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  const userOk = await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, USER);
  const passOk = await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASS);
  if (!userOk || !passOk) return fail(`signup inputs not found user=${userOk} pass=${passOk}`);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button");
  await tap(page, b.x, b.y);
  await sleep(5000);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Pan Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${USER} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});
async function clearIntroCards() {
  for (let i = 0; i < 12; i++) {
    const t = await bodyText();
    if (!/FIRST VISIT/i.test(t)) return true;
    const acted = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => d.offsetParent && /FIRST VISIT/i.test(d.textContent || '') && (d.textContent || '').length < 900);
      const scope = card || document;
      const btns = [...scope.querySelectorAll('button')].filter(b => b.offsetParent);
      const next = btns.find(b => /Next|Got it|Done|Begin|Close/i.test(b.textContent));
      const x = btns.find(b => (b.textContent || '').trim() === '×' || (b.textContent || '').trim() === '✕' || /close/i.test(b.getAttribute('aria-label') || ''));
      const b = next || x;
      if (!b) return false;
      b.click();
      return true;
    })()`);
    if (!acted) break;
    await sleep(1200);
  }
  return !/FIRST VISIT/i.test(await bodyText());
}
await step("1.5", "first-visit cards cleared (colony)", async () => {
  return (await clearIntroCards()) ? pass("cleared") : fail("intro card still up");
});

// ---------- 2. the Forge ----------
await step("2.0", "Forge door opens the room", async () => {
  const door = await findBtn(/Forge/i);
  if (!door) return fail("no Forge door on the colony view");
  await tap(page, door.x, door.y);
  await sleep(2500);
  let room = await byTestId("forge-room");
  if (!room) {
    await evaluate(page, `(() => { const b = [...document.querySelectorAll('button, [role="button"]')].find(x => x.offsetParent && /Forge/i.test(x.textContent)); if (b) { b.scrollIntoView({ block: 'center' }); b.click(); } return !!b; })()`);
    await sleep(2500);
    room = await byTestId("forge-room");
  }
  return room ? pass("forge-room mounted") : fail("forge-room testid absent");
});
await step("2.05", "first-visit cards cleared (forge)", async () => {
  return (await clearIntroCards()) ? pass("cleared") : fail("forge intro card still up");
});
await step("2.06", "barrel panel settled", async () => {
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    const t = await bodyText();
    if (/Relic Barrel/i.test(t) && /Draw from the barrel/i.test(t)) return pass("panel live");
    await sleep(2000);
  }
  return fail("barrel panel never settled");
});

await step("2.5", "draw a relic from the barrel (a find — no cost, no gate)", async () => {
  // The barrel panel sits BELOW the gear forge in the same sheet —
  // scroll the button into view before reading its coordinates
  // (run #3 tapped its off-screen rect and hit nothing).
  const draw = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="relic-draw"]');
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!draw) return fail("no relic-draw button on the barrel panel");
  await sleep(600);
  await tap(page, draw.x, draw.y);
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    const open = await evaluate(page, `!!document.querySelector('[data-testid^="relic-name-open-"]')`);
    if (open) return pass("relic drawn; its name door stands on the Vault shelf");
    await sleep(1500);
  }
  return fail("draw never produced a nameable relic card");
});

// ---------- 3. open the naming popup ----------
await step("3.0", "naming popup opens", async () => {
  const open = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('[data-testid^="relic-name-open-"]')].find(x => x.offsetParent);
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: b.getAttribute('data-testid') };
  })()`);
  if (!open) return fail("no relic-name-open button after the draw");
  await tap(page, open.x, open.y);
  let pop = null;
  for (let i = 0; i < 8 && !pop; i++) { await sleep(1000); pop = await byTestId("relic-name-popup"); }
  if (!pop) return fail("naming popup did not mount");
  const input = await byTestId("relic-name-input");
  return input ? pass(`popup + input mounted (${open.id})`) : fail("popup mounted without its input");
});
await screenshot(page, `${SHOTS}/01-popup-open.png`);

// ---------- 4. THE TYPING PROOF ----------
const focusState = () => evaluate(page, `(() => {
  const inp = document.querySelector('[data-testid="relic-name-input"]');
  if (!inp) return { gone: true };
  return { active: document.activeElement === inp, val: inp.value,
           activeTag: document.activeElement ? (document.activeElement.getAttribute('data-testid') || document.activeElement.tagName) : null };
})()`);
await step("4.0", "tap the input — focus lands and holds 2s", async () => {
  const pt = await byTestId("relic-name-input");
  if (!pt) return fail("input gone");
  await tap(page, pt.x, pt.y);
  await sleep(2000);
  const s = await focusState();
  return s.active ? pass("focused after tap + 2s") : fail(`not focused after tap: ${JSON.stringify(s)}`);
});
let typedPrefix = "";
await step("4.1", `type "${NAME}" char by char — focus + value after EVERY char`, async () => {
  const losses = [];
  for (let i = 0; i < NAME.length; i++) {
    const ch = NAME[i];
    await page.send("Input.insertText", { text: ch });
    typedPrefix += ch;
    await sleep(140);
    const s = await focusState();
    if (s.gone) { losses.push(`char ${i + 1} '${ch}': INPUT REMOVED FROM DOM`); break; }
    if (!s.active) losses.push(`char ${i + 1} '${ch}': focus lost (active=${s.activeTag})`);
    if (s.val !== typedPrefix) losses.push(`char ${i + 1} '${ch}': value="${s.val}" expected "${typedPrefix}"`);
    if (losses.length) break;
    if (i === 8) {
      // Mid-name idle: longer than the play screen's 4s state refresh —
      // the exact window in which the old focus theft fired.
      await sleep(6000);
      const s2 = await focusState();
      if (!s2.active) losses.push(`mid-name 6s idle: focus lost (active=${s2.activeTag})`);
      if (s2.val !== typedPrefix) losses.push(`mid-name 6s idle: value="${s2.val}"`);
      if (losses.length) break;
    }
  }
  if (losses.length) return fail(losses.join(" ;; "));
  const s = await focusState();
  return pass(`all ${NAME.length} chars landed; final value="${s.val}"; focus never left the input`);
});
await screenshot(page, `${SHOTS}/02-name-typed.png`);
await step("4.2", "the popup reads the full name (word count + confirm armed)", async () => {
  const pop = await byTestId("relic-name-popup");
  const confirm = await byTestId("relic-name-confirm");
  if (!pop || !confirm) return fail("popup or confirm gone");
  const wc = /3\/3/.test(pop.text);
  return wc && !confirm.disabled
    ? pass("3/3 words read; Speak-the-name armed")
    : fail(`wordcount3=${wc} confirmDisabled=${confirm.disabled} text=${pop.text.slice(0, 200)}`);
});

// ---------- 5. back out — the name is the OWNER'S to speak ----------
await step("5.0", "back out WITHOUT naming (the drive never speaks a name)", async () => {
  const c = await byTestId("relic-name-cancel");
  if (!c) return fail("no cancel/exit on the popup");
  await tap(page, c.x, c.y);
  let pop = await byTestId("relic-name-popup");
  for (let i = 0; i < 6 && pop; i++) { await sleep(1000); pop = await byTestId("relic-name-popup"); }
  if (pop) return fail("popup still open after cancel");
  const named = await evaluate(page, `[...document.querySelectorAll('[data-testid^="relic-card-"]')].filter(el => /keeper-named/i.test(el.getAttribute('data-naming') || '')).length`);
  return pass(`popup closed; keeper-named relics still ${named} (unchanged by this drive)`);
});

record("Z", "JS exceptions", exceptions.length === 0 ? "PASS" : "FAIL", exceptions.slice(0, 3).join(" ;; "));
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n=== naming-focus: ${results.length - fails}/${results.length} PASS · build=${shellHealth?.serverBuild ?? "?"} ===`);
process.exit(fails ? 1 : 0);
