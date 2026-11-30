// command-overview-drive.mjs — THE COMMAND OVERVIEW proof (Nov 23 2026).
//
// The owner's order: one board in the command center that answers
// "what is happening in my colony right now." This drive proves it on
// glass against the seeded fixture (command-overview-seed.mjs):
//   A. the board stands at the top of the Cradle (inside the Great
//      Hall) showing the OUT team, the WORKING jobs, the idle bench
//      and shipyard in plain words, and the WAITING balance;
//   B. the due team SETTLES IN VIEW — the page is never reloaded or
//      re-navigated; the standing 4s refresh resolves the run and the
//      team moves OUT → LANDED with its yields spelled out;
//   C. the WAITING line is a working door: it lands on the Trading
//      Post with the claim standing, and the claim completes — the
//      balance is gone from the Post's own board.
// Screenshots per state land in shots-command-overview/.
//
// Own loopback 127.0.0.171 · CDP 9891 · dist port 4891. NO POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9891";
process.env.FLOW_BIND_IP = "127.0.0.171";
const { launchChrome, CDP, attachPage, evaluate, click } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-command-overview/", import.meta.url).pathname;
const PORT = 4891;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-command-overview";
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const exceptions = [];
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[co] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: false, detail: `NOT REACHED — ${detail}` });
  console.log(`[co] NOTE  ${name} — NOT REACHED: ${detail}`);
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
  console.log(`[co] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await click(page, x, y); } catch {} };
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
const elText = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); return el ? el.textContent.trim().slice(0, 400) : null; })()`).catch(() => null);
const sectionText = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); return el ? el.innerText : null; })()`).catch(() => null);
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  console.log(`[co] shot ${p}`);
  return p;
}

/** PROLOGUE (the warden fork's proven cure, adopted whole): the
 *  intro cinematic stands over the shell at login and re-presents on
 *  every /play load; its layer eats coordinate taps while the nav
 *  sits live underneath. Skip it whenever it stands — hunt the
 *  "Skip Intro" pill by its words and tap it until the words leave
 *  the page. (This drive's run 1–2 both died here: the seat drive's
 *  testid click and the "Skip to the Cradle" bar link do not end it.) */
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

/** CLEAR THE ROOM (probe-proven on this build, Nov 23): between the
 *  player and the Cradle's doors stands a QUEUE of full-attention
 *  layers, each eating the next click until it is answered in order:
 *  the prologue (skipIntro, above), the adjutant meet card (closed
 *  by its own ✕ — the warden fork's hunt; no "adjutant-meet-skip"
 *  testid exists), the first-world feedback banner ("Got it"), and
 *  the notifications card ("Not now" — never "Turn on": the drive
 *  grants no permissions). Loop until none of them stands. */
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
    if (await testIdPresent("coach-mark-got-it").catch(() => false)) { await clickTestId("coach-mark-got-it"); await sleep(900); continue; }
    const gotIt = await findBtn("Got it", true).catch(() => null);
    if (gotIt) { await T(gotIt.x, gotIt.y); await sleep(1100); continue; }
    const notNow = await findBtn("Not now", true).catch(() => null);
    if (notNow) { await T(notNow.x, notNow.y); await sleep(1100); continue; }
    const later = await findBtn("Later", true).catch(() => null);
    if (later) { await T(later.x, later.y); await sleep(1100); continue; }
    return;
  }
}
const auditEl = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return { present: false };
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  return { present: true, cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2) };
})()`).catch(() => ({ present: false, error: true }));
const clickTestId = async (testid) => {
  const a = await auditEl(testid);
  if (!a.present) return a;
  await sleep(250);
  const b = await auditEl(testid);
  await T(b.cx ?? a.cx, b.cy ?? a.cy);
  return b;
};

