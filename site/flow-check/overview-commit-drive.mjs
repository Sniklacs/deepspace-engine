// overview-commit-drive.mjs — THE COMMIT SUPPLIES proof (Nov 24 2026).
//
// Hans's order: inside each landed exploration's box on the Command
// Overview, a COMMIT <N> SUPPLIES button that commits the supplies
// and launches the same run again through the real verb — plus the
// run's attrition line on the entry AND in its report mail, one
// source. Driven on glass (412×915) against overview-commit-seed:
//   1. the landed box shows the attrition line (2 of 5 · 40%) and
//      the button at the engine's own bill (the seed prints it);
//   2. HAMMER the button (6 rapid taps): exactly ONE run launches,
//      supplies drop by EXACTLY the bill, the run stands OUT with
//      its clock, and the box now reads the field-slots block;
//   3. reload: the run persists, no second charge;
//   4. the due team lands in view through the real resolver: its
//      landing record, its report MAIL, and the board's attrition
//      line all carry the same numbers (read off the saved record);
//   5. short variant (supplies 10): NEED / HAVE / SHORT spelled,
//      no button, nothing launches.
// Store reads go through the store layer in-process — the same
// records the server serves.
// Own loopback 127.0.0.173 · CDP 9893 · dist port 4893. NO POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9893";
process.env.FLOW_BIND_IP = "127.0.0.173";
const { launchChrome, CDP, attachPage, evaluate, tap, emulate } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-overview-commit/", import.meta.url).pathname;
const PORT = 4893;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-overview-commit";
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

// The store layer, in-process — read the server's own records.
const { loadAccountSaves } = await import(`${SITE_DIR}src/game/store.ts`);
const { expeditionAttritionSentence } = await import(`${SITE_DIR}src/game/expedition-attrition.ts`);
const readGame = async () => {
  const saves = await loadAccountSaves("ovrerun");
  return saves?.games?.[saves.activeGameId];
};

const exceptions = [];
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[oc] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: false, detail: `NOT REACHED — ${detail}` });
  console.log(`[oc] NOTE  ${name} — NOT REACHED: ${detail}`);
}
const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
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
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[oc] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
// VISIBILITY-TRUTH (runs 4–5's lesson): presence in the DOM is not
// standing on glass — the hall (z-30) can mount BENEATH the Home
// Ground page (z-40) and every presence check passes while the
// player sees the ground. An element counts only when it is the
// topmost thing at its own center.
const vis = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) return false;
  const top = document.elementFromPoint(cx, cy);
  return !!top && (top === el || el.contains(top) || top.contains(el));
})()`).catch(() => false);
// Leave the Home Ground the way the game demands (NO DEATH-DODGE):
// step through the ship's door first (off the ground), THEN the
// Return arrow is allowed to close the page.
const exitGround = async () => {
  if (!(await testIdPresent("home-ground-page"))) return true;
  const door = await findBtn(/Step through the door/i).catch(() => null);
  if (door) { await T(door.x, door.y); await sleep(2200); }
  const ret = await findBtn(/Return to the Cradle/i).catch(() => null);
  if (ret) { await T(ret.x, ret.y); await sleep(1800); }
  return !(await testIdPresent("home-ground-page"));
};
const elText = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); return el ? el.textContent.trim().slice(0, 400) : null; })()`).catch(() => null);
const sectionText = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); return el ? el.innerText : null; })()`).catch(() => null);
const elCenter = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`).catch(() => null);
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  console.log(`[oc] shot ${p}`);
  return p;
}

const skipIntro = async () => {
  for (let i = 0; i < 8; i++) {
    const t = await bodyText().catch(() => "");
    if (!/SKIP INTRO/i.test(t)) return true;
    const b = await findBtn(/Skip Intro/i).catch(() => null);
    if (b) { await T(b.x, b.y); }
    await sleep(1200);
  }
  const t = await bodyText().catch(() => "");
  return !/SKIP INTRO/i.test(t);
};

