// TARGETED DRIVE — LAST-ACTIVE CLOCK FIX (lastactive-fix crew, Nov 3 2026).
// One local draconians world through the REAL vercel-entry handler
// (flow-check/serve-entry.mjs), seeded through the store with the two
// save-compat fixtures (flow-check/lastactive-seed.mjs):
//   A freshplay — worldMap.lastActive frozen 60d ago (as every live save
//     carries it), lastTick 1h ago → the World page must read ACTIVE with
//     a sane "abandons in …" countdown, NOT the abandoned banner.
//   B idle31 — every real activity stamp 31+ days old → ABANDONED on its
//     STORED save, which is where the idle verdict operates (the census
//     over saves, foreign readers). Proven by lastactive-reader-check.mjs
//     against the stored fixture through the game's own store + the same
//     isAbandoned(lastActivityOf(state)) expression the view evaluates.
//     In-session, a RETURNED owner's client advances the loaded state, so
//     idle31's own card reads active — observed and framed (777-ember
//     header proves it is idle31's own state on screen; the stored save
//     keeps its 31-day stamp on disk, verified). Return IS the reclaim.
// The old code read wm.lastActive alone: fixture A would have shown the
// amber abandoned banner. Frames are eyeballed by the crew after the run.
// Server runs from its own scratch cwd; only this script's PIDs are killed.
// Run: cd site && bun flow-check/lastactive-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep, screenshot } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const ROOT = "/home/hatch/workspace/lastactive-drive";
const SCRATCH = `${ROOT}/world`;
const SHOTS = new URL("./shots-lastactive/", import.meta.url).pathname;
const PORT = 4613;
const BASE = `http://127.0.0.1:${PORT}`;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(4)} ${name}${note ? " — " + note : ""}`);
}
const pass = (note) => ({ status: "PASS", note });
const fail = (note) => ({ status: "FAIL", note });
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 300));
    return undefined;
  }
}
const norm = (s) => (s || "").replace(/\s+/g, " ").trim();
const bodyText = () => evaluate(page, `document.body.innerText`);
// findBtn / setInputEl / tapExactCenter: the raid-census crew's proven
// helpers, verbatim in behavior — findBtn scrolls the target into view
// BEFORE reading coordinates (an unscrolled low button's tap lands on
// whatever covers it — the documented drive defect this avoids).
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const setInputEl = (expr, value) => evaluate(page, `(() => {
  const inp = ${expr};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
async function tapExactCenter(text) {
  const pt = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button, [role="button"], a')].find(x => x.offsetParent && x.textContent.trim() === ${JSON.stringify(text)});
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
}
async function dismissFloats() {
  for (const re of [/^Skip/i, /Not now/i, /Later/i, /Dismiss/i]) {
    const b = await findBtn(re);
    if (b) { await tap(page, b.x, b.y); await sleep(700); }
  }
}
// FIRST VISIT walkthrough cards mount per page and cover the surface —
// tap the card's own ✕ until it is gone (the census crew's lesson).
async function dismissFirstVisit() {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText();
    if (!/FIRST VISIT/i.test(t)) return;
    const x = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find(el => el.offsetParent && el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!x) return;
    await tap(page, x.x, x.y);
    await sleep(800);
  }
}
async function dismissSurfaceFloats() {
  const got = await findBtn(/Got it/i);
  if (got) { await tap(page, got.x, got.y); await sleep(700); }
  await dismissFirstVisit();
  await dismissFloats();
}
async function loginAs(uname) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(6000);
  let t = await bodyText();
  if (/Tap to enter/i.test(t)) {
    const door = await findBtn(/Tap to enter/i);
    if (door) { await tap(page, door.x, door.y); await sleep(2500); t = await bodyText(); }
  }
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(2000); t = await bodyText(); }
  }
  if (/Create an account|Sign Up/i.test(t)) {
    const tab = await findBtn("Log In", true);
    if (tab) { await tap(page, tab.x, tab.y); await sleep(800); }
  }
  if (!await setInputEl(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, uname)) return fail("no username input");
  if (!await setInputEl(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "test1234")) return fail("no password input");
  await sleep(600);
  const filled = await evaluate(page, `(() => [...document.querySelectorAll('input')].map(i => ({ type: i.type, len: (i.value || '').length })))()`);
  if (!filled.some((i) => i.len === uname.length) || !filled.some((i) => i.type === "password" && i.len === 8)) {
    return fail(`inputs did not hold values: ${JSON.stringify(filled)}`);
  }
  const submit = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /enter|log ?in/i.test(b.textContent) && b.getBoundingClientRect().width > 150);
    const b = bs[bs.length - 1];
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
  })()`);
  if (!submit) return fail("no wide enter/login submit found");
  await tap(page, submit.x, submit.y);
  await sleep(5000);
  t = await bodyText();
  const authErr = norm(t).match(/Incorrect password|No colony with that name/);
  if (authErr) return fail(`login refused: ${authErr[0]}`);
  if (!await findBtn(/^Lab$/)) { await screenshot(page, `${SHOTS}/00-login-stuck-${uname}.png`); return fail(`no Lab nav after login; saw: ${norm(t).slice(0, 200)}`); }
  return pass(`in game as ${uname} (${submit.text})`);
}
async function readOwnBanner() {
  // The own-colony card ("Your colony is active." / "Your colony has gone
  // quiet…") lives in WorldMapView behind the Colonies door. The legend
  // also carries a "Your colony" layer label, so only the exact card
  // phrases count. The door tap races page settle — retry the open until
  // the card text stands, then scroll the card into view for the frame
  // and return the card-scoped window.
  const cardRe = /Your colony (is active|has gone quiet)/;
  for (let i = 0; i < 6; i++) {
    const t = norm(await bodyText());
    if (cardRe.test(t)) {
      await evaluate(page, `(() => {
        const el = [...document.querySelectorAll('p, div')].find(e => e.offsetParent && /Your colony (is active|has gone quiet)/.test(e.textContent) && e.textContent.length < 400);
        if (el) el.scrollIntoView({ block: 'center' });
        return !!el;
      })()`);
      await sleep(600);
      const j = t.search(cardRe);
      return t.slice(Math.max(0, j - 40), j + 220);
    }
    await tapExactCenter("🗺️ Colonies, raids & intel");
    await sleep(2000);
  }
  return norm(await bodyText()).slice(0, 300);
}

// PORT PRE-FLIGHT — refuse to start on an occupied port (an orphan would
// silently serve the drive someone else's world).
{
  const taken = await fetch(`${BASE}/api/health`).then(() => true).catch(() => false);
  if (taken) { console.error(`[lastactive] port ${PORT} already held — kill the holder first (this drive kills only its own PIDs)`); process.exit(2); }
}
await rm(`${SCRATCH}/data`, { recursive: true, force: true });
await mkdir(SCRATCH, { recursive: true });
await mkdir(SHOTS, { recursive: true });

// Seed BEFORE boot (file store; race-free).
execFileSync("bun", [`${SITE_DIR}flow-check/lastactive-seed.mjs`], { cwd: SCRATCH, stdio: "inherit" });

const server = spawn("bash", ["-c", `cd ${JSON.stringify(SCRATCH)} && exec bun ${JSON.stringify(SITE_DIR + "flow-check/serve-entry.mjs")} ${PORT}`], {
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "Drive-local world." },
});
server.stdout.on("data", (d) => process.stdout.write(d));
server.stderr.on("data", (d) => process.stderr.write(d));

try {
  await step("S0", "local world answers /api/health as draconians-world", async () => {
    for (let i = 0; i < 90; i++) {
      try {
        const j = await (await fetch(`${BASE}/api/health`)).json();
        if (j && j.worldId === "draconians-world") return pass(`serverBuild=${j.serverBuild}`);
      } catch { /* not yet */ }
      await sleep(1000);
    }
    return fail("world never came up");
  });

  const cases = [
    { id: "A", uname: "freshplay", profile: `${ROOT}/profile-a`, shot: "A-freshplay-world.png",
      check: (t) => /Your colony is active/.test(t) && /abandons in/.test(t)
        ? pass(`own card: "${t.trim()}"`)
        : fail(`expected ACTIVE own card; card window: "${t.trim().slice(0, 200)}"`) },
    { id: "B", uname: "idle31", profile: `${ROOT}/profile-b`, shot: "B-idle31-world.png",
      name: "idle31: returned owner reads ACTIVE in-session (stored-save idle verdict: reader-check)",
      check: (t) => /Your colony is active/.test(t) && /abandons in/.test(t)
        ? pass(`own card in-session: "${t.trim().slice(0, 120)}" — frame header must show 777 embers (its own state)`)
        : fail(`expected in-session ACTIVE card for the returned owner; card window: "${t.trim().slice(0, 200)}"`) },
  ];
  for (const c of cases) {
    await rm(c.profile, { recursive: true, force: true });
    const { proc: chromeProc, wsUrl } = await launchChrome(c.profile);
    try {
      const browser = await CDP.connect(wsUrl);
      page = await attachPage(browser, "about:blank");
      await page.send("Network.enable").catch(() => {});
      await emulate(page, { width: 390, height: 844, dpr: 2 });
      browser.on((msg) => {
        if (msg.sessionId !== page.sessionId) return;
        if (msg.method === "Runtime.exceptionThrown") {
          const d = msg.params.exceptionDetails;
          exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
        }
        if (msg.method === "Page.javascriptDialogOpening") {
          page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
        }
      });
      await step(`${c.id}1`, `login ${c.uname}`, () => loginAs(c.uname));
      await dismissFloats();
      await step(`${c.id}2`, c.name || `${c.uname}: World page own-colony verdict`, async () => {
        const world = await findBtn(/^World$/);
        if (!world) return fail("no World nav");
        await tap(page, world.x, world.y);
        await sleep(3000);
        await dismissSurfaceFloats();
        const t = await readOwnBanner();
        await screenshot(page, `${SHOTS}/${c.shot}`);
        return c.check(t);
      });
    } finally {
      chromeProc.kill("SIGKILL");
    }
  }
} finally {
  server.kill("SIGKILL");
}

const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[lastactive] ${results.length - fails.length}/${results.length} PASS · JS exceptions: ${exceptions.length}`);
if (exceptions.length) console.log(`[lastactive] exceptions: ${exceptions.slice(0, 3).join(" | ")}`);
process.exit(fails.length ? 1 : 0);