// The shell stands when the Cradle scene's own words do — the exact-
// text "World" button hunt the seat drive used never matched under
// the playing prologue (probe-proven, Nov 23: the scene, its Great
// Hall and the Colony business door all stand while the prologue
// plays over them; the nav button's text is not the bare word).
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
// A prior run's Chrome can outlive its driver and hold the profile
// (probe 3 logged in against a ghost session) — clear it by name.
try { execFileSync("pkill", ["-f", ".flow-profile-command-overview"], { stdio: "ignore" }); } catch {}
await sleep(800);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[co] building the current tree (bun x vite build, draconians world env)… head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[co] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const health = await (await fetch(`${LOCAL_BASE}/api/health`)).json().catch(() => ({}));
check("build-stamp", health.serverBuild === HEAD, `health serverBuild=${health.serverBuild} head=${HEAD}`);
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.171" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2000);
// SEED LAST: the due team's 75-second window starts here, as late as
// the rig allows, so the board can be open before it lands.
execFileSync("bun", ["flow-check/command-overview-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
const seededAt = Date.now();
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false, screenWidth: 1280, screenHeight: 800 }).catch(() => {});
await page.send("Emulation.setTouchEmulationEnabled", { enabled: false }).catch(() => {});
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    exceptions.push(text);
    console.log(`[co] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- the legs ----------
try {
  const logged = await loginAs("ovtest");
  check("login", logged, "seeded colony (ovtest) through the real form");
  if (!logged) throw new Error("login failed — legs unreachable");
  const introGone = await skipIntro();
  check("prologue-skipped", introGone, "the intro cinematic's layer no longer stands over the shell");
  await dismissOverlays(6);

  // Reach the board: it stands at the top of the Cradle's business —
  // behind the scene's "Colony business" door in the act-one branch,
  // or inside the Great Hall behind the keep press.
  let board = await waitFor(async () => (await testIdPresent("command-overview")) ? true : null, 20000, "board inline");
  if (!board) {
    await skipIntro().catch(() => {});
    await dismissOverlays(3);
    const biz = await findBtn(/Colony business/i).catch(() => null);
    if (biz) { await T(biz.x, biz.y); await sleep(1500); }
    board = await waitFor(async () => (await testIdPresent("command-overview")) ? true : null, 20000, "board via Colony business");
  }
  if (!board) {
    const hall = await findBtn(/Great Hall/i).catch(() => null);
    if (hall) { await T(hall.x, hall.y); await sleep(1500); }
    board = await waitFor(async () => (await testIdPresent("command-overview")) ? true : null, 30000, "board in the hall");
  }
  if (!board) {
    note("board-open", "the Command Overview never stood on the Cradle page");
    throw new Error("board unreachable");
  }
  await dismissOverlays(3);
  check("board-open", true, `board on glass ${Date.now() - seededAt}ms after the seed`);

  // ---- LEG A: the open state -------------------------------------
  const outTxt = await sectionText("co-out");
  const workTxt = await sectionText("co-working");
  const waitTxt = await sectionText("co-waiting");
  check("A-out-team", !!outTxt && outTxt.includes("Dust Team"), outTxt ? outTxt.replace(/\s+/g, " ").slice(0, 120) : "no OUT section");
  check("A-out-due-visible", !!outTxt && outTxt.includes("Homecoming Team"), "the due team stands OUT before it lands (timing: board opened inside its window)");
  check("A-working-research", !!workTxt && /Chorus-Sig Jammers/.test(workTxt), workTxt ? workTxt.replace(/\s+/g, " ").slice(0, 160) : "no WORKING section");
  check("A-idle-bench", !!workTxt && workTxt.includes("The Bench stands idle"), "production queue empty, said plainly");
  check("A-idle-shipyards", !!workTxt && workTxt.includes("The Shipyards stand idle"), "no ship builds, said plainly");
  check("A-idle-tiers", !!workTxt && workTxt.includes("No buildings are being raised"), "no tier builds, said plainly");
  // The seeded floor is 350 Embers / 3 rewards, but the live record
  // legitimately grows before the board opens (the daily check-in
  // pays into the same balance — run 5 read 395 / 5). Assert the
  // board's own numbers, and hold them for the Post cross-check.
  const boardEmbers = waitTxt ? Number((waitTxt.match(/([\d,]+) Embers waiting at the Trading Post/) || [])[1]?.replace(/,/g, "")) : NaN;
  const boardCount = waitTxt ? Number((waitTxt.match(/(\d+) rewards stacked up/) || [])[1]) : NaN;
  check("A-waiting", Number.isFinite(boardEmbers) && boardEmbers >= 350 && Number.isFinite(boardCount) && boardCount >= 3,
    `board reads ${boardEmbers} Embers / ${boardCount} rewards (seeded floor 350 / 3; daily accrual grows the same record)`);
  globalThis.__boardCount = boardCount;
  await shot("overview-open");

  // ---- LEG B: the due team settles IN VIEW (no reload, no nav) ----
  const landedRow = await waitFor(async () => {
    const present = await testIdPresent("co-landed-ov-due");
    if (!present) return null;
    return await elText("co-landed-ov-due");
  }, 120000, "the due team under LANDED");
  if (landedRow) {
    const outAfter = await sectionText("co-out");
    check("B-settled-in-view", !!outAfter && !outAfter.includes("Homecoming Team"), "OUT no longer lists the team; LANDED carries it — same page, no reload");
    check("B-landed-yields", /Embers|Came home|lost|Radiation/.test(landedRow), landedRow.replace(/\s+/g, " ").slice(0, 200));
    console.log(`[co] LANDED ROW: ${landedRow.replace(/\s+/g, " ")}`);
  } else {
    note("B-settled-in-view", "co-landed-ov-due never appeared within 120s of polling");
  }
  await shot("landed-in-view");

  // ---- LEG C: the WAITING door claims at the Post ------------------
  // Re-read the board's count at THIS moment: leg B's landing paid
  // its exploration reward into the same balance (run 6: the count
  // grew 5 → 8 between the leg-A read and the Post), so the honest
  // cross-check compares the two surfaces at the same instant.
  const waitNow = await sectionText("co-waiting");
  const boardCountNow = waitNow ? Number((waitNow.match(/(\d+) rewards stacked up/) || [])[1]) : NaN;
  const claimDoor = await clickTestId("co-waiting-claim");
  const atPost = claimDoor.present ? await waitFor(async () => (await testIdPresent("market-claim")) ? true : null, 30000, "the Trading Post claim") : null;
  if (atPost) {
    const countTxt = await elText("market-rewards-count");
    const postCount = countTxt ? Number((countTxt.match(/(\d+)\s*$/) || [])[1]) : NaN;
    check("C-door-to-post", Number.isFinite(postCount) && postCount === boardCountNow,
      `the Post's waiting count (${countTxt ?? "unread"}) matches the board's at the same moment (${boardCountNow}) — one record, two surfaces`);
    await shot("trading-post");
    // Fire the claim itself: first click arms, second confirms.
    await clickTestId("market-claim");
    await sleep(1200);
    await clickTestId("market-claim");
    const cleared = await waitFor(async () => ((await testIdPresent("market-rewards-count")) ? null : true), 30000, "the balance cleared");
    check("C-claim-completes", !!cleared, cleared ? "the Post's waiting count is gone — the balance landed in the colony's stores" : "the waiting count still stands after the claim clicks");
    await shot("claimed");
  } else {
    note("C-door-to-post", claimDoor.present ? "the market claim never stood after the door tap" : "co-waiting-claim not on the board");
  }
} catch (e) {
  console.log(`[co] DRIVE ERROR: ${e?.message || e}`);
} finally {
  const fails = results.filter((r) => !r.ok).length;
  console.log(`[co] DONE — ${results.length - fails}/${results.length} checks passed; page exceptions: ${exceptions.length}`);
  for (const x of exceptions.slice(0, 5)) console.log(`[co] EXC: ${x}`);
  process.exit(fails > 0 ? 1 : 0);
}