async function dismissOverlays(rounds = 10) {
  for (let i = 0; i < rounds; i++) {
    const meet = await evaluate(page, `(() => {
      const root = document.querySelector('[data-testid="adjutant-meet"]');
      if (!root) return null;
      const clickables = [...root.querySelectorAll('button, [role="button"], a')];
      const x = clickables.find((el) => /^\\s*(✕|×|x)\\s*$/i.test(el.textContent || '') || /close|dismiss/i.test(el.getAttribute('aria-label') || ''));
      if (!x) return { labels: clickables.map((el) => (el.textContent || '').trim().slice(0, 24)) };
      const r = x.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (meet && meet.x !== undefined) { await T(meet.x, meet.y); await sleep(1100); continue; }
    const good = await evaluate(page, `(() => {
      const root = document.querySelector('[data-testid="adjutant-meet"]');
      if (!root) return null;
      const x = [...root.querySelectorAll('button, [role="button"], a')].find((el) => /I'm good/i.test(el.textContent || ''));
      if (!x) return null;
      const r = x.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (good) { await T(good.x, good.y); await sleep(1100); continue; }
    // The research coach card ("You hold N codices… Why / Lay in
    // course / GO / ✕") stands over the scene's doors and eats their
    // taps — dismiss it by its own ✕ (probe-proven, run 2's frame).
    const coach = await evaluate(page, `(() => {
      const xs = [...document.querySelectorAll('button, [role="button"]')].filter((el) => el.offsetParent && /^\\s*(✕|×)\\s*$/.test(el.textContent || ''));
      for (const x of xs) {
        let n = x;
        for (let i = 0; i < 7 && n; i++) { n = n.parentElement; if (n && /You hold/.test(n.innerText || '') && /codices/i.test(n.innerText || '')) {
          const r = x.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        } }
      }
      return null;
    })()`).catch(() => null);
    if (coach) { await T(coach.x, coach.y); await sleep(1100); continue; }
    if (await testIdPresent("coach-mark-got-it").catch(() => false)) {
      const c = await elCenter("coach-mark-got-it");
      if (c) await T(c.x, c.y);
      await sleep(900); continue;
    }
    const gotIt = await findBtn("Got it", true).catch(() => null);
    if (gotIt) { await T(gotIt.x, gotIt.y); await sleep(1100); continue; }
    const notNow = await findBtn("Not now", true).catch(() => null);
    if (notNow) { await T(notNow.x, notNow.y); await sleep(1100); continue; }
    const later = await findBtn("Later", true).catch(() => null);
    if (later) { await T(later.x, later.y); await sleep(1100); continue; }
    return;
  }
}

const shellUp = async () => {
  const t = await bodyText().catch(() => "");
  return /Great Hall/.test(t) && /Colony business|Step onto the home ground/.test(t) && !/Found a Colony/.test(t);
};

async function loginAs(uname) {
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  const ready = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|Cradle|Colony|World/i.test(t) ? true : null;
  }, 240000, "app ready");
  if (!ready) return false;
  if (await shellUp()) return true;
  let t = await bodyText();
  if (/Tap to enter/i.test(t)) {
    const door = await findBtn(/Tap to enter/i);
    if (door) { await T(door.x, door.y); await sleep(2500); t = await bodyText(); }
    if (await shellUp()) return true;
  }
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(2000); t = await bodyText(); }
  }
  for (let i = 0; i < 8; i++) {
    t = await bodyText();
    if (/Return to the Cradle/i.test(t)) break;
    const tab = await findBtn("Log In", true).catch(() => null);
    if (tab) await T(tab.x, tab.y);
    await sleep(1500);
  }
  for (let i = 0; i < 6; i++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, uname);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
    await sleep(500);
    const stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(uname)} && !!p && p.value.length >= 4; })()`).catch(() => false);
    if (stuck) break;
  }
  const submit = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /enter|log ?in/i.test(b.textContent) && b.getBoundingClientRect().width > 150);
    const b = bs[bs.length - 1];
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
  })()`).catch(() => null);
  if (!submit) return false;
  await T(submit.x, submit.y);
  const inShell = await waitFor(async () => {
    const tt = await bodyText().catch(() => "");
    if (/Incorrect password|No colony with that name/.test(tt)) return "bad-creds";
    return (await shellUp()) ? true : null;
  }, 120000, "shell after login");
  return inShell === true;
}

