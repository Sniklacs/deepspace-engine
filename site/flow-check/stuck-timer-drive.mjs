// stuck-timer-drive.mjs — THE STUCK TIMER proof (Nov 23 2026).
//
// Hans's report: a Cradle overview row standing at 0 seconds, never
// settling, on a real long-lived account. The seed plants the
// convicted legacy shapes on real records (a study with no
// durationMs, a research job with no startedAt, a null expedition
// entry beside a clockless run, a due deploy whose
// deployablePrograms is a map). On the unfixed build this save kills
// every state load in advance() — the colony can never even stand.
// This drive proves, on glass:
//   A. the colony LOADS and the shell stands (the freeze is dead);
//   B. the Cradle overview stands clean — no NaN row, no stuck row,
//      the healthy 5h study still counting, the settled families'
//      sections gone because their records landed;
//   C. the readback: a second full advance over the persisted save
//      moves nothing twice — every convicted record settled exactly
//      once and the healthy controls behaved exactly as before.
// Screenshots land in shots-stuck-timer/.
//
// Own loopback 127.0.0.172 · CDP 9892 · dist port 4892. NO POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9892";
process.env.FLOW_BIND_IP = "127.0.0.172";
const { launchChrome, CDP, attachPage, evaluate, click } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-stuck-timer/", import.meta.url).pathname;
const PORT = 4892;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-stuck-timer";
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const exceptions = [];
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[st] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: false, detail: `NOT REACHED — ${detail}` });
  console.log(`[st] NOTE  ${name} — NOT REACHED: ${detail}`);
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
  console.log(`[st] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await click(page, x, y); } catch {} };
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
const sectionText = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); return el ? el.innerText : null; })()`).catch(() => null);
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  console.log(`[st] shot ${p}`);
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
try { execFileSync("pkill", ["-f", ".flow-profile-stuck-timer"], { stdio: "ignore" }); } catch {}
await sleep(800);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[st] building the current tree (bun x vite build, draconians world env)… head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[st] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const health = await (await fetch(`${LOCAL_BASE}/api/health`)).json().catch(() => ({}));
check("build-stamp", health.serverBuild === HEAD, `health serverBuild=${health.serverBuild} head=${HEAD}`);
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.172" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2000);
execFileSync("bun", ["flow-check/stuck-timer-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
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
    console.log(`[st] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- the legs ----------
try {
  // ---- LEG A: the poisoned colony LOADS --------------------------
  const logged = await loginAs("stucktest");
  check("A-login-loads", logged, "the save carrying every convicted shape loads and the shell stands — on the unfixed build this login dies in advance()");
  if (!logged) throw new Error("login failed — legs unreachable");
  const introGone = await skipIntro();
  check("A-prologue-skipped", introGone, "the intro cinematic's layer no longer stands over the shell");
  await dismissOverlays(6);

  // ---- LEG B: the Cradle overview stands clean -------------------
  let board = await waitFor(async () => (await testIdPresent("cradle-overview")) ? true : null, 20000, "board inline");
  if (!board) {
    await skipIntro().catch(() => {});
    await dismissOverlays(3);
    const biz = await findBtn(/Colony business/i).catch(() => null);
    if (biz) { await T(biz.x, biz.y); await sleep(1500); }
    board = await waitFor(async () => (await testIdPresent("cradle-overview")) ? true : null, 20000, "board via Colony business");
  }
  if (!board) {
    const hall = await findBtn(/Great Hall/i).catch(() => null);
    if (hall) { await T(hall.x, hall.y); await sleep(1500); }
    board = await waitFor(async () => (await testIdPresent("cradle-overview")) ? true : null, 30000, "board in the hall");
  }
  if (!board) {
    note("B-board-open", "the Cradle overview never stood");
    throw new Error("board unreachable");
  }
  await dismissOverlays(3);
  check("B-board-open", true, "the Cradle overview stands on glass");
  const ov = await sectionText("cradle-overview");
  const flat = (ov ?? "").replace(/\s+/g, " ");
  check("B-no-nan-row", !!ov && !/NaN/.test(ov), "no row renders a broken clock");
  check("B-healthy-study-counting", !!ov && /Study a Chipset/.test(flat) && /[45]h/.test(flat), `the healthy chipset study stands and still counts down from ~5h — board reads: ${flat.slice(0, 220)}`);
  check("B-stuck-study-gone", !!ov && !/Study Embers/.test(flat), "the clockless ember study no longer stands as a row (it completed at first read)");
  check("B-research-settled", !!ov && !/Chorus-Sig Jammers/.test(flat), "the clockless research job landed — no research row stands");
  check("B-expedition-settled", !!ov && !/Clockless Team/.test(flat), "the clockless run came home — it stands nowhere on the board");
  await shot("overview-settled");

  // ---- LEG C: the readback — exactly once, on the persisted save --
  const { loadAccountSaves } = await import(`${SITE_DIR}src/game/store.ts`);
  const { advance } = await import(`${SITE_DIR}src/game/engine.ts`);
  const { publicState } = await import(`${SITE_DIR}src/game/api.ts`);
  const saves = await loadAccountSaves("stucktest");
  const g = saves?.games?.["stucktest"];
  check("C-save-readable", !!g, "the persisted save reads back through the store");
  if (g) {
    // A second FULL advance over whatever the server persisted: if the
    // first read settled everything exactly once, this one moves none
    // of the convicted numbers again.
    advance(g, Date.now() + 60_000);
    const stuck = g.studies.find((x) => x && x.id === "st-stuck");
    const healthy = g.studies.find((x) => x && x.id === "st-healthy");
    const job = g.researchJobs.find((x) => x && x.id === "st-job");
    check("C-study-settled-once", stuck?.status === "complete", `the clockless study reads complete (status=${stuck?.status})`);
    check("C-healthy-study-untouched", healthy?.status === "studying", "the healthy study is still studying — normal timers unharmed");
    check("C-job-settled-once", job?.status === "complete" && g.techsResearched.filter((t) => t === "w1").length === 1, "the clockless job completed and its tech landed exactly once");
    check("C-expeditions-clean", g.expeditions.every((x) => !!x && typeof x === "object") && !g.expeditions.some((x) => x && x.id === "st-run") && g.completedExpeditions === 1,
      `expeditions hold no scars, the clockless run is home, completions=${g.completedExpeditions} (exactly one)`);
    check("C-deploy-landed-once", g.programDeploy === null && g.deployedDomains.industry === 1 && g.deployablePrograms.includes("industry"),
      `the drifted deploy landed once (industry=${g.deployedDomains.industry})`);
    const tierLanded = Object.values(g.armory ?? {}).some((row) => row && row.tier === 2);
    check("C-armory-control-landed", tierLanded && Object.keys(g.armoryBuilds ?? {}).length === 0, "the healthy due armory build landed its tier and consumed its record");
    let psOk = true;
    try { publicState(JSON.parse(JSON.stringify(g))); } catch { psOk = false; }
    check("C-public-state-clean", psOk, "publicState reads the healed save without throwing");
  }
} catch (e) {
  console.log(`[st] DRIVE ERROR: ${e?.message || e}`);
} finally {
  const fails = results.filter((r) => !r.ok).length;
  console.log(`[st] DONE — ${results.length - fails}/${results.length} checks passed; page exceptions: ${exceptions.length}`);
  for (const x of exceptions.slice(0, 5)) console.log(`[st] EXC: ${x}`);
  process.exit(fails > 0 ? 1 : 0);
}
