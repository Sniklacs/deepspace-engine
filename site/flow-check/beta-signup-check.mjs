// BETA SIGNUP CHECK (Piece 3 verification, Oct 25 2026) — drives the public
// landing at phone size 390×844 against a LOCALLY served vite dev server of
// this worktree (no DATABASE_URL → the store's filesystem fallback; the
// deployed test server's database is down, so local is the only honest
// drive). Journey: intro gate → armed → (title sequence / skip) → landing
// done phase → the Early Access beta panel renders → screenshot → submit a
// test email → the confirmation line shows → screenshot. A second POST of
// the same email must succeed with `already: true` and the store file must
// hold exactly one row for it (dedupe, end to end).
//
// Run: cd site && bun flow-check/beta-signup-check.mjs
import { spawn } from "node:child_process";
import { mkdir, rm, readFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const EVIDENCE = new URL("./beta-signup-evidence/", import.meta.url).pathname;
const PORT = Number(process.env.BETA_PORT || 4599);
const BASE = `http://127.0.0.1:${PORT}`;
const PROFILE = "/home/hatch/workspace/.flow-profile-beta";
const W = 390, H = 844;
const TEST_EMAIL = "beta-check@example.com";

const results = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}

await mkdir(EVIDENCE, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
await rm(`${SITE_DIR}data/beta-signups.json`, { force: true });

// ── dev server (vite dev; the betaSignupDevRoute middleware serves the API)
const server = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort"], {
  cwd: SITE_DIR,
  env: { ...process.env, DATABASE_URL: "", POSTGRES_URL: "" },
  stdio: ["ignore", "pipe", "pipe"],
});
let serverLog = "";
server.stdout.on("data", (d) => { serverLog += d; });
server.stderr.on("data", (d) => { serverLog += d; });

let chrome, page;
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { const r = await fetch(`${BASE}/`); up = r.status < 500; } catch { await sleep(500); }
  }
  if (!up) throw new Error("vite dev server did not come up: " + serverLog.slice(-400));
  record("B0", "local vite dev server up", "PASS", BASE);

  chrome = await launchChrome(PROFILE);
  const browser = await CDP.connect(chrome.wsUrl);
  page = await attachPage(browser, `${BASE}/`);
  await emulate(page, { width: W, height: H, dpr: 2, mobile: true });
  await sleep(1500);

  // Drive the intro: tap the gate, tap again to begin, then tap Skip if the
  // title sequence offers it; poll for the panel the whole time.
  let panelSeen = false;
  for (let i = 0; i < 40 && !panelSeen; i++) {
    panelSeen = await evaluate(page, `!!document.querySelector('[data-testid="beta-signup-panel"]')`);
    if (panelSeen) break;
    await evaluate(page, `(() => {
      const skip = [...document.querySelectorAll('button')].find(b => /skip/i.test(b.textContent || ''));
      if (skip) { skip.click(); return 'skip'; }
      const gate = document.querySelector('button');
      if (gate) { gate.click(); return 'gate'; }
      return 'none';
    })()`);
    await sleep(700);
  }
  record("B1", "beta panel renders on the landing (390×844)", panelSeen ? "PASS" : "FAIL");
  if (!panelSeen) throw new Error("panel never appeared");

  // A fresh profile gets the first-run language picker OVER the landing —
  // dismiss it (English is preselected; tap Continue) so the panel is
  // actually visible and tappable, the way a real visitor would meet it.
  const pickerWasUp = await evaluate(page, `!!([...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Continue'))`);
  if (pickerWasUp) {
    await evaluate(page, `[...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Continue').click()`);
    await sleep(800);
  }
  const pickerGone = await evaluate(page, `!([...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Continue'))`);
  record("B1b", "first-run language picker dismissed, panel uncovered", pickerGone ? "PASS" : "FAIL", pickerWasUp ? "picker was up on fresh profile" : "no picker shown");

  const panelText = await evaluate(page, `document.querySelector('[data-testid="beta-signup-panel"]').innerText`);
  const leadOk = panelText.includes("Beta players keep everything they buy — and more.");
  const headlineOk = panelText.includes("BETA — OPENING IN DAYS") && panelText.includes("EARLY ACCESS — SIGN UP NOW");
  record("B2", "panel copy: headline + Hans's lead line", leadOk && headlineOk ? "PASS" : "FAIL", panelText.split("\n").slice(0, 3).join(" | "));
  await screenshot(page, `${EVIDENCE}panel-390x844.png`);
  record("B3", "panel screenshot saved", "PASS", "beta-signup-evidence/panel-390x844.png");

  // Fill + submit through the real form (React controlled input).
  await evaluate(page, `(() => {
    const input = document.querySelector('[data-testid="beta-signup-email"]');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${JSON.stringify(TEST_EMAIL)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('[data-testid="beta-signup-submit"]').click();
    return true;
  })()`);
  let doneSeen = false;
  for (let i = 0; i < 20 && !doneSeen; i++) {
    doneSeen = await evaluate(page, `!!document.querySelector('[data-testid="beta-signup-done"]')`);
    if (!doneSeen) await sleep(500);
  }
  const doneText = doneSeen ? await evaluate(page, `document.querySelector('[data-testid="beta-signup-done"]').innerText`) : "";
  record("B4", "submit shows the confirmation line", doneSeen && doneText.includes("You're on the list") ? "PASS" : "FAIL", doneText);
  await screenshot(page, `${EVIDENCE}done-390x844.png`);
  record("B5", "confirmation screenshot saved", "PASS", "beta-signup-evidence/done-390x844.png");

  // Dedupe end-to-end: a second POST of the same email (different case)
  // returns the same success with already:true, and the store holds 1 row.
  const again = await fetch(`${BASE}/api/beta-signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: TEST_EMAIL.toUpperCase() }),
  });
  const againJson = await again.json();
  const store = JSON.parse(await readFile(`${SITE_DIR}data/beta-signups.json`, "utf8"));
  const rows = store.signups.filter((s) => s.email === TEST_EMAIL);
  record("B6", "duplicate signup: same success, one stored row",
    again.status === 200 && againJson.ok === true && againJson.already === true && rows.length === 1 ? "PASS" : "FAIL",
    `status=${again.status} body=${JSON.stringify(againJson)} rows=${rows.length}`);

  const bad = await fetch(`${BASE}/api/beta-signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "not-an-email" }),
  });
  record("B7", "invalid email rejected 400", bad.status === 400 ? "PASS" : "FAIL", `status=${bad.status}`);
} catch (err) {
  record("BX", "drive aborted", "FAIL", String(err.message || err).slice(0, 300));
  if (page) { try { await screenshot(page, `${EVIDENCE}fail-state.png`); } catch {} }
} finally {
  try { chrome?.proc?.kill("SIGKILL"); } catch {}
  try { server.kill("SIGKILL"); } catch {}
}

const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\nBETA CHECK: ${results.length - fails} PASS · ${fails} FAIL`);
process.exit(fails ? 1 : 0);