async function openBoard() {
  // If the Home Ground page stands over everything, leave it first
  // (its own door, then its Return) — the board cannot be SEEN,
  // whatever the DOM says, while it stands.
  if (await testIdPresent("home-ground-page")) await exitGround();
  let board = await waitFor(async () => (await vis("command-overview")) ? true : null, 15000, "board inline (visible)");
  if (!board) {
    await skipIntro().catch(() => {});
    await dismissOverlays(3);
    const biz = await findBtn(/Colony business/i).catch(() => null);
    if (biz) { await T(biz.x, biz.y); await sleep(1500); }
    board = await waitFor(async () => (await vis("command-overview")) ? true : null, 15000, "board via Colony business (visible)");
  }
  if (!board) {
    if (await testIdPresent("home-ground-page")) await exitGround();
    const clicked = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && /Colony business/i.test(x.textContent || ''));
      if (!b) return false;
      b.click();
      return true;
    })()`).catch(() => false);
    if (clicked) {
      board = await waitFor(async () => (await vis("command-overview")) ? true : null, 20000, "board via business pill click (visible)");
    }
  }
  if (!board) {
    const hall = await findBtn(/Great Hall/i).catch(() => null);
    if (hall) { await T(hall.x, hall.y); await sleep(1500); }
    board = await waitFor(async () => (await vis("command-overview")) ? true : null, 30000, "board in the hall (visible)");
  }
  if (board) await dismissOverlays(3);
  return !!board;
}

function runSeed(env = {}) {
  const out = execFileSync("bun", ["flow-check/overview-commit-seed.mjs"], { cwd: SITE_DIR, env: { ...process.env, WORLD_ID: "draconians-world", ...env } }).toString();
  const line = out.trim().split("\n").pop();
  return JSON.parse(line);
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT}/tcp`], { stdio: "ignore" }); } catch {}
try { execFileSync("pkill", ["-f", ".flow-profile-overview-commit"], { stdio: "ignore" }); } catch {}
await sleep(800);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[oc] building the current tree (bun x vite build, draconians world env)… head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[oc] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const health = await (await fetch(`${LOCAL_BASE}/api/health`)).json().catch(() => ({}));
check("build-stamp", health.serverBuild === HEAD, `health serverBuild=${health.serverBuild} head=${HEAD}`);
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.173" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2000);
const seed = runSeed({ SEED_VARIANT: "nodue" });
console.log(`[oc] seeded (nodue): bill=${seed.bill} supplies=${seed.supplies}`);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 412, height: 915, dpr: 2, mobile: true });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    exceptions.push(text);
    console.log(`[oc] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- the legs ----------
try {
  const logged = await loginAs("ovrerun");
  check("login", logged, "seeded colony (ovrerun) through the real form");
  if (!logged) throw new Error("login failed — legs unreachable");
  const introGone = await skipIntro();
  check("prologue-skipped", introGone, "the intro cinematic's layer no longer stands over the shell");
  await dismissOverlays(6);
  const board = await openBoard();
  check("board-open", board, "the Command Overview stands on the Cradle page");
  if (!board) {
    await shot("board-failure");
    console.log(`[oc] BODY AT FAILURE: ${((await bodyText().catch(() => "")) || "").replace(/\s+/g, " ").slice(0, 600)}`);
    throw new Error("board unreachable");
  }

  // ---- LEG 1: the fixture on glass --------------------------------
  const attrTxt = await elText("co-attrition-rr-landed");
  check("1-attrition-line", !!attrTxt && attrTxt.includes("2 of 5") && attrTxt.includes("40%") && (await vis("co-attrition-rr-landed")),
    attrTxt ?? "no attrition line on the landed box");
  const btnTxt = await elText("co-commit-rr-landed");
  const wantBtn = `COMMIT ${seed.bill.toLocaleString("en-US")} SUPPLIES`;
  check("1-commit-button", !!btnTxt && btnTxt.replace(/\s+/g, " ").includes(wantBtn) && (await vis("co-commit-rr-landed")),
    `button reads "${btnTxt ?? "absent"}" — the engine's bill is ${wantBtn}`);
  await shot("landed-box");

  // ---- LEG 2: hammer → ONE launch, ONE charge ----------------------
  // The colony's stores accrue on their own (measured: ~+1.6
  // supplies over a 10s window), so the exact-charge proof corrects
  // the raw store delta by the accrual rate measured in a quiet
  // control window just before the hammer. The charge itself is a
  // single atomic deduction of the bill inside the launch verb.
  const q0 = await readGame();
  const tQ0 = Date.now();
  await sleep(6000);
  const q1 = await readGame();
  const tQ1 = Date.now();
  const rate = (q1.resources.supplies - q0.resources.supplies) / ((tQ1 - tQ0) / 1000); // supplies per second
  const suppliesBefore = q1.resources.supplies;
  const tBefore = tQ1;
  const outBefore = q1.expeditions.filter((e) => e.status === "out").length;
  console.log(`[oc] accrual control: +${(q1.resources.supplies - q0.resources.supplies).toFixed(2)} over ${((tQ1 - tQ0) / 1000).toFixed(1)}s (rate ${rate.toFixed(3)}/s); out before=${outBefore}`);
  let tapped = 0;
  for (let i = 0; i < 6; i++) {
    // Never tap blind: the button must be the topmost thing at its
    // own center (runs 4–5 tapped a hidden button through the Home
    // Ground page and launched nothing).
    if (!(await vis("co-commit-rr-landed"))) {
      console.log(`[oc] hammer halted at tap ${i}: the button is not visibly topmost (ground page up: ${await testIdPresent("home-ground-page")})`);
      break;
    }
    const c = await elCenter("co-commit-rr-landed");
    if (!c) break;
    await tap(page, c.x, c.y);
    tapped++;
    await sleep(60);
  }
  // Poll the store for the launch snapshot — the first record that
  // carries the new run also carries its charge.
  let after = null;
  let newRuns = [];
  for (let i = 0; i < 40; i++) {
    after = await readGame();
    newRuns = after.expeditions.filter((e) => e.status === "out" && e.id !== "rr-due");
    if (newRuns.length > 0) break;
    await sleep(250);
  }
  const tAfter = Date.now();
  check("2-hammer-single-launch", newRuns.length === 1 && newRuns[0].zoneId === "observatories",
    `${newRuns.length} new run(s) out after ${tapped} rapid taps (was ${outBefore} out)`);
  if (newRuns.length === 1) {
    const rawDrop = suppliesBefore - after.resources.supplies;
    const corrected = rawDrop + rate * ((tAfter - tBefore) / 1000);
    check("2-exact-charge", Math.abs(corrected - seed.bill) <= 2 && rawDrop <= seed.bill,
      `supplies ${suppliesBefore.toFixed(1)} → ${after.resources.supplies.toFixed(1)} — raw drop ${rawDrop.toFixed(2)}, accrual-corrected ${corrected.toFixed(2)}, bill ${seed.bill}`);
    globalThis.__runId = newRuns[0]?.id;
    globalThis.__suppliesAfter = after.resources.supplies;
    const outTxt = await sectionText("co-out");
    check("2-run-stands-out", !!outTxt && /Observatories/.test(outTxt) && /back in/i.test(outTxt),
      outTxt ? outTxt.replace(/\s+/g, " ").slice(0, 160) : "no OUT section");
    // THE PARALLEL TRUTH, on glass: one of two field slots is used,
    // so the button still stands — the engine allows the second run.
    check("2-button-stands-parallel", await vis("co-commit-rr-landed"),
      "with 1 of 2 field slots used, the button stands for a parallel run (the engine's truth)");
    // A second press fills the last slot: one more launch, one more
    // exact charge — and THEN the slots block stands. (Run 6: a
    // single tap fired inside the first launch's busy/settle window
    // was swallowed — wait for the settle, then tap like a player:
    // up to 3 taps, stopping the moment the second run stands.)
    await sleep(2500);
    const s2Before = (await readGame()).resources.supplies;
    const tS2 = Date.now();
    let after2 = null;
    let runs2 = [];
    for (let attempt = 0; attempt < 3 && runs2.length < 2; attempt++) {
      if (await vis("co-commit-rr-landed")) {
        const c2 = await elCenter("co-commit-rr-landed");
        if (c2) await tap(page, c2.x, c2.y);
      }
      for (let i = 0; i < 12; i++) {
        after2 = await readGame();
        runs2 = after2.expeditions.filter((e) => e.status === "out" && e.id !== "rr-due");
        if (runs2.length >= 2) break;
        await sleep(250);
      }
    }
    const rawDrop2 = s2Before - (after2?.resources.supplies ?? s2Before);
    const corrected2 = rawDrop2 + rate * ((Date.now() - tS2) / 1000);
    check("2-second-press-second-charge", runs2.length === 2 && Math.abs(corrected2 - seed.bill) <= 2,
      `${runs2.length} runs out after the second press — second charge raw ${rawDrop2.toFixed(2)}, corrected ${corrected2.toFixed(2)}, bill ${seed.bill}`);
    const blockTxt = await elText("co-commit-block-rr-landed");
    check("2-slots-block-after", !!blockTxt && /field teams are out/i.test(blockTxt) && !(await testIdPresent("co-commit-rr-landed")),
      blockTxt ?? "no block line after both slots filled");
    globalThis.__suppliesAfter = after2?.resources.supplies;
    globalThis.__outAfterLeg2 = runs2.length;
  } else {
    note("2-exact-charge", "no single launch to measure the charge against");
    note("2-run-stands-out", "no launch stood OUT");
    note("2-slots-block-after", "no launch, so no slots block to read");
    console.log(`[oc] BODY AFTER HAMMER: ${((await bodyText().catch(() => "")) || "").replace(/\s+/g, " ").slice(0, 500)}`);
  }
  await shot("after-commit");

  // ---- LEG 3: reload — persists, no double charge ------------------
  await page.send("Page.reload", { ignoreCache: false }).catch(() => {});
  await sleep(3000);
  await skipIntro().catch(() => {});
  await dismissOverlays(4);
  const boardAgain = await openBoard();
  if (boardAgain && globalThis.__runId) {
    const afterReload = await readGame();
    const still = afterReload.expeditions.filter((e) => e.id === globalThis.__runId && e.status === "out");
    const outCount = afterReload.expeditions.filter((e) => e.status === "out").length;
    // No double charge: the balance may only have GROWN by accrual
    // since the press — never dropped by another bill.
    check("3-persists-no-double-charge", still.length === 1 && outCount === (globalThis.__outAfterLeg2 ?? outCount) && afterReload.resources.supplies >= (globalThis.__suppliesAfter ?? 0) - 1,
      `run ${globalThis.__runId} still out=${still.length === 1}, ${outCount} runs out (leg 2 ended with ${globalThis.__outAfterLeg2}); supplies ${afterReload.resources.supplies?.toFixed(1)} vs ${globalThis.__suppliesAfter?.toFixed(1)} after the presses (growth is accrual; a second charge would show as a ${seed.bill} drop)`);
  } else {
    note("3-persists-no-double-charge", boardAgain ? "no committed run id from leg 2" : "the board never stood after reload");
  }

  // ---- LEG 4: the due team lands — record, mail, board agree -------
  // Its own phase: a fresh colony whose ONLY run is due in ~75s.
  runSeed({ SEED_VARIANT: "due" });
  await page.send("Page.reload", { ignoreCache: false }).catch(() => {});
  await sleep(3000);
  await skipIntro().catch(() => {});
  await dismissOverlays(4);
  let boardDue = await openBoard();
  if (!boardDue) { await dismissOverlays(4); boardDue = await openBoard(); }
  if (!boardDue) note("4-board", "the board never stood on the due phase");
  const landedDue = boardDue ? await waitFor(async () => (await vis("co-landed-rr-due")) ? true : null, 150000, "the due team under LANDED (visible)") : null;
  if (!landedDue) {
    note("4-report-agreement", "co-landed-rr-due never appeared within 150s of polling");
  } else {
    const g = await readGame();
    const L = (g.expeditionLandings || []).find((l) => l.id === "rr-due");
    const mails = (g.mailbox || []).filter((m) => m.category === "expedition");
    const dueMail = mails.find((m) => /Homecoming Team/.test(m.subject || ""));
    const sentence = L ? expeditionAttritionSentence(L) : null;
    check("4-record-stamped", !!L && L.zoneId === "observatories" && L.scientists === 2,
      L ? `landing carries zoneId=${L.zoneId} scientists=${L.scientists} sciLost=${L.sciLost}` : "no rr-due landing in the saved record");
    check("4-mail-carries-attrition", !!dueMail && !!sentence && dueMail.body.includes(sentence) && mails.length === 1,
      dueMail ? `mail body carries "${sentence}" · expedition mails total ${mails.length}` : "no expedition report mail for the due team");
    const boardAttr = await elText("co-attrition-rr-due");
    const agree = !!L && !!boardAttr && (L.sciLost > 0
      ? boardAttr.includes(`${L.sciLost} of 2`) && boardAttr.includes(`${Math.round((L.sciLost / 2) * 100)}%`)
      : /none/i.test(boardAttr));
    check("4-board-matches-record", agree, `board line "${boardAttr ?? "absent"}" vs record sciLost=${L?.sciLost}/2`);
    await shot("due-landed");
  }

  // ---- LEG 5: short supplies — the ledger, no launch ---------------
  const seed2 = runSeed({ SEED_VARIANT: "short" });
  await page.send("Page.reload", { ignoreCache: false }).catch(() => {});
  await sleep(3000);
  await skipIntro().catch(() => {});
  await dismissOverlays(4);
  let boardShort = await openBoard();
  if (!boardShort) { await dismissOverlays(4); boardShort = await openBoard(); }
  if (!boardShort) {
    note("5-short-ledger", "the board never stood on the short-supplies variant");
  } else {
    const block = await elText("co-commit-block-rr-landed");
    const sq = (s) => (s || "").replace(/\s+/g, " ");
    // The ledger must be SELF-consistent at the moment it is read:
    // NEED is the engine's bill, SHORT = NEED − HAVE (the seeded 10
    // grows by accrual before the board is read — run 6 read 11).
    const m = sq(block).match(/NEED ([\d,]+) SUPPLIESHAVE ([\d,]+)SHORT ([\d,]+)/);
    const need = m ? Number(m[1].replace(/,/g, "")) : NaN;
    const have = m ? Number(m[2].replace(/,/g, "")) : NaN;
    const short = m ? Number(m[3].replace(/,/g, "")) : NaN;
    check("5-short-ledger", !!m && need === seed2.bill && short === need - have && have < need
      && !(await testIdPresent("co-commit-rr-landed")),
      block ? `NEED ${need} / HAVE ${have} / SHORT ${short} — bill ${seed2.bill}, arithmetic ${need - have === short ? "exact" : "OFF"}` : "no block line on the short variant");
    const gShort = await readGame();
    check("5-nothing-launched", (gShort.expeditions || []).filter((e) => e.status === "out").length === 0,
      `out runs on the short variant: ${(gShort.expeditions || []).filter((e) => e.status === "out").length}`);
    await shot("short-ledger");
  }
} catch (e) {
  console.log(`[oc] DRIVE ERROR: ${e?.message || e}`);
} finally {
  const fails = results.filter((r) => !r.ok).length;
  console.log(`[oc] DONE — ${results.length - fails}/${results.length} checks passed; page exceptions: ${exceptions.length}`);
  for (const x of exceptions.slice(0, 5)) console.log(`[oc] EXC: ${x}`);
  process.exit(fails > 0 ? 1 : 0);
}
